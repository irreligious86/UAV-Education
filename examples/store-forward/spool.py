#!/usr/bin/env python3
"""Store-and-forward spool for a companion computer (course module comp-resilient-linux).

Records are appended to segment files with a header of length, CRC32, boot number and sequence
number, fsync'ed in batches, and sent to the ground in order until the ground acknowledges them.
A record is identified by (boot, seq): the boot number is bumped and saved atomically at every start,
so a sequence number that was lost in a power cut is never reused for different data.

  python3 spool.py simulate                      # deterministic run, no network, prints a report
  python3 spool.py ground --listen 0.0.0.0:14600 # ground side: prints records, sends acks
  python3 spool.py air --spool /data/spool --ground 192.168.4.20:14600   # air side, 10 Hz test data

Standard library only, Python 3.9+.
"""
import json
import os
import random
import socket
import struct
import sys
import time
import zlib

HDR = struct.Struct("<IIIQ")          # payload length, crc32(boot, seq, payload), boot, seq
SEG_RECORDS = 1000                    # records per segment file


def atomic_write(path, data):
    """Replace a small file so that after a power cut it holds either the old or the new content."""
    tmp = path + ".tmp"
    with open(tmp, "wb") as f:
        f.write(data)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)                 # rename() replaces the target atomically
    dfd = os.open(os.path.dirname(path) or ".", os.O_RDONLY)
    try:
        os.fsync(dfd)                     # make the rename itself durable
    finally:
        os.close(dfd)


def crc(boot, seq, payload):
    return zlib.crc32(struct.pack("<IQ", boot, seq) + payload)


class Spool:
    def __init__(self, root, max_records):
        self.root, self.max_records = root, max_records
        os.makedirs(root, exist_ok=True)
        state = self._load_state()
        self.boot = state["boot"] + 1
        self.acked = tuple(state["acked"])        # (boot, seq) of the last record the ground confirmed
        atomic_write(self._state_path(), json.dumps({"boot": self.boot, "acked": self.acked}).encode())
        self.records = []                         # (boot, seq, payload) still on disk and not acked
        self.torn_bytes = 0
        self.dropped_full = 0
        for name in sorted(os.listdir(root)):
            if name.startswith("seg-") and name.endswith(".log"):
                self._scan(os.path.join(root, name))
        self.records = [r for r in self.records if (r[0], r[1]) > self.acked][-max_records:]
        self.seq = 0
        self.last_synced_seq = 0
        self.seg = None
        self.seg_count = 0

    def _state_path(self):
        return os.path.join(self.root, "state.json")

    def _load_state(self):
        try:
            with open(self._state_path(), "rb") as f:
                return json.loads(f.read())
        except (OSError, ValueError):
            return {"boot": 0, "acked": [0, 0]}

    def _scan(self, path):
        """Read every whole record; cut a torn tail left by a power cut in the middle of a write."""
        good = 0
        with open(path, "rb") as f:
            data = f.read()
        while good + HDR.size <= len(data):
            n, c, boot, seq = HDR.unpack_from(data, good)
            end = good + HDR.size + n
            if end > len(data) or crc(boot, seq, data[good + HDR.size:end]) != c:
                break
            self.records.append((boot, seq, data[good + HDR.size:end]))
            good = end
        if good < len(data):
            self.torn_bytes += len(data) - good
            with open(path, "r+b") as f:
                f.truncate(good)

    def append(self, payload):
        if self.seg is None or self.seg_count >= SEG_RECORDS:
            if self.seg:
                self.seg.close()
            self.seg = open(os.path.join(self.root, f"seg-{self.boot:06d}-{self.seq:010d}.log"), "ab")
            self.seg_count = 0
        self.seq += 1
        self.seg.write(HDR.pack(len(payload), crc(self.boot, self.seq, payload), self.boot, self.seq) + payload)
        self.seg_count += 1
        self.records.append((self.boot, self.seq, payload))
        if len(self.records) > self.max_records:          # full: drop the oldest, keep the newest
            drop = len(self.records) - self.max_records
            self.records = self.records[drop:]
            self.dropped_full += drop

    def sync(self):
        if self.seg:
            self.seg.flush()
            os.fsync(self.seg.fileno())
            self.last_synced_seq = self.seq

    def ack(self, boot, seq):
        if (boot, seq) > self.acked:
            self.acked = (boot, seq)
            self.records = [r for r in self.records if (r[0], r[1]) > self.acked]

    def save_ack(self):
        atomic_write(self._state_path(), json.dumps({"boot": self.boot, "acked": self.acked}).encode())
        for name in sorted(os.listdir(self.root)):   # delete segments that hold only acked records
            if name.startswith("seg-") and name.endswith(".log") and self.seg and \
                    os.path.join(self.root, name) != self.seg.name:
                b, s = (int(x) for x in name[4:-4].split("-"))
                nxt = [r for r in self.records if (r[0], r[1]) > (b, s)]
                if not any(r[0] == b and r[1] <= s + SEG_RECORDS for r in nxt):
                    os.remove(os.path.join(self.root, name))


# ----------------------------------------------------------------------------- simulation
def simulate(root, max_records, outage, cut_at, off_s, seed=7):
    """10 Hz records for 300 s, link down during `outage`, power cut at `cut_at` for `off_s` s.
    fsync once a second, the ack state saved once a second; the link carries 50 records/s up,
    and 5 % of acks are lost. The ground keeps every (boot, seq) it has seen."""
    rnd = random.Random(seed)
    for name in os.listdir(root) if os.path.isdir(root) else []:
        os.remove(os.path.join(root, name))
    sp = Spool(root, max_records)
    ground, dup, made = set(), 0, 0
    lost_cut = 0
    durable = {}
    t, dt = 0.0, 0.1
    while t < 300.0 - 1e-9:
        if cut_at is not None and abs(t - cut_at) < 1e-9:
            # power cut: everything written since the last fsync is lost, plus a torn half record
            path = sp.seg.name
            size = durable.get(path, 0)
            sp.seg.close()
            with open(path, "r+b") as f:
                full = f.read()
                f.seek(0)
                f.truncate(size + 7 if len(full) >= size + 7 else size)
            unsynced = [r for r in sp.records if r[0] == sp.boot and r[1] > sp.last_synced_seq]
            lost_cut = len([r for r in unsynced if (r[0], r[1]) not in ground])
            t += off_s
            sp = Spool(root, max_records)
            torn = sp.torn_bytes
            durable = {}
            continue
        sp.append(json.dumps({"t": round(t, 1)}).encode())
        made += 1
        if round(t * 10) % 10 == 0:
            sp.sync()
            durable[sp.seg.name] = os.path.getsize(sp.seg.name)
            sp.save_ack()
        link = not (outage[0] <= t < outage[1])
        if link:
            for b, s, _ in list(sp.records[:5]):                 # 50 records/s
                if (b, s) in ground:
                    dup += 1
                ground.add((b, s))
            if sp.records[:5] and rnd.random() > 0.05:
                last = sp.records[:5][-1]
                sp.ack(last[0], last[1])
        t = round(t + dt, 6)
    backlog_left = len(sp.records)
    return {"made": made, "ground": len(ground), "dup": dup, "lost_cut": lost_cut,
            "torn": torn if cut_at is not None else 0, "dropped_full": sp.dropped_full,
            "boots": sp.boot, "left": backlog_left}


def report():
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".sim-spool")
    os.makedirs(root, exist_ok=True)
    print("Store-and-forward simulation: 10 Hz records, 300 s, link 50 records/s, 5 % of acks lost,")
    print("fsync and ack state saved once a second.\n")
    runs = [("A. link down 60-180 s, spool 3000 records", 3000, (60, 180), None, 0),
            ("B. as A plus a 5 s power cut at 120.0 s", 3000, (60, 180), 120.0, 5),
            ("C. as B, but the spool holds only 600 records", 600, (60, 180), 120.0, 5)]
    for title, cap, outage, cut, off in runs:
        r = simulate(root, cap, outage, cut, off)
        print(title)
        print(f"  records made {r['made']}, unique at ground {r['ground']}, duplicates dropped {r['dup']}")
        print(f"  lost in the power cut (not fsync'ed) {r['lost_cut']}, torn tail cut {r['torn']} bytes")
        print(f"  dropped because the spool was full {r['dropped_full']}, still unsent at 300 s {r['left']}")
        print(f"  check: made - lost - dropped - unsent = {r['made'] - r['lost_cut'] - r['dropped_full'] - r['left']}"
              f" = unique at ground {r['ground']}\n")
    for name in os.listdir(root):
        os.remove(os.path.join(root, name))
    os.rmdir(root)


# ----------------------------------------------------------------------------- real link
def addr(s):
    host, port = s.rsplit(":", 1)
    return host, int(port)


def ground_main(listen):
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.bind(addr(listen))
    seen = set()
    while True:
        data, peer = sock.recvfrom(65535)
        last = None
        off = 0
        while off + HDR.size <= len(data):
            n, c, boot, seq = HDR.unpack_from(data, off)
            payload = data[off + HDR.size:off + HDR.size + n]
            off += HDR.size + n
            if crc(boot, seq, payload) != c:
                break
            if (boot, seq) not in seen:
                seen.add((boot, seq))
                print(boot, seq, payload.decode(errors="replace"), flush=True)
            last = (boot, seq)
        if last:
            sock.sendto(struct.pack("<IQ", *last), peer)


def air_main(root, ground, max_records=36000):
    sp = Spool(root, max_records)
    print(f"boot {sp.boot}, {len(sp.records)} unsent records from earlier boots, torn tail {sp.torn_bytes} bytes",
          flush=True)
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.setblocking(False)
    dest = addr(ground)
    next_rec = next_sync = time.monotonic()
    while True:
        now = time.monotonic()
        if now >= next_rec:
            sp.append(json.dumps({"boot": sp.boot, "mono": round(now, 3)}).encode())
            next_rec += 0.1
        if now >= next_sync:
            sp.sync()
            sp.save_ack()
            next_sync += 1.0
        batch = b"".join(HDR.pack(len(p), crc(b, s, p), b, s) + p for b, s, p in sp.records[:20])
        if batch:
            try:
                sock.sendto(batch, dest)
            except OSError:
                pass                                   # no route: the link is down, keep spooling
        try:
            while True:
                b, s = struct.unpack("<IQ", sock.recv(16))
                sp.ack(b, s)
        except (BlockingIOError, OSError, struct.error):
            pass
        time.sleep(0.05)


if __name__ == "__main__":
    if len(sys.argv) >= 2 and sys.argv[1] == "simulate":
        report()
    elif len(sys.argv) >= 4 and sys.argv[1] == "ground" and sys.argv[2] == "--listen":
        ground_main(sys.argv[3])
    elif len(sys.argv) >= 6 and sys.argv[1] == "air" and sys.argv[2] == "--spool" and sys.argv[4] == "--ground":
        air_main(sys.argv[3], sys.argv[5])
    else:
        print(__doc__)
        sys.exit(2)

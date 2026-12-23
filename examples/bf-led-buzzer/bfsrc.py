"""Shared part of led_lab.py and lab2.py: read Betaflight tables from a source tree, and a port of the beeper.

Every table here is read from the tree you pass (the folder that holds io/, cli/, flight/), so a script run on
4.5 and on 2025.12 prints each version's own names, bits and sequences. The beeper port follows beeper(),
beeperUpdate() and beeperProcessCommand() of io/beeper.c 4.5, and beeper(), beeperUpdate() and
beeperSequenceAdvance() of 2025.12. Time is in milliseconds; the beeper task runs every 10 ms.
"""
import re
from pathlib import Path

STOP, REPEAT = 0xFF, 0xFE


def read(main, rel):
    return (Path(main) / rel).read_text(errors="replace")


def c_block(text, start, end="};"):
    """From `start` to the first `end` after it."""
    i = text.index(start)
    return text[i:text.index(end, i)]


def chars(text, name):
    """The characters of `static const char name[...] = { 'N', 'E', ... };`."""
    return re.findall(r"'(.)'", c_block(text, name))


def define(text, name):
    m = re.search(r"#define\s+" + name + r"\s+\(?\s*(\d+)", text)
    return int(m.group(1)) if m else None


def enum_names(text, first):
    """Names of a C enum, from its first member to its closing brace, in order (comments and #if lines dropped)."""
    body = c_block(text, first, "}")
    body = re.sub(r"/\*.*?\*/|//[^\n]*", "", body, flags=re.S)
    body = "\n".join(l for l in body.splitlines() if not l.strip().startswith("#"))
    return [m.split("=")[0].strip() for m in body.split(",") if m.strip()]


class BeeperTables:
    """beeperMode_e, beeperTable[], the beep_* sequences and the DShot beacon constants of one tree."""

    def __init__(self, main):
        h = read(main, "io/beeper.h")
        c = read(main, "io/beeper.c")
        self.modes = enum_names(h, "BEEPER_SILENCE")            # index = enum value
        self.flag = {m: 1 << (i - 1) for i, m in enumerate(self.modes) if i}
        seqs = {}
        for name, body in re.findall(r"static const uint8_t (beep_\w+)\[\]\s*=\s*\{(.*?)\};", c, re.S):
            body = re.sub(r"/\*.*?\*/|//[^\n]*", "", body, flags=re.S)
            seqs[name] = [STOP if t.strip() == "BEEPER_COMMAND_STOP" else REPEAT if t.strip() == "BEEPER_COMMAND_REPEAT"
                          else int(t) for t in body.split(",") if t.strip()]
        self.table = []                                          # (mode, priority, sequence or None, cli name)
        for mode, prio, seq, name in re.findall(
                r"BEEPER_ENTRY\((BEEPER_\w+),\s*(\d+),\s*(\w+),\s*\"(\w+)\"\)", c_block(c, "beeperTable[] = {")):
            self.table.append((mode, int(prio), seqs.get(seq), name))
        self.seq_names = {mode: seq for mode, _, seq, _ in
                          re.findall(r"BEEPER_ENTRY\((BEEPER_\w+),\s*(\d+),\s*(\w+),\s*\"(\w+)\"\)", c)}
        self.guard = define(h, "DSHOT_BEACON_GUARD_DELAY_US") // 1000
        self.mode_interval = define(h, "DSHOT_BEACON_MODE_INTERVAL_US") // 1000
        rxloss = define(h, "DSHOT_BEACON_RXLOSS_INTERVAL_US")
        self.rxloss_interval = rxloss // 1000 if rxloss else None
        # 4.5 has two beacon intervals and checks only when the beeper toggles; 2025.12 has one, checked every call
        self.flavor = "4.5" if self.rxloss_interval else "2025.12"

    def name_of(self, mode):
        return next(n for m, _, _, n in self.table if m == mode)

    def mode_of(self, name):
        return next(m for m, _, _, n in self.table if n == name)

    def decode(self, mask):
        return [n for m, _, _, n in self.table if m != "BEEPER_ALL" and self.flag[m] & mask]

    def command(self, arg, off, allowed):
        """processBeeperCommand() of cli.c: `[-]NAME`, prefix match, case-insensitive, first table entry wins."""
        remove = arg.startswith("-")
        name = arg[1:] if remove else arg
        for i, (mode, _, _, cli_name) in enumerate(self.table):
            allowed_here = allowed | self.flag["BEEPER_ALL"]
            if cli_name.lower().startswith(name.lower()) and self.flag[mode] & allowed_here:
                if i == len(self.table) - 1:                     # ALL
                    off = allowed if remove else 0
                elif remove:
                    off |= self.flag[mode]
                else:
                    off &= ~self.flag[mode]
                return off, ("Disabled " if remove else "Enabled ") + cli_name
        return off, f"###ERROR IN beeper: INVALID NAME: {name}###"

    def allowed_all(self):
        return sum(self.flag[m] for m, _, _, _ in self.table if m != "BEEPER_ALL")


class Beeper:
    """beeper() and beeperUpdate() of one version. `ctx` is read on every call:
    switch (BOXBEEPERON active), mute (BOXBEEPERMUTE), motors_running, usb, receiving (failsafeIsReceivingRxData),
    last_disarm (ms), off_flags (beeper_off_flags), beacon_off (dshotBeaconOffFlags)."""

    def __init__(self, tables, ctx):
        self.t = tables
        self.ctx = ctx
        self.cur = None
        self.pos = 0
        self.next = 0
        self.on = False
        self.last_beacon = 0
        self.starts = []      # (time, cli name) every time a sequence is (re)started
        self.on_times = []    # times the buzzer turned on (state at the end of a call)
        self.beacons = []     # (time, cli name of the reason)

    def silence(self):
        self.on = False
        self.next = 0
        self.pos = 0
        self.cur = None

    def beeper(self, mode, now):
        c = self.ctx
        if mode == "BEEPER_SILENCE" or (c.off_flags & self.t.flag["BEEPER_USB"] and not c.battery) or c.mute:
            self.silence()
            return
        entry = next((e for e in self.t.table if e[0] == mode), None)
        if entry is None:
            return
        if self.t.flavor == "2025.12":
            if entry[2] is None or (self.cur and entry[1] >= self.cur[1]):
                return
        elif self.cur and not entry[1] < self.cur[1]:
            return
        self.cur, self.pos, self.next = entry, 0, 0
        self.starts.append((now, entry[3]))

    def _beacon(self, now, interval, reason):
        if now - self.ctx.last_disarm > self.t.guard and not self.ctx.trying_to_arm:
            if now - self.last_beacon > interval:
                self.last_beacon = now
                self.beacons.append((now, reason))
            return True
        return False

    def update(self, now):
        was_on = self.on
        (self._update45 if self.t.flavor == "4.5" else self._update2025)(now)
        if self.on and not was_on:
            self.on_times.append(now)

    def _update45(self, now):
        c, f = self.ctx, self.t.flag
        if c.switch:
            self.beeper("BEEPER_RX_SET", now)
        if self.cur is None or self.next > now:
            return
        mode = self.cur[0]
        if (not c.motors_running and mode in ("BEEPER_RX_SET", "BEEPER_RX_LOST")
                and not c.beacon_off & f[mode]):
            interval = self.t.mode_interval if mode == "BEEPER_RX_SET" else self.t.rxloss_interval
            self._beacon(now, interval, self.t.name_of(mode))
        seq = self.cur[2]
        if seq[self.pos] != 0:
            if not self.on:
                if not c.off_flags & f[mode]:
                    self.on = True
            else:
                self.on = False
        # beeperProcessCommand()
        if seq[self.pos] == REPEAT:
            self.pos = 0
        elif seq[self.pos] == STOP:
            self.silence()
        else:
            self.next = now + 10 * seq[self.pos]
            self.pos += 1

    def _update2025(self, now):
        c, f = self.ctx, self.t.flag
        if c.switch:
            self.beeper("BEEPER_RX_SET", now)
        reason = None
        if not c.motors_running:
            active = self.cur[0] if self.cur else "BEEPER_SILENCE"
            if active == "BEEPER_RX_LOST" and not c.usb and not c.beacon_off & f["BEEPER_RX_LOST"]:
                reason = "RX_LOST"
            if c.switch and c.receiving and not c.beacon_off & f["BEEPER_RX_SET"]:
                reason = reason or "RX_SET"
        if reason and not self._beacon(now, self.t.mode_interval, reason):
            self.last_beacon = now - self.t.mode_interval
        if self.cur is None or (self.next and self.next > now):
            return
        seq, orig, repeated = self.cur[2], self.pos, False
        while True:                                              # beeperSequenceAdvance()
            v = seq[self.pos]
            if v == REPEAT:
                if repeated:
                    self.silence()
                    return
                repeated, self.pos = True, 0
                continue
            if v == STOP:
                self.silence()
                return
            if v == 0:
                self.pos += 1
                continue
            self.next = now + 10 * v
            self.pos += 1
            if self.pos % 2 == 1:
                if not c.off_flags & f[self.cur[0]]:
                    self.on = True
            else:
                self.on = False
            return


class Ctx:
    """The inputs beeper.c reads from the rest of the firmware."""

    def __init__(self, **kw):
        self.switch = self.mute = self.motors_running = self.usb = self.trying_to_arm = False
        self.receiving = True
        self.battery = True
        self.last_disarm = 0
        self.off_flags = 0
        self.beacon_off = 0
        self.__dict__.update(kw)

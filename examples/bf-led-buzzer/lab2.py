#!/usr/bin/env python3
"""Second lab script of the lesson bf-led-buzzer (step 6): beeper conditions, `rxfail` and "who beeps after a
crash", on 4.5 and on 2025.12 side by side, without a flight controller.

Tables come from the two source trees (io/beeper.h, io/beeper.c, cli/cli.c, rx/rx.h, rx/rx.c, flight/failsafe.c);
the logic is a port of:
  cliRxFailsafe() (cli/cli.c), the 300 ms hold and the RX re-check of rx/rx.c,
  failsafeOnValidDataReceived/Failed(), failsafeCheckDataFailurePeriod() and the RX_LOST condition of
  failsafeUpdateState() (flight/failsafe.c), beeper() and beeperUpdate() of each version (io/beeper.c).
Time runs in 10 ms ticks. Arming is not simulated: each scenario states whether the aircraft was armed before.

Usage:  python3 -I lab2.py <4.5.3 tree>/src/main <2025.12.5 tree>/src/main
"""
import argparse
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bfsrc import BeeperTables, Beeper, Ctx, STOP, define, read  # noqa: E402

WINDOW = 12000                       # ms shown in section 4
BEEPER_RANGE = (1700, 2100)          # aux 4 13 6 1700 2100: BEEPER on AUX7 at the top
BEEPER_CH = 10                       # AUX7 = 3 + 7, the rxfail index


class Version:
    def __init__(self, main):
        self.main = main
        self.bt = BeeperTables(main)
        rxh, rxc = read(main, "rx/rx.h"), read(main, "rx/rx.c")
        fs, fsh = read(main, "flight/failsafe.c"), read(main, "flight/failsafe.h")
        cli = read(main, "cli/cli.c")
        self.channels = define(rxh, "MAX_SUPPORTED_RC_CHANNEL_COUNT")
        self.non_aux = define(rxh, "NON_AUX_CHANNEL_COUNT")
        self.pulse_min, self.pulse_max = define(rxh, "PWM_PULSE_MIN"), define(rxh, "PWM_PULSE_MAX")
        self.hold_ms = define(rxc, "MAX_INVALID_PULSE_TIME_MS")
        loss = define(rxc, "RXLOSS_TRIGGER_INTERVAL") or define(rxc, "DELAY_100_MS")
        recheck = define(rxc, "RX_FRAME_RECHECK_INTERVAL") or loss
        self.loss_ms, self.recheck_ms = loss // 1000, recheck // 1000
        self.power_on_ms = 5000 if "(1000 * 1000 * 5)" in fsh else None
        self.fs_delay = 100 * int(re.search(r"\.failsafe_delay\s*=\s*(\d+)", fs).group(1))
        self.recovery = 100 * int(re.findall(r"#define DEFAULT_FAILSAFE_RECOVERY_DELAY (\d+)", fs)[-1])
        self.rx_lost_line = re.search(r"if \(!receivingRxData &&[^\n]*\)", fs).group(0)
        self.rx_lost_needs_usb = "usbCableIsInserted" in self.rx_lost_line
        self.mode_chars = re.search(r'rxFailsafeModeCharacters\[\] = "(\w+)"', cli).group(1)
        self.name = "4.5" if self.bt.flavor == "4.5" else "2025.12"


def sound(seq):
    """A beep_* array in ms: even positions sound (+), odd ones are pauses (-); zeros are skipped."""
    if seq is None:
        return "-"
    out = []
    for i, v in enumerate(seq):
        if v == STOP:
            break
        if v:
            out.append(("+" if i % 2 == 0 else "-") + str(10 * v))
    return " ".join(out)


def section1(v45, v25):
    print("== 1. beeper conditions: bit 4.5 / 2025.12, priority, sound (ms)")
    names = [n for _, _, _, n in v45.bt.table] + [n for _, _, _, n in v25.bt.table if n not in
                                                   [x for _, _, _, x in v45.bt.table]]
    for n in names:
        rows = [next((e for e in v.bt.table if e[3] == n), None) for v in (v45, v25)]
        bits = ["-" if r is None else str(v.bt.flag[r[0]].bit_length() - 1) for r, v in zip(rows, (v45, v25))]
        r = rows[0] or rows[1]
        multi = (v45.bt.seq_names.get(r[0]) or v25.bt.seq_names.get(r[0])) == "beep_multiBeeps"
        print(f"  {n:<22} {bits[0]:>2} / {bits[1]:<2} prio {r[1]:>2}  "
              f"{'(built at run time)' if multi else sound(r[2])}")
    for v in (v45, v25):
        print(f"  RX_LOST condition {v.name}: {v.rx_lost_line}")


def section2(v45, v25):
    print("\n== 2. beeper_off_flags")
    masks = []
    for v in (v45, v25):
        off = 0
        for cmd in ("-RX_LOST", "-BAT_LOW", "-ON_USB"):
            off, _ = v.bt.command(cmd, off, v.bt.allowed_all())
        masks.append(off)
    print(f"  beeper -RX_LOST, -BAT_LOW, -ON_USB -> 4.5 0x{masks[0]:08X}, 2025.12 0x{masks[1]:08X}")
    for mask in (0x00800000, 0x00400000):
        print(f"  decode 0x{mask:08X}: 4.5 {v45.bt.decode(mask)}  2025.12 {v25.bt.decode(mask)}")


class RxFail:
    """cliRxFailsafe(): per-channel mode a/h/s and the 25 us step from PWM_PULSE_MIN."""

    def __init__(self, v):
        self.v = v
        # defaults: flight channels auto, AUX hold
        self.mode = ["a" if ch < v.non_aux else "h" for ch in range(v.channels)]
        self.step = [0] * v.channels

    def value(self, ch):
        return self.v.pulse_min + 25 * self.step[ch]

    def command(self, arg):
        v, err = self.v, lambda text: f"###ERROR IN rxfail: {text}###"
        args = arg.split()
        ch = int(re.match(r"\d*", args[0]).group(0) or 0)
        if ch >= v.channels:
            return err(f"CHANNEL NOT BETWEEN 0 AND {v.channels - 1}")
        mode, need_value = self.mode[ch], self.mode[ch] == "s"
        if len(args) > 1:
            c = args[1][0]
            if c not in v.mode_chars or (c == "a" and ch >= v.non_aux):     # rxFailsafeModesTable: AUX has no auto
                return err("PARSING FAILED")
            mode, need_value = c, c == "s"
            if len(args) > 2:
                if not need_value:
                    return err("PARSING FAILED")
                value = min(max(int(re.match(r"\d*", args[2]).group(0) or 0), v.pulse_min), v.pulse_max)
                self.step[ch] = (value - v.pulse_min) // 25
            elif need_value:
                return err("INVALID ARGUMENT COUNT")
            self.mode[ch] = mode
        return f"rxfail {ch} {self.mode[ch]}" + (f" {self.value(ch)}" if need_value else "")


def section3(v45):
    print(f"\n== 3. rxfail (index 0..3 = roll, pitch, yaw, throttle; AUXn = 3 + n)")
    rf = RxFail(v45)
    for cmd in ("10", "10 a", "10 s", "10 s 2000", "7 s 1990", "7 s 2500", "3 a", "10 h 2000", "18 h"):
        print(f"  rxfail {cmd:<12} -> {rf.command(cmd)}")


def simulate(v, *, boot, link_until, armed_before, usb, rxfail_beeper):
    """One scenario, times in ms on the scenario's own axis (0 s = the disarm, or the power-up).
    boot: power-up time; link_until: packets arrive before it (None = never); armed_before: WAS_EVER_ARMED."""
    ctx = Ctx(usb=usb, last_disarm=0 if armed_before else boot, beacon_off=0)   # beacon RX_LOST and RX_SET on
    bp = Beeper(v.bt, ctx)
    bp.last_beacon = boot
    received_at = failed_at = boot                       # failsafeReset(): 0 = the boot
    failed_at_set = False
    link_up = False
    need_before = boot
    chan_timeout = boot + v.hold_ms                      # rxInit()
    aux = 1500                                           # rcData = midrc at boot
    strip_from = None
    for t in range(boot, WINDOW, 10):
        packet = link_until is not None and t < link_until
        process = False
        if packet:
            need_before, signal, process = t + v.loss_ms, True, True
        elif t >= need_before:                           # rxFrameCheck(): re-check once the deadline has passed
            need_before += v.recheck_ms if v.name == "2025.12" else v.loss_ms
            signal, process = False, True
        if process:                                      # detectAndApplySignalLossBehaviour()
            if signal:
                chan_timeout, aux = t + v.hold_ms, 1000  # BEEPER switch is down while the link is alive
            elif t >= chan_timeout:
                if rxfail_beeper:
                    aux = 2000                           # rxfail 10 s 2000
            if signal:                                   # failsafeOnValidDataReceived()
                received_at = t
                if not failed_at_set:
                    failed_at, failed_at_set = t, True
                if t - failed_at > v.recovery:
                    link_up = True
            else:                                        # failsafeOnValidDataFailed()
                failed_at, failed_at_set = t, True
                if t - received_at > v.fs_delay:
                    link_up = False
        if t - received_at > v.fs_delay:                 # failsafeCheckDataFailurePeriod(), every 10 ms
            link_up = False
        ctx.receiving = link_up
        ctx.switch = BEEPER_RANGE[0] <= aux < BEEPER_RANGE[1]
        if ctx.switch and strip_from is None and t >= 0:
            strip_from = t                               # RACE/BEACON blink: BOXBEEPERON (failsafe not active disarmed)
        if t - boot > v.power_on_ms:                     # failsafeUpdateState() runs after the power-on delay
            if not link_up and (not usb if v.rx_lost_needs_usb else armed_before):
                bp.beeper("BEEPER_RX_LOST", t)
        bp.update(t)
    return bp, strip_from


SCENARIOS = [
    ("A crash, disarm 0 s, TX off 2 s, battery, no USB",
     dict(boot=-60000, link_until=2000, armed_before=True, usb=False, rxfail_beeper=False)),
    ("B FC rebooted on impact: boot 0 s, no link, never armed",
     dict(boot=0, link_until=None, armed_before=False, usb=False, rxfail_beeper=False)),
    ("C = B + rxfail <BEEPER ch> s 2000",
     dict(boot=0, link_until=None, armed_before=False, usb=False, rxfail_beeper=True)),
    ("D bench: USB in, never armed, TX off 2 s",
     dict(boot=-60000, link_until=2000, armed_before=False, usb=True, rxfail_beeper=False)),
]


def s(ms):
    return "-" if ms is None else f"{ms / 1000:g} s"


def section4(v45, v25):
    print(f"\n== 4. who beeps after link loss ({WINDOW // 1000} s, 10 ms ticks, failsafe_delay "
          f"{v45.fs_delay // 100}, beacon RX_LOST and RX_SET on)")
    for title, kw in SCENARIOS:
        print(f"  {title}")
        for v in (v45, v25):
            bp, strip = simulate(v, **kw)
            starts = [(t, n) for t, n in bp.starts if t >= 0]
            kinds = sorted({n for _, n in starts}, key=lambda n: [x[3] for x in v.bt.table].index(n))
            first = bp.on_times[0] if bp.on_times else None
            beacons = [(t, n) for t, n in bp.beacons if t >= 0]
            b0 = f"{s(beacons[0][0])} ({beacons[0][1]})" if beacons else "-"
            print(f"    {v.name:<8} buzzer: first {s(first)}, sequences {'+'.join(kinds) or '-'} x{len(starts)}; "
                  f"DShot beacons {len(beacons)}, first {b0}; strip 4 Hz (RACE/BEACON) from {s(strip)}")


def section5():
    print("\n== 5. BEC example from the strip hardware section")
    bec, other, n = 2000, 900, 16
    strip = n * 3 * 20                                   # 16 LEDs white at 100 %, 20 mA per channel
    margin, need = bec - other - strip, 0.2 * (bec - other)
    print(f"  BEC {bec} mA - other {other} mA - {n} white LEDs {strip} mA = {margin:+d} mA; "
          f"needed 20 % of {bec - other} = {need:.0f} mA -> {'OK' if margin >= need else 'separate BEC'}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("main45", help="src/main of the Betaflight 4.5.3 tree")
    ap.add_argument("main2025", help="src/main of the Betaflight 2025.12.5 tree")
    args = ap.parse_args()
    v45, v25 = Version(args.main45), Version(args.main2025)
    section1(v45, v25)
    section2(v45, v25)
    section3(v45)
    section4(v45, v25)
    section5()


if __name__ == "__main__":
    sys.exit(main())

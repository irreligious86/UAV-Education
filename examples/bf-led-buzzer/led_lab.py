#!/usr/bin/env python3
"""First lab script of the lesson bf-led-buzzer (steps 1-5), without a flight controller.

It reads the tables of the LED strip and the beeper from a Betaflight source tree and repeats the firmware's
logic on them:
  step 1  parseLedStripConfig() and the `led` printout (io/ledstrip.c), updateLedCount()
  step 2  the STATUS colours of the lab layout: applyLedFixedLayers(), hsvToRgb24() (common/colorconversion.c)
  step 3  the current budget with ledstrip_brightness (drivers/light_ws2811strip.c), model 20 mA per channel at 255
  step 4  the `beeper` and `beacon` masks (cli/cli.c processBeeperCommand(), io/beeper.h)
  step 5  the RX_LOST beeper and the DShot beacon in time (io/beeper.c beeper(), beeperUpdate())

Usage:  python3 -I led_lab.py <4.5 tree>/src/main <2025.12 tree>/src/main [--svg grid.svg]
The second tree is only used for the comparison line of step 4.
"""
import argparse
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bfsrc import BeeperTables, Beeper, Ctx, c_block, chars, define, enum_names, read  # noqa: E402

# The lab layout of the lesson: 0-3 on the front arms, 4-7 on the rear arms, 8-9 in the centre, 10 ends the strip.
LAYOUT = [
    "1,1:NW:FW:0", "2,2:NW:FW:0", "13,2:NE:FW:0", "14,1:EN:FW:0",
    "14,14:SE:FW:0", "13,13:SE:FW:0", "2,13:SW:FW:0", "1,14:SW:FW:0",
    "7,8::LW:0", "8,8::LW:0", "0,0::C:0",
]
TRAPS = ["1,1:NW:FCW:0", "17,1::C:2", "3,3::C:16", "1,1:NW:FWIOBYTVACL:0"]
MA_PER_CHANNEL = 20          # course model: 20 mA per colour channel at 255


class Led:
    def __init__(self, main):
        c = read(main, "io/ledstrip.c")
        h = read(main, "io/ledstrip.h")
        self.dirs = chars(c, "directionCodes[")
        self.funcs = chars(c, "baseFunctionCodes[")
        self.ovls = chars(c, "overlayCodes[")
        self.chunk = define(c, "CHUNK_BUFFER_SIZE")
        self.ncolors = define(h, "LED_CONFIGURABLE_COLOR_COUNT")
        self.off = {k: define(h, f"LED_{k}_OFFSET") for k in ("POS", "FUNCTION", "OVERLAY", "COLOR", "DIRECTION")}
        self.xoff, self.yoff = define(h, "LED_X_BIT_OFFSET"), define(h, "LED_Y_BIT_OFFSET")
        names = enum_names(h, "COLOR_BLACK")
        hsv = dict((m[0], tuple(map(int, m[1:]))) for m in
                   re.findall(r"\[(COLOR_\w+)\]\s*=\s*\{\s*(\d+),\s*(\d+),\s*(\d+)\}", c_block(c, "const hsvColor_t hsv[]")))
        self.palette = [hsv.get(n, (0, 0, 0)) for n in names[:self.ncolors]]
        self.color_names = names
        orient = re.search(r"\[LED_MODE_ORIENTATION\]\s*=\s*\{\{(.*?)\}\}", c).group(1)
        self.orientation = [names.index(t.strip()) for t in orient.split(",")]
        disarmed = re.search(r"\[LED_SCOLOR_DISARMED\]\s*=\s*(COLOR_\w+)", c).group(1)
        self.disarmed = names.index(disarmed)

    def parse(self, text):
        """parseLedStripConfig(): chunks split by , : : : ; a chunk longer than CHUNK_BUFFER_SIZE-1 fails."""
        seps, out, rest = [",", ":", ":", ":", ""], [], text
        for sep in seps:
            chunk = ""
            while rest and rest[0] != sep and len(chunk) < self.chunk - 1:
                chunk, rest = chunk + rest[0], rest[1:]
            if (rest[:1] if sep else rest[:1]) != sep:
                return None
            rest = rest[1:]
            out.append(chunk)
        x, y = atoi(out[0]) & 0xF, atoi(out[1]) & 0xF
        d = sum(1 << i for i, ch in enumerate(self.dirs) if ch in out[2])
        fn = ov = 0
        for ch in out[3]:
            if ch in self.funcs:
                fn = self.funcs.index(ch)        # every base letter overwrites: the last one wins
            if ch in self.ovls:
                ov |= 1 << self.ovls.index(ch)
        col = atoi(out[4])
        col = 0 if col >= self.ncolors else col
        o = self.off
        return (((x << self.xoff) | (y << self.yoff)) << o["POS"] | fn << o["FUNCTION"] | ov << o["OVERLAY"]
                | col << o["COLOR"] | d << o["DIRECTION"])

    def fields(self, p):
        o = self.off
        return {"x": (p >> (o["POS"] + self.xoff)) & 0xF, "y": (p >> (o["POS"] + self.yoff)) & 0xF,
                "fn": (p >> o["FUNCTION"]) & 0xF, "ov": (p >> o["OVERLAY"]) & 0x3FF,
                "col": (p >> o["COLOR"]) & 0xF, "dir": (p >> o["DIRECTION"]) & 0x3F}

    def text(self, p):
        """generateLedConfig(): directions in table order, the base function first, then the overlays."""
        f = self.fields(p)
        dirs = "".join(ch for i, ch in enumerate(self.dirs) if f["dir"] & (1 << i))
        fns = self.funcs[f["fn"]] + "".join(ch for i, ch in enumerate(self.ovls) if f["ov"] & (1 << i))
        return f"{f['x']},{f['y']}:{dirs}:{fns}:{f['col']}"

    def status_hsv(self, p, battery_pct):
        """applyLedFixedLayers() for STATUS, disarmed, no flight mode active; overlays are not drawn."""
        f = self.fields(p)
        code = self.funcs[f["fn"]]
        if code == "C":
            return self.palette[f["col"]]
        if code == "F":                                   # ORIENTATION colour of the first direction bit, N,E,S,W,U,D
            for i in range(len(self.dirs)):
                if f["dir"] & (1 << i):
                    return self.palette[self.orientation[i]]
            return self.palette[0]
        if code == "A":
            return self.palette[self.disarmed]
        if code in "LS":                                  # HSV(RED) shifted by max(scaleRange(pct, 0, 100, -30, 120), 0)
            red = self.palette[self.color_names.index("COLOR_RED")]
            return ((red[0] + max(scale(battery_pct, 0, 100, -30, 120), 0)) % 360, red[1], red[2])
        return self.palette[0]


def atoi(s):
    m = re.match(r"\s*([+-]?\d+)", s)
    return int(m.group(1)) if m else 0


def scale(x, a0, a1, b0, b1):
    """scaleRange() of common/maths.c (integer division truncates toward zero)."""
    num = (b1 - b0) * (x - a0)
    return int(num / (a1 - a0)) + b0


def hsv_to_rgb(h, s, v):
    """hsvToRgb24(): saturation is inverted, S = 0 is the pure colour."""
    sat = 255 - s
    if sat == 0:
        return v, v, v
    base = ((255 - sat) * v) >> 8
    k, r = h // 60, h % 60
    up = (v - base) * (h if k == 0 else r) // 60 + base
    down = (v - base) * (60 - r) // 60 + base
    return [(v, up, base), (down, v, base), (base, v, up), (base, down, v), (up, base, v), (v, base, down)][k]


def current_ma(rgb):
    return sum(rgb) * MA_PER_CHANNEL / 255


def step1(led):
    print("== Step 1. led lines")
    packed = []
    for i, line in enumerate(LAYOUT):
        p = led.parse(line)
        packed.append(p)
        if i in (3, 4, 10):
            print(f"led {i} {line:<16} -> 0x{p:08X}  prints 'led {i} {led.text(p)}'")
    n = next((i for i, p in enumerate(packed) if p == 0), len(packed))
    print(f"strip length = {n} (updateLedCount stops at the first all-zero entry; led {n} {LAYOUT[n]} is that terminator)")
    for line in TRAPS:
        p = led.parse(line)
        print(f"  {line:<22} -> " + ("PARSE ERROR (cliShowParseError)" if p is None
                                      else f"'{led.text(p)}'  packed 0x{p:08X}"))
    return packed[:n]


def step2(led, packed, battery=100):
    print("\n== Step 2. STATUS colours, disarmed, battery 100 % (overlays not drawn)")
    total, rows = 0.0, []
    for i, p in enumerate(packed):
        hsv = led.status_hsv(p, battery)
        rgb = hsv_to_rgb(*hsv)
        ma = current_ma(rgb)
        total += ma
        rows.append((led.fields(p), rgb))
        f = led.fields(p)
        dirs = "".join(ch for k, ch in enumerate(led.dirs) if f["dir"] & (1 << k))
        if i in (3, 4, 6, 8):
            print(f"  led {i}: fn {led.funcs[f['fn']]} dirs {dirs:<2} hsv {hsv} -> rgb {rgb}   {ma:.1f} mA")
    print(f"  total {total:.0f} mA (model, {MA_PER_CHANNEL} mA per channel at 255)")
    for pct in (20, 60):
        hsv = led.status_hsv(led.parse("7,8::L:0"), pct)
        print(f"  L function at battery {pct:3d} %: hue {hsv[0]:3d} -> rgb {hsv_to_rgb(*hsv)}")
    xs = [led.fields(p)["x"] for p in packed]
    ys = [led.fields(p)["y"] for p in packed]
    # updateDimensions()
    east, west = ((min(xs) + max(xs)) // 2 + 1, (min(xs) + max(xs) - 1) // 2) if min(xs) < max(xs) else (7, 6)
    south, north = ((min(ys) + max(ys)) // 2 + 1, (min(ys) + max(ys) - 1) // 2) if min(ys) < max(ys) else (7, 6)
    print(f"quadrants (updateDimensions): north y<={north}, south y>={south}, west x<={west}, east x>={east}")
    return rows


def step3():
    print("\n== Step 3. Current budget, all WHITE")
    for n, b in ((10, 100), (32, 100), (32, 30)):
        v = 255 * b // 100                                # scaledLed.v = v * brightness / 100, integer
        rgb = hsv_to_rgb(0, 255, v)
        ma = n * current_ma(rgb)
        print(f"  {n} LEDs all WHITE, brightness {b:3d} % -> rgb {rgb} -> {ma:6.0f} mA ({ma * 5 / 1000:.2f} W at 5 V)")
    white = hsv_to_rgb(0, 255, 255)
    print(f"  GRBW (SK6812 RGBW) white at 100 %: R,G,B + W=min(r,g,b) all on -> "
          f"{current_ma(white) + MA_PER_CHANNEL * min(white) / 255:.0f} mA per LED in the model")
    bec, other, strip = 2000, 900, 32 * current_ma(white)
    print(f"  budget: BEC {bec / 1000:.1f} A - other 5 V loads {other / 1000:.1f} A - strip {strip:.0f} mA = "
          f"{bec - other - strip:.0f} mA for 32 LEDs at 100 % -> separate 5 V BEC")


def step4(bt, bt2):
    print("\n== Step 4. beeper and beacon masks")
    off = 0
    for cmd in ("-GYRO", "-ON_USB", "-RX", "-ARM"):
        off, msg = bt.command(cmd, off, bt.allowed_all())
        print(f"    'beeper {cmd}' -> {msg}")
    print(f"  beeper_off_flags = 0x{off:08X} -> off: {bt.decode(off)}")
    beacon_allowed = bt.flag["BEEPER_RX_LOST"] | bt.flag["BEEPER_RX_SET"]
    boff = beacon_allowed                                 # DEFAULT_DSHOT_BEACON_OFF_FLAGS: both off
    boff, msg = bt.command("RX_LOST", boff, beacon_allowed)
    print(f"    'beacon RX_LOST' -> {msg}")
    print(f"  dshotBeaconOffFlags = 0x{boff:08X} -> beacon fires on: "
          f"{[n for n in ('RX_LOST', 'RX_SET') if not boff & bt.flag[bt.mode_of(n)]]}")
    print(f"  decode 0x00800000: {bt.decode(0x00800000)}")
    if bt2:
        a, b = [n for _, _, _, n in bt.table], [n for _, _, _, n in bt2.table]
        bit = lambda t: t.flag["BEEPER_ARMING_GPS_NO_FIX"].bit_length() - 1  # noqa: E731
        print(f"  2025.12: removed {[n for n in a if n not in b]}, added {[n for n in b if n not in a]}; "
              f"ARMING_GPS_NO_FIX bit {bit(bt)} -> {bit(bt2)}")


def timeline(bt, *, armed_until=None, disarm_at=None, rx_lost_from, switch=False, until=6000, beacon="RX_LOST",
             boot_at=-60000):
    """Model of failsafeUpdateState() + beeperUpdate() every 10 ms. rx_lost_from: the moment the firmware decided
    the link is lost (receivingRxData false). armed_until: armed up to that time (None = never armed).
    boot_at: power-up, a minute before 0 s; until a disarm, the last-disarm and last-beacon times are the boot."""
    ctx = Ctx(beacon_off=bt.flag["BEEPER_RX_SET"] if beacon == "RX_LOST" else bt.flag["BEEPER_RX_LOST"],
              last_disarm=boot_at if disarm_at is None else disarm_at)
    bp = Beeper(bt, ctx)
    bp.last_beacon = boot_at
    for now in range(0, until, 10):
        armed = armed_until is not None and (disarm_at is None or now < disarm_at)
        was_armed = armed_until is not None and disarm_at is not None and now >= disarm_at
        ctx.motors_running = armed
        ctx.switch = switch
        lost = rx_lost_from is not None and now >= rx_lost_from
        if lost and (armed or was_armed):                 # the 4.5 RX_LOST condition
            bp.beeper("BEEPER_RX_LOST", now)
        bp.update(now)
    return bp


def fmt(times, n):
    s = [round(t / 1000, 2) for t in times[:n]]
    return f"{s}" + (" ..." if len(times) > n else "")


def step5(bt):
    print("\n== Step 5. RX_LOST and the DShot beacon in time (10 ms ticks, 4.5 beeperUpdate(), beacon RX_LOST on)")
    a = timeline(bt, rx_lost_from=0)
    print(f"  A) never armed since power-up, TX off at 0 s: buzzer starts {len(a.on_times)} times, "
          f"DShot beacons {len(a.beacons)}")
    b = timeline(bt, armed_until=1000, disarm_at=1000, rx_lost_from=1500)
    print(f"  B) armed 0 s, disarmed 1.0 s, TX off 1.5 s: buzzer on at {fmt(b.on_times, 5)} s")
    print(f"     DShot beacon at {fmt([t for t, _ in b.beacons], 5)} s "
          f"(guard {bt.guard} ms after disarm, interval > {bt.rxloss_interval} ms)")
    c = timeline(bt, armed_until=6000, rx_lost_from=1500)
    print(f"  C) armed and TX off at 1.5 s (stays armed in this model): buzzer {len(c.on_times)} starts, "
          f"DShot beacons {len(c.beacons)} (motors running)")
    d = timeline(bt, switch=True, rx_lost_from=None, beacon="RX_SET")
    print(f"  D) BEEPER switch on at 0 s, disarmed: buzzer on at {fmt(d.on_times, 8)} s")
    print(f"     DShot beacon at {fmt([t for t, _ in d.beacons], 6)} s (beacon RX_SET on, interval > {bt.mode_interval} ms)")


def write_svg(path, rows):
    cell, out = 24, []
    for f, (r, g, b) in rows:
        out.append(f'<circle cx="{f["x"] * cell + cell}" cy="{f["y"] * cell + cell}" r="9" '
                   f'fill="rgb({r},{g},{b})" stroke="#888"/>')
    size = 17 * cell
    Path(path).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}">'
                          f'<rect width="{size}" height="{size}" fill="#222"/>{"".join(out)}</svg>\n')
    print(f"\nwrote {path} (16x16 grid, nose at the top)")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("main45", help="src/main of a Betaflight 4.5 tree")
    ap.add_argument("main2025", nargs="?", help="src/main of a Betaflight 2025.12 tree (for step 4 only)")
    ap.add_argument("--svg", help="also draw the layout with its STATUS colours into this SVG file")
    args = ap.parse_args()
    led = Led(args.main45)
    bt = BeeperTables(args.main45)
    bt2 = BeeperTables(args.main2025) if args.main2025 else None
    packed = step1(led)
    rows = step2(led, packed)
    step3()
    step4(bt, bt2)
    step5(bt)
    if args.svg:
        write_svg(args.svg, rows)


if __name__ == "__main__":
    sys.exit(main())

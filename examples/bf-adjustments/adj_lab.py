#!/usr/bin/env python3
"""bf-adjustments lab: a Python model of Betaflight in-flight adjustments, read from the firmware source.

Usage:  python3 adj_lab.py <betaflight>/src/main

It reads the tables it needs from the source tree (the adjustment enum, defaultAdjustmentConfigs[],
the OSD labels, the PID and rate defaults, the RX check limits) and stops with an error if a piece of
firmware logic it copies has changed. Then it replays steps 1-6 of the lesson:
1 the function table, 2 step mode on a momentary switch, 3 absolute mode on a pot, 4 select mode,
5 the VTX on a switch, 6 the save-settings stick gesture.
Nothing is written to disk. Standard library only.
"""
import re
import sys
from pathlib import Path


def read(src, rel):
    p = src / rel
    if not p.is_file():
        sys.exit(f"not found: {p} (give the src/main folder of a Betaflight checkout)")
    return p.read_text(encoding="utf-8", errors="replace")


def must(text, snippet, where):
    """The model copies this piece of firmware logic; stop if the source no longer has it."""
    if snippet not in text:
        sys.exit(f"{where}: expected firmware code not found: {snippet!r}; the model needs updating")


def c_div(a, b):
    """Integer division as C does it: truncates toward zero (Python // rounds toward minus infinity)."""
    q = abs(a) // abs(b)
    return q if (a >= 0) == (b >= 0) else -q


def constrain(v, lo, hi):
    return max(lo, min(hi, v))


SRC = Path(sys.argv[1]).expanduser() if len(sys.argv) > 1 else None
if SRC is None or not SRC.is_dir():
    sys.exit(__doc__.split("\n\n")[1])

adj_h = read(SRC, "fc/rc_adjustments.h")
adj_c = read(SRC, "fc/rc_adjustments.c")

# ---- the enum and the slot table --------------------------------------------------------------
body = re.search(r"typedef enum \{(.*?)\}\s*adjustmentFunction_e;", adj_h, re.S).group(1)
ENUM = [n for n in re.findall(r"ADJUSTMENT_(\w+)", body)]
assert ENUM[0] == "NONE" and ENUM[-1] == "FUNCTION_COUNT", ENUM
ENUM = ENUM[:-1]                                  # NONE .. last function; FUNCTION_COUNT = len(ENUM)

table = re.search(r"defaultAdjustmentConfigs\[ADJUSTMENT_FUNCTION_COUNT - 1\] = \{(.*?)\n\};", adj_c, re.S)
must(adj_c, "defaultAdjustmentConfigs[ADJUSTMENT_FUNCTION_COUNT - 1]", "rc_adjustments.c")
SLOTS = []                                        # index = CLI function number - 1
for fn, mode, data in re.findall(r"\.adjustmentFunction = ADJUSTMENT_(\w+),\s*\.mode = ADJUSTMENT_MODE_(\w+),"
                                 r"\s*\.data = \{ \.\w+ = ([^}]+?) \}", table.group(1)):
    SLOTS.append((fn, mode, data.strip()))
N_SLOTS = len(ENUM) - 1                           # array size ADJUSTMENT_FUNCTION_COUNT - 1
must(adj_c, "#define ADJUSTMENT_FUNCTION_CONFIG_INDEX_OFFSET 1", "rc_adjustments.c")

labels = re.search(r"adjustmentLabels\[\] = \{(.*?)\};", adj_c, re.S).group(1)
LABELS = re.findall(r'"([^"]*)"', labels)         # label of enum value f is LABELS[f - 1]

cli_c = read(SRC, "cli/cli.c")
must(cli_c, "if (val >= 0 && val < ADJUSTMENT_FUNCTION_COUNT) {\n                    ar->adjustmentConfig = val;",
     "cli.c")


def slot(cli_number):
    """What adjrange's function number really selects (calcActiveAdjustmentRanges: number - 1)."""
    i = cli_number - 1
    if 0 <= i < len(SLOTS):
        return SLOTS[i]
    return ("NONE", "STEP", "0")                  # static array, the rest is zero-filled


print("== 1. function table")
print(f"enum adjustmentFunction_e: {len(ENUM)} names, ADJUSTMENT_FUNCTION_COUNT = {len(ENUM)}")
print(f"defaultAdjustmentConfigs[]: {N_SLOTS} slots, {len(SLOTS)} initialised; CLI accepts 0..{len(ENUM) - 1}")
first_diff = next(n for n in range(1, N_SLOTS + 1) if slot(n)[0] != ENUM[n])
print(f"   1..{first_diff - 2}: CLI number = enum value")
print(" CLI | slot function                     | mode   | data | enum value")
for n in range(first_diff - 1, N_SLOTS + 1):
    fn, mode, data = slot(n)
    shown = fn if n <= len(SLOTS) else "NONE (zero-filled)"
    note = "" if fn == ENUM[n] else "  <- CLI != enum"
    print(f" {n:3d} | {shown:33s} | {mode:6s} | {data:>4s} | {ENUM.index(fn):2d}{note}")
in_slots = {s[0] for s in SLOTS}
print("not reachable from adjrange:", [f for f in ENUM[1:] if f not in in_slots])

# ---- defaults the runs start from -------------------------------------------------------------
pid_h = read(SRC, "flight/pid.h")
PID = {ax: [int(x) for x in re.search(rf"#define PID_{ax}_DEFAULT\s*\{{([^}}]*)\}}", pid_h).group(1).split(",")]
       for ax in ("ROLL", "PITCH", "YAW")}       # P, I, D, F
rate_c = read(SRC, "fc/controlrate_profile.c")
RATE_ROLL = int(re.search(r"\.rates\[FD_ROLL\] = (\d+)", rate_c).group(1))
rx_c = read(SRC, "pg/rx.c")
MINCHECK = int(re.search(r"\.mincheck = (\d+)", rx_c).group(1))
MAXCHECK = int(re.search(r"\.maxcheck = (\d+)", rx_c).group(1))
MIDRC = 1500                                      # RX_MID_USEC
must(rx_c, ".midrc = RX_MID_USEC", "pg/rx.c")

# ---- step mode (processStepwiseAdjustments) ---------------------------------------------------
must(adj_c, "#define RESET_FREQUENCY_2HZ (1000 / 2)", "rc_adjustments.c")
must(adj_c, "if (rcData[channelIndex] > rxConfig()->midrc + 200) {", "rc_adjustments.c")
must(adj_c, "} else if (rcData[channelIndex] < rxConfig()->midrc - 200) {", "rc_adjustments.c")
must(adj_c, "beeperConfirmationBeeps(delta > 0 ? 2 : 1);", "rc_adjustments.c")
osd_c = read(SRC, "osd/osd_elements.c")
must(osd_c, 'tfp_sprintf(element->buff, "%s: %3d", name, getAdjustmentsRangeValue());', "osd_elements.c")
RESET_MS = 500

state = {"p_roll": PID["ROLL"][0], "d_roll": PID["ROLL"][2], "d_pitch": PID["PITCH"][2], "roll_srate": RATE_ROLL}


def apply_step(fn, delta):
    """applyStepAdjustment for the functions used here; returns the value the OSD shows."""
    if fn == "PITCH_ROLL_D":                      # pitch first, then falls through to roll
        state["d_pitch"] = constrain(state["d_pitch"] + delta, 0, 200)
        state["d_roll"] = constrain(state["d_roll"] + delta, 0, 200)
        return state["d_roll"]
    if fn == "ROLL_P":
        state["p_roll"] = constrain(state["p_roll"] + delta, 0, 200)
        return state["p_roll"]
    raise ValueError(fn)


def run_step(aux4_at, t_end):
    """adjrange 0 0 1 900 1300 8 3 0 0, AUX2 held at 1000 (range active), AUX4 given by aux4_at(t)."""
    fn = slot(8)[0]
    st = {"timeoutAt": 0, "ready": True}
    for now in range(0, t_end, 10):               # one call per 10 ms tick
        rc = aux4_at(now)
        if now >= st["timeoutAt"]:
            st["timeoutAt"], st["ready"] = now + RESET_MS, True
        if rc > MIDRC + 200:
            delta = 1
        elif rc < MIDRC - 200:
            delta = -1
        else:
            st["ready"], st["timeoutAt"] = True, now + RESET_MS   # centre re-arms at once
            continue
        if not st["ready"]:
            continue
        shown = apply_step(fn, delta)
        st["ready"] = False
        print(f"t={now:5d} ms  AUX4={rc}  d_pitch={state['d_pitch']} d_roll={state['d_roll']}  "
              f"beep {2 if delta > 0 else 1} short  OSD '{LABELS[ENUM.index(fn) - 1]}: {shown:3d}'")


def taps(now):
    if 200 <= now < 400 or 700 <= now < 900 or 1200 <= now < 2800:   # two taps, then a 1.6 s hold
        return 2000
    if 3200 <= now < 3800:                                           # hold down 0.6 s
        return 1000
    return 1500


print("\n== 2. step mode: adjrange 0 0 1 900 1300 8 3 0 0 (AUX2 low, momentary AUX4)")
print(f"start: d_pitch={state['d_pitch']} d_roll={state['d_roll']} (PID_PITCH/ROLL_DEFAULT D)")
run_step(taps, 4500)
for rc in (MIDRC + 200, MIDRC + 201, MIDRC - 200, MIDRC - 201):
    d = 1 if rc > MIDRC + 200 else -1 if rc < MIDRC - 200 else 0
    print(f"threshold check: AUX4={rc} us -> {'+1' if d > 0 else '-1' if d < 0 else 'no change'}")

# ---- absolute mode (processContinuosAdjustments, centre != 0) ---------------------------------
must(adj_c, "int value = (((rcData[channelIndex] - PWM_RANGE_MIDDLE) * adjustmentRange->adjustmentScale) / "
            "(PWM_RANGE_MIDDLE - PWM_RANGE_MIN)) + adjustmentRange->adjustmentCenter;", "rc_adjustments.c")
must(read(SRC, "rx/rx.h"), "extern float rcData[", "rx/rx.h")


def absolute(rc, centre, scale, integer=False):
    """rcData is float: the whole sum is float and int() drops the fraction toward zero at the end.
    integer=True shows what cutting the quotient first (integer maths) would give."""
    if integer:
        return c_div((rc - 1500) * scale, 500) + centre
    return int((rc - 1500) * scale / 500 + centre)


print("\n== 3. absolute mode: adjrange 1 0 2 1700 2100 14 4 67 20 (AUX3 high, pot on AUX5)")
assert slot(14)[0] == "ROLL_RATE" and slot(18)[0] == "ROLL_P"
for rc in (1000, 1251, 1500, 1749, 2000):
    v = constrain(absolute(rc, RATE_ROLL, 20), 0, 255)
    print(f"pot {rc} us -> roll_srate {v}  (integer quotient first would give {absolute(rc, RATE_ROLL, 20, integer=True)})")
print("ROLL_P pot, adjrange 2 0 2 1700 2100 18 4 45 15:",
      {rc: constrain(absolute(rc, 45, 15), 0, 200) for rc in (1000, 1500, 2000)})
last = 0                                          # continuosAdjustmentState.lastRcData
for frame, (aux3, pot) in enumerate([(1000, 1900), (2000, 1900)], 1):
    if 1700 <= aux3 < 2100:                       # isRangeActive
        if pot != last:
            state["roll_srate"] = constrain(absolute(pot, RATE_ROLL, 20), 0, 255)
            last = pot
        print(f"frame {frame}: AUX3={aux3} pot={pot} -> applied roll_srate={state['roll_srate']}")
    else:
        last = 0
        print(f"frame {frame}: AUX3={aux3} pot={pot} -> range inactive, value stays {state['roll_srate']}")

# ---- select mode ------------------------------------------------------------------------------
must(adj_c, "const uint16_t rangeWidth = (2100 - 900) / switchPositions;", "rc_adjustments.c")
must(adj_c, "const uint8_t position = (constrain(rcData[channelIndex], 900, 2100 - 1) - 900) / rangeWidth;",
     "rc_adjustments.c")
must(adj_c, "changeOsdProfileIndex(position+1);", "rc_adjustments.c")


def position(rc, n):
    return (constrain(rc, 900, 2099) - 900) // (1200 // n)


print("\n== 4. select mode")
PTS = (988, 1299, 1300, 1500, 1699, 1700, 2012)
n_rate = int(slot(12)[2])
print(f"{'RATE_PROFILE (' + str(n_rate) + ')':34s} width {1200 // n_rate} us:", {r: position(r, n_rate) for r in PTS})
print(f"{'RATE_PROFILE rate_6pos_switch=ON':34s} width {1200 // 6} us:", {r: position(r, 6) for r in PTS})
n_osd = int(slot(29)[2])
assert slot(29)[0] == "OSD_PROFILE"
print(f"{'OSD_PROFILE -> osd_profile':34s} width {1200 // n_osd} us:", {r: position(r, n_osd) + 1 for r in PTS})

# ---- VTX on a switch (vtxUpdateActivatedChannel + vtxGetSettings) -----------------------------
vc = read(SRC, "io/vtx_control.c")
must(vc, "&& index != lastIndex) {", "vtx_control.c")
must(vc, "if (!locked) {", "vtx_control.c")
must(vc, "if (ARMING_FLAG(ARMED)) {\n        locked = 1;", "vtx_control.c")
vx = read(SRC, "io/vtx.c")
must(vx, "settings.lowPowerDisarm == VTX_LOW_POWER_DISARM_UNTIL_FIRST_ARM && !ARMING_FLAG(WAS_EVER_ARMED)", "vtx.c")
vt = read(SRC, "drivers/vtx_table.h")
DEF_BAND, DEF_CH, DEF_POWER = (int(re.search(rf"#define VTX_TABLE_DEFAULT_{k}\s+(\d+)", vt).group(1))
                               for k in ("BAND", "CHANNEL", "POWER"))
MW = {1: 25, 2: 100, 3: 400}                      # the course's 3-level vtxtable


class Vtx:
    def __init__(self, slots):
        self.slots = slots                        # (aux index, band, channel, power, start, end)
        self.band, self.ch, self.power = DEF_BAND, DEF_CH, DEF_POWER   # vtxSettingsConfig defaults
        self.locked, self.last, self.armed, self.ever = False, -1, False, False

    def update(self, aux):                        # aux: {aux index: us}
        if self.armed:
            self.locked = True
        for i, (a, band, ch, pw, lo, hi) in enumerate(self.slots):
            if lo <= aux[a] < hi and i != self.last:
                self.last = i
                if not self.locked:
                    self.band = band or self.band
                    self.ch = ch or self.ch
                if pw > 0:
                    self.power = pw
                break

    def line(self, what):
        sent = self.power if (self.armed or self.ever) else DEF_POWER   # vtx_low_power_disarm = UNTIL_FIRST_ARM
        print(f"{what:40s} cfg band={self.band} ch={self.ch} power={self.power}  -> sent {MW[sent]} mW  "
              f"locked={self.locked}")


def step(v, what, aux, arm=None):
    if arm:
        v.armed = v.ever = True
    v.update(aux)
    v.line(what)


print("\n== 5. VTX on a switch (25/100/400 mW, vtx_low_power_disarm = UNTIL_FIRST_ARM)")
print("vtx 0 3 0 0 1 900 1300 / vtx 1 3 0 0 2 1300 1700 / vtx 2 3 0 0 3 1700 2100 / vtx 3 4 5 1 0 1700 2100")
POWER = [(3, 0, 0, 1, 900, 1300), (3, 0, 0, 2, 1300, 1700), (3, 0, 0, 3, 1700, 2100)]
v = Vtx(POWER + [(4, 5, 1, 0, 1700, 2100)])
step(v, "boot, AUX4 high, AUX5 low", {3: 2000, 4: 1000})
step(v, "arm", {3: 2000, 4: 1000}, arm=True)
step(v, "AUX4 mid in flight", {3: 1500, 4: 1000})
step(v, "AUX5 high in flight (band R ch1 slot)", {3: 1500, 4: 2000})
step(v, "AUX4 low in flight", {3: 1000, 4: 2000})
print("slot 3 (AUX5) is skipped only while it is lastIndex; called every RX frame, two active slots "
      "alternate (band locked here)")
print("\n--- same table, band slot moved to index 0: vtx 0 4 5 1 0 1700 2100 ---")
v = Vtx([(4, 5, 1, 0, 1700, 2100)] + POWER)
step(v, "boot, AUX5 high (disarmed)", {3: 2000, 4: 2000})
step(v, "arm", {3: 2000, 4: 2000}, arm=True)
step(v, "AUX5 high in flight", {3: 2000, 4: 2000})

# ---- save sticks (processRcStickPositions) ----------------------------------------------------
rcc = read(SRC, "fc/rc_controls.c")
must(rcc, "if (rcSticks == THR_LO + YAW_LO + PIT_LO + ROL_HI) {\n        saveConfigAndNotify();", "rc_controls.c")
must(rcc, "case THR_LO + YAW_LO + PIT_CE + ROL_HI:\n        // ROLL right -> PID profile 3", "rc_controls.c")


def zone(us):
    return "LO" if us <= MINCHECK else "HI" if us >= MAXCHECK else "CE"   # > mincheck / < maxcheck


print(f"\n== 6. save sticks (min_check {MINCHECK}, max_check {MAXCHECK})")
for t, y, p, r, armed in [(1000, 1000, 1000, 2000, False), (1000, 1000, 1000, 2000, True),
                          (1000, 1000, 1060, 2000, False)]:
    key = (zone(t), zone(y), zone(p), zone(r))
    if armed:
        res = "ignored: armed"
    elif key == ("LO", "LO", "LO", "HI"):
        res = "SAVE (saveConfigAndNotify: writeEEPROM, readEEPROM, 1 beep)"
    elif key == ("LO", "LO", "CE", "HI"):
        res = "PID profile 3"
    else:
        res = "no command"
    print(f"T{t} Y{y} P{p} R{r} armed={armed} -> {res}")

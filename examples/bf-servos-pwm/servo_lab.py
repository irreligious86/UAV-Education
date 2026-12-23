#!/usr/bin/env python3
"""bf-servos-pwm lab: a Python model of Betaflight servo outputs on a real board, read from the source.

Usage:  python3 servo_lab.py <config>/configs/SPEEDYBEEF405V4/config.h <betaflight-4.5>/src/main

The first argument is a board config from the betaflight/config repository (branch 4.5-config), the
second the src/main folder of a Betaflight 4.5 checkout. The script reads the board's TIMER_PIN_MAPPING
and the STM32F4 fullTimerHardware[] table and repeats timerGetByTagAndIndex(), servoDevInit(),
writeServos(), servoTable() and servoMixer() with C integer arithmetic, for steps 1-6 of the lesson:
1 the timer map, 2 the pads that can drive a 50 Hz servo next to DShot600, 3 what each output carries,
4 the gimbal pulse in CAMSTAB, 5 smix on an airplane mixer, 6 the servo frame rate.
It stops with an error if a piece of firmware logic it copies is no longer in the source.
Standard library only; nothing is written to disk.
"""
import re
import sys
from pathlib import Path


def read(p):
    if not p.is_file():
        sys.exit(f"not found: {p} (give a board config.h and the src/main folder of a Betaflight 4.5 checkout)")
    return p.read_text(encoding="utf-8", errors="replace")


def must(text, snippet, where):
    if snippet not in text:
        sys.exit(f"{where}: expected firmware code not found: {snippet!r}; the model needs updating")


def c_div(a, b):
    """C integer division truncates toward zero."""
    q = abs(a) // abs(b)
    return q if (a >= 0) == (b >= 0) else -q


def constrain(v, lo, hi):
    return max(lo, min(hi, v))


if len(sys.argv) != 3:
    sys.exit(__doc__.split("\n\n")[1])
CFG = Path(sys.argv[1]).expanduser()
SRC = Path(sys.argv[2]).expanduser()
cfg = read(CFG)
if not (SRC / "flight/servos.c").is_file():
    sys.exit(f"not found: {SRC / 'flight/servos.c'} (give the src/main folder of a Betaflight 4.5 checkout)")


def src(rel, alt=None):
    p = SRC / rel
    if not p.is_file() and alt:                   # 2025.12 moved the STM32 drivers to src/platform/STM32
        p = SRC.parent / alt
    return read(p)


def pin(name):                                    # PB6 -> B06
    return f"{name[1]}{int(name[2:]):02d}"


# ---- the board ---------------------------------------------------------------------------------
board = re.search(r"#define BOARD_NAME\s+(\w+)", cfg).group(1)
mcu = re.search(r"#define FC_TARGET_MCU\s+(\w+)", cfg).group(1)
if mcu != "STM32F405":
    sys.exit(f"{board}: {mcu} boards are not modelled; the timer clocks and table here are for STM32F405")
bitbang = re.search(r"#define DEFAULT_DSHOT_BITBANG\s+(\w+)", cfg)
bitbang = bitbang.group(1) if bitbang else "DSHOT_BITBANG_AUTO"
PINS = {}                                         # pin -> resource names, in config order
for name, p in re.findall(r"#define (\w+)_PIN\s+(P[A-H]\d+)", cfg):
    PINS.setdefault(p, []).append(name)
MAPPING = [(int(i), p, int(o), int(d)) for i, p, o, d in
           re.findall(r"TIMER_PIN_MAP\(\s*(\d+),\s*(P[A-H]\d+),\s*(\d+),\s*(-?\d+)\)", cfg)]
serial_rx = re.search(r"#define SERIALRX_UART\s+SERIAL_PORT_U?S?ART(\d+)", cfg)
RX_UART_PIN = re.search(rf"#define UART{serial_rx.group(1)}_RX_PIN\s+(P[A-H]\d+)", cfg).group(1) if serial_rx else None

# ---- fullTimerHardware[] for an F405 (a tiny preprocessor for its #if blocks) ------------------
timer_c = src("drivers/stm32/timer_stm32f4xx.c", "platform/STM32/timer_stm32f4xx.c")
DEFINED = {"STM32F40_41xxx", "USE_TIMER_MGMT"}


def cond(expr):
    expr = re.sub(r"defined\s*\(\s*(\w+)\s*\)", lambda m: str(m.group(1) in DEFINED), expr)
    expr = expr.replace("!", " not ").replace("&&", " and ").replace("||", " or ")
    if not re.fullmatch(r"[\s()TrueFalsnotad]+", expr):
        sys.exit(f"timer_stm32f4xx.c: cannot evaluate #if {expr!r}")
    return eval(expr, {"__builtins__": {}})


table = re.search(r"fullTimerHardware\[FULL_TIMER_CHANNEL_COUNT\] = \{(.*?)\n\};", timer_c, re.S).group(1)
ROWS, stack = [], [True]
for line in table.splitlines():
    s = line.strip()
    if s.startswith("#if"):
        stack.append(stack[-1] and cond(s[3:]))
    elif s.startswith("#else"):
        stack[-1] = stack[-2] and not stack[-1]
    elif s.startswith("#endif"):
        stack.pop()
    elif stack[-1]:
        m = re.match(r"DEF_TIM\((TIM\d+),\s*(CH\dN?),\s*(P[A-H]\d+)", s)
        if m:
            ROWS.append((m.group(3), m.group(1), m.group(2)))
must(timer_c, "if (tim == TIM8 || tim == TIM1 || tim == TIM9 || tim == TIM10 || tim == TIM11) {\n        return SystemCoreClock;",
     "timer_stm32f4xx.c")
CORE_HZ = 168_000_000


def clock(tim):
    return CORE_HZ if tim in ("TIM1", "TIM8", "TIM9", "TIM10", "TIM11") else CORE_HZ // 2


def timer_by_occurrence(rows, pin_name, occ):
    """timerGetByTagAndIndex(): the occ-th row of the table with this pin (occurrence counts from 1)."""
    n = 0
    for p, tim, ch in rows:
        if p == pin_name:
            n += 1
            if n == occ:
                return tim, ch
    return None


MAP = []                                          # (resource, pin, timer, channel, dmaopt)
for i, p, occ, dma in MAPPING:
    tim, ch = timer_by_occurrence(ROWS, p, occ)
    MAP.append(("/".join(PINS.get(p, ["?"])), p, tim, ch, dma))

print(f"== 1. Timer map of {board} ({mcu}), dshot_bitbang default {bitbang} ==")
print(f"{'resource':16s} pin   timer  ch       clock  dmaopt")
for res, p, tim, ch, dma in MAP:
    print(f"{res:16s} {pin(p)}   {tim:6s} {ch:5s} {clock(tim) // 1_000_000:4d} MHz   {dma:2d}")

# ---- step 2: which pads can carry a 50 Hz servo next to DShot600 on M1-M4 -------------------------
dpwm = src("drivers/dshot_dpwm.h")
must(dpwm, "#define MOTOR_DSHOT600_HZ     MHZ_TO_HZ(12)", "dshot_dpwm.h")
must(dpwm, "#define MOTOR_BITLENGTH       20", "dshot_dpwm.h")
dshot_c = src("drivers/stm32/pwm_output_dshot.c", "platform/STM32/pwm_output_dshot.c")
must(dshot_c, "lrintf((float) timerClock(timer) / getDshotHz(pwmProtocolType) + 0.01f) - 1", "pwm_output_dshot.c")
pwm_c = src("drivers/stm32/pwm_output.c", "platform/STM32/pwm_output_hw.c")
must(pwm_c, "PWM_TIMER_1MHZ / servoConfig->servoPwmRate", "pwm_output.c")
must(pwm_c, "if (!tag) {\n            break;", "pwm_output.c")
bb_c = src("drivers/stm32/dshot_bitbang.c", "platform/STM32/dshot_bitbang.c")
bb = re.search(r"bbTimerHardware\[\] = \{(.*?)\};", bb_c, re.S).group(1)
PACERS = sorted(set(re.findall(r"DEF_TIM\((TIM\d+),", bb)))

motor_tims = {tim for res, p, tim, ch, dma in MAP if res in ("MOTOR1", "MOTOR2", "MOTOR3", "MOTOR4")}
t3 = clock("TIM3")
psc_d = round(t3 / 12_000_000 + 0.01) - 1
psc_s = (t3 + 500_000) // 1_000_000 - 1           # timerGetPrescalerByDesiredHertz(1 MHz)
print(f"\n== 2. Pads for a 50 Hz servo with DShot600 on MOTOR1-4 ({', '.join(sorted(motor_tims))}) ==")
print(f"TIM3: DShot600 needs PSC {psc_d} ARR 19 (bit {20 / 12:.3f} us); a 50 Hz servo needs PSC {psc_s} "
      f"ARR {1_000_000 // 50 - 1} (frame 20 ms) -> one timer cannot do both")
print(f"{'pad/resource':16s} {'timer':6s} {'shares timer with':18s} {'timer DShot (board)':28s} dshot_bitbang = ON")
for res, p, tim, ch, dma in MAP:
    if res.startswith(("MOTOR1", "MOTOR2", "MOTOR3", "MOTOR4", "CAMERA_CONTROL")):
        continue
    others = [r for r, q, t, c, d in MAP if t == tim and r != res]

    def verdict(bitbang_on):
        if p == RX_UART_PIN:
            return "NO: UART RX pin"
        if tim in motor_tims and not bitbang_on:
            return "NO: motor DShot timer"
        if any(o.startswith("CAMERA_CONTROL") for o in others):
            return "only if CAMERA_CONTROL off"
        if bitbang_on and tim in PACERS:
            return "RISK: bitbang pacer"
        return "OK"
    print(f"{res:16s} {tim:6s} {', '.join(others) or '-':18s} {verdict(False):28s} {verdict(True)}")
print(f"(bitbang pacer timers: {', '.join(PACERS)}; serial RX: UART{serial_rx.group(1)} on {pin(RX_UART_PIN)})")

print("servoDevInit(): outputs are taken in order until the first empty SERVO resource")
for tags in (["NONE", "PB10"], ["PB15", "NONE", "PA15"]):
    active = []
    for i, t in enumerate(tags):
        if t == "NONE":
            break
        active.append(f"SERVO {i + 1}={pin(t)}")
    shown = ", ".join(f"SERVO {i + 1} {t if t == 'NONE' else pin(t)}" for i, t in enumerate(tags))
    print(f"  {shown:38s} -> active: {', '.join(active) or 'none'}")

# ---- step 3: what each output carries (writeServos) -------------------------------------------------
sv_c = src("flight/servos.c")
sv_h = src("flight/servos.h")
for snippet in ("// Two servos for SERVO_TILT, if enabled\n    if (featureIsEnabled(FEATURE_SERVO_TILT) || getMixerMode() == MIXER_GIMBAL) {\n        updateGimbalServos(servoIndex);",
                "for (int i = SERVO_PLANE_INDEX_MIN; i <= SERVO_PLANE_INDEX_MAX; i++) {\n            writeServoWithTracking(servoIndex++, i);",
                "// forward AUX to remaining servo outputs (not constrained)",
                "servo[SERVO_GIMBAL_PITCH] += (int32_t)servoParams(SERVO_GIMBAL_PITCH)->rate * attitude.values.pitch / 50;",
                "int16_t min = currentServoMixer[i].min * servo_width / 100 - servo_width / 2;",
                "servo[target] += servoDirection(target, from) * constrain(((int32_t)currentOutput[i] * currentServoMixer[i].rate) / 100, min, max);",
                "servo[i] = ((int32_t)servoParams(i)->rate * servo[i]) / 100L;",
                "if (customServoMixers(i)->rate == 0) {\n            break;",
                "currentOutput[i] = constrain(currentOutput[i] + currentServoMixer[i].speed, currentOutput[i], input[from]);"):
    must(sv_c, snippet, "servos.c")
NAMES = {}
for n, v in re.findall(r"SERVO_(\w+) = (\d+)", re.search(r"typedef enum \{([^{}]*)\}\s*servoIndex_e;", sv_h).group(1)):
    NAMES.setdefault(int(v), n)                   # first name of each index
INPUTS = [n.strip().split("=")[0].strip() for n in
          re.sub(r"//.*", "", re.search(r"enum \{([^{}]*INPUT_SOURCE_COUNT[^{}]*)\};", sv_h).group(1)).split(",") if n.strip()]
MIN_D, MID_D, MAX_D = (int(re.search(rf"#define DEFAULT_SERVO_{k}\s+(\d+)", sv_h).group(1)) for k in ("MIN", "MIDDLE", "MAX"))
CLI_MAX = int(re.search(r"#define PWM_SERVO_MAX\s+(\d+)", sv_h).group(1))

print("\n== 3. What ends up on each output ==")
print("QUADX + SERVO_TILT + CHANNEL_FORWARDING:")
print(f"   SERVO 1 <- servo[0] {NAMES[0]}; SERVO 2 <- servo[1] {NAMES[1]}; "
      "SERVO 3 <- rcData[4] = AUX1 raw, not constrained; SERVO 4 <- rcData[5] = AUX2 raw, not constrained ...")
print("CUSTOMAIRPLANE (no features):")
print("   " + "; ".join(f"SERVO {k + 1} <- servo[{i}] {NAMES[i]}" for k, i in enumerate(range(2, 6))) + " ...")

# ---- step 4: the gimbal pulse in CAMSTAB (servoTable) ---------------------------------------------
us_per_deg = 1000 / 90
rate56 = round(5 * us_per_deg)
print("\n== 4. The gimbal pulse in CAMSTAB ==")
print(f"servo: 90 deg over 1000 us -> {us_per_deg:.2f} us/deg; firmware adds rate/5 us per deg -> "
      f"rate = 5*{us_per_deg:.2f} = {rate56}")
print(" pitch |  rate 100 servo° |   rate 56  error")


def camstab(rate, pitch_deg, middle=MID_D):
    return constrain(middle + c_div(rate * pitch_deg * 10, 50), MIN_D, MAX_D)   # attitude in decidegrees


for deg in (-30, -10, 10, 20, 30):
    p100, p56 = camstab(100, deg), camstab(rate56, deg)
    print(f"  {deg:3d}° |   {p100} us {(p100 - MID_D) / us_per_deg:+5.1f}° |   {p56} us  "
          f"{(p56 - MID_D) / us_per_deg - deg:+4.1f}°")
fwd = MIN_D + (1300 - 1000) * (MAX_D - MIN_D) // 1000   # scaleRangef to the servo's min..max
print(f"forward AUX pot at 1300 us as tilt offset, pitch +10 deg, rate {rate56}: {camstab(rate56, 10, fwd)} us; "
      f"CAMSTAB off: {fwd} us")

# ---- step 5: smix (servoMixer) -------------------------------------------------------------------
I = {n: INPUTS.index(f"INPUT_{n}") for n in ("RC_ROLL", "RC_PITCH")}


def mix(rules, rc, params, reversed_=()):
    """servoMixer() for RC sources, one call; rules: (target, input, rate, speed, min, max)."""
    out = [0] * len(rules)
    servo = {}
    for i, (target, frm, rate, speed, rmin, rmax) in enumerate(rules):
        if rate == 0:
            break                                 # loadCustomServoMixer stops at the first rate 0
        smin, smax, mid, srate = params.get(target, (MIN_D, MAX_D, MID_D, 100))
        width = smax - smin
        lo, hi = c_div(rmin * width, 100) - width // 2, c_div(rmax * width, 100) - width // 2
        inp = rc[frm] - 1500
        if speed == 0:
            out[i] = inp
        elif out[i] < inp:
            out[i] = constrain(out[i] + speed, out[i], inp)
        elif out[i] > inp:
            out[i] = constrain(out[i] - speed, inp, out[i])
        sign = -1 if (target, frm) in reversed_ else 1
        servo[target] = servo.get(target, 0) + sign * constrain(c_div(out[i] * rate, 100), lo, hi)
    res = {}
    for t in {r[0] for r in rules}:
        smin, smax, mid, srate = params.get(t, (MIN_D, MAX_D, MID_D, 100))
        res[t] = constrain(c_div(srate * servo.get(t, 0), 100) + mid, smin, smax)   # + servoTable constrain
    return res, out


R, P = I["RC_ROLL"], I["RC_PITCH"]
WING = [(3, R, 100, 0, 0, 100), (3, P, 100, 0, 0, 100), (4, R, -100, 0, 0, 100), (4, P, 100, 0, 0, 100)]
print("\n== 5. smix on an airplane mixer ==")
print(f"smix 0 3 {R} 100 0 0 100 0 / smix 1 3 {P} 100 0 0 100 0 / smix 2 4 {R} -100 0 0 100 0 / smix 3 4 {P} 100 0 0 100 0")
s, _ = mix(WING, {R: 1700, P: 1300}, {})
print(f"RC roll 1700 pitch 1300 -> servo3 (SERVO 2 pad) {s[3]} us, servo4 (SERVO 3 pad) {s[4]} us")
sp = {3: (1100, 1900, 1480, 60)}
s, _ = mix(WING, {R: 1700, P: 1300}, sp)
print(f"servo 3 1100 1900 1480 60 -1, roll 1700 pitch 1300 -> servo3 {s[3]} us (rate 60 % of 0, middle 1480)")
s, _ = mix(WING, {R: 2000, P: 2000}, sp)
w = 1900 - 1100
print(f"same servo, roll 2000 pitch 2000 -> servo3 {s[3]} us (each rule clamped to +-{w // 2} = width/2, "
      f"{w}*60/100 = {w * 60 // 100}, 1480+{w * 60 // 100} = {1480 + w * 60 // 100} -> max 1900)")
s, _ = mix([(3, R, 100, 0, 30, 70)] + WING[1:], {R: 2000, P: 1500}, {})
print(f"rule min 30 max 70 (width 1000 -> limits -200..+200), roll 2000 -> servo3 {s[3]} us")
s, _ = mix(WING, {R: 1500, P: 1300}, {}, reversed_={(4, P)})
print(f"smix reverse 4 {P} r, pitch 1300 -> servo3 {s[3]} us, servo4 {s[4]} us (servo 4 pitch reversed)")
active = 0
for rule in [WING[0], (3, P, 0, 0, 0, 100)] + WING[2:]:
    if rule[2] == 0:
        break
    active += 1
print(f"rule 1 with rate 0 -> table ends there: {active} of 4 rules active")
loops, cur = 0, 0                                 # the speed branch: currentOutput moves 10 per call
while cur < 500:
    cur = constrain(cur + 10, cur, 500)
    loops += 1
print(f"speed 10, PID 8000 Hz: 0 -> 500 (1500 -> 2000 us) in {loops} loops = {loops / 8:6.1f} ms")

# ---- step 6: the frame rate ------------------------------------------------------------------------
print("\n== 6. The frame rate ==")
for hz in (333, 498):
    period = 1_000_000 // hz
    ok = "OK" if 2000 < period else "too long"
    cli = "OK" if CLI_MAX < period else f"max {CLI_MAX} us >= period"
    print(f"{hz} Hz: period {period:5d} us, ARR {period - 1:5d}; 1000-2000 us: {ok}; CLI max {cli}")

// node --test tests/js — assets/config-check.js: rules for Betaflight diff and ArduPilot .param (plan slot 47).
const test = require("node:test");
const assert = require("node:assert");
const C = require("../../assets/config-check.js");
const ids = (r) => r.results.filter((x) => x.level === "error" || x.level === "warn").map((x) => x.id).sort();

// the lab's own SITL diff (bf-setup-scratch step 7), with DShot as on hardware
const BF_GOOD = `# diff all
# Betaflight / SITL (SITL) 4.5.3
# name: SCRATCH5
feature -GPS
feature -TELEMETRY
aux 0 0 0 1700 2100 0 0
aux 1 1 1 1300 2100 0 0
aux 2 27 2 1700 2100 0 0
set motor_pwm_protocol = DSHOT600
set dshot_bidir = ON
set failsafe_switch_mode = STAGE2
set craft_name = SCRATCH5`;

test("format detection", () => {
  assert.strictEqual(C.detect(BF_GOOD), "betaflight");
  assert.strictEqual(C.detect("FRAME_CLASS,1\nFS_THR_ENABLE,1\n"), "ardupilot");
  assert.strictEqual(C.detect("FRAME_CLASS 1\nFS_THR_ENABLE 1\n"), "ardupilot");
  assert.strictEqual(C.detect("1\t1\tCOM_RC_LOSS_T\t0.5\t9\n"), "px4");
  assert.strictEqual(C.detect("# INAV/SITL 9.1.0\nset nav_rth_altitude = 3000"), "inav");
  assert.strictEqual(C.detect("hello"), null);
});

test("Betaflight: the lab's diff passes", () => {
  const r = C.check(BF_GOOD);
  assert.deepStrictEqual(ids(r), []);
  assert.ok(r.results.some((x) => x.id === "bf-arm" && x.level === "ok"));
});

test("Betaflight: the lab's SITL diff with PWM only warns about the protocol", () => {
  assert.deepStrictEqual(ids(C.check(BF_GOOD.replace("DSHOT600", "PWM"))), ["bf-proto"]);
});

test("Betaflight: defaults apply when a line is absent (STAGE1, no FAILSAFE switch)", () => {
  const r = C.check(BF_GOOD.replace("set failsafe_switch_mode = STAGE2\n", "").replace("aux 2 27 2 1700 2100 0 0\n", ""));
  assert.deepStrictEqual(ids(r), ["bf-fs-mode", "bf-fs-switch"]);
});

test("Betaflight: faults of the find-the-error items are caught", () => {
  assert.ok(ids(C.check(BF_GOOD.replace("aux 0 0 0 1700 2100", "aux 0 0 0 900 1300"))).includes("bf-arm-rest"));
  assert.ok(ids(C.check(BF_GOOD.replace(/aux 0 .*\n/, ""))).includes("bf-arm-missing"));
  assert.ok(ids(C.check(BF_GOOD + "\nset failsafe_procedure = GPS-RESCUE\nserial UART2 64 115200 57600 0 115200")).includes("bf-rescue-nogps"));
  assert.ok(!ids(C.check(BF_GOOD + "\nset failsafe_procedure = GPS-RESCUE\nserial UART3 2 115200 57600 0 115200")).includes("bf-rescue-nogps"));
  assert.ok(ids(C.check(BF_GOOD + "\nserial UART1 64 115200 57600 0 115200\nserial UART2 64 115200 57600 0 115200")).includes("bf-rx-twice"));
  assert.ok(ids(C.check(BF_GOOD + "\nresource MOTOR 4 B07\nresource LED_STRIP 1 B07")).includes("bf-pin-twice"));
  assert.ok(!ids(C.check(BF_GOOD + "\nresource MOTOR 4 B07\nresource LED_STRIP 1 NONE")).includes("bf-pin-twice"));
});

const AP_GOOD = `FRAME_CLASS,1
FRAME_TYPE,1
SERVO1_FUNCTION,33
SERVO2_FUNCTION,34
SERVO3_FUNCTION,35
SERVO4_FUNCTION,36
FS_THR_ENABLE,1
FS_THR_VALUE,975
RC3_MIN,1000
FLTMODE_CH,5
RC5_OPTION,0
ARMING_CHECK,1
BATT_MONITOR,4
BATT_LOW_VOLT,21.6
BATT_LOW_MAH,0
BATT_FS_LOW_ACT,2
MOT_THST_HOVER,0.29`;

test("ArduPilot: a sane quad passes", () => {
  const r = C.check(AP_GOOD);
  assert.strictEqual(r.kind, "ardupilot");
  assert.deepStrictEqual(ids(r), []);
  assert.ok(r.results.some((x) => x.id === "ap-motors-ok"));
});

test("ArduPilot: the three arming failures of the lab and the find-the-error faults", () => {
  assert.ok(ids(C.check(AP_GOOD.replace("RC5_OPTION,0", "RC5_OPTION,41"))).includes("ap-mode-conflict"));
  assert.ok(ids(C.check(AP_GOOD.replace("FS_THR_VALUE,975", "FS_THR_VALUE,995"))).includes("ap-fs-value"));   // 1000 <= 995 + 10
  assert.ok(ids(C.check(AP_GOOD.replace("FS_THR_VALUE,975", "FS_THR_VALUE,900"))).includes("ap-fs-value"));   // below 910
  assert.ok(ids(C.check(AP_GOOD.replace("FS_THR_ENABLE,1", "FS_THR_ENABLE,0"))).includes("ap-fs-off"));
  const twice = ids(C.check(AP_GOOD.replace("SERVO4_FUNCTION,36", "SERVO4_FUNCTION,35")));
  assert.ok(twice.includes("ap-motor-twice") && twice.includes("ap-motor-missing"));
  assert.ok(ids(C.check(AP_GOOD + "\nFENCE_ENABLE,1\nFENCE_TYPE,1\nFENCE_RADIUS,150")).includes("ap-fence-circle"));
  assert.ok(!ids(C.check(AP_GOOD + "\nFENCE_ENABLE,1\nFENCE_TYPE,3\nFENCE_RADIUS,150")).includes("ap-fence-circle"));
  assert.ok(ids(C.check(AP_GOOD.replace("BATT_LOW_VOLT,21.6", "BATT_LOW_VOLT,0"))).includes("ap-batt-fs"));
  assert.ok(ids(C.check(AP_GOOD.replace("MOT_THST_HOVER,0.29", "MOT_THST_HOVER,0.62"))).includes("ap-hover"));
  assert.ok(ids(C.check(AP_GOOD.replace("ARMING_CHECK,1", "ARMING_CHECK,0"))).includes("ap-checks-off"));
});

test("ArduPilot: space-separated files and comments parse the same", () => {
  const spaced = "# Mission Planner export\n" + AP_GOOD.replace(/,/g, " ");
  assert.deepStrictEqual(ids(C.check(spaced)), []);
});

// INAV: the lab's step 11–12 block (inav-setup-scratch), with DShot as on hardware
const INAV_GOOD = `# INAV/SITL 9.1.0
aux 0 0 0 1700 2100
aux 1 1 1 900 2100
aux 2 11 1 1300 1700
aux 3 10 1 1700 2100
set motor_pwm_protocol = DSHOT300
set failsafe_procedure = RTH
set nav_rth_altitude = 3000
set vbat_scale = 1132
set current_meter_scale = 435
set current_meter_offset = 104
set nav_mc_hover_thr = 1380
mmix 0  1.000 -1.000  1.000 -1.000
mmix 1  1.000 -1.000 -1.000  1.000
mmix 2  1.000  1.000  1.000  1.000
mmix 3  1.000  1.000 -1.000 -1.000`;

test("INAV: the lab's configuration passes", () => {
  const r = C.check(INAV_GOOD);
  assert.strictEqual(r.kind, "inav");
  assert.deepStrictEqual(ids(r), []);
});

test("INAV: defaults and faults", () => {
  assert.deepStrictEqual(ids(C.check(INAV_GOOD.replace("set failsafe_procedure = RTH\n", ""))), ["inav-fs"]);       // default LAND
  assert.deepStrictEqual(ids(C.check(INAV_GOOD.replace("set motor_pwm_protocol = DSHOT300\n", ""))), ["inav-proto"]); // default ONESHOT125
  assert.ok(ids(C.check(INAV_GOOD + "\nset nav_rth_alt_mode = CURRENT")).includes("inav-rth-current"));
  assert.ok(ids(C.check(INAV_GOOD.replace("aux 3 10 1 1700 2100\n", ""))).includes("inav-mode-10"));
  assert.ok(ids(C.check(INAV_GOOD.replace("aux 0 0 0 1700 2100", "aux 0 0 0 900 1300"))).includes("inav-arm-rest"));
  assert.ok(ids(C.check(INAV_GOOD.replace("set vbat_scale = 1132\n", ""))).includes("inav-vbat"));
  assert.ok(ids(C.check(INAV_GOOD.replace("mmix 3  1.000  1.000 -1.000 -1.000", ""))).includes("inav-mmix"));
});

const PX4_GOOD = `# Onboard parameters for Vehicle 1
1\t1\tCA_ROTOR_COUNT\t4\t6
1\t1\tPWM_MAIN_FUNC1\t101\t6
1\t1\tPWM_MAIN_FUNC2\t102\t6
1\t1\tPWM_MAIN_FUNC3\t103\t6
1\t1\tPWM_MAIN_FUNC4\t104\t6
1\t1\tNAV_RCL_ACT\t2\t6
1\t1\tBAT1_N_CELLS\t6\t6
1\t1\tCOM_LOW_BAT_ACT\t3\t6
1\t1\tGF_ACTION\t2\t6
1\t1\tGF_MAX_HOR_DIST\t150.000000000000000000\t9
1\t1\tCBRK_SUPPLY_CHK\t0\t6`;

test("PX4: a sane quad passes", () => {
  const r = C.check(PX4_GOOD);
  assert.strictEqual(r.kind, "px4");
  assert.deepStrictEqual(ids(r), []);
  assert.ok(r.results.some((x) => x.id === "px4-motors-ok"));
});

test("PX4: the find-the-error faults and safety switches", () => {
  assert.ok(ids(C.check(PX4_GOOD.replace("NAV_RCL_ACT\t2", "NAV_RCL_ACT\t6"))).includes("px4-rcl-disarm"));
  const twice = ids(C.check(PX4_GOOD.replace("PWM_MAIN_FUNC4\t104", "PWM_MAIN_FUNC4\t103")));
  assert.ok(twice.includes("px4-motor-twice") && twice.includes("px4-motor-missing"));
  assert.ok(ids(C.check(PX4_GOOD.replace("BAT1_N_CELLS\t6", "BAT1_N_CELLS\t0"))).includes("px4-cells"));
  assert.ok(ids(C.check(PX4_GOOD.replace("GF_ACTION\t2", "GF_ACTION\t0"))).includes("px4-gf"));
  assert.ok(ids(C.check(PX4_GOOD.replace("CBRK_SUPPLY_CHK\t0", "CBRK_SUPPLY_CHK\t894281"))).includes("px4-cbrk-supply"));
  assert.ok(ids(C.check(PX4_GOOD.replace("COM_LOW_BAT_ACT\t3", "COM_LOW_BAT_ACT\t0"))).includes("px4-lowbat"));
});

test("ArduPilot: partial files (frame parameter sets) do not raise missing motors or battery errors", () => {
  const partial = "FRAME_CLASS,1\nFRAME_TYPE,1\nMOT_THST_HOVER,0.125\nBATT_MONITOR,4\n";
  const r = C.check(partial);
  assert.deepStrictEqual(ids(r), []);
  assert.ok(r.results.some((x) => x.id === "ap-partial"));
  assert.ok(r.results.some((x) => x.id === "ap-hover-low" && x.level === "info"));
});

// ------------------------------------------------------------------ real exports (tests/fixtures/config/README.md)
const fx = (f) => require("fs").readFileSync(require("path").join(__dirname, "..", "fixtures", "config", f), "utf8");

test("real ArduCopter SITL dump: only the default warn-only battery action is flagged", () => {
  const r = C.check(fx("ardu-copter-sitl-defaults.param"));
  assert.strictEqual(r.kind, "ardupilot");
  assert.deepStrictEqual(ids(r), ["ap-batt-warn"]);
  assert.ok(r.results.some((x) => x.id === "ap-motors-ok") && r.results.some((x) => x.id === "ap-fs-ok"));
});

test("real ArduPilot frame parameter sets: no false alarms from missing entries", () => {
  assert.deepStrictEqual(ids(C.check(fx("ardu-frame-holybro-qav250.param"))), []);
  assert.deepStrictEqual(ids(C.check(fx("ardu-frame-solo-greencube.param"))), ["ap-fence-circle"]);   // FENCE_TYPE 1 with a radius: real finding
});

test("real INAV 9.1 SITL diffs: defaults flag the lab's missing setup; the lab's config only flags the SITL protocol", () => {
  const d = C.check(fx("inav-9.1-sitl-defaults.txt"));
  assert.strictEqual(d.kind, "inav");
  assert.deepStrictEqual(ids(d), ["inav-arm-missing", "inav-fs", "inav-mode-1", "inav-mode-10", "inav-mode-11", "inav-proto", "inav-vbat"]);
  assert.deepStrictEqual(ids(C.check(fx("inav-9.1-sitl-lab.txt"))), ["inav-proto"]);
});

test("real Betaflight 4.5.6 SITL diffs: defaults flag the missing setup; the lab's step 7 only warns about PWM", () => {
  const d = C.check(fx("bf-4.5.6-sitl-defaults.txt"));
  assert.strictEqual(d.kind, "betaflight");
  assert.deepStrictEqual(ids(d), ["bf-angle", "bf-arm-missing", "bf-fs-mode", "bf-fs-switch"]);
  assert.deepStrictEqual(ids(C.check(fx("bf-4.5.6-sitl-lab.txt"))), ["bf-proto"]);
});

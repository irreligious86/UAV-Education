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

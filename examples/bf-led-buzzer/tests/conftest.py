"""A tiny synthetic source tree shaped like Betaflight 4.5 / 2025.12: only the lines the lab scripts read."""
import pytest

MODES_45 = ["GYRO_CALIBRATED", "RX_LOST", "RX_LOST_LANDING", "DISARMING", "ARMING", "ARMING_GPS_FIX",
            "BAT_CRIT_LOW", "BAT_LOW", "GPS_STATUS", "RX_SET", "ACC_CALIBRATION", "ACC_CALIBRATION_FAIL",
            "READY_BEEP", "MULTI_BEEPS", "DISARM_REPEAT", "ARMED", "SYSTEM_INIT", "USB", "BLACKBOX_ERASE",
            "CRASH_FLIP_MODE", "CAM_CONNECTION_OPEN", "CAM_CONNECTION_CLOSE", "RC_SMOOTHING_INIT_FAIL",
            "ARMING_GPS_NO_FIX", "ALL"]
NAMES = {"USB": "ON_USB", "CRASH_FLIP_MODE": "CRASH_FLIP", "CRASHFLIP_MODE": "CRASHFLIP"}
PRIO_ORDER_45 = ["GYRO_CALIBRATED", "RX_LOST", "RX_LOST_LANDING", "DISARMING", "ARMING", "ARMING_GPS_FIX",
                 "ARMING_GPS_NO_FIX", "BAT_CRIT_LOW", "BAT_LOW", "GPS_STATUS", "RX_SET", "ACC_CALIBRATION",
                 "ACC_CALIBRATION_FAIL", "READY_BEEP", "MULTI_BEEPS", "DISARM_REPEAT", "ARMED", "SYSTEM_INIT",
                 "USB", "BLACKBOX_ERASE", "CRASH_FLIP_MODE", "CAM_CONNECTION_OPEN", "CAM_CONNECTION_CLOSE",
                 "RC_SMOOTHING_INIT_FAIL", "ALL"]
SEQ = {"RX_LOST": "beep_txLostBeep", "RX_SET": "beep_shortBeep", "GPS_STATUS": "beep_multiBeeps",
       "MULTI_BEEPS": "beep_multiBeeps", "SYSTEM_INIT": "NULL", "USB": "NULL", "ALL": "NULL"}

LEDSTRIP_H = """
#define LED_CONFIGURABLE_COLOR_COUNT   16
#define LED_POS_OFFSET                  0
#define LED_FUNCTION_OFFSET             8
#define LED_OVERLAY_OFFSET             12
#define LED_COLOR_OFFSET               22
#define LED_DIRECTION_OFFSET           26
#define LED_X_BIT_OFFSET 4
#define LED_Y_BIT_OFFSET 0
typedef enum {
    COLOR_BLACK = 0, COLOR_WHITE, COLOR_RED, COLOR_ORANGE, COLOR_YELLOW, COLOR_LIME_GREEN, COLOR_GREEN,
    COLOR_MINT_GREEN, COLOR_CYAN, COLOR_LIGHT_BLUE, COLOR_BLUE, COLOR_DARK_VIOLET, COLOR_MAGENTA, COLOR_DEEP_PINK,
    COLOR_COUNT
} colorId_e;
"""
LEDSTRIP_C = """
const hsvColor_t hsv[] = {
    [COLOR_BLACK] = {  0,   0,   0}, [COLOR_WHITE] = {  0, 255, 255}, [COLOR_RED] = {  0,   0, 255},
    [COLOR_ORANGE] = { 30, 0, 255}, [COLOR_YELLOW] = { 60, 0, 255}, [COLOR_GREEN] = {120, 0, 255},
    [COLOR_BLUE] = {240, 0, 255}, [COLOR_DARK_VIOLET] = {270, 0, 255}, [COLOR_DEEP_PINK] = {330, 0, 255},
};
static const modeColorIndexes_t defaultModeColors[] = {
    [LED_MODE_ORIENTATION] = {{ COLOR_WHITE, COLOR_DARK_VIOLET, COLOR_RED, COLOR_DEEP_PINK, COLOR_BLUE, COLOR_ORANGE }},
};
static const specialColorIndexes_t defaultSpecialColors[] = {
    {{ [LED_SCOLOR_DISARMED] = COLOR_GREEN, [LED_SCOLOR_ARMED] = COLOR_BLUE }}
};
static const char directionCodes[LED_DIRECTION_COUNT] = { 'N', 'E', 'S', 'W', 'U', 'D' };
static const char baseFunctionCodes[LED_BASEFUNCTION_COUNT]   = { 'C', 'F', 'A', 'L', 'S', 'G', 'R' };
static const char overlayCodes[LED_OVERLAY_COUNT]   = { 'T', 'Y', 'O', 'B', 'V', 'I', 'W' };
#define CHUNK_BUFFER_SIZE 11
"""


def beeper_files(flavor):
    modes = MODES_45 if flavor == "4.5" else [m for m in MODES_45 if m != "RC_SMOOTHING_INIT_FAIL"]
    modes = [("CRASHFLIP_MODE" if m == "CRASH_FLIP_MODE" and flavor != "4.5" else m) for m in modes]
    order = [("CRASHFLIP_MODE" if m == "CRASH_FLIP_MODE" and flavor != "4.5" else m) for m in PRIO_ORDER_45
             if m in modes or m == "CRASH_FLIP_MODE"]
    h = "typedef enum {\n    BEEPER_SILENCE = 0,\n" + "".join(f"    BEEPER_{m},  // c\n" for m in modes) + "} beeperMode_e;\n"
    h += "#define DSHOT_BEACON_GUARD_DELAY_US 1200000\n#define DSHOT_BEACON_MODE_INTERVAL_US     450000\n"
    if flavor == "4.5":
        h += "#define DSHOT_BEACON_RXLOSS_INTERVAL_US   950000\n"
    c = ("static const uint8_t beep_shortBeep[] = {\n    10, 10, BEEPER_COMMAND_STOP\n};\n"
         "static const uint8_t beep_txLostBeep[] = {\n    50, 50, BEEPER_COMMAND_STOP\n};\n"
         "static const uint8_t beep_other[] = {\n    20, 10, BEEPER_COMMAND_STOP\n};\n"
         "static uint8_t beep_multiBeeps[MAX_MULTI_BEEPS + 1];\n"
         "static const beeperTableEntry_t beeperTable[] = {\n")
    for prio, m in enumerate(order):
        c += f'    {{ BEEPER_ENTRY(BEEPER_{m}, {prio}, {SEQ.get(m, "beep_other")}, "{NAMES.get(m, m)}") }},\n'
    c += "};\n"
    return h, c


def make_tree(root, flavor):
    main = root / "src" / "main"
    h, c = beeper_files(flavor)
    usb = "!usbCableIsInserted()" if flavor != "4.5" else "(armed || ARMING_FLAG(WAS_EVER_ARMED))"
    rxc = "#define MAX_INVALID_PULSE_TIME_MS 300\n"
    rxc += ("#define DELAY_100_MS (100 * 1000)\n" if flavor == "4.5" else
            "#define RX_FRAME_RECHECK_INTERVAL (50 * 1000)\n#define RXLOSS_TRIGGER_INTERVAL (150 * 1000)\n")
    files = {
        "io/ledstrip.h": LEDSTRIP_H, "io/ledstrip.c": LEDSTRIP_C, "io/beeper.h": h, "io/beeper.c": c,
        "rx/rx.h": "#define PWM_PULSE_MIN   750\n#define PWM_PULSE_MAX   2250\n"
                   "#define MAX_SUPPORTED_RC_CHANNEL_COUNT              18\n#define NON_AUX_CHANNEL_COUNT 4\n",
        "rx/rx.c": rxc,
        "flight/failsafe.h": "#define FAILSAFE_POWER_ON_DELAY_US (1000 * 1000 * 5)\n",
        "flight/failsafe.c": "#define DEFAULT_FAILSAFE_RECOVERY_DELAY 1\n#define DEFAULT_FAILSAFE_RECOVERY_DELAY 5\n"
                             "    .failsafe_delay = 15,\n"
                             f"    if (!receivingRxData && {usb}) {{\n",
        "cli/cli.c": 'static const char rxFailsafeModeCharacters[] = "ahs";\n',
    }
    for rel, text in files.items():
        (main / rel).parent.mkdir(parents=True, exist_ok=True)
        (main / rel).write_text(text)
    return main


@pytest.fixture
def tree45(tmp_path):
    return make_tree(tmp_path / "bf45", "4.5")


@pytest.fixture
def tree2025(tmp_path):
    return make_tree(tmp_path / "bf2025", "2025.12")

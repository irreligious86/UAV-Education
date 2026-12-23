"""Tests of lab.py on a tiny synthetic source tree shaped like Betaflight 4.5.3.

Set BF_SRC_45 to src/main of a real 4.5.x checkout (with src/link next to it) to also check the lesson's numbers
on the real tables; the same variable the other bf-* labs use.
"""
import os
import subprocess
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import lab  # noqa: E402

LAB = Path(__file__).resolve().parents[1] / "lab.py"

CLI_C = """
static const char * const featureNames[] = {
    "RX_PPM", "", "GPS", "LED_STRIP", NULL
};
};
static void cliFeature(const char *cmdName, char *cmdline)
{
#ifndef USE_GPS
                if (feature & FEATURE_GPS) {
                    cliPrintLine("unavailable");
                    break;
                }
#endif
};
const clicmd_t cmdTable[] = {
    CLI_COMMAND_DEF("batch", "start or end a batch of commands", "start | end", cliBatch),
    CLI_COMMAND_DEF("feature", "configure features", NULL, cliFeature),
#ifdef USE_LED_STRIP_STATUS_MODE
    CLI_COMMAND_DEF("led", "configure leds", NULL, cliLed),
#endif
    CLI_COMMAND_DEF("save", "save and reboot", NULL, cliSave),
    CLI_COMMAND_DEF("set", "change setting", "[<name>=<value>]", cliSet),
};
"""
SETTINGS_H = """
typedef enum {
    TABLE_OFF_ON = 0,
#ifdef USE_GPS
    TABLE_GPS_PROVIDER,
#endif
    TABLE_MOTOR_PWM_PROTOCOL,
} lookupTableIndex_e;
"""
SETTINGS_C = """
const char * const lookupTableOffOn[] = {
    "OFF", "ON"
};
static const char * const lookupTableGpsProvider[] = {
    "NMEA", "UBLOX"
};
static const char * const lookupTablePwmProtocol[] = {
    "PWM", "DSHOT600",
#if defined(USE_PROSHOT) || defined(SOMETHING_ELSE)
    "PROSHOT1000",
#else
    "NOPROSHOT",
#endif
};
const lookupTableEntry_t lookupTables[] = {
    LOOKUP_TABLE_ENTRY(lookupTableOffOn),
#ifdef USE_GPS
    LOOKUP_TABLE_ENTRY(lookupTableGpsProvider),
#endif
    LOOKUP_TABLE_ENTRY(lookupTablePwmProtocol),
};
const clivalue_t valueTable[] = {
    { PARAM_NAME_MOTOR_PWM_PROTOCOL, VAR_UINT8 | MASTER_VALUE | MODE_LOOKUP, .config.lookup = { TABLE_MOTOR_PWM_PROTOCOL }, PG_MOTOR_CONFIG, 0 },
    { "dshot_bidir", VAR_UINT8 | MASTER_VALUE | MODE_LOOKUP, .config.lookup = { TABLE_OFF_ON }, PG_MOTOR_CONFIG, 0 },
#ifdef USE_GPS
    { PARAM_NAME_GPS_PROVIDER, VAR_UINT8 | MASTER_VALUE | MODE_LOOKUP, .config.lookup = { TABLE_GPS_PROVIDER }, PG_GPS_CONFIG, 0 },
#endif
    { "osd_vbat_pos", VAR_UINT16 | MASTER_VALUE, .config.minmaxUnsigned = { 0, OSD_POSCFG_MAX }, PG_OSD, 0 },
};
"""


@pytest.fixture
def tree(tmp_path):
    main = tmp_path / "src" / "main"
    for rel, text in {
        "cli/cli.c": CLI_C,
        "cli/settings.c": SETTINGS_C,
        "cli/settings.h": SETTINGS_H,
        "fc/parameter_names.h": '#define PARAM_NAME_MOTOR_PWM_PROTOCOL "motor_pwm_protocol"\n'
                                '#define PARAM_NAME_GPS_PROVIDER "gps_provider"\n',
        "osd/osd.h": "#define OSD_POSCFG_MAX UINT16_MAX\n",
    }.items():
        (main / rel).parent.mkdir(parents=True, exist_ok=True)
        (main / rel).write_text(text)
    link = tmp_path / "src" / "link"
    link.mkdir(parents=True)
    (link / "stm32_flash_f411.ld").write_text("    FLASH1 (rx)       : ORIGIN = 0x08008000, LENGTH = 480K\n")
    (link / "stm32_flash_f405.ld").write_text("    FLASH1 (rx)       : ORIGIN = 0x08008000, LENGTH = 992K\n")
    return tmp_path


def cli_for(tree, *without):
    off = set()
    for opt in without:
        off.add("USE_" + opt)
        off.update(lab.DEPENDS.get("USE_" + opt, []))
    return lab.Cli(lab.load_build(tree, off))


def test_preprocessor_branches():
    text = "#ifdef USE_A\na\n#elif defined(USE_B)\nb\n#else\nc\n#endif\n#if !defined(USE_A) && 1\nd\n#endif\n#if SOME_NUMBER > 2\ne\n#endif"
    assert [l for l, _ in lab.active_lines(text, set())] == ["a"]
    assert [l for l, _ in lab.active_lines(text, {"USE_A"})] == ["b", "d"]
    assert [l for l, _ in lab.active_lines(text, {"USE_A", "USE_B"})] == ["c", "d"]


def test_feature_gps_unavailable_led_strip_silent(tree):
    cli = cli_for(tree, "GPS", "LED_STRIP")
    assert cli.run("feature GPS") == ["unavailable"]
    assert cli.run("feature LED_STRIP") == ["Enabled LED_STRIP"]
    assert cli.run("feature led") == ["Enabled LED_STRIP"]      # prefix match, as strncasecmp does
    assert cli.run("feature -LED_STRIP") == ["Disabled LED_STRIP"]
    assert cli.run("feature FOO")[0] == "###ERROR IN feature: INVALID NAME: FOO###"
    assert cli_for(tree).run("feature GPS") == ["Enabled GPS"]


def test_removed_command_and_setting(tree):
    cli = cli_for(tree, "GPS", "LED_STRIP")
    assert cli.run("led 0 0,0::C:0") == ["###ERROR IN input: UNKNOWN COMMAND, TRY 'HELP'###"]
    assert cli.run("set gps_provider = UBLOX") == ["###ERROR IN set: INVALID NAME: gps_provider = UBLOX###"]
    full = cli_for(tree)
    assert full.run("set gps_provider = ublox") == ["gps_provider set to UBLOX"]


def test_values_checked_against_tables(tree):
    cli = cli_for(tree, "GPS")
    assert cli.run("set motor_pwm_protocol = DSHOT600") == ["motor_pwm_protocol set to DSHOT600"]
    assert cli.run("set dshot_bidir = ON") == ["dshot_bidir set to ON"]
    assert cli.run("set dshot_bidir = MAYBE") == ["###ERROR IN set: INVALID VALUE###"]
    assert cli.run("set osd_vbat_pos = 2401") == ["osd_vbat_pos set to 2401"]
    assert cli.run("set osd_vbat_pos = 70000") == ["###ERROR IN set: INVALID VALUE###"]
    assert cli_for(tree, "PROSHOT").run("set motor_pwm_protocol = PROSHOT1000") == ["###ERROR IN set: INVALID VALUE###"]


def test_batch_error_blocks_first_save_only(tree):
    cli = cli_for(tree, "GPS", "LED_STRIP")
    cli.run("batch start")
    cli.run("set dshot_bidir = ON")
    cli.run("led 0 0,0::C:0")
    assert cli.run("save") == [
        "###ERROR IN save: ERRORS WERE DETECTED - PLEASE REVIEW BEFORE CONTINUING###",
        "###ERROR IN save: PLEASE FIX ERRORS THEN 'SAVE'###"]
    assert cli.saved is False
    assert cli.run("save") == ["# saving", "Rebooting"]
    assert cli.saved is True
    assert ("set", "dshot_bidir = ON") in cli.applied


def test_save_without_batch_errors(tree):
    cli = cli_for(tree)
    cli.run("batch start")
    cli.run("set dshot_bidir = ON")
    assert cli.run("save") == ["# saving", "Rebooting"]


def test_flash_budget(tree, capsys):
    lab.flash_report(tree)
    out = capsys.readouterr().out
    assert "450 KB on F411: 93.8 % of FLASH1, 30 KB free -> meets" in out
    assert "470 KB on F411: 97.9 % of FLASH1, 10 KB free -> misses" in out
    assert "490 KB on F411: does not fit, the linker reports FLASH1 overflowed by 10 KB" in out


REAL = Path(os.environ["BF_SRC_45"]).resolve().parents[1] if os.environ.get("BF_SRC_45") else None


@pytest.mark.skipif(REAL is None or not (REAL / "src" / "link").is_dir(),
                    reason="set BF_SRC_45 to src/main of a Betaflight 4.5.x checkout that also has src/link")
def test_lesson_numbers_on_real_tree():
    out = subprocess.run([sys.executable, "-I", str(LAB), str(REAL)],
                         capture_output=True, text=True, check=True).stdout
    for expected in ["feature GPS                        -> unavailable",
                     "-> Enabled LED_STRIP",
                     "led 0 0,0::C:0                     -> ###ERROR IN input: UNKNOWN COMMAND, TRY 'HELP'###",
                     "-> ###ERROR IN set: INVALID NAME: gps_rescue_min_sats = 7###",
                     "-> ###ERROR IN set: INVALID NAME: ledstrip_profile = STATUS###",
                     "-> osd_vbat_pos set to 2401",
                     "errors: 6,",
                     "F411 480 KB, F405 992 KB"]:
        assert expected in out
    assert out.count("saved: False") == 1 and out.count("saved: True") == 1

"""The sample fleet files hold exactly what the eng-ci-configs lesson relies on."""
from pathlib import Path

FLEET = Path(__file__).resolve().parents[1] / "fleet"


def params():
    out = {}
    for line in (FLEET / "arduhex/ardupilot/params.param").read_text().splitlines():
        name, value = line.split(",")
        out[name] = value
    return out


def test_ardupilot_params_are_a_full_export_without_sim():
    p = params()
    assert len(p) == 1015
    assert not [k for k in p if k.startswith("SIM_")]


def test_ardupilot_values_the_lesson_checks():
    p = params()
    assert {k: p[k] for k in ("FS_THR_ENABLE", "BATT_FS_LOW_ACT", "FENCE_ENABLE", "RTL_ALT_M",
                              "INS_HNTCH_ENABLE")} == {"FS_THR_ENABLE": "0", "BATT_FS_LOW_ACT": "0",
                                                       "FENCE_ENABLE": "0", "RTL_ALT_M": "15",
                                                       "INS_HNTCH_ENABLE": "0"}


def test_ardupilot_sample_is_a_hexacopter_x():
    p = params()
    assert (p["FRAME_CLASS"], p["FRAME_TYPE"]) == ("2", "1")


def test_betaflight_diff_is_the_4_5_3_lab_snapshot():
    lines = (FLEET / "viking/betaflight/diff-all.txt").read_text().splitlines()
    assert lines[1].startswith("# Betaflight / SITL (SITL) 4.5.3 ")
    for want in ("feature -GPS", "set failsafe_delay = 10", "set failsafe_procedure = GPS-RESCUE",
                 "set craft_name = viking", "set d_roll = 30", "set d_min_roll = 20"):
        assert want in lines, want

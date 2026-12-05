"""Run: python -m pytest -q examples/vision-pipeline/tests"""
import ast
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))
from follow_core import FIELD_KP, FIELD_V_MAX, field_preflight, interlock  # noqa: E402

GOOD = {"FENCE_ENABLE": 1, "FENCE_RADIUS": 30, "FENCE_ALT_MAX": 10, "GUID_TIMEOUT": 3}


def test_track_is_limited_to_field_speed():
    c = interlock(0.1, 50.0, -50.0, False, FIELD_KP, FIELD_V_MAX)
    assert c.state == "TRACK" and c.send and c.vn == FIELD_V_MAX and c.ve == -FIELD_V_MAX


def test_watchdog_sends_explicit_zero():
    c = interlock(1.0, 5.0, 5.0, False, FIELD_KP, FIELD_V_MAX)
    assert c.state == "HOLD" and c.send and c.vn == 0 and c.ve == 0


def test_timeout_hands_back_once_then_silent():
    c = interlock(3.5, 5.0, 5.0, False, FIELD_KP, FIELD_V_MAX)
    assert c.state == "LOITER" and c.to_loiter and not c.send
    c = interlock(0.1, 5.0, 5.0, True, FIELD_KP, FIELD_V_MAX)
    assert c.state == "LOITER" and not c.send and not c.to_loiter


def test_preflight_accepts_pilot_handover():
    assert field_preflight(GOOD, True, "GUIDED", 3.0) == []


def test_preflight_refuses_unarmed_wrong_mode_and_sitl_fence():
    assert any("not armed" in p for p in field_preflight(GOOD, False, "GUIDED", 3.0))
    assert any("mode is LOITER" in p for p in field_preflight(GOOD, True, "LOITER", 3.0))
    sitl = dict(GOOD, FENCE_RADIUS=60, FENCE_ALT_MAX=30)          # what sitl_follow.py writes
    probs = field_preflight(sitl, True, "GUIDED", 3.0)
    assert any("FENCE_RADIUS" in p for p in probs) and any("FENCE_ALT_MAX" in p for p in probs)
    assert field_preflight(dict(GOOD, GUID_TIMEOUT=0), True, "GUIDED", 3.0)
    assert field_preflight(GOOD, True, "GUIDED", 15.0)


def test_field_script_never_arms_overrides_or_writes_parameters():
    tree = ast.parse((HERE / "follow_field.py").read_text())
    called = {n.func.attr for n in ast.walk(tree) if isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute)}
    forbidden = {"arducopter_arm", "arducopter_disarm", "rc_channels_override_send", "param_set_send", "command_long_send"}
    assert not called & forbidden, called & forbidden
    names = {n.attr for n in ast.walk(tree) if isinstance(n, ast.Attribute)}
    assert "MAV_CMD_NAV_TAKEOFF" not in names and "MAV_CMD_COMPONENT_ARM_DISARM" not in names
    modes = [n for n in ast.walk(tree) if isinstance(n, ast.Constant) and n.value in ("GUIDED", "FOLLOW", "AUTO")]
    # GUIDED appears only in comparisons and messages, never as a mode to set
    for call in (n for n in ast.walk(tree) if isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute) and n.func.attr == "set_mode"):
        assert "LOITER" in ast.unparse(call), ast.unparse(call)
    assert modes  # sanity: the script does check for GUIDED


def test_tail_reads_only_complete_lines(tmp_path):
    import follow_field
    p = tmp_path / "t.csv"
    p.write_text("t_us,state,n,e\n1,TRACK,1.0,2.0\n2,TRA")
    f = open(p, newline=""); header = f.readline().strip().split(",")
    rows = follow_field.tail_rows(f, header)
    assert [r["state"] for r in rows] == ["TRACK"]
    with open(p, "a") as w:
        w.write("CK,3.0,4.0\n")
    rows = follow_field.tail_rows(f, header)
    assert rows[0]["n"] == "3.0"

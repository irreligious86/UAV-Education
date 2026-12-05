"""Run: python -m pytest -q examples/ap-companion/tests"""
import ast
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))
from companion_field import preflight  # noqa: E402

OK = {"FENCE_ENABLE": 1, "FENCE_RADIUS": 50, "FENCE_ALT_MAX": 20, "GUID_TIMEOUT": 3}


def test_accepts_pilot_handover():
    assert preflight(OK, True, "GUIDED", 10.0) == []


def test_refuses_without_handover_or_interlocks():
    assert any("not armed" in p for p in preflight(OK, False, "GUIDED", 10.0))
    assert any("mode is LOITER" in p for p in preflight(OK, True, "LOITER", 10.0))
    assert preflight(OK, True, "GUIDED", 2.0)
    assert preflight(dict(OK, FENCE_ENABLE=0), True, "GUIDED", 10.0)
    assert preflight(dict(OK, FENCE_RADIUS=150), True, "GUIDED", 10.0)
    assert preflight(dict(OK, GUID_TIMEOUT=0), True, "GUIDED", 10.0)
    assert preflight(dict(OK, GUID_TIMEOUT=None), True, "GUIDED", 10.0)


def test_never_arms_changes_mode_lands_or_opens_a_second_link():
    tree = ast.parse((HERE / "companion_field.py").read_text())
    attrs = {n.attr for n in ast.walk(tree) if isinstance(n, ast.Attribute)}
    forbidden = {"set_mode", "arducopter_arm", "rc_channels_override_send", "param_set_send",
                 "MAV_CMD_COMPONENT_ARM_DISARM", "MAV_CMD_NAV_TAKEOFF", "MAV_CMD_NAV_LAND"}
    assert not attrs & forbidden, attrs & forbidden
    # the only command it sends is a message-interval request
    calls = [n for n in ast.walk(tree) if isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute) and n.func.attr == "command_long_send"]
    assert calls and all("MAV_CMD_SET_MESSAGE_INTERVAL" in ast.unparse(c) for c in calls)
    links = [n for n in ast.walk(tree) if isinstance(n, ast.Attribute) and n.attr == "mavlink_connection"]
    assert len(links) == 1
    src = (HERE / "companion_field.py").read_text()
    assert "V_FIELD, T_STREAM, RATE = 1.0, 3.0, 5.0" in src

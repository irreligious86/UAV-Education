"""The ROS 2 nodes need rclpy, so CI checks their field-mode guards from the source text."""
import ast
from pathlib import Path

PKG = Path(__file__).resolve().parents[1] / "uav_ros2_labs"


def guarded_branches(path):
    """(branch condition, body source) for every if/elif in the file."""
    tree = ast.parse(path.read_text())
    return [(ast.unparse(n.test), ast.unparse(n)) for n in ast.walk(tree) if isinstance(n, ast.If)]


def test_px4_node_never_arms_or_lands_in_field_mode():
    src = (PKG / "px4_offboard_square.py").read_text()
    for cond, body in guarded_branches(PKG / "px4_offboard_square.py"):
        if "request_arm" in cond or "request_land" in cond:
            assert "not self.field" in cond, cond
    assert "VEHICLE_CMD_DO_SET_MODE, 1.0, 3.0" in src          # release = Position
    assert "field_mode=self.field" in src and "start=self.started" in src


def test_px4_node_sends_setpoints_only_in_offboard_in_field_mode():
    call = "self.pub_sp.publish(sp)"
    assert (PKG / "px4_offboard_square.py").read_text().count(call) == 1
    conds = [cond for cond, body in guarded_branches(PKG / "px4_offboard_square.py") if call in body]
    assert "obs.offboard or not self.field" in conds, conds


def test_ap_node_never_arms_takes_off_or_lands_in_field_mode():
    src = (PKG / "ap_dds_square.py").read_text()
    for cond, body in guarded_branches(PKG / "ap_dds_square.py"):
        if "request_arm" in cond or "request_land" in cond or "_took_off" in cond:
            assert "not self.field" in cond, cond
    assert "COPTER_LOITER" in src and "FIELD_VMAX = 1.0" in src
    assert "field_mode=self.field" in src and "start=self.started" in src

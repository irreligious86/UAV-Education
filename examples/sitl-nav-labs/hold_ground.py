"""est-gnss: keep ArduCopter SITL on the ground, disarmed, with the MAVLink link open for --secs seconds."""
import argparse, time
from pymavlink import mavutil
ap = argparse.ArgumentParser(); ap.add_argument("--port", type=int, default=5810); ap.add_argument("--secs", type=int, default=240)
a = ap.parse_args()
m = mavutil.mavlink_connection(f"tcp:127.0.0.1:{a.port}", source_system=255, source_component=190)
m.wait_heartbeat()
t0, armed = time.time(), False
while time.time() - t0 < a.secs:
    msg = m.recv_match(type="HEARTBEAT", blocking=True, timeout=1)
    if msg is not None and msg.get_srcComponent() == 1:
        armed |= bool(msg.base_mode & mavutil.mavlink.MAV_MODE_FLAG_SAFETY_ARMED)
print(f"{a.secs} s on the ground, {'ARMED at some point' if armed else 'disarmed throughout'}")

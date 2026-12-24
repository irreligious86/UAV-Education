#!/usr/bin/env python3
"""px4-setup-scratch, step 6: fly in Position mode with a scripted joystick, then stop it and log what PX4 does.
SITL only: never point this script at a real flight controller, it arms and takes off by itself.

Usage:  python3 px4_rc_loss.py [--connect udpin:127.0.0.1:14550]

Start the simulator first (HEADLESS=1 make px4_sitl sihsim_quadx) and close QGroundControl: both listen on
UDP 14550. The address is this computer only, so a drone on the same Wi-Fi cannot answer. The script sends MANUAL_CONTROL at 20 Hz with centred sticks, as a joystick does, takes off,
switches to Position and stops sending after 25 s. It prints every change of mode or arming with its own time.
Exit code 0 = Hold, then Return, then disarmed after landing. Needs pymavlink.
"""
import argparse
import sys
import time

from pymavlink import mavutil

NAMES = {"LOITER": "HOLD"}                        # pymavlink's name -> the PX4 name of the mode


class Joystick:
    def __init__(self, connect):
        self.t0 = time.time()
        self.m = mavutil.mavlink_connection(connect)
        self.on = True
        self.state = self.seen = None             # (mode, armed); every state since the joystick stopped
        self.next_stick = self.next_heartbeat = 0.0

    def say(self, text):
        print(f"[{time.time() - self.t0:6.1f} s] {text}", flush=True)

    def run(self, seconds, until=None):
        """Keep the link alive for `seconds` or until until(mode, armed); True if the condition was met."""
        end = time.time() + seconds
        while time.time() < end:
            now = time.time()
            if self.m.target_system and now >= self.next_heartbeat:      # PX4 wants to see a ground station
                self.m.mav.heartbeat_send(mavutil.mavlink.MAV_TYPE_GCS, mavutil.mavlink.MAV_AUTOPILOT_INVALID, 0, 0, 0)
                self.next_heartbeat = now + 1
            if self.m.target_system and self.on and now >= self.next_stick:
                self.m.mav.manual_control_send(self.m.target_system, 0, 0, 500, 0, 0)   # z = 500: throttle centred
                self.next_stick = now + 0.05
            msg = self.m.recv_match(type="HEARTBEAT", blocking=True, timeout=0.02)
            if msg and msg.autopilot == mavutil.mavlink.MAV_AUTOPILOT_PX4:
                mode = mavutil.mode_string_v10(msg)
                state = NAMES.get(mode, mode), bool(msg.base_mode & mavutil.mavlink.MAV_MODE_FLAG_SAFETY_ARMED)
                if state != self.state:
                    self.state = state
                    self.say("mode=%s armed=%s" % state)
                    if self.seen is not None:
                        self.seen.append(state)
            if until and self.state and until(*self.state):
                return True
        return False


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--connect", default="udpin:127.0.0.1:14550")
    a = ap.parse_args()
    if not a.connect.startswith(("udp", "tcp")):
        sys.exit("SITL only: this script flies by itself, it does not talk to a serial port")

    j = Joystick(a.connect)
    if not j.run(60, lambda mode, armed: True):
        sys.exit("no PX4 heartbeat: is the simulator running, and is QGroundControl closed?")
    for _ in range(30):                           # PX4 refuses to arm until its checks pass
        j.m.set_mode("TAKEOFF")
        j.run(0.5)
        j.m.arducopter_arm()                      # MAV_CMD_COMPONENT_ARM_DISARM, the same command for PX4
        if j.run(2, lambda mode, armed: armed):
            break
    else:
        sys.exit("PX4 did not arm: type 'commander check' in its console and read the reason")
    if not j.run(60, lambda mode, armed: mode == "HOLD"):
        sys.exit("the takeoff did not finish")
    j.m.set_mode("POSCTL")
    if not j.run(10, lambda mode, armed: mode == "POSCTL"):
        sys.exit("PX4 did not enter Position: does COM_RC_IN_MODE allow a MAVLink joystick?")
    j.run(25)

    j.on, j.seen = False, []
    j.say(">>> joystick (manual control) stopped")
    j.run(90, lambda mode, armed: not armed)
    modes = [mode for mode, _ in j.seen]
    ok = "HOLD" in modes and "RTL" in modes[modes.index("HOLD"):] and not j.state[1]
    sys.exit(0 if ok else "expected Hold, Return and disarming after the landing")


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""ap-setup-scratch, steps 1-17: set up a simulated copter, fly it and print what every step shows.
SITL only: never point this script at a real flight controller, it changes parameters, arms and takes off by itself.

Usage:  python3 ap_setup_run.py [--connect tcp:127.0.0.1:5760]     the setup and the flight, about 7 minutes
        python3 ap_setup_run.py --log logs/00000003.BIN            step 17: the summary of the flight log

Start the simulator first:  sim_vehicle.py -v ArduCopter -f X -w --no-mavproxy
Works with Copter 4.6 and 4.7. The steps run in the order of one flight, so step 15 comes before 10 and 12.
Needs pymavlink.
"""
import argparse
import sys
import time

from pymavlink import mavutil

MAV = mavutil.mavlink
RESET = {"SERIAL2_PROTOCOL": 2, "RC_PROTOCOLS": 1, "RC_OPTIONS": 32}      # step 4 is undone: SITL has no ELRS receiver


class Copter:
    def __init__(self, connect):
        self.connect_to = connect
        self.sticks = None                        # roll, pitch, throttle, yaw, us; None = send nothing
        self.texts = []
        self.open()

    def open(self):
        self.m = mavutil.mavlink_connection(self.connect_to)
        if not self.m.wait_heartbeat(timeout=30):
            sys.exit("no heartbeat: is the simulator running with --no-mavproxy?")
        self.next_stick = 0.0
        self.m.mav.request_data_stream_send(self.m.target_system, self.m.target_component,
                                            MAV.MAV_DATA_STREAM_ALL, 10, 1)

    def run(self, seconds, until=None):
        """Read messages for `seconds` or until until(msg); the sticks are resent all the time (RC_OVERRIDE_TIME = 3 s)."""
        end = time.time() + seconds
        while time.time() < end:
            if self.sticks and time.time() >= self.next_stick:
                self.m.mav.rc_channels_override_send(self.m.target_system, self.m.target_component,
                                                     *self.sticks, 0, 0, 0, 0)
                self.next_stick = time.time() + 0.1
            msg = self.m.recv_match(blocking=True, timeout=0.05)
            if msg is None:
                continue
            if msg.get_type() == "STATUSTEXT":
                self.texts.append(msg.text)
            if until and until(msg):
                return msg
        return None

    def wait(self, what, seconds, until):
        msg = self.run(seconds, until)
        if msg is None:
            sys.exit(f"timeout: {what}; last messages: {self.texts[-5:]}")
        return msg

    def get(self, name):
        for _ in range(3):
            self.m.mav.param_request_read_send(self.m.target_system, self.m.target_component, name.encode(), -1)
            msg = self.run(1, lambda p: p.get_type() == "PARAM_VALUE" and p.param_id == name)
            if msg:
                return float(f"{msg.param_value:.6g}")
        return None

    def set(self, name, value):
        for _ in range(5):
            self.m.mav.param_set_send(self.m.target_system, self.m.target_component, name.encode(), value,
                                      MAV.MAV_PARAM_TYPE_REAL32)
            if self.run(1, lambda p: p.get_type() == "PARAM_VALUE" and p.param_id == name
                        and abs(p.param_value - value) < 1e-3):
                return
        sys.exit(f"parameter {name} was not accepted")

    def set_and_print(self, *pairs):
        for name, value in pairs:
            self.set(name, value)
        print("".join(f"  set {n} = {v} " for n, v in pairs).rstrip())

    def command(self, number, *params):
        self.m.mav.command_long_send(self.m.target_system, self.m.target_component, number, 0,
                                     *params, *[0] * (7 - len(params)))
        return self.wait(f"answer to command {number}", 5,
                         lambda a: a.get_type() == "COMMAND_ACK" and a.command == number).result

    def reboot(self):
        self.command(MAV.MAV_CMD_PREFLIGHT_REBOOT_SHUTDOWN, 1)
        self.m.close()
        time.sleep(3)
        self.open()

    def mode(self, name):
        self.m.set_mode(self.m.mode_mapping()[name])
        self.wait(f"mode {name}", 10, self.in_mode(name))

    def in_mode(self, name):
        return lambda h: h.get_type() == "HEARTBEAT" and h.autopilot == MAV.MAV_AUTOPILOT_ARDUPILOTMEGA \
            and mavutil.mode_string_v10(h) == name

    def is_armed(self, armed):
        return lambda h: h.get_type() == "HEARTBEAT" and h.autopilot == MAV.MAV_AUTOPILOT_ARDUPILOTMEGA \
            and bool(h.base_mode & MAV.MAV_MODE_FLAG_SAFETY_ARMED) == armed

    def arm(self, armed=True):
        self.command(MAV.MAV_CMD_COMPONENT_ARM_DISARM, int(armed))

    def ready(self):
        self.wait("pre-arm checks", 120, lambda s: s.get_type() == "SYS_STATUS"
                  and s.onboard_control_sensors_health & MAV.MAV_SYS_STATUS_PREARM_CHECK)

    def servos(self):
        s = self.wait("SERVO_OUTPUT_RAW", 5, lambda s: s.get_type() == "SERVO_OUTPUT_RAW")
        return [s.servo1_raw, s.servo2_raw, s.servo3_raw, s.servo4_raw]

    def altitude(self):
        return self.wait("GLOBAL_POSITION_INT", 5, lambda p: p.get_type() == "GLOBAL_POSITION_INT").relative_alt / 1000

    def battery(self):
        """Volts and amperes as the ground station sees them, after the filter has settled."""
        self.run(3)
        s = self.wait("SYS_STATUS", 5, lambda s: s.get_type() == "SYS_STATUS")
        return s.voltage_battery / 1000, s.current_battery / 100


def ground(c):
    print("== step 1: backup")
    values, count = {}, None
    c.m.mav.param_request_list_send(c.m.target_system, c.m.target_component)
    while count is None or len(values) < count:
        p = c.wait("the parameter list", 10, lambda p: p.get_type() == "PARAM_VALUE" and p.param_index != 65535)
        values[p.param_id], count = p.param_value, p.param_count
    print(f"params received: {len(values)} of {count}")
    for row in (("FRAME_CLASS", "FRAME_TYPE", "MOT_PWM_TYPE"), ("SERIAL2_PROTOCOL", "RC_PROTOCOLS", "RC_OPTIONS"),
                ("BATT_MONITOR", "BATT_VOLT_MULT", "BATT_AMP_PERVLT"),
                ("FS_THR_ENABLE", "FS_THR_VALUE", "BATT_FS_LOW_ACT")):
        a, b, last = (f"{name} = {values[name]:g}" for name in row)
        print(f"  {a:<23}{b:<22}{last}")

    print("== step 4: ELRS receiver")
    c.set_and_print(("SERIAL2_PROTOCOL", 23), ("RC_PROTOCOLS", 512), ("RC_OPTIONS", 8736), ("RSSI_TYPE", 3))
    c.reboot()
    print("  after reboot " + "   ".join(f"{name} = {c.get(name):g}" for name in RESET))
    for name, value in RESET.items():
        c.set(name, value)

    print("== step 6: motor protocol")
    c.set_and_print(("MOT_PWM_TYPE", 6), ("SERVO_DSHOT_ESC", 1))
    if c.get("SERVO_BLH_AUTO") is None:
        print("  SERVO_BLH_AUTO: no such parameter in the SITL build (no BLHeli pass-through)")
    c.reboot()
    print(f"  after reboot MOT_PWM_TYPE = {c.get('MOT_PWM_TYPE'):g}")

    print("== step 7: motor test")
    c.ready()
    idle = c.servos()
    print(f"  idle SERVO1-4 = {idle}")
    for seq in (1, 2, 3, 4):
        ack = c.command(MAV.MAV_CMD_DO_MOTOR_TEST, seq, MAV.MOTOR_TEST_THROTTLE_PERCENT, 10, 2)
        c.run(1)
        now = c.servos()
        moved = [n + 1 for n in range(4) if now[n] != idle[n]]
        print(f"  seq {seq} ({'ABCD'[seq - 1]}): ack {ack}, SERVO1-4 = {now} -> output {moved}")
        c.run(3)

    print("== step 8: idle speed")
    c.mode("STABILIZE")
    c.arm()
    c.wait("arming", 5, c.is_armed(True))
    c.run(3)
    print(f"  armed=True, throttle stick low: SERVO1-4 = {c.servos()}")
    c.arm(False)
    c.wait("disarming", 5, c.is_armed(False))


def refusals(c):
    print("== step 11: arming refusals")

    def show(label, seconds=3, arm=True):
        c.texts.clear()
        if arm:
            c.arm()
        c.run(seconds)
        texts = [repr(t) for t in c.texts if t.startswith(("Arm: ", "PreArm: "))]
        pairs = [", ".join(texts[i:i + 2]) for i in range(0, len(texts), 2)]
        print(f"{label:<20}[" + (",\n" + " " * 21).join(pairs) + "]")

    c.set("RC5_OPTION", 153)
    show("RC5_OPTION=153:")
    c.set("RC5_OPTION", 0)
    c.set("FS_THR_VALUE", 1000)
    show("FS_THR_VALUE=1000:")
    show("  40 s idle:", 40, arm=False)
    c.set("FS_THR_VALUE", 975)
    c.sticks[2] = 950
    c.run(2)
    show("throttle 950:", 35)                     # the PreArm lines come once every 30 s
    c.sticks[2] = 1000


def flight(c):
    print("== step 15: hover")
    c.reboot()                                    # the flight gets a log of its own
    c.ready()
    c.mode("STABILIZE")
    c.arm()
    c.wait("arming", 5, c.is_armed(True))
    c.sticks[2] = 1300
    while not c.run(0.5, lambda p: p.get_type() == "GLOBAL_POSITION_INT" and p.relative_alt >= 1000):
        c.sticks[2] = min(c.sticks[2] + 10, 1700)
    print(f"  Stabilize liftoff: throttle stick {c.sticks[2]} us, alt {c.altitude():.1f} m, SERVO1-4 {c.servos()}")
    while c.altitude() < 5:
        c.run(0.1)
    c.mode("ALT_HOLD")
    c.sticks[2] = 1500
    c.run(5)
    before = c.altitude()
    c.run(20)
    print(f"  AltHold 20 s, stick centred: {before:.1f} -> {c.altitude():.1f} m")
    c.mode("LOITER")
    c.run(30)
    print(f"  Loiter 30 s: alt {c.altitude():.1f} m, SERVO1-4 {c.servos()}, "
          f"MOT_THST_HOVER = {c.get('MOT_THST_HOVER'):.3f}")

    print("== step 10: battery monitor")
    c.set("SIM_BATT_VOLTAGE", 12.6)
    volts, amps = c.battery()
    print(f"  SIM_BATT_VOLTAGE = 12.6 V; GCS: {volts:.3f} V, {amps:.2f} A")
    c.set("BATT_VOLT_MULT", 11.0)
    volts, _ = c.battery()
    print(f"  BATT_VOLT_MULT 11.0 -> GCS {volts:.3f} V; new = 11.0 * 12.6 / {volts:.3f} = {11.0 * 12.6 / volts:.3f}")
    c.set("BATT_VOLT_MULT", 10.1)
    print(f"  BATT_VOLT_MULT 10.1 -> GCS {c.battery()[0]:.3f} V")
    currents = []
    for scale in (17, 20, 17):
        c.set("BATT_AMP_PERVLT", scale)
        currents.append(c.battery()[1])
    print("  current in hover: PERVLT 17 -> %.2f A, 20 -> %.2f A, back to 17 -> %.2f A" % tuple(currents))

    c.sticks[1] = 1300                            # fly some 20 m away: straight above home RTL does not climb
    c.run(6)
    c.sticks[1] = 1500
    c.run(4)
    print("== step 12: RC failsafe (SIM_RC_FAIL=1) in Loiter")
    c.texts.clear()
    c.set("SIM_RC_FAIL", 1)
    c.m.mav.rc_channels_override_send(c.m.target_system, c.m.target_component, *[0] * 8)     # release the override:
    c.sticks = None                                                      # it counts as live RC and masks the failure
    t0 = time.time()
    c.wait("RTL after the RC loss", 10, c.in_mode("RTL"))
    reaction = time.time() - t0
    c.run(1)
    print(f"  mode after {reaction:.1f} s: RTL; texts: {c.texts}")
    c.run(7)
    rtl_alt = c.get("RTL_ALT")                    # cm; from 4.7 on it is RTL_ALT_M, in metres
    name = f"RTL_ALT = {rtl_alt:g} cm" if rtl_alt is not None else f"RTL_ALT_M = {c.get('RTL_ALT_M'):g} m"
    print(f"  alt 8 s into RTL: {c.altitude():.1f} m ({name})")
    c.texts.clear()
    c.set("SIM_RC_FAIL", 0)
    c.sticks = [1500, 1500, 1500, 1500]
    c.run(3)
    print(f"  RC restored, texts: {c.texts}")

    print("== step 12: battery failsafe in Loiter")
    c.mode("LOITER")
    for name, value in (("BATT_LOW_VOLT", 11.0), ("BATT_LOW_TIMER", 5), ("BATT_FS_LOW_ACT", 2)):
        c.set(name, value)
    c.run(3)
    c.texts.clear()
    c.set("SIM_BATT_VOLTAGE", 10.8)
    c.wait("RTL after the battery failsafe", 20, c.in_mode("RTL"))
    c.run(1)
    print(f"  mode RTL; texts: {c.texts}")
    t0 = time.time()
    c.sticks[2] = 1000
    c.wait("landing", 120, c.is_armed(False))
    print(f"  disarmed after {time.time() - t0 + 1:.0f} s more")
    c.run(2)
    print(f"  MOT_THST_HOVER after flight = {c.get('MOT_THST_HOVER'):.3f}")
    c.set("SIM_BATT_VOLTAGE", 12.6)
    print("Now run this script again with --log and the newest file of the simulator's logs folder: that is step 17.")


def log_summary(path):
    log = mavutil.mavlink_connection(path)
    modes = mavutil.mode_mapping_acm
    vibe, clip, hover, saved, events = [], {}, [], None, []
    while (m := log.recv_match(type=["VIBE", "CTUN", "PARM", "ERR", "MODE"])) is not None:
        kind, t = m.get_type(), m.TimeUS / 1e6
        if kind == "VIBE":
            vibe.append((m.VibeX, m.VibeY, m.VibeZ))
            clip[m.IMU] = m.Clip
        elif kind == "CTUN":
            hover.append(m.ThH)
        elif kind == "PARM" and m.Name == "MOT_THST_HOVER":
            saved = m.Value
        elif kind == "ERR":
            events.append((t, f"ERR Subsys={m.Subsys} ECode={m.ECode}"))
        elif kind == "MODE" and m.Rsn in (3, 4):  # RADIO_FAILSAFE, BATTERY_FAILSAFE
            events.append((t, f"MODE {modes.get(m.Mode, m.Mode)} (reason {m.Rsn})"))
    if not vibe or not hover:
        sys.exit(f"{path}: no flight in this log, take a newer one")
    p95 = [sorted(axis)[int(0.95 * (len(axis) - 1))] for axis in zip(*vibe)]
    print("== step 17: log")
    print("VIBE p95 X/Y/Z: %.1f / %.1f / %.1f m/s^2, clip total %d" % (*p95, sum(clip.values())))
    print(f"CTUN.ThH in flight: first {hover[0]:.3f}, last {hover[-1]:.3f}; MOT_THST_HOVER in log {saved:.3f}")
    print("events:")
    cells = [f"{t:9.1f} s  {what:<22}" for t, what in events]
    for i in range(0, len(cells), 2):
        print("".join(cells[i:i + 2]).rstrip())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--connect", default="tcp:127.0.0.1:5760")
    ap.add_argument("--log", help="print the summary of a DataFlash log and stop")
    a = ap.parse_args()
    if a.log:
        return log_summary(a.log)
    if not a.connect.startswith(("udp", "tcp")):
        sys.exit("SITL only: this script flies by itself, it does not talk to a serial port")
    sys.stdout.reconfigure(line_buffering=True)
    c = Copter(a.connect)
    if c.get("SIM_BATT_VOLTAGE") is None:
        sys.exit("SITL only: this autopilot has no SIM_ parameters, so it is not a simulator")
    c.sticks = [1500, 1500, 1000, 1500]           # only now: on a real copter in the air this would cut the throttle
    ground(c)
    refusals(c)
    flight(c)


if __name__ == "__main__":
    main()

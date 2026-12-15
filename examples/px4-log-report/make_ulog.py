#!/usr/bin/env python3
"""Write a synthetic PX4 ULog (.ulg) with known defects, for the px4-logs lab.

No real flight log ships with the course, so this writes one byte by byte, following the ULog file
format (docs.px4.io, "ULog File Format"): 16-byte header, the B flag-bits message, F formats, I info,
P parameters, then A subscriptions, D data, L logged strings and one O dropout. Topic and field names
are those of PX4 v1.18.0 (msg/*.msg); each format carries only the fields the lab reads, so the file is
small. Real logs define every field and add padding; pyulog reads both the same way.

    python make_ulog.py demo.ulg            # 90 s mission with a damaged prop, GPS jamming, low battery
    python make_ulog.py clean.ulg --clean   # the same flight without the defects

Defects in the demo flight (what the report must find):
  35-90 s  damaged propeller on motor 3: accel vibration x4, accel clipping, rate tracking error,
           motor 3 near full output from 38 to 46 s
  41.0 s   420 ms logging dropout (SD write pause)
  44-50 s  GPS jamming: indicator 120, jamming_state 3, 7 satellites, eph 3.5 m, pos_test_ratio up to 1.4
  6S 1500 mAh pack fitted at 35 % charge: warning LOW at 53 s (BAT_LOW_THR 0.15), CRITICAL at 71 s
           (BAT_CRIT_THR 0.07) -> failsafe RTL, LAND 8 s later, landing detected at 88 s
"""
from __future__ import annotations

import argparse
import math
import random
import struct

MAGIC = b"ULog\x01\x12\x35"
TYPES = {"uint64_t": "Q", "int32_t": "i", "uint32_t": "I", "uint16_t": "H", "uint8_t": "B", "float": "f", "bool": "?"}

# topic -> list of (type, name, array length or 0); timestamp first, as ULog requires
TOPICS = {
    "vehicle_status": [("uint64_t", "timestamp", 0), ("uint8_t", "arming_state", 0), ("uint8_t", "nav_state", 0),
                       ("bool", "failsafe", 0)],
    "sensor_combined": [("uint64_t", "timestamp", 0), ("float", "gyro_rad", 3), ("float", "accelerometer_m_s2", 3)],
    "vehicle_angular_velocity": [("uint64_t", "timestamp", 0), ("float", "xyz", 3)],
    "vehicle_rates_setpoint": [("uint64_t", "timestamp", 0), ("float", "roll", 0), ("float", "pitch", 0),
                               ("float", "yaw", 0)],
    "vehicle_imu_status": [("uint64_t", "timestamp", 0), ("uint32_t", "accel_clipping", 3),
                           ("float", "accel_vibration_metric", 0), ("float", "gyro_vibration_metric", 0)],
    "actuator_motors": [("uint64_t", "timestamp", 0), ("float", "control", 12)],
    "battery_status": [("uint64_t", "timestamp", 0), ("float", "voltage_v", 0), ("float", "current_a", 0),
                       ("float", "remaining", 0), ("float", "discharged_mah", 0), ("uint8_t", "warning", 0)],
    "sensor_gps": [("uint64_t", "timestamp", 0), ("uint8_t", "fix_type", 0), ("float", "eph", 0), ("float", "epv", 0),
                   ("uint8_t", "satellites_used", 0), ("int32_t", "jamming_indicator", 0),
                   ("uint8_t", "jamming_state", 0)],
    "estimator_status": [("uint64_t", "timestamp", 0), ("float", "vel_test_ratio", 0), ("float", "pos_test_ratio", 0),
                         ("float", "hgt_test_ratio", 0), ("float", "hdg_test_ratio", 0)],
}
T0 = 20_000_000            # log start, us since boot
DUR = 90.0                 # s


def msg(kind: bytes, payload: bytes) -> bytes:
    return struct.pack("<HB", len(payload), kind[0]) + payload


def keyed(key: str, value: bytes) -> bytes:
    k = key.encode()
    return struct.pack("<B", len(k)) + k + value


class Writer:
    def __init__(self):
        self.out = bytearray(MAGIC + b"\x01" + struct.pack("<Q", T0))
        self.out += msg(b"B", bytes(8) + bytes(8) + bytes(24))           # flag bits: no appended data
        self.ids = {}
        self.packers = {}
        for name, fields in TOPICS.items():
            spec = "".join(f"{t}[{n}] {f};" if n else f"{t} {f};" for t, f, n in fields)
            self.out += msg(b"F", f"{name}:{spec}".encode())
            self.packers[name] = "<" + "".join(TYPES[t] * (n or 1) for t, _, n in fields)
        for key, val in (("sys_name", "PX4"), ("ver_hw", "SYNTHETIC_FMU"), ("ver_sw_release_str", "v1.18.0"),
                         ("sys_uuid", "course-px4-logs-demo")):
            b = val.encode()
            self.out += msg(b"I", keyed(f"char[{len(b)}] {key}", b))
        for key, val in (("SDLOG_MODE", 0), ("SDLOG_PROFILE", 1), ("SDLOG_BACKEND", 3)):
            self.out += msg(b"P", keyed(f"int32_t {key}", struct.pack("<i", val)))
        for i, name in enumerate(TOPICS):
            self.ids[name] = i
            self.out += msg(b"A", struct.pack("<BH", 0, i) + name.encode())

    def data(self, name: str, t_s: float, *values):
        flat = []
        for v in values:
            flat.extend(v if isinstance(v, (list, tuple)) else [v])
        payload = struct.pack(self.packers[name], int(T0 + t_s * 1e6), *flat)
        self.out += msg(b"D", struct.pack("<H", self.ids[name]) + payload)

    def text(self, t_s: float, level: str, text: str):
        self.out += msg(b"L", struct.pack("<BQ", ord(level), int(T0 + t_s * 1e6)) + text.encode())

    def dropout(self, ms: int):
        self.out += msg(b"O", struct.pack("<H", ms))


def flight(clean: bool, seed: int = 7, gps_off: tuple[float, float] | None = None) -> bytes:
    rnd = random.Random(seed)
    w = Writer()
    events = []                                   # (t, kind, args) merged in time order below
    dt = 0.005                                    # sensor_combined at 200 Hz
    n = int(DUR / dt)
    clip = [0, 0, 0]
    gyro_ref = [0.0, 0.0, 0.0]
    nav, failsafe, warn = 17, False, 0
    used_mah, t_rtl = 0.0, 0.0
    sent_msgs = set()
    for k in range(n):
        t = k * dt
        bad = not clean and t >= 35.0
        sat3 = not clean and 38.0 <= t < 46.0
        jam = not clean and 44.0 <= t < 50.0
        # --- battery: 6S 1500 mAh; the demo pack went up at 35 % charge, the clean one full
        cur = (18.0 + 4.0 * abs(0.25 * math.sin(2 * math.pi * 0.20 * t)) + (6.0 if bad else 0.0)) if 1.0 <= t < 88.0 else 0.8
        used_mah += cur * dt / 3.6
        rem = max(0.0, (1.0 if clean else 0.35) - used_mah / 1500.0)
        if rem < 0.15 and warn == 0:              # BAT_LOW_THR default 0.15
            warn = 1
            events.append((t, "text", ("4", "Low battery")))
        if rem < 0.07 and warn == 1:              # BAT_CRIT_THR default 0.07 -> failsafe RTL
            warn, nav, failsafe, t_rtl = 2, 5, True, t
            events.append((t, "text", ("2", "Critical battery")))
            events.append((t + 0.01, "text", ("2", "Failsafe activated")))
        if t >= 8.0 and nav == 17:
            nav = 3
        if nav == 5 and t >= t_rtl + 8.0:
            nav = 18
        if nav == 3 and t >= 82.0:
            nav = 18
        if t >= 88.0 and "landed" not in sent_msgs:
            sent_msgs.add("landed")
            events.append((t, "text", ("6", "Landing detected")))
        in_air = 1.0 <= t < 88.0
        # --- attitude-rate setpoint: gentle mission manoeuvres, rad/s
        sp = [0.25 * math.sin(2 * math.pi * 0.20 * t) * in_air,
              0.20 * math.sin(2 * math.pi * 0.13 * t + 1.0) * in_air,
              0.10 * math.sin(2 * math.pi * 0.05 * t) * in_air]
        lag = 0.92 if not bad else 0.80
        noise_g = 0.01 if not bad else 0.25
        for i in range(3):                        # first-order lag of the rate loop
            gyro_ref[i] += (sp[i] - gyro_ref[i]) * (1 - lag)
        gyro = [g + rnd.gauss(0, noise_g) + (0.05 * math.sin(2 * math.pi * 95 * t) if bad else 0.0) for g in gyro_ref]
        # accel: gravity on z (FRD, -9.81 when level) + manoeuvre + vibration
        vib = 0.18 if not bad else 1.6
        acc = [rnd.gauss(0, vib) + 0.4 * sp[1] * 9.81, rnd.gauss(0, vib) - 0.4 * sp[0] * 9.81,
               -9.81 + rnd.gauss(0, vib * 1.3)]
        if bad:
            acc[2] += 6.0 * math.sin(2 * math.pi * 95 * t)
        lost = not clean and 41.0 <= t < 41.42    # the logger dropped these 420 ms
        if lost:
            if abs(t - 41.0) < dt / 2:
                w.dropout(420)
            continue
        w.data("sensor_combined", t, gyro, acc)
        if bad and k % 40 == 0:                   # a few clipped samples per second
            clip[2] += rnd.randint(1, 4)
        if k % 4 == 0:                            # 50 Hz
            w.data("vehicle_angular_velocity", t, gyro)
            w.data("vehicle_rates_setpoint", t, sp[0], sp[1], sp[2])
        if k % 20 == 0:                           # 10 Hz
            hover = 0.42 if in_air else 0.0
            u = [hover + rnd.gauss(0, 0.02 if not bad else 0.05) + 0.1 * (sp[0] if i in (0, 3) else -sp[0])
                 for i in range(4)]
            if bad:
                u[2] += 0.18                      # damaged prop: motor 3 works harder
            if sat3:
                u[2] = 0.97 + rnd.random() * 0.03
            if t > 89.0:
                u = [float("nan")] * 4            # disarmed
            w.data("actuator_motors", t, [min(1.0, x) if x == x else x for x in u] + [float("nan")] * 8)
        if k % 40 == 0:                           # 5 Hz
            volt = 6 * (3.6 + 0.45 * rem) - cur * 0.030      # BAT_V_EMPTY 3.6, BAT_V_CHARGED 4.05
            w.data("battery_status", t, volt, cur, rem, used_mah, warn)
            ratio = 0.25 + rnd.random() * 0.1
            pos_r = ratio + (0.9 + 0.25 * math.sin(math.pi * (t - 44.0) / 6.0) if jam else 0.0)
            w.data("estimator_status", t, ratio * 0.8, pos_r, ratio * 0.6, ratio * 0.5)
            w.data("vehicle_status", t, 2 if t < 89.0 else 1, nav, failsafe)
        if k % 200 == 0:                          # 1 Hz
            gvib = 0.004 if not bad else 0.020
            avib = (1.4 if not bad else 6.1) * (1 if in_air else 0.2) + rnd.random() * 0.2
            w.data("vehicle_imu_status", t, list(clip), avib, gvib)
            if gps_off and gps_off[0] <= t < gps_off[1]:
                pass                              # receiver silent, as after `failure gps off` in SITL
            elif jam:
                w.data("sensor_gps", t, 3, 3.5, 6.0, 7, 120, 3)
                if "jam" not in sent_msgs:
                    sent_msgs.add("jam")
                    events.append((t, "text", ("4", "GPS jamming detected")))
            else:
                w.data("sensor_gps", t, 3, 0.6 + rnd.random() * 0.2, 1.1, 16, 25 + rnd.randint(0, 10), 1)
        while events and events[0][0] <= t:
            _, kind, args = events.pop(0)
            if kind == "text":
                w.text(t, *args)
    return bytes(w.out)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("out")
    ap.add_argument("--clean", action="store_true", help="the same flight without the defects")
    ap.add_argument("--gps-off", metavar="T0,T1", help="no sensor_gps between T0 and T1 seconds")
    a = ap.parse_args()
    data = flight(a.clean, gps_off=tuple(float(x) for x in a.gps_off.split(",")) if a.gps_off else None)
    with open(a.out, "wb") as f:
        f.write(data)
    print(f"{a.out}: {len(data)} bytes, {DUR:.0f} s, {'clean' if a.clean else 'with defects'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

#!/usr/bin/env python3
"""First-pass report on a PX4 ULog (.ulg) with pyulog: the checks you would do by eye in Flight Review.

    pip install pyulog
    python ulog_report.py log.ulg                 # text report, exit 1 if any check FAILs
    python ulog_report.py log.ulg --csv out/      # also the per-second table used by the report

Checks, in the order the course reads a log (topic names as in PX4 v1.18.0):
  log       duration, dropouts (logger O messages), logged messages WARNING and above
  modes     vehicle_status.nav_state changes and the failsafe flag
  vibration vehicle_imu_status.accel_vibration_metric and accel_clipping; peak-to-peak of
            sensor_combined acceleration in 1 s windows (PX4 docs: > 2-3 m/s^2 is strong vibration)
  rates     vehicle_rates_setpoint against vehicle_angular_velocity: RMS error per axis
  motors    actuator_motors: time near full output, average imbalance between motors
  battery   battery_status: minimum voltage, peak current, warning levels
  gps       sensor_gps (or vehicle_gps_position): satellites, eph, jamming_indicator, jamming_state
            (Flight Review: >= 12 satellites, eph < 1 m; indicator <= 40 fine, >= 80 inspect)
  ekf       estimator_status *_test_ratio: time above 1.0 (innovation outside the gate)

Thresholds that PX4 does not document are course defaults and are printed as such; change them
with --set name=value. A missing topic is reported as "skip", not as a failure: a log with a reduced
SDLOG_PROFILE or from another vehicle type simply has less to check.
"""
from __future__ import annotations

import argparse
import math
import os
import sys
import warnings

import numpy as np
from pyulog import ULog

NAV = {0: "MANUAL", 1: "ALTCTL", 2: "POSCTL", 3: "MISSION", 4: "LOITER", 5: "RTL", 10: "ACRO", 12: "DESCEND",
       13: "TERMINATION", 14: "OFFBOARD", 15: "STAB", 17: "TAKEOFF", 18: "LAND"}
BAT_WARN = {0: "none", 1: "LOW", 2: "CRITICAL", 3: "EMERGENCY", 4: "FAILED"}
# course defaults (not PX4 limits) unless noted
LIMITS = {
    "pkpk_warn": 2.0, "pkpk_fail": 3.0,      # m/s^2, PX4 docs "Flight Log Analysis"
    "vib_ratio": 3.0,                        # metric vs its own median in the first in-air 10 s
    "rate_rms_dps": 10.0,                    # deg/s, RMS rate tracking error roll/pitch
    "motor_hi": 0.95, "motor_hi_pct": 2.0,   # control >= 0.95 for more than 2 % of air time
    "imbalance": 0.08,                       # spread of average motor commands
    "sats_min": 12, "eph_max": 1.0,          # Flight Review "GPS Uncertainty"
    "jam_warn": 40, "jam_fail": 80,          # Flight Review "GPS Noise & Jamming" (u-blox scale)
    "dropout_ms": 100,                       # single dropout longer than this -> WARN
}


def topic(ulog: ULog, *names: str):
    for name in names:
        for d in ulog.data_list:
            if d.name == name and d.multi_id == 0:
                return d
    return None


def arr(d, field: str) -> np.ndarray:
    return np.asarray(d.data[field], dtype=float)


def seconds(ulog: ULog, d) -> np.ndarray:
    return (np.asarray(d.data["timestamp"], dtype=float) - ulog.start_timestamp) / 1e6


class Report:
    def __init__(self):
        self.rows: list[tuple[str, str, str]] = []

    def add(self, verdict: str, check: str, text: str):
        self.rows.append((verdict, check, text))

    @property
    def failed(self) -> bool:
        return any(v == "FAIL" for v, _, _ in self.rows)

    def print(self, out=None):
        for v, c, t in self.rows:
            print(f"{v:<4}  {c:<9} {t}", file=out or sys.stdout)


def air_mask(ulog: ULog, t: np.ndarray) -> np.ndarray:
    """In-air approximation: armed and the motors above idle. Uses actuator_motors if present."""
    m = topic(ulog, "actuator_motors")
    if m is None:
        return np.ones_like(t, dtype=bool)
    tm = seconds(ulog, m)
    with warnings.catch_warnings():                 # all-NaN columns = disarmed
        warnings.simplefilter("ignore", RuntimeWarning)
        u = np.nanmean(np.vstack([arr(m, f"control[{i}]") for i in range(4)]), axis=0)
    u = np.nan_to_num(u, nan=0.0)
    idx = np.clip(np.searchsorted(tm, t) - 1, 0, len(tm) - 1)
    return u[idx] > 0.2


def check_log(ulog: ULog, r: Report):
    dur = (ulog.last_timestamp - ulog.start_timestamp) / 1e6
    r.add("info", "log", f"{dur:.1f} s, {len(ulog.data_list)} topic instances, "
          f"SDLOG_PROFILE={ulog.initial_parameters.get('SDLOG_PROFILE', '?')}")
    drops = [d.duration for d in ulog.dropouts]
    if drops:
        v = "WARN" if max(drops) > LIMITS["dropout_ms"] else "ok"
        r.add(v, "log", f"dropouts: {len(drops)}, total {sum(drops)} ms, max {max(drops)} ms "
              f"(SD write pauses; > {LIMITS['dropout_ms']} ms gaps hide events)")
    else:
        r.add("ok", "log", "no dropouts")
    for m in ulog.logged_messages:
        if m.log_level <= ord("4"):
            t = (m.timestamp - ulog.start_timestamp) / 1e6
            r.add("info", "log", f"{t:6.1f} s  {m.log_level_str():<8} {m.message}")


def check_modes(ulog: ULog, r: Report):
    d = topic(ulog, "vehicle_status")
    if d is None:
        return r.add("skip", "modes", "no vehicle_status")
    t, nav, fs = seconds(ulog, d), d.data["nav_state"], d.data.get("failsafe")
    parts, last = [], None
    for i in range(len(t)):
        state = (int(nav[i]), bool(fs[i]) if fs is not None else False)
        if state != last:
            parts.append(f"{t[i]:.1f} s {NAV.get(state[0], state[0])}{' (failsafe)' if state[1] else ''}")
            last = state
    r.add("info", "modes", " -> ".join(parts))
    if fs is not None and np.any(fs):
        r.add("WARN", "modes", f"failsafe active from {t[np.argmax(fs)]:.1f} s: find the cause above it")


def check_vibration(ulog: ULog, r: Report):
    s = topic(ulog, "vehicle_imu_status")
    if s is not None:
        t = seconds(ulog, s)
        vib = arr(s, "accel_vibration_metric")
        air = air_mask(ulog, t)
        base_sel = air & (t < t[air][0] + 10) if air.any() else air
        base = float(np.median(vib[base_sel])) if base_sel.any() else float(np.median(vib))
        ratio = vib / max(base, 1e-6)
        hi = air & (ratio > LIMITS["vib_ratio"])
        txt = f"accel_vibration_metric median {np.median(vib[air]):.2f}, max {vib.max():.2f} m/s^2; first 10 s in air {base:.2f}"
        if hi.any():
            r.add("WARN", "vibration", f"{txt}; x{ratio[hi].max():.1f} of that from {t[hi][0]:.0f} s")
        else:
            r.add("ok", "vibration", txt)
        clip = np.vstack([arr(s, f"accel_clipping[{i}]") for i in range(3)])
        total = clip[:, -1] - clip[:, 0]
        if total.sum() > 0:
            first = t[np.argmax(clip.sum(axis=0) > clip[:, 0].sum())]
            r.add("FAIL", "vibration", f"accel clipping x/y/z = {int(total[0])}/{int(total[1])}/{int(total[2])} "
                  f"samples, first at {first:.0f} s: the IMU hit its range, the estimate is wrong there")
        else:
            r.add("ok", "vibration", "no accel clipping")
    else:
        r.add("skip", "vibration", "no vehicle_imu_status")
    c = topic(ulog, "sensor_combined")
    if c is None:
        return r.add("skip", "vibration", "no sensor_combined")
    t = seconds(ulog, c)
    acc = np.vstack([arr(c, f"accelerometer_m_s2[{i}]") for i in range(3)])
    air = air_mask(ulog, t)
    worst, bad_s, n = 0.0, [], 0
    for w0 in np.arange(math.floor(t[0]), t[-1] - 1, 1.0):
        sel = (t >= w0) & (t < w0 + 1) & air
        if sel.sum() < 20:
            continue
        n += 1
        seg = acc[:, sel]
        tt = t[sel] - w0
        seg = seg - np.array([np.polyval(np.polyfit(tt, a, 1), tt) for a in seg])   # remove manoeuvre trend
        pk = float(np.max(seg.max(axis=1) - seg.min(axis=1)))
        worst = max(worst, pk)
        if pk > LIMITS["pkpk_fail"]:
            bad_s.append(w0)
    v = "FAIL" if bad_s else ("WARN" if worst > LIMITS["pkpk_warn"] else "ok")
    where = f", {len(bad_s)} of {n} s above {LIMITS['pkpk_fail']}, from {bad_s[0]:.0f} s" if bad_s else ""
    r.add(v, "vibration", f"accel peak-to-peak (1 s windows, trend removed) max {worst:.1f} m/s^2{where}")


def check_rates(ulog: ULog, r: Report):
    sp, gy = topic(ulog, "vehicle_rates_setpoint"), topic(ulog, "vehicle_angular_velocity")
    if sp is None or gy is None:
        return r.add("skip", "rates", "need vehicle_rates_setpoint and vehicle_angular_velocity")
    ts, tg = seconds(ulog, sp), seconds(ulog, gy)
    air = air_mask(ulog, tg)
    out = []
    worst = 0.0
    for ax, sname, gname in (("roll", "roll", "xyz[0]"), ("pitch", "pitch", "xyz[1]"), ("yaw", "yaw", "xyz[2]")):
        s_i = np.interp(tg, ts, arr(sp, sname))
        err = np.degrees(arr(gy, gname) - s_i)[air]
        rms = float(np.sqrt(np.mean(err ** 2))) if err.size else float("nan")
        out.append(f"{ax} {rms:.1f}")
        if ax != "yaw":
            worst = max(worst, rms)
    v = "WARN" if worst > LIMITS["rate_rms_dps"] else "ok"
    r.add(v, "rates", "RMS rate error in air, deg/s: " + ", ".join(out) +
          f" (course limit {LIMITS['rate_rms_dps']:.0f} roll/pitch)")
    # the same per 10 s, to see when it changed
    seg = []
    for w0 in np.arange(0, tg[-1], 10.0):
        sel = air & (tg >= w0) & (tg < w0 + 10)
        if sel.sum() < 50:
            continue
        e = np.degrees(arr(gy, "xyz[0]")[sel] - np.interp(tg[sel], ts, arr(sp, "roll")))
        seg.append(f"{w0:.0f}:{np.sqrt(np.mean(e ** 2)):.0f}")
    r.add("info", "rates", "roll RMS by 10 s window (start s:deg/s): " + " ".join(seg))


def check_motors(ulog: ULog, r: Report):
    m = topic(ulog, "actuator_motors")
    if m is None:
        return r.add("skip", "motors", "no actuator_motors")
    t = seconds(ulog, m)
    u = np.vstack([arr(m, f"control[{i}]") for i in range(12)])
    used = [i for i in range(12) if np.isfinite(u[i]).any()]
    u = u[used]
    air = air_mask(ulog, t)
    if not air.any():
        return r.add("skip", "motors", "never above idle")
    hi = np.mean(u[:, air] >= LIMITS["motor_hi"], axis=1) * 100
    means = np.nanmean(u[:, air], axis=1)
    worst = int(np.argmax(hi))
    if hi[worst] > LIMITS["motor_hi_pct"]:
        sel = air & (u[worst] >= LIMITS["motor_hi"])
        r.add("FAIL", "motors", f"motor {used[worst] + 1} at >= {LIMITS['motor_hi']} for {hi[worst]:.1f} % of air "
              f"time ({t[sel][0]:.0f}-{t[sel][-1]:.0f} s): no headroom left for control")
    else:
        r.add("ok", "motors", f"near-full output at most {hi.max():.1f} % of air time")
    spread = float(means.max() - means.min())
    v = "WARN" if spread > LIMITS["imbalance"] else "ok"
    r.add(v, "motors", "average command " + ", ".join(f"m{i + 1} {x:.2f}" for i, x in zip(used, means)) +
          f"; spread {spread:.2f} (course limit {LIMITS['imbalance']})")


def check_battery(ulog: ULog, r: Report):
    b = topic(ulog, "battery_status")
    if b is None:
        return r.add("skip", "battery", "no battery_status")
    t = seconds(ulog, b)
    v, i = arr(b, "voltage_v"), arr(b, "current_a")
    ok_v, ok_i = v > 0, i >= 0                       # 0 V and -1 A mean "invalid"
    k = int(np.argmin(np.where(ok_v, v, np.inf)))
    txt = f"min {v[k]:.2f} V at {t[k]:.0f} s (current {i[k]:.1f} A); peak {i[ok_i].max():.1f} A"
    if "discharged_mah" in b.data:
        txt += f"; used {arr(b, 'discharged_mah')[-1]:.0f} mAh"
    r.add("info", "battery", txt)
    w = b.data["warning"]
    for lvl in sorted(set(int(x) for x in w) - {0}):
        first = t[np.argmax(w == lvl)]
        r.add("WARN" if lvl == 1 else "FAIL", "battery", f"warning {BAT_WARN.get(lvl, lvl)} from {first:.1f} s")


def check_gps(ulog: ULog, r: Report):
    g = topic(ulog, "sensor_gps", "vehicle_gps_position")
    if g is None:
        return r.add("skip", "gps", "no sensor_gps")
    t = seconds(ulog, g)
    if len(t) > 2:
        gaps = np.diff(t)
        k = int(np.argmax(gaps))
        if gaps[k] > 3 * np.median(gaps):
            r.add("WARN", "gps", f"no {g.name} for {gaps[k]:.1f} s ({t[k]:.0f}-{t[k + 1]:.0f} s): receiver lost "
                  "or disconnected; see the modes line for the reaction")
    sats, eph = arr(g, "satellites_used"), arr(g, "eph")
    k = int(np.argmin(sats))
    v = "WARN" if sats[k] < LIMITS["sats_min"] or eph.max() > LIMITS["eph_max"] else "ok"
    r.add(v, "gps", f"satellites min {int(sats[k])} at {t[k]:.0f} s (median {np.median(sats):.0f}); "
          f"eph median {np.median(eph):.1f}, max {eph.max():.1f} m")
    if "jamming_indicator" in g.data:
        j = arr(g, "jamming_indicator")
        v = "FAIL" if j.max() >= LIMITS["jam_fail"] else ("WARN" if j.max() > LIMITS["jam_warn"] else "ok")
        txt = f"jamming_indicator median {np.median(j):.0f}, max {j.max():.0f}"
        if "jamming_state" in g.data and np.any(g.data["jamming_state"] == 3):
            sel = g.data["jamming_state"] == 3
            txt += f"; jamming_state DETECTED {t[sel][0]:.0f}-{t[sel][-1]:.0f} s"
        r.add(v, "gps", txt)


def check_ekf(ulog: ULog, r: Report):
    e = topic(ulog, "estimator_status")
    if e is None:
        return r.add("skip", "ekf", "no estimator_status")
    t = seconds(ulog, e)
    dt = float(np.median(np.diff(t))) if len(t) > 1 else 0.0
    bad = []
    for f in ("vel_test_ratio", "pos_test_ratio", "hgt_test_ratio", "hdg_test_ratio"):
        if f not in e.data:
            continue
        x = arr(e, f)
        over = x > 1.0
        if over.any():
            bad.append(f"{f} max {x.max():.2f}, {over.sum() * dt:.1f} s above 1.0 from {t[over][0]:.0f} s")
    if bad:
        for b in bad:
            r.add("WARN", "ekf", b + ": measurements rejected, see the sensor behind it")
    else:
        r.add("ok", "ekf", "all test ratios below 1.0")


def write_csv(ulog: ULog, out: str):
    os.makedirs(out, exist_ok=True)
    for d in ulog.data_list:
        cols = [k for k in d.data]
        path = os.path.join(out, f"{d.name}_{d.multi_id}.csv")
        with open(path, "w") as f:
            f.write(",".join(cols) + "\n")
            for row in zip(*(d.data[c] for c in cols)):
                f.write(",".join(str(x) for x in row) + "\n")


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("ulg")
    ap.add_argument("--csv", metavar="DIR", help="also write every topic as CSV (like ulog2csv)")
    ap.add_argument("--set", action="append", default=[], metavar="NAME=VALUE", help="override a limit")
    a = ap.parse_args(argv)
    for kv in a.set:
        k, v = kv.split("=", 1)
        LIMITS[k] = type(LIMITS[k])(v)
    ulog = ULog(a.ulg)
    r = Report()
    for check in (check_log, check_modes, check_vibration, check_rates, check_motors, check_battery, check_gps, check_ekf):
        check(ulog, r)
    r.print()
    if a.csv:
        write_csv(ulog, a.csv)
    return 1 if r.failed else 0


if __name__ == "__main__":
    raise SystemExit(main())

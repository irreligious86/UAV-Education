#!/usr/bin/env python3
"""First pass over an INAV Blackbox log decoded to CSV by `blackbox_decode --merge-gps`.

One line per check: `info`, `WARN` or `FAIL`; exit code 1 when at least one FAIL. Columns are found by
name, so a CSV with more or fewer fields works: a check whose columns are missing is skipped and says so.
Field meanings and enums follow INAV 9.1.0 (blackbox.c, navigation_private.h, failsafe.h, runtime_config.h).

    python bb_report.py LOG00001.01.csv
    python bb_report.py LOG00001.01.csv --cells 4 --acc1g 4096 --set rate_rms_dps=12
"""
import argparse
import csv
import math
import statistics
import sys

# navPersistentId_e, INAV 9.1.0 navigation_private.h
NAV_STATE = {
    0: "UNDEFINED", 1: "IDLE", 2: "ALTHOLD_INITIALIZE", 3: "ALTHOLD", 6: "POSHOLD_3D_INITIALIZE",
    7: "POSHOLD_3D", 8: "RTH_INITIALIZE", 9: "RTH_CLIMB_TO_SAFE_ALT", 10: "RTH_HEAD_HOME",
    11: "RTH_LOITER_PRIOR_TO_LANDING", 12: "RTH_LANDING", 13: "RTH_FINISHING", 14: "RTH_FINISHED",
    15: "WAYPOINT_INITIALIZE", 16: "WAYPOINT_PRE_ACTION", 17: "WAYPOINT_IN_PROGRESS", 18: "WAYPOINT_REACHED",
    19: "WAYPOINT_NEXT", 20: "WAYPOINT_FINISHED", 21: "WAYPOINT_RTH_LAND", 22: "EMERGENCY_LANDING_INITIALIZE",
    23: "EMERGENCY_LANDING", 24: "EMERGENCY_LANDING_FINISHED", 25: "LAUNCH_INITIALIZE", 26: "LAUNCH_WAIT",
    28: "LAUNCH_IN_PROGRESS", 29: "COURSE_HOLD_INITIALIZE", 30: "COURSE_HOLD", 31: "COURSE_HOLD_ADJUSTING",
    32: "CRUISE_INITIALIZE", 33: "CRUISE", 34: "CRUISE_ADJUSTING", 35: "WAYPOINT_HOLD_TIME",
    36: "RTH_LOITER_ABOVE_HOME", 38: "RTH_TRACKBACK", 39: "MIXERAT_INITIALIZE", 40: "MIXERAT_IN_PROGRESS",
    41: "MIXERAT_ABORT", 42: "FW_LANDING_CLIMB_TO_LOITER", 43: "FW_LANDING_LOITER", 44: "FW_LANDING_APPROACH",
    45: "FW_LANDING_GLIDE", 46: "FW_LANDING_FLARE", 47: "FW_LANDING_ABORT", 48: "FW_LANDING_FINISHED",
    49: "SEND_TO_INITIALIZE", 50: "SEND_TO", 51: "SEND_TO_FINISHED",
}
# flightModeFlags_e, INAV 9.1.0 runtime_config.h: activeFlightModeFlags is printed as a number
ACTIVE_MODE = ["ANGLE", "HORIZON", "HEADING", "NAV_ALTHOLD", "NAV_RTH", "NAV_POSHOLD", "HEADFREE",
               "NAV_LAUNCH", "MANUAL", "FAILSAFE", "AUTO_TUNE", "NAV_WP", "NAV_COURSE_HOLD", "FLAPERON",
               "TURN_ASSISTANT", "TURTLE", "SOARING", "ANGLEHOLD", "NAV_FW_AUTOLAND", "NAV_SEND_TO"]
NAV_FLAG = {0: "ALT_TRUSTED", 1: "AGL_TRUSTED", 2: "POS_TRUSTED", 3: "TERRAIN_FOLLOWING", 5: "HEADING_TRUSTED"}
HW_SENSORS = ["gyro", "acc", "compass", "baro", "GPS", "rangefinder", "pitot"]
HW_STATUS = {0: "none", 1: "ok", 2: "unavailable", 3: "unhealthy"}

DEFAULTS = {
    "gap_factor": 5.0,          # a step in time this many times the median step is a gap
    "vibe_ratio_warn": 2.0,     # accVib against the first seconds in the air (course default)
    "vibe_ratio_fail": 3.0,
    "vibe_g_warn": 0.3,         # absolute, only with --acc1g (course default)
    "rate_rms_dps": 15.0,       # roll/pitch axisRate vs gyroADC RMS (course default)
    "motor_max_us": 2000.0,     # INAV MAX_THROTTLE for multirotors and planes
    "motor_min_us": 1000.0,     # min_command default
    "sat_warn_pct": 2.0,        # time in the air with a motor within 1 % of motor_max_us
    "sat_fail_pct": 5.0,
    "imbalance_pct": 8.0,       # one motor's mean against the others, % of the range
    "cell_warn_v": 3.3,         # lowest per-cell voltage under load
    "cell_fail_v": 3.0,
    "min_sats": 6,              # gps_min_sats default
    "max_eph_cm": 1000,         # inav_max_eph_epv default: above it the position is not valid
    "pos_err_warn_m": 5.0,      # |navPos - navTgtPos| horizontally while a position mode is active
}


class Report:
    def __init__(self):
        self.fails = 0

    def line(self, level, section, text):
        if level == "FAIL":
            self.fails += 1
        print(f"{level:<4} {section}: {text}")


def num(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def load(path):
    with open(path, newline="") as f:
        r = csv.reader(f)
        header = [h.strip() for h in next(r)]
        cols = {h: [] for h in header}
        for row in r:
            if len(row) != len(header):
                continue
            for h, v in zip(header, row):
                cols[h].append(v.strip())
    return cols


def column(cols, name):
    """Column by exact name or by name before the unit, e.g. 'vbat' finds 'vbat (V)'."""
    if name in cols:
        return cols[name]
    for h in cols:
        if h.split(" (")[0] == name:
            return cols[h]
    return None


def numeric(cols, name):
    c = column(cols, name)
    return None if c is None else [num(v) for v in c]


def spans(t, mask, join=0.5):
    """[(start, end)] of runs where mask is true; runs closer than `join` seconds are merged."""
    out, start = [], None
    for ti, m in zip(t, mask):
        if m and start is None:
            start = ti
        if not m and start is not None:
            out.append((start, ti))
            start = None
    if start is not None:
        out.append((start, t[-1]))
    merged = []
    for a, b in out:
        if merged and a - merged[-1][1] < join:
            merged[-1] = (merged[-1][0], b)
        else:
            merged.append((a, b))
    return merged


def fmt_spans(sp):
    return ", ".join(f"{a:.1f}-{b:.1f} s" for a, b in sp[:4]) + (" ..." if len(sp) > 4 else "")


def check_log(rep, cols, t, lim):
    dt = [b - a for a, b in zip(t, t[1:])]
    med = statistics.median(dt)
    gaps = [(t[i], d) for i, d in enumerate(dt) if d > lim["gap_factor"] * med]
    rate = 1 / med if med > 0 else 0
    rep.line("info", "log", f"{t[-1] - t[0]:.1f} s, {len(t)} frames, {rate:.0f} Hz logged")
    if gaps:
        worst = max(d for _, d in gaps)
        rep.line("WARN", "log", f"{len(gaps)} gap(s) in time, max {worst * 1000:.0f} ms at "
                 + ", ".join(f"{a:.1f} s" for a, _ in gaps[:3]) + " - frames lost, the event may be in the gap")
    else:
        rep.line("info", "log", "no gaps in time")


def check_modes(rep, cols, t):
    nav = numeric(cols, "navState")
    if nav is None:
        rep.line("info", "modes", "skipped: no navState column")
        return
    changes, last = [], None
    for ti, v in zip(t, nav):
        if v is not None and v != last:
            changes.append((ti, int(v)))
            last = v
    rep.line("info", "modes", "navState " + " -> ".join(f"{ti:.1f} s {NAV_STATE.get(v, v)}" for ti, v in changes[:12])
             + (" ..." if len(changes) > 12 else ""))
    act = numeric(cols, "activeFlightModeFlags")
    sw = column(cols, "flightModeFlags")
    fs = column(cols, "failsafePhase")
    if act is not None:
        prev = None
        for i, v in enumerate(act):
            if v is None or v == prev:
                continue
            prev = v
            names = [n for b, n in enumerate(ACTIVE_MODE) if int(v) >> b & 1]
            if "NAV_RTH" in names and sw is not None and "NAVRTH" not in sw[i]:
                why = "failsafe" if "FAILSAFE" in names else "not the RTH switch"
                rep.line("WARN", "modes", f"{t[i]:.1f} s RTH active ({'|'.join(names)}) while the switches show "
                         f"{sw[i]} - RTH by {why}")
    if fs is not None:
        prev, seq = None, []
        for ti, v in zip(t, fs):
            if v != prev:
                seq.append((ti, v))
                prev = v
        if len(seq) > 1 or (seq and seq[0][1] not in ("IDLE", "0")):
            rep.line("WARN", "failsafe", " -> ".join(f"{ti:.1f} s {v}" for ti, v in seq))
        else:
            rep.line("info", "failsafe", "failsafePhase IDLE for the whole log")


def check_rx(rep, cols, t):
    rx = numeric(cols, "rxSignalReceived")
    if rx is None:
        rep.line("info", "rx", "skipped: no rxSignalReceived column")
        return
    lost = spans(t, [v == 0 for v in rx])
    if lost:
        text = f"no RC signal {fmt_spans(lost)}"
        fs = column(cols, "failsafePhase")
        if fs is not None:
            start = lost[0][0]
            later = [ti for ti, v in zip(t, fs) if ti >= start and v not in ("IDLE", "0")]
            if later:
                text += f"; failsafe {later[0] - start:.1f} s after the loss (200 ms + failsafe_delay x 100 ms)"
            elif t[-1] - lost[-1][1] < 0.1:
                # The log ends while the signal is still lost: a DROP failsafe disarms in the same call
                # that leaves IDLE, so no S frame with another phase is written. The raw file has the answer.
                text += (f"; the log ends {t[-1] - lost[-1][0]:.1f} s after the loss with failsafePhase IDLE - "
                         "read the disarm reason: grep -a \"End of log\" in the raw log (6 = failsafe)")
            else:
                text += "; failsafePhase stayed IDLE - check failsafe_mission_delay and the receiver's failsafe"
        rep.line("FAIL", "rx", text)
    else:
        rep.line("info", "rx", "RC signal present for the whole log")


def airborne_mask(cols, t):
    thr = numeric(cols, "rcCommand[3]")
    if thr is None:
        return [True] * len(t)
    idle = min(v for v in thr if v is not None)
    return [v is not None and v > idle + 100 for v in thr]


def check_vibration(rep, cols, t, air, lim, acc1g):
    vib = numeric(cols, "accVib")
    if vib is None:
        rep.line("info", "vibration", "skipped: no accVib column (field group ACC off?)")
        return
    pts = [(ti, v) for ti, v, a in zip(t, vib, air) if a and v is not None]
    if len(pts) < 50:
        rep.line("info", "vibration", "skipped: too little time in the air")
        return
    t_air = pts[0][0]
    base = statistics.median(v for ti, v in pts if ti < t_air + 5) or 1
    # one-second medians, so single spikes do not count
    sec = {}
    for ti, v in pts:
        sec.setdefault(int(ti), []).append(v)
    med = {s: statistics.median(v) for s, v in sec.items()}
    worst_s = max(med, key=med.get)
    ratio = med[worst_s] / base
    high = spans(sorted(med), [med[s] / base > lim["vibe_ratio_warn"] for s in sorted(med)])
    level = "FAIL" if ratio > lim["vibe_ratio_fail"] else "WARN" if ratio > lim["vibe_ratio_warn"] else "info"
    text = f"accVib x{ratio:.1f} of the first 5 s in the air (max at {worst_s} s)"
    if high:
        text += f", high from {high[0][0]} s"
    if acc1g:
        g = med[worst_s] / acc1g
        text += f", {g:.2f} g"
        if g > lim["vibe_g_warn"] and level == "info":
            level = "WARN"
    rep.line(level, "vibration", text)


def check_rates(rep, cols, air, lim):
    out = []
    for ax, name in ((0, "roll"), (1, "pitch")):
        sp, gy = numeric(cols, f"axisRate[{ax}]"), numeric(cols, f"gyroADC[{ax}]")
        if sp is None or gy is None:
            rep.line("info", "rates", "skipped: no axisRate/gyroADC columns")
            return
        err = [(a - b) ** 2 for a, b, m in zip(sp, gy, air) if m and a is not None and b is not None]
        out.append((name, math.sqrt(sum(err) / max(1, len(err)))))
    worst = max(v for _, v in out)
    level = "WARN" if worst > lim["rate_rms_dps"] else "info"
    rep.line(level, "rates", ", ".join(f"{n} RMS {v:.1f} deg/s" for n, v in out)
             + f" (limit {lim['rate_rms_dps']:.0f}) - axisRate is the target rate, gyroADC the filtered gyro")


def check_motors(rep, cols, t, air, lim):
    motors = []
    for i in range(8):
        m = numeric(cols, f"motor[{i}]")
        if m is None:
            break
        motors.append(m)
    if not motors:
        rep.line("info", "motors", "skipped: no motor columns (field group MOTORS off?)")
        return
    rng = lim["motor_max_us"] - lim["motor_min_us"]
    edge = lim["motor_max_us"] - 0.01 * rng
    n_air = sum(air) or 1
    worst = None
    for i, m in enumerate(motors):
        sat = [a and v is not None and v >= edge for v, a in zip(m, air)]
        pct = 100 * sum(sat) / n_air
        if worst is None or pct > worst[1]:
            worst = (i, pct, spans(t, sat))
    i, pct, sp = worst
    level = "FAIL" if pct > lim["sat_fail_pct"] else "WARN" if pct > lim["sat_warn_pct"] else "info"
    rep.line(level, "motors", f"motor {i + 1} at >= {edge:.0f} us for {pct:.1f} % of the time in the air"
             + (f" ({fmt_spans(sp)})" if sp and level != "info" else ""))
    means = [statistics.mean(v for v, a in zip(m, air) if a and v is not None) for m in motors]
    for i, mu in enumerate(means):
        others = statistics.mean(means[:i] + means[i + 1:])
        dev = 100 * (mu - others) / rng
        if abs(dev) > lim["imbalance_pct"]:
            rep.line("WARN", "motors", f"motor {i + 1} mean {mu:.0f} us vs {others:.0f} us for the others "
                     f"({dev:+.0f} % of the range) - prop, motor or frame on that arm")
            return
    rep.line("info", "motors", "means " + ", ".join(f"m{i + 1} {v:.0f}" for i, v in enumerate(means)) + " us")


def check_battery(rep, cols, t, air, lim, cells):
    vb = numeric(cols, "vbat")
    if vb is None:
        rep.line("info", "battery", "skipped: no vbat column")
        return
    top = max((v for v in vb if v is not None), default=0)
    if top < 1:
        rep.line("info", "battery", "skipped: vbat is 0 for the whole log (no battery, powered from USB?)")
        return
    if not cells:
        cells = math.ceil(top / 4.35)
    pts = [(ti, v / cells) for ti, v, a in zip(t, vb, air) if a and v is not None]
    if not pts:
        return
    tmin, vmin = min(pts, key=lambda p: p[1])
    level = "FAIL" if vmin < lim["cell_fail_v"] else "WARN" if vmin < lim["cell_warn_v"] else "info"
    text = f"{cells}S, lowest {vmin:.2f} V per cell at {tmin:.1f} s"
    e = numeric(cols, "energyCumulative")
    if e is not None and e[-1] is not None:
        text += f", {e[-1]:.0f} mAh used"
    imp = numeric(cols, "powerSupplyImpedance")
    if imp is not None:
        text += f", impedance up to {max(v for v in imp if v is not None):.0f} mOhm"
    rep.line(level, "battery", text)


def check_gps(rep, cols, t, lim):
    sats = numeric(cols, "GPS_numSat")
    eph = numeric(cols, "navEPH")
    flags = numeric(cols, "navFlags")
    if sats is None and eph is None:
        rep.line("info", "gps", "skipped: no GPS columns (decode with --merge-gps)")
        return
    if sats is not None:
        low = spans(t, [v is not None and v < lim["min_sats"] for v in sats])
        smin = min(v for v in sats if v is not None)
        rep.line("WARN" if low else "info", "gps", f"satellites min {smin:.0f}"
                 + (f", below gps_min_sats {lim['min_sats']} {fmt_spans(low)}" if low else ""))
    if eph is not None:
        bad = spans(t, [v is not None and v > lim["max_eph_cm"] for v in eph])
        emax = max(v for v in eph if v is not None)
        rep.line("FAIL" if bad else "info", "gps", f"navEPH max {emax:.0f} cm"
                 + (f", above inav_max_eph_epv {lim['max_eph_cm']} {fmt_spans(bad)}" if bad else ""))
    if sats is None:
        # No G frames: no GPS fitted (a bench log) or decoded without --merge-gps. Without GPS the
        # estimator never trusts the position, so POS_TRUSTED tells nothing here.
        rep.line("info", "gps", "no GPS_numSat column: no GPS fitted, or decoded without --merge-gps")
        return
    if flags is not None:
        lost = spans(t, [v is not None and not int(v) >> 2 & 1 for v in flags])
        if lost:
            rep.line("WARN", "nav", f"POS_TRUSTED cleared {fmt_spans(lost)} - the estimator did not trust the position")


def check_position(rep, cols, t, lim):
    nav = numeric(cols, "navState")
    p = [numeric(cols, f"navPos[{i}]") for i in range(2)]
    q = [numeric(cols, f"navTgtPos[{i}]") for i in range(2)]
    if nav is None or None in p or None in q:
        rep.line("info", "nav", "skipped: no navPos/navTgtPos columns (field group NAV_POS off?)")
        return
    holding = {7, 17, 18, 35, 11, 36}
    err = []
    for i, s in enumerate(nav):
        if s in holding and None not in (p[0][i], p[1][i], q[0][i], q[1][i]):
            err.append((t[i], math.hypot(p[0][i] - q[0][i], p[1][i] - q[1][i]) / 100))
    if not err:
        rep.line("info", "nav", "no position-hold or waypoint states in the log")
        return
    # waypoint legs: the target jumps ahead, so judge the error by its change, not its size
    tmax, emax = max(err, key=lambda e: e[1])
    base = statistics.median(e for _, e in err)
    level = "WARN" if emax - base > lim["pos_err_warn_m"] else "info"
    rep.line(level, "nav", f"position error median {base:.1f} m, max {emax:.1f} m at {tmax:.1f} s "
             "(navPos vs navTgtPos)")


def check_health(rep, cols, t):
    hw = numeric(cols, "hwHealthStatus")
    if hw is None:
        rep.line("info", "health", "skipped: no hwHealthStatus column")
        return
    bad = {}
    for ti, v in zip(t, hw):
        if v is None:
            continue
        for k, name in enumerate(HW_SENSORS):
            st = int(v) >> 2 * k & 3
            if st >= 2 and name not in bad:
                bad[name] = (ti, HW_STATUS[st])
    if bad:
        rep.line("FAIL", "health", ", ".join(f"{n} {s} from {ti:.1f} s" for n, (ti, s) in bad.items()))
    else:
        rep.line("info", "health", "all sensors ok or not fitted for the whole log")


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("csv", help="CSV from blackbox_decode --merge-gps")
    ap.add_argument("--cells", type=int, help="cells in series; default: guessed from the highest voltage")
    ap.add_argument("--acc1g", type=float, help="acc_1G from the log header, to print accVib in g")
    ap.add_argument("--set", action="append", default=[], metavar="NAME=VALUE", help="change a threshold")
    a = ap.parse_args(argv)
    lim = dict(DEFAULTS)
    for s in a.set:
        k, v = s.split("=", 1)
        if k not in lim:
            ap.error(f"unknown threshold {k}; known: {', '.join(lim)}")
        lim[k] = float(v)
    cols = load(a.csv)
    traw = numeric(cols, "time")
    if not traw:
        print("no time column: is this a blackbox_decode CSV?", file=sys.stderr)
        return 2
    t = [(v - traw[0]) / 1e6 for v in traw]
    rep = Report()
    air = airborne_mask(cols, t)
    check_log(rep, cols, t, lim)
    check_modes(rep, cols, t)
    check_rx(rep, cols, t)
    check_vibration(rep, cols, t, air, lim, a.acc1g)
    check_rates(rep, cols, air, lim)
    check_motors(rep, cols, t, air, lim)
    check_battery(rep, cols, t, air, lim, a.cells)
    check_gps(rep, cols, t, lim)
    check_position(rep, cols, t, lim)
    check_health(rep, cols, t)
    return 1 if rep.fails else 0


if __name__ == "__main__":
    sys.exit(main())

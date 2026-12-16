#!/usr/bin/env python3
"""Write a synthetic INAV 9.1 Blackbox log as the CSV that `blackbox_decode --merge-gps` prints.

Column names, their order and the number formats follow the INAV 9.1.0 field definitions
(src/main/blackbox/blackbox.c) and the blackbox-tools decoder (src/blackbox_decode.c): main-frame
fields, "energyCumulative (mAh)", the slow-frame (S) fields with flightModeFlags printed as box names
and stateFlags / failsafePhase printed as names (these three headers end in " (flags)", as the
real decoder prints them), then the GPS (G) fields and GPS_home_lat/lon.
Only a subset of the main-frame fields is written: the ones the report reads and a few neighbours.
The format is checked against the decoder source, not against a decoder run.

The flight: a 4S quad, looptime 500 us, blackbox_rate_num/denom 1/8 (250 Hz), failsafe_procedure RTH.
Arm, POSHOLD climb to 20 m, waypoint mission from 12 s. Planted defects (`--clean` leaves them out):
  * from 40 s a loose prop on motor 3 (index 2): accVib x3.5, motor 3 about 140 us above the others
    and on the 2000 us limit in climbs;
  * 50-58 s GPS degradation: 5 satellites, navEPH up to 1150 cm, POS_TRUSTED cleared 53.5-57 s,
    position error up to about 7 m;
  * 63.0 s a 300 ms gap in the log (frames missing);
  * 70.0 s RX loss: rxSignalReceived 0; at 70.6 s (200 ms + failsafe_delay 5 x 100 ms after the last
    frame) failsafePhase goes from IDLE to RETURN_TO_HOME and navState to RTH; the RTH climb puts motor 3
    on 2000 us and pulls the pack to 3.24 V per cell; landing and failsafe disarm (reason 6) at 104.3 s;
    the switches (flightModeFlags) keep showing NAVWP the whole time.
The clean flight is the same mission ending in an RTH by switch and a landing disarm (reason 8).
"""
import argparse
import math
import random

RATE_HZ = 250
LOOPTIME_US = 500
DENOM = 8
T0_US = 12_480_000            # time since boot at arming
DURATION_S = 104.3           # blackbox_arm_control 0: the log stops at the disarm
CELLS = 4
CAPACITY_MAH = 2200
HOME = (50.4501000, 30.5234000)
ACC_1G = 4096                 # header line "H acc_1G" for this IMU
# hwHealthStatus: 2 bits per sensor (gyro, acc, compass, baro, GPS, rangefinder, pitot), 1 = OK, 0 = none
HW_OK = 1 | 1 << 2 | 1 << 4 | 1 << 6 | 1 << 8

# blackbox-tools, FLIGHT_LOG_FLIGHT_MODE_NAME_INAV (rcModeFlags, the switches)
BOX = ["ARM", "ANGLE", "HORIZON", "NAVALTHOLD", "HEADINGHOLD", "HEADFREE", "HEADADJ", "CAMSTAB",
       "NAVRTH", "NAVPOSHOLD", "MANUAL", "BEEPERON", "LEDLOW", "LIGHTS", "NAVLAUNCH", "OSD",
       "TELEMETRY", "BLACKBOX", "FAILSAFE", "NAVWP"]
# INAV runtime_config.h flightModeFlags_e (activeFlightModeFlags, printed as a raw number)
ACTIVE = {"ANGLE": 0, "HORIZON": 1, "HEADING": 2, "NAV_ALTHOLD": 3, "NAV_RTH": 4, "NAV_POSHOLD": 5,
          "MANUAL": 8, "FAILSAFE": 9, "NAV_WP": 11}

MAIN = (["loopIteration", "time (us)"]
        + [f"axisRate[{i}]" for i in range(3)]
        + [f"rcCommand[{i}]" for i in range(4)]
        + ["vbat (V)", "amperage (A)"] + [f"magADC[{i}]" for i in range(3)] + ["BaroAlt (cm)"]
        + [f"gyroADC[{i}]" for i in range(3)] + [f"accSmooth[{i}]" for i in range(3)] + ["accVib"]
        + [f"attitude[{i}]" for i in range(3)] + [f"motor[{i}]" for i in range(4)]
        + ["navState", "navFlags", "navEPH", "navEPV"]
        + [f"{n}[{i}]" for n in ("navPos", "navVel", "navTgtVel", "navTgtPos") for i in range(3)]
        + ["navTgtHdg", "navSurf"])
SLOW = (["activeWpNumber", "flightModeFlags (flags)", "activeFlightModeFlags", "stateFlags (flags)",
         "failsafePhase (flags)",
         "rxSignalReceived", "rxFlightChannelsValid", "rxUpdateRate", "hwHealthStatus",
         "powerSupplyImpedance", "sagCompensatedVBat"] + [f"wind[{i}]" for i in range(3)]
        + ["mspOverrideFlags", "IMUTemperature", "baroTemperature"])
GPS = (["GPS_fixType", "GPS_numSat", "GPS_coord[0]", "GPS_coord[1]", "GPS_altitude", "GPS_speed (m/s)",
        "GPS_ground_course", "GPS_hdop", "GPS_eph", "GPS_epv"] + [f"GPS_velned[{i}]" for i in range(3)]
       + ["GPS_home_lat", "GPS_home_lon"])
HEADER = MAIN + ["energyCumulative (mAh)"] + SLOW + GPS

STATE = "GPS_FIX_HOME|GPS_FIX|SMALL_ANGLE|COMPASS_CALIBRATED|ACCELEROMETER_CALIBRATED|MULTIROTOR|ALTITUDE_CONTROL"
WAYPOINTS = [(0, 0), (6000, 0), (6000, 5000), (0, 5000)]   # cm north, east from home


def boxes(*names):
    return "|".join(n for n in BOX if n in names) or "0"


def active(*names):
    return sum(1 << ACTIVE[n] for n in names)


LINK_LOST_AT = 70.0   # rxSignalReceived 0 (last valid frame about 69.9 s)
RTH_AT = 70.6         # 200 ms + failsafe_delay 5 x 100 ms after the last valid frame


def plan(t, clean):
    """Phase of the flight at t seconds: (navState, switches, active modes, failsafePhase, wp, rx ok)."""
    if t < 3:
        return 1, boxes("ARM", "ANGLE"), active("ANGLE"), "IDLE", 0, True
    if t < 12:
        return (6 if t < 3.1 else 7), boxes("ARM", "ANGLE", "NAVALTHOLD", "NAVPOSHOLD"), \
            active("ANGLE", "NAV_ALTHOLD", "NAV_POSHOLD"), "IDLE", 0, True
    if t < RTH_AT:
        wp = 1 + int((t - 12) // 14) % 4
        rx = clean or t < LINK_LOST_AT
        return (15 if t < 12.1 else 17), boxes("ARM", "ANGLE", "NAVWP"), active("ANGLE", "NAV_WP"), "IDLE", wp, rx
    # RTH: by failsafe (demo) or by switch (clean)
    st = 8 if t < 70.7 else 9 if t < 75 else 10 if t < 88 else 11 if t < 93 else 12 if t < 103.5 else 13
    if clean:
        return st, boxes("ARM", "ANGLE", "NAVRTH"), active("ANGLE", "NAV_RTH"), "IDLE", 0, True
    # RX_LOSS_DETECTED lasts one call of failsafeUpdateState (failsafe_mission_delay 0), so the S frame
    # goes straight from IDLE to RETURN_TO_HOME; LANDED turns into RX_LOSS_MONITORING in the same call
    # as the disarm, and the log stops at the disarm.
    return st, boxes("ARM", "ANGLE", "NAVWP"), active("ANGLE", "NAV_RTH", "FAILSAFE"), "RETURN_TO_HOME", 0, False


def target(t, last):
    """Target position (cm, north/east/up) for the mission and the RTH legs."""
    if t < 12:
        return 0.0, 0.0, min(2000.0, max(0.0, (t - 3) * 300))
    if t < RTH_AT:
        k = (t - 12) / 14
        a, b = WAYPOINTS[int(k) % 4], WAYPOINTS[(int(k) + 1) % 4]
        f = min(1.0, (k % 1) * 1.6)
        return a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, 2000.0
    if t < 75:
        return last[0], last[1], 2000.0 + min(1.0, (t - 70.7) / 3.5) * 1000    # climb to 30 m
    if t < 88:
        f = min(1.0, (t - 75) / 11)
        return last[0] * (1 - f), last[1] * (1 - f), 3000.0
    if t < 93:
        return 0.0, 0.0, 3000.0
    return 0.0, 0.0, max(0.0, 3000.0 - (t - 93) * 300)


def flight(clean=False, seed=1):
    rnd = random.Random(seed)
    rows = []
    n = int(DURATION_S * RATE_HZ)
    pos = [0.0, 0.0, 0.0]
    energy = 0.0
    last_wp_pos = (0.0, 0.0)
    gap = (63.0, 63.3)
    for k in range(n):
        t = k / RATE_HZ
        if not clean and gap[0] <= t < gap[1]:
            continue
        st, sw, act, fs, wp, rx = plan(t, clean)
        if t < RTH_AT:
            tgt = target(t, None)
            last_wp_pos = (tgt[0], tgt[1])
        else:
            tgt = target(t, last_wp_pos)
        airborne = 3.5 < t < 104.0
        bad_gps = (not clean) and 50 <= t < 58
        # position follows the target, worse while the GPS is bad
        err = 0.0
        if bad_gps:
            err = 700 * math.sin(math.pi * (t - 50) / 8)
        for i in range(3):
            pos[i] += (tgt[i] - pos[i]) * 0.02
        npos = [pos[0] + err, pos[1] + 0.6 * err, pos[2]]
        climb = 260 if 3.1 < t < 10 else 360 if 70.7 < t < 75 else 0
        # throttle and motors (us, 1000..2000; idle 1080 with throttle_idle 8)
        hover = 1480 + (30 if t > RTH_AT else 0)
        thr = 1080 if not airborne else hover + climb + rnd.gauss(0, 12)
        m = [thr + rnd.gauss(0, 15) for _ in range(4)]
        loose = (not clean) and t >= 40 and airborne
        if loose:
            m[2] += 140 + rnd.gauss(0, 20)
        m = [int(max(1000, min(2000, x))) for x in m]
        # battery: 4S, sag under load, worse after the RTH starts in the demo flight
        amps = 0.5 if not airborne else 12 + (thr - 1480) * 0.09 + (6 if loose else 0)
        energy += amps * 1000 / 3600 / RATE_HZ
        rest = CELLS * (4.18 - 0.75 * energy / CAPACITY_MAH)
        sag_r = 0.022 if clean else 0.028 + (0.030 if t > RTH_AT else 0)
        vbat = rest - amps * sag_r
        # vibration level: accVib = vibe(g) * acc_1G
        vib = (0.08 if airborne else 0.01) * (3.5 if loose else 1.0)
        acc_vib = int(vib * ACC_1G * (1 + rnd.gauss(0, 0.08)))
        sp = [rnd.gauss(0, 20) for _ in range(3)] if airborne else [0, 0, 0]
        gyro = [s + rnd.gauss(0, 4 * (2.5 if loose else 1)) for s in sp]
        nav_flags = (1 << 0) | (1 << 5) | ((1 << 2) if not ((not clean) and 53.5 <= t < 57) else 0)
        eph = 120 + (int(1030 * math.sin(math.pi * (t - 50) / 8)) if bad_gps else 0)
        sats = 15 if not bad_gps else (5 if 52 <= t < 56 else 8)
        lat = HOME[0] + (npos[0] / 100) / 111_320
        lon = HOME[1] + (npos[1] / 100) / (111_320 * math.cos(math.radians(HOME[0])))
        row = [k * DENOM, T0_US + k * DENOM * LOOPTIME_US]
        row += [round(x) for x in sp]
        row += [0, 0, 0, round(thr)]
        row += [f"{vbat:.3f}", f"{amps:.3f}", 210, -35, 402, round(npos[2] + rnd.gauss(0, 15))]
        row += [round(x) for x in gyro] + [round(rnd.gauss(0, 40)), round(rnd.gauss(0, 40)), ACC_1G]
        row += [acc_vib, round(rnd.gauss(0, 15)), round(rnd.gauss(0, 15)), int(t * 3) % 3600]
        row += m
        row += [st, nav_flags, eph, 180 + eph // 3]
        row += [round(x) for x in npos] + [0, 0, 0] + [0, 0, 0] + [round(x) for x in tgt]
        row += [int(t * 300) % 36000, -1]
        row += [round(energy)]
        row += [wp, sw, act, STATE, fs, 1 if rx else 0, 1 if rx else 0, 20000 if rx else 0,
                HW_OK, round(sag_r * 1000), int(rest * 100)]
        row += [0, 0, 0, 0, 380 + int(t / 10), 290]
        row += [2 if sats >= 6 else 1, sats, f"{lat:.7f}", f"{lon:.7f}", round(npos[2] / 100 + 165),
                f"{abs(err) / 100 + 3:.2f}", f"{(t * 7) % 360:.1f}", 80 if not bad_gps else 450,
                eph, 180 + eph // 3, 0, 0, 0, f"{HOME[0]:.7f}", f"{HOME[1]:.7f}"]
        rows.append(row)
    return rows


def events(clean=False):
    """Event file lines as blackbox_decode writes them (one JSON object per line)."""
    return ['{"name":"Sync beep", "time":%d}' % (T0_US - 400_000)]


def write(path, clean=False, seed=1):
    rows = flight(clean, seed)
    with open(path, "w", newline="") as f:
        f.write(",".join(HEADER) + "\n")
        for r in rows:
            f.write(",".join(str(x) for x in r) + "\n")
    if path.endswith(".csv"):
        with open(path[:-4] + ".event", "w") as f:
            f.write("\n".join(events(clean)) + "\n")
    return len(rows)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("out", help="output CSV, e.g. LOG00001.01.csv")
    ap.add_argument("--clean", action="store_true", help="the same flight without the planted defects")
    a = ap.parse_args(argv)
    n = write(a.out, a.clean)
    print(f"{a.out}: {n} rows, {len(HEADER)} columns")


if __name__ == "__main__":
    main()

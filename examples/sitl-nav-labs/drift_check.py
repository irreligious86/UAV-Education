#!/usr/bin/env python3
"""ap-ekf step 5: navigation error against SIM truth after a sensor fault or a GPS loss.

usage: drift_check.py <log.BIN> [--t0-param SIM_GPS1_ENABLE] [--acc B] [--gyr-dps W] [--times 0,5,10,15,20,30]
                      [--tilt-int]   (also: growth of the roll/pitch error since t0, integrated twice as g*tan)
                      [--every 10]   (--every: print the bias estimates every N s from t0 instead)
                      [--loiter]     (compass run: yaw error and true distance from the LOITER point)
t0 is the log time of the first PARM record where --t0-param changes (GPS off, or the bias injection).
Error = (EKF displacement since t0) - (true displacement since t0), horizontal, in metres; the EKF values are
from the primary core (XKF4.PI). Theory columns: 1/2*B*t^2 (accelerometer bias B, m/s^2) and
g*W*t^3/6 (gyro bias W, deg/s), both short-term forms without Schuler feedback. --tilt-int integrates
g*tan(roll error - roll error at t0) twice (and the same for pitch): the drift that the measured tilt error alone
would cause with no drag, for comparison with g*W*t^3/6.
"""
import argparse, math
from pymavlink import DFReader

ap = argparse.ArgumentParser()
ap.add_argument("log")
ap.add_argument("--t0-param", default="SIM_GPS1_ENABLE")
ap.add_argument("--acc", type=float, default=0.0)
ap.add_argument("--gyr-dps", type=float, default=0.0)
ap.add_argument("--times", default="0,5,10,15,20,30")
ap.add_argument("--tilt-int", action="store_true")
ap.add_argument("--every", type=float, default=0.0)
ap.add_argument("--loiter", action="store_true")
a = ap.parse_args()

log = DFReader.DFReader_binary(a.log)
t0 = v0 = None; pi = 0; org = None; sim = None; last = {}; samples = []; msgs = []; modes = []
while True:
    m = log.recv_msg()
    if m is None:
        break
    t = m.get_type()
    if t == "PARM" and t0 is None and m.Name == a.t0_param:
        if v0 is None:
            v0 = m.Value                     # the parameter dump at arming
        elif m.Value != v0:
            t0 = m.TimeUS / 1e6              # first change of the value
    elif t == "MODE":
        modes.append((m.TimeUS / 1e6, m.Mode))
    elif t == "ORGN":
        org = m
    elif t == "SIM":
        sim = m
    elif t == "MSG":
        msgs.append((m.TimeUS / 1e6, m.Message))
    elif t in ("XKF1", "XKF2", "XKF4"):
        if t == "XKF4" and m.C == 0:
            pi = m.PI
        last[(t, m.C)] = m
        if t == "XKF1" and m.C == pi and org and sim and ("XKF2", pi) in last:
            k2 = last[("XKF2", pi)]
            n = (sim.Lat - org.Lat) * 111319.5
            e = (sim.Lng - org.Lng) * 111319.5 * math.cos(math.radians(org.Lat))
            dyaw = (m.Yaw - sim.Yaw + 180) % 360 - 180
            samples.append((m.TimeUS / 1e6, n, e, m.PN, m.PE, m.Roll - sim.Roll, m.Pitch - sim.Pitch, dyaw,
                            k2.AX, k2.AY, k2.AZ, m.GX, m.GY, m.GZ, pi))

if t0 is None and a.loiter:
    t0 = 0.0                                 # compass run: the fault is set at boot
    print("t0 = log start (compass run, no parameter change)")
elif t0 is None:
    raise SystemExit(f"no change of PARM {a.t0_param} in the log")
else:
    print(f"t0 = {t0:.2f} s (PARM {a.t0_param})")
at = lambda tt: next(s for s in samples if s[0] >= tt)

if a.loiter:
    lt = next((tt for tt, md in modes if tt >= t0 and md == 5), None)     # 5 = LOITER
    if lt is None:
        raise SystemExit("no LOITER in the log after t0")
    s0 = at(lt + 3)                                                        # settle 3 s, then that point is the reference
    print(f"LOITER from {lt:.2f} s; reference point = true position at {s0[0]:.1f} s")
    print("    t   true dist from point  yaw err  roll err  pitch err  core")
    nxt = samples[0][0]
    for s in samples:
        if s[0] >= nxt:
            nxt += 5
            d = f"{math.hypot(s[1]-s0[1], s[2]-s0[2]):8.2f} m" if s[0] >= s0[0] else "    (before)"
            print(f"{s[0]:6.1f}  {d}        {s[7]:+6.1f}°  {s[5]:+6.2f}°  {s[6]:+6.2f}°   {s[14]}")
    seg = [math.hypot(s[1]-s0[1], s[2]-s0[2]) for s in samples if s[0] >= s0[0]]
    yaw = [s[7] for s in samples if s[0] >= s0[0]]
    print(f"in LOITER: max true distance {max(seg):.2f} m, mean {sum(seg)/len(seg):.2f} m; yaw error mean {sum(yaw)/len(yaw):+.1f}°, min {min(yaw):+.1f}°, max {max(yaw):+.1f}°")
elif a.every:
    print("    t-t0   XKF2.AX  XKF2.AY  XKF2.AZ (m/s^2)   XKF1.GX  GY  GZ (deg/s)   roll err  pitch err")
    tt = t0
    while tt <= samples[-1][0]:
        s = at(tt)
        print(f"{s[0]-t0:7.1f}   {s[8]:+6.2f}   {s[9]:+6.2f}   {s[10]:+6.2f}           {s[11]:+5.2f} {s[12]:+5.2f} {s[13]:+5.2f}      {s[5]:+5.2f}°   {s[6]:+5.2f}°")
        tt += a.every
else:
    s0 = at(t0)
    print(" t-t0   true dN   true dE   EKF dN   EKF dE   error   ½Bt²    gWt³/6  roll err pitch err  AX    GX   core")
    times = [float(x) for x in a.times.split(",")]
    for dt in times:
        try:
            s = at(t0 + dt)
        except StopIteration:
            break
        tn, te = s[1] - s0[1], s[2] - s0[2]
        en, ee = s[3] - s0[3], s[4] - s0[4]
        err = math.hypot(en - tn, ee - te)
        th_a = 0.5 * a.acc * dt * dt
        th_g = 9.80665 * math.radians(a.gyr_dps) * dt ** 3 / 6
        print(f"{dt:5.1f}  {tn:+7.2f}  {te:+7.2f}  {en:+7.2f}  {ee:+7.2f}  {err:6.2f}  {th_a:6.2f}  {th_g:6.2f}   {s[5]:+5.2f}°  {s[6]:+5.2f}°  {s[8]:+5.2f} {s[11]:+5.2f}   {s[14]}")
    if a.tilt_int:
        print("tilt error growth since t0, integrated twice as g*tan (no drag):")
        print(" t-t0   roll err  pitch err   from roll  from pitch   gWt³/6")
        seg = [s for s in samples if s[0] >= s0[0]]
        vr = xr = vp = xp = 0.0; k = 0
        for dt in times:
            if t0 + dt > seg[-1][0]:
                break
            while seg[k][0] < t0 + dt:
                h = seg[k + 1][0] - seg[k][0]
                vr += 9.80665 * math.tan(math.radians(seg[k][5] - s0[5])) * h; xr += vr * h
                vp += 9.80665 * math.tan(math.radians(seg[k][6] - s0[6])) * h; xp += vp * h
                k += 1
            th_g = 9.80665 * math.radians(a.gyr_dps) * dt ** 3 / 6
            print(f"{dt:5.1f}   {seg[k][5]-s0[5]:+6.2f}°   {seg[k][6]-s0[6]:+6.2f}°   {xr:+9.2f}  {xp:+10.2f}   {th_g:6.2f}")
print("MSG after t0:")
for tt, txt in msgs:
    if t0 - 1 <= tt and any(k in txt for k in ("EKF", "yaw", "lane", "aiding", "Failsafe", "variance")):
        print(f"  [{tt:7.2f}] {txt}")

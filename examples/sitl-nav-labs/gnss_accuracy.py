"""est-gnss: GPS scatter from a DataFlash log, accuracy metrics about the mean and against truth.
usage: gnss_accuracy.py LOG.BIN [--truth LAT LON | --sitl]      or      gnss_accuracy.py --selftest"""
import argparse, math
import numpy as np

M_PER_DEG = 111_320.0


def metrics(e, n, ref=None):
    """CEP, DRMS, 2DRMS, R95 of horizontal points (m) about ref (E, N); ref None means about the mean."""
    e, n = np.asarray(e, float), np.asarray(n, float)
    ref = (e.mean(), n.mean()) if ref is None else ref
    r = np.sort(np.hypot(e - ref[0], n - ref[1]))
    drms = math.sqrt(np.mean(r ** 2))
    return {"CEP": r[len(r) // 2], "DRMS": drms, "2DRMS": 2 * drms, "R95": r[int(len(r) * 0.95)],
            "max": r[-1], "bias_E": e.mean() - ref[0], "bias_N": n.mean() - ref[1]}


def show(name, m):
    print(f"{name}: CEP {m['CEP']:.2f}  DRMS {m['DRMS']:.2f}  2DRMS {m['2DRMS']:.2f}  R95 {m['R95']:.2f}  "
          f"max {m['max']:.2f} m; bias E {m['bias_E']:+.2f} N {m['bias_N']:+.2f} m")


def selftest():
    rng = np.random.default_rng(78)
    e, n = rng.normal(0.8, 1.0, 20_000), rng.normal(-0.5, 1.0, 20_000)        # sigma 1 m, bias (0.8, -0.5)
    show("iid, about the mean ", metrics(e, n))
    show("iid, against truth  ", metrics(e, n, (0.0, 0.0)))
    # 24 h at 1 Hz: Gauss-Markov error, tau 600 s, sigma 1 m per axis, plus 0.3 m white noise
    a, t = math.exp(-1 / 600), 86_400
    gm = np.zeros((t, 2)); w = rng.normal(0, math.sqrt(1 - a * a), (t, 2))
    for k in range(1, t):
        gm[k] = a * gm[k - 1] + w[k]
    gm += rng.normal(0, 0.3, (t, 2))
    show("24 h, against truth ", metrics(gm[:, 0], gm[:, 1], (0.0, 0.0)))
    win = [(metrics(*gm[s:s + 300].T)["CEP"], metrics(*gm[s:s + 300].T, (0.0, 0.0))["CEP"]) for s in range(0, t, 300)]
    sc, tr = np.median([x[0] for x in win]), np.median([x[1] for x in win])
    print(f"288 five-minute windows: median CEP about the window mean {sc:.2f} m, against truth {tr:.2f} m")


ap = argparse.ArgumentParser()
ap.add_argument("log", nargs="?")
ap.add_argument("--truth", nargs=2, type=float, metavar=("LAT", "LON"), help="surveyed point, degrees")
ap.add_argument("--sitl", action="store_true", help="truth from the SIM messages of a SITL log")
ap.add_argument("--selftest", action="store_true")
a = ap.parse_args()
if not a.selftest and not a.log:
    ap.error("give a log or --selftest")
if a.selftest:
    selftest(); raise SystemExit
from pymavlink import DFReader

log = DFReader.DFReader_binary(a.log)
pts, sim, worst_hdop, min_sats = [], [], 0.0, 99
while (m := log.recv_match(type=["GPS", "SIM"])) is not None:
    if m.get_type() == "SIM":
        sim.append((m.TimeUS, m.Lat, m.Lng))
        continue
    if m.Status < 3 or getattr(m, "I", 0) != 0:   # no 3D fix yet, or the second receiver
        continue
    pts.append((m.TimeUS, m.Lat, m.Lng))
    worst_hdop, min_sats = max(worst_hdop, m.HDop), min(min_sats, m.NSats)
if not pts:
    raise SystemExit("no GPS fixes with Status >= 3 in this log")
if a.sitl and not sim:
    raise SystemExit("--sitl needs a SITL log with SIM messages")
lat0, lon0 = pts[0][1], pts[0][2]
k = math.cos(math.radians(lat0))
to_en = lambda la, lo: ((lo - lon0) * M_PER_DEG * k, (la - lat0) * M_PER_DEG)
e, n = np.array([to_en(la, lo) for _, la, lo in pts]).T
m = metrics(e, n)
print(f"{len(e)} fixes, median {m['CEP']:.2f} m, p95 {m['R95']:.2f} m, max {m['max']:.2f} m, "
      f"worst HDOP {worst_hdop:.2f}, min sats {min_sats}")
show("about the mean", m)
if a.truth:
    show("against truth ", metrics(e, n, to_en(*a.truth)))
elif a.sitl:
    st = np.array([s[0] for s in sim])                 # SIM truth at the time of each fix (latest before it)
    idx = np.clip(np.searchsorted(st, [p[0] for p in pts], side="right") - 1, 0, len(sim) - 1)
    te, tn = np.array([to_en(sim[i][1], sim[i][2]) for i in idx]).T
    show("against SIM truth", metrics(e - te, n - tn, (0.0, 0.0)))

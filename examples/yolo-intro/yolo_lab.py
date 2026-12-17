#!/usr/bin/env python3
"""YOLO intro lab for the course module `per-yolo`. Python 3.9+, standard library only.

Every rule below is ported from the Ultralytics source, version 8.4.240 (PyPI, 16 Dec 2026),
so the numbers match what `yolo train/val/predict` would do with the same inputs:

- label checks: ultralytics/data/utils.py, verify_image_label() (5 columns, coordinates <= 1.01,
  no negative values below -0.01, integer class, class < nc, duplicate rows removed, empty or missing
  file = background). Ultralytics runs these as a chain of asserts: the FIRST failure skips the whole
  image as corrupt and prints one line. For teaching, check_label_text() lists every problem at once,
  and ultralytics_verdict() shows the one line Ultralytics itself would print;
- AP: ultralytics/utils/metrics.py, compute_ap() (precision envelope, 101 recall points as in COCO);
  mAP50-95 averages AP over the 10 IoU thresholds 0.50, 0.55, ..., 0.95;
- matching: ultralytics/utils/metrics.py, _match_iou() (predictions ranked by confidence, each takes the
  still unmatched label with the highest IoU, a hit when that IoU reaches the threshold);
- tiling: ultralytics/data/utils.py, tile_windows() (windows overlap by tile_overlap, last window aligned
  to the image edge).

Run:  python3 examples/yolo-intro/yolo_lab.py
The output is saved in yolo_lab_output.txt; a re-run must match it byte for byte.
"""

import math
import random

# ---------------------------------------------------------------- 1. labels

def to_yolo(box, img_w, img_h):
    """Pixel corners (x1, y1, x2, y2) -> normalized YOLO (x_center, y_center, width, height)."""
    x1, y1, x2, y2 = box
    return ((x1 + x2) / 2 / img_w, (y1 + y2) / 2 / img_h, (x2 - x1) / img_w, (y2 - y1) / img_h)


def check_label_text(text, nc):
    """Return (rows, problems): every problem verify_image_label() of Ultralytics 8.4.240 checks, all at once."""
    rows, problems = [], []
    lines = [ln.split() for ln in text.strip().splitlines() if ln.strip()]
    if not lines:
        return rows, ["empty file: the image counts as background (allowed)"]
    for n, parts in enumerate(lines, 1):
        if len(parts) != 5:
            problems.append(f"row {n}: labels require 5 columns, {len(parts)} columns detected")
            continue
        vals = [float(p) for p in parts]
        cls, coords = vals[0], vals[1:]
        if max(coords) > 1.01:
            problems.append(f"row {n}: non-normalized or out of bounds coordinates (max {max(coords):g})")
        if min(vals) < 0 and not (min(vals) >= -0.01 and min(coords[2:]) >= 0):
            problems.append(f"row {n}: negative label values")
        if cls % 1 != 0:
            problems.append(f"row {n}: non-integer class label {cls:g}")
        elif cls >= nc:
            problems.append(f"row {n}: label class {int(cls)} exceeds dataset class count {nc}")
        rows.append(tuple(vals))
    unique = list(dict.fromkeys(rows))
    if len(unique) < len(rows):
        problems.append(f"{len(rows) - len(unique)} duplicate labels removed")
    return unique, problems


def ultralytics_verdict(text, nc):
    """The one line verify_image_label() of Ultralytics 8.4.240 prints for a detection label file.

    The checks run in this order and the first failure skips the whole image as corrupt. Rows with
    different column counts already fail in np.array() with an inhomogeneous-shape error.
    """
    lines = [ln.split() for ln in text.strip().splitlines() if ln.strip()]
    if not lines:
        return "label empty: the image is kept as background"
    corrupt = "ignoring corrupt image/label: "
    if len({len(r) for r in lines}) > 1:
        return corrupt + ("setting an array element with a sequence. The requested array has an inhomogeneous"
                          f" shape after 1 dimensions. The detected shape was ({len(lines)},) + inhomogeneous part.")
    if len(lines[0]) != 5:
        return corrupt + f"labels require 5 columns, {len(lines[0])} columns detected"
    rows = [tuple(float(v) for v in r) for r in lines]
    points = [v for r in rows for v in r[1:]]
    if max(points) > 1.01:
        bad = " ".join(f"{v:.0f}." if v.is_integer() else f"{v:g}" for v in points if v > 1.01)
        return corrupt + f"non-normalized or out of bounds coordinates [{bad}]"
    low = min(v for r in rows for v in r)
    if not (low >= 0 or (low >= -0.01 and min(v for r in rows for v in r[3:5]) >= 0)):
        return corrupt + "negative label values"
    if any(r[0] % 1 for r in rows):
        return corrupt + "non-integer class labels"
    if max(r[0] for r in rows) >= nc:
        return corrupt + f"Label class {int(max(r[0] for r in rows))} exceeds dataset class count {nc}"
    dup = len(rows) - len(set(rows))
    return f"{dup} duplicate labels removed" if dup else "OK"


def section_labels():
    print("== 1. Labels: pixels -> YOLO format, and the checks Ultralytics runs ==")
    img_w, img_h = 1920, 1080
    boxes = [(0, (860, 440, 1060, 640)), (1, (100, 100, 148, 124))]
    print(f"image {img_w}x{img_h} px, classes: 0 person, 1 car")
    for cls, box in boxes:
        xc, yc, w, h = to_yolo(box, img_w, img_h)
        print(f"  box {box} class {cls} -> '{cls} {xc:.6f} {yc:.6f} {w:.6f} {h:.6f}'")
    bad = """0 0.500000 0.500000 0.104167 0.185185
0 960 540 200 200
2 0.3 0.4 0.05 0.05
1 0.2 0.2 0.1
0 0.500000 0.500000 0.104167 0.185185"""
    print("a broken label file (nc = 2):")
    for ln in bad.splitlines():
        print("  | " + ln)
    _, problems = check_label_text(bad, nc=2)
    print("every problem in it (this script, for teaching):")
    for p in problems:
        print("  -> " + p)
    print("what Ultralytics prints: the first failure skips the whole image")
    print("  -> " + ultralytics_verdict(bad, nc=2))
    no_short = "\n".join(ln for ln in bad.splitlines() if len(ln.split()) == 5)
    print("the same file without the 4-column row:")
    print("  -> " + ultralytics_verdict(no_short, nc=2))
    good = "\n".join([bad.splitlines()[0]] * 2)
    print("a valid file with one row repeated:")
    print("  -> " + ultralytics_verdict(good, nc=2))
    _, problems = check_label_text("", nc=2)
    print("an empty file -> " + problems[0])
    print()

# ---------------------------------------------------------------- 2. IoU, precision/recall, AP

def iou(a, b):
    ix = max(0, min(a[2], b[2]) - max(a[0], b[0]))
    iy = max(0, min(a[3], b[3]) - max(a[1], b[1]))
    inter = ix * iy
    union = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter
    return inter / union if union else 0.0


# One class (person), four held-out frames. Ground truth and predictions in pixels.
GT = {
    "f1": [(100, 100, 140, 180), (300, 120, 336, 196)],
    "f2": [(500, 400, 540, 480)],
    "f3": [(50, 60, 90, 140), (700, 300, 740, 380), (900, 500, 930, 560)],
    "f4": [(200, 200, 240, 280)],
}
PRED = [  # (frame, confidence, box)
    ("f1", 0.92, (102, 104, 142, 182)),
    ("f1", 0.81, (296, 118, 334, 190)),
    ("f2", 0.77, (505, 410, 545, 492)),
    ("f3", 0.71, (52, 58, 92, 138)),
    ("f3", 0.64, (400, 50, 440, 130)),   # shadow: no object there
    ("f3", 0.55, (706, 312, 750, 396)),
    ("f4", 0.48, (190, 196, 236, 268)),
    ("f3", 0.33, (60, 70, 96, 150)),     # second box on the same person
    ("f2", 0.27, (800, 100, 830, 160)),  # glare
    ("f3", 0.12, (898, 495, 934, 566)),
]


def match(preds, gt, thr):
    """_match_iou() of Ultralytics 8.4.240: list of (conf, is_tp) sorted by confidence."""
    used = {k: [False] * len(v) for k, v in gt.items()}
    out = []
    for frame, conf, box in sorted(preds, key=lambda p: -p[1]):
        best, best_i = thr, -1
        for i, g in enumerate(gt[frame]):
            if not used[frame][i]:
                v = iou(box, g)
                if v >= best:
                    best, best_i = v, i
        if best_i >= 0:
            used[frame][best_i] = True
        out.append((conf, best_i >= 0))
    return out


def pr_at(matches, n_gt, conf_thr):
    kept = [tp for c, tp in matches if c >= conf_thr]
    tp = sum(kept)
    fp = len(kept) - tp
    p = tp / (tp + fp) if kept else 0.0
    return tp, fp, n_gt - tp, p, tp / n_gt


def ap(matches, n_gt):
    """compute_ap() of Ultralytics 8.4.240: precision envelope sampled at 101 recall points."""
    tp_cum, recall, precision = 0, [], []
    for k, (_, tp) in enumerate(matches, 1):
        tp_cum += tp
        recall.append(tp_cum / n_gt)
        precision.append(tp_cum / k)
    mpre = [1.0] + precision + [0.0, 0.0]
    for i in range(len(mpre) - 2, -1, -1):
        mpre[i] = max(mpre[i], mpre[i + 1])
    total = 0.0
    for j in range(101):
        x = j / 100
        idx = next((i for i, r in enumerate(recall) if r >= x), len(recall))  # np.searchsorted, side left
        total += mpre[1 + idx]
    return total / 101


def section_metrics():
    print("== 2. IoU, precision/recall and AP on 4 held-out frames ==")
    n_gt = sum(len(v) for v in GT.values())
    print(f"labels: {n_gt} people; predictions: {len(PRED)} boxes")
    print(f"IoU of the first prediction with its label: {iou(PRED[0][2], GT['f1'][0]):.3f}")
    m50 = match(PRED, GT, 0.5)
    for thr in (0.25, 0.5):
        tp, fp, fn, p, r = pr_at(m50, n_gt, thr)
        print(f"conf >= {thr}: TP {tp}, FP {fp}, FN {fn} -> precision {p:.3f}, recall {r:.3f}")
    aps = []
    for k in range(10):
        thr = 0.5 + 0.05 * k
        aps.append(ap(match(PRED, GT, thr), n_gt))
    print("AP per IoU threshold: " + ", ".join(f"{0.5 + 0.05 * k:.2f}:{a:.3f}" for k, a in enumerate(aps)))
    print(f"mAP50 = {aps[0]:.3f}, mAP50-95 = {sum(aps) / len(aps):.3f}")
    print()

# ---------------------------------------------------------------- 3. small objects and tiles

def tile_windows(h, w, size, overlap=0.2):
    """tile_windows() of Ultralytics 8.4.240."""
    step = max(1, round(size * (1 - overlap)))
    ys = list(range(0, max(h - size, 0), step)) + [max(h - size, 0)]
    xs = list(range(0, max(w - size, 0), step)) + [max(w - size, 0)]
    return [(x, y, min(x + size, w), min(y + size, h)) for y in ys for x in xs]


def section_small_objects():
    print("== 3. How many pixels an object gets, and what tiling buys ==")
    img_w, img_h, hfov = 1920, 1080, 82.0
    for alt in (30, 60, 120):
        ground = 2 * alt * math.tan(math.radians(hfov / 2))
        mpp = ground / img_w
        person = 0.5 / mpp
        car = 4.5 / mpp
        print(f"altitude {alt:>3} m, HFOV {hfov:g} deg: frame covers {ground:6.1f} m, {mpp * 100:5.2f} cm/px; "
              f"person 0.5 m = {person:5.1f} px native, {person * 640 / img_w:4.1f} px at imgsz 640; "
              f"car 4.5 m = {car:5.1f} px native, {car * 640 / img_w:5.1f} px at 640")
    for size in (640, 1024):
        wins = tile_windows(img_h, img_w, size)
        print(f"tile={size}, tile_overlap=0.2 on {img_w}x{img_h}: {len(wins)} windows, x starts "
              f"{sorted({x for x, _, _, _ in wins})}, y starts {sorted({y for _, y, _, _ in wins})}")
    print()

# ---------------------------------------------------------------- 4. leakage

def section_leakage():
    print("== 4. Why the split goes by flight, not by frame ==")
    flights = {f"flight{i}": n for i, n in enumerate((440, 420, 560, 500, 240, 240), 1)}
    frames = [(f, k) for f, n in flights.items() for k in range(n)]
    rng = random.Random(2026)
    shuffled = frames[:]
    rng.shuffle(shuffled)
    cut = int(len(shuffled) * 0.8)
    train, val = shuffled[:cut], shuffled[cut:]
    tr_f = {f for f, _ in train}
    shared = sorted({f for f, _ in val} & tr_f)
    print(f"{len(frames)} frames from {len(flights)} flights")
    print(f"random 80/20 by frame: {len(val)} val frames, val flights also in train: {len(shared)} of "
          f"{len({f for f, _ in val})}")
    tr_set = set(train)
    near = sum(1 for f, k in val if (f, k - 1) in tr_set or (f, k + 1) in tr_set)
    print(f"  val frames whose neighbour frame (1/30 s apart) is in train: {near} ({near / len(val):.0%})")
    val_flights = ["flight5", "flight6"]
    n_val = sum(flights[f] for f in val_flights)
    print(f"split by flight (val = {', '.join(val_flights)}): {n_val} val frames "
          f"({n_val / len(frames):.0%}), shared flights 0")
    print()


if __name__ == "__main__":
    section_labels()
    section_metrics()
    section_small_objects()
    section_leakage()

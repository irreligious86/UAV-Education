# YOLO intro lab

The lab of the course module `per-yolo`: YOLO label format and the checks Ultralytics runs on it, IoU,
precision/recall, AP and mAP50-95, the pixel size of an object seen from a drone, built-in tiling, and why a
drone dataset is split by flight. Every rule is ported from the Ultralytics source, version 8.4.240 (file and
function names are in the script's docstring), so the numbers match what `yolo val` and `yolo predict` do.

```bash
python3 examples/yolo-intro/yolo_lab.py     # Python 3.9+, standard library only, no GPU, no ultralytics install
```

The output is saved in `yolo_lab_output.txt`; a re-run must match it byte for byte. Sections:

1. pixel corners → `class x_center y_center width height` (normalized 0–1) and a broken label file: every
   problem in it, then the checks Ultralytics runs (it stops at the first failure per file and skips that image);
2. IoU, precision and recall at two confidence thresholds, AP at the 10 IoU thresholds, mAP50 and mAP50-95 on four
   held-out frames (one class);
3. ground coverage and object size in pixels at 30, 60 and 120 m, before and after resizing to `imgsz=640`, and
   the windows that `tile=640` and `tile=1024` cut from a 1920×1080 frame;
4. a random 80/20 split by frame against a split by flight on 2400 frames from six flights.

The Russian and Ukrainian modules point to the same script, so its printed text is English there too.

---
id: per-yolo
title: "YOLO for drones: from labeled frames to an onboard detector"
level: L4
readingTime: 55 min
firmware: Ultralytics 8.4 (checked against 8.4.240) · YOLO26
status: published
added: 2026-12-17
tags:
  - YOLO
  - Ultralytics
  - dataset
  - metrics
  - export
related:
  - per-cv
  - per-edge-ml
  - comp-jetson-nano
  - per-vision-pipeline
next:
  - per-edge-ml
---

## summary
YOLO is a family of one-pass object detectors: one network looks at the whole frame once and returns boxes, classes and confidence scores. In practice "YOLO" today means the Ultralytics package (`pip install ultralytics`, 8.4.240 on 16 December 2026) and its current model YOLO26, plus a set of older versions from other authors with other licenses. This module is the detailed tour that `per-cv` only sketches: which version to take and why, what the AGPL-3.0 license means for a drone, how a dataset is laid out and labeled, what training produces, how to read the metrics Ultralytics prints, why small objects seen from altitude need extra pixels, how to export the model for a Jetson, a Raspberry Pi or a Hailo accelerator, and the mistakes that make a detector look good on the PC and fail in the air. The lab script ports the label checks, matching, AP and tiling rules from the Ultralytics source, so every number in it can be checked without a GPU.

## theory
### What YOLO is
"You Only Look Once": the first paper (Redmon, Divvala, Girshick, Farhadi, arXiv 1506.02640, June 2015) framed detection as a single regression from the image to boxes and class probabilities, instead of first proposing regions and then classifying each one. That single pass is why the family runs in real time on small computers, and why it became the default detector on drones.

What one inference gives you: for every object found, a box (in pixels of the frame), a class index, and a confidence score from 0 to 1. Older versions output many overlapping boxes per object and need **NMS** (non-maximum suppression) to keep the best one; YOLOv10 and YOLO26 can run **NMS-free** (end-to-end): the network itself returns one box per object (`nms=False`).

What it does not give you:
- distance
- speed
- identity between frames
- a decision
Distance comes from geometry (`per-geometry`), identity from a tracker (`per-tracking`), and the decision from your own logic with a threshold chosen by the cost of an error (`per-cv`).

### The family tree: who made which version
The number after "YOLO" is not one product line. Different groups released versions under different licenses, and only some of them run in the Ultralytics package:

| Version | Released | Authors | License of the reference repo | In Ultralytics 8.4 |
|---|---|---|---|---|
| YOLOv1 | 2015 | Redmon et al. (Darknet) | several license files in the repo | no |
| YOLOv3 | 2018 | Redmon, Farhadi (Darknet) | several license files in the repo | as YOLOv3u, with updated weights |
| YOLOv4 | 2020 | Bochkovskiy, Wang, Liao (Darknet fork) | Unlicense | architecture reference only |
| YOLOv5 | June 2020 | Ultralytics | AGPL-3.0 (GPL-3.0 before April 2023) | yes (as YOLOv5u) |
| YOLOv7 | 2022 | Wang, Bochkovskiy, Liao | GPL-3.0 | prediction from ONNX/TensorRT exports only |
| YOLOv8 | 10 January 2023 | Ultralytics | AGPL-3.0 | yes |
| YOLOv9 | 2024 | Wang, Yeh, Liao | GPL-3.0 | yes |
| YOLOv10 | May 2024 | Tsinghua University | AGPL-3.0 | yes, NMS-free head |
| YOLO11 | 27 September 2024 | Ultralytics (no paper) | AGPL-3.0 | yes |
| YOLO12 | February 2025 | Tian, Ye, Doermann (attention-centric) | AGPL-3.0 | yes, for benchmarking and research |
| YOLO26 | 14 January 2026 | Ultralytics | AGPL-3.0 | yes, recommended for new projects |

Ultralytics lists YOLO27 as a preview expected in early 2027 with no weights yet. Treat any "YOLO27 model" you find before then as someone else's naming.

### Which one to take in December 2026
For a new drone project the Ultralytics models page says "Start here for new projects" about **YOLO26**, and its page says "Start with `yolo26n.pt` for detection." What changed in YOLO26, in the docs' words: native end-to-end inference without a separate NMS pass, Distribution Focal Loss (DFL) removed to simplify the head and the export, the MuSGD optimizer (SGD combined with Muon), ProgLoss, and STAL, which "improves positive label coverage for small objects". On speed the page says: "YOLO26n has 37% lower CPU latency than YOLO11n on 8 EPYC 9655 cores."

YOLO11 stays a sound choice when your toolchain (an accelerator SDK, an older export path) supports it and not YOLO26 yet. YOLO12 is kept "primarily for benchmarking and research": Ultralytics warns of training instability, higher memory use and slower CPU throughput, so it is not a first choice for a drone.

Every model comes in five sizes. The COCO table from the YOLO26 page (640 px input; the CPU column is ONNX Runtime FP32 on 8 AMD EPYC 9655 cores, the GPU column TensorRT FP16 on an RTX PRO 6000, so neither is your companion computer; the first mAP column is for the head that needs NMS, the E2E column for the NMS-free head):

| Model | mAP50-95 | mAP50-95 E2E | CPU ONNX, ms | GPU TensorRT FP16, ms | Parameters, M | FLOPs, B |
|---|---|---|---|---|---|---|
| YOLO26n | 40.9 | 40.1 | 5.49 | 0.447 | 2.4 | 5.5 |
| YOLO26s | 48.6 | 47.8 | 15.83 | 0.592 | 9.5 | 20.9 |
| YOLO26m | 53.1 | 52.5 | 47.82 | 0.924 | 20.4 | 68.4 |
| YOLO26l | 55.0 | 54.4 | 59.54 | 1.251 | 24.8 | 86.8 |
| YOLO26x | 57.5 | 56.9 | 125.82 | 1.859 | 55.7 | 194.4 |

On a Raspberry Pi or a Jetson Orin Nano the realistic sizes are n and s; the measured times on those boards are in the export section below.

### Tasks beyond boxes
The same family covers seven tasks, each with its own weights file:
- detection (`yolo26n.pt`)
- instance segmentation (`yolo26n-seg.pt`)
- semantic segmentation (`yolo26n-sem.pt`)
- depth estimation (`yolo26n-depth.pt`)
- classification (`yolo26n-cls.pt`)
- pose (`yolo26n-pose.pt`)
- oriented boxes (`yolo26n-obb.pt`)
For a camera looking straight down, **OBB** is often the right task: a car or a ship seen from above is long and rotated, and an axis-aligned box around it is mostly background. The aerial dataset DOTA is labeled with oriented quadrilaterals for exactly that reason (Ultralytics stores it in its OBB format as `class x1 y1 x2 y2 x3 y3 x4 y4`, normalized 0–1).

### The license, before you write any code
The `ultralytics` package is AGPL-3.0, and so are the models you train with it: "All Ultralytics YOLO trained models fall under the AGPL-3.0 License by default." AGPL-3.0 requires you to publish the source of the whole project that uses it, including when users reach it over a network. The Ultralytics license page lists the cases that need a paid Enterprise license instead, among them "Embedded deployments in hardware, edge devices, robotics, cameras, or appliances" and closed-source software. A detector inside a closed-source drone or companion computer is such a case.

So the choice is made before the first training run: either the project is open-source under AGPL-3.0, or you budget for an Enterprise license, or you pick a detector with another license and its own tools. Datasets carry their own terms too: DOTA is for academic use only. This module states what the license pages say; it is not legal advice, and for a commercial product the decision belongs with whoever owns the product.

### Training and inference are two different jobs
**Training** adjusts the weights on labeled images. It needs a GPU (a desktop card or a cloud notebook), hours of time and the whole dataset. **Inference** runs the trained weights on new frames. It happens on the drone's companion computer, per frame, within a time budget. Nobody trains on the drone.

In practice you almost never train from scratch. You start from weights pretrained on COCO (80 everyday classes) and fine-tune them on your own frames (transfer learning). In Ultralytics the file extension decides: `yolo26n.pt` loads pretrained weights, `yolo26n.yaml` builds only the architecture with random weights. The minimal command:
```bash
yolo detect train data=my-drone.yaml model=yolo26n.pt epochs=100 imgsz=640
```

The defaults worth knowing: `epochs=100`, `imgsz=640`, `batch=16`, `patience=100` (stop after 100 epochs without improvement), and with no `device` the first CUDA GPU or the CPU. The first run writes to `runs/detect/train`: `weights/best.pt` (the epoch with the best validation fitness, which for detection is the box mAP50-95 in 8.4.240), `weights/last.pt` (the latest epoch, to resume from) and `results.csv` (one row per epoch with the losses, precision, recall and mAP).

The loss columns: `box_loss` (how well boxes fit), `cls_loss` (how well classes are predicted) and a third term that depends on the model. YOLOv8 and YOLO11 log `dfl_loss`; YOLO26 has no DFL, so its third column is `l1_loss` (`ultralytics/utils/loss.py`). Falling training losses with a rising validation loss mean overfitting: more varied data helps more than more epochs.

### The dataset: format and layout
One `.txt` file per image, one row per object: `class x_center y_center width height`. The class is an integer from 0; the four coordinates are **normalized** to 0–1 by the image width and height. An image with no objects needs no label file at all (an empty file also counts as background). Images and labels live in sibling folders, and the label path is the image path with the last `images` folder replaced by `labels` and the extension by `.txt`:
```text
my-drone/
  images/train/flight1_000123.jpg    labels/train/flight1_000123.txt
  images/val/flight5_000040.jpg      labels/val/flight5_000040.txt
```

The dataset YAML names the root, the splits and the classes:
```yaml
path: my-drone
train: images/train
val: images/val
test:            # optional
names:
  0: person
  1: car
```

Before training, Ultralytics checks every label file, one check after another: exactly 5 columns per row, coordinates not above 1.01 (pixels exported instead of normalized values), no negative values (down to −0.01 is tolerated when width and height are not negative), an integer class, and a class index below the number of names in the YAML. The first failed check skips the whole image as corrupt with one line, `ignoring corrupt image/label: <reason>`, and the scan counts it under `corrupt`: Ultralytics never lists every problem in a file. Rows with different column counts fail even earlier, in NumPy, with an inhomogeneous-shape error. Duplicate rows are removed with a warning only in a file that passed every check. The lab script lists all the problems of a broken file at once for teaching, then prints the one line Ultralytics would print.

### How much data, and how to label it
The Ultralytics guidance: "A few hundred annotated objects per class is enough to start experimenting with transfer learning", and for reliable real-world performance at least 1,500 images and 10,000 labeled instances per class. The rules from its training tips that matter most on drones:
- The images must be representative of where the model will fly: your altitudes, your camera, your seasons and light, your backgrounds.
- **Every** instance of every class in every image is labeled. A person left unlabeled teaches the model that a person is background ("Partial labeling will not work").
- Boxes enclose the object tightly.
- About 0–10 % background images (frames with nothing of interest) reduce false positives.

Labeling tools that export YOLO format directly include CVAT, Label Studio and Roboflow (named in the comments under the Ultralytics annotation guide; the guide itself describes the Ultralytics Platform editor). Whatever the tool, open a few exported `.txt` files and check them before you label a thousand frames.

The split is where drone datasets go wrong most often. Frames of one video are near copies of each other: 1/30 s apart, the same scene, the same light. Shuffle frames into train and validation at random, and almost every validation frame has a neighbour from the same flight in training; the score measures memory, not generalization. In the lab's example a random 80/20 split leaves 96 % of validation frames with a neighbour frame in training. Split by **flight** (or by site and day): whole flights go to validation, the way Ultralytics staff advise to "split by original scene before tiling to prevent leakage".

### The metrics as Ultralytics prints them
After each epoch and after `yolo detect val` you see per class: `P` (precision), `R` (recall), `mAP50` and `mAP50-95`. The definitions are those of `per-cv`: precision = TP/(TP+FP), recall = TP/(TP+FN), and a prediction is a TP when its IoU with an unmatched label of the same class reaches the threshold. Two details make the numbers easy to misread:
- **mAP50-95** averages AP over 10 IoU thresholds, 0.50 to 0.95 in steps of 0.05. It rewards tight boxes; mAP50 only asks that a box roughly overlaps the object. AP itself is the area under the precision–recall curve, sampled at 101 recall points as in COCO. In the lab's four-frame example mAP50 is 0.916 and mAP50-95 is 0.398 for the same predictions: boxes that are in the right place but loose.
- **Validation and prediction use different thresholds.** `val` keeps predictions down to `conf=0.001` (to draw the whole curve) with an NMS IoU of 0.7; `predict` defaults to `conf=0.25` and `iou=0.5` (the IoU setting has no effect on NMS-free predictions). The P and R that `val` prints are taken at the confidence that maximizes F1, not at your deployment threshold. Choose the threshold for the drone from the precision–recall trade-off and the cost of an error, then measure P and R at that threshold on held-out flights.

### Small objects seen from altitude
A detector needs pixels. A camera with a horizontal field of view θ at height h covers a ground strip 2·h·tan(θ/2) wide, so one pixel of a W-pixel-wide image covers 2·h·tan(θ/2)/W metres. With an 82° lens and a 1920 px frame at 60 m that is 5.4 cm per pixel: a person 0.5 m across is about 9 px wide in the original frame. Training and prediction resize the frame to `imgsz` (640 by default), so the same person becomes about 3 px wide, which no detector finds reliably.

Three ways to give small objects their pixels back:
- **A larger `imgsz`** (1280, 1920): slower in proportion to the pixel count, and the model should be trained at the size it will run at ("If there are many small objects then custom datasets will benefit from training at native or higher resolution").
- **Tiling**: the built-in `tile` argument (Ultralytics 8.4; the separate SAHI guide is now marked deprecated) cuts the frame into windows of `tile` source pixels that overlap by `tile_overlap` (0.2 by default), runs each window at full resolution and merges the results. It works in train, val, predict and track. On a 1920×1080 frame `tile=640` makes 8 windows. In the tiling guide's benchmarks (YOLO26s-obb on DOTAv1 and YOLO26s on VisDrone, mAP50-95, PyTorch FP32 on one RTX PRO 6000), on DOTAv1 `tile=1024` scored 64.4 mAP in 40.8 ms against 61.1 mAP in 60.9 ms for `imgsz=4096`; on VisDrone `imgsz=1920` (23.7) beat `tile=640` (21.7). Measure both on your own data.
- **A model built for it**: YOLO26's STAL improves label assignment for small objects; the `yolo26-p2.yaml` configuration adds a higher-resolution detection level but ships without pretrained weights.

Aerial datasets to start from: **VisDrone** (Tianjin University; 10 classes from pedestrian to bus; 6,471 training, 548 validation and 1,610 test-dev images; `data=VisDrone.yaml`) and **DOTA** (oriented boxes; v1.0 has 15 classes in 2,806 images of about 4,000 × 4,000 px, v2.0 has 18 classes in 11,268 images, and across the versions images range from 800 to 20,000 px; academic use only).

### Export: from a `.pt` file to the companion computer
`best.pt` is a PyTorch checkpoint, and PyTorch is the slowest way to run it on a small board. Export converts the model to the runtime of the target:
```bash
yolo export model=best.pt format=onnx            # universal intermediate
yolo export model=best.pt format=engine quantize=16   # TensorRT FP16, run on the Jetson itself
yolo export model=best.pt format=ncnn            # Raspberry Pi and other ARM CPUs
```

The arguments that matter: `format` (`onnx`, `engine`, `ncnn`, `openvino`, `litert` for `.tflite`, `coreml`, `hailo`, `rknn` and others), `imgsz`, `quantize` (32, 16 or 8; it replaces the deprecated `half` and `int8` flags) with `data=` for the INT8 calibration frames, `dynamic`, `batch`, and `nms` (`False` selects the NMS-free head of YOLO26).
- **NVIDIA Jetson:** TensorRT is the Ultralytics recommendation for every Jetson. Build the engine on the Jetson itself: "TensorRT profiles and tunes an engine on its build GPU", so an engine built on a desktop does not carry over. Calibrate INT8 on the target device with your own frames, and keep the TensorRT 10.x that ships with JetPack 6 or 7. The current guide's table for an Orin Nano Super (JetPack 7.2, Ultralytics 8.4.230, YOLO26n, COCO val2017): FP32 6.80 ms at mAP50-95 0.404, FP16 3.80 ms at 0.404, INT8 3.18 ms at 0.385. Inference only, without capture and preprocessing.
- **Raspberry Pi 5:** NCNN is the recommended format and the fastest FP32 one. The guide's table (YOLO26n, 640 px, Ultralytics 8.4.239, inference only): PyTorch 357.77 ms, ONNX 123.24 ms, OpenVINO 93.31 ms, NCNN 65.21 ms, ExecuTorch FP16 64.60 ms, LiteRT INT8 55.69 ms (faster, but INT8 costs mAP). 65 ms is about 15 frames per second before capture and preprocessing. The Pi guide reproduces its numbers on COCO128 and the Jetson table uses COCO val2017, so the mAP values of the two boards are not comparable.
- **Hailo** (Raspberry Pi AI HAT+ with Hailo-8L or Hailo-8, AI HAT+ 2 with Hailo-10H): `yolo export model=yolo26n.pt format=hailo name=hailo8l` writes an INT8 `.hef` file. The export itself runs only on an x86_64 Linux PC (Python 3.10–3.12, the Hailo Dataflow Compiler, 32 GB of RAM recommended), not on the Pi, and YOLO26 on Hailo supports detection, classification, semantic segmentation and depth, but not instance segmentation, pose or OBB.

Validate the exported model, not the `.pt` file: `yolo detect val model=best.engine data=my-drone.yaml` on the device shows whether quantization cost you accuracy (`per-edge-ml` goes deeper into quantization and latency budgets).

### Tracking on top of the detector
`yolo track` (or `model.track(frame, persist=True)` per frame in Python) adds a tracker that keeps an ID per object across frames. In 8.4.240 the default is the Ultralytics Tracker (`ultralytics-tracker.yaml`); BoT-SORT, ByteTrack, OC-SORT, Deep OC-SORT, FastTracker and TrackTrack are available by name (`tracker=bytetrack.yaml`). `persist=True` keeps the tracks between calls, and each independent camera stream needs its own model instance. What to do with the IDs is the subject of `per-tracking`.

### Typical drone uses, and where YOLO is the wrong tool
- **Search and rescue:** people and vehicles in fields, forests and water, from altitude. Small objects, so tiling or a larger `imgsz`; recall matters more than precision, because an operator checks the alerts.
- **Counting and monitoring:** vehicles in a car park, livestock, boats in a harbour. OBB from a nadir camera; counts come from the tracker, not from per-frame detections.
- **Inspection:** insulators, solar panel defects, cracks. Few public datasets, so labeling your own frames is most of the work; segmentation often fits better than boxes.
- **Following a target:** detection plus tracking feeds the velocity loop (`per-tracking`); the false-positive rate decides whether the aircraft chases a shadow. Any loop that moves the aircraft on detections runs in SITL first, then with a geofence, a safe radius, an abort on target loss or low confidence, and the pilot holding a mode or kill switch that overrides the companion computer.

Where YOLO is the wrong tool: a known marker for precision landing (ArUco or AprilTag give the pose directly and cheaply, `per-cv`, `per-landing`), and any distance or 3D question on its own (a box has no depth; see `per-geometry` and `per-depth-avoid`).

### Place in the system

- **Receives:** frames with timestamps from the camera (`per-camera`); the classical-versus-network choice and the metric definitions (`per-cv`); a companion computer and its runtime (`comp-jetson-nano`, `comp-raspberry`).
- **Provides:** a trained, exported and validated detector with a chosen confidence threshold, to the latency budget and quantization work (`per-edge-ml`), to the full pipeline (`per-vision-pipeline`) and to the tracking loop (`per-tracking`).
- **If you get this wrong:** a dataset split by frame gives a validation score that the model never reaches in the air; a model trained at 640 px misses people seen from 60 m; an AGPL-3.0 model shipped in a closed product is a license breach found after the product is built.

## practice
> **Lab card**
> - **Goal:** build a YOLO dataset from your own flights with a split by flight, fine-tune YOLO26n, read its metrics correctly, export it to the companion computer and measure it there
> - **Equipment and software:** a PC with Python 3.9+ (step 1 needs nothing else), a PC with an NVIDIA GPU or a cloud notebook for training, `ultralytics` 8.4 (checked against 8.4.240), a labeling tool that exports YOLO format (CVAT, Label Studio or Roboflow), a companion computer (Jetson Orin Nano with JetPack 6 or 7, or a Raspberry Pi 5), footage from your own camera
> - **Input data:** `examples/yolo-intro/yolo_lab.py` and its saved output `yolo_lab_output.txt`; your own footage from at least 4 flights or filming sessions
> - **Steps:** 1 is on paper and a PC (the lab script); 2 is a PC (pretrained model on your frames); 3 is labeling and training; 4 is validation on held-out flights; 5 is export and measurement on the companion computer
> - **Expected result:** the script's output matching the saved file; a dataset YAML with a split by flight; `results.csv` and `best.pt`; P, R, mAP50 and mAP50-95 on held-out flights for the `.pt` and the exported model; inference time on the target; a chosen confidence threshold with a reason
> - **Pass criteria:** script output identical to `yolo_lab_output.txt`; no flight in both train and val; validation metrics recorded for the `.pt` and the exported model, with the mAP50-95 difference stated; inference time measured on the target board, not on the PC; the full list is in the self-check at the end
> - **Typical errors:** pixel coordinates in labels give `non-normalized or out of bounds coordinates`; a random split by frame gives a high mAP that drops on a new flight; a TensorRT engine built on the PC fails or is slow on the Jetson
> - **Safety:** footage is shot in manual flight with nobody within 15 m (30 m for 7″ and larger and for the X8), the object on a stand or a pole, not in someone's hands; film people only with their consent and keep the frames off public datasets unless they agreed

### Step 1. The rules, without a GPU
Run the lab script and compare its output with the saved file:
```bash
python3 examples/yolo-intro/yolo_lab.py > /tmp/yolo_out.txt
diff /tmp/yolo_out.txt examples/yolo-intro/yolo_lab_output.txt && echo identical
```

**Where the files come from.** `examples/yolo-intro` is a folder of the course repository: get it with `git clone https://github.com/irreligious86/UAV-Education.git`, then `cd UAV-Education` and run the two commands from there (on Linux, macOS or WSL). The script uses only the Python standard library. The first command saves its output to a file; `diff` compares that file with the saved reference and prints nothing when they are the same, and then `echo` prints `identical`. Any line `diff` does print is a difference to look into.

Then work through it with the module open. Section 1: convert the box (860, 440, 1060, 640) on a 1920×1080 frame by hand and get `0 0.500000 0.500000 0.104167 0.185185`; read the four problems the lab lists for the broken file and say what produced each one, then the one line Ultralytics prints for it and why it stops there. Section 2: recompute precision and recall at `conf >= 0.5` from the counts (5/(5+1) = 0.833, 5/7 = 0.714), and explain why mAP50 (0.916) is so far above mAP50-95 (0.398). Section 3: recompute the 9.2 px for a person at 60 m from the formula in the theory. Section 4: explain the 96 % in one sentence.

### Step 2. A pretrained model on your own frames
In a virtual environment on the PC: `pip install ultralytics`, then `yolo predict model=yolo26n.pt source=<a folder of 20 frames from your camera>`. The results land in `runs/detect/predict`. Look at what the COCO model already finds (people, cars) and what it does not know at all (your object). Note the altitude at which people stop being detected. This is the baseline that fine-tuning has to beat.

**What these commands are.** `yolo` is the command-line tool installed with the `ultralytics` package; make the virtual environment once with `python3 -m venv ~/yolo-venv`, then `source ~/yolo-venv/bin/activate` before each session. On the first run `yolo` downloads `yolo26n.pt` (the pretrained weights) by itself. `source=` is the path to your folder of frames, and in `runs/detect/predict` you get the same frames with the found boxes drawn on them.

### Step 3. A dataset and fine-tuning
Pick 300+ frames from at least 4 flights (different altitude, light and background), plus up to 10 % frames with no object. Label every instance with tight boxes and export in YOLO format. Put whole flights into validation (for example 1 of 4, or 2 of 6), write the YAML, then train:
```bash
yolo detect train data=my-drone.yaml model=yolo26n.pt epochs=100 imgsz=640
```

If your objects are small at your working altitude (step 2 showed it), train a second model with `imgsz=1280` or with `tile=640` and compare. Keep `results.csv`, the plots and `best.pt` of every run.

**How the files fit together.** `my-drone.yaml` is the dataset file from the dataset section above (`path`, `train`, `val`, `names`); create it next to the `my-drone` folder and run `yolo` from there. Ultralytics finds the labels by replacing `images` with `labels` in the path, so `my-drone/labels/train` and `my-drone/labels/val` hold one `.txt` per image with the same name. Train on the machine with the GPU, in the same virtual environment. Every new run gets a new folder (`train`, then `train2`, `train3`), so take the path to `best.pt` from your own run.

### Step 4. Validation on held-out flights
```bash
yolo detect val model=runs/detect/train/weights/best.pt data=my-drone.yaml
```

**How to read it.** `val` prints a table with a row `all` and one row per class: the number of images and instances, then P (precision), R (recall), mAP50 and mAP50-95.

Record P, R, mAP50 and mAP50-95 per class. Then run `yolo predict` on a held-out video with three confidence thresholds (for example 0.25, 0.4, 0.6), count the hits, misses and false alarms on 100 frames by eye, and choose the threshold by the cost of an error, as in `per-cv`.

### Step 5. Export and measurement on the target
Jetson: copy `best.pt` to the board and export there, `yolo export model=best.pt format=engine quantize=16`. Raspberry Pi 5: `yolo export model=best.pt format=ncnn`. Validate the exported file on the board with the same YAML (`yolo detect val model=best.engine data=my-drone.yaml`, or the `_ncnn_model` folder) and compare its mAP50-95 with step 4. Measure inference time per frame on the board, then end-to-end time with the camera, and write both down.

### How to measure and what to record
- **Leakage check:** list the flights in train and in val; the intersection must be empty. Write the list into the lab report.
- **Metrics with their thresholds:** every P and R comes with the confidence threshold it was taken at; the `val` printout and your deployment threshold are different numbers.
- **The cost of export:** mAP50-95 of the `.pt` on the PC and of the exported model on the board, side by side. A drop of a point or two after FP16 or INT8 is normal; a larger drop points at the calibration frames or the export settings.
- **Time on the target:** inference only (the number Ultralytics publishes) and with the camera (the number the drone lives with). Compare the inference time with the guide's table for your board: an order of magnitude more means the wrong format or the wrong power mode.

Self-check: the lab is done when all of the following are true. The lab script's output is identical to `yolo_lab_output.txt`, and you can explain every number in sections 2 and 3 by hand. The dataset YAML exists, and no flight appears in both train and val. `results.csv` and `best.pt` from your own training run exist. P, R, mAP50 and mAP50-95 on held-out flights are recorded for the `.pt` and for the exported model on the target, and the difference in mAP50-95 is stated. The inference time is measured on the target board, both inference only and with the camera. A deployment confidence threshold is chosen and justified by the cost of an error.

## diagnostics
- **Symptom:** the scan reports `N corrupt` with `ignoring corrupt image/label: non-normalized or out of bounds coordinates`, and those images are silently left out of training
  - Possible cause: the labels hold pixel coordinates; the tool exported another format.
  - What to do: export in YOLO format, or divide x and width by the image width and y and height by the image height.
- **Symptom:** `Label class 2 exceeds dataset class count 2`
  - Possible cause: the YAML `names` list has fewer classes than the labels use, or the tool numbers classes from 1.
  - What to do: classes start at 0; make `names` match the label tool's class list.
- **Symptom:** mAP50 0.9 on validation, but the model misses the object on a new flight
  - Possible cause: frames of the same flights in train and val (leakage), or validation from one altitude and light only.
  - What to do: split by flight, add flights in other conditions, report metrics per condition.
- **Symptom:** many false alarms in `predict`, although validation P looked high
  - Possible cause: validation P is taken at the best-F1 confidence, prediction uses `conf=0.25` by default.
  - What to do: choose the deployment `conf` from the precision–recall trade-off and measure P and R at that threshold.
- **Symptom:** people are found at 20 m and missed at 60 m
  - Possible cause: a few pixels per person after resizing to `imgsz=640`.
  - What to do: compute the pixel size; train and run with a larger `imgsz` or with `tile`, and compare the speed.
- **Symptom:** the TensorRT engine fails to load on the Jetson, or runs far slower than the guide's table
  - Possible cause: the engine was built on another GPU or TensorRT version, or the board runs in a low power mode.
  - What to do: export on the Jetson itself; check the power mode (`sudo nvpmodel -q`) before measuring.
- **Symptom:** `format=hailo` export fails on the Raspberry Pi
  - Possible cause: Hailo export runs only on x86_64 Linux.
  - What to do: export on an x86_64 Linux PC with the Hailo compiler, copy the `.hef` to the Pi.

## references
- Ultralytics — YOLO26 | https://docs.ultralytics.com/models/yolo26/ | primary | A
- Ultralytics — Models supported by Ultralytics | https://docs.ultralytics.com/models/ | primary | A
- Ultralytics — YOLO12 | https://docs.ultralytics.com/models/yolo12/ | primary | A
- Ultralytics — Licensing | https://www.ultralytics.com/license | primary | A
- ultralytics on PyPI (8.4.240, 16 Dec 2026) | https://pypi.org/project/ultralytics/ | primary | A
- Ultralytics — Object detection datasets overview (label format) | https://docs.ultralytics.com/datasets/detect/ | primary | A
- Ultralytics — Model training (train mode) | https://docs.ultralytics.com/modes/train/ | primary | A
- Ultralytics — Model validation (val mode) | https://docs.ultralytics.com/modes/val/ | primary | A
- Ultralytics — Model prediction (predict mode) | https://docs.ultralytics.com/modes/predict/ | primary | A
- Ultralytics — Model export | https://docs.ultralytics.com/modes/export/ | primary | A
- Ultralytics — Multi-object tracking (track mode) | https://docs.ultralytics.com/modes/track/ | primary | A
- Ultralytics — Performance metrics deep dive | https://docs.ultralytics.com/guides/yolo-performance-metrics/ | primary | A
- Ultralytics — Data collection and annotation | https://docs.ultralytics.com/guides/data-collection-and-annotation/ | primary | A
- Ultralytics — Tips for best training results | https://docs.ultralytics.com/yolov5/tutorials/tips_for_best_training_results/ | primary | A
- Ultralytics — High-resolution tiling | https://docs.ultralytics.com/guides/high-resolution-tiling | primary | A
- Ultralytics — NVIDIA Jetson guide | https://docs.ultralytics.com/guides/nvidia-jetson/ | primary | A
- Ultralytics — Raspberry Pi guide | https://docs.ultralytics.com/guides/raspberry-pi/ | primary | A
- Ultralytics — Hailo integration | https://docs.ultralytics.com/integrations/hailo | primary | A
- Ultralytics — VisDrone dataset | https://docs.ultralytics.com/datasets/detect/visdrone/ | primary | A
- Ultralytics — DOTA dataset | https://docs.ultralytics.com/datasets/obb/dota-v2/ | primary | A
- Redmon et al. — You Only Look Once: Unified, Real-Time Object Detection (arXiv 1506.02640) | https://arxiv.org/abs/1506.02640 | primary | A
- Wang et al. — YOLOv10: Real-Time End-to-End Object Detection (arXiv 2405.14458) | https://arxiv.org/abs/2405.14458 | primary | A
- Ultralytics source, 8.4.240 (label checks, matching, AP, tiling) | https://github.com/ultralytics/ultralytics | primary | A

## checklist
- I can say which YOLO version and size I use and why, and under which license my project runs
- I know the difference between training (GPU, dataset) and inference (companion computer, per frame)
- My labels are in YOLO format, every instance is labeled, and my split goes by flight
- I read P, R, mAP50 and mAP50-95 with the threshold they were taken at, and chose my own deployment threshold
- I computed how many pixels my object gets at my altitude and chose `imgsz` or `tile` from that
- The model is exported on the target, validated there, and its inference time is measured on the board

#!/usr/bin/env python3
"""Turn a photo-like scene into a lesson header band (docs/LESSON-IMAGES.md, "Scenes").

    python3 tools/img/make_scene_band.py scene.png assets/img/lessons/ap-ekf.webp --top 0.16 --crop 0.372 --accent "..."

Writes the grey scene as an RGBA WebP: soft edges, slightly see-through, the page tints it with the section hue. With
`--accent` it also writes <name>-accent.webp: the saturated parts (brass, a red needle) inside the given polygons, in
their own colour. Polygons are "x,y x,y ..." in fractions of the whole picture, several of them separated by "/".
"""
from __future__ import annotations

import argparse
import pathlib

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

WIDTH = 1400
LUMA = np.array([0.2126, 0.7152, 0.0722], np.float32)


def smooth(t: np.ndarray) -> np.ndarray:
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def save(rgb: np.ndarray, alpha: np.ndarray, path: pathlib.Path) -> None:
    a = (np.clip(np.dstack([rgb, alpha]), 0, 1) * 255 + 0.5).astype(np.uint8)
    Image.fromarray(a, "RGBA").save(path, quality=78, alpha_quality=100, method=6)
    print(path, path.stat().st_size // 1024, "KB")


def build(src: pathlib.Path, out: pathlib.Path, top: float, crop: float, accent: str) -> None:
    im = Image.open(src).convert("RGB")
    w, h = im.size
    band = int(w * crop)
    y = int((h - band) * top)
    size = (WIDTH, int(WIDTH * crop))
    rgb = np.asarray(im.crop((0, y, w, y + band)).resize(size, Image.LANCZOS), np.float32) / 255
    luma = rgb @ LUMA
    lo, hi = np.percentile(luma, 1), np.percentile(luma, 99.5)
    k = np.clip((luma - lo) / (hi - lo), 0, 1)
    tone = 0.35 * smooth(k) + 0.65 * k                                   # a little contrast
    rgb = np.clip(rgb * (tone / np.maximum(luma, 1e-3))[..., None], 0, 1)
    x_, y_ = np.linspace(0, 1, size[0])[None], np.linspace(0, 1, size[1])[:, None]
    fade = smooth(np.minimum(x_, 1 - x_) / 0.2) * smooth(np.minimum(y_ / 0.06, (1 - y_) / 0.08))
    grey = np.repeat((rgb @ LUMA * 0.9)[..., None], 3, 2)                # paper must not outshine the page text
    save(grey, fade * (0.80 + 0.12 * smooth(tone / 0.45)), out)
    if accent:
        mask = Image.new("L", (w, h))
        draw = ImageDraw.Draw(mask)
        for poly in accent.split("/"):
            draw.polygon([(float(p.split(",")[0]) * w, float(p.split(",")[1]) * h) for p in poly.split()], fill=255)
        area = np.asarray(mask.filter(ImageFilter.GaussianBlur(w / 270)).crop((0, y, w, y + band)).resize(size), np.float32) / 255
        top_, low = rgb.max(2), rgb.min(2)
        sat = (top_ - low) / np.maximum(top_, 0.02)
        save(rgb * 1.05, fade * area * smooth((sat - 0.42) / 0.22) * 0.92, out.with_name(out.stem + "-accent.webp"))


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("src", type=pathlib.Path)
    ap.add_argument("out", type=pathlib.Path)
    ap.add_argument("--top", type=float, default=0.5, help="where the band is cut: 0 = top of the picture, 1 = bottom")
    ap.add_argument("--crop", type=float, default=0.372, help="height of the band as a fraction of the width")
    ap.add_argument("--accent", default="", help="polygons whose saturated parts keep their own colour")
    a = ap.parse_args()
    build(a.src, a.out, a.top, a.crop, a.accent)

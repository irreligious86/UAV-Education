#!/usr/bin/env python3
"""Build a lesson header mask from a photograph (docs/LESSON-IMAGES.md).

    python3 tools/img/make_hero_mask.py photo.jpg assets/img/lessons/f-aero-props.webp

The output is an RGBA WebP whose colour is white everywhere and whose **alpha is the edge strength** of the
photograph: the page paints it with the lesson's section hue, so one file sits right in all eleven themes, dark and
light, and a photograph's own colours never fight the page. Alpha is quantised to a few levels, which is what keeps
the file near 100 KB instead of 300.

Options exist for the two things that differ per photograph: how much of the frame to keep (`--crop`, the band is
wide and short) and where the edge threshold sits (`--lo`, a percentile — raise it for a noisy or textured photo,
lower it for a clean studio shot). Everything else is fixed so the pictures look like one set.
"""
from __future__ import annotations

import argparse
import pathlib
import sys

import numpy as np
from PIL import Image

WIDTH = 1200          # wider than the band ever is, so the mask stays sharp on a 2x screen
LEVELS = 5            # alpha steps; more levels cost file size and buy nothing visible
QUALITY = 72


def sobel(a: np.ndarray) -> np.ndarray:
    """Edge strength, with the image padded so the result keeps its size."""
    p = np.pad(a, 1, mode="edge")
    gx = (p[:-2, 2:] + 2 * p[1:-1, 2:] + p[2:, 2:]) - (p[:-2, :-2] + 2 * p[1:-1, :-2] + p[2:, :-2])
    gy = (p[2:, :-2] + 2 * p[2:, 1:-1] + p[2:, 2:]) - (p[:-2, :-2] + 2 * p[:-2, 1:-1] + p[:-2, 2:])
    return np.hypot(gx, gy)


def build(src: pathlib.Path, crop: float = 0.61, lo: float = 65.0, hi: float = 99.5,
          width: int = WIDTH, levels: int = LEVELS) -> Image.Image:
    im = Image.open(src).convert("L")
    w, h = im.size
    want_h = int(round(w * crop))
    if want_h < h:                                   # keep a centre band of the frame
        top = (h - want_h) // 2
        im = im.crop((0, top, w, top + want_h))
    elif want_h > h:                                 # the photo is already wider than the band
        want_w = int(round(h / crop))
        left = max(0, (w - want_w) // 2)
        im = im.crop((left, 0, left + min(want_w, w), h))
    im = im.resize((width, int(round(width * im.size[1] / im.size[0]))), Image.LANCZOS)

    a = np.asarray(im, dtype=np.float32)
    m = sobel(a)
    lo_v, hi_v = np.percentile(m, lo), np.percentile(m, hi)
    if hi_v <= lo_v:
        hi_v = lo_v + 1.0
    alpha = np.clip((m - lo_v) / (hi_v - lo_v), 0.0, 1.0)
    alpha = np.round(alpha * (levels - 1)) / (levels - 1)        # quantise: this is what compresses
    out = np.zeros(alpha.shape + (4,), dtype=np.uint8)
    out[..., :3] = 255                                           # white: the page tints it
    out[..., 3] = (alpha * 255).round().astype(np.uint8)
    return Image.fromarray(out, mode="RGBA")


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("src", type=pathlib.Path)
    ap.add_argument("dst", type=pathlib.Path)
    ap.add_argument("--crop", type=float, default=0.61, help="band height as a share of its width (0.55-0.70)")
    ap.add_argument("--lo", type=float, default=65.0, help="percentile of edge strength that becomes transparent")
    ap.add_argument("--hi", type=float, default=99.5, help="percentile that becomes fully opaque")
    ap.add_argument("--levels", type=int, default=LEVELS)
    ap.add_argument("--quality", type=int, default=QUALITY)
    a = ap.parse_args(argv[1:])
    img = build(a.src, a.crop, a.lo, a.hi, levels=a.levels)
    a.dst.parent.mkdir(parents=True, exist_ok=True)
    img.save(a.dst, "WEBP", quality=a.quality, method=6)
    kb = a.dst.stat().st_size / 1024
    print(f"{a.dst}: {img.size[0]}x{img.size[1]}, {kb:.0f} KB")
    if kb > 160:
        print("  heavy for a decoration: raise --lo, or lower --levels")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))

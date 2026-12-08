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
LEVELS = 8            # alpha steps; enough for a smooth wash, still cheap to compress
SHADE = 0.42          # how far the tonal wash may go against a full-strength edge (0 = pure line art)
GAMMA = 1.7           # the wash's falloff: higher leaves only the darkest areas
QUALITY = 72


def blur(a: np.ndarray, radius: int) -> np.ndarray:
    """A separable moving average: cheap, and good enough to say «there is detail near here»."""
    out = a
    for axis in (0, 1):
        pad = [(0, 0), (0, 0)]
        pad[axis] = (radius, radius)
        c = np.cumsum(np.pad(out, pad, mode="edge"), axis=axis)
        lo = np.take(c, range(0, out.shape[axis]), axis=axis)
        hi = np.take(c, range(2 * radius, 2 * radius + out.shape[axis]), axis=axis)
        out = (hi - lo) / (2.0 * radius)
    return out


def sobel(a: np.ndarray) -> np.ndarray:
    """Edge strength, with the image padded so the result keeps its size."""
    p = np.pad(a, 1, mode="edge")
    gx = (p[:-2, 2:] + 2 * p[1:-1, 2:] + p[2:, 2:]) - (p[:-2, :-2] + 2 * p[1:-1, :-2] + p[2:, :-2])
    gy = (p[2:, :-2] + 2 * p[2:, 1:-1] + p[2:, 2:]) - (p[:-2, :-2] + 2 * p[:-2, 1:-1] + p[:-2, 2:])
    return np.hypot(gx, gy)


def build(src: pathlib.Path, crop: float = 0.61, lo: float = 65.0, hi: float = 99.5,
          width: int = WIDTH, levels: int = LEVELS, shade: float = SHADE, gamma: float = GAMMA,
          render: float = 0.0) -> Image.Image:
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
    if shade > 0:
        # Edges alone give a wireframe. A faint wash from the photograph's own tone puts the volume back: the dark
        # side of a motor bell stays dark, the lit side almost empty, and the band reads as a drawing rather than a
        # diagram. The wash never reaches the strength of an edge, so the outline still carries the picture.
        tone = (a - a.min()) / max(float(a.max() - a.min()), 1e-6)
        tone = np.clip(1.0 - tone, 0.0, 1.0) ** gamma
        # ...but only where the picture has detail. A blurred-out floor is dark too, and a wash that followed
        # darkness alone filled the whole band and swallowed the subject (Alex, 7 December). The gate is the edge
        # map itself, spread out: it is high around the object and near zero over a smooth background.
        gate = blur(alpha, radius=max(6, width // 90))
        # measured against the frame's own middle, not against zero: a grainy background has edges everywhere, and
        # a gate normalised from zero would let the wash fill it (the unit test keeps that case honest)
        g_lo, g_hi = float(np.median(gate)), float(np.percentile(gate, 99.0))
        gate = np.clip((gate - g_lo) / max(g_hi - g_lo, 1e-6), 0.0, 1.0) ** 1.2
        alpha = np.maximum(alpha, shade * tone * gate)
    if render > 0:
        # A render from tools/img/render3d is lit objects on a black ground, so its brightness *is* the volume: the
        # lit face of a part comes out solid, the turned-away side faint, the ground transparent. That is the shading
        # a photograph's wash only approximates (Alex, 7 December: "more realistic, with volume").
        lum = a / 255.0
        alpha = np.maximum(alpha, render * np.clip((lum - 0.06) / 0.94, 0.0, 1.0) ** 0.8)
    alpha = np.round(alpha * (levels - 1)) / (levels - 1)        # quantise: this is what compresses
    out = np.zeros(alpha.shape + (4,), dtype=np.uint8)
    out[..., :3] = 255                                           # white: the page tints it
    out[..., 3] = (alpha * 255).round().astype(np.uint8)
    return Image.fromarray(out, mode="RGBA")


def crop_resize(im: Image.Image, crop: float, width: int) -> Image.Image:
    w, h = im.size
    want_h = int(round(w * crop))
    if want_h < h:
        top = (h - want_h) // 2
        im = im.crop((0, top, w, top + want_h))
    elif want_h > h:
        want_w = int(round(h / crop))
        left = max(0, (w - want_w) // 2)
        im = im.crop((left, 0, left + min(want_w, w), h))
    return im.resize((width, int(round(width * im.size[1] / im.size[0]))), Image.LANCZOS)


def build_duo(src: pathlib.Path, sil: pathlib.Path, crop: float = 0.42, width: int = WIDTH,
              levels: int = 32, gamma: float = 1.35) -> Image.Image:
    """A render with its silhouette pass: alpha is the object's outline, grey is its shading.

    The page paints the outline in a dark tone of the section hue and the shading in a light one (`mask-mode:
    luminance` in `.lesson-hero__art--duo`), so the picture is a duotone with real shadows and highlights, and it
    reads the same way on a light theme as on a dark one: a light-on-dark mask alone came out as a negative on a
    light page (Alex, 8 December: more detail, depth of tone, volume, and right in every colour scheme).
    """
    lum = np.asarray(crop_resize(Image.open(src).convert("L"), crop, width), dtype=np.float32) / 255.0
    a = np.asarray(crop_resize(Image.open(sil).convert("L"), crop, width), dtype=np.float32) / 255.0
    inside = lum[a > 0.5]
    top = float(np.percentile(inside, 99.5)) if inside.size else 1.0
    tone = np.clip(lum / max(top, 1e-6), 0.0, 1.0) ** gamma
    tone = np.round(tone * (levels - 1)) / (levels - 1)
    out = np.zeros(a.shape + (4,), dtype=np.uint8)
    out[..., :3] = (tone * 255).round().astype(np.uint8)[..., None]
    out[..., 3] = (a * 255).round().astype(np.uint8)
    out[a < 1 / 255, :3] = 0                                     # nothing hidden under transparent pixels
    return Image.fromarray(out, mode="RGBA")


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("src", type=pathlib.Path)
    ap.add_argument("dst", type=pathlib.Path)
    ap.add_argument("--crop", type=float, default=0.61, help="band height as a share of its width (0.55-0.70)")
    ap.add_argument("--lo", type=float, default=65.0, help="percentile of edge strength that becomes transparent")
    ap.add_argument("--hi", type=float, default=99.5, help="percentile that becomes fully opaque")
    ap.add_argument("--levels", type=int, default=LEVELS)
    ap.add_argument("--shade", type=float, default=SHADE, help="tonal wash under the edges, 0 for pure line art")
    ap.add_argument("--gamma", type=float, default=GAMMA, help="wash falloff; higher keeps only the darkest areas")
    ap.add_argument("--quality", type=int, default=QUALITY)
    ap.add_argument("--render", type=float, default=0.0,
                    help="for a tools/img/render3d render (lit objects on black): how strongly brightness becomes "
                         "alpha, e.g. 0.75; leave 0 for photographs")
    ap.add_argument("--silhouette", type=pathlib.Path, default=None,
                    help="the .sil.png pass of a render: build a duotone (alpha = outline, grey = shading) instead "
                         "of an alpha-only mask")
    a = ap.parse_args(argv[1:])
    if a.silhouette:
        img = build_duo(a.src, a.silhouette, a.crop)
    else:
        img = build(a.src, a.crop, a.lo, a.hi, levels=a.levels, shade=a.shade, gamma=a.gamma, render=a.render)
    a.dst.parent.mkdir(parents=True, exist_ok=True)
    img.save(a.dst, "WEBP", quality=(86 if a.silhouette else a.quality), method=6, alpha_quality=100)
    kb = a.dst.stat().st_size / 1024
    print(f"{a.dst}: {img.size[0]}x{img.size[1]}, {kb:.0f} KB")
    if kb > 160:
        print("  heavy for a decoration: raise --lo, or lower --levels")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))

#!/usr/bin/env python3
"""Contrast check of every colour theme (WCAG 2.x relative luminance).

Reads the Ground Control defaults (lib/ground-control-ui/dist/ground-control.css), the site layer's
:root tokens and every :root[data-theme="…"] block in assets/site.css, merges them per theme and checks
the pairs the site actually draws: body and muted text, links and the accent, signal colours used as
tag text, section colours used for headings and links, status colours, on the surfaces they sit on.

Text needs 4.5:1 (WCAG AA, normal size). Exit code 1 on any failure.
Run: python3 scripts/check_contrast.py [--theme NAME] [--verbose]
"""
import argparse
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
GC = ROOT / "lib/ground-control-ui/dist/ground-control.css"
SITE = ROOT / "assets/site.css"
TEXT = 4.5

SECTIONS = ["foundation", "betaflight", "inav", "ardupilot", "px4", "companion", "link", "tools",
            "electronics", "estimation", "math", "ros2", "design"]
# colours with no token in Ground Control; the site uses these fallbacks (site.css .rubric)
EXTRA_DEFAULTS = {"--gc-danger": "#e5484d", "--gc-success": "#30a46c"}


def blocks(css, selector_re):
    """Yield (selector match, {token: value}) for every rule whose selector matches."""
    for m in re.finditer(r"([^{}]+)\{([^{}]*)\}", css):
        sel = m.group(1).strip()
        sm = re.search(selector_re, sel)
        if not sm:
            continue
        body = re.sub(r"/\*.*?\*/", "", m.group(2), flags=re.S)
        tokens = dict(re.findall(r"(--[a-z0-9-]+)\s*:\s*([^;]+);", body))
        yield sm, {k: v.strip() for k, v in tokens.items()}


def themes():
    gc = re.sub(r"/\*.*?\*/", "", GC.read_text(), flags=re.S)
    site = re.sub(r"/\*.*?\*/", "", SITE.read_text(), flags=re.S)
    base = dict(EXTRA_DEFAULTS)
    for _, t in blocks(gc, r"^:root(, \[data-theme=\"dark\"\])?$"):
        base.update(t)
    for _, t in blocks(site, r"^:root$"):
        base.update(t)
    out = {"dark": dict(base)}
    for sm, t in blocks(site, r'^:root\[data-theme="([a-z0-9-]+)"\]$'):
        out.setdefault(sm.group(1), dict(base)).update(t)
    return out


def rgb(value):
    v = value.strip().lower()
    m = re.fullmatch(r"#([0-9a-f]{3}|[0-9a-f]{6})", v)
    if not m:
        raise ValueError(f"not a hex colour: {value}")
    h = m.group(1)
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def luminance(c):
    lin = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]


def ratio(a, b):
    la, lb = sorted((luminance(rgb(a)), luminance(rgb(b))), reverse=True)
    return (la + 0.05) / (lb + 0.05)


def pairs():
    surfaces = ["--gc-surface-000", "--gc-surface-100"]
    text = ["--gc-ink", "--gc-ink-muted", "--gc-accent-hud", "--gc-signal-cyan", "--gc-signal-amber",
            "--gc-signal-red", "--gc-danger", "--gc-success"] + [f"--uav-sec-{s}" for s in SECTIONS]
    for fg in text:
        for bg in surfaces:
            yield fg, bg, TEXT
    # body text and muted labels also sit on the raised surface (inputs, table heads, panels)
    for fg in ("--gc-ink", "--gc-ink-muted"):
        yield fg, "--gc-surface-200", TEXT


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--theme")
    ap.add_argument("--verbose", action="store_true")
    a = ap.parse_args()
    fails = 0
    for name, tok in themes().items():
        if a.theme and name != a.theme:
            continue
        worst = None
        for fg, bg, need in pairs():
            r = ratio(tok[fg], tok[bg])
            if worst is None or r < worst[0]:
                worst = (r, fg, bg)
            if r < need:
                fails += 1
                print(f"::error::theme {name}: {fg} {tok[fg]} on {bg} {tok[bg]} is {r:.2f}:1, needs {need}:1")
            elif a.verbose:
                print(f"  {name}: {fg} on {bg} {r:.2f}")
        print(f"  {name}: lowest {worst[0]:.2f}:1 ({worst[1]} on {worst[2]})")
    print(f"contrast: {fails} failing pair(s)")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())

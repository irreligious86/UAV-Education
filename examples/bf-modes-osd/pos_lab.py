#!/usr/bin/env python3
"""bf-modes-osd lab: OSD element positions, profile bits and warning masks, checked against the firmware.

Usage:  python3 pos_lab.py <betaflight>/src/main [<another tree>/src/main ...]

For each Betaflight source tree it reads osd/osd.h and osd/osd.c, turns the firmware macros OSD_POS,
OSD_X, OSD_Y, OSD_TYPE and OSD_PROFILE_FLAG into Python, and compares them with the two small functions
of the lesson (osd_pos, osd_decode) on every position. It prints the bit layout, the warning bits with
the default osd_warn_bitmask, and the default positions of an HD build. Then it compares a Python copy
of the Betaflight Configurator 10.10 packer (tabs/osd.js, OSD.msp.helpers.pack.position) with osd_pos, and
prints the three example lines of step 3. Standard library only; nothing is written to disk.
"""
import re
import sys
from itertools import combinations
from pathlib import Path


def osd_pos(x, y, profiles=(), variant=0):          # OSD_POS + OSD_PROFILE_FLAG, osd/osd.h
    v = (x & 31) | ((x << 5) & 0x400) | ((y & 31) << 5)
    for p in profiles:
        v |= 1 << (p - 1 + 11)
    return v | (variant << 14)


def osd_decode(v):                                   # OSD_X, OSD_Y, profile bits, OSD_TYPE
    x = (v & 31) | ((v & 0x400) >> 5)
    return x, (v >> 5) & 31, [p for p in (1, 2, 3) if v >> (p + 10) & 1], v >> 14


def read(src, rel):
    p = src / rel
    if not p.is_file():
        sys.exit(f"not found: {p} (give the src/main folder of a Betaflight checkout)")
    return p.read_text(encoding="utf-8", errors="replace")


def defines(text):
    """#define NAME value, with line continuations joined and comments dropped."""
    text = re.sub(r"\\\n", " ", text)
    text = re.sub(r"/\*.*?\*/", " ", text, flags=re.S)
    out = {}
    for m in re.finditer(r"^#define\s+(\w+)(\([^)]*\))?\s*(.*?)\s*(?://.*)?$", text, re.M):
        out.setdefault(m.group(1), (m.group(2), m.group(3)))   # first one: the #ifdef USE_... branch
    return out


def macro(defs, name):
    """A function-like macro as a Python function; only numbers, the parameters and C bit operators."""
    params, body = defs[name]
    params = [p.strip() for p in params.strip("()").split(",")]
    for _ in range(5):                               # expand the object-like constants it uses
        body = re.sub(r"\b[A-Z_][A-Z0-9_]+\b",
                      lambda m: f"({defs[m.group(0)][1]})" if m.group(0) in defs and defs[m.group(0)][0] is None
                      else m.group(0), body)
    leftover = set(re.findall(r"[A-Za-z_]\w*", re.sub(r"\b0x[0-9A-Fa-f]+|\b\d+[uUlL]*", "0", body))) - set(params)
    if leftover or not re.fullmatch(r"[\w\s()&|<>+\-*/x]+", body):
        sys.exit(f"{name}: cannot model the macro body {body!r} (unknown {sorted(leftover)})")
    return eval(f"lambda {', '.join(params)}: {body}", {"__builtins__": {}})


def enum_names(text, typename):
    body = re.search(r"typedef enum \{([^{}]*)\}\s*" + typename + ";", text).group(1)
    body = re.sub(r"//.*", "", body)
    return [n.strip().split("=")[0].strip() for n in body.split(",") if n.strip()]


def version(src):
    v = defines(read(src, "build/version.h"))
    if "FC_VERSION_YEAR" in v:
        return f"{v['FC_VERSION_YEAR'][1]}.{v['FC_VERSION_MONTH'][1]}.{v['FC_VERSION_PATCH_LEVEL'][1]}"
    return f"{v['FC_VERSION_MAJOR'][1]}.{v['FC_VERSION_MINOR'][1]}.{v['FC_VERSION_PATCH_LEVEL'][1]}"


PROFILE_SETS = [s for n in range(4) for s in combinations((1, 2, 3), n)]


def check_tree(src):
    h, c = read(src, "osd/osd.h"), read(src, "osd/osd.c")
    d = defines(h)
    POS, X, Y, TYPE, FLAG = (macro(d, n) for n in ("OSD_POS", "OSD_X", "OSD_Y", "OSD_TYPE", "OSD_PROFILE_FLAG"))
    print(f"== tree {version(src)}: osd/osd.h")
    print(f"OSD_PROFILE_COUNT {d['OSD_PROFILE_COUNT'][1]} (USE_OSD_PROFILES), OSD_PROFILE_BITS_POS {d['OSD_PROFILE_BITS_POS'][1]}, "
          f"OSD_POSITION_BITS {d['OSD_POSITION_BITS'][1]}, OSD_POSITION_BIT_XHD {d['OSD_POSITION_BIT_XHD'][1]}, "
          f"OSD_TYPE_MASK {d['OSD_TYPE_MASK'][1]}")
    bad, n = 0, 0
    for x in range(64):
        for y in range(32):
            for prof in PROFILE_SETS:
                for var in range(4):
                    fw = POS(x, y) | sum(FLAG(p) for p in prof) | (var << 14)
                    n += 1
                    bad += fw != osd_pos(x, y, prof, var)
                    dx, dy, dp, dv = osd_decode(fw)
                    bad += (dx, dy, dv) != (X(fw), Y(fw), TYPE(fw)) or dp != [p for p in (1, 2, 3) if fw & FLAG(p)]
    print(f"osd_pos/osd_decode vs the firmware macros: {n} values (x 0..63, y 0..31, 8 profile sets, "
          f"4 variants), {bad} differences")
    print("bits: 0-4 x (low 5 bits) | 5-9 y | 10 x bit 5 (x 32..63, HD) | 11-13 profiles 1-3 | 14-15 variant")
    for name, v in (("x = 1", POS(1, 0)), ("x = 32", POS(32, 0)), ("y = 1", POS(0, 1)),
                    ("profile 1", FLAG(1)), ("profile 2", FLAG(2)), ("profile 3", FLAG(3)), ("variant 1", 1 << 14)):
        print(f"  {name:10s} -> {v:6d}  0b{v:016b}")

    warn = enum_names(h, "osdWarningsFlags_e")
    assert warn[-1] == "OSD_WARNING_COUNT"
    warn = warn[:-1]
    reset = re.search(r"void pgResetFn_osdConfig\(.*?\n\}", c, re.S).group(0)
    if "for (int i=0; i < OSD_WARNING_COUNT; i++) {\n        osdWarnSetState(i, true);" not in reset:
        sys.exit("osd.c: the default warnings are no longer 'all on, then some off'; the model needs updating")
    off = re.findall(r"osdWarnSetState\((OSD_WARNING_\w+), false\)", reset)
    mask = sum(1 << i for i, w in enumerate(warn) if w not in off)
    print("warnings (bit: name, '-' = off by default):")
    for i in range(0, len(warn), 4):
        print("  " + "  ".join(f"{j:2d}:{warn[j][12:]}{'-' if warn[j] in off else ''}"
                               for j in range(i, min(i + 4, len(warn)))))
    print(f"default osd_warn_bitmask = {mask}")
    for name in ("cap_alarm", "link_quality_alarm", "rssi_dbm_alarm"):
        print(f"default osd_{name} = {re.search(rf'osdConfig->{name}\s*=\s*(-?\d+);', reset).group(1)}")

    el = re.search(r"void pgResetFn_osdElementConfig\(.*?\n\}", c, re.S).group(0)
    hd = re.search(r"#ifdef USE_OSD_HD\s*uint8_t midRow = (\d+);\s*uint8_t midCol = (\d+);", el)
    mid_row, mid_col = int(hd.group(1)), int(hd.group(2))
    size = defines(read(src, "osd/osd_warnings.h")).get("OSD_WARNINGS_PREFFERED_SIZE", (None, "12"))[1] \
        if (src / "osd/osd_warnings.h").is_file() else "12"
    w = re.search(r"item_pos\[OSD_WARNINGS\] = OSD_POS\(\(midCol - ([^)]+)\), \(midRow \+ (\d+)\)\) \| profileFlags", el)
    expr = w.group(1).replace("OSD_WARNINGS_PREFFERED_SIZE", size)
    if not re.fullmatch(r"\d+( / \d+)?", expr):
        sys.exit(f"osd.c: unexpected OSD_WARNINGS default x offset {expr!r}")
    wx = mid_col - eval(expr.replace("/", "//"), {"__builtins__": {}})   # C integer division
    all_flags = sum(FLAG(p) for p in (1, 2, 3))
    default = POS(mid_col - 5, mid_row)
    warnings = POS(wx, mid_row + int(w.group(2))) | all_flags
    print(f"HD build defaults: any element {default} = {osd_decode(default)}; "
          f"osd_warnings_pos {warnings} = {osd_decode(warnings)}")
    print()


# Betaflight Configurator 10.10.0, src/js/tabs/osd.js, OSD.msp.helpers.pack.position (VISIBLE = 0x0800)
def configurator_pack(position, is_visible, variant, cols):
    packed_visible = 0
    for osd_profile, vis in enumerate(is_visible):
        packed_visible |= 0x0800 << osd_profile if vis else 0
    xpos = position % cols
    ypos = (position - xpos) // cols
    return packed_visible | (variant << 14) | ((ypos & 0x001F) << 5) | ((xpos & 0x0020) << 5) | (xpos & 0x001F)


if len(sys.argv) < 2:
    sys.exit(__doc__.split("\n\n")[1])
for arg in sys.argv[1:]:
    check_tree(Path(arg).expanduser())

bad, n = 0, 0
for y in range(20):
    for x in range(53):
        for prof in PROFILE_SETS:
            for var in range(4):
                n += 1
                bad += configurator_pack(53 * y + x, [p in prof for p in (1, 2, 3)], var, 53) != osd_pos(x, y, prof, var)
print(f"== Configurator 10.10 packer (index 53*y + x on the 53x20 HD canvas) vs osd_pos: {n} values, {bad} differences")

print("\n== step 3 examples")
print(osd_pos(40, 17, profiles=(1, 3)))              # avg cell voltage, HD 53x20
print(osd_decode(21665))
print(osd_decode(341), osd_decode(14772))            # defaults of an HD build

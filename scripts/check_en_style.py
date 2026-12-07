#!/usr/bin/env python3
"""Keep the English lessons from drifting back into translated Russian (docs/EN-STYLE.md, docs/audit/LANGUAGES.md).

    python3 scripts/check_en_style.py             # measure every section against data/en-style-baseline.json
    python3 scripts/check_en_style.py --update    # record an improvement (a section may only get better)

The measure is the course's own marker: a spaced dash («X — это Y» with the verb dropped) per 100 lines. A section
that has had its style pass sits near 2.6; one that has not sits between 4 and 38. The baseline is a ceiling per
section, never a target: `--update` lowers a number that improved and refuses to raise one, so a pass cannot decay
with the next twenty lessons. Raising a ceiling on purpose means editing the JSON and saying why in the commit.

Not a style judge: it counts one marker. It cannot tell a real English dash from a Russian one, which is why the
ceiling is per section and has a small tolerance rather than being zero.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASELINE = ROOT / "data/en-style-baseline.json"
DASH = re.compile(r"(?<=\s)[—–](?=\s)")
TOLERANCE = 0.2          # per 100 lines: one dash in a 500-line section must not fail a build


def measure() -> dict[str, dict[str, float]]:
    man = json.loads((ROOT / "data/content-manifest.json").read_text(encoding="utf-8"))
    out: dict[str, dict[str, float]] = {}
    for sec in man["sections"]:
        lines = dashes = files = 0
        for a in sec["articles"]:
            p = ROOT / "i18n/en" / a["sourceFile"]
            if not p.is_file():
                continue
            text = p.read_text(encoding="utf-8")
            files += 1
            lines += len(text.splitlines())
            dashes += len(DASH.findall(text))
        if files:
            out[sec["sectionKey"]] = {"files": files, "lines": lines, "dashes": dashes,
                                      "per100": round(100 * dashes / lines, 1)}
    return out


def main(argv: list[str]) -> int:
    now = measure()
    base = json.loads(BASELINE.read_text(encoding="utf-8")) if BASELINE.is_file() else {}
    update, errors, better = "--update" in argv, [], []
    for key, m in sorted(now.items()):
        ceiling = base.get(key, {}).get("per100")
        if ceiling is None:
            base[key] = {"per100": m["per100"], "note": "first measurement"}
            better.append(f"{key}: recorded at {m['per100']}")
            continue
        if m["per100"] > ceiling + TOLERANCE:
            errors.append(f"::error::en style: {key} is at {m['per100']} spaced dashes per 100 lines, "
                          f"above its ceiling {ceiling} (docs/EN-STYLE.md)")
        elif m["per100"] < ceiling:
            better.append(f"{key}: {ceiling} -> {m['per100']}")
            if update:
                base[key] = {"per100": m["per100"]}
    for e in errors:
        print(e)
    for b in better:
        print(f"  improved: {b}" + ("" if update else "  (run --update to record it)"))
    total_l = sum(m["lines"] for m in now.values())
    total_d = sum(m["dashes"] for m in now.values())
    print(f"en style: {len(now)} sections, {total_d} spaced dashes in {total_l} lines "
          f"({100 * total_d / total_l:.1f} per 100), {len(errors)} errors")
    if update or not BASELINE.is_file():
        BASELINE.write_text(json.dumps(base, ensure_ascii=False, indent=1, sort_keys=True) + "\n", encoding="utf-8")
        print(f"  baseline written: {BASELINE.relative_to(ROOT)}")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))

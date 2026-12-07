#!/usr/bin/env python3
"""Measure specs of lab criteria (docs/PROGRESS-STATUSES.md): `lab.measure` in data/curriculum.json.

Every spec must name an existing criterion index, have well-formed fields ({key, label, unit, min, max}, min <= max,
keys unique). Every field carries a `source`: a fragment that occurs word for word in the module's lesson
(content/<section>/<article>.md) and names a number within the field's limits, so every limit a student is checked
against is one the lesson states.
Errors fail the build.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
KEY = re.compile(r"^[a-z][a-z0-9_]{0,31}$")


def modules(o, out):
    if isinstance(o, dict):
        if isinstance(o.get("lab"), dict) and "id" in o:
            out.append(o)
        for v in o.values():
            modules(v, out)
    elif isinstance(o, list):
        for v in o:
            modules(v, out)
    return out


NUM = re.compile(r"(?<![\w.])[−-]?\d+(?:[.,]\d+)?")


def states_limit(source, lo, hi):
    """The source fragment must name a number the limits are built from: one inside [lo, hi] (with 1 % slack for a
    strict "<" stored as 49.99), in either sign (a "±3 %" or "< 0.05" source for limits −3…3)."""
    tol = 0.01 * max(abs(lo), abs(hi), 1e-9)
    for m in NUM.findall(source):
        x = float(m.replace("−", "-").replace(",", "."))
        if lo - tol <= x <= hi + tol or lo - tol <= -x <= hi + tol:
            return True
    return False


def lesson_text(article):
    hits = list((ROOT / "content").glob(f"*/{article}.md"))
    return hits[0].read_text(encoding="utf-8") if hits else None


def main():
    cur = json.loads((ROOT / "data/curriculum.json").read_text(encoding="utf-8"))
    errors, n_crit, n_fields = [], 0, 0
    for m in modules(cur, []):
        spec = m["lab"].get("measure")
        if not spec:
            continue
        crit = m["lab"].get("criteria", [])
        text = lesson_text(m.get("article") or m["id"])
        for idx, fields in spec.items():
            where = f"{m['id']}:lab:{idx}"
            if not idx.isdigit() or int(idx) >= len(crit):
                errors.append(f"{where}: no such criterion ({len(crit)} criteria)"); continue
            if not isinstance(fields, list) or not fields:
                errors.append(f"{where}: spec must be a non-empty list"); continue
            keys, sources = set(), []
            for f in fields:
                if not isinstance(f, dict) or not KEY.match(str(f.get("key", ""))):
                    errors.append(f"{where}: bad field {f!r}"); continue
                if f["key"] in keys:
                    errors.append(f"{where}: duplicate key {f['key']}")
                keys.add(f["key"])
                if not str(f.get("label", "")).strip():
                    errors.append(f"{where}.{f['key']}: no label")
                lo, hi = f.get("min"), f.get("max")
                if not all(isinstance(x, (int, float)) for x in (lo, hi)) or lo > hi:
                    errors.append(f"{where}.{f['key']}: min/max must be numbers with min <= max")
                if f.get("source"):
                    sources.append(f["source"])
                    if isinstance(lo, (int, float)) and isinstance(hi, (int, float)) and not states_limit(f["source"], lo, hi):
                        errors.append(f"{where}.{f['key']}: source {f['source']!r} names no number within {lo}…{hi}")
                else:
                    errors.append(f"{where}.{f['key']}: no `source` fragment from the lesson")
                n_fields += 1
            if not sources:
                pass
            elif text is None:
                errors.append(f"{where}: lesson file for {m.get('article') or m['id']} not found")
            else:
                for s in sources:
                    if s not in text:
                        errors.append(f"{where}: source not found in the lesson: {s!r}")
            n_crit += 1
    for e in errors:
        print("::error::" + e)
    print(f"measure: {n_crit} criteria with value limits, {n_fields} fields, {len(errors)} errors")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())

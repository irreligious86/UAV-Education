#!/usr/bin/env python3
"""Firmware compatibility of lessons against the course's central versions table (data/firmware-versions.json).

A lesson's `firmware:` front matter is free text such as
    "ArduPilot 4.7 (сверено с 4.7.3; лабораторная снята на SITL 4.7.2) · PX4 1.18 (сверено с v1.18.0)"
For every firmware of the table named in that text, the version written right after the name is the line the
lesson is pinned to. It is compared with the table's `line`:

  current   the pinned line is the course's line, or the text gives a range that includes it ("ArduPilot 4.5+")
  older     pinned to an earlier line (the validator warns; `notes_current` tells whether the same text also
            names the course's line, e.g. "Betaflight 4.5 ...; отличия 2025.12 отмечены")
  newer     pinned to a later line than the table (the table is probably out of date)
  unpinned  the firmware is named without a version ("PX4 · ArduPilot"): no badge, no warning

Run alone for a report:  python scripts/firmware_versions.py
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TABLE_PATH = ROOT / "data" / "firmware-versions.json"
MANIFEST_PATH = ROOT / "data" / "content-manifest.json"

STATES = ("current", "range", "older", "newer", "unpinned")
_VERSION = r"v?(\d+(?:\.\d+)*)(\+)?"
_ANY_VERSION = re.compile(r"(?<![\w.])v?(\d+(?:\.\d+)+)")


def load_table(path: Path = TABLE_PATH) -> list[dict]:
    return json.loads(path.read_text(encoding="utf-8"))["targets"]


def version_tuple(v: str) -> tuple[int, ...]:
    return tuple(int(x) for x in v.lstrip("v").split(".") if x.isdigit())


def to_line(version: str, line: str) -> tuple[int, ...]:
    """A version cut to as many components as the course line has: 2025.12.5 -> (2025, 12) for line 2025.12."""
    return version_tuple(version)[: len(version_tuple(line))]


def _alias_pattern(targets: list[dict]) -> re.Pattern:
    names = sorted({a for t in targets for a in t["aliases"]}, key=len, reverse=True)
    return re.compile(r"(?<![\w-])(" + "|".join(re.escape(n) for n in names) + r")(?![\w-])")


def parse(text: str, targets: list[dict] | None = None) -> list[dict]:
    """One entry per firmware of the table that the text names, in the order of first mention."""
    targets = targets if targets is not None else load_table()
    by_alias = {a: t for t in targets for a in t["aliases"]}
    pat = _alias_pattern(targets)
    hits = list(pat.finditer(text or ""))
    out: dict[str, dict] = {}
    for i, h in enumerate(hits):
        t = by_alias[h.group(1)]
        segment = text[h.end(): hits[i + 1].start() if i + 1 < len(hits) else len(text)]
        # the version right after the name ("PX4 1.18 ..."), or the first one inside a bracket that follows it
        # ("ArduPilot (сверено с 4.7.3)")
        m = re.match(r"\s+" + _VERSION, segment) or re.match(r"\s*\([^)\d]*?" + _VERSION, segment)
        line = version_tuple(t["line"])
        if not m:
            entry = {"target": t["id"], "name": t["name"], "pinned": "", "plus": False, "state": "unpinned", "notes_current": False}
        else:
            pinned, plus = m.group(1), bool(m.group(2))
            p = to_line(pinned, t["line"])
            if p == line:
                state = "current"
            elif plus and p < line:
                state = "range"      # "4.5+": the course line is in the range, but the lesson was not checked on it
            elif p < line:
                state = "older"
            else:
                state = "newer"
            notes = state == "older" and any(to_line(v, t["line"]) == line for v in _ANY_VERSION.findall(segment[m.end():]))
            entry = {"target": t["id"], "name": t["name"], "pinned": pinned, "plus": plus, "state": state, "notes_current": notes}
        prev = out.get(t["id"])
        # several names of one firmware in one stamp (ArduCopter ... · ArduPilot ...): a pinned entry wins over
        # an unpinned one, and an older pin wins over a current one or a range, so a warning is never hidden
        rank = {"unpinned": 0, "current": 1, "range": 2, "newer": 3, "older": 4}
        if prev is None or rank[entry["state"]] > rank[prev["state"]]:
            out[t["id"]] = entry
    return list(out.values())


def manifest_articles(path: Path = MANIFEST_PATH) -> list[dict]:
    data = json.loads(path.read_text(encoding="utf-8"))
    return [a for sec in data.get("sections", []) for a in sec.get("articles", [])]


def stamp(article: dict, root: Path = ROOT) -> str:
    """The lesson's `firmware:` front matter (the manifest copy can lag behind it), else the manifest's."""
    src = root / str(article.get("sourceFile") or "")
    if article.get("sourceFile") and src.is_file():
        text = src.read_text(encoding="utf-8")
        if text.startswith("---"):
            fm = text.split("---", 2)[1]
            m = re.search(r"^firmware:\s*(.+?)\s*$", fm, flags=re.M)
            if m:
                return m.group(1).strip("\"'")
    return str(article.get("firmware") or "")


def lesson_states(articles: list[dict] | None = None, targets: list[dict] | None = None) -> dict[str, list[dict]]:
    """{lesson id: parse(firmware)} for every lesson with a firmware stamp."""
    targets = targets if targets is not None else load_table()
    articles = articles if articles is not None else manifest_articles()
    out = {}
    for a in articles:
        text = stamp(a)
        if text:
            out[a["id"]] = parse(text, targets)
    return out


def warnings(articles: list[dict] | None = None, targets: list[dict] | None = None) -> list[str]:
    """Lessons pinned to a line other than the course's: older lines first, then newer ones."""
    targets = targets if targets is not None else load_table()
    by_id = {t["id"]: t for t in targets}
    out = []
    for lid, entries in sorted(lesson_states(articles, targets).items()):
        for e in entries:
            line = by_id[e["target"]]["line"]
            if e["state"] == "older":
                note = "; the current line is also covered in the text" if e["notes_current"] else ""
                out.append(f"{lid}: pinned to {e['name']} {e['pinned']}, course line is {line}{note}")
            elif e["state"] == "newer":
                out.append(f"{lid}: pinned to {e['name']} {e['pinned']}, newer than the course line {line}")
    return out


def check_table(targets: list[dict] | None = None) -> list[str]:
    """Errors in the table itself."""
    targets = targets if targets is not None else load_table()
    errs, seen_ids, seen_aliases = [], set(), set()
    for t in targets:
        tid = t.get("id", "?")
        for k in ("id", "name", "aliases", "line", "release", "source"):
            if not t.get(k):
                errs.append(f"firmware-versions: {tid}: no `{k}`")
        if tid in seen_ids:
            errs.append(f"firmware-versions: duplicate id {tid}")
        seen_ids.add(tid)
        for a in t.get("aliases", []):
            if a in seen_aliases:
                errs.append(f"firmware-versions: alias {a} is used twice")
            seen_aliases.add(a)
        if t.get("line") and t.get("release") and to_line(t["release"], t["line"]) != version_tuple(t["line"]):
            errs.append(f"firmware-versions: {tid}: release {t['release']} is not on line {t['line']}")
        if t.get("line") and t.get("previous") and version_tuple(t["previous"]) >= version_tuple(t["line"]):
            errs.append(f"firmware-versions: {tid}: previous {t['previous']} is not older than line {t['line']}")
    return errs


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    targets = load_table()
    errs = check_table(targets)
    for e in errs:
        print("ERROR", e)
    states = lesson_states(targets=targets)
    for t in targets:
        n = {s: 0 for s in STATES}
        for entries in states.values():
            for e in entries:
                if e["target"] == t["id"]:
                    n[e["state"]] += 1
        print(f"{t['name']} {t['line']} ({t['release']}): " + ", ".join(f"{s} {n[s]}" for s in STATES))
    for w in warnings(targets=targets):
        print("warning:", w)
    return 1 if errs else 0


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""Language coverage, lesson by lesson and section by section (docs/audit/LANGUAGES.md).

    python3 scripts/i18n_report.py            # print the tables
    python3 scripts/i18n_report.py --write    # also rewrite docs/audit/LANGUAGES.md

`check_i18n.py` answers "does anything break?"; this answers "how far is each language, and where exactly is the
hole?". For every section it counts, per language: modules translated, stale (the Russian changed after the
translation, by `source_hash`), missing, the quiz and task banks, and — for English, whose pages are read as the
source — lessons whose line count does not match the Russian, which is how the line-by-line pairing breaks.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import i18n  # noqa: E402
from content_pipeline import parse_front_matter  # noqa: E402

LANGS = ["en", "uk"]
MANIFEST = json.loads((ROOT / "data/content-manifest.json").read_text(encoding="utf-8"))
HASH = re.compile(r"^source_hash:\s*([0-9a-f]+)", re.M)
# a translated lesson carries two extra front-matter lines (source_hash and the language), docs/I18N.md
EXTRA_LINES = 2


def state(src: Path, lang: str) -> tuple[str, int | None]:
    """("ok" | "stale" | "missing", line difference against the source for a file that is there)."""
    t = i18n.own_translated_path(src, lang)
    if not t.is_file():
        return "missing", None
    raw = src.read_text(encoding="utf-8")
    text = t.read_text(encoding="utf-8")
    h = HASH.search(parse_front_matter(text) or "")
    ok = bool(h and h.group(1) == i18n.source_hash(raw))
    diff = len(text.splitlines()) - len(raw.splitlines()) - EXTRA_LINES
    return ("ok" if ok else "stale"), diff


def bank(kind: str, mid: str, lang: str) -> str:
    src = ROOT / "content" / kind / f"{mid}.json"
    if not src.is_file():
        return "-"
    return "+" if i18n.own_translated_path(src, lang).is_file() else "0"


def collect() -> dict:
    out: dict[str, dict] = {}
    for sec in MANIFEST["sections"]:
        rows = []
        for a in sec["articles"]:
            if a.get("status") == "draft":
                continue
            src = ROOT / a["sourceFile"]
            row = {"id": a["id"], "status": a.get("status", ""), "lines": len(src.read_text(encoding="utf-8").splitlines())}
            for lang in LANGS:
                st, diff = state(src, lang)
                row[lang] = st
                row[lang + "_lines"] = diff
                row[lang + "_quiz"] = bank("quiz", a["id"], lang)
                row[lang + "_tasks"] = bank("tasks", a["id"], lang)
            rows.append(row)
        out[sec["sectionKey"]] = {"title": sec["title"], "rows": rows}
    return out


def catalogs() -> list[tuple[str, str, int, int, int]]:
    """Per catalog: translated, absent, and the total — counted against the English catalog's keys.

    English is complete (check_i18n fails the build on an empty English value), so its key set is the list of
    strings the site actually needs. Counting a catalog against its own keys hides every string that was never
    added to it: the Ukrainian interface read "1052/1052" while English had 1241 (weekly review, 7 December).
    """
    def body(lang: str, name: str) -> dict:
        p = ROOT / "i18n" / lang / f"{name}.json"
        d = json.loads(p.read_text(encoding="utf-8")) if p.is_file() else {}
        return {k: v for k, v in d.items() if not k.startswith("@")}
    res = []
    for name in ("ui", "data", "diagrams"):
        need = set(body("en", name))
        for lang in LANGS:
            have = body(lang, name)
            done = sum(1 for k in need if str(have.get(k, "")).strip())
            res.append((lang, name, done, len(need - set(have)), len(need)))
    return res


def main(argv: list[str]) -> int:
    data = collect()
    lines = []
    tot = {lang: {"ok": 0, "stale": 0, "missing": 0, "quiz": 0, "tasks": 0, "quiz_all": 0, "tasks_all": 0,
                  "offline": 0} for lang in LANGS}
    lines.append("| Section | Lessons | EN ok | EN stale | EN missing | EN line diff | UK ok | UK stale | UK missing |")
    lines.append("|---|---:|---:|---:|---:|---:|---:|---:|---:|")
    for key, sec in data.items():
        c = {lang: {s: sum(1 for r in sec["rows"] if r[lang] == s) for s in ("ok", "stale", "missing")} for lang in LANGS}
        bad = sum(1 for r in sec["rows"] if r["en"] != "missing" and r["en_lines"])
        for lang in LANGS:
            for s in ("ok", "stale", "missing"):
                tot[lang][s] += c[lang][s]
            tot[lang]["quiz"] += sum(1 for r in sec["rows"] if r[lang + "_quiz"] == "+")
            tot[lang]["quiz_all"] += sum(1 for r in sec["rows"] if r[lang + "_quiz"] != "-")
            tot[lang]["tasks"] += sum(1 for r in sec["rows"] if r[lang + "_tasks"] == "+")
            tot[lang]["tasks_all"] += sum(1 for r in sec["rows"] if r[lang + "_tasks"] != "-")
        tot["en"]["offline"] += bad
        lines.append(f"| {key} | {len(sec['rows'])} | {c['en']['ok']} | {c['en']['stale']} | {c['en']['missing']} "
                     f"| {bad} | {c['uk']['ok']} | {c['uk']['stale']} | {c['uk']['missing']} |")
    n = sum(len(s["rows"]) for s in data.values())
    lines.append(f"| **total** | **{n}** | **{tot['en']['ok']}** | **{tot['en']['stale']}** | **{tot['en']['missing']}** "
                 f"| **{tot['en']['offline']}** | **{tot['uk']['ok']}** | **{tot['uk']['stale']}** | **{tot['uk']['missing']}** |")
    lines.append("")
    lines.append("| Banks | EN | UK |")
    lines.append("|---|---|---|")
    lines.append(f"| quizzes | {tot['en']['quiz']}/{tot['en']['quiz_all']} | {tot['uk']['quiz']}/{tot['uk']['quiz_all']} |")
    lines.append(f"| task banks | {tot['en']['tasks']}/{tot['en']['tasks_all']} | {tot['uk']['tasks']}/{tot['uk']['tasks_all']} |")
    lines.append("")
    lines.append("| Catalog | Language | Translated | Absent from the file | Needed (English keys) |")
    lines.append("|---|---|---:|---:|---:|")
    for lang, name, done, absent, total in catalogs():
        lines.append(f"| {name} | {lang} | {done} | {absent} | {total} |")
    text = "\n".join(lines)
    print(text)
    if "--write" in argv:
        out = ROOT / "docs/audit/LANGUAGES.md"
        body = out.read_text(encoding="utf-8") if out.is_file() else ""
        mark = "<!-- generated: scripts/i18n_report.py -->"
        head = body.split(mark)[0] if mark in body else "# Language coverage\n\n"
        out.write_text(head + mark + "\n\n" + text + "\n", encoding="utf-8")
        print(f"\n-> {out.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))

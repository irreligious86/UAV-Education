#!/usr/bin/env python3
"""Language coverage, lesson by lesson and section by section (docs/audit/LANGUAGES.md).

    python3 scripts/i18n_report.py            # print the tables
    python3 scripts/i18n_report.py --write    # also rewrite docs/audit/LANGUAGES.md

`check_i18n.py` answers "does anything break?"; this answers "how far is each language, and where exactly is the
hole?". English is the original of every lesson (the language rule, docs/I18N.md). For every section it counts,
for Russian and Ukrainian: lessons current, stale (the English changed after the translation, by `source_hash`),
missing; the quiz and task banks of English and Ukrainian; and lessons whose English body (after the front matter)
has a different line count from the Russian one, which is how the line-by-line pairing breaks.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import i18n  # noqa: E402

LANGS = ["en", "uk"]          # bank columns
LESSON_LANGS = ["ru", "uk"]   # lesson columns: the translations of the English original
MANIFEST = json.loads((ROOT / "data/content-manifest.json").read_text(encoding="utf-8"))


def body_lines(text: str) -> int:
    """Lines after the front matter (the front matters differ by design: translations carry source: and source_hash:)."""
    fm = i18n.front_matter_block(text)
    return len(text.splitlines()) - (len(fm.splitlines()) + 2 if text.startswith("---\n") else 0)


def state(src: Path, lang: str) -> tuple[str, int | None]:
    """("ok" | "stale" | "missing", body-line difference against the English original for a file that is there)."""
    t = src if lang == i18n.SOURCE else i18n.own_translated_path(src, lang)
    st = i18n.lesson_state(src, t)
    if st == "missing":
        return st, None
    return st, body_lines(t.read_text(encoding="utf-8")) - body_lines(i18n.hash_origin(src).read_text(encoding="utf-8"))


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
            for lang in LESSON_LANGS:
                st, diff = state(src, lang)
                row[lang] = st
                row[lang + "_lines"] = diff
            for lang in LANGS:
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
                  "offline": 0} for lang in set(LANGS) | set(LESSON_LANGS)}
    lines.append("| Section | Lessons | RU ok | RU stale | RU missing | EN/RU line diff | UK ok | UK stale | UK missing |")
    lines.append("|---|---:|---:|---:|---:|---:|---:|---:|---:|")
    for key, sec in data.items():
        c = {lang: {s: sum(1 for r in sec["rows"] if r[lang] == s) for s in ("ok", "stale", "missing")} for lang in LESSON_LANGS}
        bad = sum(1 for r in sec["rows"] if r["ru"] != "missing" and r["ru_lines"])
        for lang in LESSON_LANGS:
            for s in ("ok", "stale", "missing"):
                tot[lang][s] += c[lang][s]
        for lang in LANGS:
            tot[lang]["quiz"] += sum(1 for r in sec["rows"] if r[lang + "_quiz"] == "+")
            tot[lang]["quiz_all"] += sum(1 for r in sec["rows"] if r[lang + "_quiz"] != "-")
            tot[lang]["tasks"] += sum(1 for r in sec["rows"] if r[lang + "_tasks"] == "+")
            tot[lang]["tasks_all"] += sum(1 for r in sec["rows"] if r[lang + "_tasks"] != "-")
        tot["ru"]["offline"] += bad
        lines.append(f"| {key} | {len(sec['rows'])} | {c['ru']['ok']} | {c['ru']['stale']} | {c['ru']['missing']} "
                     f"| {bad} | {c['uk']['ok']} | {c['uk']['stale']} | {c['uk']['missing']} |")
    n = sum(len(s["rows"]) for s in data.values())
    lines.append(f"| **total** | **{n}** | **{tot['ru']['ok']}** | **{tot['ru']['stale']}** | **{tot['ru']['missing']}** "
                 f"| **{tot['ru']['offline']}** | **{tot['uk']['ok']}** | **{tot['uk']['stale']}** | **{tot['uk']['missing']}** |")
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

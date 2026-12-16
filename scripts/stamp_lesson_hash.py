#!/usr/bin/env python3
"""Mark the Russian and Ukrainian files of a lesson as current translations of its English original.

English is the original (the language rule, docs/I18N.md). For each lesson named:
  - the English file i18n/en/content/<path>.md loses any `source:` / `source_hash:` lines (the original carries none);
  - the Russian file content/<path>.md and the Ukrainian file i18n/uk/content/<path>.md get
    `source: i18n/en/content/<path>.md` and `source_hash: <hash of the English file>` as the last two front-matter
    lines (an existing pair is replaced in place).
Stamp a lesson only after its Russian and Ukrainian text have been brought in line with the English text: the hash
is the translator's statement that they are, and check_i18n then stops reporting the lesson as stale.
Run: python3 scripts/stamp_lesson_hash.py <lesson id or content/<path>.md> ...   (--all for every lesson)
"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import i18n  # noqa: E402

TRANSLATIONS = [code for code in i18n.BY_CODE if code != "en"]   # ru (content/) and uk


def lessons() -> list[Path]:
    return sorted(p for p in (ROOT / "content").rglob("*.md")
                  if "notes" not in p.parts and p.name not in ("README.md", "article-template.md"))


def set_lines(text: str, pairs: list[tuple[str, str]] | None) -> str:
    """Drop the source/source_hash lines of the front matter, then add `pairs` as its last lines."""
    lines = text.split("\n")
    if not lines or lines[0] != "---" or "---" not in lines[1:]:
        raise SystemExit("no front matter")
    end = lines.index("---", 1)
    fm = [ln for ln in lines[1:end] if not (ln.startswith("source:") or ln.startswith("source_hash:"))]
    fm += [f"{k}: {v}" for k, v in pairs or []]
    return "\n".join(["---"] + fm + lines[end:])


def stamp(src: Path) -> None:
    en = i18n.english_original(src)
    if en is None:
        print(f"{src.relative_to(ROOT)}: no English file, skipped")
        return
    raw = en.read_text(encoding="utf-8")
    new = set_lines(raw, None)
    if new != raw:
        en.write_text(new, encoding="utf-8")
    h = i18n.source_hash(new)
    pairs = [("source", en.relative_to(ROOT).as_posix()), ("source_hash", h)]
    for code in TRANSLATIONS:
        t = src if code == i18n.SOURCE else i18n.own_translated_path(src, code)
        if not t.is_file():
            print(f"{t.relative_to(ROOT)}: missing, skipped")
            continue
        old = t.read_text(encoding="utf-8")
        out = set_lines(old, pairs)
        if out != old:
            t.write_text(out, encoding="utf-8")
    print(f"{src.relative_to(ROOT)}: {h}")


def main(argv: list[str]) -> int:
    if not argv:
        print(__doc__)
        return 2
    by_id = {p.stem: p for p in lessons()}
    todo = lessons() if argv == ["--all"] else [by_id.get(a) or (ROOT / a) for a in argv]
    for src in todo:
        if not src.is_file():
            raise SystemExit(f"no lesson {src}")
        stamp(src.resolve())
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

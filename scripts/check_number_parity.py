#!/usr/bin/env python3
"""Numbers in a Russian lesson line and in its English translation must match.

For every lesson whose Russian translation is current (its front matter source_hash equals the hash of the English
original, docs/I18N.md), each Russian body line is paired with the English body line at the same offset after the
front matter (the front matters differ: Russian carries source: and source_hash:) and the multisets of numbers are
compared. Used to check hand-written bilingual inserts (week-1 safety fixes).
Run: python3 scripts/check_number_parity.py [--since <commit>]   (only lines changed since that commit)
Exit 1 if any changed line differs.
"""
import argparse
import re
import subprocess
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import i18n  # noqa: E402

NUM = re.compile(r"(?<![\w.])\d+(?:[.,]\d+)?")
SKIP = re.compile(r"^\s*(```|\||source_hash:|source:|translated_from:|- \[|\{\{diagram)")


def numbers(line):
    s = re.sub(r"`[^`]*`", "", line)                       # code spans hold names, not prose numbers
    s = re.sub(r"\]\([^)]*\)|https?://\S+", "", s)          # links
    return Counter(n.replace(",", ".") for n in NUM.findall(s))


def changed_ru_lines(path, since):
    if not since:
        return None
    out = subprocess.run(["git", "diff", "-U0", since, "--", str(path)], cwd=ROOT, capture_output=True, text=True).stdout
    lines = set()
    for m in re.finditer(r"^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@", out, re.M):
        start, n = int(m.group(1)), int(m.group(2) or 1)
        lines.update(range(start, start + n))
    return lines


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--since")
    a = ap.parse_args()
    bad = 0
    for ru in sorted((ROOT / "content").glob("*/*.md")):
        en = ROOT / "i18n/en/content" / ru.relative_to(ROOT / "content")
        if not en.exists():
            continue
        rt, et = ru.read_text(), en.read_text()
        if i18n.lesson_state(ru, ru) != "ok":
            continue
        rl, el = rt.split("\n"), et.split("\n")
        want = changed_ru_lines(ru, a.since)

        def body(ls):
            return ls.index("---", 1) + 1 if ls and ls[0] == "---" and "---" in ls[1:] else 0   # front matter differs by design
        rb, eb = body(rl), body(el)
        for i, line in enumerate(rl):
            if i < rb:
                continue
            if want is not None and (i + 1) not in want:
                continue
            j = i - rb + eb
            if j >= len(el) or SKIP.match(line):
                continue
            nr, ne = numbers(line), numbers(el[j])
            if nr != ne:
                bad += 1
                only_ru = sorted((nr - ne).elements()); only_en = sorted((ne - nr).elements())
                print(f"::error::{ru.relative_to(ROOT)}:{i + 1}: RU only {only_ru}, EN only {only_en}")
    print(f"number parity: {bad} line(s) differ")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())

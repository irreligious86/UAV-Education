#!/usr/bin/env python3
"""Numbers in a Russian lesson line and in its English translation must match.

For every lesson whose English translation is current (front matter source_hash equals the Russian hash), each
Russian line i is paired with English line i + 2 (the English front matter is two lines longer) and the
multisets of numbers are compared. Used to check hand-written bilingual inserts (week-1 safety fixes).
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
SKIP = re.compile(r"^\s*(```|\||source_hash:|translated_from:|- \[|\{\{diagram)")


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
        m = re.search(r"^source_hash: (\w+)$", et, re.M)
        if not m or m.group(1) != i18n.source_hash(rt):
            continue
        rl, el = rt.split("\n"), et.split("\n")
        want = changed_ru_lines(ru, a.since)
        body = rl.index("---", 1) + 1 if rl and rl[0] == "---" and "---" in rl[1:] else 0   # front matter differs by design
        for i, line in enumerate(rl):
            if i < body:
                continue
            if want is not None and (i + 1) not in want:
                continue
            if i + 2 >= len(el) or SKIP.match(line):
                continue
            nr, ne = numbers(line), numbers(el[i + 2])
            if nr != ne:
                bad += 1
                only_ru = sorted((nr - ne).elements()); only_en = sorted((ne - nr).elements())
                print(f"::error::{ru.relative_to(ROOT)}:{i + 1}: RU only {only_ru}, EN only {only_en}")
    print(f"number parity: {bad} line(s) differ")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())

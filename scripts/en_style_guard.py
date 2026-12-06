#!/usr/bin/env python3
"""Guard for English style passes (plan slots 53–54): wording may change, facts may not.

Compares each English lesson in the working tree with the same file at a base commit (default HEAD) and fails when a
style edit touched anything factual. Per changed line, these must be identical as multisets:
  - numbers (digits with decimals), inline code spans, URLs, bold spans' code and numbers are covered by the above;
  - parameter-like tokens (snake_case, UPPER_CASE words of 3+ characters, CamelCase product names are not checked);
and the file must keep its line count (English line i stays paired with Russian line i - 2), its front matter and
every fenced code block unchanged.

  python3 scripts/en_style_guard.py [--base <commit>] [paths...]   (default: every changed i18n/en/content file)
Exit 1 on any violation; prints a style summary (lines changed, dashes before and after).
"""
import argparse
import re
import subprocess
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
NUM = re.compile(r"(?<![\w.])\d+(?:[.,]\d+)?")
CODE = re.compile(r"`[^`]*`")
URL = re.compile(r"https?://[^\s)>\]]+")
TOKEN = re.compile(r"\b(?:[a-z0-9]+_[a-z0-9_]+|[A-Z][A-Z0-9_]{2,})\b")


def facts(line):
    plain = CODE.sub(" ", line)
    return (Counter(NUM.findall(plain)), Counter(CODE.findall(line)), Counter(URL.findall(line)), Counter(TOKEN.findall(plain)))


def frontmatter_end(lines):
    if lines and lines[0].strip() == "---":
        for i in range(1, len(lines)):
            if lines[i].strip() == "---":
                return i
    return -1


def check_file(path, base):
    rel = path.relative_to(ROOT).as_posix()
    try:
        old = subprocess.run(["git", "show", f"{base}:{rel}"], cwd=ROOT, capture_output=True, text=True, check=True).stdout
    except subprocess.CalledProcessError:
        return [f"{rel}: not in {base}"], 0, (0, 0)
    a, b = old.split("\n"), path.read_text(encoding="utf-8").split("\n")
    errs, changed = [], 0
    if len(a) != len(b):
        return [f"{rel}: line count {len(a)} -> {len(b)} (lines must stay paired with the Russian source)"], 0, (0, 0)
    fm = frontmatter_end(a)
    fence = False
    for i, (x, y) in enumerate(zip(a, b), start=1):
        in_code = fence or x.lstrip().startswith("```")
        if x.lstrip().startswith("```"):
            fence = not fence
        if x == y:
            continue
        changed += 1
        if i - 1 <= fm:
            errs.append(f"{rel}:{i}: front matter changed")
            continue
        if in_code:
            errs.append(f"{rel}:{i}: code block changed")
            continue
        names = ("numbers", "code spans", "URLs", "parameter names")
        for name, fx, fy in zip(names, facts(x), facts(y)):
            if fx != fy:
                lost, added = fx - fy, fy - fx
                errs.append(f"{rel}:{i}: {name} differ (removed {dict(lost)}, added {dict(added)})")
    return errs, changed, (old.count(" — "), b and "\n".join(b).count(" — "))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="HEAD")
    ap.add_argument("paths", nargs="*")
    a = ap.parse_args()
    if a.paths:
        paths = [Path(p).resolve() for p in a.paths]
    else:
        out = subprocess.run(["git", "diff", "--name-only", a.base, "--", "i18n/en/content"], cwd=ROOT,
                             capture_output=True, text=True, check=True).stdout.split()
        paths = [ROOT / p for p in out if p.endswith(".md")]
    total_err, total_changed, d0, d1 = [], 0, 0, 0
    for p in paths:
        errs, changed, (x, y) = check_file(p, a.base)
        total_err += errs; total_changed += changed; d0 += x; d1 += y
        print(f"{p.relative_to(ROOT).as_posix()}: {changed} lines changed, spaced dashes {x} -> {y}" + (f", {len(errs)} problems" if errs else ""))
    for e in total_err:
        print("  " + e)
    print(f"style guard: {len(paths)} files, {total_changed} lines changed, dashes {d0} -> {d1}, {len(total_err)} problems")
    sys.exit(1 if total_err else 0)


if __name__ == "__main__":
    main()

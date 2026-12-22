#!/usr/bin/env python3
"""Validate docs/audit/REGISTER.md and print the audit summary (plan, archive/plans-2026-12/DEV-PLAN-4W.md slot 3).

Checks: unique ids, known severity and status values, module is a lesson id or a known area, a fixed
row names a commit, a planned row names a slot, a decision row names D1-D5. Prints open findings by
severity and audit coverage of the lessons. Exit 1 on any malformed row.
  python3 scripts/audit_status.py           # summary
  python3 scripts/audit_status.py --open    # also list every open, planned and decision row
"""
from __future__ import annotations

import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REG = ROOT / "docs" / "audit" / "REGISTER.md"
SEVERITY = ("critical", "high", "medium", "low")
STATUS = ("open", "planned", "fixed", "rejected", "outdated", "decision", "accepted")
AREAS = {"site", "repo", "ci", "docs", "platform"}


def lesson_ids() -> set[str]:
    ids = set()
    for f in (ROOT / "content").rglob("*.md"):
        if f.parent.name == "notes" or f.name in ("README.md", "article-template.md"):
            continue
        m = re.search(r"^id:\s*(\S+)", f.read_text(encoding="utf-8"), re.M)
        if m:
            ids.add(m.group(1))
    return ids


def table(text: str, heading: str) -> list[list[str]]:
    part = text.split(f"## {heading}", 1)
    if len(part) < 2:
        return []
    rows = []
    for line in part[1].split("\n## ", 1)[0].splitlines():
        if line.startswith("|") and not re.match(r"^\|[-| ]+\|$", line):
            rows.append([c.strip() for c in line.strip().strip("|").split("|")])
    return rows[1:]   # drop the header row


def main() -> int:
    text = REG.read_text(encoding="utf-8")
    lessons = lesson_ids()
    errors, seen = [], set()
    findings = table(text, "Findings")
    for r in findings:
        if len(r) != 9:
            errors.append(f"row {r[:1]}: {len(r)} columns, expected 9")
            continue
        fid, module, _frag, _typ, sev, _src, _verdict, _fix, status = r
        if fid in seen:
            errors.append(f"{fid}: duplicate id")
        seen.add(fid)
        if module not in lessons and module not in AREAS:
            errors.append(f"{fid}: unknown module '{module}'")
        if sev not in SEVERITY:
            errors.append(f"{fid}: severity '{sev}' not in {SEVERITY}")
        word = status.split()[0] if status else ""
        if word not in STATUS:
            errors.append(f"{fid}: status '{status}' not in {STATUS}")
        if word == "fixed" and not re.search(r"\b[0-9a-f]{7,}\b", status):
            errors.append(f"{fid}: fixed without a commit")
        if word == "planned" and not re.search(r"slots? \d+|queue P\d", status):
            errors.append(f"{fid}: planned without a slot")
        if word == "decision" and not re.search(r"\bD[1-5]\b", status):
            errors.append(f"{fid}: decision without D1-D5")
        if word == "accepted" and "(" not in status:
            errors.append(f"{fid}: accepted without a reason in parentheses")
    log = table(text, "Audit log")
    audited = {r[0] for r in log if r and r[0] in lessons and not (len(r) > 2 and r[2].startswith("lab safety only"))}
    safety = {r[0] for r in log if r and r[0] in lessons and len(r) > 2 and "lab safety" in r[2]}
    for r in log:
        if r and r[0] not in lessons:
            errors.append(f"audit log: unknown lesson '{r[0]}'")

    for e in errors:
        print(f"::error::{e}")
    by_status = Counter(r[8].split()[0] for r in findings if len(r) == 9 and r[8])
    active = [r for r in findings if len(r) == 9 and r[8].split()[0] in ("open", "planned", "decision")]
    by_sev = Counter(r[4] for r in active)
    print(f"audit register: {len(findings)} findings, {len(errors)} errors")
    print("  status:   " + ", ".join(f"{s} {by_status[s]}" for s in STATUS if by_status[s]))
    print("  to do:    " + ", ".join(f"{s} {by_sev[s]}" for s in SEVERITY) + " (open + planned + decision)")
    print(f"  coverage: {len(audited)}/{len(lessons)} lessons audited against all criteria; "
          f"{len(safety)}/{len(lessons)} lab sections safety-reviewed")
    if "--open" in sys.argv:
        for r in sorted(active, key=lambda r: SEVERITY.index(r[4]) if r[4] in SEVERITY else 9):
            print(f"  {r[0]} [{r[4]}] {r[1]}: {r[2][:70]} -> {r[8]}")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())

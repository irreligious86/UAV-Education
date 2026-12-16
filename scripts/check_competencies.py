#!/usr/bin/env python3
"""Check data/competencies.json (docs/COMPETENCIES.md, plan slot 51) against data/curriculum.json and
data/qualifications.json: unique skill ids, known domains (each used), known modules, every module of the course in at
least one skill, labs taken from the skill's own modules (at least one), gates that are gates of the qualification, and every
qualification gate in at least one skill, and every module of a skill gradable as studied (a quiz or a task bank,
otherwise the skill can never reach ЗНАЕТ: assets/grading.js).
Exit code 1 on any error."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def check(comp, cur, qual, gradable=None):
    errs = []
    mods = {m["id"] for t in cur["tracks"] + cur["electives"] for m in t["modules"]}
    gates = {(g["capstone"], g["criterion"]) for d in qual["directions"] for g in d["gates"]}
    domains = [d.get("id") for d in comp.get("domains", [])]
    if len(set(domains)) != len(domains):
        errs.append("domain listed twice")
    seen, covered, used = set(), set(), set()
    for s in comp.get("skills", []):
        sid = s.get("id")
        if not sid or sid in seen:
            errs.append("skill id missing or repeated: %r" % sid)
        seen.add(sid)
        if s.get("domain") not in domains:
            errs.append("%s: unknown domain %r" % (sid, s.get("domain")))
        used.add(s.get("domain"))
        for k in ("title", "can"):
            if not (isinstance(s.get(k), str) and s[k].strip()):
                errs.append("%s: %s is empty" % (sid, k))
        ms = s.get("modules", [])
        if not ms:
            errs.append("%s: no modules" % sid)
        for m in ms:
            if m not in mods:
                errs.append("%s: unknown module %s" % (sid, m))
            elif gradable is not None and m not in gradable:
                errs.append("%s: module %s has no quiz and no task bank, so it can never count as studied" % (sid, m))
        covered.update(ms)
        labs = s.get("labs", [])
        if not labs:
            errs.append("%s: no lab (a skill needs practice)" % sid)
        for m in labs:
            if m not in ms:
                errs.append("%s: lab %s is not one of the skill's modules" % (sid, m))
        for g in s.get("gates", []):
            if (g.get("capstone"), g.get("criterion")) not in gates:
                errs.append("%s: %s:%s is not a qualification gate (data/qualifications.json)" % (sid, g.get("capstone"), g.get("criterion")))
    mapped = {(g.get("capstone"), g.get("criterion")) for s in comp.get("skills", []) for g in s.get("gates", [])}
    for c, i in sorted(gates - mapped):
        errs.append("qualification gate %s:%s confirms no skill" % (c, i))
    for d in domains:
        if d not in used:
            errs.append("domain %s has no skill" % d)
    for m in sorted(mods - covered):
        errs.append("module %s belongs to no skill" % m)
    return errs


def main():
    load = lambda n: json.loads((ROOT / "data" / n).read_text(encoding="utf-8"))
    comp = load("competencies.json")
    content = ROOT / "content"
    gradable = {p.stem for d in ("quiz", "tasks") for p in (content / d).glob("*.json")}
    errs = check(comp, load("curriculum.json"), load("qualifications.json"), gradable)
    for e in errs:
        print("competencies: " + e)
    if errs:
        sys.exit(1)
    print("competencies: %d skills in %d domains, %d modules, %d labs, %d gates OK"
          % (len(comp["skills"]), len(comp["domains"]), sum(len(s["modules"]) for s in comp["skills"]),
             sum(len(s["labs"]) for s in comp["skills"]), sum(len(s["gates"]) for s in comp["skills"])))


if __name__ == "__main__":
    main()

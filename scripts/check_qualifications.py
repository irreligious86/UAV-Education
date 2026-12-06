#!/usr/bin/env python3
"""Check data/qualifications.json against data/curriculum.json (docs/QUALIFICATION.md, plan slot 50).

Every direction is a firmware path or `engineer`, and every path and `engineer` has a qualification; required and
one-of capstones exist, belong to the direction's path (or the engineer track) and have a rubric; every gate names an
existing criterion of a capstone the direction uses; every one-of capstone has at least one gate; levels are 0, 1, 2.
Exit code 1 on any error."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def check(q, cur):
    errs = []
    caps = {t["capstone"]["id"]: t["capstone"] for t in cur["tracks"] + cur["electives"] if t.get("capstone")}
    paths = {p["id"]: p for p in cur["paths"]}
    want = set(paths) | {"engineer"}
    got = [d.get("id") for d in q.get("directions", [])]
    if sorted(got) != sorted(want):
        errs.append("directions %s, expected one each of %s" % (sorted(got), sorted(want)))
    if [l.get("score") for l in q.get("levels", [])] != [0, 1, 2]:
        errs.append("levels must be scores 0, 1, 2 in order")
    if not 50 <= q.get("passPct", 0) <= 100:
        errs.append("passPct must be 50-100")
    if {m.get("id") for m in q.get("modes", [])} != {"self", "peer", "instructor"}:
        errs.append("modes must be self, peer, instructor")
    if not q.get("package"):
        errs.append("package rules missing")
    for d in q.get("directions", []):
        did = d.get("id")
        allowed = set(paths[did]["capstones"]) if did in paths else {"cap-own-logic"}
        used = list(d.get("required", [])) + list(d.get("oneOf", []))
        if not d.get("required"):
            errs.append("%s: no required capstone" % did)
        if len(d.get("oneOf", [])) == 1:
            errs.append("%s: oneOf with a single capstone should be required" % did)
        if len(set(used)) != len(used):
            errs.append("%s: a capstone listed twice" % did)
        for c in used:
            if c not in caps:
                errs.append("%s: unknown capstone %s" % (did, c))
            elif c not in allowed:
                errs.append("%s: capstone %s is not in this direction" % (did, c))
            elif not caps[c].get("rubric"):
                errs.append("%s: capstone %s has no rubric" % (did, c))
        gated = set()
        for g in d.get("gates", []):
            c, i = g.get("capstone"), g.get("criterion")
            if c not in used:
                errs.append("%s: gate on %s, which the direction does not use" % (did, c))
            elif c in caps and not (isinstance(i, int) and 0 <= i < len(caps[c].get("criteria", []))):
                errs.append("%s: gate %s criterion %r does not exist" % (did, c, i))
            if "variant" in g and not (isinstance(g["variant"], str) and g["variant"].strip()):
                errs.append("%s: gate %s has an empty variant" % (did, c))
            gated.add(c)
        for c in used:
            if c not in gated:
                errs.append("%s: capstone %s has no gate (every capstone needs at least one safety gate)" % (did, c))
        if not 2 <= len(d.get("defense", [])) <= 5:
            errs.append("%s: 2-5 defense questions expected" % did)
    return errs


def main():
    q = json.loads((ROOT / "data" / "qualifications.json").read_text(encoding="utf-8"))
    cur = json.loads((ROOT / "data" / "curriculum.json").read_text(encoding="utf-8"))
    errs = check(q, cur)
    for e in errs:
        print("qualifications: " + e)
    if errs:
        sys.exit(1)
    print("qualifications: %d directions, %d gates, %d defense questions OK"
          % (len(q["directions"]), sum(len(d["gates"]) for d in q["directions"]),
             sum(len(d["defense"]) for d in q["directions"])))


if __name__ == "__main__":
    main()

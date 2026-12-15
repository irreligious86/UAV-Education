"""scripts/check_competencies.py: the competence map (docs/COMPETENCIES.md, plan slot 51)."""
import copy
import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("check_competencies", ROOT / "scripts/check_competencies.py")
cc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cc)
load = lambda n: json.loads((ROOT / "data" / n).read_text(encoding="utf-8"))
CUR, QUAL, COMP = load("curriculum.json"), load("qualifications.json"), load("competencies.json")


def errors_after(change):
    c = copy.deepcopy(COMP)
    change(c)
    return cc.check(c, CUR, QUAL)


def skill(c, sid):
    return next(s for s in c["skills"] if s["id"] == sid)


def test_real_map_passes():
    assert cc.check(COMP, CUR, QUAL) == []


def test_every_module_needs_a_skill():
    def drop(c):
        skill(c, "rc-link")["modules"].remove("rf-antennas")
    assert any("rf-antennas belongs to no skill" in e for e in errors_after(drop))


def test_lab_must_be_a_module_of_the_skill():
    assert any("is not one of the skill's modules" in e for e in errors_after(lambda c: skill(c, "power")["labs"].append("bf-pid")))
    assert any("no lab" in e for e in errors_after(lambda c: skill(c, "power").update(labs=[])))


def test_gates_match_the_qualification_both_ways():
    assert any("is not a qualification gate" in e for e in
               errors_after(lambda c: skill(c, "power")["gates"].append({"capstone": "cap-first-quad", "criterion": 3})))
    assert any("confirms no skill" in e for e in errors_after(lambda c: skill(c, "vision-guidance").update(gates=[])))


def test_ids_domains_and_text():
    assert any("repeated" in e for e in errors_after(lambda c: c["skills"].append(copy.deepcopy(c["skills"][0]))))
    assert any("unknown domain" in e for e in errors_after(lambda c: c["skills"][0].update(domain="nope")))
    assert any("can is empty" in e for e in errors_after(lambda c: c["skills"][0].update(can=" ")))
    assert any("unknown module" in e for e in errors_after(lambda c: c["skills"][0]["modules"].append("nope")))


def test_module_without_quiz_or_tasks_cannot_join_a_skill():
    # assets/grading.js counts a module as studied only by its quiz or its task bank, so a module with neither
    # would keep its skill below ЗНАЕТ forever (found on px4-logs, 15 Dec 2026)
    gradable = {p.stem for d in ("quiz", "tasks") for p in (ROOT / "content" / d).glob("*.json")}
    assert cc.check(COMP, CUR, QUAL, gradable) == []
    errs = cc.check(COMP, CUR, QUAL, gradable - {"px4-logs"})
    assert any("px4-logs has no quiz and no task bank" in e for e in errs)

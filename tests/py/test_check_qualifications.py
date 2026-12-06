"""scripts/check_qualifications.py: practical qualification data (docs/QUALIFICATION.md, plan slot 50)."""
import copy
import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("check_qualifications", ROOT / "scripts/check_qualifications.py")
cq = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cq)
CUR = json.loads((ROOT / "data/curriculum.json").read_text(encoding="utf-8"))
Q = json.loads((ROOT / "data/qualifications.json").read_text(encoding="utf-8"))


def errors_after(change):
    q = copy.deepcopy(Q)
    change(q)
    return cq.check(q, CUR)


def direction(q, did):
    return next(d for d in q["directions"] if d["id"] == did)


def test_real_data_passes():
    assert cq.check(Q, CUR) == []


def test_every_path_and_engineer_covered():
    assert errors_after(lambda q: q["directions"].pop())


def test_unknown_or_foreign_capstone():
    assert any("unknown capstone" in e for e in errors_after(lambda q: direction(q, "px4")["required"].append("cap-nope")))
    assert any("not in this direction" in e for e in
               errors_after(lambda q: direction(q, "px4")["required"].append("cap-first-quad")))


def test_gate_must_name_an_existing_criterion():
    def bad(q):
        direction(q, "inav")["gates"][0]["criterion"] = 99
    assert any("does not exist" in e for e in errors_after(bad))


def test_every_capstone_needs_a_gate():
    def drop(q):
        d = direction(q, "ardupilot")
        d["gates"] = [g for g in d["gates"] if g["capstone"] != "cap-perception"]
    assert any("cap-perception has no gate" in e for e in errors_after(drop))


def test_levels_and_modes_fixed():
    assert errors_after(lambda q: q["levels"].pop())
    assert errors_after(lambda q: q["modes"].pop())

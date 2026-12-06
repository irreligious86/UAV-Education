"""scripts/make_exam_bank.py: final-exam banks per direction (docs/FINAL-EXAMS.md, plan slot 49)."""
import importlib.util
import json
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("make_exam_bank", ROOT / "scripts/make_exam_bank.py")
meb = importlib.util.module_from_spec(spec)
spec.loader.exec_module(meb)
CUR = json.loads((ROOT / "data/curriculum.json").read_text(encoding="utf-8"))
DIRECTIONS = [p["id"] for p in CUR["paths"]] + ["engineer"]


def item(i, apply=False):
    q = {"q": "Question %d?" % i, "options": ["a", "b", "c", "d"], "answer": i % 4, "explain": "e%d" % i}
    if apply:
        q.update(kind="apply", fragment="set x = %d" % i)
    return q


@pytest.mark.parametrize("direction", DIRECTIONS)
@pytest.mark.parametrize("lang", ["ru", "en", "uk"])
def test_real_banks_meet_the_rules(direction, lang):
    bank, st = meb.build(CUR, meb.load_banks(lang), direction, lang, seed=1)
    qs = bank["questions"]
    assert len(qs) >= 2 * bank["questions_per_attempt"], "bank must be at least twice an attempt"
    assert bank["pass_pct"] == 80 and bank["attempts_allowed"] == 2 and bank["show_review"] is True
    assert bank["time_limit_min"] == 2 * bank["questions_per_attempt"]
    assert sum(1 for q in qs if q.get("fragment")) == st["apply"] > 0
    for i, q in enumerate(qs):
        meb.check_item(q, str(i))
        assert set(q) <= {"q", "options", "answer", "explain", "fragment"}
    assert len({q["q"] for q in qs}) == len(qs)


def test_cap_and_every_apply_item_kept():
    cur = {"paths": [{"id": "p", "title": "P", "stages": [{"modules": ["m1", "m2", "m3"]}]}], "tracks": []}
    banks = {"m1": [item(i) for i in range(10)], "m2": [item(10 + i) for i in range(10)],
             "m3": [item(20 + i, apply=True) for i in range(25)] + [item(50)]}
    bank, st = meb.build(cur, banks, "p", seed=3)
    assert st["per_attempt"] == 30 and st["cap"] == 20
    assert st["apply"] == 25 and sum(1 for q in bank["questions"] if q.get("fragment")) == 25
    assert st["public"] == 10 + 10 + 25                                 # small banks taken whole
    assert bank["questions_per_attempt"] == 30


def test_private_items_added_and_checked():
    cur = {"paths": [{"id": "p", "title": "P", "stages": [{"modules": ["m1"]}]}], "tracks": []}
    bank, st = meb.build(cur, {"m1": [item(i) for i in range(4)]}, "p", private=[item(99, apply=True)])
    assert st["private"] == 1 and bank["questions"][-1]["fragment"] == "set x = 99"
    assert "kind" not in bank["questions"][-1]
    assert bank["questions_per_attempt"] == 5                           # never more than the bank holds
    for bad in [{"q": "x?", "options": ["a", "b"], "answer": 0},           # q too short
                {"q": "ok?", "options": ["a"], "answer": 0},
                {"q": "ok?", "options": ["a", "b"], "answer": 2},
                {"q": "ok?", "options": ["a", "b"], "answer": True},
                {"q": "ok?", "options": ["a", "b"], "answer": 0, "fragment": "x" * 1501}]:
        with pytest.raises(ValueError):
            meb.build(cur, {"m1": [item(0)]}, "p", private=[bad])


def test_refuses_to_write_inside_the_repository(tmp_path):
    with pytest.raises(SystemExit, match="refusing"):
        meb.main(["--direction", "px4", "--out", str(ROOT / "bank.json")])
    assert not (ROOT / "bank.json").exists()
    out = tmp_path / "bank.json"
    meb.main(["--direction", "px4", "--out", str(out), "--seed", "2"])
    assert json.loads(out.read_text(encoding="utf-8"))["title"].startswith("PX4")


def test_unknown_direction():
    with pytest.raises(SystemExit, match="unknown direction"):
        meb.build(CUR, {}, "nope")

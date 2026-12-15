"""examples/capstone: the templates and their checker (docs/END-TO-END-PROJECT.md, plan slot 59)."""
import csv
import importlib.util
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CAP = ROOT / "examples/capstone"
spec = importlib.util.spec_from_file_location("check_package", CAP / "check_package.py")
cp = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cp)

FILES = ["README.md", "requirements.csv", "tests.csv", "bom.csv", "power-budget.csv", "wiring.csv",
         "fault-log.csv", "test-protocol.md", "technical-report.md", "check_package.py"]


def copy(tmp_path):
    dst = tmp_path / "project"
    shutil.copytree(CAP, dst)
    return dst


def test_every_template_is_there():
    for f in FILES:
        assert (CAP / f).is_file(), f


def test_the_templates_pass_their_own_checker():
    assert cp.check(CAP) == []


def test_a_requirement_without_a_test_is_a_hole(tmp_path):
    d = copy(tmp_path)
    p = d / "requirements.csv"
    p.write_text(p.read_text(encoding="utf-8").replace(",T-02\n", ",\n"), encoding="utf-8")
    errs = cp.check(d)
    assert any("no test" in e for e in errs)
    assert any("a test no requirement asks for" in e for e in errs)


def test_vague_and_unmeasurable_requirements(tmp_path):
    d = copy(tmp_path)
    p = d / "requirements.csv"
    rows = p.read_text(encoding="utf-8").splitlines()
    rows.append("R-OPS-09,Battery swap shall be fast,T,operator,T-02")
    p.write_text("\n".join(rows) + "\n", encoding="utf-8")
    errs = cp.check(d)
    assert any("vague word" in e for e in errs)
    assert any("no number" in e for e in errs)


def test_a_part_without_a_rejected_alternative(tmp_path):
    d = copy(tmp_path)
    p = d / "bom.csv"
    p.write_text(p.read_text(encoding="utf-8").replace('"2806.5 1300KV: 11 g lighter, 0.3 kg less thrust"', ""),
                 encoding="utf-8")
    assert any("no alternative named" in e for e in cp.check(d))


def test_a_converter_below_one_and_a_half_times_the_peak(tmp_path):
    d = copy(tmp_path)
    p = d / "power-budget.csv"
    p.write_text(p.read_text(encoding="utf-8").replace("buck 88 %,3.0", "buck 88 %,1.5"), encoding="utf-8")
    assert any("below 1.5 x peak" in e for e in cp.check(d))


def test_a_renamed_column_is_caught(tmp_path):
    d = copy(tmp_path)
    p = d / "wiring.csv"
    p.write_text(p.read_text(encoding="utf-8").replace("from,from_pin", "source,from_pin", 1), encoding="utf-8")
    assert any("columns are" in e for e in cp.check(d))


def test_a_missing_file(tmp_path):
    d = copy(tmp_path)
    (d / "technical-report.md").unlink()
    (d / "bom.csv").unlink()
    errs = cp.check(d)
    assert any(e.startswith("technical-report.md: missing") for e in errs)
    assert any(e.startswith("bom.csv: missing") for e in errs)


def test_the_requirement_columns_are_the_ones_trace_lab_reads():
    """eng-systems' trace_lab.py reads id,text,method,source,test — the templates must not drift from it."""
    lesson = (ROOT / "content/companion/eng-systems.md").read_text(encoding="utf-8")
    assert "id,text,method,source,test" in lesson
    assert "id,stage,result,date" in lesson
    head = (CAP / "requirements.csv").read_text(encoding="utf-8").splitlines()[0]
    assert head == "id,text,method,source,test"
    assert (CAP / "tests.csv").read_text(encoding="utf-8").splitlines()[0] == "id,stage,result,date"


def test_the_capstone_names_these_files():
    cur = json.loads((ROOT / "data/curriculum.json").read_text(encoding="utf-8"))
    cap = next(g["capstone"] for g in cur["electives"] if g["id"] == "endtoend")
    text = " ".join(cap["deliverables"] + cap["criteria"])
    assert "BOM" in text or "Спецификация" in text
    assert "матрица" in text.lower()
    assert len(cap["stages"]) == 16


def test_every_csv_row_has_the_same_width():
    for name in ("requirements.csv", "tests.csv", "bom.csv", "power-budget.csv", "wiring.csv", "fault-log.csv"):
        rows = list(csv.reader((CAP / name).read_text(encoding="utf-8").splitlines()))
        assert len({len(r) for r in rows}) == 1, name


def add_faults(d, *rows):
    p = d / "fault-log.csv"
    p.write_text(p.read_text(encoding="utf-8") + "".join(r + "\n" for r in rows), encoding="utf-8")
    return cp.check(d)


def test_the_fault_log_statuses_need_their_cells(tmp_path):
    """eng-docs, "Журнал отказов": the status is what the other cells prove, not what the author hopes."""
    d = copy(tmp_path)
    errs = add_faults(d, 'FL-04,2026-12-07,field,pilot,"OSD showed 0 % for 3 s",5,,new,,,cause-found',
                      'FL-05,2026-12-07,bench,T-06,"5 V rail at 4.80 V",7,"BEC too small",new,"VTX to 12 V",T-13,verified',
                      'FL-06,2026-12-07,bench,T-07,"lead warm",4,"contact",,,,fixed',
                      'FL-01,2026-12-08,bench,T-02,"repeat",11,,F-07,,,closed')
    assert "fault FL-04: status «cause-found» with no root cause" in errs
    assert "fault FL-05: verified by T-13, which is not in tests.csv" in errs
    assert any(e.startswith("fault FL-06: no FMEA row") for e in errs)
    assert "fault FL-06: status «fixed» with no action" in errs
    assert "fault FL-06: status «fixed» with no test that shows the fix works" in errs
    assert "fault FL-01: the id is used twice" in errs
    assert any(e.startswith("fault FL-01: severity «11»") for e in errs)
    assert any(e.startswith("fault FL-01: status «closed» is not one of") for e in errs)


def test_verified_needs_a_passed_test(tmp_path):
    d = copy(tmp_path)
    p = d / "tests.csv"
    p.write_text(p.read_text(encoding="utf-8") + "T-13,bench,,\n", encoding="utf-8")
    r = d / "requirements.csv"
    r.write_text(r.read_text(encoding="utf-8").replace(",T-07\n", ",T-07;T-13\n"), encoding="utf-8")
    errs = add_faults(d, 'FL-05,2026-12-07,bench,T-06,"5 V rail at 4.80 V",7,"BEC too small",new,"VTX to 12 V",T-13,verified')
    assert errs == ["fault FL-05: verified by T-13, whose result is «none», not pass"]


WORKED = CAP / "worked"


def test_the_worked_example_passes_the_checker():
    """examples/capstone/worked: the des-sizing vehicle through stages 1-7 (plan slot 60)."""
    for f in ("README.md", "requirements.csv", "tests.csv", "bom.csv", "power-budget.csv", "architecture.md",
              "sizing.md"):
        assert (WORKED / f).is_file(), f
    assert cp.stages_covered(WORKED) == 7
    assert cp.check(WORKED) == []


def test_a_partial_folder_still_needs_its_own_stages(tmp_path):
    d = tmp_path / "worked"
    shutil.copytree(WORKED, d)
    (d / "bom.csv").unlink()
    assert any(e.startswith("bom.csv: missing") for e in cp.check(d))
    (d / "README.md").unlink()                       # no "Stages covered" line: all sixteen stages are due
    errs = cp.check(d)
    assert any(e.startswith("wiring.csv: missing") for e in errs)
    assert any(e.startswith("technical-report.md: missing") for e in errs)


def test_the_worked_example_quotes_the_real_des_sizing_run():
    lesson = (ROOT / "content/design/des-sizing.md").read_text(encoding="utf-8")
    sizing = (WORKED / "sizing.md").read_text(encoding="utf-8")
    for line in ("=> m=4.29 kg, FM=0.567, hover 413 W, 6S3P (1.39 kg), endurance 28.8 min",
                 "hover current 19.4 A @22.2 V; T/W at 20.4 V: 2.05"):
        assert line in lesson and line in sizing, line
    mass = sum(float(r["qty"]) * float(r["unit_mass_g"])
               for r in csv.DictReader((WORKED / "bom.csv").read_text(encoding="utf-8").splitlines()))
    assert abs(mass - 4293) < 1                      # the bom is the sizing's mass budget


def _matrix_rows():
    """compliance-matrix.md: one table row per requirement, `| R-XXX-NN — text | method | tests | evidence |
    **verdict** | reason |`."""
    rows = {}
    for line in (WORKED / "compliance-matrix.md").read_text(encoding="utf-8").splitlines():
        if not line.startswith("| R-"):
            continue
        cells = [c.strip() for c in line.strip("|").split("|")]
        rid = cells[0].split()[0]
        assert rid not in rows, f"{rid} appears twice in the matrix"
        rows[rid] = {"tests": cells[2], "verdict": cells[4].strip("*")}
    return rows


def test_every_requirement_has_one_verdict_in_the_compliance_matrix():
    """Plan slot 61: the matrix covers every requirement, with its tests and one of the three verdicts of
    eng-method-101 §6; "met" only when every test the requirement names has passed."""
    reqs = list(csv.DictReader((WORKED / "requirements.csv").read_text(encoding="utf-8").splitlines()))
    tests = {t["id"]: t for t in csv.DictReader((WORKED / "tests.csv").read_text(encoding="utf-8").splitlines())}
    rows = _matrix_rows()
    assert set(rows) == {r["id"] for r in reqs}
    for r in reqs:
        row = rows[r["id"]]
        assert row["verdict"] in ("met", "not met", "not proven"), r["id"]
        tids = [t for t in r["test"].split(";") if t]
        for tid in tids:
            assert tid in row["tests"], f"{r['id']}: {tid} missing from the matrix row"
        if row["verdict"] == "met":
            assert all(tests[t]["result"] == "pass" for t in tids), f"{r['id']}: met with a test not passed"
    assert rows["R-MIS-01"]["verdict"] == "not proven"      # 25 min: no hover log, analysis straddles the limit
    summary = (WORKED / "compliance-matrix.md").read_text(encoding="utf-8")
    for verdict in ("met", "not met", "not proven"):
        n = sum(1 for v in rows.values() if v["verdict"] == verdict)
        assert f"| {verdict} | {n} |" in summary, verdict


def test_the_protocols_invent_no_measurement():
    """No hardware run behind the worked example: a protocol whose test has no result says "to be measured"
    and ends "not proven"; the measured tests stay empty in tests.csv."""
    tests = {t["id"]: t for t in csv.DictReader((WORKED / "tests.csv").read_text(encoding="utf-8").splitlines())}
    for name, ids in (("T-03.md", ["T-03"]), ("T-07-T-08.md", ["T-07", "T-08"]), ("T-10.md", ["T-10"])):
        text = (WORKED / "protocols" / name).read_text(encoding="utf-8")
        for tid in ids:
            assert f"| Test id | {tid} |" in text, (name, tid)
            assert tests[tid]["result"] == "" and tests[tid]["date"] == "", tid
        assert "to be measured" in text
        assert text.count("**Not proven — not run.**") == len(ids), name

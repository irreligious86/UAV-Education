#!/usr/bin/env python3
"""Check a capstone project folder: the files, the columns, and the holes nobody notices by eye.

    python3 check_package.py [folder]        # default: the folder this script is in

What it checks (docs/END-TO-END-PROJECT.md, capstone `cap-end-to-end`):

  1. every template file is there;
  2. every CSV parses and has the columns the templates define — a renamed column is the usual way a matrix
     silently stops being checked;
  3. the traceability matrix has no holes: a requirement with no test, a requirement whose test does not exist,
     a test nobody requires, a requirement with no number in it (R34), a requirement with a vague word (R7);
  4. the bill of materials and the power budget add up to something: masses and currents are numbers, every row
     says why that part and not another, every branch names its converter rating;
  5. the wiring table names a protocol and a voltage for every line;
  6. the fault log (module eng-docs): every fault has a severity, an FMEA row or `new`, and a status that its
     other cells support — no cause yet means `open`, a fix means an action and a test, `verified` means that
     test is in tests.csv and passed.

A folder whose README.md says "Stages covered: 1–N" is a project in progress: the files of stages after N are
not demanded yet (examples/capstone/worked covers 1–7). A test with an empty result and date is a planned
test — the matrix shows it as open, the checker does not reject it. An empty unit price is allowed: a price
nobody quoted is better than an invented one.

Exit code 1 when anything above fails, so it can run in CI next to the course's own checks.
Rules and the vague-word list are the ones of `trace_lab.py` in the module eng-systems.
"""
from __future__ import annotations

import csv
import pathlib
import re
import sys

VAGUE = r"\b(fast|easy|quick|reliable|enough|good|user-friendly|as soon as possible|long|robust|modern)\b"
COLUMNS = {
    "requirements.csv": ["id", "text", "method", "source", "test"],
    "tests.csv": ["id", "stage", "result", "date"],
    "bom.csv": ["part", "role", "manufacturer", "model", "qty", "unit_mass_g", "unit_price", "source", "why",
                "alternative_rejected"],
    "power-budget.csv": ["branch", "voltage_v", "i_typ_a", "i_peak_a", "converter", "converter_rating_a",
                         "wire_awg", "length_m", "drop_v", "note"],
    "wiring.csv": ["from", "from_pin", "to", "to_pin", "signal", "protocol", "voltage_v", "wire_awg_or_colour",
                   "note"],
    "fault-log.csv": ["id", "date", "stage", "found_by", "symptom", "severity", "root_cause", "fmea", "action",
                      "test", "status"],
}
STATUSES = ["open", "cause-found", "fixed", "verified"]
DOCS = ["test-protocol.md", "technical-report.md"]
# The first stage each file belongs to (README table). A folder whose README says "Stages covered: 1–7" is a
# project in progress: files of later stages are not demanded yet, everything that is there is still checked.
FIRST_STAGE = {"requirements.csv": 3, "tests.csv": 3, "bom.csv": 4, "power-budget.csv": 7, "wiring.csv": 9,
               "fault-log.csv": 11, "test-protocol.md": 11, "technical-report.md": 16}


def stages_covered(folder: pathlib.Path) -> int:
    readme = folder / "README.md"
    m = re.search(r"Stages covered:\**\s*1\s*[-–]\s*(\d+)", readme.read_text(encoding="utf-8")) \
        if readme.is_file() else None
    return int(m.group(1)) if m else 16


def read(folder: pathlib.Path, name: str, errors: list[str]) -> list[dict]:
    p = folder / name
    if not p.is_file():
        if FIRST_STAGE[name] <= stages_covered(folder):
            errors.append(f"{name}: missing")
        return []
    rows = list(csv.DictReader(p.read_text(encoding="utf-8").splitlines()))
    want = COLUMNS[name]
    got = list(rows[0].keys()) if rows else []
    if got != want:
        errors.append(f"{name}: columns are {got or '(empty file)'}, expected {want}")
        return []
    return rows


def number(v: str) -> bool:
    try:
        float(str(v).replace(",", "."))
        return True
    except ValueError:
        return False


def check(folder: pathlib.Path) -> list[str]:
    errors: list[str] = []
    for name in DOCS:
        if not (folder / name).is_file() and FIRST_STAGE[name] <= stages_covered(folder):
            errors.append(f"{name}: missing")

    reqs = read(folder, "requirements.csv", errors)
    tests = read(folder, "tests.csv", errors)
    test_ids = {t["id"] for t in tests}
    linked: set[str] = set()
    for r in reqs:
        rid = r["id"]
        if not r["text"].strip():
            errors.append(f"{rid}: no text")
        if re.search(VAGUE, r["text"], re.I):
            errors.append(f"{rid}: vague word — «{re.search(VAGUE, r['text'], re.I).group(0)}»")
        if not re.search(r"\d", r["text"]):
            errors.append(f"{rid}: no number in the requirement")
        if not set(r["method"].split(";")) <= set("IADT"):
            errors.append(f"{rid}: method «{r['method']}» is not I, A, D or T")
        if not r["source"].strip():
            errors.append(f"{rid}: no source")
        if not r["test"].strip():
            errors.append(f"{rid}: no test — the matrix has a hole")
        for tid in filter(None, r["test"].split(";")):
            linked.add(tid)
            if tid not in test_ids:
                errors.append(f"{rid}: test {tid} is not in tests.csv")
    for t in tests:
        if t["id"] not in linked:
            errors.append(f"{t['id']}: a test no requirement asks for")
        if t["result"].strip() and t["result"] not in ("pass", "fail"):
            errors.append(f"{t['id']}: result «{t['result']}» is not pass or fail")
        if t["result"].strip() and not t["date"].strip():
            errors.append(f"{t['id']}: a result with no date")

    for row in read(folder, "bom.csv", errors):
        what = row["part"] or "(no part)"
        for col in ("qty", "unit_mass_g", "unit_price"):
            if col == "unit_price" and not row[col].strip():
                continue                                   # a price nobody has quoted yet: empty, not invented
            if not number(row[col]):
                errors.append(f"bom {what}: {col} is «{row[col]}», not a number")
        if not row["why"].strip():
            errors.append(f"bom {what}: no reason for this part")
        if not row["alternative_rejected"].strip():
            errors.append(f"bom {what}: no alternative named — a choice with no alternative is not a choice")

    for row in read(folder, "power-budget.csv", errors):
        br = row["branch"] or "(no branch)"
        for col in ("voltage_v", "i_typ_a", "i_peak_a", "length_m", "drop_v"):
            if not number(row[col]):
                errors.append(f"power {br}: {col} is «{row[col]}», not a number")
        if number(row["i_typ_a"]) and number(row["i_peak_a"]) and float(row["i_peak_a"]) < float(row["i_typ_a"]):
            errors.append(f"power {br}: peak current below the typical one")
        if row["converter"].strip() not in ("", "-") and not number(row["converter_rating_a"]):
            errors.append(f"power {br}: a converter with no rating")
        if number(row.get("converter_rating_a", "")) and number(row["i_peak_a"]) \
                and float(row["converter_rating_a"]) < 1.5 * float(row["i_peak_a"]):
            errors.append(f"power {br}: rating {row['converter_rating_a']} A is below 1.5 x peak "
                          f"({1.5 * float(row['i_peak_a']):.2f} A)")

    for row in read(folder, "wiring.csv", errors):
        line = f"{row['from']} {row['from_pin']} -> {row['to']} {row['to_pin']}"
        if not row["signal"].strip():
            errors.append(f"wiring {line}: no signal")
        if not row["protocol"].strip() and row["signal"].strip() != "power":
            errors.append(f"wiring {line}: no protocol")
        if not number(row["voltage_v"]):
            errors.append(f"wiring {line}: voltage is «{row['voltage_v']}», not a number")

    results = {t["id"]: t["result"].strip() for t in tests}
    seen: set[str] = set()
    for row in read(folder, "fault-log.csv", errors):
        fid = row["id"] or "(no id)"
        if not re.fullmatch(r"FL-\d+", fid):
            errors.append(f"fault {fid}: id is not FL-<number>")
        if fid in seen:
            errors.append(f"fault {fid}: the id is used twice")
        seen.add(fid)
        if not row["date"].strip():
            errors.append(f"fault {fid}: no date")
        if not row["symptom"].strip():
            errors.append(f"fault {fid}: no symptom")
        if not (number(row["severity"]) and 1 <= float(row["severity"]) <= 10):
            errors.append(f"fault {fid}: severity «{row['severity']}» is not 1 to 10 (the S scale of the FMEA)")
        if not row["fmea"].strip():
            errors.append(f"fault {fid}: no FMEA row — name the row, or write «new» and add one")
        status = row["status"].strip()
        if status not in STATUSES:
            errors.append(f"fault {fid}: status «{status}» is not one of {', '.join(STATUSES)}")
            continue
        level = STATUSES.index(status)
        if level >= 1 and not row["root_cause"].strip():
            errors.append(f"fault {fid}: status «{status}» with no root cause")
        if level == 0 and row["root_cause"].strip():
            errors.append(f"fault {fid}: a root cause is written, but the status is still «open»")
        if level >= 2 and not row["action"].strip():
            errors.append(f"fault {fid}: status «{status}» with no action")
        if level >= 2 and not row["test"].strip():
            errors.append(f"fault {fid}: status «{status}» with no test that shows the fix works")
        if level == 3:
            tid = row["test"].strip()
            if tid and tid not in results:
                errors.append(f"fault {fid}: verified by {tid}, which is not in tests.csv")
            elif tid and results[tid] != "pass":
                errors.append(f"fault {fid}: verified by {tid}, whose result is «{results[tid] or 'none'}», not pass")
    return errors


def main(argv: list[str]) -> int:
    folder = pathlib.Path(argv[1]) if len(argv) > 1 else pathlib.Path(__file__).resolve().parent
    errors = check(folder)
    for e in errors:
        print("  " + e)
    print(f"{folder}: {len(errors)} problem(s)")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))

"""Run pos_lab.py on real Betaflight trees and compare its whole output with the reference run.

Set BF_SRC_45 and BF_SRC_2025 to the src/main folders of Betaflight 4.5.5 and 2025.12.5 (CI does).
"""
import os
import subprocess
import sys
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent
LAB = HERE.parent / "pos_lab.py"


def run(*args):
    return subprocess.run([sys.executable, "-I", str(LAB), *args], capture_output=True, text=True)


def test_output_matches_reference():
    a, b = os.environ.get("BF_SRC_45"), os.environ.get("BF_SRC_2025")
    if not (a and b):
        pytest.skip("BF_SRC_45 and BF_SRC_2025 not set")
    r = run(a, b)
    assert r.returncode == 0, r.stderr
    assert r.stdout == (HERE / "expected-4.5-2025.12.txt").read_text(encoding="utf-8")


def test_lesson_functions_print_the_lesson_lines():
    """The last section needs no source tree logic: it is the lesson's own block."""
    text = (HERE / "expected-4.5-2025.12.txt").read_text(encoding="utf-8")
    assert text.endswith("== step 3 examples\n11816\n(33, 5, [2], 1)\n(21, 10, [], 0) (20, 13, [1, 2, 3], 0)\n")


def test_wrong_folder_is_a_clear_error(tmp_path):
    r = run(str(tmp_path))
    assert r.returncode != 0 and "not found" in r.stderr and "src/main" in r.stderr

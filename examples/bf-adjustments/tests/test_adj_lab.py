"""Run adj_lab.py on real Betaflight trees and compare its whole output with the reference runs.

Set BF_SRC_45 and/or BF_SRC_2025 to a Betaflight src/main folder (4.5.x and 2025.12.x); CI checks out
4.5.5 and 2025.12.5. A tree that is not given is skipped.
"""
import os
import subprocess
import sys
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent
LAB = HERE.parent / "adj_lab.py"


@pytest.mark.parametrize("env, expected", [("BF_SRC_45", "expected-4.5.txt"),
                                           ("BF_SRC_2025", "expected-2025.12.txt")])
def test_output_matches_reference(env, expected):
    src = os.environ.get(env)
    if not src:
        pytest.skip(f"{env} not set")
    out = subprocess.run([sys.executable, "-I", str(LAB), src], capture_output=True, text=True, check=True).stdout
    assert out == (HERE / expected).read_text(encoding="utf-8")


def test_wrong_folder_is_a_clear_error(tmp_path):
    r = subprocess.run([sys.executable, "-I", str(LAB), str(tmp_path)], capture_output=True, text=True)
    assert r.returncode != 0 and "not found" in r.stderr and "src/main" in r.stderr

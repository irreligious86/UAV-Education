"""Run servo_lab.py on the real SPEEDYBEEF405V4 config and Betaflight 4.5 tree; compare the whole output.

Set BF_SRC_45 to a Betaflight 4.5.x src/main folder and BF_CONFIG to a checkout of betaflight/config
(branch 4.5-config); CI checks out 4.5.5 and config commit 7b1f01a2 of 4.5-config, the one the
reference output was taken on.
"""
import os
import subprocess
import sys
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent
LAB = HERE.parent / "servo_lab.py"


def run(*args):
    return subprocess.run([sys.executable, "-I", str(LAB), *args], capture_output=True, text=True)


def test_output_matches_reference():
    src, cfg = os.environ.get("BF_SRC_45"), os.environ.get("BF_CONFIG")
    if not (src and cfg):
        pytest.skip("BF_SRC_45 and BF_CONFIG not set")
    r = run(str(Path(cfg) / "configs/SPEEDYBEEF405V4/config.h"), src)
    assert r.returncode == 0, r.stderr
    assert r.stdout == (HERE / "expected-4.5-speedybeef405v4.txt").read_text(encoding="utf-8")


def test_other_mcu_is_refused(tmp_path):
    cfg = tmp_path / "config.h"
    cfg.write_text("#define FC_TARGET_MCU     STM32H743\n#define BOARD_NAME        X\n")
    src = tmp_path / "src/main/flight"
    src.mkdir(parents=True)
    (src / "servos.c").write_text("")
    r = run(str(cfg), str(tmp_path / "src/main"))
    assert r.returncode != 0 and "STM32H743" in r.stderr


def test_wrong_folder_is_a_clear_error(tmp_path):
    cfg = tmp_path / "config.h"
    cfg.write_text("")
    r = run(str(cfg), str(tmp_path))
    assert r.returncode != 0 and "not found" in r.stderr and "src/main" in r.stderr

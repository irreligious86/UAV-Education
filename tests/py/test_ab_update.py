"""The comp-field-updates lab scripts: saved output and the committed autoboot.txt of the Raspberry Pi example."""
import importlib.util
import subprocess
import sys
from pathlib import Path

LAB = Path(__file__).resolve().parents[2] / "examples" / "ab-update"


def test_ab_lab_output_matches_saved_file():
    out = subprocess.run([sys.executable, str(LAB / "ab_lab.py")], capture_output=True, text=True, check=True).stdout
    assert out == (LAB / "ab_lab_output.txt").read_text()


def test_commit_writes_the_documented_autoboot_txt():
    spec = importlib.util.spec_from_file_location("health_commit", LAB / "health_commit.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    assert mod.make_autoboot(3, 2) == "[all]\ntryboot_a_b=1\nboot_partition=3\n[tryboot]\nboot_partition=2\n"

"""The per-yolo lab script must print exactly the saved output the lesson quotes."""
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LAB = ROOT / "examples" / "yolo-intro"


def test_yolo_lab_output_matches_saved_file():
    out = subprocess.run([sys.executable, str(LAB / "yolo_lab.py")], capture_output=True, text=True, check=True).stdout
    assert out == (LAB / "yolo_lab_output.txt").read_text()

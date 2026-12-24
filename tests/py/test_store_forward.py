"""The comp-resilient-linux spool simulation must print exactly the saved output the lesson quotes."""
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LAB = ROOT / "examples" / "store-forward"


def test_spool_simulation_matches_saved_file():
    out = subprocess.run([sys.executable, str(LAB / "spool.py"), "simulate"], capture_output=True, text=True,
                         check=True).stdout
    assert out == (LAB / "spool_output.txt").read_text()

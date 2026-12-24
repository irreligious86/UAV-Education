#!/usr/bin/env python3
"""Run examples/sitl-setup/ap_setup_run.py against ArduCopter SITL (CI: .github/workflows/field-sitl.yml) and check
that it prints every line that the ap-setup-scratch lesson shows. The numbers of a flight differ from run to run,
so every number is replaced by #, and a message that the autopilot repeats counts once.

Usage: setup_scratch_sitl.py <the folder where SITL runs>    Exit 1 if a step fails or a line is missing.
"""
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "examples/sitl-setup/ap_setup_run.py"
LESSON = ROOT / "i18n/en/content/ardupilot/ap-setup-scratch.md"


def cells(line):
    """The parts of a line that wide gaps separate, with the numbers replaced."""
    line = line.replace("RTL_ALT_M = 15 m", "RTL_ALT = 1500 cm")      # the 4.7 name of the same parameter
    line = re.sub(r"('[^']*')(, \1)+", r"\1", line)
    return [re.sub(r"-?\d+(\.\d+)?", "#", cell) for cell in re.split(r"\s{4,}", line.strip())]


def run(*args):
    print("$ ap_setup_run.py", *args, flush=True)
    p = subprocess.Popen([sys.executable, str(SCRIPT), *args], stdout=subprocess.PIPE, text=True)
    lines = []
    for line in p.stdout:
        print(line, end="", flush=True)
        lines.append(line)
    if p.wait():
        sys.exit(f"FAIL the script exited with {p.returncode}")
    return lines


printed = run()
newest = max((Path(sys.argv[1]) / "logs").glob("*.BIN"))
printed += run("--log", str(newest))

blocks = re.findall(r"^```text\n(.*?)^```$", LESSON.read_text(encoding="utf-8"), re.M | re.S)
have = {cell for line in printed for cell in cells(line)}
missing = [line for block in blocks for line in block.splitlines() if not have.issuperset(cells(line))]
print(f"\n{sum(len(b.splitlines()) for b in blocks)} lines in the lesson, {len(missing)} not printed by the script")
for line in missing:
    print("MISSING " + line)
sys.exit(1 if missing else 0)

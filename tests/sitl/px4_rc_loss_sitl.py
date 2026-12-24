#!/usr/bin/env python3
"""Run examples/sitl-setup/px4_rc_loss.py against PX4 SITL (CI: .github/workflows/field-sitl.yml) and check that the
end of its output has the same lines as the log in step 6 of px4-setup-scratch, with every number replaced by #.
Exit 1 if the script fails or the lines differ."""
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LESSON = ROOT / "i18n/en/content/px4/px4-setup-scratch.md"


def shapes(text):
    text = text[text.index(">>> joystick"):]
    return [re.sub(r"[\d.]+", "#", line.split("] ", 1)[-1]) for line in text.splitlines() if "mode=" in line]


p = subprocess.run([sys.executable, str(ROOT / "examples/sitl-setup/px4_rc_loss.py")], stdout=subprocess.PIPE, text=True)
print(p.stdout)
if p.returncode:
    sys.exit(f"FAIL the script exited with {p.returncode}")
block = next(b for b in re.findall(r"^```\n(.*?)^```$", LESSON.read_text(encoding="utf-8"), re.M | re.S) if ">>> joystick" in b)
print("lesson:", shapes(block), "\nscript:", shapes(p.stdout))
sys.exit(0 if shapes(p.stdout) == shapes(block) else 1)

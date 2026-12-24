"""The bf-rates-rc lesson prints the output of both scripts; run them and compare with all three languages.

The lesson is the reference: if a script or a printed number changes, change both or this test fails.
"""
import re
import subprocess
import sys
from pathlib import Path

import pytest

LAB = Path(__file__).resolve().parents[1]
ROOT = LAB.parents[1]
LESSONS = [ROOT / p / "betaflight/bf-rates-rc.md" for p in ("i18n/en/content", "content", "i18n/uk/content")]


def run(script):
    return subprocess.run([sys.executable, "-I", str(LAB / script)], capture_output=True, text=True, check=True).stdout


def blocks(lesson, start):
    """The fenced code blocks of the lesson whose first line begins with `start`."""
    found = re.findall(r"^```\w*\n(.*?)^```$", lesson.read_text(encoding="utf-8"), re.M | re.S)
    return [b for b in found if re.match(start, b)]


@pytest.fixture(scope="module")
def rates_out():
    return run("rates_lab.py")


@pytest.fixture(scope="module")
def ff_out():
    return run("ff_lab.py")


@pytest.mark.parametrize("lesson", LESSONS, ids=["en", "ru", "uk"])
def test_rates_lab_prints_what_the_lesson_shows(lesson, rates_out):
    shown = blocks(lesson, "== default|== RC smoothing|== feedforward_jitter")
    assert len(shown) == 3
    assert rates_out == "\n".join(shown)


@pytest.mark.parametrize("lesson", LESSONS, ids=["en", "ru", "uk"])
def test_ff_lab_prints_what_the_lesson_shows(lesson, ff_out):
    """The lesson omits sections 1 and 5 and some all-zero rows, so its lines must follow in the same order."""
    (shown,) = blocks(lesson, r"== 2\.")
    printed = iter(ff_out.splitlines())
    missing = [line for line in shown.splitlines() if line not in printed]
    assert not missing


@pytest.mark.parametrize("lesson", LESSONS, ids=["en", "ru", "uk"])
def test_rate_functions_in_the_lesson_are_the_ones_in_the_script(lesson):
    (shown,) = blocks(lesson, "def bf_rates")
    assert shown.strip() in (LAB / "rates_lab.py").read_text(encoding="utf-8")


def test_ff_lab_sections_the_lesson_puts_in_the_theory(ff_out):
    """Section 1: 185 and 232.0 deg/s at half stick; section 5: tau 6.67 / 1.33 / 0.67 ms at 50 / 250 / 500 Hz."""
    sections = re.split(r"^== ", ff_out, flags=re.M)
    one = next(s for s in sections if s.startswith("1."))
    five = next(s for s in sections if s.startswith("5."))
    assert re.search(r"^ *0\.50 +185\.0 +232\.0$", one, re.M)
    assert re.findall(r"tau +([\d.]+) ms", five) == ["6.67", "1.33", "0.67"]

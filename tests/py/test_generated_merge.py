"""Two branches that change neighbouring lessons must merge without a conflict in the shared generated files."""
import json
import re
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]


def merge(tmp_path, base: str, ours: str, theirs: str) -> tuple[int, str]:
    for name, text in (("ours", ours), ("base", base), ("theirs", theirs)):
        (tmp_path / name).write_text(text, encoding="utf-8")
    r = subprocess.run(["git", "merge-file", "-p", "ours", "base", "theirs"], cwd=tmp_path,
                       capture_output=True, text=True, encoding="utf-8")
    return r.returncode, r.stdout


def test_worker_hashes_of_neighbouring_pages_merge(tmp_path):
    sw = (ROOT / "sw.js").read_text(encoding="utf-8")
    pairs = re.findall(r'"(m/[^"]+\.html)":\n"([0-9a-f]{10})"', sw)
    (a, ha), (b, hb) = pairs[10], pairs[11]
    set_hash = lambda s, f, old, new: s.replace(f'"{f}":\n"{old}"', f'"{f}":\n"{new}"')
    code, out = merge(tmp_path, sw, set_hash(sw, a, ha, "a" * 10), set_hash(sw, b, hb, "b" * 10))
    assert code == 0
    assert f'"{a}":\n"{"a" * 10}"' in out and f'"{b}":\n"{"b" * 10}"' in out


@pytest.mark.parametrize("tree", ["", "en/", "uk/"])
@pytest.mark.parametrize("name", ["search", "headings", "lessons"])
def test_index_entries_of_neighbouring_lessons_merge(tmp_path, tree, name):
    text = (ROOT / f"{tree}api/v1/{name}.json").read_text(encoding="utf-8")
    lines = text.split("\n")
    rows = [i for i, l in enumerate(lines) if len(l) > 2]
    edit = lambda i, mark: "\n".join(l.replace(": \"", f": \"{mark} ", 1).replace(":\"", f":\"{mark} ", 1).replace("[\"", f"[\"{mark} ", 1)
                                     if n == i else l for n, l in enumerate(lines))
    ours, theirs = edit(rows[10], "OURS"), edit(rows[11], "THEIRS")
    assert ours != text and theirs != text
    code, out = merge(tmp_path, text, ours, theirs)
    assert code == 0
    json.loads(out)
    assert "OURS" in out and "THEIRS" in out


@pytest.mark.parametrize("tree", ["", "en/", "uk/"])
def test_failure_log_of_neighbouring_lessons_merges(tmp_path, tree):
    text = (ROOT / f"{tree}pages/fails.html").read_text(encoding="utf-8")
    lines = text.split("\n")
    rows = [i for i, l in enumerate(lines) if l.startswith('<details class="fails__module"')]
    edit = lambda i, mark: "\n".join(l + mark if n == i else l for n, l in enumerate(lines))
    code, out = merge(tmp_path, text, edit(rows[10], "<!--A-->"), edit(rows[11], "<!--B-->"))
    assert code == 0 and "<!--A-->" in out and "<!--B-->" in out


def test_worker_does_not_hash_the_indexes_rebuilt_from_every_lesson():
    # their hash would differ from both parents after a merge, so every pair of branches would conflict on it
    sw = (ROOT / "sw.js").read_text(encoding="utf-8")
    for tree in ("", "en/", "uk/"):
        for name in ("search", "headings", "lessons"):
            assert f'"{tree}api/v1/{name}.json":\n""' in sw
        assert f'"{tree}pages/fails.html":\n""' in sw


def test_growth_data_is_not_tracked():
    assert subprocess.run(["git", "ls-files", "docs/activity"], cwd=ROOT, capture_output=True, text=True).stdout == ""

"""Status badges are earned, not printed (plan slot 92): the built pages carry an empty, hidden placeholder and
assets/app.js writes "ОСВОЕН", "СДАН" and the rest only from the visitor's own progress."""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BADGE = re.compile(r"<span\b[^>]*\bdata-done-badge\b[^>]*>(.*?)</span>", re.S)
SKIP = {"node_modules", ".git", "archive", "ua"}


def pages():
    for p in ROOT.rglob("*.html"):
        if not SKIP.intersection(p.relative_to(ROOT).parts):
            yield p


def test_no_built_page_prints_a_status_badge():
    seen, filled = 0, []
    for p in pages():
        for m in BADGE.finditer(p.read_text(encoding="utf-8")):
            seen += 1
            if m.group(1).strip():
                filled.append(f"{p.relative_to(ROOT)}: {m.group(1).strip()}")
    assert seen > 100, "the placeholders are still on the pages"
    assert filled == [], filled[:5]


def test_placeholder_is_hidden_until_the_script_fills_it():
    page = (ROOT / "m" / "f-physics.html").read_text(encoding="utf-8")
    m = BADGE.search(page)
    assert m and " hidden" in m.group(0)


def test_the_script_writes_the_label_from_progress():
    js = (ROOT / "assets" / "app.js").read_text(encoding="utf-8")
    assert "badge.textContent" in js and "statusLabel(g)" in js

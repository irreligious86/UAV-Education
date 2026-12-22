"""Counters on the built site agree with data/curriculum.json (plan slot 2, archive/plans-2026-12/DEV-PLAN-4W.md):
the number of tracks on the home page, and each firmware path's step count on the home card, the path page
and the lesson pagers. Run after scripts/publish.py: python -m pytest -q tests/py"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CUR = json.loads((ROOT / "data/curriculum.json").read_text(encoding="utf-8"))
LANG_DIRS = ["", "en/", "uk/"]


def path_steps(p):
    return sum(len(s.get("modules", s.get("moduleIds", []))) for s in p.get("stages", []))


def test_track_count_on_home():
    for d in LANG_DIRS:
        html = (ROOT / d / "index.html").read_text(encoding="utf-8")
        m = re.search(r'data-track-total="(\d+)"', html)
        assert m, f"{d}index.html: no data-track-total"
        assert int(m.group(1)) == len(CUR["tracks"]), f"{d}index.html: {m.group(1)} tracks, curriculum has {len(CUR['tracks'])}"


def test_path_step_counts_agree():
    for d in LANG_DIRS:
        home = (ROOT / d / "index.html").read_text(encoding="utf-8")
        for p in CUR["paths"]:
            n = path_steps(p)
            card = re.search(r'data-path-card="%s".*?data-path-total="(\d+)"' % p["id"], home, re.S)
            assert card and int(card.group(1)) == n, f"{d}index.html card {p['id']}: {card and card.group(1)} != {n}"
            page = (ROOT / d / "path" / f"{p['id']}.html").read_text(encoding="utf-8")
            hero = re.search(r'data-path-total="(\d+)"', page)
            assert hero and int(hero.group(1)) == n, f"{d}path/{p['id']}.html: {hero and hero.group(1)} != {n}"
            steps = re.search(r'data-path-steps="([^"]*)"', home[card.start():]).group(1).split(";;")
            assert len(steps) == n, f"{d}index.html card {p['id']}: {len(steps)} steps listed for app.js, path has {n}"


def test_lesson_pager_totals():
    for p in CUR["paths"]:
        n = path_steps(p)
        first = p["stages"][0].get("modules", p["stages"][0].get("moduleIds"))[0]
        html = (ROOT / "m" / f"{first}.html").read_text(encoding="utf-8")
        m = re.search(r'data-path-pos="%s">[^<]*<a[^>]*>[^<]*</a>:\s*[^<]*?(\d+)[^<\d]*(\d+)' % p["id"], html)
        assert m and int(m.group(2)) == n, f"m/{first}.html pager for {p['id']}: {m and m.group(2)} != {n}"

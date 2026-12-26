"""The 3D course structure page (pages/course-3d.html) and the links to it, open to everyone.
Run after scripts/publish.py: python -m pytest -q tests/py"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TREES = ("", "en/", "uk/")


def test_page_is_built_in_every_language_with_the_whole_course_as_a_plain_tree():
    for tree in TREES:
        html = (ROOT / tree / "pages" / "course-3d.html").read_text(encoding="utf-8")
        groups = json.loads((ROOT / tree / "api" / "v1" / "curriculum.json").read_text(encoding="utf-8"))["groups"]
        assert re.search(r'<div class="c3d" data-c3d hidden>', html), f"{tree}: the scene must stay hidden without scripts"
        nodes = re.findall(r'<details data-c3d-node="([^"]+)"( open)?>', html)
        # groups are collapsed by default, the two branches above them are open
        assert dict(nodes) == {"core": " open", "electives": " open", **{"g:" + g["id"]: "" for g in groups}}, tree
        tree_html = html[html.index('<section class="c3d-tree">'):]
        links = re.findall(r'<li><a href="\.\./m/([^"]+)\.html">', tree_html)
        assert links == [m["id"] for g in sorted(groups, key=lambda g: g["kind"] == "elective") for m in g["modules"]], tree
        for m in links[:3]:
            assert (ROOT / tree / "m" / f"{m}.html").is_file()


def test_scripts_of_the_scene_load_on_its_page_only():
    for tree in TREES:
        assert "assets/course-3d-page.js" in (ROOT / tree / "pages" / "course-3d.html").read_text(encoding="utf-8")
        for rel in ("index.html", "pages/account.html", "m/f-physics.html"):
            assert "assets/course-3d" not in (ROOT / tree / rel).read_text(encoding="utf-8"), f"{tree}{rel} loads the 3D scene"


def test_links_from_home_and_account_are_open_to_everyone():
    for tree in TREES:
        home = (ROOT / tree / "index.html").read_text(encoding="utf-8")
        assert len(re.findall(r'<a class="gc-tag home-hero__3d" data-state="ok" href="pages/course-3d\.html">', home)) == 1, tree
        account = (ROOT / tree / "pages" / "account.html").read_text(encoding="utf-8")
        assert len(re.findall(r'<a class="gc-card" href="course-3d\.html">', account)) == 1, tree

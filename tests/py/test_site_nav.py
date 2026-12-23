"""Navigation of the built site: the chart of a hub page, the lesson bar with its contents list, the quick-jump index.
Run after scripts/publish.py: python -m pytest -q tests/py"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TREES = ("", "en/", "uk/")


def test_chart_cells_point_at_sections_of_the_page():
    for rel in ("index.html", "path/betaflight.html"):
        for tree in TREES:
            html = (ROOT / tree / rel).read_text(encoding="utf-8")
            legs = re.findall(r'<a class="route__leg" href="#([^"]+)"', html)
            assert legs, f"{tree}{rel}: no chart"
            for anchor in legs:
                assert f'id="{anchor}"' in html, f"{tree}{rel}: chart cell points at a missing #{anchor}"
            for up in re.findall(r'<a class="track__up" href="#([^"]+)"', html):
                assert f'id="{up}"' in html, f"{tree}{rel}: no #{up} to go back to"


def test_every_lesson_has_a_bar_and_its_contents_resolve():
    for tree in TREES:
        pages = sorted((ROOT / tree / "m").glob("*.html"))
        assert pages
        for p in pages:
            html = p.read_text(encoding="utf-8")
            assert "<!--lesson-toc-->" not in html, f"{p}: contents placeholder left in the page"
            assert html.count("data-lesson-bar") == 1 and "has-lessonbar" in html, f"{p}: no lesson bar"
            toc = re.search(r'<nav class="lesson-toc".*?</nav>', html, re.S)
            assert toc, f"{p}: no contents list"
            for anchor in re.findall(r'href="#([^"]+)"', toc.group(0)):
                assert f'<h2 id="{anchor}"' in html, f"{p}: contents entry #{anchor} has no section"


def test_bar_arrows_are_the_track_neighbours():
    html = (ROOT / "m" / "bf-pid.html").read_text(encoding="utf-8")
    pager = re.search(r'<nav class="pager"[^>]*data-track-pager>(.*?)</nav>', html, re.S).group(1)
    for side in ("prev", "next"):
        bar = re.search(rf'data-bar-{side} href="([^"]+)"', html).group(1)
        assert re.search(rf'class="gc-card pager__{side}" href="{re.escape(bar)}"', pager)


def test_quick_jump_index_lists_every_lesson_and_path():
    for tree in TREES:
        rows = json.loads((ROOT / tree / "api/v1/nav.json").read_text(encoding="utf-8"))
        urls = [r[0] for r in rows]
        assert len(urls) == len(set(urls))
        for url, title, where, section in rows:
            assert title and (ROOT / tree / url).is_file(), f"{tree}{url}"
            assert section or url.startswith("path/"), f"{tree}{url}: no section key"
        lessons = {f"m/{p.name}" for p in (ROOT / tree / "m").glob("*.html")}
        assert lessons <= set(urls), f"{tree}: lessons missing from the quick jump: {sorted(lessons - set(urls))[:3]}"
        assert sum(u.startswith("path/") for u in urls) == len(list((ROOT / tree / "path").glob("*.html")))


def test_firmware_filter_is_on_every_page_with_lesson_lists():
    """assets/fw-filter.js folds other firmwares' lessons; every page whose lists carry data-section loads it."""
    for tree in TREES:
        for rel in ("index.html", "ref/index.html", "path/betaflight.html", "m/link-elrs.html"):
            html = (ROOT / tree / rel).read_text(encoding="utf-8")
            assert 'assets/fw-filter.js"' in html, f"{tree}{rel}: no firmware filter script"
        home = (ROOT / tree / "index.html").read_text(encoding="utf-8")
        for fw in ("betaflight", "inav", "ardupilot", "px4"):
            assert re.search(rf'class="track-module[^"]*" data-module-id="[^"]+" data-section="{fw}"', home), f"{tree}: no {fw} lessons marked"


def test_a_firmware_path_counts_all_its_own_steps():
    """The filter never shrinks a path's own counter: path cards on the home page and the path page carry data-fw-all."""
    for tree in TREES:
        home = (ROOT / tree / "index.html").read_text(encoding="utf-8")
        cards = re.findall(r'<a class="gc-card path-card".*?</a>', home, re.S)
        assert len(cards) == 4, f"{tree}: expected 4 path cards"
        for card in cards:
            assert re.search(r'data-progress-label="[^"]+" data-fw-all', card), f"{tree}: path card label is filtered"
            assert re.search(r'data-progress-of="[^"]+" data-fw-all', card), f"{tree}: path card bar is filtered"
        for fw in ("betaflight", "inav", "ardupilot", "px4"):
            page = (ROOT / tree / "path" / f"{fw}.html").read_text(encoding="utf-8")
            assert re.search(r'data-progress-label="[^"]+" data-fw-all', page), f"{tree}path/{fw}: label is filtered"
            assert re.search(r'data-progress-of="[^"]+" data-fw-all', page), f"{tree}path/{fw}: bar is filtered"
        assert not re.search(r'data-progress-label="[^"]+" data-fw-all', home.split('class="gc-card path-card"')[0]), f"{tree}: course total must stay filtered"


def test_a_path_page_offers_to_make_its_firmware_mine():
    """assets/fw-filter.js shows the button and sets settings.firmwarePath on a tap; without JS it stays hidden."""
    for tree in TREES:
        for fw in ("betaflight", "inav", "ardupilot", "px4"):
            page = (ROOT / tree / "path" / f"{fw}.html").read_text(encoding="utf-8")
            assert re.findall(r'<button type="button" class="gc-tag" data-fw-set="([a-z0-9]+)" hidden>', page) == [fw], f"{tree}path/{fw}: no hidden button"
        assert "data-fw-set" not in (ROOT / tree / "index.html").read_text(encoding="utf-8"), f"{tree}: the course map sets nothing"


def test_firmware_blocks_render_and_split():
    """{{fw:…}} … {{/fw}} in a shared lesson becomes <div class="fw-block" data-fw="…">, also around code fences."""
    import sys
    sys.path.insert(0, str(ROOT / "scripts"))
    from content_pipeline import split_fw_blocks
    parts = split_fw_blocks("intro\n\n{{fw:px4}}\n\n### PX4\n\n```\n{{/fw}}\n```\n\ntext\n\n{{/fw}}\n\noutro")
    assert [fw for fw, _ in parts] == [None, "px4", None]
    assert "{{/fw}}" in parts[1][1], "a marker inside a code fence is text, not the end of the block"
    for tree in TREES:
        html = (ROOT / tree / "m" / "tx-lua-firmware.html").read_text(encoding="utf-8")
        assert re.findall(r'<div class="fw-block" data-fw="([a-z0-9]+)">', html) == ["betaflight", "inav", "ardupilot", "px4"], tree
        assert "{{fw:" not in html and "{{/fw}}" not in html


FIRMWARES = ("betaflight", "inav", "ardupilot", "px4")


def manifest_sections():
    """lesson id -> section key (data/content-manifest.json): the source of the section the filter reads."""
    data = json.loads((ROOT / "data/content-manifest.json").read_text(encoding="utf-8"))
    return {a["id"]: s["sectionKey"] for s in data["sections"] for a in s["articles"]}


def test_quick_jump_and_search_carry_the_section_of_every_lesson():
    """assets/nav.js and assets/search.js put lessons of the other firmwares last by this key (assets/fw-filter.js)."""
    want = manifest_sections()
    for tree in TREES:
        rows = json.loads((ROOT / tree / "api/v1/nav.json").read_text(encoding="utf-8"))
        lessons = {r[0][2:-5]: r[3] for r in rows if r[0].startswith("m/")}
        assert all(len(r) == 4 for r in rows) and all(r[3] == "" for r in rows if r[0].startswith("path/")), tree
        assert lessons == {i: want[i] for i in lessons}, tree
        docs = json.loads((ROOT / tree / "api/v1/search.json").read_text(encoding="utf-8"))
        mods = {d["id"]: d.get("section") for d in docs if d["type"] == "module"}
        assert mods == lessons, tree
        assert all("section" not in d for d in docs if d["type"] != "module"), tree
        # what the status line of the course map says per firmware: all lessons minus the other three sections
        for fw in FIRMWARES:
            others = sum(1 for s in lessons.values() if s in FIRMWARES and s != fw)
            assert 0 < others < len(lessons) and sum(1 for s in lessons.values() if s == fw), f"{tree}{fw}"


def test_firmware_filter_adds_nothing_without_js():
    """The build only marks: the status line is an empty hidden paragraph, no lesson is hidden, a prerequisite of a
    firmware carries its section and a link to a shared lesson is the plain link it was."""
    want = manifest_sections()
    for tree in TREES:
        home = (ROOT / tree / "index.html").read_text(encoding="utf-8")
        assert home.count('<p class="fw-status" data-fw-status hidden></p>') == 1, tree
        assert not re.search(r'<li class="track-module[^>]*\bhidden\b', home), tree
        marked = 0
        for p in sorted((ROOT / tree / "m").glob("*.html")):
            html = p.read_text(encoding="utf-8")
            assert "data-fw-note" not in html and "data-fw-tag" not in html and "data-fw-status" not in html, p
            for para in re.findall(r'<p class="gc-muted">[^<]*((?:<a href="[a-z0-9-]+\.html"[^>]*>[^<]*</a>(?:, )?)+)</p>', html):
                for target, attrs in re.findall(r'<a href="([a-z0-9-]+)\.html"([^>]*)>', para):
                    sec = want.get(target, "")
                    assert attrs == (f' data-prereq-section="{sec}"' if sec in FIRMWARES else ""), f"{p}: {target}"
                    marked += bool(attrs)
        assert marked, f"{tree}: no prerequisite of a firmware marked"
    # the lesson arrows follow the chosen firmware: fw-filter.js (window.UAVFw) is there before app.js reads it
    assert home.index('assets/fw-filter.js"') < home.index('assets/app.js"')

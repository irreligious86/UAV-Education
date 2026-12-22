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
        for url, title, where in rows:
            assert title and (ROOT / tree / url).is_file(), f"{tree}{url}"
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

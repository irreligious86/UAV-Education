"""Navigation between related topics (plan slot 90): scripts/check_navigation.py and the links build_site renders."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
import check_navigation as nav  # noqa: E402


def links(html: str) -> set[str]:
    p = nav.LessonLinks()
    p.feed(html)
    return p.links


def test_pagers_path_line_and_breadcrumb_are_not_topic_links():
    html = """<article data-module-page="a"><p class="gc-breadcrumb"><a href="crumb.html">x</a></p>
      <div class="path-pos gc-muted"><ul><li><a href="../path/p.html">p</a> → <a href="step.html?path=p">s</a></li></ul></div>
      <div class="gc-prose module-body"><p>see <a href="body.html#sec">b</a><br><img src="i.png"></p></div>
      <section class="related"><div><a class="gc-card" href="rel.html">r</a></div></section>
      <nav class="pager" data-track-pager><a class="gc-card pager__next" href="track.html">t</a></nav>
      <nav class="pager" data-path-pager="p" hidden><a href="pathnext.html?path=p">n</a></nav>
    </article><footer><a href="footer.html">f</a></footer>"""
    assert links(html) == {"body", "rel"}


def test_orphans_and_dead_ends():
    graph = {"a": {"b"}, "b": {"a"}, "c": {"a"}, "d": set()}
    orphans, dead_ends, inbound = nav.findings(graph)
    assert orphans == ["c", "d"]
    assert dead_ends == ["d"]
    assert inbound["a"] == 2


def test_built_course_has_no_orphans_or_dead_ends():
    graph = nav.lesson_graph()
    assert len(graph) > 100
    orphans, dead_ends, _ = nav.findings(graph)
    assert orphans == [] and dead_ends == []


def test_lesson_page_shows_authored_next_and_backlinks():
    page = (ROOT / "m" / "f-physics.html").read_text(encoding="utf-8")
    assert 'aria-label="Дальше по теме"' in page
    assert 'href="f-power.html"' in page                       # front matter next: f-power
    import build_site
    t = build_site.topic_links(build_site.build_model())
    assert "f-power" in t["f-physics"]["next"]
    # every lesson listed by someone in related or next is reachable back from that lesson's page
    for mid, v in t.items():
        for target in v["related"] + v["next"]:
            back = t[target]
            assert mid in back["related"] + back["next"] + back["back"]


def test_long_backlink_lists_keep_every_link_on_the_page():
    import build_site
    model = build_site.build_model()
    t = build_site.topic_links(model)
    many = [i for i, v in t.items() if len(v["back"]) > build_site.BACKLINKS_SHOWN]
    if not many:
        return
    mid = many[0]
    html = build_site.render_related(model["modules"][mid], model)
    assert '<details class="related__more">' in html
    for b in t[mid]["back"]:
        assert f'href="{b}.html"' in html

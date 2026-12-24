"""Lesson ids in lesson text become links with a hint card (scripts/build_site.py lesson_refs)."""
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
import build_site  # noqa: E402

MODEL = {"modules": {"f-physics": {"status": "published"}, "bf-cli": {"status": "published"},
                     "x-planned": {"status": "planned"}}}


def test_a_published_lesson_id_becomes_a_link():
    out = build_site.lesson_refs("see <code>f-physics</code>.", MODEL, "bf-cli")
    assert out == 'see <a class="lesson-ref" href="f-physics.html" data-lesson-ref="f-physics"><code>f-physics</code></a>.'


def test_code_that_is_not_a_published_lesson_stays():
    for code in ("x-planned", "inav-backups", "set_motor"):
        html = f"<code>{code}</code>"
        assert build_site.lesson_refs(html, MODEL, "bf-cli") == html


def test_own_id_links_and_code_blocks_stay():
    for html in ("<code>bf-cli</code>",                                  # the page's own id
                 '<a href="x.html"><code>f-physics</code></a>',          # already inside a link
                 "<pre><code>f-physics</code></pre>"):                   # a code block
        assert build_site.lesson_refs(html, MODEL, "bf-cli") == html


def test_a_bare_lesson_id_in_text_becomes_the_same_link():
    link = '<a class="lesson-ref" href="f-physics.html" data-lesson-ref="f-physics"><code>f-physics</code></a>'
    assert build_site.lesson_refs("<td>тут, f-physics</td>", MODEL, "bf-cli") == f"<td>тут, {link}</td>"
    for html in ("<td>bf-cli</td>",                                       # the page's own id
                 "<td>x-planned, f-physics-2, my-f-physics</td>",         # not a published lesson, or part of a longer word
                 '<a href="f-physics.html">f-physics</a>',                # link text
                 '<svg><text>f-physics</text></svg>',                     # a diagram
                 '<p data-x="f-physics">see m/f-physics.html</p>'):       # an attribute, a path
        assert build_site.lesson_refs(html, MODEL, "bf-cli") == html


def test_built_lesson_page_has_links_and_the_card_index_exists():
    page = (ROOT / "en/m/f-regulations.html").read_text(encoding="utf-8")
    assert 'class="lesson-ref"' in page and "assets/lesson-ref.js" in page
    assert (ROOT / "en/api/v1/lessons.json").is_file()

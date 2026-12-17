"""English is the original of a lesson (docs/I18N.md): Russian and Ukrainian carry its hash, English carries none."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
import i18n  # noqa: E402
import stamp_lesson_hash  # noqa: E402

SRC = ROOT / "content" / "foundation" / "f-power.md"
EN = ROOT / "i18n" / "en" / "content" / "foundation" / "f-power.md"


def test_origin_is_english():
    assert i18n.hash_origin(SRC) == EN
    assert i18n.lesson_state(SRC, EN) == "ok"
    assert i18n.carried_hash(EN.read_text(encoding="utf-8")) is None


def test_russian_and_ukrainian_carry_the_english_hash():
    h = i18n.source_hash(EN.read_text(encoding="utf-8"))
    for t in (SRC, i18n.own_translated_path(SRC, "uk")):
        text = t.read_text(encoding="utf-8")
        assert i18n.carried_hash(text) == h
        assert i18n.SOURCE_LINE.search(i18n.front_matter_block(text)).group(1) == "i18n/en/content/foundation/f-power.md"
        assert i18n.lesson_state(SRC, t) == "ok"


def test_wrong_hash_is_stale_and_absent_file_missing(tmp_path):
    t = tmp_path / "f-power.md"
    t.write_text(i18n.HASH_LINE.sub("source_hash: 000000000000", SRC.read_text(encoding="utf-8")), encoding="utf-8")
    assert i18n.lesson_state(SRC, t) == "stale"
    assert i18n.lesson_state(SRC, tmp_path / "none.md") == "missing"


def test_set_lines_replaces_the_pair_and_strips_it():
    text = "---\nid: x\nsource: a\nsource_hash: 1\nnext:\n  - y\n---\n\nbody\n"
    assert stamp_lesson_hash.set_lines(text, None) == "---\nid: x\nnext:\n  - y\n---\n\nbody\n"
    out = stamp_lesson_hash.set_lines(text, [("source", "b"), ("source_hash", "2")])
    assert out == "---\nid: x\nnext:\n  - y\nsource: b\nsource_hash: 2\n---\n\nbody\n"

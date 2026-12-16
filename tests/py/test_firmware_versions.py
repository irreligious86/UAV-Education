"""scripts/firmware_versions.py: lesson firmware stamps against the central versions table."""
import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("firmware_versions", ROOT / "scripts/firmware_versions.py")
fv = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fv)

TABLE = [
    {"id": "ardupilot", "name": "ArduPilot", "aliases": ["ArduPilot", "ArduCopter", "ArduPlane"], "line": "4.7",
     "release": "4.7.3", "previous": "4.6", "decided": "2026-11-27", "source": "test"},
    {"id": "px4", "name": "PX4", "aliases": ["PX4"], "line": "1.18", "release": "1.18.0", "previous": "1.17",
     "decided": "2026-11-27", "source": "test"},
    {"id": "betaflight", "name": "Betaflight", "aliases": ["Betaflight"], "line": "2025.12", "release": "2025.12.5",
     "previous": "4.5", "decided": "2026-11-17", "source": "test"},
    {"id": "expresslrs", "name": "ExpressLRS", "aliases": ["ExpressLRS", "ELRS"], "line": "4.1", "release": "4.1.0",
     "previous": "3", "decided": "2026-11-17", "source": "test"},
]


def states(text):
    return {e["target"]: (e["state"], e["pinned"], e["notes_current"]) for e in fv.parse(text, TABLE)}


def test_current_lines_and_the_version_named_inside_brackets():
    s = states("ArduPilot 4.7 (сверено с 4.7.3; лабораторная снята на 4.6.3) · PX4 1.18 (сверено с исходниками v1.17.0)")
    assert s == {"ardupilot": ("current", "4.7", False), "px4": ("current", "1.18", False)}


def test_a_full_release_is_cut_to_the_line():
    assert states("Betaflight 2025.12.5 · ArduPilot 4.7")["betaflight"] == ("current", "2025.12.5", False)


def test_older_line_and_whether_the_current_line_is_noted():
    assert states("Betaflight 4.5 (сверено с исходником 4.5.3); отличия 2025.12 отмечены")["betaflight"] == ("older", "4.5", True)
    assert states("Betaflight 4.5 (сверено с 4.5.3)")["betaflight"] == ("older", "4.5", False)


def test_the_note_belongs_to_its_own_firmware():
    # 4.7 after "ArduPilot" must not count as Betaflight noting its current line
    s = states("Betaflight 4.5 (сверено с 4.5.3) · ArduPilot 4.7")
    assert s["betaflight"] == ("older", "4.5", False) and s["ardupilot"][0] == "current"


def test_plus_means_this_and_newer():
    # "4.5+" covers the course line 4.7 but was not checked on it: a range, not "checked against the course"
    assert states("ArduPilot 4.5+")["ardupilot"][0] == "range"
    assert states("ArduPilot 4.7+")["ardupilot"][0] == "current"
    assert [e["plus"] for e in fv.parse("PX4 1.15+ · ArduPilot 4.7", TABLE)] == [True, False]
    assert states("ArduPilot 4.8+")["ardupilot"][0] == "newer"


def test_newer_and_unpinned():
    assert states("PX4 1.19")["px4"][0] == "newer"
    s = states("ArduPilot · PX4 · companion")
    assert s == {"ardupilot": ("unpinned", "", False), "px4": ("unpinned", "", False)}


def test_one_firmware_under_two_names_keeps_the_worst_state():
    s = states("ArduCopter 4.7 · Mission Planner · ArduPlane 4.6")
    assert s["ardupilot"] == ("older", "4.6", False)


def test_major_only_versions_and_short_aliases():
    assert states("ELRS 3 на старых приёмниках")["expresslrs"][0] == "older"
    assert states("ExpressLRS 4.1 (сверено с 4.1.0)")["expresslrs"][0] == "current"


def test_names_inside_other_words_are_not_matched():
    assert states("любая прошивка (расчёт не зависит от прошивки)") == {}
    assert states("my-ArduPilot-fork 4.2") == {}


def test_warnings_list_older_and_newer_only():
    arts = [{"id": "a", "firmware": "Betaflight 4.5"}, {"id": "b", "firmware": "PX4 1.19"},
            {"id": "c", "firmware": "ArduPilot 4.7"}, {"id": "d", "firmware": "любая прошивка"}]
    w = fv.warnings(arts, TABLE)
    assert len(w) == 2 and w[0].startswith("a: pinned to Betaflight 4.5") and w[1].startswith("b: pinned to PX4 1.19")


def test_table_checks():
    assert fv.check_table(TABLE) == []
    bad = [dict(TABLE[0], release="4.6.2"), dict(TABLE[1], previous="1.18"), dict(TABLE[2], aliases=["ArduPilot"])]
    errs = fv.check_table(bad)
    assert any("not on line" in e for e in errs)
    assert any("not older" in e for e in errs)
    assert any("alias ArduPilot is used twice" in e for e in errs)


def test_the_real_table_is_valid_and_every_lesson_parses():
    assert fv.check_table() == []
    st = fv.lesson_states()
    assert st and all(e["state"] in fv.STATES for entries in st.values() for e in entries)


def test_module_pages_carry_the_badges():
    page = (ROOT / "m" / "ap-intro.html").read_text(encoding="utf-8")
    assert 'data-fw-state="current"' in page and "pages/firmware.html#fw-ardupilot" in page
    assert (ROOT / "pages" / "firmware.html").is_file() and (ROOT / "en" / "pages" / "firmware.html").is_file()


def test_version_inside_the_bracket_after_the_name():
    assert states("ArduPilot (сверено с 4.7.3) · PX4 (сверено с v1.18.0) · Betaflight")["px4"] == ("current", "1.18.0", False)
    assert states("Betaflight (сверено с 4.5.3)")["betaflight"][0] == "older"


def test_stamp_prefers_the_front_matter(tmp_path):
    (tmp_path / "a.md").write_text("---\nid: a\nfirmware: PX4 1.18 (сверено с v1.18.0)\n---\nbody\n", encoding="utf-8")
    assert fv.stamp({"sourceFile": "a.md", "firmware": "PX4"}, tmp_path) == "PX4 1.18 (сверено с v1.18.0)"
    assert fv.stamp({"sourceFile": "none.md", "firmware": "PX4"}, tmp_path) == "PX4"


def test_range_badge_keeps_the_plus_and_claims_no_check():
    import sys
    sys.path.insert(0, str(ROOT / "scripts"))
    import build_site
    art = {"id": "x", "sourceFile": "", "firmware": "ArduPilot 4.5+"}
    [badge] = build_site.firmware_badges(art, "../")
    assert 'data-fw-state="range"' in badge and "ArduPilot 4.5+" in badge
    assert "✓" not in badge and "Сверено" not in badge

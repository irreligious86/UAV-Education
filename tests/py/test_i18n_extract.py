"""scripts/i18n_extract.py: safe by default, never drops a translation unless asked, skips lab measure specs."""
import importlib.util
import json
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("i18n_extract", ROOT / "scripts/i18n_extract.py")
ie = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ie)


@pytest.fixture
def no_sources(monkeypatch):
    monkeypatch.setattr(ie, "in_sources", lambda key: False)


def test_merge_keeps_obsolete_and_order(no_sources):
    old = {"@meta": "x", "Б": "b", "А": "a", "старое": "old"}
    new, obsolete, added = ie.merge(old, {"А", "Б", "В"}, prune=False)
    assert list(new) == ["@meta", "Б", "А", "старое", "В"]      # existing order kept, new keys appended
    assert new["старое"] == "old" and new["В"] == ""
    assert obsolete == ["старое"] and added == ["В"]


def test_merge_prune_drops_only_obsolete(no_sources):
    old = {"А": "a", "старое": "old", "пустое": ""}
    new, obsolete, _ = ie.merge(old, {"А"}, prune=True)
    assert new == {"А": "a"}
    assert obsolete == ["старое"]


def test_merge_with_nothing_new_is_identity(no_sources):
    old = {"Б": "b", "А": "a"}
    new, obsolete, added = ie.merge(old, {"А", "Б"}, prune=False)
    assert list(new.items()) == list(old.items()) and not obsolete and not added


def test_data_keys_skip_lab_measure_specs():
    cur = json.loads((ROOT / "data/curriculum.json").read_text(encoding="utf-8"))
    measure_text = set()

    def walk(v, inside=False):
        if isinstance(v, dict):
            for k, x in v.items():
                walk(x, inside or k == "measure")
        elif isinstance(v, list):
            for x in v:
                walk(x, inside)
        elif isinstance(v, str) and inside:
            measure_text.add(v)
    walk(cur)
    keys = ie.data_keys()
    assert measure_text, "curriculum has lab measure specs"
    assert "UART ниже 50 %" not in keys                         # a measure `source`, never shown


def test_dry_run_writes_nothing(tmp_path, monkeypatch, capsys):
    cat = ROOT / "i18n" / "en" / "ui.json"
    before = cat.read_bytes()
    monkeypatch.setattr(ie, "load_keys", lambda name, builder: set())
    assert ie.main([]) == 0
    assert cat.read_bytes() == before
    assert "dry run: nothing written" in capsys.readouterr().out


def test_prune_needs_write():
    with pytest.raises(SystemExit):
        ie.main(["--prune"])

"""Colour themes: own names, and every retired id still leads somewhere."""
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
import build_site  # noqa: E402

EDITOR_SCHEMES = ("solarized", "dracula", "monokai", "nord", "one dark", "gruvbox", "tokyo", "catppuccin", "github")


def test_no_theme_is_named_after_an_editor_scheme():
    for tid, label, _colour in build_site.THEMES:
        for name in EDITOR_SCHEMES:
            assert name not in label.lower() and name.replace(" ", "-") not in tid, (tid, label)


def test_retired_ids_map_to_live_themes():
    live = {t[0] for t in build_site.THEMES}
    assert set(build_site.THEME_ALIASES.values()) <= live
    assert not set(build_site.THEME_ALIASES) & live


def test_browser_alias_table_matches_the_build():
    js = (ROOT / "assets/user-data.js").read_text(encoding="utf-8")
    table = json.loads(re.search(r"var THEME_ALIAS = (\{[^}]*\});", js).group(1))
    assert table == build_site.THEME_ALIASES


def test_every_theme_has_a_css_block_and_no_retired_id_is_styled():
    css = (ROOT / "assets/site.css").read_text(encoding="utf-8")
    styled = set(re.findall(r':root\[data-theme="([a-z0-9-]+)"\]', css))
    assert styled == {t[0] for t in build_site.THEMES} - {"dark"}

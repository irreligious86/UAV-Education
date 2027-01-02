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


def test_soft_themes_and_the_old_skin_setting():
    ids = [t[0] for t in build_site.THEMES]
    assert {"soft-light", "soft-dark"} <= set(ids)
    for name in ("samsung", "one ui", "oneui"):   # an own name, no borrowed brand
        assert all(name not in label.lower() for _tid, label, _c in build_site.THEMES)
    # a choice stored as settings.skin while the soft look was a separate switch becomes the theme before paint
    assert "t=s.theme=s.skin;delete s.skin" in build_site.THEME_BOOT
    assert "data-skin" not in (ROOT / "assets/site.css").read_text(encoding="utf-8")


def test_filled_info_chips_keep_readable_text_in_every_theme():
    """site.css "depth": a plain span.gc-tag is a chip filled with 6 % of the ink; its muted text (night-ops: ink)
    must keep 4.5:1 on that fill over every surface it sits on."""
    import check_contrast as cc
    css = (ROOT / "assets/site.css").read_text(encoding="utf-8")
    assert "span.gc-tag:not([data-state]) { border-color: transparent; background: color-mix(in srgb, var(--gc-ink) 6%, transparent); }" in css

    def ratio(a, b):
        hi, lo = sorted((cc.luminance(a), cc.luminance(b)), reverse=True)
        return (hi + .05) / (lo + .05)

    for name, t in cc.themes().items():
        if name == "contrast":   # keeps its frames, no fill
            continue
        ink = cc.rgb(t["--gc-ink"])
        text = ink if name == "night-ops" else cc.rgb(t["--gc-ink-muted"])
        for surf in ("--gc-surface-000", "--gc-surface-100", "--gc-surface-200"):
            bg = cc.rgb(t[surf])
            chip = tuple(ink[i] * .06 + bg[i] * .94 for i in range(3))
            assert ratio(text, chip) >= 4.5, (name, surf, round(ratio(text, chip), 2))


def test_every_theme_colours_its_scrollbars_and_the_thumb_shows():
    """Alex, 2 Jan 2027: the admin table had the browser's white scrollbar on the red theme. The property is inherited,
    so one rule on <html> reaches every scroll area; a theme may set its own pair instead, and the quietest of those is 1.95:1."""
    import check_contrast as cc
    css = (ROOT / "assets/site.css").read_text(encoding="utf-8")
    shared = re.search(r"^html \{ scrollbar-color: color-mix\(in srgb, var\((--gc-[\w-]+)\) (\d+)%, var\((--gc-[\w-]+)\)\) var\(\3\); \}", css, re.M)
    own = dict(re.findall(r':root\[data-theme="([a-z0-9-]+)"\] \{[^}]*?scrollbar-color: (#\w{6} #\w{6});', css))
    for name, t in cc.themes().items():
        if name in own:
            thumb, track = map(cc.rgb, own[name].split())
            least = 1.9
        else:
            assert shared, f"{name}: the browser's own scrollbar"
            ink, track, part = cc.rgb(t[shared[1]]), cc.rgb(t[shared[3]]), int(shared[2]) / 100
            thumb = tuple(i * part + s * (1 - part) for i, s in zip(ink, track))
            least = 3
        hi, lo = sorted((cc.luminance(thumb), cc.luminance(track)), reverse=True)
        assert (hi + .05) / (lo + .05) >= least, (name, round((hi + .05) / (lo + .05), 2))


def test_soft_themes_draw_no_corner_marks():
    """The console corner marks (site.css "shapes") shrink to zero in the soft themes, but their 2px border still
    showed as a dot on the rounded corners (Alex, 22 Dec): the soft themes remove them."""
    css = (ROOT / "assets/site.css").read_text(encoding="utf-8")
    for sel in (".gc-card::before", "a.gc-card::after", ".home-hero::before", ".home-hero::after"):
        assert f':root[data-theme|="soft"] {sel}' in css, sel
    assert 'content: none; }   /* the console corner marks' in css


def test_carbon_is_the_default_and_the_first_choice():
    """Alex, 1 Jan 2027. The picker shows its first option while nothing is stored, so the first theme, the one on
    <html> and the fallback in app.js have to be the same one."""
    assert build_site.THEMES[0][0] == "carbon"
    for page in ("index.html", "en/index.html", "uk/index.html"):
        html = (ROOT / page).read_text(encoding="utf-8")
        assert 'data-theme="carbon"' in html.split("<head>")[0], page
        assert '<select data-setting="theme"><option value="carbon">' in html, page
    assert '? el.value : "carbon");' in (ROOT / "assets/app.js").read_text(encoding="utf-8")


def test_telemetry_moves_only_on_the_guest_home_page_of_a_pc():
    """Alex, 2 Jan 2027: no animations, only static; the exception is the guest home page seen on a PC. Only transform and
    opacity may move: they cost no repaint."""
    css = re.sub(r"/\*.*?\*/", "", (ROOT / "assets/site.css").read_text(encoding="utf-8"), flags=re.S)
    gate = "@media (min-width: 1024px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {"
    start = css.index(gate)
    end = css.index("\n}", start)
    used = [m.start() for m in re.finditer(r"animation(?:-name)?: tl-", css)]
    assert used and all(start < i < end for i in used)
    for rule in re.findall(r"([^{}]+)\{[^{}]*animation: tl-[^{}]*\}", css):
        for sel in rule.split(", :root"):
            assert '[data-theme="telemetry"][data-auth="guest"] .home-hero' in sel, sel
    # the console's own blinking marks are still in this theme
    for mark in (".site-brand__mark rect", ".track-module__title:is(:hover, :focus-visible)::after"):
        assert re.search(r':root\[data-theme="telemetry"\] ' + re.escape(mark) + r"[^{}]*\{ animation: none; \}", css), mark
    frames = re.findall(r"@keyframes tl-[a-z]+ \{(.*?\})\s*\}", css, flags=re.S)
    assert len(frames) == 2
    for prop in re.findall(r"([a-z-]+):", " ".join(frames)):
        assert prop in ("transform", "opacity"), prop


def test_perigee_moves_only_for_a_guest_on_a_computer():
    """Alex, 2 Jan 2027: "no animations, only static"; the exception is the home page a guest sees on a PC."""
    css = (ROOT / "assets/site.css").read_text(encoding="utf-8")
    block = css.split('theme "perigee"', 1)[1].split("/* ---------- links to other lessons", 1)[0]
    start = block.index("@media (min-width: 1024px) and (hover: hover) and (prefers-reduced-motion: no-preference) {")
    guest = block[start:block.index("\n}\n", start)]
    rules = re.findall(r"^[^\n]*\{[^{}]*\banimation: pg-", block, re.M | re.S)
    assert rules and len(re.findall(r"animation[a-z-]*:", block)) == len(re.findall(r"animation[a-z-]*:", guest))
    assert all('[data-auth="guest"]' in line for line in guest.splitlines() if line.lstrip().startswith(":root"))

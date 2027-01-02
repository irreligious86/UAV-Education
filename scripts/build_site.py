#!/usr/bin/env python3
"""Build the static site from content/*.md, data/content-manifest.json and data/curriculum.json.

Output (committed, served by GitHub Pages from the repo root):
  index.html            course map (tracks -> modules)
  m/<id>.html           one page per module
  ref/index.html        reference hub; ref/<stack>.html per firmware/stack
  pages/<name>.html     hand-written pages from content/pages/*.html
  api/v1/*.json         static "API": the same JSON a future server will return

Usage:
  python scripts/build_site.py
"""
from __future__ import annotations

import base64
import hashlib
import html
import json
import re
import shutil
import sys
from pathlib import Path

_scripts = Path(__file__).resolve().parent
if str(_scripts) not in sys.path:
    sys.path.insert(0, str(_scripts))

import i18n  # noqa: E402
from i18n import _, tr_html, up  # noqa: E402
from content_pipeline import (  # noqa: E402
    LEVEL_LABELS,
    ROADMAP_URL,
    assign_heading_ids,
    block_to_paragraphs,
    diagnostics_to_html,
    extract_section,
    format_inline,
    load_manifest,
    module_body_span,
    parse_front_matter,
    parse_pipe_references,
    parse_yaml_references,
    render_diagram,
    render_lesson,
    LESSON_RE,
    strip_front_matter,
)
import firmware_versions  # noqa: E402

ROOT = _scripts.parent
CURRICULUM_PATH = ROOT / "data" / "curriculum.json"
GC = "lib/ground-control-ui/dist"
REPO_URL = "https://github.com/irreligious86/UAV-Education"
SITE_TITLE = "UAV Education"

PAGES = {  # titles are translated with _() where used
    "glossary": "Глоссарий",
    "fails": "Журнал ошибок и фейлов",
    "formulas": "Формулы и команды",
    "checklists": "Быстрые чек-листы",
    "setup-cards": "Карточки настройки с нуля",
    "compare": "Сравнение прошивок",
    "resources": "Ресурсы и сообщества",
    "online-tools": "Онлайн-инструменты для БПЛА",
    "prerequisites": "Входные требования и тест",
    "firmware": "Версии прошивок курса",
}

GENERATED_DIRS = ("m", "ref", "pages", "api", "quiz", "cap", "path", "tasks", "projects")
PROJECTS_SRC = ROOT / "data" / "projects.json"
QUIZ_SRC = ROOT / "content" / "quiz"
TASKS_SRC = ROOT / "content" / "tasks"
TASK_VARIANTS = 8

esc = html.escape


# ---------------------------------------------------------------- languages (scripts/i18n.py, docs/I18N.md)

# Field names of the diagnostics blocks in every course language (translated modules keep the structure).
SYMPTOM_KEYS = ("**Симптом:**", "**Symptom:**", "**Příznak:**", "Симптом:", "Symptom:", "Příznak:")
FIELD_KEYS = {
    "cause": ("возможная причина", "можлива причина", "possible cause", "možná příčina"),
    "fix": ("что сделать", "что делать", "что проверить", "що зробити", "що робити", "що перевірити", "what to do", "what to check", "fix", "co udělat", "co zkontrolovat"),
    "evidence": ("в логе", "что видно", "у лозі", "у логу", "в логу", "у журналі", "що видно", "in the log", "what you see", "evidence", "v logu", "co je vidět"),
    "consequence": ("последствия", "наслідки", "consequences", "důsledky"),
}
TRANSLATION_STATE: dict[str, dict[str, str]] = {}   # lang -> module id -> "ok" | "stale" | "missing"



# The status badge ("ОСВОЕН", "СДАН", "ЗАЧТЁН" ...) is an empty, hidden placeholder in the static page; assets/app.js
# writes the label only when the visitor's own progress earns it (plan slot 92), so crawlers, text readers and a
# new visitor never see a status that nobody earned.
DONE_BADGE = '<span class="gc-tag" data-state="ok" data-done-badge hidden></span>'

def localized_text(src: Path) -> str:
    """The current language's translation of a source file if it exists, else the source."""
    if i18n.lang() != i18n.SOURCE:
        t = i18n.translated_path(src)
        if t.is_file():
            return t.read_text(encoding="utf-8")
    return src.read_text(encoding="utf-8")


def module_source(m: dict) -> str:
    """Markdown of a module in the current language; untranslated modules fall back to the source."""
    src = ROOT / m["articleMeta"]["sourceFile"]
    raw = src.read_text(encoding="utf-8")
    state = TRANSLATION_STATE.setdefault(i18n.lang(), {})
    if i18n.lang() == i18n.SOURCE:
        # the Russian file is what the build reads, but English is the original (docs/I18N.md, language rule):
        # a Russian page that lags the English file gets the same notice as any stale translation
        state[m["id"]] = i18n.lesson_state(src, src)
        return raw
    t = i18n.translated_path(src)
    if not t.is_file():
        state[m["id"]] = "missing"
        return raw
    state[m["id"]] = i18n.lesson_state(src, t)
    return t.read_text(encoding="utf-8")


def module_firmware(m: dict) -> str:
    """The firmware/version tag of a module page: the translated module's own `firmware:` front matter when it has
    one, else the source module's front matter (the manifest copy can lag behind it), else the manifest's."""
    art = m.get("articleMeta") or {}
    if i18n.lang() != i18n.SOURCE and art.get("sourceFile"):
        t = i18n.translated_path(ROOT / art["sourceFile"])
        if t.is_file():
            fw = re.search(r"^firmware:\s*(.+?)\s*$", parse_front_matter(t.read_text(encoding="utf-8")) or "", flags=re.M)
            if fw:
                return fw.group(1).strip("\"'")
    return firmware_versions.stamp(art, ROOT)


FIRMWARE_TARGETS = firmware_versions.load_table()


def firmware_badges(art: dict, base: str) -> list[str]:
    """One badge per firmware of data/firmware-versions.json that the lesson is pinned to, with its state against
    the course's line. The state is read from the source-language stamp, so every language shows the same."""
    by_id = {t["id"]: t for t in FIRMWARE_TARGETS}
    out = []
    for e in firmware_versions.parse(firmware_versions.stamp(art, ROOT), FIRMWARE_TARGETS):
        if e["state"] == "unpinned":
            continue
        t = by_id[e["target"]]
        label = f'{t["name"]} {e["pinned"]}{"+" if e.get("plus") else ""}'
        href = f'{base}pages/firmware.html#fw-{esc(t["id"])}'
        if e["state"] == "current":
            title = _("Сверено с версией курса {v}", v=t["line"])
            out.append(f'<a class="gc-tag fw-badge" data-state="ok" data-fw-state="current" href="{href}" title="{esc(title)}">{esc(label)} ✓</a>')
        elif e["state"] == "range":
            title = _("Урок написан для {p} и новее; версия курса {v} входит в этот диапазон, но с ней урок отдельно не сверялся", p=e["pinned"], v=t["line"])
            out.append(f'<a class="gc-tag fw-badge" data-state="info" data-fw-state="range" href="{href}" title="{esc(title)}">'
                       f'{esc(label)} · {esc(_("курс {v}", v=t["line"]))}</a>')
        elif e["state"] == "older":
            title = (_("Урок сверен с версией {p}, версия курса — {v}; отличия отмечены в тексте", p=e["pinned"], v=t["line"])
                     if e["notes_current"] else _("Урок сверен с версией {p}, версия курса — {v}", p=e["pinned"], v=t["line"]))
            out.append(f'<a class="gc-tag fw-badge" data-state="caution" data-fw-state="older" href="{href}" title="{esc(title)}">'
                       f'{esc(label)} · {esc(_("курс {v}", v=t["line"]))}</a>')
        else:
            title = _("Урок сверен с версией {p}, она новее версии курса {v}", p=e["pinned"], v=t["line"])
            out.append(f'<a class="gc-tag fw-badge" data-state="info" data-fw-state="newer" href="{href}" title="{esc(title)}">{esc(label)}</a>')
    return out


def translation_notice(m: dict) -> str:
    st = TRANSLATION_STATE.get(i18n.lang(), {}).get(m["id"])
    if st == "missing":
        src = i18n.BY_CODE[i18n.SOURCE]["name"]
        return (f'<div class="gc-callout" data-state="caution" data-untranslated><strong>{_("Модуль ещё не переведён.")}</strong> '
                f'{_("Ниже — оригинал ({lang}). Прогресс и оценки общие для всех языков.", lang=src)}</div>\n')
    if st == "stale":
        return (f'<div class="gc-callout" data-state="info" data-stale-translation>{_("Оригинал модуля обновлялся после перевода — часть текста может отставать.")}</div>\n')
    return ""


def load_glossary() -> dict:
    """Glossary in the current language (terms and definitions go through the data catalog)."""
    return i18n.tr_data(json.loads((ROOT / "data" / "glossary.json").read_text(encoding="utf-8")))


def lang_head(a: str) -> str:
    """Placeholder for the hreflang alternates and the early redirect; filled by write(), which knows the page path."""
    return "\n  <!--LANG-ALTERNATES-->"


# The order of the language list (Alex, 22 Dec): English first, then Ukrainian, then Russian. English is also the
# language for a visitor who has chosen none and whose browser asks for neither Ukrainian nor Russian.
LANG_ORDER = ("en", "uk", "ru")
DEFAULT_LANG = LANG_ORDER[0]

# Before anything paints: an explicit choice (assets/i18n.js) moves every page to that language. Without one, a page
# of the source tree (the site root, whose URL names no language, as in a link shared on Facebook) goes to the
# browser's language (inside the Facebook or Instagram app: the app's language): uk -> /uk/, ru stays, anything
# else -> /en/. A page under /uk/ or /en/ opens as sent, and
# ?lang=keep or a crawler (it indexes every tree through hreflang) are never moved.
LANG_REDIRECT = ("<script>/* go to the visitor's chosen language before anything paints (assets/i18n.js) */"
                 "(function(){try{var c=localStorage.getItem('uav-lang'),h=document.documentElement.getAttribute('data-lang');"
                 "if(/[?&]lang=keep\\b/.test(location.search))return;"
                 "if(!c&&h==='" + i18n.SOURCE + "'&&!/\\bbot\\b|bot\\/|crawl|spider|slurp|facebookexternalhit|preview/i.test(navigator.userAgent)){"
                 "c='" + DEFAULT_LANG + "';var u=navigator.userAgent,w=navigator.languages||[navigator.language||''];"
                 # Facebook's and Instagram's own browsers: the app's language (FBLC/uk_UA; Instagram (...; uk_UA; ...)),
                 # else the default (Alex, 22 Dec), not the phone's
                 "if(/FBAN\\/|FBAV\\/|FB_IAB\\/|Instagram /.test(u)){var a=/FBLC\\/([a-z]{2})_/.exec(u)||/Instagram [^(]*\\([^)]*?; ([a-z]{2})_[A-Z]{2};/.exec(u);w=a?[a[1]]:[]}"
                 "for(var i=0;i<w.length;i++){var m=/^(en|uk|ru)\\b/i.exec(w[i]||'');if(m){c=m[1].toLowerCase();break}}}"
                 "if(!c||c===h)return;"
                 "var l=document.querySelector('link[rel=alternate][hreflang=\"'+c+'\"]');"
                 "if(l)location.replace(l.href+location.search+location.hash)}catch(e){}})();</script>")


# Colour themes (assets/site.css, [data-theme=...]). The first is the default. Adding one: an entry here,
# a block in site.css, the id in supabase user_settings (pattern, no migration needed) and its label in i18n.
# The names are the operating modes of the onboard console (identity "onboard console", site.css), not the
# names of editor colour schemes: the palettes are the site's own.
# Removing one (also by a revert): its id goes to THEME_ALIASES, or browsers that stored it keep reloading for it.
THEMES = (
    # "carbon" (Alex, 1 Jan 2027: the default) changes the material as well as the colours: woven plate, parts with a visible edge
    ("carbon", "Карбон — по умолчанию", "#1c1d1e"),
    # "atmosphere" (Alex, 1 Jan 2027): its light pair, the test section of a wind tunnel
    ("atmosphere", "Атмосфера — лазурь и салатовый", "#e3f4fc"),
    # "telemetry" (Alex, 2 Jan 2027): a hangar made of frozen telemetry; the guest home page moves on a PC, nothing else does
    ("telemetry", "Телеметрия — ангар из данных", "#111917"),
    # "perigee" (Alex, 2 Jan 2027): a heavy body bends a milled sheet, one low warm sun on the right
    ("perigee", "Перигей — гравитация и тёплый свет", "#1d1917"),
    # "light-grey" and "grey" (Alex, 2 Jan 2027: "as neutral as possible"): pure greys, colour only for a state. Both are
    # on trial, one of them may go; their CSS blocks share nothing
    ("light-grey", "Светло-серая", "#bebebe"),
    ("grey", "Серая", "#4c4c4c"),
    ("dark", "Штатный — зелёный", "#0b0f0c"),
    ("blue-horizon", "Высотный — сине-голубой", "#070d16"),
    ("pcb", "Плата — паяльная маска и медь", "#07140f"),
    ("amber-crt", "Янтарный терминал", "#0d0a05"),
    ("neural", "Нейроядро — фиолетовый", "#0d0a17"),
    ("cryo", "Криорежим — холодная сталь", "#0e1318"),
    ("night-ops", "Ночной вылет — красная подсветка", "#080000"),
    ("daylight", "Дневной — светлый чертёж", "#ffffff"),
    ("contrast", "Высокий контраст", "#000000"),
    # "soft-*" (Alex, 22 Dec): an experiment inspired by phone interfaces, which changes the shape as well as the
    # colours: rounded cards, a large title with air above it, pill buttons, the lesson bar at the bottom of a phone
    # screen. It was a separate "interface style" switch until Alex asked for it to be two themes in this list.
    ("soft-light", "Мягкий — светлый", "#f2f3f7"),
    ("soft-dark", "Мягкий — тёмный", "#0f1115"),
)
# Theme ids the site used to offer (palettes of editor colour schemes, retired 2026-12-22) and the mode each one
# becomes, so a stored choice keeps working. The same table is in assets/user-data.js (THEME_ALIAS) for settings
# that arrive from the account; tests/py/test_themes.py keeps the two equal.
THEME_ALIASES = {
    "dracula": "neural",
    "catppuccin-mocha": "neural",
    "nord": "cryo",
    "one-dark": "cryo",
    "tokyo-night": "blue-horizon",
    "github-dark": "blue-horizon",
    "solarized-dark": "pcb",
    "github-light": "daylight",
}
# The GitHub Pages copy forwards every visitor to the server, same page, and carries this browser's study data
# (progress, notes, bookmarks, settings, history, language) along once, in the URL fragment; the server side
# takes it in only where it has nothing yet. Runs before anything paints.
SITE_HOME = "https://learn.voron-cloud.uk"
MOVE_SKIP = ["uav-student:owner", "uav-student:settings-owner", "uav-student:sync-pending", "uav-student:userdata-sync",
             "uav-student:resumed"]
SITE_MOVE = ("<script>/* GitHub Pages copy -> " + SITE_HOME + " (docs/DEPLOY-VPS.md) */"
             "(function(){try{if(location.hostname!=='irreligious86.github.io')return;"
             "var to='" + SITE_HOME + "'+location.pathname.replace(/^\\/UAV-Education/,'')+location.search,h=location.hash,"
             "skip=" + json.dumps(MOVE_SKIP, separators=(",", ":")) + ",d={},n=0;"
             "if(!localStorage.getItem('uav-moved')){for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);"
             "if(/^uav-/.test(k)&&skip.indexOf(k)<0&&k.indexOf('exam-draft')<0){d[k]=localStorage.getItem(k);n++}}"
             "if(n){var p=btoa(unescape(encodeURIComponent(JSON.stringify(d))));if(p.length<1500000)h='#uav-import='+p}"
             "localStorage.setItem('uav-moved','1')}"
             "location.replace(to+h)}catch(e){}})();"
             "(function(){try{var m=/^#uav-import=(.+)$/.exec(location.hash);if(!m)return;"
             "var d=JSON.parse(decodeURIComponent(escape(atob(m[1]))));"
             "Object.keys(d).forEach(function(k){if(/^uav-/.test(k)&&localStorage.getItem(k)===null)localStorage.setItem(k,d[k])});"
             "history.replaceState(null,'',location.pathname+location.search)}catch(e){}})();</script>")

# set the chosen theme before anything paints (assets/account-page.js writes it)
# Progress is shown to signed-in users only (Alex, 2026-12-04): before first paint, a page without a stored
# session is marked data-auth="guest" (CSS hides the progress UI); assets/account.js corrects it once it knows.
AUTH_BOOT = ("<script>/* guest or signed in, before first paint (assets/account.js keeps it current) */"
             "(function(){try{var u=false;for(var i=0;i<localStorage.length;i++){if(/^sb-.+-auth-token$/.test(localStorage.key(i))){u=true;break}}"
             "document.documentElement.setAttribute('data-auth',u?'user':'guest')}catch(e){}})();</script>")
# A page that does not know the theme wanted (the chosen one, or the newest default this browser has seen) was saved by the
# offline worker before that theme was published: it tells the worker (write_pwa, "outdated") and loads itself anew,
# once per tab and theme.
THEME_BOOT = ("<script>/* colour theme before first paint (account settings, assets/account-page.js) */"
              "(function(){try{var s=JSON.parse(localStorage.getItem('uav-student:settings')||'{}')||{},t=s.theme,"
              "ok=" + json.dumps({t[0]: t[2] for t in THEMES}, separators=(",", ":")) + ","
              "was=" + json.dumps(THEME_ALIASES, separators=(",", ":")) + ";"
              "if(/^soft-(light|dark)$/.test(s.skin)){t=s.theme=s.skin;delete s.skin;localStorage.setItem('uav-student:settings',JSON.stringify(s))}"
              "if(t&&was[t]){t=s.theme=was[t];localStorage.setItem('uav-student:settings',JSON.stringify(s))}"
              "if(!t){t=localStorage.getItem('uav-theme-default');t=was[t]||t;"
              "if(!t||ok[t])localStorage.setItem('uav-theme-default',t=document.documentElement.getAttribute('data-theme'))}"
              "if(ok[t]){document.documentElement.setAttribute('data-theme',t);"
              "var m=document.querySelector('meta[name=theme-color]');if(m)m.setAttribute('content',ok[t])}"
              "else{var w=navigator.serviceWorker&&navigator.serviceWorker.controller,c=new MessageChannel();"
              "if(w&&sessionStorage.getItem('uav-theme-reload')!==t){"
              "c.port1.onmessage=function(){sessionStorage.setItem('uav-theme-reload',t);location.reload()};"
              "w.postMessage('outdated',[c.port2])}}}catch(e){}})();</script>")


def csp_meta(*head: str) -> str:
    """The page's Content-Security-Policy: the browser runs the site's own script files and the inline scripts of
    `head`, nothing else (tests/py/test_csp.py, tests/e2e/csp.e2e.js). It stands in the page, not in Caddy's header
    (tools/vps/learn.caddy), because the hashes must change together with the scripts, and a merge does not update Caddy."""
    hashes = [base64.b64encode(hashlib.sha256(s.encode()).digest()).decode() for s in re.findall(r"<script>(.*?)</script>", "".join(head), re.S)]
    return ('<meta http-equiv="Content-Security-Policy" content="script-src ' + " ".join(["'self'"] + [f"'sha256-{h}'" for h in hashes])
            + "; object-src 'none'; base-uri 'none'\">")


def alternates_for(rel: str) -> dict[str, str]:
    """Relative URL of the same page in every language, as seen from the current language's page `rel`."""
    depth = rel.count("/")
    to_root = "../" * depth + up()
    return {l["code"]: to_root + (l["dir"] + "/" if l["dir"] else "") + rel for l in i18n.LANGS}


def i18n_script(a: str) -> str:
    cat = "" if i18n.lang() == i18n.SOURCE else f'\n  <script src="{a}assets/i18n/{i18n.lang()}.js"></script>'
    return f'{cat}\n  <script src="{a}assets/i18n.js"></script>'


def lang_switch(base: str = "") -> str:
    """Header controls for everyone, signed in or not: the language list (its own dropdown, Alex 2026-12-04) and the
    gear button with the colour theme and study options. assets/i18n.js switches and remembers the language,
    assets/app.js wires the settings, assets/user-data.js syncs them with the account."""
    cur = next(l for l in i18n.LANGS if l["code"] == i18n.lang())
    langs = "".join(
        f'<option value="{l["code"]}" lang="{l["htmlLang"]}"' + (" selected" if l is cur else "")
        + f'>{esc(l["short"])} · {esc(l["name"])}</option>'
        for l in sorted(i18n.LANGS, key=lambda l: LANG_ORDER.index(l["code"])))
    themes = "".join(f'<option value="{tid}">{esc(_(label))}</option>' for tid, label, _c in THEMES)
    # one checkbox per firmware, all ticked by default (Alex 23 Dec): the only place the choice is made. assets/fw-filter.js
    # keeps it in settings.firmwarePath (the one key the account's settings row allows for it) and reloads the page.
    fws = "".join(f'<label class="acc-check"><input type="checkbox" data-fw-toggle="{f}" checked> {FW_NAMES[f]}</label>' for f in FIRMWARES)
    return f"""
      <label class="site-lang"><span class="visually-hidden">{_("Язык")}</span><select data-lang-select aria-label="{_("Язык")}">{langs}</select></label>
      <details class="lang-switch site-settings"><summary class="gc-tag" data-state="ok" aria-label="{_("Настройки")}" title="{_("Настройки")}"><span aria-hidden="true">⚙</span></summary>
        <div class="site-settings__panel">
          <label class="site-settings__row site-settings__lang"><span class="gc-label gc-muted">{_("Язык")}</span><select data-lang-select>{langs}</select></label>
          <label class="site-settings__row"><span class="gc-label gc-muted">{_("Оформление")}</span><select data-setting="theme">{themes}</select></label>
          <fieldset class="site-settings__fw"><legend class="gc-label gc-muted">{_("Мои прошивки")}</legend>{fws}
            <p class="gc-muted site-settings__note">{_("Уроки снятых прошивок убираются со страниц. Общие уроки остаются всегда.")}</p>
            <p class="site-settings__apply"><button type="button" class="gc-tag" data-state="ok" data-fw-apply disabled>{_("Применить")}</button> <span class="gc-muted" data-fw-apply-note aria-live="polite"></span></p></fieldset>
          <label class="acc-check"><input type="checkbox" data-lesson-tips checked> {_("Показывать подсказки к ссылкам на уроки")}</label>
          <label class="acc-check"><input type="checkbox" data-setting="resumeOnOpen"> {_("Открывать курс сразу на уроке, где я остановился")}</label>
          <label class="acc-check user-only"><input type="checkbox" data-setting="notesPanel"> {_("Открывать панель конспекта на странице урока")}</label>
          <p class="gc-muted site-settings__note guest-only">{_("Ты без аккаунта: настройки и язык хранятся только в этом браузере. Войди в кабинет — и они будут с тобой на любом устройстве.")}</p>
          <p class="gc-muted site-settings__note user-only-note" data-setting-saved aria-live="polite">{_("Настройки и язык хранятся в твоём аккаунте и применяются на любом устройстве после входа.")}</p>
        </div>
      </details>"""


def load_curriculum() -> dict:
    return json.loads(CURRICULUM_PATH.read_text(encoding="utf-8"))


def build_model() -> dict:
    """Join manifest (articles by stack) and curriculum (tracks) into one module table."""
    manifest = i18n.tr_data(load_manifest())
    curriculum = i18n.tr_data(load_curriculum())

    stacks = []
    articles: dict[str, dict] = {}
    for sec in manifest["sections"]:
        stacks.append({"key": sec["sectionKey"], "title": sec["title"], "ids": [a["id"] for a in sec["articles"]]})
        for a in sec["articles"]:
            articles[a["id"]] = {**a, "stack": sec["sectionKey"], "stackTitle": sec["title"]}

    modules: dict[str, dict] = {}
    groups = []  # tracks + electives, in display order
    for kind, items in (("track", curriculum["tracks"]), ("elective", curriculum["electives"])):
        for t_index, t in enumerate(items):
            group = {**t, "kind": kind, "index": t_index, "moduleIds": []}
            for m in t["modules"]:
                art = articles.get(m["id"])
                status = art["status"] if art else "planned"
                if status == "draft":
                    continue
                modules[m["id"]] = {
                    **m,
                    "title": art["title"] if art else m["title"],
                    "status": status,
                    "group": t["id"],
                    "groupTitle": t["title"],
                    "groupKind": kind,
                    "articleMeta": art,
                }
                group["moduleIds"].append(m["id"])
            groups.append(group)

    # Articles that exist in the manifest but are not placed in the curriculum still get a page.
    for aid, art in articles.items():
        if aid not in modules and art["status"] != "draft":
            modules[aid] = {
                "id": aid, "title": art["title"], "level": art["level"], "hours": None,
                "prerequisites": [], "objectives": [], "lab": None, "stacks": [art["stack"]],
                "status": art["status"], "group": None, "groupTitle": None, "groupKind": None,
                "articleMeta": art,
            }
    paths = []
    for p in curriculum.get("paths", []):
        ordered = [mid for st in p["stages"] for mid in st["modules"] if mid in modules]
        paths.append({**p, "moduleIds": ordered})
    pdata = i18n.tr_data(json.loads(PROJECTS_SRC.read_text(encoding="utf-8"))) if PROJECTS_SRC.is_file() else {}
    projects = pdata.get("projects", [])
    return {"stacks": stacks, "modules": modules, "groups": groups, "curriculum": curriculum, "paths": paths,
            "projects": projects, "project_rubric": pdata.get("rubric", [])}


# ---------------------------------------------------------------- layout


def sec_attr(section: str) -> str:
    """data-section attribute: the course section whose hue the element takes (assets/site.css)."""
    return f' data-section="{esc(section)}"' if section else ""


FIRMWARES = ("betaflight", "inav", "ardupilot", "px4")   # the sections assets/fw-filter.js folds


FW_TAGS: dict[str, list[str]] = json.loads((ROOT / "data" / "firmware-tags.json").read_text(encoding="utf-8"))["lessons"]
FW_NAMES = {"betaflight": "Betaflight", "inav": "INAV", "ardupilot": "ArduPilot", "px4": "PX4"}


def fw_attr(tags) -> str:
    """data-fw attribute: the firmwares an element belongs to (data/firmware-tags.json). assets/fw-filter.js takes the
    element out of the page when none of them is ticked in the settings; no attribute = no firmware, always there."""
    tags = [tags] if isinstance(tags, str) else list(tags or [])
    tags = [t for t in tags if t in FIRMWARES]
    return f' data-fw="{" ".join(tags)}"' if tags else ""


def module_fw(m: dict) -> list[str]:
    return FW_TAGS.get(m["id"], [])


def module_section(m: dict) -> str:
    art = m.get("articleMeta") or {}
    return art.get("stack") or (m.get("stacks") or [""])[0]


# the site mark: a quadcopter seen from above, drawn in the current colour (assets/site.css .site-brand__mark)
BRAND_MARK = ('<svg class="site-brand__mark" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6">'
              '<path d="M7.5 7.5l9 9M16.5 7.5l-9 9"/><circle cx="5.5" cy="5.5" r="3.2"/><circle cx="18.5" cy="5.5" r="3.2"/>'
              '<circle cx="5.5" cy="18.5" r="3.2"/><circle cx="18.5" cy="18.5" r="3.2"/><rect x="10" y="10" width="4" height="4" fill="currentColor" stroke="none"/></svg>')


# Link cards (Facebook, Instagram, messengers): their robots read the page itself with no browser language, so the
# root home page, the address people share, describes the course in English, the default language (Alex, 22 Dec).
OG_LOCALE = {"ru": "ru_RU", "uk": "uk_UA", "en": "en_US"}
HOME_CARD_EN = "UAV engineering course: from flight physics to your own firmware and companion computers."


def layout(*, title: str, base: str, body: str, active: str, description: str = "", extra_head: str = "", section: str = "", subbar: str = "", home: bool = False, fw: str = "") -> str:
    nav_items = [
        ("course", f"{base}index.html", _("Курс")),
        ("ref", f"{base}ref/index.html", _("Справочник")),
        ("glossary", f"{base}pages/glossary.html", _("Глоссарий")),
        ("fails", f"{base}pages/fails.html", _("Фейлы")),
        ("search", f"{base}pages/search.html", _("Поиск")),
    ]   # progress, exams and the admin page live in the account area ("Кабинет", added by assets/account.js)
    current = ' aria-current="page"'
    nav = "\n".join(
        f'        <a href="{href}" data-nav="{key}"{current if key == active else ""}>{label}</a>'
        for key, href, label in nav_items
    )
    full_title = SITE_TITLE if title == SITE_TITLE else f"{title} — {SITE_TITLE}"
    a = base + up()   # shared assets live at the repository root, above the language tree
    L = i18n.BY_CODE[i18n.lang()]
    desc = description or _('Инженерный курс по БПЛА: от физики полёта до своих прошивок и бортовых компьютеров.')
    card_lang = L["code"]
    if home and card_lang == i18n.SOURCE:
        desc, card_lang = HOME_CARD_EN, DEFAULT_LANG
    card = (f'\n  <meta property="og:type" content="website">\n  <meta property="og:site_name" content="{SITE_TITLE}">'
            f'\n  <meta property="og:title" content="{esc(full_title)}">\n  <meta property="og:description" content="{esc(desc)}">'
            f'\n  <meta property="og:locale" content="{OG_LOCALE[card_lang]}">'
            + "".join(f'\n  <meta property="og:locale:alternate" content="{OG_LOCALE[c]}">' for c in LANG_ORDER if c != card_lang)
            + '\n  <meta name="twitter:card" content="summary">')
    return f"""<!doctype html>
<html lang="{L['htmlLang']}" data-theme="{THEMES[0][0]}" data-lang="{L['code']}">
<head>
  <meta charset="utf-8">
  {csp_meta(SITE_MOVE, THEME_BOOT, AUTH_BOOT, LANG_REDIRECT, extra_head)}
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{esc(full_title)}</title>
  <meta name="description" content="{esc(desc)}">{card}
  <link rel="icon" href="{a}assets/favicon.svg" type="image/svg+xml">
  <link rel="manifest" href="{a}manifest.webmanifest">
  <meta name="theme-color" content="{THEMES[0][2]}">
  {SITE_MOVE}
  {THEME_BOOT}{AUTH_BOOT}{lang_head(a)}
  <link rel="stylesheet" href="{a}{GC}/ground-control.css">
  <link rel="stylesheet" href="{a}assets/site.css">
  <script src="{a}{GC}/ground-control.js" defer></script>{i18n_script(a)}
  <script src="{a}assets/progress-store.js" defer></script>
  <script src="{a}assets/backend-config.js" defer></script>
  <script src="{a}assets/account.js" defer></script>
  <script src="{a}assets/grading.js" defer></script>
  <script src="{a}assets/fw-filter.js" defer></script>
  <script src="{a}assets/app.js" defer></script>
  <script src="{a}assets/lesson-ref.js" defer></script>
  <script src="{a}assets/uav-quiz.js" defer></script>
  <script src="{a}assets/uav-tasks.js" defer></script>
  <script src="{a}assets/offline.js" defer></script>
  <script src="{a}assets/history.js" defer></script>
  <script src="{a}assets/user-data.js" defer></script>
  <script src="{a}assets/notes.js" defer></script>
  <script src="{a}assets/nav.js" defer></script>{extra_head}
</head>
<body class="gc-root{' page-lesson' if '<article class="module"' in body else ' page-wide'}{' has-lessonbar' if subbar else ''}" data-base="{base}" data-root="{a}"{sec_attr(section)}{f' data-fw-page="{esc(fw)}"' if fw else ""}>
  <header class="site-header">
    <div class="gc-container site-header__inner">
      <a class="site-brand" href="{base}pages/about.html" title="{_("О курсе")}">{BRAND_MARK}<span class="site-brand__name">{SITE_TITLE}</span></a>
      <nav class="gc-nav" aria-label="{_('Разделы сайта')}">
{nav}
      </nav>
      <button type="button" class="quick-open" data-quick-open hidden aria-label="{_('Перейти к уроку по названию')}" title="{_('Перейти к уроку по названию (клавиша /)')}"><span aria-hidden="true">⌕</span><span class="quick-open__label">{_('Перейти к уроку')}</span><kbd aria-hidden="true">/</kbd></button>{lang_switch(base)}
    </div>
  </header>
{subbar}  <main class="gc-container site-main">
{body}
  </main>
  <footer class="gc-container site-footer gc-muted">
    <p>{_('Открытый курс')} · <a href="{REPO_URL}">{_('проект на GitHub')}</a><span data-staff-only hidden> · <a href="{ROADMAP_URL}">{_('план развития')}</a> · <a href="{a}curriculum/curriculum.html">{_('для разработчика')}</a> · <a href="{a}curriculum/growth.html">{_('рост курса')}</a></span> · © 2026 <a href="https://github.com/irreligious86">irreligious86</a> · CC BY-NC-SA 4.0</p>
  </footer>
</body>
</html>
"""


def level_tag(level: str) -> str:
    label = _(LEVEL_LABELS.get(level, level))
    return f'<span class="gc-tag" title="{esc(label)}">{esc(level)}</span>'


def status_tag(status: str) -> str:
    if status == "planned":
        return f'<span class="gc-tag" data-state="caution">{_("СКОРО")}</span>'
    return ""


def hours_text(h) -> str:
    if h is None:
        return ""
    h = float(h)
    return _("~{h} ч", h=int(h) if h.is_integer() else h)


# ---------------------------------------------------------------- home: course map


def module_row(m: dict, n: int, base: str, path_id: str | None = None, shared: bool = False) -> str:
    planned = m["status"] == "planned"
    tags = [level_tag(m["level"])]
    if shared:
        tags.append(f'<span class="gc-tag" title="{_("Общий модуль: засчитывается во всех путях, где он есть")}">{_("общий")}</span>')
    if m.get("optional"):   # data/curriculum.json: a module the track's goal does not need (audit A-007)
        tags.append(f'<span class="gc-tag" data-state="caution" title="{_("Не нужен для цели трека: пройди, если тема твоя (цифровое видео, свои виджеты, телеметрия, съёмка)")}">{_("по выбору")}</span>')
    q = f"?path={esc(path_id)}" if path_id else ""
    if m.get("hours"):
        tags.append(f'<span class="gc-tag">{hours_text(m["hours"])}</span>')
    if planned:
        tags.append(status_tag("planned"))
    tags.append(DONE_BADGE)
    sec_title = (m.get("articleMeta") or {}).get("stackTitle")
    if sec_title:
        tags.insert(0, f'<span class="gc-tag sec-chip"{sec_attr(module_section(m))}>{esc(sec_title)}</span>')
    if module_section(m) not in FIRMWARES:   # a shared lesson says which firmwares it touches; a firmware's own lesson has its section chip
        tags[1:1] = [f'<span class="gc-tag fw-chip">{FW_NAMES[f]}</span>' for f in module_fw(m)]
    return f"""          <li class="track-module{' track-module--planned' if planned else ''}" data-module-id="{esc(m['id'])}"{sec_attr(module_section(m))}{fw_attr(module_fw(m))}>
            <span class="track-module__num">{n:02d}</span>
            <a class="track-module__title" href="{base}m/{esc(m['id'])}.html{q}">{esc(m['title'])}</a>
            <span class="track-module__tags">{''.join(tags)}</span>
          </li>"""



def route_chart(legs: list[tuple[str, str, str, str, list[str]]], label: str, code: str) -> str:
    """The chart of a hub page: one cell per leg (track or path stage) with its number, name, a line of facts and the
    reader's progress, linked to the leg's section. legs: (anchor, number, name, facts, published module ids).
    code: the console's short name for a leg (MSN for a track, STG for a path stage), shown over the number."""
    cells = "\n".join(
        f'        <li><a class="route__leg" href="#{esc(anchor)}"><span class="route__n" data-code="{code}">{esc(n)}</span><span class="route__name">{esc(name)}</span>'
        f'<span class="route__meta gc-muted">{esc(facts)}</span>'
        f'<span class="gc-progress" aria-hidden="true" data-progress-of="{esc(",".join(ids))}" style="--gc-value: 0%"></span></a></li>'
        for anchor, n, name, facts, ids in legs)
    return f"""    <nav class="route" aria-label="{label}">
      <ol class="route__legs">
{cells}
      </ol>
    </nav>"""


def published_ids(module_ids: list[str], model: dict) -> list[str]:
    return [i for i in module_ids if i in model["modules"] and model["modules"][i]["status"] == "published"]


def render_group(g: dict, model: dict, base: str) -> str:
    mods = [model["modules"][i] for i in g["moduleIds"]]
    published_ids = [m["id"] for m in mods if m["status"] == "published"]
    total_h = sum(float(m.get("hours") or 0) for m in mods)
    code = f'<b class="track__code" aria-hidden="true">{"MSN-%02d" % g["index"] if g["kind"] == "track" else "OPT"}</b> '
    kicker = code + (
        _("Трек {n}", n=g["index"]) + f' · {esc(g.get("level", ""))} · {esc(g.get("audience", ""))}'
        if g["kind"] == "track"
        else _("Электив")
    )
    rows = "\n".join(module_row(m, i, base) for i, m in enumerate(mods, start=1))
    capstone = ""
    if g.get("capstone"):
        c = g["capstone"]
        capstone = f"""
        <a class="gc-card capstone-card" href="{base}cap/{esc(c['id'])}.html" data-module-id="{esc(c['id'])}">
          <p class="gc-label gc-muted">{_("Итоговый проект")}</p>
          <strong>{esc(c['title'])}</strong>
          <div class="gc-muted">{_("Результат:")} {esc(c['result'])}</div>
          <div class="gc-card__meta">{DONE_BADGE}</div>
        </a>"""
    goal = f'\n        <p class="track__goal">{esc(g["goal"])}</p>' if g.get("goal") else ""
    qual_link = (f'\n        <p class="track__control"><a href="{base}pages/qualification.html?dir=engineer">{_("Практическая квалификация")}</a> <span class="gc-muted">{_("— приёмка итоговых проектов: обязательные пункты, рубрика, защита")}</span></p>'
                 if g["id"] == "engineer" else "")
    return f"""      <section class="track gc-panel" id="track-{esc(g['id'])}" aria-labelledby="track-{esc(g['id'])}-title">
        <p class="gc-label gc-muted track__kicker"><span>{kicker}</span> <a class="track__up" href="#tracks">↑ {_("к карте")}</a></p>
        <h2 class="gc-title" id="track-{esc(g['id'])}-title">{esc(g['title'])}</h2>{goal}
        <div class="track__stats gc-muted">
          <span>{_("{n} модулей", n=len(mods))} · {hours_text(total_h)}</span>
          <span data-progress-label="{esc(','.join(published_ids))}"></span>
        </div>
        <div class="gc-progress" role="progressbar" aria-label="{_("Пройдено в треке «{t}»", t=esc(g['title']))}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" data-progress-of="{esc(','.join(published_ids))}" style="--gc-value: 0%"></div>
        <ol class="track__modules">
{rows}
        </ol>{capstone}
        <p class="track__control"><a href="{base}pages/control.html?block={esc(g['id'])}">{_("Контрольный тест блока")}</a> <span class="gc-muted">{_("— вопросы из всех модулей трека, самопроверка")}</span></p>{qual_link}
      </section>"""


def path_step_count(p: dict) -> int:
    """The one place a path's step count comes from: home cards, path pages, lesson pagers and app.js all agree."""
    return len(p["moduleIds"])


def path_steps_attr(p: dict, model: dict) -> str:
    """id|published|title of every step, in path order — read by app.js for «Продолжить». All steps are listed so
    the position and total match the path page («шаг i из n»); only published steps can be the next one."""
    return esc(";;".join(f"{m['id']}|{1 if m['status'] == 'published' else 0}|{m['title']}" for m in (model["modules"][i] for i in p["moduleIds"])))


def render_path_card(p: dict, model: dict, base: str) -> str:
    mods = [model["modules"][i] for i in p["moduleIds"]]
    pub = [m["id"] for m in mods if m["status"] == "published"]
    return f"""        <a class="gc-card path-card" href="{base}path/{esc(p['id'])}.html" data-path-card="{esc(p['id'])}"{fw_attr(p['id'])}>
          <p class="gc-label gc-muted">{_("По прошивке")}</p>
          <strong>{esc(p['title'])}</strong>
          <div class="gc-muted">{esc(p['subtitle'])}</div>
          <div class="path-card__continue gc-muted" data-path-continue="{esc(p['id'])}" data-path-steps="{path_steps_attr(p, model)}" hidden></div>
          <div class="gc-card__meta"><span class="gc-tag" data-path-total="{path_step_count(p)}">{_("{n} шагов", n=path_step_count(p))}</span><span class="gc-tag" data-progress-label="{esc(','.join(pub))}" data-fw-all></span></div>
          <div class="gc-progress" role="progressbar" aria-label="{_("Прогресс по пути {t}", t=esc(p['title']))}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" data-progress-of="{esc(','.join(pub))}" data-fw-all style="--gc-value: 0%"></div>
        </a>"""


def shared_module_ids(model: dict) -> set:
    """Modules that appear in more than one firmware path."""
    seen, shared = set(), set()
    for p in model["paths"]:
        for mid in p["moduleIds"]:
            (shared if mid in seen else seen).add(mid)
    return shared


def render_path(p: dict, model: dict) -> str:
    base = "../"
    mods = [model["modules"][i] for i in p["moduleIds"]]
    pub = [m["id"] for m in mods if m["status"] == "published"]
    shared = shared_module_ids(model)
    n = 0
    stages = []
    legs = []
    for k, st in enumerate(p["stages"], start=1):
        rows = []
        for mid in st["modules"]:
            if mid not in model["modules"]:
                continue
            n += 1
            m = model["modules"][mid]
            rows.append(module_row(m, n, base, path_id=p["id"], shared=mid in shared))
        legs.append((f"stage-{k}", f"{k:02d}", st["title"], _("{n} шагов", n=len(rows)), published_ids(st["modules"], model)))
        stages.append(f"""      <section class="track gc-panel" id="stage-{k}">
        <p class="gc-label gc-muted track__kicker"><span><b class="track__code" aria-hidden="true">STG-{k:02d}</b> {_("Этап")} {k}</span> <a class="track__up" href="#stages">↑ {_("к карте")}</a></p>
        <h2 class="gc-title">{esc(st['title'])}</h2>
        <ol class="track__modules">
{chr(10).join(rows)}
        </ol>
      </section>""")
    caps = []
    for cid in p.get("capstones", []):
        g = next((g for g in model["groups"] if g.get("capstone", {}).get("id") == cid), None)
        if g:
            c = g["capstone"]
            caps.append(f'<a class="gc-card capstone-card" href="{base}cap/{esc(cid)}.html" data-module-id="{esc(cid)}"><p class="gc-label gc-muted">{_("Итоговый проект")}</p><strong>{esc(c["title"])}</strong><div class="gc-muted">{esc(c["result"])}</div><div class="gc-card__meta">{DONE_BADGE}</div></a>')
    caps_html = (f'<h2 class="gc-title section-title">{_("Итоговые проекты")}</h2>{"".join(caps)}'
                 f'<p class="track__control"><a href="{base}pages/qualification.html?dir={esc(p["id"])}">{_("Практическая квалификация")}</a> <span class="gc-muted">{_("— приёмка итоговых проектов: обязательные пункты, рубрика, защита")}</span></p>') if caps else ""
    body = f"""    <p class="gc-breadcrumb"><a href="{base}index.html">{_("Курс")}</a><span>{_("Путь: {t}", t=esc(p['title']))}</span></p>
    <section class="home-hero">
      <p class="gc-label gc-muted sheet-code">UAV-EDU // ROUTE {esc(p['id']).upper()}</p>
      <h1 class="gc-display">{esc(p['title'])}</h1>
      <p class="home-hero__lead">{esc(p['goal'])}</p>
      <div class="home-hero__stats"><span class="gc-tag" data-path-total="{path_step_count(p)}">{_("{n} шагов", n=path_step_count(p))}</span></div>
      <p class="gc-label gc-muted progress-ui">{_("Твой прогресс")} <span data-progress-label="{esc(','.join(pub))}" data-fw-all></span></p>
      <div class="gc-progress" role="progressbar" aria-label="{_("Прогресс по пути")}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" data-progress-of="{esc(','.join(pub))}" data-fw-all style="--gc-value: 0%"></div>
      <p class="path-continue"><a class="gc-card" data-path-continue="{esc(p['id'])}" data-path-steps="{path_steps_attr(p, model)}" hidden></a></p>
      <p class="gc-muted home-hero__note">{_("Иди по порядку: каждый шаг опирается на предыдущие. Модули с тегом «общий» входят и в другие пути — пройденный один раз, такой модуль засчитан везде. Открывай уроки отсюда: тогда кнопки «назад/дальше» ведут по шагам именно этого пути.")}</p>
    </section>
    <h2 class="gc-title section-title" id="stages">{_("Этапы")}</h2>
{route_chart(legs, _("Этапы"), "STG")}
{chr(10).join(stages)}
    {caps_html}"""
    return layout(title=_("Путь {t}", t=p['title']), base=base, body=body, active="course", description=p["goal"],
                  fw=p["id"] if p["id"] in FIRMWARES else "")


def course_map(model: dict, base: str) -> str:
    """The course at a glance (Alex 23 Dec): one shared base, then two ways through the same lessons — by firmware
    (four paths) or by skill (the tracks in order) — and the practice that closes it. Every cell is a link.
    A firmware's cell carries data-fw, so a switched-off firmware leaves the picture too (assets/fw-filter.js)."""
    tracks = [g for g in model["groups"] if g["kind"] == "track"]
    first, rest = tracks[0], tracks[1:]
    home = f"{base}index.html"
    fws = "".join(
        f'<a class="gc-card cmap__node cmap__node--fw" href="{base}path/{esc(p["id"])}.html"{sec_attr(p["id"])}{fw_attr(p["id"])}>'
        f'<strong>{esc(p["title"])}</strong> <span>{esc(p["subtitle"])}</span> '
        f'<span class="cmap__meta">{_("{n} шагов", n=path_step_count(p))}</span></a>' for p in model["paths"])
    skills = "".join(
        f'<li><a class="gc-card cmap__node cmap__node--step" href="{home}#track-{esc(g["id"])}"><b>{g["index"] + 1:02d}</b> '
        f'<strong>{esc(g["title"])}</strong> <span class="cmap__meta">{esc(g.get("level", ""))}</span></a></li>' for g in rest)
    n_caps = sum(1 for g in model["groups"] if g.get("capstone"))
    return f"""    <figure class="cmap" aria-label="{_("Как устроен курс")}">
      <div class="cmap__row">
        <p class="cmap__label"><b>1</b> {_("Основа — нужна всем")}</p>
        <a class="gc-card cmap__node cmap__node--base" href="{home}#track-{esc(first["id"])}"><strong>{esc(first["title"])}</strong>
          <span>{esc(first.get("goal", ""))}</span> <span class="cmap__meta">{esc(first.get("level", ""))} · {_("{n} модулей", n=len(first["moduleIds"]))}</span></a>
      </div>
      <div class="cmap__row cmap__row--fork">
        <p class="cmap__label"><b>2</b> {_("Дальше — одним из двух способов")}</p>
        <div class="cmap__fork">
          <section class="cmap__way"><h3>{_("По прошивке")}</h3>
            <p>{_("Выбираешь свою прошивку и идёшь по шагам к результату: аппарат настроен и летает.")}</p>
            <div class="cmap__fws">{fws}</div></section>
          <p class="cmap__or" aria-hidden="true">{_("или")}</p>
          <section class="cmap__way"><h3>{_("По навыкам")}</h3>
            <p>{_("Идёшь по трекам подряд, все прошивки вперемешку: чтобы понимать, а не только настраивать.")}</p>
            <ol class="cmap__steps">{skills}</ol></section>
        </div>
        <p class="cmap__note">{_("Уроки одни и те же: пройденный засчитывается и в пути, и в треке.")}</p>
      </div>
      <div class="cmap__row">
        <p class="cmap__label"><b>3</b> {_("Закрепи практикой")}</p>
        <div class="cmap__ends">
          <a class="gc-card cmap__node" href="{base}projects/index.html"><strong>{_("Проекты")}</strong> <span class="cmap__meta">{_("{n} программных проектов", n=len(model.get("projects", [])))}</span></a>
          <a class="gc-card cmap__node" href="{home}#tracks"><strong>{_("Итоговые проекты треков")}</strong> <span class="cmap__meta">{n_caps}</span></a>
          <a class="gc-card cmap__node" href="{base}pages/qualification.html"><strong>{_("Практическая квалификация")}</strong> <span class="cmap__meta">{_("зачёт по делу")}</span></a>
        </div>
      </div>
    </figure>"""


def render_about(model: dict) -> str:
    """What the course is and how to use it: the page the site mark leads to (Alex 23 Dec). The "Курс" tab is the map."""
    base = "../"
    where = "".join(f'<li><a href="{href}">{label}</a> — {text}</li>' for href, label, text in (
        ("../index.html", _("Курс"), _("карта: пути по прошивкам, треки по навыкам и твой прогресс.")),
        ("../ref/index.html", _("Справочник"), _("те же уроки, разложенные по прошивкам и стекам, плюс чек-листы, формулы и карточки настройки.")),
        ("glossary.html", _("Глоссарий"), _("термины с короткими определениями и ссылкой на урок, где термин разобран.")),
        ("fails.html", _("Журнал фейлов"), _("симптом → причина → исправление: искать, когда что-то пошло не так.")),
        ("search.html", _("Поиск"), _("по всему тексту уроков: параметр, термин или симптом своими словами.")),
        ("account.html", _("Кабинет"), _("прогресс, закладки, конспекты и экзамены; с аккаунтом они есть на любом устройстве.")),
    ))
    body = f"""    <p class="gc-breadcrumb"><a href="../index.html">{_("Курс")}</a><span>{_("О курсе")}</span></p>
    <h1 class="gc-display">{_("О курсе")}</h1>
    <p class="module-lead">{_("От «почему он летает» до настройки по логам, автономных миссий и своего кода на борту.")}</p>
    <p><a class="gc-tag" data-state="ok" href="../index.html">{_("Открыть карту курса")} →</a></p>
    <h2 class="gc-title section-title">{_("Как устроен курс")}</h2>
{course_map(model, base)}
    <div class="gc-prose module-body about">
      <h2>{_("Как учиться")}</h2>
      <p>{_("Курс рассчитан на самостоятельное прохождение: наставника и проверяющего нет, весь процесс — на этих страницах. Цикл одного модуля: теория → практика по шагам → самопроверка по критериям в конце практики (число, лог или тест, которые ты получаешь сам) → квиз → расчётные задачи → чек-лист. Модуль отмечаешь пройденным ты сам, когда сошлись критерии и пройдены квиз и задачи. Итоговый проект пути проверяешь по его критериям готовности, автотестам и рубрике самооценки.")}</p>
      <p>{_("Пути по прошивкам независимы: можно идти по нескольким параллельно в своём темпе — у каждого свой прогресс и своя кнопка «Продолжить». Общие модули засчитываются во всех путях сразу.")}</p>
      <h2>{_("Свои прошивки")}</h2>
      <p>{_("В настройках (значок ⚙ вверху справа) отметь прошивки, которые изучаешь. Уроки остальных прошивок уберутся со страниц, общие уроки останутся. Урок, который касается двух прошивок, остаётся, пока отмечена хотя бы одна из них.")}</p>
      <h2>{_("Что где лежит")}</h2>
      <ul>{where}</ul>
    </div>"""
    return layout(title=_("О курсе"), base=base, body=body, active="about")


def render_home(model: dict) -> str:
    base = ""
    tracks = [g for g in model["groups"] if g["kind"] == "track"]
    electives = [g for g in model["groups"] if g["kind"] == "elective"]
    all_published = [m["id"] for m in model["modules"].values() if m["status"] == "published"]
    core = [i for g in tracks for i in g["moduleIds"]]
    legs = [(f"track-{g['id']}", f"{g['index']:02d}", g["title"],
             f'{g.get("level", "")} · ' + _("{n} модулей", n=len(g["moduleIds"])), published_ids(g["moduleIds"], model)) for g in tracks]
    cap = model["curriculum"].get("capstoneElective")
    backlog = ", ".join(model["curriculum"].get("backlogTopics", []))
    body = f"""    <a class="gc-card resume-card" data-resume hidden></a>
    <section class="home-hero">
      <p class="gc-label gc-muted sheet-code">UAV-EDU // MISSION CONTROL</p>
      <h1 class="gc-display">{_("Инженерный курс по БПЛА")}</h1>
      <p class="home-hero__lead">{_("От «почему он летает» до настройки по логам, автономных миссий и своего кода на борту.")}
      {_('Выбери прошивку и иди по шагам от простого к сложному — или пройди инженерный путь по трекам. Нужна конкретная тема — <a href="pages/search.html">поиск</a> или <a href="ref/index.html">справочник</a>.')}</p>
      <p><a class="gc-tag home-hero__3d" data-state="ok" href="pages/course-3d.html">{_("Структура курса в 3D")} →</a></p>
      <div class="home-hero__stats">
        <span class="gc-tag">{_("Модулей: {n} ({c} в ядре + {e} по выбору)", n=len(model["modules"]), c=len(core), e=len(model["modules"]) - len(core))}</span>
      </div>
      <p class="gc-label gc-muted progress-ui">{_("Твой прогресс")} <span data-progress-label="{esc(','.join(all_published))}"></span></p>
      <div class="gc-progress" role="progressbar" aria-label="{_("Твой прогресс по курсу")}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" data-progress-of="{esc(','.join(all_published))}" style="--gc-value: 0%"></div>
      <p class="gc-muted home-hero__note progress-ui">{_("Прогресс хранится в аккаунте")} · <a href="pages/progress.html">{_("подробная ведомость")}</a></p>
      <p class="gc-muted home-hero__note guest-only"><a href="pages/account.html">{_("Войди в кабинет")}</a>{_(", чтобы видеть свой прогресс, закладки и конспекты на любом устройстве.")}</p>
    </section>

    <section class="choose" aria-labelledby="choose-title">
      <h2 class="gc-title" id="choose-title">{_("Пути по прошивкам")}</h2>
      <p class="gc-muted"><a href="pages/about.html">{_("Как устроен курс и как учиться")} →</a></p>
      <div class="gc-grid path-grid">
{chr(10).join(render_path_card(p, model, base) for p in model["paths"])}
      </div>
      <a class="gc-card choose__tracks" href="#tracks">
        <p class="gc-label gc-muted">{_("По навыкам")}</p>
        <strong data-track-total="{len(tracks)}">{_("Инженерный путь: {n} треков от физики до своего кода", n=len(tracks))}</strong>
        <div class="gc-muted">{_("Все прошивки вперемешку, по росту сложности. Для тех, кто хочет понимать, а не только настраивать.")}</div>
      </a>
      <a class="gc-card choose__tracks" href="projects/index.html">
        <p class="gc-label gc-muted">{_("Практика в коде")}</p>
        <strong>{_("Проекты: ПО для БАС — {n} программных проектов", n=len(model.get("projects", [])))}</strong>
        <div class="gc-muted">{_("Веб-GCS, сервис логов, CI для флота, компоненты MAVLink, зрение в симуляторе. Каждый может заменить итоговый проект трека.")}</div>
      </a>
    </section>

    <h2 class="gc-title section-title" id="tracks">{_("По навыкам: треки")}</h2>
    <p class="fw-status" data-fw-status hidden></p>
{route_chart(legs, _("Треки"), "MSN")}

{chr(10).join(render_group(g, model, base) for g in tracks)}

    <h2 class="gc-title section-title">{_("Элективы")}</h2>
    <p class="gc-muted">{_("Необязательные ветки: другие прошивки на тех же принципах.")}</p>
{chr(10).join(render_group(g, model, base) for g in electives)}

    <section class="gc-panel">
      <p class="gc-label gc-muted">{_("Дальше")}</p>
      <p>{_("Итоговый проект-электив:")} <strong>{esc(cap['title'] if cap else '')}</strong>.</p>
      <p class="gc-muted">{_("Темы в бэклоге:")} {esc(backlog)}.</p>
    </section>"""
    redirect = """
  <script>
    // Old single-page links (index.html#bf-filters) -> module pages.
    (function () {
      var ids = %s;
      var h = decodeURIComponent(location.hash.slice(1));
      if (h && ids.indexOf(h) !== -1) location.replace("m/" + h + ".html");
    })();
  </script>""" % json.dumps(sorted(model["modules"]))
    return layout(title=SITE_TITLE, base=base, body=body, active="course", extra_head=redirect, home=True)


# ---------------------------------------------------------------- module page


def render_references(refs_body: str, fm: str | None) -> str:
    items = parse_pipe_references(refs_body)
    if not items and fm:
        items = parse_yaml_references(fm)
    lis = []
    for title, url, tier in items:
        if not url:
            continue
        state = ' data-state="info"' if tier.lower().startswith("primary") else ""
        lis.append(
            f'<li><a href="{esc(url)}" target="_blank" rel="noopener noreferrer">{esc(title)}</a> '
            f'<span class="gc-tag"{state}>{esc(tier)}</span></li>'
        )
    return "<ul class=\"refs\">" + "".join(lis) + "</ul>" if lis else ""


def render_checklist(block: str, mid: str) -> str:
    lines = [ln.strip()[2:].strip() for ln in block.splitlines() if ln.strip().startswith("- ")]
    if not lines:
        return ""
    items = "".join(
        f'<li><label><input type="checkbox" data-check-id="{esc(mid)}:{i}"><span>{format_inline(t)}</span></label></li>'
        for i, t in enumerate(lines)
    )
    return f'<ul class="gc-checklist">{items}</ul>'


def yaml_id_list(fm: str | None, key: str) -> list[str]:
    """Read a simple YAML list (inline [a, b] or '- a' lines) from front matter."""
    if not fm:
        return []
    out: list[str] = []
    collecting = False
    for line in fm.splitlines():
        stripped = line.strip()
        if stripped.startswith(f"{key}:"):
            inline = stripped[len(key) + 1 :].strip()
            if inline.startswith("[") and inline.endswith("]"):
                out += [x.strip().strip("'\"") for x in inline[1:-1].split(",") if x.strip()]
                break
            collecting = True
            continue
        if collecting:
            if stripped.startswith("- "):
                out.append(stripped[2:].strip().strip("'\""))
            elif stripped and not stripped.startswith("#"):
                break
    return out



def module_hero(m: dict, base: str) -> str:
    """Lesson header image (docs/LESSON-IMAGES.md). The file is a line-art mask with no colour of its own, so
    the page paints it with the section hue and it fits every theme; the credit line is required by the licence."""
    art = m.get("articleMeta")
    if not art:
        return ""
    # the alt text and the caption are prose, so they come from the lesson in the language being built; a language
    # whose translation has no image block yet still gets the picture, with the source's words (Alex, 2026-12-07:
    # the English page was showing the Russian caption)
    path = ROOT / art["sourceFile"]
    block = None
    for text in (localized_text(path), path.read_text(encoding="utf-8")):
        block = re.search(r"^image:[ \t]*\n((?:[ \t]+\S.*\n?)+)", parse_front_matter(text) or "", flags=re.M)
        if block:
            break
    if not block:
        return ""
    v: dict[str, str] = {}
    for line in block.group(1).splitlines():
        key, sep, val = line.strip().partition(":")
        if sep:
            v[key.strip()] = val.strip().strip("\"'")
    src = v.get("src", "")
    if not src or not (ROOT / "assets" / "img" / "lessons" / src).is_file():
        return ""
    # the drawing is a derivative of the photo, so the credit names the photo and keeps its licence; a render from
    # tools/img/render3d is the course's own work and names its scene file instead (kind: render)
    if v.get("kind") in ("render", "scene"):
        credit = (f'<a href="{esc(v.get("source_url", ""))}">{_("рендер курса")}</a>, '
                  f'<a href="{esc(v.get("license_url", ""))}">{esc(v.get("license", ""))}</a>')
    else:
        credit = (f'{_("по фотографии")} <a href="{esc(v.get("source_url", ""))}">{esc(v.get("author", ""))}</a>, '
                  f'<a href="{esc(v.get("license_url", ""))}">{esc(v.get("license", ""))}</a>')
    # a render is a duotone (outline in alpha, shading in grey; make_hero_mask.py --silhouette), painted by its own rule
    duo = " lesson-hero__art--duo" if v.get("kind") == "render" else ""
    # a scene is a toned photograph (make_scene_band.py); <name>-accent.webp holds the parts that keep their own colour
    accent = ""
    if v.get("kind") == "scene":
        duo = " lesson-hero__art--scene"
        extra = Path(src).stem + "-accent.webp"
        if (ROOT / "assets" / "img" / "lessons" / extra).is_file():
            accent = f";--hero-accent:url({base}{up()}assets/img/lessons/{esc(extra)})"
    # The credit is folded behind a small mark in the corner (Alex, 2026-12-07: the caption line under the picture
    # takes space from the lesson). It stays in the page and one tap away, because CC BY-SA requires the author to
    # be named — hiding the line is allowed, dropping the attribution is not.
    return (f'<figure class="lesson-hero">'
            f'<div class="lesson-hero__art{duo}" style="--hero:url({base}{up()}assets/img/lessons/{esc(src)}){accent}"'
            f' role="img" aria-label="{esc(v.get("alt", ""))}"></div>'
            f'<div class="lesson-hero__grid"></div><div class="lesson-hero__fade"></div>'
            f'<figcaption class="lesson-hero__credit"><details><summary title="{_("Об изображении")}"'
            f' aria-label="{_("Об изображении")}"></summary>'
            f'<span>{esc(v.get("caption", ""))} · {credit}</span></details></figcaption></figure>')

_TOPIC_LINKS: dict = {}


def topic_links(model: dict) -> dict:
    """Authored links between lessons, from the source front matter: {id: {"related": [...], "next": [...],
    "back": [...]}}. "back" are the lessons that list this one in their related or next but are not listed here,
    fewest inbound links first, so a lesson nobody else points to is shown before well-linked ones (plan slot 90:
    every lesson gets an inbound link; scripts/check_navigation.py checks the built pages). The model is built from
    the Russian source front matter only, so the English and Ukrainian pages show the same links in the same order."""
    key = id(model)
    if key in _TOPIC_LINKS:
        return _TOPIC_LINKS[key]
    mods = model["modules"]
    out: dict = {}
    for i, m in mods.items():
        art = m.get("articleMeta")
        fm = parse_front_matter((ROOT / art["sourceFile"]).read_text(encoding="utf-8")) if art else None
        nxt = list(dict.fromkeys(x for x in yaml_id_list(fm, "next") if x in mods and x != i))
        rel = list(dict.fromkeys(x for x in yaml_id_list(fm, "related") if x in mods and x != i and x not in nxt))
        out[i] = {"related": rel, "next": nxt, "back": []}
    inbound = {i: 0 for i in mods}
    for i, v in out.items():
        for t in set(v["related"] + v["next"] + [p for p in mods[i].get("prerequisites", []) if p in mods and p != i]):
            inbound[t] += 1
    for i, v in out.items():
        for t in v["related"] + v["next"]:
            if i not in out[t]["related"] and i not in out[t]["next"] and i not in out[t]["back"]:
                out[t]["back"].append(i)
    for v in out.values():
        v["back"].sort(key=lambda x: (inbound[x], x))
    _TOPIC_LINKS[key] = out
    return out


BACKLINKS_SHOWN = 8


def render_related(m: dict, model: dict) -> str:
    if not m.get("articleMeta"):
        return ""
    t = topic_links(model).get(m["id"], {"related": [], "next": [], "back": []})
    mods = model["modules"]
    card = lambda i: (f'<a class="gc-card" href="{esc(i)}.html"><strong>{esc(mods[i]["title"])}</strong>'
                      f'<div class="gc-card__meta">{level_tag(mods[i]["level"])}{status_tag(mods[i]["status"])}</div></a>')
    parts = []
    if t["next"]:
        parts.append(f'<section class="related related--next" aria-label="{_("Дальше по теме")}"><p class="gc-label gc-muted">{_("Дальше по теме")}</p>'
                     f'<div class="gc-grid ref-grid">{"".join(card(i) for i in t["next"])}</div></section>')
    if t["related"] or t["back"]:
        inner = f'<div class="gc-grid ref-grid">{"".join(card(i) for i in t["related"])}</div>' if t["related"] else ""
        if t["back"]:
            shown = t["back"][:BACKLINKS_SHOWN]
            more = len(t["back"]) - len(shown)
            link = lambda i: f'<a href="{esc(i)}.html">{esc(mods[i]["title"])}</a>'
            inner += f'<p class="gc-muted related__back">{_("Ссылаются на этот урок:")} {", ".join(link(i) for i in shown)}</p>'
            if more > 0:
                rest = ", ".join(link(i) for i in t["back"][BACKLINKS_SHOWN:])
                inner += (f'<details class="related__more"><summary class="gc-muted">{_("и ещё {n}", n=more)}</summary>'
                          f'<p class="gc-muted related__back">{rest}</p></details>')
        parts.append(f'<section class="related" aria-label="{_("Смежные модули")}"><p class="gc-label gc-muted">{_("Смежные модули")}</p>{inner}</section>')
    return "".join(parts)


SITL_MARKS = re.compile(r"SITL|sim_vehicle|make px4_sitl|gz sim|jmavsim")
SITL_TABLE = ("ap-sitl", "chto-dokazyvaet-sitl-a-chto-trebuet-stenda-nastoyashchikh")
# practices that mention SITL without running it: the course audit's own measurement (ap-aux-tune), "SITL cannot
# do this here" (bf-led-buzzer, bf-servos-pwm), a skills matrix (eng-career)
SITL_NOT_A_LAB = {"ap-aux-tune", "bf-led-buzzer", "bf-servos-pwm", "eng-career"}


def sitl_note(m: dict) -> str:
    """A pointer to the SITL limits table (plan slot 10) at the top of every practice that runs in SITL.
    Decided on the source text, so every language shows it on the same lessons."""
    if m["id"] == SITL_TABLE[0] or m["id"] in SITL_NOT_A_LAB:
        return ""
    src = strip_front_matter((ROOT / m["articleMeta"]["sourceFile"]).read_text(encoding="utf-8"))
    if len(SITL_MARKS.findall(extract_section(src, "practice") or "")) < 2:
        return ""
    href = f"{SITL_TABLE[0]}.html#{SITL_TABLE[1]}"
    if i18n.lang() != i18n.SOURCE:   # a stale translation of the target lesson may not have the table yet
        target = ROOT / "content" / "ardupilot" / f"{SITL_TABLE[0]}.md"
        t = i18n.translated_path(target)
        if t.is_file() and not (i18n.lesson_state(target, t) == "ok" and i18n.lesson_state(target, target) == "ok"):
            href = f"{SITL_TABLE[0]}.html"
    return (f'<div class="gc-callout" data-state="info" data-sitl-limits><p>{_("Эта практика идёт в SITL.")} '
            f'<a href="{href}">{_("Что прогон в симуляторе доказывает, а что требует стенда, настоящих датчиков или полёта")}</a>.</p></div>\n')


LAB_FILES = ROOT / "files"                  # downloadable lab files: one zip per examples/<dir>, plus the whole set
COURSE_ZIP = "uav-course-files.zip"
EXAMPLES_REF = re.compile(r"examples/([a-z0-9][a-z0-9-]*)")
LAB_ZIP_SIZES: dict[str, int] = {}


def _tracked(prefix: str) -> list[str]:
    """Files under prefix as git tracks them, so local caches, logs and lab outputs never end up in a zip."""
    import subprocess
    try:
        out = subprocess.run(["git", "ls-files", "-z", "--", prefix], cwd=ROOT, capture_output=True, check=True).stdout
        return sorted(x for x in out.decode().split("\0") if x)
    except (OSError, subprocess.CalledProcessError):   # not a git checkout: every file but caches
        return sorted(f.relative_to(ROOT).as_posix() for f in (ROOT / prefix).rglob("*")
                      if f.is_file() and "__pycache__" not in f.parts and f.suffix != ".pyc")


def _write_zip(name: str, rels: list[str]) -> None:
    """Byte-for-byte reproducible zip: stored (no compression, so no zlib version differences), sorted,
    fixed dates and modes; written only when the bytes change, so a rebuild leaves git clean."""
    import io
    import os
    import zipfile
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_STORED) as z:
        for rel in rels:
            info = zipfile.ZipInfo(rel, (1980, 1, 1, 0, 0, 0))
            info.external_attr = (0o755 if os.access(ROOT / rel, os.X_OK) else 0o644) << 16
            info.create_system = 3                     # Unix, also when published from Windows
            z.writestr(info, (ROOT / rel).read_bytes())
    data = buf.getvalue()
    out = LAB_FILES / name
    if not out.is_file() or out.read_bytes() != data:
        out.parent.mkdir(exist_ok=True)
        out.write_bytes(data)
    LAB_ZIP_SIZES[name] = len(data)


def write_lab_zips() -> None:
    """files/<dir>.zip for every examples/<dir> (it unpacks to examples/<dir>/..., so lesson commands work as
    written) and files/uav-course-files.zip with all of examples/ and tools/lua/."""
    everything = _tracked("examples")
    dirs = sorted({r.split("/")[1] for r in everything if r.count("/") >= 2})
    for d in dirs:
        _write_zip(f"{d}.zip", [r for r in everything if r.startswith(f"examples/{d}/")])
    _write_zip(COURSE_ZIP, everything + _tracked("tools/lua"))
    keep = {f"{d}.zip" for d in dirs} | {COURSE_ZIP}
    for f in LAB_FILES.glob("*.zip"):
        if f.name not in keep:
            f.unlink()


def kb(n: int) -> str:
    return _("{n} КБ", n=max(1, round(n / 1024)))


def lab_files_note(m: dict, base: str) -> str:
    """The «Файлы лабы» line at the top of a practice that uses examples/: decided on the source text,
    so every language shows the same archives."""
    src = strip_front_matter((ROOT / m["articleMeta"]["sourceFile"]).read_text(encoding="utf-8"))
    dirs = [d for d in dict.fromkeys(EXAMPLES_REF.findall(src)) if f"{d}.zip" in LAB_ZIP_SIZES]
    if not dirs:
        return ""
    href = f"{base}{up()}files/"
    links = ", ".join(f'<a href="{href}{d}.zip" download>{d}.zip</a> ({kb(LAB_ZIP_SIZES[d + ".zip"])})' for d in dirs)
    course = f'<a href="{href}{COURSE_ZIP}" download>{COURSE_ZIP}</a> ({kb(LAB_ZIP_SIZES[COURSE_ZIP])})'
    return (f'<div class="gc-callout" data-state="info" data-lab-files><p><strong>{_("Файлы лабы:")}</strong> {links}. '
            f'{_("Распакуй архив в папку курса: внутри лежит <code>examples/…</code>, поэтому команды урока работают как написаны. Все файлы курса одним архивом:")} {course}.</p></div>\n')


def article_sections(m: dict) -> tuple[str, str]:
    """Return (summary_html, body_html) for a published article."""
    art = m["articleMeta"]
    raw = module_source(m)
    fm = parse_front_matter(raw)
    body = strip_front_matter(raw)
    summary = extract_section(body, "summary")
    parts = []
    # {{lesson:…}} lines in the summary become cards right under the lead, before the theory
    cards = [LESSON_RE.match(l.strip()) for l in summary.splitlines()] if summary else []
    if any(cards):
        summary = "\n".join(l for l, c in zip(summary.splitlines(), cards) if not c)
        parts.append("\n".join(render_lesson(c.group(1), c.group(2).strip()) for c in cards if c))
    for key, heading in (("theory", _("Теория")), ("practice", _("Практика"))):
        block = extract_section(body, key)
        if block:
            note = (lab_files_note(m, "../") + sitl_note(m)) if key == "practice" else ""
            parts.append(f"<h2>{heading}</h2>\n{note}{block_to_paragraphs(block)}")
    diag = extract_section(body, "diagnostics")
    if diag:
        parts.append(f"<h2>{_('Диагностика')}</h2>\n{diagnostics_to_html(diag)}")
    notes = extract_section(body, "notes")
    if notes:
        parts.append(f"<h2>{_('Заметки')}</h2>\n{block_to_paragraphs(notes)}")
    checklist = render_checklist(extract_section(body, "checklist"), m["id"])
    if checklist:
        parts.append(f"<h2>{_('Чек-лист')}</h2>\n{checklist}")
    refs = render_references(extract_section(body, "references"), fm)
    if refs:
        parts.append(f"<h2>{_('Источники')}</h2>\n{refs}")
    summary_html = format_inline(" ".join(summary.split())) if summary else ""
    return summary_html, "\n\n".join(parts)


def widget_scripts(content_html: str, base: str) -> str:
    """Script tags for widgets actually present in the rendered content."""
    names = sorted(set(re.findall(r"<uav-([a-z0-9-]+) class=\"widget\"", content_html)))
    if not names:
        return ""
    tags = [f'\n  <script src="{base}{up()}assets/widgets/plot.js" defer></script>']
    tags += [f'\n  <script src="{base}{up()}assets/widgets/{n}.js" defer></script>' for n in names]
    return "".join(tags)


def neighbours(m: dict, model: dict) -> tuple[dict | None, dict | None]:
    if not m["group"]:
        return None, None
    g = next(g for g in model["groups"] if g["id"] == m["group"])
    ids = g["moduleIds"]
    i = ids.index(m["id"])
    prev = model["modules"][ids[i - 1]] if i > 0 else None
    nxt = model["modules"][ids[i + 1]] if i + 1 < len(ids) else None
    return prev, nxt


# Heading ids of every lesson page in the source language, "m/bf-pid.html" -> [(tag, id)]: translated pages reuse
# them (content_pipeline.assign_heading_ids), so an anchor means the same section in every language. main() builds the
# source language first.
SOURCE_HEADINGS: dict[str, list[tuple[str, str]]] = {}


def with_heading_ids(page: str, rel: str, module_id: str | None = None) -> str:
    """Stable ids for the section headings of a lesson page (notes, bookmarks, history, feedback anchors).
    module_id: a Markdown module, whose translation may be stale (then only its h2 ids are shared with the source);
    capstone and project pages have build-generated headings only."""
    if i18n.lang() == i18n.SOURCE:
        page, ids = assign_heading_ids(page)
        SOURCE_HEADINGS[rel] = ids
        return page
    assert SOURCE_HEADINGS, "the source language must be built first (main(): i18n.LANGS[0])"
    # the ids come from the Russian page: shared whole only when this page and the Russian one both match the
    # English original (then they translate the same text)
    fresh = module_id is None or (TRANSLATION_STATE.get(i18n.lang(), {}).get(module_id, "missing") in ("ok", "missing")
                                  and TRANSLATION_STATE.get(i18n.SOURCE, {}).get(module_id, "ok") == "ok")
    page, _ids = assign_heading_ids(page, SOURCE_HEADINGS.get(rel), fresh=fresh)
    return page


LESSON_TOC = "<!--lesson-toc-->"


def lesson_toc(page: str) -> str:
    """Fill the contents list of the lesson bar from the h2 headings of the lesson body; runs after with_heading_ids,
    so every entry points at the stable id of its section."""
    span = module_body_span(page)
    items = [(i, re.sub(r"<[^>]+>", "", t).strip()) for i, t in HEADING_ID_RE.findall(page, *span) if f'<h2 id="{i}"' in page] if span else []
    if len(items) < 2:
        return page.replace(LESSON_TOC, "")
    lis = "".join(f'<li><a href="#{esc(i)}">{t}</a></li>' for i, t in items)
    return page.replace(LESSON_TOC, f'<nav class="lesson-toc" id="lesson-toc" aria-label="{_("Содержание урока")}">'
                                    f'<p class="gc-label gc-muted">{_("Содержание")}</p><ol>{lis}</ol></nav>')


_REF_SKIP_RE = re.compile(r"(<a\b.*?</a>|<pre\b.*?</pre>)", re.S)
_REF_CODE_RE = re.compile(r"<code>([a-z0-9]+(?:-[a-z0-9]+)+)</code>")


def lesson_refs(html_text: str, model: dict, self_id: str) -> str:
    """Inline code that names a published lesson (`f-physics`) becomes a link to it with a hint card
    (assets/lesson-ref.js, Alex 22 Dec). Code inside links and code blocks stays as it is; so does the page's own id."""
    pub = {k for k, v in model["modules"].items() if v["status"] == "published"} - {self_id}

    def one(mm):
        i = mm.group(1)
        if i not in pub:
            return mm.group(0)
        return f'<a class="lesson-ref" href="{esc(i)}.html" data-lesson-ref="{esc(i)}"><code>{esc(i)}</code></a>'
    out = "".join(part if _REF_SKIP_RE.fullmatch(part) else _REF_CODE_RE.sub(one, part)
                  for part in _REF_SKIP_RE.split(html_text))
    return _bare_lesson_refs(out, pub)


_REF_TAG_RE = re.compile(r"(<[^>]+>)")
_REF_NO_TEXT = ("a", "code", "pre", "svg", "script", "style", "button", "textarea", "select", "title")


def _bare_lesson_refs(html_text: str, pub: set[str]) -> str:
    """A lesson id written as plain text ("подробно: bf-ports" in a table cell) is the same kind of pointer as one in
    backticks: a bare id told the reader nothing and led nowhere (Alex 23 Dec). It becomes the same link with the hint
    card. Text inside links, code, diagrams and form controls is left alone."""
    if not pub:
        return html_text
    word = re.compile(r"(?<![\w/#.=-])(" + "|".join(sorted(map(re.escape, pub), key=len, reverse=True)) + r")(?![\w/-]|\.[a-z])")
    link = lambda mm: f'<a class="lesson-ref" href="{esc(mm.group(1))}.html" data-lesson-ref="{esc(mm.group(1))}"><code>{esc(mm.group(1))}</code></a>'
    depth, parts = 0, []
    for part in _REF_TAG_RE.split(html_text):
        if part.startswith("<"):
            name = re.match(r"</?([a-zA-Z0-9]+)", part)
            if name and name.group(1).lower() in _REF_NO_TEXT and not part.endswith("/>"):
                depth += -1 if part.startswith("</") else 1
            parts.append(part)
        else:
            parts.append(word.sub(link, part) if depth <= 0 and "-" in part else part)
    return "".join(parts)


def lesson_cards(model: dict) -> dict:
    """id -> [title, where it belongs, level label, one-line summary] for the hint cards (api/v1/lessons.json)."""
    out = {}
    for m in model["modules"].values():
        if m["status"] != "published":
            continue
        body = strip_front_matter(module_source(m))
        summary = " ".join(" ".join(l for l in extract_section(body, "summary").splitlines() if not LESSON_RE.match(l.strip())).split())
        summary = re.sub(r"[*`]", "", summary)
        first = re.split(r"(?<=[.!?])\s", summary, maxsplit=1)[0]
        out[m["id"]] = [m["title"], m.get("groupTitle") or (m.get("articleMeta") or {}).get("stackTitle") or "",
                        _(LEVEL_LABELS.get(m["level"], m["level"])), first[:220]]
    return out


def render_module(m: dict, model: dict) -> str:
    base = "../"
    planned = m["status"] == "planned"
    art = m.get("articleMeta") or {}

    crumbs = [f'<a href="{base}index.html">{_("Курс")}</a>']
    if m["group"]:
        crumbs.append(f'<a href="{base}index.html#track-{esc(m["group"])}">{esc(m["groupTitle"])}</a>')
    elif art:
        crumbs.append(f'<a href="{base}ref/{esc(art["stack"])}.html">{esc(art["stackTitle"])}</a>')
    crumbs.append(f'<span aria-current="page">{esc(m["title"])}</span>')

    tags = [f'<span class="gc-tag" title="{_("Уровень")}">{esc(_(LEVEL_LABELS.get(m["level"], m["level"])))}</span>']
    if art.get("stack"):
        tags.insert(0, f'<a class="gc-tag sec-chip" href="{base}ref/{esc(art["stack"])}.html"{sec_attr(art["stack"])}>{esc(art["stackTitle"])}</a>')
    if art.get("readingTime") and not planned:
        tags.append(f'<span class="gc-tag">{_("чтение {t}", t=esc(_(str(art["readingTime"]))))}</span>')
    if m.get("hours"):
        tags.append(f'<span class="gc-tag">{_("учёба {t}", t=hours_text(m["hours"]))}</span>')
    firmware = module_firmware(m)
    if firmware:
        tags.extend(firmware_badges(art, base))
        tags.append(f'<span class="gc-tag">{esc(firmware)}</span>')
    if planned:
        tags.append(status_tag("planned"))

    blocks = []
    if m.get("objectives"):
        lis = "".join(f"<li>{esc(o)}</li>" for o in m["objectives"])
        blocks.append(f'<div class="gc-callout" data-state="ok"><strong>{_("После модуля ты умеешь")}</strong><ul>{lis}</ul></div>')
    prereq = [model["modules"][p] for p in m.get("prerequisites", []) if p in model["modules"]]
    if prereq:
        # a prerequisite carries its firmwares: assets/fw-filter.js tags it when all of them are switched off
        links = ", ".join(f'<a href="{esc(p["id"])}.html"' + (f' data-prereq-fw="{" ".join(module_fw(p))}"' if module_fw(p) else "")
                          + f'>{esc(p["title"])}</a>' for p in prereq)
        blocks.append(f'<p class="gc-muted">{_("Перед этим модулем:")} {links}</p>')
    lab = m.get("lab")
    if isinstance(lab, dict):
        items = "".join(
            f'<li><label><input type="checkbox" data-check-id="{esc(m["id"])}:lab:{i}"><span>{esc(c)}</span></label></li>'
            for i, c in enumerate(lab.get("criteria", []))
        )
        blocks.append(
            # folded by default (Alex, 22 Dec): the summary shows the lab's name and how many criteria are ticked
            f'<details class="gc-callout lab"><summary class="lab__summary"><span class="gc-label gc-muted">{_("Лабораторная")}'
            f' <span class="lab__count" data-lab-count></span></span><strong class="lab__title">{esc(lab["title"])}</strong></summary>'
            f'<p class="gc-muted lab__hint">{_("Зачтено, когда у каждого пункта есть результат: запись (✎) или файл грейдера (⚙); одна галочка — только «выполнено»:")}</p><ul class="gc-checklist">{items}</ul>'
            + (f'<p class="lab__hint"><a href="{base}pages/config-check.html">{_("Проверить свой diff all или .param")}</a></p>' if m["id"] in CONFIG_CHECK_LABS else "")
            + '</details>'
        )
    elif lab:
        blocks.append(f'<div class="gc-callout"><strong>{_("Лабораторная")}</strong><div>{esc(lab)}</div></div>')

    if planned:
        summary_html = ""
        content = (
            f'<div class="gc-callout" data-state="caution"><strong>{_("Модуль в разработке.")}</strong> '
            + _('Цели и связи уже определены, текст пишется. План — в <a href="{url}">ROADMAP</a>.', url=ROADMAP_URL) + '</div>'
        )
        done_toggle = ""
    else:
        summary_html, content = article_sections(m)
        content = translation_notice(m) + content
        if (TASKS_SRC / f"{m['id']}.json").is_file():
            content += (
                f'\n<h2>{_("Задачи с числовым ответом")}</h2>\n<uav-tasks src="{base}tasks/{esc(m["id"])}.json" module="{esc(m["id"])}"></uav-tasks>'
            )
        if (QUIZ_SRC / f"{m['id']}.json").is_file():
            content += (
                f'\n<h2>{_("Проверь себя")}</h2>\n<uav-quiz src="{base}quiz/{esc(m["id"])}.json" module="{esc(m["id"])}"></uav-quiz>'
            )
        done_toggle = (
            f'<div class="module-done"><gc-button variant="secondary" data-done-toggle="{esc(m["id"])}">'
            f'{_("Отметить как пройденный")}</gc-button></div>'
            f'<p class="gc-muted guest-only guest-note"><a href="{base}pages/account.html">{_("Войди в кабинет")}</a>'
            f'{_(": прогресс, закладки и конспект видны и сохраняются только в аккаунте. Без входа квиз и задачи можно решать: результат останется в этом браузере и перейдёт в аккаунт, когда войдёшь.")}</p>'
        )

    path_nav = []
    path_pagers = []
    for p in model["paths"]:
        if m["id"] in p["moduleIds"]:
            i = p["moduleIds"].index(m["id"])
            nxt_id = p["moduleIds"][i + 1] if i + 1 < len(p["moduleIds"]) else None
            prev_id = p["moduleIds"][i - 1] if i > 0 else None
            q = f"?path={esc(p['id'])}"
            nxt_html = f' → <a href="{esc(nxt_id)}.html{q}">{esc(model["modules"][nxt_id]["title"])}</a>' if nxt_id else " · " + _("последний шаг")
            path_nav.append(f'<li data-path-pos="{esc(p["id"])}"><a href="{base}path/{esc(p["id"])}.html">{esc(p["title"])}</a>: {_("шаг {i} из {n}", i=i + 1, n=path_step_count(p))}{nxt_html}</li>')
            pg = []
            if prev_id:
                pg.append(f'<a class="gc-card pager__prev" href="{esc(prev_id)}.html{q}"><span class="gc-label gc-muted">{_("Назад · путь {t}", t=esc(p["title"]))}</span><br>{esc(model["modules"][prev_id]["title"])}</a>')
            if nxt_id:
                pg.append(f'<a class="gc-card pager__next" href="{esc(nxt_id)}.html{q}"><span class="gc-label gc-muted">{_("Дальше · шаг {i} из {n}", i=i + 2, n=path_step_count(p))}</span><br>{esc(model["modules"][nxt_id]["title"])}</a>')
            else:
                pg.append(f'<a class="gc-card pager__next" href="{base}path/{esc(p["id"])}.html"><span class="gc-label gc-muted">{_("Путь пройден")}</span><br>{_("К итоговым проектам пути {t}", t=esc(p["title"]))}</a>')
            path_pagers.append(f'<nav class="pager" aria-label="{_("Соседние шаги пути {t}", t=esc(p["title"]))}" data-path-pager="{esc(p["id"])}" hidden>{"".join(pg)}</nav>')
    if path_nav:
        blocks.append(f'<div class="path-pos gc-muted"><span class="gc-label">{_("В пути")}</span><ul>{"".join(path_nav)}</ul></div>')

    prev, nxt = neighbours(m, model)
    pager = []
    if prev:
        pager.append(f'<a class="gc-card pager__prev" href="{esc(prev["id"])}.html"><span class="gc-label gc-muted">{_("Назад · трек")}</span><br>{esc(prev["title"])}</a>')
    if nxt:
        pager.append(f'<a class="gc-card pager__next" href="{esc(nxt["id"])}.html"><span class="gc-label gc-muted">{_("Дальше · трек")}</span><br>{esc(nxt["title"])}</a>')
    pager_html = (f'<nav class="pager" aria-label="{_("Соседние модули")}" data-track-pager>{"".join(pager)}</nav>' if pager else "") + "".join(path_pagers)
    related_html = render_related(m, model)

    lead = f'<p class="module-lead">{summary_html}</p>' if summary_html else ""
    # an arrow with no neighbour is a link without href: assets/nav.js gives it one when the active path has a step there
    step = lambda x, cls, label, arrow: (
        f'<a class="lesson-bar__btn" {cls}' + (f' href="{esc(x["id"])}.html" title="{esc(x["title"])}"' if x else "")
        + f' aria-label="{label}">{arrow}</a>')
    subbar = f"""  <div class="lesson-bar" data-lesson-bar>
    <nav class="gc-container lesson-bar__inner" aria-label="{_("Навигация урока")}">
      <p class="gc-breadcrumb lesson-bar__crumbs">{''.join(crumbs)}</p>
      <button type="button" class="lesson-bar__btn lesson-bar__toc" data-toc-toggle aria-controls="lesson-toc" aria-expanded="false" aria-label="{_("Содержание урока")}" title="{_("Содержание урока")}" hidden>{BAR_ICONS["toc"]}</button>
      {step(prev, "data-bar-prev", _("Предыдущий урок"), BAR_ICONS["prev"])}
      {step(nxt, "data-bar-next", _("Следующий урок"), BAR_ICONS["next"])}
    </nav>
    <div class="lesson-bar__progress" aria-hidden="true"><span data-read-progress></span></div>
    {LESSON_TOC}
  </div>
"""
    body = f"""    <article class="module" data-module-page="{esc(m['id'])}">
      {module_hero(m, base)}
      <h1 class="module-title">{esc(m['title'])}</h1>
      <div class="module-tags">{''.join(tags)}{DONE_BADGE}</div>
      <p class="gc-muted module-score" data-module-score></p>
      {lead}
      {''.join(blocks)}
      <div class="gc-prose module-body">
{lesson_refs(content, model, m["id"])}
      </div>
      {done_toggle}
      {related_html}
      {pager_html}
    </article>"""
    return lesson_toc(with_heading_ids(layout(title=m["title"], base=base, body=body, active="course", description=" ".join(m.get("objectives", [])),
                                              section=module_section(m), fw=" ".join(module_fw(m)), extra_head=widget_scripts(content if not planned else "", base), subbar=subbar),
                                       f"m/{m['id']}.html", m["id"]))


# ---------------------------------------------------------------- capstone


def render_capstone(g: dict, model: dict) -> str:
    base = "../"
    c = g["capstone"]
    mods = [model["modules"][i] for i in g["moduleIds"]]
    prereq = "".join(
        f'<li><a href="{base}m/{esc(m["id"])}.html">{esc(m["title"])}</a>{" " + status_tag(m["status"]) if m["status"] == "planned" else ""}</li>'
        for m in mods
    )
    deliver = "".join(f"<li>{esc(d)}</li>" for d in c.get("deliverables", []))
    crit = "".join(
        f'<li><label><input type="checkbox" data-check-id="{esc(c["id"])}:cap:{i}"><span>{esc(x)}</span></label></li>'
        for i, x in enumerate(c.get("criteria", []))
    )
    rubric_rows = "".join(
        f'<tr><th scope="row">{esc(r["criterion"])}</th><td class="rubric__bad">{esc(r["bad"])}</td><td class="rubric__good">{esc(r["good"])}</td></tr>'
        for r in c.get("rubric", [])
    )
    rubric_html = (
        f'<h2>{_("Рубрика самопроверки: как отличить готовое от сделанного наполовину")}</h2>'
        f'<p class="gc-muted">{_("Проверь свою работу по каждой строке. Если она ближе к левой колонке — проект ещё не готов.")}</p>'
        f'<div class="widget__table-wrap"><table class="rubric"><thead><tr><th>{_("Критерий")}</th><th>{_("Плохо")}</th><th>{_("Хорошо")}</th></tr></thead><tbody>{rubric_rows}</tbody></table></div>'
        if rubric_rows else ""
    )
    # a project that walks the whole development cycle names its stages and the artifact each one ends with
    # (docs/END-TO-END-PROJECT.md, plan slot 58); the module column is where the course teaches that stage
    stage_rows = "".join(
        f'<tr><th scope="row">{st["n"]}. {esc(st["title"])}</th>'
        f'<td>{" · ".join(f"<a href=\'{base}m/{esc(mid)}.html\'>{esc(model["modules"][mid]["title"])}</a>" for mid in st.get("modules", []) if mid in model["modules"])}'
        + (f'<br><span class="gc-muted">{st["note"]}</span>' if st.get("note") else "")
        + f'</td><td>{esc(st["artifact"])}</td></tr>'
        for st in c.get("stages", [])
    )
    templates_html = (
        f'<div class="gc-callout" data-state="info"><strong>{_("Шаблоны.")}</strong> '
        f'{_("Шесть файлов и скрипт проверки лежат в репозитории: ")}'
        f'<a href="{REPO_URL}/tree/main/{esc(c["templates"])}"><code>{esc(c["templates"])}</code></a>. '
        f'{_("Колонки таблиц — те же, что читают скрипты уроков, поэтому матрица прослеживаемости проверяется тем же кодом. ")}'
        f'<code>python3 check_package.py</code>{_(" завершается с кодом 1, если в матрице дыра, у детали нет отвергнутой альтернативы или преобразователь слабее 1.5 × пик.")}'
        + (f'<br><strong>{_("Разобранный пример.")}</strong> {esc(c.get("workedNote", ""))} '
           f'<a href="{REPO_URL}/tree/main/{esc(c["worked"])}"><code>{esc(c["worked"])}</code></a>'
           if c.get("worked") else "")
        + f'</div>'
        if c.get("templates") else ""
    )
    stages_html = (
        f'<h2>{_("Этапы и артефакты")}</h2>'
        f'<p class="gc-muted">{_("Этап закончен, когда есть артефакт, а не когда «сделано». Колонка «Где в курсе» — это модуль, который учит именно этому этапу: проект не повторяет его, а пользуется им.")}</p>'
        f'<div class="widget__table-wrap"><table class="rubric"><thead><tr><th>{_("Этап")}</th><th>{_("Где в курсе")}</th>'
        f'<th>{_("Артефакт")}</th></tr></thead><tbody>{stage_rows}</tbody></table></div>'
        if stage_rows else ""
    )
    body = f"""    <article class="module" data-module-page="{esc(c['id'])}">
      <p class="gc-breadcrumb"><a href="{base}index.html">{_("Курс")}</a><a href="{base}index.html#track-{esc(g['id'])}">{esc(g['title'])}</a><span>{_("Итоговый проект")}</span></p>
      <h1 class="module-title">{esc(c['title'])}</h1>
      <div class="module-tags"><span class="gc-tag">{_("Итоговый проект-электив") if g["kind"] == "elective" else _("Итоговый проект трека {n}", n=g['index'])}</span>{DONE_BADGE}</div>
      <p class="module-lead">{_("Результат:")} {esc(c['result'])}</p>
      <div class="gc-prose module-body">
        <h2>{_("Что должно получиться")}</h2>
        <ul>{deliver}</ul>
        <h2>{_("Критерии готовности")}</h2>
        <p class="gc-muted">{_("Проверяешь себя сам: проект готов, когда каждый пункт выполнен и ты можешь это показать числом, логом или тестом. Отмечай по мере готовности:")}</p>
        <ul class="gc-checklist">{crit}</ul>
        {templates_html}
        {stages_html}
        {rubric_html}
        {project_alternatives(g, model, base)}
        {f'<h2>{_("Модули трека")}</h2><ol>{prereq}</ol>' if prereq else ""}
        <div class="gc-callout" data-state="caution"><strong>{_("Безопасность.")}</strong> {_("Всё, что можно сделать в SITL или без пропов, делается там. Реальный полёт — только после наземных тестов, с проверенным failsafe.")}</div>
      </div>
      <div class="module-done"><gc-button variant="secondary" data-done-toggle="{esc(c['id'])}" data-done-label="{_("завершённый")}" data-done-past="{_("Завершён")}">{_("Отметить как завершённый")}</gc-button></div>
    </article>"""
    return with_heading_ids(layout(title=c["title"], base=base, body=body, active="course", description=c.get("result", "")), f"cap/{c['id']}.html")


# ---------------------------------------------------------------- project catalogue

PROJECT_STATUS = {"starter": ("есть стартер", "ok"), "planned": ("описание", "")}   # labels go through _()


def project_alternatives(g: dict, model: dict, base: str) -> str:
    alts = [p for p in model.get("projects", []) if p.get("capstoneFor") == g["id"]]
    if not alts:
        return ""
    items = "".join(f'<li><a href="{base}projects/{esc(p["id"])}.html">{_("Проект {n}", n=p["num"])}: {esc(p["title"])}</a></li>' for p in alts)
    return (f'<h2>{_("Программная альтернатива")}</h2><p class="gc-muted">'
            + _("Итоговый проект трека можно заменить проектом из каталога «ПО для БАС» — с теми же требованиями: критерии готовности, автотесты, README.")
            + f'</p><ul>{items}</ul>')


def project_card(p: dict, base: str) -> str:
    label, state = PROJECT_STATUS.get(p.get("status", "planned"), ("", ""))
    label = _(label) if label else label
    stack = " · ".join(p.get("stack", [])[:3])
    return (f'<a class="gc-card capstone-card" href="{base}projects/{esc(p["id"])}.html" data-module-id="{esc(p["id"])}">'
            f'<p class="gc-label gc-muted">{_("Проект {n}", n=p["num"])} · {esc(p.get("level", ""))} · {_("~{h} ч", h=p.get("hours", "?"))}</p>'
            f'<strong>{esc(p["title"])}</strong><div class="gc-muted">{esc(stack)}</div>'
            f'<div class="gc-card__meta"><span class="gc-tag" data-state="{state}">{esc(label)}</span>'
            f'{DONE_BADGE}</div></a>')


def render_projects_index(model: dict) -> str:
    base = "../"
    groups = {g["id"]: g for g in model["groups"]}
    cards = "".join(project_card(p, base) for p in sorted(model["projects"], key=lambda p: p["num"]))
    body = f"""    <p class="gc-breadcrumb"><a href="{base}index.html">{_("Курс")}</a><span>{_("Проекты")}</span></p>
    <h1 class="gc-display">{_("Проекты: ПО для БАС")}</h1>
    <p class="module-lead">{_("Двенадцать программных проектов от веб-GCS до точной посадки по маркеру. Каждый — с архитектурной схемой, этапами, критериями готовности и автотестом; там, где написан стартер, он лежит в <code>examples/</code> репозитория. Проект может заменить итоговый проект своего трека.")}</p>
    <div class="gc-prose module-body">
      <p class="gc-muted">{_("Как работать: возьмите проект, пройдите модули из его списка, сделайте этапы по порядку, проверьте себя по критериям готовности и автотестам. Код — в собственном репозитории с README и тестами; «работает у меня» критерием не считается.")}</p>
    </div>
    <div class="gc-grid ref-grid">{cards}</div>"""
    return layout(title=_("Проекты"), base=base, body=body, active="course",
                  description=_("Каталог программных проектов курса: веб-GCS, сервис логов, CI для флота, компоненты MAVLink, компьютерное зрение."))


def render_project(p: dict, model: dict) -> str:
    base = "../"
    g = next((g for g in model["groups"] if g["id"] == p.get("capstoneFor")), None)
    label, state = PROJECT_STATUS.get(p.get("status", "planned"), ("", ""))
    label = _(label) if label else label
    mods = "".join(f'<li><a href="{base}m/{esc(i)}.html">{esc(model["modules"][i]["title"])}</a></li>'
                   for i in p.get("modules", []) if i in model["modules"])
    stack = "".join(f"<li>{esc(x)}</li>" for x in p.get("stack", []))
    checks = p.get("checks") or []
    miles = "".join(f"<li>{esc(x)}" + (f'<br><span class="gc-muted">{_("Проверка:")}</span> <code>{esc(checks[i])}</code>' if i < len(checks) and checks[i]
                    else (f'<br><span class="gc-muted">{_("Проверка: демонстрация в отчёте")}</span>' if checks else "")) + "</li>"
                    for i, x in enumerate(p.get("milestones", [])))
    rubric = model.get("project_rubric") or []
    rub_html = ""
    if rubric:
        names = (_("Базовый"), _("Хорошо"), _("Отлично"))
        items = "".join(f"<li><strong>{esc(r['criterion'])}</strong><ul>" +
                        "".join(f"<li><em>{names[k]}:</em> {esc(l)}</li>" for k, l in enumerate(r["levels"])) + "</ul></li>" for r in rubric)
        rub_html = (f'<h2>{_("Самооценка")}</h2><p class="gc-muted">{_("Проект готов, когда выполнены все критерии готовности. Уровень своей работы определи сам по критериям ниже; каждый уровень включает предыдущий.")}</p>'
                    f"<ul>{items}</ul>")
    stretch = "".join(f"<li>{esc(x)}</li>" for x in p.get("stretch", []))
    stretch_html = f"<h2>{_('Задания «на отлично»')}</h2><ul>{stretch}</ul>" if stretch else ""
    deliver = "".join(f"<li>{esc(x)}</li>" for x in p.get("deliverables", []))
    crit = "".join(f'<li><label><input type="checkbox" data-check-id="{esc(p["id"])}:cap:{i}"><span>{esc(x)}</span></label></li>'
                   for i, x in enumerate(p.get("acceptance", [])))
    repo = "https://github.com/irreligious86/UAV-Education/tree/main/"
    starter = (f'<p>{_("Стартер:")} <a href="{repo}{esc(p["starter"])}" target="_blank" rel="noopener noreferrer"><code>{esc(p["starter"])}</code></a> — '
               f'{_("клонируйте и начинайте с его README.")}</p>' if p.get("starter") else
               f'<p class="gc-muted">{_("Стартера пока нет: проект начинается с пустого репозитория по этапам ниже.")}</p>')
    replaces = (f'<p>{_("Может заменить итоговый проект трека «{link}».", link=f"""<a href="{base}cap/{esc(g["capstone"]["id"])}.html">{esc(g["title"])}</a>""")}</p>'
                if g and g.get("capstone") else "")
    diagram = render_diagram(p["diagram"], _("Архитектура проекта {n}.", n=p['num'])) if p.get("diagram") else ""
    body = f"""    <article class="module" data-module-page="{esc(p['id'])}">
      <p class="gc-breadcrumb"><a href="{base}index.html">{_("Курс")}</a><a href="index.html">{_("Проекты")}</a><span>{_("Проект {n}", n=p['num'])}</span></p>
      <h1 class="module-title">{esc(p['title'])}</h1>
      <div class="module-tags"><span class="gc-tag">{_("Проект {n}", n=p['num'])}</span><span class="gc-tag">{esc(p.get('level', ''))}</span><span class="gc-tag">{_("~{h} ч", h=p.get('hours', '?'))}</span><span class="gc-tag" data-state="{state}">{esc(label)}</span>{DONE_BADGE}</div>
      <p class="module-lead">{esc(p['summary'])}</p>
      <div class="gc-prose module-body">
        {diagram}
        <h2>{_("Стек")}</h2>
        <ul>{stack}</ul>
        {starter}
        {replaces}
        <h2>{_("Этапы")}</h2>
        <ol>{miles}</ol>
        <h2>{_("Критерии готовности")}</h2>
        <p class="gc-muted">{_("Проверяешь себя сам: проект готов, когда каждый пункт выполнен и ты можешь это показать числом, логом или тестом. Отмечай по мере готовности:")}</p>
        <ul class="gc-checklist">{crit}</ul>
        <h2>{_("Автопроверка")}</h2>
        <p>{esc(p.get('autotest', ''))}</p>
        {rub_html}
        {stretch_html}
        <h2>{_("Что должно получиться")}</h2>
        <ul>{deliver}</ul>
        <h2>{_("Нужные модули")}</h2>
        <ol>{mods}</ol>
        <div class="gc-callout" data-state="caution"><strong>{_("Безопасность.")}</strong> {_("Всё, что управляет аппаратом, сначала проходит тесты и SITL. Реальный полёт — только с проверенным failsafe и пилотом, готовым забрать управление.")}</div>
      </div>
      <div class="module-done"><gc-button variant="secondary" data-done-toggle="{esc(p['id'])}" data-done-label="{_("завершённый")}" data-done-past="{_("Завершён")}">{_("Отметить как завершённый")}</gc-button></div>
    </article>"""
    return with_heading_ids(layout(title=p["title"], base=base, body=body, active="course", description=p["summary"][:200]), f"projects/{p['id']}.html")


# ---------------------------------------------------------------- reference


def render_ref_index(model: dict) -> str:
    base = "../"
    cards = []
    for s in model["stacks"]:
        mods = [model["modules"][i] for i in s["ids"] if i in model["modules"]]
        cards.append(
            f'<a class="gc-card" href="{esc(s["key"])}.html"{sec_attr(s["key"])}{fw_attr(s["key"])}><strong>{esc(s["title"])}</strong>'
            f'<div class="gc-card__meta"><span class="gc-tag">{_("{n} модулей", n=len(mods))}</span></div></a>'
        )
    pages = "".join(f'<a class="gc-card" href="../pages/{k}.html"><strong>{esc(_(v))}</strong></a>' for k, v in PAGES.items())
    if model.get("projects"):
        pages = f'<a class="gc-card" href="../projects/index.html"><strong>{_("Проекты: ПО для БАС")}</strong></a>' + pages
    body = f"""    <h1 class="gc-display">{_("Справочник")}</h1>
    <p class="gc-muted">{_("Те же модули, что в курсе, но сгруппированные по прошивкам и стекам.")}</p>
    <div class="gc-grid ref-grid">{''.join(cards)}</div>
    <h2 class="gc-title section-title">{_("Материалы")}</h2>
    <div class="gc-grid ref-grid">{pages}</div>"""
    return layout(title=_("Справочник"), base=base, body=body, active="ref")


def render_ref_stack(stack: dict, model: dict) -> str:
    base = "../"
    order = {"L1": 1, "L2": 2, "L3": 3, "L4": 4}
    mods = sorted(
        (model["modules"][i] for i in stack["ids"] if i in model["modules"]),
        key=lambda m: (order.get(m["level"], 9), m["status"] != "published", m["title"]),
    )
    cards = []
    for m in mods:
        planned = m["status"] == "planned"
        where = f'<span class="gc-tag">{_("трек: {t}", t=esc(m["groupTitle"]))}</span>' if m["group"] else ""
        pending = ' data-state="pending"' if planned else ""
        cards.append(
            f'<a class="gc-card" href="../m/{esc(m["id"])}.html"{pending} data-module-id="{esc(m["id"])}"{fw_attr(module_fw(m))}>'
            f'<strong>{esc(m["title"])}</strong><div class="gc-card__meta">{level_tag(m["level"])}{status_tag(m["status"])}{where}'
            f'{DONE_BADGE}</div></a>'
        )
    body = f"""    <p class="gc-breadcrumb"><a href="index.html">{_("Справочник")}</a><span>{esc(stack['title'])}</span></p>
    <h1 class="gc-display">{esc(stack['title'])}</h1>
    <div class="gc-grid ref-grid">{''.join(cards)}</div>"""
    return layout(title=stack["title"], base=base, body=body, active="ref", section=stack["key"],
                  fw=stack["key"] if stack["key"] in FIRMWARES else "")


def parse_diagnostics(block: str) -> list[tuple[str, list[str]]]:
    """Return [(symptom, [detail lines])] from a ## diagnostics block."""
    out: list[tuple[str, list[str]]] = []
    for raw in block.splitlines():
        line = raw.strip()
        if not line.startswith("- "):
            # a field on its own indented line under the symptom bullet ("  Возможная причина: …"), not a bullet of its own:
            # skipping it left the journal's Cause and Fix empty (Alex 23 Dec)
            if out and line and raw[:1].isspace():
                keys = tuple(k for ks in FIELD_KEYS.values() for k in ks)
                if line.lower().startswith(keys) or not out[-1][1]:
                    out[-1][1].append(line)
                else:
                    out[-1][1][-1] += " " + line
            continue
        text = line[2:].strip()
        sym = next((k for k in SYMPTOM_KEYS if text.startswith(k)), None)
        if sym:
            out.append((text.replace(sym, "", 1).strip(), []))
        elif out:
            out[-1][1].append(text)
    return out


def render_fails(model: dict) -> str:
    """Journal of failures: every diagnostics entry from every published module, grouped by track, then by module.

    1400 cards in one column were a wall nobody could scroll through (Alex 23 Dec): each module's cases fold into a
    <details> with a count, the tracks get a jump bar with counts, and a filter opens the modules that match."""
    base = "../"
    sections = []
    toc = []
    total = 0

    def field(label: str, text: str, cls: str) -> str:
        return f'<p class="fail__row fail__row--{cls}"><span class="fail__label">{label}</span> <span>{format_inline(text)}</span></p>' if text else ""

    for g in model["groups"]:
        mods = []
        n_group = 0
        for mid in g["moduleIds"]:
            m = model["modules"][mid]
            if m["status"] != "published":
                continue
            raw = module_source(m)
            entries = parse_diagnostics(extract_section(strip_front_matter(raw), "diagnostics"))
            rows = []
            for symptom, details in entries:
                got = {}
                for key in ("cause", "fix", "evidence", "consequence"):
                    d = next((d for d in details if d.lower().startswith(FIELD_KEYS[key])), "")
                    got[key] = d.split(":", 1)[1].strip() if ":" in d else d
                sym = format_inline(symptom[:1].upper() + symptom[1:])
                rows.append(
                    f'<div class="gc-card fail"><strong class="fail__symptom">{sym}</strong>'
                    + field(_("Причина:"), got["cause"], "cause")
                    + field(_("Что видно в логе/приборе:"), got["evidence"], "evidence")
                    + field(_("Последствия:"), got["consequence"], "consequence")
                    + field(_("Исправление:"), got["fix"], "fix")
                    + "</div>"
                )
            if rows:
                n_group += len(rows)
                mods.append(
                    f'<details class="fails__module"{fw_attr(module_fw(m))}><summary><span class="fails__module-title">{esc(m["title"])}</span>'
                    f'<span class="fails__count">{len(rows)}</span></summary>'
                    f'<div class="fails__list">{"".join(rows)}</div>'
                    f'<p class="fails__lesson"><a href="{base}m/{esc(mid)}.html">{_("Открыть урок")} →</a></p></details>'
                )
        if mods:
            total += n_group
            toc.append((g["kind"] == "track", f'<a class="fails__jump" href="#fails-{esc(g["id"])}"><span>{esc(g["title"])}</span><span class="fails__count">{n_group}</span></a>'))
            # a lesson per line with an empty line between, like json_rows: branches merge without a conflict
            sections.append(
                f'<section class="fails__group" id="fails-{esc(g["id"])}"><h2>{esc(g["title"])} <span class="fails__count">{n_group}</span></h2>'
                + "\n\n" + "\n\n".join(mods) + "\n\n</section>"
            )
    body = f"""    <p class="gc-breadcrumb"><a href="../ref/index.html">{_("Справочник")}</a><span>{_("Журнал ошибок и фейлов")}</span></p>
    <h1 class="gc-display">{_("Журнал ошибок и фейлов")}</h1>
    <p class="gc-muted">{_('{n} случаев из разделов «Диагностика» всех написанных модулей, по схеме симптом → причина → что видно в логе или приборе → последствия → исправление. Собирается автоматически при сборке сайта; чтобы добавить кейс — допиши диагностику в модуль. Разборы реальных инцидентов — в модуле <a href="../m/ops-case-studies.html">«Разбор реальных аварий»</a>.', n=total)}</p>
    <div class="fails__tools">
      <label class="glossary-filter" hidden data-fails-filter-wrap><span class="gc-label">{_("Найти по симптому")}</span>
        <input class="search-input" type="search" data-fails-filter autocomplete="off" placeholder="{_("Например: дрожит, не армится, GPS, перегрев")}">
        <span class="gc-muted" data-fails-count aria-live="polite"></span></label>
      <nav class="fails__toc" aria-label="{_("Разделы журнала")}">
        <p class="gc-label gc-muted">{_("Треки")}</p><div class="fails__jumps">{"".join(t for k, t in toc if k)}</div>
        <p class="gc-label gc-muted">{_("Элективы")}</p><div class="fails__jumps">{"".join(t for k, t in toc if not k)}</div>
      </nav>
      <p class="gc-muted fails__hint">{_("Нажми на урок, чтобы раскрыть его случаи.")} <button type="button" class="gc-tag" data-fails-all hidden>{_("Раскрыть все")}</button></p>
    </div>
    <div class="fails">{"".join(sections)}</div>"""
    return layout(title=_("Журнал фейлов"), base=base, body=body, active="fails")


def render_formulas(model: dict) -> str:
    """Reference of formulas and CLI commands from data/formulas.json, grouped by section."""
    base = "../"
    data = i18n.tr_data(json.loads((ROOT / "data" / "formulas.json").read_text(encoding="utf-8")))
    sections = []
    toc = []
    for s in data["sections"]:
        rows = []
        for item in s["items"]:
            mod = model["modules"].get(item.get("module"))
            link = f'<a class="gc-tag" href="{base}m/{esc(mod["id"])}.html">{esc(mod["title"])}</a>' if mod else ""
            rows.append(
                f'<div class="gc-card formula"><strong>{esc(item["name"])}</strong>'
                f'<pre class="formula__expr"><code>{esc(item["expr"])}</code></pre>'
                f'<p class="gc-muted">{format_inline(item["note"])}</p>{link}</div>'
            )
        sid = s["id"]
        toc.append(f'<a class="gc-tag" href="#f-{esc(sid)}">{esc(s["title"])}</a>')
        sections.append(f'<h2 id="f-{esc(sid)}">{esc(s["title"])}</h2><div class="fails__list">{"".join(rows)}</div>')
    body = f"""    <p class="gc-breadcrumb"><a href="../ref/index.html">{_("Справочник")}</a><span>{_("Формулы и команды")}</span></p>
    <h1 class="gc-display">{_("Формулы и команды")}</h1>
    <p class="gc-muted">{_("Шпаргалка инженера: формулы с единицами и CLI-команды прошивок, каждая со ссылкой на модуль, где она объясняется. Источник — <code>data/formulas.json</code>.")}</p>
    <div class="home-toc">{"".join(toc)}</div>
    <div class="fails">{"".join(sections)}</div>"""
    return layout(title=_("Формулы и команды"), base=base, body=body, active="ref")


def render_firmware(model: dict) -> str:
    """Central versions table: the line the course targets per firmware and which lessons are pinned elsewhere."""
    base = "../"
    states = firmware_versions.lesson_states(targets=FIRMWARE_TARGETS)
    rows, sections = [], []
    for t in FIRMWARE_TARGETS:
        lessons = {s: [] for s in firmware_versions.STATES}
        for mid, entries in states.items():
            for e in entries:
                if e["target"] == t["id"] and mid in model["modules"]:
                    lessons[e["state"]].append((model["modules"][mid], e))
        tid = esc(t["id"])
        rows.append(
            f'<tr id="fw-{tid}"><td><a href="#fw-{tid}-lessons"><strong>{esc(t["name"])}</strong></a></td><td>{esc(t["line"])}</td>'
            f'<td>{esc(t["release"])}</td><td>{esc(t.get("previous") or "—")}</td><td>{esc(t["decided"])}</td>'
            f'<td>{len(lessons["current"])}</td><td>{len(lessons["range"])}</td><td>{len(lessons["older"]) + len(lessons["newer"])}</td></tr>'
        )
        def links(items):
            return "".join(
                f'<li><a href="{base}m/{esc(m["id"])}.html">{esc(m["title"])}</a> <span class="gc-muted">{esc(t["name"])} {esc(e["pinned"])}{"+" if e.get("plus") else ""}'
                + (f' · {_("отличия версии курса отмечены в тексте")}' if e.get("notes_current") else "") + "</span></li>"
                for m, e in sorted(items, key=lambda x: x[0]["title"]))
        other = lessons["older"] + lessons["newer"]
        current = "".join(
            f'<a class="gc-tag" href="{base}m/{esc(m["id"])}.html">{esc(m["title"])}</a>'
            for m, _e in sorted(lessons["current"], key=lambda x: x[0]["title"]))
        sections.append(
            f'<h2 id="fw-{tid}-lessons">{esc(t["name"])} {esc(t["line"])}</h2>'
            + (f'<p>{_("Сверены с другой версией:")}</p><ul>{links(other)}</ul>' if other else
               f'<p class="gc-muted">{_("Все уроки с версией сверены с версией курса.")}</p>' if not lessons["range"] else "")
            + (f'<p>{_("Написаны для диапазона версий, с версией курса отдельно не сверены:")}</p><ul>{links(lessons["range"])}</ul>' if lessons["range"] else "")
            + (f'<details><summary>{_("Сверены с версией курса: {n}", n=len(lessons["current"]))}</summary><div class="home-toc">{current}</div></details>' if current else "")
        )
    body = f"""    <p class="gc-breadcrumb"><a href="../ref/index.html">{_("Справочник")}</a><span>{_("Версии прошивок курса")}</span></p>
    <h1 class="gc-display">{_("Версии прошивок курса")}</h1>
    <p class="gc-muted">{_("Курс пишется под текущие стабильные выпуски. Поле «прошивка» каждого урока называет версию, с которой урок сверен; значок на странице урока сравнивает её с этой таблицей. Где надёжные сведения есть только для старой версии, урок помечен ею. Штамп вида «4.5+» значит, что урок написан для этой версии и новее, но с версией курса отдельно не сверялся. Переименования показываются для одной-двух предыдущих версий; где предыдущая версия не указана, курс её не выбирал. Источник — <code>data/firmware-versions.json</code>.")}</p>
    <div class="md-table-wrap"><table class="md-table"><thead><tr><th>{_("Прошивка")}</th><th>{_("Версия курса")}</th><th>{_("Сверено с выпуском")}</th>
    <th>{_("Предыдущая версия")}</th><th>{_("Решение от")}</th><th>{_("Уроков с версией курса")}</th><th>{_("Уроков с диапазоном «+»")}</th><th>{_("Уроков с другой версией")}</th></tr></thead>
    <tbody>{"".join(rows)}</tbody></table></div>
    <p class="gc-muted">{_('Сравнение возможностей прошивок — на странице <a href="compare.html">«Сравнение прошивок»</a>.')}</p>
    {"".join(sections)}"""
    return layout(title=_("Версии прошивок курса"), base=base, body=body, active="ref")


def render_glossary(model: dict) -> str:
    base = "../"
    data = load_glossary()
    terms = sorted(data["terms"], key=lambda t: t["term"].replace("`", "").lower())   # `PARAM` terms by their name, not first
    cards = []
    for t in terms:
        mod = model["modules"].get(t.get("module"))
        link = f'<a class="gc-tag" href="{base}m/{esc(mod["id"])}.html" title="{esc(mod["title"])}"><span>{esc(mod["title"])}</span></a>' if mod else ""
        cards.append(f'<div class="gc-card glossary-entry"><h3 title="{esc(t["term"].replace("`", ""))}">{format_inline(t["term"])}</h3><p>{format_inline(t["def"])}</p>{link}</div>')
    body = f"""    <p class="gc-breadcrumb"><a href="../ref/index.html">{_("Справочник")}</a><span>{_("Глоссарий")}</span></p>
    <h1 class="gc-display">{_("Глоссарий")}</h1>
    <p class="gc-muted">{_("{n} терминов. Каждый ведёт к модулю, где объясняется подробно.", n=len(terms))}</p>
    <label class="glossary-filter" hidden data-glossary-filter-wrap><span class="gc-label">{_("Найти термин")}</span>
      <input class="search-input" type="search" data-glossary-filter autocomplete="off" placeholder="{_("Начни вводить слово: PID, UART, failsafe…")}">
      <span class="gc-muted" data-glossary-count aria-live="polite"></span></label>
    <div class="gc-grid ref-grid glossary">{"".join(cards)}</div>"""
    return layout(title=_("Глоссарий"), base=base, body=body, active="glossary")


def module_map_tag(model: dict) -> str:
    """<script id="nb-modules">: id -> title, url, course section of every page that can hold notes, bookmarks and
    feedback (assets/notes.js, assets/account-page.js, assets/admin-page.js)."""
    stacks = {s["key"]: s["title"] for s in model["stacks"]}
    out = {}
    for m in model["modules"].values():
        if m["status"] == "published":
            sec = module_section(m)
            out[m["id"]] = {"t": m["title"], "u": f"m/{m['id']}.html", "s": sec, "st": stacks.get(sec, "")}
    for g in model["groups"]:
        if g.get("capstone"):
            out[g["capstone"]["id"]] = {"t": g["capstone"]["title"], "u": f"cap/{g['capstone']['id']}.html", "s": "", "st": _("Итоговые проекты")}
    for p in model.get("projects", []):
        out[p["id"]] = {"t": p["title"], "u": f"projects/{p['id']}.html", "s": "", "st": _("Проекты")}
    data = json.dumps(out, ensure_ascii=False, sort_keys=True).replace("</", "<\\/")
    return f'\n    <script type="application/json" id="nb-modules">{data}</script>'


# Lesson bar icons: inline SVG, so the three buttons share one size and stroke whatever font the glyphs would fall into
# (the text arrows "←" and "→" came from different fonts on phones; Alex, 22 Dec).
_BAR_SVG = '<svg class="lesson-bar__icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path d="{}"/></svg>'
BAR_ICONS = {"toc": _BAR_SVG.format("M2.5 4h11M2.5 8h11M2.5 12h11"),
             "prev": _BAR_SVG.format("M10 3 5 8l5 5"),
             "next": _BAR_SVG.format("M6 3l5 5-5 5")}


HEADING_ID_RE = re.compile(r'<h[2-4] id="([^"]+)"[^>]*>(.*?)</h[2-4]>', re.S)
HEADINGS: dict[str, dict[str, str]] = {}   # module id -> heading id -> text, for the language being built


def acc_subnav(active: str) -> str:
    """Tabs of the account area («Кабинет»): the same row on the account, progress, exam and admin pages, so it is
    always clear where you are and how to get to the other parts (Alex, 2026-12-04). The admin tab is shown to
    staff by assets/account.js."""
    items = (("account", "account.html", _("Профиль")), ("progress", "progress.html", _("Прогресс")),
             ("bookmarks", "progress.html#bookmarks", _("Закладки")), ("notes", "progress.html#notes", _("Конспекты")),
             ("exam", "exam.html", _("Экзамены")), ("admin", "admin.html", _("Админка")))
    links = "".join(
        f'<a href="{href}"' + (' aria-current="page"' if key == active else "") + (' data-acc-admin-tab hidden' if key == "admin" else "")
        + f'>{label}</a>' for key, href, label in items)
    return f'    <nav class="acc-subnav user-only" aria-label="{_("Разделы кабинета")}"><span class="acc-subnav__title">{_("Кабинет")}</span>{links}</nav>\n'


def render_account(model: dict) -> str:
    base = "../"
    body = """    <h1 class="gc-display">Кабинет</h1>
    <p class="acc-msg" data-acc-msg aria-live="polite"></p>
    <section class="gc-panel acc-preview" data-acc-preview hidden>
      <p><span class="gc-tag" data-state="caution">Предпросмотр</span> Аккаунты скоро заработают. Пока сервер не подключён, войти нельзя: прогресс, настройки и заметки хранятся в этом браузере и перейдут в аккаунт после регистрации.</p>
      <div class="progress-actions"><gc-button variant="secondary" data-acc-demo>Показать пример кабинета</gc-button></div>
    </section>
    <section class="gc-panel" data-acc="loading" hidden><p class="gc-muted">Подключаюсь к серверу…</p></section>
    <section class="gc-panel acc-forms" data-acc="guest" hidden>
      <div class="widget__presets" role="tablist">
        <button type="button" class="gc-tag" data-tab="login" data-state="ok">Вход</button>
        <button type="button" class="gc-tag" data-tab="register">Регистрация</button>
        <button type="button" class="gc-tag" data-tab="forgot">Забыли пароль</button>
        <button type="button" class="gc-tag" data-tab="code">Код из письма</button>
      </div>
      <form class="acc-form" data-form="login" id="acc-login" method="post" action="#">
        <label>Почта <input type="email" name="email" id="acc-login-email" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required></label>
        <label>Пароль <input type="password" name="password" id="acc-login-password" autocomplete="current-password" required></label>
        <gc-button type="submit">Войти</gc-button>
      </form>
      <form class="acc-form" data-form="register" id="acc-register" method="post" action="#" hidden>
        <label>Почта <input type="email" name="email" id="acc-register-email" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required></label>
        <label>Имя пользователя <input type="text" name="username" autocomplete="nickname" autocorrect="off" spellcheck="false" minlength="3" maxlength="32" required>
          <small class="gc-muted">3–32 символа: буквы (латиница и кириллица, с большой или маленькой — как напишешь), цифры, а внутри имени пробел и _ - . ' — его видит администрация. Имя, которое отличается от занятого только регистром или похожей буквой, считается занятым.</small></label>
        <label>Пароль <input type="password" name="password" autocomplete="new-password" minlength="8" title="Минимум 8 символов" required>
          <small class="gc-muted">минимум 8 символов</small></label>
        <gc-button type="submit">Зарегистрироваться</gc-button>
        <p class="gc-muted">Письмо с подтверждением придёт с адреса noreply@voron-cloud.uk: если его нет во «Входящих», посмотри в «Спаме». Повторное письмо сервер отправляет не чаще раза в минуту.</p>
        <p class="gc-muted">Оценки видишь ты и администрация курса. Прогресс, накопленный в этом браузере, перейдёт в аккаунт.</p>
      </form>
      <form class="acc-form" data-form="forgot" hidden>
        <label>Почта <input type="email" name="email" autocomplete="email" autocapitalize="none" autocorrect="off" spellcheck="false" required></label>
        <gc-button type="submit">Прислать ссылку</gc-button>
      </form>
      <form class="acc-form" data-form="code" hidden>
        <p class="gc-muted">В письме есть ссылка и код из 6 цифр. Если ссылка не открылась или письмо на другом устройстве — введи код здесь. Подходит код из письма о регистрации, приглашения и смены пароля.</p>
        <label>Почта <input type="email" name="email" autocomplete="email" autocapitalize="none" autocorrect="off" spellcheck="false" required></label>
        <label>Код из письма <input type="text" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,9}" title="6 цифр из письма" maxlength="9" required></label>
        <gc-button type="submit">Подтвердить</gc-button>
      </form>
    </section>
    <section class="gc-panel" data-acc="recovery" hidden>
      <form class="acc-form" data-form="newpass" id="acc-newpass" method="post" action="#">
        <input type="email" name="username" autocomplete="username" data-acc-newpass-user hidden aria-hidden="true" tabindex="-1">
        <label>Новый пароль <input type="password" name="password" autocomplete="new-password" minlength="8" required></label>
        <gc-button type="submit">Сохранить пароль</gc-button>
      </form>
    </section>
    <section class="gc-panel" data-acc="user" hidden>
      <p class="gc-muted" data-acc-demo-note hidden><span class="gc-tag" data-state="caution">Пример</span> Так будет выглядеть твой кабинет после входа. Данные ниже придуманы.</p>
      <div class="acc-id">
        <img class="acc-avatar" data-acc-avatar alt="" width="72" height="72">
        <div>
          <p class="progress-headline"><span data-acc-username></span> <button type="button" class="nb-tool acc-rename-open" data-acc-rename-open aria-expanded="false" aria-label="Сменить имя" title="Сменить имя">✎</button> <span class="gc-tag" data-acc-role></span></p>
          <p class="acc-avatar-actions"><button type="button" class="gc-tag" data-acc-avatar-pick>Загрузить фото</button> <button type="button" class="gc-tag" data-acc-avatar-shoot hidden>Сделать снимок</button> <button type="button" class="gc-tag" data-acc-avatar-choose aria-expanded="false">Выбрать картинку</button> <button type="button" class="gc-tag" data-acc-avatar-remove hidden>Убрать фото</button>
            <input type="file" accept="image/*" data-acc-avatar-file hidden>
            <input type="file" accept="image/*" capture="user" data-acc-avatar-camera hidden></p>
          <div class="acc-avatar-presets" data-acc-avatar-presets role="group" aria-label="Готовые картинки" hidden></div>
        </div>
      </div>
      <p class="gc-muted">Почта: <span data-acc-email></span> · данные в аккаунте: <span class="gc-tag" data-acc-sync></span> <button type="button" class="gc-tag" data-acc-sync-now hidden>Повторить сохранение</button></p>
      <p class="gc-muted" data-acc-groups hidden>Группы: <span data-acc-group-names></span></p>
      <form class="acc-form acc-form--inline" data-form="rename" hidden>
        <label>Сменить имя <input type="text" name="username" autocomplete="nickname" autocorrect="off" spellcheck="false" minlength="3" maxlength="32" required></label>
        <gc-button type="submit" variant="secondary">Сохранить</gc-button>
      </form>
      <div class="progress-actions">
        <gc-button variant="secondary" data-acc-logout>Выйти</gc-button>
      </div>
      <p class="gc-muted">Прогресс, закладки, конспекты и настройки сохраняются в аккаунте сами. При выходе их копия в этом браузере стирается — в аккаунте всё остаётся.</p>
    </section>
    <section class="gc-panel acc-block" data-acc="user" hidden>
      <h2 class="acc-h">Мои материалы</h2>
      <div class="acc-tiles">
        <a class="gc-card" href="progress.html"><strong>Прогресс</strong><div class="gc-muted">пройденные модули, квизы, лабораторные</div></a>
        <a class="gc-card" href="progress.html#history"><strong>История</strong><div class="gc-muted">последние открытые уроки и место, где остановился</div></a>
        <a class="gc-card" href="progress.html#bookmarks"><strong>Закладки</strong><div class="gc-muted">модули и разделы, к которым хочешь вернуться</div></a>
        <a class="gc-card" href="progress.html#notes"><strong>Конспекты</strong><div class="gc-muted">твои заметки к урокам и разделам, поиск и выгрузка</div></a>
        <a class="gc-card" href="exam.html" data-acc-exams><strong>Экзамены</strong><div class="gc-muted">экзамены курса: начать, сдать, посмотреть результат</div></a>
        <a class="gc-card" href="admin.html" data-acc-admin hidden><strong>Админка</strong><div class="gc-muted">роли, группы, экзамены, обратная связь</div></a>
        <a class="gc-card" href="course-3d.html"><strong>Структура курса в 3D</strong><div class="gc-muted">дерево курса: треки, элективы и модули</div></a>
      </div>
      <div class="acc-lists">
        <div><p class="gc-label gc-muted">Последние закладки</p><div data-nb-list="bookmarks" data-nb-compact="5"></div></div>
        <div><p class="gc-label gc-muted">Последние конспекты</p><div data-nb-list="notes" data-nb-compact="5"></div></div>
      </div>
    </section>
    <section class="gc-panel acc-block" data-acc="user" hidden>
      <h2 class="acc-h">Обратная связь</h2>
      <p class="gc-muted">Ошибка, непонятное место или пожелание — кнопка «⚑ Сообщить разработчику» есть у каждого урока и у каждого раздела урока. Отправлять можно после входа с подтверждённой почтой; здесь видно твои сообщения и их статус.</p>
      <ul class="nb-list" data-acc-feedback hidden></ul>
      <p class="gc-muted" data-acc-feedback-empty>Сообщений пока нет.</p>
    </section>
"""
    body = acc_subnav("account") + tr_html(body.replace('    <h1 class="gc-display">Кабинет</h1>', '    <h1 class="gc-display">Профиль</h1>', 1))
    return layout(title=_("Кабинет"), base=base, body=body + module_map_tag(model), active="account",
                  extra_head=f'\n  <script src="{base}{up()}assets/account-page.js" defer></script>')


def render_exam() -> str:
    base = "../"
    body = """    <h1 class="gc-display">Экзамены</h1>
    <section class="gc-panel" data-ex="off">
      <p class="gc-muted">Экзамены работают, когда включены аккаунты. Квизы модулей — самопроверка: их ответы лежат в открытом репозитории. Экзамены — другое: вопросы и ответы хранятся только в базе, проверяет сервер.</p>
    </section>
    <section class="gc-panel" data-ex="guest" hidden><p class="gc-muted">Экзамены доступны после входа — <a href="account.html">аккаунт</a>.</p></section>
    <section data-ex="list" hidden><div data-ex-list></div></section>
    <section class="gc-panel" data-ex="run" hidden>
      <p class="progress-headline"><span data-ex-title></span> <span class="gc-tag" data-ex-timer></span></p>
      <p class="gc-muted">Ответы сохраняются в этом браузере — после перезагрузки страницы попытка продолжится. По истечении времени работа сдаётся сама.</p>
      <div data-ex-questions></div>
      <gc-button data-ex-submit>Сдать</gc-button>
    </section>
    <section class="gc-panel" data-ex="result" hidden>
      <p class="progress-headline" data-ex-score></p>
      <ol class="exam-review" data-ex-review></ol>
      <gc-button variant="secondary" data-ex-back>К списку экзаменов</gc-button>
    </section>
    <p class="acc-msg" data-acc-msg aria-live="polite"></p>"""
    return layout(title=_("Экзамены"), base=base, body=acc_subnav("exam") + tr_html(body), active="progress",
                  extra_head=f'\n  <script src="{base}{up()}assets/exam-page.js" defer></script>')



def qualifications_api() -> dict:
    """GET /api/v1/qualifications: practical qualification per direction (docs/QUALIFICATION.md). Capstones, their
    criteria and rubric come from /api/v1/curriculum; only the prose of this file is translated here."""
    q = json.loads((ROOT / "data" / "qualifications.json").read_text(encoding="utf-8"))
    t = lambda x: i18n.tr(x, "data")
    return {
        "version": q["version"], "passPct": q["passPct"],
        "levels": [{"score": l["score"], "label": t(l["label"]), "hint": t(l["hint"])} for l in q["levels"]],
        "modes": [{"id": m["id"], "label": t(m["label"]), "counts": t(m["counts"])} for m in q["modes"]],
        "package": [t(x) for x in q["package"]],
        "directions": [dict({"id": d["id"], "required": d["required"], "oneOf": d["oneOf"], "gates": d["gates"],
                             "defense": [t(x) for x in d["defense"]]}, **({"note": t(d["note"]), "provisionalSitl": bool(d.get("provisionalSitl"))} if d.get("note") else {}))
                       for d in q["directions"]],
    }


def competencies_api() -> dict:
    """GET /api/v1/competencies: the competence map (docs/COMPETENCIES.md); titles and "can" lines translated."""
    c = json.loads((ROOT / "data" / "competencies.json").read_text(encoding="utf-8"))
    t = lambda x: i18n.tr(x, "data")
    return {"version": c["version"],
            "domains": [{"id": d["id"], "title": t(d["title"])} for d in c["domains"]],
            "skills": [{"id": s["id"], "domain": s["domain"], "title": t(s["title"]), "can": t(s["can"]),
                        "modules": s["modules"], "labs": s["labs"], "gates": s["gates"]} for s in c["skills"]]}

def render_control() -> str:
    """Practice control test of a block (docs/CONTROL-TESTS.md, assets/control-page.js)."""
    base = "../"
    body = f"""    <h1 class="gc-display">{_("Контрольный тест блока")}</h1>
    <p class="gc-muted">{_("Вопросы из квизов всех модулей трека, вперемешку и с заданиями «найди ошибку». Это самопроверка: ответы квизов открыты. Зачётные тесты — в разделе «Экзамены».")}</p>
    <section data-ct="list" hidden>
      <ul class="ct-blocks" data-ct-list></ul>
    </section>
    <section class="gc-panel" data-ct="intro">
      <h2 class="gc-title" data-ct-title></h2>
      <p data-ct-intro>{_("Загружаю…")}</p>
      <div class="progress-actions"><gc-button data-ct-start>{_("Начать тест")}</gc-button> <a href="control.html">{_("Все блоки")}</a></div>
    </section>
    <section data-ct="run" hidden>
      <div data-ct-questions></div>
      <gc-button data-ct-submit>{_("Сдать")}</gc-button>
    </section>
    <section class="gc-panel" data-ct="result" hidden>
      <p class="progress-headline gc-tag" data-ct-score></p>
      <ol class="exam-review" data-ct-review></ol>
      <div class="progress-actions"><gc-button variant="secondary" data-ct-again>{_("Пройти ещё раз")}</gc-button> <a href="control.html">{_("Все блоки")}</a></div>
    </section>"""
    return layout(title=_("Контрольный тест блока"), base=base, body=body, active="progress",
                  extra_head=f'\n  <script src="{base}{up()}assets/control-test.js" defer></script>'
                             f'\n  <script src="{base}{up()}assets/control-page.js" defer></script>')



def render_qualification() -> str:
    """Practical qualification review (docs/QUALIFICATION.md, plan slot 50; assets/qualification-page.js)."""
    base = "../"
    body = f"""    <h1 class="gc-display" data-qf-title>{_("Практическая квалификация")}</h1>
    <p class="gc-muted">{_("Приёмка итоговых проектов направления: обязательные пункты, рубрика 0/1/2 и вопросы защиты. Проверяющий работает по комплекту студента, а не по его отметкам. Ничего не отправляется: вердикт считается в браузере, запись приёмки скачивается файлом.")}</p>
    <p class="gc-callout" data-state="critical" data-qf-error hidden>{_("Не удалось загрузить данные курса.")}</p>
    <section data-qf="list" hidden>
      <ul class="qf-dirs" data-qf-list></ul>
      <p><a href="{REPO_URL}/blob/main/docs/QUALIFICATION.md">{_("Правила приёмки (docs/QUALIFICATION.md)")}</a></p>
    </section>
    <section data-qf="form" hidden>
      <div class="gc-panel qf-setup" data-qf-setup></div>
      <div class="gc-panel">
        <h2 class="gc-title">{_("Комплект")}</h2>
        <ul data-qf-package></ul>
        <p class="gc-label gc-muted">{_("Оценки строк рубрики")}</p>
        <ul data-qf-levels></ul>
      </div>
      <div data-qf-caps></div>
      <div class="gc-panel">
        <h2 class="gc-title">{_("Защита")}</h2>
        <p class="gc-muted">{_("Задай вопросы устно или письменно и запиши ответы. Если студент не может ответить на вопрос об обязательном пункте по своим файлам, этот пункт не подтверждён; иначе строка, о которой вопрос, — не выше 1.")}</p>
        <ol class="qf-defense" data-qf-defense></ol>
      </div>
      <div class="gc-panel qf-result" aria-live="polite">
        <p class="progress-headline"><span class="gc-tag" data-qf-verdict></span></p>
        <ul data-qf-summary></ul>
        <p class="gc-muted">{_("Принято, когда подтверждены все обязательные пункты, нет строк с оценкой 0 и сумма не ниже порога.")}</p>
        <div class="progress-actions"><gc-button data-qf-download>{_("Скачать запись приёмки")}</gc-button> <gc-button variant="secondary" data-qf-print>{_("Печать")}</gc-button> <a href="qualification.html">{_("Все направления")}</a></div>
      </div>
    </section>"""
    return layout(title=_("Практическая квалификация"), base=base, body=body, active="progress",
                  extra_head=f'\n  <script src="{base}{up()}assets/qualification.js" defer></script>'
                             f'\n  <script src="{base}{up()}assets/qualification-page.js" defer></script>')



def render_competencies() -> str:
    """Competence map (docs/COMPETENCIES.md, plan slot 52; assets/competencies.js, assets/competencies-page.js)."""
    base = "../"
    body = f"""    <h1 class="gc-display">{_("Карта компетенций")}</h1>
    <p class="gc-muted">{_("Что ты умеешь, а не только сколько прошёл. ЗНАЕТ — изучены все модули навыка; УМЕЕТ — вдобавок все его лабораторные ПРОВЕРЕНЫ (записаны результаты или файл грейдера); ПОДТВЕРЖДЕНО — вдобавок пункты квалификации приняты другим студентом или преподавателем.")}</p>
    <p class="progress-headline" data-cm-summary aria-live="polite"></p>
    <p class="gc-callout" data-cm-msg hidden></p>
    <section class="gc-panel">
      <h2 class="gc-title">{_("Записи приёмки квалификации")}</h2>
      <p class="gc-muted">{_("Файл, который скачивает проверяющий на странице квалификации. Запись хранится у тебя, поэтому рядом с уровнем видно, кто её подписал: для группы основание — копия у преподавателя.")}</p>
      <ul class="cm-records" data-cm-records></ul>
      <p class="gc-muted" data-cm-norecords>{_("Записей пока нет.")}</p>
      <label class="cm-import">{_("Импортировать запись (.json)")} <input type="file" accept=".json,application/json" data-cm-import></label>
      <p><a href="qualification.html">{_("Практическая квалификация")}</a></p>
    </section>
    <div data-cm-domains></div>"""
    return layout(title=_("Карта компетенций"), base=base, body=body, active="progress",
                  extra_head=f'\n  <script src="{base}{up()}assets/competencies.js" defer></script>'
                             f'\n  <script src="{base}{up()}assets/competencies-page.js" defer></script>')


def render_course_3d(model: dict) -> str:
    """Course structure as a 3D tree (assets/course-3d.js, assets/course-3d-page.js), opened from the home page and
    the account page, no account needed. The <details> tree is the same structure without scripts; the scene reads api/v1/curriculum.json."""
    base = "../"

    def group(g: dict) -> str:
        mods = [model["modules"][i] for i in g["moduleIds"]]
        rows = "".join(f'\n            <li><a href="{base}m/{esc(m["id"])}.html">{esc(m["title"])}</a> {level_tag(m["level"])}</li>' for m in mods)
        return (f'\n        <details data-c3d-node="g:{esc(g["id"])}"><summary>{esc(g["title"])} <span class="gc-muted">· {len(mods)}</span></summary>'
                f'\n          <ul>{rows}\n          </ul>\n        </details>')

    def branch(node: str, title: str, elective: bool) -> str:
        groups = [g for g in model["groups"] if (g["kind"] == "elective") == elective]
        n = sum(len(g["moduleIds"]) for g in groups)
        return (f'\n      <details data-c3d-node="{node}" open><summary>{title} <span class="gc-muted">· {n}</span></summary>'
                + "".join(group(g) for g in groups) + "\n      </details>")

    keys = "".join(f'<span class="c3d__key" data-level="{lv}">{lv}</span>' for lv in ("L1", "L2", "L3", "L4"))
    body = f"""    <h1 class="gc-display">{_("Структура курса в 3D")}</h1>
    <p class="gc-muted">{_("Курс деревом: треки и элективы, в них модули. Нажми на ветку, чтобы развернуть или свернуть её, на модуль — чтобы увидеть сведения о нём. Вращение: тяни одним пальцем или мышью; масштаб: щипок или колесо; сдвиг: двумя пальцами или с клавишей Shift.")}</p>
    <div class="c3d" data-c3d hidden>
      <canvas class="c3d__canvas" role="img" aria-label="{_("Трёхмерное дерево курса. Та же структура списком — ниже на странице.")}"></canvas>
      <div class="c3d__bar">
        <button type="button" class="gc-tag" data-c3d-act="expand">{_("Развернуть всё")}</button>
        <button type="button" class="gc-tag" data-c3d-act="collapse">{_("Свернуть всё")}</button>
        <button type="button" class="gc-tag" data-c3d-act="reset">{_("Сбросить вид")}</button>
        <button type="button" class="gc-tag" data-c3d-act="full" aria-pressed="false">{_("На весь экран")}</button>
      </div>
      <div class="c3d__info" data-c3d-info aria-live="polite" hidden></div>
    </div>
    <p class="gc-callout" data-state="critical" data-c3d-error hidden>{_("Не удалось загрузить данные курса.")}</p>
    <p class="c3d__keys gc-muted"><span>{_("Цвет модуля — уровень:")}</span>{keys}</p>
    <section class="c3d-tree">
      <h2 class="gc-title">{_("Дерево курса")}</h2>{branch("core", _("Треки"), False)}{branch("electives", _("Элективы"), True)}
    </section>"""
    return layout(title=_("Структура курса в 3D"), base=base, body=body, active="course",
                  extra_head=f'\n  <link rel="stylesheet" href="{base}{up()}assets/course-3d.css">'
                             f'\n  <script src="{base}{up()}assets/course-3d.js" defer></script>'
                             f'\n  <script src="{base}{up()}assets/course-3d-page.js" defer></script>')


CONFIG_CHECK_LABS = {"bf-setup-scratch", "inav-setup-scratch", "ap-setup-scratch", "px4-setup-scratch"}   # labs the configuration checker has rules for


def render_config_check() -> str:
    """Configuration checker for the setup-from-scratch labs (plan slot 47, assets/config-check.js)."""
    base = "../"
    body = f"""    <h1 class="gc-display">{_("Проверка конфигурации")}</h1>
    <p class="gc-muted">{_("Вставь diff all из Betaflight или INAV, файл параметров ArduPilot (.param) или PX4 (.params): страница сверит его с критериями лабораторных «настройка с нуля». Текст никуда не отправляется — проверка идёт в браузере.")}</p>
    <section class="gc-panel">
      <label class="cc-label">{_("Формат")} <select data-cc-kind><option value="">{_("определить сам")}</option><option value="betaflight">Betaflight diff all</option><option value="inav">INAV diff all</option><option value="ardupilot">ArduPilot .param</option><option value="px4">PX4 .params</option></select></label>
      <textarea class="cc-input" data-cc-input rows="14" spellcheck="false" placeholder="# diff all"></textarea>
      <div class="progress-actions"><gc-button data-cc-run>{_("Проверить")}</gc-button></div>
      <p class="progress-headline" data-cc-summary aria-live="polite"></p>
      <ul class="cc-results" data-cc-results></ul>
      <p class="gc-muted">{_("Проверка видит только то, что есть в тексте: порядок моторов, калибровку датчиков и failsafe на столе она не заменяет.")}</p>
    </section>"""
    return layout(title=_("Проверка конфигурации"), base=base, body=body, active="progress",
                  extra_head=f'\n  <script src="{base}{up()}assets/config-check.js" defer></script>'
                             f'\n  <script src="{base}{up()}assets/config-check-page.js" defer></script>')


def render_admin(model: dict) -> str:
    base = "../"
    body = """    <h1 class="gc-display">Администрация</h1>
    <section class="gc-panel" data-adm="off">
      <p class="gc-muted">Страница для администрации курса. Нужен вход с ролью admin или superadmin — <a href="account.html">аккаунт</a>.</p>
    </section>
    <section data-adm="on" hidden>
      <div class="gc-panel">
        <p class="gc-label gc-muted">Студенты</p>
        <div class="progress-actions">
          <input type="search" class="adm-filter" placeholder="поиск по имени или почте" data-adm-filter>
          <select class="adm-filter adm-cohort" data-adm-cohort aria-label="Группа"><option value="">все группы</option></select>
          <gc-button variant="secondary" data-adm-csv>CSV</gc-button>
          <gc-button variant="secondary" data-adm-reload>Обновить</gc-button>
        </div>
        <div class="md-table-wrap"><table class="md-table adm-table">
          <thead><tr><th>Имя</th><th>Почта</th><th>Роль</th><th>Группы</th><th>Начато</th><th>Изучено</th><th>Освоено</th><th>Средний балл</th><th>Курс</th><th>Активность</th></tr></thead>
          <tbody data-adm-rows></tbody>
        </table></div>
        <p class="gc-muted">Баллы считает браузер студента (квизы и задачи проверяются на его стороне): это видимость работы, а не экзамен — <code>docs/MULTIUSER-PLAN.md</code>, раздел 6.</p>
      </div>
      <div class="gc-panel" data-adm-detail hidden></div>
      <div class="gc-panel" data-adm-cohorts-panel>
        <p class="gc-label gc-muted">Группы</p>
        <p class="gc-muted">Группа — это фильтр для оценок и CSV. Студента добавляют в группу в таблице выше; сам студент видит только названия своих групп. Удаление группы не трогает оценки.</p>
        <form class="progress-actions acc-form" data-adm-cohort-form>
          <input name="name" class="adm-filter" placeholder="название, например «Весна-2027»" maxlength="100" required data-adm-cohort-name>
          <button type="submit" class="gc-tag">создать группу</button>
        </form>
        <ul class="progress-labs" data-adm-cohorts></ul>
      </div>
      <div class="gc-panel" data-adm-super-panel hidden>
        <p class="gc-label gc-muted">Отображение курса</p>
        <label class="acc-check"><input type="checkbox" data-ready-only> Показывать только готовые модули</label>
        <p class="gc-muted">Прячет на курсе и на путях модули, которые ещё не написаны (тег «СКОРО»). Действует для твоего аккаунта; у студентов этой настройки нет.</p>
      </div>
      <div class="gc-panel" data-adm-invites-panel hidden>
        <p class="gc-label gc-muted">Добавить пользователя</p>
        <p class="gc-muted">Запись говорит, кого ждём: почта, имя, роль и группа. С галочкой «Отправить письмо» на почту сразу уходит письмо от noreply@voron-cloud.uk: ссылка из него создаёт аккаунт с этими именем, ролью и группой, открывает «Кабинет» и просит студента придумать пароль. Без галочки студент регистрируется сам на странице «Кабинет» и получает из записи то же самое; письмо можно отправить и позже — кнопкой в списке.</p>
        <form class="acc-form adm-invite" data-adm-invite-form>
          <label>Почта <input type="email" name="email" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" required></label>
          <label>Имя пользователя <input type="text" name="username" autocomplete="off" autocorrect="off" spellcheck="false" minlength="3" maxlength="32">
            <small class="gc-muted">можно оставить пустым — тогда имя выберет сам студент</small></label>
          <label>Роль <select name="role"><option value="student">студент</option><option value="admin">админ</option></select></label>
          <label>Группа <select name="cohort_id" data-adm-invite-cohort><option value="">без группы</option></select></label>
          <label>Заметка <input type="text" name="note" maxlength="200" autocomplete="off">
            <small class="gc-muted">для администрации, студент её не видит</small></label>
          <label class="acc-check"><input type="checkbox" name="send" value="1" checked> Отправить письмо</label>
          <gc-button type="submit" variant="secondary">Записать приглашение</gc-button>
        </form>
        <ul class="progress-labs" data-adm-invites></ul>
      </div>
      <div class="gc-panel" data-adm-exams-panel>
        <p class="gc-label gc-muted">Экзамены</p>
        <p class="gc-muted">Банк вопросов — JSON: <code>{"title", "pass_pct", "questions_per_attempt", "time_limit_min", "attempts_allowed", "show_review", "questions": [{"q", "options", "answer", "explain"}]}</code>. Файл квиза модуля тоже подходит, но его ответы публичны — для настоящего экзамена готовь закрытый банк и не кладите его в репозиторий.</p>
        <div class="progress-actions">
          <label class="gc-tag" style="cursor:pointer">Загрузить банк JSON <input type="file" accept="application/json" data-adm-exam-file hidden></label>
          <gc-button variant="secondary" data-adm-exam-csv>CSV результатов</gc-button>
        </div>
        <ul class="progress-labs" data-adm-exams></ul>
        <div class="md-table-wrap"><table class="md-table">
          <thead><tr><th>Экзамен</th><th>Студент</th><th>Результат</th><th>Сдан</th><th>Когда</th></tr></thead>
          <tbody data-adm-exam-results></tbody>
        </table></div>
      </div>
      <div class="gc-panel" data-adm-feedback-panel>
        <p class="gc-label gc-muted">Обратная связь</p>
        <p class="gc-muted">Сообщения студентов о уроках и разделах. Текст менять нельзя; статус и служебную заметку видит администрация, автор видит только статус.</p>
        <div class="progress-actions">
          <select class="adm-filter adm-cohort" data-fb-status aria-label="Статус"><option value="">все статусы</option><option value="new">новое</option><option value="in_progress">в работе</option><option value="done">сделано</option><option value="rejected">отклонено</option></select>
          <select class="adm-filter adm-cohort" data-fb-kind aria-label="Тип"><option value="">все типы</option><option value="error">ошибка</option><option value="unclear">непонятно</option><option value="idea">пожелание</option><option value="other">другое</option></select>
          <select class="adm-filter adm-cohort" data-fb-section aria-label="Раздел курса"><option value="">все разделы</option></select>
          <gc-button variant="secondary" data-fb-reload>Обновить</gc-button>
        </div>
        <ul class="nb-list adm-fb" data-adm-feedback></ul>
        <div class="progress-actions"><gc-button variant="secondary" data-fb-more hidden>Показать более старые</gc-button></div>
      </div>
      <div class="gc-panel" data-adm-audit-panel>
        <p class="gc-label gc-muted">Журнал смены ролей</p>
        <ul class="progress-labs" data-adm-audit></ul>
      </div>
    </section>
    <p class="acc-msg" data-acc-msg aria-live="polite"></p>"""
    return layout(title=_("Администрация"), base=base, body=acc_subnav("admin") + tr_html(body) + module_map_tag(model), active="progress",
                  extra_head=f'\n  <script src="{base}{up()}assets/admin-page.js" defer></script>')


def render_page(name: str, title: str) -> str:
    base = "../"
    inner = localized_text(ROOT / "content" / "pages" / f"{name}.html")
    active = name if name in ("glossary", "fails") else "ref"
    title = _(title)
    body = f"""    <p class="gc-breadcrumb"><a href="../ref/index.html">{_("Справочник")}</a><span>{esc(title)}</span></p>
    <div class="gc-prose legacy-page">
{inner}
    </div>"""
    return layout(title=title, base=base, body=body, active=active)


# ---------------------------------------------------------------- search index


def strip_md(text: str) -> str:
    """Plain text for the search index: keep code and identifiers (rpm_filter_min_hz), drop markup."""
    text = re.sub(r"[#*`>|\[\]()]", " ", text)
    return " ".join(text.split())


def search_index(model: dict) -> list[dict]:
    docs = []
    for m in model["modules"].values():
        if m["status"] != "published":
            continue
        raw = module_source(m)
        body = strip_front_matter(raw)
        summary = " ".join(l for l in extract_section(body, "summary").splitlines() if not LESSON_RE.match(l.strip()))
        summary = " ".join(summary.split())
        headings = " ".join(h.strip() for h in re.findall(r"^###\s+(.+)$", body, flags=re.M))
        docs.append({
            "id": m["id"], "type": "module", "title": m["title"], "url": f"m/{m['id']}.html",
            "group": m.get("groupTitle") or "", "level": m["level"], "section": module_section(m), "fw": " ".join(module_fw(m)),
            "summary": summary[:300], "headings": headings,
            "text": strip_md(body)[:6000],
            # the module's own front matter: a translated module carries its tags in its language
            "tags": " ".join(yaml_id_list(parse_front_matter(raw), "tags")
                             or [str(t) for t in (m["articleMeta"].get("tags") or [])]),
        })
    gl = load_glossary()
    for t in gl["terms"]:
        docs.append({"id": "g:" + t["term"], "type": "term", "title": t["term"], "url": "pages/glossary.html",
                     "group": _("Глоссарий"), "level": "", "summary": t["def"], "headings": "", "text": "", "tags": ""})
    for g in model["groups"]:
        c = g.get("capstone")
        if c:
            docs.append({"id": c["id"], "type": "capstone", "title": c["title"], "url": f"cap/{c['id']}.html",
                         "group": g["title"], "level": "", "summary": c.get("result", ""), "headings": "",
                         "text": " ".join(c.get("deliverables", []) + c.get("criteria", [])), "tags": ""})
    for p in model.get("projects", []):
        docs.append({"id": p["id"], "type": "capstone", "title": _("Проект {n}", n=p['num']) + f": {p['title']}", "url": f"projects/{p['id']}.html",
                     "group": _("Проекты"), "level": p.get("level", ""), "summary": p["summary"], "headings": "",
                     "text": " ".join(p.get("stack", []) + p.get("milestones", []) + p.get("acceptance", [])), "tags": ""})
    return docs


SEARCH_EXAMPLES = ("PID", "failsafe", "GPS", "ELRS", "Blackbox", "вибрации", "OSD", "VTX", "компас", "rpm_filter_min_hz", "ATC_RAT_RLL_P", "MAVLink")


def render_search(model: dict) -> str:
    """Search page. With the box empty it was a blank screen (Alex 23 Dec): it now offers example queries,
    the firmware paths, the reference stacks and the reference pages, and hides them once the student types."""
    base = "../"
    chips = "".join(f'<button type="button" class="gc-tag" data-search-example="{esc(q)}">{esc(_(q) if q.isascii() is False else q)}</button>' for q in SEARCH_EXAMPLES)
    paths = "".join(f'<a class="gc-card search-help__card" href="../path/{esc(p["id"])}.html"{fw_attr(p["id"])}><strong>{esc(p["title"])}</strong>'
                    f'<span class="gc-muted">{_("{n} модулей", n=len(p["moduleIds"]))}</span></a>' for p in model["paths"])
    stacks = "".join(f'<a class="gc-tag" href="../ref/{esc(st["key"])}.html"{fw_attr(st["key"])}>{esc(st["title"])}</a>' for st in model["stacks"])
    refs = "".join(f'<a class="gc-tag" href="{k}.html">{esc(_(v))}</a>' for k, v in PAGES.items())
    body = f"""    <h1 class="gc-display">{_("Поиск")}</h1>
    <form class="search-form" role="search">
      <label class="gc-label gc-muted" for="q">{_("Модули, термины, симптомы")}</label>
      <input id="q" class="search-input" type="search" autocomplete="off" placeholder="{_("например: rpm_filter_min_hz, failsafe, инверсия")}">
    </form>
    <p class="gc-muted" id="search-status">{_("Начни вводить запрос.")}</p>
    <div class="search-help" id="search-help">
      <section><h2 class="gc-label">{_("Попробуй запрос")}</h2>
        <div class="search-help__chips">{chips}</div>
        <p class="gc-muted search-help__tip">{_("Имя параметра вводи как есть — ATC_RAT_RLL_P, rpm_filter_min_hz; симптом — своими словами: «дрожит», «не армится», «уходит в сторону».")}</p></section>
      <section><h2 class="gc-label">{_("Начать по своей прошивке")}</h2>
        <div class="gc-grid search-help__grid">{paths}</div></section>
      <section><h2 class="gc-label">{_("Справочник по стекам")}</h2>
        <div class="search-help__chips">{stacks}</div></section>
      <section><h2 class="gc-label">{_("Материалы")}</h2>
        <div class="search-help__chips">{refs}</div></section>
    </div>
    <div id="search-results" class="search-results" aria-live="polite"></div>"""
    return layout(title=_("Поиск"), base=base, body=body, active="search",
                  extra_head=f'\n  <script src="{base}{up()}assets/search.js" defer></script>')


# ---------------------------------------------------------------- grading


def grading_meta(model: dict) -> dict:
    mods = []
    for m in model["modules"].values():
        if m["status"] != "published":
            continue
        lab = m.get("lab")
        mods.append({"id": m["id"], "quiz": (QUIZ_SRC / f"{m['id']}.json").is_file(),
                     "tasks": task_count(m["id"]),
                     "lab": len(lab.get("criteria", [])) if isinstance(lab, dict) else 0})
        if isinstance(lab, dict) and lab.get("measure"):
            mods[-1]["measure"] = lab["measure"]          # value limits per criterion index (docs/PROGRESS-STATUSES.md)
    caps = [{"id": g["capstone"]["id"], "criteria": len(g["capstone"].get("criteria", [])), "group": g["id"]}
            for g in model["groups"] if g.get("capstone")]
    caps += [{"id": p["id"], "criteria": len(p.get("acceptance", [])), "group": p.get("capstoneFor"), "project": True}
             for p in model.get("projects", [])]
    return {"version": 2, "pass": 80, "weights": {"quiz": 40, "lab": 60, "withTasks": {"quiz": 30, "tasks": 30, "lab": 40}},
            "modules": mods, "capstones": caps}


# ---------------------------------------------------------------- numeric tasks


def task_count(module_id: str) -> int:
    p = TASKS_SRC / f"{module_id}.json"
    if not p.is_file():
        return 0
    return len(json.loads(p.read_text(encoding="utf-8")).get("tasks", []))


def _fmt_num(v) -> str:
    if isinstance(v, str):
        return v
    if abs(v - round(v)) < 1e-9:
        return str(int(round(v)))
    return f"{v:.4g}".rstrip("0").rstrip(".")


def task_working(expr: str, vals: dict) -> str:
    """The answer formula with this variant's numbers in it, in readable notation, for «Показать решение»."""
    def num(mm):
        name = mm.group(0)
        if name in vals:
            if isinstance(vals[name], str):
                return f"«{vals[name]}»"
            v = _fmt_num(vals[name])
            return f"({v})" if v.startswith("-") else v
        return name
    out = re.sub(r"\s*[+-]\s*1e-\d+", "", expr)   # rounding guards (floor/ceil) are not part of the method
    out = re.sub(r"(?<![\w.])[A-Za-z_][A-Za-z0-9_]*(?![\w(])", num, out)
    for a, b in (("math.sqrt(", "√("), ("math.pi", "π"), ("math.log10(", "lg("), ("math.log(", "ln("), ("math.exp(", "exp("),
                 ("math.atan(", "atan("), ("math.sin(", "sin("), ("math.cos(", "cos("), ("math.tan(", "tan("),
                 ("math.radians(", "rad("), ("math.degrees(", "deg("), ("math.floor(", "floor("), ("math.ceil(", "ceil("),
                 ("**", "^"), ("*", " · "), ("/", " / ")):
        out = out.replace(a, b)
    out = re.sub(r"math\.([a-z0-9_]+)\(", r"\1(", out)
    out = re.sub(r"\s+", " ", out).replace("( ", "(").replace(" )", ")").strip()
    return html.escape(out)


def build_task_variants(bank: dict) -> dict:
    """Expand a parametrised bank into concrete variants with precomputed answers.
    Deterministic (seeded by module/task id) so the published JSON is stable between builds."""
    import math
    import random
    out = {"module": bank["module"], "tasks": []}
    for t in bank["tasks"]:
        rng = random.Random(f"{bank['module']}/{t['id']}")
        variants = []
        seen: set[tuple] = set()
        tries = 0
        while len(variants) < TASK_VARIANTS and tries < 200:
            tries += 1
            vals = {}
            for name, spec in t.get("params", {}).items():
                if isinstance(spec, list):
                    vals[name] = rng.choice(spec)
                else:
                    step = spec.get("step", 1)
                    n = int(round((spec["max"] - spec["min"]) / step))
                    vals[name] = round(spec["min"] + step * rng.randint(0, n), 6)
            key = tuple(sorted(vals.items()))
            if key in seen:
                continue
            seen.add(key)
            ans = eval(t["answer"], {"__builtins__": {"min": min, "max": max, "abs": abs, "round": round}, "math": math}, dict(vals))  # authored by us, not user input
            if not math.isfinite(ans):
                continue
            # "labels": {"param": {"<value>": "<shown text>"}} lets a translation show a string parameter in its own
            # language while the answer formula keeps comparing the source value
            labels = t.get("labels", {})
            statement = re.sub(r"\{([A-Za-z0-9_]+)\}",
                               lambda mm: labels.get(mm.group(1), {}).get(str(vals[mm.group(1)]), _fmt_num(vals[mm.group(1)])), t["statement"])
            if re.search(r"\{[A-Za-z0-9_]+\}", statement):
                raise SystemExit(f"task {bank['module']}/{t['id']}: statement keeps an unfilled {{parameter}}")
            variants.append({"values": vals, "statement": format_inline(statement), "answer": round(float(ans), 6),
                             "work": task_working(t["answer"], vals)})
        if not variants:
            raise SystemExit(f"task {bank['module']}/{t['id']}: no finite variants")
        out["tasks"].append({"id": t["id"], "title": t["title"], "unit": t.get("unit", ""), "tol": t.get("tol", 0.03),
                             "abs": t.get("abs", 0), "solution": format_inline(t.get("solution", "")), "variants": variants})
    return out


def render_progress(model: dict) -> str:
    """Student transcript: every path/track with module-level scores. Filled by progress.js."""
    base = "../"
    def table(title, ids, anchor):
        rows = "".join(
            f'<tr data-row="{esc(i)}"><td><a href="{base}m/{esc(i)}.html">{esc(model["modules"][i]["title"])}</a></td>'
            f'<td class="num" data-cell="quiz">—</td><td class="num" data-cell="lab">—</td><td class="num" data-cell="score">—</td><td data-cell="status"></td></tr>'
            for i in ids if model["modules"][i]["status"] == "published"
        )
        return f"""      <section class="gc-panel" id="{esc(anchor)}">
        <h2 class="gc-title">{esc(title)}</h2>
        <p class="gc-muted" data-group-summary="{esc(','.join(i for i in ids if model['modules'][i]['status'] == 'published'))}"></p>
        <div class="table-wrap"><table class="progress-table"><thead><tr><th>{_("Модуль")}</th><th>{_("Квиз")}</th><th>{_("Лаба")}</th><th>{_("Балл")}</th><th>{_("Статус")}</th></tr></thead><tbody>{rows}</tbody></table></div>
      </section>"""
    paths = "".join(table(_("Путь: {t}", t=p['title']), p["moduleIds"], f"path-{p['id']}") for p in model["paths"])
    tracks = "".join(table(_("Трек {n}", n=g['index']) + f": {g['title']}", g["moduleIds"], f"track-{g['id']}") for g in model["groups"] if g["kind"] == "track")
    caps = "".join(
        f'<li data-cap="{esc(g["capstone"]["id"])}"><a href="{base}cap/{esc(g["capstone"]["id"])}.html">{esc(g["capstone"]["title"])}</a> <span class="gc-tag" data-cap-status></span></li>'
        for g in model["groups"] if g.get("capstone")
    )
    projs = "".join(
        f'<li data-cap="{esc(pr["id"])}"><a href="{base}projects/{esc(pr["id"])}.html">{_("Проект {n}", n=pr["num"])}: {esc(pr["title"])}</a> <span class="gc-tag" data-cap-status></span></li>'
        for pr in sorted(model.get("projects", []), key=lambda x: x["num"])
    )
    projs_html = (f'<p class="gc-label gc-muted">{_("Проекты «ПО для БАС»")}</p><ul class="progress-caps">{projs}</ul>' if projs else "")
    all_pub = [m["id"] for m in model["modules"].values() if m["status"] == "published"]
    body = f"""    <h1 class="gc-display">{_("Мой прогресс")}</h1>
    <div class="gc-callout guest-only" data-state="info"><a href="account.html">{_("Войди в кабинет")}</a>{_(", чтобы видеть свой прогресс, закладки и конспекты на любом устройстве.")}</div>
    <div class="user-only">
    <p class="gc-muted">{_("Балл модуля = 40% квиз (лучшая попытка) + 60% лабораторная; в модулях с задачами — 30% квиз + 30% задачи + 40% лабораторная. Статусы: «изучен» — квиз ≥ 80% и все задачи решены; «выполнен» — отмечены все пункты лабораторной; «проверен» — у каждого пункта есть результат: запись (✎) или файл грейдера (⚙); «зачтён» — изучен и проверен. Ручная отметка видна как «отмечен», это честно другое.")}</p>
    <div class="gc-callout" data-state="caution" data-backup-note hidden><span data-backup-text></span> <span class="progress-actions"><button type="button" class="gc-tag" data-state="ok" data-backup-now>{_("Скачать копию")}</button> <a class="gc-tag" href="#backup">{_("Как восстановить")}</a> <button type="button" class="gc-tag" data-backup-later>{_("Напомнить позже")}</button></span></div>
    <div class="gc-callout" data-state="info" data-status-note hidden>{_("Зачёт теперь требует записанного результата или файла грейдера по каждому пункту лабораторной; прежние отметки сохранены и показаны как «выполнен».")} <button type="button" class="gc-tag" data-status-note-close>{_("Понятно")}</button></div>
    <section class="gc-panel">
      <p class="gc-label gc-muted">{_("Весь курс")}</p>
      <p class="progress-headline" data-group-summary="{esc(','.join(all_pub))}"></p>
      <div class="gc-progress" role="progressbar" aria-label="{_("Общий балл")}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" data-progress-of="{esc(','.join(all_pub))}" style="--gc-value: 0%"></div>
      <p><a href="control.html">{_("Контрольные тесты блоков")}</a> <span class="gc-muted">{_("— лучший результат по каждому треку")}</span></p>
      <p><a href="competencies.html">{_("Карта компетенций")}</a> <span class="gc-muted">{_("— навыки: знает, умеет, подтверждено")}</span></p>
      <p><a href="qualification.html">{_("Практическая квалификация")}</a> <span class="gc-muted">{_("— приёмка итоговых проектов по направлениям")}</span></p>
      <p><a href="config-check.html">{_("Проверка конфигурации")}</a> <span class="gc-muted">{_("— diff all или .param против критериев лабораторных")}</span></p>
      <p class="gc-label gc-muted">{_("Итоговые проекты")}</p>
      <ul class="progress-caps">{caps}</ul>
      {projs_html}
    </section>
    <section class="gc-panel" id="history">
      <h2 class="gc-title">{_("История")}</h2>
      <p class="gc-muted">{_("Последние открытые уроки и раздел, на котором ты остановился. Хранится в твоём аккаунте.")}</p>
      <div data-history-list></div>
    </section>
    <section class="gc-panel" id="bookmarks">
      <h2 class="gc-title">{_("Закладки")}</h2>
      <p class="gc-muted">{_("Уроки и разделы, отмеченные ☆. После входа в аккаунт они есть на всех устройствах.")}</p>
      <div data-nb-list="bookmarks"></div>
    </section>
    <section class="gc-panel" id="notes">
      <h2 class="gc-title">{_("Конспекты")}</h2>
      <p class="gc-muted">{_("Твои заметки к урокам и разделам — только текст. Выгрузка — один файл .md со всеми заметками.")}</p>
      <div data-nb-list="notes"></div>
    </section>
    <h2 class="gc-title section-title">{_("По прошивке")}</h2>
{paths}
    <h2 class="gc-title section-title">{_("По навыкам")}</h2>
{tracks}
""" + tr_html("""    <section class="gc-panel" id="backup">
      <p class="gc-label gc-muted">Данные</p>
      <p class="gc-muted">Прогресс хранится в твоём аккаунте и виден на любом устройстве после входа. Экспорт — это копия в файле на всякий случай.</p>
      <div class="progress-actions">
        <gc-button variant="secondary" data-export>Скачать JSON</gc-button>
        <label class="gc-tag" style="cursor:pointer">Импорт JSON <input type="file" accept="application/json" data-import hidden></label>
        <gc-button variant="secondary" data-reset>Сбросить всё</gc-button>
      </div>
      <details class="backup-guide" data-backup-guide>
        <summary>Как сделать копию и восстановить прогресс</summary>
        <ol>
          <li>Нажми «Скачать JSON». Сохранится файл uav-student-progress-ГГГГ-ММ-ДД.json: квизы, задачи, отметки и записи лабораторных, результаты грейдеров, контрольные тесты и загруженные квалификации.</li>
          <li>Храни файл вне браузера, например в облаке или на другом устройстве. Новую копию стоит делать после заметного шага: зачтённого модуля или контрольного теста. Страница напомнит, если копии нет больше 30 дней.</li>
          <li>Чтобы восстановить прогресс, открой эту страницу в нужном браузере и выбери файл в «Импорт JSON». Файл заменяет прогресс этого браузера, поэтому, если прогресс уже есть, страница сначала спросит.</li>
          <li>Закладки, история и конспекты в этот файл не входят. После входа они хранятся в аккаунте, а конспекты можно выгрузить отдельным файлом .md в разделе «Конспекты».</li>
        </ol>
      </details>
    </section>
    <section class="gc-panel">
      <p class="gc-label gc-muted">Результаты грейдеров</p>
      <p class="gc-muted">Грейдеры курса (<code>examples/sitl-pymavlink/check_lab_log.py</code>, <code>examples/blackbox-grader/check_bf_log.py</code>) с флагом <code>--json result.json</code> пишут файл результата. Загрузи его — пункты лабораторных, которые грейдер действительно проверил и которые прошли, отметятся сами; в таблице они помечены «⚙». Это самопроверка: файл можно подделать, он показывает, что грейдер запускали, а не что кто-то принял работу.</p>
      <div class="progress-actions">
        <label class="gc-tag" style="cursor:pointer">Импорт результата грейдера <input type="file" accept="application/json" data-lab-import hidden></label>
        <span class="gc-muted" data-lab-msg aria-live="polite"></span>
      </div>
      <ul class="progress-labs" data-lab-results></ul>
    </section>""") + "\n    </div>"
    return layout(title=_("Мой прогресс"), base=base, body=acc_subnav("progress") + body + module_map_tag(model), active="progress",
                  extra_head=f'\n  <script src="{base}{up()}assets/progress-page.js" defer></script>')


# ---------------------------------------------------------------- static API


def api_payload(model: dict) -> dict:
    """Shape of GET /api/v1/curriculum. Keep stable: a future server returns the same JSON."""
    def mod(m):
        return {
            "id": m["id"], "title": m["title"], "level": m["level"], "hours": m.get("hours"),
            "status": m["status"], "prerequisites": m.get("prerequisites", []),
            "objectives": m.get("objectives", []), "lab": m.get("lab"), "url": f"m/{m['id']}.html",
        }
    return {
        "version": 1,
        "paths": [{"id": p["id"], "title": p["title"], "goal": p["goal"],
                   "stages": [{"title": st["title"], "modules": st["modules"]} for st in p["stages"]],
                   "url": f"path/{p['id']}.html"} for p in model["paths"]],
        "groups": [
            {"id": g["id"], "kind": g["kind"], "title": g["title"], "level": g.get("level"),
             "goal": g.get("goal"), "capstone": g.get("capstone"),
             "modules": [mod(model["modules"][i]) for i in g["moduleIds"]]}
            for g in model["groups"]
        ],
    }


# ---------------------------------------------------------------- main


def write_pwa() -> None:
    """Service worker with a versioned precache of the shared assets and the visitor's language
    tree (~10 MB compressed on the first visit, then only the changed files) and a web manifest.
    The worker lists a content hash per file and derives its cache name from the list, so every publish that
    changes anything produces a new cache and old caches are dropped on activate. A hash stands on its own
    line under the file name: branches that change different pages then merge sw.js without a conflict."""
    # shared files plus one language tree: the worker is registered as sw.js?lang=<code> (assets/offline.js)
    # and precaches only the visitor's language
    files: list[str] = ["index.html", "manifest.webmanifest"]
    for d in GENERATED_DIRS:
        for f in sorted((ROOT / d).rglob("*")):
            if f.is_file():
                files.append(f.relative_to(ROOT).as_posix())
    trees = {i18n.SOURCE: []}
    for l in i18n.LANGS[1:]:
        trees[l["code"]] = sorted(f.relative_to(ROOT).as_posix() for f in (ROOT / l["dir"]).rglob("*") if f.is_file())
    for f in sorted((ROOT / "assets").rglob("*")):
        # lesson headers are fetched with the lesson, never precached: 176 of them would bloat the offline copy
        if f.is_file() and "assets/img/lessons/" not in f.relative_to(ROOT).as_posix():
            files.append(f.relative_to(ROOT).as_posix())
    for f in sorted((ROOT / GC).rglob("*")):
        if f.is_file():
            files.append(f.relative_to(ROOT).as_posix())

    def listing(rels: list[str]) -> str:
        # no hash for the manifest (written below) and for the files collected from every lesson: after a merge
        # their hash would match neither branch, and the lesson pages behind them are hashed anyway
        def digest(rel: str) -> str:
            if rel == "manifest.webmanifest" or rel.endswith(
                    ("api/v1/search.json", "api/v1/headings.json", "api/v1/lessons.json", "pages/fails.html")):
                return ""
            return hashlib.sha1((ROOT / rel).read_bytes()).hexdigest()[:10]
        return "{\n" + ",\n".join(f'{json.dumps(rel, ensure_ascii=False)}:\n"{digest(rel)}"' for rel in rels) + "\n}"

    tree_js = ",\n".join(f'"{code}": {listing(rels)}' for code, rels in trees.items())
    sw = f"""/* Generated by scripts/build_site.py — do not edit. */
const LANG = new URL(self.location.href).searchParams.get("lang") || "{i18n.SOURCE}";
// file: content hash; the source-language tree and shared assets, then one tree per other language
const SHARED = {listing(files)};
const TREES = {{
{tree_js}
}};
// cache name: FNV-1a over all the hashes, so any changed file gives a new cache
let sum = 0x811c9dc5;
for (const ch of JSON.stringify([SHARED, TREES])) sum = Math.imul(sum ^ ch.charCodeAt(0), 0x01000193) >>> 0;
const VERSION = "uav-student-" + sum.toString(16).padStart(8, "0") + "-" + LANG;
// shared assets plus the tree of the visitor's language; the source-language tree (it lives at the root, in SHARED)
// only for its own readers
const SOURCE_TREE = /^({"|".join(GENERATED_DIRS)})\\//;
const FILES = Object.assign({{}}, SHARED, TREES[LANG]);
const PRECACHE = Object.keys(FILES).filter((rel) => LANG === "{i18n.SOURCE}" || !SOURCE_TREE.test(rel));
const scopeUrl = new URL(self.registration.scope);
const toUrl = (rel) => new URL(rel, scopeUrl).href;
// kept inside each cache: file -> content hash of everything the install saved there
const SAVED = toUrl("sw-saved.json");
const savedIn = async (cache) => {{ const list = await cache.match(SAVED); return list ? list.json() : {{}}; }};
// the site file behind an address: "https://site/uk/?path=x" -> "uk/index.html"
const relOf = (href) => new URL(href).pathname.slice(scopeUrl.pathname.length).replace(/(^|\\/)$/, "$1index.html");
let saved;   // this version's list, read once per start of the worker

self.addEventListener("install", (event) => {{
  event.waitUntil((async () => {{
    // the server replaces the files of a publish one by one, sw.js not last: a page taken too early would stay old here
    await new Promise((done) => setTimeout(done, 5000));
    const cache = await caches.open(VERSION);
    // A publish changes a few files out of a thousand: copy the rest from the previous caches, download the changed ones.
    const old = [];
    for (const key of await caches.keys()) {{
      if (!key.startsWith("uav-student-") || key === VERSION) continue;
      const from = await caches.open(key), list = await from.match(SAVED);
      if (list) old.push({{ from, hashes: await list.json() }});
    }}
    const saved = {{}};
    // Does the copy hold what the hash says? The server writes the design system last, and pictures can come from a cache
    // on the way. Not for pages: Cloudflare may add its own script to them, and the wait above covers them.
    const right = async (res, rel) => rel.endsWith(".html") || !FILES[rel] ||
      Array.from(new Uint8Array(await crypto.subtle.digest("SHA-1", await res.clone().arrayBuffer())),
        (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 10) === FILES[rel];
    const save = async (rel) => {{
      const url = toUrl(rel), hash = FILES[rel];
      const prev = hash && old.find((o) => o.hashes[rel] === hash);
      // already here: an earlier install of this version was cut short (browsers stop one after about 5 minutes)
      const hit = await cache.match(url) || (prev && await prev.from.match(url));
      if (hit && await right(hit, rel)) await cache.put(url, hit);
      else {{
        // the hash in the address gets past an older copy on Cloudflare: a copy saved here is kept until it changes
        const res = await fetch(url + (hash ? "?v=" + hash : ""), {{ cache: "reload", priority: "low" }});
        if (!res.ok) return;
        const ok = await right(res, rel);
        await cache.put(url, res);
        if (!ok) return;   // kept for offline, but not listed: with a network it comes from the server
      }}
      saved[rel] = hash;
    }};
    // a few at a time, so that the page being read comes first; a missing file must not block offline mode
    const chunk = 6;
    for (let i = 0; i < PRECACHE.length; i += chunk) {{
      await Promise.all(PRECACHE.slice(i, i + chunk).map((rel) => save(rel).catch(() => {{ /* skip */ }})));
    }}
    await cache.put(SAVED, new Response(JSON.stringify(saved))).catch(() => {{ /* storage full: the next publish downloads all */ }});
    await self.skipWaiting();
  }})());
}});

self.addEventListener("activate", (event) => {{
  event.waitUntil((async () => {{
    const old = (await caches.keys()).filter((k) => k.startsWith("uav-student-") && k !== VERSION);
    const before = await Promise.all(old.map(async (k) => savedIn(await caches.open(k))));
    await Promise.all(old.map((k) => caches.delete(k)));
    const own = await caches.open(VERSION);
    const reqs = await own.keys();
    await Promise.all(reqs.filter((r) => /^\\/(rest|auth|storage|functions|realtime)\\/v1(\\/|$)/.test(new URL(r.url).pathname)).map((r) => own.delete(r)));
    await self.clients.claim();
    const clients = await self.clients.matchAll({{ type: "window" }});
    clients.forEach((c) => {{
      // an open page that this publish changed (or its quiz or tasks) shows the old text: assets/offline.js offers the new one
      const page = relOf(c.url), parts = [page, ...["quiz", "tasks"].map((d) => page.replace(/(^|\\/)m\\/([^/]+)\\.html$/, `$1${{d}}/$2.json`))];
      const changed = parts.some((rel) => FILES[rel] && before.some((list) => list[rel] && list[rel] !== FILES[rel]));
      c.postMessage({{ type: "offline-ready", version: VERSION, files: PRECACHE.length, changed }});
    }});
  }})());
}});

// A page found out that it is older than the theme it has to show (THEME_BOOT). The saved set is not served first any more:
// until the next install everything comes from the server and renews the copy here, which is left for offline.
self.addEventListener("message", (event) => {{
  if (event.data !== "outdated") return;
  event.waitUntil((async () => {{
    await (await caches.open(VERSION)).put(SAVED, new Response("{{}}"));
    saved = Promise.resolve({{}});
    event.ports[0].postMessage("");
  }})());
}});

self.addEventListener("fetch", (event) => {{
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== scopeUrl.origin) return;              // CDN/external: leave to the network
  // The accounts backend lives on the same origin (/rest/v1, /auth/v1, /storage/v1, /functions/v1): never cache it.
  // Cached, a profile or progress read came back stale (a changed photo did not show on the device that changed
  // it), and with ignoreSearch one user's answer could be served for another query in the same browser.
  if (/^\\/(rest|auth|storage|functions|realtime)\\/v1(\\/|$)/.test(url.pathname)) return;
  // Lab archives: straight to the network, so a fixed examples/ file is never served from an old cached zip.
  if (url.pathname.includes("/files/") && url.pathname.endsWith(".zip")) return;
  event.respondWith((async () => {{
    const cache = await caches.open(VERSION);
    const list = await (saved = saved || savedIn(cache).catch(() => ({{}}))), rel = relOf(url);
    // A page the install saved, and what such a page loads: from the cache, without waiting for the server. They were
    // saved together, so a page does not start with the script of another version. A publish arrives as a new sw.js (the
    // browser looks for one each time a page opens), which saves a whole new set and then takes over.
    if (list[rel] && (req.mode === "navigate" || !req.referrer || list[relOf(req.referrer)])) {{
      const hit = await cache.match(toUrl(rel));
      // a new Response for a page: the saved one carries the address it was downloaded from (?v=)
      if (hit) return req.mode === "navigate" ? new Response(hit.body, hit) : hit;
    }}
    const keep = (res) => {{ if (res && res.ok && !list[rel] && url.pathname.startsWith(scopeUrl.pathname)) cache.put(req, res.clone()); }};
    // the rest (pages of another language, files of every lesson such as search.json): network first (revalidated past
    // the HTTP cache), the cache only offline
    if (req.mode === "navigate" || /\\.(html|js|css|json|webmanifest)$/.test(url.pathname) || url.pathname.endsWith("/")) {{
      try {{
        const res = await fetch(req, {{ cache: "no-cache" }});
        keep(res);
        return res;
      }} catch (e) {{
        const hit = await cache.match(req, {{ ignoreSearch: true }}) || await cache.match(toUrl(rel));
        if (hit) return req.mode === "navigate" ? new Response(hit.body, hit) : hit;
        const fallback = await cache.match(toUrl("index.html"));
        return fallback || new Response("Offline", {{ status: 503 }});
      }}
    }}
    const cached = await cache.match(req, {{ ignoreSearch: true }});
    if (cached) {{
      // fonts, images, diagrams: stale-while-revalidate, serve cache, refresh in background
      event.waitUntil(fetch(req).then(keep).catch(() => {{}}));
      return cached;
    }}
    try {{
      const res = await fetch(req);
      keep(res);
      return res;
    }} catch (e) {{
      const fallback = await cache.match(toUrl("index.html"));
      return fallback || new Response("Offline", {{ status: 503 }});
    }}
  }})());
}});
"""
    write(ROOT / "sw.js", sw)
    manifest = {
        "name": SITE_TITLE, "short_name": "UAV Education", "lang": "ru", "start_url": "./index.html",
        "scope": "./", "display": "standalone", "background_color": THEMES[0][2], "theme_color": THEMES[0][2],
        "description": "Инженерный курс по БПЛА: от физики полёта до своих прошивок и бортовых компьютеров.",
        "icons": [{"src": "assets/favicon.svg", "sizes": "any", "type": "image/svg+xml", "purpose": "any"}],
    }
    write(ROOT / "manifest.webmanifest", json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")


def json_rows(data) -> str:
    """JSON with one row per lesson and an empty line between rows, so that branches changing different
    lessons merge the file without a conflict."""
    dump = lambda x: json.dumps(x, ensure_ascii=False, separators=(",", ":"))
    if isinstance(data, dict):
        return "{\n" + ",\n\n".join(f"{dump(k)}:{dump(v)}" for k, v in data.items()) + "\n}\n"
    return "[\n" + ",\n\n".join(map(dump, data)) + "\n]\n"


def write(path: Path, text: str) -> None:
    if path.suffix == ".html" and "<!--LANG-ALTERNATES-->" in text:
        tree = ROOT / i18n.lang_dir() if i18n.lang_dir() else ROOT
        alts = alternates_for(path.relative_to(tree).as_posix())
        head = "".join(f'\n  <link rel="alternate" hreflang="{i18n.BY_CODE[c]["htmlLang"]}" href="{u}">' for c, u in alts.items())
        head += f'\n  <link rel="alternate" hreflang="x-default" href="{alts[DEFAULT_LANG]}">'   # the language for everyone else
        text = text.replace("\n  <!--LANG-ALTERNATES-->", head + "\n  " + LANG_REDIRECT, 1)
        for c, u in alts.items():
            text = text.replace(f'href="#lang-{c}"', f'href="{u}"', 1)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def build_language(code: str) -> dict:
    """Build one language tree: the source language at the repository root, others under /<dir>/."""
    i18n.set_lang(code)
    HEADINGS.clear()
    out = ROOT / i18n.lang_dir() if i18n.lang_dir() else ROOT
    model = build_model()
    if out == ROOT:
        for d in GENERATED_DIRS:
            shutil.rmtree(ROOT / d, ignore_errors=True)
    else:
        shutil.rmtree(out, ignore_errors=True)

    write(out / "index.html", render_home(model))
    for m in model["modules"].values():
        page = render_module(m, model)
        write(out / "m" / f"{m['id']}.html", page)
        heads = {i: re.sub(r"<[^>]+>", "", t).strip() for i, t in HEADING_ID_RE.findall(page)}
        if heads:
            HEADINGS[m["id"]] = heads
    for p in model["paths"]:
        write(out / "path" / f"{p['id']}.html", render_path(p, model))
    for g in model["groups"]:
        if g.get("capstone"):
            write(out / "cap" / f"{g['capstone']['id']}.html", render_capstone(g, model))
    if model.get("projects"):
        write(out / "projects" / "index.html", render_projects_index(model))
        for pr in model["projects"]:
            write(out / "projects" / f"{pr['id']}.html", render_project(pr, model))
    write(out / "ref" / "index.html", render_ref_index(model))
    for s in model["stacks"]:
        write(out / "ref" / f"{s['key']}.html", render_ref_stack(s, model))
    for name, title in PAGES.items():
        if name == "fails":
            write(out / "pages" / "fails.html", render_fails(model))
        elif name == "formulas":
            write(out / "pages" / "formulas.html", render_formulas(model))
        elif name == "glossary":
            write(out / "pages" / "glossary.html", render_glossary(model))
        elif name == "firmware":
            write(out / "pages" / "firmware.html", render_firmware(model))
        else:
            write(out / "pages" / f"{name}.html", render_page(name, title))
    if QUIZ_SRC.is_dir():
        for q in QUIZ_SRC.glob("*.json"):
            # served without "source_hash": that key is translation bookkeeping, not part of the quiz
            write(out / "quiz" / q.name, i18n.without_hash_key(localized_text(q)))
    if TASKS_SRC.is_dir():
        for t in sorted(TASKS_SRC.glob("*.json")):
            bank = json.loads(localized_text(t))
            write(out / "tasks" / t.name, json.dumps(build_task_variants(bank), ensure_ascii=False) + "\n")
    write(out / "pages" / "search.html", render_search(model))
    write(out / "pages" / "about.html", render_about(model))
    write(out / "pages" / "progress.html", render_progress(model))
    write(out / "pages" / "account.html", render_account(model))
    write(out / "pages" / "admin.html", render_admin(model))
    write(out / "pages" / "exam.html", render_exam())
    write(out / "pages" / "control.html", render_control())
    write(out / "pages" / "config-check.html", render_config_check())
    write(out / "pages" / "qualification.html", render_qualification())
    write(out / "pages" / "competencies.html", render_competencies())
    write(out / "pages" / "course-3d.html", render_course_3d(model))
    write(out / "api" / "v1" / "grading.json", json.dumps(grading_meta(model), ensure_ascii=False, indent=2) + "\n")
    write(out / "api" / "v1" / "qualifications.json", json.dumps(qualifications_api(), ensure_ascii=False, indent=1) + "\n")
    write(out / "api" / "v1" / "competencies.json", json.dumps(competencies_api(), ensure_ascii=False, indent=1) + "\n")
    write(out / "api" / "v1" / "search.json", json_rows(search_index(model)))
    # section headings of every lesson in this language: lists of bookmarks and notes show a section by its
    # current name in the page's language, not by the text saved with the bookmark (assets/notes.js)
    write(out / "api" / "v1" / "headings.json", json_rows(HEADINGS))
    write(out / "api" / "v1" / "curriculum.json", json.dumps(api_payload(model), ensure_ascii=False, indent=2) + "\n")
    # titles only, for the quick jump in the header (assets/nav.js): [url, title, where it belongs, firmwares];
    # the firmwares ("ardupilot px4", "" for none) are what the firmware filter reads (assets/fw-filter.js)
    jump = [[f"path/{p['id']}.html", p["title"], _("Путь"), p["id"] if p["id"] in FIRMWARES else ""] for p in model["paths"]]
    jump += [[f"m/{m['id']}.html", m["title"], m["groupTitle"] or (m.get("articleMeta") or {}).get("stackTitle") or "", " ".join(module_fw(m))]
             for m in model["modules"].values() if m["status"] == "published"]
    write(out / "api" / "v1" / "nav.json", json.dumps(jump, ensure_ascii=False, separators=(",", ":")) + "\n")
    write(out / "api" / "v1" / "lessons.json", json_rows(lesson_cards(model)))
    return model


def write_redirects(code: str) -> None:
    """Pages under a language's former URL directory ("oldDirs") that send visitors to the current one."""
    l = i18n.BY_CODE[code]
    new = ROOT / l["dir"]
    for old in l.get("oldDirs", []):
        shutil.rmtree(ROOT / old, ignore_errors=True)
        for f in sorted(new.rglob("*.html")):
            rel = f.relative_to(new).as_posix()
            target = "../" * (rel.count("/") + 1) + l["dir"] + "/" + rel
            script = f'<script>location.replace("{target}" + location.search + location.hash)</script>'
            write(ROOT / old / rel, f"""<!doctype html>
<html lang="{l['htmlLang']}"><head><meta charset="utf-8">{csp_meta(script)}
<title>{esc(l['name'])}</title>
<link rel="canonical" href="{target}">
<meta http-equiv="refresh" content="0; url={target}">
{script}
</head><body><p><a href="{target}">{esc(l['name'])}</a></p></body></html>
""")


def write_js_catalogs() -> None:
    """assets/i18n/<lang>.js: the interface catalog for the browser (window.UAV_I18N_CATALOG)."""
    d = ROOT / "assets" / "i18n"
    shutil.rmtree(d, ignore_errors=True)
    for l in i18n.LANGS[1:]:
        cat = i18n.catalog(l["code"])
        write(d / f"{l['code']}.js", "/* Generated by scripts/build_site.py from i18n/" + l["code"] + "/ui.json — do not edit. */\n"
              "window.UAV_I18N_CATALOG = " + json.dumps(cat, ensure_ascii=False, sort_keys=True) + ";\n")


def main() -> None:
    write_lab_zips()
    write_js_catalogs()
    assert i18n.LANGS[0]["code"] == i18n.SOURCE, "the source language is built first: translations reuse its heading ids"
    stats = []
    for l in i18n.LANGS:
        model = build_language(l["code"])
        write_redirects(l["code"])
        st = TRANSLATION_STATE.get(l["code"], {})
        n_pub = sum(1 for m in model["modules"].values() if m["status"] == "published")
        if l["code"] == i18n.SOURCE:
            n_quiz = len(list(QUIZ_SRC.glob("*.json"))) if QUIZ_SRC.is_dir() else 0
            n_tasks = sum(task_count(p.stem) for p in TASKS_SRC.glob("*.json")) if TASKS_SRC.is_dir() else 0
            stale = sum(1 for v in st.values() if v == "stale")
            stats.append(f"built: {len(model['modules'])} module pages ({n_pub} written, {n_quiz} with quiz, {n_tasks} numeric tasks), "
                         f"{len(model['stacks'])} stacks, {len(PAGES)} pages" + (f"; {stale} Russian lessons lag English" if stale else ""))
        else:
            ok = sum(1 for v in st.values() if v == "ok")
            stale = sum(1 for v in st.values() if v == "stale")
            miss = len(i18n.missing.get(l["code"], ()))
            own = sum(1 for m in model["modules"].values() if m["status"] == "published"
                      and i18n.own_translated_path(ROOT / m["articleMeta"]["sourceFile"], l["code"]).is_file())
            via = f" ({own} own, the rest from {l['fallback']})" if l.get("fallback") else ""
            stats.append(f"  /{l['dir']}/: modules translated {ok}/{n_pub}{via}" + (f" ({stale} stale)" if stale else "")
                         + f", interface strings missing {miss}")
    i18n.set_lang(i18n.SOURCE)
    write_pwa()
    print("\n".join(stats))
    # interface strings the build looked up, for scripts/i18n_extract.py
    used = ROOT / "i18n" / ".build-keys.json"
    used.write_text(json.dumps(sorted(i18n.used), ensure_ascii=False, indent=0) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()

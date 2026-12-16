#!/usr/bin/env python3
"""Collect every interface string of the site into the translation catalogs (docs/I18N.md).

Sources of keys:
  - strings the build looked up through _() / tr_html()   (i18n/.build-keys.json, written by build_site.py)
  - T("...") literals in assets/*.js and assets/widgets/*.js
  - text of the diagram generators -> i18n/<lang>/diagrams.json (i18n/.diagram-keys.json, written by build_diagrams.py)

For every non-source language the catalogs are compared with the keys found: new keys would be added with an
empty value (empty = untranslated, the site shows the source); keys found nowhere are obsolete.

Safe by default (fixed 16 Dec 2026, after a run on the full tree rewrote all six catalogs):
  python scripts/i18n_extract.py                  dry run: report only, writes nothing
  python scripts/i18n_extract.py --write          add new keys; obsolete translations are kept and listed
  python scripts/i18n_extract.py --write --prune  also drop obsolete translations
  python scripts/i18n_extract.py --todo           with --write, also write i18n/<lang>/todo-<catalog>.json

Lab measure specs (`lab.measure` in data/curriculum.json) are not data-catalog text: their `label` and `unit` are
shown through T() and live in ui.json, and `source` is the criterion sentence that scripts/check_measure.py
compares the limits with, never shown. The data walk skips them, so they are not added to data.json as empty keys.
"""
from __future__ import annotations

import argparse
import ast
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import i18n  # noqa: E402

JS_T = re.compile(r"""\bT\(\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')""")


def js_keys() -> set[str]:
    keys: set[str] = set()
    for f in sorted((ROOT / "assets").glob("*.js")) + sorted((ROOT / "assets" / "widgets").glob("*.js")):
        for lit in JS_T.findall(f.read_text(encoding="utf-8")):
            keys.add(ast.literal_eval(lit))   # our JS string escapes (\" \' \n \u....) read the same in Python
    return keys


DATA_FILES = ("data/curriculum.json", "data/content-manifest.json", "data/projects.json", "data/formulas.json", "data/glossary.json")


def data_keys() -> set[str]:
    """Text values of the data files, walked the same way i18n.tr_data translates them."""
    keys: set[str] = set()
    def walk(v, key=None):
        if key == "measure":
            return
        if isinstance(v, str):
            if key not in i18n.NON_TEXT_KEYS and re.search(r"[А-Яа-яЁё]", v):
                keys.add(v)
        elif isinstance(v, list):
            for x in v:
                walk(x, key)
        elif isinstance(v, dict):
            for k, x in v.items():
                walk(x, k)
    for f in DATA_FILES:
        walk(json.loads((ROOT / f).read_text(encoding="utf-8")))
    return keys


def load_keys(name: str, builder: list[str]) -> set[str]:
    p = ROOT / "i18n" / name
    if not p.is_file():
        subprocess.run([sys.executable, *builder], cwd=ROOT, check=True, stdout=subprocess.DEVNULL)
    return set(json.loads(p.read_text(encoding="utf-8")))


_SOURCE_TEXT: str | None = None


def in_sources(key: str) -> bool:
    """True when the string still appears literally in a source file the extractor does not fully understand.

    Not every interface string reaches the catalog through _() or T(): assets/config-check.js passes its messages to
    its own helper (`r("ok", "ap-motors-ok", "Моторов назначено на выходы: {0} из {0}.", ...)`), and data files other
    than DATA_FILES carry text too. Keys like that are not in `keys`, and dropping them silently takes a working
    translation off the site — it happened on 7 December 2026 and the config-check browser test caught it. So a key
    whose text is still somewhere in the sources is kept, even when nothing looked it up."""
    global _SOURCE_TEXT
    if _SOURCE_TEXT is None:
        parts = []
        for pat in ("assets/*.js", "assets/widgets/*.js", "data/*.json", "scripts/*.py", "scripts/diagrams/*.py"):
            for f in sorted(ROOT.glob(pat)):
                parts.append(f.read_text(encoding="utf-8"))
        _SOURCE_TEXT = "\n".join(parts)
    return key in _SOURCE_TEXT


def merge(old: dict, keys: set[str], prune: bool) -> tuple[dict, list[str], list[str]]:
    """The catalog after the merge, the obsolete translated keys, and the keys added empty.

    Existing entries keep their place and value; new keys are appended sorted, so a run with nothing new leaves the
    file byte for byte as it was. Obsolete keys (found nowhere) stay unless prune is set."""
    live = keys | {k for k in old if not k.startswith("@") and k not in keys and old[k] and in_sources(k)}
    obsolete = sorted(k for k in old if not k.startswith("@") and k not in live and old[k])
    new = {k: v for k, v in old.items() if k.startswith("@") or k in live or (k in obsolete and not prune)}
    added = sorted(k for k in keys if k not in old)
    for k in added:
        new[k] = ""
    return new, obsolete, added


def update(code: str, name: str, keys: set[str], write: bool, prune: bool, todo: bool) -> bool:
    p = ROOT / "i18n" / code / f"{name}.json"
    old = json.loads(p.read_text(encoding="utf-8")) if p.is_file() else {}
    new, obsolete, added = merge(old, keys, prune)
    changed = new != old or list(new) != list(old)
    untranslated = [k for k in sorted(keys) if not new.get(k)]
    print(f"{code}/{name}: {len(keys)} keys, {len(keys) - len(untranslated)} translated, {len(untranslated)} to do"
          + (f", {len(added)} new" if added else "")
          + (f", {len(obsolete)} obsolete " + ("dropped" if prune else "kept (--prune drops them)") if obsolete else ""))
    for k in added[:10]:
        print(f"  new: {k[:90]}")
    for k in obsolete[:10]:
        print(f"  obsolete: {k[:90]}")
    if not write:
        return changed
    if changed:
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps(new, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    if todo:
        (p.parent / f"todo-{name}.json").write_text(json.dumps({k: "" for k in untranslated}, ensure_ascii=False, indent=1) + "\n",
                                                   encoding="utf-8")
    return changed


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Compare the translation catalogs with the strings the site uses. "
                                             "Dry run unless --write.")
    ap.add_argument("--write", action="store_true", help="write the catalogs (default: report only)")
    ap.add_argument("--prune", action="store_true", help="with --write, drop obsolete translations")
    ap.add_argument("--todo", action="store_true", help="with --write, also write todo-<catalog>.json per language")
    args = ap.parse_args(argv)
    if (args.prune or args.todo) and not args.write:
        ap.error("--prune and --todo need --write")
    keys = load_keys(".build-keys.json", ["scripts/build_site.py"]) | js_keys()
    keys = {k for k in keys if re.search(r"[А-Яа-яЁё]", k)}
    dkeys = load_keys(".diagram-keys.json", ["scripts/diagrams/build_diagrams.py"])
    changed = False
    for name, ks in (("ui", keys), ("data", data_keys()), ("diagrams", dkeys)):
        for l in i18n.LANGS[1:]:
            changed |= update(l["code"], name, ks, args.write, args.prune, args.todo)
    if not args.write:
        print("dry run: nothing written" + (" (a --write run would change the catalogs)" if changed else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())

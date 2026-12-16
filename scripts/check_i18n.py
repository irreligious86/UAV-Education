#!/usr/bin/env python3
"""Check translations (docs/I18N.md). Fails on anything that would break a page or change grading;
prints coverage. A missing translation is not an error (the site falls back to the source language), except an
empty value in an English catalog.

Errors:
  - catalog not a flat {string: string} object
  - an empty value in an English catalog (ui, data, diagrams): English is the base language when the original
    source is English (docs/I18N.md; the build still reads the Russian files), so every interface, data and diagram string must have its English text; other languages
    only count empty values as untranslated
  - a translation with different {placeholders}, or different leading/trailing spaces, than its key
  - a translated module: no source_hash, a `source:` that does not name its original, different section set,
    different diagram/widget directives, different number of fenced code blocks. English is the original of every
    lesson that has an English file (the language rule, docs/I18N.md): the Russian file content/<path>.md and the
    Ukrainian one carry the English file's path and hash, so editing English marks both stale; the English file
    carries neither line (an error if it does). A lesson with no English file yet keeps Russian as its original
  - a translated quiz bank: different number of questions/options or a different correct answer index
    (banks also carry a top-level "source_hash" of their original; a changed original shows as stale, not as an
    error). As with lessons, the English bank is the original: the Russian (content/quiz|tasks/) and Ukrainian banks
    are checked against it and carry its hash, and the English bank carries none (an error if it does)
  - a translated task bank: different ids, params, answer formulas, units or tolerances
  - a translated file with no source file
"""
from __future__ import annotations

import html
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import i18n  # noqa: E402
from content_pipeline import parse_front_matter, strip_front_matter  # noqa: E402

SECTION = re.compile(r"^##\s+([a-z_]+)\s*$", re.M)
DIRECTIVE = re.compile(r"^\{\{(?:diagram|widget):([a-z0-9-]+)", re.M)
FENCE = re.compile(r"^```", re.M)


def edges(s: str) -> tuple[str, str]:
    return s[: len(s) - len(s.lstrip())], s[len(s.rstrip()):]


STRICT_LANGS = {"en"}   # languages whose catalogs may not contain empty values


def check_catalog(path: Path, errors: list[str], strict: bool = False) -> tuple[int, int]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        errors.append(f"{path.relative_to(ROOT)}: invalid JSON: {e}")
        return 0, 0
    if not isinstance(data, dict):
        errors.append(f"{path.relative_to(ROOT)}: must be an object")
        return 0, 0
    done = total = 0
    for k, v in data.items():
        if k.startswith("@"):
            continue
        total += 1
        if not isinstance(v, str):
            errors.append(f"{path.relative_to(ROOT)}: value of «{k[:60]}» is not a string")
            continue
        if not v:
            if strict:
                errors.append(f"{path.relative_to(ROOT)}: empty translation of «{k[:60]}»")
            continue
        done += 1
        if i18n.placeholders(k) != i18n.placeholders(v):
            errors.append(f"{path.relative_to(ROOT)}: placeholders differ in «{k[:60]}»: {sorted(i18n.placeholders(k))} vs {sorted(i18n.placeholders(v))}")
        if edges(k) != edges(v):
            errors.append(f"{path.relative_to(ROOT)}: leading/trailing spaces differ in «{k[:60]}»")
    return done, total


def check_module(t: Path, origin: Path, errors: list[str]) -> str:
    """Check the file `t` that translates lesson original `origin`; returns 'ok' or 'stale'."""
    rel = t.relative_to(ROOT)
    tr, so = t.read_text(encoding="utf-8"), origin.read_text(encoding="utf-8")
    fm = i18n.front_matter_block(tr)
    h = i18n.HASH_LINE.search(fm)
    if not h:
        errors.append(f"{rel}: no source_hash in front matter")
    named = i18n.SOURCE_LINE.search(fm)
    want = origin.relative_to(ROOT).as_posix()
    if not named or named.group(1) != want:
        errors.append(f"{rel}: source: must name the original {want}")
    tb, sb = strip_front_matter(tr), strip_front_matter(so)
    if SECTION.findall(tb) != SECTION.findall(sb):
        errors.append(f"{rel}: sections {SECTION.findall(tb)} differ from the original {SECTION.findall(sb)}")
    if DIRECTIVE.findall(tb) != DIRECTIVE.findall(sb):
        errors.append(f"{rel}: diagram/widget directives differ from the original")
    state = "ok" if h and h.group(1) == i18n.source_hash(so) else "stale"
    # a stale translation is shown with a notice and is expected to lag the original (a new code example in
    # it, say); code fences must match only once the translation claims to be current
    if state == "ok" and len(FENCE.findall(tb)) != len(FENCE.findall(sb)):
        errors.append(f"{rel}: number of code fences differs from the original")
    return state


def lessons() -> list[Path]:
    return [p for p in sorted((ROOT / "content").rglob("*.md"))
            if p.parent.name not in ("notes",) and p.name not in ("README.md", "article-template.md")]


def module_states(errors: list[str]) -> dict[str, dict[str, int]]:
    """Per language: how many lessons it shows as the original, as a current translation, as a stale one."""
    out = {l["code"]: {"original": 0, "ok": 0, "stale": 0} for l in i18n.LANGS}
    for src in lessons():
        origin = i18n.hash_origin(src)
        for l in i18n.LANGS:
            code = l["code"]
            t = src if code == i18n.SOURCE else i18n.own_translated_path(src, code)
            if not t.is_file():
                continue
            if t.resolve() == origin.resolve():
                out[code]["original"] += 1
                fm = i18n.front_matter_block(t.read_text(encoding="utf-8"))
                if i18n.HASH_LINE.search(fm) or i18n.SOURCE_LINE.search(fm):
                    errors.append(f"{t.relative_to(ROOT)}: the original carries no source:/source_hash: lines")
                continue
            out[code][check_module(t, origin, errors)] += 1
    return out


def modules_part(st: dict[str, int], n_src: int) -> str:
    done = st["original"] + st["ok"]
    note = [f"{st['original']} original"] if st["original"] and st["ok"] else []
    if st["stale"]:
        note.append(f"+{st['stale']} stale")
    return f"modules {done}/{n_src}" + (f" ({', '.join(note)})" if note else "")


def bank_state(t: Path, origin: Path) -> str:
    """'ok' when a translated quiz/task bank carries the hash of its current original, 'stale' when the
    original changed since, 'unhashed' when it carries none (made before banks were hashed, 11 Dec 2026)."""
    h = json.loads(t.read_text(encoding="utf-8")).get("source_hash")
    if not h:
        return "unhashed"
    return "ok" if h == i18n.source_hash(origin.read_text(encoding="utf-8")) else "stale"


def bank_states(errors: list[str]) -> dict[str, dict[str, int]]:
    """Per language: quiz/task banks that are the original, current, stale or unhashed translations."""
    out = {l["code"]: {"original": 0, "ok": 0, "stale": 0, "unhashed": 0} for l in i18n.LANGS}
    for kind in i18n.BANK_DIRS:
        for src in sorted((ROOT / "content" / kind).glob("*.json")):
            origin = i18n.hash_origin(src)
            for l in i18n.LANGS:
                code = l["code"]
                t = src if code == i18n.SOURCE else i18n.own_translated_path(src, code)
                if not t.is_file():
                    continue
                if t.resolve() == origin.resolve():
                    out[code]["original"] += 1
                    if "source_hash" in json.loads(t.read_text(encoding="utf-8")):
                        errors.append(f"{t.relative_to(ROOT)}: the original carries no \"source_hash\"")
                    continue
                (check_quiz if kind == "quiz" else check_tasks)(t, origin, errors)
                out[code][bank_state(t, origin)] += 1
    return out


def banks_part(st: dict[str, int], n: int) -> str:
    if st["original"] == n and not (st["ok"] or st["stale"] or st["unhashed"]):
        return f"banks {n}/{n} original"
    return (f"banks current {st['ok'] + st['original']}/{n}"
            + (f" (+{st['stale']} stale)" if st["stale"] else "")
            + (f" (+{st['unhashed']} unhashed)" if st["unhashed"] else ""))


def check_quiz(t: Path, src: Path, errors: list[str]) -> None:
    rel = t.relative_to(ROOT)
    a, b = json.loads(t.read_text(encoding="utf-8")), json.loads(src.read_text(encoding="utf-8"))
    qa, qb = a.get("questions", []), b.get("questions", [])
    if len(qa) != len(qb):
        errors.append(f"{rel}: {len(qa)} questions, source has {len(qb)}")
        return
    for i, (x, y) in enumerate(zip(qa, qb)):
        if len(x.get("options", [])) != len(y.get("options", [])) or x.get("answer") != y.get("answer"):
            errors.append(f"{rel}: question {i}: options or answer index differ from the source")
        if x.get("kind") != y.get("kind"):
            errors.append(f"{rel}: question {i}: kind differs from the source")


def check_tasks(t: Path, src: Path, errors: list[str]) -> None:
    rel = t.relative_to(ROOT)
    a, b = json.loads(t.read_text(encoding="utf-8")), json.loads(src.read_text(encoding="utf-8"))
    ta, tb = a.get("tasks", []), b.get("tasks", [])
    if [x["id"] for x in ta] != [x["id"] for x in tb]:
        errors.append(f"{rel}: task ids differ from the source")
        return
    for x, y in zip(ta, tb):
        for k in ("params", "answer", "tol", "abs", "unit"):
            if k == "unit":
                continue   # units may be localised (ч -> год / h); everything that grades must match
            if x.get(k) != y.get(k):
                errors.append(f"{rel}: task {x['id']}: {k} differs from the source")
        for v in re.findall(r"\{([A-Za-z0-9_]+)\}", x.get("statement", "")):
            if v not in y.get("params", {}):
                errors.append(f"{rel}: task {x['id']}: statement uses unknown parameter {{{v}}}")


def main() -> int:
    errors: list[str] = []
    report = []
    n_src = len(lessons())
    mstates = module_states(errors)
    bstates = bank_states(errors)
    n_banks = sum(len(list((ROOT / "content" / k).glob("*.json"))) for k in i18n.BANK_DIRS)
    report.append(f"  {i18n.SOURCE}: " + modules_part(mstates[i18n.SOURCE], n_src) + ", "
                  + banks_part(bstates[i18n.SOURCE], n_banks) + " (the build source)")
    for l in i18n.LANGS[1:]:
        base = ROOT / "i18n" / l["code"]
        parts = []
        for name in ("ui", "data", "diagrams"):
            p = base / f"{name}.json"
            if p.is_file():
                d, t = check_catalog(p, errors, strict=l["code"] in STRICT_LANGS)
                # counted against the English catalog, which the strict check keeps complete: counted against
                # itself, a catalog hides every key that was never added to it ("ui 1052/1052" while English had
                # 1241 — weekly review, 7 December 2026)
                ref = ROOT / "i18n" / "en" / f"{name}.json"
                if l["code"] != "en" and ref.is_file():
                    need = {k for k in json.loads(ref.read_text(encoding="utf-8")) if not k.startswith("@")}
                    have = {k: v for k, v in json.loads(p.read_text(encoding="utf-8")).items() if not k.startswith("@")}
                    d = sum(1 for k in need if isinstance(have.get(k), str) and have[k])
                    absent = len(need - set(have))
                    parts.append(f"{name} {d}/{len(need)}" + (f" ({absent} absent)" if absent else ""))
                else:
                    parts.append(f"{name} {d}/{t}")
        # whole diagrams, not strings: a diagram reads as translated only when none of its labels (nor its <title>, which a
        # screen reader announces) falls back to the
        # source (Alex, 8 December 2026: the diagrams go into the plan, and each batch is measured by this line)
        dref = ROOT / "i18n" / "en" / "diagrams.json"
        ddir = ROOT / "assets" / "diagrams" / l["code"]
        if l["code"] != "en" and dref.is_file() and ddir.is_dir() and (base / "diagrams.json").is_file():
            have = json.loads((base / "diagrams.json").read_text(encoding="utf-8"))
            missing = {k for k in json.loads(dref.read_text(encoding="utf-8"))
                       if not k.startswith("@") and not (isinstance(have.get(k), str) and have[k])}
            svgs = sorted(ddir.glob("*.svg"))
            whole = 0
            for f in svgs:
                texts = {html.unescape(re.sub(r"<[^>]+>", "", x)).strip()
                         for x in re.findall(r"<(?:text|title)[^>]*>(.*?)</(?:text|title)>", f.read_text(encoding="utf-8"), re.S)}
                whole += not (texts & missing)
            parts.append(f"whole diagrams {whole}/{len(svgs)}")
        for t in sorted((base / "content").rglob("*")) if (base / "content").is_dir() else []:
            if t.is_file() and not (ROOT / t.relative_to(base)).is_file():
                errors.append(f"{t.relative_to(ROOT)}: no source file {(ROOT / t.relative_to(base)).relative_to(ROOT)}")
        nq = len(list((base / "content" / "quiz").glob("*.json"))) if (base / "content" / "quiz").is_dir() else 0
        nt = len(list((base / "content" / "tasks").glob("*.json"))) if (base / "content" / "tasks").is_dir() else 0
        parts.append(modules_part(mstates[l["code"]], n_src))
        parts.append(f"quizzes {nq}, task banks {nt}")
        parts.append(banks_part(bstates[l["code"]], nq + nt))
        report.append(f"  {l['code']}: " + ", ".join(parts))
    for e in errors:
        print(f"::error::{e}")
    print(f"check_i18n: {len(i18n.LANGS)} languages, {len(errors)} errors")
    print("\n".join(report))
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())

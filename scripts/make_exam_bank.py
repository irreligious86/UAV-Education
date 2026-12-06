#!/usr/bin/env python3
"""Build the upload JSON of a final exam for one direction (docs/FINAL-EXAMS.md).

    python3 scripts/make_exam_bank.py --direction betaflight --out ~/exams/bf-final.json [--lang ru]
                                      [--private my-items.json] [--seed 1]

Directions: the four firmware paths of data/curriculum.json (betaflight, inav, ardupilot, px4) and `engineer`
(the engineer track). The bank takes every find-the-error item (kind "apply") of the direction's modules, then
ordinary questions up to a per-module cap (a question repeated in two modules is taken once), so that the bank is at least twice the questions per attempt. Items from
--private (a JSON list, or an object with "questions", in the quiz item format) are added in full.

The output is the bank format of pages/admin.html (assets/account.js createExam). It contains the answers, so the
script refuses to write it inside this repository: a committed bank is a published answer key. Banks drawn only
from the public quizzes are a timed recall test; the honest graded layer needs private items (decision D6).
"""
import argparse
import json
import math
import random
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
QUIZ_DIRS = {"ru": ROOT / "content" / "quiz", "en": ROOT / "i18n" / "en" / "content" / "quiz",
             "uk": ROOT / "i18n" / "uk" / "content" / "quiz"}
TITLE = {"ru": "{} — итоговый экзамен", "en": "{} — final exam", "uk": "{} — підсумковий іспит"}

# settings per direction size (docs/FINAL-EXAMS.md, "Settings")
PASS_PCT = 80
ATTEMPTS = 2
MIN_PER_QUESTION = 2
FRAGMENT_MAX = 1500


def per_attempt_for(n_modules):
    return 40 if n_modules >= 30 else 30


def direction_modules(cur, direction):
    """(title, [module ids in course order]) of a path or of the engineer track."""
    for p in cur.get("paths", []):
        if p["id"] == direction:
            ids = []
            for st in p["stages"]:
                ids += [m for m in st["modules"] if m not in ids]
            return p["title"], ids
    if direction == "engineer":
        t = next(t for t in cur["tracks"] if t["id"] == "engineer")
        return t["title"], [m["id"] for m in t["modules"]]
    raise SystemExit("unknown direction %r (paths: %s, or engineer)"
                     % (direction, ", ".join(p["id"] for p in cur.get("paths", []))))


def check_item(q, where):
    """Raise ValueError when an item would be refused by the database (migrations 0002, 0012)."""
    if not isinstance(q, dict):
        raise ValueError("%s: not an object" % where)
    if not isinstance(q.get("q"), str) or not 3 <= len(q["q"]) <= 2000:
        raise ValueError("%s: q must be text of 3-2000 characters" % where)
    opts = q.get("options")
    if not isinstance(opts, list) or not 2 <= len(opts) <= 8 or not all(isinstance(o, str) and o for o in opts):
        raise ValueError("%s: options must be 2-8 non-empty strings" % where)
    if not isinstance(q.get("answer"), int) or isinstance(q["answer"], bool) or not 0 <= q["answer"] < len(opts):
        raise ValueError("%s: answer must index an option" % where)
    if "explain" in q and not isinstance(q["explain"], str):
        raise ValueError("%s: explain must be text" % where)
    frag = q.get("fragment")
    if frag is not None and (not isinstance(frag, str) or not 1 <= len(frag) <= FRAGMENT_MAX):
        raise ValueError("%s: fragment must be text of 1-%d characters" % (where, FRAGMENT_MAX))


def strip(q):
    out = {"q": q["q"], "options": list(q["options"]), "answer": q["answer"], "explain": q.get("explain", "")}
    if q.get("fragment"):
        out["fragment"] = q["fragment"]
    return out


def build(cur, banks, direction, lang="ru", private=(), seed=None):
    """banks: {module id: [quiz items]}. Returns (bank dict, stats dict)."""
    rnd = random.Random(seed)
    title, mods = direction_modules(cur, direction)
    mods = [m for m in mods if banks.get(m)]
    if not mods:
        raise SystemExit("no quiz banks for %s in %s" % (direction, lang))
    per_attempt = per_attempt_for(len(mods))
    cap = max(2, math.ceil(2 * per_attempt / len(mods)))
    picked, apply_n, seen = [], 0, set()
    for m in mods:
        # a few course questions repeat in two modules (same text, same fragment): the bank keeps one copy
        qs = [q for q in banks[m] if (q.get("q"), q.get("fragment")) not in seen]
        apply_items = [q for q in qs if q.get("kind") == "apply"]
        plain = [q for q in qs if q.get("kind") != "apply"]
        rnd.shuffle(plain)
        take = apply_items + plain[:max(0, cap - len(apply_items))]
        apply_n += len(apply_items)
        picked += [(m, q) for q in take]
        seen.update((q.get("q"), q.get("fragment")) for q in take)
    for i, q in enumerate(private):
        check_item(q, "private item %d" % (i + 1))
    for i, (m, q) in enumerate(picked):
        check_item(q, "%s item %d" % (m, i + 1))
    questions = [strip(q) for _, q in picked] + [strip(q) for q in private]
    per_attempt = min(per_attempt, len(questions))
    bank = {
        "title": TITLE[lang].format(title),
        "pass_pct": PASS_PCT,
        "questions_per_attempt": per_attempt,
        "time_limit_min": min(240, MIN_PER_QUESTION * per_attempt),
        "attempts_allowed": ATTEMPTS,
        "show_review": True,
        "questions": questions,
    }
    stats = {"modules": len(mods), "cap": cap, "public": len(picked), "apply": apply_n,
             "private": len(private), "total": len(questions), "per_attempt": per_attempt}
    return bank, stats


def load_banks(lang):
    d = QUIZ_DIRS[lang]
    return {f.stem: json.loads(f.read_text(encoding="utf-8"))["questions"] for f in sorted(d.glob("*.json"))}


def load_private(path):
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    items = data.get("questions") if isinstance(data, dict) else data
    if not isinstance(items, list):
        raise SystemExit("--private: expected a list of items or an object with \"questions\"")
    return items


def inside_repo(path):
    try:
        Path(path).expanduser().resolve().relative_to(ROOT)
        return True
    except ValueError:
        return False


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--direction", required=True)
    ap.add_argument("--out", required=True, help="where to write the bank (outside this repository)")
    ap.add_argument("--lang", default="ru", choices=sorted(QUIZ_DIRS))
    ap.add_argument("--private", help="JSON file with private items to add (decision D6)")
    ap.add_argument("--seed", type=int)
    a = ap.parse_args(argv)
    if inside_repo(a.out):
        raise SystemExit("refusing to write an exam bank inside the repository (%s): it holds the answers" % ROOT)
    cur = json.loads((ROOT / "data" / "curriculum.json").read_text(encoding="utf-8"))
    private = load_private(a.private) if a.private else []
    try:
        bank, st = build(cur, load_banks(a.lang), a.direction, a.lang, private, a.seed)
    except ValueError as e:
        raise SystemExit(str(e))
    out = Path(a.out).expanduser()
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(bank, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print("%s: %d questions (%d public from %d modules, up to %d per module, %d find-the-error; %d private), "
          "%d per attempt, pass %d %%, %d min, %d attempts -> %s"
          % (a.direction, st["total"], st["public"], st["modules"], st["cap"], st["apply"], st["private"],
             st["per_attempt"], PASS_PCT, bank["time_limit_min"], ATTEMPTS, out))
    if st["private"] * 2 < st["total"]:
        print("note: fewer than half of the items are private, so this bank checks recall of public answers "
              "(docs/FINAL-EXAMS.md, decision D6)", file=sys.stderr)


if __name__ == "__main__":
    main()

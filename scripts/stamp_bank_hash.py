#!/usr/bin/env python3
"""Mark translated quiz/task banks as current translations of their English original, after a reader checked them.

    python3 scripts/stamp_bank_hash.py uk i18n/uk/content/quiz/aero-wing.json ...
    python3 scripts/stamp_bank_hash.py ru content/quiz/aero-wing.json ...
    python3 scripts/stamp_bank_hash.py uk --all      # every uk bank (only after all were read against English)

English is the original (the language rule, docs/I18N.md). The Russian banks (content/quiz|tasks/) and the Ukrainian
ones get the hash of the English bank (i18n/en/content/quiz|tasks/<id>.json) as their first top-level key,
"source_hash"; the English bank loses any such key, since the original carries none. The rest of each file is left
byte for byte. A bank with no English file yet is hashed against the Russian one, as before.
Stamp a bank only after its translation was compared with the current English bank: the stamp is the claim
"this translation matches that original". check_i18n then shows a later change of the original as stale.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import i18n  # noqa: E402

KEY = re.compile(r'"source_hash":\s*"[0-9a-f]*"')


def source_of(t: Path) -> Path:
    """content/quiz|tasks/<id>.json for a bank of any language."""
    rel = t.resolve().relative_to(ROOT)
    return ROOT / Path(*rel.parts[2:]) if rel.parts[0] == "i18n" else ROOT / rel


def unstamp(text: str) -> str:
    """The bank without its "source_hash" first key (byte for byte otherwise)."""
    return i18n.without_hash_key(text)


def stamp_text(text: str, h: str) -> str:
    if '"source_hash"' in text[:200]:
        return KEY.sub(f'"source_hash": "{h}"', text, count=1)
    m = re.match(r'\{(\s*)', text)
    ws = m.group(1) if m.group(1) else " "
    return "{" + ws + f'"source_hash": "{h}",' + ws + text[m.end():]


def stamp(t: Path) -> bool:
    origin = i18n.hash_origin(source_of(t))
    raw = origin.read_text(encoding="utf-8")
    if origin.resolve() != source_of(t).resolve():          # an English original: it carries no hash
        clean = unstamp(raw)
        if clean != raw:
            json.loads(clean)
            origin.write_text(clean, encoding="utf-8")
            raw = clean
    if t.resolve() == origin.resolve():
        return False
    text = t.read_text(encoding="utf-8")
    new = stamp_text(text, i18n.source_hash(raw))
    json.loads(new)
    if new != text:
        t.write_text(new, encoding="utf-8")
        return True
    return False


def main() -> int:
    lang, args = sys.argv[1], sys.argv[2:]
    base = ROOT / "content" if lang == i18n.SOURCE else ROOT / "i18n" / lang / "content"
    if args == ["--all"]:
        files = sorted((base / "quiz").glob("*.json")) + sorted((base / "tasks").glob("*.json"))
    else:
        files = [ROOT / a for a in args]
    n = sum(stamp(f) for f in files)
    print(f"stamped {n} of {len(files)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""Write the current source hash into translated quiz/task banks that a reader has just checked.

    python3 scripts/stamp_bank_hash.py uk i18n/uk/content/quiz/aero-wing.json ...
    python3 scripts/stamp_bank_hash.py uk --all      # every uk bank (only after all were read against the source)

The hash goes in as the first top-level key, "source_hash"; the rest of the file is left byte for byte.
Stamp a bank only after its translation was compared with the current source: the stamp is the claim
"this translation matches that source". check_i18n then shows a later change of the source as stale.
"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import i18n  # noqa: E402


def stamp(t: Path) -> bool:
    src = ROOT / t.relative_to(ROOT / "i18n" / t.relative_to(ROOT / "i18n").parts[0])
    h = i18n.source_hash(src.read_text(encoding="utf-8"))
    text = t.read_text(encoding="utf-8")
    if '"source_hash"' in text[:200]:
        new = re.sub(r'"source_hash":\s*"[0-9a-f]*"', f'"source_hash": "{h}"', text, count=1)
    else:
        m = re.match(r'\{(\s*)', text)
        ws = m.group(1) if m.group(1) else " "
        new = "{" + ws + f'"source_hash": "{h}",' + ws + text[m.end():]
    json.loads(new)
    if new != text:
        t.write_text(new, encoding="utf-8")
        return True
    return False


def main() -> int:
    lang, args = sys.argv[1], sys.argv[2:]
    if args == ["--all"]:
        files = sorted((ROOT / "i18n" / lang / "content" / "quiz").glob("*.json")) + \
                sorted((ROOT / "i18n" / lang / "content" / "tasks").glob("*.json"))
    else:
        files = [ROOT / a for a in args]
    n = sum(stamp(f) for f in files)
    print(f"stamped {n} of {len(files)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""Insert or replace lab cards (docs/LABS.md) from docs/audit/lab-cards/<section>.json.

The JSON maps lesson id -> {"ru": [9 lines], "en": [9 lines]}. The card goes right after `## practice` in the
Russian original and in the English translation, followed by one blank line, so both files gain the same number of
lines and the EN = RU + 2 alignment holds. An existing card is replaced. The English source_hash is updated when the
translation was current before the change.
Run: python3 scripts/apply_lab_cards.py docs/audit/lab-cards/foundation.json
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import i18n  # noqa: E402

RU_HEAD, EN_HEAD = "> **Паспорт лабораторной**", "> **Lab card**"


def put(text, card, head):
    lines = text.split("\n")
    i = lines.index("## practice")
    j = i + 1
    if j < len(lines) and lines[j] == head:            # replace an existing card (and its blank line)
        k = j
        while k < len(lines) and lines[k].startswith(">"):
            k += 1
        if k < len(lines) and lines[k] == "":
            k += 1
        del lines[j:k]
    lines[j:j] = card + [""]
    return "\n".join(lines)


def main():
    data = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    for lid, c in data.items():
        assert len(c["ru"]) == 9 and len(c["en"]) == 9 and c["ru"][0] == RU_HEAD and c["en"][0] == EN_HEAD, lid
        ru_p = next((ROOT / "content").glob(f"*/{lid}.md"))
        en_p = ROOT / "i18n/en/content" / ru_p.relative_to(ROOT / "content")
        ru = ru_p.read_text(encoding="utf-8"); en = en_p.read_text(encoding="utf-8")
        current = re.search(r"^source_hash: (\w+)$", en, re.M)
        current = current and current.group(1) == i18n.source_hash(ru)
        nr, ne = put(ru, c["ru"], RU_HEAD), put(en, c["en"], EN_HEAD)
        if current:
            ne = re.sub(r"^source_hash: \w+$", "source_hash: " + i18n.source_hash(nr), ne, count=1, flags=re.M)
        ru_p.write_text(nr, encoding="utf-8"); en_p.write_text(ne, encoding="utf-8")
        print(f"{lid}: card {'replaced' if RU_HEAD in ru else 'added'}{'' if current else ' (translation was stale)'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

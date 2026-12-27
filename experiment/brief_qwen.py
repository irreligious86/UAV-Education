#!/usr/bin/env python3
"""Qwen writes the picture brief for each lesson: the point, the idea, the subject for Z-Image.

    python3 brief_qwen.py        reads lessons-input.json, writes briefs-qwen.json beside it; continues where it stopped

It never sees briefs-claude.json: the two writers must stay independent. Needs the card for itself.
"""
import json, re, sys, time, urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
MODEL = "hf.co/unsloth/Qwen3.8-27B-GGUF:UD-Q3_K_XL"
OUT = HERE / "briefs-qwen.json"
RULES = """You are the art director of a course on drones. For one lesson you write the brief for its header picture. An image model draws it as a black-and-white studio photograph on a black background.
Think in this order. 1. Read the lesson and find its point: what the reader understands or can do afterwards. 2. Think of three different ideas for a picture that conveys this point, and pick the best one. 3. Describe exactly what to draw.
The picture must show a real, physical thing that a drone pilot recognises at once and that fits the title. It must come from the world of drones and point at the subject of this very lesson. General metaphors (gears, puzzles, dominoes) were rejected by the owner of the course. So was a lone memory card for the lesson on flight logs, as too remote: a real object alone is not enough. Show the subject of the lesson itself, what is done or what happens in it, for example a drone beside an open laptop with flight curves on its screen. A person who sees only the picture and the title must understand why they belong together.
What the image model can and cannot do:
- It draws one whole, familiar object well, or two or three simple objects side by side. Name the object by its usual name first, then describe its visible parts, their number and position (for example: four arms, four propellers).
- It fails with many parts joined by cables, with cutaways, abstract ideas, diagrams, arrows, circuit boards of any kind (they come out as invented nonsense; show the drone, or a drone and a laptop joined by one USB cable, instead), dials with digits, brand names (they become fake lettering), and crowds of small things.
- Seen in the first drawings. Good: one or two whole white quadcopters or an RC transmitter with two sticks, plus at most one large everyday object. Bad: small parts lying in a row, connectors, sensors, thin cables, hands doing fine work. FPV goggles must be described as a bulky opaque rectangular box worn over the eyes. Airplanes: no cockpit, the whole wingspan inside the frame.
- It cannot write: no text, numbers, labels or logos. A laptop screen must be bright light grey and may show simple thick dark curves (a dark screen disappears on the black background).
Answer with JSON only: "point": the point of the lesson, one sentence in Russian; "idea": what is drawn and how it conveys the point, one or two sentences in Russian; "subject": the description for the image model, in English, 25 to 60 words, only what is visible, no background, light or style; "must_show": what must be recognisable, in English, at most 10 words."""
SHAPE = {"type": "object", "properties": {k: {"type": "string"} for k in ("point", "idea", "subject", "must_show")},
         "required": ["point", "idea", "subject", "must_show"]}


def ask(lesson, seed):
    text = f"Title: {lesson['title']['en']}\nIn Russian: {lesson['title']['ru']}\n\nSummary: {lesson['summary']}\n\nSections: {lesson['headings']}\n\nBeginning of the lesson:\n{lesson['theory']}"
    body = {"model": MODEL, "stream": False, "think": "low", "format": SHAPE, "keep_alive": "10m",
            "messages": [{"role": "system", "content": RULES}, {"role": "user", "content": text}],
            "options": {"num_ctx": 10240, "num_predict": 5000, "temperature": 0.7, "seed": seed}}
    request = urllib.request.Request("http://127.0.0.1:11434/api/chat", json.dumps(body).encode(), {"Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=900) as answer:
        reply = json.load(answer)
    brief = json.loads(re.search(r"\{.*\}", reply["message"]["content"], re.S)[0])
    if not all(isinstance(brief.get(k), str) and brief[k].strip() for k in SHAPE["required"]):
        raise ValueError("a field is missing")
    if not all(re.search("[А-Яа-я]", brief[k]) for k in ("point", "idea")):
        raise ValueError("point or idea is not in Russian")
    return {k: " ".join(brief[k].replace("|", ",").split()) for k in SHAPE["required"]} | {"tokens": reply.get("eval_count")}


done = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {}
for lesson in json.loads((HERE / "lessons-input.json").read_text(encoding="utf-8")):
    name = lesson["lesson"]
    if name in done:
        continue
    for seed in (1, 2, 3):
        start = time.time()
        try:
            done[name] = ask(lesson, seed) | {"seed": seed, "secs": round(time.time() - start)}
        except (ValueError, KeyError, TypeError, OSError) as error:
            print(name, "attempt", seed, repr(error), flush=True)
            continue
        OUT.write_text(json.dumps(done, ensure_ascii=False, indent=1), encoding="utf-8")
        print(name, done[name]["secs"], "s", done[name]["subject"][:90], flush=True)
        break
print(len(done), "briefs", file=sys.stderr)

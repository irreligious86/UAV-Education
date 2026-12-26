#!/usr/bin/env python3
"""Lesson Pictures: every header picture as it is drawn, with Alex's yes or no for each lesson.

    python3 gallery.py [hero-work folder]      http://127.0.0.1:8795, this PC only

preview/<lesson>-v<N>.jpg, lessons.json (titles), picks.json (what Claude proposes or sorts out), published.json (live), ideas.json (point and idea of
every lesson) and briefs.json (lessons with two brief writers) are in the hero-work folder; fresher copies of all but the titles are taken from GitHub every five minutes. Decisions are saved in decisions.json beside
the hero-work folder: {lesson: {"choice": "v2" or "none", "time": ...}}. Nothing is published from here.
"""
import json, re, sys, threading, time, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
WORK = Path(sys.argv[1] if len(sys.argv) > 1 else "/mnt/ai/uav-imggen/hero-work")
SHARED = Path.home() / ".local/share/app-color-schemes"
SETTINGS = Path.home() / ".config/lesson-pictures.json"
ONLINE = "https://raw.githubusercontent.com/irreligious86/UAV-Education/hero-work/"
DECISIONS = WORK.parent / "decisions.json"
NAME = re.compile(r"([a-z0-9-]+?)-((?:night-|old-)?v\d+|site)\.jpg")
online = {}
lock = threading.Lock()


def read(path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def refresh():
    while True:
        for name in ("picks.json", "published.json", "ideas.json", "briefs.json"):
            try:
                with urllib.request.urlopen(ONLINE + name, timeout=20) as answer:
                    online[name] = json.load(answer)
            except (OSError, ValueError):
                pass
        time.sleep(300)


def latest(name):
    return online.get(name) or read(WORK / name)


def ideas(name, variants, decided):
    """The point and the idea behind the pictures, and which brief each variant was drawn from. The writer stays hidden until the decision."""
    briefs = latest("briefs.json").get(name)
    if not briefs:
        return [latest("ideas.json")[name]] if name in latest("ideas.json") else [], {}
    drawn = read(WORK / "records" / f"{name}.json").get("variants", {})
    night = any(v.startswith("night-") for v in variants)   # where plain v1 is a December picture, the record's v1 is night-v1
    source = {v: i for v in variants for i, b in enumerate(briefs)
              if b["subject"] in drawn.get(v.removeprefix("night-") if v.startswith("night-") == night else "", {}).get("prompt", "")}
    return [{k: b[k] for k in ("point", "idea") + (("by",) if decided else ())} for b in briefs], source


def pictures():
    titles, live, picks, decisions, found = read(WORK / "lessons.json"), latest("published.json"), latest("picks.json"), read(DECISIONS), {}
    for file in (WORK / "preview").glob("*.jpg"):
        if match := NAME.fullmatch(file.name):
            name, pick = match[1], picks.get(match[1], {})
            lesson = found.setdefault(name, {"id": name, "title": titles.get(name, {}), "variants": [], "time": 0, "site": False,
                                             "live": live.get(name, ""), "pick": pick.get("pick", ""), "bad": pick.get("bad", []),
                                             "choice": decisions.get(name, {}).get("choice", "")})
            if match[2] == "site":
                lesson["site"] = True
                continue
            lesson["variants"].append(match[2])
            lesson["time"] = max(lesson["time"], file.stat().st_mtime)
    for lesson in found.values():
        lesson["variants"].sort(key=lambda v: (v != lesson["pick"], v in lesson["bad"], int(re.search(r"\d+", v)[0])))
        lesson["ideas"], lesson["source"] = ideas(lesson["id"], lesson["variants"], lesson["choice"])
    return {"total": len(titles), "lessons": sorted((x for x in found.values() if x["variants"]), key=lambda x: (not x["pick"], -x["time"])),
            "settings": read(SETTINGS)}


def decide(name, choice):
    with lock:
        decisions = read(DECISIONS)
        if choice:
            decisions[name] = {"choice": choice, "time": time.strftime("%Y-%m-%d %H:%M:%S")}
        else:
            decisions.pop(name, None)
        draft = DECISIONS.with_suffix(".new")
        draft.write_text(json.dumps(decisions, indent=1), encoding="utf-8")
        draft.replace(DECISIONS)


class Handler(BaseHTTPRequestHandler):
    def send(self, body, kind):
        self.send_response(200)
        self.send_header("Content-Type", kind)
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(body)

    def local(self):   # another site must not reach this page through the browser
        return self.headers.get("Host", "").split(":")[0] in ("127.0.0.1", "localhost")

    def do_GET(self):
        path = self.path.split("?")[0]
        if not self.local():
            return self.send_error(403)
        if path == "/":
            return self.send((HERE / "page.html").read_bytes(), "text/html; charset=utf-8")
        if path in ("/colors.css", "/colors.js"):
            file = SHARED / path[1:]
            return self.send((file if file.is_file() else HERE / path[1:]).read_bytes(),
                             "text/css" if path.endswith("css") else "text/javascript")
        if path == "/pictures":
            return self.send(json.dumps(pictures()).encode(), "application/json")
        if path.startswith("/preview/") and NAME.fullmatch(path[9:]) and (WORK / "preview" / path[9:]).is_file():
            return self.send((WORK / "preview" / path[9:]).read_bytes(), "image/jpeg")
        self.send_error(404)

    def do_POST(self):
        size = int(self.headers.get("Content-Length") or 0)
        if not self.local() or self.path not in ("/settings", "/decide") or self.headers.get("Content-Type") != "application/json" or size > 500:
            return self.send_error(403)
        new = json.loads(self.rfile.read(size))
        if self.path == "/decide":
            lesson, choice = str(new.get("lesson")), str(new.get("choice"))
            if choice not in ("", "none") and not (NAME.fullmatch(f"{lesson}-{choice}.jpg") and (WORK / "preview" / f"{lesson}-{choice}.jpg").is_file()):
                return self.send_error(400)
            if lesson not in read(WORK / "lessons.json"):
                return self.send_error(400)
            decide(lesson, choice)
            return self.send(b"{}", "application/json")
        SETTINGS.parent.mkdir(exist_ok=True)
        SETTINGS.write_text(json.dumps({k: str(new.get(k, ""))[:40] for k in ("language", "colors")}), encoding="utf-8")
        self.send(b"{}", "application/json")

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    threading.Thread(target=refresh, daemon=True).start()
    ThreadingHTTPServer(("127.0.0.1", 8795), Handler).serve_forever()

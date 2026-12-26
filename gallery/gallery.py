#!/usr/bin/env python3
"""Lesson Pictures: a local page that shows every header picture as it is drawn, and which ones are live.

    python3 gallery.py [hero-work folder]      http://127.0.0.1:8795, this PC only, reads only

preview/<lesson>-v<N>.jpg, lessons.json (titles) and published.json (chosen and live) are in the hero-work folder.
A fresher published.json is taken from GitHub every five minutes, so the page is right without a git pull.
"""
import json, re, sys, threading, time, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
WORK = Path(sys.argv[1] if len(sys.argv) > 1 else "/mnt/ai/uav-imggen/hero-work")
SHARED = Path.home() / ".local/share/app-color-schemes"
SETTINGS = Path.home() / ".config/lesson-pictures.json"
LIVE = "https://raw.githubusercontent.com/irreligious86/UAV-Education/hero-work/published.json"
NAME = re.compile(r"([a-z0-9-]+?)-((?:night-|old-)?v\d+)\.jpg")
online = {}


def read(path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def refresh():
    global online
    while True:
        try:
            with urllib.request.urlopen(LIVE, timeout=20) as answer:
                online = json.load(answer)
        except (OSError, ValueError):
            pass
        time.sleep(300)


def pictures():
    titles, live, found = read(WORK / "lessons.json"), online or read(WORK / "published.json"), {}
    for file in (WORK / "preview").glob("*.jpg"):
        if match := NAME.fullmatch(file.name):
            lesson = found.setdefault(match[1], {"id": match[1], "title": titles.get(match[1], {}), "variants": [], "time": 0,
                                                 "live": live.get(match[1], "")})
            lesson["variants"].append(match[2])
            lesson["time"] = max(lesson["time"], file.stat().st_mtime)
    for lesson in found.values():
        lesson["variants"].sort(key=lambda v: (not v.startswith("v"), int(re.search(r"\d+", v)[0])))
    return {"total": len(titles), "lessons": sorted(found.values(), key=lambda x: -x["time"]), "settings": read(SETTINGS)}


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
        if not self.local() or self.path != "/settings" or self.headers.get("Content-Type") != "application/json" or size > 500:
            return self.send_error(403)
        new = json.loads(self.rfile.read(size))
        SETTINGS.parent.mkdir(exist_ok=True)
        SETTINGS.write_text(json.dumps({k: str(new.get(k, ""))[:40] for k in ("language", "colors")}), encoding="utf-8")
        self.send(b"{}", "application/json")

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    threading.Thread(target=refresh, daemon=True).start()
    ThreadingHTTPServer(("127.0.0.1", 8795), Handler).serve_forever()

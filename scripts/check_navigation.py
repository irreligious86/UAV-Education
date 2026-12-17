#!/usr/bin/env python3
"""Navigation between related topics (plan slot 90): read the built lesson pages (m/*.html, the source language)
and follow the links a reader can take from one lesson to another by topic.

Topic links are every link to another lesson inside the lesson article, except the two automatic sequences: the
track pager and the learning-path pager and position line (they walk a fixed list and say nothing about the topic).
That leaves the body text, "Перед этим модулем", "Дальше по теме" and "Смежные модули" (with the line of lessons
that link here, scripts/build_site.py topic_links).

  orphan    a lesson no other lesson links to by topic: a reader finds it only through a list or a path.
  dead end  a lesson with no topic link to another lesson: the reader has nowhere to go from its subject.

Both fail the build. --verbose prints the inbound and outbound counts per lesson, fewest inbound first.
"""
import sys
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SKIP_CLASSES = {"pager", "path-pos", "gc-breadcrumb"}


class LessonLinks(HTMLParser):
    """Collect the lesson ids linked from inside <article data-module-page>, outside the skipped blocks."""

    def __init__(self):
        super().__init__()
        self.module = None
        self.links: set[str] = set()
        self._stack: list[bool] = []   # per open element inside the article: does it start a skipped block
        self._skip = 0
        self._in_article = False

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "article" and "data-module-page" in a and not self._in_article:
            self._in_article = True
            self.module = a["data-module-page"]
            self._stack = []
            return
        if not self._in_article or tag in ("br", "img", "input", "hr", "meta", "link", "wbr", "source"):
            return
        skip = bool(SKIP_CLASSES & set((a.get("class") or "").split()))
        self._stack.append(skip)
        self._skip += skip
        if tag == "a" and not self._skip:
            href = (a.get("href") or "").split("#")[0].split("?")[0]
            if href.endswith(".html") and "/" not in href:
                self.links.add(href[:-5])

    def handle_endtag(self, tag):
        if not self._in_article:
            return
        if tag == "article" and not self._stack:
            self._in_article = False
            return
        if self._stack:
            self._skip -= self._stack.pop()


def lesson_graph(root: Path = ROOT) -> dict[str, set[str]]:
    """{lesson id: ids of other lessons it links to by topic}, from the built pages."""
    pages = {p.stem: p for p in sorted((root / "m").glob("*.html"))}
    graph: dict[str, set[str]] = {}
    for mid, p in pages.items():
        parser = LessonLinks()
        parser.feed(p.read_text(encoding="utf-8"))
        if parser.module is None:
            continue   # a redirect or a page that is not a lesson
        graph[parser.module] = {t for t in parser.links if t != parser.module and t in pages}
    for v in graph.values():
        v &= graph.keys()
    return graph


def findings(graph: dict[str, set[str]]) -> tuple[list[str], list[str], dict[str, int]]:
    inbound = {m: 0 for m in graph}
    for src, targets in graph.items():
        for t in targets:
            inbound[t] += 1
    orphans = sorted(m for m, n in inbound.items() if n == 0)
    dead_ends = sorted(m for m, t in graph.items() if not t)
    return orphans, dead_ends, inbound


def main() -> int:
    graph = lesson_graph()
    if not graph:
        print("check_navigation: no lesson pages in m/ (run scripts/build_site.py first)", file=sys.stderr)
        return 1
    orphans, dead_ends, inbound = findings(graph)
    if "--verbose" in sys.argv:
        for m in sorted(graph, key=lambda m: (inbound[m], m)):
            print(f"  {m}: in {inbound[m]}, out {len(graph[m])}")
    for m in orphans:
        print(f"  orphan: {m} (no other lesson links to it by topic)")
    for m in dead_ends:
        print(f"  dead end: {m} (links to no other lesson by topic)")
    least = min(inbound.values())
    print(f"navigation: {len(graph)} lessons, {sum(len(t) for t in graph.values())} topic links, "
          f"orphans {len(orphans)}, dead ends {len(dead_ends)}, fewest inbound {least}")
    return 1 if orphans or dead_ends else 0


if __name__ == "__main__":
    sys.exit(main())

"""Every page of the site names its own inline scripts in a Content-Security-Policy; the browser runs no others.

tests/e2e/csp.e2e.js checks in Chromium that the policy blocks; this one checks that no page is left without it."""
import base64
import hashlib
import re
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
NOT_PAGES = {"content", "i18n", "scripts", "examples", "lib", "archive"}   # sources, lab starters, the design system
PAGES = sorted(p for d in ROOT.iterdir() if d.name not in NOT_PAGES and not d.name.startswith(".")
               for p in ([d] if d.suffix == ".html" else d.rglob("*.html") if d.is_dir() else []))


class Page(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.policy, self.unprotected, self.inline, self.bad, self._script = None, [], [], [], None
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "meta" and a.get("http-equiv", "").lower() == "content-security-policy":
            self.policy = a["content"]
        if tag in ("script", "link", "style", "body") and self.policy is None:
            self.unprotected.append(tag)
        self.bad += [f"{tag} {k}" for k, v in attrs if k.startswith("on") or (v or "").strip().lower().startswith("javascript:")]
        if tag == "script":
            if re.match(r"(\w+:)?//", a.get("src", "")):
                self.bad.append("script from " + a["src"])
            if "src" not in a and a.get("type") != "application/json":
                self._script = ""

    def handle_data(self, data):
        if self._script is not None:
            self._script += data

    def handle_endtag(self, tag):
        if tag == "script" and self._script is not None:
            self.inline.append(self._script)
            self._script = None


def test_every_page_allows_its_own_scripts_and_no_others():
    assert len(PAGES) > 1000
    wrong = []
    for path in PAGES:
        rel, page = path.relative_to(ROOT).as_posix(), Page(path.read_text(encoding="utf-8"))
        if page.unprotected or page.bad:
            wrong.append((rel, "before the policy:", page.unprotected[:1], "the policy would block:", page.bad))
            continue
        rules = {r.split()[0]: r.split()[1:] for r in page.policy.split(";")}
        loose = [s for s in rules.pop("script-src") if s != "'self'" and not re.fullmatch(r"'sha256-[\w+/]{43}='", s)]
        hashes = ["'sha256-" + base64.b64encode(hashlib.sha256(s.encode()).digest()).decode() + "'" for s in page.inline]
        if loose or rules != {"object-src": ["'none'"], "base-uri": ["'none'"]} or not all(h in page.policy for h in hashes):
            wrong.append((rel, page.policy, hashes))
    assert not wrong, f"{len(wrong)} pages, first: {wrong[0]}"

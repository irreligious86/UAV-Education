"""The service worker must never cache the accounts backend (same origin as the site on the VPS)."""
import re
from pathlib import Path

SW = (Path(__file__).resolve().parents[2] / "sw.js").read_text(encoding="utf-8")


def test_backend_paths_bypass_the_worker():
    m = re.search(r"if \((/\^.*?/)\.test\(url\.pathname\)\) return;", SW)
    assert m, "bypass rule missing from sw.js"
    rx = re.compile(m.group(1).strip("/").replace("\\/", "/"))
    for path in ["/rest/v1/profiles", "/auth/v1/token", "/rest/v1/", "/storage/v1/object/x"]:
        assert rx.search(path), path
    for path in ["/m/f-safety.html", "/assets/account.js", "/api/v1/curriculum.json", "/restaurant/v1.html"]:
        assert not rx.search(path), path
    # the bypass comes before any cache lookup
    assert SW.index(m.group(0)) < SW.index("event.respondWith")

// node --test tests/js — which lessons the "my firmware path" filter folds (assets/fw-filter.js).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { isForeign, pageSkips, keepIds, foreignLast, activePath, FIRMWARES } = require("../../assets/fw-filter.js");

test("with Betaflight chosen, the other three firmwares fold and shared sections stay", () => {
  for (const s of ["inav", "ardupilot", "px4"]) assert.strictEqual(isForeign(s, "betaflight"), true, s);
  for (const s of ["betaflight", "link", "electronics", "foundation", ""]) assert.strictEqual(isForeign(s, "betaflight"), false, s);
});

test("nothing chosen or an unknown value folds nothing", () => {
  for (const c of ["", "not-a-firmware", undefined]) assert.strictEqual(isForeign("inav", c), false, String(c));
});

test("a firmware's own hub and every path page are left as they are", () => {
  assert.strictEqual(pageSkips("inav", "/ref/inav.html"), true);
  assert.strictEqual(pageSkips("", "/path/px4.html"), true);
  assert.strictEqual(pageSkips("", "/en/path/inav.html"), true);
  assert.strictEqual(pageSkips("", "/index.html"), false);
  assert.strictEqual(pageSkips("link", "/ref/link.html"), false);
});

test("a progress counter keeps own and shared lessons and ids it knows nothing about", () => {
  const map = { "bf-pid": "betaflight", "inav-gps": "inav", "f-safety": "foundation" };
  const ids = ["bf-pid", "inav-gps", "f-safety", "cap-x"];
  assert.deepStrictEqual(keepIds(ids, map, "betaflight"), ["bf-pid", "f-safety", "cap-x"]);
  assert.deepStrictEqual(keepIds(ids, map, "px4"), ["f-safety", "cap-x"]);
  for (const c of ["", "not-a-firmware", undefined]) assert.deepStrictEqual(keepIds(ids, map, c), ids, String(c));
});

test("visible lessons per firmware, counted from the manifest: all minus the other three sections", () => {
  const sections = JSON.parse(fs.readFileSync(path.join(__dirname, "../../data/content-manifest.json"), "utf8")).sections;
  const map = {};
  for (const s of sections) for (const a of s.articles) map[a.id] = s.sectionKey;
  const ids = Object.keys(map);
  const per = (fw) => ids.filter((id) => map[id] === fw).length;
  assert.ok(ids.length > 100);
  for (const fw of FIRMWARES) {
    const others = FIRMWARES.filter((f) => f !== fw).reduce((n, f) => n + per(f), 0);
    assert.ok(per(fw) > 0 && others > 0, fw);
    assert.strictEqual(keepIds(ids, map, fw).length, ids.length - others, fw);
  }
  assert.strictEqual(keepIds(ids, map, "").length, ids.length);
});

test("search and quick-jump results: other firmwares always after the rest, the ranking kept inside each part", () => {
  const hits = [["m/inav-gps.html", "", "", "inav"], ["m/bf-pid.html", "", "", "betaflight"], ["path/px4.html", "", "", ""],
    ["m/px4-ekf.html", "", "", "px4"], ["m/f-safety.html", "", "", "foundation"]];
  const sec = (it) => it[3];
  const out = foreignLast(hits, sec, "betaflight");
  assert.deepStrictEqual(out.map((it) => it[0]), ["m/bf-pid.html", "path/px4.html", "m/f-safety.html", "m/inav-gps.html", "m/px4-ekf.html"]);
  const under = out.filter((it) => isForeign(sec(it), "betaflight")).length;   // the number on the bar
  assert.strictEqual(under, 2);
  assert.ok(out.slice(0, out.length - under).every((it) => !isForeign(sec(it), "betaflight")));
  assert.deepStrictEqual(foreignLast(hits, sec, ""), hits);
  assert.deepStrictEqual(foreignLast([{ type: "term" }, { section: "inav" }, { type: "capstone" }], (d) => d.section, "px4"),
    [{ type: "term" }, { type: "capstone" }, { section: "inav" }]);   // terms and capstones have no section and stay
});

test("a prerequisite gets the tag only when it belongs to another firmware than the chosen one", () => {
  assert.strictEqual(isForeign("betaflight", "inav"), true);
  assert.strictEqual(isForeign("inav", "inav"), false);
  assert.strictEqual(isForeign("foundation", "inav"), false);
  assert.strictEqual(isForeign("betaflight", ""), false);
});

test("the lesson arrows follow ?path=, then the firmware chosen in settings, then the remembered path", () => {
  assert.strictEqual(activePath("px4", "inav", "betaflight"), "px4");
  assert.strictEqual(activePath(null, "inav", "betaflight"), "inav");
  assert.strictEqual(activePath(null, "", "betaflight"), "betaflight");
  assert.strictEqual(activePath(null, "", ""), "");
});

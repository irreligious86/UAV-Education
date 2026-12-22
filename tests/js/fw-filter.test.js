// node --test tests/js — which lessons the "my firmware path" filter folds (assets/fw-filter.js).
const test = require("node:test");
const assert = require("node:assert");
const { isForeign, pageSkips } = require("../../assets/fw-filter.js");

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

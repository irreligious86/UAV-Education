// node --test tests/js — which lessons the "my firmwares" filter takes out (assets/fw-filter.js).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { decode, encode, isOff, keepIds, activePath, FIRMWARES } = require("../../assets/fw-filter.js");

test("nothing stored means all four firmwares; the stored string round-trips", () => {
  assert.deepStrictEqual(decode(""), FIRMWARES);
  assert.deepStrictEqual(decode(undefined), FIRMWARES);
  assert.strictEqual(encode(FIRMWARES), "");
  assert.strictEqual(encode([]), "none");
  assert.deepStrictEqual(decode("none"), []);
  for (const set of [["betaflight"], ["inav", "px4"], ["betaflight", "inav", "ardupilot"]]) assert.deepStrictEqual(decode(encode(set)), set);
  assert.strictEqual(encode(["px4", "inav"]), "inav-px4");   // the order of FIRMWARES, whatever the order of the ticks
});

test("the value the old select wrote reads as only that firmware; an unknown value switches nothing off", () => {
  assert.deepStrictEqual(decode("ardupilot"), ["ardupilot"]);
  assert.deepStrictEqual(decode("some-other-path"), FIRMWARES);
});

test("the stored string fits the settings row of the account (supabase/migrations/0008)", () => {
  for (const set of [[], ["betaflight"], FIRMWARES, ["betaflight", "inav", "ardupilot"]]) assert.match(encode(set), /^[a-z0-9-]{0,64}$/);
});

test("a lesson is off only when it has firmwares and none of them is ticked", () => {
  assert.strictEqual(isOff("ardupilot px4", ["betaflight"]), true);
  assert.strictEqual(isOff("ardupilot px4", ["px4"]), false);
  assert.strictEqual(isOff(["betaflight"], ["betaflight", "inav"]), false);
  assert.strictEqual(isOff("betaflight", []), true);
  for (const none of ["", undefined, null, [], "foundation"]) assert.strictEqual(isOff(none, []), false, String(none));   // no firmware: always there
});

test("a progress counter keeps lessons that are on and ids it knows nothing about", () => {
  const map = { "bf-pid": "betaflight", "nav-rtk": "ardupilot px4", "inav-gps": "inav" };
  const ids = ["bf-pid", "nav-rtk", "inav-gps", "f-safety", "cap-x"];
  assert.deepStrictEqual(keepIds(ids, map, ["betaflight"]), ["bf-pid", "f-safety", "cap-x"]);
  assert.deepStrictEqual(keepIds(ids, map, ["px4", "inav"]), ["nav-rtk", "inav-gps", "f-safety", "cap-x"]);
  assert.deepStrictEqual(keepIds(ids, map, []), ["f-safety", "cap-x"]);
  assert.deepStrictEqual(keepIds(ids, map, FIRMWARES), ids);
});

test("data/firmware-tags.json: known firmwares only, and every lesson of a firmware's own section lists that firmware", () => {
  const root = path.join(__dirname, "../..");
  const tags = JSON.parse(fs.readFileSync(path.join(root, "data/firmware-tags.json"), "utf8")).lessons;
  const sections = JSON.parse(fs.readFileSync(path.join(root, "data/content-manifest.json"), "utf8")).sections;
  const known = new Set();
  for (const s of sections) for (const a of s.articles) {
    known.add(a.id);
    if (FIRMWARES.includes(s.sectionKey)) assert.ok((tags[a.id] || []).includes(s.sectionKey), `${a.id}: must list ${s.sectionKey}`);
  }
  for (const [id, list] of Object.entries(tags)) {
    assert.ok(known.has(id), `${id}: no such lesson`);
    assert.ok(list.length > 0 && list.every((f) => FIRMWARES.includes(f)), `${id}: ${list}`);
    assert.strictEqual(new Set(list).size, list.length, `${id}: repeated firmware`);
  }
});

test("the lesson arrows: ?path= first, then the only ticked firmware, then the remembered path", () => {
  assert.strictEqual(activePath("inav", "px4", "betaflight"), "inav");
  assert.strictEqual(activePath("", "px4", "betaflight"), "px4");
  assert.strictEqual(activePath("", "", "betaflight"), "betaflight");
  assert.strictEqual(activePath("", "", ""), "");
});

// node --test tests/js — assets/qualification.js: verdict rules of the practical qualification (docs/QUALIFICATION.md).
const test = require("node:test");
const assert = require("node:assert");
const path = require("path");
const fs = require("fs");
const Q = require("../../assets/qualification.js");

const ROOT = path.join(__dirname, "..", "..");
const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, "data/qualifications.json"), "utf8"));
const CUR = JSON.parse(fs.readFileSync(path.join(ROOT, "data/curriculum.json"), "utf8"));
const CAPS = {};
CUR.tracks.concat(CUR.electives).forEach((t) => { if (t.capstone) CAPS[t.capstone.id] = t.capstone; });
const rowsOf = (c) => CAPS[c].rubric.length;
const dir = (id) => DATA.directions.find((d) => d.id === id);

function full(d, extra) {   // every row 2, every gate confirmed
  const r = Object.assign({ scores: {}, gates: {} }, extra);
  const caps = Q.capstonesOf(d, r.chosen);
  caps.forEach((c) => { r.scores[c] = Array(rowsOf(c)).fill(2); });
  Q.gatesOf(d, caps, r.variant).forEach((g) => { r.gates[Q.gateKey(g)] = true; });
  return r;
}

test("all rows 2 and all gates: accepted in every direction", () => {
  for (const d of DATA.directions) {
    const r = full(d, { chosen: d.oneOf[0] });
    assert.strictEqual(Q.evaluate(DATA, d, r, rowsOf).verdict, "accepted", d.id);
  }
});

test("a blank row or no one-of choice: incomplete", () => {
  const d = dir("betaflight"), r = full(d);
  r.scores["cap-first-quad"][3] = null;
  assert.strictEqual(Q.evaluate(DATA, d, r, rowsOf).verdict, "incomplete");
  const a = dir("ardupilot");
  const e = Q.evaluate(DATA, a, full(a), rowsOf);
  assert.strictEqual(e.verdict, "incomplete"); assert.ok(e.needsChoice);
});

test("one unconfirmed gate fails even with a full score", () => {
  const d = dir("px4"), r = full(d);
  r.gates["cap-px4-scratch:1"] = false;
  const e = Q.evaluate(DATA, d, r, rowsOf);
  assert.strictEqual(e.verdict, "not-accepted");
  assert.deepStrictEqual(e.missing, ["cap-px4-scratch:1"]);
});

test("a row at 0 fails even above the threshold", () => {
  const d = dir("betaflight"), r = full(d);
  r.scores["cap-tune-by-logs"][0] = 0;                      // 14/16 = 88 %
  const e = Q.evaluate(DATA, d, r, rowsOf);
  assert.strictEqual(e.pct, 88); assert.strictEqual(e.verdict, "not-accepted");
});

test("threshold 75 %: 12 of 16 passes, 11 does not; 6 of 8 passes", () => {
  const d = dir("betaflight"), r = full(d);
  r.scores["cap-first-quad"] = [1, 1, 1, 1];               // 12/16
  assert.strictEqual(Q.evaluate(DATA, d, r, rowsOf).verdict, "accepted");
  assert.strictEqual(Q.evaluate(DATA, d, r, rowsOf).passScore, 12);
  r.scores["cap-tune-by-logs"][0] = 1;                     // 11/16
  assert.strictEqual(Q.evaluate(DATA, d, r, rowsOf).verdict, "not-accepted");
  const e = dir("engineer"), re = full(e);
  re.scores["cap-own-logic"] = [1, 1, 2, 2];               // 6/8
  assert.strictEqual(Q.evaluate(DATA, e, re, rowsOf).verdict, "accepted");
});

test("one-of: only the chosen capstone's gates count", () => {
  const a = dir("ardupilot");
  const r = full(a, { chosen: "cap-perception" });
  const e = Q.evaluate(DATA, a, r, rowsOf);
  assert.deepStrictEqual(e.capstones, ["cap-heavy-or-vtol", "cap-perception"]);
  assert.ok(!e.gates.some((k) => k.startsWith("cap-own-logic")));
  assert.strictEqual(e.verdict, "accepted");
});

test("a variant gate counts only for that variant", () => {
  const a = dir("ardupilot");
  assert.deepStrictEqual(Q.variantsOf(a), ["VTOL"]);
  const plain = Q.evaluate(DATA, a, full(a, { chosen: "cap-own-logic" }), rowsOf);
  assert.ok(!plain.gates.includes("cap-heavy-or-vtol:3"));
  const r = full(a, { chosen: "cap-own-logic" }); r.variant = "VTOL";     // gate now needed but not confirmed
  const v = Q.evaluate(DATA, a, r, rowsOf);
  assert.deepStrictEqual(v.missing, ["cap-heavy-or-vtol:3"]); assert.strictEqual(v.verdict, "not-accepted");
});

test("PX4 in SITL only: provisional", () => {
  const d = dir("px4");
  assert.strictEqual(Q.evaluate(DATA, d, full(d, { sitlOnly: true }), rowsOf).verdict, "provisional");
  const b = dir("betaflight");                             // no provisional rule elsewhere
  assert.strictEqual(Q.evaluate(DATA, b, full(b, { sitlOnly: true }), rowsOf).verdict, "accepted");
});

test("record: format, nulls for unscored rows, gates of the task only", () => {
  const a = dir("ardupilot");
  const r = full(a, { chosen: "cap-perception", mode: "peer", reviewer: "R", student: "S" });
  r.scores["cap-perception"][2] = undefined;
  const rec = Q.record(DATA, a, r, rowsOf, new Date("2026-12-20T10:00:00Z"));
  assert.strictEqual(rec.format, "uav-qualification/1");
  assert.strictEqual(rec.date, "2026-12-20");
  assert.deepStrictEqual(rec.scores["cap-perception"], [2, 2, null, 2]);
  assert.deepStrictEqual(Object.keys(rec.gates).sort(),
    ["cap-heavy-or-vtol:0", "cap-heavy-or-vtol:1", "cap-perception:1", "cap-perception:2"]);
  assert.strictEqual(rec.verdict, "incomplete");
  assert.strictEqual(rec.mode, "peer");
});

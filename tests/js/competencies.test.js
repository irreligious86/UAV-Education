// node --test tests/js — assets/competencies.js: skill levels of the competence map (docs/COMPETENCIES.md).
const test = require("node:test");
const assert = require("node:assert");
const C = require("../../assets/competencies.js");

const skill = { id: "px4-setup", modules: ["a", "b", "c"], labs: ["a", "b"],
                gates: [{ capstone: "cap-px4-scratch", criterion: 0 }, { capstone: "cap-px4-scratch", criterion: 1 }] };
const g = (studied, verified) => ({ studied, verified });
const rec = (over) => Object.assign({ format: "uav-qualification/1", direction: "px4", capstones: ["cap-px4-scratch"], mode: "peer",
  reviewer: "Olga", student: "Ivan", date: "2026-12-20", verdict: "accepted",
  gates: { "cap-px4-scratch:0": true, "cap-px4-scratch:1": true } }, over);
const confirm = (...recs) => {
  const q = {}; recs.forEach((r, i) => { q["r" + i] = C.normQual(r).record; }); return C.confirmedGates(q);
};

test("levels climb: none, knows, can, proven", () => {
  assert.strictEqual(C.skillLevel(skill, { a: g(true, true), b: g(true, true) }, {}).level, null);
  const all = { a: g(true, false), b: g(true, false), c: g(true, false) };
  assert.strictEqual(C.skillLevel(skill, all, {}).level, "knows");
  const lab = { a: g(true, true), b: g(true, true), c: g(true, false) };
  assert.strictEqual(C.skillLevel(skill, lab, {}).level, "can");
  const p = C.skillLevel(skill, lab, confirm(rec()));
  assert.strictEqual(p.level, "proven"); assert.deepStrictEqual(p.by.map((x) => x.reviewer), ["Olga"]);
});

test("proof without practice does not count: an accepted record over unverified labs stays at knows", () => {
  const all = { a: g(true, false), b: g(true, false), c: g(true, false) };
  assert.strictEqual(C.skillLevel(skill, all, confirm(rec())).level, "knows");
});

test("counts and next steps", () => {
  const s = C.skillLevel(skill, { a: g(true, true), c: g(true, false) }, {});
  assert.deepStrictEqual([s.studied, s.modules, s.verified, s.labs, s.nextModule, s.nextLab], [2, 3, 1, 2, "b", "b"]);
});

test("only accepted peer or instructor records confirm gates", () => {
  const lab = { a: g(true, true), b: g(true, true), c: g(true, true) };
  for (const bad of [rec({ mode: "self" }), rec({ verdict: "provisional" }), rec({ verdict: "not-accepted" }),
                     rec({ gates: { "cap-px4-scratch:0": true, "cap-px4-scratch:1": false } })]) {
    assert.strictEqual(C.skillLevel(skill, lab, confirm(bad)).level, "can", JSON.stringify(bad));
  }
  assert.strictEqual(C.skillLevel(skill, lab, confirm(rec({ mode: "instructor" }))).level, "proven");
});

test("gates may come from two records", () => {
  const lab = { a: g(true, true), b: g(true, true), c: g(true, true) };
  const r1 = rec({ gates: { "cap-px4-scratch:0": true } }), r2 = rec({ reviewer: "Petr", date: "2026-12-21", gates: { "cap-px4-scratch:1": true } });
  const s = C.skillLevel(skill, lab, confirm(r1, r2));
  assert.strictEqual(s.level, "proven"); assert.deepStrictEqual(s.by.map((x) => x.reviewer).sort(), ["Olga", "Petr"]);
});

test("a skill without gates stops at can", () => {
  const s = C.skillLevel(Object.assign({}, skill, { gates: [] }), { a: g(true, true), b: g(true, true), c: g(true, true) }, {});
  assert.strictEqual(s.level, "can"); assert.strictEqual(s.provable, false);
});

test("normQual: wrong files refused with a reason, fields cut", () => {
  assert.strictEqual(C.normQual([]).error, "not-json-object");
  assert.strictEqual(C.normQual(rec({ format: "uav-lab-result/1" })).error, "format");
  assert.strictEqual(C.normQual(rec({ mode: "boss" })).error, "mode");
  assert.strictEqual(C.normQual(rec({ date: "20.12.2026" })).error, "date");
  const r = C.normQual(rec({ reviewer: "x".repeat(300), gates: { "cap-px4-scratch:0": true, "bad key": true, "cap-x:1": "yes" } })).record;
  assert.strictEqual(r.reviewer.length, 100);
  assert.deepStrictEqual(r.gates, { "cap-px4-scratch:0": true });
  assert.ok(!("scores" in r) && !("defense" in r), "only what the map needs is kept");
});

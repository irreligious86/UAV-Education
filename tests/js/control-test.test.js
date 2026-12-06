// node --test tests/js — assets/control-test.js: composition rules of the practice control test (docs/CONTROL-TESTS.md).
const test = require("node:test");
const assert = require("node:assert");
const C = require("../../assets/control-test.js");

function seeded(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function bank(id, n, nApply) {
  return { questions: Array.from({ length: n }, (_, i) => Object.assign({ q: `${id} q${i}`, options: ["a", "b", "c", "d"], answer: i % 4 },
                                                                       i < nApply ? { kind: "apply" } : {})) };
}
function block(nModules, nApplyEach) {
  const ids = Array.from({ length: nModules }, (_, i) => `m${i}`), banks = {};
  ids.forEach((id, i) => { banks[id] = bank(id, 8, typeof nApplyEach === "function" ? nApplyEach(i) : nApplyEach); });
  return { ids, banks };
}
const perModule = (d) => d.reduce((c, x) => (c[x.module] = (c[x.module] || 0) + 1, c), {});

test("size: 20 questions, 12 for blocks of up to 6 modules", () => {
  for (const [n, size] of [[16, 20], [23, 20], [11, 20], [6, 12], [3, 6]]) {      // 3 modules x 2 = 6 at most
    const { ids, banks } = block(n, 1);
    assert.strictEqual(C.draw(ids, banks, seeded(n)).length, size, `${n} modules`);
  }
});

test("at most 2 per module, at least 25 % application items when the block has them", () => {
  for (let seed = 1; seed <= 50; seed++) {
    const { ids, banks } = block(16, (i) => (i % 3 === 0 ? 2 : 0));            // 6 modules with 2 apply items each
    const d = C.draw(ids, banks, seeded(seed));
    assert.ok(Object.values(perModule(d)).every((k) => k <= 2));
    assert.ok(d.filter((x) => x.q.kind === "apply").length >= 5, "5 of 20");
  }
});

test("fewer application items than the quota: all of them are taken", () => {
  const { ids, banks } = block(16, (i) => (i === 0 ? 1 : i === 1 ? 1 : 0));
  const d = C.draw(ids, banks, seeded(7));
  assert.strictEqual(d.filter((x) => x.q.kind === "apply").length, 2);
});

test("coverage: 16 modules, 20 questions — every module appears; 23 modules — 20 distinct modules", () => {
  let { ids, banks } = block(16, 0);
  assert.strictEqual(Object.keys(perModule(C.draw(ids, banks, seeded(3)))).length, 16);
  ({ ids, banks } = block(23, 0));
  assert.strictEqual(Object.keys(perModule(C.draw(ids, banks, seeded(3)))).length, 20);
});

test("no two neighbours from the same module when the mix allows it", () => {
  for (let seed = 1; seed <= 50; seed++) {
    const { ids, banks } = block(11, 1);
    const d = C.draw(ids, banks, seeded(seed));
    for (let i = 1; i < d.length; i++) assert.notStrictEqual(d[i].module, d[i - 1].module);
  }
});

test("modules without a bank are skipped; two sittings differ", () => {
  const { ids, banks } = block(16, 1);
  delete banks.m0;
  const a = C.draw(ids, banks, seeded(1)), b = C.draw(ids, banks, seeded(2));
  assert.ok(a.every((x) => x.module !== "m0"));
  assert.notDeepStrictEqual(a.map((x) => x.module + x.index), b.map((x) => x.module + x.index));
});

test("grade: 75 % passes, 74 % does not; unanswered counts as wrong", () => {
  const { ids, banks } = block(16, 1);
  const d = C.draw(ids, banks, seeded(5));
  const right = d.map((x) => x.q.answer);
  const picks = right.slice(); for (let i = 0; i < 5; i++) picks[i] = (picks[i] + 1) % 4;   // 15 of 20
  assert.deepStrictEqual(C.grade(d, picks), { correct: 15, total: 20, pct: 75, passed: true });
  picks[5] = null;
  assert.strictEqual(C.grade(d, picks).passed, false);
});

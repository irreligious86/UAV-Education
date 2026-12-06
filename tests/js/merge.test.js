// node --test tests/js — pure merge rules of assets/account.js (local progress + server progress).
const test = require("node:test");
const assert = require("node:assert");
global.window = {};
const { merge, norm } = require("../../assets/account.js");

test("union of done, checks and solved tasks", () => {
  const m = merge({ done: ["a"], checks: ["a:lab:0"], tasks: { a: { t1: true } } },
                  { done: ["b", "a"], checks: ["b:lab:1"], tasks: { a: { t2: true }, b: { t1: true } } });
  assert.deepStrictEqual(m.done, ["a", "b"]);
  assert.deepStrictEqual(m.checks, ["a:lab:0", "b:lab:1"]);
  assert.deepStrictEqual(m.tasks, { a: { t1: true, t2: true }, b: { t1: true } });
});

test("best quiz result wins, attempts and last keep the maximum", () => {
  const m = merge({ quiz: { q: { correct: 6, total: 8, ts: 5, attempts: 3, last: 9 } } },
                  { quiz: { q: { correct: 7, total: 8, ts: 2, attempts: 1, last: 2 } } });
  assert.strictEqual(m.quiz.q.correct, 7);
  assert.strictEqual(m.quiz.q.attempts, 3);
  assert.strictEqual(m.quiz.q.last, 9);
});

test("equal scores: newer result kept", () => {
  const m = merge({ quiz: { q: { correct: 8, total: 8, ts: 1 } } }, { quiz: { q: { correct: 8, total: 8, ts: 4 } } });
  assert.strictEqual(m.quiz.q.ts, 4);
});

test("lab results deduplicated by key, newest first", () => {
  const m = merge({ labs: [{ key: "x", ts: "2026-11-01" }] }, { labs: [{ key: "x", ts: "2026-11-01" }, { key: "y", ts: "2026-11-05" }] });
  assert.deepStrictEqual(m.labs.map(l => l.key), ["y", "x"]);
});

test("empty and missing documents", () => {
  assert.deepStrictEqual(merge(null, undefined), { done: [], checks: [], quiz: {}, tasks: {}, labs: [], evidence: {}, blocks: {}, quals: {} });
  const local = { done: ["a"], quiz: { a: { correct: 1, total: 2 } } };
  assert.deepStrictEqual(merge(local, {}), merge({}, local));
});

test("merge is idempotent", () => {
  const a = { done: ["a"], checks: ["c"], quiz: { a: { correct: 5, total: 8, ts: 1 } }, tasks: { a: { t: true } }, labs: [{ key: "k" }] };
  const once = merge(a, a);
  assert.deepStrictEqual(merge(once, once), once);
});

test("false task flags dropped", () => {
  assert.deepStrictEqual(merge({ tasks: { a: { t1: false } } }, {}).tasks, { a: {} });
});

test("malformed documents never throw (security review M2)", () => {
  for (const bad of [{ done: 1 }, { labs: {} }, { labs: [null, "x", [1]] }, { checks: true }, { quiz: [] }, { tasks: "x" },
                     { done: [1, "a"] }, { quiz: { q: "x" } }, { tasks: { a: "y" } }, "string", 42, null, []]) {
    const m = merge(bad, { done: ["ok"] });
    assert.deepStrictEqual(m.done.includes("ok"), true);
  }
  assert.deepStrictEqual(merge({ done: [1, "a"] }, {}).done, ["a"]);
});

// ------------------------------------------------------------------ evidence (docs/PROGRESS-STATUSES.md)
test("grader marks of imported results become grader evidence (migration of old documents)", () => {
  const old = { checks: ["a:lab:0", "a:lab:1"], labs: [{ key: "g|x|sha", marks: ["a:lab:0", "bad id", 7] }] };
  const n = norm(old);
  assert.deepStrictEqual(n.evidence, { "a:lab:0": { src: "grader", key: "g|x|sha", ts: 0 } });
  assert.deepStrictEqual(n.checks, ["a:lab:0", "a:lab:1"]);
  assert.deepStrictEqual(norm(n), n);                         // idempotent
});

test("records are cleaned: text trimmed and cut, only finite numbers, unknown sources dropped", () => {
  const n = norm({ evidence: {
    "a:lab:0": { src: "record", t: "  T/W 3.4  ", ts: 5 },
    "a:lab:1": { src: "record", t: "x".repeat(400), ts: 1 },
    "a:lab:2": { src: "record", v: { tw: 3.4, bad: "7", Upper: 1, nan: NaN }, ts: 2 },
    "a:lab:3": { src: "record", t: "   " },
    "a:lab:4": { src: "tick" },
    "A:lab:5": { src: "record", t: "bad id" },
    "a:lab:6": "string"
  } });
  assert.deepStrictEqual(Object.keys(n.evidence), ["a:lab:0", "a:lab:1", "a:lab:2"]);
  assert.strictEqual(n.evidence["a:lab:0"].t, "T/W 3.4");
  assert.strictEqual(n.evidence["a:lab:1"].t.length, 300);
  assert.deepStrictEqual(n.evidence["a:lab:2"].v, { tw: 3.4 });
});

test("merge: grader evidence wins over a record, otherwise the newer record", () => {
  const g = { src: "grader", key: "k", ts: 1 }, r1 = { src: "record", t: "old", ts: 1 }, r2 = { src: "record", t: "new", ts: 9 };
  assert.deepStrictEqual(merge({ evidence: { "a:lab:0": r2 } }, { evidence: { "a:lab:0": g } }).evidence["a:lab:0"], g);
  assert.deepStrictEqual(merge({ evidence: { "a:lab:0": r1 } }, { evidence: { "a:lab:0": r2 } }).evidence["a:lab:0"], r2);
  assert.deepStrictEqual(merge({ evidence: { "a:lab:0": r2 } }, { evidence: { "a:lab:0": r1 } }).evidence["a:lab:0"], r2);
  const m = merge({ evidence: { "a:lab:0": r1 } }, { evidence: { "b:lab:1": g } });
  assert.deepStrictEqual(Object.keys(m.evidence), ["a:lab:0", "b:lab:1"]);
  assert.deepStrictEqual(merge(m, m), m);
});

// ------------------------------------------------------------------ practice control tests (docs/CONTROL-TESTS.md)
test("blocks: best result kept, attempts and last take the maximum, malformed entries dropped", () => {
  const m = merge({ blocks: { foundation: { correct: 14, total: 20, ts: 5, attempts: 3, last: 9 }, "Bad Id": { correct: 1, total: 2 } } },
                  { blocks: { foundation: { correct: 17, total: 20, ts: 2, attempts: 1, last: 2 }, math: { correct: 13, total: 12 } } });
  assert.deepStrictEqual(m.blocks, { foundation: { correct: 17, total: 20, ts: 2, attempts: 3, last: 9 } });
  assert.deepStrictEqual(merge(m, m), m);
});

test("qualification records: malformed dropped, union by id", () => {
  const rec = { direction: "px4", capstones: ["cap-px4-scratch"], mode: "peer", reviewer: "R", student: "S", date: "2026-12-20",
                verdict: "accepted", gates: { "cap-px4-scratch:0": true, "cap-px4-scratch:1": true, "bad key": true } };
  const a = { quals: { "px4:peer:2026-12-20:r": rec, x: { direction: "px4", mode: "boss", date: "2026-12-20", verdict: "accepted" } } };
  const b = { quals: { "inav:self:2026-12-21:": Object.assign({}, rec, { direction: "inav", mode: "self", date: "2026-12-21" }) } };
  const m = merge(a, b);
  assert.deepStrictEqual(Object.keys(m.quals), ["inav:self:2026-12-21:", "px4:peer:2026-12-20:r"]);
  assert.deepStrictEqual(m.quals["px4:peer:2026-12-20:r"].gates, { "cap-px4-scratch:0": true, "cap-px4-scratch:1": true });
  assert.deepStrictEqual(merge(m, m), m);
});

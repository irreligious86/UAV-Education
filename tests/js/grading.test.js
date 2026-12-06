// node --test tests/js — evidence levels of assets/grading.js (docs/PROGRESS-STATUSES.md).
const test = require("node:test");
const assert = require("node:assert");
global.window = {};
const G = require("../../assets/grading.js");

const META = { id: "m", quiz: true, tasks: 0, lab: 3 };
function st(o) {
  return Object.assign({ quiz: null, checks: new Set(), done: new Set(), tasks: {}, evidence: {} }, o);
}
const QUIZ_OK = { correct: 8, total: 10 }, QUIZ_LOW = { correct: 7, total: 10 };
const rec = (t) => ({ src: "record", t: t, ts: 1 });
const grader = { src: "grader", key: "k", ts: 0 };

test("untouched module: no level", () => {
  const g = G.moduleGrade(META, st());
  assert.strictEqual(g.level, null);
  assert.strictEqual(g.status, "none");
});

test("studied needs the quiz at 80 % and every numeric task", () => {
  assert.strictEqual(G.moduleGrade(META, st({ quiz: QUIZ_OK })).level, "studied");
  assert.strictEqual(G.moduleGrade(META, st({ quiz: QUIZ_LOW })).level, null);
  const withTasks = { id: "m", quiz: true, tasks: 2, lab: 3 };
  assert.strictEqual(G.moduleGrade(withTasks, st({ quiz: QUIZ_OK, tasks: { a: true } })).studied, false);
  assert.strictEqual(G.moduleGrade(withTasks, st({ quiz: QUIZ_OK, tasks: { a: true, b: true } })).studied, true);
});

test("ticks alone give performed, never verified or credited", () => {
  const g = G.moduleGrade(META, st({ quiz: QUIZ_OK, checks: new Set(["m:lab:0", "m:lab:1", "m:lab:2"]) }));
  assert.strictEqual(g.level, "performed");
  assert.strictEqual(g.status, "passed");          // the old status and score are unchanged in slot 40 part 1
  assert.strictEqual(g.credited, false);
});

test("records and grader marks on every criterion: verified; with the quiz: credited", () => {
  const evidence = { "m:lab:0": rec("T/W 3.4"), "m:lab:1": grader, "m:lab:2": rec("checked by hand") };
  assert.strictEqual(G.moduleGrade(META, st({ evidence })).level, "verified");
  const g = G.moduleGrade(META, st({ quiz: QUIZ_OK, evidence }));
  assert.strictEqual(g.level, "credited");
  assert.deepStrictEqual(g.evidence, { ticked: 0, recorded: 2, graded: 1, failing: 0 });
});

test("one criterion only ticked keeps the module at performed", () => {
  const evidence = { "m:lab:0": rec("a record"), "m:lab:1": grader };
  const g = G.moduleGrade(META, st({ quiz: QUIZ_OK, evidence, checks: new Set(["m:lab:2"]) }));
  assert.strictEqual(g.level, "performed");
});

test("measure spec: values inside the limits verify, outside fail, missing values are not evidence", () => {
  const meta = Object.assign({}, META, { lab: 1, measure: { "0": [{ key: "tw", min: 2, max: 20 }] } });
  const v = (x) => ({ "m:lab:0": { src: "record", v: x, ts: 1 } });
  assert.strictEqual(G.moduleGrade(meta, st({ evidence: v({ tw: 3.4 }) })).level, "verified");
  const bad = G.moduleGrade(meta, st({ evidence: v({ tw: 1.5 }) }));
  assert.strictEqual(bad.verified, false);
  assert.strictEqual(bad.evidence.failing, 1);
  assert.strictEqual(bad.performed, true);
  assert.strictEqual(G.moduleGrade(meta, st({ evidence: { "m:lab:0": rec("text only") } })).evidence.recorded, 0);
});

test("a manual done mark is none of the four levels", () => {
  const g = G.moduleGrade(META, st({ done: new Set(["m"]) }));
  assert.strictEqual(g.selfMarked, true);
  assert.strictEqual(g.level, null);
});

test("evidence of another module does not count", () => {
  const g = G.moduleGrade(META, st({ evidence: { "mm:lab:0": grader, "mm:lab:1": grader, "mm:lab:2": grader } }));
  assert.strictEqual(g.level, null);
});

test("labels: levels first, then the manual mark, then in progress; capstones keep the old labels", () => {
  const L = (o, meta) => G.statusLabel(G.moduleGrade(meta || META, st(o)));
  assert.strictEqual(L({ quiz: QUIZ_OK }), "ИЗУЧЕН");
  assert.strictEqual(L({ checks: new Set(["m:lab:0", "m:lab:1", "m:lab:2"]) }), "ВЫПОЛНЕН");
  assert.strictEqual(L({ done: new Set(["m"]) }), "ОТМЕЧЕН");
  assert.strictEqual(L({ quiz: QUIZ_LOW }), "В РАБОТЕ");
  assert.strictEqual(L({}), "");
  assert.strictEqual(G.statusLabel({ status: "passed", selfMarked: false }), "ОСВОЕН");
});

test("group counts credited modules only", () => {
  const ticked = G.moduleGrade(META, st({ quiz: QUIZ_OK, checks: new Set(["m:lab:0", "m:lab:1", "m:lab:2"]) }));
  const ev = { "m:lab:0": grader, "m:lab:1": grader, "m:lab:2": grader };
  const credited = G.moduleGrade(META, st({ quiz: QUIZ_OK, evidence: ev }));
  assert.strictEqual(G.groupGrade(["a", "b"], { a: ticked, b: credited }).passed, 1);
});

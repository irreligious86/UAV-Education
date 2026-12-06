// node --test tests/js — assets/progress-store.js: evidence, migration of old documents, grader precedence.
const test = require("node:test");
const assert = require("node:assert");

function freshStore(initial) {
  const mem = {};
  if (initial) mem["uav-student:progress:v1"] = JSON.stringify(initial);
  global.window = { localStorage: { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); },
                                    removeItem: (k) => { delete mem[k]; } } };
  delete require.cache[require.resolve("../../assets/progress-store.js")];
  require("../../assets/progress-store.js");
  return { store: global.window.UAVProgress, mem };
}

test("an old document gains grader evidence from imported results, ticks untouched", async () => {
  const { store } = freshStore({ checks: ["a:lab:0", "a:lab:1"], labs: [{ key: "g|x|s", marks: ["a:lab:1", "bad"] }] });
  assert.deepStrictEqual(await store.getEvidence(), { "a:lab:1": { src: "grader", key: "g|x|s", ts: 0 } });
  assert.deepStrictEqual([...(await store.getChecks(""))], ["a:lab:0", "a:lab:1"]);
});

test("records are cleaned and saved; a grader entry is never overwritten; null deletes a record", async () => {
  const { store, mem } = freshStore({ labs: [{ key: "k", marks: ["a:lab:1"] }] });
  assert.strictEqual(await store.setEvidence("a:lab:0", { t: "  T/W 3.4  ", v: { tw: 3.4, bad: "x" } }), true);
  const e = (await store.getEvidence())["a:lab:0"];
  assert.strictEqual(e.t, "T/W 3.4");
  assert.deepStrictEqual(e.v, { tw: 3.4 });
  assert.strictEqual(await store.setEvidence("a:lab:1", { t: "by hand" }), false);
  assert.strictEqual(await store.setEvidence("a:lab:2", { t: "ab" }), false, "under 3 characters");
  assert.strictEqual(await store.setEvidence("Bad:lab:0", { t: "abc" }), false);
  assert.strictEqual(await store.setEvidence("a:lab:0", null), true);
  assert.deepStrictEqual(Object.keys(JSON.parse(mem["uav-student:progress:v1"]).evidence), ["a:lab:1"]);
});

test("a grader import ticks the marks and records them as grader evidence over an earlier record", async () => {
  const { store } = freshStore({});
  await store.setEvidence("a:lab:0", { t: "my record" });
  const added = await store.addLabResult({ grader: "g", labs: ["x"], sha256: "s", marks: ["a:lab:0"] });
  assert.strictEqual(added, true);
  const ev = await store.getEvidence();
  assert.strictEqual(ev["a:lab:0"].src, "grader");
  assert.ok((await store.getChecks("")).has("a:lab:0"));
});

test("blocks: best result kept, attempts counted, bad ids refused", async () => {
  const { store } = freshStore({});
  await store.setBlock("foundation", { correct: 12, total: 20, ts: 1 });
  await store.setBlock("foundation", { correct: 17, total: 20, ts: 2 });
  await store.setBlock("foundation", { correct: 10, total: 20, ts: 3 });
  await store.setBlock("Bad Id", { correct: 1, total: 2 });
  assert.deepStrictEqual(await store.getBlocks(), { foundation: { correct: 17, total: 20, ts: 2, attempts: 3, last: 3 } });
});

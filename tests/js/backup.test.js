// node --test tests/js — when the progress page reminds about a file copy (assets/progress-page.js UAVBackup);
// the page itself is covered by tests/e2e/backup.e2e.js.
const test = require("node:test");
const assert = require("node:assert");
global.window = {};
global.document = { body: { getAttribute: () => "" }, addEventListener() {} };   // the page part waits for DOMContentLoaded
const B = require("../../assets/progress-page.js");

const DAY = 864e5, NOW = Date.UTC(2026, 11, 16);
const SOME = { done: [], checks: ["f-physics:lab:0"], quiz: {}, tasks: {}, labs: [], evidence: {}, blocks: {}, quals: {} };

test("nothing to keep: no reminder", () => {
  assert.strictEqual(B.hasProgress({}), false);
  assert.strictEqual(B.hasProgress(null), false);
  assert.strictEqual(B.hasProgress({ done: [], quiz: {}, labs: [] }), false);
  assert.strictEqual(B.due({ done: [] }, 0, 0, NOW), false);
});

test("any kind of progress counts", () => {
  for (const k of ["done", "checks", "labs"]) assert.strictEqual(B.hasProgress({ [k]: ["x"] }), true, k);
  for (const k of ["quiz", "tasks", "evidence", "blocks", "quals"]) assert.strictEqual(B.hasProgress({ [k]: { a: 1 } }), true, k);
});

test("progress and no copy yet, or the copy is 30 days old: remind", () => {
  assert.strictEqual(B.due(SOME, 0, 0, NOW), true);
  assert.strictEqual(B.due(SOME, NOW - 29 * DAY, 0, NOW), false);
  assert.strictEqual(B.due(SOME, NOW - 30 * DAY, 0, NOW), true);
});

test("remind me later hides it for 7 days", () => {
  assert.strictEqual(B.due(SOME, 0, NOW - 6 * DAY, NOW), false);
  assert.strictEqual(B.due(SOME, 0, NOW - 7 * DAY, NOW), true);
  assert.strictEqual(B.due(SOME, 0, NOW + DAY, NOW), true, "a later mark from the future (clock change) does not hide it");
});

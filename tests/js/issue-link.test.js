// node --test tests/js — the pre-filled GitHub issue a guest opens from the feedback dialog (assets/notes.js
// uavIssueUrl). The query keys must match the field ids of .github/ISSUE_TEMPLATE/lesson-error.yml.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
global.window = {};   // notes.js stops at once without UAVUserData
const { issueUrl } = require("../../assets/notes.js");

const ctx = { module: "bf-filters", section: "betaflight", anchor: "", title: "Фильтры & RPM", heading: "" };

test("opens the lesson-error form with the lesson filled in", () => {
  const u = new URL(issueUrl(ctx, "https://uav.example/m/bf-filters.html?x=1#teoriya", "ru"));
  assert.strictEqual(u.origin + u.pathname, "https://github.com/irreligious86/UAV-Education/issues/new");
  const p = u.searchParams;
  assert.strictEqual(p.get("template"), "lesson-error.yml");
  assert.strictEqual(p.get("labels"), "content");
  assert.strictEqual(p.get("title"), "[content] bf-filters");
  assert.strictEqual(p.get("module"), "bf-filters");
  assert.strictEqual(p.get("lesson"), "Фильтры & RPM");      // encoded, not split at &
  assert.strictEqual(p.get("page"), "https://uav.example/m/bf-filters.html");   // no query or hash
  assert.strictEqual(p.get("lang"), "ru");
  assert.strictEqual(p.has("section"), false);               // empty fields are left out
});

test("a section goes into the title and its own field", () => {
  const p = new URL(issueUrl(Object.assign({}, ctx, { heading: "Теория" }), "", "")).searchParams;
  assert.strictEqual(p.get("title"), "[content] bf-filters · Теория");
  assert.strictEqual(p.get("section"), "Теория");
  assert.strictEqual(p.has("page"), false);
  assert.strictEqual(p.has("lang"), false);
});

test("every prefilled key is a field of the issue form", () => {
  const yml = fs.readFileSync(path.join(__dirname, "../../.github/ISSUE_TEMPLATE/lesson-error.yml"), "utf8");
  const ids = new Set([...yml.matchAll(/^\s*id:\s*(\S+)/gm)].map((m) => m[1]));
  const p = new URL(issueUrl(Object.assign({}, ctx, { heading: "Теория" }), "https://a/b", "en")).searchParams;
  for (const k of p.keys()) {
    if (["template", "labels", "title"].includes(k)) continue;
    assert.ok(ids.has(k), `issue form has no field "${k}"`);
  }
  assert.match(yml, /labels:\s*\["content"\]/);
});

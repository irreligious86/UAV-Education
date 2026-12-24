// End-to-end check of the competence map (pages/competencies.html, docs/COMPETENCIES.md) in Chromium: levels from a
// seeded progress document, record import (self vs peer), removal, a lab losing its evidence, English, 390 px.
// Run: python3 -m http.server 8765 (repo root) & node tests/e2e/competencies.e2e.js [http://localhost:8765]
const { chromium } = require("playwright");
const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");

const BASE = process.argv[2] || "http://localhost:8765";
const KEY = "uav-student:progress:v1";
const SKILL = "px4-setup";

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  let n = 0; const ok = (name) => console.log(`ok ${++n} - ${name}`);
  const ctx = await browser.newContext({ locale: "ru-RU", viewport: { width: 390, height: 860 } });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  const level = (id) => p.textContent(`[data-cm-skill="${id}"] [data-cm-level]`);
  const open = async (url) => { await p.goto(url, { waitUntil: "networkidle" }); await p.waitForSelector(`[data-cm-skill="${SKILL}"]`); };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "uav-cm-"));
  const recFile = (name, over) => {
    const f = path.join(tmp, name);
    fs.writeFileSync(f, JSON.stringify(Object.assign({ format: "uav-qualification/1", direction: "px4", capstones: ["cap-px4-scratch"],
      mode: "peer", reviewer: "Olga K.", student: "Ivan", date: "2026-12-20", verdict: "accepted",
      gates: { "cap-px4-scratch:0": true, "cap-px4-scratch:1": true } }, over)));
    return f;
  };

  await open(`${BASE}/pages/competencies.html`);
  assert.strictEqual(await p.$$eval("[data-cm-skill]", (x) => x.length), 26);
  assert.strictEqual((await level(SKILL)).trim(), "НЕ НАЧАТ");
  ok("26 skills; nothing done: not started");

  // seed: every module of the skill studied, every lab criterion of its labs recorded within limits
  await p.evaluate(async ({ KEY, SKILL }) => {
    const [meta, comp] = await Promise.all([fetch("../api/v1/grading.json").then((r) => r.json()), fetch("../api/v1/competencies.json").then((r) => r.json())]);
    const s = comp.skills.find((x) => x.id === SKILL), byId = {};
    meta.modules.forEach((m) => { byId[m.id] = m; });
    const doc = { done: [], checks: [], quiz: {}, tasks: {}, labs: [], evidence: {}, blocks: {} };
    s.modules.forEach((id) => {
      const m = byId[id];
      if (m.quiz) doc.quiz[id] = { correct: 10, total: 10, ts: 1 };
      if (m.tasks) { doc.tasks[id] = {}; for (let i = 0; i < m.tasks; i++) doc.tasks[id]["t" + i] = true; }
    });
    s.labs.forEach((id) => {
      const m = byId[id];
      for (let i = 0; i < m.lab; i++) {
        const spec = m.measure && m.measure[String(i)], e = { src: "record", ts: 1 };
        if (spec) { e.v = {}; spec.forEach((f) => { e.v[f.key] = typeof f.min === "number" ? f.min : typeof f.max === "number" ? f.max : 1; }); }
        else e.t = "measured and noted";
        doc.evidence[id + ":lab:" + i] = e;
        doc.checks.push(id + ":lab:" + i);
      }
    });
    localStorage.setItem(KEY, JSON.stringify(doc));
  }, { KEY, SKILL });
  await open(`${BASE}/pages/competencies.html`);
  assert.strictEqual((await level(SKILL)).trim(), "УМЕЕТ");
  const meta = await p.textContent(`[data-cm-skill="${SKILL}"] .cm-skill__meta`);
  assert.ok(/лабораторные 2\/2/.test(meta) && /пункты квалификации 0\/2/.test(meta), meta);
  assert.ok(await p.$(`[data-cm-skill="${SKILL}"] a[href="qualification.html"]`), "next step: the qualification");
  ok("modules studied and labs recorded: УМЕЕТ, next step is the qualification");

  await p.setInputFiles("[data-cm-import]", recFile("self.json", { mode: "self" }));
  await p.waitForSelector("[data-cm-record]");
  assert.ok(/не подтверждает/.test(await p.textContent("[data-cm-msg]")));
  assert.strictEqual((await level(SKILL)).trim(), "УМЕЕТ");
  ok("a self-review record is kept but confirms nothing");

  await p.setInputFiles("[data-cm-import]", recFile("peer.json", {}));
  await p.waitForFunction((id) => document.querySelector(`[data-cm-skill="${id}"] [data-cm-level]`).textContent.trim() === "ПОДТВЕРЖДЕНО", SKILL);
  assert.ok(/Olga K\. \(взаимная проверка, 2026-12-20\)/.test(await p.textContent(`[data-cm-skill="${SKILL}"] [data-cm-by]`)));
  assert.strictEqual(await p.$$eval("[data-cm-record]", (x) => x.length), 2);
  assert.ok(/подтверждено 1/.test(await p.textContent("[data-cm-summary]")));
  ok("an accepted peer record: ПОДТВЕРЖДЕНО with the reviewer's name");

  await p.setInputFiles("[data-cm-import]", recFile("lab.json", { format: "uav-lab-result/1" }));
  await p.waitForFunction(() => /формат uav-qualification\/1/.test(document.querySelector("[data-cm-msg]").textContent));
  assert.strictEqual(await p.$$eval("[data-cm-record]", (x) => x.length), 2);
  ok("a file of another format is refused with a reason");

  await p.reload({ waitUntil: "networkidle" });
  await p.waitForSelector(`[data-cm-skill="${SKILL}"]`);
  assert.strictEqual((await level(SKILL)).trim(), "ПОДТВЕРЖДЕНО", "records survive a reload");
  // a lab losing one record drops the skill to ЗНАЕТ even with the accepted record
  await p.evaluate((KEY) => { const d = JSON.parse(localStorage.getItem(KEY)); delete d.evidence["px4-setup-scratch:lab:0"]; localStorage.setItem(KEY, JSON.stringify(d)); }, KEY);
  await open(`${BASE}/pages/competencies.html`);
  assert.strictEqual((await level(SKILL)).trim(), "ЗНАЕТ");
  assert.ok(await p.$(`[data-cm-skill="${SKILL}"] a[href$="m/px4-setup-scratch.html"]`), "next step: the lab");
  ok("proof without practice does not count: a missing lab record drops it to ЗНАЕТ");

  const peer = await p.$$eval("[data-cm-record]", (x) => x.map((li) => li.getAttribute("data-cm-record")).find((id) => id.indexOf(":peer:") > 0));
  await p.click(`[data-cm-record="${peer}"] .cm-remove`);
  await p.waitForFunction(() => document.querySelectorAll("[data-cm-record]").length === 1);
  ok("a record can be removed");

  const sw = await p.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(sw <= 390, "scrollWidth " + sw);
  ok("no horizontal scroll at 390 px");

  await open(`${BASE}/en/pages/competencies.html`);
  assert.strictEqual((await level(SKILL)).trim(), "KNOWS");
  assert.ok(/PX4: setup and failsafe/.test(await p.textContent(`[data-cm-skill="${SKILL}"]`)));
  ok("English page: skill titles and levels in English");

  await p.goto(`${BASE}/pages/progress.html`, { waitUntil: "networkidle" });
  assert.ok(await p.$('a[href="competencies.html"]'), "the progress page links to the map");
  ok("progress page links to the competence map");

  assert.deepStrictEqual(errors, [], "console errors: " + errors.join(" | "));
  ok("no console errors");
  await browser.close();
  console.log(`1..${n}`);
})().catch((e) => { console.error("not ok -", e.message); process.exit(1); });

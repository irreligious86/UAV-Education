// End-to-end check of the practical qualification review (pages/qualification.html, docs/QUALIFICATION.md)
// in Chromium: list of directions, ArduPilot form with a one-of choice and the VTOL variant gate, verdicts,
// the downloaded record, the English page, no horizontal scroll at 390 px.
// Run: python3 -m http.server 8765 (repo root) & node tests/e2e/qualification.e2e.js [http://localhost:8765]
const { chromium } = require("playwright");
const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");

const BASE = process.argv[2] || "http://localhost:8765";

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  let n = 0; const ok = (name) => console.log(`ok ${++n} - ${name}`);
  const ctx = await browser.newContext({ locale: "ru-RU", viewport: { width: 390, height: 860 }, acceptDownloads: true });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  const verdict = () => p.textContent("[data-qf-verdict]");

  await p.goto(`${BASE}/pages/qualification.html`, { waitUntil: "networkidle" });
  await p.waitForSelector("[data-qf-list] li");
  assert.strictEqual(await p.$$eval("[data-qf-list] li", (l) => l.length), 5);
  ok("list: five directions");

  await p.goto(`${BASE}/pages/qualification.html?dir=ardupilot`, { waitUntil: "networkidle" });
  await p.waitForSelector('[data-qf="form"]:not([hidden]) [data-qf-cap]');
  assert.strictEqual(await p.$$eval("[data-qf-cap]", (s) => s.length), 1, "only the required capstone before the choice");
  assert.strictEqual((await verdict()).trim(), "оценка не завершена");
  assert.ok(/Выбери проект/.test(await p.textContent("[data-qf-summary]")));
  ok("ArduPilot: incomplete until the elective project is chosen");

  await p.check('[data-qf-oneof="cap-perception"]');
  await p.waitForFunction(() => document.querySelectorAll("[data-qf-cap]").length === 2);
  const names = await p.$$eval("[data-qf-score]", (x) => Array.from(new Set(x.map((i) => i.name))));
  assert.strictEqual(names.length, 8, "8 rubric rows");
  for (const nm of names) await p.check(`input[name="${nm}"][value="2"]`);
  assert.strictEqual((await verdict()).trim(), "НЕ ПРИНЯТО", "gates not confirmed yet");
  const gates = await p.$$eval("[data-qf-gate]", (x) => x.map((i) => i.getAttribute("data-qf-gate")));
  assert.deepStrictEqual(gates, ["cap-heavy-or-vtol:0", "cap-heavy-or-vtol:1", "cap-perception:1", "cap-perception:2"]);
  for (const g of gates) await p.check(`[data-qf-gate="${g}"]`);
  assert.strictEqual((await verdict()).trim(), "ПРИНЯТО");
  ok("all rows 2 and all four gates of the chosen projects: accepted");

  await p.check('[data-qf-variant="VTOL"]');
  await p.waitForSelector('[data-qf-gate="cap-heavy-or-vtol:3"]');
  assert.strictEqual((await verdict()).trim(), "НЕ ПРИНЯТО", "the VTOL gate is now required");
  assert.ok(await p.isChecked('[data-qf-gate="cap-heavy-or-vtol:0"]'), "ticks survive the redraw");
  await p.check('[data-qf-gate="cap-heavy-or-vtol:3"]');
  await p.check(`input[name="${names[0]}"][value="0"]`);
  assert.strictEqual((await verdict()).trim(), "НЕ ПРИНЯТО", "a row at 0 fails above the threshold");
  assert.ok(/Строк с оценкой 0: 1/.test(await p.textContent("[data-qf-summary]")));
  await p.check(`input[name="${names[0]}"][value="1"]`);
  assert.strictEqual((await verdict()).trim(), "ПРИНЯТО");
  ok("VTOL variant adds its gate; a 0 row fails; 15/16 passes");

  await p.selectOption("[data-qf-mode]", "peer");
  await p.fill(".qf-field:has-text('Студент') input", "Ivan P.");
  await p.fill('[data-qf-answer="0"]', "FS_THR_ENABLE 1, FS_GCS_ENABLE 2");
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("[data-qf-download]")]);
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "uav-")), "rec.json");
  await dl.saveAs(file);
  const rec = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.strictEqual(rec.format, "uav-qualification/1");
  assert.strictEqual(rec.verdict, "accepted"); assert.strictEqual(rec.mode, "peer"); assert.strictEqual(rec.variant, "VTOL");
  assert.strictEqual(rec.student, "Ivan P."); assert.strictEqual(rec.total, "15/16");
  assert.deepStrictEqual(rec.capstones, ["cap-heavy-or-vtol", "cap-perception"]);
  assert.strictEqual(rec.defense[0], "FS_THR_ENABLE 1, FS_GCS_ENABLE 2");
  assert.ok(/qualification-ardupilot-Ivan_P\.-/.test(dl.suggestedFilename()), dl.suggestedFilename());
  ok("record downloaded with verdict, mode, variant, scores and defense notes");

  const sw = await p.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(sw <= 390, "scrollWidth " + sw);
  ok("no horizontal scroll at 390 px");

  await p.goto(`${BASE}/pages/qualification.html?dir=px4`, { waitUntil: "networkidle" });
  await p.waitForSelector("[data-qf-cap]");
  for (const nm of await p.$$eval("[data-qf-score]", (x) => Array.from(new Set(x.map((i) => i.name))))) await p.check(`input[name="${nm}"][value="2"]`);
  for (const g of await p.$$eval("[data-qf-gate]", (x) => x.map((i) => i.getAttribute("data-qf-gate")))) await p.check(`[data-qf-gate="${g}"]`);
  await p.check("[data-qf-sitl]");
  assert.ok(/ПРЕДВАРИТЕЛЬНО/.test(await verdict()));
  ok("PX4 in SITL only: provisional");

  await p.goto(`${BASE}/en/pages/qualification.html?dir=betaflight`, { waitUntil: "networkidle" });
  await p.waitForSelector("[data-qf-cap]");
  assert.strictEqual(await p.$$eval("[data-qf-cap]", (s) => s.length), 2);
  assert.strictEqual((await verdict()).trim(), "review not finished");
  assert.ok(/Qualification: Betaflight/.test(await p.textContent("[data-qf-title]")));
  assert.ok(/Show in your diff all/.test(await p.textContent("[data-qf-defense]")));
  ok("English page: titles, verdict and defense questions in English");

  await p.goto(`${BASE}/path/betaflight.html`, { waitUntil: "networkidle" });
  const link = await p.$('a[href$="pages/qualification.html?dir=betaflight"]');
  assert.ok(link, "the path page links to its qualification");
  ok("path page links to the qualification");

  assert.deepStrictEqual(errors, [], "console errors: " + errors.join(" | "));
  ok("no console errors");
  await browser.close();
  console.log(`1..${n}`);
})().catch((e) => { console.error("not ok -", e.message); process.exit(1); });

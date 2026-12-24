// End-to-end check of the progress statuses (docs/PROGRESS-STATUSES.md, assets/grading.js, assets/app.js,
// assets/progress-page.js) in Chromium.
// Part 1, accounts off (localStorage only), at 1280 and 400 px: an old document with ticks and a grader result is
// migrated, records on the lesson page turn ВЫПОЛНЕН into ЗАЧТЁН, a grader entry cannot be overwritten, deleting a
// record drops the credit, export / reset / import keep the statuses, a hand-edited import is cleaned.
// Part 2, signed in against tests/e2e/fake-supabase.js: evidence reaches the server and comes back after logout/login.
// Run: python3 -m http.server 8765 (repo root) & node tests/e2e/statuses.e2e.js [http://localhost:8765]
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const BASE = process.argv[2] || "http://localhost:8765";
const FAKE = fs.readFileSync(path.join(__dirname, "fake-supabase.js"), "utf8");
const LOCAL = "uav-student:progress:v1";
const MOD = "f-physics";
const LAB = (i) => `${MOD}:lab:${i}`;
const GRADER_RESULT = { key: "check_lab_log|hover|" + "a".repeat(64), grader: "check_lab_log", labs: ["hover"], pass: true,
                        generated: "2026-11-20T10:00:00+00:00", name: "flight.bin", sha256: "a".repeat(64), marks: [LAB(3)] };
const OLD_DOC = { done: [], checks: [LAB(0), LAB(1), LAB(2), LAB(3)], quiz: { [MOD]: { correct: 8, total: 8, ts: 1 } },
                  tasks: { [MOD]: { t1: true, t2: true } }, labs: [GRADER_RESULT] };

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const watch = (p) => {
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    p.on("dialog", (d) => d.accept());                         // the reset confirmation
  };
  let n = 0; const ok = (name) => console.log(`ok ${++n} - ${name}`);
  const status = (p) => p.textContent(`[data-row="${MOD}"] [data-cell="status"]`);
  const labCell = (p) => p.textContent(`[data-row="${MOD}"] [data-cell="lab"]`);
  const openProgress = async (p) => {
    await p.goto(`${BASE}/pages/progress.html`, { waitUntil: "networkidle" });
    await p.waitForFunction((m) => { const c = document.querySelector(`[data-row="${m}"] [data-cell="lab"]`); return c && c.textContent.trim(); }, MOD);
  };
  const openLesson = async (p) => {
    await p.goto(`${BASE}/m/${MOD}.html`, { waitUntil: "networkidle" });
    await p.waitForSelector(`[data-rec-for="${LAB(0)}"]`, { state: "attached" });
    await p.click("details.lab > summary");   // the lab is folded by default
  };
  const record = async (p, i, text) => {
    const box = `[data-rec-for="${LAB(i)}"]`;
    if (await p.isHidden(`${box} .lab-rec__form`)) await p.click(`${box} [data-rec-open]`);
    await p.fill(`${box} textarea`, text);
    await p.click(`${box} [data-rec-save]`);
    await p.waitForFunction((b) => document.querySelector(b + " [data-rec-msg]").textContent === "Сохранено.", box);
  };
  const badge = (p) => p.textContent(".module-tags [data-done-badge]");

  // ------------------------------------------------------------------ part 1: accounts off
  for (const width of [1280, 400]) {
    const ctx = await browser.newContext({ locale: "ru-RU", viewport: { width, height: 900 }, acceptDownloads: true });
    await ctx.addInitScript(() => { window.UAV_BACKEND = { enabled: false, url: "", anonKey: "" }; });
    const p = await ctx.newPage(); watch(p);
    await p.goto(`${BASE}/index.html`, { waitUntil: "networkidle" });
    await p.evaluate(([k, d]) => localStorage.setItem(k, JSON.stringify(d)), [LOCAL, OLD_DOC]);

    // an old document: ticks stay ticks, the imported grader mark becomes grader evidence
    await openProgress(p);
    assert.strictEqual((await status(p)).trim(), "ВЫПОЛНЕН", "ticks alone are not credit");
    assert.strictEqual((await labCell(p)).trim(), "4/4 · ⚙1");
    assert.strictEqual(await p.isVisible("[data-status-note]"), true, "one-time note for a student with ticks");
    await p.click("[data-status-note-close]");
    await p.reload({ waitUntil: "networkidle" });
    assert.strictEqual(await p.isVisible("[data-status-note]"), false, "the note stays closed");
    const ev = await p.evaluate(() => window.UAVProgress.getEvidence());
    assert.deepStrictEqual(Object.keys(ev), [LAB(3)]);
    assert.strictEqual(ev[LAB(3)].src, "grader");
    ok(`${width}px: old document migrated (ВЫПОЛНЕН, ⚙1, note once)`);

    // records on the lesson page
    await openLesson(p);
    assert.strictEqual(await p.$$eval("[data-rec-for]", (x) => x.length), 4);
    assert.strictEqual(await p.isHidden(`[data-rec-for="${LAB(3)}"] [data-rec-open]`), true, "a graded criterion takes no record");
    assert.match(await p.textContent(`[data-rec-for="${LAB(3)}"] [data-rec-state]`), /⚙/);
    assert.strictEqual((await badge(p)).trim(), "ВЫПОЛНЕН");
    await record(p, 0, "650 г с АКБ, 4 × 1200 г по даташиту");
    await record(p, 1, "T/W = 7.4, записан в журнал");
    assert.strictEqual((await badge(p)).trim(), "ВЫПОЛНЕН", "two of four criteria proven");
    await record(p, 2, "газ висения 14 %, 1/(T/W) = 13.5 %");
    await p.waitForFunction(() => document.querySelector(".module-tags [data-done-badge]").textContent.trim() === "ЗАЧТЁН");
    assert.match(await p.textContent("[data-done-toggle]"), /Зачтён/);
    assert.strictEqual(await p.getAttribute("[data-done-toggle]", "disabled"), "");
    const sw = await p.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(sw <= width, `no side scroll with a form open: ${sw}`);
    ok(`${width}px: three records + one grader mark + quiz and tasks = ЗАЧТЁН`);

    // the store refuses a record over a grader mark; deleting a record drops the credit, the tick stays
    assert.strictEqual(await p.evaluate((id) => window.UAVProgress.setEvidence(id, { t: "hand-written" }), LAB(3)), false);
    await p.click(`[data-rec-for="${LAB(0)}"] [data-rec-del]`);
    await p.waitForFunction(() => document.querySelector(".module-tags [data-done-badge]").textContent.trim() === "ВЫПОЛНЕН");
    assert.strictEqual(await p.isChecked(`input[data-check-id="${LAB(0)}"]`), true);
    await record(p, 0, "650 г с АКБ, 4 × 1200 г по даташиту");
    await p.waitForFunction(() => document.querySelector(".module-tags [data-done-badge]").textContent.trim() === "ЗАЧТЁН");
    ok(`${width}px: no record over a grader mark; deleting a record drops ЗАЧТЁН, the tick stays`);

    // export, reset, import: the same statuses
    await openProgress(p);
    assert.strictEqual((await status(p)).trim(), "ЗАЧТЁН");
    assert.strictEqual((await labCell(p)).trim(), "4/4 · ✎3 ⚙1");
    const [dl] = await Promise.all([p.waitForEvent("download"), p.click("[data-export]")]);
    const file = path.join(fs.mkdtempSync(path.join(require("os").tmpdir(), "uav-")), "progress.json");
    await dl.saveAs(file);
    const exported = JSON.parse(fs.readFileSync(file, "utf8"));
    assert.strictEqual(Object.keys(exported.evidence).length, 4, "the export carries the evidence");
    await p.click("[data-reset]");
    await p.waitForFunction((m) => !document.querySelector(`[data-row="${m}"] [data-cell="status"]`).textContent.trim(), MOD);
    await p.setInputFiles("[data-import]", file);
    await p.waitForFunction((m) => document.querySelector(`[data-row="${m}"] [data-cell="status"]`).textContent.trim() === "ЗАЧТЁН", MOD);
    ok(`${width}px: export, reset, import keep ЗАЧТЁН and the evidence`);

    // a hand-edited import is cleaned like the account sync
    const edited = Object.assign({}, exported, { junk: 1, evidence: Object.assign({}, exported.evidence,
      { "Bad Id": { src: "record", t: "x y z" }, [`${MOD}:lab:9`]: { src: "tick" }, "f-power:lab:0": { src: "record", t: "  ok record  " } }) });
    fs.writeFileSync(file, JSON.stringify(edited));
    await p.setInputFiles("[data-import]", file);
    await p.waitForFunction((k) => /f-power:lab:0/.test(localStorage.getItem(k) || ""), LOCAL);
    const stored = await p.evaluate((k) => JSON.parse(localStorage.getItem(k)), LOCAL);
    assert.strictEqual(stored.junk, undefined);
    assert.deepStrictEqual(Object.keys(stored.evidence).sort(), ["f-physics:lab:0", "f-physics:lab:1", "f-physics:lab:2", "f-physics:lab:3", "f-power:lab:0"]);
    assert.strictEqual(stored.evidence["f-power:lab:0"].t, "ok record");
    ok(`${width}px: import drops unknown keys and malformed evidence`);

    // a criterion with a measure spec (data/curriculum.json lab.measure): values outside the limits are kept but fail
    await p.goto(`${BASE}/m/f-motors-esc.html`, { waitUntil: "networkidle" });
    const mbox = '[data-rec-for="f-motors-esc:lab:3"]';
    await p.waitForSelector(mbox, { state: "attached" });
    await p.click("details.lab > summary");
    await p.click(`${mbox} [data-rec-open]`);
    assert.match(await p.textContent(`${mbox} .lab-rec__field`), /\(0 … 1\)/, "the form shows the limits");
    await p.fill(`${mbox} input[data-rec-key="dshot_err"]`, "2.5");
    await p.click(`${mbox} [data-rec-save]`);
    await p.waitForFunction((b) => /✗/.test(document.querySelector(b + " [data-rec-state]").textContent), mbox);
    assert.match(await p.textContent(`${mbox} [data-rec-state]`), /= 2\.5/);
    await p.fill(`${mbox} input[data-rec-key="dshot_err"]`, "0.4");
    await p.click(`${mbox} [data-rec-save]`);
    await p.waitForFunction((b) => /✎/.test(document.querySelector(b + " [data-rec-state]").textContent), mbox);
    await p.fill(`${mbox} input[data-rec-key="dshot_err"]`, "");
    await p.click(`${mbox} [data-rec-save]`);
    await p.waitForFunction((b) => /числами/.test(document.querySelector(b + " [data-rec-msg]").textContent), mbox);
    ok(`${width}px: value limits: 2.5 % fails (✗, value shown), 0.4 % passes (✎), an empty value is refused`);
    await ctx.close();
  }

  // ------------------------------------------------------------------ part 2: signed in
  {
    const ctx = await browser.newContext({ locale: "ru-RU", viewport: { width: 1280, height: 900 } });
    await ctx.addInitScript(FAKE);
    const p = await ctx.newPage(); watch(p);
    await p.goto(`${BASE}/index.html`, { waitUntil: "networkidle" });
    await p.evaluate(() => window.__fakeSeed([
      { id: "u-cara", email: "cara@example.org", username: "cara", password: "studentpass2", role: "student", created_at: "2026-11-02T00:00:00Z" }
    ], { "u-cara": { quiz: { "f-physics": { correct: 8, total: 8, ts: 1 } }, tasks: { "f-physics": { t1: true, t2: true } } } }));
    const login = async () => {
      await p.goto(`${BASE}/pages/account.html`, { waitUntil: "networkidle" });
      await p.fill('[data-form="login"] [name=email]', "cara@example.org");
      await p.fill('[data-form="login"] [name=password]', "studentpass2");
      await p.click('[data-form="login"] gc-button[type=submit]');
      await p.waitForSelector('[data-acc="user"]:not([hidden])');
    };
    await login();
    await openLesson(p);
    for (let i = 0; i < 4; i++) await record(p, i, `запись по пункту ${i + 1}`);
    await p.waitForFunction(() => document.querySelector(".module-tags [data-done-badge]").textContent.trim() === "ЗАЧТЁН");
    await p.waitForFunction(() => {
      const d = JSON.parse(localStorage.getItem("fake-supabase-db") || "{}");
      const ev = d.progress && d.progress["u-cara"] && d.progress["u-cara"].data.evidence;
      return ev && Object.keys(ev).length === 4;
    }, null, { timeout: 10000 });
    ok("signed in: records reach the server");

    await p.goto(`${BASE}/pages/account.html`, { waitUntil: "networkidle" });
    await p.click("[data-acc-logout]");
    await p.waitForSelector('[data-acc="guest"]:not([hidden])');
    assert.strictEqual(await p.evaluate((k) => localStorage.getItem(k), LOCAL), null, "logout clears this browser's copy");
    await login();
    await p.waitForFunction((k) => /"evidence"/.test(localStorage.getItem(k) || ""), LOCAL);
    await openProgress(p);
    assert.strictEqual((await status(p)).trim(), "ЗАЧТЁН");
    ok("signed in: after logout and login the server copy gives ЗАЧТЁН again");
    await ctx.close();
  }

  await browser.close();
  assert.deepStrictEqual(errors, [], "no page errors: " + errors.join(" | "));
  console.log(`1..${n}`);
})().catch((e) => { console.error("not ok -", e.message); process.exit(1); });

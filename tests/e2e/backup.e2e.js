// End-to-end check of the progress backup (plan slot 91; assets/progress-page.js, pages/progress.html "Данные")
// in Chromium, accounts off (the progress lives only in the browser):
//   device A with progress sees the reminder, downloads the copy from it, the reminder goes away;
//   device B, empty, imports the file and shows the same statuses; its own export is the same document;
//   importing over existing progress asks first, and "cancel" keeps it; a broken file changes nothing;
//   a copy older than 30 days brings the reminder back, "remind me later" hides it for a week.
// Run: python3 -m http.server 8765 (repo root) & node tests/e2e/backup.e2e.js [http://localhost:8765]
const { chromium } = require("playwright");
const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");

const BASE = process.argv[2] || "http://localhost:8765";
const LOCAL = "uav-student:progress:v1";
const AT = "uav-student:backup-at";
const MOD = "f-physics";
const LAB = (i) => `${MOD}:lab:${i}`;
const GRADER_RESULT = { key: "check_lab_log|hover|" + "b".repeat(64), grader: "check_lab_log", labs: ["hover"], pass: true,
                        generated: "2026-12-01T10:00:00+00:00", name: "flight.bin", sha256: "b".repeat(64), marks: [LAB(3)] };
const DOC = { done: [], checks: [LAB(0), LAB(1), LAB(2), LAB(3)],
              quiz: { [MOD]: { correct: 8, total: 8, ts: 1, attempts: 2 }, "f-power": { correct: 5, total: 8, ts: 2 } },
              tasks: { [MOD]: { t1: true, t2: true } }, labs: [GRADER_RESULT],
              evidence: { [LAB(0)]: { src: "record", t: "650 г с АКБ", ts: 1765000000000 },
                          [LAB(1)]: { src: "record", t: "тяга 4 × 1200 г по даташиту", ts: 1765000000001 },
                          [LAB(2)]: { src: "record", t: "отношение тяги к массе 7,4", ts: 1765000000002 } } };

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  let n = 0; const ok = (name) => console.log(`ok ${++n} - ${name}`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uav-backup-"));

  const device = async () => {
    const ctx = await browser.newContext({ locale: "ru-RU", viewport: { width: 1280, height: 900 }, acceptDownloads: true });
    await ctx.addInitScript(() => { window.UAV_BACKEND = { enabled: false, url: "", anonKey: "" }; });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    p.dialogs = []; p.answer = "accept";
    p.on("dialog", (d) => { p.dialogs.push(d.type() + ": " + d.message()); return p.answer === "accept" ? d.accept() : d.dismiss(); });
    await p.goto(`${BASE}/index.html`, { waitUntil: "networkidle" });
    return { ctx, p };
  };
  const status = (p) => p.textContent(`[data-row="${MOD}"] [data-cell="status"]`).then((s) => s.trim());
  const rows = (p) => p.$$eval("[data-row]", (trs) => trs.map((tr) => tr.getAttribute("data-row") + " " + tr.textContent.replace(/\s+/g, " ").trim()));
  const stored = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || "{}"), LOCAL);
  const openProgress = async (p) => {
    await p.goto(`${BASE}/pages/progress.html`, { waitUntil: "networkidle" });
    await p.waitForFunction((m) => { const c = document.querySelector(`[data-row="${m}"] [data-cell="lab"]`); return c && c.textContent.trim(); }, MOD);
  };
  const dialogsReach = async (p, count) => {            // file reading is async: wait for the page's question
    for (let i = 0; i < 50 && p.dialogs.length < count; i++) await p.waitForTimeout(100);
    assert.strictEqual(p.dialogs.length, count, "dialogs: " + p.dialogs.join(" | "));
    await p.waitForTimeout(200);                         // the import finishes right after the answer
  };
  const download = async (p, selector, name) => {
    const [dl] = await Promise.all([p.waitForEvent("download"), p.click(selector)]);
    assert.match(dl.suggestedFilename(), /^uav-student-progress-\d{4}-\d{2}-\d{2}\.json$/);
    const file = path.join(dir, name);
    await dl.saveAs(file);
    return file;
  };

  // ---- device A: progress and no copy yet
  const A = await device();
  await A.p.evaluate(([k, d]) => localStorage.setItem(k, JSON.stringify(d)), [LOCAL, DOC]);
  await openProgress(A.p);
  assert.strictEqual(await A.p.isVisible("[data-backup-note]"), true, "reminder for progress without a copy");
  assert.match(await A.p.textContent("[data-backup-text]"), /Копии прогресса в файле ещё нет/);
  const statusA = await status(A.p);
  assert.ok(statusA, "the lesson has a status");
  const rowsA = await rows(A.p);
  const docA = await stored(A.p);
  const fileA = await download(A.p, "[data-backup-now]", "a.json");
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(fileA, "utf8")), docA, "the file is this browser's progress document");
  assert.strictEqual(await A.p.isVisible("[data-backup-note]"), false, "the reminder goes after the download");
  assert.ok(Number(await A.p.evaluate((k) => localStorage.getItem(k), AT)) > 0, "the time of the copy is kept");
  await openProgress(A.p);
  assert.strictEqual(await A.p.isVisible("[data-backup-note]"), false, "and stays gone after a reload");
  assert.strictEqual(await A.p.isVisible("[data-backup-guide]"), true, "the guide is on the page");
  ok("device A: reminder without a copy, download from the reminder, reminder gone");

  // ---- device B: empty, imports the file
  const B = await device();
  await B.p.goto(`${BASE}/pages/progress.html`, { waitUntil: "networkidle" });
  assert.strictEqual(await B.p.isVisible("[data-backup-note]"), false, "no reminder without progress");
  await B.p.setInputFiles("[data-import]", fileA);
  await B.p.waitForFunction(([m, s]) => { const c = document.querySelector(`[data-row="${m}"] [data-cell="status"]`); return c && c.textContent.trim() === s; }, [MOD, statusA]);
  assert.deepStrictEqual(B.p.dialogs, [], "nothing to lose: no question");
  assert.deepStrictEqual(await rows(B.p), rowsA, "every lesson row is the same as on device A");
  const docB = await stored(B.p);
  const expected = await B.p.evaluate((d) => (window.UAVAccount && window.UAVAccount.merge ? window.UAVAccount.merge(d, {}) : d), docA);
  assert.deepStrictEqual(docB, expected, "the imported document is device A's, cleaned like the account sync");
  assert.deepStrictEqual(Object.keys(docB.evidence).sort(), Object.keys(DOC.evidence).concat([LAB(3)]).sort(), "records and the grader mark came along");
  const fileB = await download(B.p, "[data-export]", "b.json");
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(fileB, "utf8")), docB, "a second export is the same document");
  ok("device B: import gives the same statuses and document, and exports it back unchanged");

  // ---- importing over existing progress: asked first; cancel keeps it, accept replaces with the same data
  const other = path.join(dir, "other.json");
  fs.writeFileSync(other, JSON.stringify({ done: [], checks: ["f-power:lab:0"], quiz: {}, tasks: {}, labs: [] }));
  B.p.answer = "dismiss";
  await B.p.setInputFiles("[data-import]", other);
  await dialogsReach(B.p, 1);
  assert.match(B.p.dialogs[0], /^confirm: .*Заменить прогресс/);
  assert.deepStrictEqual(await stored(B.p), docB, "cancel keeps the progress");
  B.p.answer = "accept";
  await B.p.setInputFiles("[data-import]", fileB);
  await dialogsReach(B.p, 2);
  assert.deepStrictEqual(await stored(B.p), docB, "importing its own copy changes nothing");
  ok("import over existing progress asks first; cancel keeps it");

  // ---- a broken file: a message, nothing changed
  const broken = path.join(dir, "broken.json");
  fs.writeFileSync(broken, "{ this is not json");
  await B.p.setInputFiles("[data-import]", broken);
  await dialogsReach(B.p, 3);
  assert.match(B.p.dialogs[2], /^alert: Не удалось прочитать файл прогресса/);
  fs.writeFileSync(broken, "[1, 2, 3]");
  await B.p.setInputFiles("[data-import]", broken);
  await dialogsReach(B.p, 4);
  assert.match(B.p.dialogs[3], /^alert: Не удалось прочитать файл прогресса/);
  assert.deepStrictEqual(await stored(B.p), docB, "a broken file changes nothing");
  ok("a broken or wrong-shaped file is refused and changes nothing");

  // ---- an old copy: the reminder is back with its date; "remind me later" hides it
  await B.p.evaluate((k) => localStorage.setItem(k, String(Date.now() - 31 * 864e5)), AT);
  await openProgress(B.p);
  assert.strictEqual(await B.p.isVisible("[data-backup-note]"), true, "a copy older than 30 days");
  assert.match(await B.p.textContent("[data-backup-text]"), /Последняя копия прогресса в файле: /);
  await B.p.click("[data-backup-later]");
  assert.strictEqual(await B.p.isVisible("[data-backup-note]"), false);
  await openProgress(B.p);
  assert.strictEqual(await B.p.isVisible("[data-backup-note]"), false, "remind me later holds after a reload");
  ok("an old copy brings the reminder back; remind me later hides it");

  await A.ctx.close(); await B.ctx.close();
  await browser.close();
  assert.deepStrictEqual(errors, [], "no page errors: " + errors.join(" | "));
  console.log(`1..${n}`);
})().catch((e) => { console.error("not ok -", e.message); process.exit(1); });

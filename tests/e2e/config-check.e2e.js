// End-to-end check of pages/config-check.html (assets/config-check.js, plan slots 47–48): a real INAV SITL diff and a
// real ArduCopter SITL dump pasted into the page, Russian and English, at 400 px.
// Run: python3 -m http.server 8765 (repo root) & node tests/e2e/config-check.e2e.js [http://localhost:8765]
const { chromium } = require("playwright");
const assert = require("assert");
const fs = require("fs");
const path = require("path");

const BASE = process.argv[2] || "http://localhost:8765";
const fx = (f) => fs.readFileSync(path.join(__dirname, "..", "fixtures", "config", f), "utf8");

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  let n = 0; const ok = (name) => console.log(`ok ${++n} - ${name}`);
  const p = await browser.newPage({ locale: "ru-RU", viewport: { width: 400, height: 900 } });
  p.on("pageerror", (e) => errors.push(e.message));

  await p.goto(`${BASE}/pages/config-check.html`, { waitUntil: "networkidle" });
  await p.fill("[data-cc-input]", fx("inav-9.1-sitl-defaults.txt"));
  await p.click("[data-cc-run]");
  assert.match(await p.textContent("[data-cc-summary]"), /^INAV diff: ошибок 1, предупреждений 7\.$/);
  assert.ok((await p.$$eval('.cc-item[data-level="error"]', (l) => l.map((x) => x.textContent))).some((t) => /Нет режима ARM/.test(t)));
  assert.ok(await p.$('.cc-item a[href="../m/inav-setup-scratch.html"]'), "a finding links its lesson");
  assert.ok((await p.evaluate(() => document.documentElement.scrollWidth)) <= 400, "no side scroll at 400 px");
  ok("Russian page: real INAV 9.1 SITL defaults — 1 error, 7 warnings (no mixer, no modes), lesson links, no side scroll");

  await p.goto(`${BASE}/en/pages/config-check.html`, { waitUntil: "networkidle" });
  await p.fill("[data-cc-input]", fx("ardu-copter-sitl-defaults.param"));
  await p.click("[data-cc-run]");
  assert.match(await p.textContent("[data-cc-summary]"), /^ArduPilot \.param: errors 0, warnings 1\.$/);
  assert.ok((await p.$$eval(".cc-item", (l) => l.map((x) => x.textContent))).some((t) => /Motors assigned to outputs: 4 of 4/.test(t)));
  ok("English page: real ArduCopter SITL dump — 0 errors, 1 warning, English messages");

  await p.fill("[data-cc-input]", "hello world");
  await p.click("[data-cc-run]");
  assert.match(await p.textContent("[data-cc-summary]"), /^Could not detect the format/);
  ok("unknown text: a plain message, no results");

  await browser.close();
  assert.deepStrictEqual(errors, [], "no page errors: " + errors.join(" | "));
  console.log(`1..${n}`);
})().catch((e) => { console.error("not ok -", e.message); process.exit(1); });

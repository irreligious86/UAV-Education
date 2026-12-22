// End-to-end check of the practice control test (pages/control.html, assets/control-page.js, docs/CONTROL-TESTS.md)
// with accounts off: the list of blocks, a full sitting of the foundation block answered correctly (pass, saved),
// a sitting with wrong answers (not passed, best result kept, attempts counted), the link from the course map,
// the English page, and no side scroll at 400 px.
// Run: python3 -m http.server 8765 (repo root) & node tests/e2e/control.e2e.js [http://localhost:8765]
const { chromium } = require("playwright");
const assert = require("assert");

const BASE = process.argv[2] || "http://localhost:8765";
const LOCAL = "uav-student:progress:v1";

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  let n = 0; const ok = (name) => console.log(`ok ${++n} - ${name}`);

  for (const width of [1280, 400]) {
    const ctx = await browser.newContext({ locale: "ru-RU", viewport: { width, height: 900 } });
    await ctx.addInitScript(() => { window.UAV_BACKEND = { enabled: false, url: "", anonKey: "" }; });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("dialog", (d) => d.accept());

    // the course map links every track to its control test
    await p.goto(`${BASE}/index.html`, { waitUntil: "networkidle" });
    assert.ok(await p.$('#track-foundation a[href="pages/control.html?block=foundation"]'), "link from the foundation track");

    // list of blocks
    await p.goto(`${BASE}/pages/control.html`, { waitUntil: "networkidle" });
    await p.waitForSelector("[data-ct-list] li");
    assert.strictEqual(await p.$$eval("[data-ct-list] li", (l) => l.length), 13);
    ok(`${width}px: course map links the block test; the list has 13 blocks`);

    // a correct sitting: answers looked up in the public bank of each question's module
    const sit = async (correct) => {
      await p.goto(`${BASE}/pages/control.html?block=foundation`, { waitUntil: "networkidle" });
      await p.waitForFunction(() => /вопросов из модулей блока/.test(document.querySelector("[data-ct-intro]").textContent));
      await p.click("[data-ct-start]");
      await p.waitForSelector("[data-ct-q]");
      const qs = await p.$$eval("[data-ct-q]", (fs) => fs.length);
      assert.strictEqual(qs, 20);
      await p.evaluate(async (correct) => {
        const cur = await (await fetch("../api/v1/curriculum.json")).json();
        const mods = cur.groups.find((g) => g.id === "foundation").modules.map((m) => m.id);
        const all = [];
        for (const id of mods) { try { (await (await fetch(`../quiz/${id}.json`)).json()).questions.forEach((q) => all.push(q)); } catch (e) {} }
        document.querySelectorAll("[data-ct-q]").forEach((fs) => {
          const text = fs.querySelector(".uav-quiz__q").textContent;
          const q = all.find((x) => x.q === text);
          const want = correct ? q.options[q.answer] : q.options[(q.answer + 1) % q.options.length];
          const label = [...fs.querySelectorAll("label")].find((l) => l.textContent === want);
          label.querySelector("input").click();
        });
      }, correct);
      const kinds = await p.$$eval("[data-ct-q] .uav-quiz__kind", (k) => k.length);
      await p.click("[data-ct-submit]");
      await p.waitForSelector('[data-ct="result"]:not([hidden])');
      return { kinds, score: await p.textContent("[data-ct-score]") };
    };
    const good = await sit(true);
    assert.match(good.score, /^Сдан: 20 из 20/);
    assert.strictEqual(await p.$$eval("[data-ct-review] li", (l) => l.length), 20);
    assert.ok(good.kinds >= 1, "the foundation block has application items since slot 45");
    const sw = await p.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(sw <= width, `no side scroll: ${sw}`);
    ok(`${width}px: a correct sitting passes (20/20), review lists 20 questions, ${good.kinds} find-the-error items`);

    const bad = await sit(false);
    assert.match(bad.score, /^Не сдан: 0 из 20/);
    const blocks = await p.evaluate((k) => JSON.parse(localStorage.getItem(k)).blocks, LOCAL);
    assert.deepStrictEqual([blocks.foundation.correct, blocks.foundation.total, blocks.foundation.attempts], [20, 20, 2]);
    await p.goto(`${BASE}/pages/control.html`, { waitUntil: "networkidle" });
    await p.waitForSelector("[data-ct-list] li");
    assert.match(await p.textContent("[data-ct-list] li:first-child .gc-tag"), /100% \(20\/20\) · попыток: 2/);
    ok(`${width}px: a failed sitting keeps the best result and counts attempts`);
    await ctx.close();
  }

  // English tree
  {
    const ctx = await browser.newContext({ locale: "ru-RU" });
    await ctx.addInitScript(() => { window.UAV_BACKEND = { enabled: false, url: "", anonKey: "" }; });
    const p = await ctx.newPage(); p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(`${BASE}/en/pages/control.html?block=math`, { waitUntil: "networkidle" });
    await p.waitForFunction(() => /questions from the block/.test(document.querySelector("[data-ct-intro]").textContent));
    await p.click("[data-ct-start]");
    await p.waitForSelector("[data-ct-q]");
    assert.strictEqual(await p.$$eval("[data-ct-q]", (f) => f.length), 6, "math: 3 modules × 2");
    assert.match(await p.textContent("[data-ct-q] legend"), /^Question 1 of 6/);
    ok("English page: math block draws 6 questions with English labels");
    await ctx.close();
  }

  await browser.close();
  assert.deepStrictEqual(errors, [], "no page errors: " + errors.join(" | "));
  console.log(`1..${n}`);
})().catch((e) => { console.error("not ok -", e.message); process.exit(1); });

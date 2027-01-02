// Responsive guard: opens one page of every type on phone, tablet and desktop sizes in two colour
// themes and fails on horizontal scroll, a header that overlaps itself, or script errors.
// Runs against tests/e2e/fake-supabase.js (no network to the real backend).
// Run: python3 -m http.server 8765 (repo root) & node tests/e2e/responsive.e2e.js [http://localhost:8765]
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const BASE = process.argv[2] || "http://localhost:8765";
const FAKE = fs.readFileSync(path.join(__dirname, "fake-supabase.js"), "utf8");

const PAGES = [
  "index.html",
  "m/f-power.html",          // lesson with formulas, quiz and tasks
  "m/bf-failsafe.html",      // lesson with tables and code
  "path/betaflight.html",
  "ref/betaflight.html",
  "cap/cap-first-quad.html",
  "projects/index.html",
  "curriculum/curriculum.html",
  "pages/account.html",
  "pages/glossary.html",
  "pages/formulas.html",
  "pages/compare.html",
  "pages/progress.html",
  "pages/search.html",
  "pages/exam.html",
  "pages/checklists.html",
  "en/index.html",
  "en/m/f-power.html",
];
const SIZES = [
  { name: "phone", width: 360, height: 780 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1280, height: 800 },
];
const THEMES = ["dark", "daylight", "carbon", "atmosphere", "telemetry", "perigee", "light-grey", "grey"];   // from carbon on, themes that change the shape of every block, not only the colours
// the curriculum overview is a stand-alone page for staff with its own stylesheet, no site themes
const NO_THEMES = new Set(["curriculum/curriculum.html"]);

(async () => {
  const browser = await chromium.launch();
  const problems = [];
  let n = 0;
  for (const theme of THEMES) {
    for (const size of SIZES) {
      const ctx = await browser.newContext({ locale: "ru-RU", viewport: { width: size.width, height: size.height } });
      await ctx.addInitScript(FAKE);
      await ctx.addInitScript((t) => {
        try { localStorage.setItem("uav-student:settings", JSON.stringify({ theme: t })); } catch (e) { /* storage off */ }
      }, theme);
      const page = await ctx.newPage();
      let errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
      for (const p of PAGES) {
        errors = [];
        const where = `${p} @ ${size.name} ${size.width}px, theme ${theme}`;
        await page.goto(`${BASE}/${p}`, { waitUntil: "networkidle" });
        const r = await page.evaluate(() => {
          const sw = document.documentElement.scrollWidth;
          const wide = [];
          for (const el of document.querySelectorAll("body *")) {
            const b = el.getBoundingClientRect();
            if (b.width && b.right > innerWidth + 1 && getComputedStyle(el).position !== "fixed") {
              // allowed when an ancestor scrolls horizontally on purpose (tables, code)
              let a = el.parentElement, scrolls = false;
              while (a && a !== document.body) {
                const ox = getComputedStyle(a).overflowX;
                if (ox === "auto" || ox === "scroll" || ox === "hidden" || ox === "clip") { scrolls = true; break; }
                a = a.parentElement;
              }
              if (!scrolls) wide.push((el.tagName + "." + el.className).slice(0, 60));
            }
          }
          // header controls must not overlap each other
          const hdr = [...document.querySelectorAll(".site-header .site-brand, .site-header .site-lang, .site-header .site-settings > summary, .site-header .gc-nav a")]
            .filter((e) => e.offsetParent).map((e) => ({ e: (e.textContent || "").trim().slice(0, 20), b: e.getBoundingClientRect() }));
          const overlaps = [];
          for (let i = 0; i < hdr.length; i++) for (let j = i + 1; j < hdr.length; j++) {
            const a = hdr[i].b, b = hdr[j].b;
            const x = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (x > 2 && y > 2) overlaps.push(hdr[i].e + " / " + hdr[j].e);
          }
          return { sw, wide: wide.slice(0, 3), overlaps: overlaps.slice(0, 3), theme: document.documentElement.getAttribute("data-theme") };
        });
        if (r.sw > size.width) problems.push(`${where}: page scrolls sideways (scrollWidth ${r.sw}); wide: ${r.wide.join(", ")}`);
        if (r.overlaps.length) problems.push(`${where}: header items overlap: ${r.overlaps.join("; ")}`);
        if (theme !== "dark" && !NO_THEMES.has(p) && r.theme !== theme) problems.push(`${where}: theme not applied (data-theme=${r.theme})`);
        if (errors.length) problems.push(`${where}: script errors: ${errors.slice(0, 2).join(" | ")}`);
      }
      await ctx.close();
      console.log(`ok ${++n} - ${PAGES.length} pages at ${size.name} ${size.width}px, theme ${theme}`);
    }
  }
  // the lesson contents rail stays left of the text on any wide screen (it slid under the title on 1900px, Alex 22 Dec)
  for (const theme of ["dark", "soft-dark"]) {
    for (const width of [1280, 1920, 2560]) {
      const ctx = await browser.newContext({ locale: "ru-RU", viewport: { width, height: 900 } });
      await ctx.addInitScript(FAKE);
      await ctx.addInitScript((t) => { localStorage.setItem("uav-student:settings", JSON.stringify({ theme: t })); }, theme);
      const page = await ctx.newPage();
      await page.goto(`${BASE}/m/f-power.html`, { waitUntil: "networkidle" });
      const r = await page.evaluate(() => {
        const toc = document.querySelector(".lesson-toc").getBoundingClientRect();
        const title = document.querySelector(".module-title").getBoundingClientRect();
        const article = document.querySelector("article.module").getBoundingClientRect();
        const bar = document.querySelector(".lesson-bar").getBoundingClientRect();
        return { tocRight: toc.right, textLeft: title.left, gap: article.top - bar.bottom };
      });
      const where = `m/f-power.html @ ${width}px, theme ${theme}`;
      if (r.tocRight > r.textLeft - 8) problems.push(`${where}: contents rail (right ${r.tocRight}) runs into the text (left ${r.textLeft})`);
      if (r.gap > 48) problems.push(`${where}: ${r.gap}px between the lesson bar and the lesson`);
      // back to the top (Alex, 22 Dec): hidden at the top, shown a screen down, takes the page back
      if (await page.isVisible(".to-top")) problems.push(`${where}: the back-to-top button shows at the top`);
      await page.evaluate(() => window.scrollTo(0, innerHeight * 2));
      await page.waitForSelector(".to-top", { state: "visible", timeout: 3000 }).catch(() => problems.push(`${where}: no back-to-top button a screen down`));
      if (await page.isVisible(".to-top")) {
        await page.click(".to-top");
        await page.waitForFunction(() => window.scrollY === 0, null, { timeout: 5000 }).catch(() => problems.push(`${where}: back-to-top did not reach the top`));
      }
      await ctx.close();
      console.log(`ok ${++n} - lesson contents rail beside the text at ${width}px, theme ${theme}`);
    }
  }
  // code blocks (Alex, 22 Dec): a long one starts folded under its caption, the copy button copies it whole
  {
    const ctx = await browser.newContext({ locale: "ru-RU", viewport: { width: 1280, height: 900 } });
    await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: BASE });
    await ctx.addInitScript(FAKE);
    const page = await ctx.newPage();
    await page.goto(`${BASE}/m/ctl-allocation.html`, { waitUntil: "networkidle" });
    const where = "m/ctl-allocation.html code blocks";
    const r = await page.evaluate(() => {
      const f = document.querySelector(".code-block__fold");
      return { folded: f && !f.open, head: f && f.querySelector(".code-block__head").textContent, code: f && f.querySelector("pre code").textContent };
    });
    if (!r.folded) problems.push(`${where}: a long block is not folded by default`);
    if (!/alloc\.py · Python · строк: \d+/.test(r.head || "")) problems.push(`${where}: caption "${r.head}"`);
    await page.click(".code-block__fold + .code-block__copy");
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    if (clip !== r.code) problems.push(`${where}: the copy button copied ${clip.length} of ${(r.code || "").length} characters`);
    await page.click(".code-block__fold > summary");
    if (!(await page.isVisible(".code-block__fold pre"))) problems.push(`${where}: the block does not unfold`);
    await ctx.close();
    console.log(`ok ${++n} - a long code block starts folded under its caption and copies whole`);
  }
  // on a phone the button is small and sits above the tab bar and the soft lesson bar (Alex, 22 Dec)
  for (const theme of ["dark", "soft-dark"]) {
    const ctx = await browser.newContext({ locale: "ru-RU", viewport: { width: 360, height: 780 } });
    await ctx.addInitScript(FAKE);
    await ctx.addInitScript((t) => { localStorage.setItem("uav-student:settings", JSON.stringify({ theme: t })); }, theme);
    const page = await ctx.newPage();
    await page.goto(`${BASE}/m/f-power.html`, { waitUntil: "networkidle" });
    await page.evaluate(() => window.scrollTo(0, innerHeight));
    const where = `m/f-power.html @ phone 360px, theme ${theme}`;
    await page.waitForSelector(".to-top", { state: "visible", timeout: 3000 }).catch(() => problems.push(`${where}: no back-to-top button`));
    const r = await page.evaluate(() => {
      const b = document.querySelector(".to-top").getBoundingClientRect();
      const bars = [...document.querySelectorAll(".site-header .gc-nav, .lesson-bar")].map((e) => e.getBoundingClientRect())
        .filter((e) => e.height && e.top > innerHeight / 2);   // the bars at the bottom of the screen
      return { w: b.width, bottom: b.bottom, top: Math.min(...bars.map((e) => e.top), innerHeight) };
    });
    if (r.w < 40) problems.push(`${where}: back-to-top tap area ${r.w}px`);
    if (r.bottom > r.top + 1) problems.push(`${where}: back-to-top (bottom ${r.bottom}) covers a bottom bar (top ${r.top})`);
    await ctx.close();
    console.log(`ok ${++n} - back-to-top on a phone above the bottom bars, theme ${theme}`);
  }
  await browser.close();
  if (problems.length) {
    console.error(problems.join("\n"));
    assert.fail(`${problems.length} responsive problem(s)`);
  }
  console.log(`all ${PAGES.length * SIZES.length * THEMES.length} page views pass`);
})().catch((e) => { console.error(e.message); process.exit(1); });

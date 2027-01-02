// The Content-Security-Policy of the pages (csp_meta in scripts/build_site.py): only the site's own scripts run.
// Part 1: scripts planted in a page do not run. Part 2: nothing the course itself does is blocked.
// Run: python3 -m http.server 8765 (repo root) & node tests/e2e/csp.e2e.js [http://localhost:8765]
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert");

const BASE = process.argv[2] || "http://localhost:8765";
const FAKE = fs.readFileSync(path.join(__dirname, "fake-supabase.js"), "utf8");
let n = 0; const ok = (name) => console.log(`ok ${++n} - ${name}`);

(async () => {
  const EVIL = "https://evil.example/evil.js";
  const browser = await chromium.launch();

  // 1. what an attacker can plant: markup in the page itself, and elements added later
  const planted = `<script>window.RAN.push("inline script")</script><script src="${EVIL}"></script>` +
    `<img src="data:," onerror="window.RAN.push('event handler')"><a id="evil" href="javascript:void window.RAN.push('javascript link')">x</a>` +
    `<iframe srcdoc="<script>parent.RAN.push('srcdoc frame')</script>"></iframe></body>`;
  const victim = await browser.newContext({ locale: "ru-RU", serviceWorkers: "block" });
  await victim.addInitScript(() => { window.RAN = []; });
  await victim.route((u) => u.pathname.endsWith(".html"), async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, body: (await res.text()).replace("</body>", () => planted) });
  });
  await victim.route(EVIL, (route) => route.fulfill({ contentType: "text/javascript", body: "window.RAN.push('foreign script')" }));
  for (const rel of ["index.html", "en/m/f-power.html", "uk/pages/account.html", "pages/admin.html", "curriculum/curriculum.html", "curriculum/growth.html"]) {
    const p = await victim.newPage();
    await p.goto(`${BASE}/${rel}?lang=keep`, { waitUntil: "load" });
    await p.evaluate((src) => {
      const add = (o) => document.body.append(Object.assign(document.createElement("script"), o));
      add({ textContent: "window.RAN.push('added inline script')" }); add({ src });
      setTimeout("window.RAN.push('string timer')", 0);
      setTimeout(() => { new Function("window.RAN.push('new Function')")(); }, 0);
      setTimeout(() => { (0, eval)("window.RAN.push('eval')"); }, 0);
      document.getElementById("evil").click();
    }, EVIL);
    await p.waitForTimeout(500);
    assert.deepStrictEqual(await p.evaluate(() => window.RAN), [], `${rel}: planted code ran`);
    await p.close();
  }
  ok("planted scripts, handlers, javascript: links, frames and eval do not run on the home page, a lesson, the account, the admin and the developer pages");

  // 2. the course works and the browser has nothing to block
  const blocked = [], errors = [];
  const open = async (options, ...scripts) => {
    const ctx = await browser.newContext({ locale: "ru-RU", ...options });
    await ctx.exposeBinding("reportBlocked", (_, what) => blocked.push(what));
    await ctx.addInitScript(() => document.addEventListener("securitypolicyviolation", (e) => window.reportBlocked(`${location.pathname}: ${e.effectiveDirective} ${e.blockedURI}`)));
    for (const s of scripts) await ctx.addInitScript(s);
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(`${p.url()}: ${e.message}`));
    return p;
  };
  const visit = async (p, rel) => { await p.goto(`${BASE}/${rel}`, { waitUntil: "load" }); await p.waitForTimeout(200); };
  const PAGES = ["index.html", "m/f-power.html", "m/aero-stability.html", "pages/course-3d.html", "pages/search.html", "pages/account.html", "pages/admin.html",
    "pages/progress.html", "pages/exam.html", "pages/control.html", "pages/config-check.html", "pages/checklists.html", "ref/betaflight.html", "path/px4.html"];

  const guest = await open({ serviceWorkers: "block" }, FAKE, () => localStorage.setItem("uav-student:settings", '{"theme":"daylight"}'));
  for (const tree of ["", "en/", "uk/"]) {
    for (const rel of PAGES) {
      await visit(guest, `${tree}${rel}?lang=keep`);
      assert.deepStrictEqual(await guest.evaluate(() => [document.documentElement.dataset.theme, document.documentElement.dataset.auth]), ["daylight", "guest"], `${tree}${rel}: the scripts that run before first paint`);
    }
  }
  ok("a guest: every kind of page in three languages, the chosen theme is set before first paint");

  await visit(guest, "pages/course-3d.html?lang=keep");
  assert.ok(await guest.$eval(".c3d__canvas", (c) => c.width > 0 && c.getContext("2d").getImageData(0, 0, c.width, c.height).data.some((x) => x)), "the 3D tree is drawn");
  await visit(guest, "pages/search.html?lang=keep");
  await guest.fill("#q", "failsafe");
  await guest.press("#q", "Enter");
  await guest.waitForSelector(".search-hit");
  assert.match(guest.url(), /lang=keep$/, "Enter in the search box does not reload the page");
  ok("the 3D course tree is drawn; search finds lessons and Enter does not reload the page");

  await visit(guest, "index.html?lang=keep#f-power");
  assert.match(guest.url(), /\/m\/f-power\.html$/);
  await guest.goto(`${BASE}/ua/m/f-power.html?x=1#top`).catch(() => {});
  await guest.waitForURL(/\/uk\/m\/f-power\.html\?x=1#top$/);
  ok("old links (index.html#lesson, /ua/) still lead to the lesson, with the query and the anchor");

  const student = await open({ serviceWorkers: "block" }, FAKE);
  await visit(student, "pages/account.html");
  await student.click('[data-tab="register"]');
  await student.fill('[data-form="register"] [name=username]', "student1");
  await student.fill('[data-form="register"] [name=email]', "student1@example.org");
  await student.fill('[data-form="register"] [name=password]', "goodpassword1");
  await student.click('[data-form="register"] gc-button[type=submit]');
  await student.waitForSelector('[data-acc="user"]', { state: "visible" });
  for (const rel of PAGES) await visit(student, rel);
  ok("signed in: every kind of page");

  // offline: the worker's copy of a page carries the same policy
  const offline = await open({}, () => { window.UAV_BACKEND = { enabled: false }; });
  await visit(offline, "m/f-power.html?lang=keep");
  await offline.evaluate(() => navigator.serviceWorker.ready);
  await offline.reload({ waitUntil: "load" });
  await offline.context().setOffline(true);
  await visit(offline, "m/f-power.html?lang=keep");
  assert.ok(await offline.$("meta[http-equiv=Content-Security-Policy]"));
  assert.strictEqual(await offline.evaluate(() => typeof window.UAVAccount), "object");
  ok("offline: a saved lesson opens with the same policy and its scripts run");

  assert.deepStrictEqual(blocked, []);
  assert.deepStrictEqual(errors, []);
  ok("the policy blocked nothing of the course's own");
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });

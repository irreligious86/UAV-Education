// End-to-end check of languages: the header switcher, the remembered choice, the account's language
// (applied after login on a "new device"), fallbacks of untranslated pages. Runs against tests/e2e/fake-supabase.js.
// Run: python3 -m http.server 8765 (repo root) & node tests/e2e/i18n.e2e.js [http://localhost:8765]
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const BASE = process.argv[2] || "http://localhost:8765";
const FAKE = fs.readFileSync(path.join(__dirname, "fake-supabase.js"), "utf8");
const LANGS = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "i18n", "languages.json"), "utf8")).languages;
const tree = (code) => { const l = LANGS.find((x) => x.code === code); return l.dir ? l.dir + "/" : ""; };

// a navigation started by the page's own script can be aborted and replaced by the next one
// (language redirect); Playwright then throws ERR_ABORTED although the page ends where expected
async function waitURL(page, want, opts) {
  const ok = () => { const u = new URL(page.url()); return typeof want === "function" ? want(u) : want.test(page.url()); };
  for (let i = 0; i < 4; i++) {
    try { await page.waitForURL(want, opts); return; } catch (e) {
      if (!/ERR_ABORTED|frame was detached/.test(e.message)) throw e;
      await page.waitForTimeout(250);
      if (ok()) { await page.waitForLoadState("load").catch(() => {}); return; }
    }
  }
  await page.waitForURL(want, opts);
}

(async () => {
  const browser = await chromium.launch();
  // the language dropdown a reader can reach: the header one, or on a phone the one in the gear panel
  const langSel = async (p) => {
    if (await p.isVisible(".site-lang [data-lang-select]")) return ".site-lang [data-lang-select]";
    if (!(await p.isVisible("details.site-settings [data-lang-select]"))) await p.click("details.site-settings > summary");
    return "details.site-settings [data-lang-select]";
  };
  const errors = [];
  let n = 0; const ok = (name) => console.log(`ok ${++n} - ${name}`);
  const watch = (p) => { p.on("pageerror", (e) => errors.push(e.message)); p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); }); };

  // 1. a guest: every language tree builds; switching keeps the same page and is remembered
  const guest = await browser.newContext({ locale: "ru-RU", viewport: { width: 390, height: 860 } });
  const g = await guest.newPage(); watch(g);
  for (const l of LANGS) {
    await g.goto(`${BASE}/${tree(l.code)}m/f-power.html?lang=keep`, { waitUntil: "networkidle" });
    assert.strictEqual(await g.getAttribute("html", "lang"), l.htmlLang);
    assert.strictEqual(await g.$eval("[data-lang-select]", (s) => s.value), l.code);
    // phones: the language lives in the gear panel (the header has one row and a tab bar); wider screens: in the header
    assert.ok(!(await g.isVisible(".site-lang [data-lang-select]")), "the header copy is hidden on a phone");
    assert.ok(await g.$("details.site-settings [data-lang-select]"), "the gear panel has the language on a phone");
    const sw = await g.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(sw <= 390, `${l.code}: scrollWidth ${sw}`);
  }
  ok("every language tree renders the module page, the language dropdown shows its language (in the gear panel on a phone), no horizontal scroll at 390 px");

  await g.goto(`${BASE}/m/f-power.html`, { waitUntil: "networkidle" });
  const target = LANGS[1].code;
  await Promise.all([waitURL(g, new RegExp(`/${tree(target)}m/f-power\\.html$`)), g.selectOption(await langSel(g), target, { noWaitAfter: true })]);
  await g.goto(`${BASE}/index.html`);
  await waitURL(g, new RegExp(`/${tree(target)}index\\.html$`));
  await g.goto(`${BASE}/pages/glossary.html#top`);
  await waitURL(g, new RegExp(`/${tree(target)}pages/glossary\\.html#top$`));
  ok(`a chosen language (${target}) sticks: later links to the source tree open in ${target}`);

  await Promise.all([waitURL(g, (u) => !u.pathname.includes(`/${LANGS[1].dir}/`), { waitUntil: "commit" }), g.selectOption(await langSel(g), LANGS[0].code, { noWaitAfter: true })]);
  assert.ok(!g.url().includes(`/${LANGS[1].dir}/`), g.url());
  ok("switching back to the source language works and is remembered");

  // tabs that are already open follow a theme and a language chosen in another one; a quiz in progress and a ticked pre-flight list stay
  const openTab = async (rel) => { const t = await guest.newPage(); watch(t); await t.goto(`${BASE}/${rel}`, { waitUntil: "networkidle" }); return t; };
  const idle = await openTab("m/f-power.html"), quiz = await openTab("m/f-power.html"), list = await openTab("pages/checklists.html");
  await list.locator("main input[type=checkbox]").first().check();
  await quiz.locator("uav-quiz gc-button").first().click();
  await quiz.waitForSelector(".uav-quiz__q");
  if (!(await g.isVisible('[data-setting="theme"]'))) await g.click(".site-settings > summary");
  await g.selectOption('[data-setting="theme"]', "pcb");
  for (const t of [idle, quiz, list]) {
    await t.waitForFunction(() => document.documentElement.getAttribute("data-theme") === "pcb", null, { timeout: 5000 });
    assert.strictEqual(await t.$eval('[data-setting="theme"]', (s) => s.value), "pcb");
  }
  await Promise.all([waitURL(g, new RegExp(`/${tree(target)}pages/glossary\\.html`)), g.selectOption(await langSel(g), target, { noWaitAfter: true })]);
  await waitURL(idle, new RegExp(`/${tree(target)}m/f-power\\.html$`), { timeout: 5000 });
  assert.ok(await quiz.isVisible(".uav-quiz__q"), "a quiz in progress is not thrown away");
  assert.ok(await list.locator("main input[type=checkbox]").first().isChecked(), "ticks that are not saved are not thrown away");
  for (const t of [quiz, list]) assert.ok(!t.url().includes(`/${tree(target)}`), t.url());
  // Back to a page the browser kept as it was: no storage event reached it (Playwright turns that cache off, so the event is made here)
  await idle.evaluate((c) => { localStorage.setItem("uav-lang", c); window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })); }, LANGS[0].code);
  await waitURL(idle, (u) => u.pathname.endsWith("/m/f-power.html") && !u.pathname.includes(`/${tree(target)}`), { timeout: 5000 });
  await waitURL(g, (u) => u.pathname.endsWith("/pages/glossary.html") && !u.pathname.includes(`/${tree(target)}`), { timeout: 5000 });
  await idle.close(); await quiz.close(); await list.close();
  ok("open tabs follow the theme and the language chosen in another tab, a quiz in progress or an unsaved tick keeps its page");

  // 2. untranslated content says so and shows the original
  await g.goto(`${BASE}/${tree(target)}m/f-power.html?lang=keep`, { waitUntil: "networkidle" });
  const untranslated = await g.$("[data-untranslated]");
  // a translation counts if the language or one of its fallbacks (a dialect's standard language) has the file
  const chain = []; for (let c = target; c && c !== LANGS[0].code; c = (LANGS.find((x) => x.code === c) || {}).fallback) chain.push(c);
  const translated = chain.some((c) => fs.existsSync(path.join(__dirname, "..", "..", "i18n", c, "content", "foundation", "f-power.md")));
  assert.ok(translated ? !untranslated : !!untranslated, "untranslated notice must match the presence of a translation");
  ok("an untranslated module shows a notice and the original text; a translated one does not");

  // 3. the account's language follows the user to a new device
  const dev1 = await browser.newContext({ locale: "ru-RU" }); await dev1.addInitScript(FAKE);
  const a = await dev1.newPage(); watch(a); a.on("dialog", (d) => d.accept());
  await a.goto(`${BASE}/index.html`, { waitUntil: "networkidle" });
  await a.evaluate(() => window.__fakeSeed([{ id: "u-ola", email: "ola@example.org", username: "ola", password: "studentpass1", role: "student", created_at: "2026-11-01T00:00:00Z" }]));
  await a.goto(`${BASE}/pages/account.html`, { waitUntil: "networkidle" });
  await a.fill('[data-form="login"] [name=email]', "ola@example.org");
  await a.fill('[data-form="login"] [name=password]', "studentpass1");
  await a.click('[data-form="login"] gc-button[type=submit]');
  await a.waitForSelector('[data-acc="user"]:not([hidden])');
  // the first login stores the language in use (the source one); now pick another in the header dropdown (the only language control)
  await a.waitForFunction(() => JSON.parse(localStorage.getItem("fake-supabase-db")).users[0].lang === "ru");
  await Promise.all([waitURL(a, new RegExp(`/${tree(target)}pages/account\\.html`)), a.selectOption(await langSel(a), target)]);
  const stored = await a.evaluate(() => JSON.parse(localStorage.getItem("fake-supabase-db")).users[0].lang);
  assert.strictEqual(stored, target);
  ok("signed in, the header dropdown saves the language in the profile and moves the page to it");

  // the colour theme chosen in the gear panel goes to the account too
  await a.click(".site-settings > summary");
  assert.strictEqual(await a.inputValue('[data-setting="theme"]'), "carbon", "an account with no saved theme: the picker names the default one");
  await a.selectOption('[data-setting="theme"]', "daylight");
  await a.waitForFunction(() => { const d = JSON.parse(localStorage.getItem("fake-supabase-db")); return JSON.stringify(d).includes("daylight"); }, null, { timeout: 10000 });

  // "another device": a fresh browser without a stored choice, same backend data
  const db = await a.evaluate(() => localStorage.getItem("fake-supabase-db"));
  const dev2 = await browser.newContext({ locale: "ru-RU" }); await dev2.addInitScript(FAKE);
  await dev2.addInitScript((d) => { if (!localStorage.getItem("fake-supabase-db")) localStorage.setItem("fake-supabase-db", d); }, db);
  const b = await dev2.newPage(); watch(b);
  await b.goto(`${BASE}/pages/account.html`, { waitUntil: "networkidle" });
  assert.ok(!b.url().includes(`/${LANGS[1].dir}/`), "a guest on a new device starts in the source language");
  await b.fill('[data-form="login"] [name=email]', "ola@example.org");
  await b.fill('[data-form="login"] [name=password]', "studentpass1");
  await Promise.all([waitURL(b, new RegExp(`/${tree(target)}pages/account\\.html`)), b.click('[data-form="login"] gc-button[type=submit]')]);
  await b.goto(`${BASE}/m/f-power.html`);
  await waitURL(b, new RegExp(`/${tree(target)}m/f-power\\.html`));
  assert.strictEqual(await b.getAttribute("html", "data-theme"), "daylight", "the account's colour theme follows to the new device");
  ok("on a new device the account's language and colour theme are applied right after login and stick");
  // carbon is what a page shows with nothing stored, so going back to it has to be saved as a choice, not dropped
  await b.click(".site-settings > summary");
  await b.selectOption('[data-setting="theme"]', "carbon");
  await b.waitForFunction(() => { const d = localStorage.getItem("fake-supabase-db"); return d.includes('"theme":"carbon"') && !d.includes("daylight"); }, null, { timeout: 10000 });
  await b.reload();
  assert.strictEqual(await b.getAttribute("html", "data-theme"), "carbon");
  ok("the default theme, chosen over another one, is saved in the account too");

  // migration 0018 puts carbon once into every account that had a theme. This device still holds the old theme, even
  // as a choice that never reached the server: the newer row of the account wins, and a choice made later stays
  await b.click(".site-settings > summary");
  await b.selectOption('[data-setting="theme"]', "cryo");
  await b.waitForFunction(() => localStorage.getItem("fake-supabase-db").includes('"theme":"cryo"'), null, { timeout: 10000 });
  await b.evaluate(() => {
    const d = JSON.parse(localStorage.getItem("fake-supabase-db")), row = d.tables.user_settings[0], m = JSON.parse(localStorage.getItem("uav-student:userdata-sync"));
    Object.assign(m.settings, { dirty: true, at: Date.now() - 60000 });
    localStorage.setItem("uav-student:userdata-sync", JSON.stringify(m));
    row.data.theme = "carbon"; row.updated_at = new Date(Date.now() + 1000).toISOString();
    localStorage.setItem("fake-supabase-db", JSON.stringify(d));
  });
  await b.reload();
  await b.waitForFunction(() => document.documentElement.getAttribute("data-theme") === "carbon", null, { timeout: 10000 });
  assert.ok(await b.evaluate(() => localStorage.getItem("fake-supabase-db").includes('"theme":"carbon"')), "the old theme is not pushed over the switch");
  await b.click(".site-settings > summary");
  await b.selectOption('[data-setting="theme"]', "pcb");
  await b.waitForFunction(() => localStorage.getItem("fake-supabase-db").includes('"theme":"pcb"'), null, { timeout: 10000 });
  await b.reload({ waitUntil: "networkidle" });
  assert.strictEqual(await b.getAttribute("html", "data-theme"), "pcb");
  ok("the one-time switch of an account to carbon reaches a device with an old choice, and the next choice stays");

  // a language picked in the header before the profile has loaded must win, not bounce back (Alex, 2026-12-04):
  // the page arrives in the new language with the choice still unsaved in the profile
  const other = LANGS.find((l) => l.code !== target).code;
  await b.evaluate((c) => { localStorage.setItem("uav-lang", c); localStorage.setItem("uav-lang-pending", c + "|" + Date.now()); }, other);
  await b.goto(`${BASE}/${tree(other)}m/f-power.html`, { waitUntil: "networkidle" });
  await b.waitForFunction((c) => JSON.parse(localStorage.getItem("fake-supabase-db")).users[0].lang === c, other, { timeout: 10000 });
  await b.waitForTimeout(500);
  assert.strictEqual(await b.getAttribute("html", "data-lang"), other, "the page stays in the language just chosen");
  ok("a language chosen before the profile loads is saved to the account instead of being reverted");

  // the switch is instant: the page moves before the server answers, and a refused save never pulls it back
  // (Alex, 2026-12-05); the choice stays pending and is retried on the next page
  const third = LANGS.find((l) => l.code !== other).code;
  await b.evaluate(() => { window.__fakeLangFail = true; });
  await b.addInitScript(() => { window.__fakeLangFail = true; });
  await Promise.all([waitURL(b, (u) => u.pathname.includes(`/${tree(third)}m/f-power.html`) || (tree(third) === "" && !/\/(en|uk)\//.test(u.pathname))), b.selectOption(await langSel(b), third, { noWaitAfter: true })]);
  await b.waitForLoadState("networkidle");
  await b.waitForTimeout(800);
  assert.strictEqual(await b.getAttribute("html", "data-lang"), third, "the page moved at once and stayed");
  assert.ok(await b.evaluate(() => (localStorage.getItem("uav-lang-pending") || "").length > 0), "the unsaved choice stays pending");
  await b.goto(`${BASE}/${tree(third)}m/f-power.html`, { waitUntil: "networkidle" });
  await b.waitForTimeout(800);
  assert.strictEqual(await b.getAttribute("html", "data-lang"), third, "a later page does not bounce back while the save is pending");
  await b.addInitScript(() => { window.__fakeLangFail = false; });
  await b.goto(`${BASE}/${tree(third)}m/f-power.html`, { waitUntil: "networkidle" });
  await b.waitForFunction((c) => JSON.parse(localStorage.getItem("fake-supabase-db")).users[0].lang === c, third, { timeout: 10000 });
  await b.waitForFunction(() => !localStorage.getItem("uav-lang-pending"), null, { timeout: 5000 });
  ok("the language switch is instant; a refused save never reverts the page and is retried until the server holds it");

  // 4. no choice yet (a link opened in Facebook's own browser, Alex 22 Dec): the site root goes to the browser's
  // language, English for anything but Ukrainian or Russian; a language in the URL, ?lang=keep or a choice win
  for (const [locale, want] of [["en-US", "en"], ["de-DE", "en"], ["uk-UA", "uk"], ["ru-RU", "ru"]]) {
    const c = await browser.newContext({ locale });
    const q = await c.newPage(); watch(q);
    await q.goto(`${BASE}/m/f-power.html`);
    await waitURL(q, (u) => u.pathname.endsWith(`/${tree(want)}m/f-power.html`));
    await q.waitForLoadState("networkidle");
    assert.strictEqual(await q.getAttribute("html", "data-lang"), want, `${locale} opens in ${want}`);
    await c.close();
  }
  // inside the Facebook or Instagram app: the app's language, not the phone's; without one, English
  const IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
  for (const [ua, want] of [[IOS + " [FBAN/FBIOS;FBAV/450.0;FBLC/uk_UA;FBOP/5]", "uk"],
                            [IOS + " Instagram 300.0.0.0 (iPhone14,2; iOS 17_0; ru_RU; ru; scale=3.00; 1170x2532; 1)", "ru"],
                            ["Mozilla/5.0 (Linux; Android 14; wv) Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/450.0;]", "en"]]) {
    const c = await browser.newContext({ locale: "ru-RU", userAgent: ua });
    const q = await c.newPage(); watch(q);
    await q.goto(`${BASE}/m/f-power.html`);
    await waitURL(q, (u) => u.pathname.endsWith(`/${tree(want)}m/f-power.html`));
    await q.waitForLoadState("networkidle");
    assert.strictEqual(await q.getAttribute("html", "data-lang"), want, `${ua.slice(-40)} opens in ${want}`);
    await c.close();
  }
  {
    const c = await browser.newContext({ locale: "en-US" });
    const q = await c.newPage(); watch(q);
    await q.goto(`${BASE}/uk/m/f-power.html`, { waitUntil: "networkidle" });
    assert.strictEqual(await q.getAttribute("html", "data-lang"), "uk", "a page under /uk/ opens as sent");
    await q.goto(`${BASE}/m/f-power.html?lang=keep`, { waitUntil: "networkidle" });
    assert.strictEqual(await q.getAttribute("html", "data-lang"), "ru", "?lang=keep keeps the source page");
    await q.evaluate(() => localStorage.setItem("uav-lang", "ru"));
    await q.goto(`${BASE}/m/f-power.html`, { waitUntil: "networkidle" });
    assert.strictEqual(await q.getAttribute("html", "data-lang"), "ru", "a chosen language beats the browser's");
    const order = await q.$$eval(".site-lang [data-lang-select] option", (o) => o.map((x) => x.value));
    assert.deepStrictEqual(order, ["en", "uk", "ru"], "the language list reads EN, UK, RU");
    await c.close();
  }
  ok("without a choice the site root follows the browser (uk, ru, otherwise en); a URL language, ?lang=keep and a choice win; the list reads EN, UK, RU");

  assert.deepStrictEqual(errors, [], "console errors: " + errors.join(" | "));
  ok("no console errors");
  await browser.close();
  console.log(`1..${n}`);
})().catch((e) => { console.error("not ok -", e.message); process.exit(1); });

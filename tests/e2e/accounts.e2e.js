// End-to-end check of the account UI in Chromium against tests/e2e/fake-supabase.js.
// Run: python3 -m http.server 8765 (repo root) & node tests/e2e/accounts.e2e.js [http://localhost:8765]
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const BASE = process.argv[2] || "http://localhost:8765";
const FAKE = fs.readFileSync(path.join(__dirname, "fake-supabase.js"), "utf8");
const LOCAL = "uav-student:progress:v1";

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const watch = (p) => { p.on("pageerror", (e) => errors.push(e.message)); p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); }); };
  let n = 0; const ok = (name) => console.log(`ok ${++n} - ${name}`);

  // 1. flag off: nothing changes (the live config has accounts on, so switch them off for this block)
  {
    const ctx = await browser.newContext({ locale: "ru-RU" });
    await ctx.addInitScript(() => { window.UAV_BACKEND = { enabled: false, url: "", anonKey: "" }; });
    const p = await ctx.newPage(); watch(p);
    await p.goto(`${BASE}/pages/account.html`, { waitUntil: "networkidle" });
    assert.strictEqual(await p.isVisible("[data-acc-preview]"), true);           // preview of the account page
    assert.strictEqual(await p.textContent("#nav-account"), "Кабинет");           // the entry is shown, it leads to the preview
    assert.strictEqual(await p.evaluate(() => window.UAVAccount.enabled), false);
    await p.goto(`${BASE}/index.html`, { waitUntil: "networkidle" });
    assert.strictEqual(await p.evaluate(() => [...document.scripts].some((s) => /vendor\/supabase/.test(s.src))), false);
    // the preview path used to have the §15 bug too: requestSubmit() stopped on the empty field and said nothing
    await p.goto(`${BASE}/pages/account.html`, { waitUntil: "networkidle" });
    await p.click('[data-form="login"] gc-button[type=submit]');
    assert.match(await p.textContent("[data-acc-msg]"), /Укажи почту/);
    await p.fill('[data-form="login"] [name=email]', "someone@example.org");
    await p.fill('[data-form="login"] [name=password]', "whatever");
    await p.click('[data-form="login"] gc-button[type=submit]');
    assert.match(await p.textContent("[data-acc-msg]"), /Аккаунты ещё не подключены/);
    await ctx.close(); ok("flag off: account page shows the preview, supabase not loaded, the form still explains itself");
  }

  // 1b. sign-up closed (signupOpen: false while the server cannot send mail): no register tab, a note instead
  {
    const ctx = await browser.newContext({ locale: "ru-RU" });
    await ctx.addInitScript(FAKE);
    await ctx.addInitScript(() => { window.UAV_BACKEND.signupOpen = false; });
    const p = await ctx.newPage(); watch(p);
    await p.goto(`${BASE}/pages/account.html`, { waitUntil: "networkidle" });
    assert.strictEqual(await p.isVisible('[data-tab="register"]'), false);
    assert.strictEqual(await p.isVisible('[data-form="register"]'), false);
    assert.strictEqual(await p.isVisible("[data-signup-closed]"), true);
    assert.strictEqual(await p.isVisible('[data-form="login"]'), true);
    await ctx.close(); ok("sign-up closed: register tab hidden, note shown, login stays");
  }

  // 1c. the form says what is wrong itself (docs/MULTIUSER-PLAN.md §15): the phone keyboard capitalises the name,
  // and a case-sensitive pattern used to stop the form with no message anyone could read on a phone.
  {
    const ctx = await browser.newContext({ locale: "ru-RU", viewport: { width: 390, height: 860 } });
    await ctx.addInitScript(FAKE);
    const p = await ctx.newPage(); watch(p);
    await p.goto(`${BASE}/pages/account.html`, { waitUntil: "networkidle" });
    await p.click('[data-tab="register"]');
    const f = '[data-form="register"]';
    await p.fill(`${f} [name=username]`, "Jarikon1234");
    assert.strictEqual(await p.inputValue(`${f} [name=username]`), "Jarikon1234", "0016: the case is the user's");
    assert.strictEqual(await p.getAttribute(`${f} [name=email]`, "autocapitalize"), "none");
    await p.fill(`${f} [name=email]`, "jarik@example.org");
    await p.fill(`${f} [name=password]`, "short");
    await p.click(`${f} gc-button[type=submit]`);
    assert.match(await p.textContent("[data-acc-msg]"), /Пароль короткий/, "a short password is named, not swallowed");
    assert.strictEqual(await p.getAttribute("[data-acc-msg]", "data-state"), "critical");
    assert.strictEqual(await p.isVisible('[data-acc="user"]'), false);
    // a character the name cannot hold: the message names the character to remove
    await p.evaluate((sel) => { const i = document.querySelector(sel); i.value = "jarik<1234>"; }, `${f} [name=username]`);
    await p.fill(`${f} [name=password]`, "goodpassword1");
    await p.click(`${f} gc-button[type=submit]`);
    assert.match(await p.textContent("[data-acc-msg]"), /нельзя использовать: < >/, "the forbidden characters are named");
    assert.strictEqual(await p.isVisible('[data-acc="user"]'), false);
    // a name with capitals, Cyrillic, a space and an apostrophe goes through as typed
    await p.fill(`${f} [name=username]`, "Мар'яна К");
    await p.click(`${f} gc-button[type=submit]`);
    await p.waitForSelector('[data-acc="user"]:not([hidden])');
    assert.strictEqual(await p.textContent("[data-acc-username]"), "Мар'яна К");
    await ctx.close(); ok("register: the page names a bad field itself; a name keeps its case, Cyrillic and inner punctuation");
  }

  const ctx = await browser.newContext({ locale: "ru-RU", viewport: { width: 390, height: 860 } });
  await ctx.addInitScript(FAKE);
  const p = await ctx.newPage(); watch(p);
  await p.goto(`${BASE}/index.html`, { waitUntil: "networkidle" });
  await p.evaluate(() => window.__fakeSeed([
    { id: "u-boss", email: "boss@example.org", username: "boss", password: "superpassword1", role: "superadmin", created_at: "2026-11-01T00:00:00Z" },
    { id: "u-adam", email: "adam@example.org", username: "adam", password: "adminpassword1", role: "admin", created_at: "2026-11-01T00:00:00Z" },
    { id: "u-bob", email: "bob@example.org", username: "bob", password: "studentpass1", role: "student", created_at: "2026-11-02T00:00:00Z" }
  ], { "u-bob": { done: ["f-physics"], quiz: { "f-physics": { correct: 8, total: 8, ts: 1 } }, checks: ["f-physics:lab:0", "f-physics:lab:1", "f-physics:lab:2", "f-physics:lab:3"], tasks: { "f-physics": { t1: true, t2: true } },
    // credit needs evidence per criterion, not ticks alone (docs/PROGRESS-STATUSES.md)
    evidence: { "f-physics:lab:0": { src: "record", t: "650 g, 4 x 1200 g", ts: 1 }, "f-physics:lab:1": { src: "record", t: "T/W 7.4 in the log book", ts: 1 },
                "f-physics:lab:2": { src: "record", t: "hover 14 %, 1/(T/W) 13.5 %", ts: 1 }, "f-physics:lab:3": { src: "record", t: "all four motors as in the diagram", ts: 1 } } } }));
  // anonymous study before registering
  await p.evaluate((k) => localStorage.setItem(k, JSON.stringify({ done: ["f-mechanics"], quiz: { "f-mechanics": { correct: 7, total: 8, ts: 2 } } })), LOCAL);
  assert.ok(await p.isVisible("#nav-account"));
  assert.strictEqual(await p.textContent("#nav-account"), "Кабинет");
  assert.strictEqual(await p.$('.site-header .gc-nav a[href$="progress.html"]'), null, "progress lives in the account area, not in the header");
  await p.goto(`${BASE}/pages/account.html`, { waitUntil: "networkidle" });
  assert.strictEqual(await p.isVisible('[data-acc="user"]'), false, "a guest sees only the sign-in, not progress, bookmarks or notes");
  await p.goto(`${BASE}/index.html`, { waitUntil: "networkidle" });
  assert.strictEqual(await p.getAttribute("html", "data-auth"), "guest");
  assert.strictEqual(await p.isVisible("[data-progress-of]"), false, "a guest sees no progress bars");
  await p.goto(`${BASE}/m/f-power.html`, { waitUntil: "networkidle" });
  assert.strictEqual(await p.isVisible(".nb-mark"), false, "guest on a lesson: no bookmark button");
  assert.strictEqual(await p.isVisible(".module-done"), false, "guest on a lesson: no «mark as done»");
  assert.ok(await p.isVisible(".guest-note"), "guest on a lesson: a line says what an account gives");
  assert.ok(await p.isVisible("uav-quiz"), "the quiz stays usable");
  await p.goto(`${BASE}/pages/progress.html`, { waitUntil: "networkidle" });
  assert.strictEqual(await p.isVisible(".user-only"), false, "a guest's progress page only invites to sign in");
  assert.ok(await p.isVisible(".site-main .guest-only"));
  await p.goto(`${BASE}/index.html`, { waitUntil: "networkidle" });
  ok("flag on: one header entry «Кабинет»; a guest sees no progress, the account page shows only the sign-in");

  // 2. registration merges anonymous progress into the account
  await p.goto(`${BASE}/pages/account.html`, { waitUntil: "networkidle" });
  await p.click('[data-tab="register"]');
  const reg = '[data-form="register"]';
  await p.fill(`${reg} [name=email]`, "alice@example.org");
  await p.fill(`${reg} [name=username]`, "alice");
  await p.fill(`${reg} [name=password]`, "short");
  await p.press(`${reg} [name=password]`, "Enter");
  assert.strictEqual(await p.isVisible('[data-acc="user"]'), false, "short password must not register");
  await p.fill(`${reg} [name=password]`, "alicepassword1");
  await p.click(`${reg} gc-button[type=submit]`);
  await p.waitForSelector('[data-acc="user"]:not([hidden])');
  await p.waitForFunction(() => document.querySelector("[data-acc-sync]").textContent === "сохранено");
  assert.strictEqual(await p.textContent("[data-acc-username]"), "alice");
  assert.strictEqual(await p.textContent("#nav-account"), "Кабинет");
  assert.strictEqual(await p.getAttribute("#nav-account", "title"), "alice");
  assert.ok(await p.isVisible('[data-acc-exams]'), "signed in: exams tile in the account area");
  assert.strictEqual(await p.getAttribute("html", "data-auth"), "user");
  await p.goto(`${BASE}/m/f-power.html`, { waitUntil: "networkidle" });
  assert.ok(await p.isVisible(".nb-mark"), "signed in on a lesson: bookmark button is there");
  assert.strictEqual(await p.isVisible(".guest-note"), false);
  await p.goto(`${BASE}/pages/account.html`, { waitUntil: "networkidle" });
  await p.waitForSelector('[data-acc="user"]:not([hidden])');
  assert.ok(/^data:image\/svg\+xml/.test(await p.getAttribute("#nav-account img.nav-avatar", "src")));   // initials until a photo is set
  // profile picture: a real file goes through the canvas, lands in the profile and in the header
  if (!/account\.html/.test(p.url())) await p.goto(`${BASE}/pages/account.html`, { waitUntil: "networkidle" });
  await p.setInputFiles("[data-acc-avatar-file]", { name: "me.png", mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR42mP8z8DwnwEJMDGgASwCAKyIAgK0F0dnAAAAAElFTkSuQmCC", "base64") });
  await p.waitForFunction(() => /^data:image\/(webp|jpeg)/.test(document.querySelector("[data-acc-avatar]").src));
  await p.waitForFunction(() => /^data:image\/(webp|jpeg)/.test((document.querySelector("#nav-account img") || {}).src || ""));
  assert.strictEqual(await p.isVisible("[data-acc-avatar-remove]"), true);
  await p.click("[data-acc-avatar-remove]");
  await p.waitForFunction(() => /^data:image\/svg/.test(document.querySelector("[data-acc-avatar]").src));
  // ready-made pictures: six presets, one click saves it like a photo
  assert.strictEqual(await p.isVisible("[data-acc-avatar-presets]"), false, "the pictures show only while choosing");
  await p.click("[data-acc-avatar-choose]");
  assert.strictEqual(await p.locator("[data-acc-avatar-presets] button:visible").count(), 8);
  await p.click('[data-preset="p3"]');
  assert.strictEqual(await p.isVisible("[data-acc-avatar-presets]"), false, "the row folds after a choice");
  assert.strictEqual(await p.isVisible('[data-form="rename"]'), false, "the rename form is folded until asked for");
  await p.waitForFunction(() => /^data:image\/(webp|jpeg)/.test(document.querySelector("[data-acc-avatar]").src));
  assert.ok((await p.getAttribute("[data-acc-avatar]", "src")).length < 120000, "preset fits the profile limit");
  await p.click("[data-acc-avatar-remove]");
  await p.waitForFunction(() => /^data:image\/svg/.test(document.querySelector("[data-acc-avatar]").src));
  ok("profile picture: upload, shown in the header, removed back to initials");
  const server = await p.evaluate(() => { const db = JSON.parse(localStorage.getItem("fake-supabase-db")); const u = db.users.find((x) => x.username === "alice"); return db.progress[u.id].data; });
  assert.deepStrictEqual(server.done, ["f-mechanics"]);
  assert.strictEqual(server.quiz["f-mechanics"].correct, 7);
  ok("register: logged in, anonymous progress pushed to the account");

  // 3. later local writes are pushed (debounced)
  await p.evaluate(() => window.UAVProgress.setQuiz("f-power", { correct: 6, total: 8, ts: Date.now() }));
  await p.waitForFunction(() => { const db = JSON.parse(localStorage.getItem("fake-supabase-db")); const u = db.users.find((x) => x.username === "alice"); return !!db.progress[u.id].data.quiz["f-power"]; }, null, { timeout: 5000 });
  ok("progress writes reach the server");

  // 4. duplicate username and wrong password give readable errors
  await p.click("[data-acc-logout]");
  await p.waitForSelector('[data-acc="guest"]:not([hidden])');
  assert.strictEqual(await p.evaluate((k) => localStorage.getItem(k), LOCAL), null, "logout clears the local copy");
  await p.click('[data-tab="login"]');
  await p.fill('[data-form="login"] [name=email]', "alice@example.org");
  await p.fill('[data-form="login"] [name=password]', "wrongpassword");
  await p.click('[data-form="login"] gc-button[type=submit]');
  await p.waitForFunction(() => /Неверная почта или пароль/.test(document.querySelector("[data-acc-msg]").textContent));
  await p.click('[data-tab="register"]');
  await p.fill(`${reg} [name=email]`, "other@example.org");
  await p.fill(`${reg} [name=username]`, "alice");
  await p.fill(`${reg} [name=password]`, "otherpassword1");
  await p.click(`${reg} gc-button[type=submit]`);
  await p.waitForFunction(() => /занято/.test(document.querySelector("[data-acc-msg]").textContent));
  ok("logout clears local copy; wrong password and taken username explained");

  // 5. login on a "new device" restores progress from the server
  await p.click('[data-tab="login"]');
  await p.fill('[data-form="login"] [name=email]', "alice@example.org");
  await p.fill('[data-form="login"] [name=password]', "alicepassword1");
  await p.click('[data-form="login"] gc-button[type=submit]');
  await p.waitForSelector('[data-acc="user"]:not([hidden])');
  await p.waitForFunction((k) => { const d = JSON.parse(localStorage.getItem(k) || "{}"); return d.quiz && d.quiz["f-power"]; }, LOCAL);
  ok("login restores progress from the server");

  // 6. a student does not get the admin page
  await p.goto(`${BASE}/pages/admin.html`, { waitUntil: "networkidle" });
  assert.strictEqual(await p.isVisible('[data-adm="on"]'), false);
  await p.goto(`${BASE}/pages/account.html`, { waitUntil: "networkidle" });
  assert.strictEqual(await p.isVisible("[data-acc-admin]"), false, "a student gets no admin tile");
  await p.click("[data-acc-logout]");
  await p.waitForSelector('[data-acc="guest"]:not([hidden])');
  ok("student: no admin page, no admin link");

  // 6b. another account's progress left in the browser is wiped, not merged into the next account (review M3)
  await p.evaluate((k) => { localStorage.setItem(k, JSON.stringify({ done: ["leaked-module"] })); localStorage.setItem("uav-student:owner", "u-someone-else"); }, LOCAL);
  await p.fill('[data-form="login"] [name=email]', "bob@example.org");
  await p.fill('[data-form="login"] [name=password]', "studentpass1");
  await p.click('[data-form="login"] gc-button[type=submit]');
  await p.waitForSelector('[data-acc="user"]:not([hidden])');
  await p.waitForFunction(() => document.querySelector("[data-acc-sync]").textContent === "сохранено");
  const bobServer = await p.evaluate(() => JSON.parse(localStorage.getItem("fake-supabase-db")).progress["u-bob"].data);
  assert.ok(!(bobServer.done || []).includes("leaked-module"), "foreign local progress must not reach bob");
  assert.ok((bobServer.done || []).includes("f-physics"));
  await p.click("[data-acc-logout]");
  await p.waitForSelector('[data-acc="guest"]:not([hidden])');
  ok("shared browser: another account's leftovers are wiped, not merged");

  // 6c. the session ends by itself (expired / revoked): progress that never reached the server stays with its owner
  // mark and goes up at the same account's next login; another account wipes it before anything can be pushed
  {
    const c = await browser.newContext({ locale: "ru-RU" });
    await c.addInitScript(FAKE);
    const q = await c.newPage(); watch(q);
    const user = (name) => ({ id: "u-" + name, email: `${name}@example.org`, username: name, password: `${name}password1`, role: "student", created_at: "2026-12-01T00:00:00Z" });
    await q.goto(`${BASE}/pages/account.html`, { waitUntil: "networkidle" });
    await q.evaluate((u) => window.__fakeSeed(u, {}), ["ann", "ben"].map(user));
    const login = async (name) => {
      await q.click('[data-tab="login"]');
      await q.fill('[data-form="login"] [name=email]', `${name}@example.org`);
      await q.fill('[data-form="login"] [name=password]', `${name}password1`);
      await q.click('[data-form="login"] gc-button[type=submit]');
      await q.waitForSelector('[data-acc="user"]:not([hidden])');
    };
    const synced = () => q.waitForFunction(() => document.querySelector("[data-acc-sync]").textContent === "сохранено");
    const quiz = (id) => q.evaluate((m) => window.UAVProgress.setQuiz(m, { correct: 5, total: 8, ts: 1 }), id);
    const ended = async () => {                                            // not our logout: the session just ended
      await q.evaluate(() => window.UAV_BACKEND.client.auth.signOut());
      await q.waitForFunction(() => !window.UAVAccount.state().user);
    };
    const local = () => q.evaluate((k) => Object.keys(JSON.parse(localStorage.getItem(k) || "{}").quiz || {}).sort(), LOCAL);
    const server = (id) => q.evaluate((u) => Object.keys(((JSON.parse(localStorage.getItem("fake-supabase-db")).progress[u] || {}).data || {}).quiz || {}).sort(), id);
    const net = (broken) => q.evaluate((re) => { window.__fakeDown = re; }, broken);

    await login("ann"); await synced();
    await quiz("f-physics"); await synced(); await q.waitForFunction(() => localStorage.getItem("uav-student:sync-pending") === null);
    assert.deepStrictEqual(await server("u-ann"), ["f-physics"]);
    await ended();
    assert.deepStrictEqual(await local(), [], "synced progress does not stay for the next person");
    assert.strictEqual(await q.evaluate(() => localStorage.getItem("uav-student:owner")), null);

    await login("ann"); await synced();
    await net("progress"); await quiz("f-power");
    await ended();
    assert.deepStrictEqual(await local(), ["f-physics", "f-power"], "unsynced progress stays when the session ends by itself");
    await net(""); await login("ann"); await synced();
    assert.deepStrictEqual(await server("u-ann"), ["f-physics", "f-power"], "and goes up at the same account's next login");

    // written while an earlier save is still on its way: that save's success does not mark the newer work as saved
    await q.evaluate(async () => {
      const c = window.UAV_BACKEND.client, from = c.from, quiz = (m) => window.UAVProgress.setQuiz(m, { correct: 5, total: 8, ts: 1 });
      const sync = async (v) => { while (window.UAVAccount.state().sync !== v) await new Promise((r) => setTimeout(r, 10)); };
      c.from = (t) => { const r = from(t), then = r.then; if (t === "progress") r.then = (a, b) => new Promise((f) => setTimeout(f, 400)).then(() => then.call(r, a, b)); return r; };
      await quiz("f-sensors"); await sync("saving"); await quiz("f-radio"); await sync("saved");
      c.from = from; await c.auth.signOut();
    });
    await q.waitForFunction(() => !window.UAVAccount.state().user);
    assert.ok((await local()).includes("f-radio"), "work newer than the last save stays");
    await login("ann"); await synced();
    assert.ok((await server("u-ann")).includes("f-radio"));

    // offline with an expired token supabase-js reports no session at all and ends it later: work done in between counts
    await q.evaluate(() => { const s = localStorage.getItem("fake-supabase-session"); localStorage.removeItem("fake-supabase-session"); sessionStorage.setItem("s", s); });
    await q.reload({ waitUntil: "networkidle" });
    assert.strictEqual(await q.evaluate(() => window.UAVAccount.state().user), null);
    await quiz("f-mechanics");
    await ended();
    assert.ok((await local()).includes("f-mechanics"), "progress written before the dead session was noticed stays");

    // another account: wiped at once, even when its profile cannot be read and "online" fires before the first sync
    await net("profiles"); await login("ben");
    await q.evaluate(() => window.dispatchEvent(new Event("online")));
    await quiz("f-safety"); await q.waitForTimeout(1600);
    assert.deepStrictEqual(await server("u-ben"), ["f-safety"], "ben's account got none of ann's progress");
    assert.deepStrictEqual(await local(), ["f-safety"]);
    await net("");

    // a logout by the user still leaves nothing: refused while unsynced, forced on the second press
    await net("progress"); await quiz("f-power");
    const refused = await q.evaluate(() => window.UAVAccount.signOut().then(() => "", (e) => e.unsynced));
    assert.strictEqual(refused, true);
    await q.evaluate(() => window.UAVAccount.signOut(true));
    assert.deepStrictEqual(await q.evaluate(() => ["progress:v1", "sync-pending", "owner"].map((k) => localStorage.getItem("uav-student:" + k))), [null, null, null]);

    // a guest's progress taken over by a login whose first sync failed is unsynced too
    await quiz("f-math"); await login("ben");
    await q.waitForFunction(() => window.UAVAccount.state().sync === "offline");
    await ended();
    assert.deepStrictEqual(await local(), ["f-math"]);
    await net(""); await login("ben"); await synced();
    assert.deepStrictEqual(await server("u-ben"), ["f-math", "f-safety"]);

    // kept progress after a login whose first sync failed is merged with the server copy, it does not overwrite it
    const elsewhere = (u, id) => q.evaluate(([u, id]) => { const d = JSON.parse(localStorage.getItem("fake-supabase-db")); d.progress[u].data.quiz[id] = { correct: 1, total: 8, ts: 2 }; localStorage.setItem("fake-supabase-db", JSON.stringify(d)); }, [u, id]);
    await net("progress"); await quiz("f-power"); await ended();
    await elsewhere("u-ben", "other-device");
    await login("ben"); await q.waitForFunction(() => window.UAVAccount.state().sync === "offline");
    await net(""); await q.evaluate(() => window.dispatchEvent(new Event("online"))); await synced();
    assert.deepStrictEqual(await server("u-ben"), ["f-math", "f-power", "f-safety", "other-device"]);

    // the server's answer that lands after a logout is dropped, not left for the next person
    await q.evaluate(async () => {
      const A = window.UAVAccount, c = window.UAV_BACKEND.client, from = c.from;
      await A.signOut();
      c.from = (t) => { const r = from(t), then = r.then; if (t === "progress") r.then = (a, b) => then.call(r, (v) => new Promise((f) => setTimeout(() => f(v), 400))).then(a, b); return r; };
      A.signIn("ben@example.org", "benpassword1");
      while (A.state().sync !== "loading") await new Promise((r) => setTimeout(r, 5));
      await A.signOut(true); c.from = from;
      await new Promise((r) => setTimeout(r, 700));
    });
    assert.deepStrictEqual(await local(), [], "a late answer leaves nothing in the browser");
    await c.close(); ok("an expired session keeps unsynced progress for the same account only; a logout leaves nothing");
  }

  // 7. admin sees grades, cannot change roles
  await p.fill('[data-form="login"] [name=email]', "adam@example.org");
  await p.fill('[data-form="login"] [name=password]', "adminpassword1");
  await p.click('[data-form="login"] gc-button[type=submit]');
  await p.waitForSelector("[data-acc-admin]:not([hidden])");
  await p.goto(`${BASE}/pages/admin.html`, { waitUntil: "networkidle" });
  await p.waitForSelector("[data-adm-rows] tr td");
  const rows = await p.$$eval("[data-adm-rows] tr", (trs) => trs.map((t) => t.innerText));
  assert.strictEqual(rows.length, 4);
  const bob = rows.find((r) => /bob/.test(r));
  const nMods = require(path.join(__dirname, "..", "..", "api", "v1", "grading.json")).modules?.length;
  assert.ok(new RegExp(`1 / ${nMods || "\\d+"}\\b`).test(bob), "bob mastered f-physics: " + bob);
  assert.strictEqual(await p.$("[data-role-of]"), null, "admin gets no role selectors");
  await p.click('[data-detail="u-bob"]');
  await p.waitForSelector("[data-adm-detail]:not([hidden]) table");
  assert.ok(/Как летает мультиротор/.test(await p.textContent("[data-adm-detail]")));
  await p.fill("[data-adm-filter]", "ali");
  assert.strictEqual(await p.$$eval("[data-adm-rows] tr", (t) => t.length), 1);
  ok("admin: grades of everyone, per-student detail, filter; no role control");

  // 8. superadmin changes a role; audit shows it; own row and superadmin row have no selector
  await p.goto(`${BASE}/pages/account.html`, { waitUntil: "networkidle" });
  await p.click("[data-acc-logout]");
  await p.waitForSelector('[data-acc="guest"]:not([hidden])');
  await p.fill('[data-form="login"] [name=email]', "boss@example.org");
  await p.fill('[data-form="login"] [name=password]', "superpassword1");
  await p.click('[data-form="login"] gc-button[type=submit]');
  await p.waitForSelector("[data-acc-admin]:not([hidden])");
  await p.goto(`${BASE}/pages/admin.html`, { waitUntil: "networkidle" });
  await p.waitForSelector("[data-role-of]");
  assert.strictEqual(await p.$('[data-role-of="u-boss"]'), null);
  assert.strictEqual(await p.$$eval("[data-role-of]", (s) => s.length), 3);
  await p.selectOption('[data-role-of="u-bob"]', "admin");
  await p.waitForFunction(() => /Роль изменена/.test(document.querySelector("[data-acc-msg]").textContent));
  await p.waitForFunction(() => /bob/.test(document.querySelector("[data-adm-audit]").textContent));
  const role = await p.evaluate(() => JSON.parse(localStorage.getItem("fake-supabase-db")).users.find((u) => u.username === "bob").role);
  assert.strictEqual(role, "admin");
  ok("superadmin: role change goes through set_role and lands in the audit log");

  // 8b. superadmin adds a user: the roster row (docs/MULTIUSER-PLAN.md §16). Creating the account itself needs the
  // service_role key on the server, so the page writes down who may join and under what name, role and group.
  {
    const f = "[data-adm-invite-form]";
    await p.waitForSelector("[data-adm-invites-panel]:not([hidden])");
    await p.fill(`${f} [name=email]`, "ALICE@example.org");         // already has an account
    await p.fill(`${f} [name=username]`, "someone");
    await p.click(`${f} gc-button[type=submit]`);
    await p.waitForFunction(() => /уже есть аккаунт/.test(document.querySelector("[data-acc-msg]").textContent));
    await p.fill(`${f} [name=email]`, "yaroslav@example.org");
    await p.fill(`${f} [name=username]`, "Аlice");                  // taken: capitals and a Cyrillic А do not make it new
    await p.click(`${f} gc-button[type=submit]`);
    await p.waitForFunction(() => /имя пользователя уже занято/i.test(document.querySelector("[data-acc-msg]").textContent));
    await p.fill(`${f} [name=username]`, "Yaroslav_M");
    await p.selectOption(`${f} [name=role]`, "admin");
    await p.fill(`${f} [name=note]`, "по телефону, группа 7");
    await p.click(`${f} gc-button[type=submit]`);
    await p.waitForFunction(() => /yaroslav@example.org/.test(document.querySelector("[data-adm-invites]").textContent));
    const inv = await p.evaluate(() => JSON.parse(localStorage.getItem("fake-supabase-db")).invites);
    assert.strictEqual(inv.length, 1);
    assert.strictEqual(inv[0].email, "yaroslav@example.org");
    assert.strictEqual(inv[0].username, "Yaroslav_M", "0016: the name is stored as typed");
    assert.strictEqual(inv[0].role, "admin");
    assert.strictEqual(inv[0].created_by, "u-boss");
    assert.strictEqual(await p.inputValue(`${f} [name=email]`), "", "the form is cleared after a row is written");
    // the letter goes out with the row (Alex, 8 December: the row alone sent nothing)
    await p.waitForFunction(() => /Письмо отправлено на yaroslav@example.org/.test(document.querySelector("[data-acc-msg]").textContent));
    let otp = await p.evaluate(() => JSON.parse(localStorage.getItem("fake-supabase-db")).otp);
    assert.strictEqual(otp.length, 1);
    assert.strictEqual(otp[0].email, "yaroslav@example.org");
    assert.deepStrictEqual(otp[0].options.data, { username: "Yaroslav_M", invited: true });
    assert.strictEqual(otp[0].options.shouldCreateUser, true);
    assert.match(otp[0].options.emailRedirectTo, /\/pages\/account\.html$/);
    // a row without a name and without the letter, then the letter from the list: the name is made from the address
    await p.fill(`${f} [name=email]`, "o.petrenko-77@example.org");
    await p.uncheck(`${f} [name=send]`);
    await p.click(`${f} gc-button[type=submit]`);
    await p.waitForFunction(() => /Записано без письма/.test(document.querySelector("[data-acc-msg]").textContent));
    assert.strictEqual((await p.evaluate(() => JSON.parse(localStorage.getItem("fake-supabase-db")).otp)).length, 1, "no letter without the tick");
    await p.click('[data-invite-mail="o.petrenko-77@example.org"]');
    await p.waitForFunction(() => /Письмо отправлено на o.petrenko-77@example.org/.test(document.querySelector("[data-acc-msg]").textContent));
    otp = await p.evaluate(() => JSON.parse(localStorage.getItem("fake-supabase-db")).otp);
    assert.strictEqual(otp[1].options.data.username, "o_petrenko_77");
    // an admin reads the roster but cannot write one
    await p.goto(`${BASE}/pages/account.html`, { waitUntil: "networkidle" });
    await p.click("[data-acc-logout]");
    await p.waitForSelector('[data-acc="guest"]:not([hidden])');
    await p.fill('[data-form="login"] [name=email]', "adam@example.org");
    await p.fill('[data-form="login"] [name=password]', "adminpassword1");
    await p.click('[data-form="login"] gc-button[type=submit]');
    await p.waitForSelector("[data-acc-admin]:not([hidden])");
    await p.goto(`${BASE}/pages/admin.html`, { waitUntil: "networkidle" });
    await p.waitForSelector("[data-adm-rows] tr");
    assert.strictEqual(await p.isVisible("[data-adm-invites-panel]"), false, "the panel is the superadmin's");
    ok("superadmin: a user is added to the roster with the invitation letter; a taken name or address is refused; an admin cannot write one");
  }

  // 9. phone width: no horizontal overflow
  for (const page of ["admin", "account"]) {
    await p.goto(`${BASE}/pages/${page}.html`, { waitUntil: "networkidle" });
    await p.waitForTimeout(300);
    const sw = await p.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(sw <= 390, `${page}: scrollWidth ${sw}`);
    await p.screenshot({ path: path.join(require("os").tmpdir(), `acc-${page}.png`), fullPage: true });
  }
  ok("phone width: no horizontal scroll on account and admin pages");

  // 10. the invitee's side of the letter: the link signs him in with a password nobody knows, so the account page
  // asks for one of his own, and stops asking once he has set it
  {
    const c2 = await browser.newContext({ locale: "ru-RU" });
    await c2.addInitScript(FAKE);
    const q = await c2.newPage(); watch(q);
    await q.goto(`${BASE}/index.html`, { waitUntil: "networkidle" });
    await q.evaluate(() => {
      window.__fakeSeed([{ id: "u-inv", email: "yaroslav@example.org", username: "yaroslav_m", password: "x".repeat(64), role: "admin", created_at: "2026-12-08T00:00:00Z" }], {});
      localStorage.setItem("fake-supabase-session", JSON.stringify({ user: { id: "u-inv", email: "yaroslav@example.org", user_metadata: { username: "yaroslav_m", invited: true } } }));
    });
    await q.goto(`${BASE}/pages/account.html`, { waitUntil: "networkidle" });
    await q.waitForSelector('[data-acc="recovery"]:not([hidden])');
    await q.fill('[data-acc="recovery"] [name=password]', "myownpassword1");
    await q.click('[data-acc="recovery"] gc-button[type=submit]');
    await q.waitForSelector('[data-acc="recovery"]', { state: "hidden" });
    const meta = await q.evaluate(() => JSON.parse(localStorage.getItem("fake-supabase-session")).user.user_metadata);
    assert.strictEqual(meta.password_set, true);
    await q.reload({ waitUntil: "networkidle" });
    await q.waitForTimeout(300);
    assert.strictEqual(await q.isVisible('[data-acc="recovery"]'), false, "not asked again after the password is set");
    await c2.close(); ok("invitee: the letter's link asks for a password of his own, once");
  }

  // 11. the code from a letter (Alex, 8 December: the link gave a 404 and there was nowhere to type the code)
  {
    const c3 = await browser.newContext({ locale: "ru-RU", viewport: { width: 390, height: 860 } });
    await c3.addInitScript(FAKE);
    const q = await c3.newPage(); const errs3 = []; q.on("pageerror", (e) => errs3.push(e.message));
    await q.goto(`${BASE}/index.html`, { waitUntil: "networkidle" });
    await q.evaluate(() => window.__fakeSeed([{ id: "u-new", email: "nina@example.org", username: "nina", password: "ninaspassword1", role: "student", created_at: "2026-12-08T00:00:00Z" }], {}));
    await q.goto(`${BASE}/pages/account.html`, { waitUntil: "networkidle" });
    // a sign-up code, typed straight into the tab; a wrong one first
    await q.click('[data-tab="code"]');
    const f = '[data-form="code"]';
    await q.fill(`${f} [name=email]`, "Nina@Example.org");
    await q.fill(`${f} [name=code]`, "12345");
    await q.click(`${f} gc-button[type=submit]`);
    await q.waitForFunction(() => /6 цифр/.test(document.querySelector("[data-acc-msg]").textContent));
    await q.fill(`${f} [name=code]`, "654321");
    await q.click(`${f} gc-button[type=submit]`);
    await q.waitForFunction(() => /Код не подошёл или устарел/.test(document.querySelector("[data-acc-msg]").textContent));
    await q.fill(`${f} [name=code]`, "123 456");
    await q.click(`${f} gc-button[type=submit]`);
    await q.waitForSelector('[data-acc="user"]:not([hidden])');
    // a reset: asking for the letter opens the code form with the address filled in; the code leads to "new password"
    await q.click("[data-acc-logout]");
    await q.waitForSelector('[data-acc="guest"]:not([hidden])');
    await q.evaluate(() => { const d = JSON.parse(localStorage.getItem("fake-supabase-db")); d.pendingCode = "recovery"; d.verify = []; localStorage.setItem("fake-supabase-db", JSON.stringify(d)); });
    await q.click('[data-tab="forgot"]');
    await q.fill('[data-form="forgot"] [name=email]', "nina@example.org");
    await q.click('[data-form="forgot"] gc-button[type=submit]');
    await q.waitForSelector(`${f}:not([hidden])`);
    assert.strictEqual(await q.inputValue(`${f} [name=email]`), "nina@example.org");
    // the button that sent the letter is plainly inactive and counts down
    const sent = await q.$eval('[data-form="forgot"] gc-button[type=submit]', (b) => ({ off: b.hasAttribute("disabled"), mark: b.hasAttribute("data-sent"), text: b.textContent }));
    assert.strictEqual(sent.off && sent.mark, true); assert.match(sent.text, /Отправлено · повтор через \d+ с/);
    await q.fill(`${f} [name=code]`, "123456");
    await q.click(`${f} gc-button[type=submit]`);
    await q.waitForSelector('[data-acc="recovery"]:not([hidden])');
    const kinds = await q.evaluate(() => JSON.parse(localStorage.getItem("fake-supabase-db")).verify.map((v) => v.type));
    assert.strictEqual(kinds[0], "recovery", "the kind the page last asked for is tried first");
    assert.deepStrictEqual(errs3, []);
    await c3.close(); ok("code from the letter: wrong and stale codes explained, a sign-up code signs in, a reset code leads to the new password");
  }

  assert.deepStrictEqual(errors, [], "console errors: " + errors.join(" | "));
  ok("no console errors");
  await browser.close();
  console.log(`1..${n}`);
})().catch((e) => { console.error("not ok -", e.message); process.exit(1); });

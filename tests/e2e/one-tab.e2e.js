// One course tab: a link opened from outside (messenger, mail) must not leave a second copy of the course behind.
// Real tabs of a real browser window: a second start of Chromium with a link hands it to the running one, as a
// messenger on a computer does. Not Playwright pages: those report "visible" even in the background.
// Run: python3 -m http.server 8765 (repo root) & xvfb-run -a node tests/e2e/one-tab.e2e.js [http://localhost:8765]
const { chromium } = require("playwright");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const assert = require("node:assert");

const BASE = process.argv[2] || "http://localhost:8765";
const PORT = 9333;
// English pages: this browser speaks English, and the site sends its reader there
const A = BASE + "/en/m/f-physics.html", B = BASE + "/en/m/f-power.html", C = BASE + "/en/m/bf-pid.html";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let profile;
setTimeout(() => { console.error("no end after 4 minutes"); process.exit(1); }, 240000);

function link(url) {   // the way another program opens a link
  return spawn(chromium.executablePath(), ["--user-data-dir=" + profile, "--remote-debugging-port=" + PORT, "--no-sandbox",
    "--no-first-run", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost", url], { stdio: "ignore" });
}
async function tabs() {
  const all = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  return all.filter((t) => t.type === "page" && t.url.startsWith(BASE));
}
async function cdp(tab, method, params) {
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  const answer = new Promise((r) => { ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id === 1) r(d.result); }; });
  ws.send(JSON.stringify({ id: 1, method, params }));
  const result = await answer;
  ws.close();
  return result;
}
const js = async (tab, expression) => (await cdp(tab, "Runtime.evaluate", { expression, returnByValue: true })).result.value;
async function click(tab, selector, modifiers = 0) {
  const at = await js(tab, `(() => { const e = document.querySelector(${JSON.stringify(selector)}); e.scrollIntoView({ block: "center", behavior: "instant" });
    const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
  for (const type of ["mousePressed", "mouseReleased"]) await cdp(tab, "Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1, modifiers });
}
async function loaded(url, old = []) {   // old: ids of the tabs that were there before
  for (let i = 0; i < 100; i++) {
    const tab = (await tabs().catch(() => [])).find((t) => t.url.startsWith(url) && !old.includes(t.id));
    if (tab && await js(tab, "document.readyState") === "complete") { await sleep(1000); return tab; }
    await sleep(200);
  }
  throw new Error("not opened: " + url + ", open: " + JSON.stringify(await tabs().catch(String)));
}
async function open(url, lands = url) {
  const old = (await tabs()).map((t) => t.id);
  link(url);
  return loaded(lands, old);
}
const names = async () => (await tabs()).map((t) => t.url.slice(BASE.length + 1)).sort();

async function scenario(name, run) {
  profile = fs.mkdtempSync(path.join(os.tmpdir(), "one-tab-"));
  const browser = link("about:blank");
  const gone = new Promise((r) => browser.on("exit", r));
  try {
    for (let i = 0; i < 100 && !(await tabs().catch(() => null)); i++) await sleep(200);
    await run();
    console.log("ok -", name);
  } finally {
    browser.kill(); await gone;
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* Chromium's helpers may still be writing */ }
  }
}

(async () => {
  await scenario("a second link closes the tab that was only looked at", async () => {
    await open(A);
    const tab = await open(B);
    assert.deepEqual(await names(), ["en/m/f-power.html"]);
    assert.equal(await js(tab, "document.visibilityState"), "visible");
    await open(B);   // the same link again
    assert.deepEqual(await names(), ["en/m/f-power.html"]);
  });

  await scenario("a link that is redirected to the visitor's language counts too", async () => {
    await open(A);
    await open(BASE + "/index.html", BASE + "/en/index.html");
    assert.deepEqual(await names(), ["en/index.html"]);
  });

  await scenario("a tab with a click in it stays: there may be unfinished work", async () => {
    await click(await open(A), "h1");
    await open(B);
    assert.deepEqual(await names(), ["en/m/f-physics.html", "en/m/f-power.html"]);
  });

  await scenario("lessons opened side by side from the course stay, also after a link from outside", async () => {
    const first = await open(A);
    await js(first, `document.querySelector("h1").innerHTML = '<a id="t1" href="f-power.html">1</a> <a id="t2" href="bf-pid.html">2</a>'`);
    await click(first, "#t1", 2);   // 2 = Ctrl
    await click(first, "#t2", 2);
    await loaded(B); await loaded(C);
    assert.equal((await names()).length, 3);
    await open(BASE + "/en/m/ap-intro.html");
    assert.deepEqual(await names(), ["en/m/ap-intro.html", "en/m/bf-pid.html", "en/m/f-physics.html", "en/m/f-power.html"]);
  });

  await scenario("lessons opened from the course straight in front stay too", async () => {
    const first = await open(A);
    await js(first, `document.querySelector("h1").innerHTML = '<a id="t1" href="f-power.html">1</a> <a id="t2" href="bf-pid.html">2</a>'`);
    await click(first, "#t1", 10);   // 10 = Ctrl+Shift
    assert.equal(await js(await loaded(B), "document.visibilityState"), "visible");
    await fetch(`http://127.0.0.1:${PORT}/json/activate/${first.id}`);
    await sleep(500);
    await click(first, "#t2", 10);
    await loaded(C);
    assert.deepEqual(await names(), ["en/m/bf-pid.html", "en/m/f-physics.html", "en/m/f-power.html"]);
  });

  await scenario("a browser limit: a tab with other pages in its Back history cannot close itself", async () => {
    const first = await open(A);
    await js(first, `location.href = "f-power.html"`);
    await js(await loaded(B), "window.close()");
    await open(C);
    assert.deepEqual(await names(), ["en/m/bf-pid.html", "en/m/f-power.html"]);
  });
})().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });

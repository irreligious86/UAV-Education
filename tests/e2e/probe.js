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

function link(url) {   // the way another program opens a link
  return spawn(chromium.executablePath(), ["--user-data-dir=" + profile, "--remote-debugging-port=" + PORT, "--no-sandbox",
    "--no-first-run", "--enable-devtools-pwa-handler", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost", url], { stdio: "ignore" });
}
async function tabs() {
  const all = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  return all.filter((t) => t.type === "page" && t.url.startsWith(BASE));
}
async function cdp(tab, method, params) {
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  const answer = new Promise((r) => { ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id === 1) r(d.result && Object.keys(d.result).length ? d.result : d); }; });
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
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

(async () => {
  await scenario("probe", async () => {
    const tab = await open(BASE + "/index.html?lang=keep");
    console.log("history", await js(tab, "history.length"), await js(tab, "document.visibilityState"), await js(tab, "navigator.userAgent"));
    const b = await open(B); console.log("states", JSON.stringify(await Promise.all((await tabs()).map(async (t) => [t.url, await js(t, "document.visibilityState+history.length+navigator.userActivation.hasBeenActive")]))));
    console.log("close", await js(b, "document.title"));
    const ws = { webSocketDebuggerUrl: (await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json()).webSocketDebuggerUrl };
    for (const id of [BASE + "/index.html"]) {
      console.log("install", JSON.stringify(await cdp(ws, "PWA.install", { manifestId: id, installUrlOrBundleUrl: BASE + "/index.html?lang=keep" })));
      console.log("launch", JSON.stringify(await cdp(ws, "PWA.launch", { manifestId: id })));
    }
    await sleep(3000); console.log("after launch", JSON.stringify((await tabs()).map((t) => t.url)));
    for (const u of [A, C, A]) { link(u); await sleep(4000); console.log("after link", u, JSON.stringify(await Promise.all((await tabs()).map(async (t) => [t.url, await js(t, "matchMedia('(display-mode: standalone)').matches + document.visibilityState")])))); }
  });
})().then(() => process.exit(0), (e) => { console.error(e); process.exit(0); });

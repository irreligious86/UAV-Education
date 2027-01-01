const { chromium } = require("playwright");
const { spawn } = require("node:child_process");
const BASE = "http://localhost:8765", dir = require("node:fs").mkdtempSync("/tmp/pwa-");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const ctx = await chromium.launchPersistentContext(dir, { headless: false, ignoreDefaultArgs: ["--disable-extensions"], args: ["--enable-devtools-pwa-handler"] });
  const ids = new Map(); const show = async (w) => console.log(w, JSON.stringify(await Promise.all(ctx.pages().map(async (p) => [p.url().slice(0, 60), (await (await ctx.newCDPSession(p)).send("Browser.getWindowForTarget")).windowId, ids.get(p) || ids.set(p, ids.size + 1).get(p), await p.evaluate("matchMedia('(display-mode: standalone)').matches ? 'APP' : 'tab'").catch(String)]))));
  const p = ctx.pages()[0]; await p.goto(BASE + "/index.html?lang=keep"); await sleep(1500);
  for (const s of [await ctx.browser()?.newBrowserCDPSession?.().catch(() => null), await ctx.newCDPSession(p)].filter(Boolean))
    for (const [m, a] of [["PWA.install", { manifestId: BASE + "/index.html", installUrlOrBundleUrl: BASE + "/index.html?lang=keep" }], ["PWA.changeAppUserSettings", { manifestId: BASE + "/index.html", linkCapturing: true, displayMode: "standalone" }], ["PWA.launch", { manifestId: BASE + "/index.html" }]])
      console.log(m, await s.send(m, a).then(JSON.stringify, (e) => e.message.split("\n")[0]));
  await sleep(3000); await show("after install");
  for (const u of ["/en/m/f-physics.html", "/en/m/bf-pid.html", "/en/m/f-power.html"]) {
    spawn(chromium.executablePath(), ["--user-data-dir=" + dir, "--no-sandbox", BASE + u], { stdio: "ignore" }); await sleep(3500); await show("outside link " + u);
  }
  await p.goto("data:text/html,<a target=_blank rel=noopener id=a href='" + BASE + "/en/m/ap-intro.html'>x</a>").catch((e) => console.log(e.message)); await p.click("#a"); await sleep(3500); await show("link on another site");
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(0); });

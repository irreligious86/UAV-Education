// Lessons from the browser's own copy (sw.js): a slow server, no server, and a publish while the course is in use.
// Has its own little server, to make it slow, switch it off and publish. Run: node tests/e2e/offline-cache.e2e.js
const { chromium } = require("playwright");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const assert = require("node:assert");

const ROOT = path.join(__dirname, "..", "..");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json" };
const LESSON = "en/m/f-physics.html", OTHER = "en/m/f-power.html";
const SLOW = 3000;
const site = { files: {}, delay: 0, down: false, log: [] };   // files: what a publish has replaced

const server = http.createServer(async (req, res) => {
  const rel = decodeURIComponent(new URL(req.url, "http://x").pathname).slice(1).replace(/(^|\/)$/, "$1index.html");
  if (site.down) return req.socket.destroy();
  site.log.push(rel);
  await new Promise((r) => setTimeout(r, site.delay));
  if (rel.startsWith("rest/v1/")) return res.end(String(site.log.length));
  const body = site.files[rel] || (fs.existsSync(path.join(ROOT, rel)) && fs.readFileSync(path.join(ROOT, rel)));
  res.writeHead(body ? 200 : 404, { "Content-Type": TYPES[path.extname(rel)] || "application/octet-stream", "Cache-Control": "no-cache" });
  res.end(body || "");
});
const read = (rel) => String(site.files[rel] || fs.readFileSync(path.join(ROOT, rel), "utf8"));
function publish(changes) {   // file -> text; sw.js lists the new hashes
  let sw = read("sw.js");
  for (const [rel, text] of Object.entries(changes)) {
    const row = sw.match(new RegExp(`"${rel}":\\n"([0-9a-f]{10})"`));
    sw = sw.replace(row[0], row[0].replace(row[1], crypto.createHash("sha1").update(text).digest("hex").slice(0, 10)));
    site.files[rel] = text;
  }
  site.files["sw.js"] = sw;
}
const text = (v) => read(LESSON).replace(/(<h1[^>]*>)[^<]*/, "$1Lesson text " + v);
const script = (v) => read("assets/app.js").replace(/^(window\.TEST_SCRIPT = .*;\n)?/, `window.TEST_SCRIPT = ${v};\n`);

(async () => {
  await new Promise((r) => server.listen(0, r));
  const BASE = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch({ args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost"] });
  const context = await browser.newContext({ locale: "en-US" });
  await context.addInitScript(() => { window.UAV_BACKEND = { enabled: false }; });
  const page = await context.newPage();
  const open = async (rel) => {
    const from = Date.now();
    await page.goto(BASE + rel, { waitUntil: "domcontentloaded" });
    return Date.now() - from;
  };
  const seen = async () => [await page.textContent("h1"), await page.evaluate(() => window.TEST_SCRIPT)];
  const bar = page.locator("[data-new-version]");

  publish({ [LESSON]: text(1), "assets/app.js": script(1) });
  await open(LESSON);
  await page.getByText("files saved for offline use").waitFor({ timeout: 120000 });
  console.log("ok - the first visit saves the course");

  site.delay = SLOW;
  const slow = await open(LESSON);
  assert.ok(slow < SLOW / 2, `a saved lesson waited for a slow server: ${slow} ms`);
  await page.locator("uav-quiz button").first().waitFor({ timeout: SLOW / 2 });
  assert.equal(page.url(), BASE + LESSON);
  console.log(`ok - slow server (${SLOW} ms an answer): a saved lesson with its quiz opens in ${slow} ms`);

  site.down = true;
  await open(OTHER);
  await page.locator("uav-quiz button").first().waitFor({ timeout: 5000 });
  site.down = false; site.delay = 0;
  console.log("ok - no server: a lesson not opened before opens with its quiz");

  const asked = () => page.evaluate(() => fetch("/rest/v1/progress").then((r) => r.text()));
  assert.notEqual(await asked(), await asked());
  console.log("ok - progress requests reach the server every time");

  publish({ [LESSON]: text(2), "assets/app.js": script(2) });
  site.log = [];
  await open(LESSON);
  const opened = Date.now();
  assert.deepEqual(await seen(), ["Lesson text 1", 1]);
  await bar.waitFor({ timeout: 60000 });
  const shown = Date.now() - opened;
  assert.deepEqual(await seen(), ["Lesson text 1", 1], "nothing changes under the reader");
  const unhashed = /(search|headings|lessons)\.json$|pages\/fails\.html$|^manifest\.webmanifest$|^sw\.js$|^assets\/img\/lessons\//;
  const loaded = site.log.filter((f) => !unhashed.test(f));
  assert.deepEqual(loaded.sort(), [LESSON, "assets/app.js"].sort());
  await Promise.all([page.waitForEvent("load"), bar.getByRole("button", { name: "Show the new version" }).click()]);
  assert.deepEqual(await seen(), ["Lesson text 2", 2]);
  assert.equal(await bar.count(), 0);
  console.log(`ok - after a publish the old lesson opens with its own script; the new one is offered ${shown} ms later`);

  publish({ [LESSON]: text(3) });
  await open(OTHER);
  await page.getByText("files saved for offline use").waitFor({ timeout: 60000 });
  assert.equal(await bar.count(), 0, "this lesson did not change");
  site.delay = SLOW;
  const repeat = await open(LESSON);
  assert.equal((await seen())[0], "Lesson text 3");
  assert.ok(repeat < SLOW / 2, `after an update a lesson waited for a slow server: ${repeat} ms`);
  console.log(`ok - a publish saved while another lesson was open: the new text, at once (${repeat} ms, slow server)`);

  await browser.close();
  server.close(); server.closeAllConnections();
})().catch((e) => { console.error(e); process.exit(1); });

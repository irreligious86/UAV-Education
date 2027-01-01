// The offline worker (sw.js) at work: lessons come from the copy the install saved, a publish replaces the whole copy.
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const SITE = "https://site.test/";
const ROOT = path.join(__dirname, "..", "..");
const SW = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
const PAGE = "uk/m/f-physics.html", OTHER = "uk/m/f-power.html", FOREIGN = "en/m/f-physics.html";

// the next publish: these files now read "v2"; returns its sw.js
const V2 = crypto.createHash("sha1").update("v2").digest("hex").slice(0, 10);
const publish = (...files) => files.reduce((src, f) => {
  const row = src.match(new RegExp('"' + f + '":\\n"([0-9a-f]{10})"'));
  assert.ok(row, f + " is listed with its hash");
  return src.replace(row[0], row[0].replace(row[1], V2));
}, SW);
// servers: the site as it is, one where every file reads `text`, a slow one
const disk = (rel) => { const f = path.join(ROOT, rel); return new Response(fs.readFileSync(f)); };
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const all = (text) => async () => new Response(text);

// one browser: its caches outlive the workers; `net` answers for the server
function browser() {
  const data = {};
  const open = async (name) => {
    const entries = (data[name] = data[name] || new Map());
    const url = (r) => (typeof r === "string" ? r : r.url), bare = (u) => u.split("?")[0];
    return {
      match: async (r, opt) => {
        const key = opt && opt.ignoreSearch ? [...entries.keys()].find((k) => bare(k) === bare(url(r))) : url(r);
        return entries.has(key) ? new Response(entries.get(key)) : undefined;
      },
      put: async (r, res) => { entries.set(url(r), Buffer.from(await res.arrayBuffer())); },
      keys: async () => [...entries.keys()].map((u) => ({ url: u })),
      delete: async (r) => entries.delete(url(r)),
    };
  };
  const b = { net: async (rel) => disk(rel), clients: [], asked: [], data };
  const caches = { open, keys: async () => Object.keys(data), delete: async (name) => delete data[name] };
  b.worker = async (src) => {
    const on = {}, log = [];
    const self = {
      location: { href: SITE + "sw.js?lang=uk" }, registration: { scope: SITE },
      addEventListener: (type, fn) => { on[type] = fn; }, skipWaiting: async () => {},
      clients: { claim: async () => {}, matchAll: async () => b.clients },
    };
    const fetch = async (r) => { const url = typeof r === "string" ? r : r.url; log.push("fetch"); const rel = new URL(url).pathname.slice(1); b.asked.push(rel); return b.net(rel); };
    const setTimeout = (fn, ms) => { log.push("wait " + ms); fn(); };
    vm.runInNewContext(src, { self, URL, caches, fetch, Response, setTimeout, crypto: crypto.webcrypto, Uint8Array });
    for (const type of ["install", "activate"]) { let done; on[type]({ waitUntil: (p) => { done = p; } }); await done; }
    const installed = b.asked; b.asked = [];
    const get = async (rel, opt) => {
      let answer;
      on.fetch({ request: Object.assign({ method: "GET", url: SITE + rel, referrer: "" }, opt), waitUntil() {}, respondWith: (p) => { answer = p; } });
      if (!answer) return undefined;
      const text = await (await answer).text(), file = rel.split("?")[0].replace(/(^|\/)$/, "$1index.html");
      return text === read(file) ? "v1" : text;
    };
    const outdated = () => new Promise((answer) => on.message({ data: "outdated", ports: [{ postMessage: answer }], waitUntil() {} }));
    return { log, installed, outdated, open: (rel) => get(rel, { mode: "navigate" }), load: (rel, page) => get(rel, { mode: "no-cors", referrer: page ? SITE + page : "" }) };
  };
  return b;
}
const slow = () => new Promise((r) => setTimeout(() => r(new Response("waited")), 50));

test("a saved lesson and everything it loads do not wait for the server", async () => {
  const b = browser(), w = await b.worker(SW);
  b.net = slow;
  assert.equal(await w.open(PAGE), "v1");
  assert.equal(await w.open(PAGE + "?path=pilot"), "v1");
  assert.equal(await w.open("uk/"), "v1");
  for (const f of ["assets/app.js", "assets/site.css", "uk/quiz/f-physics.json"]) assert.equal(await w.load(f, PAGE), "v1", f);
  assert.equal(await w.load("assets/app.js", null), "v1", "a browser that sends no referrer");
});

test("before the next install ends a lesson keeps its own script; after it both are new", async () => {
  const b = browser(), before = await b.worker(SW);
  b.net = all("v2");
  assert.deepEqual([await before.open(PAGE), await before.load("assets/app.js", PAGE)], ["v1", "v1"]);
  const after = await b.worker(publish(PAGE, "assets/app.js"));
  b.net = slow;
  assert.deepEqual([await after.open(PAGE), await after.load("assets/app.js", PAGE)], ["v2", "v2"]);
  assert.equal(await after.open(OTHER), "v1", "not changed by the publish");
});

test("a page that is not saved comes from the server with its scripts, and they do not replace the saved ones", async () => {
  const b = browser(), w = await b.worker(SW);
  b.net = all("v2");
  assert.deepEqual([await w.open(FOREIGN), await w.load("assets/app.js", FOREIGN)], ["v2", "v2"]);
  assert.equal(await w.load("assets/app.js", PAGE), "v1");
  b.net = async () => { throw new TypeError("offline"); };
  assert.equal(await w.open(FOREIGN), "v2", "kept for offline");
});

test("accounts and progress requests never go through the worker", async () => {
  const w = await browser().worker(SW);
  for (const u of ["rest/v1/progress?select=*", "auth/v1/user"]) assert.equal(await w.load(u, PAGE), undefined, u);
});

test("only the open page whose text changed is told so", async () => {
  const b = browser(), told = {};
  await b.worker(SW);
  for (const rel of [PAGE, OTHER, "uk/"]) b.clients.push({ url: SITE + rel + "?path=pilot#x", postMessage: (m) => { told[rel] = m.changed; } });
  b.net = all("v2");
  await b.worker(publish(PAGE, "uk/index.html"));
  assert.deepEqual(told, { [PAGE]: true, [OTHER]: false, "uk/": true });
});

test("the install gives the server time to write the rest of a publish", async () => {
  const { log } = await browser().worker(SW);
  assert.equal(log[0], "wait 5000");
});

test("a corrected quiz or task counts as a change of its lesson", async () => {
  for (const f of ["uk/quiz/f-physics.json", "uk/tasks/f-physics.json"]) {
    const b = browser(); let changed;
    await b.worker(SW);
    b.clients.push({ url: SITE + PAGE, postMessage: (m) => { changed = m.changed; } });
    b.net = all("v2");
    await b.worker(publish(f));
    assert.equal(changed, true, f);
  }
});

test("a file saved with other bytes than its hash says is downloaded again, not carried over", async () => {
  const b = browser(), svg = "assets/favicon.svg";
  await b.worker(SW);
  Object.values(b.data)[0].set(SITE + svg, Buffer.from("old"));
  const w = await b.worker(publish(OTHER));
  assert.ok(w.installed.includes(svg));
  assert.equal(await w.load(svg, PAGE), "v1");
});

test("a script the server has not replaced yet does not stick", async () => {
  const b = browser();
  await b.worker(SW);
  const w = await b.worker(publish("assets/app.js"));   // the server still answers with the earlier file
  b.net = all("v2");
  assert.equal(await w.load("assets/app.js", PAGE), "v2");
  assert.equal(await w.open(PAGE), "v1");
});

test("a page that finds itself too old for its theme gets the new set from the server, offline the saved one still opens", async () => {
  const b = browser(), w = await b.worker(SW);
  b.net = all("v2");
  assert.equal(await w.open(PAGE), "v1");
  await w.outdated();
  for (const again of [w, await b.worker(SW)]) assert.deepEqual([await again.open(PAGE), await again.load("assets/app.js", PAGE)], ["v2", "v2"]);
  await w.outdated();
  b.net = async () => { throw new TypeError("offline"); };
  assert.deepEqual([await w.open(PAGE), await w.open(OTHER), await w.open("uk/")], ["v2", "v1", "v1"]);
});

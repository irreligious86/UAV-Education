// The offline worker (sw.js) works out its cache name from the per-file hashes it lists.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..", "..");
const SW = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");

function load(src, lang) {
  const self = {
    location: { href: "https://site.test/sw.js" + (lang ? "?lang=" + lang : "") },
    registration: { scope: "https://site.test/" },
    addEventListener() {},
  };
  return vm.runInNewContext(src + "\n;({ VERSION, PRECACHE: Array.from(PRECACHE) })", { self, URL });
}

test("the cache name changes when one listed hash changes, and only then", () => {
  const hash = SW.match(/"m\/f-physics\.html":\n"([0-9a-f]{10})"/);
  assert.ok(hash, "m/f-physics.html is listed with its hash on the next line");
  const changed = SW.replace(hash[0], hash[0].replace(hash[1], "0000000000"));
  assert.equal(load(SW).VERSION, load(SW).VERSION);
  assert.notEqual(load(SW).VERSION, load(changed).VERSION);
  assert.match(load(SW).VERSION, /^uav-student-[0-9a-f]{8}-ru$/);
});

test("the worker precaches the shared files and the visitor's language only", () => {
  const ru = load(SW).PRECACHE, uk = load(SW, "uk").PRECACHE;
  assert.ok(ru.includes("m/f-physics.html") && ru.includes("api/v1/search.json"));
  assert.ok(!ru.some((f) => f.startsWith("uk/") || f.startsWith("en/")));
  assert.ok(uk.includes("uk/m/f-physics.html") && !uk.some((f) => f.startsWith("en/")));
  assert.ok(!uk.includes("m/f-physics.html") && uk.includes("index.html") && uk.includes("assets/app.js"));
  for (const f of uk) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
});

// --- install: what is downloaded again after a publish ---

function store(name, caches) {   // one Cache of a browser, as far as sw.js uses it
  const entries = (caches[name] = caches[name] || new Map());
  const key = (r) => (typeof r === "string" ? r : r.url);
  return {
    match: async (r) => entries.has(key(r)) ? new Response(entries.get(key(r))) : undefined,
    put: async (r, res) => { entries.set(key(r), Buffer.from(await res.arrayBuffer())); },
  };
}

// runs the install event of `src` against a shared set of caches; returns the site paths it downloaded
async function install(src, lang, data) {
  const net = [], on = {};
  const self = {
    location: { href: "https://site.test/sw.js?lang=" + lang }, registration: { scope: "https://site.test/" },
    addEventListener: (type, fn) => { on[type] = fn; }, skipWaiting: async () => {},
  };
  const caches = {
    keys: async () => Object.keys(data),
    open: async (name) => store(name, data),
  };
  const fetch = async (url) => {
    const at = url.replace(/\?v=[0-9a-f]{10}$/, ""); net.push(at);
    return new Response(fs.readFileSync(path.join(ROOT, at.replace("https://site.test/", ""))));
  };
  vm.runInNewContext(src, { self, URL, caches, fetch, Response, setTimeout: (fn) => fn(), crypto: globalThis.crypto, Uint8Array });
  let done;
  on.install({ waitUntil: (p) => { done = p; } });
  await done;
  return net.map((u) => u.replace("https://site.test/", ""));
}

const NO_HASH = /(search|headings|lessons)\.json$|pages\/fails\.html$|^manifest\.webmanifest$/;

test("a publish that changes one lesson downloads that lesson, not the whole course", async () => {
  const data = {};
  const first = await install(SW, "uk", data);
  assert.ok(first.length > 1000, "the first visit saves everything: " + first.length);
  const hash = SW.match(/"uk\/m\/f-physics\.html":\n"([0-9a-f]{10})"/);
  const second = await install(SW.replace(hash[0], hash[0].replace(hash[1], "0000000000")), "uk", data);
  assert.deepEqual(second.filter((f) => !NO_HASH.test(f)), ["uk/m/f-physics.html"]);
});

test("an install that was cut short goes on where it stopped", async () => {
  const data = {};
  const all = await install(SW, "uk", data);
  const cache = Object.values(data)[0];
  cache.delete("https://site.test/sw-saved.json");
  cache.delete("https://site.test/uk/m/f-physics.html");
  assert.deepEqual(await install(SW, "uk", data), ["uk/m/f-physics.html"]);
  assert.ok(all.includes("uk/m/f-physics.html"));
});

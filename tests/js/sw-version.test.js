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
  for (const f of uk) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
});

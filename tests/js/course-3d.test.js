// node --test tests/js — assets/course-3d.js: the tree, layout and camera of the 3D course structure (pages/course-3d.html).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const C = require("../../assets/course-3d.js");

const labels = { course: "Course", core: "Tracks", electives: "Electives" };
const mod = (id, level) => ({ id, title: "T " + id, level, hours: 2, status: "published", url: "m/" + id + ".html" });
const small = { groups: [
  { id: "a", kind: "track", title: "A", level: "L1", goal: "g", modules: [mod("a1", "L1"), mod("a2", "L2")] },
  { id: "e", kind: "elective", title: "E", level: null, goal: null, modules: [mod("e1", "L3")] },
  { id: "z", kind: "elective", title: "Z", level: null, goal: null, modules: [] } ] };
const built = JSON.parse(fs.readFileSync(path.join(__dirname, "../../api/v1/curriculum.json"), "utf8"));

function allIds(root) { const s = new Set(); C.walk(root, (n) => s.add(n.id)); return s; }
function minGap(nodes, pos) {
  let min = Infinity;
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
    const a = pos[nodes[i].id], b = pos[nodes[j].id];
    min = Math.min(min, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
  }
  return min;
}

test("tree: course -> core and electives -> groups -> modules, with what the info panel shows", () => {
  const root = C.buildTree(small, labels);
  assert.deepStrictEqual(root.children.map((c) => [c.id, c.title]), [["core", "Tracks"], ["electives", "Electives"]]);
  const [core, el] = root.children;
  assert.deepStrictEqual(core.children.map((g) => g.id), ["g:a"]);
  assert.deepStrictEqual(el.children.map((g) => g.id), ["g:e", "g:z"]);
  const g = core.children[0], m = g.children[1];
  assert.strictEqual(g.url, "index.html#track-a");
  assert.deepStrictEqual([m.id, m.kind, m.title, m.level, m.hours, m.status, m.url, m.parent], ["m:a2", "module", "T a2", "L2", 2, "published", "m/a2.html", g]);
  assert.strictEqual(C.count(root), 3);
  assert.strictEqual(el.children[1].children.length, 0);   // an elective with only a capstone is a leaf
});

test("the built course: every module once, ids unique", () => {
  const root = C.buildTree(built, labels);
  const n = built.groups.reduce((s, g) => s + g.modules.length, 0);
  assert.ok(n > 100);
  assert.strictEqual(C.count(root), n);
  assert.strictEqual(allIds(root).size, 3 + built.groups.length + n);
});

test("collapsed by default: groups are visible, modules are not; expanding one group shows only its modules", () => {
  const root = C.buildTree(small, labels);
  const ex = C.defaultExpanded(root);
  assert.deepStrictEqual(C.visibleNodes(root, ex).map((n) => n.id), ["course", "core", "g:a", "electives", "g:e", "g:z"]);
  ex.add("g:a");
  assert.deepStrictEqual(C.visibleNodes(root, ex).map((n) => n.id), ["course", "core", "g:a", "m:a1", "m:a2", "electives", "g:e", "g:z"]);
  ex.delete("core");   // a collapsed branch hides its expanded groups too
  assert.deepStrictEqual(C.visibleNodes(root, ex).map((n) => n.id), ["course", "core", "electives", "g:e", "g:z"]);
});

test("layout: a position for every visible node and only for them, children below parents, nothing overlaps", () => {
  const root = C.buildTree(built, labels);
  const states = [C.defaultExpanded(root), allIds(root), new Set([...C.defaultExpanded(root), "g:autonomy", "g:inav"])];
  for (const ex of states) {
    const nodes = C.visibleNodes(root, ex), pos = C.layout(root, ex);
    assert.deepStrictEqual(Object.keys(pos).sort(), nodes.map((n) => n.id).sort());
    for (const n of nodes) {
      assert.ok(pos[n.id].every(Number.isFinite), n.id);
      if (n.parent) assert.ok(pos[n.id][1] < pos[n.parent.id][1], n.id + " is not below its parent");
    }
    assert.ok(minGap(nodes, pos) > 1.5, "nodes closer than 1.5: " + minGap(nodes, pos));
  }
});

test("camera: the target projects to the centre, fit() keeps every node inside the view", () => {
  const root = C.buildTree(built, labels);
  for (const [w, h] of [[320, 480], [1280, 720]]) {
    for (const ex of [C.defaultExpanded(root), allIds(root)]) {
      const pts = Object.values(C.layout(root, ex));
      const cam = Object.assign({ yaw: 0.6, pitch: 0.35 }, C.fit(pts, { yaw: 0.6, pitch: 0.35 }, w, h));
      const c = C.project(cam.target, cam, w, h);
      assert.ok(Math.abs(c.x - w / 2) < 1e-6 && Math.abs(c.y - h / 2) < 1e-6);
      for (const p of pts) {
        const s = C.project(p, cam, w, h);
        assert.ok(s && s.x >= 0 && s.x <= w && s.y >= 0 && s.y <= h, "outside the view: " + JSON.stringify(s));
      }
      // and not from far away: something reaches the margin kept for labels and buttons
      const used = Math.max(...pts.map((p) => { const s = C.project(p, cam, w, h); return Math.max(Math.abs(s.x - w / 2) / (w / 2), Math.abs(s.y - h / 2) / (h / 2)); }));
      assert.ok(used > 0.45, "the scene uses only " + used.toFixed(2) + " of the view");
    }
  }
  assert.strictEqual(C.project([0, 0, -100], { yaw: 0, pitch: 0, dist: 10, target: [0, 0, 0] }, 100, 100), null);   // behind the camera
});

test("floor sits half a level below the lowest node; colour mixing for light and shade", () => {
  assert.strictEqual(C.floorY([[0, 0, 0], [1, -6, 2], [3, -12.4, 1]]), -15.4);
  assert.strictEqual(C.floorY([]), -3);
  assert.deepStrictEqual(C.mix([100, 200, 0], [255, 255, 255], 0.5), [178, 228, 128]);
  assert.deepStrictEqual(C.mix([100, 200, 0], [0, 0, 0], 1), [0, 0, 0]);
  assert.deepStrictEqual(C.mix([10, 20, 30], [0, 0, 0], 0), [10, 20, 30]);
});

test("focus: opening a node folds the other open branches; the rest of the tree turns to ghosts", () => {
  const root = C.buildTree(small, labels), byId = {};
  C.walk(root, (n) => { byId[n.id] = n; });
  const expanded = C.defaultExpanded(root);
  expanded.add("g:e"); expanded.add("g:z");
  C.openAlone(byId["g:e"], expanded);
  assert.ok(expanded.has("g:e") && !expanded.has("g:z"));   // the sibling folds
  assert.ok(expanded.has("core") && expanded.has("electives"));   // other levels stay as they were
  const r = C.roles(root, byId["g:e"]);
  const by = (role) => Object.keys(r).filter((id) => r[id] === role).sort();
  assert.deepStrictEqual(by("ghost"), ["core", "g:a", "g:z", "m:a1", "m:a2"]);
  assert.deepStrictEqual(by("path"), ["course", "electives"]);
  assert.deepStrictEqual(by("focus"), ["g:e", "m:e1"]);
  assert.ok(Object.values(C.roles(root, null)).every((x) => x === "focus"));
  C.openAlone(byId["g:a"], expanded);   // a group in the other branch: the open one there folds too
  assert.ok(expanded.has("g:a") && !expanded.has("g:e") && expanded.has("electives"));
  C.openAlone(byId["core"], expanded);   // a branch: the other branch and all its groups fold
  assert.ok(!expanded.has("electives") && !expanded.has("g:e"));
});

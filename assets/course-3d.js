/*
 * Course structure in 3D (pages/course-3d.html): pure functions, unit-tested in tests/js/course-3d.test.js; the page
 * code is assets/course-3d-page.js. No dependencies: the scene is a perspective projection drawn on a 2D canvas,
 * like assets/widgets/attitude-3d.js.
 *
 *   buildTree(curriculum, labels)   api/v1/curriculum.json -> course -> {core, electives} -> groups -> modules;
 *                                   node = {id, kind, title, children, parent, ...}; ids: "course", "core",
 *                                   "electives", "g:<group id>", "m:<module id>"
 *   defaultExpanded(root)           Set of ids open at start: the course and its two branches (groups collapsed)
 *   visibleNodes(root, expanded)    nodes reachable through expanded ancestors, parents first
 *   layout(root, expanded)          {id: [x, y, z]} of the visible nodes: a cone tree (children on a ring one level
 *                                   below the parent), modules as a helix hanging under their group
 *   project(p, cam, w, h)           world point -> {x, y, z (depth), f (pixels per unit at that depth)} or null
 *   fit(points, cam, w, h)          camera target and the nearest distance that shows all points at cam's yaw and pitch
 *   floorY(points)                  height of the floor under the scene: a little below the lowest node
 *   mix(rgb, to, k)                 [r, g, b] moved k (0..1) of the way towards `to`: light and shade of the spheres
 *   openAlone(node, expanded)       opens `node` and folds every other node at its depth or deeper, in place
 *   roles(root, focus)              id -> "focus" (the opened node and its subtree), "path" (its ancestors) or "ghost";
 *                                   with no focus every node is "focus"
 */
(function () {
  "use strict";

  var LEVEL = 6;          // vertical distance between tree levels
  var LEAF = 2.2;         // footprint radius of a node without visible children
  var HELIX_R = 1.8, HELIX_STEP = 0.8, HELIX_TURN = Math.PI / 3, HELIX_TOP = 2.4;
  var FOV = 0.9;          // vertical field of view, radians

  function buildTree(curriculum, labels) {
    var root = { id: "course", kind: "course", title: labels.course, children: [], parent: null };
    var core = { id: "core", kind: "branch", title: labels.core, children: [], parent: root };
    var electives = { id: "electives", kind: "branch", title: labels.electives, children: [], parent: root };
    root.children = [core, electives];
    (curriculum.groups || []).forEach(function (g) {
      var branch = g.kind === "elective" ? electives : core;
      var group = { id: "g:" + g.id, kind: "group", groupKind: g.kind, title: g.title, level: g.level || "",
                    goal: g.goal || "", url: "index.html#track-" + g.id, children: [], parent: branch };
      group.children = (g.modules || []).map(function (m) {
        return { id: "m:" + m.id, kind: "module", title: m.title, level: m.level || "", hours: m.hours,
                 status: m.status, url: m.url, children: [], parent: group };
      });
      branch.children.push(group);
    });
    return root;
  }

  function walk(node, fn) { fn(node); node.children.forEach(function (c) { walk(c, fn); }); }

  function count(node) {   // modules under a node
    var n = 0;
    walk(node, function (x) { if (x.kind === "module") n++; });
    return n;
  }

  function defaultExpanded(root) {
    var s = new Set([root.id]);
    root.children.forEach(function (c) { s.add(c.id); });
    return s;
  }

  function visibleNodes(root, expanded) {
    var out = [];
    (function go(n) { out.push(n); if (expanded.has(n.id)) n.children.forEach(go); })(root);
    return out;
  }

  function layout(root, expanded) {
    var pos = {};
    function open(n) { return expanded.has(n.id) && n.children.length > 0; }
    function size(n) {     // footprint radius of the visible subtree, seen from above
      if (!open(n)) return LEAF;
      if (n.kind === "group") return HELIX_R + LEAF;
      var s = n.children.map(size);
      n._s = s;
      n._r = s.length === 1 ? 0 : Math.max(1.1 * s.reduce(function (a, b) { return a + b; }, 0) / Math.PI, 1.2 * Math.max.apply(null, s));
      return n._r + Math.max.apply(null, s);
    }
    function place(n, x, y, z, turn) {
      pos[n.id] = [x, y, z];
      if (!open(n)) return;
      if (n.kind === "group") {
        n.children.forEach(function (c, i) {
          var a = turn + i * HELIX_TURN;
          pos[c.id] = [x + HELIX_R * Math.cos(a), y - HELIX_TOP - i * HELIX_STEP, z + HELIX_R * Math.sin(a)];
        });
        return;
      }
      var total = n._s.reduce(function (a, b) { return a + b; }, 0), a = turn;
      n.children.forEach(function (c, i) {
        var share = 2 * Math.PI * n._s[i] / total;   // a wider subtree gets a wider slice of the ring
        var mid = a + share / 2;
        place(c, x + n._r * Math.cos(mid), y - LEVEL, z + n._r * Math.sin(mid), mid);
        a += share;
      });
    }
    size(root);
    place(root, 0, 0, 0, 0);
    return pos;
  }

  // Camera: orbits cam.target at cam.dist; yaw turns around the vertical axis, pitch tilts the view down.
  function toCamera(p, cam) {
    var x = p[0] - cam.target[0], y = p[1] - cam.target[1], z = p[2] - cam.target[2];
    var cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    var x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
    return [x1, y * cp + z1 * sp, -y * sp + z1 * cp + cam.dist];
  }

  function focal(h) { return h / 2 / Math.tan(FOV / 2); }

  function project(p, cam, w, h) {
    var c = toCamera(p, cam);
    if (c[2] < 0.5) return null;   // behind the camera or too close to draw
    var f = focal(h) / c[2];
    return { x: w / 2 + c[0] * f, y: h / 2 - c[1] * f, z: c[2], f: f };
  }

  function fit(points, cam, w, h) {
    var lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    points.forEach(function (p) { for (var i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); } });
    var view = { yaw: cam.yaw, pitch: cam.pitch, dist: 0, target: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2] };
    // margins in pixels: labels need room at the sides, the buttons at the top
    var halfW = Math.max(w / 2 - Math.min(110, w * 0.25), 20), halfH = Math.max(h / 2 - 56, 20), f = focal(h), dist = 4;
    points.forEach(function (p) {   // the nearest distance at which this point is still inside the margins
      var c = toCamera(p, view);
      dist = Math.max(dist, Math.abs(c[0]) * f / halfW - c[2], Math.abs(c[1]) * f / halfH - c[2]);
    });
    return { target: view.target, dist: dist };
  }

  function floorY(points) {
    var lo = Infinity;
    points.forEach(function (p) { lo = Math.min(lo, p[1]); });
    return (lo === Infinity ? 0 : lo) - LEVEL * 0.5;
  }

  function mix(rgb, to, k) {
    return rgb.map(function (c, i) { return Math.round(c + (to[i] - c) * k); });
  }

  function depth(n) { var d = 0; for (var a = n.parent; a; a = a.parent) d++; return d; }

  function openAlone(node, expanded) {   // folds every other node at node's depth or deeper, in either branch
    expanded.add(node.id);
    var top = node; while (top.parent) top = top.parent;
    var keep = new Set(), d = depth(node);
    walk(node, function (x) { keep.add(x.id); });
    walk(top, function (x) { if (!keep.has(x.id) && depth(x) >= d) expanded.delete(x.id); });
  }

  function roles(root, focus) {   // "focus" for the opened node and all inside it, "path" above it, "ghost" for the rest
    var out = {};
    walk(root, function (x) { out[x.id] = focus ? "ghost" : "focus"; });
    if (!focus) return out;
    walk(focus, function (x) { out[x.id] = "focus"; });
    for (var a = focus.parent; a; a = a.parent) out[a.id] = "path";
    return out;
  }

  var api = { buildTree: buildTree, walk: walk, count: count, defaultExpanded: defaultExpanded, visibleNodes: visibleNodes,
              layout: layout, project: project, fit: fit, toCamera: toCamera, focal: focal,
              floorY: floorY, mix: mix, openAlone: openAlone, roles: roles };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.UAVCourse3D = api;
})();

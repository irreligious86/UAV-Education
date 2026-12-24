/*
 * pages/course-3d.html: the course structure as a 3D tree (course -> tracks and electives -> groups -> modules) on a
 * 2D canvas. Data: api/v1/curriculum.json; tree, layout and camera maths: assets/course-3d.js. Branches collapse and
 * expand on a tap; the <details> tree under the scene (written by the build, works without scripts) shows the same
 * structure and follows the same open/closed state. Depth cues: lit spheres (pre-drawn sprites), a floor grid with
 * the nodes' shadows, edges thinner and dimmer with distance, a halo on the selected node.
 * Two levels of detail (Alex 23 Dec). RICH, a computer with a mouse: the scene lives — stars behind it, nodes float a
 * little, closed branches breathe, sparks run along the edges, soft shadows, a node grows under the pointer, a ripple
 * on the selected one; it runs only while the scene is on screen. Otherwise (phones, reduced motion): drawn on demand,
 * nothing moves unless the visitor moves it, so it costs no battery; new nodes still grow in and a flick keeps turning.
 */
var T = (typeof window !== "undefined" && window.T) || function (s, v) { return v ? s.replace(/\{(\w+)\}/g, function (m, k) { return k in v ? v[k] : m; }) : s; };
(function () {
  "use strict";
  var C = window.UAVCourse3D;
  var stage = document.querySelector("[data-c3d]");
  var canvas = stage && stage.querySelector("canvas");
  var ctx = canvas && canvas.getContext && canvas.getContext("2d");
  if (!ctx) return;   // the <details> tree stays
  var base = document.body.getAttribute("data-base") || "../";
  var info = stage.querySelector("[data-c3d-info]");
  var fullBtn = stage.querySelector('[data-c3d-act="full"]');
  var reduce = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  var RICH = !reduce && !!(window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches) &&
    Math.min(screen.width, screen.height) >= 700 && (navigator.hardwareConcurrency || 4) >= 4;
  var onScreen = true, hover = null, over = false, clock = 0;
  var sc = {}, hv = {};                    // per node: grow-in scale 0..1, hover 0..1
  var STARS = [];
  if (RICH) for (var si = 0; si < 140; si++) STARS.push([Math.random(), Math.random(), 0.2 + Math.random() * 0.8, Math.random() * 6.28]);
  function phase(id) { var h = 0; for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 6283; return h / 1000; }
  function alive() { return RICH && onScreen && !document.hidden; }

  var YAW = 0.5, PITCH = 0.45;
  var RADIUS = { course: 0.75, branch: 0.6, group: 0.5, module: 0.3 };   // world units
  var root, byId = {}, expanded, selected = null;
  var pos = {}, goal = {};                 // current (animated) and target positions of the visible nodes
  var cam = { yaw: YAW, pitch: PITCH, dist: 40, target: [0, 0, 0] }, camGoal = null;
  var W = 0, H = 0, hits = [], frame = 0, last = 0, colors = null, sprites = {};
  var spin = null;                         // {vx, vy} px per ms left over from a flick, slowly dying out
  // Focus (Alex, 22 Dec): opening a node folds every other open branch; the rest of the tree turns into faint ghosts
  // while the opened node and everything in it are drawn bright, in colour and with a glow: the accent is inside the
  // box that was opened. op = current opacity per node, opGoal = target, role = "focus" | "path" | "ghost".
  var OPACITY = { focus: 1, path: 0.4, ghost: 0.1 }, focus = null, op = {}, opGoal = {}, role = {};
  function ratio() { return Math.min(window.devicePixelRatio || 1, 2); }   // sharper than 2x costs fill rate, not detail

  // ------------------------------------------------------------------ theme
  function readColors() {
    var css = getComputedStyle(document.documentElement);
    function tok(name, fallback) { return css.getPropertyValue(name).trim() || fallback; }
    colors = { ink: tok("--gc-ink", "#e6ebe4"), muted: tok("--gc-ink-muted", "#8a948a"), line: tok("--gc-line", "#2a332b"),
               bg: tok("--gc-surface-000", "#0b0f14"), surface: tok("--gc-surface-100", "#141a20"), accent: tok("--gc-accent-hud", "#9be564"),
               L1: tok("--gc-accent-hud", "#9be564"), L2: tok("--gc-signal-cyan", "#5ad0ff"), L3: tok("--gc-signal-amber", "#ffb547"),
               L4: tok("--gc-signal-red", "#ff5d5d"), font: tok("--gc-font-sans", "sans-serif") };
    sprites = {};
  }
  var probe = document.createElement("canvas").getContext("2d");
  function rgb(color) {   // any CSS colour -> [r, g, b], through a 1x1 canvas
    probe.clearRect(0, 0, 1, 1); probe.fillStyle = "#000"; probe.fillStyle = color; probe.fillRect(0, 0, 1, 1);
    var d = probe.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2]];
  }
  function css(c, a) { return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + (a == null ? 1 : a) + ")"; }
  // A lit sphere (light from the upper left) or a soft glow, drawn once per colour at 64 px and scaled with drawImage:
  // one gradient per colour instead of one per node per frame.
  function sprite(color, glow) {
    var key = (glow === "shadow" ? "h" : glow ? "g" : "s") + color;
    if (sprites[key]) return sprites[key];
    var c = document.createElement("canvas"); c.width = c.height = 64;
    var g = c.getContext("2d"), base = rgb(color), grad;
    if (glow === "shadow") {   // a soft contact shadow, stretched into an ellipse on the floor
      grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, "rgba(0,0,0,.6)"); grad.addColorStop(0.5, "rgba(0,0,0,.28)"); grad.addColorStop(1, "rgba(0,0,0,0)");
    } else if (glow) {
      grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, css(base, 0.55)); grad.addColorStop(0.45, css(base, 0.18)); grad.addColorStop(1, css(base, 0));
    } else {
      grad = g.createRadialGradient(22, 20, 1, 30, 30, 32);
      // the night sortie theme keeps every light red: its highlight brightens the colour's own hue instead of adding white
      var night = document.documentElement.getAttribute("data-theme") === "night-ops", top = Math.max(1, base[0], base[1], base[2]);
      var light = night ? base.map(function (c) { return Math.round(c * 255 / top); }) : [255, 255, 255];
      grad.addColorStop(0, css(C.mix(base, light, 0.65)));
      grad.addColorStop(0.3, css(base));
      grad.addColorStop(0.85, css(C.mix(base, [0, 0, 0], 0.55)));
      grad.addColorStop(1, css(C.mix(base, [0, 0, 0], 0.75)));
    }
    g.fillStyle = grad; g.beginPath(); g.arc(32, 32, 32, 0, Math.PI * 2); g.fill();
    if (!glow) {   // volume: a rim of reflected light on the dark side and a small hard highlight
      g.save(); g.beginPath(); g.arc(32, 32, 32, 0, Math.PI * 2); g.clip();
      var rim = g.createRadialGradient(26, 24, 24, 32, 32, 33);
      rim.addColorStop(0, css(base, 0)); rim.addColorStop(0.86, css(base, 0)); rim.addColorStop(1, css(C.mix(base, light, 0.5), 0.55));
      g.fillStyle = rim; g.fillRect(0, 0, 64, 64);
      var spec = g.createRadialGradient(21, 18, 0, 21, 18, 9);
      spec.addColorStop(0, css(light, 0.9)); spec.addColorStop(1, css(light, 0));
      g.fillStyle = spec; g.fillRect(0, 0, 64, 64);
      g.restore();
    }
    return (sprites[key] = c);
  }

  // ------------------------------------------------------------------ state
  function relayout(refit) {
    goal = C.layout(root, expanded);
    var next = {};
    Object.keys(goal).forEach(function (id) {   // a node that just appeared grows out of its parent
      var from = pos[id] || (byId[id].parent && pos[byId[id].parent.id]) || goal[id];
      next[id] = reduce ? goal[id].slice() : from.slice();
    });
    pos = next;
    var nextOp = {};
    role = C.roles(root, focus);
    opGoal = {};
    Object.keys(goal).forEach(function (id) {
      opGoal[id] = OPACITY[role[id]];
      nextOp[id] = reduce || !(id in op) ? opGoal[id] : op[id];   // a node that just appeared takes its look at once
    });
    op = nextOp;
    var nextSc = {}, nextHv = {};
    Object.keys(goal).forEach(function (id) { nextSc[id] = id in sc ? sc[id] : (reduce ? 1 : 0); nextHv[id] = hv[id] || 0; });
    sc = nextSc; hv = nextHv;
    if (selected && !goal[selected]) select(null);
    if (refit && W) { camGoal = C.fit(Object.keys(goal).map(function (id) { return goal[id]; }), cam, W, H); if (reduce) settleCamera(); }
    kick();
  }
  function settleCamera() { if (camGoal) { cam.dist = camGoal.dist; cam.target = camGoal.target.slice(); camGoal = null; } }

  function setExpanded(id, open) {
    if (expanded.has(id) === open) return;
    var n = byId[id];
    if (open) { C.openAlone(n, expanded); focus = n; }   // the siblings fold; the rest fades
    else {
      expanded.delete(id);
      for (var a = focus; a; a = a.parent) if (a === n) { focus = null; break; }   // folding the focus (or above it) clears it
    }
    syncTree();
    relayout(true);
  }
  function setAll(open) {
    expanded = C.defaultExpanded(root);
    focus = null;
    if (open) C.walk(root, function (n) { if (n.children.length) expanded.add(n.id); });
    syncTree();
    relayout(true);
  }
  function syncTree() {
    document.querySelectorAll("details[data-c3d-node]").forEach(function (d) { d.open = expanded.has(d.getAttribute("data-c3d-node")); });
  }

  // ------------------------------------------------------------------ drawing
  function kick() { if (!frame) frame = requestAnimationFrame(tick); }
  function tick(now) {
    frame = 0;
    var k = 1 - Math.exp(-Math.min(now - last, 32) / 90), moving = false;
    last = now;
    function ease(cur, to, eps) {   // one step towards `to`; sets `moving` until it gets there
      var d = to - cur;
      if (Math.abs(d) <= eps) return to;
      moving = true;
      return cur + d * k;
    }
    Object.keys(goal).forEach(function (id) {
      for (var i = 0; i < 3; i++) pos[id][i] = ease(pos[id][i], goal[id][i], 0.01);
      op[id] = ease(op[id], opGoal[id], 0.01);
      sc[id] = ease(sc[id], 1, 0.01);
      hv[id] = ease(hv[id], id === hover ? 1 : 0, 0.02);
    });
    clock = now;
    if (alive() && !over && !selected && !ptrs.size && !spin) cam.yaw += Math.min(now - (tick.t || now), 32) * 0.00003;   // idle: a slow turn
    tick.t = now;
    if (spin) {   // a flick: keep orbiting with the release speed, losing it over a quarter of a second
      var dt = Math.min(now - (spin.t || now), 32);
      spin.t = now;
      orbit(spin.vx * dt, spin.vy * dt);
      var decay = Math.exp(-dt / 250);
      spin.vx *= decay; spin.vy *= decay;
      if (Math.abs(spin.vx) + Math.abs(spin.vy) < 0.02) spin = null; else moving = true;
    }
    if (camGoal) {
      var nodesMoving = moving; moving = false;
      for (var i = 0; i < 3; i++) cam.target[i] = ease(cam.target[i], camGoal.target[i], 0.01);
      cam.dist = ease(cam.dist, camGoal.dist, 0.05);
      if (!moving) camGoal = null;
      moving = moving || nodesMoving;
    }
    draw();
    if (moving || alive()) kick();
  }

  function resize() {
    var w = canvas.clientWidth, h = canvas.clientHeight, dpr = ratio();
    if (!w || !h) return;
    W = w; H = h; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    if (root) { camGoal = C.fit(Object.keys(goal).map(function (id) { return goal[id]; }), cam, W, H); settleCamera(); }
    draw();
  }

  function label(n) {
    var t = n.title.length > 36 ? n.title.slice(0, 35) + "…" : n.title;
    // a closed branch says how many lessons it holds (they are all there, folded); the count first: the end may be cut
    if (n.kind === "course") return t + " · " + T("уроков: {n}", { n: C.count(n) });
    return n.children.length && !expanded.has(n.id) ? T("{n} ур.", { n: C.count(n) }) + " · " + t : t;
  }

  function draw() {
    if (!root || !W) return;
    var dpr = ratio();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    var nodes = C.visibleNodes(root, expanded), scr = {}, live = alive(), t = clock / 1000;
    if (live) {   // stars behind the scene: they slide with the turn of the camera, the far ones slower, and twinkle
      ctx.fillStyle = colors.ink;
      STARS.forEach(function (st) {
        var x = (((st[0] - cam.yaw * 0.12 * st[2]) % 1) + 1) % 1 * W, y = (((st[1] + cam.pitch * 0.1 * st[2]) % 1) + 1) % 1 * H;
        ctx.globalAlpha = (0.12 + 0.3 * st[2]) * (0.6 + 0.4 * Math.sin(t * 1.3 + st[3]));
        var d = st[2] > 0.8 ? 2 : 1;
        ctx.fillRect(x, y, d, d);
      });
    }
    function at3(n) {   // where a node is drawn: it floats a little on a live scene
      var p = pos[n.id];
      return live && n.kind !== "course" ? [p[0], p[1] + Math.sin(t * 0.9 + phase(n.id)) * (n.kind === "module" ? 0.1 : 0.16), p[2]] : p;
    }
    nodes.forEach(function (n) { scr[n.id] = C.project(at3(n), cam, W, H); });
    function fade(z) { return Math.max(0.35, Math.min(1, cam.dist / z)); }   // far nodes are dimmer

    // floor: a grid under the lowest node, fading out with distance, and every node's shadow straight below it
    var floor = C.floorY(nodes.map(function (n) { return pos[n.id]; }));
    if (cam.pitch > 0.05) {   // seen from above only; from below the floor would hide the tree
      var step = 4, span = 12, cx = Math.round(cam.target[0] / step) * step, cz = Math.round(cam.target[2] / step) * step;
      ctx.strokeStyle = colors.line; ctx.lineWidth = 1;
      for (var axis = 0; axis < 2; axis++) for (var i = -span; i <= span; i++) {
        // one path per grid line, cut where a piece falls behind the camera; dimmer the further the line runs
        var prev = null, zs = 0, nz = 0;
        ctx.beginPath();
        for (var j = -span; j <= span; j += 4) {
          var u = i * step, v = j * step;
          var pt = C.project(axis ? [cx + u, floor, cz + v] : [cx + v, floor, cz + u], cam, W, H);
          if (pt) { if (prev) ctx.lineTo(pt.x, pt.y); else ctx.moveTo(pt.x, pt.y); zs += pt.z; nz++; }
          prev = pt;
        }
        ctx.globalAlpha = nz ? 0.45 * Math.max(0, 1 - zs / nz / (cam.dist * 2.2)) : 0;
        ctx.stroke();
      }
      // shadows in four strengths, one path each: a couple of hundred small ellipses cost four fills, not two hundred
      var shade = [[], [], [], []];
      nodes.forEach(function (n) {
        var p = pos[n.id], sh = C.project([p[0], floor, p[2]], cam, W, H);
        if (!sh || op[n.id] < 0.5) return;   // ghosts cast no shadow
        var h = p[1] - floor, rx = Math.min(Math.max(RADIUS[n.kind] * sh.f * (1 + h * 0.04), 1.5), 28);   // higher: wider and fainter; capped, or a node near the lens drops a grey blob
        var k = Math.max(0.15, 1 - h / 40) * fade(sh.z) * op[n.id];
        shade[Math.min(3, Math.floor(k * 4))].push([sh.x, sh.y, rx, Math.max(rx * Math.sin(cam.pitch), 0.8)]);
      });
      ctx.fillStyle = "#000";
      var soft = RICH && sprite("#000", "shadow");
      shade.forEach(function (list, b) {
        if (!list.length) return;
        if (soft) {   // blurred shadows: one sprite per node, fine with a desktop GPU
          ctx.globalAlpha = 0.75 * (b + 0.5) / 4;
          list.forEach(function (e) { ctx.drawImage(soft, e[0] - e[2] * 1.5, e[1] - e[3] * 1.5, e[2] * 3, e[3] * 3); });
          return;
        }
        ctx.globalAlpha = 0.3 * (b + 0.5) / 4;
        ctx.beginPath();
        list.forEach(function (e) { ctx.moveTo(e[0] + e[2], e[1]); ctx.ellipse(e[0], e[1], e[2], e[3], 0, 0, Math.PI * 2); });
        ctx.fill();
      });
    }

    // edges: parent -> child, thinner and dimmer further away; the modules of a group hang on a vertical spine under it.
    // Batched by strength and width, so a fully open tree is a few dozen strokes, not hundreds.
    var batch = {};
    function edge(a, b, alpha, w, hot) {   // hot: inside the opened node, drawn in the accent colour
      if (!a || !b) return;
      var key = Math.round(alpha * 8) + ":" + Math.round(w * 2) + ":" + (hot ? 1 : 0);
      (batch[key] = batch[key] || []).push(a.x, a.y, b.x, b.y);
    }
    function width(s) { return Math.max(0.6, Math.min(2.5, s.f * 0.06)); }
    nodes.forEach(function (n) {
      var p = n.parent, a = scr[n.id];
      if (!p || !a) return;
      var o = op[n.id], hot = focus && role[n.id] === "focus" && role[p.id] === "focus";
      if (n.kind !== "module") return edge(scr[p.id], a, 0.7 * fade(a.z) * o, width(a), hot);
      var pp = pos[p.id], on = C.project([pp[0], pos[n.id][1], pp[2]], cam, W, H);
      edge(on, a, (hot ? 0.8 : 0.55) * fade(a.z) * o, width(a) * 0.7, hot);
      if (n === p.children[p.children.length - 1]) edge(scr[p.id], on, 0.7 * fade(a.z) * o, width(a), hot);
    });
    Object.keys(batch).forEach(function (key) {
      var k = key.split(":"), xy = batch[key];
      ctx.globalAlpha = k[0] / 8; ctx.lineWidth = k[1] / 2; ctx.strokeStyle = k[2] === "1" ? colors.accent : colors.muted;
      if (RICH && k[2] === "1") { ctx.shadowColor = colors.accent; ctx.shadowBlur = 8; }   // the opened branch glows
      ctx.beginPath();
      for (var i = 0; i < xy.length; i += 4) { ctx.moveTo(xy[i], xy[i + 1]); ctx.lineTo(xy[i + 2], xy[i + 3]); }
      ctx.stroke();
      ctx.shadowBlur = 0;
    });
    if (live) {   // sparks run down the edges, from a parent to its child
      var spark = sprite(colors.accent, true);
      nodes.forEach(function (n) {
        var p = n.parent, a = p && scr[p.id], b = scr[n.id];
        if (!a || !b || op[n.id] < 0.5 || (n.kind === "module" && role[n.id] !== "focus")) return;
        if (n.kind === "module" && !focus) return;
        var f = (t * (n.kind === "module" ? 0.5 : 0.28) + phase(n.id)) % 1, size = Math.max(3, Math.min(9, b.f * 0.22));
        ctx.globalAlpha = Math.sin(f * Math.PI) * 0.9 * op[n.id];
        ctx.drawImage(spark, a.x + (b.x - a.x) * f - size, a.y + (b.y - a.y) * f - size, size * 2, size * 2);
      });
    }

    // nodes, far to near: lit spheres; a collapsed branch is solid, an open one dark with a ring
    hits = [];
    var order = nodes.filter(function (n) { return scr[n.id]; }).sort(function (a, b) { return scr[b.id].z - scr[a.id].z; });
    order.forEach(function (n) {
      var s = scr[n.id], mod = n.kind === "module", r = Math.max(RADIUS[n.kind] * s.f, mod ? 2.5 : 5);
      var grow = sc[n.id], pop = grow * (1 + 0.25 * Math.sin(grow * Math.PI));   // grows in with a small overshoot
      r *= pop * (1 + 0.28 * hv[n.id]);
      if (r < 0.5) return;
      var open = expanded.has(n.id), stroke = n.kind === "course" ? colors.accent : colors.ink;
      var fill = mod ? (colors[n.level.slice(0, 2)] || colors.muted) : n.children.length && !open ? stroke : colors.surface;
      var o = op[n.id], lit = focus && role[n.id] === "focus";
      if (lit && !mod) { fill = colors.accent; stroke = colors.accent; }
      if (n.id === selected || (n.kind === "course" && !focus) || (lit && !mod)) {
        ctx.globalAlpha = n.id === selected || lit ? 1 : 0.6;
        ctx.drawImage(sprite(colors.accent, true), s.x - r * 2.6, s.y - r * 2.6, r * 5.2, r * 5.2);
      } else if (lit) {   // a module of the opened node: a soft halo of its own level colour
        ctx.globalAlpha = 0.7 * o;
        ctx.drawImage(sprite(fill, true), s.x - r * 2, s.y - r * 2, r * 4, r * 4);
      }
      if (live && !mod && n.children.length && !open && o > 0.5) {   // a closed branch breathes: there is more inside
        var br = 0.5 + 0.5 * Math.sin(t * 2 + phase(n.id));
        ctx.globalAlpha = (0.18 + 0.3 * br) * o;
        ctx.drawImage(sprite(colors.accent, true), s.x - r * (1.9 + br * 0.5), s.y - r * (1.9 + br * 0.5), r * (3.8 + br), r * (3.8 + br));
      }
      if (hv[n.id] > 0.02 && n.id !== selected) {
        ctx.globalAlpha = 0.8 * hv[n.id];
        ctx.drawImage(sprite(mod ? fill : colors.accent, true), s.x - r * 2.2, s.y - r * 2.2, r * 4.4, r * 4.4);
      }
      ctx.globalAlpha = Math.min(1, fade(s.z) + 0.4 * hv[n.id]) * o;
      ctx.drawImage(sprite(fill, false), s.x - r, s.y - r, r * 2, r * 2);
      if (!mod) {
        if (open || !n.children.length) { ctx.lineWidth = 2; ctx.strokeStyle = stroke; ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.stroke(); }
        if (n.children.length && r >= 6) {   // "+" on a collapsed branch, "−" on an open one
          var g = r * 0.5;
          ctx.lineWidth = 2; ctx.strokeStyle = open && !lit ? stroke : colors.bg;   // on the lit (accent) sphere the sign is dark
          ctx.beginPath(); ctx.moveTo(s.x - g, s.y); ctx.lineTo(s.x + g, s.y);
          if (!open) { ctx.moveTo(s.x, s.y - g); ctx.lineTo(s.x, s.y + g); }
          ctx.stroke();
        }
      }
      if (n.id === selected) {
        ctx.globalAlpha = 1; ctx.lineWidth = 2; ctx.strokeStyle = colors.accent;
        ctx.beginPath(); ctx.arc(s.x, s.y, r + 4, 0, Math.PI * 2); ctx.stroke();
        if (live) {   // a ripple leaves the selected node
          var rp = (t * 0.7) % 1;
          ctx.globalAlpha = (1 - rp) * 0.7; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(s.x, s.y, r + 4 + rp * 18, 0, Math.PI * 2); ctx.stroke();
        }
      }
      hits.push({ id: n.id, x: s.x, y: s.y, r: r, z: s.z });
    });

    // labels: the selected node first, then branches, then modules, near to far. A label goes on the outer side of
    // its node (away from the parent), is cut to the room it has, and is left out where it would cover another one.
    var taken = [];
    function rank(n) { return (n.id === selected || n.id === hover ? 0 : n.kind === "module" ? 2 : 1) + (op[n.id] < 0.6 ? 3 : 0); }   // faded ones last
    function free(box) { return !taken.some(function (t) { return box[0] < t[0] + t[2] && t[0] < box[0] + box[2] && box[1] < t[1] + t[3] && t[1] < box[1] + box[3]; }); }
    ctx.textBaseline = "middle";
    order.slice().sort(function (a, b) { return rank(a) - rank(b) || scr[a.id].z - scr[b.id].z; }).forEach(function (n) {
      var s = scr[n.id], mod = n.kind === "module", sel = n.id === selected || n.id === hover, r = Math.max(RADIUS[n.kind] * s.f, mod ? 2.5 : 5) * (1 + 0.28 * hv[n.id]);
      if (sc[n.id] < 0.6) return;           // still growing in
      if (mod && r < 3.5 && !sel) return;   // too far to read anyway
      if (!sel && op[n.id] < (mod ? 0.6 : 0.3)) return;   // a ghost's label would only add noise
      var o = sel ? 1 : op[n.id], lit = focus && role[n.id] === "focus";
      ctx.font = (mod ? "12px " : "600 13px ") + colors.font;
      var ps = n.parent && scr[n.parent.id], right = !ps || s.x >= ps.x;
      [right, !right].some(function (toRight) {   // the outer side first, then the other one
        var room = toRight ? W - 4 - (s.x + r + 6) : s.x - r - 6 - 4;
        var text = label(n), tw = ctx.measureText(text).width;
        while (tw > room && text.length > 9) { text = text.slice(0, -2) + "…"; tw = ctx.measureText(text).width; }
        if (tw > room) return false;
        var x = toRight ? s.x + r + 6 : s.x - r - 6 - tw, box = [x - 3, s.y - 9, tw + 6, 18];
        if (!sel && !free(box)) return false;
        taken.push(box);
        ctx.globalAlpha = 0.8 * o; ctx.fillStyle = colors.bg; ctx.fillRect(box[0], box[1], box[2], box[3]);
        ctx.globalAlpha = sel ? 1 : Math.max(0.6, fade(s.z)) * o;
        ctx.fillStyle = mod && !sel && !lit ? colors.muted : colors.ink;
        ctx.fillText(text, x, s.y);
        return true;
      });
    });
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------------ info panel
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function select(id) {
    selected = id;
    info.hidden = !id;
    info.textContent = "";
    if (!id) return kick();
    var n = byId[id], mod = n.kind === "module";
    var close = el("button", "nb-tool c3d__close", "×"); close.type = "button"; close.setAttribute("aria-label", T("Закрыть"));
    close.addEventListener("click", function () { select(null); });
    info.appendChild(close);
    if (n.parent) info.appendChild(el("p", "gc-label gc-muted", n.parent.title));
    info.appendChild(el("p", "c3d__title", n.title));
    var tags = el("p", "c3d__tags");
    if (n.level) { var lv = el("span", "gc-tag", n.level); lv.title = T("Уровень"); tags.appendChild(lv); }
    if (mod && n.hours) tags.appendChild(el("span", "gc-tag", T("~{h} ч", { h: n.hours })));
    if (mod) tags.appendChild(el("span", "gc-tag", n.status === "published" ? T("опубликован") : n.status));
    else tags.appendChild(el("span", "gc-tag", T("Модулей: {n}", { n: C.count(n) })));
    info.appendChild(tags);
    if (n.goal) info.appendChild(el("p", "gc-muted c3d__goal", n.goal));
    var a = el("a", "", mod ? T("Открыть урок") : T("Открыть в курсе"));
    a.href = base + (n.url || "index.html");
    info.appendChild(a);
    kick();
  }

  // ------------------------------------------------------------------ pointer: orbit, pan, zoom, tap
  function pick(x, y, touch) {
    var best = null, bd = Infinity;
    hits.forEach(function (h) {
      var d = Math.hypot(h.x - x, h.y - y);
      if (d <= Math.max(h.r + 4, touch ? 22 : 12) && d < bd) { best = h; bd = d; }
    });
    return best && byId[best.id];
  }
  function tap(x, y, touch) {
    var n = pick(x, y, touch);
    if (!n) return select(null);
    select(n.id);
    if (n.children.length) setExpanded(n.id, !expanded.has(n.id));
  }
  function orbit(dx, dy) {
    cam.yaw -= dx * 0.008;
    cam.pitch = Math.max(-1.45, Math.min(1.45, cam.pitch + dy * 0.008));
  }
  function pan(dx, dy) {
    var f = C.focal(H) / cam.dist, cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    var right = [cy, 0, sy], up = [-sy * sp, cp, cy * sp];
    for (var i = 0; i < 3; i++) cam.target[i] += (-right[i] * dx + up[i] * dy) / f;
  }
  function zoom(factor) { cam.dist = Math.max(4, Math.min(600, cam.dist * factor)); }

  var ptrs = new Map(), moved = 0, multi = false, pinch = null, vel = {};
  function at(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener("pointerdown", function (e) {
    canvas.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, at(e));
    spin = null;
    if (ptrs.size === 1) { moved = 0; multi = false; vel = {}; } else { multi = true; pinch = null; }
  });
  canvas.addEventListener("pointermove", function (e) {
    var p = at(e), prev = ptrs.get(e.pointerId);
    if (!prev) {
      var hn = pick(p.x, p.y, false), hid = hn ? hn.id : null;
      canvas.style.cursor = hn ? "pointer" : "grab";
      if (e.pointerType === "mouse" && hid !== hover) { hover = hid; kick(); }
      return;
    }
    ptrs.set(e.pointerId, p);
    camGoal = null;
    if (ptrs.size === 1) {
      var dx = p.x - prev.x, dy = p.y - prev.y;
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved <= 6) return;
      var t = e.timeStamp || 0, dtm = Math.max(t - (vel.t || t - 16), 1);
      vel = { t: t, vx: dx / dtm, vy: dy / dtm, orbit: false };
      if (e.shiftKey || (e.buttons & 6)) pan(dx, dy); else { orbit(dx, dy); vel.orbit = true; }   // right or middle button, or Shift: pan
    } else if (ptrs.size === 2) {
      var pts = Array.from(ptrs.values());
      var now = { d: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      if (pinch) { if (now.d > 0) zoom(pinch.d / now.d); pan(now.x - pinch.x, now.y - pinch.y); }
      pinch = now;
    }
    kick();
  });
  function release(e) {
    var had = ptrs.delete(e.pointerId);
    pinch = null;
    if (had && e.type === "pointerup" && !multi && moved <= 6) { var p = at(e); tap(p.x, p.y, e.pointerType !== "mouse"); }
    else if (had && e.type === "pointerup" && !multi && vel.orbit && !reduce && (e.timeStamp || 0) - vel.t < 80) {
      spin = { vx: vel.vx, vy: vel.vy, t: 0 };   // a flick, not a drag that stopped before the finger lifted
      kick();
    }
  }
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("wheel", function (e) { e.preventDefault(); camGoal = null; zoom(Math.exp(e.deltaY * (e.deltaMode ? 0.05 : 0.0015))); kick(); }, { passive: false });
  canvas.addEventListener("contextmenu", function (e) { e.preventDefault(); });
  canvas.addEventListener("pointerenter", function () { over = true; });
  canvas.addEventListener("pointerleave", function () { over = false; if (hover) { hover = null; kick(); } });
  // the live scene rests while it is scrolled away or the tab is in the background
  if (RICH && window.IntersectionObserver) new IntersectionObserver(function (es) { onScreen = es[es.length - 1].isIntersecting; if (onScreen) kick(); }).observe(canvas);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) kick(); });

  // ------------------------------------------------------------------ full screen
  // The Fullscreen API where the browser has it for elements; elsewhere (iPhone Safari) the stage is fixed over the page.
  function nativeFull() { return (document.fullscreenElement || document.webkitFullscreenElement) === stage; }
  function isFull() { return nativeFull() || stage.classList.contains("c3d--full"); }
  function cssFull(on) {
    stage.classList.toggle("c3d--full", on);
    document.documentElement.classList.toggle("c3d-lock", on);
    showFull();
  }
  function showFull() {
    fullBtn.textContent = isFull() ? T("Выйти из полного экрана") : T("На весь экран");
    fullBtn.setAttribute("aria-pressed", isFull() ? "true" : "false");
  }
  function toggleFull() {
    if (nativeFull()) return (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    if (stage.classList.contains("c3d--full")) return cssFull(false);
    var req = stage.requestFullscreen || stage.webkitRequestFullscreen;
    if (!req) return cssFull(true);
    var p = req.call(stage);
    if (p && p.catch) p.catch(function () { cssFull(true); });
  }
  document.addEventListener("fullscreenchange", showFull);
  document.addEventListener("webkitfullscreenchange", showFull);
  document.addEventListener("keydown", function (e) {   // the browser itself leaves native full screen on Esc
    if (e.key !== "Escape") return;
    if (stage.classList.contains("c3d--full")) cssFull(false);
    else if (selected && !nativeFull()) select(null);
  });

  stage.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-c3d-act]");
    if (!b) return;
    var act = b.getAttribute("data-c3d-act");
    if (act === "full") toggleFull();
    else if (act === "expand") setAll(true);
    else if (act === "collapse") setAll(false);
    else if (act === "reset") { cam.yaw = YAW; cam.pitch = PITCH; relayout(true); }
  });

  // ------------------------------------------------------------------ start
  fetch(base + "api/v1/curriculum.json").then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (data) {
    root = C.buildTree(data, { course: T("Курс"), core: T("Треки"), electives: T("Элективы") });
    C.walk(root, function (n) { byId[n.id] = n; });
    expanded = C.defaultExpanded(root);
    readColors();
    stage.hidden = false;
    document.querySelectorAll("details[data-c3d-node]").forEach(function (d) {
      d.addEventListener("toggle", function () { setExpanded(d.getAttribute("data-c3d-node"), d.open); });
    });
    syncTree();
    relayout(false);
    resize();
    if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas); else window.addEventListener("resize", resize);
    // the scene takes its colours from the theme: repaint when the visitor picks another one
    new MutationObserver(function () { readColors(); kick(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  }).catch(function (e) {
    console.error(e);
    var err = document.querySelector("[data-c3d-error]"); if (err) err.hidden = false;
  });
})();

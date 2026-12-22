/*
 * pages/course-3d.html: the course structure as a 3D tree (course -> tracks and electives -> groups -> modules) on a
 * 2D canvas. Data: api/v1/curriculum.json; tree, layout and camera maths: assets/course-3d.js. Branches collapse and
 * expand on a tap; the <details> tree under the scene (written by the build, works without scripts) shows the same
 * structure and follows the same open/closed state. Drawn on demand: nothing moves unless the visitor moves it.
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

  var YAW = 0.5, PITCH = 0.45;
  var RADIUS = { course: 0.75, branch: 0.6, group: 0.5, module: 0.3 };   // world units
  var root, byId = {}, expanded, selected = null;
  var pos = {}, goal = {};                 // current (animated) and target positions of the visible nodes
  var cam = { yaw: YAW, pitch: PITCH, dist: 40, target: [0, 0, 0] }, camGoal = null;
  var W = 0, H = 0, hits = [], frame = 0, last = 0, colors = null;

  // ------------------------------------------------------------------ theme
  function readColors() {
    var css = getComputedStyle(document.documentElement);
    function tok(name, fallback) { return css.getPropertyValue(name).trim() || fallback; }
    colors = { ink: tok("--gc-ink", "#e6ebe4"), muted: tok("--gc-ink-muted", "#8a948a"), line: tok("--gc-line", "#2a332b"),
               bg: tok("--gc-surface-000", "#0b0f14"), surface: tok("--gc-surface-100", "#141a20"), accent: tok("--gc-accent-hud", "#9be564"),
               L1: tok("--gc-accent-hud", "#9be564"), L2: tok("--gc-signal-cyan", "#5ad0ff"), L3: tok("--gc-signal-amber", "#ffb547"),
               L4: tok("--gc-signal-red", "#ff5d5d"), font: tok("--gc-font-sans", "sans-serif") };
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
    if (selected && !goal[selected]) select(null);
    if (refit && W) { camGoal = C.fit(Object.keys(goal).map(function (id) { return goal[id]; }), cam, W, H); if (reduce) settleCamera(); }
    kick();
  }
  function settleCamera() { if (camGoal) { cam.dist = camGoal.dist; cam.target = camGoal.target.slice(); camGoal = null; } }

  function setExpanded(id, open) {
    if (expanded.has(id) === open) return;
    if (open) expanded.add(id); else expanded.delete(id);
    syncTree();
    relayout(true);
  }
  function setAll(open) {
    expanded = C.defaultExpanded(root);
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
    Object.keys(goal).forEach(function (id) { for (var i = 0; i < 3; i++) pos[id][i] = ease(pos[id][i], goal[id][i], 0.01); });
    if (camGoal) {
      var nodesMoving = moving; moving = false;
      for (var i = 0; i < 3; i++) cam.target[i] = ease(cam.target[i], camGoal.target[i], 0.01);
      cam.dist = ease(cam.dist, camGoal.dist, 0.05);
      if (!moving) camGoal = null;
      moving = moving || nodesMoving;
    }
    draw();
    if (moving) kick();
  }

  function resize() {
    var w = canvas.clientWidth, h = canvas.clientHeight, dpr = window.devicePixelRatio || 1;
    if (!w || !h) return;
    W = w; H = h; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    if (root) { camGoal = C.fit(Object.keys(goal).map(function (id) { return goal[id]; }), cam, W, H); settleCamera(); }
    draw();
  }

  function label(n) {
    var t = n.title.length > 36 ? n.title.slice(0, 35) + "…" : n.title;
    return n.children.length && !expanded.has(n.id) ? C.count(n) + " · " + t : t;   // the count first: the end may be cut
  }

  function draw() {
    if (!root || !W) return;
    var dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    var nodes = C.visibleNodes(root, expanded), scr = {};
    nodes.forEach(function (n) { scr[n.id] = C.project(pos[n.id], cam, W, H); });
    function fade(z) { return Math.max(0.35, Math.min(1, cam.dist / z)); }   // far nodes are dimmer
    function line(a, b, alpha) {
      if (!a || !b) return;
      ctx.globalAlpha = alpha; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }

    // edges: parent -> child; the modules of a group hang on a vertical spine under it
    ctx.strokeStyle = colors.muted; ctx.lineWidth = 1;
    nodes.forEach(function (n) {
      var p = n.parent, a = scr[n.id];
      if (!p || !a) return;
      if (n.kind !== "module") return line(scr[p.id], a, 0.7 * fade(a.z));
      var pp = pos[p.id], on = C.project([pp[0], pos[n.id][1], pp[2]], cam, W, H);
      line(on, a, 0.6 * fade(a.z));
      if (n === p.children[p.children.length - 1]) line(scr[p.id], on, 0.7 * fade(a.z));
    });

    // nodes, far to near
    hits = [];
    var order = nodes.filter(function (n) { return scr[n.id]; }).sort(function (a, b) { return scr[b.id].z - scr[a.id].z; });
    order.forEach(function (n) {
      var s = scr[n.id], mod = n.kind === "module", r = Math.max(RADIUS[n.kind] * s.f, mod ? 2.5 : 5);
      var open = expanded.has(n.id), stroke = n.kind === "course" ? colors.accent : colors.ink;
      ctx.globalAlpha = fade(s.z);
      ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.fillStyle = mod ? (colors[n.level.slice(0, 2)] || colors.muted) : n.children.length && !open ? stroke : colors.surface;
      ctx.fill();
      if (!mod) {
        ctx.lineWidth = 2; ctx.strokeStyle = stroke; ctx.stroke();
        if (n.children.length && r >= 6) {   // "+" on a collapsed branch, "−" on an open one
          var g = r * 0.5;
          ctx.strokeStyle = open ? stroke : colors.bg;
          ctx.beginPath(); ctx.moveTo(s.x - g, s.y); ctx.lineTo(s.x + g, s.y);
          if (!open) { ctx.moveTo(s.x, s.y - g); ctx.lineTo(s.x, s.y + g); }
          ctx.stroke();
        }
      }
      if (n.id === selected) {
        ctx.globalAlpha = 1; ctx.lineWidth = 2; ctx.strokeStyle = colors.accent;
        ctx.beginPath(); ctx.arc(s.x, s.y, r + 4, 0, Math.PI * 2); ctx.stroke();
      }
      hits.push({ id: n.id, x: s.x, y: s.y, r: r, z: s.z });
    });

    // labels: the selected node first, then branches, then modules, near to far. A label goes on the outer side of
    // its node (away from the parent), is cut to the room it has, and is left out where it would cover another one.
    var taken = [];
    function rank(n) { return n.id === selected ? 0 : n.kind === "module" ? 2 : 1; }
    function free(box) { return !taken.some(function (t) { return box[0] < t[0] + t[2] && t[0] < box[0] + box[2] && box[1] < t[1] + t[3] && t[1] < box[1] + box[3]; }); }
    ctx.textBaseline = "middle";
    order.slice().sort(function (a, b) { return rank(a) - rank(b) || scr[a.id].z - scr[b.id].z; }).forEach(function (n) {
      var s = scr[n.id], mod = n.kind === "module", sel = n.id === selected, r = Math.max(RADIUS[n.kind] * s.f, mod ? 2.5 : 5);
      if (mod && r < 3.5 && !sel) return;   // too far to read anyway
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
        ctx.globalAlpha = 0.8; ctx.fillStyle = colors.bg; ctx.fillRect(box[0], box[1], box[2], box[3]);
        ctx.globalAlpha = sel ? 1 : Math.max(0.6, fade(s.z));
        ctx.fillStyle = mod && !sel ? colors.muted : colors.ink;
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

  var ptrs = new Map(), moved = 0, multi = false, pinch = null;
  function at(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener("pointerdown", function (e) {
    canvas.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, at(e));
    if (ptrs.size === 1) { moved = 0; multi = false; } else { multi = true; pinch = null; }
  });
  canvas.addEventListener("pointermove", function (e) {
    var p = at(e), prev = ptrs.get(e.pointerId);
    if (!prev) { canvas.style.cursor = pick(p.x, p.y, false) ? "pointer" : "grab"; return; }
    ptrs.set(e.pointerId, p);
    camGoal = null;
    if (ptrs.size === 1) {
      var dx = p.x - prev.x, dy = p.y - prev.y;
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved <= 6) return;
      if (e.shiftKey || (e.buttons & 6)) pan(dx, dy); else orbit(dx, dy);   // right or middle button, or Shift: pan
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
  }
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("wheel", function (e) { e.preventDefault(); camGoal = null; zoom(Math.exp(e.deltaY * (e.deltaMode ? 0.05 : 0.0015))); kick(); }, { passive: false });
  canvas.addEventListener("contextmenu", function (e) { e.preventDefault(); });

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
    new MutationObserver(function () { readColors(); kick(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-skin"] });
  }).catch(function (e) {
    console.error(e);
    var err = document.querySelector("[data-c3d-error]"); if (err) err.hidden = false;
  });
})();

/*
 * Navigation helpers (scripts/build_site.py layout, render_module):
 *   - quick jump: "/" or Ctrl+K opens a dialog that finds a lesson or a path by its title (api/v1/nav.json);
 *   - lesson bar: reading progress, the contents list with the current section marked, and the two arrows,
 *     which follow the active firmware path when there is one (assets/app.js applyPathContext).
 * Without JS the buttons stay hidden and every link on the page still works.
 */
var T = (typeof window !== "undefined" && window.T) || function (s) { return s; };   // assets/i18n.js
(function () {
  "use strict";
  var base = document.body.getAttribute("data-base") || "";

  /* --- quick jump --------------------------------------------------------- */
  var dlg = null, input, list, items = null, hits = [], sel = 0;
  var Fw = window.UAVFw;   // assets/fw-filter.js: with a firmware chosen, lessons of the other firmwares go last, under a bar
  function foreign(it) { return !!Fw && Fw.isForeign(it[3], Fw.chosen()); }

  function esc(s) { return s.replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function norm(s) { return s.toLowerCase().replace(/ё/g, "е"); }

  function find(q) {
    var words = norm(q).split(/\s+/).filter(Boolean);
    if (!words.length) return items.filter(function (it) { return it[0].indexOf("path/") === 0; });
    var found = items.map(function (it) {
      var title = norm(it[1]), hay = title + " " + norm(it[2]) + " " + it[0], score = 0;
      for (var i = 0; i < words.length; i++) {
        var at = hay.indexOf(words[i]);
        if (at < 0) return null;
        score += title.indexOf(words[i]) === 0 ? 3 : (title.indexOf(words[i]) >= 0 ? 2 : 1);
      }
      return { it: it, score: score };
    }).filter(Boolean).sort(function (a, b) { return b.score - a.score; }).slice(0, 12).map(function (h) { return h.it; });
    return Fw ? Fw.foreignLast(found, function (it) { return it[3]; }, Fw.chosen()) : found;
  }

  function draw() {
    var q = input.value.trim();
    hits = items ? find(q) : [];
    sel = Math.min(sel, Math.max(hits.length - 1, 0));
    var others = hits.filter(foreign).length;
    var html = hits.map(function (it, i) {
      return (others && i === hits.length - others ? '<li class="quick__fw" role="presentation">' + T("Другие прошивки") + ": " + others + "</li>" : "") +
        '<li role="option" id="quick-' + i + '" aria-selected="' + (i === sel) + '"><a href="' + base + it[0] + '" tabindex="-1">' +
        '<span class="quick__where">' + esc(it[2]) + '</span><span>' + esc(it[1]) + "</span></a></li>";
    }).join("");
    // a first-time reader sees what the box is for: an empty field shows the paths, typing filters the lessons
    if (!q) html = '<li class="quick__intro" role="presentation">' + T("Начни вводить название урока — например, PID, GPS, failsafe. Пока поле пустое, ниже — пути обучения по прошивкам.") + "</li>" + html;
    else if (items && !hits.length) html = '<li class="quick__intro" role="presentation">' + T("Урока с таким названием нет — поищи по всему тексту курса:") + "</li>";
    if (q) html += '<li class="quick__all"><a href="' + base + "pages/search.html?q=" + encodeURIComponent(q) + '">' + T("Искать по всему тексту курса") + " →</a></li>";
    list.innerHTML = html;
    input.setAttribute("aria-activedescendant", hits.length ? "quick-" + sel : "");
  }

  function build() {
    dlg = document.createElement("dialog");
    dlg.className = "quick";
    dlg.setAttribute("aria-label", T("Быстрый переход"));
    dlg.innerHTML = '<div class="quick__head"><strong>' + T("Быстрый переход к уроку") + '</strong><p>' +
      T("Ищет по названиям уроков и путей и сразу открывает выбранный. Слово внутри текста уроков — на странице «Поиск».") + '</p></div>' +
      '<input class="quick__input" type="search" autocomplete="off" role="combobox" aria-expanded="true" aria-controls="quick-list" placeholder="' + T("Например: PID, failsafe, GPS") + '">' +
      '<ul class="quick__list" id="quick-list" role="listbox"></ul>' +
      '<p class="quick__hint gc-muted"><span class="quick__keys"><kbd>↑</kbd> <kbd>↓</kbd> ' + T("выбрать") + '</span><span class="quick__keys"><kbd>Enter</kbd> ' + T("открыть") +
      '</span><span class="quick__keys"><kbd>Esc</kbd> ' + T("закрыть") + '</span><a href="' + base + 'pages/search.html">' + T("Поиск по тексту") + ' →</a></p>';
    document.body.appendChild(dlg);
    input = dlg.querySelector("input"); list = dlg.querySelector("ul");
    input.addEventListener("input", function () { sel = 0; draw(); });
    input.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (hits.length) { sel = (sel + (e.key === "ArrowDown" ? 1 : hits.length - 1)) % hits.length; draw(); var cur = document.getElementById("quick-" + sel); if (cur) cur.scrollIntoView({ block: "nearest" }); }
      } else if (e.key === "Enter") {
        var a = hits.length ? document.getElementById("quick-" + sel).querySelector("a") : list.querySelector(".quick__all a");
        if (a) { e.preventDefault(); location.href = a.href; }
      }
    });
    dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });   // a click on the backdrop
    fetch(base + "api/v1/nav.json").then(function (r) { return r.json(); }).then(function (d) { items = d; draw(); }).catch(function () { items = []; });
  }

  function openQuick() {
    if (!dlg) build();
    if (dlg.open) return;
    input.value = ""; sel = 0;
    if (items) draw();
    dlg.showModal();
    input.focus();
  }

  if (window.HTMLDialogElement) {
    document.querySelectorAll("[data-quick-open]").forEach(function (b) { b.hidden = false; b.addEventListener("click", openQuick); });
    document.addEventListener("keydown", function (e) {
      var t = (e.composedPath && e.composedPath()[0]) || e.target;   // the real target, also inside a web component
      var typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
      var hot = (e.key === "k" && (e.ctrlKey || e.metaKey)) || (e.key === "/" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey);
      if (hot && !document.querySelector("dialog[open]")) { e.preventDefault(); openQuick(); }
    });
  }

  /* --- glossary filter: cards whose term or definition holds every typed word -------- */
  var gf = document.querySelector("[data-glossary-filter]");
  if (gf) {
    var cards = Array.prototype.slice.call(document.querySelectorAll(".glossary-entry"));
    var hay = cards.map(function (c) { return norm(c.textContent); });
    var count = document.querySelector("[data-glossary-count]");
    document.querySelector("[data-glossary-filter-wrap]").hidden = false;
    gf.addEventListener("input", function () {
      var words = norm(gf.value).split(/\s+/).filter(Boolean), shown = 0;
      cards.forEach(function (c, i) {
        var ok = words.every(function (w) { return hay[i].indexOf(w) >= 0; });
        c.hidden = !ok; if (ok) shown++;
      });
      count.textContent = words.length ? T("Найдено: {n}").replace("{n}", shown) : "";
    });
  }

  /* --- fails filter: cases whose text holds every typed word; their modules open, empty ones hide ---------- */
  var ff = document.querySelector("[data-fails-filter]");
  if (ff) {
    var fcards = Array.prototype.slice.call(document.querySelectorAll(".fail"));
    var fhay = fcards.map(function (c) { return norm(c.textContent + " " + c.closest(".fails__module").querySelector("summary").textContent); });
    var fmods = Array.prototype.slice.call(document.querySelectorAll(".fails__module"));
    var fgroups = Array.prototype.slice.call(document.querySelectorAll(".fails__group"));
    var fcount = document.querySelector("[data-fails-count]");
    var fall = document.querySelector("[data-fails-all]");
    document.querySelector("[data-fails-filter-wrap]").hidden = false;
    fall.hidden = false;
    fall.addEventListener("click", function () {
      var open = fall.getAttribute("data-open") !== "1";
      fmods.forEach(function (d) { d.open = open; });
      fall.setAttribute("data-open", open ? "1" : "0");
      fall.textContent = open ? T("Свернуть все") : T("Раскрыть все");
    });
    ff.addEventListener("input", function () {
      var words = norm(ff.value).split(/\s+/).filter(Boolean), shown = 0;
      fcards.forEach(function (c, i) {
        var ok = words.every(function (w) { return fhay[i].indexOf(w) >= 0; });
        c.hidden = !ok; if (ok) shown++;
      });
      fmods.forEach(function (d) {
        var any = d.querySelector(".fail:not([hidden])");
        d.hidden = !any; d.open = !!(words.length && any);
      });
      fgroups.forEach(function (g) { g.hidden = !g.querySelector(".fails__module:not([hidden])"); });
      fcount.textContent = words.length ? T("Найдено: {n}").replace("{n}", shown) : "";
    });
  }

  /* --- lesson bar --------------------------------------------------------- */
  var bar = document.querySelector("[data-lesson-bar]");
  if (!bar) return;

  // the arrows follow the pager the reader sees at the end of the lesson: the firmware path's, else the track's
  var pager = document.querySelector("[data-path-pager]:not([hidden])");
  if (pager) {
    [["prev", ".pager__prev"], ["next", ".pager__next"]].forEach(function (p) {
      var btn = bar.querySelector("[data-bar-" + p[0] + "]"), src = pager.querySelector(p[1]);
      if (src) { btn.href = src.href; btn.title = src.lastChild ? src.lastChild.textContent : ""; }
      else { btn.removeAttribute("href"); btn.removeAttribute("title"); }
    });
  }

  var toc = document.getElementById("lesson-toc"), toggle = bar.querySelector("[data-toc-toggle]");
  function setToc(open) { toc.classList.toggle("is-open", open); toggle.setAttribute("aria-expanded", String(open)); }
  if (toc && toggle) {
    toggle.hidden = false;
    toggle.addEventListener("click", function () { setToc(!toc.classList.contains("is-open")); });
    toc.addEventListener("click", function (e) { if (e.target.closest("a")) setToc(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && toc.classList.contains("is-open")) { setToc(false); toggle.focus(); } });
  }

  var fill = bar.querySelector("[data-read-progress]");
  var links = toc ? Array.prototype.slice.call(toc.querySelectorAll("a")) : [];
  var heads = links.map(function (a) { return document.getElementById(a.getAttribute("href").slice(1)); });
  var queued = false;
  function update() {
    queued = false;
    var room = document.documentElement.scrollHeight - window.innerHeight;
    fill.style.transform = "scaleX(" + (room > 0 ? Math.min(1, window.scrollY / room) : 0) + ")";
    var cur = -1;
    heads.forEach(function (h, i) { if (h && h.getBoundingClientRect().top < 140) cur = i; });
    links.forEach(function (a, i) { if (i === cur) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
  }
  window.addEventListener("scroll", function () { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
  window.addEventListener("resize", update);
  update();
})();

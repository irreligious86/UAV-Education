/*
 * Page behaviour: status chips, progress bars, done toggle, checklists.
 * Reads through window.UAVGrading.load() (which reads window.UAVProgress).
 * Without JS the site is fully readable; only progress tracking is missing.
 */
var T = (typeof window !== "undefined" && window.T) || function (s) { return s; };   // assets/i18n.js
(function () {
  "use strict";

  function ids(attr) { return attr ? attr.split(",").filter(Boolean) : []; }

  /* --- Firmware paths: independent, parallel progress ---------------------
   * Which path the student is "in" comes from ?path=<id> on the URL; it is
   * remembered per browser so the next click keeps the same context. Without
   * ?path= the firmware chosen in settings comes before the remembered path
   * (assets/fw-filter.js activePath).
   * «Продолжить» = first published step of that path not yet passed.      */
  var PATH_KEY = "uav-student:active-path";
  function activePath() {
    var q = /[?&]path=([a-z0-9-]+)/.exec(location.search), kept = "", F = window.UAVFw;
    if (q) { try { localStorage.setItem(PATH_KEY, q[1]); } catch (e) { /* storage unavailable */ } }
    else { try { kept = localStorage.getItem(PATH_KEY) || ""; } catch (e) { /* storage unavailable */ } }
    return F ? F.activePath(q && q[1], F.chosen(), kept) : (q ? q[1] : kept);
  }
  function steps(attr) {
    // id|published|title (scripts/build_site.py path_steps_attr): every step of the path, so positions match the path page
    return (attr || "").split(";;").filter(Boolean).map(function (s) {
      var i = s.indexOf("|"), j = s.indexOf("|", i + 1), flag = s.slice(i + 1, j);
      if (j < 0 || (flag !== "0" && flag !== "1")) return { id: s.slice(0, i), ready: true, title: s.slice(i + 1) };   // older page: id|title
      return { id: s.slice(0, i), ready: flag === "1", title: s.slice(j + 1) };
    });
  }
  function renderPaths(G) {
    var grades = G.grades;
    document.querySelectorAll("[data-path-continue]").forEach(function (el) {
      var pid = el.getAttribute("data-path-continue"), list = steps(el.getAttribute("data-path-steps"));
      if (!list.length) return;
      var passed = 0, next = null;
      list.forEach(function (s) { var g = grades[s.id]; if (g && g.status === "passed") passed++; else if (!next && s.ready) next = s; });
      var isCard = el.tagName === "A";
      var ready = list.filter(function (s) { return s.ready; });
      if (!ready.length) return;
      var href = base + "m/" + (next || ready[ready.length - 1]).id + ".html?path=" + pid;
      el.hidden = false;
      if (isCard) {
        el.setAttribute("href", href);
        el.innerHTML = next
          ? '<span class="gc-label gc-muted">' + (passed ? T("Продолжить · шаг ") + (list.indexOf(next) + 1) + T(" из ") + list.length : T("Начать путь")) + '</span><br><strong>' + next.title + "</strong>"
          : T('<span class="gc-label gc-muted">Все шаги пройдены</span><br><strong>Повторить последний шаг</strong>');
      } else {
        el.textContent = next ? (passed ? T("Продолжить: ") : T("Начать: ")) + next.title : T("Все шаги пройдены");
        el.setAttribute("data-next-href", href);
      }
    });
    // home cards: a click on «Продолжить» goes straight to the step
    document.querySelectorAll("[data-path-card]").forEach(function (card) {
      var cont = card.querySelector("[data-path-continue]");
      if (cont && cont.getAttribute("data-next-href") && !card.getAttribute("data-path-bound")) {
        card.setAttribute("data-path-bound", "1");
        cont.classList.add("path-card__link");
        cont.addEventListener("click", function (e) { e.preventDefault(); location.href = cont.getAttribute("data-next-href"); });
      }
    });
  }
  function applyPathContext() {
    var pid = activePath();
    var pagers = document.querySelectorAll("[data-path-pager]");
    if (!pagers.length) return;
    var match = null;
    pagers.forEach(function (n) { if (n.getAttribute("data-path-pager") === pid) match = n; });
    var trackPager = document.querySelector("[data-track-pager]");
    if (match) {
      match.hidden = false;
      if (trackPager) trackPager.hidden = true;
      document.querySelectorAll("[data-path-pos]").forEach(function (li) { li.classList.toggle("is-active", li.getAttribute("data-path-pos") === pid); });
    }
  }

  // with a firmware chosen, a counter counts the lessons the lists show (assets/fw-filter.js); grades are not touched
  // A firmware path counts all its own steps: the filter never hides anything on a path card or path page.
  function shown(list, el) { return window.UAVFw && !el.hasAttribute("data-fw-all") ? window.UAVFw.visible(list) : list; }

  function render(G) {
    var grades = G.grades, caps = G.caps;

    function gradeOf(id) { return grades[id] || (caps[id] ? { status: caps[id].passed ? "passed" : (caps[id].done ? "active" : "none"), selfMarked: caps[id].selfMarked, score: caps[id].total ? Math.round(100 * caps[id].done / caps[id].total) : 0 } : null); }

    document.querySelectorAll("[data-module-id]").forEach(function (el) {
      var g = gradeOf(el.getAttribute("data-module-id"));
      if (!g) return;
      el.classList.toggle("is-done", window.UAVGrading.isCredited(g));
      var badge = el.querySelector("[data-done-badge]");
      if (badge) {
        var label = window.UAVGrading.statusLabel(g);
        badge.hidden = !label;
        badge.textContent = label === T("ОСВОЕН") && caps[el.getAttribute("data-module-id")] ? T("СДАН") : label;
        badge.setAttribute("data-state", window.UAVGrading.statusState(g) || "ok");
      }
    });

    var page = document.querySelector("[data-module-page]");
    if (page) {
      var id = page.getAttribute("data-module-page"), g = gradeOf(id);
      var badge = page.querySelector(".module-tags [data-done-badge]");
      if (badge && g) {
        var label = window.UAVGrading.statusLabel(g);
        badge.hidden = !label; badge.textContent = (label === T("ОСВОЕН") && caps[id]) ? T("СДАН") : label;
        badge.setAttribute("data-state", window.UAVGrading.statusState(g) || "ok");
      }
      var sc = document.querySelector("[data-module-score]");
      if (sc && grades[id]) {
        var gr = grades[id], parts = [];
        if (gr.hasQuiz) parts.push(T("квиз ") + (gr.quizPct === null ? "—" : gr.quizPct + "%"));
        if (gr.tasksTotal) parts.push(T("задачи ") + gr.tasksDone + "/" + gr.tasksTotal);
        if (gr.labTotal) parts.push(T("лаба ") + gr.labDone + "/" + gr.labTotal);
        sc.textContent = T("Балл модуля: ") + gr.score + "/100 · " + parts.join(" · ");
      }
    }

    document.querySelectorAll("[data-progress-of]").forEach(function (bar) {
      var list = shown(ids(bar.getAttribute("data-progress-of")), bar);
      var gg = window.UAVGrading.groupGrade(list, grades);
      bar.style.setProperty("--gc-value", gg.score + "%");
      bar.setAttribute("aria-valuenow", String(gg.score));
    });

    document.querySelectorAll("[data-progress-label]").forEach(function (label) {
      var all = ids(label.getAttribute("data-progress-label")), list = shown(all, label);
      var gg = window.UAVGrading.groupGrade(list, grades);
      label.textContent = list.length ? T("зачтено ") + gg.passed + T(" из ") + gg.total + T(" · балл ") + gg.score + (all.length > list.length ? T(" · скрыто ") + (all.length - list.length) : "") : "";
    });

    renderPaths(G);
    renderRecords(G);

    document.querySelectorAll("[data-done-toggle]").forEach(function (btn) {
      var id = btn.getAttribute("data-done-toggle"), g = gradeOf(id);
      var isCap = !!caps[id];
      var earned = g && (g.level !== undefined ? g.credited : g.status === "passed" && !g.selfMarked);
      var marked = G.state.done.has(id);
      if (earned && !marked) {
        btn.textContent = isCap ? T("✓ Завершён по критериям") : (g.tasksTotal ? T("✓ Зачтён: квиз пройден, задачи решены, у каждого пункта лабораторной есть результат") : T("✓ Зачтён: квиз пройден, у каждого пункта лабораторной есть результат"));
        btn.setAttribute("variant", "primary"); btn.setAttribute("disabled", "");
      } else {
        btn.removeAttribute("disabled");
        btn.textContent = marked ? T("✓ Отмечен вручную — снять отметку") : (isCap ? T("Отметить завершённым без критериев") : T("Отметить пройденным без квиза и лабы"));
        btn.setAttribute("variant", marked ? "primary" : "secondary");
      }
    });
  }

  var base = document.body.getAttribute("data-base") || "";

  /* --- Lab results per criterion (docs/PROGRESS-STATUSES.md) ----------------
   * Under each lab criterion of a lesson: what proves it (⚙ grader file, ✎ the student's record, ✗ a record outside
   * the criterion's limits) and a small form to write the record. A tick alone proves nothing. */
  var REC_STATE = { graded: ["⚙ ", "файл грейдера", "ok"], recorded: ["✎ ", "результат записан", "ok"],
                    failing: ["✗ ", "результат вне пределов", "danger"] };
  function specOf(G, id) {
    var p = id.split(":lab:"), m = null;
    G.meta.modules.forEach(function (x) { if (x.id === p[0]) m = x; });
    return { meta: m, i: Number(p[1]), spec: m && m.measure ? m.measure[p[1]] || null : null };
  }
  function renderRecords(G) {
    document.querySelectorAll("[data-rec-for]").forEach(function (box) {
      var id = box.getAttribute("data-rec-for"), s = specOf(G, id);
      if (!s.meta) return;
      var kind = window.UAVGrading.evidenceOf(s.meta, G.state, s.i), st = REC_STATE[kind];
      var tag = box.querySelector("[data-rec-state]"), e = G.state.evidence[id];
      tag.hidden = !st;
      if (st) { tag.textContent = st[0] + T(st[1]); tag.setAttribute("data-state", st[2]); }
      var bad = (kind === "failing" && s.spec) ? s.spec.filter(function (f) {
        var x = e && e.v ? e.v[f.key] : undefined;
        return typeof x === "number" && (x < f.min || x > f.max);
      }).map(function (f) { return T(f.label || f.key) + " = " + e.v[f.key]; }) : [];
      if (bad.length) tag.textContent += ": " + bad.join("; ");
      box.querySelector("[data-rec-open]").hidden = kind === "graded";
      var ta = box.querySelector("textarea"), del = box.querySelector("[data-rec-del]");
      if (ta && !box.hasAttribute("data-rec-dirty")) ta.value = e && e.src === "record" && e.t ? e.t : "";
      box.querySelectorAll("input[data-rec-key]").forEach(function (inp) {
        if (!box.hasAttribute("data-rec-dirty")) inp.value = e && e.v && typeof e.v[inp.getAttribute("data-rec-key")] === "number" ? e.v[inp.getAttribute("data-rec-key")] : "";
      });
      del.hidden = !(e && e.src === "record");
    });
  }
  function buildRecordForms(G) {
    document.querySelectorAll('input[data-check-id*=":lab:"]').forEach(function (cb) {
      var id = cb.getAttribute("data-check-id"), li = cb.closest("li");
      if (!li || li.querySelector("[data-rec-for]")) return;
      var s = specOf(G, id);
      if (!s.meta) return;
      var box = document.createElement("div");
      box.className = "lab-rec"; box.setAttribute("data-rec-for", id);
      var fields = "";
      (s.spec || []).forEach(function (f) {
        fields += '<label class="lab-rec__field"><span>' + T(f.label || f.key) + (f.unit ? ", " + T(f.unit) : "") +
          ' <span class="gc-muted">(' + f.min + " … " + f.max + ')</span></span>' +
          '<input type="number" step="any" inputmode="decimal" data-rec-key="' + f.key + '"></label>';
      });
      box.innerHTML = '<span class="gc-tag" data-rec-state hidden></span> ' +
        '<button type="button" class="lab-rec__open" data-rec-open aria-expanded="false">' + T("✎ записать результат") + '</button>' +
        '<div class="lab-rec__form" hidden>' + fields +
        '<label class="lab-rec__field lab-rec__text"><span>' + (s.spec ? T("Примечание (необязательно)") : T("Что измерено или проверено (3–300 символов)")) + '</span>' +
        '<textarea maxlength="300" rows="2"></textarea></label>' +
        '<div class="lab-rec__actions"><button type="button" data-rec-save>' + T("Сохранить") + '</button> ' +
        '<button type="button" data-rec-del hidden>' + T("Удалить запись") + '</button> <span class="gc-muted" data-rec-msg></span></div></div>';
      li.appendChild(box);
      var form = box.querySelector(".lab-rec__form"), open = box.querySelector("[data-rec-open]"), msg = box.querySelector("[data-rec-msg]");
      open.addEventListener("click", function () {
        form.hidden = !form.hidden; open.setAttribute("aria-expanded", String(!form.hidden));
      });
      form.addEventListener("input", function () { box.setAttribute("data-rec-dirty", ""); });
      box.querySelector("[data-rec-save]").addEventListener("click", function () {
        var entry = { t: box.querySelector("textarea").value }, v = {}, n = 0, bad = false;
        box.querySelectorAll("input[data-rec-key]").forEach(function (inp) {
          if (inp.value === "") return;
          var x = Number(inp.value);
          if (!isFinite(x)) { bad = true; return; }
          v[inp.getAttribute("data-rec-key")] = x; n++;
        });
        if (n) entry.v = v;
        if (bad || (!n && entry.t.trim().length < 3)) { msg.textContent = s.spec ? T("Введи значения числами.") : T("Нужно хотя бы 3 символа."); return; }
        window.UAVProgress.setEvidence(id, entry).then(function (ok) {
          msg.textContent = ok ? T("Сохранено.") : T("Не сохранено: у этого пункта уже есть файл грейдера.");
          box.removeAttribute("data-rec-dirty");
          return refresh();
        });
      });
      box.querySelector("[data-rec-del]").addEventListener("click", function () {
        window.UAVProgress.setEvidence(id, null).then(function () {
          msg.textContent = T("Запись удалена."); box.removeAttribute("data-rec-dirty"); return refresh();
        });
      });
    });
  }

  function refresh() {
    return window.UAVGrading.load(base).then(function (G) {
      if (window.UAVProgress.setEvidence) buildRecordForms(G);
      render(G);
    }).catch(function () { /* no grading meta (offline/file://): page stays readable */ });
  }

  // settings panel in the header (scripts/build_site.py lang_switch): this browser first, the account after sign-in
  var SETTINGS_KEY = "uav-student:settings";
  function readSettings() { try { var v = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}"); return v && typeof v === "object" ? v : {}; } catch (e) { return {}; } }
  function initSettings() {
    var cur = readSettings(), note = document.querySelector("[data-setting-saved]");
    document.querySelectorAll("[data-setting]").forEach(function (el) {
      var key = el.getAttribute("data-setting");
      if (el.type === "checkbox") el.checked = !!cur[key]; else if (cur[key] != null) el.value = cur[key];
      el.addEventListener("change", function () {
        var next = readSettings();
        next[key] = el.type === "checkbox" ? el.checked : el.value;
        if (key === "theme") document.documentElement.setAttribute("data-theme", el.querySelector('option[value="' + el.value + '"]') ? el.value : "carbon");
        var acc = window.UAVUserData && window.UAVUserData.signedIn();
        try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)); if (note) note.textContent = acc ? T("Сохранено; уходит в аккаунт.") : T("Сохранено в этом браузере."); }
        catch (e) { if (note) note.textContent = T("Браузер не даёт сохранить настройки (приватный режим?)."); }
      });
    });
    window.addEventListener("storage", function (e) { if (e.key === SETTINGS_KEY || e.key === "uav-lang") follow(); });
    window.addEventListener("pageshow", function (e) { if (e.persisted) follow(); });   // Back to a page the browser kept as it was
  }

  // the theme or the language was chosen on another page: this one, already open, follows
  function follow() {
    var theme = readSettings().theme, lang = window.UAVI18N.chosen(), fresh = !theme;
    document.querySelectorAll('[data-setting="theme"]').forEach(function (el) {
      if (!theme || !el.querySelector('option[value="' + theme + '"]')) return;
      el.value = theme; document.documentElement.setAttribute("data-theme", theme); fresh = true;
    });
    if (fresh && (!lang || lang === window.UAVI18N.lang)) return;
    // another language, or a theme newer than this page: a reload brings it, unless it would lose a quiz, typed text or a
    // tick (the settings and the lesson checklists, data-check-id, are saved)
    var busy = document.querySelector(".uav-quiz__q") || Array.prototype.some.call(document.querySelectorAll("input:not(.site-settings *, [data-check-id]), textarea"), function (el) {
      return /^(checkbox|radio)$/.test(el.type) ? el.checked !== el.defaultChecked : el.value !== el.defaultValue;
    });
    if (!busy) location.reload();
  }

  var READY_KEY = "uav-student:ready-only";
  function initReadyFilter() {
    var boxes = document.querySelectorAll("[data-ready-only]");
    var acc = window.UAVAccount;
    function stored() { try { return localStorage.getItem(READY_KEY) === "1"; } catch (e) { return false; /* storage unavailable */ } }
    // the superadmin's switch alone (Alex, 22 Dec): a flag left on a student's account from before hides nothing
    function apply() { var s = acc && acc.state ? acc.state() : null; document.body.classList.toggle("ready-only", stored() && !!(s && s.isSuperadmin)); }
    apply();
    if (acc && acc.onChange) acc.onChange(apply);
    boxes.forEach(function (box) {
      box.checked = stored();
      box.addEventListener("change", function () {
        try { localStorage.setItem(READY_KEY, box.checked ? "1" : "0"); } catch (e) { /* storage unavailable */ }
        apply();
      });
    });
  }

  // screens under about 10 inches (Alex, 22 Dec): the site header scrolls away with the page; a translucent triangle at
  // the top centre pins it to the top until the next scroll down. Scrolling up does not bring it. The query is the one in assets/site.css ("compact navigation").
  var COMPACT = "not all and (min-width: 768px) and (min-height: 600px)";
  function initNavAutoHide() {
    var hdr = document.querySelector(".site-header");
    if (!hdr || !window.matchMedia) return;
    var mq = window.matchMedia(COMPACT), root = document.documentElement, last = window.scrollY;
    var btn = document.createElement("button");
    btn.type = "button"; btn.className = "nav-reveal";
    btn.setAttribute("aria-label", T("Показать меню")); btn.title = T("Показать меню");
    btn.innerHTML = '<svg viewBox="0 0 24 12" width="24" height="12" aria-hidden="true" focusable="false"><path d="M1 1h22L12 11z"/></svg>';
    document.body.appendChild(btn);
    function measure() { root.style.setProperty("--hdr-h", hdr.offsetHeight + "px"); }
    // the header scrolls with the page like any block (no animation, so it never lags behind or covers the lesson
    // title, Alex 22 Dec); the triangle pins it to the top, scrolling down unpins it; near the top it is simply in place
    function pin(on) { root.classList.toggle("nav-pin", !!on); if (on) measure(); away(); }   // a single jump (PageDown) gets one scroll event
    function away() { root.classList.toggle("nav-away", mq.matches && window.scrollY > hdr.offsetTop + hdr.offsetHeight); }
    measure(); away();
    window.addEventListener("resize", function () { measure(); away(); });
    window.addEventListener("scroll", function () {
      var y = window.scrollY, down = y - last > 4;
      if (Math.abs(y - last) > 4) last = y;
      away();
      if (!mq.matches) { pin(false); return; }
      // an open menu (language, settings) or a field being used in the header keeps it pinned; a tapped summary
      // or link keeps focus after its panel closes (Chrome Android), and that alone must not keep it
      var a = document.activeElement, busy = hdr.contains(a) && a.matches && a.matches("select, input, textarea");
      if (down && !hdr.querySelector("details[open]") && !busy) pin(false);
    }, { passive: true });
    btn.addEventListener("click", function () {
      var kb = btn.matches(":focus-visible");   // keyboard, not a tap
      pin(true);
      if (kb) { var first = hdr.querySelector("a[href], button, summary, select"); if (first) first.focus(); }   // the triangle hides under focus
    });
    hdr.addEventListener("focusin", function (e) {
      var nav = e.target.closest && e.target.closest(".gc-nav");   // the phone tab bar and the tablet rail stay on screen: focus there needs no header
      if (nav && getComputedStyle(nav).position === "fixed") return;
      if (root.classList.contains("nav-away")) pin(true);
    });
    if (mq.addEventListener) mq.addEventListener("change", function () { if (!mq.matches) pin(false); away(); });
  }

  // back to the top (Alex, 22 Dec): a button in the bottom right corner once the page has scrolled two thirds of a
  // screen, a small one on phones (site.css); the glide comes from site.css scroll-behavior, so "reduce motion" jumps
  function initToTop() {
    var btn = document.createElement("button");
    btn.type = "button"; btn.className = "to-top"; btn.hidden = true;
    btn.setAttribute("aria-label", T("Наверх")); btn.title = T("Наверх");
    btn.innerHTML = '<svg class="lesson-bar__icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M6 15l6-6 6 6"/></svg>';
    document.body.appendChild(btn);
    function show() { btn.hidden = window.scrollY < window.innerHeight * 2 / 3; }
    show();
    window.addEventListener("scroll", show, { passive: true });
    window.addEventListener("resize", show);
    btn.addEventListener("click", function () {
      window.scrollTo(0, 0);
      var first = document.querySelector(".site-header a[href], .site-header button");   // keyboard users start at the top too
      if (first && btn.matches(":focus-visible")) first.focus({ preventScroll: true });
    });
  }

  // the copy button of a code block (scripts/content_pipeline.py code_block): the whole code, folded or not
  function initCodeCopy() {
    function fallback(text) {
      var ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand("copy"); } catch (e) { /* not allowed */ }
      ta.remove(); return ok ? Promise.resolve() : Promise.reject(new Error("copy"));
    }
    document.addEventListener("click", function (e) {
      var btn = e.target.closest && e.target.closest("[data-code-copy]");
      var code = btn && btn.parentElement.querySelector("pre code");
      if (!code) return;
      var text = code.textContent;
      var done = navigator.clipboard && window.isSecureContext ? navigator.clipboard.writeText(text).catch(function () { return fallback(text); }) : fallback(text);
      var label = T("Скопировать код");
      done.then(function () {
        btn.classList.add("is-done"); btn.setAttribute("aria-label", T("Скопировано")); btn.title = T("Скопировано");
        setTimeout(function () { btn.classList.remove("is-done"); btn.setAttribute("aria-label", label); btn.title = label; }, 1500);
      }, function () { /* nothing copied: the code is still there to select by hand */ });
    });
  }

  // the folded lab (scripts/build_site.py): "2/4" in its summary once something is ticked; a link to a criterion opens it
  function labCounts() {
    document.querySelectorAll("details.lab").forEach(function (d) {
      var all = d.querySelectorAll("input[data-check-id]"), n = 0, out = d.querySelector("[data-lab-count]");
      all.forEach(function (b) { if (b.checked) n++; });
      if (out) out.textContent = n ? n + "/" + all.length : "";
    });
  }
  function openLabForHash() {
    var t = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    var d = t && t.closest && t.closest("details.lab");
    if (d) d.open = true;
  }

  function init() {
    openLabForHash();
    window.addEventListener("hashchange", openLabForHash);
    initNavAutoHide();
    initToTop();
    initCodeCopy();
    initReadyFilter();
    initSettings();
    applyPathContext();
    if (!window.UAVProgress || !window.UAVGrading) return;

    document.querySelectorAll("[data-done-toggle]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (btn.hasAttribute("disabled")) return;
        var id = btn.getAttribute("data-done-toggle");
        window.UAVProgress.getDone()
          .then(function (done) { return window.UAVProgress.setDone(id, !done.has(id)); })
          .then(refresh);
      });
    });

    var boxes = document.querySelectorAll("input[data-check-id]");
    if (boxes.length) {
      window.UAVProgress.getChecks("").then(function (checked) {
        boxes.forEach(function (box) {
          box.checked = checked.has(box.getAttribute("data-check-id"));
          box.addEventListener("change", function () {
            labCounts();
            window.UAVProgress.setCheck(box.getAttribute("data-check-id"), box.checked).then(refresh);
          });
        });
        labCounts();
      });
    }

    document.addEventListener("uav-quiz-result", refresh);
    document.addEventListener("uav-fw", refresh);   // the firmware filter was applied again: the counters follow it
    refresh();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();

/* --- diagrams: a closer look (Alex 23 Dec) ---------------------------------------------------------------
 * A right click on a diagram (or its ⤢ button) opens it over the page at the full width of the window; a right click again,
 * Esc or the button brings it back. On a phone two fingers spread on the diagram do the same, and pinched
 * together they close it. The large copy scrolls in both directions. */
(function () {
  "use strict";
  var T = window.T || function (s) { return s; };
  var figures = document.querySelectorAll("figure.diagram");
  if (!figures.length) return;
  var box = null, lastFocus = null;

  function close() {
    if (!box) return;
    box.remove(); box = null;
    document.documentElement.classList.remove("diagram-zoomed");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function open(fig, at) {
    var svg = fig.querySelector(".diagram__svg svg");
    if (!svg || box) return;
    var w = svg.getBoundingClientRect().width || 720;
    lastFocus = document.activeElement;
    box = document.createElement("div");
    box.className = "diagram-zoom";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-label", T("Схема крупнее"));
    var bar = document.createElement("p");
    bar.className = "diagram-zoom__bar";
    var btn = document.createElement("button");
    btn.type = "button"; btn.className = "gc-tag"; btn.textContent = "✕ " + T("Вернуть размер");
    btn.addEventListener("click", close);
    bar.append(btn, " ", T("Правый клик или Esc — вернуть. Тяни схему мышью, чтобы сдвинуть."));
    var copy = svg.cloneNode(true);
    copy.removeAttribute("style");
    copy.setAttribute("width", Math.round(w));
    copy.removeAttribute("height");
    var pane = document.createElement("div");
    pane.className = "diagram-zoom__pane";
    pane.appendChild(copy);
    box.append(bar, pane);
    document.body.appendChild(box);
    document.documentElement.classList.add("diagram-zoomed");
    // keep the spot under the pointer in view
    var r = svg.getBoundingClientRect(), fx = at ? (at.x - r.left) / r.width : .5, fy = at ? (at.y - r.top) / r.height : .5;
    // the full width of the window (Alex 23 Dec: a fixed three times cut a wide diagram off at the right edge);
    // a tall one then runs below the window and is dragged or scrolled
    var k = Math.max(1, (pane.clientWidth - 32) / w);
    copy.setAttribute("width", Math.round(w * k));
    drag(pane);
    pane.scrollLeft = Math.max(0, copy.getBoundingClientRect().width * fx - pane.clientWidth / 2);
    pane.scrollTop = Math.max(0, copy.getBoundingClientRect().height * fy - pane.clientHeight / 2);
    box.addEventListener("contextmenu", function (e) { e.preventDefault(); close(); });
    pinch(box, function (k) { if (k < .75) close(); });
    btn.focus();
  }
  // the left button held: the diagram moves under the pointer instead of selecting its text
  function drag(pane) {
    var from = null;
    pane.addEventListener("mousedown", function (e) {
      if (e.button !== 0) return;
      e.preventDefault();
      from = { x: e.clientX, y: e.clientY, l: pane.scrollLeft, t: pane.scrollTop };
      pane.classList.add("is-dragging");
    });
    window.addEventListener("mousemove", function (e) {
      if (!from) return;
      pane.scrollLeft = from.l - (e.clientX - from.x);
      pane.scrollTop = from.t - (e.clientY - from.y);
    });
    window.addEventListener("mouseup", function () { from = null; pane.classList.remove("is-dragging"); });
  }
  // two fingers: calls back with the ratio of their distance to the distance at the start
  function pinch(el, cb) {
    var start = 0;
    function dist(e) { var a = e.touches[0], b = e.touches[1]; return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); }
    el.addEventListener("touchstart", function (e) { start = e.touches.length === 2 ? dist(e) : 0; }, { passive: true });
    el.addEventListener("touchmove", function (e) {
      if (!start || e.touches.length !== 2) return;
      e.preventDefault();   // the gesture is ours, not the browser's page zoom
      cb(dist(e) / start, e);
    }, { passive: false });
    el.addEventListener("touchend", function () { start = 0; });
  }

  figures.forEach(function (fig) {
    if (!fig.querySelector(".diagram__svg svg")) return;
    var b = document.createElement("button");
    b.type = "button"; b.className = "diagram__zoom";
    b.title = T("Увеличить схему (правый клик по схеме)");
    b.setAttribute("aria-label", b.title);
    b.textContent = "⤢";
    b.addEventListener("click", function () { open(fig); });
    fig.appendChild(b);
    fig.addEventListener("contextmenu", function (e) { e.preventDefault(); open(fig, { x: e.clientX, y: e.clientY }); });
    pinch(fig, function (k, e) {
      if (k > 1.3) { var a = e.touches[0], c = e.touches[1]; open(fig, { x: (a.clientX + c.clientX) / 2, y: (a.clientY + c.clientY) / 2 }); }
    });
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && box) { e.stopPropagation(); close(); } }, true);
})();

/* --- One course tab ------------------------------------------------------
 * Every link from a messenger or mail opens a new browser tab, and a page cannot change that. So a tab opened
 * from outside tells the older ones, and an older one closes itself if it is out of sight and nobody has clicked
 * or typed in it (no answer or note to lose). Lessons opened in new tabs from the course itself take no part.
 * Browsers let a page close only a tab with no Back history: one where the reader went on to other pages stays. */
(function () {
  "use strict";
  var nav = performance.getEntriesByType("navigation")[0], act = window.navigation && window.navigation.activation;
  if (!window.BroadcastChannel || !navigator.userActivation || document.hidden) return;
  if (!nav || nav.type !== "navigate") return;   // a reload or a restored session opens nothing new
  // came from a course page: a step inside the course or a lesson in a new tab, unless that page only redirected here
  // (to the visitor's language): then it was in this same tab and left no Back history
  if (document.referrer.indexOf(location.origin + "/") === 0 && (history.length > 1 || !act || !act.from)) return;
  var tabs = new BroadcastChannel("uav-course-tab");
  tabs.onmessage = function (e) {
    // a tab frozen in the background gets the message when it wakes up: too late to act on it
    if (document.hidden && !navigator.userActivation.hasBeenActive && Date.now() - e.data < 10000) window.close();
  };
  window.addEventListener("pagehide", function () { tabs.close(); });   // an open channel can keep the page out of the browser's Back cache
  tabs.postMessage(Date.now());
})();

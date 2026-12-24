/*
 * Hint cards for lesson ids in lesson text (Alex, 2026-12-22). The build turns inline code that names a lesson
 * (`f-physics`) into <a class="lesson-ref" data-lesson-ref="f-physics">; this script opens a small card on a tap
 * or Enter: the lesson's title, where it belongs, its level, one line about it and an "Open" link. Esc or a tap
 * elsewhere closes it and focus goes back to the link. Without JS, or with the setting off, it is a plain link.
 * Card data: api/v1/lessons.json of the page's language, fetched on the first tap.
 * Setting: settings.lessonTips = false turns the cards off; synced with the account (supabase/migrations/0017).
 */
(function () {
  "use strict";
  var KEY = "uav-student:settings";
  var T = window.T || function (s) { return s; };   // assets/i18n.js
  function settings() { try { var v = JSON.parse(localStorage.getItem(KEY) || "{}"); return v && typeof v === "object" ? v : {}; } catch (e) { return {}; } }
  function on() { return settings().lessonTips !== false; }

  var cards = null, loading = null, pop = null, owner = null;
  // the page's own language tree ("../" on m/ in every language), as in assets/nav.js; the script's src would
  // point at the shared assets and so at the Russian index
  function base() { return document.body.getAttribute("data-base") || ""; }
  function load() {
    if (cards) return Promise.resolve(cards);
    if (!loading) loading = fetch(base() + "api/v1/lessons.json").then(function (r) { return r.json(); })
      .then(function (d) { cards = d || {}; return cards; }).catch(function () { cards = {}; return cards; });
    return loading;
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }

  function close(back) {
    if (!pop) return;
    pop.remove(); pop = null;
    if (owner) { owner.setAttribute("aria-expanded", "false"); if (back) owner.focus(); }
    owner = null;
  }
  function place(a) {
    var r = a.getBoundingClientRect(), w = Math.min(320, document.documentElement.clientWidth - 24);
    var left = Math.max(12, Math.min(r.left, document.documentElement.clientWidth - w - 12));
    pop.style.width = w + "px";                  // position: fixed, so viewport coordinates wherever the card sits in the DOM
    pop.style.left = left + "px";
    pop.style.top = (r.bottom + 6) + "px";
  }
  function open(a) {
    close(false);
    owner = a;
    var id = a.getAttribute("data-lesson-ref");
    pop = el("div", "lesson-pop");
    pop.id = "lesson-pop";
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-label", T("Подсказка об уроке"));
    pop.appendChild(el("p", "gc-muted lesson-pop__meta", T("Загружаю…")));
    // in the Tab order right after the link, but outside a checklist <label>: a click on the card's text inside
    // the label would tick the box
    (a.closest("label") || a).insertAdjacentElement("afterend", pop);
    pop.addEventListener("focusout", function (e) { if (pop && !pop.contains(e.relatedTarget) && e.relatedTarget !== owner) close(false); });
    a.setAttribute("aria-expanded", "true");
    a.setAttribute("aria-controls", "lesson-pop");
    place(a);
    load().then(function (d) {
      if (!pop || owner !== a) return;
      var c = d[id];
      pop.textContent = "";
      var title = el("strong", "lesson-pop__title", c ? c[0] : id);
      pop.appendChild(title);
      if (c) {
        pop.appendChild(el("p", "gc-muted lesson-pop__meta", [c[1], c[2]].filter(Boolean).join(" · ")));
        if (c[3]) pop.appendChild(el("p", "lesson-pop__text", c[3]));
      }
      var row = el("p", "lesson-pop__actions");
      var go = el("a", "gc-tag", T("Открыть урок"));
      go.href = a.getAttribute("href");
      var x = el("button", "gc-tag", T("Закрыть"));
      x.type = "button";
      x.addEventListener("click", function () { close(true); });
      row.appendChild(go); row.appendChild(x);
      pop.appendChild(row);
      place(a);
      go.focus();
    });
  }

  document.addEventListener("click", function (e) {
    var a = e.target.closest ? e.target.closest("a.lesson-ref") : null;
    if (a && on()) {
      e.preventDefault();
      if (owner === a) close(true); else open(a);
      return;
    }
    if (pop && !pop.contains(e.target)) close(false);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && pop) { e.preventDefault(); close(true); }
  });
  window.addEventListener("resize", function () { if (pop && owner) place(owner); });
  window.addEventListener("scroll", function () { if (pop && owner) place(owner); }, { passive: true });

  function initSetting() {
    var box = document.querySelector("[data-lesson-tips]");
    if (!box) return;
    box.checked = on();
    box.addEventListener("change", function () {
      var s = settings();
      if (box.checked) delete s.lessonTips; else s.lessonTips = false;
      try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage off */ }
      if (!box.checked) close(false);
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initSetting); else initSetting();
})();

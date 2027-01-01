/*
 * Offline support: registers the generated service worker (sw.js at site root) and shows a one-line
 * status in the footer. Progress stays in localStorage, so the whole course works without network
 * once the first visit has finished precaching. Says when the open page has a newer version.
 */
var T = (typeof window !== "undefined" && window.T) || function (s) { return s; };   // assets/i18n.js
(function () {
  "use strict";
  if (!("serviceWorker" in navigator)) return;
  var root = document.body.getAttribute("data-root") || document.body.getAttribute("data-base") || "";   // sw.js is shared by all languages
  function note(text) {
    var el = document.querySelector("[data-offline-status]");
    if (!el) {
      el = document.createElement("p"); el.className = "gc-muted offline-status"; el.setAttribute("data-offline-status", "");
      var footer = document.querySelector("footer") || document.querySelector("main");
      if (footer) footer.appendChild(el);
    }
    el.textContent = text;
  }
  // Pages open from the saved copy, so after a publish the first visit shows the old text. The new one is saved by now.
  // Only an offer: a reload by itself would throw away a half-done quiz.
  function offerNew() {
    if (document.querySelector("[data-new-version]")) return;
    var bar = document.createElement("div");
    bar.className = "new-version"; bar.setAttribute("data-new-version", ""); bar.setAttribute("role", "status");
    document.body.appendChild(bar);   // empty first: screen readers announce a change inside a status line
    bar.innerHTML = "<span>" + T("Страница обновилась, а открыта прежняя версия.") + "</span>" +
      '<button type="button" class="gc-tag" data-state="ok">' + T("Показать новую версию") + "</button>" +
      '<button type="button" class="gc-tag">' + T("Позже") + "</button>";
    bar.children[1].onclick = function () { location.reload(); };
    bar.children[2].onclick = function () { bar.remove(); };
  }
  window.addEventListener("load", function () {
    navigator.serviceWorker.register(root + "sw.js?lang=" + (document.documentElement.getAttribute("data-lang") || "ru")).then(function (reg) {
      if (reg.active && !reg.installing) note(T("Офлайн-режим готов: курс открывается без сети."));
    }).catch(function () { /* file:// or unsupported: nothing to do */ });
  });
  // not inside "load": a slow picture can hold that back past the message
  navigator.serviceWorker.addEventListener("message", function (ev) {
    if (!ev.data || ev.data.type !== "offline-ready") return;
    note(T("Офлайн-режим готов: ") + ev.data.files + T(" файлов сохранено для работы без сети."));
    if (ev.data.changed) offerNew();
  });
  window.addEventListener("offline", function () { note(T("Нет сети — работаем из кэша.")); });
  window.addEventListener("online", function () { note(T("Сеть восстановлена.")); });
})();

/*
 * "My firmwares" filter (settings panel: one checkbox per firmware, all ticked by default; scripts/build_site.py lang_switch).
 * A lesson belongs to one firmware, to several, or to none (data/firmware-tags.json → data-fw="ardupilot px4" on its
 * list item, card, path card, journal block). It is on the page while at least one of its firmwares is ticked; with none
 * of them ticked it is taken out of the document, not hidden. A lesson of no firmware (links, electronics, maths…) is
 * always there. Inside a shared lesson, a {{fw:…}} block of a firmware that is switched off goes the same way.
 * No JS: every lesson is shown.
 * The checkboxes are the only place the choice is made (Alex 23 Dec). It is kept in settings.firmwarePath, the one key
 * the account's settings row allows for it (supabase/migrations/0008): "" = all four, "none" = none, otherwise the
 * ticked firmwares joined by "-"; a single firmware written by the old select reads as "only that one".
 * A change of a checkbox saves and reloads the page, which brings back what was taken out.
 * The same choice (window.UAVFw) is read by the progress counters and the lesson arrows (assets/app.js), the quick jump
 * (assets/nav.js) and the search page (assets/search.js). On the course map a status line says what is switched off; a
 * lesson, a path or a hub of a switched-off firmware opened by a link says so in one line.
 */
(function (root) {
  "use strict";

  var FIRMWARES = ["betaflight", "inav", "ardupilot", "px4"];

  // pure: the ticked firmwares from the stored string
  function decode(value) {
    if (value == null || value === "") return FIRMWARES.slice();
    if (value === "none") return [];
    var parts = String(value).split("-"), on = FIRMWARES.filter(function (f) { return parts.indexOf(f) >= 0; });
    return on.length ? on : FIRMWARES.slice();   // an unknown value (another path id) switches nothing off
  }
  // pure: the string to store for a set of ticked firmwares
  function encode(on) {
    var kept = FIRMWARES.filter(function (f) { return on.indexOf(f) >= 0; });
    return kept.length === FIRMWARES.length ? "" : kept.length ? kept.join("-") : "none";
  }
  // pure: tags = the firmwares of a lesson ("ardupilot px4", an array, "" for none); off = it has some and none is ticked
  function isOff(tags, on) {
    var list = (Array.isArray(tags) ? tags : String(tags || "").split(/\s+/)).filter(function (t) { return FIRMWARES.indexOf(t) >= 0; });
    return list.length > 0 && !list.some(function (t) { return on.indexOf(t) >= 0; });
  }
  // pure: the ids a progress counter shows; tagsOf = {lesson id: its firmwares}, an id that is not there stays
  function keepIds(ids, tagsOf, on) {
    return ids.filter(function (id) { return !isOff(tagsOf[id], on); });
  }
  // pure: whose pager the lesson arrows follow: ?path= on the URL, else the only ticked firmware, else the path remembered
  function activePath(query, setting, remembered) {
    return query || setting || remembered || "";
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { decode: decode, encode: encode, isOff: isOff, keepIds: keepIds, activePath: activePath, FIRMWARES: FIRMWARES };
  if (typeof document === "undefined") return;

  var T = (root && root.T) || function (s) { return s; };
  var KEY = "uav-student:settings";
  var NAMES = { betaflight: "Betaflight", inav: "INAV", ardupilot: "ArduPilot", px4: "PX4" };

  function settings() {
    try { var s = JSON.parse(localStorage.getItem(KEY) || "{}"); return s && typeof s === "object" ? s : {}; }
    catch (e) { return {}; }
  }
  function enabled() { return decode(settings().firmwarePath); }
  // the path the lesson arrows prefer: the firmware, when exactly one is ticked
  function chosen() { var on = enabled(); return on.length === 1 ? on[0] : ""; }
  function names(list) { return list.map(function (f) { return NAMES[f]; }).join(", "); }

  // what a progress counter of this page counts (assets/app.js): the lessons the lists show.
  // Filled from the page before anything is taken out of it.
  var tagsOf = {};
  function visible(ids) {
    var kept = keepIds(ids, tagsOf, enabled());
    return kept.length ? kept : ids;
  }

  function linkButton(label, onClick) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "fw-link";
    b.textContent = label;
    b.addEventListener("click", onClick);
    return b;
  }
  function openSettings() {
    // after this click: a click outside the settings panel closes it (assets/i18n.js)
    setTimeout(function () {
      var d = document.querySelector("details.site-settings"), s = d && d.querySelector("[data-fw-toggle]");
      if (!d) return;
      d.open = true;
      if (s) s.focus();
    }, 0);
  }
  function note(text, before) {
    var p = document.createElement("p");
    p.className = "fw-note";
    p.setAttribute("data-fw-note", "");
    p.append(text + " ", linkButton(T("изменить в настройках"), openSettings));
    before.parentNode.insertBefore(p, before);
  }

  // take out of the page what belongs only to switched-off firmwares, then the containers this leaves empty
  function prune(on) {
    var total = 0, gone = 0, seen = {};
    document.querySelectorAll("[data-module-id][data-fw]").forEach(function (el) { tagsOf[el.getAttribute("data-module-id")] = el.getAttribute("data-fw"); });
    document.querySelectorAll(".track-module[data-module-id]").forEach(function (el) {
      var id = el.getAttribute("data-module-id");
      if (seen[id]) return;
      seen[id] = true; total++;
      if (isOff(el.getAttribute("data-fw"), on)) gone++;
    });
    document.querySelectorAll("[data-fw]").forEach(function (el) { if (isOff(el.getAttribute("data-fw"), on)) el.remove(); });
    // a track, a path stage or a journal section with no lesson left, and its cell on the chart above
    document.querySelectorAll(".track").forEach(function (t) {
      if (t.querySelector(".track-module")) return;
      if (t.id) document.querySelectorAll('.route__leg[href="#' + t.id + '"]').forEach(function (a) { (a.closest("li") || a).remove(); });
      t.remove();
    });
    document.querySelectorAll(".fails__group").forEach(function (g) {
      if (g.querySelector(".fails__module")) return;
      document.querySelectorAll('.fails__jump[href="#' + g.id + '"]').forEach(function (a) { a.remove(); });
      g.remove();
    });
    return { total: total, shown: total - gone };
  }

  // the course map: says which firmwares are switched off and how much is left
  function status(on, count) {
    var p = document.querySelector("[data-fw-status]");
    if (!p) return;
    p.hidden = true;
    p.textContent = "";
    if (on.length === FIRMWARES.length) return;
    p.append(on.length ? T("Включены прошивки: {fw}. Уроков на карте: {n} из {total}", { fw: names(on), n: count.shown, total: count.total })
      : T("Все прошивки выключены: на карте только общие уроки, {n} из {total}", { n: count.shown, total: count.total }),
      " · ", linkButton(T("изменить в настройках"), openSettings));
    p.hidden = false;
  }
  // a page that is itself about switched-off firmwares (a lesson, a path, a hub) opened by a link: one line, the page stays
  function pageNote(on) {
    var tags = document.body.getAttribute("data-fw-page") || "";
    if (!isOff(tags, on)) return;
    var list = tags.split(/\s+/).filter(Boolean), first = document.querySelector(".site-main > *");
    if (first) note(T("{a} выключен в настройках: страница открыта для просмотра, а в курсе, поиске и счётчиках этих уроков нет. Чтобы учиться по ней, включи {a} в настройках.", { a: names(list) }), first);
  }
  // a prerequisite whose firmwares are all switched off keeps its link and gets a small tag
  function prereqs(on) {
    document.querySelectorAll("a[data-prereq-fw]").forEach(function (a) {
      if (!isOff(a.getAttribute("data-prereq-fw"), on)) return;
      var tag = document.createElement("span");
      tag.className = "gc-tag fw-tag";
      tag.textContent = names(a.getAttribute("data-prereq-fw").split(/\s+/));
      a.insertAdjacentElement("afterend", tag);
      a.insertAdjacentText("afterend", " ");
    });
  }

  // the checkboxes: show the stored choice. Ticking changes nothing yet; the "apply" button under them saves the new
  // set the way app.js saves a setting, lets assets/user-data.js send it to the account, and reloads the page
  var sending = false;
  function toggles(on) {
    var boxes = Array.prototype.slice.call(document.querySelectorAll("[data-fw-toggle]"));
    var btn = document.querySelector("[data-fw-apply]"), hint = document.querySelector("[data-fw-apply-note]");
    function ticked() { return boxes.filter(function (x) { return x.checked; }).map(function (x) { return x.getAttribute("data-fw-toggle"); }); }
    function refresh() {
      var changed = encode(ticked()) !== encode(enabled());
      if (btn) btn.disabled = !changed;
      if (hint) hint.textContent = changed ? T("Изменения ещё не применены.") : "";
    }
    boxes.forEach(function (b) { b.checked = on.indexOf(b.getAttribute("data-fw-toggle")) >= 0; });
    refresh();
    if (!btn || btn.hasAttribute("data-fw-bound")) return;
    btn.setAttribute("data-fw-bound", "");
    boxes.forEach(function (b) {
      b.addEventListener("change", function (e) { if (!sending) { e.stopPropagation(); refresh(); } });   // not a saved setting yet
    });
    btn.addEventListener("click", function () {
      var next = settings();
      next.firmwarePath = encode(ticked());
      try { localStorage.setItem(KEY, JSON.stringify(next)); } catch (e) { if (hint) hint.textContent = T("Браузер не даёт сохранить настройки (приватный режим?)."); return; }
      btn.disabled = true;
      if (hint) hint.textContent = T("Применяю…");
      sending = true;   // user-data.js marks the settings dirty and pushes them on a change event of a settings control
      if (boxes[0]) boxes[0].dispatchEvent(new Event("change", { bubbles: true }));
      sending = false;
      setTimeout(function () { location.reload(); }, 700);
    });
  }

  var applied = "";
  function apply() {
    var on = enabled();
    toggles(on);
    if (applied === encode(on) + "|") return;
    if (applied) { location.reload(); return; }   // the account brought another choice: what was taken out comes back with a reload
    applied = encode(on) + "|";
    // a page about a switched-off firmware (its path, its hub, its lesson) opened anyway: shown whole, as a preview,
    // with a line on how to bring the firmware back; everywhere else its lessons are taken out
    var preview = isOff(document.body.getAttribute("data-fw-page") || "", on);
    var count = preview ? { total: 0, shown: 0 } : prune(on);
    status(on, count);
    pageNote(on);
    prereqs(on);
    document.dispatchEvent(new CustomEvent("uav-fw"));   // the counters and the search results follow the choice
  }

  root.UAVFw = { enabled: enabled, chosen: chosen, isOff: isOff, keepIds: keepIds, activePath: activePath, visible: visible };

  function init() {
    apply();
    document.addEventListener("uav-userdata", function (e) { if (e.detail && e.detail.what === "settings") apply(); });   // account settings arrived
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})(typeof window !== "undefined" ? window : null);

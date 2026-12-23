/*
 * "My firmware path" filter (settings panel, scripts/build_site.py lang_switch → settings.firmwarePath).
 * With a firmware chosen, lessons of the other three firmwares in a list (course map, hubs, path cards) fold into
 * one grey bar per list that opens on a tap. Lessons of no firmware (links, electronics, maths…) always stay.
 * Nothing is chosen, or no JS: every lesson is shown, as before.
 * Inside a shared lesson, {{fw:…}} blocks of the other firmwares fold the same way, one bar per block.
 * Not applied on a page that is itself about one firmware (its hub, its path page, its own lessons).
 * The same choice (window.UAVFw) is read by the progress counters and the lesson arrows (assets/app.js), the quick jump
 * (assets/nav.js) and the search page (assets/search.js). On the course map a status line says the filter is on; a lesson
 * of another firmware opened by a link says so in one line; a prerequisite of another firmware gets a small tag.
 * A path page has a "make it my firmware" button that sets the same setting (never set by just opening a path).
 */
(function (root) {
  "use strict";

  var FIRMWARES = ["betaflight", "inav", "ardupilot", "px4"];

  // pure: which list items to fold; section = the item's data-section, chosen = settings.firmwarePath
  function isForeign(section, chosen) {
    return FIRMWARES.indexOf(chosen) >= 0 && FIRMWARES.indexOf(section) >= 0 && section !== chosen;
  }
  function pageSkips(bodySection, pathname) {
    return FIRMWARES.indexOf(bodySection) >= 0 || /\/path\/[a-z0-9-]+\.html$/.test(pathname || "");
  }

  // pure: the ids a progress counter shows; sections = {lesson id: its section}, an id that is not there stays
  function keepIds(ids, sections, chosen) {
    return ids.filter(function (id) { return !isForeign(sections[id], chosen); });
  }
  // pure: search and quick-jump results with the other firmwares' lessons after the rest, the order kept inside each part
  function foreignLast(list, sectionOf, chosen) {
    function foreign(x) { return isForeign(sectionOf(x), chosen); }
    return list.filter(function (x) { return !foreign(x); }).concat(list.filter(foreign));
  }
  // pure: whose pager the lesson arrows follow: ?path= on the URL, else the firmware chosen in settings, else the path remembered
  function activePath(query, setting, remembered) {
    return query || setting || remembered || "";
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { isForeign: isForeign, pageSkips: pageSkips, keepIds: keepIds, foreignLast: foreignLast, activePath: activePath, FIRMWARES: FIRMWARES };
  if (typeof document === "undefined") return;

  var T = (root && root.T) || function (s) { return s; };
  var ITEMS = ".track-module[data-section], .gc-card[data-section]";
  var NAMES = { betaflight: "Betaflight", inav: "INAV", ardupilot: "ArduPilot", px4: "PX4" };

  function chosen() {
    try { var s = JSON.parse(localStorage.getItem("uav-student:settings") || "{}"); return (s && s.firmwarePath) || ""; }
    catch (e) { return ""; }
  }
  // an item the "only ready modules" filter already hides (assets/site.css body.ready-only)
  function readyHidden(el) {
    return document.body.classList.contains("ready-only") && el.matches(".track-module--planned, .gc-card[data-state=\"pending\"]");
  }
  function bar(label, onToggle) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "fw-others";
    b.setAttribute("data-fw-others", "");
    b.setAttribute("aria-expanded", "false");
    b.textContent = label;
    b.addEventListener("click", function () {
      var open = b.getAttribute("aria-expanded") !== "true";
      b.setAttribute("aria-expanded", open ? "true" : "false");
      onToggle(open);
    });
    return b;
  }

  // the firmware the lists of this page are filtered by; "" where the filter is not applied
  function active() {
    var fw = chosen();
    return FIRMWARES.indexOf(fw) >= 0 && !pageSkips(document.body.getAttribute("data-section") || "", location.pathname) ? fw : "";
  }
  // what a progress counter of this page counts (assets/app.js): the lessons the lists show. A group that is all
  // another firmware (an elective track, opened from its bar) counts itself.
  var sections = null;
  function visible(ids) {
    var fw = active();
    if (!fw) return ids;
    if (!sections) {
      sections = {};
      document.querySelectorAll("[data-module-id][data-section]").forEach(function (el) { sections[el.getAttribute("data-module-id")] = el.getAttribute("data-section"); });
    }
    var kept = keepIds(ids, sections, fw);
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
      var d = document.querySelector("details.site-settings"), s = d && d.querySelector('[data-setting="firmwarePath"]');
      if (!d) return;
      d.open = true;
      if (s) s.focus();
    }, 0);
  }
  // the course map: says that the filter is on and how much it leaves; "show all" opens every bar, the setting stays
  function status(fw) {
    var p = document.querySelector("[data-fw-status]");
    if (!p) return;
    p.hidden = true;
    p.textContent = "";
    if (!fw) return;
    var seen = {}, total = 0, shown = 0;
    document.querySelectorAll(".track-module[data-module-id]").forEach(function (el) {
      var id = el.getAttribute("data-module-id");
      if (seen[id]) return;
      seen[id] = true; total++;
      if (!isForeign(el.getAttribute("data-section"), fw)) shown++;
    });
    p.append(T("Показаны уроки для {fw} и общие: {n} из {total}", { fw: NAMES[fw], n: shown, total: total }), " · ",
      linkButton(T("показать все"), function () {
        document.querySelectorAll('[data-fw-others][aria-expanded="false"]').forEach(function (b) { b.click(); });
      }), " · ", linkButton(T("сменить прошивку"), openSettings));
    p.hidden = false;
  }
  // a lesson page: one line on a lesson of another firmware, a tag on a prerequisite of another firmware
  function lesson(fw) {
    var page = document.querySelector("[data-module-page]"), sec = document.body.getAttribute("data-section") || "";
    if (page && isForeign(sec, fw)) {
      var p = document.createElement("p");
      p.className = "fw-note";
      p.setAttribute("data-fw-note", "");
      p.append(T("Этот урок про {a}, у тебя выбран {b}. В списках он свёрнут, читать можно.", { a: NAMES[sec], b: NAMES[fw] }), " ", linkButton(T("сменить прошивку"), openSettings));
      page.parentNode.insertBefore(p, page);
    }
    document.querySelectorAll("a[data-prereq-section]").forEach(function (a) {
      if (!isForeign(a.getAttribute("data-prereq-section"), fw)) return;
      var tag = document.createElement("span");
      tag.className = "gc-tag fw-tag";
      tag.setAttribute("data-fw-tag", "");
      tag.textContent = T("другая прошивка");
      a.parentNode.insertBefore(tag, a.nextSibling);
    });
  }

  // a path page of another firmware than the chosen one: say so, and where the choice is changed, without a second setter
  function pathNote(fw) {
    var m = /\/path\/([a-z0-9]+)\.html$/.exec(location.pathname), hero = document.querySelector(".home-hero__stats");
    if (!m || !hero || !NAMES[m[1]]) return;
    var p = document.createElement("p");
    p.className = "fw-note";
    p.setAttribute("data-fw-note", "");
    if (!fw) p.append(T("Твой путь в настройках: все прошивки. Этот путь можно пройти и так.") + " ");
    else if (fw === m[1]) p.append(T("Это твой путь — он выбран в настройках.") + " ");
    else p.append(T("Это путь {a}, а в настройках у тебя выбран {b}. Смотреть можно; прогресс засчитывается везде.", { a: NAMES[m[1]], b: NAMES[fw] }) + " ");
    p.append(linkButton(T("сменить прошивку"), openSettings));
    hero.insertAdjacentElement("afterend", p);
  }
  function apply() {
    document.querySelectorAll("[data-fw-others], [data-fw-note], [data-fw-tag]").forEach(function (b) { b.remove(); });
    document.querySelectorAll("[data-fw-folded]").forEach(function (el) { el.hidden = false; el.removeAttribute("data-fw-folded"); });
    document.querySelectorAll(".fw-track-folded").forEach(function (el) { el.classList.remove("fw-track-folded"); });
    var fw = active();
    status(fw);
    lesson(chosen());
    pathNote(chosen());
    document.dispatchEvent(new CustomEvent("uav-fw"));   // the counters and the search results follow the choice
    if (!fw) return;

    // layer 1: lessons of other firmwares in a list, one bar per list
    var groups = [];
    document.querySelectorAll(ITEMS).forEach(function (el) {
      if (!isForeign(el.getAttribute("data-section"), fw)) return;
      var g = groups.filter(function (x) { return x.parent === el.parentElement; })[0];
      if (!g) groups.push(g = { parent: el.parentElement, items: [] });
      g.items.push(el);
    });
    groups.forEach(function (g) {
      g.items.forEach(function (el) { el.hidden = true; el.setAttribute("data-fw-folded", ""); });
      var shown = g.items.filter(function (el) { return !readyHidden(el); }).length;
      if (!shown) return;
      // a whole track of another firmware (course map): fold its stats and progress too, keep the title
      var track = g.items.length === g.parent.children.length && g.parent.closest(".track");
      if (track) track.classList.add("fw-track-folded");
      // opened, the other firmwares' lessons come as a greyed list of their own under the bar, so the list above keeps
      // only the lessons of the chosen path (Alex 23 Dec); the originals stay hidden in place for the counters
      var others = g.parent.cloneNode(false);
      others.removeAttribute("id");
      others.classList.add("fw-foreign-list");
      others.setAttribute("data-fw-others", "");
      others.hidden = true;
      g.items.forEach(function (el) {
        if (readyHidden(el)) return;
        var c = el.cloneNode(true);
        c.hidden = false; c.removeAttribute("data-fw-folded"); c.removeAttribute("id");
        c.querySelectorAll("[id]").forEach(function (x) { x.removeAttribute("id"); });
        others.appendChild(c);
      });
      var b = bar(T("Другие прошивки") + ": " + shown, function (open) {
        others.hidden = !open;
        if (track) track.classList.toggle("fw-track-folded", !open);
      });
      g.parent.parentNode.insertBefore(b, g.parent.nextSibling);
      b.parentNode.insertBefore(others, b.nextSibling);
    });

    // layer 2: {{fw:…}} blocks inside a shared lesson (scripts/content_pipeline.py), one bar per block
    document.querySelectorAll(".fw-block[data-fw]").forEach(function (blk) {
      var f = blk.getAttribute("data-fw");
      if (!isForeign(f, fw)) return;
      blk.hidden = true;
      blk.setAttribute("data-fw-folded", "");
      blk.parentNode.insertBefore(bar(T("Про другую прошивку") + ": " + (NAMES[f] || f), function (open) { blk.hidden = !open; }), blk);
    });
    openTarget();
  }

  // a link to a heading inside a folded block (bookmarks, history, notes, feedback) opens that block first
  function openTarget() {
    var id;
    try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) { return; }
    var t = id && document.getElementById(id), blk = t && t.closest("[data-fw-folded]");
    if (!blk) return;
    var b = blk.previousElementSibling;
    if (blk.matches(".fw-block") && b && b.matches("[data-fw-others]") && b.getAttribute("aria-expanded") !== "true") b.click();
    var r = document.documentElement.style; r.scrollBehavior = "auto"; t.scrollIntoView(); r.scrollBehavior = "";   // land at once, no glide
  }

  root.UAVFw = { chosen: chosen, isForeign: isForeign, keepIds: keepIds, foreignLast: foreignLast, activePath: activePath, visible: visible, bar: bar };

  // the chosen path is kept from slipping: the settings select is the only place that changes it (Alex 23 Dec), and a
  // change away from a chosen firmware waits for a yes in the panel. Capture runs before app.js saves the select.
  var confirming = false;
  function guard(e) {
    var sel = e.target;
    if (!sel || !sel.matches || !sel.matches('[data-setting="firmwarePath"]') || confirming) return;
    var was = chosen();
    if (!was || sel.value === was) return;
    e.stopPropagation();
    var next = sel.value;
    sel.value = was;
    var row = sel.closest(".site-settings__row"), old = document.querySelector("[data-fw-confirm]");
    if (old) old.remove();
    var box = document.createElement("p");
    box.className = "fw-confirm";
    box.setAttribute("data-fw-confirm", "");
    box.setAttribute("role", "alert");
    box.append(T("Сменить путь {a} на «{b}»? Списки уроков и счётчики перестроятся.", { a: NAMES[was], b: NAMES[next] || T("все прошивки") }), " ");
    var yes = linkButton(T("Да, сменить"), function () {
      box.remove(); confirming = true; sel.value = next;
      sel.dispatchEvent(new Event("change", { bubbles: true })); confirming = false;
    });
    var no = linkButton(T("Оставить {a}", { a: NAMES[was] }), function () { box.remove(); sel.focus(); });
    box.append(yes, " · ", no);
    (row || sel).insertAdjacentElement("afterend", box);
    yes.focus();
  }

  function init() {
    apply();
    document.addEventListener("change", guard, true);
    document.addEventListener("change", function (e) {
      if (e.target && e.target.matches && e.target.matches('[data-setting="firmwarePath"]')) setTimeout(apply, 0);   // after app.js saved it
    });
    document.addEventListener("change", function (e) {
      if (e.target && e.target.matches && e.target.matches("[data-ready-only]")) setTimeout(apply, 0);   // the counts follow "only ready"
    });
    window.addEventListener("hashchange", openTarget);
    document.addEventListener("uav-userdata", function (e) { if (e.detail && e.detail.what === "settings") apply(); });   // account settings arrived
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})(typeof window !== "undefined" ? window : null);

/*
 * "My firmware path" filter (settings panel, scripts/build_site.py lang_switch → settings.firmwarePath).
 * With a firmware chosen, lessons of the other three firmwares in a list (course map, hubs, path cards) fold into
 * one grey bar per list that opens on a tap. Lessons of no firmware (links, electronics, maths…) always stay.
 * Nothing is chosen, or no JS: every lesson is shown, as before.
 * Inside a shared lesson, {{fw:…}} blocks of the other firmwares fold the same way, one bar per block.
 * Not applied on a page that is itself about one firmware (its hub, its path page, its own lessons).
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

  if (typeof module !== "undefined" && module.exports) module.exports = { isForeign: isForeign, pageSkips: pageSkips, FIRMWARES: FIRMWARES };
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

  function apply() {
    document.querySelectorAll("[data-fw-others]").forEach(function (b) { b.remove(); });
    document.querySelectorAll("[data-fw-folded]").forEach(function (el) { el.hidden = false; el.removeAttribute("data-fw-folded"); });
    document.querySelectorAll(".fw-track-folded").forEach(function (el) { el.classList.remove("fw-track-folded"); });
    var fw = chosen();
    if (!fw || pageSkips(document.body.getAttribute("data-section") || "", location.pathname)) return;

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
      g.parent.parentNode.insertBefore(bar(T("Другие прошивки") + ": " + shown, function (open) {
        g.items.forEach(function (el) { el.hidden = !open; });
        if (track) track.classList.toggle("fw-track-folded", !open);
      }), g.parent.nextSibling);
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

  function init() {
    apply();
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

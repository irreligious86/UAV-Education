/*
 * "My firmware path" filter (settings panel, scripts/build_site.py lang_switch → settings.firmwarePath).
 * With a firmware chosen, lessons of the other three firmwares in a list (course map, hubs, path cards) fold into
 * one grey bar per list that opens on a tap. Lessons of no firmware (links, electronics, maths…) always stay.
 * Nothing is chosen, or no JS: every lesson is shown, as before.
 * Not applied on a page that is itself about one firmware (its hub, its path page).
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

  function chosen() {
    try { var s = JSON.parse(localStorage.getItem("uav-student:settings") || "{}"); return (s && s.firmwarePath) || ""; }
    catch (e) { return ""; }
  }

  function apply() {
    document.querySelectorAll("[data-fw-others]").forEach(function (b) { b.remove(); });
    document.querySelectorAll("[data-fw-folded]").forEach(function (el) { el.hidden = false; el.removeAttribute("data-fw-folded"); });
    var fw = chosen();
    if (!fw || pageSkips(document.body.getAttribute("data-section") || "", location.pathname)) return;
    var groups = [];
    document.querySelectorAll(ITEMS).forEach(function (el) {
      if (!isForeign(el.getAttribute("data-section"), fw)) return;
      var g = groups.filter(function (x) { return x.parent === el.parentElement; })[0];
      if (!g) groups.push(g = { parent: el.parentElement, items: [] });
      g.items.push(el);
    });
    groups.forEach(function (g) {
      g.items.forEach(function (el) { el.hidden = true; el.setAttribute("data-fw-folded", ""); });
      var bar = document.createElement("button");
      bar.type = "button";
      bar.className = "fw-others";
      bar.setAttribute("data-fw-others", "");
      bar.setAttribute("aria-expanded", "false");
      bar.textContent = T("Другие прошивки") + ": " + g.items.length;
      bar.addEventListener("click", function () {
        var open = bar.getAttribute("aria-expanded") !== "true";
        bar.setAttribute("aria-expanded", open ? "true" : "false");
        g.items.forEach(function (el) { el.hidden = !open; });
      });
      g.parent.parentNode.insertBefore(bar, g.parent.nextSibling);
    });
  }

  function init() {
    apply();
    document.addEventListener("change", function (e) {
      if (e.target && e.target.matches && e.target.matches('[data-setting="firmwarePath"]')) setTimeout(apply, 0);   // after app.js saved it
    });
    document.addEventListener("uav-userdata", function (e) { if (e.detail && e.detail.what === "settings") apply(); });   // account settings arrived
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})(typeof window !== "undefined" ? window : null);

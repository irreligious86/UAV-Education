/* pages/config-check.html: paste a configuration, see what the setup-from-scratch lab would flag (assets/config-check.js).
 * Nothing leaves the browser: the check runs here, the text is not stored or sent. */
var T = (typeof window !== "undefined" && window.T) || function (s) { return s; };
(function () {
  "use strict";
  var base = document.body.getAttribute("data-base") || "../";
  var ICON = { error: "✗", warn: "!", ok: "✓", info: "i" }, STATE = { error: "danger", warn: "caution", ok: "ok", info: "" };
  var KIND = { betaflight: "Betaflight diff", ardupilot: "ArduPilot .param", inav: "INAV diff", px4: "PX4 .params" };
  function run() {
    var text = document.querySelector("[data-cc-input]").value, kind = document.querySelector("[data-cc-kind]").value || null;
    var res = window.UAVConfigCheck.check(text, kind), box = document.querySelector("[data-cc-results]"), head = document.querySelector("[data-cc-summary]");
    box.innerHTML = "";
    if (!res.kind) { head.textContent = T("Не удалось определить формат: вставь diff all Betaflight или INAV, .param ArduPilot или .params PX4."); return; }
    if (!res.results.length) { head.textContent = KIND[res.kind] + T(": для этого формата правил пока нет (в плане — INAV и PX4)."); return; }
    var n = { error: 0, warn: 0 };
    res.results.forEach(function (x) {
      if (n[x.level] !== undefined) n[x.level]++;
      var li = document.createElement("li"); li.className = "cc-item"; li.setAttribute("data-level", x.level);
      var tag = document.createElement("span"); tag.className = "gc-tag"; tag.setAttribute("data-state", STATE[x.level]); tag.textContent = ICON[x.level];
      var t = document.createElement("span"); t.textContent = " " + window.UAVConfigCheck.fill(T(x.tmpl), x.args) + " ";
      var a = document.createElement("a"); a.href = base + "m/" + x.lesson + ".html"; a.textContent = x.lesson;
      li.appendChild(tag); li.appendChild(t); li.appendChild(a); box.appendChild(li);
    });
    head.textContent = KIND[res.kind] + T(": ошибок ") + n.error + T(", предупреждений ") + n.warn + ".";
  }
  document.addEventListener("DOMContentLoaded", function () {
    var b = document.querySelector("[data-cc-run]"); if (b) b.addEventListener("click", run);
  });
})();

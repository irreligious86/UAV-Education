/*
 * Competence map (docs/COMPETENCIES.md): pure functions, unit-tested in tests/js/competencies.test.js; the page is
 * pages/competencies.html (assets/competencies-page.js).
 *
 *   normQual(rec)                 an imported uav-qualification/1 file -> the stored record, or null with a reason
 *   confirmedGates(quals)         {"cap:i": [{reviewer, mode, date, direction}]} from records that may confirm:
 *                                 verdict "accepted", mode "peer" or "instructor", gate true
 *   skillLevel(skill, grades, confirmed)
 *                                 {level: null | "knows" | "can" | "proven", studied, verified, gatesOk (counts),
 *                                  nextModule, nextLab, by: [reviewer entries], provable}
 * grades: {moduleId: moduleGrade(...)} from assets/grading.js (studied / verified flags).
 */
(function () {
  "use strict";

  var VERDICTS = ["accepted", "not-accepted", "provisional", "incomplete"];

  function normQual(r) {
    if (!r || typeof r !== "object" || Array.isArray(r)) return { error: "not-json-object" };
    if (r.format !== "uav-qualification/1") return { error: "format" };
    if (typeof r.direction !== "string" || !/^[a-z0-9-]{1,32}$/.test(r.direction)) return { error: "direction" };
    if (["self", "peer", "instructor"].indexOf(r.mode) < 0) return { error: "mode" };
    if (VERDICTS.indexOf(r.verdict) < 0) return { error: "verdict" };
    if (typeof r.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) return { error: "date" };
    var gates = {};
    Object.keys(r.gates && typeof r.gates === "object" ? r.gates : {}).slice(0, 40).forEach(function (k) {
      if (/^[a-z0-9-]{1,64}:\d{1,2}$/.test(k) && typeof r.gates[k] === "boolean") gates[k] = r.gates[k];
    });
    var out = { direction: r.direction, capstones: (Array.isArray(r.capstones) ? r.capstones : []).filter(function (c) { return typeof c === "string"; }).slice(0, 4),
                mode: r.mode, reviewer: typeof r.reviewer === "string" ? r.reviewer.slice(0, 100) : "",
                student: typeof r.student === "string" ? r.student.slice(0, 100) : "", date: r.date, verdict: r.verdict, gates: gates };
    if (typeof r.variant === "string" && r.variant) out.variant = r.variant.slice(0, 32);
    return { record: out };
  }

  function confirmedGates(quals) {
    var out = {};
    Object.keys(quals || {}).sort().forEach(function (id) {
      var r = quals[id];
      if (!r || r.verdict !== "accepted" || (r.mode !== "peer" && r.mode !== "instructor")) return;
      Object.keys(r.gates || {}).forEach(function (k) {
        if (r.gates[k] !== true) return;
        (out[k] = out[k] || []).push({ reviewer: r.reviewer || "", mode: r.mode, date: r.date, direction: r.direction });
      });
    });
    return out;
  }

  function skillLevel(skill, grades, confirmed) {
    var studied = 0, verified = 0, nextModule = null, nextLab = null;
    skill.modules.forEach(function (m) {
      var g = grades[m];
      if (g && g.studied) studied++; else if (!nextModule) nextModule = m;
    });
    skill.labs.forEach(function (m) {
      var g = grades[m];
      if (g && g.verified) verified++; else if (!nextLab) nextLab = m;
    });
    var gates = skill.gates || [], gatesOk = 0, by = [], seen = {};
    gates.forEach(function (g) {
      var list = (confirmed || {})[g.capstone + ":" + g.criterion];
      if (list && list.length) {
        gatesOk++;
        list.forEach(function (x) { var k = x.reviewer + "|" + x.mode; if (!seen[k]) { seen[k] = true; by.push(x); } });
      }
    });
    var knows = studied === skill.modules.length;
    var can = knows && verified === skill.labs.length;
    var proven = can && gates.length > 0 && gatesOk === gates.length;
    return { id: skill.id, level: proven ? "proven" : can ? "can" : knows ? "knows" : null,
             studied: studied, modules: skill.modules.length, verified: verified, labs: skill.labs.length,
             gatesOk: gatesOk, gates: gates.length, provable: gates.length > 0, nextModule: nextModule, nextLab: nextLab,
             by: proven ? by : [] };
  }

  var api = { normQual: normQual, confirmedGates: confirmedGates, skillLevel: skillLevel };
  if (typeof window !== "undefined") window.UAVCompetencies = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();

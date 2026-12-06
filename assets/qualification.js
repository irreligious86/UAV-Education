/*
 * Practical qualification review (docs/QUALIFICATION.md): pure functions, unit-tested in tests/js/qualification.test.js;
 * the page is pages/qualification.html (assets/qualification-page.js).
 *
 *   capstonesOf(dir, chosen)              required capstones plus the chosen one-of capstone
 *   gatesOf(dir, caps, variant)           gates that count: only for the capstones in the task, a gate with a variant
 *                                         only when that variant is chosen
 *   evaluate(q, dir, review, rowsOf)      verdict by the rules: every gate confirmed, no rubric row at 0, total ≥ passPct
 *   record(q, dir, review, rowsOf, now)   the acceptance record, format "uav-qualification/1"
 *
 * review = {chosen, variant, sitlOnly, mode, student, reviewer, date, scores: {cap: [0|1|2|null, ...]},
 *           gates: {"cap:i": true}, defense: [text]}
 */
(function () {
  "use strict";

  function capstonesOf(dir, chosen) {
    var caps = dir.required.slice();
    if (dir.oneOf && dir.oneOf.length && dir.oneOf.indexOf(chosen) >= 0) caps.push(chosen);
    return caps;
  }

  function variantsOf(dir) {
    var out = [];
    dir.gates.forEach(function (g) { if (g.variant && out.indexOf(g.variant) < 0) out.push(g.variant); });
    return out;
  }

  function gatesOf(dir, caps, variant) {
    return dir.gates.filter(function (g) {
      return caps.indexOf(g.capstone) >= 0 && (!g.variant || g.variant === variant);
    });
  }

  function gateKey(g) { return g.capstone + ":" + g.criterion; }

  // rowsOf(cap) -> number of rubric rows of that capstone
  function evaluate(q, dir, review, rowsOf) {
    var oneOfOpen = dir.oneOf && dir.oneOf.length && dir.oneOf.indexOf(review.chosen) < 0;
    var caps = capstonesOf(dir, review.chosen);
    var gates = gatesOf(dir, caps, review.variant);
    var scored = 0, max = 0, zeros = 0, blank = 0;
    caps.forEach(function (c) {
      var n = rowsOf(c), s = (review.scores && review.scores[c]) || [];
      for (var i = 0; i < n; i++) {
        max += 2;
        var v = s[i];
        if (v === 0 || v === 1 || v === 2) { scored += v; if (v === 0) zeros++; } else blank++;
      }
    });
    var missing = gates.filter(function (g) { return !(review.gates && review.gates[gateKey(g)]); }).map(gateKey);
    var pct = max ? Math.round(100 * scored / max) : 0;
    var verdict;
    if (oneOfOpen || blank) verdict = "incomplete";
    else if (missing.length || zeros || pct < q.passPct) verdict = "not-accepted";
    else verdict = dir.provisionalSitl && review.sitlOnly ? "provisional" : "accepted";
    return { capstones: caps, gates: gates.map(gateKey), missing: missing, scored: scored, max: max, pct: pct,
             zeros: zeros, blank: blank, needsChoice: !!oneOfOpen, verdict: verdict,
             passScore: Math.ceil(max * q.passPct / 100) };
  }

  function record(q, dir, review, rowsOf, now) {
    var e = evaluate(q, dir, review, rowsOf), scores = {}, gates = {};
    e.capstones.forEach(function (c) {
      var s = (review.scores && review.scores[c]) || [];
      scores[c] = []; for (var i = 0; i < rowsOf(c); i++) scores[c].push(s[i] === undefined ? null : s[i]);
    });
    e.gates.forEach(function (k) { gates[k] = !!(review.gates && review.gates[k]); });
    var out = { format: "uav-qualification/1", direction: dir.id, capstones: e.capstones, mode: review.mode || "self",
                reviewer: review.reviewer || "", student: review.student || "",
                date: review.date || (now || new Date()).toISOString().slice(0, 10),
                scores: scores, gates: gates, defense: (review.defense || []).slice(), total: e.scored + "/" + e.max,
                verdict: e.verdict };
    if (review.variant) out.variant = review.variant;
    if (dir.provisionalSitl) out.sitlOnly = !!review.sitlOnly;
    return out;
  }

  var api = { capstonesOf: capstonesOf, variantsOf: variantsOf, gatesOf: gatesOf, gateKey: gateKey, evaluate: evaluate, record: record };
  if (typeof window !== "undefined") window.UAVQualification = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();

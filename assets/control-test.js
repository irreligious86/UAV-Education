/*
 * Practice control test of a block (docs/CONTROL-TESTS.md): one sitting with questions from all module quizzes of a
 * track or elective. Pure functions here (unit-tested in tests/js/control-test.test.js); the page that uses them is
 * pages/control.html (assets/control-page.js).
 *
 * Composition rules (both layers of the spec):
 *   - 20 questions; 12 for blocks of up to 6 modules;
 *   - at most 2 questions per module; modules drawn at random when the block has more modules than slots;
 *   - at least 25 % application items (kind "apply"), or every one the block has if there are fewer;
 *   - no two questions of the same module in a row (when the mix allows it).
 * Pass: 75 %.
 */
(function () {
  "use strict";

  var PASS = 75;

  function sizeFor(nModules) { return nModules <= 6 ? 12 : 20; }

  // Fisher-Yates with an injectable random source (tests pass a seeded one)
  function shuffle(list, rnd) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  // banks: {moduleId: {questions: [...]}} for the block's modules that have a quiz.
  // Returns [{module, index, q}] — index is the question's position in its module bank.
  function draw(moduleIds, banks, rnd) {
    rnd = rnd || Math.random;
    var ids = moduleIds.filter(function (id) { return banks[id] && banks[id].questions && banks[id].questions.length; });
    var size = Math.min(sizeFor(ids.length), ids.reduce(function (s, id) { return s + Math.min(2, banks[id].questions.length); }, 0));
    var needApply = Math.ceil(size * 0.25);

    // per-module pools, application items first in their own pool
    var pool = {};
    ids.forEach(function (id) {
      var qs = banks[id].questions.map(function (q, i) { return { module: id, index: i, q: q }; });
      pool[id] = { apply: shuffle(qs.filter(function (x) { return x.q.kind === "apply"; }), rnd),
                   plain: shuffle(qs.filter(function (x) { return x.q.kind !== "apply"; }), rnd) };
    });
    var taken = {}, picked = [];
    function take(x) { picked.push(x); taken[x.module] = (taken[x.module] || 0) + 1; }

    // 1. application items: one per module first, then a second one, until the quota is met
    for (var round = 0; round < 2 && picked.length < needApply; round++) {
      shuffle(ids, rnd).forEach(function (id) {
        if (picked.length >= needApply || (taken[id] || 0) >= 2 || !pool[id].apply.length) return;
        take(pool[id].apply.shift());
      });
    }
    // 2. coverage: one question from as many untouched modules as fit
    shuffle(ids, rnd).forEach(function (id) {
      if (picked.length >= size || taken[id]) return;
      var src = pool[id].plain.length ? pool[id].plain : pool[id].apply;
      if (src.length) take(src.shift());
    });
    // 3. fill up to the size with second questions
    shuffle(ids, rnd).forEach(function (id) {
      if (picked.length >= size || (taken[id] || 0) >= 2) return;
      var src = pool[id].plain.length ? pool[id].plain : pool[id].apply;
      if (src.length) take(src.shift());
    });
    return spread(shuffle(picked, rnd));
  }

  // reorder so that no two neighbours come from the same module, where possible: always take next from the module
  // with the most questions left (other than the previous one) — the classic greedy that succeeds whenever any
  // arrangement exists; order inside a module and ties keep the shuffled order
  function spread(list) {
    var left = {}, order = [];
    list.forEach(function (x) { if (!left[x.module]) { left[x.module] = []; order.push(x.module); } left[x.module].push(x); });
    var out = [], prev = null;
    for (var n = 0; n < list.length; n++) {
      var best = null;
      order.forEach(function (m) {
        if (!left[m].length || m === prev) return;
        if (best === null || left[m].length > left[best].length) best = m;
      });
      if (best === null) best = prev;                    // only the previous module is left
      out.push(left[best].shift()); prev = best;
    }
    return out;
  }

  // picks: array of chosen option indices (null = unanswered), aligned with the drawn list
  function grade(drawn, picks) {
    var correct = 0;
    drawn.forEach(function (x, i) { if (picks[i] === x.q.answer) correct++; });
    var pct = drawn.length ? Math.round(100 * correct / drawn.length) : 0;
    return { correct: correct, total: drawn.length, pct: pct, passed: pct >= PASS };
  }

  var api = { draw: draw, grade: grade, sizeFor: sizeFor, spread: spread, PASS: PASS };
  if (typeof window !== "undefined") window.UAVControlTest = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();

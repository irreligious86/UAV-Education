/*
 * pages/control.html: practice control test of a block (docs/CONTROL-TESTS.md).
 *   ?block=<track or elective id> — draw (assets/control-test.js), answer all questions, grade, save the best result
 *   no parameter                  — the list of blocks with the best result of each
 * Questions come from the public module quizzes of this language tree (quiz/<module>.json), so this is a
 * self-check: graded control tests are exams with private banks (pages/exam.html).
 */
var T = (typeof window !== "undefined" && window.T) || function (s) { return s; };   // assets/i18n.js
(function () {
  "use strict";
  var base = document.body.getAttribute("data-base") || "../";
  var C = window.UAVControlTest, S = function () { return window.UAVProgress; };

  function $(s) { return document.querySelector(s); }
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "text") el.textContent = attrs[k];
      else if (k === "class") el.className = attrs[k];
      else if (k.indexOf("on") === 0) el.addEventListener(k.slice(2), attrs[k]);
      else el.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) el.appendChild(c); });
    return el;
  }
  function show(name) { document.querySelectorAll("[data-ct]").forEach(function (el) { el.hidden = el.getAttribute("data-ct") !== name; }); }
  function getJSON(url) { return fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  function published(g) { return g.modules.filter(function (m) { return m.status === "published"; }); }
  function resultText(r) {
    if (!r) return T("ещё не сдавался");
    var pct = Math.round(100 * r.correct / r.total);
    return T("лучший результат ") + pct + "% (" + r.correct + "/" + r.total + ")" + (r.attempts ? T(" · попыток: ") + r.attempts : "");
  }

  function renderList(groups) {
    return S().getBlocks().then(function (best) {
      var box = $("[data-ct-list]"); box.innerHTML = "";
      groups.forEach(function (g) {
        var r = best[g.id], pct = r ? Math.round(100 * r.correct / r.total) : null;
        var li = h("li", { class: "ct-block" }, [
          h("a", { href: "control.html?block=" + encodeURIComponent(g.id), text: g.title }),
          h("span", { class: "gc-muted", text: " · " + published(g).length + T(" модулей") + " · " + C.sizeFor(published(g).length) + T(" вопросов") + " · " }),
          h("span", { class: "gc-tag", "data-state": pct === null ? "" : pct >= C.PASS ? "ok" : "caution", text: resultText(r) })
        ]);
        box.appendChild(li);
      });
      show("list");
    });
  }

  function start(g) {
    var mods = published(g).map(function (m) { return m.id; });
    $("[data-ct-title]").textContent = g.title;
    $("[data-ct-intro]").textContent = T("Загружаю вопросы…");
    show("intro");
    return Promise.all(mods.map(function (id) {
      return getJSON(base + "quiz/" + id + ".json").then(function (b) { return [id, b]; }).catch(function () { return [id, null]; });
    })).then(function (pairs) {
      var banks = {};
      pairs.forEach(function (p) { if (p[1]) banks[p[0]] = p[1]; });
      var titles = {};
      g.modules.forEach(function (m) { titles[m.id] = m.title; });
      S().getBlocks().then(function (best) {
        $("[data-ct-intro]").textContent = C.sizeFor(Object.keys(banks).length) + T(" вопросов из модулей блока, среди них задания «найди ошибку». Порог ") +
          C.PASS + T(" %. Каждый запуск — новый набор вопросов. Твой результат: ") + resultText(best[g.id]) + ".";
      });
      var go = $("[data-ct-start]");
      go.onclick = function () { run(g, C.draw(mods, banks), titles); };
    });
  }

  function run(g, drawn, titles) {
    var picks = drawn.map(function () { return null; });
    var box = $("[data-ct-questions]"); box.innerHTML = "";
    drawn.forEach(function (x, i) {
      var q = x.q, name = "ct-q" + i;
      var opts = q.options.map(function (o, j) { return j; });
      for (var k = opts.length - 1; k > 0; k--) { var r = Math.floor(Math.random() * (k + 1)), t = opts[k]; opts[k] = opts[r]; opts[r] = t; }
      var fs = h("fieldset", { class: "ct-q gc-panel", "data-ct-q": String(i) }, [
        h("legend", { class: "gc-label gc-muted", text: T("Вопрос ") + (i + 1) + T(" из ") + drawn.length + " · " + (titles[x.module] || x.module) }),
        q.kind === "apply" ? h("p", { class: "gc-tag uav-quiz__kind", text: T("НАЙДИ ОШИБКУ") }) : null,
        h("p", { class: "uav-quiz__q", text: q.q }),
        q.fragment ? h("pre", { class: "uav-quiz__fragment", text: q.fragment }) : null
      ]);
      opts.forEach(function (j) {
        var input = h("input", { type: "radio", name: name, value: String(j), onchange: function () { picks[i] = j; } });
        fs.appendChild(h("label", { class: "ct-opt" }, [input, h("span", { text: q.options[j] })]));
      });
      box.appendChild(fs);
    });
    $("[data-ct-submit]").onclick = function () {
      var missing = picks.filter(function (p) { return p === null; }).length;
      if (missing && !window.confirm(T("Без ответа вопросов: ") + missing + T(". Сдать как есть? Они засчитаются как неверные."))) return;
      finish(g, drawn, picks);
    };
    show("run");
    window.scrollTo({ top: 0, behavior: "instant" });   // a new screen of the test starts at its top, no glide
  }

  function finish(g, drawn, picks) {
    var r = C.grade(drawn, picks);
    S().setBlock(g.id, { correct: r.correct, total: r.total, ts: Date.now() });
    $("[data-ct-score]").textContent = (r.passed ? T("Сдан: ") : T("Не сдан: ")) + r.correct + T(" из ") + r.total + " · " + r.pct + "% (" + T("порог ") + C.PASS + "%)";
    $("[data-ct-score]").setAttribute("data-state", r.passed ? "ok" : "caution");
    var ol = $("[data-ct-review]"); ol.innerHTML = "";
    drawn.forEach(function (x, i) {
      var ok = picks[i] === x.q.answer;
      ol.appendChild(h("li", { "data-state": ok ? "ok" : "caution" }, [
        h("p", { text: x.q.q }),
        h("p", { class: "gc-muted", text: (ok ? T("Верно: ") : T("Неверно. Правильный ответ: ")) + x.q.options[x.q.answer] }),
        x.q.explain ? h("p", { text: x.q.explain }) : null,
        h("p", {}, [h("a", { href: base + "m/" + x.module + ".html", text: T("К уроку") })])
      ]));
    });
    $("[data-ct-again]").onclick = function () { start(g); };
    show("result");
    window.scrollTo({ top: 0, behavior: "instant" });   // a new screen of the test starts at its top, no glide
  }

  document.addEventListener("DOMContentLoaded", function () {
    if (!C || !window.UAVProgress) return;
    var id = (/[?&]block=([a-z0-9-]+)/.exec(location.search) || [])[1];
    getJSON(base + "api/v1/curriculum.json").then(function (cur) {
      var groups = cur.groups.filter(function (g) { return published(g).length; });
      var g = groups.filter(function (x) { return x.id === id; })[0];
      if (g) return start(g);
      return renderList(groups);
    }).catch(function () { $("[data-ct-intro]").textContent = T("Не удалось загрузить данные курса."); show("intro"); });
  });
})();

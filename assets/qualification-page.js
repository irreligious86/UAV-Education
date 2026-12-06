/*
 * pages/qualification.html: review of a practical qualification (docs/QUALIFICATION.md).
 *   ?dir=<betaflight|inav|ardupilot|px4|engineer> — the review form of that direction
 *   no parameter                                  — the list of directions
 * Data: api/v1/qualifications.json (rules) and api/v1/curriculum.json (capstones: deliverables, criteria, rubric).
 * Nothing is sent anywhere: the verdict is computed here (assets/qualification.js) and the record is downloaded.
 */
var T = (typeof window !== "undefined" && window.T) || function (s, v) { return v ? s.replace(/\{(\w+)\}/g, function (m, k) { return k in v ? v[k] : m; }) : s; };
(function () {
  "use strict";
  var base = document.body.getAttribute("data-base") || "../";
  var Q = window.UAVQualification;

  function $(s) { return document.querySelector(s); }
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "text") el.textContent = attrs[k];
      else if (k === "class") el.className = attrs[k];
      else if (k.indexOf("on") === 0) el.addEventListener(k.slice(2), attrs[k]);
      else el.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) el.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return el;
  }
  function getJSON(url) { return fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  function show(name) { document.querySelectorAll("[data-qf]").forEach(function (el) { el.hidden = el.getAttribute("data-qf") !== name; }); }

  function verdictOf(k) {
    return { incomplete: ["", T("оценка не завершена")], accepted: ["ok", T("ПРИНЯТО")], "not-accepted": ["critical", T("НЕ ПРИНЯТО")],
             provisional: ["caution", T("ПРИНЯТО ПРЕДВАРИТЕЛЬНО (только SITL)")] }[k];
  }

  function titleOf(cur, id) {
    var p = cur.paths.filter(function (x) { return x.id === id; })[0];
    if (p) return p.title;
    var g = cur.groups.filter(function (x) { return x.id === id; })[0];
    return g ? g.title : id;
  }

  function renderList(q, cur) {
    var ul = $("[data-qf-list]"); ul.innerHTML = "";
    q.directions.forEach(function (d) {
      ul.appendChild(h("li", { class: "qf-dir" }, [
        h("a", { href: "qualification.html?dir=" + encodeURIComponent(d.id), text: titleOf(cur, d.id) }),
        h("span", { class: "gc-muted", text: " · " + T("проектов: {n}", { n: d.required.length + (d.oneOf.length ? 1 : 0) }) + " · " + T("обязательных пунктов: {n}", { n: d.gates.length }) })
      ]));
    });
    show("list");
  }

  function renderForm(q, cur, d) {
    var caps = {};
    cur.groups.forEach(function (g) { if (g.capstone) caps[g.capstone.id] = g.capstone; });
    var rowsOf = function (c) { return (caps[c] && caps[c].rubric || []).length; };
    var review = { chosen: null, variant: null, sitlOnly: false, mode: "self", student: "", reviewer: "",
                   date: new Date().toISOString().slice(0, 10), scores: {}, gates: {}, defense: d.defense.map(function () { return ""; }) };

    $("[data-qf-title]").textContent = T("Квалификация: {t}", { t: titleOf(cur, d.id) });
    var setup = $("[data-qf-setup]"); setup.innerHTML = "";

    // who and how
    var modeSel = h("select", { "data-qf-mode": "", onchange: function () { review.mode = modeSel.value; modeHint.textContent = modeText(); update(); } },
      q.modes.map(function (m) { return h("option", { value: m.id, text: m.label }); }));
    function modeText() { return q.modes.filter(function (m) { return m.id === review.mode; })[0].counts; }
    var modeHint = h("span", { class: "gc-muted qf-hint", text: modeText() });
    function field(label, key, type) {
      var inp = h("input", { type: type || "text", value: review[key], oninput: function () { review[key] = inp.value; update(); } });
      return h("label", { class: "qf-field" }, [h("span", { text: label }), inp]);
    }
    setup.appendChild(h("div", { class: "qf-fields" }, [
      h("label", { class: "qf-field" }, [h("span", { text: T("Режим") }), modeSel]),
      field(T("Студент"), "student"), field(T("Проверяющий"), "reviewer"), field(T("Дата"), "date", "date"), modeHint
    ]));
    if (d.oneOf.length) {
      setup.appendChild(h("p", { class: "gc-label", text: T("Проект на выбор студента") }));
      d.oneOf.forEach(function (c) {
        var r = h("input", { type: "radio", name: "qf-oneof", value: c, "data-qf-oneof": c, onchange: function () { review.chosen = c; drawCaps(); } });
        setup.appendChild(h("label", { class: "qf-choice" }, [r, " " + (caps[c] ? caps[c].title : c)]));
      });
    }
    Q.variantsOf(d).forEach(function (v) {
      var cb = h("input", { type: "checkbox", "data-qf-variant": v, onchange: function () { review.variant = cb.checked ? v : null; drawCaps(); } });
      setup.appendChild(h("label", { class: "qf-choice" }, [cb, " " + T("Вариант проекта: {v}", { v: v })]));
    });
    if (d.provisionalSitl) {
      var sb = h("input", { type: "checkbox", "data-qf-sitl": "", onchange: function () { review.sitlOnly = sb.checked; update(); } });
      setup.appendChild(h("label", { class: "qf-choice" }, [sb, " " + T("Сдано только в SITL")]));
    }
    if (d.note) setup.appendChild(h("p", { class: "gc-muted", text: d.note }));

    var pk = $("[data-qf-package]"); pk.innerHTML = "";
    q.package.forEach(function (x) { pk.appendChild(h("li", { text: x })); });

    var levelHelp = $("[data-qf-levels]"); levelHelp.innerHTML = "";
    q.levels.forEach(function (l) { levelHelp.appendChild(h("li", {}, [h("strong", { text: l.score + " — " + l.label }), ": " + l.hint])); });

    function drawCaps() {
      var box = $("[data-qf-caps]"); box.innerHTML = "";
      var list = Q.capstonesOf(d, review.chosen), gates = Q.gatesOf(d, list, review.variant);
      list.forEach(function (cid) {
        var c = caps[cid]; if (!c) return;
        review.scores[cid] = review.scores[cid] || [];
        var sec = h("section", { class: "gc-panel qf-cap", "data-qf-cap": cid }, [
          h("h2", { class: "gc-title" }, [h("a", { href: base + "cap/" + cid + ".html", text: c.title })]),
          h("p", { class: "gc-label gc-muted", text: T("Что должно быть в комплекте") }),
          h("ul", {}, (c.deliverables || []).map(function (x) { return h("li", { text: x }); }))
        ]);
        var mine = gates.filter(function (g) { return g.capstone === cid; });
        if (mine.length) {
          sec.appendChild(h("p", { class: "gc-label gc-muted", text: T("Обязательные пункты: отметь, только если видишь доказательство (лог, видео, тест)") }));
          var ul = h("ul", { class: "gc-checklist" });
          mine.forEach(function (g) {
            var k = Q.gateKey(g);
            var cb = h("input", { type: "checkbox", "data-qf-gate": k, onchange: function () { review.gates[k] = cb.checked; update(); } });
            if (review.gates[k]) cb.checked = true;
            ul.appendChild(h("li", {}, [h("label", {}, [cb, h("span", { text: c.criteria[g.criterion] + (g.variant ? " (" + g.variant + ")" : "") })])]));
          });
          sec.appendChild(ul);
        }
        var tb = h("tbody");
        (c.rubric || []).forEach(function (r, i) {
          var cell = h("div", { class: "qf-score" });
          [0, 1, 2].forEach(function (v) {
            var rb = h("input", { type: "radio", name: "qf-" + cid + "-" + i, value: String(v), "data-qf-score": cid + ":" + i,
                                  "aria-label": r.criterion + ": " + v, onchange: function () { review.scores[cid][i] = v; update(); } });
            if (review.scores[cid][i] === v) rb.checked = true;
            cell.appendChild(h("label", {}, [rb, " " + v]));
          });
          // the score sits under the row name, so it stays visible when a narrow screen scrolls the table
          tb.appendChild(h("tr", {}, [h("th", { scope: "row" }, [h("span", { text: r.criterion }), cell]), h("td", { class: "rubric__bad", text: r.bad }),
                                      h("td", { class: "rubric__good", text: r.good })]));
        });
        sec.appendChild(h("div", { class: "widget__table-wrap" }, [h("table", { class: "rubric" }, [
          h("thead", {}, [h("tr", {}, [h("th", { text: T("Критерий") }), h("th", { text: T("Плохо") }), h("th", { text: T("Хорошо") })])]), tb])]));
        box.appendChild(sec);
      });
      update();
    }

    var dq = $("[data-qf-defense]"); dq.innerHTML = "";
    d.defense.forEach(function (x, i) {
      var ta = h("textarea", { rows: "2", "data-qf-answer": String(i), oninput: function () { review.defense[i] = ta.value; } });
      dq.appendChild(h("li", {}, [h("p", { text: x }), ta]));
    });

    function update() {
      var e = Q.evaluate(q, d, review, rowsOf), v = verdictOf(e.verdict);
      var tag = $("[data-qf-verdict]");
      tag.textContent = v[1]; tag.setAttribute("data-state", v[0]);
      var lines = [T("Баллы: {s} из {m} ({p} %), порог {t} ({pp} %)", { s: e.scored, m: e.max, p: e.pct, t: e.passScore, pp: q.passPct }),
                   T("Обязательные пункты: подтверждено {n} из {m}", { n: e.gates.length - e.missing.length, m: e.gates.length })];
      if (e.zeros) lines.push(T("Строк с оценкой 0: {n}", { n: e.zeros }));
      if (e.blank) lines.push(T("Не оценено строк: {n}", { n: e.blank }));
      if (e.needsChoice) lines.push(T("Выбери проект на выбор студента."));
      var ul = $("[data-qf-summary]"); ul.innerHTML = "";
      lines.forEach(function (x) { ul.appendChild(h("li", { text: x })); });
      return e;
    }

    $("[data-qf-download]").onclick = function () {
      var rec = Q.record(q, d, review, rowsOf);
      var blob = new Blob([JSON.stringify(rec, null, 1) + "\n"], { type: "application/json" });
      var a = h("a", { href: URL.createObjectURL(blob), download: "qualification-" + d.id + "-" + (review.student || "student").replace(/[^\w.-]+/g, "_") + "-" + rec.date + ".json" });
      document.body.appendChild(a); a.click(); a.remove();
    };
    $("[data-qf-print]").onclick = function () { window.print(); };
    drawCaps();
    show("form");
  }

  document.addEventListener("DOMContentLoaded", function () {
    if (!Q) return;
    var id = (/[?&]dir=([a-z0-9-]+)/.exec(location.search) || [])[1];
    Promise.all([getJSON(base + "api/v1/qualifications.json"), getJSON(base + "api/v1/curriculum.json")]).then(function (r) {
      var q = r[0], cur = r[1];
      var d = q.directions.filter(function (x) { return x.id === id; })[0];
      if (d) renderForm(q, cur, d); else renderList(q, cur);
    }).catch(function () { $("[data-qf-error]").hidden = false; });
  });
})();

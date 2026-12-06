/*
 * pages/competencies.html: the competence map (docs/COMPETENCIES.md). Levels per skill from the progress document
 * (assets/grading.js) and imported qualification records (assets/competencies.js); records are imported here and kept
 * in the progress document under "quals" (synced to the account like the rest of progress).
 */
var T = (typeof window !== "undefined" && window.T) || function (s, v) { return v ? s.replace(/\{(\w+)\}/g, function (m, k) { return k in v ? v[k] : m; }) : s; };
(function () {
  "use strict";
  var base = document.body.getAttribute("data-base") || "../";
  var C = window.UAVCompetencies;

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
  function msg(text, state) { var m = $("[data-cm-msg]"); m.textContent = text || ""; m.setAttribute("data-state", state || ""); m.hidden = !text; }

  function levels() {
    return { proven: [T("ПОДТВЕРЖДЕНО"), "ok"], can: [T("УМЕЕТ"), "ok"], knows: [T("ЗНАЕТ"), "info"] };
  }
  function modeLabel(m) { return m === "instructor" ? T("преподаватель") : m === "peer" ? T("взаимная проверка") : T("самопроверка"); }
  var IMPORT_ERRORS = function (e) {
    return { "not-json-object": T("Это не запись приёмки: ожидался JSON-объект."), format: T("Это не запись приёмки (формат uav-qualification/1)."),
             direction: T("В записи нет направления."), mode: T("Неизвестный режим проверки в записи."),
             verdict: T("Неизвестный вердикт в записи."), date: T("Дата в записи не в формате ГГГГ-ММ-ДД.") }[e] || T("Запись не прочитана.");
  };

  var data = null;   // {comp, titles, labLinks}

  function render() {
    return Promise.all([window.UAVGrading.load(base), window.UAVProgress.getQuals()]).then(function (r) {
      var grades = r[0].grades, quals = r[1] || {}, confirmed = C.confirmedGates(quals);
      renderRecords(quals);
      var counts = { proven: 0, can: 0, knows: 0 };
      var box = $("[data-cm-domains]"); box.innerHTML = "";
      data.comp.domains.forEach(function (d) {
        var sec = h("section", { class: "gc-panel cm-domain" }, [h("h2", { class: "gc-title", text: d.title })]);
        var ul = h("ul", { class: "cm-skills" });
        data.comp.skills.filter(function (s) { return s.domain === d.id; }).forEach(function (s) {
          var L = C.skillLevel(s, grades, confirmed), lv = levels()[L.level];
          if (L.level) counts[L.level]++;
          var meta = T("модули {a}/{b} · лабораторные {c}/{d}", { a: L.studied, b: L.modules, c: L.verified, d: L.labs }) + " · " +
            (L.provable ? T("пункты квалификации {a}/{b}", { a: L.gatesOk, b: L.gates }) : T("без пунктов квалификации: высший уровень — УМЕЕТ"));
          var next = null;
          if (L.nextModule) next = h("a", { href: base + "m/" + L.nextModule + ".html", text: T("Дальше: модуль «{t}»", { t: data.titles[L.nextModule] || L.nextModule }) });
          else if (L.nextLab) next = h("a", { href: base + "m/" + L.nextLab + ".html", text: T("Дальше: лабораторная «{t}» — записать результаты", { t: data.titles[L.nextLab] || L.nextLab }) });
          else if (L.level === "can" && L.provable) next = h("a", { href: "qualification.html", text: T("Дальше: приёмка практической квалификации") });
          ul.appendChild(h("li", { class: "cm-skill", "data-cm-skill": s.id, "data-level": L.level || "" }, [
            h("p", { class: "cm-skill__head" }, [h("strong", { text: s.title }), " ",
              lv ? h("span", { class: "gc-tag", "data-state": lv[1], "data-cm-level": "", text: lv[0] }) : h("span", { class: "gc-tag", "data-cm-level": "", text: T("НЕ НАЧАТ") })]),
            h("p", { text: s.can }),
            h("p", { class: "gc-muted cm-skill__meta", text: meta }),
            L.by.length ? h("p", { class: "gc-muted", "data-cm-by": "", text: T("Подтвердил: {who}", { who: L.by.map(function (x) { return (x.reviewer || "?") + " (" + modeLabel(x.mode) + ", " + x.date + ")"; }).join("; ") }) }) : null,
            next ? h("p", { class: "cm-skill__next" }, [next]) : null
          ]));
        });
        sec.appendChild(ul);
        box.appendChild(sec);
      });
      $("[data-cm-summary]").textContent = T("Навыков: {n} · подтверждено {p} · умеет {c} · знает {k}",
        { n: data.comp.skills.length, p: counts.proven, c: counts.can, k: counts.knows });
    });
  }

  function renderRecords(quals) {
    var ul = $("[data-cm-records]"); ul.innerHTML = "";
    var ids = Object.keys(quals).sort();
    $("[data-cm-norecords]").hidden = ids.length > 0;
    ids.forEach(function (id) {
      var r = quals[id];
      var counts = r.verdict === "accepted" && (r.mode === "peer" || r.mode === "instructor");
      ul.appendChild(h("li", { "data-cm-record": id }, [
        h("span", { text: r.direction + " · " + r.date + " · " + (r.reviewer || "?") + " (" + modeLabel(r.mode) + ") · " + r.verdict + " " }),
        h("span", { class: "gc-tag", "data-state": counts ? "ok" : "", text: counts ? T("подтверждает") : T("не подтверждает") }), " ",
        h("button", { type: "button", class: "cm-remove", onclick: function () { window.UAVProgress.removeQual(id).then(render); }, text: T("удалить") })
      ]));
    });
  }

  function importFile(file) {
    var fr = new FileReader();
    fr.onload = function () {
      var parsed;
      try { parsed = JSON.parse(fr.result); } catch (e) { msg(T("Файл не прочитан как JSON."), "critical"); return; }
      var n = C.normQual(parsed);
      if (n.error) { msg(IMPORT_ERRORS(n.error), "critical"); return; }
      window.UAVProgress.addQual(n.record).then(function (id) {
        if (!id) { msg(T("Записей уже 30: удали старые, чтобы добавить новую."), "caution"); return; }
        var counts = n.record.verdict === "accepted" && n.record.mode !== "self";
        msg(counts ? T("Запись добавлена.") : T("Запись добавлена, но навыки не подтверждает: нужна принятая запись взаимной проверки или преподавателя."), counts ? "ok" : "caution");
        render();
      });
    };
    fr.readAsText(file);
  }

  document.addEventListener("DOMContentLoaded", function () {
    if (!C || !window.UAVProgress || !window.UAVGrading) return;
    var input = $("[data-cm-import]");
    input.addEventListener("change", function () { if (input.files[0]) importFile(input.files[0]); input.value = ""; });
    Promise.all([getJSON(base + "api/v1/competencies.json"), getJSON(base + "api/v1/curriculum.json")]).then(function (r) {
      var titles = {};
      r[1].groups.forEach(function (g) { g.modules.forEach(function (m) { titles[m.id] = m.title; }); });
      data = { comp: r[0], titles: titles };
      return render();
    }).catch(function () { msg(T("Не удалось загрузить данные курса."), "critical"); });
  });
})();

/*
 * pages/admin.html: grades of all students (admin, superadmin), study groups (staff) and role management (superadmin).
 * The database decides what this page may read or change (RLS, set_role); the page only shows it.
 * Scores are computed with the same UAVGrading.moduleGrade the student sees.
 */
var T = (typeof window !== "undefined" && window.T) || function (s) { return s; };   // assets/i18n.js
(function () {
  "use strict";

  var ROLE = { student: T("студент"), admin: T("админ"), superadmin: T("суперадмин") };
  var base = "../";
  var model = { rows: [], meta: null, titles: {}, me: null, cohorts: [], members: [], invites: [] };

  function $(sel) { return document.querySelector(sel); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function msg(text, state) { var el = $("[data-acc-msg]"); el.textContent = text || ""; el.setAttribute("data-state", state || ""); }
  function when(ts) { return ts ? new Date(ts).toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" }) : "—"; }

  function gradeStudent(data) {
    data = window.UAVAccount.merge(data, {});
    var done = new Set(data.done), checks = new Set(data.checks);
    var grades = {}, sum = 0, started = 0, studied = 0, mastered = 0, total = model.meta.modules.length;
    model.meta.modules.forEach(function (m) {
      var g = window.UAVGrading.moduleGrade(m, { quiz: data.quiz[m.id] || null, checks: checks, done: done, tasks: data.tasks[m.id] || {},
                                                     evidence: data.evidence });
      grades[m.id] = g; sum += g.score;
      if (g.status !== "none") started++;
      if (g.studied) studied++;
      if (g.credited) mastered++;
    });
    // score: the mean over the started modules (null: none started); course: the mean over all of them, with a decimal,
    // because one finished module out of the whole course rounds to 0
    return { grades: grades, started: started, studied: studied, mastered: mastered, total: total,
             score: started ? Math.round(sum / started) : null, course: (sum / total).toFixed(1) };
  }

  function roleCell(r) {
    var me = model.me;
    if (me.isSuperadmin && r.role !== "superadmin" && r.id !== me.profile.id) {
      return '<select data-role-of="' + esc(r.id) + T('" aria-label="Роль ') + esc(r.username) + '">' +
        ["student", "admin"].map(function (k) { return '<option value="' + k + '"' + (r.role === k ? " selected" : "") + ">" + ROLE[k] + "</option>"; }).join("") + "</select>";
    }
    return '<span class="gc-tag" data-state="' + (r.role === "superadmin" ? "critical" : r.role === "admin" ? "caution" : "ok") + '">' + ROLE[r.role] + "</span>";
  }

  // ------------------------------------------------------------------ cohorts
  function cohortName(id) { var c = model.cohorts.filter(function (x) { return x.id === id; })[0]; return c ? c.name : "?"; }
  function groupsOf(uid) {
    return model.members.filter(function (m) { return m.user_id === uid; }).map(function (m) { return m.cohort_id; })
      .sort(function (a, b) { return cohortName(a).localeCompare(cohortName(b), "ru"); });
  }

  function groupCell(r) {
    var mine = groupsOf(r.id);
    var chips = mine.map(function (cid) {
      return '<button type="button" class="gc-tag" data-unjoin="' + esc(cid) + '" data-user="' + esc(r.id) + T('" title="убрать из группы">') + esc(cohortName(cid)) + " ×</button>";
    }).join(" ");
    var free = model.cohorts.filter(function (c) { return mine.indexOf(c.id) < 0; });
    var add = free.length ? ' <select data-join-of="' + esc(r.id) + T('" aria-label="Добавить ') + esc(r.username) + T(' в группу"><option value="">+ группа</option>') +
      free.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.name) + "</option>"; }).join("") + "</select>" : "";
    return (chips || (model.cohorts.length ? "" : '<span class="gc-muted">—</span>')) + add;
  }

  function renderCohorts() {
    var sel = $("[data-adm-cohort]"), cur = sel.value;
    sel.innerHTML = T('<option value="">все группы</option><option value="-">без группы</option>') + model.cohorts.map(function (c) {
      return '<option value="' + esc(c.id) + '">' + esc(c.name) + "</option>";
    }).join("");
    sel.value = model.cohorts.some(function (c) { return c.id === cur; }) || cur === "-" ? cur : "";
    $("[data-adm-cohorts]").innerHTML = model.cohorts.length ? model.cohorts.map(function (c) {
      var n = model.members.filter(function (m) { return m.cohort_id === c.id; }).length;
      return "<li><strong>" + esc(c.name) + T("</strong> · студентов: ") + n +
        ' <button type="button" class="gc-tag" data-cohort-del="' + esc(c.id) + '" data-name="' + esc(c.name) + T('">удалить группу</button></li>');
    }).join("") : T('<li class="gc-muted">Групп пока нет</li>');
  }

  // ------------------------------------------------------------------ invites: adding a user (docs/MULTIUSER-PLAN.md §16)
  function renderInvites() {
    var sel = $("[data-adm-invite-cohort]"), cur = sel.value;
    sel.innerHTML = T('<option value="">без группы</option>') + model.cohorts.map(function (c) {
      return '<option value="' + esc(c.id) + '">' + esc(c.name) + "</option>";
    }).join("");
    sel.value = model.cohorts.some(function (c) { return c.id === cur; }) ? cur : "";
    var pending = model.invites.filter(function (i) { return !i.used_at; });
    var used = model.invites.filter(function (i) { return i.used_at; });
    function line(i) {
      var who = model.rows.filter(function (r) { return r.id === i.used_by; })[0];
      return "<li>" + (i.used_at ? '<span class="gc-tag" data-state="ok">' + T("аккаунт создан") + "</span> " : "") +
        "<strong>" + esc(i.email) + "</strong>" +
        (i.username ? " · " + esc(i.username) : T(' · <span class="gc-muted">имя выберет сам</span>')) +
        (i.role !== "student" ? ' · <span class="gc-tag" data-state="caution">' + ROLE[i.role] + "</span>" : "") +
        (i.cohort_id ? " · " + esc(cohortName(i.cohort_id)) : "") +
        (i.note ? ' · <span class="gc-muted">' + esc(i.note) + "</span>" : "") +
        " · " + when(i.used_at || i.created_at) +
        (i.used_at && who ? " · " + esc(who.username) : "") +
        (model.me.isSuperadmin ? ' <button type="button" class="gc-tag" data-invite-mail="' + esc(i.email) + '">' +
          (i.used_at ? T("письмо ещё раз") : T("отправить письмо")) + "</button>" : "") +
        (model.me.isSuperadmin ? ' <button type="button" class="gc-tag" data-invite-del="' + esc(i.email) + '">' +
          (i.used_at ? T("убрать запись") : T("отменить")) + "</button>" : "") + "</li>";
    }
    $("[data-adm-invites]").innerHTML = (pending.length ? pending.map(line).join("") : T('<li class="gc-muted">Приглашений пока нет</li>'))
      + used.slice(0, 20).map(line).join("");
  }

  // the account the letter creates needs a name at once (handle_new_user refuses one without): the roster's name,
  // or one made from the address — free among the accounts the page has loaded, which for the superadmin is all of them
  function nameFor(inv) {
    if (inv.username) return inv.username;
    var base = String(inv.email).split("@")[0].toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 28);
    if (base.length < 3) base = ("user_" + base).slice(0, 28);
    var key = window.UAVAccount.usernameKey, taken = {};       // taken by skeleton, as the database compares (0016)
    model.rows.forEach(function (r) { taken[key(r.username)] = 1; });
    model.invites.forEach(function (i) { if (i.username && i.email !== inv.email) taken[key(i.username)] = 1; });
    var name = base, k = 1;
    while (taken[key(name)]) name = base + "_" + (++k);
    return name;
  }

  function mailInvite(inv) {
    var A = window.UAVAccount, name = nameFor(inv);
    return A.mailInvite(inv.email, name).then(function () {
      return loadInvites(T("Письмо отправлено на ") + inv.email + T(": ссылка из него создаёт аккаунт «") + name +
        T("», ведёт в кабинет и просит придумать пароль. Письмо от noreply@voron-cloud.uk — если его нет, пусть проверит «Спам»."));
    });
  }

  function loadInvites(note) {
    var A = window.UAVAccount;
    return A.listInvites().then(function (r) {
      model.invites = r; renderInvites(); if (note) msg(note, "ok");
    }).catch(function (e) { msg(A.humanError(e), "critical"); });
  }

  function visibleRows() {
    var q = ($("[data-adm-filter]").value || "").trim().toLowerCase();
    var g = $("[data-adm-cohort]").value;
    return model.rows.filter(function (r) {
      if (q && String(r.username).toLowerCase().indexOf(q) < 0 && String(r.email).toLowerCase().indexOf(q) < 0) return false;
      var mine = groupsOf(r.id);
      if (g === "-") return mine.length === 0;
      return !g || mine.indexOf(g) >= 0;
    });
  }

  function renderRows() {
    var rows = visibleRows();
    $("[data-adm-rows]").innerHTML = rows.map(function (r) {
      return "<tr>" +
        T('<td data-label="Имя"><button type="button" class="gc-tag" data-detail="') + esc(r.id) + '">' + esc(r.username) + "</button></td>" +
        T('<td data-label="Почта">') + esc(r.email) + "</td>" +
        T('<td data-label="Роль">') + roleCell(r) + "</td>" +
        T('<td data-label="Группы">') + groupCell(r) + "</td>" +
        T('<td data-label="Начато">') + r.g.started + "</td>" +
        T('<td data-label="Изучено">') + r.g.studied + "</td>" +
        T('<td data-label="Освоено">') + r.g.mastered + " / " + r.g.total + "</td>" +
        T('<td data-label="Средний балл">') + (r.g.score === null ? "—" : r.g.score) + "</td>" +
        T('<td data-label="Курс">') + r.g.course + " %</td>" +
        T('<td data-label="Активность">') + when(r.updated_at) + "</td></tr>";
    }).join("") || T('<tr><td colspan="10" class="gc-muted">Никого не нашлось</td></tr>');
  }

  function renderDetail(id) {
    var r = model.rows.filter(function (x) { return x.id === id; })[0];
    var box = $("[data-adm-detail]");
    if (!r) { box.hidden = true; return; }
    var list = Object.keys(r.g.grades).map(function (k) { return r.g.grades[k]; }).filter(function (g) { return g.status !== "none"; })
      .sort(function (a, b) { return b.score - a.score; });
    var labs = (r.data && r.data.labs) || [];
    box.hidden = false;
    box.innerHTML = '<p class="gc-label gc-muted">' + esc(r.username) + T(" — модули в работе и освоенные</p>") +
      (list.length ? T('<div class="md-table-wrap"><table class="md-table"><thead><tr><th>Модуль</th><th>Статус</th><th>Квиз</th><th>Задачи</th><th>Лаб.</th><th>Балл</th></tr></thead><tbody>') +
        list.map(function (g) {
          return T('<tr><td data-label="Модуль"><a href="') + base + "m/" + esc(g.id) + '.html">' + esc(model.titles[g.id] || g.id) + "</a></td>" +
            T('<td data-label="Статус"><span class="gc-tag" data-state="') + window.UAVGrading.statusState(g) + '">' + (window.UAVGrading.statusLabel(g) || "—") + "</span></td>" +
            T('<td data-label="Квиз">') + (g.hasQuiz ? (g.quizPct === null ? "—" : g.quizPct + " %") : T("нет")) + "</td>" +
            T('<td data-label="Задачи">') + (g.tasksTotal ? g.tasksDone + " / " + g.tasksTotal : T("нет")) + "</td>" +
            T('<td data-label="Лаб.">') + (g.labTotal ? g.labDone + " / " + g.labTotal : T("нет")) + "</td>" +
            T('<td data-label="Балл">') + g.score + "</td></tr>";
        }).join("") + "</tbody></table></div>" : T('<p class="gc-muted">Пока ничего не начато.</p>')) +
      (labs.length ? T('<p class="gc-label gc-muted">Результаты грейдеров</p><ul class="progress-labs">') + labs.map(function (l) {
        return "<li>" + esc(l.grader || T("грейдер")) + " · " + esc((Array.isArray(l.labs) ? l.labs : []).join(", ")) + " · " + esc(l.ts || "") + "</li>";
      }).join("") + "</ul>" : "");
    box.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function download(rows, name) {
    var lines = rows.map(function (r) {
      return r.map(function (v) {
        v = String(v == null ? "" : v);
        if (/^[=+\-@\t\r]/.test(v)) v = "'" + v;      // no formulas when the CSV is opened in a spreadsheet
        return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
      }).join(",");
    });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + lines.join("\n")], { type: "text/csv" }));
    a.download = name + "-" + new Date().toISOString().slice(0, 10) + ".csv";
    a.click();
  }

  // ASCII file names: browsers fall back to "download" for some non-ASCII names
  var TR = { "а": "a", "б": "b", "в": "v", "г": "g", "д": "d", "е": "e", "ё": "e", "ж": "zh", "з": "z", "и": "i", "й": "y", "к": "k", "л": "l", "м": "m",
             "н": "n", "о": "o", "п": "p", "р": "r", "с": "s", "т": "t", "у": "u", "ф": "f", "х": "h", "ц": "ts", "ч": "ch", "ш": "sh", "щ": "sch",
             "ъ": "", "ы": "y", "ь": "", "э": "e", "ю": "yu", "я": "ya", "і": "i", "ї": "yi", "є": "ye", "ґ": "g" };
  function slug(s) {
    return String(s).toLowerCase().replace(/[^\u0000-\u007f]/g, function (c) { return TR[c] != null ? TR[c] : "-"; })
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  }

  // exports what the table shows: the search and the group filter apply
  function csv() {
    var g = $("[data-adm-cohort]").value;
    var tag = g === "-" ? "-no-group" : g ? "-" + (slug(cohortName(g)) || "group") : "";
    download([["username", "email", "role", "groups", "started", "studied", "mastered", "total", "score", "course_pct", "updated_at"]].concat(visibleRows().map(function (r) {
      return [r.username, r.email, r.role, groupsOf(r.id).map(cohortName).join("; "), r.g.started, r.g.studied, r.g.mastered, r.g.total, r.g.score, r.g.course, r.updated_at || ""];
    })), "uav-students" + tag);
  }

  function renderAudit(items) {
    var names = {}; model.rows.forEach(function (r) { names[r.id] = r.username; });
    $("[data-adm-audit]").innerHTML = items.length ? items.map(function (a) {
      return "<li>" + when(a.at) + " · " + esc(names[a.actor] || (a.actor ? "?" : T("система"))) + ": " + esc(names[a.target] || "?") + " " +
        esc(ROLE[a.old_role] || "—") + " → " + esc(ROLE[a.new_role]) + "</li>";
    }).join("") : T('<li class="gc-muted">Пусто</li>');
  }

  // ------------------------------------------------------------------ exams
  function loadExams() {
    var A = window.UAVAccount;
    return Promise.all([A.staffExams(), A.examResults()]).then(function (r) {
      model.exams = r[0]; model.examResults = r[1];
      $("[data-adm-exams]").innerHTML = r[0].length ? r[0].map(function (e) {
        var n = r[1].filter(function (x) { return x.exam_id === e.id; }).length;
        return "<li><strong>" + esc(e.title) + "</strong> · " + e.questions_per_attempt + T(" вопр., ") + e.time_limit_min + T(" мин, порог ") + e.pass_pct +
          T(" %, попыток ") + e.attempts_allowed + T(" · попыток сдано: ") + n + " " +
          '<button type="button" class="gc-tag" data-state="' + (e.published ? "ok" : "") + '" data-exam-pub="' + esc(e.id) + '" data-on="' + (e.published ? 0 : 1) + '">' +
          (e.published ? T("опубликован — снять") : T("черновик — опубликовать")) + "</button>" +
          (n ? "" : ' <button type="button" class="gc-tag" data-exam-del="' + esc(e.id) + T('">удалить</button>')) + "</li>";
      }).join("") : T('<li class="gc-muted">Экзаменов нет</li>');
      $("[data-adm-exam-results]").innerHTML = r[1].length ? r[1].map(function (x) {
        return T('<tr><td data-label="Экзамен">') + esc(x.title || "—") + T('</td><td data-label="Студент">') + esc(x.username) +
          T('</td><td data-label="Результат">') + (x.submitted_at ? x.correct + " / " + x.total + " · " + x.score_pct + " %" : T("не сдан")) +
          T('</td><td data-label="Сдан">') + (x.passed ? T("да") : T("нет")) + T('</td><td data-label="Когда">') + when(x.submitted_at || x.started_at) + "</td></tr>";
      }).join("") : T('<tr><td colspan="5" class="gc-muted">Попыток пока нет</td></tr>');
    });
  }

  function examsCsv() {
    var rows = [["exam", "username", "email", "correct", "total", "score_pct", "passed", "submitted_at"]].concat((model.examResults || []).map(function (x) {
      return [x.title, x.username, x.email, x.correct, x.total, x.score_pct, x.passed, x.submitted_at || ""];
    }));
    download(rows, "uav-exam-results");
  }

  // ------------------------------------------------------------------ feedback (docs/MULTIUSER-PLAN.md §14)
  var FB_KIND = { error: T("ошибка"), unclear: T("непонятно"), idea: T("пожелание"), other: T("другое") };
  var FB_STATUS = { new: T("новое"), in_progress: T("в работе"), done: T("сделано"), rejected: T("отклонено") };
  var FB_STATE = { new: "", in_progress: "caution", done: "ok", rejected: "critical" };
  function pages() { try { return JSON.parse(($("#nb-modules") || {}).textContent || "{}"); } catch (e) { return {}; } }

  function renderFeedback() {
    var map = pages(), rows = model.feedback || [];
    var fs = $("[data-fb-status]").value, fk = $("[data-fb-kind]").value, fsec = $("[data-fb-section]");
    var cur = fsec.value, secs = {};
    rows.forEach(function (f) { var k = f.section_key || "-"; var m = map[f.module_id]; secs[k] = (m && m.st) || f.section_key || T("без раздела"); });
    fsec.innerHTML = T('<option value="">все разделы</option>') + Object.keys(secs).sort().map(function (k) {
      return '<option value="' + esc(k) + '">' + esc(secs[k]) + "</option>"; }).join("");
    fsec.value = secs[cur] ? cur : "";
    var shown = rows.filter(function (f) {
      return (!fs || f.status === fs) && (!fk || f.kind === fk) && (!fsec.value || (f.section_key || "-") === fsec.value);
    });
    $("[data-adm-feedback]").innerHTML = shown.length ? shown.map(function (f) {
      var m = map[f.module_id];
      var where = m ? '<a href="' + base + esc(m.u) + (f.anchor ? "#" + esc(encodeURIComponent(f.anchor)) : "") + '">' + esc(m.t) + (f.anchor ? " · #" + esc(f.anchor) : "") + "</a>"
                    : esc(f.module_id || secs[f.section_key || "-"] || "—");
      return '<li class="nb-item" data-fb="' + esc(f.id) + '"><div class="nb-item__head">' + where +
        ' <span class="gc-tag" data-state="' + FB_STATE[f.status] + '">' + esc(FB_STATUS[f.status] || f.status) + "</span>" +
        ' <span class="gc-muted nb-when">' + esc(FB_KIND[f.kind] || f.kind) + " · " + esc(f.username || T("аккаунт удалён")) + " · " + when(f.created_at) +
        (f.page_lang ? " · " + esc(f.page_lang) : "") + "</span></div>" +
        '<p class="nb-excerpt">' + esc(f.body) + "</p>" +
        '<div class="progress-actions"><select data-fb-set-status aria-label="' + T("Статус сообщения") + '">' +
        Object.keys(FB_STATUS).map(function (k) { return '<option value="' + k + '"' + (k === f.status ? " selected" : "") + ">" + FB_STATUS[k] + "</option>"; }).join("") +
        '</select><input class="adm-filter" maxlength="2000" data-fb-note value="' + esc(f.staff_note || "") + T('" placeholder="служебная заметка (автор её не видит)" aria-label="Служебная заметка">') +
        T('<button type="button" class="gc-tag" data-fb-save>сохранить</button>') +
        (model.me.isSuperadmin ? T(' <button type="button" class="gc-tag" data-fb-del>удалить (спам)</button>') : "") + "</div></li>";
    }).join("") : T('<li class="gc-muted">Сообщений нет</li>');
  }

  var FB_PAGE = 500;
  function loadFeedback(more) {
    var have = more === true ? model.feedback || [] : [];
    var before = have.length ? have[have.length - 1].created_at : null;
    return window.UAVAccount.staffFeedback(before, FB_PAGE).then(function (rows) {
      rows = rows || [];
      model.feedback = have.concat(rows);
      $("[data-fb-more]").hidden = rows.length < FB_PAGE;
      renderFeedback();
    })
      .catch(function (e) { msg(window.UAVAccount.humanError(e), "critical"); });
  }

  function wireFeedback() {
    var A = window.UAVAccount;
    ["[data-fb-status]", "[data-fb-kind]", "[data-fb-section]"].forEach(function (sel) { $(sel).addEventListener("change", renderFeedback); });
    $("[data-fb-reload]").addEventListener("click", function () { loadFeedback(); });
    $("[data-fb-more]").addEventListener("click", function () { loadFeedback(true); });
    $("[data-adm-feedback]").addEventListener("click", function (e) {
      var li = e.target.closest("[data-fb]"); if (!li) return;
      var id = Number(li.getAttribute("data-fb"));
      if (e.target.closest("[data-fb-save]")) {
        A.setFeedback(id, li.querySelector("[data-fb-set-status]").value, li.querySelector("[data-fb-note]").value)
          .then(function () { msg(T("Сохранено."), "ok"); return loadFeedback(); }).catch(function (err) { msg(A.humanError(err), "critical"); });
      }
      if (e.target.closest("[data-fb-del]") && window.confirm(T("Удалить это сообщение навсегда?"))) {
        A.deleteFeedback(id).then(loadFeedback).catch(function (err) { msg(A.humanError(err), "critical"); });
      }
    });
  }

  function load(note) {
    var A = window.UAVAccount;
    if (typeof note !== "string") note = "";
    if (!note) msg(T("Загружаю…"));
    return Promise.all([A.listStudents(), A.audit(), A.listCohorts()]).then(function (res) {
      model.rows = res[0].map(function (r) { try { r.g = gradeStudent(r.data); } catch (e) { r.g = gradeStudent({}); } return r; });
      model.cohorts = res[2].cohorts; model.members = res[2].members;
      renderCohorts(); renderRows(); renderAudit(res[1]);
      if (model.me && model.me.isSuperadmin) renderInvites();
      if (note) msg(note, "ok"); else msg("");
    }).catch(function (e) { msg(A.humanError(e), "critical"); });
  }

  function start() {
    var A = window.UAVAccount;
    if (!A || !A.enabled) return;
    Promise.all([
      A.init(),
      fetch(base + "api/v1/grading.json").then(function (r) { return r.json(); }),
      fetch(base + "api/v1/curriculum.json").then(function (r) { return r.json(); })
    ]).then(function (res) {
      var s = res[0]; model.meta = res[1];
      res[2].groups.forEach(function (g) { g.modules.forEach(function (m) { model.titles[m.id] = m.title; }); });
      if (!s.isStaff) return;
      model.me = s;
      $('[data-adm="off"]').hidden = true; $('[data-adm="on"]').hidden = false;
      $("[data-adm-filter]").addEventListener("input", renderRows);
      $("[data-adm-cohort]").addEventListener("change", renderRows);
      function fail(err) { msg(A.humanError(err), "critical"); }
      $("[data-adm-cohort-form]").addEventListener("submit", function (e) {
        e.preventDefault();
        var inp = $("[data-adm-cohort-name]");
        A.createCohort(inp.value).then(function () { inp.value = ""; return load(T("Группа создана.")); }).catch(fail);
      });
      $("[data-adm-cohorts]").addEventListener("click", function (e) {
        var d = e.target.closest("[data-cohort-del]"); if (!d) return;
        if (!window.confirm(T("Удалить группу «") + d.getAttribute("data-name") + T("»? Студенты и их оценки останутся."))) return;
        A.deleteCohort(d.getAttribute("data-cohort-del")).then(function () { return load(T("Группа удалена.")); }).catch(fail);
      });
      if (s.isSuperadmin) {
        $("[data-adm-super-panel]").hidden = false;   // "only ready modules" (assets/app.js initReadyFilter): the superadmin's alone
        $("[data-adm-invites-panel]").hidden = false;
        var form = $("[data-adm-invite-form]");
        form.noValidate = true;                               // the page says what is wrong itself (§15)
        form.addEventListener("submit", function (e) {
          e.preventDefault();
          if (!form.checkValidity()) {
            var r = A.invalidReason(form);
            msg(r.text, "critical");
            if (r.el) { try { r.el.focus(); } catch (err) { /* ignore */ } }
            return;
          }
          var d = Object.fromEntries(new FormData(form).entries()), send = !!d.send;
          delete d.send;
          A.createInvite(d).then(function () {
            form.reset(); renderInvites();
            if (!send) return loadInvites(T("Записано без письма. Студент регистрируется сам на странице «Кабинет» — или отправь письмо кнопкой в списке."));
            return loadInvites().then(function () {
              var inv = model.invites.filter(function (i) { return i.email === String(d.email).trim().toLowerCase(); })[0];
              if (!inv) throw new Error(T("Запись сохранена, но в списке её нет — обнови страницу и отправь письмо кнопкой."));
              return mailInvite(inv);
            });
          }).catch(fail);
        });
        form.querySelectorAll("gc-button[type=submit]").forEach(function (b) { b.addEventListener("click", function () { form.requestSubmit(); }); });
        $("[data-adm-invites]").addEventListener("click", function (e) {
          var m = e.target.closest("[data-invite-mail]");
          if (m) {
            var inv = model.invites.filter(function (i) { return i.email === m.getAttribute("data-invite-mail"); })[0];
            if (inv) { m.disabled = true; mailInvite(inv).catch(fail).then(function () { m.disabled = false; }); }
            return;
          }
          var d = e.target.closest("[data-invite-del]"); if (!d) return;
          var mail = d.getAttribute("data-invite-del");
          if (!window.confirm(T("Удалить запись для ") + mail + T("? Если аккаунт уже создан, он останется."))) return;
          A.deleteInvite(mail).then(function () { return loadInvites(T("Запись удалена.")); }).catch(fail);
        });
        loadInvites();
      }
      $("[data-adm-reload]").addEventListener("click", load);
      $("[data-adm-csv]").addEventListener("click", csv);
      $("[data-adm-exam-csv]").addEventListener("click", examsCsv);
      $("[data-adm-exam-file]").addEventListener("change", function (e) {
        var f = e.target.files[0]; if (!f) return;
        f.text().then(function (t) {
          var bank = JSON.parse(t);
          if (!bank.title) bank.title = f.name.replace(/\.json$/i, "");
          return A.createExam(bank);
        }).then(function () { msg(T("Экзамен загружен черновиком — проверь и опубликуй."), "ok"); return loadExams(); })
          .catch(function (err) { msg(err instanceof SyntaxError ? T("Это не JSON.") : A.humanError(err), "critical"); })
          .then(function () { e.target.value = ""; });
      });
      $("[data-adm-exams]").addEventListener("click", function (e) {
        var p = e.target.closest("[data-exam-pub]"), d = e.target.closest("[data-exam-del]");
        if (p) A.setExamPublished(p.getAttribute("data-exam-pub"), p.getAttribute("data-on") === "1").then(loadExams).catch(function (err) { msg(A.humanError(err), "critical"); });
        if (d) A.deleteExam(d.getAttribute("data-exam-del")).then(loadExams).catch(function (err) { msg(A.humanError(err), "critical"); });
      });
      $("[data-adm-rows]").addEventListener("click", function (e) {
        var b = e.target.closest("[data-detail]"); if (b) renderDetail(b.getAttribute("data-detail"));
        var u = e.target.closest("[data-unjoin]");
        if (u) A.removeFromCohort(u.getAttribute("data-unjoin"), u.getAttribute("data-user")).then(function () { return load(T("Убран из группы.")); }).catch(fail);
      });
      $("[data-adm-rows]").addEventListener("change", function (e) {
        var j = e.target.closest("[data-join-of]");
        if (j) {
          if (!j.value) return;
          j.disabled = true;
          A.addToCohort(j.value, j.getAttribute("data-join-of")).then(function () { return load(T("Добавлен в группу.")); })
            .catch(function (err) { var t = A.humanError(err); return load().then(function () { msg(t, "critical"); }); });
          return;
        }
        var sel = e.target.closest("[data-role-of]"); if (!sel) return;
        sel.disabled = true;
        A.setRole(sel.getAttribute("data-role-of"), sel.value).then(function () { return load(T("Роль изменена.")); })
          .catch(function (err) { var t = A.humanError(err); return load().then(function () { msg(t, "critical"); }); });
      });
      wireFeedback();
      return Promise.all([load(), loadExams(), loadFeedback()]);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();

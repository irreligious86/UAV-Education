/* pages/account.html: register, log in, reset password, profile. Logic lives in account.js (UAVAccount). */
var T = (typeof window !== "undefined" && window.T) || function (s) { return s; };   // assets/i18n.js
(function () {
  "use strict";

  var ROLE = { student: T("студент"), admin: T("админ"), superadmin: T("суперадмин") };
  var SYNC = { idle: "—", loading: T("загрузка"), saving: T("сохраняю"), saved: T("сохранено"), offline: T("нет связи, сохранится позже") };

  function $(sel) { return document.querySelector(sel); }
  function show(name) {
    document.querySelectorAll("[data-acc]").forEach(function (el) { el.hidden = el.getAttribute("data-acc") !== name; });
  }
  function msg(text, state) {
    var el = $("[data-acc-msg]");
    el.textContent = text || "";
    el.setAttribute("data-state", state || "");
    if (text && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  function busy(form, on) { form.querySelectorAll("gc-button, input").forEach(function (b) { b.toggleAttribute("disabled", on); }); }

  // gc-button is not form-associated: submit by hand, and on Enter in any field
  function wireSubmit(form, handler) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!form.reportValidity()) return;
      var data = Object.fromEntries(new FormData(form).entries());
      busy(form, true); msg(T("Связываюсь с сервером…"));
      Promise.resolve().then(function () { return handler(data); })
        .then(function (text) { if (text) msg(text, "ok"); })
        .catch(function (err) { msg(window.UAVAccount.humanError(err), "critical"); })
        .then(function () { busy(form, false); });
    });
    form.querySelectorAll("gc-button[type=submit]").forEach(function (b) { b.addEventListener("click", function () { form.requestSubmit(); }); });
    form.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); form.requestSubmit(); } });
  }

  // the student's own groups (RLS returns only those); fetched once per signed-in user
  var groupsFor = null;
  function loadGroups(s) {
    var uidNow = s.user && s.user.id;
    if (!uidNow || groupsFor === uidNow || !window.UAVAccount.listCohorts) return;
    groupsFor = uidNow;
    window.UAVAccount.listCohorts().then(function (r) {
      var mine = r.members.filter(function (m) { return m.user_id === uidNow; }).map(function (m) { return m.cohort_id; });
      var names = r.cohorts.filter(function (c) { return mine.indexOf(c.id) >= 0; }).map(function (c) { return c.name; });
      $("[data-acc-group-names]").textContent = names.join(", ");
      $("[data-acc-groups]").hidden = names.length === 0;
    }).catch(function () { groupsFor = null; });
  }

  // the student's own feedback and its status (RLS returns only their rows; staff_note is not readable)
  var FB_KIND = { error: T("ошибка"), unclear: T("непонятно"), idea: T("пожелание"), other: T("другое") };
  var FB_STATUS = { new: [T("новое"), ""], in_progress: [T("в работе"), "caution"], done: [T("сделано"), "ok"], rejected: [T("отклонено"), "critical"] };
  var feedbackFor = null;
  function loadFeedback(s) {
    var uidNow = s.user && s.user.id;
    if (!uidNow || feedbackFor === uidNow || !window.UAVAccount.myFeedback) return;
    feedbackFor = uidNow;
    var map = {};
    try { map = JSON.parse(($("#nb-modules") || {}).textContent || "{}"); } catch (e) { /* no map */ }
    window.UAVAccount.myFeedback().then(function (rows) {
      var ul = $("[data-acc-feedback]");
      ul.replaceChildren();
      (rows || []).forEach(function (f) {
        var li = document.createElement("li"); li.className = "nb-item";
        var head = document.createElement("div"); head.className = "nb-item__head";
        var m = map[f.module_id];
        var where = document.createElement(m ? "a" : "span");
        if (m) where.href = "../" + m.u + (f.anchor ? "#" + encodeURIComponent(f.anchor) : "");
        where.textContent = m ? m.t : (f.module_id || f.section_key || "—");
        var st = FB_STATUS[f.status] || [f.status, ""];
        var tag = document.createElement("span"); tag.className = "gc-tag"; tag.setAttribute("data-state", st[1]); tag.textContent = st[0];
        var meta = document.createElement("span"); meta.className = "gc-muted nb-when";
        meta.textContent = (FB_KIND[f.kind] || f.kind) + " · " + new Date(f.created_at).toLocaleDateString();
        head.append(where, tag, meta);
        var body = document.createElement("p"); body.className = "nb-excerpt"; body.textContent = f.body;
        li.append(head, body); ul.append(li);
      });
      ul.hidden = !rows || !rows.length;
      $("[data-acc-feedback-empty]").hidden = !ul.hidden;
    }).catch(function () { feedbackFor = null; });
  }

  function render(s) {
    if (!s.enabled) return;
    if (s.recovery && s.user) return show("recovery");
    if (!s.user) return show("guest");
    show("user");
    var p = s.profile || {};
    $("[data-acc-username]").textContent = p.username || "…";
    var av = $("[data-acc-avatar]"); if (av) av.src = window.UAVAccount.avatarUrl(p);
    var rm = $("[data-acc-avatar-remove]"); if (rm) rm.hidden = !p.avatar;
    $("[data-acc-email]").textContent = p.email || (s.user && s.user.email) || "";
    var role = $("[data-acc-role]");
    role.textContent = ROLE[p.role] || "";
    role.setAttribute("data-state", p.role === "superadmin" ? "critical" : p.role === "admin" ? "caution" : "ok");
    var sync = $("[data-acc-sync]");
    sync.textContent = SYNC[s.sync] || s.sync;
    sync.setAttribute("data-state", s.sync === "saved" ? "ok" : s.sync === "offline" ? "caution" : "");
    var again = $("[data-acc-sync-now]"); if (again) again.hidden = !(s.sync === "offline" || s.sync === "error");   // saving is automatic; the button appears only when it failed
    $("[data-acc-admin]").hidden = !s.isStaff;
    loadGroups(s);
    loadFeedback(s);
    var rename = document.querySelector('[data-form="rename"] input');
    if (rename && !rename.value && p.username) rename.value = p.username;
  }

  function wireTabs() {
    document.querySelectorAll("[data-tab]").forEach(function (t) {
      t.addEventListener("click", function () {
        var name = t.getAttribute("data-tab");
        document.querySelectorAll("[data-tab]").forEach(function (x) { x.setAttribute("data-state", x === t ? "ok" : ""); });
        document.querySelectorAll(".acc-forms [data-form]").forEach(function (f) { f.hidden = f.getAttribute("data-form") !== name; });
        msg("");
      });
    });
  }

  // ------------------------------------------------------------------ preview: the server is not connected yet
  function preview() {
    show("guest");
    $("[data-acc-preview]").hidden = false;
    wireTabs();
    document.querySelectorAll(".acc-forms [data-form]").forEach(function (form) {
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        msg(T("Аккаунты ещё не подключены к серверу. Как только заработают, этой же формой можно будет войти."), "caution");
      });
      form.querySelectorAll("gc-button[type=submit]").forEach(function (b) { b.addEventListener("click", function () { form.requestSubmit(); }); });
    });
    var demoBtn = $("[data-acc-demo]"), demo = false;
    demoBtn.addEventListener("click", function () {
      demo = !demo;
      if (demo) {
        show("user");
        $("[data-acc-demo-note]").hidden = false;
        $("[data-acc-username]").textContent = "pilot_demo";
        $("[data-acc-email]").textContent = "pilot@example.com";
        var role = $("[data-acc-role]"); role.textContent = ROLE.student; role.setAttribute("data-state", "ok");
        var sync = $("[data-acc-sync]"); sync.textContent = SYNC.saved; sync.setAttribute("data-state", "ok");
        var rn = document.querySelector('[data-form="rename"] input'); if (rn) rn.value = "pilot_demo";
        demoBtn.textContent = T("Вернуться к форме входа");
      } else {
        show("guest");
        demoBtn.textContent = T("Показать пример кабинета");
      }
      msg("");
    });
    document.querySelectorAll("[data-acc-sync-now], [data-acc-logout]").forEach(function (b) {
      b.addEventListener("click", function () { msg(T("Это пример: в предпросмотре кнопка ничего не делает."), "caution"); });
    });
    var rename = $('[data-form="rename"]');
    if (rename) rename.addEventListener("submit", function (e) { e.preventDefault(); msg(T("Это пример: в предпросмотре имя не меняется."), "caution"); });
  }

  // profile picture: crop to a square, shrink to 128 x 128 in a canvas, store as WebP (JPEG where WebP is missing)
  function shrinkImage(file) {
    return new Promise(function (resolve, reject) {
      if (!/^image\//.test(file.type)) return reject(new Error(T("Это не картинка.")));
      if (file.size > 15 * 1024 * 1024) return reject(new Error(T("Файл больше 15 МБ.")));
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var n = 128, side = Math.min(img.naturalWidth, img.naturalHeight), c = document.createElement("canvas");
        c.width = c.height = n;
        c.getContext("2d").drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, n, n);
        URL.revokeObjectURL(url);
        var out = c.toDataURL("image/webp", 0.85);
        if (!/^data:image\/webp/.test(out)) out = c.toDataURL("image/jpeg", 0.85);
        resolve(out);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error(T("Картинку не удалось прочитать."))); };
      img.src = url;
    });
  }
  // ready-made pictures: drawn on a canvas, saved the same way as an uploaded photo (a small webp/jpeg data URL)
  var PRESETS = [
    { id: "quad", bg: "#16324f", fg: "#7fd0ff" }, { id: "wing", bg: "#1f3d2b", fg: "#9be564" },
    { id: "prop", bg: "#3d2a14", fg: "#ffb020" }, { id: "target", bg: "#3a1820", fg: "#ff7a70" },
    { id: "sat", bg: "#2a2145", fg: "#b9a1ff" }, { id: "cell", bg: "#12383a", fg: "#3fd5e0" }
  ];
  function drawPreset(pr, n) {
    var c = document.createElement("canvas"); c.width = c.height = n;
    var g = c.getContext("2d"), u = n / 128;
    g.fillStyle = pr.bg; g.fillRect(0, 0, n, n);
    g.strokeStyle = pr.fg; g.fillStyle = pr.fg; g.lineWidth = 7 * u; g.lineCap = "round"; g.lineJoin = "round";
    var line = function (x1, y1, x2, y2) { g.beginPath(); g.moveTo(x1 * u, y1 * u); g.lineTo(x2 * u, y2 * u); g.stroke(); };
    var ring = function (x, y, r) { g.beginPath(); g.arc(x * u, y * u, r * u, 0, 6.2832); g.stroke(); };
    var dot = function (x, y, r) { g.beginPath(); g.arc(x * u, y * u, r * u, 0, 6.2832); g.fill(); };
    if (pr.id === "quad") { line(40, 40, 88, 88); line(88, 40, 40, 88); [[36, 36], [92, 36], [36, 92], [92, 92]].forEach(function (p) { ring(p[0], p[1], 15); }); dot(64, 64, 9); }
    else if (pr.id === "wing") { g.beginPath(); g.moveTo(64 * u, 26 * u); g.lineTo(108 * u, 92 * u); g.lineTo(64 * u, 78 * u); g.lineTo(20 * u, 92 * u); g.closePath(); g.stroke(); line(64, 78, 64, 104); }
    else if (pr.id === "prop") { g.beginPath(); g.ellipse(64 * u, 40 * u, 11 * u, 26 * u, 0, 0, 6.2832); g.stroke(); g.beginPath(); g.ellipse(64 * u, 88 * u, 11 * u, 26 * u, 0, 0, 6.2832); g.stroke(); dot(64, 64, 8); }
    else if (pr.id === "target") { ring(64, 64, 34); line(64, 18, 64, 44); line(64, 84, 64, 110); line(18, 64, 44, 64); line(84, 64, 110, 64); dot(64, 64, 5); }
    else if (pr.id === "sat") { g.strokeRect(50 * u, 50 * u, 28 * u, 28 * u); g.strokeRect(14 * u, 54 * u, 26 * u, 20 * u); g.strokeRect(88 * u, 54 * u, 26 * u, 20 * u); line(40, 64, 50, 64); line(78, 64, 88, 64); line(64, 50, 64, 30); dot(64, 26, 6); }
    else { g.strokeRect(26 * u, 44 * u, 70 * u, 44 * u); line(102, 56, 102, 76); g.fillRect(36 * u, 54 * u, 14 * u, 24 * u); g.fillRect(56 * u, 54 * u, 14 * u, 24 * u); }
    return c;
  }
  function toDataUrl(c) {
    var out = c.toDataURL("image/webp", 0.9);
    return /^data:image\/webp/.test(out) ? out : c.toDataURL("image/jpeg", 0.9);
  }
  function wireAvatar(A) {
    var input = $("[data-acc-avatar-file]"), pick = $("[data-acc-avatar-pick]"), rm = $("[data-acc-avatar-remove]"), pic = $("[data-acc-avatar]");
    if (!input || !pick) return;
    var save = function (dataUrl, done) {
      msg(T("Сохраняю картинку…"));
      return A.setAvatar(dataUrl).then(function () { msg(done, "ok"); }).catch(function (e) { msg(A.humanError(e), "critical"); });
    };
    var take = function (f) { if (f) shrinkImage(f).then(function (d) { return save(d, T("Фото обновлено.")); }, function (e) { msg(A.humanError(e), "critical"); }); };
    pick.addEventListener("click", function () { input.click(); });
    input.addEventListener("change", function () { take(input.files && input.files[0]); input.value = ""; });
    if (pic) {
      pic.setAttribute("role", "button"); pic.setAttribute("tabindex", "0"); pic.title = T("Загрузить фото");
      pic.addEventListener("click", function () { input.click(); });
      pic.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); } });
      ["dragenter", "dragover"].forEach(function (ev) { pic.addEventListener(ev, function (e) { e.preventDefault(); pic.setAttribute("data-drop", ""); }); });
      ["dragleave", "drop"].forEach(function (ev) { pic.addEventListener(ev, function (e) { e.preventDefault(); pic.removeAttribute("data-drop"); }); });
      pic.addEventListener("drop", function (e) { take(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]); });
    }
    if (rm) rm.addEventListener("click", function () { save(null, T("Фото убрано.")); });
    var box = $("[data-acc-avatar-presets]");
    if (box && !box.firstChild) PRESETS.forEach(function (pr) {
      var b = document.createElement("button"); b.type = "button"; b.className = "acc-avatar-preset"; b.setAttribute("data-preset", pr.id);
      b.setAttribute("aria-label", T("Готовая картинка") + " " + pr.id);
      b.appendChild(drawPreset(pr, 44));
      b.addEventListener("click", function () { save(toDataUrl(drawPreset(pr, 128)), T("Картинка выбрана.")); });
      box.appendChild(b);
    });
  }

  function start() {
    var A = window.UAVAccount;
    if (!A || !A.enabled) return preview();
    show("loading");
    wireTabs();
    // assets/backend-config.js signupOpen: false while the server cannot send confirmation mail yet
    if ((window.UAV_BACKEND || {}).signupOpen === false) {
      var rt = $('[data-tab="register"]'), rf = $('[data-form="register"]');
      if (rt) rt.hidden = true;
      if (rf) {
        rf.hidden = true;
        var note = document.createElement("p");
        note.className = "gc-muted"; note.setAttribute("data-signup-closed", "");
        note.textContent = T("Регистрация новых аккаунтов откроется в ближайшие дни. Сейчас вход только для уже созданных аккаунтов.");
        rf.parentNode.insertBefore(note, rf);
      }
    }
    wireSubmit($('[data-form="login"]'), function (d) { return A.signIn(d.email, d.password).then(function () { return ""; }); });
    wireSubmit($('[data-form="register"]'), function (d) {
      return A.signUp(d.email, d.username, d.password).then(function (r) {
        return r.needsConfirmation ? T("Готово. Открой письмо и подтверди почту, потом войди.") : T("Аккаунт создан.");
      });
    });
    wireSubmit($('[data-form="forgot"]'), function (d) {
      return A.resetPassword(d.email).then(function () { return T("Если такая почта есть, ссылка для смены пароля уже в пути."); });
    });
    wireSubmit($('[data-form="newpass"]'), function (d) { return A.updatePassword(d.password).then(function () { return T("Пароль обновлён."); }); });
    wireSubmit($('[data-form="rename"]'), function (d) { return A.rename(d.username).then(function () { return T("Имя сохранено."); }); });
    wireAvatar(A);
    var armed = false;   // second click forces logout when progress is not synced
    $("[data-acc-logout]").addEventListener("click", function () {
      A.signOut(armed).then(function () { armed = false; msg(T("Вышел. Копия прогресса в этом браузере стёрта."), "ok"); })
        .catch(function (e) { if (e.unsynced) { armed = true; msg(e.message + T(" Нажми «Выйти» ещё раз, чтобы выйти всё равно."), "critical"); } else msg(A.humanError(e), "critical"); });
    });
    $("[data-acc-sync-now]").addEventListener("click", function () { A.syncNow(); });
    // the language is chosen only in the header dropdown; when signed in, assets/i18n.js saves it in the profile too
    A.onChange(render);
    A.init().then(render);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();

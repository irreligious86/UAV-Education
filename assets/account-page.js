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

  // ------------------------------------------------------------------ settings (this browser; synced once accounts are on)
  var SETTINGS = "uav-student:settings";
  function readSettings() { try { var v = JSON.parse(localStorage.getItem(SETTINGS) || "{}"); return v && typeof v === "object" ? v : {}; } catch (e) { return {}; } }
  // colour theme: the same attribute the head script sets before first paint (scripts/build_site.py THEME_BOOT)
  function applyTheme(t) {
    var opt = document.querySelector('[data-setting="theme"] option[value="' + t + '"]');
    document.documentElement.setAttribute("data-theme", opt ? t : "dark");
  }
  function wireSettings() {
    var cur = readSettings();
    var note = $("[data-setting-saved]");
    document.querySelectorAll("[data-setting]").forEach(function (el) {
      var key = el.getAttribute("data-setting");
      if (el.type === "checkbox") el.checked = !!cur[key]; else if (cur[key] != null) el.value = cur[key];
      el.addEventListener("change", function () {
        var next = readSettings();
        next[key] = el.type === "checkbox" ? el.checked : el.value;
        if (key === "theme") applyTheme(el.value);
        var acc = window.UAVUserData && window.UAVUserData.signedIn();
        try { localStorage.setItem(SETTINGS, JSON.stringify(next)); if (note) note.textContent = acc ? T("Сохранено; уходит в аккаунт.") : T("Сохранено в этом браузере."); }
        catch (e) { if (note) note.textContent = T("Браузер не даёт сохранить настройки (приватный режим?)."); }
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
  function wireAvatar(A) {
    var input = $("[data-acc-avatar-file]"), pick = $("[data-acc-avatar-pick]"), rm = $("[data-acc-avatar-remove]");
    if (!input || !pick) return;
    pick.addEventListener("click", function () { input.click(); });
    input.addEventListener("change", function () {
      var f = input.files && input.files[0]; if (!f) return;
      msg(T("Загружаю фото…"));
      shrinkImage(f).then(function (d) { return A.setAvatar(d); })
        .then(function () { msg(T("Фото обновлено."), "ok"); })
        .catch(function (e) { msg(A.humanError(e), "critical"); })
        .then(function () { input.value = ""; });
    });
    if (rm) rm.addEventListener("click", function () {
      A.setAvatar(null).then(function () { msg(T("Фото убрано."), "ok"); }).catch(function (e) { msg(A.humanError(e), "critical"); });
    });
  }

  function start() {
    var A = window.UAVAccount;
    wireSettings();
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
    // language of the account: saved in the profile, then the page moves to that language
    var langSel = $("[data-acc-lang]");
    if (langSel && window.UAVI18N) langSel.addEventListener("change", function () { window.UAVI18N.switchTo(langSel.value); });
    A.onChange(render);
    A.init().then(render);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();

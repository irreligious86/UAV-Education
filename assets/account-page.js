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

  // Why the page says it itself instead of trusting reportValidity(): the browser's own bubble is drawn next to the
  // field, and on a phone the keyboard covers it, so a blocked form looks like a button that does nothing (Alex,
  // 2026-12-07: a signup where the iOS keyboard had capitalised the name and the pattern then refused it silently).
  function sayInvalid(form) {
    var bad = form.querySelector(":invalid"), name = bad && bad.getAttribute("name"), v = bad ? bad.value : "";
    if (!bad) return msg(T("Форма не заполнена: проверь поля."), "critical");
    if (bad.validity.valueMissing)
      msg(name === "email" ? T("Укажи почту.") : name === "username" ? T("Укажи имя пользователя.") : T("Укажи пароль."), "critical");
    else if (name === "email") msg(T("Почта написана с ошибкой: нужен вид имя@домен, без пробелов и русских букв."), "critical");
    else if (name === "password") msg(T("Пароль короткий: минимум ") + (bad.getAttribute("minlength") || 10) + T(" символов."), "critical");
    else if (name === "username" && /[^A-Za-z0-9_]/.test(v))
      msg(T("В имени пользователя есть лишние знаки: можно только латинские буквы, цифры и _. Убери: ")
        + v.replace(/[A-Za-z0-9_]/g, "").split("").filter(function (c, i, a) { return a.indexOf(c) === i; }).join(" "), "critical");
    else if (name === "username") msg(T("Имя пользователя: 3–32 символа, латинские буквы, цифры и _."), "critical");
    else msg(T("Поле заполнено не так, как ждёт форма: проверь подсказку под ним."), "critical");
    try { bad.focus(); } catch (e) { /* ignore */ }
  }

  // The name is stored in lower case (account.js signUp/rename lowercase it), so lower it while it is typed: the
  // student sees the name he will actually get, and a capital letter from the phone keyboard stops failing the pattern.
  function wireLowercase(form) {
    form.querySelectorAll('input[name="username"]').forEach(function (inp) {
      inp.addEventListener("input", function () {
        var low = inp.value.toLowerCase();
        if (low === inp.value) return;
        var at = inp.selectionStart, to = inp.selectionEnd;
        inp.value = low;
        try { inp.setSelectionRange(at, to); } catch (e) { /* a field that keeps no selection */ }
      });
    });
  }

  // gc-button is not form-associated: submit by hand, and on Enter in any field
  function wireSubmit(form, handler) {
    wireLowercase(form);
    // novalidate on purpose: requestSubmit() runs the browser's own validation and, when a field fails it, shows its
    // bubble and never fires "submit" — so the page could not say anything, and on a phone the keyboard covers the
    // bubble. With novalidate the submit always reaches us and sayInvalid() writes the reason into the page itself.
    form.noValidate = true;
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!form.checkValidity()) return sayInvalid(form);
      var data = Object.fromEntries(new FormData(form).entries());
      busy(form, true); msg(T("Связываюсь с сервером…"));
      Promise.resolve().then(function () { return handler(data); })
        .then(function (text) { msg(text || "", text ? "ok" : ""); })   // no text: clear «Связываюсь с сервером…»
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
  // ready-made pictures: minimal portraits of different people, drawn on a canvas and saved the same way as an
  // uploaded photo (a small webp/jpeg data URL). Shown only while choosing (Alex, 2026-12-04).
  var PRESETS = [
    { id: "p1", bg: "#1d3557", skin: "#f1c9a5", hair: "#3b2a20", top: "#457b9d", style: "short" },
    { id: "p2", bg: "#3c2a4d", skin: "#e0ac86", hair: "#1c1c1c", top: "#9d4edd", style: "long" },
    { id: "p3", bg: "#1f4037", skin: "#8d5a3b", hair: "#111111", top: "#52b788", style: "curly" },
    { id: "p4", bg: "#4a2c2a", skin: "#f6d5b8", hair: "#b5651d", top: "#e76f51", style: "bun" },
    { id: "p5", bg: "#22333b", skin: "#c68b63", hair: "#2b2b2b", top: "#e9c46a", style: "beard" },
    { id: "p6", bg: "#2b2d42", skin: "#f1c9a5", hair: "#9a9a9a", top: "#8d99ae", style: "bald" },
    { id: "p7", bg: "#14342b", skin: "#a9714b", hair: "#0d5c63", top: "#2a9d8f", style: "scarf" },
    { id: "p8", bg: "#3a2e1f", skin: "#e0ac86", hair: "#5a3825", top: "#bc6c25", style: "cap" }
  ];
  function drawPreset(pr, n) {
    var c = document.createElement("canvas"); c.width = c.height = n;
    var g = c.getContext("2d"), u = n / 128, TAU = 6.2832;
    var circle = function (x, y, r, col) { g.fillStyle = col; g.beginPath(); g.arc(x * u, y * u, r * u, 0, TAU); g.fill(); };
    var ell = function (x, y, rx, ry, col, a0, a1) { g.fillStyle = col; g.beginPath(); g.ellipse(x * u, y * u, rx * u, ry * u, 0, a0 || 0, a1 === undefined ? TAU : a1); g.fill(); };
    g.fillStyle = pr.bg; g.fillRect(0, 0, n, n);
    if (pr.style === "long") ell(64, 66, 34, 44, pr.hair);                       // hair behind the shoulders
    if (pr.style === "scarf") ell(64, 62, 33, 40, pr.hair);                      // head covering
    ell(64, 132, 46, 44, pr.top);                                                // shoulders
    g.fillStyle = pr.skin; g.fillRect(55 * u, 78 * u, 18 * u, 16 * u);           // neck
    circle(64, 56, 25, pr.skin);                                                 // head
    if (pr.style === "short") { ell(64, 46, 26, 20, pr.hair, Math.PI, TAU); }
    else if (pr.style === "long") { ell(64, 46, 27, 22, pr.hair, Math.PI, TAU); }
    else if (pr.style === "curly") { [[44, 42], [54, 32], [66, 29], [78, 33], [86, 43], [40, 54], [89, 55]].forEach(function (p) { circle(p[0], p[1], 10, pr.hair); }); }
    else if (pr.style === "bun") { circle(64, 24, 11, pr.hair); ell(64, 46, 26, 20, pr.hair, Math.PI, TAU); }
    else if (pr.style === "beard") { ell(64, 45, 26, 19, pr.hair, Math.PI, TAU); ell(64, 64, 22, 20, pr.hair, 0.15, Math.PI - 0.15); circle(64, 60, 13, pr.skin); }
    else if (pr.style === "bald") { ell(64, 60, 27, 12, pr.hair, Math.PI * 0.9, Math.PI * 1.1); ell(64, 60, 27, 12, pr.hair, -0.1 * Math.PI, 0.1 * Math.PI); }
    else if (pr.style === "scarf") { ell(64, 44, 27, 20, pr.hair, Math.PI, TAU); }
    else if (pr.style === "cap") { ell(64, 44, 27, 19, pr.top, Math.PI, TAU); g.fillStyle = pr.top; g.fillRect(60 * u, 40 * u, 38 * u, 7 * u); }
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
    // phones and tablets: a second button opens the camera directly (the plain file input offers only the gallery
    // on some Android builds); `capture` is ignored on desktops, so the button is shown for touch devices only
    var cam = $("[data-acc-avatar-camera]"), shoot = $("[data-acc-avatar-shoot]");
    if (cam && shoot && window.matchMedia && window.matchMedia("(pointer: coarse)").matches) {
      shoot.hidden = false;
      shoot.addEventListener("click", function () { cam.click(); });
      cam.addEventListener("change", function () { take(cam.files && cam.files[0]); cam.value = ""; });
    }
    if (pic) {
      pic.setAttribute("role", "button"); pic.setAttribute("tabindex", "0"); pic.title = T("Загрузить фото");
      pic.addEventListener("click", function () { input.click(); });
      pic.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); } });
      ["dragenter", "dragover"].forEach(function (ev) { pic.addEventListener(ev, function (e) { e.preventDefault(); pic.setAttribute("data-drop", ""); }); });
      ["dragleave", "drop"].forEach(function (ev) { pic.addEventListener(ev, function (e) { e.preventDefault(); pic.removeAttribute("data-drop"); }); });
      pic.addEventListener("drop", function (e) { take(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]); });
    }
    if (rm) rm.addEventListener("click", function () { save(null, T("Фото убрано.")); });
    var box = $("[data-acc-avatar-presets]"), choose = $("[data-acc-avatar-choose]");
    if (choose && box) choose.addEventListener("click", function () {
      box.hidden = !box.hidden; choose.setAttribute("aria-expanded", String(!box.hidden));
    });
    if (box && !box.firstChild) PRESETS.forEach(function (pr) {
      var b = document.createElement("button"); b.type = "button"; b.className = "acc-avatar-preset"; b.setAttribute("data-preset", pr.id);
      b.setAttribute("aria-label", T("Готовая картинка") + " " + pr.id);
      b.appendChild(drawPreset(pr, 44));
      b.addEventListener("click", function () {
        save(toDataUrl(drawPreset(pr, 128)), T("Картинка выбрана."));
        box.hidden = true; if (choose) choose.setAttribute("aria-expanded", "false");   // the row is needed only while choosing
      });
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
    // the name is set once; the form stays folded behind the pencil next to it
    var rf = $('[data-form="rename"]'), ro = $("[data-acc-rename-open]");
    if (ro && rf) ro.addEventListener("click", function () {
      rf.hidden = !rf.hidden; ro.setAttribute("aria-expanded", String(!rf.hidden));
      if (!rf.hidden) { var inp = rf.querySelector("input"); inp.value = $("[data-acc-username]").textContent; inp.focus(); inp.select(); }
    });
    wireSubmit(rf, function (d) { return A.rename(d.username).then(function () { rf.hidden = true; if (ro) ro.setAttribute("aria-expanded", "false"); return T("Имя сохранено."); }); });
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

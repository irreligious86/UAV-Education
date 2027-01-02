/*
 * Accounts and server sync (docs/MULTIUSER-PLAN.md). Off unless assets/backend-config.js enables it:
 * with the flag off this file only defines window.UAVAccount with enabled=false and touches nothing.
 *
 * With the flag on:
 *   - Supabase Auth (email + password, username stored in the profile);
 *   - progress stays in localStorage (offline works), and every local write is pushed to the
 *     progress row of the logged-in user (debounced); on login the local and server documents are
 *     merged so nothing studied anonymously is lost;
 *   - logout clears this browser's copy (shared computers).
 * Access rules are enforced by the database (RLS); nothing here is a security boundary.
 *
 * Test hook: window.UAV_BACKEND.client may hold a ready client object with the same surface.
 */
var T = (typeof window !== "undefined" && window.T) || function (s) { return s; };   // assets/i18n.js
(function () {
  "use strict";

  var CFG = window.UAV_BACKEND || { enabled: false };
  var KEY = "uav-student:progress:v1";
  var PENDING = "uav-student:sync-pending";
  var OWNER = "uav-student:owner";            // whose progress sits in this browser (shared computers)
  var PRIVATE = ["uav-student:notes:v1", "uav-student:bookmarks:v1", "uav-student:history:v1", "uav-student:userdata-sync"];   // assets/user-data.js
  // personal tables (0007) and the columns the browser reads back
  var DATA_TABLES = { user_notes: "module_id,anchor,label,body,updated_at", user_bookmarks: "module_id,anchor,label,updated_at" };
  var DOC_TABLES = { user_settings: "data", user_history: "items" };
  // usernames as people write them (migration 0016, Alex 8 December): Latin and Cyrillic letters, digits, and inside the
  // name space _ - . ' ’; starts and ends with a letter or a digit; 3–32 characters; case kept. The same rule is
  // public.valid_username() in the database, and usernameKey() mirrors public.username_key(), the uniqueness skeleton.
  var NAME_CH = "A-Za-z\u0410-\u044F\u0401\u0451\u0406\u0456\u0407\u0457\u0404\u0454\u0490\u04910-9";
  var NAME_SEP = "_ .'\u2019-";
  var USERNAME_RE = new RegExp("^[" + NAME_CH + "](?:[" + NAME_CH + NAME_SEP + "]*[" + NAME_CH + "])?$");
  function usernameProblem(u) {
    u = String(u == null ? "" : u);
    var bad = u.replace(new RegExp("[" + NAME_CH + NAME_SEP + "]", "g"), "");
    if (bad) return T("В имени есть знаки, которые нельзя использовать: ") + Array.from(bad).filter(function (c, i, a) { return a.indexOf(c) === i; })
      .map(function (c) { return /\s/.test(c) ? T("невидимый пробел") : c; }).join(" ") + T(". Можно буквы (латиница и кириллица), цифры, пробел и _ - . ' внутри имени.");
    var n = Array.from(u).length;
    if (n < 3 || n > 32) return T("Имя пользователя: от 3 до 32 символов.");
    if (u.indexOf("  ") >= 0) return T("В имени два пробела подряд: оставь один.");
    if (!USERNAME_RE.test(u)) return T("Имя должно начинаться и заканчиваться буквой или цифрой.");
    return "";
  }
  var KEY_FROM = "\u0430\u0435\u043E\u0440\u0441\u0443\u0445\u043A\u043C\u0442\u0432\u043D\u0437\u0456\u0457\u0458\u0451\u0491 -.'\u2019";
  var KEY_TO = "aeopcyxkmtbh3iije\u0433_____";
  function usernameKey(u) {
    return Array.from(String(u || "").toLowerCase()).map(function (c) { var i = KEY_FROM.indexOf(c); return i < 0 ? c : KEY_TO.charAt(i); }).join("");
  }
  var MIN_PASSWORD = 8;   // Alex, 8 December (was 10); the server's GOTRUE_PASSWORD_MIN_LENGTH matches

  // ------------------------------------------------------------------ pure merge (unit-tested)
  // tolerate anything: the document may come from another device, an old version or a hostile edit
  function arr(x) { return Array.isArray(x) ? x : []; }
  function obj(x) { return x && typeof x === "object" && !Array.isArray(x) ? x : {}; }
  function isStr(x) { return typeof x === "string"; }
  // Evidence per lab criterion (docs/PROGRESS-STATUSES.md): {"<module>:lab:<i>": {src: "record"|"grader", ...}}.
  // Only well-formed entries survive; grader marks of imported results (labs[].marks) become grader entries, so an
  // old document gains its evidence on first read (idempotent).
  var EVIDENCE_ID = /^[a-z0-9-]{1,64}:(lab|cap):\d{1,2}$/, RECORD_MAX = 300;
  function normEntry(e) {
    e = obj(e);
    var ts = typeof e.ts === "number" && isFinite(e.ts) ? e.ts : 0;
    if (e.src === "grader") return { src: "grader", key: isStr(e.key) ? e.key.slice(0, 200) : "", ts: ts };
    if (e.src !== "record") return null;
    var out = { src: "record", ts: ts };
    if (isStr(e.t) && e.t.trim()) out.t = e.t.trim().slice(0, RECORD_MAX);
    var v = obj(e.v), vv = {}, n = 0;
    Object.keys(v).slice(0, 12).forEach(function (k) {
      if (/^[a-z][a-z0-9_]{0,31}$/.test(k) && typeof v[k] === "number" && isFinite(v[k])) { vv[k] = v[k]; n++; }
    });
    if (n) out.v = vv;
    return out.t || out.v ? out : null;
  }
  function normEvidence(ev, labs) {
    var out = {};
    Object.keys(obj(ev)).forEach(function (id) {
      if (!EVIDENCE_ID.test(id)) return;
      var e = normEntry(ev[id]);
      if (e) out[id] = e;
    });
    labs.forEach(function (l) {
      arr(l.marks).filter(isStr).forEach(function (m) {
        if (!EVIDENCE_ID.test(m) || (out[m] && out[m].src === "grader")) return;
        out[m] = { src: "grader", key: isStr(l.key) ? l.key.slice(0, 200) : "", ts: 0 };
      });
    });
    return out;
  }
  // practice control tests per block (docs/CONTROL-TESTS.md): {blockId: {correct, total, ts, attempts, last}}
  function normBlocks(b) {
    var out = {};
    Object.keys(obj(b)).forEach(function (id) {
      var r = obj(b[id]);
      if (!/^[a-z0-9-]{1,64}$/.test(id) || !(typeof r.total === "number" && r.total > 0 && r.total <= 100) ||
          !(typeof r.correct === "number" && r.correct >= 0 && r.correct <= r.total)) return;
      var x = { correct: r.correct, total: r.total, ts: typeof r.ts === "number" ? r.ts : 0 };
      if (typeof r.attempts === "number" && r.attempts > 0) x.attempts = Math.floor(r.attempts);
      if (typeof r.last === "number") x.last = r.last;
      out[id] = x;
    });
    return out;
  }
  // imported qualification records (docs/COMPETENCIES.md): {id: {direction, capstones, mode, reviewer, student, date,
  // verdict, gates: {"cap-x:i": bool}, variant?}}; at most 30, anything malformed dropped
  var QUAL_VERDICTS = { accepted: 1, "not-accepted": 1, provisional: 1, incomplete: 1 };
  function normQuals(q) {
    var out = {};
    Object.keys(obj(q)).slice(0, 30).forEach(function (id) {
      var r = obj(q[id]);
      if (!isStr(id) || id.length > 160 || !/^[a-z0-9-]{1,32}$/.test(r.direction || "") ||
          ["self", "peer", "instructor"].indexOf(r.mode) < 0 || !QUAL_VERDICTS[r.verdict] ||
          !/^\d{4}-\d{2}-\d{2}$/.test(r.date || "")) return;
      var gates = {};
      Object.keys(obj(r.gates)).slice(0, 40).forEach(function (k) {
        if (/^[a-z0-9-]{1,64}:\d{1,2}$/.test(k) && typeof r.gates[k] === "boolean") gates[k] = r.gates[k];
      });
      var x = { direction: r.direction, capstones: arr(r.capstones).filter(isStr).slice(0, 4), mode: r.mode,
                reviewer: isStr(r.reviewer) ? r.reviewer.slice(0, 100) : "", student: isStr(r.student) ? r.student.slice(0, 100) : "",
                date: r.date, verdict: r.verdict, gates: gates };
      if (isStr(r.variant) && r.variant) x.variant = r.variant.slice(0, 32);
      out[id] = x;
    });
    return out;
  }
  function norm(d) {
    d = obj(d);
    var labs = arr(d.labs).filter(function (l) { return l && typeof l === "object" && !Array.isArray(l); });
    return { done: arr(d.done).filter(isStr), checks: arr(d.checks).filter(isStr), quiz: obj(d.quiz), tasks: obj(d.tasks),
             labs: labs, evidence: normEvidence(d.evidence, labs), blocks: normBlocks(d.blocks), quals: normQuals(d.quals) };
  }
  // grader evidence wins over a record; between two records the newer one
  function pickEvidence(x, y) {
    if (!x) return y;
    if (!y) return x;
    if (x.src !== y.src) return x.src === "grader" ? x : y;
    return (y.ts || 0) > (x.ts || 0) ? y : x;
  }

  function ratio(q) { return q && q.total ? q.correct / q.total : -1; }

  function merge(a, b) {
    a = norm(a); b = norm(b);
    var out = { done: [], checks: [], quiz: {}, tasks: {}, labs: [], evidence: {}, blocks: {}, quals: {} };
    // records are files the student imported: the union, the same id keeps one copy (both sides hold the same file)
    Object.keys(a.quals).concat(Object.keys(b.quals)).sort().forEach(function (k) {
      if (Object.keys(out.quals).length < 30) out.quals[k] = a.quals[k] || b.quals[k];
    });
    Object.keys(a.blocks).concat(Object.keys(b.blocks)).sort().forEach(function (k) {
      var x = a.blocks[k] || null, y = b.blocks[k] || null;
      var best = !x ? y : !y ? x : ratio(x) > ratio(y) ? x : ratio(y) > ratio(x) ? y : ((x.ts || 0) >= (y.ts || 0) ? x : y);
      var r = Object.assign({}, best);
      var att = Math.max((x && x.attempts) || 0, (y && y.attempts) || 0);
      if (att) r.attempts = att;
      var last = Math.max((x && x.last) || 0, (y && y.last) || 0);
      if (last) r.last = last;
      out.blocks[k] = r;
    });
    Object.keys(a.evidence).concat(Object.keys(b.evidence)).sort().forEach(function (id) {
      out.evidence[id] = pickEvidence(a.evidence[id], b.evidence[id]);
    });
    out.done = Array.from(new Set(a.done.concat(b.done))).sort();
    out.checks = Array.from(new Set(a.checks.concat(b.checks))).sort();
    Object.keys(a.quiz).concat(Object.keys(b.quiz)).forEach(function (k) {
      var x = obj(a.quiz[k]), y = obj(b.quiz[k]);
      if (!Object.keys(x).length) x = null;
      if (!Object.keys(y).length) y = null;
      var best = !x ? y : !y ? x : ratio(x) > ratio(y) ? x : ratio(y) > ratio(x) ? y : ((x.ts || 0) >= (y.ts || 0) ? x : y);
      var r = Object.assign({}, best);
      var att = Math.max((x && x.attempts) || 0, (y && y.attempts) || 0);
      if (att) r.attempts = att;
      var last = Math.max((x && x.last) || 0, (y && y.last) || 0);
      if (last) r.last = last;
      out.quiz[k] = r;
    });
    Object.keys(a.tasks).concat(Object.keys(b.tasks)).forEach(function (m) {
      var t = Object.assign({}, obj(a.tasks[m]), obj(b.tasks[m]));
      Object.keys(t).forEach(function (id) { if (!t[id]) delete t[id]; });
      out.tasks[m] = t;
    });
    var seen = {};
    a.labs.concat(b.labs).forEach(function (l) {
      var key = l.key || JSON.stringify(l);
      if (!seen[key]) { seen[key] = true; out.labs.push(l); }
    });
    out.labs.sort(function (x, y) { return String(y.ts || "").localeCompare(String(x.ts || "")); });
    return out;
  }

  function same(a, b) { return JSON.stringify(merge(a, {})) === JSON.stringify(merge(b, {})); }

  // ------------------------------------------------------------------ local storage helpers
  function readLocal() { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { return {}; } }
  function writeLocal(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* storage off */ } }
  // keepUnsynced: the session ended by itself (expired, revoked) — progress, notes and bookmarks that never reached the
  // server stay, with the owner mark, so the same account pushes them at its next login and any other account wipes them
  function clearLocal(keepUnsynced) {
    var kept = keepUnsynced && window.UAVUserData && window.UAVUserData.keepUnsynced ? window.UAVUserData.keepUnsynced() : 0;
    try {
      var keptProgress = keepUnsynced && isPending() && localStorage.getItem(OWNER);
      if (!keptProgress) { localStorage.removeItem(KEY); localStorage.removeItem(PENDING); }
      if (!kept && !keptProgress) localStorage.removeItem(OWNER);
      // exam picks of this account must not stay for the next person on a shared browser (review 2026-11-09, L5)
      Object.keys(localStorage).forEach(function (k) { if (k.indexOf("uav-student:exam-draft:") === 0) localStorage.removeItem(k); });
      // notes, bookmarks and reading history are personal too (they are on the server); settings stay
      if (!kept) PRIVATE.forEach(function (k) { localStorage.removeItem(k); });
    } catch (e) { /* ignore */ }
  }
  // Progress of another account left in this browser is wiped, never merged into the next account;
  // anonymous (ownerless) progress is merged on first login, as intended; until then it is unsynced.
  function claimLocal(id) {
    try {
      var o = localStorage.getItem(OWNER);
      if (o && o !== id) clearLocal();
      if (!o && localStorage.getItem(KEY)) setPending(true);
      localStorage.setItem(OWNER, id);
    } catch (e) { /* ignore */ }
  }
  function setPending(v) { try { if (v) localStorage.setItem(PENDING, "1"); else localStorage.removeItem(PENDING); } catch (e) { /* ignore */ } }
  function isPending() { try { return localStorage.getItem(PENDING) === "1"; } catch (e) { return false; } }

  // ------------------------------------------------------------------ state and events
  var st = { client: null, session: null, profile: null, recovery: false, sync: "idle", error: "" };
  // read before supabase-js consumes the hash: an invite or a recovery link carries its type there
  var INVITED = typeof location !== "undefined" && /[#&]type=(invite|recovery)\b/.test(location.hash || "");
  var listeners = [];
  function notify() { listeners.forEach(function (cb) { try { cb(snapshot()); } catch (e) { console.error(e); } }); renderNav(); }
  function snapshot() {
    return { enabled: !!CFG.enabled, user: st.session ? st.session.user : null, profile: st.profile,
             recovery: st.recovery, sync: st.sync, error: st.error,
             isStaff: !!(st.profile && (st.profile.role === "admin" || st.profile.role === "superadmin")),
             isSuperadmin: !!(st.profile && st.profile.role === "superadmin") };
  }

  function base() { return (document.body && document.body.getAttribute("data-base")) || ""; }   // the language tree
  function root() { return (document.body && (document.body.getAttribute("data-root") || document.body.getAttribute("data-base"))) || ""; }   // shared assets

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script"); s.src = src; s.onload = resolve;
      s.onerror = function () { reject(new Error(T("не удалось загрузить ") + src)); };
      document.head.appendChild(s);
    });
  }

  function getClient() {
    if (CFG.client) return Promise.resolve(CFG.client);
    var make = function () {
      return window.supabase.createClient(CFG.url, CFG.anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    };
    if (window.supabase && window.supabase.createClient) return Promise.resolve(make());
    return loadScript(root() + "assets/vendor/supabase/supabase.js").then(make);
  }

  // ------------------------------------------------------------------ errors in plain Russian
  // the profile picture, or a generated one: initials on a colour taken from the username
  function avatarUrl(p) {
    if (p && p.avatar) return p.avatar;
    var name = (p && p.username) || "?", h = 0;
    for (var i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
    var ini = name.replace(/[^a-z0-9]/gi, "").slice(0, 2).toUpperCase() || "?";
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="32" fill="hsl(' + h + ',45%,32%)"/>' +
      '<text x="32" y="41" text-anchor="middle" font-family="system-ui,sans-serif" font-size="26" font-weight="600" fill="hsl(' + h + ',70%,88%)">' + ini + '</text></svg>';
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }

  function humanError(err) {
    var m = (err && (err.message || err.error_description || String(err))) || T("неизвестная ошибка");
    // the site is newer than the server's database: a migration is not applied yet (tools/vps/install-upkeep.sh)
    if (/could not find the ('[a-z_]+' column of '[a-z_]+'|table '[a-z_.]+') in the schema cache/i.test(m))
      return T("Эта функция ещё не включена на сервере: база не обновлена. Администратору: запустить tools/vps/install-upkeep.sh (применяет миграции).");
    if (/invalid login credentials/i.test(m)) return T("Неверная почта или пароль.");
    if (/failed to fetch|networkerror|load failed|fetch/i.test(m)) return T("Нет связи с сервером аккаунтов. Проверь интернет и попробуй ещё раз через минуту.");
    if (/signups? not allowed|signup.*disabled/i.test(m)) return T("Регистрация новых аккаунтов пока закрыта.");
    if (/already registered|already exists/i.test(m)) return T("Эта почта уже зарегистрирована. Войди или восстанови пароль.");
    if (/email not confirmed/i.test(m)) return T("Почта не подтверждена: открой ссылку из письма.");
    // narrow on purpose: a bare /username/ also swallowed the invite messages below ("this username is taken")
    if (/database error saving new user|username must be|profiles_username/i.test(m))
      return T("Имя пользователя занято или похоже на чужое (заглавные буквы, похожие латинские и кириллические буквы и разделители не делают имя новым). Возьми другое.");
    if (/feedback rate limit/i.test(m)) return T("Слишком много сообщений: не больше 10 в час и 50 в сутки. Попробуй позже.");
    if (/user_notes limit reached/i.test(m)) return T("Достигнут предел: не больше 2000 заметок на аккаунт.");
    if (/user_bookmarks limit reached/i.test(m)) return T("Достигнут предел: не больше 1000 закладок на аккаунт.");
    if (/feedback_body_check|feedback_kind_check|feedback_target/i.test(m)) return T("Сообщение: от 10 до 4000 символов и тип из списка.");
    if (/feedback_(anchor|page_lang|module_id|section_key)_check/i.test(m)) return T("Сообщение не принято: неверная ссылка на урок или раздел.");
    if (/user_(notes|bookmarks)_(module_id|anchor)_check|bad module or anchor/i.test(m)) return T("Заметка или закладка с неверной ссылкой на урок — сервер её не примет.");
    if (/user_notes_body_check|bad note text/i.test(m)) return T("Заметка пустая или длиннее 8000 символов.");
    // GoTrue answers in English; these are the texts a student actually runs into on the signup form
    // (checked against learn.voron-cloud.uk/auth/v1/signup, 7 December 2026 — docs/MULTIUSER-PLAN.md §15).
    var wait = m.match(/you can only request this after (\d+) seconds?/i);
    if (wait) return T("Подожди ") + wait[1] + T(" с до следующей попытки: письма сервер отправляет не чаще раза в минуту.");
    if (/unable to validate email address|email_address_invalid|email address.*invalid/i.test(m))
      return T("Почта написана с ошибкой: нужен вид имя@домен, без пробелов и русских букв.");
    if (/email rate limit exceeded|over_email_send_rate_limit/i.test(m))
      return T("Сервер исчерпал запас писем на сегодня. Попробуй позже или напиши администратору курса.");
    if (/error sending (confirmation|recovery|magic link)|smtp/i.test(m))
      return T("Сервер не смог отправить письмо: аккаунт не создан. Попробуй через несколько минут, а если повторится — напиши администратору курса.");
    var least = m.match(/password should be at least (\d+)/i);
    if (least) return T("Пароль короткий: минимум ") + Math.max(Number(least[1]), MIN_PASSWORD) + T(" символов.");
    if (/rate limit|too many/i.test(m)) return T("Слишком много попыток, подожди минуту.");
    if (/no attempts left/i.test(m)) return T("Попытки на этот экзамен закончились.");
    if (/time is up/i.test(m)) return T("Время вышло: попытка не принята.");
    if (/not open now/i.test(m)) return T("Экзамен сейчас закрыт (вне окна сдачи).");
    if (/already submitted/i.test(m)) return T("Эта попытка уже сдана.");
    if (/already has attempts/i.test(m)) return T("По экзамену уже есть попытки: вопросы и сам экзамен менять нельзя, можно только снять с публикации.");
    if (/confirmed account/i.test(m)) return T("Нужен вход с подтверждённой почтой.");
    // invites (migration 0014)
    if (/this e-?mail already has an account/i.test(m)) return T("На эту почту уже есть аккаунт: приглашение не нужно, роль и группу меняй в таблице студентов.");
    if (/this username is taken/i.test(m)) return T("Это имя пользователя уже занято.");
    if (/signups? not allowed for otp|signups? not allowed/i.test(m)) return T("Регистрация на сервере закрыта, поэтому письмо не ушло: аккаунт можно создать только на сервере командой add-user.sh.");
    if (/token has expired or is invalid|otp_expired|otp expired|invalid otp/i.test(m)) return T("Код не подошёл или устарел. Проверь цифры и почту; если письму больше часа — запроси новое (зарегистрируйся ещё раз или нажми «Забыли пароль»).");
    if (/this invite has been used/i.test(m)) return T("Этим приглашением уже воспользовались: менять его нельзя, можно только удалить запись.");
    if (/invites_pkey|invites_username_key/i.test(m)) return T("Такое приглашение уже есть.");
    if (/invites_username_check/i.test(m)) return T("Имя пользователя: 3–32 символа — буквы (латиница и кириллица), цифры, внутри имени пробел и _ - . '.");
    if (/invites_email_check/i.test(m)) return T("Почта написана с ошибкой: нужен вид имя@домен, без пробелов и русских букв.");
    if (/invites_note_check/i.test(m)) return T("Заметка: от 1 до 200 символов.");
    if (/invites_role_check/i.test(m)) return T("Роль в приглашении: student или admin.");
    if (/row-level security policy for table "invites"/i.test(m)) return T("Приглашения создаёт только суперадмин.");
    if (/cohorts_name_unique/i.test(m)) return T("Группа с таким названием уже есть.");
    if (/cohort_members_pkey/i.test(m)) return T("Студент уже в этой группе.");
    if (/cohorts_name_check/i.test(m)) return T("Название группы — от 2 до 100 символов.");
    if (/no such exam/i.test(m)) return T("Экзамен не найден или не опубликован.");
    if (/failed to fetch|network/i.test(m)) return T("Нет связи с сервером. Прогресс сохраняется локально и уйдёт позже.");
    if (/password/i.test(m) && /least|short|weak/i.test(m)) return T("Пароль слишком простой: минимум ") + MIN_PASSWORD + T(" символов.");
    return m;
  }

  function check(res) {
    if (res && res.error) throw res.error;
    return res ? res.data : null;
  }

  // ------------------------------------------------------------------ profile and sync
  function uid() { return st.session && st.session.user ? st.session.user.id : null; }

  function loadProfile() {
    var get = function (cols) { return st.client.from("profiles").select(cols).eq("id", uid()).single().then(check); };
    // a server that has not applied a newer migration yet (no avatar column) must not lose the whole profile
    return get("id,username,email,role,created_at,lang,avatar")
      .catch(function () { return get("id,username,email,role,created_at,lang"); })
      .then(function (p) { st.profile = p; applyLanguage(); });
  }

  var pushTimer = null;
  var mergedFor = null;   // the account whose server copy has been merged into this browser since its login
  function push(data) {
    if (!uid()) return Promise.resolve();
    if (mergedFor !== uid()) return syncDown();   // the first sync failed: merge first, a push would overwrite the server copy
    st.sync = "saving"; notify();
    return st.client.from("progress").upsert({ user_id: uid(), data: norm(data) }).then(check)
      .then(function () { if (same(readLocal(), data)) setPending(false); st.sync = "saved"; st.error = ""; notify(); })
      .catch(function (e) { setPending(true); st.sync = "offline"; st.error = humanError(e); notify(); });
  }
  function schedulePush() {
    // no session, but the browser still belongs to an account (offline with an expired token): not on the server yet
    if (!uid()) { try { if (localStorage.getItem(OWNER)) setPending(true); } catch (e) { /* storage off */ } return; }
    setPending(true);
    clearTimeout(pushTimer);
    pushTimer = setTimeout(function () { push(readLocal()); }, 1200);
  }

  var loginHooks = [];
  function syncDown() {
    var id = uid();
    loginHooks.forEach(function (cb) { try { cb(uid()); } catch (e) { console.error(e); } });   // assets/user-data.js
    st.sync = "loading"; notify();
    return st.client.from("progress").select("data,updated_at").eq("user_id", uid()).maybeSingle().then(check)
      .then(function (row) {
        if (uid() !== id) return;   // logged out meanwhile: this answer is not for whoever uses the browser now
        var server = row ? row.data : {};
        var local = readLocal();
        var merged = merge(local, server);
        writeLocal(merged);
        mergedFor = id;
        if (!same(merged, server) || isPending()) return push(merged);
        st.sync = "saved"; notify();
      })
      .catch(function (e) { st.sync = "offline"; st.error = humanError(e); notify(); });
  }

  // ------------------------------------------------------------------ account language (docs/I18N.md)
  // The account's language wins over the browser's: after login the site moves to it on any device.
  // An account without a language yet takes the one the visitor is using now.
  // A language picked in the header (assets/i18n.js switchTo) is applied to the page at once and kept in
  // "uav-lang-pending" until the server confirms the profile row holds it; while it is pending, the profile's
  // stored language never moves the page back (Alex, 2026-12-05: "the front end reacts instantly").
  var LANG_PENDING = "uav-lang-pending";
  function pendingLanguage() {
    try { return (localStorage.getItem(LANG_PENDING) || "").split("|")[0] || null; } catch (e) { return null; }
  }
  function clearPending(code) {
    try { if (pendingLanguage() === code) localStorage.removeItem(LANG_PENDING); } catch (e) { /* storage off */ }
  }

  function applyLanguage() {
    var I = window.UAVI18N, p = st.profile;
    if (!I || !p) return;
    var want = pendingLanguage();
    if (want && I.urlFor(want)) {
      I.remember(want);
      if (p.lang === want) clearPending(want);
      else { p.lang = want; saveLanguage(want); }
      if (want !== I.lang) location.replace(I.urlFor(want) + location.search + location.hash);
      return;
    }
    if (!p.lang) { saveLanguage(I.chosen() || I.lang); return; }
    I.remember(p.lang);
    if (p.lang !== I.lang) { var u = I.urlFor(p.lang); if (u) location.replace(u + location.search + location.hash); }
  }

  // one save in flight per language; success only when the returned row holds the new value
  var langSave = null;
  function saveLanguage(code) {
    if (!st.client || !uid()) return Promise.resolve(false);
    if (langSave && langSave.code === code) return langSave.p;
    var p = st.client.from("profiles").update({ lang: code }).eq("id", uid()).select("lang").then(check)
      .then(function (rows) {
        var row = Array.isArray(rows) ? rows[0] : rows;
        if (!row || row.lang !== code) throw new Error(T("Язык не сохранился в аккаунте: сервер не принял изменение."));
        if (st.profile) st.profile.lang = code;
        clearPending(code);
        return true;
      })
      .catch(function (e) { st.error = humanError(e); notify(); return false; })   // stays pending: retried on the next page
      .then(function (ok) { if (langSave && langSave.code === code) langSave = null; return ok; });
    langSave = { code: code, p: p };
    return p;
  }

  // the header switcher (signed in): the page has already moved; this only reaches the server
  function setLanguage(code) {
    if (st.profile) st.profile.lang = code;
    return saveLanguage(code);
  }

  function setSession(session) {
    var before = uid();
    st.session = session || null;
    // an invitation mailed from the admin page (mailInvite) creates the account with a random password nobody
    // knows; the flag in the user's metadata keeps asking for a password of his own until he has set one
    var meta = st.session && st.session.user && st.session.user.user_metadata || {};
    if (meta.invited && !meta.password_set) st.recovery = true;
    if (!st.session) {
      if (before) { try { localStorage.removeItem(LANG_PENDING); } catch (e) { /* storage off */ } }   // never carried to the next account
      st.profile = null; notify(); return Promise.resolve();
    }
    if (before === uid() && st.profile) { notify(); return Promise.resolve(); }
    mergedFor = null;
    claimLocal(uid());   // before any request: whatever fails next, another account's progress is never pushed into this one
    return loadProfile().then(syncDown).catch(function (e) { st.error = humanError(e); notify(); });
  }

  function patchStore() {
    var store = window.UAVProgress;
    if (!store || store.__accountPatched) return;
    var write = store._write, reset = store.reset;
    store._write = function (d) { write.call(store, d); schedulePush(); };
    store.reset = function () { return reset.call(store).then(function () { if (uid()) { mergedFor = uid(); return push({}); } }); };
    store.__accountPatched = true;
  }

  // ------------------------------------------------------------------ nav link
  function markAuth() {
    var r = document.documentElement;
    if (!CFG.enabled) r.removeAttribute("data-auth");
    else r.setAttribute("data-auth", st.profile || uid() ? "user" : "guest");
  }

  function renderNav() {
    markAuth();
    if (!CFG.enabled) return;
    var nav = document.querySelector(".site-header .gc-nav");
    if (!nav) return;
    var a = document.getElementById("nav-account");
    if (!a) { a = document.createElement("a"); a.id = "nav-account"; nav.appendChild(a); }
    a.href = base() + "pages/account.html";
    // one entry for both states (Alex, 2026-12-04): "Кабинет"; signed in, the avatar replaces the icon
    a.textContent = T("Кабинет");
    if (st.profile) {
      var img = document.createElement("img"); img.className = "nav-avatar"; img.alt = ""; img.src = avatarUrl(st.profile);
      a.insertBefore(img, a.firstChild);
      a.title = st.profile.username || "";
    } else a.removeAttribute("title");
    var tab = document.querySelector("[data-acc-admin-tab]"); if (tab) tab.hidden = !snapshot().isStaff;
    // the developer links in the footer (roadmap, curriculum, growth) are for admins, not students; the GitHub link stays public (Alex 23 Dec)
    document.querySelectorAll("[data-staff-only]").forEach(function (el) { el.hidden = !snapshot().isStaff; });
    // the account area: the account page and what it leads to (progress, exams, admin)
    if (/\/pages\/(account|progress|exam|admin)\.html$/.test(location.pathname)) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  }

  // ------------------------------------------------------------------ public API
  var ready;
  function init() {
    if (ready) return ready;
    if (!CFG.enabled) { ready = Promise.resolve(snapshot()); return ready; }
    patchStore();
    ready = getClient().then(function (c) {
      st.client = c;
      c.auth.onAuthStateChange(function (event, session) {
        if (event === "PASSWORD_RECOVERY") st.recovery = true;
        // an invite link (tools/vps/backend/add-user.sh --invite) signs the student in with no password of his own:
        // supabase-js reports it as SIGNED_IN, so the type is read from the hash the page was opened with
        if (event === "SIGNED_IN" && INVITED) { st.recovery = true; INVITED = false; }
        if (event === "SIGNED_OUT") st.recovery = false;
        // a logout of ours wipes everything; an expired or revoked session keeps what never reached the server
        if (event === "SIGNED_OUT") clearLocal(!st.leaving);
        // Deferred on purpose. supabase-js runs this callback while it holds its auth lock, and setSession() loads the
        // profile and syncs progress — database calls that need the same lock. Started from inside the callback, they
        // left the next auth call waiting for good: "Save password" after a reset link hung on «Связываюсь с
        // сервером…» (Alex, 8 December). The library's own advice: dispatch other calls after the callback returns.
        setTimeout(function () { setSession(session); }, 0);
      });
      return c.auth.getSession();
    }).then(function (res) { return setSession(res && res.data ? res.data.session : null); })
      .then(snapshot)
      .catch(function (e) { st.error = humanError(e); notify(); return snapshot(); });
    window.addEventListener("online", function () { if (uid() && isPending()) push(readLocal()); });
    return ready;
  }

  // ------------------------------------------------------------------ forms (docs/MULTIUSER-PLAN.md §15)
  // The page says what is wrong itself: gc-button submits with requestSubmit(), which runs the browser's own
  // validation and never fires "submit" when a field fails it, and on a phone the keyboard covers the browser's
  // bubble. Every form that uses gc-button therefore carries novalidate and asks this for the reason.
  // Lives here, not in account-page.js, because the admin page has its own form and loads only this file.
  function invalidReason(form) {
    var bad = form.querySelector(":invalid"), name = bad && bad.getAttribute("name"), v = bad ? bad.value : "";
    if (!bad) return { el: null, text: T("Форма не заполнена: проверь поля.") };
    if (bad.validity.valueMissing)
      return { el: bad, text: name === "email" ? T("Укажи почту.") : name === "username" ? T("Укажи имя пользователя.") : name === "code" ? T("Введи код из письма.") : T("Укажи пароль.") };
    if (name === "code") return { el: bad, text: T("Код из письма — это 6 цифр.") };
    if (name === "email") return { el: bad, text: T("Почта написана с ошибкой: нужен вид имя@домен, без пробелов и русских букв.") };
    if (name === "password") return { el: bad, text: T("Пароль короткий: минимум ") + (bad.getAttribute("minlength") || MIN_PASSWORD) + T(" символов.") };
    if (name === "username") return { el: bad, text: usernameProblem(v) || T("Имя пользователя: от 3 до 32 символов.") };
    return { el: bad, text: T("Поле заполнено не так, как ждёт форма: проверь подсказку под ним.") };
  }

  // Until 0016 the name was stored in lower case and lowered as it was typed. Now the case is the user's (Alex,
  // 8 December); the function stays for the pages that still call it and does nothing.
  function wireLowercase(form) { return form; }


  function need() { if (!st.client) throw new Error(T("аккаунты выключены")); }

  var api = {
    get enabled() { return !!CFG.enabled; },
    USERNAME_RE: USERNAME_RE, MIN_PASSWORD: MIN_PASSWORD,
    merge: merge, humanError: humanError,
    invalidReason: invalidReason, wireLowercase: wireLowercase, usernameProblem: usernameProblem, usernameKey: usernameKey,
    init: init,
    state: snapshot,
    onChange: function (cb) { listeners.push(cb); },

    signUp: function (email, username, password) {
      need();
      username = String(username || "").trim();
      var pr = usernameProblem(username); if (pr) return Promise.reject(new Error(pr));
      if (String(password || "").length < MIN_PASSWORD) return Promise.reject(new Error(T("Пароль: минимум ") + MIN_PASSWORD + T(" символов.")));
      return st.client.auth.signUp({ email: email, password: password,
        options: { data: { username: username }, emailRedirectTo: location.origin + location.pathname } })
        .then(check).then(function (d) { return { needsConfirmation: !(d && d.session) }; });
    },
    // The letter carries a link and a 6-digit code (Alex, 8 December: the link led to a 404 and there was nowhere
    // to type the code). The code works where the link cannot: another device, a mail app that mangles links.
    // The same field serves sign-up, an invitation and a password reset, so the kinds are tried in turn, the one
    // the page last asked for first.
    verifyCode: function (email, code, first) {
      need();
      email = String(email || "").trim().toLowerCase(); code = String(code || "").replace(/\s+/g, "");
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return Promise.reject(new Error(T("Почта написана с ошибкой: нужен вид имя@домен, без пробелов и русских букв.")));
      if (!/^\d{6,8}$/.test(code)) return Promise.reject(new Error(T("Код из письма — это 6 цифр.")));
      var kinds = ["signup", "recovery", "email"];
      if (first && kinds.indexOf(first) > 0) { kinds.splice(kinds.indexOf(first), 1); kinds.unshift(first); }
      function attempt(i, firstErr) {
        return st.client.auth.verifyOtp({ email: email, token: code, type: kinds[i] }).then(check).then(function (d) {
          if (kinds[i] === "recovery") st.recovery = true;       // a reset code signs in to set a new password
          return setSession(d && d.session).then(function () { return { kind: kinds[i] }; });
        }, function (err) {
          if (i + 1 < kinds.length) return attempt(i + 1, firstErr || err);
          throw firstErr || err;
        });
      }
      return attempt(0, null);
    },
    signIn: function (email, password) {
      need();
      return st.client.auth.signInWithPassword({ email: email, password: password }).then(check)
        .then(function (d) { return setSession(d.session); }).then(snapshot);
    },
    // Refuses to drop unsynced progress unless force=true (offline logout would lose it).
    signOut: function (force) {
      need();
      clearTimeout(pushTimer);
      var flush = isPending() ? push(readLocal()) : Promise.resolve();
      var UD = window.UAVUserData, udOk = true;
      if (UD && UD.flush) flush = flush.then(function () { return UD.flush(); }).then(function (ok) { udOk = ok; }, function () { udOk = false; });
      return flush.then(function () {
        if ((isPending() || !udOk) && !force) {
          var e = new Error(isPending() || !UD.error() ? T("Нет связи: часть прогресса ещё не на сервере. Выйти сейчас — эти изменения пропадут.")
            : T("Часть заметок или закладок не сохранилась на сервере: ") + UD.error() + T(" Выйти сейчас — эти изменения пропадут."));
          e.unsynced = true; throw e;
        }
        st.leaving = true;
        return st.client.auth.signOut({ scope: "local" });
      }).then(function () {
        st.leaving = false; clearLocal(); st.recovery = false; return setSession(null);
      }, function (err) { st.leaving = false; throw err; });
    },
    resetPassword: function (email) {
      need();
      return st.client.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }).then(check);
    },
    updatePassword: function (password) {
      need();
      if (String(password || "").length < MIN_PASSWORD) return Promise.reject(new Error(T("Пароль: минимум ") + MIN_PASSWORD + T(" символов.")));
      return st.client.auth.updateUser({ password: password, data: { password_set: true } }).then(check).then(function () { st.recovery = false; notify(); });
    },
    setLanguage: setLanguage,
    // profile picture: a 128 x 128 data URL made in the browser (assets/account-page.js), or null to remove it
    setAvatar: function (dataUrl) {
      need();
      if (dataUrl !== null && !/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+\/]+={0,2}$/.test(dataUrl || "")) return Promise.reject(new Error(T("Картинка не подошла: нужен JPEG, PNG или WebP.")));
      if (dataUrl && dataUrl.length > 120000) return Promise.reject(new Error(T("Картинка слишком большая даже после сжатия.")));
      return st.client.from("profiles").update({ avatar: dataUrl }).eq("id", uid()).then(check).then(loadProfile).then(notify);
    },
    avatarUrl: avatarUrl,
    rename: function (username) {
      need();
      username = String(username || "").trim();
      if (usernameProblem(username)) return Promise.reject(new Error(usernameProblem(username)));
      return st.client.from("profiles").update({ username: username }).eq("id", uid()).then(check).then(loadProfile).then(notify);
    },
    syncNow: function () {
      need();
      return Promise.all([push(readLocal()), window.UAVUserData ? window.UAVUserData.syncAll() : null]);
    },
    onLogin: function (cb) { loginHooks.push(cb); if (uid() && st.profile) { try { cb(uid()); } catch (e) { console.error(e); } } },

    // personal data (docs/MULTIUSER-PLAN.md §14): own rows only, the database enforces it
    userRows: function (table) {
      need();
      if (!DATA_TABLES[table]) return Promise.reject(new Error("unknown table " + table));
      return st.client.from(table).select(DATA_TABLES[table]).eq("user_id", uid()).then(check).then(function (r) { return r || []; });
    },
    upsertRows: function (table, rows) {
      need();
      if (!DATA_TABLES[table]) return Promise.reject(new Error("unknown table " + table));
      var me = uid();
      return st.client.from(table).upsert(rows.map(function (r) { return Object.assign({ user_id: me }, r); }))
        .select("module_id,anchor,updated_at").then(check);
    },
    // expected: delete only that version (a note edited on another device meanwhile stays and comes back at the next pull)
    deleteRow: function (table, moduleId, anchor, expected) {
      need();
      if (!DATA_TABLES[table]) return Promise.reject(new Error("unknown table " + table));
      var q = st.client.from(table).delete().eq("user_id", uid()).eq("module_id", moduleId).eq("anchor", anchor || "");
      if (expected) q = q.eq("updated_at", expected);
      return q.then(check);
    },
    // saves over the version this browser last saw, or returns {conflict: true, body, label, updated_at} (0007 save_note)
    saveNote: function (moduleId, anchor, label, body, expected) {
      need();
      return st.client.rpc("save_note", { p_module: moduleId, p_anchor: anchor || "", p_label: label || "", p_body: body, p_expected: expected || null }).then(check);
    },
    getDoc: function (table) {
      need();
      if (!DOC_TABLES[table]) return Promise.reject(new Error("unknown table " + table));
      return st.client.from(table).select(DOC_TABLES[table] + ",updated_at").eq("user_id", uid()).maybeSingle().then(check);
    },
    putDoc: function (table, value) {
      need();
      if (!DOC_TABLES[table]) return Promise.reject(new Error("unknown table " + table));
      var row = { user_id: uid() }; row[DOC_TABLES[table]] = value;
      return st.client.from(table).upsert(row).select("updated_at").single().then(check);
    },

    // feedback (§14): only signed-in users with a confirmed email; the database checks both and the rate limit
    sendFeedback: function (f) {
      need();
      if (!uid()) return Promise.reject(new Error("log in with a confirmed account"));
      return st.client.rpc("send_feedback", { p_module: f.module || "", p_section: f.section || "", p_anchor: f.anchor || "",
        p_kind: f.kind, p_body: f.body, p_lang: f.lang || "" }).then(check);
    },
    myFeedback: function () {
      need();
      return st.client.from("feedback").select("id,module_id,section_key,anchor,kind,body,status,created_at,updated_at")
        .eq("user_id", uid()).order("created_at", { ascending: false }).limit(100).then(check);
    },
    staffFeedback: function (before, limit) { need(); return st.client.rpc("feedback_for_staff", { p_before: before || null, p_limit: limit || 500 }).then(check); },
    setFeedback: function (id, status, note) { need(); return st.client.rpc("feedback_set", { p_id: id, p_status: status, p_staff_note: note }).then(check); },
    deleteFeedback: function (id) { need(); return st.client.rpc("feedback_delete", { p_id: id }).then(check); },

    // staff
    listStudents: function () {
      need();
      return st.client.from("student_progress").select("id,username,email,role,created_at,data,updated_at").order("username").then(check);
    },
    audit: function () {
      need();
      return st.client.from("role_audit").select("id,actor,target,old_role,new_role,at").order("at", { ascending: false }).limit(100).then(check);
    },
    setRole: function (target, role) {
      need();
      return st.client.rpc("set_role", { target: target, new_role: role }).then(check);
    },

    // exams (docs/MULTIUSER-PLAN.md §11): questions and answers live only in the database
    listExams: function () {
      need();
      return Promise.all([
        st.client.from("exams").select("id,title,module_id,pass_pct,questions_per_attempt,time_limit_min,attempts_allowed,show_review,opens_at,closes_at,published").order("title").then(check),
        st.client.from("exam_results").select("id,exam_id,started_at,deadline,submitted_at,correct,total,score_pct,passed").eq("user_id", uid()).then(check)
      ]).then(function (r) {
        return r[0].map(function (e) {
          var mine = r[1].filter(function (a) { return a.exam_id === e.id; });
          return Object.assign({}, e, { attempts: mine });
        });
      });
    },
    startExam: function (examId) { need(); return st.client.rpc("exam_start", { p_exam: examId }).then(check); },
    submitExam: function (attemptId, answers) { need(); return st.client.rpc("exam_submit", { p_attempt: attemptId, p_answers: answers }).then(check); },
    examResults: function () {
      need();
      return st.client.from("exam_results").select("id,exam_id,title,user_id,username,email,started_at,submitted_at,correct,total,score_pct,passed").order("started_at", { ascending: false }).then(check);
    },
    staffExams: function () {
      need();
      return st.client.from("exams").select("id,title,pass_pct,questions_per_attempt,time_limit_min,attempts_allowed,show_review,opens_at,closes_at,published,created_at").order("created_at", { ascending: false }).then(check);
    },
    // bank: {title, pass_pct?, questions_per_attempt?, time_limit_min?, attempts_allowed?, show_review?,
    //        questions: [{q, options: [..], answer, explain?}]} — a course quiz file also fits
    createExam: function (bank) {
      need();
      var qs = (bank && bank.questions) || [];
      if (!bank.title || qs.length < 1) return Promise.reject(new Error(T("Нужны название и хотя бы один вопрос.")));
      var row = { title: String(bank.title).slice(0, 200), published: false };
      ["pass_pct", "questions_per_attempt", "time_limit_min", "attempts_allowed", "show_review", "module_id"].forEach(function (k) { if (bank[k] != null) row[k] = bank[k]; });
      if (row.questions_per_attempt == null) row.questions_per_attempt = Math.min(10, qs.length);
      return st.client.from("exams").insert(row).select("id").single().then(check).then(function (e) {
        var items = qs.map(function (q) {
          var row = { exam_id: e.id, q: q.q, options: q.options, answer: q.answer, explain: q.explain || "" };
          if (q.fragment) row.fragment = q.fragment;          // find-the-error items (migration 0012)
          return row;
        });
        return st.client.from("exam_questions").insert(items).then(check).then(function () { return e.id; })
          .catch(function (err) {   // keep the database clean if the bank was rejected
            return st.client.from("exams").delete().eq("id", e.id).then(function () { throw err; });
          });
      });
    },
    // cohorts (docs/MULTIUSER-PLAN.md §12): staff see every group, a student only their own
    listCohorts: function () {
      need();
      return Promise.all([
        st.client.from("cohorts").select("id,name,created_at").order("name").then(check),
        st.client.from("cohort_members").select("cohort_id,user_id").then(check)
      ]).then(function (r) { return { cohorts: r[0] || [], members: r[1] || [] }; });
    },
    createCohort: function (name) {
      need();
      name = String(name || "").trim();
      if (name.length < 2 || name.length > 100) return Promise.reject(new Error("cohorts_name_check"));
      return st.client.from("cohorts").insert({ name: name }).select("id").single().then(check).then(function (c) { return c.id; });
    },
    deleteCohort: function (id) { need(); return st.client.from("cohorts").delete().eq("id", id).then(check); },
    addToCohort: function (cohortId, userId) { need(); return st.client.from("cohort_members").insert({ cohort_id: cohortId, user_id: userId }).then(check); },
    removeFromCohort: function (cohortId, userId) {
      need(); return st.client.from("cohort_members").delete().eq("cohort_id", cohortId).eq("user_id", userId).then(check);
    },
    // invites (docs/MULTIUSER-PLAN.md §16): how the superadmin adds a user. The account itself is created by Auth —
    // the admin API that creates one needs the service_role key, which never reaches a page — so this writes down
    // who may join and under what name, role and group, and the sign-up trigger consumes the row.
    listInvites: function () {
      need();
      return st.client.from("invites").select("email,username,role,cohort_id,note,created_at,used_at,used_by")
        .order("created_at", { ascending: false }).then(check).then(function (r) { return r || []; });
    },
    createInvite: function (inv) {
      need();
      var email = String((inv && inv.email) || "").trim().toLowerCase();
      var username = String((inv && inv.username) || "").trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return Promise.reject(new Error(T("Почта написана с ошибкой: нужен вид имя@домен, без пробелов и русских букв.")));
      if (username && usernameProblem(username)) return Promise.reject(new Error(usernameProblem(username)));
      var row = { email: email, username: username || null, role: inv.role || "student",
                  cohort_id: inv.cohort_id || null, note: String(inv.note || "").trim() || null };
      return st.client.from("invites").insert(row).then(check);
    },
    deleteInvite: function (email) { need(); return st.client.from("invites").delete().eq("email", email).then(check); },
    // the letter for an invite (Alex, 8 December: the roster row alone sent nothing). No key is needed: this is the
    // public sign-in-by-mail endpoint, open to anyone while sign-up is open. For an address without an account Auth
    // creates it (with a random password, and handle_new_user consumes the roster row) and mails "confirm your
    // sign-up"; the link lands on the account page, where the invited flag asks for a password of his own. For an
    // address whose account is not confirmed yet the same call mails the letter again.
    mailInvite: function (email, username) {
      need();
      email = String(email || "").trim().toLowerCase();
      username = String(username || "").trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return Promise.reject(new Error(T("Почта написана с ошибкой: нужен вид имя@домен, без пробелов и русских букв.")));
      if (usernameProblem(username)) return Promise.reject(new Error(usernameProblem(username)));
      return st.client.auth.signInWithOtp({ email: email, options: {
        shouldCreateUser: true, emailRedirectTo: new URL(root() + "pages/account.html", location.href).href,
        data: { username: username, invited: true } } }).then(check);
    },
    setExamPublished: function (id, on) { need(); return st.client.from("exams").update({ published: !!on }).eq("id", id).then(check); },
    deleteExam: function (id) { need(); return st.client.from("exams").delete().eq("id", id).then(check); }
  };

  window.UAVAccount = api;
  // accounts off: still show where the sign-in will be, so the account page (preview) is reachable
  // The header entry is drawn at once, before the session is known. With accounts on it used to appear only after
  // init() finished, so a page whose session lookup waited (another tab holding supabase-js's auth lock) had no
  // «Кабинет» at all (Alex, 8 December). renderNav() refines it (avatar, admin tab) when the session arrives.
  var addEntry = function () {
    var nav = document.querySelector(".site-header .gc-nav");
    if (!nav || document.getElementById("nav-account")) return;
    var a = document.createElement("a"); a.id = "nav-account"; a.href = base() + "pages/account.html"; a.textContent = T("Кабинет");
    if (/\/pages\/(account|progress|exam|admin)\.html$/.test(location.pathname)) a.setAttribute("aria-current", "page");
    nav.appendChild(a);
  };
  if (typeof document !== "undefined") {
    if (!CFG.enabled) document.documentElement.removeAttribute("data-auth");   // accounts off: the local progress is all there is
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", addEntry); else addEntry();
  }
  if (CFG.enabled) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  }
  if (typeof module !== "undefined" && module.exports) module.exports = { merge: merge, norm: norm };
})();

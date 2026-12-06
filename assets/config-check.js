/*
 * Configuration checker (plan slots 47–48): paste a Betaflight or INAV `diff all`, an ArduPilot `.param` or a PX4
 * `.params` file and get it checked against the criteria of the setup-from-scratch labs (bf-, inav-, ap-,
 * px4-setup-scratch). Pure functions, unit-tested in tests/js/config-check.test.js with real exports from
 * tests/fixtures/config/; the page is pages/config-check.html (assets/config-check-page.js). Rules reviewed against
 * firmware source: docs/audit/reviews/2026-12-06-config-check-independent-review.md.
 *
 * Every rule names the lesson it comes from. A `diff` lists only values that differ from the defaults, so a missing
 * `set` line means the default: the defaults used here are from Betaflight 2025.12 (4.5 where they differ) and
 * INAV 9.1.0; target-dependent defaults are not assumed (absent = unknown).
 * Results: {level: "error" | "warn" | "ok" | "info", id, tmpl, args, text, lesson}. Templates are Russian source
 * strings for T(); the page translates the template and then fills it.
 */
var T = (typeof window !== "undefined" && window.T) || function (s) { return s; };
(function () {
  "use strict";

  // "{0} … {1}" templates: the page translates the template with T() and then fills it, so messages translate
  function fill(tmpl, args) { return String(tmpl).replace(/\{(\d+)\}/g, function (_, i) { return String(args[+i]); }); }

  var QGC_ROW = /^\s*\d+\s+\d+\s+[A-Z][A-Z0-9_]+\s+-?[\d.e+-]+\s+\d+\s*$/m;

  function detect(text) {
    // INAV: its header, its profile commands, or 5-field aux lines (Betaflight prints 7)
    if (/^#\s*INAV\b/im.test(text) || /^\s*(control_profile|mixer_profile|battery_profile)\s+\d/m.test(text) ||
        /^\s*aux(\s+\d+){5}\s*$/m.test(text)) return "inav";
    if (/^#\s*(Betaflight|BTFL)\b/im.test(text) || /^\s*(set \w+ = |aux \d+ \d+ |feature -?\w+|resource \w+ \d+ )/m.test(text)) return "betaflight";
    // QGroundControl writes the same columns for ArduPilot and PX4: tell them apart by the stack line or names
    if (QGC_ROW.test(text)) return (/^#\s*Stack:\s*ArduPilot/im.test(text) ||
      /^\s*\d+\s+\d+\s+(FRAME_CLASS|FLTMODE_CH|FS_THR_ENABLE|SERVO\d+_FUNCTION)\s/m.test(text)) ? "ardupilot" : "px4";
    if (/^\s*[A-Z][A-Z0-9_]{2,}\s*[,\s]\s*-?[\d.]+(e[+-]?\d+)?\s*$/m.test(text)) return "ardupilot";
    return null;
  }

  // ------------------------------------------------------------------ Betaflight / INAV diff
  function parseBf(text) {
    var c = { set: {}, aux: [], features: {}, serial: [], resource: [], mixerProfile: 1, batteryProfile: 1 };
    text.split(/\r?\n/).forEach(function (raw) {
      var l = raw.trim(), m;
      if ((m = /^mixer_profile\s+(\d+)/.exec(l))) c.mixerProfile = +m[1];
      else if ((m = /^battery_profile\s+(\d+)/.exec(l))) c.batteryProfile = +m[1];
      else if ((m = /^set\s+(\w+)\s*=\s*(.*)$/.exec(l))) {
        if (c.batteryProfile === 1 || !(m[1].toLowerCase() in c.set)) c.set[m[1].toLowerCase()] = m[2].trim();
      }
      else if ((m = /^aux\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)/.exec(l))) c.aux.push({ mode: +m[2], ch: +m[3], start: +m[4], end: +m[5] });
      else if ((m = /^feature\s+(-?)(\w+)$/.exec(l))) c.features[m[2].toUpperCase()] = m[1] !== "-";
      else if ((m = /^serial\s+(\w+)\s+(\d+)/.exec(l))) c.serial.push({ port: m[1], mask: +m[2] });
      else if ((m = /^resource\s+(\w+)\s+(\d+)\s+(\w+)$/.exec(l))) c.resource.push({ owner: m[1], index: +m[2], pin: m[3].toUpperCase() });
      else if ((m = /^mmix\s+(\d+)\s+(-?[\d.]+)/.exec(l)) && c.mixerProfile === 1) (c.mmix = c.mmix || []).push({ index: +m[1], throttle: +m[2] });
    });
    return c;
  }

  // the aux range end is exclusive in both firmwares (channel >= start && channel < end)
  function armAtRest(a) { return a.start <= 1000 && a.end > 1000; }

  // permanent mode ids (msp_box.c): ARM 0, ANGLE 1, FAILSAFE 27, GPS RESCUE 46
  var BF_DEFAULTS = { failsafe_switch_mode: "STAGE1" };   // flight/failsafe.c
  function bfGet(c, k) { return k in c.set ? c.set[k].toUpperCase() : (BF_DEFAULTS[k] || null); }

  function checkBf(text) {
    var c = parseBf(text), out = [];
    function r(level, id, tmpl, args, lesson) { out.push({ level: level, id: id, tmpl: tmpl, args: args, text: fill(tmpl, args), lesson: lesson }); }
    var used = c.aux.filter(function (a) { return a.end > a.start; });
    var arm = used.filter(function (a) { return a.mode === 0; });
    if (!arm.length) r("error", "bf-arm-missing", "Нет режима ARM: строки aux с режимом 0 не найдены.", [], "bf-setup-scratch");
    else if (arm.some(armAtRest))
      r("error", "bf-arm-rest", "Диапазон ARM включает 1000 мкс — положение, в котором тумблер стоит в покое: «выключено» означает «заармлено».", [], "bf-modes-osd");
    else r("ok", "bf-arm", "ARM назначен на AUX{0} ({1}–{2} мкс).", [arm[0].ch + 1, arm[0].start, arm[0].end], "bf-setup-scratch");
    if (!used.some(function (a) { return a.mode === 1; })) r("warn", "bf-angle", "Нет режима ANGLE (aux с режимом 1): для первого висения лабораторная задаёт ANGLE.", [], "bf-setup-scratch");
    if (!used.some(function (a) { return a.mode === 27; })) r("warn", "bf-fs-switch", "Нет тумблера FAILSAFE (aux с режимом 27): по нему проверяют failsafe на столе.", [], "bf-setup-scratch");
    r("info", "bf-fs-mode", "failsafe_switch_mode = {0}: в лабораторной SITL задан STAGE2 — тумблер сразу запускает Stage 2 (процедуру failsafe_procedure) без задержки Stage 1, и арм снимается через 0.1 с. STAGE1 повторяет потерю связи целиком (сначала Stage 1, потом Stage 2) и подходит для полевых тестов GPS Rescue.", [bfGet(c, "failsafe_switch_mode")], "bf-setup-scratch");

    // motor protocol: DSHOT600 on most targets (F411: DSHOT300); SITL: PWM in 2025.12, DISABLED in 4.5
    var sitl = /^#\s*Betaflight\s*\/\s*SITL\b/im.test(text);
    var proto = "motor_pwm_protocol" in c.set ? c.set.motor_pwm_protocol.toUpperCase() : (sitl ? null : "DSHOT");
    if (proto === "DISABLED") r("error", "bf-proto-off", "motor_pwm_protocol = DISABLED: моторами никто не управляет, арм блокирует флаг MOTOR_PROTO.", [], "bf-setup-scratch");
    else if (proto === null) r("info", "bf-proto-sitl", "SITL без строки motor_pwm_protocol: умолчание 2025.12 — PWM, 4.5 — DISABLED (арм заблокирован MOTOR_PROTO).", [], "bf-setup-scratch");
    else if (/^(PWM|ONESHOT|MULTISHOT|BRUSHED)/.test(proto)) r("warn", "bf-proto", "motor_pwm_protocol = {0}: так бывает в SITL; на железе — DSHOT300 или DSHOT600.", [proto], "bf-setup-scratch");
    var bidir = (c.set.dshot_bidir || "").toUpperCase();
    if (bidir !== "ON" && c.set.rpm_filter_harmonics !== "0") r("info", "bf-rpm", "dshot_bidir не включён в diff: без eRPM RPM-фильтр не работает, даже если rpm_filter_harmonics больше 0.", [], "bf-rpm-filter");

    // GPS Rescue (failsafe procedure or a switch) needs a fix to arm unless gps_rescue_allow_arming_without_fix = ON
    var rescue = bfGet(c, "failsafe_procedure") === "GPS-RESCUE" || used.some(function (a) { return a.mode === 46; });
    if (rescue && (c.set.gps_rescue_allow_arming_without_fix || "").toUpperCase() !== "ON") {
      if (c.features.GPS === false) r("error", "bf-rescue-gpsoff", "GPS Rescue настроен, но feature -GPS: задача GPS не работает, фикса не будет, арм заблокирован.", [], "bf-failsafe");
      else if (!c.serial.some(function (s) { return s.mask & 2; }))
        r("warn", "bf-rescue-nogps", "failsafe_procedure = GPS-RESCUE, а в diff ни на одном порту не включена функция GPS (значение 2). Если плата не задаёт GPS-порт по умолчанию (проверь командой serial), GPS нет, и арм заблокирован флагом GPS.", [], "bf-failsafe");
    }
    var rx = c.serial.filter(function (s) { return s.mask & 64; });
    if (rx.length > 1) r("error", "bf-rx-twice", "Функция Serial RX (64) стоит на нескольких портах: {0}.", [rx.map(function (s) { return s.port; }).join(", ")], "bf-ports");
    var byPin = {};
    c.resource.forEach(function (x) { if (x.pin !== "NONE") (byPin[x.pin] = byPin[x.pin] || []).push(x.owner + " " + x.index); });
    Object.keys(byPin).forEach(function (p) {
      if (byPin[p].length > 1) r("error", "bf-pin-twice", "Пин {0} назначен дважды: {1}.", [p, byPin[p].join(" и ")], "bf-led-buzzer");
    });
    if (c.resource.length || rx.length)
      r("info", "bf-defaults-hidden", "В diff видны только изменённые resource и serial: занятость пинов и портов по умолчанию проверь командами resource, serial и timer show (LED_STRIP не должен делить таймер с MOTOR).", [], "bf-led-buzzer");
    if (!("craft_name" in c.set)) r("info", "bf-name", "Не задан craft_name: имя помогает не перепутать бэкапы разных аппаратов.", [], "bf-setup-scratch");
    return out;
  }

  // ------------------------------------------------------------------ ArduPilot parameter file
  function parseAp(text) {
    var p = {};
    text.split(/\r?\n/).forEach(function (raw) {
      // Mission Planner "NAME,VALUE", MAVProxy "NAME VALUE", QGC "<sys> <comp> NAME VALUE <type>"
      var m = /^\s*(?:\d+\s+\d+\s+)?([A-Z][A-Z0-9_]+)\s*[,\s]\s*(-?[\d.]+(?:e[+-]?\d+)?)(?:\s+\d+)?\s*$/i.exec(raw.replace(/#.*$/, ""));
      if (m) p[m[1].toUpperCase()] = Number(m[2]);
    });
    return p;
  }

  var MOTORS = { 1: 4, 2: 6, 3: 8, 4: 8, 5: 6 };   // FRAME_CLASS -> motors Motor1..N: quad, hexa, octa, octaquad, Y6 (AP_Motors_Class.h)

  function checkAp(text) {
    var p = parseAp(text), out = [];
    function r(level, id, tmpl, args, lesson) { out.push({ level: level, id: id, tmpl: tmpl, args: args, text: fill(tmpl, args), lesson: lesson }); }
    function has(k) { return Object.prototype.hasOwnProperty.call(p, k); }
    if (has("FS_THR_ENABLE")) {
      var thrCh = has("RCMAP_THROTTLE") ? p.RCMAP_THROTTLE : 3, thrMin = p["RC" + thrCh + "_MIN"];
      if (p.FS_THR_ENABLE === 0) r("error", "ap-fs-off", "FS_THR_ENABLE = 0: при потере пульта действия не будет.", [], "ap-safety-fs");
      else if (has("FS_THR_VALUE") && thrMin !== undefined && (thrMin <= p.FS_THR_VALUE + 10 || p.FS_THR_VALUE < 910))
        r("error", "ap-fs-value", "FS_THR_VALUE = {0} при RC{2}_MIN = {1} (канал газа): арм не пройдёт («Check FS_THR_VALUE»): нужно 910 ≤ FS_THR_VALUE < RC{2}_MIN − 10.", [p.FS_THR_VALUE, thrMin, thrCh], "ap-setup-scratch");
      else r("ok", "ap-fs-ok", "Радио-failsafe включён (FS_THR_ENABLE = {0}).", [p.FS_THR_ENABLE], "ap-setup-scratch");
    }
    var fch = has("FLTMODE_CH") ? p.FLTMODE_CH : (has("FRAME_CLASS") ? 5 : 0);     // Copter default 5
    if (fch > 0 && p["RC" + fch + "_OPTION"])
      r("error", "ap-mode-conflict", "На канале режимов {0} назначена функция RC{0}_OPTION = {1}: арм не пройдёт («Mode channel and RC{0}_OPTION conflict»).", [fch, p["RC" + fch + "_OPTION"]], "ap-setup-scratch");
    // ARMING_CHECK (up to 4.6) is a mask of checks performed, bit 0 = all; ARMING_SKIPCHK (4.7) a mask skipped, -1 = all
    if (has("ARMING_CHECK") && p.ARMING_CHECK === 0) r("error", "ap-checks-off", "ARMING_CHECK = 0: предполётные проверки выключены.", [], "ap-setup-scratch");
    else if (has("ARMING_CHECK") && !(p.ARMING_CHECK & 1)) r("warn", "ap-checks-skip", "ARMING_CHECK = {0} без бита ALL (1): часть предполётных проверок не выполняется.", [p.ARMING_CHECK], "ap-setup-scratch");
    if (has("ARMING_SKIPCHK") && p.ARMING_SKIPCHK === -1) r("error", "ap-checks-off", "ARMING_SKIPCHK = −1: пропускаются все предполётные проверки (то же, что ARMING_CHECK = 0 до 4.7).", [], "ap-setup-scratch");
    else if (has("ARMING_SKIPCHK") && p.ARMING_SKIPCHK !== 0) r("warn", "ap-checks-skip", "ARMING_SKIPCHK = {0}: часть предполётных проверок пропускается.", [p.ARMING_SKIPCHK], "ap-setup-scratch");
    if (has("BATT_MONITOR") && p.BATT_MONITOR === 0) r("warn", "ap-batt-off", "BATT_MONITOR = 0: напряжение не измеряется, battery-failsafe невозможен.", [], "ap-setup-scratch");
    else if (has("BATT_MONITOR")) {
      var crt = (p.BATT_CRT_VOLT > 0 || p.BATT_CRT_MAH > 0) && p.BATT_FS_CRT_ACT > 0;     // the critical stage acts on its own
      if (has("BATT_LOW_VOLT") && has("BATT_LOW_MAH") && p.BATT_LOW_VOLT === 0 && p.BATT_LOW_MAH === 0 && !crt) r("warn", "ap-batt-fs", "BATT_LOW_VOLT и BATT_LOW_MAH равны 0: battery-failsafe не сработает.", [], "ap-setup-scratch");
      else if (has("BATT_FS_LOW_ACT") && p.BATT_FS_LOW_ACT === 0 && !crt) r("warn", "ap-batt-warn", "BATT_FS_LOW_ACT = 0 и нет действия на critical (BATT_FS_CRT_ACT): при разряде будет только предупреждение.", [], "ap-setup-scratch");
      else r("ok", "ap-batt-ok", "Battery-failsafe задан.", [], "ap-setup-scratch");
    }
    if (has("MOT_THST_HOVER") && p.MOT_THST_HOVER > 0.5)
      r("warn", "ap-hover", "MOT_THST_HOVER = {0}: после висения ожидается 0.2–0.5; больше 0.5 — мало запаса тяги, проверь вес, пропы и обучение газа висения.", [p.MOT_THST_HOVER], "ap-setup-scratch");
    else if (has("MOT_THST_HOVER") && p.MOT_THST_HOVER < 0.2)
      r("info", "ap-hover-low", "MOT_THST_HOVER = {0}: ниже 0.2 — так бывает у аппаратов с большой тяговооружённостью (гоночные 5\"); для аппарата лабораторной ожидается 0.2–0.5.", [p.MOT_THST_HOVER], "ap-setup-scratch");
    var motors = {};
    Object.keys(p).forEach(function (k) {
      var m = /^SERVO(\d+)_FUNCTION$/.exec(k), f = p[k];
      if (m && f >= 33 && f <= 40) (motors[f] = motors[f] || []).push(+m[1]);
    });
    Object.keys(motors).forEach(function (f) {
      if (motors[f].length > 1) r("error", "ap-motor-twice", "Функция Motor{0} ({1}) стоит на выходах {2}.", [f - 32, f, motors[f].join(", ")], "ap-outputs");
    });
    var n = MOTORS[p.FRAME_CLASS];
    var nFunc = Object.keys(p).filter(function (k) { return /^SERVO\d+_FUNCTION$/.test(k); }).length;
    if (n && n <= 8 && nFunc >= n) {
      var miss = [];
      for (var i = 1; i <= n; i++) if (!motors[32 + i]) miss.push("Motor" + i);
      if (miss.length) r("error", "ap-motor-missing", "Для FRAME_CLASS = {0} не назначены: {1}.", [p.FRAME_CLASS, miss.join(", ")], "ap-outputs");
      else r("ok", "ap-motors-ok", "Моторов назначено на выходы: {0} из {0}.", [n], "ap-outputs");
    }
    var nParams = Object.keys(p).length;
    if (nParams < 300) r("info", "ap-partial", "В файле {0} параметров — это не полная выгрузка: проверено только то, что в нём есть.", [nParams], "ap-setup-scratch");
    // FENCE_TYPE bits: 0 max altitude (1), 1 circle (2), 2 polygons (4), 3 min altitude (8)
    if (p.FENCE_ENABLE === 1 && has("FENCE_TYPE") && !(p.FENCE_TYPE & 6))
      r("warn", "ap-fence-circle", "FENCE_TYPE = {0}: нет ни круга (значение 2), ни полигонов (значение 4) — по горизонтали геозона не ограничивает, FENCE_RADIUS не действует.", [p.FENCE_TYPE], "ap-safety-fs");
    return out;
  }

  // ------------------------------------------------------------------ INAV diff (inav-setup-scratch)
  // defaults from INAV 9.1.0 fc/settings.yaml; permanent mode ids from fc/fc_msp_box.c: ARM 0, ANGLE 1, NAV RTH 10,
  // NAV POSHOLD 11. vbat_scale and current_meter_scale default per target, so an absent line is "board default".
  var INAV_DEFAULTS = { failsafe_procedure: "LAND", motor_pwm_protocol: "ONESHOT125", nav_rth_alt_mode: "AT_LEAST", platform_type: "MULTIROTOR" };
  function checkInav(text) {
    var c = parseBf(text), out = [];
    function r(level, id, tmpl, args, lesson) { out.push({ level: level, id: id, tmpl: tmpl, args: args, text: fill(tmpl, args), lesson: lesson }); }
    function get(k) { return k in c.set ? c.set[k].toUpperCase() : (INAV_DEFAULTS[k] || null); }
    var used = c.aux.filter(function (a) { return a.end > a.start; });
    var arm = used.filter(function (a) { return a.mode === 0; });
    if (!arm.length) r("error", "inav-arm-missing", "Нет режима ARM: строки aux с режимом 0 не найдены.", [], "inav-setup-scratch");
    else if (arm.some(armAtRest))
      r("error", "inav-arm-rest", "Диапазон ARM включает 1000 мкс — положение, в котором тумблер стоит в покое: «выключено» означает «заармлено».", [], "inav-setup-scratch");
    else r("ok", "inav-arm", "ARM назначен на AUX{0} ({1}–{2} мкс).", [arm[0].ch + 1, arm[0].start, arm[0].end], "inav-setup-scratch");
    [[1, "ANGLE"], [11, "NAV POSHOLD"], [10, "NAV RTH"]].forEach(function (m) {
      if (!used.some(function (a) { return a.mode === m[0]; })) r("warn", "inav-mode-" + m[0], "Нет режима {0} (aux с режимом {1}): лабораторная назначает ARM, ANGLE, POSHOLD и RTH.", [m[1], m[0]], "inav-setup-scratch");
    });
    var fp = get("failsafe_procedure");
    if (fp !== "RTH") r("warn", "inav-fs", "failsafe_procedure = {0}: лабораторная требует RTH.", [fp], "inav-setup-scratch");
    else {
      r("ok", "inav-fs-ok", "failsafe_procedure = RTH.", [], "inav-setup-scratch");
      if (get("nav_rth_alt_mode") === "CURRENT") r("warn", "inav-rth-current", "nav_rth_alt_mode = CURRENT: возврат идёт на текущей высоте, nav_rth_altitude не используется.", [], "inav-gps");
    }
    var proto = get("motor_pwm_protocol");
    if (/^(STANDARD|ONESHOT|MULTISHOT|BRUSHED)/.test(proto)) r("warn", "inav-proto", "motor_pwm_protocol = {0}: так бывает в SITL или по умолчанию; для BLHeli_S, BLHeli_32 и AM32 — DSHOT300.", [proto], "inav-setup-scratch");
    if (!("vbat_scale" in c.set)) r("warn", "inav-vbat", "vbat_scale не менялся (умолчание платы): сверь напряжение с мультиметром; если ошибка больше 50 мВ на банку — откалибруй.", [], "inav-setup-scratch");
    if (!("current_meter_scale" in c.set)) r("info", "inav-current", "current_meter_scale не менялся (умолчание платы): если мА·ч не сверены с зарядным, откалибруй.", [], "inav-setup-scratch");
    if (get("platform_type") === "MULTIROTOR") {
      if (!c.mmix) r("warn", "inav-mmix-none", "В diff нет строк mmix: миксер моторов пуст, моторы не крутятся (Mixer → Quad X).", [], "inav-setup-scratch");
      else if (c.mmix.length !== 4) r("warn", "inav-mmix", "Строк mmix: {0}; для Quad X лабораторной их четыре.", [c.mmix.length], "inav-setup-scratch");
      if (!("nav_mc_hover_thr" in c.set)) r("info", "inav-hover", "nav_mc_hover_thr не менялся (1300): на железе его берут из лога висения.", [], "inav-setup-scratch");
    }
    var rx = c.serial.filter(function (s) { return s.mask & 64; });
    if (rx.length > 1) r("error", "inav-rx-twice", "Функция Serial RX (64) стоит на нескольких портах: {0}.", [rx.map(function (s) { return s.port; }).join(", ")], "inav-setup-scratch");
    return out;
  }

  // ------------------------------------------------------------------ PX4 .params (px4-setup-scratch)
  // QGC export: "<vehicle> <component> NAME VALUE TYPE"; values from PX4 v1.18 parameter definitions
  function parsePx4(text) {
    var p = {};
    text.split(/\r?\n/).forEach(function (raw) {
      var m = /^\s*\d+\s+\d+\s+([A-Z][A-Z0-9_]+)\s+(-?[\d.]+(?:e[+-]?\d+)?)\s+\d+\s*$/i.exec(raw);
      if (m) p[m[1].toUpperCase()] = Number(m[2]);
    });
    return p;
  }
  function checkPx4(text) {
    var p = parsePx4(text), out = [];
    function r(level, id, tmpl, args, lesson) { out.push({ level: level, id: id, tmpl: tmpl, args: args, text: fill(tmpl, args), lesson: lesson }); }
    function has(k) { return Object.prototype.hasOwnProperty.call(p, k); }
    if (has("NAV_RCL_ACT")) {
      if (p.NAV_RCL_ACT === 6) r("error", "px4-rcl-disarm", "NAV_RCL_ACT = 6 (Disarm): при потере пульта в воздухе моторы выключатся.", [], "px4-safety-return");
      else if (p.NAV_RCL_ACT === 5) r("error", "px4-rcl-term", "NAV_RCL_ACT = 5 (Terminate): при потере пульта аппарат выключит моторы и не восстановится — только для аппарата с парашютом.", [], "px4-safety-return");
      else if (p.NAV_RCL_ACT === 0) r("error", "px4-rcl-off", "NAV_RCL_ACT = 0: действие при потере пульта выключено.", [], "px4-safety-return");
      else if (p.NAV_RCL_ACT === 7) r("warn", "px4-rcl-nofs", "NAV_RCL_ACT = 7: Hold без failsafe — в ручном режиме при потере пульта аппарат переходит в Hold обычной сменой режима (без позиции срабатывает обычный failsafe).", [], "px4-safety-return");
      else r("ok", "px4-rcl-ok", "NAV_RCL_ACT = {0}.", [p.NAV_RCL_ACT], "px4-safety-return");
    }
    if (has("BAT1_N_CELLS") && p.BAT1_N_CELLS === 0) r("error", "px4-cells", "BAT1_N_CELLS = 0 (Unknown): заряд по напряжению не считается.", [], "px4-setup-scratch");
    else if (has("BAT1_N_CELLS")) r("info", "px4-cells-info", "BAT1_N_CELLS = {0}: сверь с банками своей АКБ — меньше реального держит заряд около 100 %, больше — около 0 % и сразу вызывает failsafe батареи.", [p.BAT1_N_CELLS], "px4-setup-scratch");
    if (has("COM_LOW_BAT_ACT") && p.COM_LOW_BAT_ACT === 0) r("warn", "px4-lowbat", "COM_LOW_BAT_ACT = 0: при разряде будет только предупреждение.", [], "px4-safety-return");
    if (has("GF_ACTION") && p.GF_ACTION === 0 && (p.GF_MAX_HOR_DIST > 0 || p.GF_MAX_VER_DIST > 0))
      r("warn", "px4-gf", "Пределы геозоны заданы, но GF_ACTION = 0 (None): при выходе за них ничего не произойдёт.", [], "px4-safety-return");
    if (p.GF_ACTION === 4) r("warn", "px4-gf-term", "GF_ACTION = 4 (Terminate): при выходе за геозону моторы выключатся в воздухе; CBRK_FLIGHTTERM на это не влияет.", [], "px4-safety-return");
    if (p.CBRK_SUPPLY_CHK === 894281) r("warn", "px4-cbrk-supply", "CBRK_SUPPLY_CHK = 894281: проверка питания перед армом отключена.", [], "px4-setup-scratch");
    if (p.CBRK_USB_CHK === 197848) r("info", "px4-cbrk-usb", "CBRK_USB_CHK = 197848 (умолчание PX4): арм разрешён при подключённом USB; на аппарате для полётов ставят 0.", [], "px4-setup-scratch");
    var motors = {};
    Object.keys(p).forEach(function (k) {
      if (/_FUNC\d+$/.test(k) && p[k] >= 101 && p[k] <= 112) (motors[p[k]] = motors[p[k]] || []).push(k);
    });
    Object.keys(motors).forEach(function (f) {
      if (motors[f].length > 1) r("error", "px4-motor-twice", "Функция Motor {0} ({1}) стоит на выходах {2}.", [f - 100, f, motors[f].join(", ")], "px4-outputs-servos");
    });
    var nFunc = Object.keys(p).filter(function (k) { return /_FUNC\d+$/.test(k); }).length;
    if (has("CA_ROTOR_COUNT") && nFunc > 0) {
      var miss = [];
      for (var i = 1; i <= p.CA_ROTOR_COUNT; i++) if (!motors[100 + i]) miss.push("Motor " + i);
      if (miss.length) r("error", "px4-motor-missing", "CA_ROTOR_COUNT = {0}, но не назначены: {1}.", [p.CA_ROTOR_COUNT, miss.join(", ")], "px4-outputs-servos");
      else r("ok", "px4-motors-ok", "Моторов назначено на выходы: {0} из {0}.", [p.CA_ROTOR_COUNT], "px4-outputs-servos");
    }
    return out;
  }

  function check(text, kind) {
    kind = kind || detect(text);
    if (kind === "betaflight") return { kind: kind, results: checkBf(text) };
    if (kind === "ardupilot") return { kind: kind, results: checkAp(text) };
    if (kind === "inav") return { kind: kind, results: checkInav(text) };
    if (kind === "px4") return { kind: kind, results: checkPx4(text) };
    return { kind: kind, results: [] };
  }

  var api = { detect: detect, check: check, fill: fill, parseBf: parseBf, parseAp: parseAp, parsePx4: parsePx4 };
  if (typeof window !== "undefined") window.UAVConfigCheck = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();

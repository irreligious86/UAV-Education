/*
 * Configuration checker (plan slot 47): paste a Betaflight `diff all` or an ArduPilot parameter file and get it
 * checked against the criteria of the setup-from-scratch labs (bf-setup-scratch, ap-setup-scratch). Pure functions,
 * unit-tested in tests/js/config-check.test.js; the page is pages/config-check.html (assets/config-check-page.js).
 *
 * Every rule names the lesson it comes from. A `diff` lists only values that differ from the defaults, so a missing
 * `set` line means the default: the defaults used here are from Betaflight 2025.12 source (noted per rule).
 * Results: {level: "error" | "warn" | "ok" | "info", id, text, lesson}. Texts are Russian source strings for T().
 */
var T = (typeof window !== "undefined" && window.T) || function (s) { return s; };
(function () {
  "use strict";

  // "{0} … {1}" templates: the page translates the template with T() and then fills it, so messages translate
  function fill(tmpl, args) { return String(tmpl).replace(/\{(\d+)\}/g, function (_, i) { return String(args[+i]); }); }

  function detect(text) {
    if (/^#\s*INAV\b/im.test(text)) return "inav";
    if (/^#\s*(Betaflight|BTFL)\b/im.test(text) || /^\s*(set \w+ = |aux \d+ \d+ |feature -?\w+|resource \w+ \d+ )/m.test(text)) return "betaflight";
    if (/^\s*\d+\s+\d+\s+[A-Z][A-Z0-9_]+\s+-?[\d.e+-]+\s+\d+\s*$/m.test(text)) return "px4";
    if (/^\s*[A-Z][A-Z0-9_]{2,}\s*[,\s]\s*-?[\d.]+(e[+-]?\d+)?\s*$/m.test(text)) return "ardupilot";
    return null;
  }

  // ------------------------------------------------------------------ Betaflight diff
  function parseBf(text) {
    var c = { set: {}, aux: [], features: {}, serial: [], resource: [] };
    text.split(/\r?\n/).forEach(function (raw) {
      var l = raw.trim(), m;
      if ((m = /^set\s+(\w+)\s*=\s*(.*)$/.exec(l))) c.set[m[1].toLowerCase()] = m[2].trim();
      else if ((m = /^aux\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)/.exec(l))) c.aux.push({ mode: +m[2], ch: +m[3], start: +m[4], end: +m[5] });
      else if ((m = /^feature\s+(-?)(\w+)$/.exec(l))) c.features[m[2].toUpperCase()] = m[1] !== "-";
      else if ((m = /^serial\s+(\w+)\s+(\d+)/.exec(l))) c.serial.push({ port: m[1], mask: +m[2] });
      else if ((m = /^resource\s+(\w+)\s+(\d+)\s+(\w+)$/.exec(l))) c.resource.push({ owner: m[1], index: +m[2], pin: m[3].toUpperCase() });
    });
    return c;
  }

  // permanent mode ids (msp_box.c): ARM 0, ANGLE 1, FAILSAFE 27
  var BF_DEFAULTS = { failsafe_switch_mode: "STAGE1", motor_pwm_protocol: "DSHOT600" };   // failsafe.c, pg/motor.c
  function bfGet(c, k) { return k in c.set ? c.set[k].toUpperCase() : (BF_DEFAULTS[k] || null); }

  function checkBf(text) {
    var c = parseBf(text), out = [];
    function r(level, id, tmpl, args, lesson) { out.push({ level: level, id: id, tmpl: tmpl, args: args, text: fill(tmpl, args), lesson: lesson }); }
    var used = c.aux.filter(function (a) { return a.end > a.start; });
    var arm = used.filter(function (a) { return a.mode === 0; });
    if (!arm.length) r("error", "bf-arm-missing", "Нет режима ARM: строки aux с режимом 0 не найдены.", [], "bf-setup-scratch");
    else {
      if (arm.some(function (a) { return a.start <= 1000 && a.end >= 1000; }))
        r("error", "bf-arm-rest", "Диапазон ARM включает 1000 мкс — положение, в котором тумблер стоит в покое: «выключено» означает «заармлено».", [], "bf-modes-osd");
      else r("ok", "bf-arm", "ARM назначен на AUX{0} ({1}–{2} мкс).", [arm[0].ch + 1, arm[0].start, arm[0].end], "bf-setup-scratch");
    }
    if (!used.some(function (a) { return a.mode === 1; })) r("warn", "bf-angle", "Нет режима ANGLE (aux с режимом 1): для первого висения лабораторная задаёт ANGLE.", [], "bf-setup-scratch");
    if (!used.some(function (a) { return a.mode === 27; })) r("warn", "bf-fs-switch", "Нет тумблера FAILSAFE (aux с режимом 27): по нему проверяют failsafe на столе.", [], "bf-setup-scratch");
    var fsm = bfGet(c, "failsafe_switch_mode");
    if (fsm !== "STAGE2") r("warn", "bf-fs-mode", "failsafe_switch_mode = {0}: лабораторная требует STAGE2, чтобы тумблер проверял ту же процедуру, что и потеря связи.", [fsm], "bf-setup-scratch");
    else r("ok", "bf-fs-mode-ok", "failsafe_switch_mode = STAGE2.", [], "bf-setup-scratch");
    var proto = bfGet(c, "motor_pwm_protocol");
    if (/^(PWM|ONESHOT|MULTISHOT|BRUSHED)/.test(proto)) r("warn", "bf-proto", "motor_pwm_protocol = {0}: так бывает в SITL; на железе — DSHOT300 или DSHOT600.", [proto], "bf-setup-scratch");
    var bidir = (c.set.dshot_bidir || "").toUpperCase();
    if (bidir !== "ON" && c.set.rpm_filter_harmonics !== "0") r("info", "bf-rpm", "dshot_bidir не включён в diff: без eRPM RPM-фильтр не работает, даже если rpm_filter_harmonics больше 0.", [], "bf-rpm-filter");
    if (bfGet(c, "failsafe_procedure") === "GPS-RESCUE" && !c.serial.some(function (s) { return s.mask & 2; }))
      r("error", "bf-rescue-nogps", "failsafe_procedure = GPS-RESCUE, но ни на одном порту нет функции GPS (бит 2): без фикса арм запрещён.", [], "bf-failsafe");
    var rx = c.serial.filter(function (s) { return s.mask & 64; });
    if (rx.length > 1) r("error", "bf-rx-twice", "Функция Serial RX (64) стоит на нескольких портах: {0}.", [rx.map(function (s) { return s.port; }).join(", ")], "bf-ports");
    var byPin = {};
    c.resource.forEach(function (x) { if (x.pin !== "NONE") (byPin[x.pin] = byPin[x.pin] || []).push(x.owner + " " + x.index); });
    Object.keys(byPin).forEach(function (p) {
      if (byPin[p].length > 1) r("error", "bf-pin-twice", "Пин {0} назначен дважды: {1}.", [p, byPin[p].join(" и ")], "bf-led-buzzer");
    });
    if (!("craft_name" in c.set)) r("info", "bf-name", "Не задан craft_name: имя помогает не перепутать бэкапы разных аппаратов.", [], "bf-setup-scratch");
    return out;
  }

  // ------------------------------------------------------------------ ArduPilot parameter file
  function parseAp(text) {
    var p = {};
    text.split(/\r?\n/).forEach(function (raw) {
      var m = /^\s*([A-Z][A-Z0-9_]+)\s*[,\s]\s*(-?[\d.]+(?:e[+-]?\d+)?)\s*$/i.exec(raw.replace(/#.*$/, ""));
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
      if (p.FS_THR_ENABLE === 0) r("error", "ap-fs-off", "FS_THR_ENABLE = 0: при потере пульта действия не будет.", [], "ap-safety-fs");
      else if (has("FS_THR_VALUE") && has("RC3_MIN") && (p.RC3_MIN <= p.FS_THR_VALUE + 10 || p.FS_THR_VALUE < 910))
        r("error", "ap-fs-value", "FS_THR_VALUE = {0} при RC3_MIN = {1}: арм не пройдёт («Check FS_THR_VALUE»): нужно 910 ≤ FS_THR_VALUE < RC3_MIN − 10.", [p.FS_THR_VALUE, p.RC3_MIN], "ap-setup-scratch");
      else r("ok", "ap-fs-ok", "Радио-failsafe включён (FS_THR_ENABLE = {0}).", [p.FS_THR_ENABLE], "ap-setup-scratch");
    }
    if (has("FLTMODE_CH") && p.FLTMODE_CH > 0 && p["RC" + p.FLTMODE_CH + "_OPTION"])
      r("error", "ap-mode-conflict", "На канале режимов {0} назначена функция RC{0}_OPTION = {1}: арм не пройдёт («Mode channel and RC{0}_OPTION conflict»).", [p.FLTMODE_CH, p["RC" + p.FLTMODE_CH + "_OPTION"]], "ap-setup-scratch");
    if (has("ARMING_CHECK") && p.ARMING_CHECK === 0) r("error", "ap-checks-off", "ARMING_CHECK = 0: предполётные проверки выключены.", [], "ap-setup-scratch");
    if (has("ARMING_SKIPCHK") && p.ARMING_SKIPCHK !== 0) r("warn", "ap-checks-skip", "ARMING_SKIPCHK = {0}: часть предполётных проверок пропускается.", [p.ARMING_SKIPCHK], "ap-setup-scratch");
    if (has("BATT_MONITOR") && p.BATT_MONITOR === 0) r("warn", "ap-batt-off", "BATT_MONITOR = 0: напряжение не измеряется, battery-failsafe невозможен.", [], "ap-setup-scratch");
    else if (has("BATT_MONITOR")) {
      if ((p.BATT_LOW_VOLT || 0) === 0 && (p.BATT_LOW_MAH || 0) === 0) r("warn", "ap-batt-fs", "BATT_LOW_VOLT и BATT_LOW_MAH равны 0: battery-failsafe не сработает.", [], "ap-setup-scratch");
      else if (has("BATT_FS_LOW_ACT") && p.BATT_FS_LOW_ACT === 0) r("warn", "ap-batt-warn", "BATT_FS_LOW_ACT = 0: при разряде будет только предупреждение.", [], "ap-setup-scratch");
      else r("ok", "ap-batt-ok", "Battery-failsafe задан.", [], "ap-setup-scratch");
    }
    if (has("MOT_THST_HOVER") && (p.MOT_THST_HOVER < 0.2 || p.MOT_THST_HOVER > 0.5))
      r("warn", "ap-hover", "MOT_THST_HOVER = {0}: после висения ожидается 0.2–0.5; иначе проверь тягу, вес и обучение газа висения.", [p.MOT_THST_HOVER], "ap-setup-scratch");
    var motors = {};
    Object.keys(p).forEach(function (k) {
      var m = /^SERVO(\d+)_FUNCTION$/.exec(k), f = p[k];
      if (m && f >= 33 && f <= 40) (motors[f] = motors[f] || []).push(+m[1]);
    });
    Object.keys(motors).forEach(function (f) {
      if (motors[f].length > 1) r("error", "ap-motor-twice", "Функция Motor{0} ({1}) стоит на выходах {2}.", [f - 32, f, motors[f].join(", ")], "ap-outputs");
    });
    var n = MOTORS[p.FRAME_CLASS];
    if (n && n <= 8) {
      var miss = [];
      for (var i = 1; i <= n; i++) if (!motors[32 + i]) miss.push("Motor" + i);
      if (miss.length) r("error", "ap-motor-missing", "Для FRAME_CLASS = {0} не назначены: {1}.", [p.FRAME_CLASS, miss.join(", ")], "ap-outputs");
      else r("ok", "ap-motors-ok", "Все {0} моторов назначены на выходы.", [n], "ap-outputs");
    }
    if (p.FENCE_ENABLE === 1 && has("FENCE_TYPE") && !(p.FENCE_TYPE & 2) && has("FENCE_RADIUS"))
      r("warn", "ap-fence-circle", "FENCE_TYPE = {0} без бита круга (2): FENCE_RADIUS не действует.", [p.FENCE_TYPE], "ap-safety-fs");
    return out;
  }

  function check(text, kind) {
    kind = kind || detect(text);
    if (kind === "betaflight") return { kind: kind, results: checkBf(text) };
    if (kind === "ardupilot") return { kind: kind, results: checkAp(text) };
    return { kind: kind, results: [] };
  }

  var api = { detect: detect, check: check, fill: fill, parseBf: parseBf, parseAp: parseAp };
  if (typeof window !== "undefined") window.UAVConfigCheck = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();

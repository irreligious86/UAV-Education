/*
 * <uav-rf-harmonics>: where harmonics, intermodulation products and image frequencies of the
 * transmitters on and around the aircraft land, and which receivers they hit.
 *
 * A signal is a range of carrier centres [lo, hi] (MHz) with an occupied bandwidth bw (MHz):
 * an FHSS link sweeps its whole grid, a VTX sits on one channel (lo = hi).
 *   harmonic n:            centres n·lo … n·hi,                width n·bw
 *   product |p·f1 + q·f2|: centres from the corners, folded to positive frequencies, width |p|·bw1 + |q|·bw2
 *   fundamental:           the signal itself, checked against receivers of other links (co- and adjacent channel)
 *   image (superhet):      f_rx + 2·IF (LO above) or f_rx − 2·IF (LO below)
 * A product "hits" a receiver when its occupied range overlaps the receiver's band.
 * The calculator says WHERE energy can land, not HOW MUCH: the level depends on the
 * transmitter's output filter, the distance and the receiver; only a measurement settles that.
 *
 * Band edges used for the presets (all in the lesson rf-link-quality, with sources):
 *   ExpressLRS 4.1 FHSS grids (src/lib/FHSS/FHSS.cpp): ISM2G4 2400.4–2479.4, FCC915 903.5–926.9,
 *   EU868 863.275–869.575, EU433 433.1–434.45; LoRa bandwidth 0.8 MHz (SX1280) and 0.5 MHz (SX127x).
 *   ITU RNSS bands: 1164–1215 and 1215–1300 MHz (lower L band), 1559–1610 MHz (upper L band).
 *   5.8 GHz A/B/E/F/R channels: Betaflight VTX docs. 1.2–1.3 GHz video: 1080–1360 MHz.
 */
var T = (typeof window !== "undefined" && window.T) || function (s) { return s; };   // assets/i18n.js
(function () {
  "use strict";

  // ---- pure math (also used by tests/js/rf-harmonics.test.js) ----
  function occ(lo, hi, bw) { return [lo - bw / 2, hi + bw / 2]; }
  function overlap(a, b) { var lo = Math.max(a[0], b[0]), hi = Math.min(a[1], b[1]); return hi >= lo ? [lo, hi] : null; }

  function harmonics(sig, maxN) {
    var out = [];
    for (var n = 2; n <= maxN; n++) out.push({ kind: "harm", n: n, src: [sig], label: n + "·f", lo: n * sig.lo, hi: n * sig.hi, bw: n * sig.bw });
    return out;
  }

  // |p·f1 + q·f2| over the two ranges: a negative result is the same frequency (5800 − 2·2440 and
  // 2·2440 − 5800 are both 920 MHz), so the range is folded to positive values
  function mix(s1, s2, p, q) {
    var c = [p * s1.lo + q * s2.lo, p * s1.lo + q * s2.hi, p * s1.hi + q * s2.lo, p * s1.hi + q * s2.hi];
    var lo = Math.min.apply(null, c), hi = Math.max.apply(null, c);
    if (hi <= 0) { var t = lo; lo = -hi; hi = -t; }
    else if (lo < 0) { hi = Math.max(-lo, hi); lo = 0; }
    return { lo: lo, hi: hi, bw: Math.abs(p) * s1.bw + Math.abs(q) * s2.bw };
  }

  var MIX_TERMS = [
    { order: 2, p: 1, q: 1, label: "f1 + f2" }, { order: 2, p: 1, q: -1, label: "|f1 − f2|" },
    { order: 3, p: 2, q: -1, label: "2f1 − f2" }, { order: 3, p: -1, q: 2, label: "2f2 − f1" },
    { order: 3, p: 2, q: 1, label: "2f1 + f2" }, { order: 3, p: 1, q: 2, label: "f1 + 2f2" },
    { order: 5, p: 3, q: -2, label: "3f1 − 2f2" }, { order: 5, p: -2, q: 3, label: "3f2 − 2f1" }
  ];

  function intermod(s1, s2, maxOrder) {
    var out = [];
    MIX_TERMS.forEach(function (t) {
      if (t.order > maxOrder) return;
      var m = mix(s1, s2, t.p, t.q);
      if (m) out.push({ kind: "imd", order: t.order, src: [s1, s2], label: t.label, lo: m.lo, hi: m.hi, bw: m.bw });
    });
    return out;
  }

  // the fundamentals of `sig` whose n-th harmonic overlaps the band [vlo, vhi]
  function harmonicSources(sig, n, vlo, vhi) {
    return overlap([sig.lo, sig.hi], [vlo / n - sig.bw / 2, vhi / n + sig.bw / 2]);
  }

  function image(frx, ifMhz, loAbove) { return loAbove ? frx + 2 * ifMhz : frx - 2 * ifMhz; }

  // every product of the enabled signals against every victim band; a signal is also a victim
  // for the others (a pilot's channel is hit by the products of the other pilots)
  function analyse(signals, victims, opts) {
    var prods = [];
    signals.forEach(function (s) {
      prods.push({ kind: "fund", src: [s], label: "f", lo: s.lo, hi: s.hi, bw: s.bw });
      prods = prods.concat(harmonics(s, opts.maxHarm));
    });
    for (var i = 0; i < signals.length; i++)
      for (var j = i + 1; j < signals.length; j++) prods = prods.concat(intermod(signals[i], signals[j], opts.maxOrder));
    var vs = victims.map(function (v) { return { name: v.name, key: v.key, band: occ(v.lo, v.hi, v.bw || 0), self: null }; })
      .concat(signals.map(function (s) { return { name: s.name, band: occ(s.lo, s.hi, s.bw), self: s }; }));
    prods.forEach(function (p) {
      p.occ = occ(p.lo, p.hi, p.bw);
      p.hits = [];
      vs.forEach(function (v) {
        if (v.self && p.src.indexOf(v.self) >= 0) return;   // a signal does not "hit" itself
        if (p.kind === "fund" && v.key && p.src[0].link === v.key) return;   // nor the receiver of its own link
        var ov = overlap(p.occ, v.band);
        if (!ov) return;
        var h = { victim: v.name, at: ov };
        if (p.kind === "harm") h.from = harmonicSources(p.src[0], p.n, v.band[0], v.band[1]);
        p.hits.push(h);
      });
    });
    return prods;
  }

  var RFMath = { occ: occ, overlap: overlap, harmonics: harmonics, intermod: intermod, harmonicSources: harmonicSources, image: image, analyse: analyse };
  if (typeof window !== "undefined") window.UAVRfMath = RFMath;
  if (typeof module !== "undefined" && module.exports) module.exports = RFMath;
  if (typeof HTMLElement === "undefined" || typeof customElements === "undefined") return;

  // ---- presets ----
  var CH58 = [];
  [["A", [5865, 5845, 5825, 5805, 5785, 5765, 5745, 5725]], ["B", [5733, 5752, 5771, 5790, 5809, 5828, 5847, 5866]],
   ["E", [5705, 5685, 5665, 5645, 5885, 5905, 5925, 5945]], ["F", [5740, 5760, 5780, 5800, 5820, 5840, 5860, 5880]],
   ["R", [5658, 5695, 5732, 5769, 5806, 5843, 5880, 5917]]].forEach(function (b) {
    b[1].forEach(function (f, i) { CH58.push({ name: b[0] + (i + 1), f: f }); });
  });

  var TX_PRESETS = [
    { key: "elrs24", link: "rx24", name: T("ELRS 2.4 ГГц (ISM2G4)"), lo: 2400.4, hi: 2479.4, bw: 0.8 },
    { key: "elrs915", link: "rx915", name: T("ELRS 900 (FCC915)"), lo: 903.5, hi: 926.9, bw: 0.5 },
    { key: "elrs868", link: "rx868", name: T("ELRS 868 (EU868)"), lo: 863.275, hi: 869.575, bw: 0.5 },
    { key: "elrs433", name: T("ELRS 433 (EU433)"), lo: 433.1, hi: 434.45, bw: 0.5 },
    { key: "vtx58", link: "vrx58", name: T("Аналоговый VTX 5.8 ГГц"), lo: 5658, hi: 5658, bw: 20, ch58: true },
    { key: "vtx12", link: "vrx12", name: T("Аналоговый VTX 1.2–1.3 ГГц"), lo: 1240, hi: 1240, bw: 20 },
    { key: "dig58", link: "vrx58", name: T("Цифровое видео 5.8 ГГц"), lo: 5769, hi: 5769, bw: 40, ch58: true },
    { key: "wifi24", link: "wifi", name: T("Wi-Fi 2.4 ГГц (каналы 1–13)"), lo: 2412, hi: 2472, bw: 20 }
  ];

  var VICTIMS = [
    { key: "gnssL1", name: T("GNSS L1: GPS L1, Galileo E1, BeiDou B1, ГЛОНАСС G1"), lo: 1559, hi: 1610, on: true },
    { key: "gnssL2", name: T("Нижний диапазон GNSS 1164–1300: GPS L2/L5, Galileo E5/E6, BeiDou B2/B3, ГЛОНАСС G2/G3"), lo: 1164, hi: 1300, on: true },
    { key: "rx24", name: T("Приёмник ELRS 2.4 ГГц"), lo: 2400.4, hi: 2479.4, bw: 0.8, on: false },
    { key: "rx915", name: T("Приёмник ELRS 900 (FCC915)"), lo: 903.5, hi: 926.9, bw: 0.5, on: true },
    { key: "rx868", name: T("Приёмник ELRS 868 (EU868)"), lo: 863.275, hi: 869.575, bw: 0.5, on: false },
    { key: "vrx58", name: T("Видеоприёмники 5.8 ГГц (A/B/E/F/R)"), lo: 5645, hi: 5945, bw: 20, on: true },
    { key: "vrx12", name: T("Видеоприёмник 1.2–1.3 ГГц"), lo: 1080, hi: 1360, bw: 20, on: false },
    { key: "wifi", name: T("Wi-Fi 2.4 ГГц"), lo: 2412, hi: 2472, bw: 20, on: false }
  ];

  function fmt(v) { return Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1); }
  function rng(a) { return Math.abs(a[1] - a[0]) < 0.05 ? fmt(a[0]) : fmt(a[0]) + "–" + fmt(a[1]); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  class RfHarmonics extends HTMLElement {
    connectedCallback() {
      if (this._init) return; this._init = true;
      var self = this;
      this.classList.add("widget", "rfh");
      this.innerHTML = T('<p class="gc-label gc-muted">Интерактив · гармоники, интермодуляция и зеркальный канал</p>') +
        T('<p class="widget__hint gc-muted">Добавь передатчики на борту и рядом (свой и чужие VTX, линк управления, Wi-Fi компаньона), отметь приёмники и смотри, куда падают n·f, 2f1 − f2 и другие продукты. Калькулятор показывает, ГДЕ может быть помеха, но не её уровень: уровень зависит от выходного фильтра передатчика, расстояния и приёмника. Попадание — повод проверить измерением, а не приговор.</p>');
      this.signals = [];
      this.opts = { maxHarm: 3, maxOrder: 3, onlyHits: true };
      this.victimOn = {}; this.victimBox = {};
      VICTIMS.forEach(function (v) { self.victimOn[v.key] = v.on; });

      var add = document.createElement("div"); add.className = "widget__presets";
      var lab = document.createElement("span"); lab.className = "gc-muted rfh__lab"; lab.textContent = T("Добавить передатчик:"); add.appendChild(lab);
      TX_PRESETS.concat([{ key: "custom", name: T("Свой"), lo: 1000, hi: 1000, bw: 10 }]).forEach(function (pr) {
        var b = document.createElement("button"); b.type = "button"; b.className = "gc-tag"; b.textContent = "+ " + pr.name;
        b.addEventListener("click", function () { self.addSignal(pr); });
        add.appendChild(b);
      });
      this.appendChild(add);

      var scen = document.createElement("div"); scen.className = "widget__presets";
      var sl = document.createElement("span"); sl.className = "gc-muted rfh__lab"; sl.textContent = T("Сценарии:"); scen.appendChild(sl);
      [[T("7″ дальнолёт: VTX 1.2 ГГц + ELRS 900"), ["vtx12", "elrs915"], ["gnssL1", "gnssL2", "rx915"]],
       [T("VTX 1.2 ГГц + ELRS 2.4"), ["vtx12", "elrs24"], ["gnssL1", "gnssL2", "rx24"]],
       [T("Площадка: R1, R3, R5"), [["vtx58", 5658, "R1"], ["vtx58", 5732, "R3"], ["vtx58", 5806, "R5"]], []],
       [T("ELRS 433 + ELRS 868 на одном борту"), ["elrs433", "elrs868"], ["rx868", "gnssL1"]],
       [T("Wi-Fi 2.4 компаньона + VTX 5.8 + ELRS 900"), ["wifi24", ["vtx58", 5800, "F4"], "elrs915"], ["rx915", "gnssL1"]]].forEach(function (sc) {
        var b = document.createElement("button"); b.type = "button"; b.className = "gc-tag"; b.textContent = sc[0];
        b.addEventListener("click", function () {
          self.signals = [];
          VICTIMS.forEach(function (v) { self.victimOn[v.key] = sc[2].indexOf(v.key) >= 0; if (self.victimBox[v.key]) self.victimBox[v.key].checked = self.victimOn[v.key]; });
          sc[1].forEach(function (k) {
            var key = Array.isArray(k) ? k[0] : k, pr = TX_PRESETS.filter(function (p) { return p.key === key; })[0];
            var s = Object.assign({}, pr);
            if (Array.isArray(k)) { s.lo = s.hi = k[1]; s.name = pr.name + " " + k[2]; }
            self.signals.push(self.mkSignal(s));
          });
          self.renderSignals(); self.update();
        });
        scen.appendChild(b);
      });
      this.appendChild(scen);

      this.listEl = document.createElement("div"); this.listEl.className = "widget__table-wrap"; this.appendChild(this.listEl);

      var vic = document.createElement("fieldset"); vic.className = "rfh__victims";
      vic.innerHTML = '<legend class="gc-muted">' + T("Кому может помешать") + '</legend>';
      VICTIMS.forEach(function (v) {
        var l = document.createElement("label"); l.className = "rfh__check";
        var c = document.createElement("input"); c.type = "checkbox"; c.checked = v.on; self.victimBox[v.key] = c;
        c.addEventListener("change", function () { self.victimOn[v.key] = c.checked; self.update(); });
        l.appendChild(c); l.appendChild(document.createTextNode(" " + v.name + " (" + rng([v.lo, v.hi]) + T(" МГц") + ")"));
        vic.appendChild(l);
      });
      var note = document.createElement("p"); note.className = "widget__hint gc-muted";
      note.textContent = T("Основные частоты передатчиков тоже проверяются: против приёмников других линков и против каналов друг друга. Каналы самих передатчиков служат приёмниками для продуктов остальных: продукты двух пилотов могут лечь на канал третьего.");
      vic.appendChild(note);
      this.appendChild(vic);

      var ctl = document.createElement("div"); ctl.className = "widget__controls";
      ctl.appendChild(UAVPlot.slider({ label: T("Гармоники до"), min: 2, max: 7, step: 1, value: 3, fmt: function (v) { return v + "·f"; }, onChange: function (v) { self.opts.maxHarm = v; self.update(); } }).el);
      var ORDERS = [2, 3, 5];
      ctl.appendChild(UAVPlot.slider({ label: T("Порядок ИМД"), min: 0, max: 2, step: 1, value: 1, fmt: function (v) { return String(ORDERS[v]); }, onChange: function (v) { self.opts.maxOrder = ORDERS[v]; self.update(); } }).el);
      this.appendChild(ctl);

      var only = document.createElement("label"); only.className = "rfh__check";
      var oc = document.createElement("input"); oc.type = "checkbox"; oc.checked = true;
      oc.addEventListener("change", function () { self.opts.onlyHits = oc.checked; self.update(); });
      only.appendChild(oc); only.appendChild(document.createTextNode(" " + T("Показывать только попадания")));
      this.appendChild(only);

      var img = document.createElement("fieldset"); img.className = "rfh__victims";
      img.innerHTML = '<legend class="gc-muted">' + T("Зеркальный канал супергетеродинного приёмника") + '</legend>' +
        '<p class="widget__hint gc-muted">' + T("Значение ПЧ (IF) и сторону гетеродина бери из даташита микросхемы приёмника; по умолчанию поле пустое, и зеркало не считается. Полоса приёма вокруг зеркала берётся 20 МГц, как у аналогового канала.") + '</p>';
      this.img = { frx: 5800, ifm: 0, above: false };
      var row = document.createElement("div"); row.className = "rfh__row";
      row.appendChild(this.numField(T("Канал приёма, МГц"), 5800, function (v) { self.img.frx = v; self.update(); }));
      row.appendChild(this.numField(T("ПЧ, МГц"), "", function (v) { self.img.ifm = v; self.update(); }));
      var side = document.createElement("label"); side.className = "rfh__check";
      var sc2 = document.createElement("input"); sc2.type = "checkbox";
      sc2.addEventListener("change", function () { self.img.above = sc2.checked; self.update(); });
      side.appendChild(sc2); side.appendChild(document.createTextNode(" " + T("гетеродин выше частоты сигнала")));
      row.appendChild(side);
      img.appendChild(row);
      this.imgOut = document.createElement("p"); this.imgOut.className = "widget__metrics"; img.appendChild(this.imgOut);
      this.appendChild(img);

      this.metricsEl = document.createElement("div"); this.metricsEl.className = "widget__metrics"; this.appendChild(this.metricsEl);
      this.outEl = document.createElement("div"); this.outEl.className = "widget__table-wrap"; this.appendChild(this.outEl);

      ["vtx12", "elrs915"].forEach(function (k) { self.signals.push(self.mkSignal(TX_PRESETS.filter(function (p) { return p.key === k; })[0])); });
      this.renderSignals();
      this.update();
    }

    numField(label, value, onChange) {
      var l = document.createElement("label"); l.className = "rfh__num";
      var s = document.createElement("span"); s.className = "gc-muted"; s.textContent = label;
      var i = document.createElement("input"); i.type = "number"; i.step = "any"; i.min = "0"; i.value = value; i.inputMode = "decimal";
      i.addEventListener("input", function () { var v = parseFloat(i.value); onChange(isFinite(v) && v >= 0 ? v : 0); });
      l.appendChild(s); l.appendChild(i);
      return l;
    }

    mkSignal(pr) { return { name: pr.name, lo: pr.lo, hi: pr.hi, bw: pr.bw, ch58: !!pr.ch58, link: pr.link || null }; }
    addSignal(pr) { if (this.signals.length >= 8) return; this.signals.push(this.mkSignal(pr)); this.renderSignals(); this.update(); }

    renderSignals() {
      var self = this;
      var t = document.createElement("table"); t.className = "widget__table";
      t.innerHTML = "<thead><tr><th>" + T("Передатчик") + "</th><th>" + T("от, МГц") + "</th><th>" + T("до, МГц") + "</th><th>" + T("полоса, МГц") + "</th><th></th></tr></thead>";
      var tb = document.createElement("tbody");
      this.signals.forEach(function (s, idx) {
        var tr = document.createElement("tr");
        var name = document.createElement("td");
        var ni = document.createElement("input"); ni.type = "text"; ni.value = s.name; ni.className = "rfh__name"; ni.setAttribute("aria-label", T("Название"));
        ni.addEventListener("change", function () { s.name = ni.value || "TX"; self.update(); });
        name.appendChild(ni);
        if (s.ch58) {
          var sel = document.createElement("select"); sel.setAttribute("aria-label", T("Канал 5.8 ГГц"));
          var o0 = document.createElement("option"); o0.value = ""; o0.textContent = T("канал…"); sel.appendChild(o0);
          CH58.forEach(function (c) { var o = document.createElement("option"); o.value = c.f; o.textContent = c.name + " " + c.f; sel.appendChild(o); });
          sel.addEventListener("change", function () { if (!sel.value) return; s.lo = s.hi = +sel.value; self.renderSignals(); self.update(); });
          name.appendChild(sel);
        }
        tr.appendChild(name);
        ["lo", "hi", "bw"].forEach(function (k) {
          var td = document.createElement("td"), inp = document.createElement("input");
          inp.type = "number"; inp.step = "any"; inp.min = "0"; inp.value = s[k]; inp.className = "rfh__f"; inp.inputMode = "decimal";
          inp.setAttribute("aria-label", s.name + " " + k);
          inp.addEventListener("change", function () {
            var v = parseFloat(inp.value); if (!isFinite(v) || v < 0) { inp.value = s[k]; return; }
            s[k] = v; if (s.lo > s.hi) { if (k === "lo") s.hi = v; else s.lo = v; self.renderSignals(); }
            self.update();
          });
          td.appendChild(inp); tr.appendChild(td);
        });
        var del = document.createElement("td"), db = document.createElement("button");
        db.type = "button"; db.className = "gc-tag"; db.textContent = "✕"; db.setAttribute("aria-label", T("Убрать"));
        db.addEventListener("click", function () { self.signals.splice(idx, 1); self.renderSignals(); self.update(); });
        del.appendChild(db); tr.appendChild(del);
        tb.appendChild(tr);
      });
      t.appendChild(tb);
      this.listEl.innerHTML = "";
      this.listEl.appendChild(t);
    }

    update() {
      var self = this;
      var victims = VICTIMS.filter(function (v) { return self.victimOn[v.key]; });
      var prods = analyse(this.signals, victims, this.opts);
      var hits = prods.filter(function (p) { return p.hits.length; });
      this.metricsEl.innerHTML =
        '<span class="gc-tag" data-state="info">' + T("продуктов: ") + prods.length + '</span>' +
        '<span class="gc-tag" data-state="' + (hits.length ? "caution" : "ok") + '">' + T("попаданий: ") + hits.length + '</span>';
      var rows = (this.opts.onlyHits ? hits : prods).slice().sort(function (a, b) { return (b.hits.length > 0) - (a.hits.length > 0) || a.lo - b.lo; });
      if (!this.signals.length) { this.outEl.innerHTML = '<p class="widget__hint gc-muted">' + T("Добавь хотя бы один передатчик.") + '</p>'; }
      else if (!rows.length) { this.outEl.innerHTML = '<p class="widget__hint gc-muted">' + T("Попаданий нет: при этих частотах продукты выбранного порядка не ложатся на отмеченные приёмники.") + '</p>'; }
      else {
        var h = '<table class="widget__table"><thead><tr><th>' + T("Источник") + '</th><th>' + T("Продукт") + '</th><th>' + T("Центры, МГц") + '</th><th>' + T("Занято, МГц") + '</th><th>' + T("Куда попадает") + '</th></tr></thead><tbody>';
        rows.forEach(function (p) {
          var src = p.src.map(function (s, i) { return (p.src.length > 1 ? "f" + (i + 1) + " = " : "") + esc(s.name); }).join("<br>");
          var hitTxt = p.hits.length ? p.hits.map(function (x) {
            var t = esc(x.victim) + " (" + rng(x.at) + ")";
            if (x.from) t += "<br><span class=\"gc-muted\">" + T("мешают каналы источника ") + rng(x.from) + T(" МГц") + "</span>";
            return t;
          }).join("<br>") : '<span class="gc-muted">—</span>';
          h += '<tr' + (p.hits.length ? ' class="is-current"' : "") + '><td>' + src + '</td><td>' + esc(p.label) + (p.kind === "imd" ? " (" + T("порядок ") + p.order + ")" : p.kind === "fund" ? " (" + T("основная частота") + ")" : "") + '</td><td>' + rng([p.lo, p.hi]) + '</td><td>' + rng(p.occ) + '</td><td>' + hitTxt + '</td></tr>';
        });
        this.outEl.innerHTML = h + "</tbody></table>";
      }
      var im = this.img;
      if (!(im.ifm > 0)) { this.imgOut.innerHTML = ""; return; }
      var fi = image(im.frx, im.ifm, im.above);
      var hitBy = this.signals.filter(function (s) { return overlap(occ(s.lo, s.hi, s.bw), [fi - 10, fi + 10]); }).map(function (s) { return esc(s.name); });
      this.imgOut.innerHTML = '<span class="gc-tag" data-state="info">' + T("зеркало: ") + fmt(fi) + T(" МГц") + '</span>' +
        '<span class="gc-tag" data-state="' + (hitBy.length ? "caution" : "ok") + '">' + (hitBy.length ? T("на зеркале: ") + hitBy.join(", ") : T("на зеркале передатчиков нет")) + '</span>';
    }
  }

  if (!customElements.get("uav-rf-harmonics")) customElements.define("uav-rf-harmonics", RfHarmonics);
})();

/*
 * <uav-vswr-calc>: VSWR ↔ reflection coefficient ↔ return loss ↔ mismatch loss, and what the
 * reflected share means in milliwatts for a given transmitter power.
 *
 *   Γ = (VSWR − 1) / (VSWR + 1)          reflected share = Γ²
 *   return loss RL = −20·lg Γ (dB)       mismatch loss ML = −10·lg(1 − Γ²) (dB)
 *   VSWR = (1 + Γ) / (1 − Γ), Γ = 10^(−RL/20)
 * Feed-line loss is ignored: an antenna measured through a long or lossy cable looks better
 * than it is, because the reflected wave is attenuated twice (see the lesson rf-link-quality).
 */
var T = (typeof window !== "undefined" && window.T) || function (s) { return s; };   // assets/i18n.js
(function () {
  "use strict";

  function fromVswr(s) {
    var g = (s - 1) / (s + 1);
    return { vswr: s, gamma: g, refl: g * g, rl: g > 0 ? -20 * Math.log10(g) : Infinity, ml: -10 * Math.log10(1 - g * g) };
  }
  function vswrFromRl(rl) { var g = Math.pow(10, -rl / 20); return (1 + g) / (1 - g); }

  var VswrMath = { fromVswr: fromVswr, vswrFromRl: vswrFromRl };
  if (typeof window !== "undefined") window.UAVVswrMath = VswrMath;
  if (typeof module !== "undefined" && module.exports) module.exports = VswrMath;
  if (typeof HTMLElement === "undefined" || typeof customElements === "undefined") return;

  var POWERS = [25, 100, 200, 400, 600, 800, 1000, 1600, 2500];

  class VswrCalc extends HTMLElement {
    connectedCallback() {
      if (this._init) return; this._init = true;
      var self = this;
      this.classList.add("widget");
      this.innerHTML = T('<p class="gc-label gc-muted">Интерактив · КСВ, обратные потери и отражённая мощность</p>') +
        T('<p class="widget__hint gc-muted">Сдвинь КСВ или введи Return Loss из NanoVNA. Потери на рассогласование малы даже при КСВ 2; КСВ важен как признак здоровья антенны и тракта и как мощность, которая возвращается в выходной каскад передатчика.</p>');
      this.p = { vswr: 1.5, pw: 4 };
      var c = document.createElement("div"); c.className = "widget__controls";
      this.vs = UAVPlot.slider({ label: T("КСВ"), min: 1, max: 6, step: 0.05, value: 1.5, fmt: function (v) { return v.toFixed(2); }, onChange: function (v) { self.p.vswr = v; self.update(); } });
      c.appendChild(this.vs.el);
      c.appendChild(UAVPlot.slider({ label: T("Мощность TX"), min: 0, max: POWERS.length - 1, step: 1, value: 4, unit: T("мВт"), fmt: function (v) { return POWERS[v]; }, onChange: function (v) { self.p.pw = v; self.update(); } }).el);
      this.appendChild(c);

      var row = document.createElement("div"); row.className = "widget__presets";
      var l = document.createElement("label"); l.className = "rfh__num";
      var sp = document.createElement("span"); sp.className = "gc-muted"; sp.textContent = T("Return Loss, дБ");
      var inp = document.createElement("input"); inp.type = "number"; inp.min = "0.5"; inp.max = "60"; inp.step = "0.1"; inp.inputMode = "decimal";
      inp.addEventListener("change", function () {
        var rl = parseFloat(inp.value); if (!isFinite(rl) || rl <= 0) return;
        var s = Math.min(6, Math.max(1, vswrFromRl(rl)));
        self.p.vswr = s; self.vs.input.value = s; self.vs.refresh(); self.update();
      });
      l.appendChild(sp); l.appendChild(inp); row.appendChild(l);
      [1.2, 1.5, 2, 3].forEach(function (s) {
        var b = document.createElement("button"); b.type = "button"; b.className = "gc-tag"; b.textContent = T("КСВ ") + s;
        b.addEventListener("click", function () { self.p.vswr = s; self.vs.input.value = s; self.vs.refresh(); self.update(); });
        row.appendChild(b);
      });
      this.appendChild(row);
      this.m = document.createElement("div"); this.m.className = "widget__metrics"; this.appendChild(this.m);
      this.update();
    }

    update() {
      var r = fromVswr(this.p.vswr), pw = POWERS[this.p.pw];
      var state = this.p.vswr <= 1.5 ? "ok" : this.p.vswr <= 2 ? "info" : "caution";
      this.m.innerHTML =
        '<span class="gc-tag" data-state="info">Γ = ' + r.gamma.toFixed(3) + '</span>' +
        '<span class="gc-tag" data-state="info">Return Loss ' + (isFinite(r.rl) ? r.rl.toFixed(1) : "∞") + T(' дБ') + '</span>' +
        '<span class="gc-tag" data-state="' + state + '">' + T('отражается ') + (r.refl * 100).toFixed(1) + ' % = ' + (pw * r.refl).toFixed(0) + T(' мВт') + '</span>' +
        '<span class="gc-tag" data-state="' + state + '">' + T('потери рассогласования ') + r.ml.toFixed(2) + T(' дБ') + '</span>' +
        '<span class="gc-tag" data-state="ok">' + T('до антенны доходит ≈ ') + (pw * (1 - r.refl)).toFixed(0) + T(' мВт') + '</span>';
    }
  }

  if (!customElements.get("uav-vswr-calc")) customElements.define("uav-vswr-calc", VswrCalc);
})();

// node --test tests/js — the math behind the <uav-rf-harmonics> and <uav-vswr-calc> widgets
// (assets/widgets/rf-harmonics.js, assets/widgets/vswr-calc.js); the numbers match the lesson rf-link-quality.
const test = require("node:test");
const assert = require("node:assert");
const RF = require("../../assets/widgets/rf-harmonics.js");
const V = require("../../assets/widgets/vswr-calc.js");

const near = (a, b, eps = 0.01) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);
const sig = (name, lo, hi, bw) => ({ name, lo, hi, bw });

test("second harmonic of a 1.2 GHz VTX: which fundamentals land in the 2.4 GHz ISM band", () => {
  const vtx = sig("vtx", 1080, 1360, 0);
  const from = RF.harmonicSources(vtx, 2, 2400, 2483.5);
  near(from[0], 1200); near(from[1], 1241.75);
});

test("harmonic ranges and widths scale with n", () => {
  const [h2, h3] = RF.harmonics(sig("433", 433.1, 434.45, 0.5), 3);
  near(h2.lo, 866.2); near(h2.hi, 868.9); near(h2.bw, 1.0);
  near(h3.lo, 1299.3); near(h3.hi, 1303.35); near(h3.bw, 1.5);
});

test("3rd-order product of a 1240 MHz VTX and ELRS FCC915 covers GPS L1", () => {
  const p = RF.intermod(sig("vtx", 1240, 1240, 0), sig("elrs", 903.5, 926.9, 0), 3).find((x) => x.label === "2f1 − f2");
  near(p.lo, 1553.1); near(p.hi, 1576.5);
  assert.ok(p.lo <= 1575.42 && 1575.42 <= p.hi);
});

test("Raceband R1 and R3: 2·R3 − R1 lands on R5, and analyse reports the hit on the R5 channel", () => {
  const r1 = sig("R1", 5658, 5658, 20), r3 = sig("R3", 5732, 5732, 20), r5 = sig("R5", 5806, 5806, 20);
  const prods = RF.analyse([r1, r3, r5], [], { maxHarm: 2, maxOrder: 3 });
  const p = prods.find((x) => x.label === "2f2 − f1" && x.src[0] === r1 && x.src[1] === r3);
  near(p.lo, 5806); near(p.bw, 60);
  assert.ok(p.hits.some((h) => h.victim === "R5"));
  assert.ok(!p.hits.some((h) => h.victim === "R1" || h.victim === "R3"), "a product does not hit its own sources");
});

test("a clean case stays clean: ELRS 2.4 harmonics miss the 5.8 GHz video grid", () => {
  const prods = RF.analyse([sig("elrs", 2400.4, 2479.4, 0.8)], [{ name: "5.8", lo: 5645, hi: 5945, bw: 20 }], { maxHarm: 2, maxOrder: 3 });
  assert.strictEqual(prods.length, 2);   // the fundamental and 2·f
  assert.ok(prods.every((p) => p.hits.length === 0));
});

test("difference products are folded to positive frequencies: 5.8 GHz VTX − 2 × Wi-Fi lands on ELRS 900", () => {
  const wifi = sig("wifi", 2412, 2472, 20), vtx = sig("vtx", 5800, 5800, 20);
  for (const pair of [[wifi, vtx], [vtx, wifi]]) {
    const prods = RF.analyse(pair, [{ name: "rx915", lo: 903.5, hi: 926.9, bw: 0.5 }], { maxHarm: 2, maxOrder: 3 });
    const p = prods.find((x) => x.kind === "imd" && x.order === 3 && x.hits.some((h) => h.victim === "rx915"));
    assert.ok(p, "3rd-order product on ELRS 900 found in either signal order");
    near(p.lo, 856); near(p.hi, 976); near(p.bw, 60);
  }
});

test("the fundamental is checked against other links' receivers but not its own", () => {
  const vtx = { name: "vtx", lo: 1240, hi: 1240, bw: 20, link: "vrx12" };
  const prods = RF.analyse([vtx], [{ key: "gnssL2", name: "L2", lo: 1164, hi: 1300 }, { key: "vrx12", name: "vrx", lo: 1080, hi: 1360, bw: 20 }], { maxHarm: 2, maxOrder: 3 });
  const f = prods.find((x) => x.kind === "fund");
  assert.deepStrictEqual(f.hits.map((h) => h.victim), ["L2"]);
});

test("image frequency of a superheterodyne receiver", () => {
  assert.strictEqual(RF.image(5800, 100, true), 6000);
  assert.strictEqual(RF.image(5800, 100, false), 5600);
});

test("VSWR conversions match the table in the lesson", () => {
  const r = V.fromVswr(2);
  near(r.gamma, 1 / 3, 1e-9); near(r.refl * 100, 11.11); near(r.rl, 9.54); near(r.ml, 0.512, 0.001);
  near(V.fromVswr(1.5).rl, 13.98); near(V.fromVswr(3).ml, 1.249, 0.001);
  near(V.vswrFromRl(9.542), 2, 0.001);
  assert.strictEqual(V.fromVswr(1).rl, Infinity);
});

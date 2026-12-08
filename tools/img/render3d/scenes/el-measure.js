// el-measure: a generic handheld multimeter with its rotary range switch and display, two probes on coiled leads
// touching the pads of a small power board (a regulator, capacitors, a connector), the way the lesson measures a rail.
// Generic: no brand, no logo; the display shows a plain reading without units text.
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export function build(THREE, aspect) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(22, aspect, 0.1, 100);
  camera.position.set(0.0, 6.4, 8.2); camera.lookAt(-0.2, 0.5, 0.1);

  const std = (c, rough = 0.45, metal = 0.0) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
  const M = {
    holster: std(0x6f7680, 0.8), face: new THREE.MeshPhysicalMaterial({ color: 0x3d4148, roughness: 0.45, clearcoat: 0.4 }),
    lcd: new THREE.MeshPhysicalMaterial({ color: 0x9aa39c, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05 }), seg: std(0x1b1d20, 0.4),
    knob: std(0x2c2f34, 0.45), knobMark: std(0xe6e8eb, 0.4), jack: std(0x1d1f22, 0.5), jackRing: std(0xb9bcc2, 0.3, 0.8), btn: std(0x8a919a, 0.5),
    probeA: std(0x9a9ea5, 0.5), probeB: std(0x35383d, 0.5), steel: std(0xd8dce2, 0.2, 0.95), leadA: std(0x9a9ea5, 0.6), leadB: std(0x3a3d42, 0.6),
    pcb: new THREE.MeshPhysicalMaterial({ color: 0x55606c, roughness: 0.55, clearcoat: 0.8, clearcoatRoughness: 0.25 }), trace: std(0x7a8794, 0.4),
    tin: std(0xd8dade, 0.22, 0.95), gold: std(0xe0b866, 0.25, 0.95), chip: std(0x2c2f34, 0.35), cap: std(0xb6bcc4, 0.3, 0.8), capTop: std(0x8a919a, 0.35, 0.8), ceramic: std(0x8f8676, 0.6),
  };
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = scene) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  const rbox = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 4, r);
  const tube = (pts, r, mat) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, r, 12), mat, 0, 0, 0);
  // no visible ground: the mask is built from brightness, so anything but the objects must render black

  // ---------- 1. multimeter, left, lying on the bench with its face up ----------
  const Mm = new THREE.Group(); Mm.position.set(-2.2, 0, -0.1); Mm.rotation.y = 0.3; scene.add(Mm);
  const W = 1.9, H = 0.42, D = 3.4;
  add(rbox(W, H, D, 0.22), M.holster, 0, H / 2, 0, 0, 0, 0, Mm);
  add(rbox(W - 0.22, 0.06, D - 0.24, 0.12), M.face, 0, H + 0.01, 0, 0, 0, 0, Mm);
  add(rbox(1.35, 0.03, 0.8, 0.05), M.face, 0, H + 0.05, -1.05, 0, 0, 0, Mm);                       // display bezel
  add(rbox(1.2, 0.02, 0.62, 0.03), M.lcd, 0, H + 0.07, -1.05, 0, 0, 0, Mm);
  // reading: four 7-segment digits "5.03" style
  const segs = { a: [0, -0.1, 0.12, 0.025], b: [0.065, -0.05, 0.025, 0.09], c: [0.065, 0.05, 0.025, 0.09], d: [0, 0.1, 0.12, 0.025],
    e: [-0.065, 0.05, 0.025, 0.09], f: [-0.065, -0.05, 0.025, 0.09], g: [0, 0, 0.12, 0.025] };
  const digits = ["", "acdfg", "abcdef", "abcdg"];
  digits.forEach((on, d) => { for (const k of on) { const [dx, dz, w, h] = segs[k]; add(new THREE.BoxGeometry(w, 0.006, h), M.seg, -0.36 + d * 0.24 + dx, H + 0.083, -1.05 + dz, 0, 0, 0, Mm); } });
  add(new THREE.BoxGeometry(0.03, 0.006, 0.03), M.seg, -0.03, H + 0.083, -1.05 + 0.1, 0, 0, 0, Mm);   // decimal point: 5.03
  for (let i = 0; i < 4; i++) add(rbox(0.26, 0.05, 0.14, 0.04), M.btn, -0.45 + i * 0.3, H + 0.06, -0.45, 0, 0, 0, Mm);   // buttons
  // rotary switch: dial ring with ticks, knob with a pointer
  add(new THREE.CylinderGeometry(0.62, 0.62, 0.03, 64), M.face, 0, H + 0.05, 0.4, 0, 0, 0, Mm);
  for (let i = 0; i < 20; i++) { const a = -Math.PI * 0.85 + (i / 19) * Math.PI * 1.7;
    add(new THREE.BoxGeometry(0.02, 0.01, 0.08), M.knobMark, Math.sin(a) * 0.68, H + 0.06, 0.4 - Math.cos(a) * 0.68, 0, -a, 0, Mm); }
  const knob = new THREE.Group(); knob.position.set(0, H + 0.06, 0.4); knob.rotation.y = -0.6; Mm.add(knob);
  add(new THREE.CylinderGeometry(0.48, 0.5, 0.18, 48), M.knob, 0, 0.09, 0, 0, 0, 0, knob);
  add(rbox(0.16, 0.12, 0.9, 0.05), M.knob, 0, 0.23, 0, 0, 0, 0, knob);                               // grip bar
  add(new THREE.BoxGeometry(0.04, 0.01, 0.3), M.knobMark, 0, 0.295, -0.28, 0, 0, 0, knob);           // pointer
  // jacks at the bottom: COM and V
  const jacks = [[-0.35, 1.3], [0.35, 1.3], [0.0, 1.3]];
  jacks.forEach(([x, z]) => { add(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 32), M.jackRing, x, H + 0.05, z, 0, 0, 0, Mm);
    add(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 24), M.jack, x, H + 0.055, z, 0, 0, 0, Mm); });
  Mm.updateMatrixWorld();
  const jw = (x, z) => new THREE.Vector3(x, H + 0.3, z).applyMatrix4(Mm.matrixWorld);

  // ---------- 2. the board, right ----------
  const B = new THREE.Group(); B.position.set(1.6, 0.05, 0.2); B.rotation.y = -0.25; scene.add(B);
  const T = 0.08, top = T / 2;
  add(rbox(2.6, T, 1.8, 0.04), M.pcb, 0, 0, 0, 0, 0, 0, B);
  for (const [x, z, w, d] of [[-0.6, 0.0, 1.2, 0.08], [0.4, -0.45, 0.06, 0.8], [0.6, 0.45, 1.0, 0.08], [-0.2, -0.6, 0.9, 0.05]]) add(new THREE.BoxGeometry(w, 0.006, d), M.trace, x, top + 0.003, z, 0, 0, 0, B);
  add(rbox(0.6, 0.18, 0.55, 0.03), M.chip, -0.2, top + 0.09, -0.1, 0, 0, 0, B);                       // regulator package
  add(rbox(0.62, 0.02, 0.3, 0.01), M.tin, -0.2, top + 0.01, -0.45, 0, 0, 0, B);                       // its tab
  for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(0.06, 0.03, 0.22), M.tin, -0.4 + i * 0.2, top + 0.015, 0.25, 0, 0, 0, B);   // leads
  for (const [x, z, r, h] of [[0.75, -0.4, 0.26, 0.55], [0.75, 0.3, 0.2, 0.42]]) {                      // electrolytic caps
    add(new THREE.CylinderGeometry(r, r, h, 40), M.cap, x, top + h / 2, z, 0, 0, 0, B);
    add(new THREE.CylinderGeometry(r * 0.96, r * 0.96, 0.01, 40), M.capTop, x, top + h + 0.005, z, 0, 0, 0, B);
    for (const a of [0, Math.PI / 2]) add(new THREE.BoxGeometry(r * 1.6, 0.012, 0.025), M.chip, x, top + h + 0.012, z, 0, a, 0, B);
  }
  for (let i = 0; i < 4; i++) {                                                                            // SMD passives
    add(rbox(0.16, 0.06, 0.09, 0.01), M.ceramic, -0.95 + i * 0.22, top + 0.03, 0.55, 0, 0, 0, B);
    for (const s of [-1, 1]) add(rbox(0.035, 0.062, 0.092, 0.008), M.tin, -0.95 + i * 0.22 + s * 0.065, top + 0.03, 0.55, 0, 0, 0, B);
  }
  add(rbox(0.5, 0.3, 0.4, 0.03), M.chip, -1.0, top + 0.15, -0.55, 0, 0, 0, B);                         // input connector
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.06, 0.06, 0.1, 16), M.gold, -1.0 + s * 0.12, top + 0.32, -0.55, 0, 0, 0, B);
  // two test pads at the output, where the probes touch
  const padV = new THREE.Vector3(0.25, top + 0.006, 0.62), padG = new THREE.Vector3(-0.15, top + 0.006, 0.75);
  for (const p of [padV, padG]) add(new THREE.CylinderGeometry(0.09, 0.09, 0.012, 24), M.gold, p.x, p.y, p.z, 0, 0, 0, B);
  B.updateMatrixWorld();
  const pw = (p) => p.clone().applyMatrix4(B.matrixWorld);

  // ---------- 3. probes: handle with finger guard, steel needle on the pad; leads back to the jacks ----------
  const probe = (tipWorld, mat, leadMat, jack, sway) => {
    const dir = new THREE.Vector3(-0.35 + sway, 0.75, 0.55).normalize();                                  // from the tip toward the hand
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const at = (d) => tipWorld.clone().add(dir.clone().multiplyScalar(d));
    const needle = add(new THREE.CylinderGeometry(0.025, 0.006, 0.45, 16), M.steel, 0, 0, 0); needle.quaternion.copy(q); needle.position.copy(at(0.22));
    const guard = add(new THREE.CylinderGeometry(0.16, 0.12, 0.08, 32), mat, 0, 0, 0); guard.quaternion.copy(q); guard.position.copy(at(0.48));
    const handle = add(new THREE.CylinderGeometry(0.095, 0.11, 1.15, 32), mat, 0, 0, 0); handle.quaternion.copy(q); handle.position.copy(at(1.1));
    for (let i = 0; i < 5; i++) { const g = add(new THREE.TorusGeometry(0.105, 0.012, 6, 28), M.knob, 0, 0, 0); g.quaternion.copy(q); g.rotateX(Math.PI / 2); g.position.copy(at(0.75 + i * 0.12)); }
    const end = at(1.72);
    tube([end, end.clone().add(new THREE.Vector3(0.1, 0.3, -0.2)), end.clone().lerp(jack, 0.5).add(new THREE.Vector3(0.6, 0.15, -1.6)), jack.clone().add(new THREE.Vector3(0.2, 0.25, 0.4)), jack], 0.045, leadMat);
  };
  probe(pw(padV), M.probeA, M.leadA, jw(0.35, 1.3), 0.15);
  probe(pw(padG), M.probeB, M.leadB, jw(-0.35, 1.3), -0.1);

  // light: a warm key from the upper left, a cool rim from behind, a soft fill, and a room reflection map for metal
  scene.add(new THREE.HemisphereLight(0xbfc8d6, 0x000000, 0.15));
  const key = new THREE.DirectionalLight(0xfff2e0, 3.4); key.position.set(-5, 8, 6); key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096); key.shadow.camera.left = -7; key.shadow.camera.right = 7; key.shadow.camera.top = 6; key.shadow.camera.bottom = -5;
  key.shadow.bias = -0.0003; key.shadow.normalBias = 0.01; key.shadow.radius = 3;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.45); fill.position.set(2, 1, 8); scene.add(fill);
  const rimL = new THREE.DirectionalLight(0x9fc4ff, 2.0); rimL.position.set(4, 4, -6); scene.add(rimL);
  return { scene, camera, exposure: 1.0, env: 0.5 };
}

// f-power: the battery lesson's bench — a generic balance charger with a screen, a knob and output jacks, a LiPo pack
// on charge with its main and balance leads plugged in, a small cell checker on the pack's balance plug, and a fire-
// resistant LiPo bag with its zip half open. Generic: no brand, no label text.
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export function build(THREE, aspect) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(25, aspect, 0.1, 100);
  camera.position.set(0.0, 6.0, 8.6); camera.lookAt(0.0, 0.5, 0.0);

  const std = (c, rough = 0.45, metal = 0.0) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
  const M = {
    charger: new THREE.MeshPhysicalMaterial({ color: 0x5d636b, roughness: 0.45, clearcoat: 0.3 }), chargerDark: std(0x2f3237, 0.5),
    screen: new THREE.MeshPhysicalMaterial({ color: 0x9aa39c, roughness: 0.2, clearcoat: 1 }), seg: std(0x1b1d20, 0.4),
    knob: std(0x8a919a, 0.35, 0.8), jackR: std(0x9a9ea5, 0.5), jackB: std(0x2c2f34, 0.5), vent: std(0x1d1f22, 0.7),
    wrap: new THREE.MeshPhysicalMaterial({ color: 0x6f7680, roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.15 }),
    label: new THREE.MeshPhysicalMaterial({ color: 0xa9afb7, roughness: 0.4, clearcoat: 0.6 }),
    leadR: std(0x9a9ea5, 0.62), leadB: std(0x3a3d42, 0.62), plug: std(0xb8a77e, 0.5), gold: std(0xe0b866, 0.25, 0.95), bal: std(0xe6e6e6, 0.5),
    bag: std(0x7e7466, 0.95), bagDark: std(0x4a443c, 0.95), zip: std(0x2c2f34, 0.6), puller: std(0xb9bcc2, 0.3, 0.9),
    checker: new THREE.MeshPhysicalMaterial({ color: 0x3d4148, roughness: 0.45, clearcoat: 0.5 }), led: std(0xffffff, 0.25),
    wireA: std(0xb9bcc2, 0.45), wireB: std(0x6c7077, 0.45), wireC: std(0x8e9299, 0.45), wireD: std(0x35383d, 0.45), wireE: std(0xa0a4aa, 0.45),
  };
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = scene) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  const rbox = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 4, r);
  const tube = (pts, r, mat) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 140, r, 14), mat, 0, 0, 0);
  // no visible ground: the mask is built from brightness, so anything but the objects must render black

  // ---------- 1. charger, left ----------
  const C = new THREE.Group(); C.position.set(-2.4, 0, -0.3); C.rotation.y = 0.35; scene.add(C);
  add(rbox(2.0, 0.9, 1.5, 0.12), M.charger, 0, 0.45, 0, 0, 0, 0, C);
  add(rbox(2.02, 0.12, 1.52, 0.06), M.chargerDark, 0, 0.06, 0, 0, 0, 0, C);                       // rubber foot band
  // sloped front face with the screen, buttons and knob
  const face = new THREE.Group(); face.position.set(0, 0.5, 0.76); face.rotation.x = Math.PI / 2; C.add(face);
  add(rbox(1.8, 0.04, 0.5, 0.05), M.chargerDark, 0, 0, 0, 0, 0, 0, face);
  add(rbox(0.95, 0.02, 0.36, 0.03), M.screen, -0.35, 0.03, 0, 0, 0, 0, face);
  for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(0.1, 0.006, 0.05), M.seg, -0.7 + i * 0.13, 0.042, -0.07 + r * 0.14, 0, 0, 0, face);   // text rows
  add(new THREE.CylinderGeometry(0.15, 0.16, 0.12, 40), M.knob, 0.55, 0.06, 0, 0, 0, 0, face);
  for (let i = 0; i < 3; i++) add(rbox(0.12, 0.05, 0.1, 0.03), M.knob, 0.22 + (i - 1) * 0.0, 0.03, -0.14 + i * 0.14, 0, 0, 0, face);
  for (let i = 0; i < 8; i++) add(rbox(0.06, 0.02, 0.9, 0.02), M.vent, -0.7 + i * 0.2, 0.91, -0.2, 0, 0, 0, C);   // top vents
  // output jacks and the balance port on the right side
  for (const [z, m] of [[-0.25, M.jackR], [0.05, M.jackB]]) add(new THREE.CylinderGeometry(0.09, 0.09, 0.1, 24), m, 1.03, 0.4, z, 0, 0, Math.PI / 2, C);
  add(rbox(0.06, 0.12, 0.42, 0.02), M.vent, 1.0, 0.4, 0.45, 0, 0, 0, C);
  C.updateMatrixWorld();
  const cw = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(C.matrixWorld);

  // ---------- 2. LiPo on charge, centre ----------
  const L = new THREE.Group(); L.position.set(0.5, 0, 0.6); L.rotation.y = Math.PI / 2 - 0.35; scene.add(L);
  const W = 1.3, H = 0.85, D = 2.2;
  add(rbox(W, H, D, 0.14), M.wrap, 0, H / 2, 0, 0, 0, 0, L);
  add(rbox(W + 0.01, H * 0.6, D * 0.6, 0.05), M.label, 0, H / 2, 0.1, 0, 0, 0, L);
  L.updateMatrixWorld();
  const lw = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(L.matrixWorld);
  // main leads to a plug, then banana leads to the charger
  const plugP = lw(-0.2, 0.15, -D / 2 - 0.8);
  [[-0.2, M.leadR], [0.2, M.leadB]].forEach(([x, m]) => tube([lw(x, H * 0.55, -D / 2 - 0.02), lw(x, H * 0.5, -D / 2 - 0.4), plugP.clone().add(new THREE.Vector3(x * 0.5, 0, 0))], 0.07, m));
  add(rbox(0.5, 0.26, 0.42, 0.06), M.plug, plugP.x, plugP.y, plugP.z, 0, 0.3, 0);
  [[-0.25, M.leadR], [0.05, M.leadB]].forEach(([z, m], i) => tube([plugP.clone().add(new THREE.Vector3(-0.2, 0, -0.1 + i * 0.2)), new THREE.Vector3(-0.6, 0.1, -1.1 + i * 0.25), cw(1.25, 0.4, z)], 0.045, m));
  // balance lead to the charger, with the cell checker clipped on a second balance plug
  const bw = [M.wireA, M.wireB, M.wireC, M.wireD, M.wireE];
  for (let i = 0; i < 5; i++) {
    const s = lw(0.4 + i * 0.035, H * 0.55, -D / 2 - 0.02);
    tube([s, lw(0.6 + i * 0.035, H * 0.35, -D / 2 - 0.35), new THREE.Vector3(-0.3 + i * 0.03, 0.08, -0.25), cw(1.12, 0.4, 0.45 - 0.08 + i * 0.04)], 0.02, bw[i]);
  }
  // cell checker lying on top of the pack
  const K = new THREE.Group(); K.position.set(0.5, H + 0.08, 0.6); K.rotation.y = -0.35; scene.add(K);
  add(rbox(0.75, 0.16, 0.45, 0.05), M.checker, 0, 0, 0, 0, 0, 0, K);
  add(rbox(0.5, 0.02, 0.24, 0.02), M.screen, -0.05, 0.085, 0, 0, 0, 0, K);
    const sg = { a: [0, -0.06, 0.07, 0.016], b: [0.04, -0.03, 0.016, 0.05], c: [0.04, 0.03, 0.016, 0.05], d: [0, 0.06, 0.07, 0.016],
    e: [-0.04, 0.03, 0.016, 0.05], f: [-0.04, -0.03, 0.016, 0.05], g: [0, 0, 0.07, 0.016] };
  ["bcfg", "abdeg", "abcdef"].forEach((on, d) => { for (const k of on) { const [dx, dz, w, h] = sg[k];
    add(new THREE.BoxGeometry(w, 0.005, h), M.seg, -0.2 + d * 0.12 + dx, 0.098, dz, 0, 0, 0, K); } });
  add(new THREE.BoxGeometry(0.018, 0.005, 0.018), M.seg, -0.14, 0.098, 0.06, 0, 0, 0, K);   // "4.20"
  add(rbox(0.12, 0.08, 0.2, 0.02), M.bal, 0.36, 0.0, 0, 0, 0, 0, K);
  add(new THREE.CylinderGeometry(0.025, 0.025, 0.02, 12), M.led, 0.24, 0.085, -0.15, 0, 0, 0, K);

  // ---------- 3. LiPo bag, right, zip half open ----------
  const B = new THREE.Group(); B.position.set(2.7, 0, -0.1); B.rotation.y = -0.45; scene.add(B);
  add(rbox(1.6, 0.9, 1.1, 0.22), M.bag, 0, 0.45, 0, 0, 0, 0, B);
  add(rbox(1.5, 0.08, 1.0, 0.04), M.bagDark, 0, 0.88, 0, 0, 0, 0, B);                                    // open top: dark inside
  for (let i = 0; i < 22; i++) add(new THREE.BoxGeometry(0.045, 0.035, 0.03), M.zip, -0.66 + i * 0.063, 0.9, 0.53, 0, 0, 0, B);   // zip teeth along the front rim
  for (let i = 0; i < 22; i++) add(new THREE.BoxGeometry(0.045, 0.035, 0.03), M.zip, -0.66 + i * 0.063, 0.9, -0.53, 0, 0, 0, B);
  add(rbox(0.05, 0.03, 0.16, 0.01), M.puller, 0.72, 0.9, 0.6, 0.2, 0, 0, B);
  for (let i = 0; i < 3; i++) add(rbox(1.36, 0.015, 0.02, 0.005), M.bagDark, 0, 0.22 + i * 0.2, 0.555, 0, 0, 0, B);   // stitched seams
  // a second pack inside the bag, its top visible
  add(rbox(1.0, 0.5, 0.6, 0.1), M.wrap, -0.05, 0.75, 0.0, 0, 0, 0, B);

  // light: a warm key from the upper left, a cool rim from behind, a soft fill, and a room reflection map
  scene.add(new THREE.HemisphereLight(0xbfc8d6, 0x000000, 0.15));
  const key = new THREE.DirectionalLight(0xfff2e0, 3.4); key.position.set(-5, 8, 6); key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096); key.shadow.camera.left = -7; key.shadow.camera.right = 7; key.shadow.camera.top = 6; key.shadow.camera.bottom = -5;
  key.shadow.bias = -0.0003; key.shadow.normalBias = 0.01; key.shadow.radius = 3;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.45); fill.position.set(2, 1, 8); scene.add(fill);
  const rimL = new THREE.DirectionalLight(0x9fc4ff, 2.0); rimL.position.set(4, 4, -6); scene.add(rimL);
  return { scene, camera, exposure: 1.0, env: 0.5 };
}

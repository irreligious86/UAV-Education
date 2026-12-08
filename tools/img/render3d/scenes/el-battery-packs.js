// el-battery-packs: two of the chemistries the lesson compares — a shrink-wrapped LiPo pack with silicone leads, an
// XT60-style plug and a balance lead with its plug, and a Li-Ion pack of cylindrical cells (4S2P) joined by nickel
// strips, with balance taps and its own main plug. Generic: no brand, no label text.
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export function build(THREE, aspect) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(29, aspect, 0.1, 100);
  camera.position.set(0.0, 6.2, 8.8); camera.lookAt(0.0, 0.5, 0.3);

  const std = (c, rough = 0.45, metal = 0.0) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
  const M = {
    wrap: new THREE.MeshPhysicalMaterial({ color: 0x6f7680, roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.15 }),
    wrapEdge: new THREE.MeshPhysicalMaterial({ color: 0x8a919a, roughness: 0.3, clearcoat: 0.9 }),
    label: new THREE.MeshPhysicalMaterial({ color: 0xa9afb7, roughness: 0.4, clearcoat: 0.6 }),
    leadR: std(0x9a9ea5, 0.62), leadB: std(0x3a3d42, 0.62), plug: std(0xb8a77e, 0.5), plugDark: std(0x2c2f34, 0.5),
    gold: std(0xe0b866, 0.25, 0.95), nickel: std(0xd6d9de, 0.28, 0.9), cellWrap: new THREE.MeshPhysicalMaterial({ color: 0x7b828b, roughness: 0.35, clearcoat: 0.7 }),
    cap: std(0xc8ccd2, 0.25, 0.9), ring: std(0xe8eaed, 0.6), fish: std(0x8f8676, 0.75), bal: std(0xe6e6e6, 0.5),
    wireA: std(0xb9bcc2, 0.45), wireB: std(0x6c7077, 0.45), wireC: std(0x8e9299, 0.45), wireD: std(0x35383d, 0.45), wireE: std(0xa0a4aa, 0.45),
  };
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = scene) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  const rbox = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 4, r);
  const tube = (pts, r, mat, parent = scene) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, r, 14), mat, 0, 0, 0, 0, 0, 0, parent);
  // no visible ground: the mask is built from brightness, so anything but the objects must render black

  // ---------- 1. LiPo pack, left ----------
  const L = new THREE.Group(); L.position.set(-2.0, 0, 0.1); L.rotation.y = 0.35; scene.add(L);
  const W = 1.45, H = 1.0, D = 2.6;
  add(rbox(W, H, D, 0.16), M.wrap, 0, H / 2, 0, 0, 0, 0, L);
  add(rbox(W + 0.01, H * 0.62, D * 0.62, 0.05), M.label, 0, H / 2, 0.15, 0, 0, 0, L);           // sticker band
  for (let i = 0; i < 3; i++) add(rbox(W + 0.02, 0.012, D * 0.5, 0.004), M.wrapEdge, 0, H / 2 + 0.12 - i * 0.12, 0.15, 0, 0, 0, L);   // printed rules
  add(rbox(W * 0.9, 0.06, 0.18, 0.03), M.wrapEdge, 0, H * 0.55, -D / 2 - 0.02, 0, 0, 0, L);    // tab-end fold
  // main leads: two thick silicone wires to an XT60-style plug
  L.updateMatrixWorld();
  const o = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(L.matrixWorld);
  const plugAt = new THREE.Vector3(-0.3, 0.2, -2.4);
  [[-0.25, M.leadR], [0.25, M.leadB]].forEach(([x, m], i) => {
    const s = o(x, H * 0.55, -D / 2 - 0.05);
    tube([s, s.clone().add(new THREE.Vector3(0, 0.05, -0.4)), new THREE.Vector3(-1.6 + i * 0.12, 0.15, -1.9), plugAt.clone().add(new THREE.Vector3(0.0, 0, i * 0.18))], 0.075, m);
  });
  const P = new THREE.Group(); P.position.copy(plugAt).add(new THREE.Vector3(-0.2, 0, 0.09)); P.rotation.y = Math.PI / 2 + 0.2; scene.add(P);
  add(rbox(0.5, 0.26, 0.42, 0.06), M.plug, 0, 0, 0, 0, 0, 0, P);
  add(rbox(0.36, 0.2, 0.06, 0.04), M.plug, 0, 0, -0.24, 0, 0, 0, P);
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 16), M.gold, s * 0.1, 0, -0.27, Math.PI / 2, 0, 0, P);
  // balance lead: five thin wires to a white plug lying beside the pack
  const bw = [M.wireA, M.wireB, M.wireC, M.wireD, M.wireE];
  const balAt = new THREE.Vector3(-3.4, 0.06, 1.3);
  for (let i = 0; i < 5; i++) {
    const s = o(0.45, H * 0.55, -D / 2 + 0.02 - i * 0.0).add(new THREE.Vector3(i * 0.035, 0, 0));
    tube([s, o(0.75, H * 0.4, -D / 2 - 0.25).add(new THREE.Vector3(i * 0.035, 0, 0)), new THREE.Vector3(-3.1 + i * 0.03, 0.1, -0.5),
      new THREE.Vector3(-3.6 + i * 0.035, 0.05, 0.6), balAt.clone().add(new THREE.Vector3(i * 0.06 - 0.12, 0, -0.15))], 0.022, bw[i]);
  }
  add(rbox(0.42, 0.14, 0.2, 0.02), M.bal, balAt.x, balAt.y + 0.02, balAt.z + 0.02);

  // ---------- 2. Li-Ion 4S2P pack of cylindrical cells, right ----------
  const C = new THREE.Group(); C.position.set(1.7, 0, 0.0); C.rotation.y = -0.4; scene.add(C);
  const r = 0.35, len = 2.1;
  const cells = [];
  for (let row = 0; row < 2; row++) for (let col = 0; col < 4; col++) cells.push([(col - 1.5) * (2 * r + 0.02), r + row * (2 * r * 0.98)]);
  for (const [x, y] of cells) {
    add(new THREE.CylinderGeometry(r, r, len, 48), M.cellWrap, x, y, 0, Math.PI / 2, 0, 0, C);
    add(new THREE.TorusGeometry(r - 0.04, 0.035, 10, 40), M.ring, x, y, len / 2, 0, 0, 0, C);       // insulator ring
    add(new THREE.CylinderGeometry(r - 0.06, r - 0.06, 0.02, 40), M.cap, x, y, len / 2 + 0.005, Math.PI / 2, 0, 0, C);
    add(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 24), M.cap, x, y, len / 2 + 0.03, Math.PI / 2, 0, 0, C);   // positive button
  }
  // nickel strips across each parallel pair and in series along the end, with spot-weld dimples
  for (let col = 0; col < 4; col++) {
    const x = (col - 1.5) * (2 * r + 0.02);
    add(rbox(0.28, 2 * r * 0.98 + 0.3, 0.025, 0.01), M.nickel, x, r + r * 0.98, len / 2 + 0.06, 0, 0, 0, C);
    for (let k = 0; k < 2; k++) for (let d = 0; d < 4; d++) {
      add(new THREE.SphereGeometry(0.018, 8, 6), M.ring, x - 0.06 + (d % 2) * 0.12, r + k * 2 * r * 0.98 - 0.05 + Math.floor(d / 2) * 0.1, len / 2 + 0.075, 0, 0, 0, C);
    }
  }
  for (const [c0, y] of [[0, r * 0.4], [2, r * 0.4]]) {
    add(rbox(2 * r + 0.3, 0.12, 0.025, 0.01), M.nickel, (c0 - 1) * (2 * r + 0.02), y, len / 2 + 0.085, 0, 0, 0, C);
  }
  // balance taps from the strips to a plug, and main leads
  C.updateMatrixWorld();
  const ce = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(C.matrixWorld);
  const cbAt = new THREE.Vector3(3.6, 0.06, 1.7);
  for (let i = 0; i < 5; i++) {
    const x = (Math.min(i, 3) - 1.5) * (2 * r + 0.02) + (i === 4 ? 0.2 : 0);
    const s = ce(x, 2 * r + 0.55, len / 2 + 0.08);
    tube([s, s.clone().add(new THREE.Vector3(0.1, 0.2, 0.3)), new THREE.Vector3(3.3 + i * 0.03, 0.3, 1.2), cbAt.clone().add(new THREE.Vector3(i * 0.06 - 0.12, 0, -0.15))], 0.02, bw[i]);
  }
  add(rbox(0.42, 0.14, 0.2, 0.02), M.bal, cbAt.x, cbAt.y + 0.02, cbAt.z + 0.02);
  [[-1.5, M.leadR], [1.5, M.leadB]].forEach(([c, m], i) => {
    const s = ce(c * (2 * r + 0.02), r * 0.4, len / 2 + 0.1);
    tube([s, s.clone().add(new THREE.Vector3(0, -0.1, 0.35)), new THREE.Vector3(1.2 + i * 0.5, 0.08, 1.75), new THREE.Vector3(1.05 + i * 0.18, 0.12, 2.2)], 0.07, m);
  });
  const P2 = new THREE.Group(); P2.position.set(1.14, 0.12, 2.42); P2.rotation.y = -0.15; scene.add(P2);
  add(rbox(0.5, 0.26, 0.42, 0.06), M.plug, 0, 0, 0, 0, 0, 0, P2);
  add(rbox(0.36, 0.2, 0.06, 0.04), M.plug, 0, 0, 0.24, 0, 0, 0, P2);
  for (const sx of [-1, 1]) add(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 16), M.gold, sx * 0.1, 0, 0.27, Math.PI / 2, 0, 0, P2);

  // light: a warm key from the upper left, a cool rim from behind, a soft fill, and a room reflection map for metal
  scene.add(new THREE.HemisphereLight(0xbfc8d6, 0x000000, 0.15));
  const key = new THREE.DirectionalLight(0xfff2e0, 3.4); key.position.set(-5, 8, 6); key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096); key.shadow.camera.left = -6; key.shadow.camera.right = 6; key.shadow.camera.top = 6; key.shadow.camera.bottom = -5;
  key.shadow.bias = -0.0003; key.shadow.normalBias = 0.01; key.shadow.radius = 3;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.45); fill.position.set(2, 1, 8); scene.add(fill);
  const rimL = new THREE.DirectionalLight(0x9fc4ff, 2.0); rimL.position.set(4, 4, -6); scene.add(rimL);
  return { scene, camera, exposure: 1.0, env: 0.5 };
}

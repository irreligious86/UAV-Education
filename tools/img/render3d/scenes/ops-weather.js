// ops-weather: reading the weather before a flight — a windsock on a short mast, filled and drooping slightly in a
// moderate wind, and a handheld vane anemometer with its impeller ring and display, plus a phone-sized card standing in
// for the forecast. Generic: no brand, no text.
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export function build(THREE, aspect) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(26, aspect, 0.1, 100);
  camera.position.set(0.0, 3.2, 9.6); camera.lookAt(0.0, 1.5, 0.0);

  const std = (c, rough = 0.45, metal = 0.0) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
  const M = {
    pole: std(0xc9ced6, 0.3, 0.85), ring: std(0x9aa1ab, 0.35, 0.8),
    sockA: new THREE.MeshStandardMaterial({ color: 0xd8dce2, roughness: 0.85, side: THREE.DoubleSide }),
    sockB: new THREE.MeshStandardMaterial({ color: 0x7d848d, roughness: 0.85, side: THREE.DoubleSide }),
    body: new THREE.MeshPhysicalMaterial({ color: 0x8e959e, roughness: 0.45, clearcoat: 0.35 }), dark: std(0x3a3d43, 0.55),
    blade: std(0xb6bcc4, 0.4, 0.2), lcd: new THREE.MeshPhysicalMaterial({ color: 0x9aa39c, roughness: 0.2, clearcoat: 1 }), seg: std(0x1b1d20, 0.4),
    phone: new THREE.MeshPhysicalMaterial({ color: 0x2c2f34, roughness: 0.3, clearcoat: 0.8 }), screen: new THREE.MeshPhysicalMaterial({ color: 0x5d636b, roughness: 0.1, clearcoat: 1 }),
    bar: std(0xa9afb7, 0.5),
  };
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = scene) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  const rbox = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 3, r);
  // no visible ground: the mask is built from brightness, so anything but the objects must render black

  // ---------- 1. windsock on a mast, left ----------
  add(new THREE.CylinderGeometry(0.05, 0.06, 3.4, 20), M.pole, -2.2, 1.7, -0.5);
  add(new THREE.CylinderGeometry(0.4, 0.5, 0.08, 32), M.ring, -2.2, 0.04, -0.5);
  const S = new THREE.Group(); S.position.set(-2.2, 3.25, -0.5); S.rotation.set(0, 1.25, -0.12); scene.add(S);
  add(new THREE.TorusGeometry(0.32, 0.025, 10, 40), M.ring, 0.05, 0, 0, 0, Math.PI / 2, 0, S);
  // the sock: five alternating bands of a tapering, slightly drooping tube along +x
  const L = 2.6, bands = 5;
  for (let b = 0; b < bands; b++) {
    const x0 = 0.05 + (b * L) / bands, x1 = 0.05 + ((b + 1) * L) / bands;
    const r0 = 0.32 - 0.16 * (b / bands), r1 = 0.32 - 0.16 * ((b + 1) / bands);
    const g = new THREE.CylinderGeometry(r1, r0, x1 - x0, 40, 4, true); g.rotateZ(-Math.PI / 2);
    const m = add(g, b % 2 ? M.sockB : M.sockA, (x0 + x1) / 2, -0.06 * b * b * 0.35, 0, 0, 0, -0.04 * b, S);
    void m;
  }

  // ---------- 2. vane anemometer, centre ----------
  const A = new THREE.Group(); A.position.set(0.7, 1.4, 0.6); A.rotation.set(0.15, -0.4, -0.1); scene.add(A);
  add(rbox(0.7, 1.7, 0.36, 0.14), M.body, 0, -0.55, 0, 0, 0, 0, A);                                // handle body
  add(rbox(0.5, 0.36, 0.04, 0.04), M.lcd, 0, -0.15, 0.19, 0, 0, 0, A);                             // display
  const segs = { a: [0, 0.1, 0.11, 0.022], b: [0.06, 0.05, 0.022, 0.08], c: [0.06, -0.05, 0.022, 0.08], d: [0, -0.1, 0.11, 0.022], e: [-0.06, -0.05, 0.022, 0.08], f: [-0.06, 0.05, 0.022, 0.08], g: [0, 0, 0.11, 0.022] };
  ["abdeg", "abcdfg"].forEach((on, d) => { for (const k of on) { const [dx, dy, w, h] = segs[k]; add(new THREE.BoxGeometry(w, h, 0.006), M.seg, -0.08 + d * 0.17 + dx, -0.15 + dy, 0.213, 0, 0, 0, A); } });   // "2.5" reading
  add(new THREE.BoxGeometry(0.025, 0.025, 0.006), M.seg, 0.005, -0.25, 0.213, 0, 0, 0, A);
  for (let i = 0; i < 3; i++) add(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 16), M.dark, -0.18 + i * 0.18, -0.6, 0.19, Math.PI / 2, 0, 0, A);   // buttons
  // impeller head: a ring with a hub and blades on top
  const H = new THREE.Group(); H.position.set(0, 0.75, 0); A.add(H);
  add(new THREE.TorusGeometry(0.55, 0.07, 14, 48), M.body, 0, 0, 0, 0, 0, 0, H);
  add(new THREE.CylinderGeometry(0.1, 0.1, 0.2, 24), M.dark, 0, 0, 0, Math.PI / 2, 0, 0, H);
  for (let i = 0; i < 8; i++) {
    const p = new THREE.Group(); p.rotation.z = (i * Math.PI) / 4; H.add(p);
    add(rbox(0.12, 0.42, 0.015, 0.01), M.blade, 0, 0.28, 0, 0, 0.5, 0, p);
  }
  add(rbox(0.2, 0.35, 0.2, 0.05), M.body, 0, -0.42, 0, 0, 0, 0, H);                                 // neck

  // ---------- 3. phone with a forecast, right, leaning ----------
  const P = new THREE.Group(); P.position.set(2.5, 1.0, 0.2); P.rotation.set(-0.25, -0.45, 0.05); scene.add(P);
  add(rbox(1.0, 2.0, 0.09, 0.12), M.phone, 0, 0, 0, 0, 0, 0, P);
  add(rbox(0.9, 1.85, 0.02, 0.08), M.screen, 0, 0, 0.05, 0, 0, 0, P);
  for (let i = 0; i < 6; i++) add(rbox(0.1, 0.15 + ((i * 37) % 5) * 0.12, 0.01, 0.02), M.bar, -0.3 + i * 0.12, -0.55 + (0.15 + ((i * 37) % 5) * 0.12) / 2, 0.065, 0, 0, 0, P);   // a wind bar chart
  for (let i = 0; i < 3; i++) add(rbox(0.7, 0.06, 0.01, 0.02), M.bar, 0, 0.6 - i * 0.16, 0.065, 0, 0, 0, P);   // text rows

  // light: a warm key from the upper left, a cool rim from behind, a soft fill, and a room reflection map
  scene.add(new THREE.HemisphereLight(0xbfc8d6, 0x000000, 0.2));
  const key = new THREE.DirectionalLight(0xfff2e0, 3.4); key.position.set(-5, 8, 6); key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096); key.shadow.camera.left = -6; key.shadow.camera.right = 6; key.shadow.camera.top = 6; key.shadow.camera.bottom = -5;
  key.shadow.bias = -0.0003; key.shadow.normalBias = 0.01; key.shadow.radius = 3;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.5); fill.position.set(2, 1, 8); scene.add(fill);
  const rimL = new THREE.DirectionalLight(0x9fc4ff, 2.2); rimL.position.set(4, 4, -6); scene.add(rimL);
  return { scene, camera, exposure: 1.05, env: 0.55 };
}

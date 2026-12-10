// f-mechanics: weighing the forces before computing them — a quad sits on a centre-of-mass balancer (a heavy round base,
// a rod and a cone point under the frame centre), and beside it a small digital scale with a motor-and-prop on it, the
// two numbers the lesson's equations start from: mass and thrust. Generic: no brand, no text on the display.
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export function build(THREE, aspect) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(24, aspect, 0.1, 100);
  camera.position.set(0.0, 4.6, 9.4); camera.lookAt(0.0, 1.2, 0.0);

  const std = (c, rough = 0.45, metal = 0.0) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
  const M = {
    carbon: new THREE.MeshPhysicalMaterial({ color: 0x3c4148, roughness: 0.38, clearcoat: 0.9, clearcoatRoughness: 0.12 }),
    steel: std(0xcfd4db, 0.22, 0.95), base: std(0x5d636b, 0.35, 0.8), motor: std(0xc9ced6, 0.28, 0.9), bell: std(0x9aa1ab, 0.32, 0.85),
    prop: new THREE.MeshPhysicalMaterial({ color: 0xa9afb7, roughness: 0.35, clearcoat: 0.5 }),
    battery: new THREE.MeshPhysicalMaterial({ color: 0x7d848d, roughness: 0.32, clearcoat: 0.9 }), strap: std(0x4a4e55, 0.9),
    scale: new THREE.MeshPhysicalMaterial({ color: 0x8e959e, roughness: 0.4, clearcoat: 0.4 }), pan: std(0xd8dce2, 0.25, 0.9),
    lcd: new THREE.MeshPhysicalMaterial({ color: 0x9aa39c, roughness: 0.2, clearcoat: 1 }), seg: std(0x1b1d20, 0.4), btn: std(0x5d6168, 0.45), cam: std(0x2c2f34, 0.5),
  };
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = scene) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  const rbox = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 3, r);
  const propBlades = (parent, x, y, z, rot, len = 0.95) => {
    for (let b = 0; b < 3; b++) {
      const s = new THREE.Shape(); s.moveTo(0.06, -0.06); s.quadraticCurveTo(len * 0.5, -0.17, len, -0.07); s.quadraticCurveTo(len + 0.08, 0, len, 0.07); s.quadraticCurveTo(len * 0.5, 0.14, 0.06, 0.06);
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 }); g.rotateX(-Math.PI / 2);
      add(g, M.prop, x, y, z, 0.12, rot + (b * 2 * Math.PI) / 3, 0, parent);
    }
  };
  // no visible ground: the mask is built from brightness, so anything but the objects must render black

  // ---------- 1. CG balancer with a quad on the cone point ----------
  add(new THREE.CylinderGeometry(0.9, 1.0, 0.25, 64), M.base, -1.3, 0.125, 0);
  add(new THREE.CylinderGeometry(0.06, 0.06, 1.1, 20), M.steel, -1.3, 0.8, 0);
  add(new THREE.ConeGeometry(0.16, 0.3, 32), M.steel, -1.3, 1.5, 0);
  const Q = new THREE.Group(); Q.position.set(-1.3, 1.68, 0); Q.rotation.set(0.0, -0.5, 0.02); scene.add(Q);
  for (let i = 0; i < 2; i++) add(rbox(3.6, 0.08, 0.28, 0.04), M.carbon, 0, 0, 0, 0, Math.PI / 4 + (i * Math.PI) / 2, 0, Q);
  add(rbox(0.9, 0.06, 1.4, 0.08), M.carbon, 0, -0.06, 0, 0, 0, 0, Q);
  add(rbox(0.9, 0.06, 1.3, 0.08), M.carbon, 0, 0.46, 0, 0, 0, 0, Q);
  for (const [x, z] of [[-0.35, -0.55], [0.35, -0.55], [-0.35, 0.55], [0.35, 0.55]]) add(new THREE.CylinderGeometry(0.045, 0.045, 0.5, 6), M.steel, x, 0.2, z, 0, 0, 0, Q);
  const r = 1.27;
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    add(new THREE.CylinderGeometry(0.18, 0.18, 0.09, 28), M.motor, sx * r, 0.08, sz * r, 0, 0, 0, Q);
    add(new THREE.CylinderGeometry(0.19, 0.18, 0.2, 28), M.bell, sx * r, 0.22, sz * r, 0, 0, 0, Q);
  }
  add(rbox(0.75, 0.48, 1.35, 0.09), M.battery, 0, 0.74, 0.05, 0, 0, 0, Q);
  for (const z of [-0.35, 0.4]) add(rbox(0.8, 0.52, 0.1, 0.03), M.strap, 0, 0.73, z, 0, 0, 0, Q);
  add(rbox(0.36, 0.36, 0.34, 0.05), M.cam, 0, 0.2, -0.75, -0.3, 0, 0, Q);

  // ---------- 2. kitchen-style scale with a motor and prop on the pan ----------
  const S = new THREE.Group(); S.position.set(2.4, 0, 0.6); S.rotation.y = -0.35; scene.add(S);
  add(rbox(2.0, 0.3, 2.0, 0.12), M.scale, 0, 0.15, 0, 0, 0, 0, S);
  add(rbox(1.7, 0.06, 1.5, 0.08), M.pan, 0, 0.33, -0.12, 0, 0, 0, S);
  add(rbox(1.0, 0.04, 0.3, 0.04), M.lcd, -0.2, 0.31, 0.82, -0.3, 0, 0, S);
  const segs = { a: [0, -0.07, 0.08, 0.018], b: [0.045, -0.035, 0.018, 0.055], c: [0.045, 0.035, 0.018, 0.055], d: [0, 0.07, 0.08, 0.018], e: [-0.045, 0.035, 0.018, 0.055], f: [-0.045, -0.035, 0.018, 0.055], g: [0, 0, 0.08, 0.018] };
  const lcdG = new THREE.Group(); lcdG.position.set(-0.2, 0.335, 0.82); lcdG.rotation.x = -0.3; S.add(lcdG);   // digits lie in the display plane
  ["abdeg", "abcdef", "abcdg"].forEach((on, d) => { for (const k of on) { const [dx, dz, w, h] = segs[k]; add(new THREE.BoxGeometry(w, 0.006, h), M.seg, -0.13 + d * 0.13 + dx, 0.0, dz, 0, 0, 0, lcdG); } });
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 16), M.btn, 0.45 + s * 0.17, 0.31, 0.85, 0, 0, 0, S);
  // motor and prop on a small mount on the pan
  add(rbox(0.6, 0.08, 0.6, 0.04), M.carbon, 0, 0.4, -0.15, 0, 0, 0, S);
  add(new THREE.CylinderGeometry(0.26, 0.26, 0.12, 32), M.motor, 0, 0.5, -0.15, 0, 0, 0, S);
  add(new THREE.CylinderGeometry(0.28, 0.27, 0.3, 32), M.bell, 0, 0.7, -0.15, 0, 0, 0, S);
  add(new THREE.CylinderGeometry(0.07, 0.07, 0.2, 16), M.steel, 0, 0.92, -0.15, 0, 0, 0, S);
  propBlades(S, 0, 0.92, -0.15, 0.3, 1.0);

  // light: a warm key from the upper left, a cool rim from behind, a soft fill, and a room reflection map
  scene.add(new THREE.HemisphereLight(0xbfc8d6, 0x000000, 0.2));
  const key = new THREE.DirectionalLight(0xfff2e0, 3.4); key.position.set(-5, 8, 6); key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096); key.shadow.camera.left = -6; key.shadow.camera.right = 6; key.shadow.camera.top = 6; key.shadow.camera.bottom = -5;
  key.shadow.bias = -0.0003; key.shadow.normalBias = 0.01; key.shadow.radius = 3;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.5); fill.position.set(2, 1, 8); scene.add(fill);
  const rimL = new THREE.DirectionalLight(0x9fc4ff, 2.2); rimL.position.set(4, 4, -6); scene.add(rimL);
  return { scene, camera, exposure: 1.05, env: 0.6 };
}

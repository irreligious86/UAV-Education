// f-components-choice: a flat-lay of the parts a build is chosen from, laid out in rows the way the lesson compares them
// — four motors, a stack of props in two sizes, an AIO/stack board, a small VTX with its antenna, a receiver and a
// LiPo. Generic: no brand, no markings.
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export function build(THREE, aspect) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(24, aspect, 0.1, 100);
  camera.position.set(0.0, 7.4, 6.6); camera.lookAt(0.0, 0.2, 0.2);

  const std = (c, rough = 0.45, metal = 0.0) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
  const M = {
    motor: std(0xc9ced6, 0.28, 0.9), bell: std(0x9aa1ab, 0.32, 0.85), wire: std(0x3a3d42, 0.6), copper: std(0xc98f62, 0.3, 0.9),
    prop: new THREE.MeshPhysicalMaterial({ color: 0xa9afb7, roughness: 0.35, clearcoat: 0.5 }), propDark: new THREE.MeshPhysicalMaterial({ color: 0x6c7077, roughness: 0.35, clearcoat: 0.5 }),
    pcb: new THREE.MeshPhysicalMaterial({ color: 0x55606c, roughness: 0.55, clearcoat: 0.8 }), chip: std(0x2c2f34, 0.35), gold: std(0xe0b866, 0.25, 0.95), tin: std(0xd8dade, 0.22, 0.95),
    alu: std(0xc9ced6, 0.3, 0.85), rubber: std(0x45484e, 0.72), battery: new THREE.MeshPhysicalMaterial({ color: 0x7d848d, roughness: 0.32, clearcoat: 0.9 }),
    label: new THREE.MeshPhysicalMaterial({ color: 0xa9afb7, roughness: 0.4, clearcoat: 0.6 }), whip: std(0xdfe2e6, 0.25, 0.8),
  };
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = scene) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  const rbox = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 3, r);
  // no visible ground: the mask is built from brightness, so anything but the objects must render black

  // ---------- motors, back row ----------
  for (let i = 0; i < 4; i++) {
    const x = -3.0 + i * 0.95, z = -1.0;
    add(new THREE.CylinderGeometry(0.34, 0.34, 0.14, 36), M.motor, x, 0.07, z);
    add(new THREE.CylinderGeometry(0.36, 0.35, 0.4, 36), M.bell, x, 0.34, z);
    for (let k = 0; k < 7; k++) add(new THREE.BoxGeometry(0.03, 0.26, 0.08), M.motor, x + Math.cos(k * 0.9) * 0.36, 0.34, z + Math.sin(k * 0.9) * 0.36, 0, -k * 0.9, 0);
    add(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 16), M.motor, x, 0.66, z);
    for (let w = 0; w < 3; w++) add(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 8), M.wire, x - 0.08 + w * 0.08, 0.05, z + 0.55, Math.PI / 2, 0, 0);   // leads
  }
  // ---------- props, two stacks: 5" light and 5" dark ----------
  const prop = (x, y, z, rot, mat, len) => {
    add(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 24), mat, x, y, z);
    for (let b = 0; b < 3; b++) {
      const s = new THREE.Shape(); s.moveTo(0.08, -0.06); s.quadraticCurveTo(len * 0.5, -0.18, len, -0.07); s.quadraticCurveTo(len + 0.07, 0, len, 0.07); s.quadraticCurveTo(len * 0.5, 0.14, 0.08, 0.06);
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 }); g.rotateX(-Math.PI / 2);
      add(g, mat, x, y, z, 0.05, rot + (b * 2 * Math.PI) / 3, 0);
    }
  };
  for (let i = 0; i < 3; i++) prop(1.2, 0.05 + i * 0.07, -0.9, 0.2 + i * 0.25, M.prop, 0.95);
  for (let i = 0; i < 2; i++) prop(2.9, 0.05 + i * 0.07, -0.7, 0.6 + i * 0.3, M.propDark, 0.8);

  // ---------- stack board, front left ----------
  const B = new THREE.Group(); B.position.set(-2.4, 0.04, 0.9); B.rotation.y = 0.15; scene.add(B);
  add(rbox(1.25, 0.07, 1.25, 0.08), M.pcb, 0, 0, 0, 0, 0, 0, B);
  add(rbox(0.38, 0.07, 0.38, 0.01), M.chip, 0.15, 0.07, -0.1, 0, 0, 0, B);
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; add(rbox(0.16, 0.05, 0.16, 0.01), M.chip, Math.sin(a) * 0.42, 0.06, Math.cos(a) * 0.42, 0, -a, 0, B); }
  for (const [x, z] of [[-0.48, -0.48], [0.48, -0.48], [-0.48, 0.48], [0.48, 0.48]]) add(new THREE.TorusGeometry(0.06, 0.02, 8, 20), M.tin, x, 0.04, z, Math.PI / 2, 0, 0, B);
  for (let i = 0; i < 6; i++) add(rbox(0.08, 0.01, 0.08, 0.01), M.gold, -0.5 + i * 0.2, 0.04, 0.56, 0, 0, 0, B);

  // ---------- VTX with antenna, front centre ----------
  const V = new THREE.Group(); V.position.set(-0.6, 0.04, 1.1); V.rotation.y = -0.2; scene.add(V);
  add(rbox(0.85, 0.06, 0.85, 0.06), M.pcb, 0, 0, 0, 0, 0, 0, V);
  add(rbox(0.6, 0.18, 0.6, 0.03), M.alu, 0, 0.12, 0, 0, 0, 0, V);
  add(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 16), M.gold, 0.4, 0.08, 0.3, 0, 0, 0, V);
  const ap = [new THREE.Vector3(0.4, 0.12, 0.3), new THREE.Vector3(0.8, 0.06, 0.5), new THREE.Vector3(1.2, 0.05, 0.3)];
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ap), 40, 0.025, 8), M.rubber, 0, 0, 0, 0, 0, 0, V);
  add(new THREE.CylinderGeometry(0.11, 0.09, 0.5, 20), M.rubber, 1.35, 0.1, 0.25, 0, 0, Math.PI / 2 - 0.2, V);

  // ---------- receiver, small ----------
  const R = new THREE.Group(); R.position.set(0.8, 0.03, 1.0); R.rotation.y = 0.3; scene.add(R);
  add(rbox(0.42, 0.05, 0.3, 0.02), M.pcb, 0, 0, 0, 0, 0, 0, R);
  add(rbox(0.22, 0.06, 0.18, 0.01), M.alu, -0.04, 0.05, 0, 0, 0, 0, R);
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 6), M.whip, 0.35 + s * 0.0, 0.03, s * 0.2, Math.PI / 2, 0, s * 0.6, R);

  // ---------- LiPo, front right ----------
  const L = new THREE.Group(); L.position.set(2.6, 0, 1.0); L.rotation.y = -0.35; scene.add(L);
  add(rbox(1.5, 0.55, 0.85, 0.1), M.battery, 0, 0.275, 0, 0, 0, 0, L);
  add(rbox(0.9, 0.56, 0.86, 0.05), M.label, 0.1, 0.275, 0, 0, 0, 0, L);
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 12), s < 0 ? M.label : M.wire, -1.0, 0.25, s * 0.12, 0, 0, Math.PI / 2, L);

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

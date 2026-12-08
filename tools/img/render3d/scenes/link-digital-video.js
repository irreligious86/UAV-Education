// link-digital-video: a generic digital video air unit — a finned metal case with a small fan, two antenna pigtails
// ending in linear dipoles, and a micro camera with a lens and focus ring on a thin coax. No brand, no logo, no text.
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export function build(THREE, aspect) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(24, aspect, 0.1, 100);
  camera.position.set(0.2, 5.6, 9.0); camera.lookAt(0.0, 0.7, 0.0);

  const std = (c, rough = 0.45, metal = 0.0) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
  const M = {
    alu: std(0xc9ced6, 0.3, 0.85), aluDark: std(0x8f969f, 0.38, 0.8), black: std(0x3a3d43, 0.5),
    fan: std(0x2c2f34, 0.45), hub: std(0x6c7077, 0.4), gold: std(0xe0b866, 0.25, 0.95), tin: std(0xd8dade, 0.22, 0.95),
    rubber: std(0x45484e, 0.72), shrink: std(0x2f3237, 0.6), whip: std(0xdfe2e6, 0.25, 0.8),
    camBody: new THREE.MeshPhysicalMaterial({ color: 0x7d848d, roughness: 0.4, clearcoat: 0.4 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x202428, roughness: 0.05, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.02 }),
    ringMat: std(0x9aa1ab, 0.35, 0.7),
  };
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = scene) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  const rbox = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 3, r);
  const tube = (pts, r, mat) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, r, 12), mat, 0, 0, 0);
  // no visible ground: the mask is built from brightness, so anything but the objects must render black

  // ---------- 1. the air unit, centre-left ----------
  const U = new THREE.Group(); U.position.set(-0.9, 0.0, 0.0); U.rotation.set(0, 0.4, 0); scene.add(U);
  const W = 2.0, H = 0.62, D = 2.0;
  add(rbox(W, H, D, 0.1), M.alu, 0, H / 2, 0, 0, 0, 0, U);
  for (let i = 0; i < 7; i++) add(rbox(0.08, 0.16, D - 0.3, 0.03), i % 2 ? M.alu : M.aluDark, -0.82 + i * 0.12, H + 0.07, 0, 0, 0, 0, U);   // fins, left half
  // fan in a round opening on the right half: frame ring, hub, seven curved blades, a guard cross
  const F = new THREE.Group(); F.position.set(0.42, H + 0.005, 0); U.add(F);
  add(new THREE.TorusGeometry(0.42, 0.05, 12, 48), M.aluDark, 0, 0.02, 0, Math.PI / 2, 0, 0, F);
  add(new THREE.CylinderGeometry(0.4, 0.4, 0.02, 48), M.fan, 0, 0.005, 0, 0, 0, 0, F);
  add(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 32), M.hub, 0, 0.04, 0, 0, 0, 0, F);
  for (let i = 0; i < 7; i++) {
    const pivot = new THREE.Group(); pivot.rotation.y = (i * 2 * Math.PI) / 7; F.add(pivot);
    add(rbox(0.25, 0.012, 0.11, 0.005), M.hub, 0.25, 0.025, 0, 0.45, 0, 0, pivot);
  }
  for (const a of [0, Math.PI / 2]) add(rbox(0.86, 0.025, 0.04, 0.01), M.aluDark, 0, 0.075, 0, 0, a + Math.PI / 4, 0, F);
  for (const [x, z] of [[-0.85, -0.85], [0.85, -0.85], [-0.85, 0.85], [0.85, 0.85]]) add(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 16), M.tin, x, H + 0.01, z, 0, 0, 0, U);   // screws
  add(rbox(0.36, 0.14, 0.06, 0.03), M.black, -0.4, 0.3, D / 2 + 0.01, 0, 0, 0, U);       // USB-C slot
  add(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 16), M.tin, 0.1, 0.3, D / 2 + 0.01, Math.PI / 2, 0, 0, U);   // LED
  add(rbox(0.5, 0.12, 0.08, 0.03), M.black, 0.55, 0.28, D / 2 + 0.01, 0, 0, 0, U);       // power/UART connector
  for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(0.05, 0.05, 0.03), M.gold, 0.39 + i * 0.1, 0.28, D / 2 + 0.06, 0, 0, 0, U);
  // two MMCX jacks on the back edge for the antennas
  U.updateMatrixWorld();
  const jacks = [new THREE.Vector3(-0.5, 0.35, -D / 2 - 0.05), new THREE.Vector3(0.5, 0.35, -D / 2 - 0.05)];
  jacks.forEach((j) => add(new THREE.CylinderGeometry(0.08, 0.08, 0.14, 20), M.gold, j.x, j.y, j.z, Math.PI / 2, 0, 0, U));
  const jw = jacks.map((j) => j.clone().add(new THREE.Vector3(0, 0, -0.08)).applyMatrix4(U.matrixWorld));

  // ---------- 2. the two antennas: pigtails curving back, then linear dipoles in clear-ish sleeves ----------
  const ends = [new THREE.Vector3(-2.9, 1.3, -1.3), new THREE.Vector3(1.4, 1.5, -1.6)];
  jw.forEach((p, i) => {
    const e = ends[i];
    const mid = p.clone().lerp(e, 0.5).add(new THREE.Vector3(0, 0.6, 0));
    tube([p, p.clone().add(new THREE.Vector3(0, 0.25, -0.3)), mid, e], 0.04, M.rubber);
    const dir = e.clone().sub(mid).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const sleeve = add(new THREE.CylinderGeometry(0.07, 0.07, 0.95, 20), M.shrink, 0, 0, 0);
    sleeve.quaternion.copy(q); sleeve.position.copy(e.clone().add(dir.clone().multiplyScalar(0.47)));
    const tip = add(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 12), M.whip, 0, 0, 0);
    tip.quaternion.copy(q); tip.position.copy(e.clone().add(dir.clone().multiplyScalar(1.1)));
    add(new THREE.SphereGeometry(0.075, 16, 10), M.shrink, e.x, e.y, e.z);
  });

  // ---------- 3. the camera, right, facing the viewer on its coax ----------
  const C = new THREE.Group(); C.position.set(2.2, 0.62, 0.9); C.rotation.set(-0.15, -0.55, 0); scene.add(C);
  add(rbox(0.95, 0.95, 0.75, 0.12), M.camBody, 0, 0, 0, 0, 0, 0, C);
  for (const s of [-1, 1]) {                                                                 // side mounting tabs
    add(rbox(0.06, 0.55, 0.45, 0.02), M.aluDark, s * 0.51, 0, -0.05, 0, 0, 0, C);
    add(new THREE.CylinderGeometry(0.07, 0.07, 0.08, 16), M.tin, s * 0.55, 0, -0.05, 0, 0, Math.PI / 2, C);
  }
  add(new THREE.CylinderGeometry(0.34, 0.34, 0.18, 40), M.ringMat, 0, 0, 0.45, Math.PI / 2, 0, 0, C);   // lens mount
  const ring = add(new THREE.CylinderGeometry(0.3, 0.3, 0.22, 40), M.black, 0, 0, 0.62, Math.PI / 2, 0, 0, C);   // focus ring
  for (let i = 0; i < 24; i++) {                                                             // knurling
    const a = (i / 24) * Math.PI * 2;
    add(new THREE.BoxGeometry(0.03, 0.2, 0.03), M.hub, Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.62, Math.PI / 2, 0, 0, C).rotation.set(0, 0, a);
  }
  void ring;
  add(new THREE.CylinderGeometry(0.22, 0.24, 0.12, 40), M.black, 0, 0, 0.78, Math.PI / 2, 0, 0, C);
  const glass = add(new THREE.SphereGeometry(0.2, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2.6), M.glass, 0, 0, 0.8, Math.PI / 2, 0, 0, C);
  glass.scale.set(1, 0.5, 1);
  C.updateMatrixWorld();
  const back = new THREE.Vector3(0, -0.2, -0.4).applyMatrix4(C.matrixWorld);
  tube([back, back.clone().add(new THREE.Vector3(0.0, -0.3, -0.5)), new THREE.Vector3(1.2, 0.08, -0.4), new THREE.Vector3(0.3, 0.08, 0.3),
    new THREE.Vector3(-0.9 + 0.62, 0.3, 0.75)], 0.03, M.rubber);

  // light: a warm key from the upper left, a cool rim from behind, a soft fill, and a room reflection map for metal
  scene.add(new THREE.HemisphereLight(0xbfc8d6, 0x000000, 0.15));
  const key = new THREE.DirectionalLight(0xfff2e0, 3.4); key.position.set(-5, 8, 6); key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096); key.shadow.camera.left = -6; key.shadow.camera.right = 6; key.shadow.camera.top = 6; key.shadow.camera.bottom = -5;
  key.shadow.bias = -0.0003; key.shadow.normalBias = 0.01; key.shadow.radius = 3;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.5); fill.position.set(2, 1, 8); scene.add(fill);
  const rimL = new THREE.DirectionalLight(0x9fc4ff, 2.0); rimL.position.set(4, 4, -6); scene.add(rimL);
  return { scene, camera, exposure: 1.05, env: 0.55 };
}

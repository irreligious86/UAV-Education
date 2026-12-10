// ops-field: the field kit, packed — an open hard case with its lid up, a quad seated in a foam cut-out, a row of
// charged packs in their slots and spare props in a pocket, and a folded landing pad beside it. Generic: no brand.
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export function build(THREE, aspect) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(31, aspect, 0.1, 100);
  camera.position.set(0.0, 6.4, 7.8); camera.lookAt(0.0, 1.1, -0.3);

  const std = (c, rough = 0.45, metal = 0.0) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
  const M = {
    shell: new THREE.MeshPhysicalMaterial({ color: 0x6f7680, roughness: 0.55, clearcoat: 0.2 }), rim: std(0x4a4e55, 0.5),
    latch: std(0xb9bcc2, 0.3, 0.8), foam: std(0x2c2f34, 0.98), foamLid: std(0x3a3d43, 0.98),
    carbon: new THREE.MeshPhysicalMaterial({ color: 0x4a4f56, roughness: 0.38, clearcoat: 0.9 }), motor: std(0xc9ced6, 0.28, 0.9), bell: std(0x9aa1ab, 0.32, 0.85),
    battery: new THREE.MeshPhysicalMaterial({ color: 0x9aa0a8, roughness: 0.32, clearcoat: 0.9 }), label: new THREE.MeshPhysicalMaterial({ color: 0xc4c9cf, roughness: 0.4, clearcoat: 0.6 }),
    prop: new THREE.MeshPhysicalMaterial({ color: 0xb6bcc4, roughness: 0.35, clearcoat: 0.5 }), pad: std(0x8a8f96, 0.85), padRing: std(0xb0b5bc, 0.6), cam: std(0x2c2f34, 0.5),
  };
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = scene) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  const rbox = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 3, r);
  // no visible ground: the mask is built from brightness, so anything but the objects must render black

  const C = new THREE.Group(); C.position.set(-0.4, 0, 0); C.rotation.y = 0.12; scene.add(C);
  const W = 4.4, D = 2.8, H = 0.8;
  // base shell with a foam bed, open top
  add(rbox(W, H, D, 0.2), M.shell, 0, H / 2, 0, 0, 0, 0, C);
  add(rbox(W - 0.24, 0.1, D - 0.24, 0.08), M.foam, 0, H - 0.02, 0, 0, 0, 0, C);
  add(rbox(W + 0.04, 0.08, D + 0.04, 0.06), M.rim, 0, H - 0.06, 0, 0, 0, 0, C);
  for (const x of [-1.3, 1.3]) add(rbox(0.4, 0.22, 0.12, 0.04), M.latch, x, H - 0.25, D / 2 + 0.06, 0, 0, 0, C);   // latches
  add(rbox(1.2, 0.12, 0.25, 0.06), M.rim, 0, H - 0.35, D / 2 + 0.12, 0, 0, 0, C);                                 // handle
  // lid, hinged at the back, opened past vertical
  const Ld = new THREE.Group(); Ld.position.set(0, H - 0.02, -D / 2); Ld.rotation.x = -1.85; C.add(Ld);
  add(rbox(W, 0.6, D, 0.2), M.shell, 0, 0.3, D / 2, 0, 0, 0, Ld);
  add(rbox(W - 0.24, 0.1, D - 0.24, 0.08), M.foamLid, 0, -0.02, D / 2, 0, 0, 0, Ld);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) add(new THREE.SphereGeometry(0.12, 12, 8), M.foamLid, -1.7 + i * 0.68, -0.06, 0.45 + j * 0.62, 0, 0, 0, Ld).scale.set(1, 0.4, 1);   // egg-crate foam

  // quad in its cut-out, left part of the bed
  const Q = new THREE.Group(); Q.position.set(-0.85, H + 0.05, 0.05); Q.rotation.y = 0.0; C.add(Q);
  for (let i = 0; i < 2; i++) add(rbox(2.4, 0.07, 0.22, 0.03), M.carbon, 0, 0, 0, 0, Math.PI / 4 + (i * Math.PI) / 2, 0, Q);
  add(rbox(0.6, 0.05, 1.0, 0.06), M.carbon, 0, 0.32, 0, 0, Math.PI / 4, 0, Q);
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    add(new THREE.CylinderGeometry(0.14, 0.14, 0.07, 24), M.motor, sx * 0.85, 0.06, sz * 0.85, 0, 0, 0, Q);
    add(new THREE.CylinderGeometry(0.15, 0.14, 0.16, 24), M.bell, sx * 0.85, 0.17, sz * 0.85, 0, 0, 0, Q);
  }
  add(rbox(0.28, 0.28, 0.26, 0.04), M.cam, 0, 0.16, -0.5, 0, Math.PI / 4, 0, Q);
  // charged packs standing in slots, right part
  for (let i = 0; i < 4; i++) {
    add(rbox(0.36, 0.9, 0.62, 0.06), M.battery, 0.75 + i * 0.42, H + 0.25, -0.35, 0, 0, 0, C);
    add(rbox(0.37, 0.5, 0.63, 0.04), M.label, 0.75 + i * 0.42, H + 0.25, -0.35, 0, 0, 0, C);
  }
  // spare props in a pocket at the front right
  for (let k = 0; k < 3; k++) {
    for (let b = 0; b < 3; b++) add(rbox(0.6, 0.015, 0.1, 0.02), M.prop, 1.35 + Math.cos(b * 2.1 + k) * 0.3, H + 0.06 + k * 0.03, 0.95 + Math.sin(b * 2.1 + k) * 0.3, 0, -(b * 2.1 + k), 0, C);
    add(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 16), M.prop, 1.35, H + 0.06 + k * 0.03, 0.95, 0, 0, 0, C);
  }

  // folded landing pad, right of the case
  const P = new THREE.Group(); P.position.set(2.9, 0, 0.8); P.rotation.y = -0.3; scene.add(P);
  add(new THREE.CylinderGeometry(0.9, 0.9, 0.08, 64), M.pad, 0, 0.04, 0, 0, 0, 0, P);
  add(new THREE.TorusGeometry(0.88, 0.04, 10, 64), M.padRing, 0, 0.08, 0, Math.PI / 2, 0, 0, P);
  add(new THREE.CylinderGeometry(0.9, 0.9, 0.08, 64), M.pad, 0.05, 0.12, 0.04, 0, 0, 0, P);
  add(new THREE.TorusGeometry(0.88, 0.04, 10, 64), M.padRing, 0.05, 0.16, 0.04, Math.PI / 2, 0, 0, P);
  add(new THREE.TorusGeometry(0.45, 0.025, 8, 48), M.padRing, 0.05, 0.165, 0.04, Math.PI / 2, 0, 0, P);

  // light: a warm key from the upper left, a cool rim from behind, a soft fill, and a room reflection map
  scene.add(new THREE.HemisphereLight(0xbfc8d6, 0x000000, 0.2));
  const key = new THREE.DirectionalLight(0xfff2e0, 3.4); key.position.set(-5, 8, 6); key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096); key.shadow.camera.left = -6; key.shadow.camera.right = 6; key.shadow.camera.top = 6; key.shadow.camera.bottom = -5;
  key.shadow.bias = -0.0003; key.shadow.normalBias = 0.01; key.shadow.radius = 3;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.55); fill.position.set(2, 1, 8); scene.add(fill);
  const rimL = new THREE.DirectionalLight(0x9fc4ff, 2.2); rimL.position.set(4, 4, -6); scene.add(rimL);
  return { scene, camera, exposure: 1.05, env: 0.55 };
}

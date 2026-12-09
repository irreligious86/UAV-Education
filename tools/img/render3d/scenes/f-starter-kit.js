// f-starter-kit: the first kit as one bench — box-style FPV goggles with a headstrap and a patch antenna, a small ducted
// 3" quad (whoop style) with its camera and antenna, and a compact gamepad-sized radio with two sticks and an antenna
// stub. Generic shapes: no brand, no logo, no text.
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export function build(THREE, aspect) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(26, aspect, 0.1, 100);
  camera.position.set(0.0, 5.8, 8.6); camera.lookAt(0.0, 0.6, 0.0);

  const std = (c, rough = 0.45, metal = 0.0) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
  const M = {
    shell: new THREE.MeshPhysicalMaterial({ color: 0x8e959e, roughness: 0.45, clearcoat: 0.35 }), dark: std(0x3a3d43, 0.55), foam: std(0x2c2f34, 0.95),
    strap: std(0x4a4e55, 0.9), lensRing: std(0x6c7077, 0.4), glass: new THREE.MeshPhysicalMaterial({ color: 0x1b1e22, roughness: 0.05, clearcoat: 1 }),
    duct: new THREE.MeshPhysicalMaterial({ color: 0x7d848d, roughness: 0.5, clearcoat: 0.3 }), prop: new THREE.MeshPhysicalMaterial({ color: 0xa9afb7, roughness: 0.35, clearcoat: 0.5 }),
    motor: std(0xc9ced6, 0.3, 0.85), pcb: new THREE.MeshPhysicalMaterial({ color: 0x55606c, roughness: 0.55, clearcoat: 0.8 }), rubber: std(0x45484e, 0.72),
    metal: std(0xcfd4db, 0.25, 0.9), btn: std(0x5d6168, 0.45), battery: new THREE.MeshPhysicalMaterial({ color: 0x6f7680, roughness: 0.32, clearcoat: 0.9 }),
  };
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = scene) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  const rbox = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 4, r);
  // no visible ground: the mask is built from brightness, so anything but the objects must render black

  // ---------- 1. goggles, left: lying face-up-front, lenses toward the viewer ----------
  const G = new THREE.Group(); G.position.set(-2.5, 0.55, 0.2); G.rotation.set(-0.35, 0.45, 0); scene.add(G);
  add(rbox(1.9, 0.95, 0.9, 0.3), M.shell, 0, 0, 0, 0, 0, 0, G);
  add(rbox(1.95, 0.9, 0.35, 0.25), M.foam, 0, -0.02, 0.55, 0, 0, 0, G);                              // face foam
  for (const s of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.3, 0.3, 0.1, 40), M.lensRing, s * 0.42, 0.0, 0.74, Math.PI / 2, 0, 0, G);
    add(new THREE.CylinderGeometry(0.24, 0.24, 0.11, 40), M.glass, s * 0.42, 0.0, 0.75, Math.PI / 2, 0, 0, G);
  }
  add(rbox(0.7, 0.1, 0.5, 0.05), M.dark, 0, 0.5, -0.05, 0, 0, 0, G);                                 // top fan grille
  for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(0.55, 0.02, 0.03), M.foam, 0, 0.56, -0.25 + i * 0.1, 0, 0, 0, G);
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.06, 0.06, 0.1, 16), M.btn, s * 0.65, 0.5, 0.15, 0, 0, 0, G);   // buttons
  // headstrap looping back
  const sp = []; for (let i = 0; i <= 30; i++) { const t = (i / 30) * Math.PI; sp.push(new THREE.Vector3(Math.cos(t) * 1.0, 0, -Math.sin(t) * 1.2 + 0.1)); }
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sp), 80, 0.07, 10), M.strap, 0, 0, 0, 0, 0, 0, G).scale.set(1, 1, 1);
  // patch antenna on the front left
  add(rbox(0.5, 0.5, 0.12, 0.05), M.dark, -0.7, 0.75, 0.2, -0.2, 0, 0, G);
  add(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 12), M.metal, -0.7, 0.5, 0.2, 0, 0, 0, G);

  // ---------- 2. whoop-style quad, centre ----------
  const Q = new THREE.Group(); Q.position.set(0.2, 0.25, 0.9); Q.rotation.y = -0.3; scene.add(Q);
  add(rbox(0.9, 0.08, 0.9, 0.06), M.duct, 0, 0, 0, 0, 0, 0, Q);
  for (const [x, z] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) {
    add(new THREE.CylinderGeometry(0.62, 0.62, 0.3, 48, 1, true), M.duct, x, 0.1, z, 0, 0, 0, Q).material.side = THREE.DoubleSide;   // duct
    add(new THREE.TorusGeometry(0.62, 0.035, 10, 48), M.duct, x, 0.25, z, Math.PI / 2, 0, 0, Q);
    add(new THREE.CylinderGeometry(0.16, 0.16, 0.16, 28), M.motor, x, 0.04, z, 0, 0, 0, Q);
    for (let i = 0; i < 3; i++) add(rbox(0.5, 0.015, 0.11, 0.02), M.prop, x + Math.cos(i * 2.1) * 0.27, 0.15, z + Math.sin(i * 2.1) * 0.27, 0.15, -i * 2.1, 0, Q);
    // arm from centre plate to the duct
    add(rbox(0.12, 0.06, 0.9, 0.03), M.duct, x / 2, 0.02, z / 2, 0, Math.atan2(x, z), 0, Q);
  }
  add(rbox(0.55, 0.12, 0.55, 0.03), M.pcb, 0, 0.1, 0, 0, 0, 0, Q);                                   // AIO board
  add(rbox(0.32, 0.32, 0.3, 0.06), M.dark, 0, 0.3, -0.4, -0.3, 0, 0, Q);                              // camera
  add(new THREE.CylinderGeometry(0.1, 0.1, 0.12, 24), M.glass, 0, 0.32, -0.6, Math.PI / 2 - 0.3, 0, 0, Q);
  add(rbox(0.5, 0.22, 0.8, 0.06), M.battery, 0, -0.14, 0.05, 0, 0, 0, Q);                            // battery under
  add(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 8), M.rubber, 0.0, 0.4, 0.45, -0.5, 0, 0, Q);      // antenna whip

  // ---------- 3. compact radio, right ----------
  const R = new THREE.Group(); R.position.set(2.6, 0.35, 0.2); R.rotation.order = "YXZ"; R.rotation.set(0.45, -0.4, 0); scene.add(R);
  add(rbox(2.0, 0.5, 1.1, 0.24), M.shell, 0, 0, 0, 0, 0, 0, R);
  for (const s of [-1, 1]) add(rbox(0.6, 0.62, 1.0, 0.28), M.dark, s * 0.85, -0.06, 0.15, 0, 0, 0, R);   // grips
  for (const s of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 40), M.foam, s * 0.5, 0.26, 0.05, 0, 0, 0, R);
    add(new THREE.CylinderGeometry(0.03, 0.04, 0.4, 16), M.metal, s * 0.5, 0.46, 0.05, s * 0.1, 0, -s * 0.12, R);
    add(new THREE.CylinderGeometry(0.09, 0.09, 0.14, 24), M.metal, s * 0.5 - s * 0.03, 0.68, 0.07, s * 0.1, 0, -s * 0.12, R);
  }
  add(rbox(0.36, 0.03, 0.24, 0.03), M.glass, 0, 0.26, -0.25, 0, 0, 0, R);                             // small screen
  for (let i = 0; i < 4; i++) add(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 16), M.metal, -0.6 + i * 0.4, 0.27, -0.5, 0, 0, 0, R);   // switch bushings
  add(new THREE.CylinderGeometry(0.06, 0.04, 0.55, 16), M.rubber, 0.75, 0.3, -0.5, -0.6, 0, -0.3, R);   // antenna stub

  // light: a warm key from the upper left, a cool rim from behind, a soft fill, and a room reflection map
  scene.add(new THREE.HemisphereLight(0xbfc8d6, 0x000000, 0.15));
  const key = new THREE.DirectionalLight(0xfff2e0, 3.4); key.position.set(-5, 8, 6); key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096); key.shadow.camera.left = -7; key.shadow.camera.right = 7; key.shadow.camera.top = 6; key.shadow.camera.bottom = -5;
  key.shadow.bias = -0.0003; key.shadow.normalBias = 0.01; key.shadow.radius = 3;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.45); fill.position.set(2, 1, 8); scene.add(fill);
  const rimL = new THREE.DirectionalLight(0x9fc4ff, 2.0); rimL.position.set(4, 4, -6); scene.add(rimL);
  return { scene, camera, exposure: 1.0, env: 0.55 };
}

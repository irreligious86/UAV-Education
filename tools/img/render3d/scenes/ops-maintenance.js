// ops-maintenance: the maintenance bench — an open flight log with ruled pages and a pen, a quad with its top plate
// lifted off for inspection, a pack with a cell checker plugged into its balance lead, and a row of hex drivers.
// Generic: no brand.
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export function build(THREE, aspect) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(25, aspect, 0.1, 100);
  camera.position.set(0.2, 6.6, 7.6); camera.lookAt(0.0, 0.3, 0.3);

  const std = (c, rough = 0.45, metal = 0.0) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
  const M = {
    page: std(0xd9dcdf, 0.92), line: std(0x8a9099, 0.8), cover: new THREE.MeshPhysicalMaterial({ color: 0x5a6068, roughness: 0.6, clearcoat: 0.2 }),
    pen: new THREE.MeshPhysicalMaterial({ color: 0x8c939c, roughness: 0.3, clearcoat: 0.8 }), penTip: std(0xc9ced6, 0.25, 0.9),
    carbon: new THREE.MeshPhysicalMaterial({ color: 0x4a4f56, roughness: 0.38, clearcoat: 0.9 }), motor: std(0xc9ced6, 0.28, 0.9), bell: std(0x9aa1ab, 0.32, 0.85),
    board: std(0x5f666e, 0.5), chip: std(0x2c2f34, 0.4), standoff: std(0xb9bcc2, 0.3, 0.8), screw: std(0xd0d4da, 0.25, 0.9),
    battery: new THREE.MeshPhysicalMaterial({ color: 0x9aa0a8, roughness: 0.32, clearcoat: 0.9 }), label: new THREE.MeshPhysicalMaterial({ color: 0xc4c9cf, roughness: 0.4, clearcoat: 0.6 }),
    wire: std(0x3a3d43, 0.6), checker: std(0x6f7680, 0.5), screen: new THREE.MeshPhysicalMaterial({ color: 0xa8b4c0, roughness: 0.15, clearcoat: 1.0 }), digit: std(0x1c1e22, 0.6),
    handle: new THREE.MeshPhysicalMaterial({ color: 0x7a818a, roughness: 0.5, clearcoat: 0.3 }), steel: std(0xc9ced6, 0.22, 0.95),
  };
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = scene) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  const rbox = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 3, r);
  // no visible ground: the mask is built from brightness, so anything but the objects must render black

  // open flight log, left
  const L = new THREE.Group(); L.position.set(-3.1, 0, 0.2); L.rotation.y = 0.18; scene.add(L);
  for (const s of [-1, 1]) {
    const P = new THREE.Group(); P.position.set(s * 0.02, 0, 0); P.rotation.z = -s * 0.05; L.add(P);
    add(rbox(1.25, 0.05, 1.7, 0.02), M.cover, s * 0.64, 0.025, 0, 0, 0, 0, P);
    add(rbox(1.18, 0.07, 1.62, 0.01), M.page, s * 0.62, 0.07, 0, 0, 0, 0, P);
    for (let i = 0; i < 11; i++) add(new THREE.BoxGeometry(i % 4 === 0 ? 1.0 : 0.95, 0.004, 0.012), M.line, s * 0.62, 0.107, -0.68 + i * 0.13, 0, 0, 0, P);
    // ruled columns of a log table on the right page
    if (s === 1) for (const x of [0.28, 0.58, 0.88]) add(new THREE.BoxGeometry(0.012, 0.004, 1.35), M.line, x, 0.107, 0.0, 0, 0, 0, P);
  }
  const pen = new THREE.Group(); pen.position.set(0.7, 0.16, 0.45); pen.rotation.set(Math.PI / 2, 0, 0.9); L.add(pen);
  add(new THREE.CylinderGeometry(0.045, 0.045, 1.1, 20), M.pen, 0, 0, 0, 0, 0, 0, pen);
  add(new THREE.ConeGeometry(0.045, 0.14, 20), M.penTip, 0, 0.62, 0, 0, 0, 0, pen);

  // quad, centre, top plate lifted off and resting beside it, stack exposed
  const Q = new THREE.Group(); Q.position.set(0.0, 0.05, -0.2); Q.rotation.y = 0.15; scene.add(Q);
  for (let i = 0; i < 2; i++) add(rbox(2.5, 0.07, 0.22, 0.03), M.carbon, 0, 0, 0, 0, Math.PI / 4 + (i * Math.PI) / 2, 0, Q);
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    add(new THREE.CylinderGeometry(0.15, 0.15, 0.07, 24), M.motor, sx * 0.88, 0.07, sz * 0.88, 0, 0, 0, Q);
    add(new THREE.CylinderGeometry(0.16, 0.15, 0.17, 24), M.bell, sx * 0.88, 0.19, sz * 0.88, 0, 0, 0, Q);
  }
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) add(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 12), M.standoff, sx * 0.24, 0.24, sz * 0.24, 0, 0, 0, Q);
  add(rbox(0.6, 0.04, 0.6, 0.02), M.board, 0, 0.12, 0, 0, Math.PI / 4, 0, Q);
  add(rbox(0.56, 0.04, 0.56, 0.02), M.board, 0, 0.26, 0, 0, Math.PI / 4, 0, Q);
  add(rbox(0.18, 0.04, 0.18, 0.01), M.chip, 0, 0.3, 0, 0, Math.PI / 4, 0, Q);
  for (let i = 0; i < 4; i++) add(rbox(0.07, 0.03, 0.05, 0.005), M.chip, Math.cos(i * 1.57) * 0.18, 0.15, Math.sin(i * 1.57) * 0.18, 0, 0, 0, Q);
  add(rbox(0.65, 0.05, 1.05, 0.06), M.carbon, 1.45, 0.03, 1.1, 0, -0.3, 0, Q);   // lifted top plate
  for (const [dx, dz] of [[0.15, 0.25], [0.3, 0.12], [0.22, 0.4], [0.38, 0.32]]) add(new THREE.CylinderGeometry(0.035, 0.035, 0.06, 12), M.screw, 0.75 + dx, 0.03, 1.55 + dz, 0, 0, 0, Q);   // loose screws

  // pack with a cell checker on its balance lead, right
  const B = new THREE.Group(); B.position.set(2.9, 0, -0.3); B.rotation.y = -0.35; scene.add(B);
  add(rbox(0.7, 0.42, 1.4, 0.06), M.battery, 0, 0.21, 0, 0, 0, 0, B);
  add(rbox(0.71, 0.24, 1.0, 0.04), M.label, 0, 0.21, 0, 0, 0, 0, B);
  const lead = new THREE.CatmullRomCurve3([new THREE.Vector3(0.2, 0.36, -0.7), new THREE.Vector3(0.35, 0.5, -0.95), new THREE.Vector3(0.6, 0.3, -1.0), new THREE.Vector3(0.95, 0.1, -0.6)]);
  for (let k = 0; k < 3; k++) add(new THREE.TubeGeometry(lead, 32, 0.022, 8), M.wire, k * 0.05, 0, 0, 0, 0, 0, B);
  const C = new THREE.Group(); C.position.set(1.15, 0.08, -0.15); C.rotation.set(-0.35, -0.2, 0); B.add(C);
  add(rbox(0.8, 0.16, 1.1, 0.06), M.checker, 0, 0, 0, 0, 0, 0, C);
  add(rbox(0.6, 0.02, 0.45, 0.02), M.screen, 0, 0.085, -0.15, 0, 0, 0, C);
  for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) add(new THREE.BoxGeometry(0.1, 0.006, 0.12), M.digit, -0.2 + c * 0.13, 0.098, -0.25 + r * 0.2, 0, 0, 0, C);
  for (let c = 0; c < 3; c++) add(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 16), M.digit, -0.2 + c * 0.2, 0.09, 0.3, 0, 0, 0, C);

  // hex drivers lying in a row, front
  const H = new THREE.Group(); H.position.set(-0.4, 0, 1.75); H.rotation.y = 0.05; scene.add(H);
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Group(); g.position.set(-0.3 + i * 0.12, 0.11, -0.35 + i * 0.26); g.rotation.set(0, 0.1, Math.PI / 2); H.add(g);
    add(new THREE.CylinderGeometry(0.1, 0.11, 0.9, 6), M.handle, 0, 0, 0, 0, 0, 0, g);
    add(new THREE.CylinderGeometry(0.025 + i * 0.006, 0.025 + i * 0.006, 0.7, 6), M.steel, 0, -0.8, 0, 0, 0, 0, g);
  }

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

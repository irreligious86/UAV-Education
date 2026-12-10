// f-electricity-101: the parts the lesson teaches to compute — a linear regulator in a TO-220 package on a finned
// heatsink (the "hot BEC"), a small buck converter board with its inductor, chip and capacitors, a big low-ESR
// electrolytic capacitor with its leads, and a through-hole resistor. Generic: no markings.
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export function build(THREE, aspect) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(22, aspect, 0.1, 100);
  camera.position.set(0.0, 5.0, 8.6); camera.lookAt(0.0, 0.6, 0.0);

  const std = (c, rough = 0.45, metal = 0.0) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
  const M = {
    alu: std(0xc9ced6, 0.3, 0.85), aluDark: std(0x9aa1ab, 0.38, 0.8), tin: std(0xd8dade, 0.22, 0.95), chip: std(0x2c2f34, 0.35),
    pcb: new THREE.MeshPhysicalMaterial({ color: 0x55606c, roughness: 0.55, clearcoat: 0.8, clearcoatRoughness: 0.25 }), gold: std(0xe0b866, 0.25, 0.95),
    ferrite: std(0x3a3d42, 0.6), copper: std(0xc98f62, 0.3, 0.9), ceramic: std(0x8f8676, 0.6),
    cap: new THREE.MeshPhysicalMaterial({ color: 0x6f7680, roughness: 0.35, clearcoat: 0.7 }), capTop: std(0xb6bcc4, 0.3, 0.85), sleeveBand: std(0xb0b5bc, 0.4),
    resBody: new THREE.MeshPhysicalMaterial({ color: 0xa9a08a, roughness: 0.5, clearcoat: 0.5 }), band: std(0x3a3d42, 0.5), bandLight: std(0x8a8f96, 0.5),
  };
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = scene) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  const rbox = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 3, r);
  // no visible ground: the mask is built from brightness, so anything but the objects must render black

  // ---------- 1. TO-220 linear regulator on a finned heatsink, left ----------
  const H = new THREE.Group(); H.position.set(-2.4, 0, 0.0); H.rotation.y = 0.45; scene.add(H);
  add(rbox(1.3, 0.12, 1.0, 0.02), M.alu, 0, 0.06, 0, 0, 0, 0, H);
  for (let i = 0; i < 7; i++) add(rbox(0.08, 1.1, 1.0, 0.02), i % 2 ? M.alu : M.aluDark, -0.57 + i * 0.19, 0.67, 0, 0, 0, 0, H);
  add(rbox(1.3, 1.25, 0.1, 0.02), M.alu, 0, 0.67, 0.55, 0, 0, 0, H);                                 // mounting face
  const T = new THREE.Group(); T.position.set(0, 0.85, 0.64); H.add(T);
  add(rbox(0.5, 0.55, 0.06, 0.01), M.tin, 0, 0.2, 0, 0, 0, 0, T);                                     // metal tab
  add(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 20), M.chip, 0, 0.32, 0.02, Math.PI / 2, 0, 0, T); // hole, as a dark disc
  add(rbox(0.5, 0.4, 0.2, 0.02), M.chip, 0, -0.12, 0.08, 0, 0, 0, T);                                 // body
  for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(0.05, 0.75, 0.02), M.tin, -0.15 + i * 0.15, -0.68, 0.1, 0, 0, 0, T);   // legs

  // ---------- 2. buck converter board, centre ----------
  const B = new THREE.Group(); B.position.set(-0.3, 0.05, 0.5); B.rotation.y = -0.2; scene.add(B);
  const t = 0.06, top = t / 2;
  add(rbox(1.6, t, 1.0, 0.03), M.pcb, 0, 0, 0, 0, 0, 0, B);
  add(rbox(0.6, 0.35, 0.6, 0.08), M.ferrite, -0.25, top + 0.175, 0, 0, 0, 0, B);                       // shielded inductor
  add(new THREE.CylinderGeometry(0.2, 0.2, 0.36, 32), M.copper, -0.25, top + 0.18, 0, 0, 0, 0, B);
  add(new THREE.CylinderGeometry(0.21, 0.21, 0.01, 32), M.ferrite, -0.25, top + 0.36, 0, 0, 0, 0, B);
  add(rbox(0.22, 0.06, 0.22, 0.01), M.chip, 0.35, top + 0.03, -0.2, 0, 0, 0, B);                       // converter IC
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.03, 0.012, 0.06), M.tin, 0.29 + i * 0.06, top + 0.006, -0.2 + s * 0.14, 0, 0, 0, B);
  for (let i = 0; i < 3; i++) {                                                                        // ceramic caps
    add(rbox(0.14, 0.08, 0.08, 0.01), M.ceramic, 0.3 + (i % 2) * 0.2, top + 0.04, 0.15 + Math.floor(i / 2) * 0.17, 0, 0, 0, B);
    for (const s of [-1, 1]) add(rbox(0.03, 0.082, 0.082, 0.008), M.tin, 0.3 + (i % 2) * 0.2 + s * 0.055, top + 0.04, 0.15 + Math.floor(i / 2) * 0.17, 0, 0, 0, B);
  }
  for (const [x, z] of [[-0.72, -0.35], [-0.72, 0.35], [0.72, -0.35], [0.72, 0.35]]) add(rbox(0.12, 0.012, 0.16, 0.02), M.gold, x, top + 0.006, z, 0, 0, 0, B);   // in/out pads

  // ---------- 3. big electrolytic capacitor, right ----------
  const C = new THREE.Group(); C.position.set(1.6, 0, -0.1); C.rotation.y = -0.3; scene.add(C);
  add(new THREE.CylinderGeometry(0.42, 0.42, 1.3, 48), M.cap, 0, 0.95, 0, 0, 0, 0, C);
  add(new THREE.CylinderGeometry(0.425, 0.425, 1.28, 48, 1, true, -0.4, 0.7), M.sleeveBand, 0, 0.95, 0, 0, 0, 0, C);   // polarity band
  add(new THREE.CylinderGeometry(0.4, 0.4, 0.02, 48), M.capTop, 0, 1.61, 0, 0, 0, 0, C);
  for (const a of [0, Math.PI / 3, -Math.PI / 3]) add(new THREE.BoxGeometry(0.62, 0.012, 0.025), M.band, 0, 1.62, 0, 0, a, 0, C);   // vent score
  add(new THREE.TorusGeometry(0.4, 0.02, 8, 48), M.capTop, 0, 0.32, 0, Math.PI / 2, 0, 0, C);
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.025, 0.025, 0.4, 10), M.tin, s * 0.15, 0.12, 0, 0, 0, s * 0.15, C);

  // ---------- 4. through-hole resistor, front ----------
  const R = new THREE.Group(); R.position.set(0.9, 0.12, 1.5); R.rotation.y = 0.3; scene.add(R);
  const prof = [[0, -0.32], [0.09, -0.32], [0.12, -0.26], [0.11, -0.15], [0.1, 0.0], [0.11, 0.15], [0.12, 0.26], [0.09, 0.32], [0, 0.32]].map(([r, y]) => new THREE.Vector2(r, y));
  add(new THREE.LatheGeometry(prof, 32), M.resBody, 0, 0, 0, 0, 0, Math.PI / 2, R);
  for (const [x, m] of [[-0.2, M.band], [-0.1, M.bandLight], [0.0, M.band], [0.2, M.bandLight]]) add(new THREE.CylinderGeometry(0.113, 0.113, 0.04, 32), m, x, 0, 0, 0, 0, Math.PI / 2, R);
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.015, 0.015, 0.6, 8), M.tin, s * 0.62, 0, 0, 0, 0, Math.PI / 2, R);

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

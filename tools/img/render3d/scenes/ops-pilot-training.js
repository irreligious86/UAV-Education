// ops-pilot-training: simulator practice before the field — a radio transmitter with two gimbals, cabled to an open
// laptop whose screen shows a flight-sim horizon and gates, and a pair of FPV goggles beside it. Generic: no brand.
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export function build(THREE, aspect) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(26, aspect, 0.1, 100);
  camera.position.set(0.3, 5.6, 8.2); camera.lookAt(0.0, 0.7, 0.0);

  const std = (c, rough = 0.45, metal = 0.0) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
  const M = {
    body: new THREE.MeshPhysicalMaterial({ color: 0x5a6068, roughness: 0.5, clearcoat: 0.3 }), grip: std(0x3a3d43, 0.9),
    gimbal: std(0x2c2f34, 0.6), stick: std(0xc9ced6, 0.25, 0.9), switchM: std(0xb9bcc2, 0.3, 0.8), lcd: new THREE.MeshPhysicalMaterial({ color: 0x9aa6b2, roughness: 0.15, clearcoat: 1 }),
    ant: std(0x4a4e55, 0.6), lap: new THREE.MeshPhysicalMaterial({ color: 0x8a9099, roughness: 0.35, clearcoat: 0.5, metalness: 0.3 }), key: std(0x3a3d43, 0.7),
    screen: std(0x1c1e22, 0.3), sky: std(0x9aa6b2, 0.9), ground: std(0x4a4f56, 0.95), gate: std(0xd0d4da, 0.6), cable: std(0x3a3d43, 0.6),
    gog: new THREE.MeshPhysicalMaterial({ color: 0x6f7680, roughness: 0.4, clearcoat: 0.6 }), strap: std(0x2c2f34, 0.95), lens: new THREE.MeshPhysicalMaterial({ color: 0x1c1e22, roughness: 0.05, clearcoat: 1 }),
  };
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = scene) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  const rbox = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 3, r);
  // no visible ground: the mask is built from brightness, so anything but the objects must render black

  // laptop, centre-left: base and an open lid showing a sim view
  const L = new THREE.Group(); L.position.set(-1.0, 0, -0.4); L.rotation.y = 0.2; scene.add(L);
  add(rbox(2.6, 0.08, 1.8, 0.04), M.lap, 0, 0.04, 0, 0, 0, 0, L);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 12; c++) add(rbox(0.15, 0.02, 0.15, 0.01), M.key, -0.95 + c * 0.173, 0.09, -0.55 + r * 0.2, 0, 0, 0, L);
  add(rbox(0.8, 0.01, 0.45, 0.01), M.key, 0, 0.085, 0.55, 0, 0, 0, L);
  const Ld = new THREE.Group(); Ld.position.set(0, 0.08, -0.9); Ld.rotation.x = -0.28; L.add(Ld);
  add(rbox(2.6, 1.7, 0.06, 0.04), M.lap, 0, 0.85, 0, 0, 0, 0, Ld);
  add(new THREE.PlaneGeometry(2.4, 0.75), M.sky, 0, 1.28, 0.035, 0, 0, 0, Ld);
  add(new THREE.PlaneGeometry(2.4, 0.75), M.ground, 0, 0.52, 0.035, 0, 0, 0, Ld);
  // gates on the screen, getting smaller toward the horizon
  for (const [x, y, s] of [[-0.1, 0.72, 0.42], [0.12, 0.83, 0.26], [0.26, 0.88, 0.15]]) add(new THREE.TorusGeometry(s, 0.03, 8, 4, Math.PI * 2), M.gate, x, y, 0.04, 0, 0, Math.PI / 4, Ld);
  add(new THREE.BoxGeometry(2.4, 0.015, 0.01), M.gate, 0, 0.9, 0.04, 0, 0, 0, Ld);   // horizon line

  // transmitter, right, tilted toward the viewer
  const T = new THREE.Group(); T.position.set(2.0, 0.55, 0.5); T.rotation.set(0.75, -0.3, 0); scene.add(T);
  add(rbox(2.0, 0.45, 1.2, 0.2), M.body, 0, 0, 0, 0, 0, 0, T);
  for (const s of [-1, 1]) add(rbox(0.5, 0.5, 1.0, 0.22), M.grip, s * 1.05, -0.12, 0.2, 0, 0, s * 0.15, T);
  for (const s of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.28, 0.3, 0.06, 32), M.gimbal, s * 0.55, 0.24, 0.1, 0, 0, 0, T);
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 12), M.stick, s * 0.55, 0.44, 0.1, 0.12, 0, -s * 0.15, T);
    add(new THREE.CylinderGeometry(0.07, 0.07, 0.1, 16), M.stick, s * 0.55 - s * 0.03, 0.64, 0.12, 0.12, 0, -s * 0.15, T);
    for (const dx of [0.3, 0.6]) add(new THREE.CylinderGeometry(0.025, 0.025, 0.2, 10), M.switchM, s * (0.4 + dx), 0.3, -0.45, -0.3, 0, 0, T);
  }
  add(rbox(0.5, 0.03, 0.3, 0.02), M.lcd, 0, 0.235, -0.3, 0, 0, 0, T);
  add(new THREE.CylinderGeometry(0.05, 0.04, 0.9, 12), M.ant, 0.2, 0.55, -0.62, -0.4, 0, 0.1, T);
  // USB cable from the transmitter to the laptop's side
  const cab = new THREE.CatmullRomCurve3([new THREE.Vector3(1.2, 0.2, 0.3), new THREE.Vector3(0.8, 0.04, 0.6), new THREE.Vector3(0.45, 0.04, 0.3), new THREE.Vector3(0.25, 0.05, -0.1)]);
  add(new THREE.TubeGeometry(cab, 40, 0.025, 8), M.cable, 0, 0, 0);

  // goggles, front left
  const G = new THREE.Group(); G.position.set(-2.9, 0.22, 0.9); G.rotation.y = 0.4; scene.add(G);
  add(rbox(1.3, 0.42, 0.55, 0.16), M.gog, 0, 0, 0, 0, 0, 0, G);
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 28), M.lens, s * 0.3, 0, 0.28, Math.PI / 2, 0, 0, G);
  add(new THREE.TorusGeometry(0.75, 0.05, 8, 48, Math.PI), M.strap, 0, -0.05, -0.25, -Math.PI / 2, 0, 0, G);
  add(new THREE.CylinderGeometry(0.03, 0.03, 0.35, 10), M.ant, 0.5, 0.35, -0.1, 0, 0, -0.2, G);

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

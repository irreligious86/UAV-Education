// bf-cli: the CLI — an open laptop whose screen is a terminal (rows of monospace "text" bars, a prompt and a
// cursor block), a USB-C cable to a bare flight controller with its pads and a pin header, and a printed
// pinout card beside it. Generic: no brand, no readable text.
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export function build(THREE, aspect) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(26, aspect, 0.1, 100);
  camera.position.set(0.4, 5.4, 8.0); camera.lookAt(0.0, 0.75, 0.0);

  const std = (c, rough = 0.45, metal = 0.0) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
  const M = {
    lap: new THREE.MeshPhysicalMaterial({ color: 0x8a9099, roughness: 0.35, clearcoat: 0.5, metalness: 0.3 }), key: std(0x3a3d43, 0.7),
    screen: std(0x16181c, 0.3), text: std(0xc9d0d8, 0.6), dim: std(0x6f7680, 0.7), cursor: std(0xe6ebf0, 0.5),
    pcb: new THREE.MeshPhysicalMaterial({ color: 0x3a3f46, roughness: 0.4, clearcoat: 0.8 }), chip: std(0x1c1e22, 0.35), pad: std(0xd8dce2, 0.2, 0.95),
    pin: std(0xc9ced6, 0.25, 0.9), usb: std(0xc9ced6, 0.22, 0.95), plug: std(0x5a6068, 0.5), cable: std(0x3a3d43, 0.6), card: std(0xd2d6db, 0.9), ink: std(0x5a6068, 0.8),
  };
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = scene) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  const rbox = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 3, r);
  // no visible ground: the mask is built from brightness, so anything but the objects must render black

  // laptop, left of centre, screen = terminal
  const L = new THREE.Group(); L.position.set(-1.1, 0, -0.5); L.rotation.y = 0.25; scene.add(L);
  add(rbox(2.6, 0.08, 1.8, 0.04), M.lap, 0, 0.04, 0, 0, 0, 0, L);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 12; c++) add(rbox(0.15, 0.02, 0.15, 0.01), M.key, -0.95 + c * 0.173, 0.09, -0.55 + r * 0.2, 0, 0, 0, L);
  const Ld = new THREE.Group(); Ld.position.set(0, 0.08, -0.9); Ld.rotation.x = -0.28; L.add(Ld);
  add(rbox(2.6, 1.7, 0.06, 0.04), M.lap, 0, 0.85, 0, 0, 0, 0, Ld);
  add(new THREE.PlaneGeometry(2.4, 1.5), M.screen, 0, 0.88, 0.035, 0, 0, 0, Ld);
  // terminal lines: "# set ..." rows of varying length, a dimmer output block, a prompt with a cursor
  const rows = [0.9, 1.4, 1.1, 0.7, 1.6, 1.2, 0.5, 1.3, 0.8, 1.0];
  rows.forEach((w, i) => {
    const y = 1.5 - i * 0.12, mat = i >= 5 && i <= 7 ? M.dim : M.text;
    add(new THREE.BoxGeometry(0.08, 0.05, 0.005), M.text, -1.08, y, 0.04, 0, 0, 0, Ld);   // prompt mark
    add(new THREE.BoxGeometry(w, 0.05, 0.005), mat, -1.0 + w / 2, y, 0.04, 0, 0, 0, Ld);
  });
  add(new THREE.BoxGeometry(0.08, 0.05, 0.005), M.text, -1.08, 0.26, 0.04, 0, 0, 0, Ld);
  add(new THREE.BoxGeometry(0.06, 0.09, 0.006), M.cursor, -0.96, 0.26, 0.042, 0, 0, 0, Ld);

  // flight controller, right front, with a pin header and pads
  const F = new THREE.Group(); F.position.set(1.7, 0.06, 0.7); F.rotation.y = -0.35; scene.add(F);
  add(rbox(1.5, 0.06, 1.5, 0.06), M.pcb, 0, 0, 0, 0, 0, 0, F);
  add(rbox(0.42, 0.06, 0.42, 0.02), M.chip, 0, 0.06, 0, 0, Math.PI / 4, 0, F);
  add(rbox(0.16, 0.05, 0.16, 0.01), M.chip, 0.38, 0.05, -0.38, 0, 0, 0, F);
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) add(new THREE.TorusGeometry(0.09, 0.03, 8, 20), M.pad, sx * 0.6, 0.035, sz * 0.6, Math.PI / 2, 0, 0, F);
  for (let k = 0; k < 7; k++) add(rbox(0.09, 0.02, 0.13, 0.01), M.pad, -0.45 + k * 0.15, 0.035, 0.66, 0, 0, 0, F);
  for (let k = 0; k < 6; k++) { add(rbox(0.07, 0.07, 0.07, 0.005), M.chip, 0.66, 0.07, -0.3 + k * 0.1, 0, 0, 0, F); add(new THREE.BoxGeometry(0.02, 0.24, 0.02), M.pin, 0.66, 0.2, -0.3 + k * 0.1, 0, 0, 0, F); }
  add(rbox(0.3, 0.1, 0.22, 0.04), M.usb, -0.75, 0.08, 0.0, 0, 0, 0, F);
  add(rbox(0.42, 0.18, 0.3, 0.06), M.plug, -1.08, 0.09, 0.0, 0, 0, 0, F);
  // cable from the plug to the laptop's side
  const cab = new THREE.CatmullRomCurve3([new THREE.Vector3(-1.3, 0.09, 0), new THREE.Vector3(-1.8, 0.03, 0.15), new THREE.Vector3(-1.97, 0.03, 0.72), new THREE.Vector3(-1.76, 0.06, -0.31)]);
  add(new THREE.TubeGeometry(cab, 48, 0.045, 8), M.cable, 0, 0, 0, 0, 0, 0, F);

  // pinout card, far right
  const C = new THREE.Group(); C.position.set(3.2, 0.01, -0.2); C.rotation.y = -0.15; scene.add(C);
  add(rbox(1.1, 0.02, 1.5, 0.02), M.card, 0, 0, 0, 0, 0, 0, C);
  add(new THREE.BoxGeometry(0.5, 0.004, 0.5), M.ink, 0, 0.012, -0.3, 0, 0, 0, C);
  for (let k = 0; k < 6; k++) add(new THREE.BoxGeometry(0.7 - (k % 3) * 0.12, 0.004, 0.04), M.ink, -0.05, 0.012, 0.15 + k * 0.1, 0, 0, 0, C);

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

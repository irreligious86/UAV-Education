// link-elrs: the two ends of an ExpressLRS link — a generic nano-bay transmitter module with a vented case, a status
// LED, a joystick-style button and a folding dipole on SMA, and a tiny receiver board with a shield can, a bind button,
// an LED, four soldered wires and a T-dipole on a U.FL pigtail. Shapes are generic: no brand, no logo, no text.
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export function build(THREE, aspect) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(27, aspect, 0.1, 100);
  camera.position.set(0.0, 5.8, 9.4); camera.lookAt(-0.25, 1.1, 0.0);

  const std = (c, rough = 0.45, metal = 0.0) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
  const M = {
    case: new THREE.MeshPhysicalMaterial({ color: 0x8b929b, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.4 }),
    caseDark: std(0x50555c, 0.55), vent: std(0x24272b, 0.7),
    pcb: new THREE.MeshPhysicalMaterial({ color: 0x55606c, roughness: 0.55, clearcoat: 0.8, clearcoatRoughness: 0.25 }),
    gold: std(0xe0b866, 0.25, 0.95), tin: std(0xd8dade, 0.22, 0.95), shield: std(0xc8ccd2, 0.3, 0.9),
    chip: std(0x2c2f34, 0.35), ceramic: std(0x8f8676, 0.6), rubber: std(0x45484e, 0.72), whip: std(0xdfe2e6, 0.25, 0.8),
    led: std(0xffffff, 0.2), lens: new THREE.MeshPhysicalMaterial({ color: 0xbfc5cc, roughness: 0.1, transmission: 0.0, clearcoat: 1 }),
    shrink: std(0x2f3237, 0.6), wireA: std(0xb9bcc2, 0.45), wireB: std(0x6c7077, 0.45), wireC: std(0x8e9299, 0.45), wireD: std(0x35383d, 0.45),
  };
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = scene) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  const rbox = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 3, r);
  const tube = (pts, r, mat, parent = scene) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 100, r, 12), mat, 0, 0, 0, 0, 0, 0, parent);
  // no visible ground: the mask is built from brightness, so anything but the objects must render black

  // ---------- 1. transmitter module, left, standing on its back edge and turned toward the camera ----------
  const T = new THREE.Group(); T.position.set(-1.9, 0.0, -0.4); T.rotation.set(0, 0.45, 0); T.scale.setScalar(0.82); scene.add(T);
  const W = 2.0, H = 2.5, D = 0.62;                                   // a nano-bay size case, upright
  add(rbox(W, H, D, 0.12), M.case, 0, H / 2, 0, 0, 0, 0, T);
  add(rbox(W - 0.18, H - 0.18, 0.04, 0.05), M.caseDark, 0, H / 2, D / 2, 0, 0, 0, T);          // face recess
  add(rbox(W - 0.3, H - 0.3, 0.05, 0.05), M.case, 0, H / 2, D / 2 + 0.02, 0, 0, 0, T);        // face plate
  for (let i = 0; i < 9; i++) add(rbox(1.1, 0.06, 0.05, 0.02), M.vent, -0.15, 0.55 + i * 0.13, D / 2 + 0.05, 0, 0, 0, T);   // vents
  for (let i = 0; i < 6; i++) add(rbox(0.04, 0.32, D * 0.12, 0.015), M.vent, -W / 2 + 0.005, 0.7 + (i % 3) * 0.6, -0.15 + Math.floor(i / 3) * 0.3, 0, 0, 0, T);   // side slots
  add(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 28), M.lens, 0.65, 1.95, D / 2 + 0.05, Math.PI / 2, 0, 0, T);   // status LED lens
  add(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 20), M.led, 0.65, 1.95, D / 2 + 0.085, Math.PI / 2, 0, 0, T);
  add(rbox(0.36, 0.36, 0.06, 0.06), M.caseDark, 0.65, 1.35, D / 2 + 0.05, 0, 0, 0, T);       // 5-way button
  add(new THREE.CylinderGeometry(0.1, 0.12, 0.14, 24), M.chip, 0.65, 1.35, D / 2 + 0.13, Math.PI / 2, 0, 0, T);
  for (let i = 0; i < 4; i++) add(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 16), M.tin, -0.75 + (i % 2) * 1.5, 0.22 + Math.floor(i / 2) * 2.06, D / 2 + 0.04, Math.PI / 2, 0, 0, T);   // screws
  add(rbox(0.5, 0.12, 0.3, 0.03), M.vent, 0.55, 0.05, 0, 0, 0, 0, T);                          // USB port slot, bottom
  // SMA on the top edge, then the folding dipole: hinge, boot, blade
  add(new THREE.CylinderGeometry(0.2, 0.2, 0.18, 6), M.gold, -0.55, H + 0.09, 0, 0, 0, 0, T);
  for (let i = 0; i < 5; i++) add(new THREE.TorusGeometry(0.12, 0.02, 8, 28), M.gold, -0.55, H + 0.2 + i * 0.045, 0, Math.PI / 2, 0, 0, T);
  add(new THREE.CylinderGeometry(0.17, 0.17, 0.25, 28), M.rubber, -0.55, H + 0.5, 0, 0, 0, 0, T);
  const hinge = new THREE.Group(); hinge.position.set(-0.55, H + 0.68, 0); hinge.rotation.set(-0.3, 0, 1.3); T.add(hinge);
  add(new THREE.CylinderGeometry(0.13, 0.13, 0.34, 24), M.caseDark, 0, 0, 0, Math.PI / 2, 0, 0, hinge);
  add(new THREE.CylinderGeometry(0.15, 0.11, 0.5, 28), M.rubber, 0, 0.3, 0, 0, 0, 0, hinge);
  const blade = [];
  for (const [r, y] of [[0.11, 0], [0.12, 0.2], [0.115, 1.2], [0.1, 1.9], [0.07, 2.08], [0.0, 2.12]]) blade.push(new THREE.Vector2(r, y));
  add(new THREE.LatheGeometry(blade, 48), M.rubber, 0, 0.55, 0, 0, 0, 0, hinge);
  for (let i = 0; i < 3; i++) add(new THREE.TorusGeometry(0.118, 0.008, 6, 32), M.caseDark, 0, 0.85 + i * 0.06, 0, Math.PI / 2, 0, 0, hinge);   // grip rings

  // ---------- 2. receiver, right, lying flat and shown larger than life so its parts read ----------
  const R = new THREE.Group(); R.position.set(1.55, 0.15, 0.55); R.rotation.set(0, -0.35, 0); R.scale.setScalar(1.55); scene.add(R);
  const th = 0.05, top = th / 2;
  add(rbox(1.1, th, 0.75, 0.02), M.pcb, 0, 0, 0, 0, 0, 0, R);
  add(rbox(0.5, 0.12, 0.42, 0.015), M.shield, -0.12, top + 0.06, -0.04, 0, 0, 0, R);          // shield can over the radio
  add(rbox(0.44, 0.005, 0.36, 0.01), M.tin, -0.12, top + 0.122, -0.04, 0, 0, 0, R);
  add(rbox(0.2, 0.05, 0.2, 0.01), M.chip, 0.3, top + 0.025, -0.15, 0, 0, 0, R);              // MCU
  for (let s = 0; s < 4; s++) for (let i = 0; i < 4; i++) {
    const g = new THREE.Group(); g.position.set(0.3, top, -0.15); g.rotation.y = (s * Math.PI) / 2; R.add(g);
    add(new THREE.BoxGeometry(0.022, 0.01, 0.04), M.tin, -0.06 + i * 0.04, 0.005, 0.115, 0, 0, 0, g);
  }
  for (let i = 0; i < 5; i++) {                                                                // SMD passives
    add(rbox(0.06, 0.03, 0.035, 0.006), M.ceramic, 0.2 + (i % 3) * 0.1, top + 0.015, 0.12 + Math.floor(i / 3) * 0.1, 0, 0, 0, R);
    for (const sx of [-1, 1]) add(rbox(0.014, 0.031, 0.036, 0.005), M.tin, 0.2 + (i % 3) * 0.1 + sx * 0.03, top + 0.015, 0.12 + Math.floor(i / 3) * 0.1, 0, 0, 0, R);
  }
  add(rbox(0.12, 0.05, 0.08, 0.02), M.lens, 0.42, top + 0.025, 0.28, 0, 0, 0, R);            // LED
  add(rbox(0.1, 0.02, 0.06, 0.01), M.led, 0.42, top + 0.052, 0.28, 0, 0, 0, R);
  add(rbox(0.14, 0.06, 0.14, 0.015), M.tin, -0.36, top + 0.03, 0.27, 0, 0, 0, R);            // bind button
  add(new THREE.CylinderGeometry(0.035, 0.035, 0.04, 16), M.chip, -0.36, top + 0.075, 0.27, 0, 0, 0, R);
  // four pads and wires on the right edge: 5 V, GND, TX, RX
  const wires = [M.wireA, M.wireD, M.wireB, M.wireC];
  for (let i = 0; i < 4; i++) {
    const z = -0.27 + i * 0.18;
    add(new THREE.BoxGeometry(0.1, 0.008, 0.11), M.gold, 0.49, top + 0.004, z, 0, 0, 0, R);
    add(new THREE.SphereGeometry(0.045, 16, 10), M.tin, 0.5, top + 0.02, z, 0, 0, 0, R).scale.set(1.2, 0.45, 1);
    tube([new THREE.Vector3(0.5, top + 0.03, z), new THREE.Vector3(0.75, top + 0.05, z + 0.02 * i), new THREE.Vector3(0.95, 0.0, z + 0.08 * i - 0.05),
      new THREE.Vector3(1.2, -0.02, z + 0.15 * i - 0.2)], 0.028, wires[i], R);
  }
  // U.FL on the left edge, coax pigtail, and the T-dipole lying on the bench
  add(rbox(0.1, 0.05, 0.1, 0.01), M.gold, -0.47, top + 0.025, -0.25, 0, 0, 0, R);
  add(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 20), M.gold, -0.47, top + 0.07, -0.25, 0, 0, 0, R);
  tube([new THREE.Vector3(-0.47, top + 0.1, -0.25), new THREE.Vector3(-0.65, top + 0.1, -0.35), new THREE.Vector3(-0.95, 0.02, -0.25),
    new THREE.Vector3(-1.25, 0.02, 0.1), new THREE.Vector3(-1.45, 0.02, 0.45)], 0.022, M.rubber, R);
  add(new THREE.CylinderGeometry(0.035, 0.035, 0.22, 16), M.shrink, -1.5, 0.025, 0.55, Math.PI / 2, 0, 0.45, R);   // feed point
  const feed = new THREE.Vector3(-1.55, 0.025, 0.66);
  for (const s of [-1, 1]) {                                                                      // the two whips, a T
    const len = 0.62;
    add(new THREE.CylinderGeometry(0.012, 0.012, len, 10), M.whip, feed.x + s * Math.cos(0.45) * len / 2, 0.025, feed.z - s * Math.sin(0.45) * len / 2, 0, 0.45, Math.PI / 2, R);
    add(new THREE.SphereGeometry(0.02, 10, 8), M.shrink, feed.x + s * Math.cos(0.45) * len, 0.025, feed.z - s * Math.sin(0.45) * len, 0, 0, 0, R);
  }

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

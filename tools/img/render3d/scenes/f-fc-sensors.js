// f-fc-sensors: a generic 30.5 mm flight controller stack — the ESC board below with its MOSFETs, capacitors and
// battery pads, nylon standoffs and soft-mount grommets, the flight controller above with the MCU, the IMU (gyro) at the
// centre, the barometer under a foam patch, a USB socket and rows of pads. No brand, no logo, no silkscreen text.
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export function build(THREE, aspect) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(17, aspect, 0.1, 100);
  camera.position.set(0.0, 4.0, 8.2); camera.lookAt(0.0, 0.4, 0.0);

  const std = (c, rough = 0.45, metal = 0.0) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
  const M = {
    pcb: new THREE.MeshPhysicalMaterial({ color: 0x55606c, roughness: 0.55, clearcoat: 0.8, clearcoatRoughness: 0.25 }),
    pcbDark: new THREE.MeshPhysicalMaterial({ color: 0x3b434c, roughness: 0.55, clearcoat: 0.8, clearcoatRoughness: 0.25 }),
    trace: std(0x7a8794, 0.4), gold: std(0xe0b866, 0.25, 0.95), tin: std(0xd8dade, 0.22, 0.95), chip: std(0x2c2f34, 0.35),
    ceramic: std(0x8f8676, 0.6), cap: std(0xb6bcc4, 0.3, 0.8), capTop: std(0x8a919a, 0.35, 0.8), nylon: std(0xd6d0c0, 0.55),
    tpu: std(0x6c7077, 0.75), foam: std(0x9aa0a8, 0.95), usb: std(0xc9ced6, 0.25, 0.9), led: std(0xffffff, 0.25), bolt: std(0x9aa1ab, 0.3, 0.9),
  };
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = scene) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  const rbox = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 3, r);
  const smd = (parent, x, y, z, rot, L = 0.12, W = 0.065, H = 0.045, body = M.ceramic) => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rot; parent.add(g);
    add(rbox(L * 0.62, H, W, 0.008), body, 0, H / 2, 0, 0, 0, 0, g);
    for (const s of [-1, 1]) add(rbox(L * 0.2, H * 1.02, W * 1.02, 0.008), M.tin, s * L * 0.4, H / 2, 0, 0, 0, 0, g);
  };
  const qfn = (parent, x, y, z, size, pins, h = 0.07) => {
    const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g);
    add(rbox(size, h, size, 0.012), M.chip, 0, h / 2, 0, 0, 0, 0, g);
    for (let s = 0; s < 4; s++) for (let i = 0; i < pins; i++) {
      const gg = new THREE.Group(); gg.rotation.y = (s * Math.PI) / 2; g.add(gg);
      add(new THREE.BoxGeometry(0.022, 0.012, 0.05), M.tin, -size * 0.4 + (i * size * 0.8) / (pins - 1), 0.006, size / 2 + 0.02, 0, 0, 0, gg);
    }
    add(new THREE.CylinderGeometry(0.02, 0.02, 0.005, 12), M.led, -size * 0.32, h + 0.002, -size * 0.32, 0, 0, 0, g);   // pin-1 dot
    return g;
  };
  // no visible ground: the mask is built from brightness, so anything but the objects must render black

  const S = new THREE.Group(); S.rotation.set(0, -1.05, 0); scene.add(S);
  const W = 1.95, T = 0.07;
  const holes = [[-0.76, -0.76], [0.76, -0.76], [-0.76, 0.76], [0.76, 0.76]];

  // ---------- ESC board (bottom) ----------
  const E = new THREE.Group(); E.position.y = 0.05; S.add(E);
  add(rbox(W + 0.25, T, W + 0.25, 0.12), M.pcbDark, 0, 0, 0, 0, 0, 0, E);
  const et = T / 2;
  for (let i = 0; i < 4; i++) {                                                      // a MOSFET pair and gate driver per motor
    const a = (i * Math.PI) / 2 + Math.PI / 4, cx = Math.sin(a) * 0.62, cz = Math.cos(a) * 0.62;
    for (const o of [-0.13, 0.13]) add(rbox(0.2, 0.05, 0.2, 0.01), M.chip, cx + Math.cos(a) * o, et + 0.025, cz - Math.sin(a) * o, 0, -a, 0, E);
    add(new THREE.BoxGeometry(0.3, 0.01, 0.12), M.gold, Math.sin(a) * 1.0, et + 0.005, Math.cos(a) * 1.0, 0, -a, 0, E);   // motor pads
  }
  qfn(E, 0, et, 0, 0.32, 6);
  add(new THREE.CylinderGeometry(0.32, 0.32, 0.4, 40), M.cap, 0, et + 0.2, -1.4, 0, 0, 0, E);          // low-ESR cap on the leads
  add(new THREE.CylinderGeometry(0.31, 0.31, 0.01, 40), M.capTop, 0, et + 0.405, -1.4, 0, 0, 0, E);
  for (const s of [-1, 1]) add(rbox(0.36, 0.03, 0.22, 0.02), M.gold, s * 0.3, et + 0.015, -1.08, 0, 0, 0, E);   // battery pads
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 12), M.tin, s * 0.2, et + 0.12, -1.25, Math.PI / 2 - 0.4, 0, 0, E);   // cap legs

  // standoffs and grommets
  for (const [x, z] of holes) {
    add(new THREE.CylinderGeometry(0.075, 0.075, 0.42, 6), M.nylon, x, 0.32, z, 0, 0, 0, S);
    add(new THREE.TorusGeometry(0.075, 0.035, 10, 24), M.tpu, x, 0.55, z, Math.PI / 2, 0, 0, S);
    add(new THREE.TorusGeometry(0.075, 0.035, 10, 24), M.tpu, x, 0.7, z, Math.PI / 2, 0, 0, S);
    add(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 6), M.nylon, x, 0.78, z, 0, 0, 0, S);
  }

  // ---------- flight controller (top) ----------
  const F = new THREE.Group(); F.position.y = 0.625; S.add(F);
  add(rbox(W, T, W, 0.12), M.pcb, 0, 0, 0, 0, 0, 0, F);
  const ft = T / 2;
  for (const [x, z, w, d, r] of [[0.2, 0.3, 0.9, 0.02, 0], [-0.35, -0.2, 0.02, 0.8, 0], [0.45, -0.45, 0.6, 0.02, 0.6], [-0.2, 0.55, 0.7, 0.02, -0.3]]) add(new THREE.BoxGeometry(w, 0.006, d), M.trace, x, ft + 0.003, z, 0, r, 0, F);
  qfn(F, 0.35, ft, -0.15, 0.5, 9, 0.08);                                             // MCU
  const imu = qfn(F, -0.12, ft, 0.22, 0.2, 4, 0.06);                                // IMU at the centre of the stack
  void imu;
  add(rbox(0.32, 0.12, 0.26, 0.04), M.foam, -0.45, ft + 0.06, -0.38, 0, 0, 0, F);    // barometer under foam
  for (let i = 0; i < 10; i++) smd(F, -0.75 + (i % 5) * 0.16, ft, 0.62 + Math.floor(i / 5) * 0.14, 0);
  for (let i = 0; i < 4; i++) smd(F, 0.72, ft, -0.55 + i * 0.15, Math.PI / 2, 0.16, 0.08, 0.06, M.ceramic);
  add(rbox(0.38, 0.14, 0.26, 0.03), M.usb, 0.0, ft + 0.07, -0.86, 0, 0, 0, F);       // USB-C socket at the edge
  for (const [x, z] of [[-0.62, -0.62], [0.62, 0.62]]) {                               // status LEDs
    add(rbox(0.07, 0.03, 0.05, 0.01), M.led, x, ft + 0.015, z, 0, 0, 0, F);
  }
  for (let side = 0; side < 2; side++) for (let i = 0; i < 7; i++) {                  // rows of solder pads along two edges
    const x = side ? 0.86 : -0.86, z = -0.55 + i * 0.17;
    add(rbox(0.11, 0.012, 0.11, 0.02), M.gold, x, ft + 0.006, z, 0, 0, 0, F);
  }
  for (const [x, z] of holes) add(new THREE.TorusGeometry(0.1, 0.03, 10, 24), M.tin, x, ft + 0.004, z, Math.PI / 2, 0, 0, F);
  // two stack bolts left in, nuts on top
  for (const [x, z] of holes.slice(0, 2)) {
    add(new THREE.CylinderGeometry(0.04, 0.04, 0.9, 12), M.bolt, x, 0.4, z, 0, 0, 0, S);
    add(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 6), M.bolt, x, 0.86, z, 0, 0, 0, S);
  }

  // light: a warm key from the upper left, a cool rim from behind, a soft fill, and a room reflection map for metal
  scene.add(new THREE.HemisphereLight(0xbfc8d6, 0x000000, 0.15));
  const key = new THREE.DirectionalLight(0xfff2e0, 3.4); key.position.set(-5, 8, 6); key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096); key.shadow.camera.left = -5; key.shadow.camera.right = 5; key.shadow.camera.top = 5; key.shadow.camera.bottom = -5;
  key.shadow.bias = -0.0003; key.shadow.normalBias = 0.01; key.shadow.radius = 3;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.45); fill.position.set(2, 1, 8); scene.add(fill);
  const rimL = new THREE.DirectionalLight(0x9fc4ff, 2.0); rimL.position.set(4, 4, -6); scene.add(rimL);
  return { scene, camera, exposure: 1.0, env: 0.55 };
}

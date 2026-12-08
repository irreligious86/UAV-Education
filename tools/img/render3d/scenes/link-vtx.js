// link-vtx: a generic analog video transmitter — a 20x20 board with a finned heatsink, SMD parts and traces, a
// tactile channel button and a two-digit band/channel display, power/video wires, an MMCX pigtail to a right-angle
// SMA, and a stubby circularly polarised antenna. No brand, no logo.
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export function build(THREE, aspect) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(19, aspect, 0.1, 100);
  camera.position.set(0.3, 5.4, 8.0); camera.lookAt(0.3, 0.55, 0.0);

  const std = (c, rough = 0.45, metal = 0.0) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
  const M = {
    pcb: new THREE.MeshPhysicalMaterial({ color: 0x55606c, roughness: 0.55, clearcoat: 0.8, clearcoatRoughness: 0.25 }),
    trace: new THREE.MeshPhysicalMaterial({ color: 0x7a8794, roughness: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.2 }),
    alu: std(0xd2d7de, 0.32, 0.85), aluDark: std(0x9aa1ab, 0.4, 0.8),
    gold: std(0xe0b866, 0.25, 0.95), tin: std(0xd8dade, 0.22, 0.95),
    chip: std(0x2c2f34, 0.35), ceramic: std(0x8f8676, 0.6), cap: std(0x9a8a6a, 0.55),
    plastic: std(0x3a3d43, 0.5), rubber: std(0x4a4d53, 0.7), shell: new THREE.MeshPhysicalMaterial({ color: 0x9aa0a8, roughness: 0.35, clearcoat: 0.5 }),
    seg: std(0xffffff, 0.3), segOff: std(0x2a2c30, 0.4), shrink: std(0x2f3237, 0.6),
    wireA: std(0xb9bcc2, 0.45), wireB: std(0x6c7077, 0.45), wireC: std(0x8e9299, 0.45), wireD: std(0x35383d, 0.45),
  };
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = scene) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  const rbox = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 3, r);
  // no visible ground: the mask is built from brightness, so anything but the objects must render black

  // ---------- 1. the board ----------
  const B = new THREE.Group(); B.position.set(-1.55, 0.2, 0.15); B.rotation.set(0, 0.35, 0); scene.add(B);
  const T = 0.08;                                                   // board thickness; top surface at y = T/2
  add(rbox(2.4, T, 2.4, 0.03), M.pcb, 0, 0, 0, 0, 0, 0, B);
  const top = T / 2;
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {     // mounting holes with tinned rings
    add(new THREE.TorusGeometry(0.105, 0.035, 10, 32), M.tin, x * 0.95, top + 0.005, z * 0.95, Math.PI / 2, 0, 0, B);
    add(new THREE.CylinderGeometry(0.07, 0.07, T + 0.01, 24), M.chip, x * 0.95, 0, z * 0.95, 0, 0, 0, B);
  }
  // traces: thin raised strips under the clear coat, running from the pads to the parts
  const traces = [[-0.7, 0.45, 0.6, 0.02, 0], [0.2, 0.75, 0.7, 0.02, 0], [0.85, 0.2, 0.02, 0.9, 0], [-0.3, -0.92, 0.8, 0.025, 0],
    [0.55, -0.6, 0.02, 0.7, 0], [-0.95, 0.0, 0.02, 1.2, 0], [0.62, 0.55, 0.35, 0.02, 0.4]];
  for (const [x, z, w, d, r] of traces) add(new THREE.BoxGeometry(w, 0.006, d), M.trace, x, top + 0.003, z, 0, r, 0, B);
  for (let i = 0; i < 26; i++) {                                    // vias
    const a = i * 2.4, rr = 0.6 + (i % 5) * 0.08;
    add(new THREE.CylinderGeometry(0.018, 0.018, 0.01, 10), M.tin, Math.cos(a) * rr * 1.2, top + 0.004, Math.sin(a) * rr * 1.15, 0, 0, 0, B);
  }

  // heatsink on a thermal pad, over the amplifier, back-left of the board
  const hx = -0.25, hz = -0.25;
  add(rbox(1.5, 0.03, 1.5, 0.01), M.plastic, hx, top + 0.015, hz, 0, 0, 0, B);
  add(rbox(1.45, 0.14, 1.45, 0.03), M.alu, hx, top + 0.1, hz, 0, 0, 0, B);
  for (let i = 0; i < 9; i++) add(rbox(0.065, 0.62, 1.4, 0.025), i % 2 ? M.alu : M.aluDark, hx - 0.66 + i * 0.165, top + 0.48, hz, 0, 0, 0, B);

  // SMD parts along the free edges: resistors and capacitors with tinned end caps, a QFN chip, a crystal can
  const smd = (x, z, rot, big) => {
    const g = new THREE.Group(); g.position.set(x, top, z); g.rotation.y = rot; B.add(g);
    const L = big ? 0.16 : 0.11, W = big ? 0.08 : 0.055, H = big ? 0.07 : 0.04;
    add(rbox(L * 0.62, H, W, 0.008), big ? M.cap : M.ceramic, 0, H / 2, 0, 0, 0, 0, g);
    for (const s of [-1, 1]) add(rbox(L * 0.2, H * 1.02, W * 1.02, 0.008), M.tin, s * L * 0.4, H / 2, 0, 0, 0, 0, g);
  };
  for (let i = 0; i < 7; i++) smd(0.75 + (i % 2) * 0.22, -1.0 + i * 0.27, Math.PI / 2, i % 3 === 0);
  for (let i = 0; i < 6; i++) smd(-0.95 + i * 0.22, 0.62, 0, i % 2 === 0);
  const qfn = new THREE.Group(); qfn.position.set(0.85, top, 0.75); B.add(qfn);
  add(rbox(0.32, 0.07, 0.32, 0.01), M.chip, 0, 0.035, 0, 0, 0, 0, qfn);
  for (let s = 0; s < 4; s++) for (let i = 0; i < 5; i++) {
    const g = new THREE.Group(); g.rotation.y = (s * Math.PI) / 2; qfn.add(g);
    add(new THREE.BoxGeometry(0.03, 0.012, 0.05), M.tin, -0.1 + i * 0.05, 0.006, 0.18, 0, 0, 0, g);
  }
  add(new THREE.CylinderGeometry(0.02, 0.02, 0.005, 12), M.seg, -0.1, 0.072, -0.1, 0, 0, 0, qfn);   // pin-1 dot
  add(rbox(0.26, 0.09, 0.12, 0.04), M.tin, 0.35, top + 0.045, 0.95, 0, 0, 0, B);                       // crystal

  // band/channel display: two 7-segment digits, lit "E" and "4" as the lesson's example, unlit segments dim
  add(rbox(0.46, 0.07, 0.28, 0.015), M.plastic, -0.55, top + 0.035, 0.98, 0, 0, 0, B);
  const segs = { a: [0, -0.075, 0.1, 0.022], b: [0.055, -0.037, 0.022, 0.065], c: [0.055, 0.037, 0.022, 0.065],
    d: [0, 0.075, 0.1, 0.022], e: [-0.055, 0.037, 0.022, 0.065], f: [-0.055, -0.037, 0.022, 0.065], g: [0, 0, 0.1, 0.022] };
  const lit = ["adefg", "bcfg"];
  for (let d = 0; d < 2; d++) for (const [k, [dx, dz, w, h]] of Object.entries(segs)) {
    add(new THREE.BoxGeometry(w, 0.008, h), lit[d].includes(k) ? M.seg : M.segOff, -0.65 + d * 0.2 + dx, top + 0.074, 0.98 + dz, 0, 0, 0, B);
  }
  // tactile button: square body, round plunger
  add(rbox(0.26, 0.09, 0.26, 0.02), M.tin, 0.05, top + 0.045, 0.98, 0, 0, 0, B);
  add(new THREE.CylinderGeometry(0.075, 0.08, 0.1, 28), M.plastic, 0.05, top + 0.14, 0.98, 0, 0, 0, B);

  // wire pads on the back edge with four soldered wires running off the board
  const wires = [M.wireA, M.wireB, M.wireC, M.wireD];
  for (let i = 0; i < 4; i++) {
    const x = -0.75 + i * 0.32;
    add(new THREE.BoxGeometry(0.16, 0.01, 0.2), M.gold, x, top + 0.005, -1.08, 0, 0, 0, B);
    add(new THREE.SphereGeometry(0.06, 16, 10), M.tin, x, top + 0.03, -1.1, 0, 0, 0, B).scale.set(1, 0.5, 1.2);
    const pts = [new THREE.Vector3(x, top + 0.05, -1.1), new THREE.Vector3(x - 0.05 * i, top + 0.08, -1.5),
      new THREE.Vector3(x - 0.2 - 0.08 * i, 0.0, -2.0 - 0.05 * i), new THREE.Vector3(x - 0.5 - 0.15 * i, -0.05, -2.5)];
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.045, 12), wires[i], 0, 0, 0, 0, 0, 0, B);
  }

  // MMCX socket on the right edge
  add(rbox(0.24, 0.1, 0.24, 0.015), M.gold, 1.05, top + 0.05, 0.25, 0, 0, 0, B);
  add(new THREE.CylinderGeometry(0.075, 0.075, 0.16, 24), M.gold, 1.05, top + 0.18, 0.25, 0, 0, 0, B);
  add(new THREE.TorusGeometry(0.08, 0.015, 8, 24), M.tin, 1.05, top + 0.24, 0.25, Math.PI / 2, 0, 0, B);

  // ---------- 2. pigtail and right-angle SMA ----------
  B.updateMatrixWorld();
  const plug = new THREE.Vector3(1.05, top + 0.3, 0.25).applyMatrix4(B.matrixWorld);
  add(new THREE.CylinderGeometry(0.09, 0.09, 0.22, 24), M.gold, plug.x, plug.y, plug.z);                 // MMCX plug
  add(new THREE.CylinderGeometry(0.07, 0.07, 0.25, 20), M.shrink, plug.x, plug.y + 0.2, plug.z);          // strain relief
  const smaY = 0.38, smaX = 1.85, smaZ = 0.75;
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(plug.x, plug.y + 0.32, plug.z), new THREE.Vector3(plug.x + 0.15, plug.y + 0.25, plug.z + 0.35),
    new THREE.Vector3(0.6, 0.14, 1.3), new THREE.Vector3(1.3, 0.16, 1.15), new THREE.Vector3(smaX - 0.35, smaY, smaZ)]);
  add(new THREE.TubeGeometry(curve, 120, 0.048, 14), M.rubber, 0, 0, 0);
  add(new THREE.CylinderGeometry(0.075, 0.075, 0.3, 20), M.shrink, smaX - 0.28, smaY, smaZ, 0, 0, Math.PI / 2);
  add(new THREE.CylinderGeometry(0.21, 0.21, 0.24, 6), M.gold, smaX, smaY, smaZ, 0, 0, Math.PI / 2);      // hex nut
  for (let i = 0; i < 6; i++) add(new THREE.TorusGeometry(0.135, 0.022, 8, 28), M.gold, smaX + 0.16 + i * 0.05, smaY, smaZ, 0, Math.PI / 2, 0);   // thread
  const ax = smaX + 0.62;
  add(new THREE.CylinderGeometry(0.15, 0.15, 0.3, 28), M.gold, smaX + 0.48, smaY, smaZ, 0, 0, Math.PI / 2);
  add(new THREE.SphereGeometry(0.16, 24, 16), M.gold, ax, smaY, smaZ);                                     // the elbow
  add(new THREE.CylinderGeometry(0.15, 0.15, 0.3, 28), M.gold, ax, smaY + 0.16, smaZ);

  // ---------- 3. the antenna ----------
  add(new THREE.CylinderGeometry(0.09, 0.12, 0.35, 24), M.rubber, ax, smaY + 0.45, smaZ);                  // boot
  add(new THREE.CylinderGeometry(0.06, 0.06, 0.75, 20), M.plastic, ax, smaY + 0.95, smaZ);                 // stem
  const pts = [];                                                                                           // pagoda profile
  const steps = [[0.0, 0.0], [0.42, 0.02], [0.44, 0.07], [0.33, 0.13], [0.37, 0.2], [0.39, 0.25], [0.29, 0.31], [0.32, 0.38],
    [0.34, 0.43], [0.24, 0.49], [0.26, 0.55], [0.22, 0.62], [0.12, 0.68], [0.0, 0.7]];
  for (const [r, y] of steps) pts.push(new THREE.Vector2(r, y));
  add(new THREE.LatheGeometry(pts, 64), M.shell, ax, smaY + 1.3, smaZ);

  // light: a warm key from the upper left, a cool rim from behind, a soft fill, and a room reflection map for metal
  scene.add(new THREE.HemisphereLight(0xbfc8d6, 0x000000, 0.15));
  const key = new THREE.DirectionalLight(0xfff2e0, 3.4); key.position.set(-5, 8, 6); key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096); key.shadow.camera.left = -6; key.shadow.camera.right = 6; key.shadow.camera.top = 5; key.shadow.camera.bottom = -5;
  key.shadow.bias = -0.0003; key.shadow.normalBias = 0.01; key.shadow.radius = 3;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.5); fill.position.set(2, 1, 8); scene.add(fill);
  const rimL = new THREE.DirectionalLight(0x9fc4ff, 2.0); rimL.position.set(4, 4, -6); scene.add(rimL);
  return { scene, camera, exposure: 1.05, env: 0.55 };
}

// bf-intro: the heart of a Betaflight quad — a 30.5 mm flight-controller stack (4-in-1 ESC below, FC on top with an
// MCU, gyro, USB-C socket and solder pads) on rubber grommets, a USB-C cable plugged in, and a 5" quad behind it.
// Generic: no brand, no logos.
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export function build(THREE, aspect) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(26, aspect, 0.1, 100);
  camera.position.set(0.4, 5.4, 7.8); camera.lookAt(0.2, 0.55, 0.0);

  const std = (c, rough = 0.45, metal = 0.0) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
  const M = {
    pcb: new THREE.MeshPhysicalMaterial({ color: 0x3a3f46, roughness: 0.4, clearcoat: 0.8 }), pcb2: new THREE.MeshPhysicalMaterial({ color: 0x50565e, roughness: 0.4, clearcoat: 0.7 }),
    chip: std(0x1c1e22, 0.35), pad: std(0xd8dce2, 0.2, 0.95), cap: std(0xa8aeb6, 0.4), fet: std(0x2a2d32, 0.4),
    grom: std(0x2c2f34, 0.95), screw: std(0xd0d4da, 0.25, 0.9), usb: std(0xc9ced6, 0.22, 0.95), cable: std(0x3a3d43, 0.6), plug: std(0x5a6068, 0.5),
    carbon: new THREE.MeshPhysicalMaterial({ color: 0x4a4f56, roughness: 0.38, clearcoat: 0.9 }), motor: std(0xc9ced6, 0.28, 0.9), bell: std(0x9aa1ab, 0.32, 0.85),
    prop: new THREE.MeshPhysicalMaterial({ color: 0x6f7680, roughness: 0.3, clearcoat: 0.6, transparent: true, opacity: 0.9 }),
  };
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = scene) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  const rbox = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 3, r);
  // no visible ground: the mask is built from brightness, so anything but the objects must render black

  // the stack, large, front-left of centre
  const S = new THREE.Group(); S.position.set(-0.9, 0, 0.6); S.rotation.y = 0.5; scene.add(S);
  const W = 1.9, H = 1.9;
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    add(new THREE.CylinderGeometry(0.06, 0.06, 0.9, 16), M.screw, sx * 0.76, 0.45, sz * 0.76, 0, 0, 0, S);
    for (const y of [0.18, 0.62]) add(new THREE.TorusGeometry(0.1, 0.05, 10, 20), M.grom, sx * 0.76, y, sz * 0.76, Math.PI / 2, 0, 0, S);
  }
  // 4-in-1 ESC
  add(rbox(W, 0.06, H, 0.06), M.pcb2, 0, 0.18, 0, 0, 0, 0, S);
  for (let q = 0; q < 4; q++) for (let k = 0; k < 3; k++) add(rbox(0.2, 0.06, 0.24, 0.01), M.fet, -0.55 + q * 0.37, 0.24, -0.45 + k * 0.32, 0, 0, 0, S);
  for (let k = 0; k < 6; k++) add(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 16), M.cap, 0.75, 0.29, -0.4 + k * 0.16, 0, 0, 0, S);
  for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) add(rbox(0.14, 0.02, 0.2, 0.01), M.pad, sx * 0.88, 0.215, -0.3 + k * 0.3, 0, 0, 0, S);
  // FC
  add(rbox(W, 0.06, H, 0.06), M.pcb, 0, 0.62, 0, 0, 0, 0, S);
  add(rbox(0.5, 0.06, 0.5, 0.02), M.chip, 0, 0.68, 0, 0, Math.PI / 4, 0, S);
  add(rbox(0.18, 0.05, 0.18, 0.01), M.chip, 0.45, 0.67, -0.4, 0, 0, 0, S);
  add(rbox(0.3, 0.05, 0.16, 0.01), M.chip, -0.45, 0.67, 0.45, 0, 0, 0, S);
  for (let k = 0; k < 8; k++) add(rbox(0.1, 0.02, 0.14, 0.01), M.pad, -0.6 + k * 0.17, 0.655, 0.82, 0, 0, 0, S);
  for (let k = 0; k < 8; k++) add(rbox(0.1, 0.02, 0.14, 0.01), M.pad, -0.6 + k * 0.17, 0.655, -0.82, 0, 0, 0, S);
  for (let k = 0; k < 4; k++) add(rbox(0.07, 0.03, 0.05, 0.005), M.cap, -0.3 + k * 0.2, 0.67, -0.35, 0, 0, 0, S);
  add(rbox(0.36, 0.12, 0.26, 0.04), M.usb, -0.95, 0.72, 0.0, 0, 0, 0, S);   // USB-C socket on the edge
  // USB-C plug and cable leaving to the left
  add(rbox(0.5, 0.2, 0.34, 0.06), M.plug, -1.35, 0.72, 0.0, 0, 0, 0, S);
  const cab = new THREE.CatmullRomCurve3([new THREE.Vector3(-1.6, 0.72, 0), new THREE.Vector3(-2.2, 0.55, 0.2), new THREE.Vector3(-2.7, 0.1, 0.7), new THREE.Vector3(-3.1, 0.05, 1.5)]);
  add(new THREE.TubeGeometry(cab, 48, 0.07, 10), M.cable, 0, 0, 0, 0, 0, 0, S);

  // 5" quad behind, right
  const Q = new THREE.Group(); Q.position.set(2.0, 0.05, -1.2); Q.rotation.y = 0.3; scene.add(Q);
  for (let i = 0; i < 2; i++) add(rbox(3.2, 0.08, 0.26, 0.03), M.carbon, 0, 0, 0, 0, Math.PI / 4 + (i * Math.PI) / 2, 0, Q);
  add(rbox(1.0, 0.06, 1.4, 0.06), M.carbon, 0, 0.42, 0, 0, 0, 0, Q);
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 10), M.screw, sx * 0.4, 0.22, sz * 0.55, 0, 0, 0, Q);
    add(new THREE.CylinderGeometry(0.19, 0.19, 0.09, 24), M.motor, sx * 1.13, 0.09, sz * 1.13, 0, 0, 0, Q);
    add(new THREE.CylinderGeometry(0.2, 0.19, 0.2, 24), M.bell, sx * 1.13, 0.24, sz * 1.13, 0, 0, 0, Q);
    for (const a of [0, Math.PI]) add(rbox(0.75, 0.02, 0.11, 0.04), M.prop, sx * 1.13 + Math.cos(a + sx * sz) * 0.38, 0.38, sz * 1.13 + Math.sin(a + sx * sz) * 0.38, 0, -(a + sx * sz), 0.08, Q);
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

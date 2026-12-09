// f-physics: a complete 5" quad in a hover, tilted a little forward — four motors with their props shown as spinning
// discs (a faint disc with two blade ghosts each), a battery strapped on top, a camera in front and an antenna behind.
// The pose is the lesson's point: thrust along the motor axes, the whole aircraft tilts to move. Generic: no brand.
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export function build(THREE, aspect) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(25, aspect, 0.1, 100);
  camera.position.set(0.0, 3.6, 9.0); camera.lookAt(0.0, 1.0, 0.0);

  const std = (c, rough = 0.45, metal = 0.0) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
  const M = {
    carbon: new THREE.MeshPhysicalMaterial({ color: 0x3c4148, roughness: 0.38, clearcoat: 0.9, clearcoatRoughness: 0.12 }),
    motor: std(0xc9ced6, 0.28, 0.9), bell: std(0x9aa1ab, 0.32, 0.85), strap: std(0x4a4e55, 0.9),
    battery: new THREE.MeshPhysicalMaterial({ color: 0x7d848d, roughness: 0.32, clearcoat: 0.9 }), label: new THREE.MeshPhysicalMaterial({ color: 0xa9afb7, roughness: 0.4, clearcoat: 0.6 }),
    cam: std(0x2c2f34, 0.5), glass: new THREE.MeshPhysicalMaterial({ color: 0x1b1e22, roughness: 0.05, clearcoat: 1 }), tpu: std(0x8a8f96, 0.7),
    disc: new THREE.MeshStandardMaterial({ color: 0xd6dbe2, roughness: 0.6, transparent: true, opacity: 0.28, depthWrite: false }),
    blade: new THREE.MeshStandardMaterial({ color: 0xe6e9ee, roughness: 0.5, transparent: true, opacity: 0.55, depthWrite: false }),
    alu: std(0xc9ced6, 0.28, 0.9), lead: std(0x6c7077, 0.6),
  };
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = scene) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = !mat.transparent; m.receiveShadow = true; parent.add(m); return m;
  };
  const rbox = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 3, r);
  // no visible ground: the mask is built from brightness, so anything but the objects must render black

  const Q = new THREE.Group(); Q.position.set(0, 1.0, 0); Q.rotation.order = "YXZ"; Q.rotation.set(-0.16, Math.PI - 0.55, 0.04); scene.add(Q);
  // frame: two crossed arms and the centre plates
  for (let i = 0; i < 2; i++) add(rbox(4.2, 0.09, 0.32, 0.05), M.carbon, 0, 0, 0, 0, Math.PI / 4 + (i * Math.PI) / 2, 0, Q);
  add(rbox(1.0, 0.07, 1.6, 0.1), M.carbon, 0, -0.08, 0, 0, 0, 0, Q);
  add(rbox(1.0, 0.07, 1.5, 0.1), M.carbon, 0, 0.52, 0, 0, 0, 0, Q);
  for (const [x, z] of [[-0.4, -0.65], [0.4, -0.65], [-0.4, 0.65], [0.4, 0.65]]) add(new THREE.CylinderGeometry(0.05, 0.05, 0.55, 6), M.alu, x, 0.24, z, 0, 0, 0, Q);
  // motors and spinning props at the arm tips
  const r = 2.1 / Math.SQRT2 * Math.SQRT2 * 0.71;
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const x = sx * r, z = sz * r;
    add(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 32), M.motor, x, 0.1, z, 0, 0, 0, Q);       // stator base
    add(new THREE.CylinderGeometry(0.21, 0.2, 0.22, 32), M.bell, x, 0.26, z, 0, 0, 0, Q);       // bell
    for (let k = 0; k < 6; k++) add(new THREE.BoxGeometry(0.02, 0.15, 0.05), M.motor, x + Math.cos(k) * 0.21, 0.26, z + Math.sin(k) * 0.21, 0, -k, 0, Q);   // bell vents
    add(new THREE.CylinderGeometry(0.06, 0.06, 0.2, 16), M.alu, x, 0.52, z, 0, 0, 0, Q);         // shaft and nut
    add(new THREE.CylinderGeometry(1.25, 1.25, 0.01, 64), M.disc, x, 0.56, z, 0, 0, 0, Q);       // prop disc
    for (let b = 0; b < 3; b++) add(rbox(1.15, 0.012, 0.16, 0.02), M.blade, x + Math.cos(b * 2.09 + sx) * 0.58, 0.57, z + Math.sin(b * 2.09 + sx) * 0.58, 0, -(b * 2.09 + sx), 0, Q);
  }
  // battery strapped on top
  add(rbox(0.85, 0.55, 1.55, 0.1), M.battery, 0, 0.84, 0.05, 0, 0, 0, Q);
  add(rbox(0.86, 0.33, 0.9, 0.05), M.label, 0, 0.84, 0.1, 0, 0, 0, Q);
  for (const z of [-0.4, 0.45]) add(rbox(0.9, 0.6, 0.12, 0.03), M.strap, 0, 0.83, z, 0, 0, 0, Q);
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 12), M.lead, s * 0.18, 0.84, -0.95, Math.PI / 2 - 0.5, 0, 0, Q);
  // camera between the plates at the front, antenna at the back
  add(rbox(0.42, 0.42, 0.4, 0.06), M.cam, 0, 0.23, -0.85, -0.35, 0, 0, Q);
  add(new THREE.CylinderGeometry(0.14, 0.14, 0.16, 28), M.glass, 0, 0.27, -1.08, Math.PI / 2 - 0.35, 0, 0, Q);
  add(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 10), M.tpu, 0, 0.6, 1.0, 0.6, 0, 0, Q);
  add(new THREE.SphereGeometry(0.07, 14, 10), M.tpu, 0, 0.9, 1.2, 0, 0, 0, Q);

  // light: a warm key from the upper left, a cool rim from behind, a soft fill, and a room reflection map
  scene.add(new THREE.HemisphereLight(0xbfc8d6, 0x000000, 0.2));
  const key = new THREE.DirectionalLight(0xfff2e0, 3.4); key.position.set(-5, 8, 6); key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096); key.shadow.camera.left = -5; key.shadow.camera.right = 5; key.shadow.camera.top = 5; key.shadow.camera.bottom = -5;
  key.shadow.bias = -0.0003; key.shadow.normalBias = 0.01; key.shadow.radius = 3;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.55); fill.position.set(2, 1, 8); scene.add(fill);
  const rimL = new THREE.DirectionalLight(0x9fc4ff, 2.2); rimL.position.set(4, 4, -6); scene.add(rimL);
  return { scene, camera, exposure: 1.05, env: 0.6 };
}

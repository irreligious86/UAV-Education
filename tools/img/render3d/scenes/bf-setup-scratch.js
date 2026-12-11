// bf-setup-scratch: the first power-up on the bench — a fresh 5" quad with its props laid off to the side, a pack
// connected through an inline smoke stopper (a fuse block with a bulb), and a USB-C cable to the configurator.
// Generic: no brand.
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export function build(THREE, aspect) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(26, aspect, 0.1, 100);
  camera.position.set(0.3, 5.6, 7.9); camera.lookAt(0.1, 0.35, 0.1);

  const std = (c, rough = 0.45, metal = 0.0) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
  const M = {
    carbon: new THREE.MeshPhysicalMaterial({ color: 0x4a4f56, roughness: 0.38, clearcoat: 0.9 }), motor: std(0xc9ced6, 0.28, 0.9), bell: std(0x9aa1ab, 0.32, 0.85),
    pcb: new THREE.MeshPhysicalMaterial({ color: 0x3a3f46, roughness: 0.4, clearcoat: 0.8 }), chip: std(0x1c1e22, 0.35), screw: std(0xd0d4da, 0.25, 0.9),
    prop: new THREE.MeshPhysicalMaterial({ color: 0x8a9099, roughness: 0.3, clearcoat: 0.6 }), battery: new THREE.MeshPhysicalMaterial({ color: 0x9aa0a8, roughness: 0.32, clearcoat: 0.9 }),
    label: new THREE.MeshPhysicalMaterial({ color: 0xc4c9cf, roughness: 0.4, clearcoat: 0.6 }), wire: std(0x3a3d43, 0.6), plug: std(0xb0a070, 0.45, 0.2),
    box: new THREE.MeshPhysicalMaterial({ color: 0x6f7680, roughness: 0.45, clearcoat: 0.4 }), glass: new THREE.MeshPhysicalMaterial({ color: 0xd8dde4, roughness: 0.05, transmission: 0.6, thickness: 0.2 }),
    filament: std(0xffffff, 0.4, 0.6), strap: std(0x2c2f34, 0.95),
  };
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = scene) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  const rbox = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 3, r);
  // no visible ground: the mask is built from brightness, so anything but the objects must render black

  // quad, centre, no props
  const Q = new THREE.Group(); Q.position.set(-0.4, 0.05, -0.2); Q.rotation.y = 0.35; scene.add(Q);
  for (let i = 0; i < 2; i++) add(rbox(3.0, 0.08, 0.26, 0.03), M.carbon, 0, 0, 0, 0, Math.PI / 4 + (i * Math.PI) / 2, 0, Q);
  add(rbox(1.0, 0.06, 1.4, 0.06), M.carbon, 0, 0.42, 0, 0, 0, 0, Q);
  add(rbox(0.6, 0.04, 0.6, 0.02), M.pcb, 0, 0.2, 0, 0, Math.PI / 4, 0, Q);
  add(rbox(0.18, 0.04, 0.18, 0.01), M.chip, 0, 0.24, 0, 0, Math.PI / 4, 0, Q);
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 10), M.screw, sx * 0.4, 0.22, sz * 0.55, 0, 0, 0, Q);
    add(new THREE.CylinderGeometry(0.18, 0.18, 0.09, 24), M.motor, sx * 1.06, 0.09, sz * 1.06, 0, 0, 0, Q);
    add(new THREE.CylinderGeometry(0.19, 0.18, 0.2, 24), M.bell, sx * 1.06, 0.24, sz * 1.06, 0, 0, 0, Q);
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.14, 12), M.screw, sx * 1.06, 0.41, sz * 1.06, 0, 0, 0, Q);   // bare shaft: props are off
  }
  // battery lead from the quad
  const lead = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.2, 0.42, 0.7), new THREE.Vector3(0.3, 0.25, 1.4), new THREE.Vector3(0.9, 0.1, 1.6), new THREE.Vector3(1.25, 0.1, 1.55)]);
  add(new THREE.TubeGeometry(lead, 40, 0.05, 10), M.wire, 0, 0, 0, 0, 0, 0, Q);

  // smoke stopper, front right: a small box with a bulb, plugs on both sides
  const S = new THREE.Group(); S.position.set(1.35, 0.12, 1.25); S.rotation.y = 0.15; scene.add(S);
  add(rbox(0.7, 0.24, 0.42, 0.05), M.box, 0, 0, 0, 0, 0, 0, S);
  add(new THREE.SphereGeometry(0.16, 24, 16), M.glass, 0, 0.22, 0, 0, 0, 0, S);
  add(new THREE.CylinderGeometry(0.11, 0.12, 0.08, 20), M.screw, 0, 0.1, 0, 0, 0, 0, S);
  add(new THREE.TorusGeometry(0.05, 0.008, 6, 16), M.filament, 0, 0.22, 0, 0, 0, 0, S);
  for (const s of [-1, 1]) add(rbox(0.22, 0.14, 0.2, 0.03), M.plug, s * 0.46, 0, 0, 0, 0, 0, S);

  // pack, right
  const B = new THREE.Group(); B.position.set(2.75, 0, 0.6); B.rotation.y = -0.4; scene.add(B);
  add(rbox(0.7, 0.42, 1.4, 0.06), M.battery, 0, 0.21, 0, 0, 0, 0, B);
  add(rbox(0.71, 0.24, 1.0, 0.04), M.label, 0, 0.21, 0, 0, 0, 0, B);
  add(rbox(0.72, 0.05, 0.12, 0.02), M.strap, 0, 0.21, 0.4, 0, 0, 0, B);
  const pl = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.2, 0.3, 0.7), new THREE.Vector3(-0.5, 0.15, 0.95), new THREE.Vector3(-0.95, 0.1, 0.9)]);
  add(new THREE.TubeGeometry(pl, 30, 0.05, 10), M.wire, 0, 0, 0, 0, 0, 0, B);

  // props laid off to the side, front left
  const P = new THREE.Group(); P.position.set(-2.6, 0.03, 1.2); scene.add(P);
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Group(); g.position.set((i % 2) * 0.9, i * 0.004, Math.floor(i / 2) * 0.75); g.rotation.y = 0.4 + i * 0.7; P.add(g);
    add(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 16), M.prop, 0, 0.04, 0, 0, 0, 0, g);
    for (const a of [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3]) add(rbox(0.42, 0.02, 0.11, 0.04), M.prop, Math.cos(a) * 0.25, 0.04, Math.sin(a) * 0.25, 0, -a, 0.1, g);
  }

  // USB cable from the FC to the back left
  const cab = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.8, 0.25, -0.4), new THREE.Vector3(-1.5, 0.1, -0.7), new THREE.Vector3(-2.4, 0.05, -0.6), new THREE.Vector3(-3.3, 0.05, -1.0)]);
  add(new THREE.TubeGeometry(cab, 40, 0.04, 8), M.wire, 0, 0, 0);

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

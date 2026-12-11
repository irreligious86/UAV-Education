// bf-ports: the UARTs as physical wires — a flight controller in the middle, and three peripherals wired to its
// edge pads by thin multi-wire looms: a receiver with a T antenna, a GPS puck with a ceramic patch, and a VTX with
// a stubby antenna. Generic: no brand, no text.
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export function build(THREE, aspect) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(22, aspect, 0.1, 100);
  camera.position.set(0.2, 6.0, 7.4); camera.lookAt(0.1, 0.2, 0.1);

  const std = (c, rough = 0.45, metal = 0.0) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
  const M = {
    pcb: new THREE.MeshPhysicalMaterial({ color: 0x3a3f46, roughness: 0.4, clearcoat: 0.8 }), pcb2: new THREE.MeshPhysicalMaterial({ color: 0x50565e, roughness: 0.4, clearcoat: 0.7 }),
    chip: std(0x1c1e22, 0.35), pad: std(0xd8dce2, 0.2, 0.95), shrink: std(0x6f7680, 0.6), wireA: std(0x2c2f34, 0.6), wireB: std(0x8a9099, 0.5), wireC: std(0xb9bec5, 0.5),
    patch: std(0xc9ced6, 0.5), puck: new THREE.MeshPhysicalMaterial({ color: 0x5a6068, roughness: 0.4, clearcoat: 0.6 }), ant: std(0x3a3d43, 0.6), sma: std(0xd0c08a, 0.3, 0.8),
    grom: std(0x2c2f34, 0.95),
  };
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = scene) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  const rbox = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 3, r);
  const loom = (pts, n = 3) => {   // n thin wires side by side along a path
    const mats = [M.wireA, M.wireB, M.wireC, M.wireA];
    for (let k = 0; k < n; k++) {
      const off = (k - (n - 1) / 2) * 0.05;
      const c = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x + off * 0.6, y, z + off)));
      add(new THREE.TubeGeometry(c, 48, 0.02, 8), mats[k], 0, 0, 0);
    }
  };
  // no visible ground: the mask is built from brightness, so anything but the objects must render black

  // flight controller, centre
  const F = new THREE.Group(); F.position.set(0, 0.06, 0.2); F.rotation.y = 0.3; scene.add(F);
  add(rbox(1.7, 0.06, 1.7, 0.07), M.pcb, 0, 0, 0, 0, 0, 0, F);
  add(rbox(0.46, 0.06, 0.46, 0.02), M.chip, 0, 0.06, 0, 0, Math.PI / 4, 0, F);
  add(rbox(0.16, 0.05, 0.16, 0.01), M.chip, 0.42, 0.05, -0.42, 0, 0, 0, F);
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) add(new THREE.TorusGeometry(0.1, 0.045, 8, 20), M.grom, sx * 0.68, 0.04, sz * 0.68, Math.PI / 2, 0, 0, F);
  for (let k = 0; k < 6; k++) { add(rbox(0.09, 0.02, 0.13, 0.01), M.pad, -0.4 + k * 0.16, 0.035, 0.74, 0, 0, 0, F); add(rbox(0.09, 0.02, 0.13, 0.01), M.pad, -0.4 + k * 0.16, 0.035, -0.74, 0, 0, 0, F); }
  for (let k = 0; k < 4; k++) add(rbox(0.13, 0.02, 0.09, 0.01), M.pad, -0.74, 0.035, -0.25 + k * 0.16, 0, 0, 0, F);

  // receiver, left: small board in shrink with a T antenna
  const R = new THREE.Group(); R.position.set(-2.7, 0.08, 0.9); R.rotation.y = 0.5; scene.add(R);
  add(rbox(0.5, 0.14, 0.34, 0.05), M.shrink, 0, 0, 0, 0, 0, 0, R);
  add(new THREE.CylinderGeometry(0.025, 0.025, 0.7, 10), M.ant, -0.55, 0.02, 0, 0, 0, Math.PI / 2, R);
  add(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 10), M.ant, -0.9, 0.02, 0, Math.PI / 2, 0, 0, R);
  loom([[-0.95, 0.1, 0.35], [-1.6, 0.06, 0.6], [-2.2, 0.08, 0.75], [-2.45, 0.1, 0.8]], 4);

  // GPS puck, back right
  const G = new THREE.Group(); G.position.set(2.3, 0.06, -1.1); scene.add(G);
  add(rbox(0.9, 0.12, 0.9, 0.14), M.puck, 0, 0, 0, 0, 0.2, 0, G);
  add(rbox(0.5, 0.06, 0.5, 0.04), M.patch, 0, 0.09, 0, 0, 0.2, 0, G);
  add(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 16), M.pad, 0, 0.13, 0, 0, 0, 0, G);
  loom([[0.55, 0.1, -0.45], [1.1, 0.06, -0.8], [1.6, 0.06, -1.0], [1.85, 0.08, -1.1]], 4);

  // VTX, front right, with an SMA and a stubby antenna
  const V = new THREE.Group(); V.position.set(2.2, 0.08, 1.4); V.rotation.y = -0.4; scene.add(V);
  add(rbox(0.8, 0.1, 0.8, 0.06), M.pcb2, 0, 0, 0, 0, 0, 0, V);
  add(rbox(0.4, 0.08, 0.4, 0.03), M.chip, 0, 0.08, 0, 0, 0, 0, V);
  add(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 12), M.sma, 0.5, 0.06, 0, 0, 0, Math.PI / 2, V);
  add(new THREE.CylinderGeometry(0.09, 0.07, 0.5, 14), M.ant, 0.85, 0.06, 0, 0, 0, Math.PI / 2, V);
  loom([[0.7, 0.1, 0.85], [1.2, 0.06, 1.15], [1.6, 0.06, 1.35], [1.85, 0.08, 1.45]], 3);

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

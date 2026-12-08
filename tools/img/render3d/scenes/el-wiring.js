// el-wiring: the bench of the wiring lesson — an XT60-style plug and socket pulled apart on their silicone leads with
// heat shrink over the solder cups, a small six-pin locking connector with its thin wires, a stripped and tinned wire
// end, and a soldering iron resting with its tip in front. Generic: no brand, no marking.
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export function build(THREE, aspect) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(27, aspect, 0.1, 100);
  camera.position.set(0.0, 6.0, 8.6); camera.lookAt(0.0, 0.4, 0.2);

  const std = (c, rough = 0.45, metal = 0.0) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
  const M = {
    nylon: std(0xc4b48a, 0.48), nylonDark: std(0x8f8466, 0.5), gold: std(0xe0b866, 0.25, 0.95), tin: std(0xdadde2, 0.18, 0.95),
    copper: std(0xc98f62, 0.3, 0.9), leadR: std(0x9a9ea5, 0.62), leadB: std(0x3a3d42, 0.62),
    shrinkR: new THREE.MeshPhysicalMaterial({ color: 0x8c9097, roughness: 0.5, clearcoat: 0.3 }), shrinkB: new THREE.MeshPhysicalMaterial({ color: 0x2f3237, roughness: 0.5, clearcoat: 0.3 }),
    gh: std(0xe8e8e8, 0.45), wireA: std(0xb9bcc2, 0.45), wireB: std(0x6c7077, 0.45), wireC: std(0x8e9299, 0.45), wireD: std(0x35383d, 0.45),
    steel: std(0xcfd4db, 0.22, 0.95), grip: std(0x3c3f45, 0.85), body: new THREE.MeshPhysicalMaterial({ color: 0x7d848d, roughness: 0.4, clearcoat: 0.4 }),
  };
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = scene) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  const rbox = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 4, r);
  const tube = (pts, r, mat) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, r, 14), mat, 0, 0, 0);
  // no visible ground: the mask is built from brightness, so anything but the objects must render black

  // one XT60-style half: a D-shaped nylon housing (two pins, one bevelled corner), heat shrink, two leads
  const xt = (x, z, ry, male) => {
    const G = new THREE.Group(); G.position.set(x, 0.32, z); G.rotation.y = ry; scene.add(G);
    add(rbox(0.95, 0.5, 0.7, 0.08), M.nylon, 0, 0, 0, 0, 0, 0, G);
    add(rbox(0.32, 0.52, 0.32, 0.03), M.nylon, 0.42, 0, 0.22, 0, Math.PI / 4, 0, G);                 // the bevelled corner, the polarity key
    add(rbox(0.8, 0.36, 0.06, 0.04), M.nylonDark, 0, 0, 0.36, 0, 0, 0, G);
    for (const s of [-1, 1]) {
      if (male) add(new THREE.CylinderGeometry(0.1, 0.1, 0.42, 20), M.gold, s * 0.22, 0, 0.55, Math.PI / 2, 0, 0, G);
      else { add(new THREE.CylinderGeometry(0.15, 0.15, 0.06, 24), M.nylonDark, s * 0.22, 0, 0.38, Math.PI / 2, 0, 0, G);
             add(new THREE.CylinderGeometry(0.1, 0.1, 0.07, 20), M.gold, s * 0.22, 0, 0.385, Math.PI / 2, 0, 0, G); }
      add(new THREE.CylinderGeometry(0.17, 0.17, 0.6, 28), s < 0 ? M.shrinkR : M.shrinkB, s * 0.22, 0, -0.62, Math.PI / 2, 0, 0, G);   // heat shrink over cups
    }
    G.updateMatrixWorld();
    return [-1, 1].map((s) => new THREE.Vector3(s * 0.22, 0, -0.92).applyMatrix4(G.matrixWorld));
  };
  const a = xt(-1.6, 0.3, 0.5, true);
  const b = xt(-0.3, 1.1, 0.5 + Math.PI, false);
  // leads: each pair runs off to the back of the bench
  [[a, new THREE.Vector3(-3.4, 0.1, -1.6), 1], [b, new THREE.Vector3(1.4, 0.1, 2.6), -1]].forEach(([ends, far, sg]) => {
    ends.forEach((p, i) => { const f = far.clone().add(new THREE.Vector3(sg * i * 0.6, 0, -sg * i * 0.25)); tube([p, p.clone().lerp(f, 0.4).add(new THREE.Vector3(0, -0.15, 0)), f], 0.12, i ? M.leadB : M.leadR); });
  });

  // a small six-pin locking connector with thin wires, right
  const J = new THREE.Group(); J.position.set(1.7, 0.12, 0.2); J.rotation.y = -0.6; scene.add(J);
  add(rbox(0.9, 0.24, 0.4, 0.03), M.gh, 0, 0, 0, 0, 0, 0, J);
  add(rbox(0.3, 0.1, 0.12, 0.02), M.gh, 0, 0.16, -0.02, 0, 0, 0, J);                                     // latch
  for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(0.06, 0.08, 0.04), M.tin, -0.31 + i * 0.125, 0, 0.21, 0, 0, 0, J);
  J.updateMatrixWorld();
  const wc = [M.wireA, M.wireB, M.wireC, M.wireD, M.wireB, M.wireA];
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Vector3(-0.31 + i * 0.125, 0, -0.22).applyMatrix4(J.matrixWorld);
    tube([s, s.clone().add(new THREE.Vector3(0.2, 0, -0.5)), new THREE.Vector3(2.9 + i * 0.05, 0.04, -1.0 + i * 0.06), new THREE.Vector3(3.6 + i * 0.08, 0.04, -0.3 + i * 0.1)], 0.028, wc[i]);
  }

  // a stripped, tinned wire end with its strands at the cut, front centre
  const W0 = new THREE.Vector3(-2.6, 0.08, 1.5);
  tube([new THREE.Vector3(-4.0, 0.07, 2.4), new THREE.Vector3(-3.3, 0.07, 1.9), W0], 0.07, M.leadR);
  const tipDir = new THREE.Vector3(0.6, 0.0, -0.4).normalize();
  const tinned = add(new THREE.CylinderGeometry(0.05, 0.055, 0.45, 20), M.tin, 0, 0, 0);
  tinned.position.set(W0.x + tipDir.x * 0.22, 0.08, W0.z + tipDir.z * 0.22);
  tinned.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipDir);
  for (let i = 0; i < 7; i++) {                                                                            // strand ends
    const a2 = (i / 7) * Math.PI * 2;
    add(new THREE.SphereGeometry(0.018, 8, 6), M.copper, W0.x + tipDir.x * 0.45 + Math.cos(a2) * 0.025, 0.08 + Math.sin(a2) * 0.03, W0.z + tipDir.z * 0.45, 0, 0, 0);
  }

  // the soldering iron, lying diagonally at the back with its tip toward the plug
  const I = new THREE.Group(); I.position.set(1.0, 0.25, -1.2); I.rotation.set(0, 0.25, Math.PI / 2 - 0.08); scene.add(I);
  add(new THREE.CylinderGeometry(0.26, 0.24, 1.6, 40), M.body, 0, -1.4, 0, 0, 0, 0, I);                    // body
  add(new THREE.CylinderGeometry(0.27, 0.27, 1.0, 40), M.grip, 0, -0.2, 0, 0, 0, 0, I);                    // grip
  for (let i = 0; i < 6; i++) add(new THREE.TorusGeometry(0.272, 0.02, 8, 40), M.body, 0, -0.6 + i * 0.16, 0, Math.PI / 2, 0, 0, I);
  add(new THREE.CylinderGeometry(0.12, 0.2, 0.3, 32), M.steel, 0, 0.45, 0, 0, 0, 0, I);                    // nut
  add(new THREE.CylinderGeometry(0.06, 0.1, 0.9, 24), M.steel, 0, 1.0, 0, 0, 0, 0, I);                     // tip sleeve
  add(new THREE.ConeGeometry(0.06, 0.3, 24), M.tin, 0, 1.6, 0, 0, 0, 0, I);                                  // tinned tip
  I.updateMatrixWorld();
  const cord0 = new THREE.Vector3(0, -2.2, 0).applyMatrix4(I.matrixWorld);
  tube([cord0, cord0.clone().add(new THREE.Vector3(0.4, -0.1, 0.1)), new THREE.Vector3(cord0.x + 0.9, 0.08, cord0.z - 0.4), new THREE.Vector3(cord0.x + 1.2, 0.06, cord0.z - 1.4)], 0.07, M.grip);   // cord

  // light: a warm key from the upper left, a cool rim from behind, a soft fill, and a room reflection map for metal
  scene.add(new THREE.HemisphereLight(0xbfc8d6, 0x000000, 0.15));
  const key = new THREE.DirectionalLight(0xfff2e0, 3.4); key.position.set(-5, 8, 6); key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096); key.shadow.camera.left = -7; key.shadow.camera.right = 7; key.shadow.camera.top = 6; key.shadow.camera.bottom = -5;
  key.shadow.bias = -0.0003; key.shadow.normalBias = 0.01; key.shadow.radius = 3;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.45); fill.position.set(2, 1, 8); scene.add(fill);
  const rimL = new THREE.DirectionalLight(0x9fc4ff, 2.0); rimL.position.set(4, 4, -6); scene.add(rimL);
  return { scene, camera, exposure: 1.0, env: 0.5 };
}

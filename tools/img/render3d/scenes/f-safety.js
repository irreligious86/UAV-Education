// f-safety: the safety lesson's bench — a small powder fire extinguisher with its gauge, hose and pin, a pair of
// wrap-around safety glasses, and two three-blade props taken off and laid aside (props off on the bench), next to a
// first-aid box. Generic: no brand, no label text, no cross symbol.
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export function build(THREE, aspect) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(29, aspect, 0.1, 100);
  camera.position.set(0.0, 5.4, 8.8); camera.lookAt(0.0, 1.15, 0.0);

  const std = (c, rough = 0.45, metal = 0.0) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
  const M = {
    tank: new THREE.MeshPhysicalMaterial({ color: 0x8c9199, roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.1 }),
    steel: std(0xcfd4db, 0.22, 0.95), black: std(0x2c2f34, 0.55), hose: std(0x3a3d42, 0.7), gauge: std(0xe6e8eb, 0.35), needle: std(0x1b1d20, 0.4),
    lens: new THREE.MeshPhysicalMaterial({ color: 0xc9d0d8, roughness: 0.05, transmission: 0.0, clearcoat: 1, clearcoatRoughness: 0.02, metalness: 0.1 }),
    frame: std(0x4a4e55, 0.5), prop: new THREE.MeshPhysicalMaterial({ color: 0x9aa1ab, roughness: 0.35, clearcoat: 0.5 }), hub: std(0x6c7077, 0.4),
    box: new THREE.MeshPhysicalMaterial({ color: 0xb4b9c0, roughness: 0.45, clearcoat: 0.3 }), latch: std(0x5d636b, 0.5), ring: std(0xe0b866, 0.25, 0.95),
  };
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = scene) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  const rbox = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 4, r);
  // no visible ground: the mask is built from brightness, so anything but the objects must render black

  // ---------- 1. extinguisher, left, standing ----------
  const E = new THREE.Group(); E.position.set(-2.6, 0, -0.3); E.rotation.y = 0.4; scene.add(E);
  const prof = [[0, 0], [0.5, 0], [0.55, 0.06], [0.56, 0.2], [0.56, 2.0], [0.5, 2.25], [0.32, 2.42], [0.18, 2.48], [0.16, 2.6], [0, 2.6]].map(([r, y]) => new THREE.Vector2(r, y));
  add(new THREE.LatheGeometry(prof, 64), M.tank, 0, 0, 0, 0, 0, 0, E);
  add(new THREE.CylinderGeometry(0.565, 0.565, 0.7, 64, 1, true), M.gauge, 0, 1.05, 0, 0, 0, 0, E);           // label band (blank)
  add(new THREE.CylinderGeometry(0.18, 0.2, 0.25, 32), M.steel, 0, 2.7, 0, 0, 0, 0, E);                         // valve body
  add(rbox(0.9, 0.08, 0.16, 0.03), M.black, 0.25, 2.92, 0, 0, 0, 0.18, E);                                      // lever
  add(rbox(0.75, 0.07, 0.14, 0.03), M.black, 0.2, 2.78, 0, 0, 0, 0.02, E);                                      // handle
  add(new THREE.TorusGeometry(0.08, 0.012, 8, 24), M.ring, -0.12, 2.85, 0.1, 0, 0, 0, E);                        // safety pin ring
  add(new THREE.CylinderGeometry(0.012, 0.012, 0.25, 8), M.steel, -0.05, 2.85, 0.1, 0, 0, Math.PI / 2, E);
  // gauge
  add(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 32), M.steel, -0.2, 2.62, 0.14, Math.PI / 2 - 0.3, 0, 0, E);
  add(new THREE.CylinderGeometry(0.11, 0.11, 0.065, 32), M.gauge, -0.2, 2.625, 0.15, Math.PI / 2 - 0.3, 0, 0, E);
  add(new THREE.BoxGeometry(0.012, 0.012, 0.09), M.needle, -0.2, 2.63, 0.19, -0.3, 0.6, 0, E);
  // hose down the side to a nozzle
  const hp = [new THREE.Vector3(0.18, 2.7, 0), new THREE.Vector3(0.6, 2.6, 0.05), new THREE.Vector3(0.68, 1.6, 0.12), new THREE.Vector3(0.62, 0.9, 0.12)];
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hp), 80, 0.05, 12), M.hose, 0, 0, 0, 0, 0, 0, E);
  add(new THREE.CylinderGeometry(0.06, 0.09, 0.3, 20), M.black, 0.62, 0.75, 0.12, 0, 0, 0, E);
  add(rbox(0.12, 0.3, 0.1, 0.03), M.black, 0.58, 1.75, 0.0, 0, 0, 0, E);                                       // hose clip

  // ---------- 2. safety glasses, centre front ----------
  const G = new THREE.Group(); G.position.set(-0.4, 0.32, 1.0); G.rotation.set(-0.15, -0.25, 0); scene.add(G);
  // a wrap-around visor: one curved lens, a brow bar of the same curve, a nose pad, and temples folded back
  const R = 0.95, arc = 1.7, zc = -R + 0.25;
  const lensM = M.lens.clone(); lensM.side = THREE.DoubleSide;
  add(new THREE.CylinderGeometry(R, R, 0.42, 48, 1, true, -arc / 2, arc), lensM, 0, 0, zc, 0, 0, 0, G);
  const at = (t, y) => new THREE.Vector3(Math.sin(t) * (R + 0.01), y, zc + Math.cos(t) * (R + 0.01));
  const brow = []; for (let i = 0; i <= 24; i++) brow.push(at(-arc / 2 + (i / 24) * arc, 0.22));
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(brow), 60, 0.035, 10), M.frame, 0, 0, 0, 0, 0, 0, G);
  add(rbox(0.16, 0.1, 0.08, 0.03), M.frame, 0, -0.16, zc + R + 0.03, 0, 0, 0, G);
  for (const s2 of [-1, 1]) {
    const e = at(s2 * arc / 2, 0.2);
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([e, e.clone().add(new THREE.Vector3(s2 * 0.02, 0, -0.6)), e.clone().add(new THREE.Vector3(s2 * -0.05, -0.08, -1.1))]), 30, 0.03, 8), M.frame, 0, 0, 0, 0, 0, 0, G);
  }

  // ---------- 3. two props off, laid aside, right of centre ----------
  const prop = (x, z, ry) => {
    const P = new THREE.Group(); P.position.set(x, 0.06, z); P.rotation.y = ry; scene.add(P);
    add(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 32), M.hub, 0, 0, 0, 0, 0, 0, P);
    add(new THREE.CylinderGeometry(0.05, 0.05, 0.13, 20), M.black, 0, 0, 0, 0, 0, 0, P);
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Shape(); s.moveTo(0.1, -0.08); s.quadraticCurveTo(0.7, -0.22, 1.3, -0.1); s.quadraticCurveTo(1.42, 0.0, 1.3, 0.1); s.quadraticCurveTo(0.7, 0.2, 0.1, 0.08);
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2 });
      g.rotateX(-Math.PI / 2);
      const b = add(g, M.prop, 0, 0.0, 0, 0.18, (i * 2 * Math.PI) / 3, 0, P);
      void b;
    }
  };
  prop(0.9, 0.35, 0.3);
  prop(1.75, 1.0, 1.1);

  // ---------- 4. first-aid box, right back ----------
  const B = new THREE.Group(); B.position.set(2.9, 0, -0.4); B.rotation.y = -0.4; scene.add(B);
  add(rbox(1.5, 0.8, 1.0, 0.1), M.box, 0, 0.4, 0, 0, 0, 0, B);
  add(rbox(1.52, 0.06, 1.02, 0.03), M.latch, 0, 0.62, 0, 0, 0, 0, B);                                             // lid seam
  for (const s of [-1, 1]) add(rbox(0.16, 0.18, 0.06, 0.03), M.latch, s * 0.45, 0.58, 0.52, 0, 0, 0, B);           // latches
  add(new THREE.TorusGeometry(0.22, 0.04, 10, 28, Math.PI), M.latch, 0, 0.82, 0, 0, 0, 0, B);                       // handle

  // light: a warm key from the upper left, a cool rim from behind, a soft fill, and a room reflection map
  scene.add(new THREE.HemisphereLight(0xbfc8d6, 0x000000, 0.15));
  const key = new THREE.DirectionalLight(0xfff2e0, 3.4); key.position.set(-5, 8, 6); key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096); key.shadow.camera.left = -7; key.shadow.camera.right = 7; key.shadow.camera.top = 6; key.shadow.camera.bottom = -5;
  key.shadow.bias = -0.0003; key.shadow.normalBias = 0.01; key.shadow.radius = 3;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.45); fill.position.set(2, 1, 8); scene.add(fill);
  const rimL = new THREE.DirectionalLight(0x9fc4ff, 2.0); rimL.position.set(4, 4, -6); scene.add(rimL);
  return { scene, camera, exposure: 1.0, env: 0.55 };
}

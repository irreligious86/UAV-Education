// link-telemetry-radios: a generic pair of telemetry radios — the ground unit with a USB cable and the air unit with a
// six-pin lead to the flight controller, each a small finned case with a status LED pair and a rubber-duck antenna on
// SMA. Generic shapes: no brand, no logo, no text.
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export function build(THREE, aspect) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(28, aspect, 0.1, 100);
  camera.position.set(0.0, 5.6, 9.0); camera.lookAt(0.0, 0.9, 0.0);

  const std = (c, rough = 0.45, metal = 0.0) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
  const M = {
    alu: std(0xc9ced6, 0.32, 0.85), aluDark: std(0x8f969f, 0.4, 0.8), plastic: std(0x3a3d43, 0.5),
    gold: std(0xe0b866, 0.25, 0.95), tin: std(0xd8dade, 0.22, 0.95), rubber: std(0x45484e, 0.72), rubberDark: std(0x2f3237, 0.7),
    led: std(0xffffff, 0.25), ledOff: std(0x6c7077, 0.3), cable: std(0x55595f, 0.6), usb: std(0xb9bcc2, 0.3, 0.8),
    wireA: std(0xb9bcc2, 0.45), wireB: std(0x6c7077, 0.45), wireC: std(0x8e9299, 0.45), wireD: std(0x35383d, 0.45),
  };
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = scene) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  const rbox = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 3, r);
  const tube = (pts, r, mat, parent = scene) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, r, 12), mat, 0, 0, 0, 0, 0, 0, parent);
  // no visible ground: the mask is built from brightness, so anything but the objects must render black

  // one radio: case, fins, LEDs, a side connector, SMA and a rubber-duck antenna leaning back on its swivel
  const radio = (x, z, ry, lean, ledsLit) => {
    const G = new THREE.Group(); G.position.set(x, 0, z); G.rotation.y = ry; scene.add(G);
    const W = 1.5, H = 0.42, D = 2.1;
    add(rbox(W, H, D, 0.08), M.alu, 0, H / 2, 0, 0, 0, 0, G);
    for (let i = 0; i < 6; i++) add(rbox(W - 0.2, 0.07, 0.07, 0.03), i % 2 ? M.alu : M.aluDark, 0, H + 0.03, -0.55 + i * 0.2, 0, 0, 0, G);   // fins
    for (let i = 0; i < 2; i++) {                                                                     // two LEDs on the front
      add(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 16), M.plastic, -0.35 + i * 0.25, 0.22, D / 2 + 0.01, Math.PI / 2, 0, 0, G);
      add(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 16), ledsLit[i] ? M.led : M.ledOff, -0.35 + i * 0.25, 0.22, D / 2 + 0.035, Math.PI / 2, 0, 0, G);
    }
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 12), M.tin, sx * 0.62, H + 0.005, sz * 0.92, 0, 0, 0, G);
    // SMA on the back edge, the swivel, the rubber duck
    add(new THREE.CylinderGeometry(0.16, 0.16, 0.14, 6), M.gold, 0.4, 0.22, -D / 2 - 0.07, Math.PI / 2, 0, 0, G);
    for (let i = 0; i < 4; i++) add(new THREE.TorusGeometry(0.1, 0.016, 8, 24), M.gold, 0.4, 0.22, -D / 2 - 0.16 - i * 0.04, 0, 0, 0, G);
    const sw = new THREE.Group(); sw.position.set(0.4, 0.22, -D / 2 - 0.35); G.add(sw);
    add(new THREE.CylinderGeometry(0.14, 0.14, 0.24, 24), M.rubberDark, 0, 0, 0, Math.PI / 2, 0, 0, sw);
    add(new THREE.SphereGeometry(0.15, 24, 16), M.rubberDark, 0, 0, -0.1, 0, 0, 0, sw);
    const ant = new THREE.Group(); ant.position.set(0, 0, -0.1); ant.rotation.set(lean, 0, 0); sw.add(ant);
    const prof = [[0.12, 0], [0.13, 0.15], [0.12, 0.6], [0.1, 1.5], [0.09, 2.1], [0.06, 2.25], [0.0, 2.28]].map(([r, y]) => new THREE.Vector2(r, y));
    add(new THREE.LatheGeometry(prof, 48), M.rubber, 0, 0.05, 0, 0, 0, 0, ant);
    for (let i = 0; i < 4; i++) add(new THREE.TorusGeometry(0.128, 0.01, 6, 32), M.rubberDark, 0, 0.25 + i * 0.07, 0, Math.PI / 2, 0, 0, ant);
    G.updateMatrixWorld();
    return { G, W, H, D };
  };

  // ground unit (left): USB cable out of its front, curling toward the viewer
  const g = radio(-2.0, 0.2, 0.35, -0.35, [true, false]);
  add(rbox(0.36, 0.14, 0.12, 0.03), M.plastic, -0.15 + 0.5, 0.18, g.D / 2 + 0.06, 0, 0, 0, g.G);         // USB socket
  add(rbox(0.42, 0.2, 0.5, 0.06), M.plastic, 0.35, 0.18, g.D / 2 + 0.36, 0, 0, 0, g.G);                   // USB plug overmould
  add(rbox(0.26, 0.08, 0.18, 0.02), M.usb, 0.35, 0.18, g.D / 2 + 0.1, 0, 0, 0, g.G);
  const gp = new THREE.Vector3(0.35, 0.18, g.D / 2 + 0.65).applyMatrix4(g.G.matrixWorld);
  tube([gp, gp.clone().add(new THREE.Vector3(0.2, -0.1, 0.5)), new THREE.Vector3(-1.4, 0.06, 2.3), new THREE.Vector3(-3.0, 0.06, 1.9),
    new THREE.Vector3(-3.7, 0.06, 1.0)], 0.06, M.cable);

  // air unit (right): a six-wire lead to a flight controller connector lying on the bench
  const a = radio(1.8, -0.1, -0.4, -0.5, [true, true]);
  add(rbox(0.5, 0.14, 0.1, 0.02), M.plastic, -0.3, 0.18, a.D / 2 + 0.05, 0, 0, 0, a.G);                  // six-pin socket
  const wires = [M.wireA, M.wireB, M.wireC, M.wireD, M.wireB, M.wireD];
  const plugEnd = new THREE.Vector3(1.0, 0.08, 2.0);
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Vector3(-0.5 + i * 0.08, 0.18, a.D / 2 + 0.12).applyMatrix4(a.G.matrixWorld);
    const e = plugEnd.clone().add(new THREE.Vector3(-0.2 + i * 0.08, 0, 0));
    tube([s, s.clone().add(new THREE.Vector3(0, -0.02, 0.4)), s.clone().lerp(e, 0.6).add(new THREE.Vector3(-0.3, 0.0, 0.2)), e], 0.022, wires[i]);
  }
  add(rbox(0.6, 0.14, 0.22, 0.02), M.plastic, plugEnd.x, 0.08, plugEnd.z + 0.12);                          // connector housing
  for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(0.05, 0.05, 0.08), M.gold, plugEnd.x - 0.2 + i * 0.08, 0.08, plugEnd.z + 0.26);

  // light: a warm key from the upper left, a cool rim from behind, a soft fill, and a room reflection map for metal
  scene.add(new THREE.HemisphereLight(0xbfc8d6, 0x000000, 0.15));
  const key = new THREE.DirectionalLight(0xfff2e0, 3.4); key.position.set(-5, 8, 6); key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096); key.shadow.camera.left = -6; key.shadow.camera.right = 6; key.shadow.camera.top = 6; key.shadow.camera.bottom = -5;
  key.shadow.bias = -0.0003; key.shadow.normalBias = 0.01; key.shadow.radius = 3;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.45); fill.position.set(2, 1, 8); scene.add(fill);
  const rimL = new THREE.DirectionalLight(0x9fc4ff, 2.0); rimL.position.set(4, 4, -6); scene.add(rimL);
  return { scene, camera, exposure: 1.0, env: 0.5 };
}

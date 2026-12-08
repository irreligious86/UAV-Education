// link-edgetx: a generic handheld radio transmitter of the kind EdgeTX runs on — a rounded case with two gimbals and
// knurled stick ends, toggle switches on the shoulders, a dark screen with navigation buttons and a scroll wheel, trim
// buttons, a carry handle and a folding antenna. Generic shape: no brand, no logo, no text on the screen.
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export function build(THREE, aspect) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(26, aspect, 0.1, 100);
  camera.position.set(0.0, 6.8, 7.4); camera.lookAt(0.0, 0.5, -0.2);

  const std = (c, rough = 0.45, metal = 0.0) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
  const M = {
    shell: new THREE.MeshPhysicalMaterial({ color: 0x8e959e, roughness: 0.48, clearcoat: 0.3, clearcoatRoughness: 0.5 }),
    shellDark: std(0x4a4e55, 0.6), grip: std(0x3c3f45, 0.85), metal: std(0xcfd4db, 0.25, 0.9), metalDark: std(0x8a919a, 0.35, 0.85),
    screen: new THREE.MeshPhysicalMaterial({ color: 0x15181b, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03 }),
    bezel: std(0x2c2f34, 0.4), button: std(0x5d6168, 0.45), rubber: std(0x45484e, 0.72), led: std(0xffffff, 0.3),
  };
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = scene) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  const rbox = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 4, r);
  // no visible ground: the mask is built from brightness, so anything but the objects must render black

  // the radio lies tilted back toward the viewer, as on a table; its face is the group's +y
  const R = new THREE.Group(); R.position.set(0, 0.6, 0); R.rotation.order = "YXZ"; R.rotation.set(0.55, -0.3, 0); scene.add(R);
  const W = 4.4, H = 0.7, D = 2.5;
  add(rbox(W, H, D, 0.3), M.shell, 0, 0, 0, 0, 0, 0, R);
  for (const s of [-1, 1]) add(rbox(0.9, H + 0.25, D * 0.95, 0.35), M.grip, s * (W / 2 - 0.25), -0.12, 0.05, 0, 0, 0, R);   // side grips
  add(rbox(W - 1.2, 0.06, D - 0.5, 0.2), M.shellDark, 0, H / 2 + 0.01, 0.1, 0, 0, 0, R);                                 // face panel

  // gimbals: a recessed dish, a metal ring, the stick with a knurled end
  for (const s of [-1, 1]) {
    const gx = s * 1.25, gz = 0.2;
    add(new THREE.CylinderGeometry(0.62, 0.62, 0.05, 48), M.bezel, gx, H / 2 + 0.035, gz, 0, 0, 0, R);
    add(new THREE.TorusGeometry(0.5, 0.04, 12, 48), M.metalDark, gx, H / 2 + 0.07, gz, Math.PI / 2, 0, 0, R);
    add(new THREE.SphereGeometry(0.28, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), M.rubber, gx, H / 2 + 0.06, gz, 0, 0, 0, R);   // boot
    const tilt = s < 0 ? [0.12, 0, 0.1] : [-0.08, 0, -0.14];
    const stick = new THREE.Group(); stick.position.set(gx, H / 2 + 0.1, gz); stick.rotation.set(...tilt); R.add(stick);
    add(new THREE.CylinderGeometry(0.045, 0.06, 0.75, 20), M.metal, 0, 0.37, 0, 0, 0, 0, stick);
    add(new THREE.CylinderGeometry(0.13, 0.13, 0.28, 32), M.metalDark, 0, 0.82, 0, 0, 0, 0, stick);
    for (let i = 0; i < 20; i++) {                                              // knurling on the end
      const a = (i / 20) * Math.PI * 2;
      add(new THREE.BoxGeometry(0.025, 0.26, 0.025), M.metal, Math.cos(a) * 0.13, 0.82, Math.sin(a) * 0.13, 0, -a, 0, stick);
    }
    add(new THREE.CylinderGeometry(0.11, 0.13, 0.04, 32), M.metal, 0, 0.98, 0, 0, 0, 0, stick);
    // trims beside each gimbal: one under, one on the inner side
    add(rbox(0.5, 0.06, 0.14, 0.05), M.button, gx, H / 2 + 0.05, gz + 0.8, 0, 0, 0, R);
    add(rbox(0.14, 0.06, 0.5, 0.05), M.button, gx - s * 0.8, H / 2 + 0.05, gz, 0, 0, 0, R);
  }

  // screen between the gimbals, navigation buttons and a scroll wheel under it
  add(rbox(1.15, 0.06, 0.78, 0.06), M.bezel, 0, H / 2 + 0.04, -0.45, 0, 0, 0, R);
  add(rbox(1.0, 0.02, 0.62, 0.03), M.screen, 0, H / 2 + 0.075, -0.45, 0, 0, 0, R);
  for (let i = 0; i < 4; i++) add(rbox(0.18, 0.05, 0.1, 0.03), M.button, -0.42 + i * 0.28, H / 2 + 0.05, 0.2, 0, 0, 0, R);
  add(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 40), M.metalDark, 0, H / 2 + 0.07, 0.6, 0, 0, 0, R);
  add(new THREE.CylinderGeometry(0.08, 0.08, 0.07, 24), M.button, 0, H / 2 + 0.08, 0.6, 0, 0, 0, R);
  add(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 12), M.led, -0.6, H / 2 + 0.05, 0.85, 0, 0, 0, R);   // power LED
  add(rbox(0.3, 0.06, 0.14, 0.05), M.button, 0.45, H / 2 + 0.05, 0.9, 0, 0, 0, R);                       // power button

  // toggle switches along the top edge (back of the case): metal bat on a hex bushing
  const sw = [-1.85, -1.35, -0.85, 0.85, 1.35, 1.85];
  sw.forEach((x, i) => {
    add(new THREE.CylinderGeometry(0.09, 0.09, 0.12, 6), M.metalDark, x, H / 2 + 0.02, -D / 2 + 0.2, 0, 0, 0, R);
    const bat = new THREE.Group(); bat.position.set(x, H / 2 + 0.08, -D / 2 + 0.2); bat.rotation.x = i % 3 === 1 ? 0 : (i % 2 ? 0.45 : -0.45); R.add(bat);
    add(new THREE.CylinderGeometry(0.035, 0.05, 0.42, 16), M.metal, 0, 0.21, 0, 0, 0, 0, bat);
    add(new THREE.SphereGeometry(0.055, 16, 10), M.metal, 0, 0.43, 0, 0, 0, 0, bat);
  });
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 32), M.button, s * 0.4, H / 2 + 0.04, -D / 2 + 0.3, 0, 0, 0, R);   // pots

  // carry handle over the back, and a folding antenna on its hinge at the top right
  const hp = [new THREE.Vector3(-1.2, H / 2 - 0.1, -D / 2 + 0.05), new THREE.Vector3(-1.0, H / 2 + 0.25, -D / 2 - 0.45),
    new THREE.Vector3(1.0, H / 2 + 0.25, -D / 2 - 0.45), new THREE.Vector3(1.2, H / 2 - 0.1, -D / 2 + 0.05)];
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hp), 80, 0.09, 16), M.shellDark, 0, 0, 0, 0, 0, 0, R);
  const hinge = new THREE.Group(); hinge.position.set(1.6, 0.1, -D / 2 - 0.05); hinge.rotation.set(-1.45, 0, -0.9); R.add(hinge);
  add(new THREE.CylinderGeometry(0.13, 0.13, 0.3, 24), M.shellDark, 0, 0, 0, 0, 0, Math.PI / 2, hinge);
  add(new THREE.CylinderGeometry(0.11, 0.08, 1.7, 24), M.rubber, 0, 0.95, 0, 0, 0, 0, hinge);
  add(new THREE.SphereGeometry(0.08, 16, 10), M.rubber, 0, 1.8, 0, 0, 0, 0, hinge);

  // light: a warm key from the upper left, a cool rim from behind, a soft fill, and a room reflection map for metal
  scene.add(new THREE.HemisphereLight(0xbfc8d6, 0x000000, 0.15));
  const key = new THREE.DirectionalLight(0xfff2e0, 3.4); key.position.set(-5, 8, 6); key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096); key.shadow.camera.left = -6; key.shadow.camera.right = 6; key.shadow.camera.top = 6; key.shadow.camera.bottom = -5;
  key.shadow.bias = -0.0003; key.shadow.normalBias = 0.01; key.shadow.radius = 3;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.35); fill.position.set(2, 2, 8); scene.add(fill);
  const rimL = new THREE.DirectionalLight(0x9fc4ff, 2.0); rimL.position.set(4, 4, -6); scene.add(rimL);
  return { scene, camera, exposure: 1.0, env: 0.35 };
}

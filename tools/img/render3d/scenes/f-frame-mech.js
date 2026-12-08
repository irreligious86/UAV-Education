// f-frame-mech: a bare 5" freestyle carbon frame of the generic true-X kind — a bottom plate with four separate arms
// clamped between it and a middle plate, standoffs to a top plate, a 30.5 stack of bolts in the centre, motor bolt
// patterns at the arm tips and a camera cage at the front. Carbon weave is suggested by a fine stripe texture.
// Generic: no brand, no logo.
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export function build(THREE, aspect) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(19, aspect, 0.1, 100);
  camera.position.set(0.0, 6.4, 7.6); camera.lookAt(0.0, 0.3, 0.0);

  // a small canvas texture for the 3K twill look: diagonal light and dark bands
  const cv = document.createElement("canvas"); cv.width = cv.height = 64; const g2 = cv.getContext("2d");
  for (let y = 0; y < 64; y += 8) for (let x = 0; x < 64; x += 8) {
    g2.fillStyle = ((x + y) / 8) % 2 ? "#3c4148" : "#262a30"; g2.fillRect(x, y, 8, 8);
    g2.fillStyle = "rgba(255,255,255,0.08)"; g2.fillRect(x + (((x + y) / 8) % 2 ? 0 : 4), y, 4, 8);
  }
  const weave = new THREE.CanvasTexture(cv); weave.wrapS = weave.wrapT = THREE.RepeatWrapping; weave.repeat.set(10, 10);
  weave.colorSpace = THREE.SRGBColorSpace;
  const carbon = new THREE.MeshPhysicalMaterial({ map: weave, roughness: 0.38, clearcoat: 0.9, clearcoatRoughness: 0.12 });
  const std = (c, rough = 0.45, metal = 0.0) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
  const M = { carbon, edge: std(0x6c727a, 0.55), alu: std(0xc9ced6, 0.28, 0.9), bolt: std(0x9aa1ab, 0.3, 0.9), hole: std(0x15171a, 0.6), tpu: std(0x8a8f96, 0.7) };
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = scene) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  const rbox = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 3, r);
  // a plate outline extruded with a small bevel, for arms and plates with real shapes
  const plate = (shape, t) => {
    const geo = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 24 });
    geo.rotateX(-Math.PI / 2); return geo;
  };
  // no visible ground: the mask is built from brightness, so anything but the objects must render black

  const F = new THREE.Group(); F.rotation.set(0.0, 0.35 + Math.PI, 0.0); F.position.set(0.1, 0.3, 0.0); scene.add(F);
  const T = 0.07;

  // four arms in an X, each with a motor mount pad and holes
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const s = new THREE.Shape();
    s.moveTo(-0.18, -0.3); s.lineTo(0.18, -0.3); s.lineTo(0.13, 1.7); s.absarc(0, 1.85, 0.25, -0.3, Math.PI + 0.3, false); s.lineTo(-0.13, 1.7); s.lineTo(-0.18, -0.3);
    for (const [hx, hy] of [[0.11, 1.85], [-0.11, 1.85], [0, 1.74], [0, 1.96]]) { const h = new THREE.Path(); h.absarc(hx, hy, 0.025, 0, Math.PI * 2, true); s.holes.push(h); }
    const c = new THREE.Path(); c.absarc(0, 1.85, 0.06, 0, Math.PI * 2, true); s.holes.push(c);
    const slot = new THREE.Path(); slot.moveTo(-0.05, 0.55); slot.lineTo(0.05, 0.55); slot.lineTo(0.05, 1.25); slot.lineTo(-0.05, 1.25); slot.lineTo(-0.05, 0.55); s.holes.push(slot);   // lightening slot
    const arm = add(plate(s, T * 1.3), M.carbon, 0, 0, 0, 0, 0, 0, F);
    arm.rotation.y = -a; arm.position.y = 0;
  }
  // bottom and middle plates sandwiching the arms (rounded rectangles with a battery strap slot)
  const rr = (w, h, r) => { const s = new THREE.Shape(); s.moveTo(-w / 2 + r, -h / 2); s.lineTo(w / 2 - r, -h / 2); s.absarc(w / 2 - r, -h / 2 + r, r, -Math.PI / 2, 0);
    s.lineTo(w / 2, h / 2 - r); s.absarc(w / 2 - r, h / 2 - r, r, 0, Math.PI / 2); s.lineTo(-w / 2 + r, h / 2); s.absarc(-w / 2 + r, h / 2 - r, r, Math.PI / 2, Math.PI);
    s.lineTo(-w / 2, -h / 2 + r); s.absarc(-w / 2 + r, -h / 2 + r, r, Math.PI, Math.PI * 1.5); return s; };
  const bot = rr(0.95, 1.9, 0.18);
  for (const sx of [-1, 1]) { const p = new THREE.Path(); p.moveTo(sx * 0.32 - 0.04, -0.35); p.lineTo(sx * 0.32 + 0.04, -0.35); p.lineTo(sx * 0.32 + 0.04, 0.35); p.lineTo(sx * 0.32 - 0.04, 0.35); bot.holes.push(p); }
  add(plate(bot, T), M.carbon, 0, -T * 1.05, 0, 0, 0, 0, F);
  add(plate(rr(0.95, 1.6, 0.18), T * 0.8), M.carbon, 0, T * 1.35, 0, 0, 0, 0, F);
  // 30.5 mm stack: four bolts with standoffs through the centre
  for (const [x, z] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) {
    add(new THREE.CylinderGeometry(0.045, 0.045, 0.62, 16), M.bolt, x, 0.42, z, 0, 0, 0, F);
    add(new THREE.CylinderGeometry(0.075, 0.075, 0.035, 6), M.bolt, x, 0.74, z, 0, 0, 0, F);
    add(new THREE.TorusGeometry(0.06, 0.018, 8, 20), M.tpu, x, 0.2, z, Math.PI / 2, 0, 0, F);   // soft-mount grommet
  }
  // standoffs at the corners and the top plate
  const so = [[-0.38, -0.78], [0.38, -0.78], [-0.38, 0.78], [0.38, 0.78], [-0.4, 0.0], [0.4, 0.0]];
  for (const [x, z] of so) {
    add(new THREE.CylinderGeometry(0.055, 0.055, 0.82, 6), M.alu, x, 0.62, z, 0, 0, 0, F);
    add(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 16), M.bolt, x, 1.1, z, 0, 0, 0, F);
  }
  const topS = rr(0.95, 1.75, 0.2);
  const win = new THREE.Path(); win.moveTo(-0.15, -0.45); win.lineTo(0.15, -0.45); win.lineTo(0.15, 0.45); win.lineTo(-0.15, 0.45); win.lineTo(-0.15, -0.45); topS.holes.push(win);
  add(plate(topS, T * 0.8), M.carbon, 0, 1.03, 0, 0, 0, 0, F);
  // camera cage at the front: two side plates with the tilt arc and a bolt
  for (const sx of [-1, 1]) {
    const cs = new THREE.Shape(); cs.moveTo(0, 0); cs.lineTo(0.55, 0); cs.lineTo(0.55, 0.62); cs.absarc(0.3, 0.62, 0.25, 0, Math.PI, false); cs.lineTo(0, 0);
    const arc = new THREE.Path(); arc.absarc(0.3, 0.55, 0.14, 0.2, Math.PI - 0.2, false); arc.absarc(0.3, 0.55, 0.1, Math.PI - 0.2, 0.2, true); cs.holes.push(arc);
    const geo = new THREE.ExtrudeGeometry(cs, { depth: 0.05, bevelEnabled: false });
    add(geo, M.carbon, sx * 0.33 - (sx > 0 ? 0.05 : 0), 0.13, -0.98, 0, Math.PI / 2, 0, F);
    add(new THREE.CylinderGeometry(0.05, 0.05, 0.09, 16), M.bolt, sx * 0.36, 0.48, -0.68, 0, 0, Math.PI / 2, F);
  }
  // two motor bolts left in one arm tip, as a builder would have it on the bench
  for (const dx of [-0.11, 0.11]) {
    const a0 = Math.PI / 4; const r0 = 1.85;
    const x = Math.sin(a0) * r0 + Math.cos(a0) * dx, z = Math.cos(a0) * r0 * -1 + Math.sin(a0) * dx;
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.25, 12), M.bolt, x, 0.12, z, 0, 0, 0, F);
    add(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 16), M.bolt, x, 0.11, z, 0, 0, 0, F);
  }

  // light: a warm key from the upper left, a cool rim from behind, a soft fill, and a room reflection map for the clear coat
  scene.add(new THREE.HemisphereLight(0xbfc8d6, 0x000000, 0.2));
  const key = new THREE.DirectionalLight(0xfff2e0, 3.4); key.position.set(-5, 8, 6); key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096); key.shadow.camera.left = -6; key.shadow.camera.right = 6; key.shadow.camera.top = 6; key.shadow.camera.bottom = -5;
  key.shadow.bias = -0.0003; key.shadow.normalBias = 0.01; key.shadow.radius = 3;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.55); fill.position.set(2, 1, 8); scene.add(fill);
  const rimL = new THREE.DirectionalLight(0x9fc4ff, 2.2); rimL.position.set(4, 4, -6); scene.add(rimL);
  return { scene, camera, exposure: 1.05, env: 0.6 };
}

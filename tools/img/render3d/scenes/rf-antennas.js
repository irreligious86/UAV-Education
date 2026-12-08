// rf-antennas: the three antenna families the lesson compares, on a bench — a circularly polarised "lollipop" on an
// SMA connector, a flat patch, and a linear dipole on a coax pigtail (the ELRS receiver kind).
export function build(THREE, aspect) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(26, aspect, 0.1, 100);
  camera.position.set(0.4, 5.2, 8.4); camera.lookAt(0.4, 0.6, 0.2);

  const mat = (c, rough = 0.45, metal = 0.0) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
  const black = mat(0x5a5e66, 0.5), shell = mat(0x8a9099, 0.32), gold = mat(0xd9b062, 0.3, 0.85), steel = mat(0xd8dce2, 0.2, 0.9);
  const add = (m, x, y, z, rx = 0, ry = 0, rz = 0) => { m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };

    // no visible ground: the mask is built from brightness, so anything but the objects must render black

  // 1. lollipop / cloverleaf on SMA, standing, left
  const lx = -3.1;
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.28, 6), gold), lx, 0.14, 0);          // SMA hex nut
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.35, 24), gold), lx, 0.45, 0);         // body
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.25, 24), black), lx, 1.25, 0);      // stem
  const head = new THREE.Group(); head.position.set(lx, 2.15, 0); scene.add(head);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.46, 48, 32), shell); dome.scale.set(1, 0.72, 1); dome.castShadow = true; head.add(dome);
  for (let i = 0; i < 4; i++) {                                                                         // the lobes inside, as ribs
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.022, 10, 48, Math.PI), black);
    rib.rotation.set(0, (i * Math.PI) / 4, 0); rib.scale.set(1, 0.72, 1); head.add(rib);
  }

  // 2. patch antenna, tilted, centre
  const patch = new THREE.Group(); patch.position.set(-0.6, 1.0, -0.6); patch.rotation.set(-0.35, -0.3, 0); scene.add(patch);
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.9, 0.22), shell); box.castShadow = box.receiveShadow = true; patch.add(box);
  const rim = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.0, 0.08), black); rim.position.z = -0.13; patch.add(rim);
  const radiator = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.04), mat(0x3c4047, 0.35, 0.4)); radiator.position.z = 0.13; radiator.rotation.z = Math.PI / 4; patch.add(radiator);
  const conn = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.5, 20), gold); conn.position.set(0, -1.1, -0.05); patch.add(conn);
  add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.95, 0.5), black), -0.6, 0.47, -0.85);               // stand

  // 3. dipole on coax pigtail, lying on the bench, right
  const dx = 1.9;
  const coaxPts = [];
  for (let i = 0; i <= 40; i++) { const t = i / 40; coaxPts.push(new THREE.Vector3(dx - 1.6 + t * 2.4, 0.06, 0.9 - Math.sin(t * Math.PI) * 0.7)); }
  add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coaxPts), 80, 0.045, 12), black), 0, 0, 0);
  add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.12), gold), dx - 1.65, 0.06, 0.9);           // U.FL end
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.5, 16), mat(0x24272b, 0.5)), dx + 0.95, 0.07, 0.9, 0, 0, Math.PI / 2);   // sleeve
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.3, 12), steel), dx + 1.5, 0.05, 0.42, Math.PI / 2, 0, 0);   // element
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.3, 12), steel), dx + 1.5, 0.05, 1.38, Math.PI / 2, 0, 0);
  add(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.3), black), dx + 1.5, 0.06, 0.9);           // feed block

  // light: a warm key from the upper left, a cool rim from behind, little fill — volume comes from the shadows
  scene.add(new THREE.HemisphereLight(0xbfc8d6, 0x000000, 0.25));
  const key = new THREE.DirectionalLight(0xfff2e0, 4.0); key.position.set(-5, 8, 6); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.camera.left = -8; key.shadow.camera.right = 8; key.shadow.camera.top = 6; key.shadow.camera.bottom = -6; key.shadow.bias = -0.0005;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.8); fill.position.set(2, 1, 8); scene.add(fill);
  const rimL = new THREE.DirectionalLight(0x9fc4ff, 1.6); rimL.position.set(4, 4, -6); scene.add(rimL);
  return { scene, camera, exposure: 1.1 };
}

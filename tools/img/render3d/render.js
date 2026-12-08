#!/usr/bin/env node
// Render a lesson header scene to a PNG with three.js in headless Chromium (docs/LESSON-IMAGES.md).
//
//   node tools/img/render3d/render.js scenes/rf-antennas.js /tmp/rf-antennas.png [width height]
//
// A scene file is an ES module exporting build(THREE, aspect) → { scene, camera } (optionally `exposure`, and `env`: the strength
// of a RoomEnvironment reflection map; may be async and import from "three/addons/..."). The PNG then
// goes through tools/img/make_hero_mask.py like a photograph. Nothing here needs a network beyond npm: the course's
// own scenes are our work, so the images carry the course licence instead of a photographer's.
const http = require("http");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const [, , sceneArg, outArg, wArg, hArg] = process.argv;
if (!sceneArg || !outArg) { console.error("usage: render.js <scene.js> <out.png> [width height]"); process.exit(2); }
const W = Number(wArg || 2400), H = Number(hArg || 1000);
const here = __dirname;
const sceneFile = path.resolve(here, sceneArg);
const threeDir = path.join(here, "node_modules", "three", "build");
const addonsDir = path.join(here, "node_modules", "three", "examples", "jsm");
if (!fs.existsSync(threeDir)) { console.error("run `npm install` in tools/img/render3d first"); process.exit(2); }

const page = `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#000}</style>
<script type="importmap">{"imports":{"three":"/three/three.module.js","three/addons/":"/addons/"}}</script>
<canvas id="c" width="${W}" height="${H}"></canvas>
<script type="module">
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import * as scn from "/scene.js";
const canvas = document.getElementById("c");
const r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
r.setSize(${W}, ${H}, false);
r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping;
const built = await scn.build(THREE, ${W} / ${H});
const { scene, camera, exposure } = built;
scene.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
if (built.env) {                        // image-based light for believable metal and plastic; the background stays black
  const pm = new THREE.PMREMGenerator(r);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = built.env;
}
r.toneMappingExposure = exposure || 1.0;
r.render(scene, camera);
const shot = canvas.toDataURL("image/png");
// second pass: every object flat white on black, the silhouette that becomes the image's alpha (make_hero_mask.py
// --silhouette), so a dark part stays solid instead of fading into the page
scene.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
const bg = scene.background; scene.background = new THREE.Color(0x000000);
r.toneMapping = THREE.NoToneMapping; r.render(scene, camera);
window.__sil = canvas.toDataURL("image/png"); scene.background = bg;
window.__done = shot;
</script>`;

const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split("?")[0]);
  let f = null, type = "text/javascript";
  if (u === "/") { res.writeHead(200, { "content-type": "text/html" }); return res.end(page); }
  if (u === "/scene.js") f = sceneFile;
  else if (u.startsWith("/three/")) f = path.join(threeDir, path.basename(u));
  else if (u.startsWith("/addons/")) {
    const rel = path.normalize(u.slice("/addons/".length)).replace(/^(\.\.[/\\])+/, "");
    f = path.join(addonsDir, rel);
    if (!f.startsWith(addonsDir)) f = null;
  }
  if (!f || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": type }); fs.createReadStream(f).pipe(res);
});

server.listen(0, "127.0.0.1", async () => {
  const port = server.address().port;
  const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  try {
    const p = await browser.newPage({ viewport: { width: 800, height: 400 } });
    const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
    await p.goto(`http://127.0.0.1:${port}/`);
    await p.waitForFunction(() => window.__done, null, { timeout: 120000 }).catch(() => {});
    const data = await p.evaluate(() => window.__done || null);
    if (!data) throw new Error("render failed: " + errs.join(" | "));
    fs.writeFileSync(outArg, Buffer.from(data.split(",")[1], "base64"));
    const sil = await p.evaluate(() => window.__sil || null);
    if (sil) fs.writeFileSync(outArg.replace(/\.png$/i, "") + ".sil.png", Buffer.from(sil.split(",")[1], "base64"));
    console.log(`${outArg}: ${W}x${H}`);
  } finally { await browser.close(); server.close(); }
});

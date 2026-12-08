#!/usr/bin/env node
// Render a lesson header scene to a PNG with three.js in headless Chromium (docs/LESSON-IMAGES.md).
//
//   node tools/img/render3d/render.js scenes/rf-antennas.js /tmp/rf-antennas.png [width height]
//
// A scene file is an ES module exporting build(THREE) → { scene, camera } (and optionally `exposure`). The PNG then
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
if (!fs.existsSync(threeDir)) { console.error("run `npm install` in tools/img/render3d first"); process.exit(2); }

const page = `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#000}</style>
<script type="importmap">{"imports":{"three":"/three/three.module.js"}}</script>
<canvas id="c" width="${W}" height="${H}"></canvas>
<script type="module">
import * as THREE from "three";
import { build } from "/scene.js";
const canvas = document.getElementById("c");
const r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
r.setSize(${W}, ${H}, false);
r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping;
const { scene, camera, exposure } = build(THREE, ${W} / ${H});
r.toneMappingExposure = exposure || 1.0;
r.render(scene, camera);
window.__done = canvas.toDataURL("image/png");
</script>`;

const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split("?")[0]);
  let f = null, type = "text/javascript";
  if (u === "/") { res.writeHead(200, { "content-type": "text/html" }); return res.end(page); }
  if (u === "/scene.js") f = sceneFile;
  else if (u.startsWith("/three/")) f = path.join(threeDir, path.basename(u));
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
    console.log(`${outArg}: ${W}x${H}`);
  } finally { await browser.close(); server.close(); }
});

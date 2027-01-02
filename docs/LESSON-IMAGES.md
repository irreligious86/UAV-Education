# Lesson header images (trial, 7 December 2026)

This file is the format and pipeline reference. Since 22 December 2026 new images are produced by local neural
networks on the owner's machine; the rollout status is in `docs/PLAN.md`.

Alex asked to try a lesson image instead of the drawn diagrams: "стилизовать каждый урок изображением из интернета
согласно тематике урока", free licences only, the author named under the picture, a wide band at the top of the
lesson. The lessons that carry it are listed under "Credits" below; Alex approves each one before the next is made. If it does not earn its place, the
rollback is three lines: drop the `image:` block from the two lessons' front matter (RU and EN) and delete
`assets/img/lessons/`.

## What the file is

Not a photograph. A photograph fights seventeen themes at once: it keeps its own colours, it is bright against a dark
page and dark against a light one, and a 1600 px JPEG costs more than the lesson's text. So the band shows a
**line-art mask** made from the photograph:

- RGBA WebP, 1200 px wide, white RGB, **alpha = Sobel edge strength** of the photo plus a tonal wash, quantised to
  8 levels (that is what keeps the file under 100 KB);
- **the wash is what gives the drawing volume** (Alex, 7 December: «добавь чуть более реалистичности и стиля»).
  Edges alone are a wireframe; the wash puts back the dark side of a motor bell and the body of a propeller blade.
  It is capped at 0.42 of a full-strength edge, so the outline still carries the picture. It is also **gated by the
  edge map, blurred**: a wash that followed darkness alone filled the whole band — a blurred floor is dark too —
  and the subject drowned in it. The gate is high where the picture has detail and near zero over smooth
  background, so the object is shaded and the background stays empty;
- the page paints it with a gradient, not a flat colour: the section hue (`--sec`) pulled toward the page's own text
  colour at the top and toward the HUD accent at the bottom (`color-mix(in oklab, …, var(--gc-ink))`). Mixing in the
  ink is what keeps a shaded drawing readable on the light theme, where the bare section hue is a pastel and a
  low-alpha wash over white disappears; on a dark theme the same mix goes lighter instead of darker. All three
  pictures are in `foundation` today, so the per-section hue will only show once another section gets one;
- `mask` with `contain`, not `cover`: the object has to stay readable. A full-width band with `cover` crops a motor
  to a stripe of metal.
- a 56 px grid and a fade to the surface colour sit over it, the same furniture as the rest of the UI;
- browsers without `mask-image` are given nothing instead of a flat rectangle (`@supports not`).

The drawing is a derivative work of the photograph, so the credit line keeps the photograph's author and licence.

## Front matter

```yaml
image:
  src: f-motors-esc.webp            # a file in assets/img/lessons/, missing file = no band, no error
  alt: "Статор бесколлекторного мотора: обмотки на зубцах, в центре подшипниковый узел"
  caption: "Обмотки статора бесколлекторного мотора"
  author: Medvedev
  license: CC BY-SA 3.0
  license_url: https://creativecommons.org/licenses/by-sa/3.0
  source_url: https://commons.wikimedia.org/wiki/File:Stator_Winding_of_a_BLDC_Motor.jpg
```

`scripts/build_site.py` (`module_hero`) reads the block, checks the file is there and writes the band between the
breadcrumb and the lesson title. Every language carries the same block, so the body lines stay aligned; after the
block is added to the English original, `scripts/stamp_lesson_hash.py <id>` marks the Russian and Ukrainian files
current again (`docs/I18N.md`).

## Credits

| Lesson | Picture | Author | Licence | Source |
|---|---|---|---|---|
| f-motors-esc | stator of a brushless motor | Medvedev | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Stator_Winding_of_a_BLDC_Motor.jpg |
| f-micro-whoop | Meteor65 whoop | SokilFPV | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Whoop_drone_Meteor65.jpg |
| f-aero-props | propeller on a motor, side view | Ali.yusuf7 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Propeller_of_a_Quadcopter_-_Side_view.jpg |

Course renders (`kind: render`, CC BY-NC-SA 4.0, source = the scene file in `tools/img/render3d/scenes/`):

| Lesson | Picture | Scene |
|---|---|---|
| rf-antennas | lollipop, patch and dipole antennas | `rf-antennas.js` |
| link-vtx | video transmitter with heatsink, pigtail and antenna | `link-vtx.js` |
| link-elrs | ELRS transmitter module and receiver | `link-elrs.js` |
| link-digital-video | digital air unit, antennas and camera | `link-digital-video.js` |
| link-edgetx | handheld radio transmitter | `link-edgetx.js` |
| link-telemetry-radios | ground and air telemetry radios | `link-telemetry-radios.js` |
| el-battery-packs | LiPo and Li-Ion 4S2P packs | `el-battery-packs.js` |
| el-wiring | connectors, tinned wire and soldering iron | `el-wiring.js` |
| el-measure | multimeter probes on a power board | `el-measure.js` |
| f-frame-mech | bare 5" carbon frame | `f-frame-mech.js` |
| f-fc-sensors | flight controller stack | `f-fc-sensors.js` |
| f-power | charger, LiPo with cell checker, LiPo bag | `f-power.js` |
| f-safety | extinguisher, glasses, props off, first aid | `f-safety.js` |
| f-starter-kit | goggles, ducted quad, compact radio | `f-starter-kit.js` |
| f-physics | a 5" quad in hover, props as discs | `f-physics.js` |
| f-mechanics | quad on a CG balancer, motor on a scale | `f-mechanics.js` |
| f-electricity-101 | linear regulator, buck board, capacitor, resistor | `f-electricity-101.js` |
| f-components-choice | flat-lay of build parts | `f-components-choice.js` |
| ops-weather | windsock, anemometer, forecast | `ops-weather.js` |
| ops-field | the packed field case and a landing pad | `ops-field.js` |
| ops-maintenance | the maintenance bench: log, opened quad, cell checker, hex drivers | `ops-maintenance.js` |
| ops-pilot-training | simulator practice: radio cabled to a laptop with a gate course, goggles | `ops-pilot-training.js` |
| bf-intro | the FC and ESC stack on USB, a 5" quad behind | `bf-intro.js` |
| bf-setup-scratch | first power-up: props off, smoke stopper, USB | `bf-setup-scratch.js` |
| bf-cli | a terminal on a laptop, the FC on USB, a pinout card | `bf-cli.js` |
| bf-ports | an FC wired to a receiver, a GPS puck and a VTX | `bf-ports.js` |

Generated on Alex's PC (`kind: render`, same licence, source = the prompt record in `tools/img/genai/`):

| Lesson | Picture | Record |
|---|---|---|
| ops-applications | an industrial hexacopter with a gimbal camera | `ops-applications.json` |
| ops-case-studies | a crashed quad, a lost propeller, the battery thrown out | `ops-case-studies.json` |
| aero-wing | an unmanned airplane, straight wing, tailplane, tractor prop | `aero-wing.json` |
| des-thrust-stand | a motor and prop on a load-cell thrust stand | `des-thrust-stand.json` |
| est-gnss | a GNSS puck on a carbon mast | `est-gnss.json` |
| comp-raspberry | a blank black single-board computer | `comp-raspberry.json` |
| rf-link-budget | a dish and a yagi on a pan bracket | `rf-link-budget.json` |
| per-depth-avoid | a stereo depth camera | `per-depth-avoid.json` |
| per-mapping | a straight-wing mapping airplane with a belly camera | `per-mapping.json` |
| nav-rtk | an RTK base: tripod, geodetic antenna, radio | `nav-rtk.json` |
| per-fpv-footage | a 5" quad with an action camera on top | `per-fpv-footage.json` |
| ap-payload | a multirotor lowering a parcel on a winch line | `ap-payload.json` |
| ap-quadplane | a quadplane: wing, tail, lift props on booms | `ap-quadplane.json` |
| per-landing | a carbon quad with a downward camera | `per-landing.json` |

Scenes (`kind: scene`, same licence, source = the prompt record in `tools/img/genai/`):

| Lesson | Picture | Record |
|---|---|---|
| ap-ekf | a navigator's table: lines on a chart meet under brass dividers, a compass | `ap-ekf.json` |

## Scenes: the reference style (Alex, 2026-12-27)

`ap-ekf` is the reference for new pictures. A scene shows the meaning and the mood of the lesson, not just a part, and
the subjects differ from lesson to lesson; a drone appears only where the lesson needs one. The order, one lesson at a
time: read the title and, if needed, the first paragraphs; describe the picture; Alex approves the description; the
local models draw it; Alex approves the result; only then it is published.

The local model draws a whole scene in colour, 1792 x 1024, wide and low, with the subject in the middle.
`tools/img/make_scene_band.py` turns it into the band: grey, slightly see-through, soft edges, painted by the page in the
section hue (`.lesson-hero__art--scene`). `--accent` keeps chosen parts, such as brass, in their own colour in a second
file. In `night-ops` everything is red. 
Size (Alex, 2026-12-27): one height for the band on every lesson and page, 237 px at most, because a taller one takes the
lesson's place. New scenes fill the width of the frame where that does not spoil the picture: at full width the band is
about 3.7 : 1 (880 x 237), so describe a wide, low scene (`--crop 0.27`) with nothing important near the top and bottom.

## Making a render (no photograph, no network)

1. `cd tools/img/render3d && npm install` once (three.js; `node_modules/` is ignored).
2. Write `scenes/<lesson>.js` exporting `build(THREE, aspect) → { scene, camera, exposure }`: light materials on a
   black background, no ground plane (it would leak into the alpha), a warm key light with shadows and a cool rim.
3. `node render.js scenes/<lesson>.js /tmp/x.png 2400 1000` (it also writes the silhouette pass `/tmp/x.sil.png`),
   then `python3 tools/img/make_hero_mask.py /tmp/x.png assets/img/lessons/<lesson>.webp --crop 0.42 --silhouette
   /tmp/x.sil.png`. The result is a duotone: alpha is the outline, grey is the shading; the page paints the outline
   in a deep tone of the section hue and the shading in a light one (`.lesson-hero__art--duo`), so it reads the same
   on light and dark themes. Detail comes from the scene: rounded edges (`RoundedBoxGeometry` from
   `three/addons/`), small parts, and `env` in the scene's return value for a room reflection map on metal.
4. Front matter as for a photograph, with `kind: render`, `license: CC BY-NC-SA 4.0` and `source_url` at the scene
   file on GitHub; check the header in a dark and a light theme.

## Generated on Alex's PC (Alex, 2026-12-12)

To save Claude's usage, atmospheric and object pictures are drawn by a local model on Alex's PC; Claude writes the
task and reviews the result. Technical pictures where geometry carries the lesson (ports, soldering, wiring) stay
three.js renders. Circuit boards too: FLUX covers every PCB in fake silkscreen lettering, and asking for "no text"
makes it worse (f-esc-firmware, 12 Dec: 12 variants, all rejected). Counted airframes too: FLUX cannot draw a coaxial X8 and
turns most multirotors into DJI-like quads, so a lesson about a specific layout (X8, octo, VTOL) gets a render.

1. Setup lives outside the repository in `D:\uav-imggen` (ComfyUI in its own venv, FLUX.1-schnell fp8 —
   Apache 2.0, so the output may be published; `start.ps1` / `stop.ps1`). `worker.py` takes `tasks\<lesson>.json`
   (`prompt`, `width` 1344, `height` 768, `variants` 6, `seed`), renders the variants one by one with a pause and
   writes `out\<lesson>\v1..v6.png` and a contact sheet `sheet.jpg`.
2. The step reviews `sheet.jpg`, then the candidate at full size. Reject: a wrong number of arms or propellers,
   asymmetric or floating parts, any lettering, logos or a recognisable commercial product. A rejected task is
   re-queued with a changed prompt or seed.
3. The picked PNG is copied to `Documents\uav-img-tmp` (the folder linked to the session), staged, and run through
   `make_hero_mask.py --crop 0.42` (no silhouette pass is needed). The prompt, seed and choice are recorded in
   `tools/img/genai/<lesson>.json`, which the front matter's `source_url` points to.

### On Linux, with Z-Image (Alex, 2026-12-13)

The generator moved to Alex's Linux machine (`/mnt/ai/uav-imggen`, outside the repository). Z-Image Turbo
(Apache 2.0) replaced FLUX: it draws real materials and, with a prompt that says "blank board, no printing",
clean circuit boards too (comp-raspberry). It does not keep a black background — it always builds a studio with a
floor or velvet — so every variant goes through background removal (BiRefNet, `tools/isolate.py` there) before
the mask. A local vision model (qwen2.5vl:7b) screens all variants: lettering, floor, a DJI look, colour, a non-black
edge, cut-off subject and the task's own checks (part counts); Claude checks the pick. The local screen misses
crops and wrong subjects (it passed a manned aircraft with a cockpit), so that last look stays. Records in
`tools/img/genai/` name the variant, how many of twelve passed and why the pick won.

## Rules for adding more

1. **Wikimedia Commons or Unsplash only**, and only a licence that allows a derivative with attribution. Check the
   file page itself, not a search result; `CC BY-SA` means the credit keeps the licence name and a link to it.
2. Fetching from Wikimedia needs a User-Agent with contact information (a bare one gets HTTP 429); the repository URL
   does. Never put an account e-mail in it.
3. The picture must be of the thing the lesson is about, not an illustration of the mood. A whoop lesson gets a whoop.
4. Build the mask from the largest version available, crop to about 0.58–0.62 of the height first, and keep the file
   under about 150 KB. The two knobs that differ per photograph are `--crop` and `--lo` (the edge threshold, a
   percentile: raise it for a textured photo). `--shade 0` falls back to the pure line art of the first version. `assets/img/lessons/` is left out of the service worker's precache (`write_pwa`): the band is
   decoration and must not cost an offline install.
5. `alt` describes what is drawn, for a student with a screen reader; `caption` is the one line under the band.

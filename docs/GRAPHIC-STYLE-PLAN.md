# Graphic styling: rollout plan for lesson images

Asked for by Alex on 8 December 2026 («составить план по внедрению графической стилизации»). The plan for taking
the lesson hero images from three lessons to the whole course. It changes nothing by itself: every image still goes
through Alex's approval, and stage 0 has to be answered before any new image is made.

## Where it stands

- **Done: 3 of 176 lessons** — `f-motors-esc`, `f-micro-whoop` (approved), `f-aero-props` (approved 8 Dec).
- **The style is settled** and reproducible: a photograph turned into a white line-art mask with a gated tonal wash
  for volume (`tools/img/make_hero_mask.py`: RGBA WebP, 1200 px, 8 alpha levels, 35–85 KB), shown in the lesson
  header over a gradient in the section's colour, working in all 11 themes; the credit sits behind an «(i)» in the
  corner. Alex's standing notes: more realism and volume; he does not supply links — the photograph is chosen by
  Claude, in the established style; each image is approved by him, with a link to the lesson.
- **How an image is made today:** a search on Wikimedia Commons from Alex's desktop (the build container cannot reach
  image hosts), download, mask, check in light and dark themes, commit, link to Alex. About 20–30 minutes each when
  the desktop is linked; impossible when it is not.

## Stage 0 — decisions before any new image (Alex)

| # | Question | Why it blocks | Recommended |
|---|---|---|---|
| G1 | **Licence.** The three masks derive from CC BY-SA photographs; the course is CC BY-NC-SA. A BY-SA derivative cannot be relicensed NC | every further image repeats the problem | license the images separately as CC BY-SA (a line in `README` and in the «(i)» credit); from now on prefer CC0, public-domain and CC BY sources, which carry no such conflict |
| G2 | **Scope.** A hero image for every lesson, or only where a physical object exists | 176 images against roughly 90; a Kalman filter or a CLI has no photograph | photographs for lessons about hardware and field work; for abstract lessons either no hero, or the lesson's own key diagram promoted into the header (no licence, no search, already translated) |
| G3 | **Approval flow.** One link per image, or a batch page | at one message per image, 90 images are 90 interruptions | a private review page per section: all candidates side by side, approve or reject each in one sitting |
| G4 | **Where the images are made.** Only with Alex's desktop linked, or allow the build container to fetch from Wikimedia Commons | today the work can only happen while his computer is on | allow `commons.wikimedia.org` and `upload.wikimedia.org` for the container, if his plan permits; otherwise batch the downloads for the sessions when the desktop is linked |

## Stage 1 — the pipeline (2–3 hourly steps, no decision needed beyond stage 0)

1. `tools/img/` gets a manifest: `data/lesson-images.json` — per lesson: source URL, author, licence, crop, the mask
   parameters used, approval state (`candidate` / `approved` / `rejected`), so an image can be rebuilt and audited.
2. A checker in the build (`scripts/check_images.py`): every hero has a manifest row with author and licence; file
   size under 100 KB; the licence is on the allowed list from G1; alt text and caption exist in all three languages.
3. The review page from G3, generated from the manifest (not linked from the site).
4. The existing three images get their manifest rows; `f-aero-props` is approved or replaced.

## Stage 2 — rollout by section (after stage 1)

Order: what a new student opens first, and where a photograph says the most. Sizes assume G2 as recommended.

| # | Section | Lessons | With a photograph | Subjects |
|---|---|---:|---:|---|
| 1 | foundation | 23 | ~18 (3 done) | frame, flight controller, battery, radio, goggles, field, weather, maintenance |
| 2 | link | 7 | 7 | transmitter, ELRS module, VTX, antennas, digital air unit |
| 3 | electronics | 11 | ~9 | wiring, connectors, multimeter and oscilloscope, DroneCAN node, battery pack |
| 4 | betaflight | 23 | ~8 | hardware-facing lessons only (ports, GPS, servos, LED, HD video); the rest take a diagram |
| 5 | design | 4 | 4 | thrust stand, wing, large frame |
| 6 | ardupilot, inav, px4 | 53 | ~18 | airframes: wing, VTOL, heavy lifter, GPS and compass mast, gimbal |
| 7 | companion | 30 | ~14 | Raspberry Pi, Jetson, ESP32, cameras, depth sensor, landing marker |
| 8 | estimation, tools, ros2, math | 25 | ~5 | GNSS antenna, RTK base; the rest take a diagram or nothing |

About **80 photographs** beyond the three done. At 20–30 minutes each that is 30–40 hours of image work, in
practice 10–12 per session with the desktop linked: **7–8 sessions**, each ending with one review page for Alex.
A rejected image is replaced in the next session; nothing unapproved is published — candidates live on the review
page only.

## Hourly image (Alex, 8 December 2026)

Alex's rule: «ежечасно автозапуск разработки, параллельно ещё ежечасно по одной картинке». Every hourly run makes
one lesson image besides its queue step, without his desktop. Since the container cannot reach Wikimedia, the image
is a **course render**: a small three.js scene of the lesson's object (`tools/img/render3d/scenes/<lesson>.js`),
rendered headless (`node tools/img/render3d/render.js scenes/<lesson>.js out.png 2400 1000`) and turned into a
duotone with its silhouette pass (`make_hero_mask.py --silhouette`, `docs/LESSON-IMAGES.md`). The scene is the course's own work, so the image is
CC BY-NC-SA 4.0 like the course and the G1 conflict does not arise; front matter carries `kind: render` and a
`source_url` pointing at the scene file, and the «(i)» credit reads "course render".

Order (one per hour; a lesson that already has an image is skipped):

1. `rf-antennas` — done 8 Dec, approved by Alex 8 Dec
2. `link-vtx` — done 8 Dec (duotone, more detail: Alex asked for depth of tone, volume and realism), approved by Alex 8 Dec; `rf-antennas` re-rendered as a duotone too
3. `link-elrs` — done 8 Dec, approved by Alex 8 Dec
4. `link-digital-video` — done 8 Dec, approved by Alex 8 Dec
5. `link-edgetx` — done 8 Dec, approved by Alex 8 Dec
6. `link-telemetry-radios` — done 8 Dec, approved by Alex 8 Dec
7. `el-battery-packs` — done 8 Dec (LiPo and Li-Ion 4S2P), approved by Alex 8 Dec
8. `el-wiring` — done 8 Dec, approved by Alex 8 Dec
9. `el-measure` — done 8 Dec, approved by Alex 8 Dec
10. `f-frame-mech` — done 8 Dec, approved by Alex 8 Dec
11. `f-fc-sensors` — done 8 Dec, approved by Alex 8 Dec
12. `f-power` — done 8 Dec (charging bench: charger, cell checker, LiPo bag), approved by Alex 8 Dec
13. `f-safety` — done 9 Dec, approved by Alex 10 Dec
14. `f-starter-kit` — done 9 Dec, approved by Alex 10 Dec
15. `f-physics` — done 9 Dec, approved by Alex 10 Dec
16. `f-mechanics` — done 10 Dec, approved by Alex 10 Dec
17. `f-electricity-101` — done 10 Dec, approved by Alex 10 Dec
18. `f-components-choice` — done 10 Dec, approved by Alex 10 Dec
19. `ops-weather` — done 10 Dec, approved by Alex 10 Dec
20. `ops-field` — done 10 Dec, approved by Alex 10 Dec
21. `ops-maintenance` — done, approved by Alex 11 Dec
22. `ops-pilot-training` — done, approved by Alex 11 Dec
23. `bf-intro` — done, approved by Alex 11 Dec
24. `bf-setup-scratch` — done, approved by Alex 11 Dec
25. `bf-cli` — done, approved by Alex 11 Dec
26. `bf-ports` — done 11 Dec, waiting for approval
27. `ops-applications` — done 12 Dec, approved by Alex 12 Dec, first picture from the local GPU (FLUX.1-schnell, see `docs/LESSON-IMAGES.md` § "Generated on Alex's PC"), waiting for approval
28. `ops-case-studies` — done 12 Dec (local GPU, round 2 of 2), approved by Alex 12 Dec
29. `f-esc-firmware` — the GPU failed twice (lettering on the board): back to a three.js render
30. `aero-wing` — done 12 Dec on the GPU (a conventional airplane; FLUX would not draw a tailless pusher wing), waiting for approval
31. `ap-heavy` — the GPU cannot draw a coaxial X8 (12 variants: quads); a sprayer quad was clean but would mislead in an X8 lesson: three.js render
32. `payload-gimbal` — queued on the GPU 12 Dec
33. then the rest of foundation, electronics, design and the airframe lessons in the stage 2 order

Shapes stay generic: no brand names, logos or recognisable commercial products.

## Stage 3 — the rest of the styling (optional, after the images)

- Section pages and the home page: one composed image per section, built from that section's approved masks.
- Abstract lessons (G2): the key diagram in the header, in the same gradient frame.
- Social preview images (`og:image`) generated from the hero, so a shared link shows the lesson's picture.

## What does not change

- No image is published without Alex's approval. No photograph of an identifiable person. Sources and authors are
  always credited behind the «(i)».
- Images stay out of the service worker's precache; a lesson without an image looks as it does today.
- The diagrams (383 SVG files) are a separate system and keep their own style and translation pipeline.

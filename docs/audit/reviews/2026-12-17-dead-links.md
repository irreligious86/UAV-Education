# Dead external links and PX4 version links (plan slot 26), 17 December 2026

Input: the weekly external link report (issue #1, run of 14 December 2026: 1342 URLs, 15 dead, 23 flaky).
Only the 15 dead URLs were handled; the flaky ones (mostly HTTP 403 to bots) were not touched.

## How the URLs were checked

This session's network policy refuses direct connections to most of the publishers' hosts, so `curl`
could not re-probe the 15 URLs. Each URL was instead checked three ways:

1. the 404 in the GitHub runner report of 14 December;
2. a fetch of the old URL (a live failure was seen for the OpenCV 5.x and QGC Stable_V5.0 pages; for the
   others the fetch tool only returned an old stored copy, which says nothing about the page today);
3. a search restricted to the publisher's own domain for the current page, then a fetch of the candidate
   to confirm that it holds what the lesson cites it for.

The Wayback Machine (web.archive.org) is blocked from this session, so no archive snapshots were used.
The new Betaflight pages `guides/current/GPS-Rescue`, `guides/current/VTX` and `app/*` were already cited
elsewhere in the course and passed the same weekly check, which confirms the new path scheme.

## Replacements

| Old URL | New URL | How verified | Lessons |
|---|---|---|---|
| https://aiag.org/FMEA | https://blog.aiag.org/its-here...claim-your-copy-of-the-new-aiag-vda-fmea-handbook-today | AIAG's own announcement of the AIAG & VDA FMEA Handbook; states the 7-step approach and Action Priority replacing RPN (the two facts in the citation). The handbook's product page, https://www.aiag.org/training-and-resources/manuals/details/FMEAAV-1, names the handbook but not those two facts | eng-systems |
| https://betaflight.com/docs/development/battery | https://betaflight.com/docs/wiki/guides/current/Battery | "Battery Monitoring": `amperage_meter_scale` (mV/10A for ADC, centiamps for virtual) and `amperage_meter_offset` (mA / centiamps) | bf-setup-scratch |
| https://betaflight.com/docs/wiki/configurator/motors-tab | https://betaflight.com/docs/wiki/app/motors-tab | "Motors Tab": motor test sliders, motor direction, props-off warning | bf-setup-scratch |
| https://betaflight.com/docs/wiki/configurator/power-tab | https://betaflight.com/docs/wiki/app/power-tab | "Power & Battery Tab": voltage meter scale, amperage meter scale and offset | bf-setup-scratch |
| https://betaflight.com/docs/wiki/guides/current/gps-rescue-v4-5 | https://betaflight.com/docs/wiki/guides/current/GPS-Rescue | "GPS Rescue", covers 4.4 and later: settings (`GPS_RESCUE_MIN_SATS`, return altitude, altitude modes), phases, sanity checks, landing, old `GPS_RESCUE_THROTTLE_P/I/D` names (≤ 4.5.3). Link text "GPS Rescue 4.5" changed to "GPS Rescue (4.4 and later)" | bf-intro, bf-setup-scratch |
| https://betaflight.com/docs/wiki/guides/current/vtx-tables | https://betaflight.com/docs/wiki/guides/current/VTX | "VTX" page, section "VTX Tables": `vtxtable` CLI, bands, power levels, loading a table in the Video Transmitter tab | link-vtx |
| https://docs.opencv.org/5.x/d9/d0c/group__calib3d.html | https://docs.opencv.org/5.0/main_modules/calib.html | OpenCV 5.0 split calib3d; the "calib" reference documents `calibrateCameraExtended` with `stdDeviationsIntrinsics`, `stdDeviationsExtrinsics`, `perViewErrors`. Link text "calib3d" changed to "OpenCV 5.0 — calib" | per-camera |
| https://docs.qgroundcontrol.com/Stable_V5.0/en/qgc-user-guide/settings_view/video.html | https://docs.qgroundcontrol.com/Stable_V5.1/en/qgc-user-guide/settings_view/video.html | "Video" settings: sources RTSP, UDP h.264, UDP h.265; UDP URL default 0.0.0.0:5600, RTSP URL | per-camera |
| https://fettec.freshdesk.com/support/solutions/articles/60000468482-how-to-use-caps-and-fettec-spike-absorber- | https://fettec.net/media/pdf/cf/1e/c0/FETtec_ESC_45a_Manual.pdf | FETtec 4in1 ESC 45A manual, p. 5: for 6S an additional capacitor, minimum 470 µF, 50 V, ESR < 1 Ω. Link text changed to "FETtec — 4in1 ESC 45A Manual". See doubts | el-power-design |
| https://gensace.de/news/lipo-battery-charging-discharging-safety-info | https://gensace.de/pages/lipo-battery-guide | Gens Ace "LiPo Battery Guide": never discharge below 3 V per cell under load. Title changed to "LiPo Battery Guide", access date to 2026-12-17 | f-power |
| https://library.wmo.int/idurl/4/35713 | https://library.wmo.int/records/item/35713-manual-on-codes-international-codes-volume-i-1 | Same record id; WMO's aviation resources page links it as Manual on Codes Volume I.1, Part A Alphanumeric Codes (FM 15 METAR, FM 51 TAF live there). The record page itself renders by script, so its text could not be read | ops-weather |
| https://www.caa.co.uk/media/mszna0xi/the-drone-code-march-2026.pdf | https://www.caa.co.uk/media/csmfqbs1/the-drone-code-march-2026.pdf | Same document: CAP2320 "The Drone and Model Aircraft Code", March 2026; A1/A3, FPV observer, night light, insurance | f-regulations |
| https://www.gps.gov/technical/icwg/IS-GPS-200N.pdf | https://www.gps.gov/sites/default/files/2025-07/IS-GPS-200N.pdf | Same document, IS-GPS-200 Rev N (1 Aug 2022): L1 C/A minimum −158.5 dBW, C/A code 1023 chips at 1.023 Mcps, 1 ms | est-gnss |
| https://www.imrbatteries.com/content/molicel_p45b.pdf | https://www.molicel.com/wp-content/uploads/INR21700P45B_1.2_Product-Data-Sheet-of-INR-21700-P45B-80109.pdf | Molicel's own data sheet, version 1.2 (as cited): 4500 mAh, 3.6 V, 16.2 Wh, 70 g max, 45 A continuous | des-sizing |
| https://www.nxp.com/docs/en/user-guide/UM10204.pdf | unchanged | Not confirmed dead: NXP's own site search and the NXP community still give this URL as the only official location of UM10204 Rev 7.0; the alternative `webapp/Download?colCode=UM10204` link asks for a login. Probably a bot block; re-check by hand in a browser | emb-protocols |

Each replacement was made in the Russian lesson and in its English and Ukrainian translations
(`i18n/en/content/...`, `i18n/uk/content/...`). None of the 15 URLs appears in `content/pages/` or `data/`.

## PX4 documentation links v1.17 → v1.18

| Lesson | Link | Decision |
|---|---|---|
| f-mechanics | `flight_stack/controller_diagrams.html` | switched: further reading, no version fact; the v1.18 page has the same structure (multicopter cascade, FW position controller with TECS, FW attitude) |
| comp-intro | `companion_computer/index.html` | switched: the lesson's statement (MAVLink or uXRCE-DDS for ROS 2 on the companion port) matches the v1.18 page |
| ap-plane-tuning | `config_fw/index.html` | switched: the "PX4: same stages" paragraph names `FW_RR_*`, `FW_PR_*`, `FW_T_*`, NPFG, `FW_LND_*`; px4-setup-vtol (checked against v1.18.0) lists all these families as present in 1.18 |
| content/pages/resources.html | `https://docs.px4.io/v1.17/en/` | switched to v1.18: generic documentation root, the course targets PX4 1.18 (the English and Ukrainian pages already point to `main`) |
| px4-setup-scratch | `docs.px4.io/v1.15/en/config/safety.html` | left: outside the v1.17 scope, and the lesson pins its lab output to v1.15.4 |

## The `added` field

All 183 lessons in `content/` carry `added:` in their front matter, and so do all 183 English and 183
Ukrainian translations; the gap of 33 noted in `archive/plans-2026-12/DEV-PLAN-4W.md` had already been closed before this
slot. The `added` field is not in `data/content-manifest.json` (0 of 183 entries), but nothing reads it
there. The clone is shallow (one commit), so the existing dates could not be checked against git history.

## Translation hashes

The edits change only URLs and link text, not meaning. All 28 affected translations were current before
the edit; their `source_hash` was moved to the new hash of the Russian file (see the commit for the list).

## Doubts for a fact checker

- el-power-design, theory: "FETtec for its 4-in-1 35/45 A on 6S, at least 470 µF at 50 V together with
  its Spike Absorber". The 45A manual says 470 µF / 50 V; the 35A manual says 330 µF / 50 V and the
  supplied 337CKE050M; neither manual mentions the Spike Absorber (the FETtec 470 µF 50 V capacitor
  product page says it is for use with the Spike Absorber). The sentence should be corrected in a separate
  fact change.
- bf-setup-scratch, notes: "the 4.5 documentation page names a minimum start distance of 30 m". The
  current GPS Rescue page gives no number for `GPS_RESCUE_MIN_START_DIST`, so this statement now has no
  live source; the source-code value (15 m, range 10–30) stays the one to trust.
- ops-weather: the WMO record page could not be read (script-rendered); the identification rests on
  the record id and WMO's own index page.
- NXP UM10204: left unchanged, see above.

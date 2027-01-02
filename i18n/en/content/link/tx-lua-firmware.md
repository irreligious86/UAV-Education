---
id: tx-lua-firmware
title: "Radio scripts for each firmware: Betaflight, INAV, ArduPilot, PX4"
level: L2
readingTime: 50 min
firmware: EdgeTX 2.12 (checked against 2.12.6) · Betaflight 2025.12 · INAV 9.1 · ArduPilot 4.7 · PX4 1.18 · ExpressLRS 4.1
status: published
added: 2026-12-17
tags:
  - EdgeTX
  - Lua
  - telemetry
  - CRSF
  - radio
related:
  - tx-lua-widgets
  - link-edgetx
  - link-elrs
  - inav-telemetry-gcs
  - ap-lua
next:
  - ops-field
---

## summary
A radio script does one of two jobs: it changes settings on the aircraft from the radio, or it shows what the aircraft reports. Which of the two you can get depends on the flight firmware, not on the radio. Betaflight has an official setup tool, Betaflight TX Lua Scripts 1.8.0, which edits PIDs, rates, filters and the VTX over MSP inside the telemetry link. INAV has no setup tool, only a telemetry display, INAV Lua Telemetry 2.4. ArduPilot has the Yaapu telemetry script, which needs passthrough telemetry turned on with `RC_OPTIONS` or `SERIALn_PROTOCOL`, and a parameter menu that the radio's CRSF tool can open. PX4 has no script of its own: it sends standard CRSF or FrSky sensors, and over CRSF only with a custom build. On top of all four sit the link tools: the ExpressLRS Lua and TBS Agent Lite. This module covers what each firmware offers, where each package goes on the SD card for color and black-and-white radios, which EdgeTX version each one needs, what to set on the flight controller, and what each failure message means. The lab is FMcall: a function script and a black-and-white telemetry screen that decode the flight-mode string of all four firmwares, with a desktop test harness. The code runs without a radio; installing it takes ten minutes.

## theory
### Two kinds of radio script
The previous module, `tx-lua-widgets`, covered how EdgeTX runs Lua: five script types, the folders on the SD card, the widget lifecycle. This one is about what the scripts that people actually install do, and why the list is different for each flight firmware.

There are two kinds of script on the radio, and they need different things from the link:

- **Setup tools.** They read and write settings on another device. They live in `/SCRIPTS/TOOLS` and run by hand from the Tools menu, full screen. Some of them talk to the flight controller through MSP (the MultiWii Serial Protocol, Betaflight's and INAV's settings protocol) packed into telemetry frames: Betaflight TX Lua. Others use the CRSF parameter protocol, where each device on the link (the radio module, the receiver, a flight controller that supports it) answers with its own menu: the ExpressLRS Lua, TBS Agent Lite. A setup tool needs a two-way link: requests go up in the control frames, answers come back in the telemetry slots.
- **Telemetry displays.** They only read sensors that the radio already has after `Discover new`, or raw telemetry frames: INAV Lua Telemetry, Yaapu. On a color radio they are widgets, on a black-and-white radio they are telemetry screen scripts. A display needs the flight controller to send what the script expects: Yaapu, for example, reads ArduPilot passthrough frames, not the standard sensors.

One EdgeTX rule matters for both. A tool (a One-Time script) suspends the other Lua scripts while it runs: telemetry screens, function scripts, mix scripts, and widgets too, which resume when the tool exits (EdgeTX Lua reference, One-Time Scripts and Widget Scripts). While `bf.lua` or the ExpressLRS Lua is open, a voice script like the one in the lab goes quiet.

{{lesson:tx-lua-widgets|The mechanics under every script in this module: the five types, folders and name lengths, the widget lifecycle, reading CRSF sensors, the instruction limit and debugging in the simulator.}}

### What each firmware offers on the radio
| Firmware (course line) | Setup from the radio | Telemetry display | What carries it | Color / B&W | Radio firmware needed |
|---|---|---|---|---|---|
| Betaflight 2025.12 | Betaflight TX Lua Scripts 1.8.0 (`bf.lua`); `bfCms.lua` for the OSD menu, CRSF only | none official; the standard CRSF/FrSky sensors and your own widget | MSP over CRSF, SmartPort/FPort or GHST | both, one package | EdgeTX 2.4.0+ or OpenTX 2.3.12+ |
| INAV 9.1 | no official tool | INAV Lua Telemetry 2.4 (`iNav`) | standard CRSF or SmartPort sensors, plus INAV's mode sensors 470/480 on SmartPort | both, one package | EdgeTX 2.8.0+ (OpenTX 2.3.14+) |
| ArduPilot 4.7 | CRSF parameter menu in the ExpressLRS Lua or Agent Lite (the OSD parameter screens and Lua-scripted menus) | Yaapu (widget `yaapu` / screen `yaapu7` or `yaapu9`) | ArduPilot passthrough over S.Port, FPort or CRSF | separate folders by screen | master: EdgeTX 2.11+; `etx-otx-lua52`: EdgeTX up to 2.10 |
| PX4 1.18 | none | none official; the standard sensors | CRSF (custom build only) or FrSky D / S.Port | — | — |

The sections below go through the rows. The flight-mode string, which all four send over CRSF and which the lab decodes, has its own section after them.

{{fw:betaflight}}

### Betaflight: the TX Lua Scripts
The current release is 1.8.0 (the tagged commit is from 11 December 2025; the release files are dated 23 January 2026). Requirements from its README:
- telemetry enabled in Betaflight and supported by the receiver and the radio module
- EdgeTX 2.4.0 or newer (OpenTX 2.3.12 or newer)
- ExpressLRS 2.0.1 or newer, TBS Crossfire/Tracer 2.11 or newer
- FrSky SmartPort with updated receiver firmware
- ImmersionRC Ghost in the `Race250` mode
- the radio's module baud rate set to 400K for Crossfire, Tracer and ExpressLRS
The README gives no list of supported Betaflight versions, only "use the most recent stable release". In practice each page checks the MSP API version that the flight controller reports and hides itself if the firmware is too old (`pages.lua`).

**Installation.** The README says it in capitals: do not copy the contents of the repository onto the SD card. Download the release zip `betaflight-tx-lua-scripts_1.8.0.zip` and copy the contents of its `obj` folder to the SD card root. You know you did it right if `bf.lua` is in `/SCRIPTS/TOOLS`. The release puts on the card:

| Path | What it is |
|---|---|
| `/SCRIPTS/TOOLS/bf.lua` | "Betaflight setup", the main tool |
| `/SCRIPTS/TOOLS/bfCms.lua` | "Betaflight CMS": the flight controller's OSD menu on the radio screen, CRSF only |
| `/SCRIPTS/BF/` | pages, MSP transports, screen layouts, rate tables, cached VTX tables and board info (`VTX_TABLES/<mcuId>.lua`, `BOARD_INFO/<mcuId>.lua`) |
| `/SCRIPTS/FUNCTIONS/bfbkgd.lua` | background function script: sets the flight controller's clock and sends RSSI over MSP |
| `/SCRIPTS/FUNCTIONS/bfpids.lua` | function script that reads the PIDs aloud |
| `/SOUNDS/en/p.wav`, `i.wav`, `d.wav`, `dsetpt.wav` | sounds for `bfpids.lua` |

The first run after an install or an upgrade compiles the scripts and returns to the Tools menu: `bf.lua` sees that `COMPILE/scripts_compiled.lua` does not return `true` and runs `COMPILE/compile.lua`, which shows "Compiling..." and calls `loadScript(file, 'c')` on each file, so a `.luac` appears next to each `.lua`. Start the tool a second time to use it.

**Color and black-and-white.** 1.8.0 is one tool for both. It picks the layout by screen resolution and stops with `<width>x<height> not supported` if it does not know the screen. Supported: 128x64, 128x96 and 212x64 (black-and-white), 480x272, 480x320, 320x480 and 320x240 (color). Controls are the same on all radios: PAGE for the next page, a long PAGE for the previous one, ENTER to edit, a long ENTER for the function menu, EXIT. The README on the master branch describes a new LVGL interface for color radios on EdgeTX 2.11.7 / 2.12.1+, a Blackbox page and an 800x480 layout; none of that is in 1.8.0, only in the nightly builds. If what you see on the radio does not match the README, check which README you are reading.

**Pages.** VTX Settings, Profiles, PIDs 1 and 2, Rates, Advanced PIDs, Simplified Tuning, Filters 1 and 2, System / Motor, Battery, Receiver, Failsafe, GPS Rescue and GPS PIDs, Trim Accelerometer, OSD Elements. A page appears only if the MSP API is new enough and the feature exists: VTX Settings needs API 1.36 and a VTX, OSD Elements needs 1.45, GPS Rescue needs 1.41 and GPS. The function menu has `save page`, `reload`, `reboot`, `acc cal`, `vtx tables` (API 1.42+) and `board info` (API 1.44+).

**Saving.** A change does nothing until you save it: a long ENTER, then `save page`. The script sends the page's MSP write, then `MSP_EEPROM_WRITE`, and for the Battery, Failsafe and System / Motor pages also `MSP_REBOOT`: the flight controller restarts (`ui.lua`, pages with `reboot = true`). The screen shows "Saving..." and, if no answer comes, "Retrying". So: never save a page with a reboot while the aircraft is armed, and after a reboot the link and telemetry come back only once the flight controller has started again.

**Betaflight CMS** (`bfCms.lua`) is the flight controller's own OSD menu, drawn on the radio screen through CRSF displayport frames (0x7D). The README says "TBS Crossfire/Tracer only"; Betaflight's own code also handles the displayport over ExpressLRS, but the README does not promise it. The README warning: single presses only; a long press exits the script without closing the CMS, and the aircraft will not arm while the CMS is open.

**The background script** `bfbkgd.lua` is set up as a special or global function (`Lua Script`, `bfbkgd`). It asks for the API version, sets the flight controller's clock from the radio and then sends the radio's RSSI with `MSP_SET_TX_INFO`, but only if the flight controller has no other RSSI source.

**What the flight controller needs.** Telemetry must be on: Betaflight starts the telemetry code only with `feature TELEMETRY`, and it turns that feature on by itself on a freshly unconfigured board. CRSF telemetry then goes back over the same UART as the receiver input, at 420000 baud on the flight controller side. MSP over telemetry is compiled in by default (`USE_MSP_OVER_TELEMETRY`). On the ELRS side the telemetry ratio must not be `Off`: the answers to MSP requests travel in the telemetry slots, and with `Off` the module gets no downlink at all, reports the link as lost, and EdgeTX resets RSSI, so the script never gets past `Waiting for connection`. Neither the Betaflight README nor the ELRS documentation gives a recommended ratio for the script; the course module `link-edgetx` suggests 1:8 or faster while you tune, because at sparse ratios the pages load slowly.

**Messages.** The script's own texts tell you how far it got:

| On screen | What the script waits for | Usual cause |
|---|---|---|
| `Waiting for connection`, a blinking `No Telemetry` | `getRSSI()` is above 0 | no link, or the link has no telemetry, for example the ELRS telemetry ratio `Off` |
| `Waiting for API version` | an answer to `MSP_API_VERSION` | RSSI is there (the receiver sends its own link statistics) but MSP gets no answer: `feature TELEMETRY` off, the module baud rate |
| `Waiting for device ID` | the MCU ID (API 1.42+) | the same, one step later |
| `Checking options...`, `Checking GPS...`, `Checking VTX...`, `Checking OSD (SD)...` | which features the flight controller has (API 1.41+) | the same, one step later still |
| `N/A` on a page | the page's read failed | answers are lost; try `reload` |
| `Telemetry protocol not supported!` | a SmartPort, CRSF or GHST transport | the radio module is not one of the three |
| `No VTX table!` | the radio's own copy of the VTX table, `VTX_TABLES/<mcuId>.lua` on the SD card | it was never downloaded or the download failed: run `vtx tables` from the function menu (a flight controller without a VTX simply has no VTX page) |

The causes in the right column are a reading of the code (`ui_init.lua`, `api_version.lua`, `mcu_id.lua`, `features_info.lua`, `PAGES/vtx.lua`, `protocols.lua`), not an official list: the README has no troubleshooting section.

{{/fw}}

### How the tool talks to the flight controller
MSP over CRSF uses three frame types: 0x7A a request, 0x7B an answer (in chunks of up to 58 bytes), 0x7C a write (in chunks of 8 bytes, the old OpenTX limit on outgoing telemetry). The script sends from address 0xEA (the radio) to 0xC8 (the flight controller). Each chunk has a status byte:
- a sequence number in bits 0–3
- a start-of-message flag in bit 4
- the MSP version in bits 5–6
- an error flag in bit 7
An XOR checksum follows the payload in the last chunk, and the script checks it on MSP v1 answers (`MSP/common.lua`). Over SmartPort and FPort MSP goes in frames 0x30 (request) and 0x32 (answer) with 6 bytes of payload each; over GHST in 0x21, 0x22 and 0x28. The script tries SmartPort, then CRSF, then GHST, by whichever push function the radio has (`protocols.lua`).

Two practical consequences. First, everything the tool does is paced by the telemetry slots: one answer chunk per slot, and a page of 30–60 bytes takes one or a few slots, so at 250 Hz and 1:64 (one slot every 256 ms, `link-elrs`) a page loads noticeably slower than at 1:8. Second, after `MSP_EEPROM_WRITE` Betaflight ignores the next 5 telemetry requests while the flash is written (`TELEMETRY_REQUEST_SKIPS_AFTER_EEPROMWRITE` in `telemetry/msp_shared.c`), which is why "Saving..." can take a moment and turn into "Retrying" on a sparse link.

INAV uses the same three CRSF frame types for MSP. That is why the question "does `bf.lua` work with INAV" comes up. The script's README does not mention INAV. INAV 9.1.0 reports MSP API 2.5, which the script reads as 2.05 and takes as newer than any Betaflight, so it would show every Betaflight page and send Betaflight's MSP layouts. INAV also has no CRSF displayport, so `bfCms.lua` has nothing to talk to. Do not use the Betaflight scripts on INAV.

{{fw:inav}}

### INAV: a telemetry display, no setup tool
INAV has no official setup tool for the radio. Its own `docs/Telemetry.md` points radio users to one thing, the OpenTX Telemetry Widget, which is still called INAV Lua Telemetry (repository `iNavFlight/OpenTX-Telemetry-Widget`, tag 2.4 of 9 July 2026). The older project `iNavFlight/LuaTelemetry` (and `teckel12/LuaTelemetry`) ends at v1.7.5 from February 2021 with requirements of INAV 2.1 and OpenTX 2.2.3; guides that tell you to copy `iNav.lua` from there are describing that old version.

Requirements of 2.4:
- INAV 6.0+
- EdgeTX 2.8.0+ (or OpenTX 2.3.14+)
- a FrSky receiver (X, R9, D) or any CRSF receiver (Crossfire, ELRS)
With CRSF some data is missing: HDOP, GPS altitude and some secondary flight-mode messages. With OpenTX, Crossfire is not fully supported; EdgeTX is recommended.

**Installation.** Download `LuaTelemetry.zip` (not the source code), copy its `SCRIPTS` and `WIDGETS` folders to the SD card root. Then:

- black-and-white radio: Model → Display, set a screen to `Script` and pick `iNav` (`/SCRIPTS/TELEMETRY/iNav.lua`);
- color radio on EdgeTX before 2.11: a full-screen layout, then the `iNav` widget (`/WIDGETS/iNav/main.lua`);
- color touchscreen radio on EdgeTX 2.11+ (TX16S and similar): pick the `App Mode` layout, not `Full screen`, then the widget.

Discover the sensors after the GPS has a fix, otherwise the GPS sensors are not in the list yet. The package has layouts for 800x480 (TX16S MK3), 480x320 (TX15) and 480x272 radios. On a Taranis-class radio `not enough memory` is common: the widget's own documentation (Tips and Common Problems) says so.

**What INAV must send.** Unlike Betaflight, INAV does not turn telemetry on by default: `feature TELEMETRY` is off unless the board's target sets it. For CRSF set `serialrx_provider = CRSF`; telemetry then goes back over the same UART at 420000 baud, no separate port. INAV 9.1.0 always sends attitude, battery and flight mode over CRSF, GPS with `feature GPS`, vario and barometric altitude with a barometer, RPM with the ESC sensor, airspeed with a pitot. Over SmartPort the widget also reads INAV's two mode sensors: 470 (seven digits: modes, failsafe, arm state) and 480 (GPS fix, HDOP, satellites). Before INAV 8.0 they were called `Tmp1` and `Tmp2`; the widget reads both names. What each digit means and all the INAV telemetry settings are in `inav-telemetry-gcs`.

{{lesson:inav-telemetry-gcs|INAV telemetry in full: ports and protocols, sensors 470/480 digit by digit, the CRSF flight-mode list and the bandwidth of each link.}}

{{/fw}}

{{fw:ardupilot}}

### ArduPilot: Yaapu and passthrough telemetry
Yaapu (FrskyTelemetryScript) is the telemetry display for ArduPilot, and only for ArduPilot: its README says it does not work with INAV, Betaflight or any other flight stack. It does not read the standard sensors. It reads ArduPilot **passthrough** telemetry: ArduPilot-specific frames with attitude, altitude, modes, failsafes and the text messages the autopilot sends (the same messages a ground station shows). Passthrough goes over S.Port, FPort or CRSF; with CRSF, ArduPilot packs it into CRSF frames of its own.

**Which package.** The project has no numbered releases; the author says to install from master. EdgeTX 2.11 or newer: master. EdgeTX up to 2.10 and OpenTX 2.3.8+: the `etx-otx-lua52` tag. Inside master, the files are sorted by screen:

| Radio | Folders to copy | Result on the SD card | How to show it |
|---|---|---|---|
| color 480x272 (TX16S, TX16S MKII, T16, T18) | `OTX_ETX/color_common/SD`, then `OTX_ETX/c480x272/SD` | `/WIDGETS/yaapu/` (code, `cfg`, `images`, `sounds`), `/IMAGES/yaapu/maps` | the `yaapu` widget in a full-screen layout |
| color 800x480, 480x320, 320x480, 320x240 | `color_common`, then `c800x480`, `c480x320`, `c320x480` or `c320x240` | the same | the same |
| black-and-white 128x64 (TX12, TX12 MKII, QX7, Zorro, Boxer…) | `OTX_ETX/bw_common/SD`, then `bw128x64` | `/SCRIPTS/TELEMETRY/yaapu7.luac` (shipped precompiled), `/SCRIPTS/TELEMETRY/yaapu/`, `/MODELS/yaapu/`, `/SOUNDS/yaapu0/` | Model → Display, a screen of type `Script`, `yaapu7` |
| black-and-white 212x64 | `bw_common`, then `bw212x64_f2` (X9D, X9D Plus) or `bw212x64_f4` (X9D Plus 2019, X9E) | the same with `yaapu9` | `yaapu9` |

After copying, power-cycle the radio: widgets are read only at startup. If the guide you follow mentions `/SCRIPTS/YAAPU/CFG`, it describes the old 1.9.x layout; the current one keeps model settings in `/WIDGETS/yaapu/cfg/` and maps in `/IMAGES/yaapu/maps`. Settings (language, battery alarms, cell count, units, CRSF support) are in the `Yaapu Config` tool on color radios; on black-and-white radios a long press of MENU while the telemetry screen is open, or the same tool on radios without a MENU key. The only sensor Yaapu needs besides the built-in receiver ones is GPS: run `Discover new` while the script is running.

**What ArduPilot must send** (ArduPilot Copter 4.7.3 parameter docs):

| Link | Parameters | Note |
|---|---|---|
| S.Port | `SERIALn_PROTOCOL = 10` (FrSky SPort Passthrough), `SERIALn_OPTIONS = 4` (half duplex) or `7` (inverted, half duplex) | try 132 if the signal is weak |
| FPort | `SERIALn_PROTOCOL = 23` (RCIN), same `SERIALn_OPTIONS` | telemetry goes back over the control wire |
| CRSF / ELRS | `SERIALn_PROTOCOL = 23` (RCIN), `RSSI_TYPE = 3`, `RC_OPTIONS` + 256 (bit 8, passthrough over CRSF) | for ELRS also bit 13 (+8192, 420 kbaud); in Yaapu Config turn on CRSF |

`SERIALn_PROTOCOL = 29` is not CRSF telemetry: it is "Crossfire VTX", VTX control only. With CRSF passthrough, no serial port may be set to protocol 10 at the same time (ArduPilot CRSF telemetry page). Three more `RC_OPTIONS` bits change what the radio sees: bit 9 (+512) stops the "Link rate … Telemetry rate …" text that ArduPilot sends on every ELRS rate change, bit 11 (+2048) uses link quality as RSSI, bit 12 (+4096) adds `*` to the flight mode while disarmed (the lab uses it).

**ELRS rates for passthrough.** From the Yaapu wiki: passthrough over ExpressLRS needs ELRS 2.x or newer; ArduPilot 4.1 needs a telemetry rate of 50 Hz or more, ArduPilot 4.2 and newer 25 Hz or more. The telemetry rate is the packet rate divided by the ratio: 50 Hz at 1:2 gives 25 Hz, 200 Hz at 1:8 gives 25 Hz, 250 Hz at 1:64 gives about 4 Hz, which is not enough. The tested combinations in the wiki are 50 Hz 1:2, 100 Hz 1:2 and 1:4, 200 Hz 1:2, 1:4 and 1:8. With passthrough on, ArduPilot sends the native CRSF sensors less often to leave room.

**The parameter menu.** ArduPilot answers the CRSF parameter protocol: the ExpressLRS Lua or Agent Lite lists it as a device on the link with the parameters of the OSD parameter screens. It is on by itself when an OSD is active (`OSD_TYPE` other than 0); without an OSD, `OSD_TYPE = 4` (TX only) turns it on. Since 4.7, Lua scripts on the flight controller can add their own CRSF menus. Exactly how the menu looks in each radio tool was not checked for this module.

**ELRS MAVLink mode** is the other way to get ArduPilot data to the radio: ELRS 3.5.0+ on the module and receiver, TX Backpack 1.5.0+, Link Mode = MAVLink in the ELRS Lua, ratio fixed at 1:2; on ArduPilot `SERIALn_PROTOCOL = 2`, `SERIALn_BAUD = 460` (the ExpressLRS page; ArduPilot's own Crossfire page gives 115, so check the page for your version), `RSSI_TYPE = 5`. The module turns MAVLink into CRSF sensors for EdgeTX. Yaapu over MAVLink does not work with ELRS 3.x; the ELRS documentation says it is supported from 4.x. Details and the bandwidth are in `link-telemetry-radios`.

**Lua on the flight controller is a different thing.** ArduPilot also runs Lua scripts on the autopilot itself, from `APM/scripts` on its SD card, with `SCR_ENABLE = 1`. Those control the aircraft; radio scripts only talk to it. The only point where they meet is the CRSF menus that 4.7 scripts can publish.

{{lesson:ap-lua|Lua on the ArduPilot autopilot: SCR_ENABLE, APM/scripts, the ready applets and fault injection; not to be confused with Lua on the radio.}}

{{/fw}}

{{fw:px4}}

### PX4: the standard sensors only
PX4 has no transmitter script of its own. The PX4 v1.18 documentation does not name any for CRSF; its FrSky page mentions only the third-party LuaPilot for Taranis, and notes that there are no sound files for PX4 flight modes. (This is a negative finding: nothing official was found, which is not the same as proof that nothing exists.)

What PX4 can send:

- **CRSF.** "PX4 does not include the CRSF protocol support by default" (PX4 v1.18 docs, CRSF telemetry). You build firmware with the `crsf_rc` driver instead of `rc_input`, then set `RC_CRSF_PRT_CFG` (the port, for example TELEM1) and `RC_CRSF_TEL_EN = 1`. The driver sends four frame types in turn, at most one every 100 ms and only while RC frames arrive, so each type comes about every 400 ms: battery (voltage, current, mAh, %), GPS (position, ground speed, heading, altitude, satellites), attitude, flight mode. The generic `rc_input` sends the same frames only on boards that support output on the RC port. Not on a single-wire port: the driver turns telemetry off there.
- **FrSky D and S.Port.** The `frsky_telemetry` driver on the port set in `TEL_FRSKY_CONFIG`: voltage, current, altitude, vario, fuel, GPS, and the flight mode as a number in `Tmp1`, satellites and fix in `Tmp2`. PX4 also sends two custom IDs, 0x5000 (`nav_state`) and 0x5001 (GPS fix); ArduPilot passthrough uses 0x5000 for text messages, so PX4 telemetry is not passthrough, and Yaapu cannot read it.

On the radio this means: the standard sensors, logical switches, voice on values, and, if you want more, your own widget or script. PX4's CRSF flight mode is a full word ("Position", "Return", "Mission"; landing, loiter and takeoff all show as "Auto"), longer than the four characters of the other firmwares, so a layout made for "ANGL" may cut it off.

{{/fw}}

### Link tools: the ExpressLRS Lua and TBS Agent Lite
The link tools configure the radio module and the receiver, whatever the flight firmware. Two changes from the older guides:

**ExpressLRS.** The Lua scripts now ship from their own repository, `ExpressLRS/Lua`; the latest is v1.1.0. The new package needs EdgeTX 2.12.1+ (or 3.0) and ExpressLRS 3.5.4+ on the module, uses native EdgeTX controls on color radios and adds VTX Admin and telemetry scripts for black-and-white radios. The original single-file `elrs.lua` is now `expresslrs-lua-legacy.zip`, for older EdgeTX, OpenTX and low-memory radios. Install: delete the old ExpressLRS scripts from `/SCRIPTS/TOOLS`, unzip the package to the SD card root keeping the folders, start it from Tools → `ExpressLRS`. The header shows `C` when the module is connected to a receiver, `-` when it is not, and a `Model Mismatch` pop-up appears when a receiver answers but the wrong model is selected. `Other Devices` lists the other CRSF devices on the link (the receiver, and a flight controller that answers CRSF: Betaflight answers with its name and zero parameters, ArduPilot with its menu). `VTX Administrator` sends band, channel, power and pit mode to the flight controller through the receiver, on `[Send VTX]` and again whenever the module sees the receiver connect; the flight controller then sets the VTX.

The new package splits radios by EdgeTX version, and some radios cannot follow. STM32 F2 radios stop at EdgeTX 2.11 (the latest of that line is 2.11.9): RadioMaster TX12 (the first version), FrSky QX7, X9D/X9D+, X9 Lite, X-Lite, Jumper T-Pro, T12 and others in the edgetx.org list. They stay on the legacy `elrs.lua`. The TX12 MKII (STM32F407) and the TX16S take EdgeTX 2.12 and the new package. Check your radio's line on edgetx.org before you install anything that asks for 2.12.

**TBS Agent Lite** is the radio tool for Crossfire and Tracer: `tbs-agent-102-etx.zip` for EdgeTX, `tbs-agent-100-legacy.zip` for FreedomTX/OpenTX, from the TBS download page. It configures the module and the receivers from the Tools menu; TBS recommends Agent Web or Desktop for firmware updates. EdgeTX itself has no built-in menu for CRSF devices: its own Tools list has the model locator, the spectrum analyser and a Ghost module menu, and everything for CRSF comes from a Lua tool.

Packet rate, telemetry ratio and what each setting of the ExpressLRS Lua does are in `link-elrs`; the computer-side tools (EdgeTX Buddy, the ExpressLRS Configurator, TBS Agent Web) are on the course's online tools page.

{{lesson:link-elrs|Packet rate and telemetry ratio in detail: how often telemetry slots arrive, which is what paces every script in this module.}}

### The flight-mode string: one sensor, four dialects
All four firmwares send a CRSF flight-mode frame (0x21), and EdgeTX turns it into the `FM` sensor: `getValue("FM")` returns a string with telemetry and 0 without it (`tx-lua-widgets`). The strings look alike and mean different things:

| | Betaflight 2025.12.5 | INAV 9.1.0 | ArduPilot 4.7.3 | PX4 1.18.0 |
|---|---|---|---|---|
| Armed, examples | `ACRO`, `ANGL`, `HOR`, `AIR`, `RTH`, `PASS` | `ACRO`, `ANGL`, `HOR`, `RTH`, `WRTH`, `WP`, `CRUZ`, `AH`, `TURT` | `STAB`, `ALTH`, `LOIT`, `AUTO`, `GUID`, `LAND`, `RTL ` (with a trailing space) | `Manual`, `Altitude`, `Position`, `Mission`, `Return`, `Offboard` |
| Disarmed | the same mode with a suffix: `*` ready to arm, `!` arming disabled, `?` GPS Rescue not ready | instead of the mode: `OK` ready, `!ERR` arming disabled, `WAIT` waiting for GPS | the same mode; `*` at the end only with `RC_OPTIONS` bit 12 | the same mode, no marker |
| Failsafe | `!FS!` (no suffix even when disarmed) | `!FS!` (armed only) | no failsafe string: you see the mode the failsafe switched to (`RTL `, `LAND`) | no failsafe string |
| How often | with the CRSF telemetry schedule | with the CRSF telemetry schedule | every 0.5 s (2 Hz); about every 2 s with `RC_OPTIONS` bit 8 (CRSF passthrough, as in the Yaapu setup) | one of four frames in turn, at least 100 ms apart |

Sources: `src/main/telemetry/crsf.c` of Betaflight and INAV, `AP_CRSF_Telem.cpp` and `mode.h` of ArduPilot, `crsf_rc/CrsfRc.cpp` of PX4, at the tags in the header. One Betaflight detail: in 2025.12.5 Alt Hold and Pos Hold switch Angle on as well, and the angle test comes first, so these modes are sent as `ANGL`, never `ALTH` or `POSH`. Betaflight 2026.12.2 (newer than the course line) reorders the tests and really sends `ALTH`, `POSH` and `PHFL` (position hold failed). Older guides show a different Betaflight: 4.5 sent `WAIT` while disarmed with GPS on and no fix or home (`crsf.c` on 4.5-maintenance); 2025.12 sends the mode with a suffix instead, `?` when GPS Rescue is not ready.

**A real link loss is not `!FS!`.** On ELRS and CRSF the flight-mode string travels in the same downlink that was lost, so when the radio link drops, the radio receives no `!FS!` at all: the `FM` sensor goes stale and FMcall reports *telemetry lost* (the double vibration). The radio sees `!FS!` only when the failsafe starts while the link still works, for example from a failsafe switch (`BOXFAILSAFE`) on the bench.

Three traps follow from the table, and the lab code handles each:

1. **`!FS!` ends in `!`.** A Betaflight script that treats "ends with `!`" as "arming disabled" calls a failsafe a disarmed state. Test for `!FS!` before the suffix.
2. **"Disarmed" is spelled differently.** In Betaflight the mode stays and a suffix is added; in INAV the mode is replaced by `OK` / `!ERR` / `WAIT`. A script written for Betaflight sees INAV's `OK` as an armed mode called "OK".
3. **ArduPilot and PX4 may not tell you the arm state at all.** Without bit 12, ArduPilot's `STAB` is the same string armed and disarmed; PX4 never marks it. A script that announces "armed" must say "unknown" for these, or read the arm state from somewhere else.

### Installing from the SD card without breaking the radio
- **Back up the whole SD card first.** Packages overwrite files with the same names, and a half-copied package is harder to clean up than to restore.
- **Copy what the release says, not the repository.** Betaflight: the contents of `obj` from the release zip. INAV: `SCRIPTS` and `WIDGETS` from `LuaTelemetry.zip`. Yaapu: `color_common` or `bw_common` first, then the folder for your screen. ExpressLRS: the release zip, old scripts removed first.
- **Check the EdgeTX version before the package.** The SYS key opens the radio settings; the version is on the Version page. A package that needs 2.12.1 will not run on a radio capped at 2.11; for those take the legacy or older package.
- **Color or black-and-white decides the script type.** A color radio has no telemetry screens; a black-and-white radio has no widgets. A package for both (Betaflight, INAV) puts files in both places; Yaapu has separate folders.
- **Name lengths.** A telemetry screen script: at most 6 characters before `.lua` (`yaapu7`, `fmscr`). A function script: at most 8 in the EdgeTX 2.12 source (`LEN_FUNCTION_NAME`), while the older 2.10 Lua reference says 6, so 6 is the safe choice (`fmcall`). A longer name is not offered in the menu.
- **Compile step and `.luac`.** Betaflight compiles on the first run; Yaapu ships precompiled `.luac` for black-and-white radios. If you later edit a `.lua` by hand and a newer `.luac` sits next to it, the radio may load the `.luac`: delete it.
- **After copying, restart.** Widgets are read at startup; telemetry and function scripts are loaded when the model is selected.

### Memory on black-and-white radios
A black-and-white radio has only 128–192 KB of RAM in total (EdgeTX Lua reference, Saving Memory), and Lua gets part of it. All scripts share that part:
- the telemetry screen
- the function scripts
- the mix scripts
- a tool
When an allocation fails, Lua raises `not enough memory`, EdgeTX stops the script and shows `Script panic`. The usual cases: the INAV widget on a Taranis-class radio, or a large tool on top of a telemetry screen (the INAV LuaTelemetry issue template warns about running the Betaflight scripts and Lua Telemetry together on a Taranis). Remedies, in the order to try them:

- run one large script at a time: a telemetry screen and a tool from two projects is the classic overload;
- use the precompiled `.luac` that the package ships, or let the package compile itself (`bf.lua` does);
- split your own code into modules loaded with `loadScript` and drop references you no longer need, so the garbage collector can free them; the lab's decoder is a separate file for this reason;
- create no tables or long strings in `run`; work with local numbers and short strings.

A color radio has far more memory, and there the usual limit is the instruction limit per call, covered in `tx-lua-widgets`.

### Place in the system
- **Receives:** the telemetry stream that the flight firmware sends and the link carries (`link-elrs`, `link-protocols`), the sensors that EdgeTX discovered (`link-edgetx`), the script types and limits of EdgeTX (`tx-lua-widgets`), the flight-controller settings that switch telemetry and passthrough on (`bf-ports`, `inav-telemetry-gcs`, `ap-setup-scratch`).
- **Provides:** PID, rate, filter and VTX changes at the field without a computer (Betaflight); a telemetry screen and voice alerts per firmware for the pilot; the last mode and position on the screen for finding a crashed aircraft (`ops-field`).
- **If you get this wrong:** a `save page` on the Failsafe or Battery page reboots the flight controller; a Betaflight script on INAV writes the wrong settings layout; a script that reads `!FS!` as "disarmed" stays silent in a failsafe; Yaapu with the wrong `SERIALn_PROTOCOL` shows `No telemetry` while the standard sensors work; a 2.12 package on a 2.11 radio does not start at all.

## practice
> **Lab card**
> - **Goal:** build FMcall, a flight-mode decoder for Betaflight, INAV, ArduPilot and PX4, check it on a desktop test harness and, if you have the hardware, hear it work on the bench
> - **Equipment and software:** a computer with Lua 5.3 (`apt install lua5.3`; WSL on Windows), the course repository (`tools/lua/FMcall`, `tools/lua/fm_harness.lua`); for hardware, any EdgeTX 2.11+ radio (color or black-and-white), an aircraft with CRSF/ELRS telemetry on any of the four firmwares, props off
> - **Input data:** the flight-mode table in the theory; the strings your own flight controller sends (step 1); for ArduPilot, the value of `RC_OPTIONS`
> - **Steps:** 1 is the bench with props off (record the strings); 2–4 are computer work (code, syntax check, harness, your own cases); 5 is the radio, optional
> - **Expected result:** a table of your flight controller's strings; the `luac5.3 -p` output; the harness log with `decoder: 22 of 22 cases pass` and your cases added; on hardware, five events heard
> - **Pass criteria:** `luac5.3 -p` is silent for the three files; the harness prints `22 of 22` and exits with 0; the Betaflight session gives the arm tone on `ANGL`, the failsafe alarm on `!FS!` and two low tones on `ACRO*`; your own strings from step 1 are added as cases and pass; on hardware, arm, disarm, mode change, failsafe and link loss each give their sound; in full in the self-check at the end
> - **Typical errors:** testing `!` before `!FS!` makes a failsafe read as "disarmed"; INAV `OK` taken as an armed mode; ArduPilot without bit 12 reported as "armed"; `RTL ` compared with `"RTL"` without trimming; a file name longer than 6 characters is not offered in the menu (8 for a function script in the 2.12 source, but keep to 6)
> - **Safety:** props off for every step with the aircraft, but the motors still spin when armed: hold or secure the frame, keep hands and cables clear, disarm before you touch it; abort on smoke, a burning smell, a hot ESC or motor or an unexpected spin-up: disarm and unplug the battery and the USB cable; no flight in this lab, and the first flight with FMcall follows the site radii (15 m, 30 m for 7″+ and X8); the failsafe test only on the bench; first back up the whole SD card; FMcall is an extra cue, not a replacement for the radio's own telemetry alarms

The lab needs no hardware up to step 5. FMcall has three files:
- a decoder `fmdec.lua` that turns the `FM` string into a mode, an arm state, "ready to arm" and failsafe for the firmware you name
- a function script `fmcall.lua` that beeps on arm, disarm, failsafe, mode change and telemetry loss
- a telemetry screen `fmscr.lua` for black-and-white radios
The decoder is a separate file loaded with `loadScript`: both scripts share it, the harness tests it on its own, and on a black-and-white radio it is one more way to keep memory down.

### Step 1. Record what your flight controller sends
With props off, power the aircraft and the radio, run Telemetry → `Discover new`, and open the telemetry screen (or the widget) that shows `FM`. Write down the string in five states: disarmed with arming blocked (for example, right after power-up with the arm switch on, or with the throttle up), disarmed and ready, armed in your main mode, armed in a second mode, and failsafe. For the failsafe use the firmware's own test, props off and the frame held or secured: Betaflight and INAV only with a failsafe switch (`BOXFAILSAFE`), because with the radio off nothing can read `FM` and on ELRS the link loss takes the telemetry with it; ArduPilot by switching the radio off for a moment and back on, then reading the mode it switched to (`RTL ` or `LAND`) once the link is back. On ArduPilot note `RC_OPTIONS` and whether `*` appears when disarmed. Without hardware, take the strings from the theory table and the Companion simulator (Telemetry Simulator, `FM` field).

| State | Your string | Expected for your firmware |
|---|---|---|
| disarmed, arming blocked | | `ACRO!` / `!ERR` / `STAB*` (bit 12) / `Manual` |
| disarmed, ready | | `ACRO*` / `OK` / `STAB*` / `Manual` |
| armed, main mode | | `ACRO` / `ANGL` / `STAB` / `Position` |
| armed, second mode | | |
| failsafe | | `!FS!` / `!FS!` / `RTL ` or `LAND` / `Return` or `Auto` |

### Step 2. Read the code
The decoder, `tools/lua/FMcall/SCRIPTS/FMCALL/fmdec.lua`:

```lua
local M = {}

local function decode(fw, s, apStar)
  if type(s) ~= "string" or s == "" then return nil end
  if fw == "bf" then
    -- Failsafe gets no suffix, and "!FS!" already ends in "!": test it before the suffix.
    if s == "!FS!" then return s, nil, nil, true, "failsafe" end
    local c = s:sub(-1)
    if c == "*" then return s:sub(1, -2), false, true, false, "ready to arm" end
    if c == "!" then return s:sub(1, -2), false, false, false, "arming disabled" end
    if c == "?" then return s:sub(1, -2), false, true, false, "GPS rescue not ready" end
    return s, true, nil, false, nil
  elseif fw == "inav" then
    -- Disarmed INAV sends one of three words instead of the mode, with no suffix.
    if s == "OK" then return s, false, true, false, "ready to arm" end
    if s == "!ERR" then return s, false, false, false, "arming disabled" end
    if s == "WAIT" then return s, false, false, false, "waiting for GPS" end
    return s, true, nil, s == "!FS!", nil
  elseif fw == "ap" then
    -- name4() of the mode, e.g. "LOIT" or "RTL " (trailing space); "*" only when disarmed and bit 12 set.
    local star = s:sub(-1) == "*"
    local mode = (star and s:sub(1, -2) or s):gsub("%s+$", "")
    if not apStar then return mode, nil, nil, false, nil end
    if star then return mode, false, nil, false, "disarmed" end
    return mode, true, nil, false, nil
  elseif fw == "px4" then
    -- Full words ("Position", "Return"), no arm state.
    return s, nil, nil, false, nil
  end
  return s, nil, nil, false, "unknown firmware"
end

M.decode = decode
return M
```

**What this block is.** This file is already in the course repository at the path above: you open it in a text editor to read it and do not retype it. It is a Lua module with one function, `decode(fw, s, apStar)`: `fw` is the firmware (`bf`, `inav`, `ap` or `px4`), `s` is the `FM` string from telemetry, and `apStar` says whether ArduPilot marks the disarmed state with `*`. The function returns five values in this order: the mode, `armed`, `ready`, `fs` for failsafe, and a short note in words. Find the branch of your firmware and follow one string from step 1 through it by hand.

It returns five values instead of a table: no table is created on each call. `armed` has three states, `true`, `false` and `nil`, and `nil` is an answer in itself: the string cannot tell. For Betaflight the `?` suffix gives "ready" because Betaflight checks `!` first: with `?` arming is not blocked, only GPS Rescue is not ready.

The function script, `tools/lua/FMcall/SCRIPTS/FUNCTIONS/fmcall.lua`:

```lua
local FW = "bf"        -- "bf", "inav", "ap" or "px4": the firmware of this model
local AP_STAR = false  -- ArduPilot only: true if RC_OPTIONS has bit 12 (+4096) set

local decode
local seen, lost = false, false
local pMode, pArmed, pFs

local function init()
  decode = loadScript("/SCRIPTS/FMCALL/fmdec.lua")().decode
end

local function poll(loud)
  local v = getValue("FM")           -- a string with telemetry, 0 without it
  if type(v) ~= "string" or v == "" then
    if seen and not lost then
      lost = true
      if loud then playHaptic(400, 100); playHaptic(400, 0) end
    end
    return
  end
  lost = false
  local mode, armed, _, fs = decode(FW, v, AP_STAR)
  if loud and seen then
    if fs and not pFs then
      playTone(400, 600, 100); playHaptic(600, 0)            -- failsafe
    elseif armed == true and pArmed == false then
      playTone(1800, 150, 0)                                 -- armed
    elseif armed == false and pArmed == true then
      playTone(900, 120, 80); playTone(900, 120, 0)          -- disarmed
    elseif mode ~= pMode and armed ~= false then
      playTone(1300, 60, 0)                                  -- mode change in the air
    end
  end
  pMode, pArmed, pFs, seen = mode, armed, fs, true
end

return {
  init = init,
  run = function() poll(true) end,         -- while the special function's switch is ON
  background = function() poll(false) end, -- while it is OFF: keep the state, no sound
}
```

**What this block is.** The second file of the same folder in the repository, also for reading and not for retyping. EdgeTX calls `init` once when it loads the script, `run` while the switch of the special function is on, and `background` while it is off. Each call goes through `poll`: it reads the telemetry value `FM`, passes it to the decoder from the block above, compares the result with what it remembered from the previous call and plays a tone or a vibration only when something changed. The two lines at the top, `FW` and `AP_STAR`, are the only ones you edit for your model (step 5).

Three decisions to notice. The special function's switch is a mute: with it off, `background` keeps tracking the state, so turning it on does not announce something that happened a minute ago. The first value after power-up only sets the state (`seen`), so connecting to an armed aircraft does not beep "armed". A mode change is announced only when the aircraft is not known to be disarmed: on the ground you flip mode switches without beeps; for ArduPilot without bit 12 and for PX4 every change beeps, because the arm state is unknown. The tones are `playTone(frequency, duration, pause)` in Hz and ms, the vibration `playHaptic(duration, pause)` (EdgeTX Lua reference, Audio). The black-and-white screen `fmscr.lua` uses the same decoder and draws the raw string, the mode in large letters (inverted in failsafe), `ARMED` / `DISARMED` / `arm state ?` and the note.

### Step 3. Syntax check and the test harness
From `tools/lua` in the repository:

```bash
luac5.3 -p FMcall/SCRIPTS/FMCALL/fmdec.lua FMcall/SCRIPTS/FUNCTIONS/fmcall.lua FMcall/SCRIPTS/TELEMETRY/fmscr.lua
lua5.3 fm_harness.lua
echo $?
```

**Where to type this.** In a terminal on the computer (on Windows inside WSL), after `cd` into the `tools/lua` folder of the course repository; nothing is connected to the radio or the aircraft. Both programs come with the `lua5.3` package from the lab card. The first line checks the syntax of the three files without running them, the second runs the test harness, and the third prints the exit code of the harness: 0 means that every decoder case passed.

`luac5.3 -p` prints nothing when the syntax is fine. The harness stubs `getValue`, `getTime`, `playTone`, `playHaptic`, `loadScript` and `lcd`, and has three parts. Part 1 runs 22 decoder cases (strings from the theory table) and ends with `decoder: 22 of 22 cases pass`. Part 2 replays sessions through `fmcall.lua`; the reference output for the first one:

```
Betaflight:
  on   FM=0           -
  on   FM="ACRO!"     -
  on   FM="ANGL*"     -
  on   FM="ANGL"      tone 1800 Hz 150 ms
  on   FM="ACRO"      tone 1300 Hz 60 ms
  on   FM="!FS!"      tone 400 Hz 600 ms, haptic 600 ms
  on   FM="ACRO"      tone 1300 Hz 60 ms
  on   FM="ACRO*"     tone 900 Hz 120 ms, tone 900 Hz 120 ms
  on   FM=0           haptic 400 ms, haptic 400 ms
  on   FM="ACRO*"     -
```

**What this block is.** A part of what the harness prints, shown here for comparison: you read it and do not type it. Each line is one call of the script. The first column is the state of the special function's switch (`on` in every line of this session), `FM=` is the telemetry value fed to the script, where `0` stands for no telemetry, and the right side is what the script played: a tone with its frequency and duration, a vibration, or `-` for silence.

Read it line by line: `ACRO!` and `ANGL*` are disarmed, so the switch from ACRO to ANGLE on the ground is silent; `ANGL` without the suffix is armed; `!FS!` is the failsafe alarm, not a disarm; `0` is telemetry lost. The second session switches the special function off while arming and on again: no stale "armed" beep. The ArduPilot session without bit 12 beeps on each mode change and never says "armed"; with bit 12 it does. The harness prints the largest number of Lua VM instructions per call (78 for the reference code; it counts only `fmcall.lua` and `fmdec.lua`). Part 3 draws `fmscr.lua` on a 128 × 64 stub for six cases, among them `(2,14) DBL|INVERS !FS!` for a Betaflight failsafe. The exit code is 0 only if every decoder case passes.

### Step 4. Your own cases
Add the strings from step 1 to the `cases` table at the top of `fm_harness.lua`, one line each:
- firmware
- string
- `apStar`
- the mode you expect
- `armed`
- `ready`
- `fs`
Run the harness again. If a case fails, decide which is wrong: your expectation or the decoder. Two cases worth adding even without hardware: Betaflight 2026.12's `PHFL` (position hold failed, armed) and INAV's `HRST` (home reset, sent up to four times and then back to the mode: the script beeps twice, once in and once out, which is a known limit of announcing every change).

### Step 5. On the radio (optional)
1. Back up the whole SD card.
2. Set `FW` (and `AP_STAR` for ArduPilot) at the top of `fmcall.lua` and `fmscr.lua`.
3. Copy the contents of `tools/lua/FMcall/` to the SD card root: `/SCRIPTS/FMCALL/fmdec.lua`, `/SCRIPTS/FUNCTIONS/fmcall.lua`, and on a black-and-white radio `/SCRIPTS/TELEMETRY/fmscr.lua`.
4. Model → Special Functions: a free line, a switch (or `ON` for always), `Lua Script`, `fmcall`. On a black-and-white radio: Model → Display, a screen of type `Script`, `fmscr`.
5. Props off. Power the aircraft, `Discover new` if `FM` is not in the list. Go through the five states of step 1 and listen: nothing on power-up, one high tone on arm, a short tone on a mode change in the air, a long low tone and vibration on failsafe, two low tones on disarm, a double vibration when you switch the aircraft off (telemetry lost).
6. Open the ExpressLRS Lua while the aircraft is on and note that FMcall is silent until you close it: tools suspend the other scripts.

Self-check: the lab is done when:
- (1) `luac5.3 -p` is silent for all three files;
- (2) the harness prints `decoder: 22 of 22 cases pass` (or more with your cases), exits with 0, and the Betaflight session matches the reference above line by line;
- (3) your strings from step 1 are in the harness as cases and pass; for each, you can say why `armed` is `true`, `false` or `nil`;
- (4) you can explain why `!FS!` is tested before the `!` suffix and why the switch-off session gives no "armed" beep;
- (5) on hardware: five events gave five different sounds, and nothing sounded at power-up.

Items 1–4 are the computer path; item 5 applies only if you have a radio and an aircraft.

## diagnostics
- **Symptom:** `bf.lua` stays on `Waiting for API version`.
  Possible cause: RSSI is there (the receiver sends its own link statistics) but MSP gets no answer: `feature TELEMETRY` is off on the flight controller; the telemetry wire between the receiver and the flight controller is missing; the module baud rate is not the one the README asks for (400K).
  What to do: `feature TELEMETRY` and `save` in the Betaflight CLI; set 400K in the module settings and try again.
- **Symptom:** `bf.lua` shows `Waiting for connection` and a blinking `No Telemetry`.
  Possible cause: no link, or the link carries no telemetry: the receiver is not bound, the radio module is off, the ELRS telemetry ratio is `Off` (the module then gets no downlink and EdgeTX resets RSSI).
  What to do: check `C` in the ExpressLRS Lua header; set a telemetry ratio other than `Off`, 1:8 or faster while tuning; check that the radio's telemetry screen shows `1RSS` and `RQly`; then the flight-controller side.
- **Symptom:** after `save page` on the Battery or Failsafe page the link drops for a few seconds.
  Possible cause: these pages send `MSP_REBOOT` after the write: the flight controller restarts, as designed.
  What to do: nothing, wait; save such pages only disarmed, never at the field with the aircraft ready to fly.
- **Symptom:** the first start of `bf.lua` shows "Compiling..." and returns to the Tools menu.
  Possible cause: the compile step after an install or upgrade, as designed.
  What to do: start it again. If it compiles on every start, the SD card is write-protected or full: `scripts_compiled.lua` is not being written.
- **Symptom:** `bf.lua` stops with `480x...` or `<WxH> not supported`.
  Possible cause: the 1.8.0 release does not know this screen (for example 800x480 on a TX16S MK3).
  What to do: configure from the Configurator; the README on the master branch lists more screens, so a nightly build may support it.
- **Symptom:** the Betaflight pages open on an INAV aircraft and show strange values.
  Possible cause: the Betaflight scripts are not made for INAV: INAV's MSP API 2.5 makes them show every page with Betaflight's data layout.
  What to do: do not save anything; close the script. INAV is configured from the Configurator; on the radio, only the telemetry display.
- **Symptom:** the INAV widget or Yaapu on a black-and-white radio shows `Script panic` / `not enough memory`.
  Possible cause: 128–192 KB of Lua memory shared with other scripts, often a second large script on another telemetry screen or a tool.
  What to do: keep one large telemetry script per model; remove other telemetry screens of type `Script`; use the precompiled `.luac` from the package; power-cycle after changes.
- **Symptom:** Yaapu shows `No telemetry` on ArduPilot, while the radio's own sensors (`RQly`, `RxBt`, `FM`) work.
  Possible cause: the standard CRSF sensors arrive, passthrough does not: `RC_OPTIONS` bit 8 is not set; CRSF support is off in `Yaapu Config`; on S.Port, `SERIALn_PROTOCOL` is 4 (FrSky SPort) instead of 10; with CRSF passthrough some other port is set to protocol 10.
  What to do: `RC_OPTIONS` + 256, CRSF on in Yaapu Config, no port with protocol 10; on S.Port, protocol 10. Reboot the flight controller after changing serial protocols.
- **Symptom:** Yaapu over ELRS works on the bench, but the screen updates slowly or messages are missing in flight.
  Possible cause: the telemetry rate (packet rate / ratio) is below 25 Hz, for example 250 Hz at 1:64.
  What to do: a combination from the Yaapu wiki: 50 Hz 1:2, 100 Hz 1:2 or 1:4, 200 Hz 1:4 or 1:8.
- **Symptom:** the new ExpressLRS Lua does not appear in Tools, or the old `elrs.lua` and the new one both appear.
  Possible cause: the new package needs EdgeTX 2.12.1+ and ELRS 3.5.4+; the old scripts were not removed.
  What to do: check the EdgeTX version; on a radio capped at 2.11 use the legacy zip; delete the old ExpressLRS files from `/SCRIPTS/TOOLS` before copying.
- **Symptom:** a PX4 aircraft sends no CRSF sensors at all, only the receiver's link sensors.
  Possible cause: CRSF telemetry is not in the default PX4 builds.
  What to do: build firmware with `crsf_rc` (without `rc_input`), set `RC_CRSF_PRT_CFG` and `RC_CRSF_TEL_EN = 1`, a full-duplex port; or use FrSky telemetry with `TEL_FRSKY_CONFIG`.
- **Symptom:** your script or FMcall says "armed" on an ArduPilot aircraft that is on the ground.
  Possible cause: without `RC_OPTIONS` bit 12 the mode string is the same armed and disarmed; the script guessed.
  What to do: set bit 12 (+4096) and `AP_STAR = true`, or treat the arm state as unknown.
- **Symptom:** FMcall (or any function or telemetry script) goes silent while you adjust something.
  Possible cause: a tool is open (`bf.lua`, the ExpressLRS Lua, Agent Lite): tools suspend all other Lua scripts.
  What to do: close the tool; never fly with a tool open.
- **Symptom:** your telemetry script or function script is not offered in the menu.
  Possible cause: the name is too long (more than 6 characters for a telemetry screen; for a function script 8 in the 2.12 source, 6 in older docs), or the file is in the wrong folder; on a color radio there are no telemetry screens at all.
  What to do: rename (`fmscr.lua`, `fmcall.lua`); check `/SCRIPTS/TELEMETRY` and `/SCRIPTS/FUNCTIONS`; on a color radio make it a widget.

## checklist
- Before any package, a copy of the whole SD card and the radio's EdgeTX version written down.
- The package matches the EdgeTX version (2.12.1+ for the new ExpressLRS Lua; Yaapu master for 2.11+) and the screen (color or black-and-white folder).
- From a release zip: the contents of `obj` (Betaflight), `SCRIPTS` and `WIDGETS` (INAV), `color_common` or `bw_common` plus the screen folder (Yaapu); never the repository itself.
- Betaflight: `feature TELEMETRY` on, a telemetry ratio other than `Off`, 400K module baud; save pages with a reboot only disarmed.
- INAV: no setup tool on the radio; `feature TELEMETRY` on (it is off by default); the telemetry widget 2.4, App Mode layout on EdgeTX 2.11+ color radios.
- ArduPilot: passthrough on (`RC_OPTIONS` + 256 for CRSF, or `SERIALn_PROTOCOL = 10` for S.Port), CRSF on in Yaapu Config, a telemetry rate of 25 Hz or more on ELRS.
- PX4: a custom build with `crsf_rc` for CRSF telemetry, or FrSky; no PX4 script to install.
- Your own script decodes the flight mode for the right firmware: `!FS!` before the suffix, INAV's `OK` / `!ERR` / `WAIT`, ArduPilot's trailing space and optional `*`, PX4's full words.
- No tool left open in flight.

## references
- Betaflight TX Lua Scripts, tag 1.8.0: README (requirements, installation, controls) and src/SCRIPTS (pages.lua, ui.lua, protocols.lua, MSP/crsf.lua), accessed 2026-12-17 | https://github.com/betaflight/betaflight-tx-lua-scripts/tree/1.8.0 | primary | A
- Betaflight 2025.12.5 source: src/main/telemetry/crsf.c (flight-mode strings) and msp_shared.c (MSP over telemetry), accessed 2026-12-17 | https://github.com/betaflight/betaflight/blob/2025.12.5/src/main/telemetry/crsf.c | primary | A
- INAV 9.1.0: docs/Telemetry.md and src/main/telemetry/crsf.c, accessed 2026-12-17 | https://github.com/iNavFlight/inav/blob/9.1.0/docs/Telemetry.md | primary | A
- INAV Lua Telemetry (OpenTX-Telemetry-Widget), tag 2.4: README and docs/Getting-Started.md, accessed 2026-12-17 | https://github.com/iNavFlight/OpenTX-Telemetry-Widget/tree/2.4 | primary | A
- Yaapu FrskyTelemetryScript: README and wiki (installation on color and black-and-white radios, passthrough over CRSF and ExpressLRS), accessed 2026-12-17 | https://github.com/yaapu/FrskyTelemetryScript | primary | A
- ArduPilot Copter 4.7.3 source: libraries/AP_RCTelemetry/AP_CRSF_Telem.cpp and RC_Channel/RC_Channels_VarInfo.h (RC_OPTIONS), accessed 2026-12-17 | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.3/libraries/AP_RCTelemetry/AP_CRSF_Telem.cpp | primary | A
- ArduPilot documentation: CRSF telemetry (passthrough, parameter editor, scripted menus), accessed 2026-12-17 | https://ardupilot.org/copter/docs/common-crsf-telemetry.html | primary | A
- PX4 v1.18 documentation: CRSF telemetry and FrSky telemetry, accessed 2026-12-17 | https://docs.px4.io/v1.18/en/telemetry/crsf_telemetry | primary | A
- PX4 v1.18.0 source: src/drivers/rc/crsf_rc/CrsfRc.cpp (frames and flight-mode words), accessed 2026-12-17 | https://github.com/PX4/PX4-Autopilot/blob/v1.18.0/src/drivers/rc/crsf_rc/CrsfRc.cpp | primary | A
- ExpressLRS: Lua script how-to (new and legacy packages, header indicators, Other Devices, VTX Administrator) and MAVLink mode, accessed 2026-12-17 | https://expresslrs.org/quick-start/transmitters/lua-howto | primary | A
- ExpressLRS/Lua releases (v1.1.0, legacy zip), accessed 2026-12-17 | https://github.com/ExpressLRS/Lua/releases | primary | A
- EdgeTX Lua Reference Guide: script types (telemetry, function, one-time), saving memory, audio functions, accessed 2026-12-17 | https://luadoc.edgetx.org/ | primary | A
- EdgeTX supported radios (which radios stop at 2.11) and release v2.12.6 notes, accessed 2026-12-17 | https://edgetx.org/supportedradios/ | primary | A
- TBS download page: Agent Lite packages for EdgeTX, FreedomTX/OpenTX and Ethos, accessed 2026-12-17 | https://team-blacksheep.com/download | primary | B
- TBS CRSF specification: parameter protocol frames and device addresses, accessed 2026-12-17 | https://github.com/tbs-fpv/tbs-crsf-spec/blob/main/crsf.md | primary | A

## notes
Checked on 2026-12-17 against the sources at the tags named in the references: Betaflight TX Lua Scripts 1.8.0 (the release zip layout, the compile step, pages and their API gates, saving and reboots, the status messages), Betaflight 2025.12.5 and 2026.12.2 (flight-mode strings, MSP over CRSF), INAV 9.1.0 (flight-mode strings, frames, `feature TELEMETRY` default), INAV Lua Telemetry tag 2.4, Yaapu master and its wiki, ArduPilot Copter-4.7.3 (parameters, flight-mode frame), PX4 v1.18.0 (CRSF and FrSky drivers), ExpressLRS/Lua v1.1.0, EdgeTX v2.12.6 and the luadoc pages. The FMcall code was checked with `luac5.3 -p` and the harness on Lua 5.3.6; the author has not run it on a radio, so the tone lengths and the layout of `fmscr.lua` may need adjusting by ear and by eye.

Not checked: the SD path of TBS Agent Lite (the download page does not state it; `/SCRIPTS/TOOLS` is expected); how exactly the ArduPilot and Betaflight devices look in the ExpressLRS Lua and in Agent Lite; a recommended ELRS ratio for the Betaflight scripts (neither project gives one); whether all four telemetry screens of a black-and-white radio can be of type `Script` (the manual says four screens, the Lua reference says three scripts); the exact path of the `Yaapu Config` tool; a length limit for widget folder names. That PX4 has no official radio script is a negative finding. In PX4 1.18.0 the CRSF ground speed is computed from the vertical velocity (`vel_d_m_s` in `CrsfRc.cpp`), which looks like a bug; the PX4 project has not confirmed it, so do not trust the CRSF ground speed sensor on PX4. The course lines are Betaflight 2025.12 and EdgeTX 2.12; newer releases (Betaflight 2026.12.2, EdgeTX 2.12.6) were read where they differ.

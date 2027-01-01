---
id: link-elrs-start
title: "ExpressLRS from zero: hardware, flashing, binding, flight controller"
level: L1
readingTime: 45 min
firmware: ExpressLRS 4.1 (checked against 4.1.0)
status: published
added: 2026-12-17
tags:
  - ExpressLRS
  - CRSF
  - binding
  - receiver
related:
  - link-protocols
  - link-elrs
  - link-edgetx
  - bf-failsafe
  - bf-setup-scratch
  - ap-setup-scratch
next:
  - link-elrs
---

## summary
ExpressLRS (ELRS) is an open radio control link: a transmitter module in or on your radio, a receiver on the aircraft, and one open firmware project for both ends. This module is the first setup, done in the order the ExpressLRS quick start gives: what hardware to buy and what to check before you pay, which software you need on the PC and on the radio, how to wire a receiver to a flight controller, what to set in Betaflight, ArduPilot, PX4 and INAV, how to update both ends to the same version, how to bind with a binding phrase, what the receiver LED is telling you, and how to finish with a bench test and a failsafe test with the props off. The numbers behind packet rate, telemetry ratio, link margin and Model Match are in `link-elrs`, the next module; here you get a working link on the bench.

## theory
### What ExpressLRS is
ExpressLRS is a radio control system with open firmware for the transmitter module and the receiver. The receiver talks to the flight controller over CRSF, the serial protocol from `link-protocols`, so on the flight controller side ELRS looks like any CRSF receiver. The current firmware is 4.1.0. Two version rules matter from the first day:

- 4.x links only with 4.x: the ELRS FAQ says that 4.1.0 works with 4.0.0, but 4.x does not work with 3.x. The transmitter and the receiver must have the same major version, the first digit.
- Support for STM32-based hardware was removed in 4.0.0: an old STM32 receiver or module stays on 3.x and cannot link with a 4.x device.

### The parts you buy
| Part | Variants | What to check |
|---|---|---|
| Transmitter module | internal (built into the radio) or external | an internal module works only in the ELRS variant of the radio |
| External module size | Micro (JR bay, as on a TX16S or QX7) or Nano (lite bay, as on a Zorro, T-Pro or X-Lite) | the bay on your radio |
| Receiver | serial (UART, CRSF to the flight controller), PWM (servos and ESCs directly, for craft without a flight controller), SPI (built into the flight controller board) | a serial receiver for this module; SPI boards have their own rules, below |
| Band | 2.4 GHz (SX1280 chip), 900 MHz (SX127x chip), dual-band (LR1121 chip) | the same band on both ends |
| Antenna connector | module: SMA or RP-SMA; receiver: U.FL (IPEX) or a ceramic antenna on the board | SMA and RP-SMA look alike: buy antennas for the one your module has |

The ELRS hardware guide calls 2.4 GHz the most popular band "given its legality, features and cost", and 900 MHz the original long-range band that still works well where Wi-Fi pollution is high. Which 900 MHz range you may use depends on your country (`f-regulations`). For a first build, 2.4 GHz on both ends is the simple choice.

Antennas, from the shortest range to the longest by the same guide:
1. ceramic
2. mini dipole ("Minimortal-T" style)
3. sleeved dipole
4. half-wave dipole
A receiver with antenna diversity has two antennas and one radio chip; true diversity has two antennas and two radio chips, and that hardware can also run Gemini (`link-elrs`).

Current devices use ESP32 (including C3 and S3) or ESP8285 processors. The ELRS quick start gives one rule before you buy anything: check that ExpressLRS Configurator lists the device. A device without a target in Configurator cannot be updated with it.

### SPI receivers: a different case
On many small all-in-one boards the ELRS radio chip sits on the flight controller's SPI bus, and the ELRS protocol is run by Betaflight, not by the ExpressLRS firmware. Such a receiver is not updated with Configurator: its version comes with the flight controller firmware. It is bound from Betaflight, and it runs only the LoRa 50, 150, 250 and 500 Hz rates: no D or Full Res modes, and F modes (F500, F1000) only from Betaflight 2025.12. Which ELRS major version a given Betaflight build speaks, and what to do when your module is on 4.x, is covered in `link-elrs`. This module assumes a serial receiver.

### The software
- **ExpressLRS Configurator** (v1.8.3): the recommended tool. It builds and flashes the firmware for the device you pick, with your binding phrase and regulatory domain written in.
- **Web Flasher** (expresslrs.github.io/web-flasher): the second option, in the browser, for ExpressLRS 3.x and newer. Its methods: UART, Betaflight passthrough, EdgeTX passthrough, STLink and Wi-Fi.
- **The Web UI** of the device itself, over Wi-Fi: settings, binding phrase, firmware upload.
- **The ExpressLRS Lua script** on the radio: since the scripts moved to the ExpressLRS/Lua repository they have their own version (v1.1.0) and are no longer tied to a firmware version.

The radio side needs OpenTX 2.3.12 or newer, or EdgeTX 2.4.0 or newer, and the external module bay set to `CRSF`. The current Lua package (`expresslrs-lua-v1.1.0.zip`) needs EdgeTX 2.12.1+ or 3.0+ and ELRS 3.5.4+ on the module; for older radios there is `expresslrs-lua-legacy.zip`. It is installed by extracting the zip onto the root of the SD card, keeping its folders. Old scripts (`elrs.lua`, `elrsV2.lua`, `elrsV3.lua` and their `.luac` files) are deleted from `SCRIPTS/TOOLS/`. In the Tools menu (SYS key) the script is called `ExpressLRS`. In the model setup set Internal RF to `Off` and the external module's baud rate to 400K for packet rates up to 250 Hz, or 921K up to 500 Hz.

### The order of a first setup
The ExpressLRS quick start gives this order, and the lab follows it:

1. Install Configurator and check that it lists your module and your receiver.
2. Transmitter: set up the radio, check the module's firmware version, update the module.
3. Receiver: wire it, configure the flight controller, check the receiver's firmware version, update the receiver.
4. Bind.
5. Bench test, then the rest of the radio and flight controller setup, then fly.

Doing it in this order means every step is checked by the one before it: you see the module in Lua before you flash it, and you see the receiver's version before you try to bind.

### Wiring a serial receiver
Four wires, crossed like any UART:

| Receiver pad | Flight controller pad |
|---|---|
| `TX` (`T`) | `RX` of a UART |
| `RX` (`R`) | `TX` of the same UART |
| `5V` (`VCC`) | a 5V (or 4V5) pad |
| `GND` (`G`) | any ground pad |

- CRSF needs a full UART pair, uninverted and full-duplex. Both data wires go to the same UART number.
- Avoid the UARTs that a board maker labels for SBUS when they carry an inverter or a pull-down, unless the board's documentation says the port is a plain UART.
- On a digital FPV setup (DJI and similar), the ELRS wiring page says to remove the SBUS (HDL) wire from the video unit's harness.
- Betaflight does not run serial RX on a SoftSerial port.
- ArduPilot: on F4 and F7 boards the UART must have DMA for reliable CRSF.

Fit the receiver antenna before you power anything. The same goes for the module: RadioMaster's manual for the Ranger Micro says never to switch the module on without its antenna.

### The flight controller side
| Firmware | What to set | Where the full setup is |
|---|---|---|
| Betaflight | Ports: `Serial RX` on the receiver's UART; Receiver: mode `Serial`, provider `CRSF` (`serialrx_provider = CRSF`, the default); `serialrx_inverted = off`, `serialrx_halfduplex = off` (the defaults); telemetry on; `RSSI Channel` and `RSSI ADC` disabled | `bf-setup-scratch`, `bf-ports` |
| ArduPilot 4.1+ | `SERIALn_PROTOCOL = 23` (RCIN); `RSSI_TYPE = 3`; `RC_OPTIONS` bit 13 (420 kbaud for ELRS) and bit 9 (suppress the CRSF mode and rate message); the firmware sets the port baud itself; reboot after changing `RC_OPTIONS` | `ap-setup-scratch` |
| PX4 | `RC_CRSF_PRT_CFG` on the receiver's port (clear any `MAV_x_CONFIG` on it first); `RC_CRSF_TEL_EN` for telemetry; the driver sets the baud; the PX4 CRSF page says CRSF telemetry is not in PX4 firmware by default, so you need a build with `crsf_rc` enabled and `rc_input` disabled; if the parameter is missing, your build lacks `crsf_rc` | `px4-setup-scratch` |
| INAV | receiver type `Serial`, provider `CRSF`; telemetry is on the `Configuration` tab | `inav-setup-scratch` |

Arming: the ELRS pre-flight page asks for the arm switch on AUX1, a two-position switch with about 1000 µs as disarmed and about 2000 µs as armed. AUX1 is the low-latency switch sent with every packet; on another AUX channel there is no guarantee that a given packet carries it. In 4.x the radio can also send arm from a separate switch (`Arm using`, in `link-elrs`).

### Regulatory domain and binding phrase
Two values are written into the firmware when you flash it in Configurator, and both ends must match:

- **Regulatory domain.** When you flash the module, the domain is mandatory: choose the one for the country you fly in. 900 MHz: `AU_915`, `EU_868`, `IN_866`, `FCC_915`. 2.4 GHz: `ISM_2400`, `EU_CE_2400` (with LBT, listen before talk, and output limited to 100 mW). Set the same domain on the module and the receiver.
- **Binding phrase.** Any module with the same phrase connects to any receiver with the same phrase, so make it unique. It is not a password and not encryption: it only selects the link address and the hopping pattern (how, in `link-elrs`). With the phrase flashed into both ends, no button presses are needed.

Two things decide whether a module and a receiver link at all: the same major version and the same binding phrase. The domain must match too, for a legal link: `ISM_2400` against `EU_CE_2400` may still link, but the ISM side skips LBT and the 100 mW limit, so the pair no longer follows the CE rules (`link-elrs`).

Without a phrase, or to bind a receiver by hand: switch the radio off, power the receiver three times, removing power within about 2 s each time, until it enters bind mode (a quick double blink); then switch the radio on and press `[Bind]` in the ExpressLRS Lua script. Any receiver on 3.4.0 or newer can be put into bind mode this way, even with a phrase set. Since 4.1 the phrase can also be set from the radio (`ExpressLRS Bind`). The other binding methods are in `link-elrs`.

### Updating over Wi-Fi
- **Module:** Lua → `WiFi Connectivity` → `Enable WiFi`.
- **Receiver:** power it with the radio off and leave it for at least 60 s; it starts its own access point.
- Connect to `ExpressLRS TX` or `ExpressLRS RX`, password `expresslrs`, open `http://10.0.0.1/`. Once you have saved your home Wi-Fi in the firmware options and the device has joined it, it is at `elrs_tx.local` or `elrs_rx.local`.
- Upload the file Configurator built for this exact device and target, and do not remove power until the receiver LED blinks slowly again. A receiver cut off in the middle of an update stays with a solid LED and needs its boot pads bridged and a reflash over UART or `BetaflightPassthrough`.

The other methods: `BetaflightPassthrough` for a receiver wired to a flight controller, `UART` over USB (best with the module out of the radio), and EdgeTX passthrough for an internal module.

### What the receiver LED says
| LED (single colour) | Meaning |
|---|---|
| solid | connected to a transmitter (or bootloader mode) |
| slow blink, 500 ms on and off | waiting for a transmitter |
| double blink, then a pause | bind mode |
| triple blink, then a pause | connected, but Model Match does not match |
| 100 ms on and off | radio chip not detected |
| 25 ms on and off | Wi-Fi mode |

On an RGB receiver a rainbow fade is the start-up, a green heartbeat is the web update mode, and a solid colour is connected, the colour showing the packet rate. A module with an RGB LED flashes orange once a second when it has no connection to the radio.

### Bench test and failsafe
The ELRS pre-flight check: radio and receiver 1 m apart, the module on its lowest power, read RSSI on the radio. On 2.4 GHz, around −40 dBm up to −25 dBm is good; on 900 MHz, about −20 dBm. A much weaker reading on the bench points at an antenna, its connector or its cable.

A link that works on the bench is not yet a safe link. What the aircraft does when the link drops is set in the flight controller, and it has to be tested:

- Betaflight counts the link as lost after 150 ms without valid data (100 ms in 4.5), then runs failsafe Stage 1 and Stage 2 (`bf-failsafe`).
- ArduPilot's radio failsafe triggers when the receiver stops sending; `RC_FS_TIMEOUT` is 1 s by default.
- Test it with the props removed: arm, then switch off the radio's transmitter module (or the radio), and watch the flight controller go into failsafe.

Two rules from the ELRS FAQ for later: never change the packet rate in flight, because it forces a disconnect; and if telemetry is lost while armed, Dynamic Power jumps to your `Max Power`.

### Place in the system
- **Receives:** a radio with EdgeTX or OpenTX and a free module bay or an internal ELRS module (`link-edgetx`); a flight controller with a free full UART (`bf-ports`, `link-protocols`).
- **Provides:** a bound link with matching versions, domain and phrase; channels and an arm switch on AUX1 in the flight controller; LQ and RSSI on the radio; a tested failsafe, to `bf-failsafe` and to the first flight.
- **If you get this wrong:** one end on 3.x and the other on 4.x, or a different phrase → slow blink, no link; `ISM_2400` on one end and `EU_CE_2400` on the other → it may link, but not legally; the receiver on an inverted or half UART → solid LED, but the sticks do not move in the configurator; no failsafe test → the first real link loss is also the first test.

## practice
> **Lab card**
> - **Goal:** take a new ELRS module and receiver to a bound link with a working arm switch and a tested failsafe, in the order of the ExpressLRS quick start
> - **Equipment and software:** a radio with EdgeTX 2.12.1+ (or the legacy Lua package for older firmware), an ELRS module or an internal ELRS module, a serial ELRS receiver with its antenna, a flight controller on Betaflight, ArduPilot, PX4 or INAV with a free full UART, a PC with ExpressLRS Configurator v1.8.3, a USB cable, the `expresslrs-lua-v1.1.0.zip` package
> - **Input data:** the device names on the module and the receiver; your country's regulatory domain; a binding phrase you made up
> - **Steps:** 1 is the inventory and the Lua script; 2 is the module's version and update; 3 is the receiver wiring and the flight controller; 4 is the receiver's version and update; 5 is binding; 6 is the bench test of channels, arm and RSSI; 7 is the failsafe test with props off
> - **Expected result:** module and receiver on the same 4.x version with the same domain and phrase; the receiver LED solid; all sticks and the arm switch moving in the configurator; bench RSSI recorded; failsafe seen in the flight controller when the radio is switched off
> - **Pass criteria:** versions start with the same digit and the domain is the same on both ends (written down); sticks and AUX1 move in the configurator in the right direction; solid LED after binding; RSSI at 1 m on the lowest power within the range in step 6; failsafe triggered with props off; the full list is in the self-check at the end
> - **Typical errors:** TX and RX wires on the same pad names instead of crossed; the receiver on an SBUS-inverted UART; the module flashed with `EU_CE_2400` and the receiver with `ISM_2400`, a link that is not CE-compliant; power removed during a Wi-Fi update
> - **Safety:** props off for the whole lab, the battery connected only when a step needs it; antennas fitted on the module and the receiver before power; `Max Power` no higher than your country allows (`f-regulations`), and on the bench the lowest power with the module's vents and fan left uncovered; before the first battery power check 5V to GND for a short with a multimeter and power up through a smoke stopper; abort on smoke, a burning smell, a hot receiver or flight controller, or any motor spin: unplug the battery and the USB cable at once; this lab has no flight and no range test, and the first flight follows the site rules (nobody within 15 m, 30 m for 7″ and larger and for the X8) in `ops-field` and `link-elrs`

### Step 1. Inventory and the Lua script
Write down the exact device names printed on the module and the receiver, and find both in Configurator (Device Category, Device target). If either is missing, stop: it cannot be updated with Configurator. Download `expresslrs-lua-v1.1.0.zip` from the ExpressLRS/Lua releases, delete `elrs.lua`, `elrsV2.lua`, `elrsV3.lua` and their `.luac` files from `SCRIPTS/TOOLS/` on the radio's SD card, and extract the zip onto the root of the card. For an external module, set the external RF to `CRSF` in the model setup. Run SYS → `ExpressLRS`.

### Step 2. The module: version and update
Read the module's firmware version in the Lua script (or in its Web UI). In Configurator pick the module's target, the latest 4.x release, your regulatory domain and your binding phrase, and flash it over Wi-Fi (Lua → `WiFi Connectivity` → `Enable WiFi`), USB or EdgeTX passthrough. Run the Lua script again and write down the new version.

### Step 3. The receiver and the flight controller
Before the first battery power, check 5V to GND for a short with a multimeter, then power up through a smoke stopper. Wire the receiver as in the table: receiver `TX` to flight controller `RX`, receiver `RX` to `TX`, both on one full UART; 5V and ground. Set up the flight controller from the table in the theory for your firmware and save. Do not move on until the port and the protocol are set: a receiver that is bound but not configured on the flight controller looks the same as a dead one.

### Step 4. The receiver: version and update
Read the receiver's version (Web UI over Wi-Fi, or the Lua script once it is linked). Flash the same 4.x release with the same domain and the same phrase: with `BetaflightPassthrough`, the surest way for a new receiver that is not bound yet, or over Wi-Fi (radio off, wait 60 s, `ExpressLRS RX`, `http://10.0.0.1/`). Wait for the slow blink before you remove power.

### Step 5. Binding
Power the receiver with the radio on. With the same phrase on both ends, the LED goes solid by itself. If it keeps the slow blink, check the major version and the phrase, then the domain. To bind by hand: radio off, three power-ups until the double blink, then radio on and `[Bind]` in the Lua script. If the LED shows the triple blink, Model Match is on and the model numbers differ (`link-elrs`).

### Step 6. Bench test: channels, arm, RSSI
With props off, open the configurator's receiver view. Move every stick and switch and check each channel's direction and end points; the arm switch on AUX1 must go from about 1000 µs to about 2000 µs. Put the module on its lowest power, the radio 1 m from the receiver, and read RSSI in the Lua script or the radio's telemetry. On 2.4 GHz the ELRS pre-flight page gives around −40 dBm up to −25 dBm as good, and a stronger reading is not a fault. Write the number down.

### Step 7. Failsafe with props off
Remove the props. Arm on the bench, then switch off the radio's transmitter module or the radio. In Betaflight the OSD or the configurator shows `RXLOSS` and failsafe; in ArduPilot the radio failsafe message appears after `RC_FS_TIMEOUT`. Leave the radio off for at least 5 s, so that Betaflight's Stage 1 is over, then switch it back on and check that the link comes back. Write down what the flight controller did: Stage 1, Stage 2 (drop or landing), disarm.

### How to measure and what to record
- **Versions and settings:** the module and receiver versions, the domain and the phrase on both ends, in one line each. The first digit and the domain must be the same.
- **Channels:** for each stick and AUX1, the value at both ends of travel. AUX1 must read about 1000 µs disarmed and about 2000 µs armed.
- **RSSI on the bench:** the reading at 1 m on the lowest power, with the band and the power level. A reading far below the range points at the antenna; check it before the first flight.
- **Failsafe:** what the flight controller showed and did when the radio went off, and how long it took.

Self-check: the lab is done when all of the following are true. The module and the receiver run the same 4.x version, with the same regulatory domain and binding phrase, and all three are written down. The receiver is on a full UART with the TX and RX wires crossed, and the flight controller shows CRSF input. After binding the receiver LED is solid. Every stick and AUX1 move in the configurator in the right direction, and AUX1 reads about 1000 µs disarmed and about 2000 µs armed. The bench RSSI at 1 m on the lowest power is recorded and within the range from step 6. The failsafe test with props off was done, and the flight controller went into failsafe when the radio was switched off.

## diagnostics
- **Symptom:** the receiver LED blinks slowly and never goes solid
  - Possible cause: different major versions (3.x and 4.x) or a different binding phrase on the two ends (a different domain can still link, only not legally).
  - What to do: read both versions; reflash both from Configurator with the same 4.x release, domain and phrase.
- **Symptom:** the LED is solid, but the sticks do not move in the configurator
  - Possible cause: the receiver is not talking to the flight controller: TX and RX not crossed, the wrong UART set to Serial RX, an inverted or half-duplex port. If the radio shows no RSSI either, the receiver may be in bootloader mode, not bound: often a pull-down on the flight controller's RX pad holds it there.
  - What to do: check the crossover, `Serial RX` on the right UART, `serialrx_provider = CRSF`, `serialrx_inverted = off`, `serialrx_halfduplex = off`; on ArduPilot `SERIALn_PROTOCOL = 23` and a reboot. For bootloader mode, unplug the receiver's RX and TX wires: if the LED now blinks slowly, move the receiver to another UART or fit a 300 Ω to 1 kΩ resistor between a 3.3 V pad and the flight controller's RX pad.
- **Symptom:** the LED blinks three times, then pauses
  - Possible cause: Model Match is on and the receiver's model number differs from the model on the radio.
  - What to do: turn Model Match off or set the matching model ID (`link-elrs`).
- **Symptom:** the LED blinks at 100 ms
  - Possible cause: the firmware does not see the radio chip: a target that does not match the board, or a hardware fault.
  - What to do: reflash the target that matches the device name in Configurator; if it persists, treat the receiver as faulty.
- **Symptom:** after a Wi-Fi update the receiver has a solid LED and does not work
  - Possible cause: the update was cut short.
  - What to do: bridge the boot pads, reflash over UART or `BetaflightPassthrough`, and next time wait for the slow blink before removing power.
- **Symptom:** the Lua script shows no `ExpressLRS` tool or does not load
  - Possible cause: a single file copied instead of the whole zip, old scripts left in `SCRIPTS/TOOLS/`, or EdgeTX older than 2.12.1.
  - What to do: extract the whole zip to the SD root, delete the old scripts; on older firmware use `expresslrs-lua-legacy.zip`.
- **Symptom:** no telemetry on the radio, although the sticks work
  - Possible cause: `Telem Ratio` is `Off`, or telemetry is off on the flight controller, or the receiver's `RX` wire is not connected.
  - What to do: set a telemetry ratio in the Lua script, enable telemetry on the flight controller, check the second data wire.
- **Symptom:** a 4.x module will not link with an old receiver whatever you do
  - Possible cause: the receiver is STM32-based and cannot run 4.x.
  - What to do: replace the receiver, or keep a 3.x module for that aircraft.

## references
- ExpressLRS — Getting started (quick start order) | https://www.expresslrs.org/quick-start/getting-started/ | primary | A
- ExpressLRS — FAQ | https://www.expresslrs.org/faq/ | primary | A
- ExpressLRS — Releases (4.1.0) | https://github.com/ExpressLRS/ExpressLRS/releases | primary | A
- ExpressLRS Configurator — Releases (v1.8.3) | https://github.com/ExpressLRS/ExpressLRS-Configurator/releases | primary | A
- ExpressLRS — Installing the Configurator | https://www.expresslrs.org/quick-start/installing-configurator/ | primary | A
- ExpressLRS — Web Flasher | https://github.com/ExpressLRS/web-flasher | primary | A
- ExpressLRS — Hardware selection | https://www.expresslrs.org/hardware/hardware-selection/ | primary | A
- ExpressLRS — SPI receivers | https://www.expresslrs.org/hardware/spi-receivers/ | primary | A
- ExpressLRS — Radio preparation | https://www.expresslrs.org/quick-start/transmitters/tx-prep/ | primary | A
- ExpressLRS — Lua script how-to | https://www.expresslrs.org/quick-start/transmitters/lua-howto/ | primary | A
- ExpressLRS/Lua — Releases (v1.1.0) | https://github.com/ExpressLRS/Lua/releases | primary | A
- ExpressLRS blog — Meet the new ExpressLRS Lua scripts (8 November 2026) | https://www.expresslrs.org/blog/2026/11/08/meet-the-new-expresslrs-lua-scripts/ | primary | A
- ExpressLRS — Updating the transmitter | https://www.expresslrs.org/quick-start/transmitters/updating/ | primary | A
- ExpressLRS — Receiver wiring | https://www.expresslrs.org/quick-start/receivers/wiring-up/ | primary | A
- ExpressLRS — Configuring the flight controller | https://www.expresslrs.org/quick-start/receivers/configuring-fc/ | primary | A
- ExpressLRS — Updating the receiver | https://www.expresslrs.org/quick-start/receivers/updating/ | primary | A
- ExpressLRS — Firmware options (domain, binding phrase) | https://www.expresslrs.org/quick-start/firmware-options/ | primary | A
- ExpressLRS — Binding | https://www.expresslrs.org/quick-start/binding/ | primary | A
- ExpressLRS — LED status | https://www.expresslrs.org/quick-start/led-status/ | primary | A
- ExpressLRS — Web UI | https://www.expresslrs.org/quick-start/webui/ | primary | A
- ExpressLRS — Before the first flight | https://www.expresslrs.org/quick-start/pre-1stflight/ | primary | A
- ExpressLRS — Troubleshooting | https://www.expresslrs.org/quick-start/troubleshooting/ | primary | A
- ExpressLRS — ArduPilot setup | https://www.expresslrs.org/quick-start/ardupilot-setup/ | primary | A
- ArduPilot — Crossfire and ELRS RC systems | https://ardupilot.org/copter/docs/common-tbs-rc.html | primary | A
- ArduPilot — Radio failsafe | https://ardupilot.org/copter/docs/radio-failsafe.html | primary | A
- PX4 — CRSF telemetry (TBS Crossfire / ExpressLRS) | https://docs.px4.io/main/en/telemetry/crsf_telemetry | primary | A
- Betaflight — CLI reference | https://betaflight.com/docs/wiki/guides/current/Cli | primary | A
- Betaflight — Failsafe | https://betaflight.com/docs/wiki/guides/current/failsafe | primary | A
- INAV — Rx documentation | https://github.com/iNavFlight/inav/blob/master/docs/Rx.md | primary | A
- RadioMaster — Ranger Micro user manual (antenna warning) | https://www.rotorama.com/assets/docs/60ac0cecfa9b28c345c8c675e9c5a0f6/47858-1/radiomaster-ranger-micro-manual-en.pdf | secondary | B

## checklist
- I checked that Configurator lists my module and my receiver before I bought them
- The Lua package is extracted to the SD root and the old ELRS scripts are gone from `SCRIPTS/TOOLS/`
- The module and the receiver run the same 4.x version, with the same regulatory domain and binding phrase
- The receiver is on a full, uninverted UART with TX and RX crossed, and the flight controller is set to CRSF
- The arm switch is on AUX1, two positions, about 1000 µs disarmed and about 2000 µs armed
- I read the bench RSSI at 1 m on the lowest power and tested failsafe with the props off

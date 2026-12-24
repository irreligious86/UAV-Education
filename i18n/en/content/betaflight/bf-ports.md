---
id: bf-ports
title: "Ports and the receiver: UART setup and connecting the RC link"
level: L1
readingTime: "30 min"
firmware: Betaflight 2025.12 (checked against 2025.12.5)
status: published
added: 2026-03-23
image:
  src: bf-ports.webp
  kind: render
  alt: "Ports as wires: the flight controller in the middle and three devices on its pads — a receiver with a T antenna, a GPS puck with a ceramic patch, and a video transmitter with an antenna on an SMA connector; each has its own wire loom"
  caption: "UARTs in hardware: receiver, GPS and video transmitter, each on its own port"
  license: CC BY-NC-SA 4.0
  license_url: https://creativecommons.org/licenses/by-nc-sa/4.0
  source_url: https://github.com/irreligious86/UAV-Education/blob/main/tools/img/render3d/scenes/bf-ports.js
tags:
  - ports
  - UART
  - receiver
  - Serial RX
  - wiring
references:
  - title: "Ports Tab — Betaflight Documentation"
    url: "https://www.betaflight.com/docs/wiki/app/ports-tab"
    tier: primary
    stack: betaflight
  - title: "Serial (UART) configuration — Betaflight Documentation"
    url: "https://betaflight.com/docs/wiki/guides/current/Serial"
    tier: primary
    stack: betaflight
  - title: "Betaflight Setup Guide — receiver and ports"
    url: "https://betaflight.com/docs/wiki/getting-started/setup-guide"
    tier: primary
    stack: betaflight
  - title: "ExpressLRS — Configuring the flight controller"
    url: "https://www.expresslrs.org/quick-start/receivers/configuring-fc/"
    tier: primary
    stack: betaflight
  - title: "Connecting EZ ID to Betaflight for GPS Passthrough — Flite Test"
    url: "https://www.flitetest.com/articles/connecting-ez-id-to-betaflight-for-gps-passthrough"
    tier: secondary
    stack: betaflight
related:
  - bf-intro
  - bf-modes-osd
next:
  - bf-modes-osd
---

## summary

**UART** is the basis for connecting the receiver, GPS, telemetry, VTX and other devices to the flight controller in Betaflight. The **Ports** tab decides whether control reaches the firmware at all.

**In this article:**

- how to read a **pinout** and avoid taking the port used by USB;
- **wiring** for SBUS, CRSF/ELRS, FPort, IBUS, Spektrum;
- **Serial Rx** in the **Ports** tab + the protocol choice in the **Receiver** tab;
- typical failures (**MSP**, limits, F4/SBUS).

## theory

### What a UART is and why ports are configured

A **UART** is a serial interface: a pair of **TX** (transmit) and **RX** (receive) lines. In the **Ports** tab every physical UART is given a role: **Serial Rx**, **GPS**, telemetry, **MSP** and so on.

**The rule:** one UART carries **one main role** for its data stream at a time. Combining, for example, **Serial Rx** and **Telemetry Output** on one port without understanding the protocol often produces a conflict and “breaks” settings saving.

### Receiver types and wiring

The protocol determines both the wiring and the **Serial Receiver Provider** setting in the configurator.

- **SBUS** (FrSky, Futaba, some DJI): **SBUS** in BF. The receiver signal → **RX** of the chosen UART (not TX).
- **CRSF** (TBS Crossfire, **ExpressLRS**): **CRSF** in BF. For a serial ELRS receiver, moving from 3.x to 4.x changes nothing in the ports (the same CRSF, 420000 baud); an on-board SPI ELRS receiver takes no port, but on 2025.12 it stays on ELRS 3 and will not link with a module on 4.x (link-elrs). **Receiver RX → FC TX**, **receiver TX → FC RX** (the classic crossover connection for full duplex).
- **FPort** (FrSky): **FrSky FPort**; one wire, and the inversion/pin depend on the board and the version, so check the FC manual.
- **IBUS** (FlySky, Turnigy): **IBUS**, signal → **RX**.
- **Spektrum DSM**: **SPEKTRUM1024** / **SPEKTRUM2048**; wire the signal according to the receiver documentation.

**F4 and SBUS:** some boards have **no** hardware inverter for the inverted SBUS signal. Use the dedicated **SBUS** pin on the FC or another protocol: for a new build, **CRSF** (ELRS), which is not inverted and is full duplex (`link-protocols`, “new builds — CRSF”); FPort only if you already have a FrSky receiver, and its inversion depends on the board in the same way; otherwise an external inverter is needed.

### Betaflight 4.4+ and Cloud Build

From **4.4.0**, a **Cloud Build** puts only the selected **receiver protocols** into the firmware. By default only **CRSF** is selected in Firmware Flasher; **SBUS** and **GHST** also have to be selected by hand. **IBUS**, **Spektrum** and others must be **selected explicitly** for the build; otherwise the receiver stays “silent” whatever the wiring. A separate case is an ELRS receiver wired on the board over SPI (a whoop AIO): it needs no UART, and its code lives in the Betaflight firmware. In 2025.12 this is ELRS 3 (`ELRS_OTA_VERSION_ID 3`), so such a board will not link with a transmitter on ELRS 4; ELRS 4 support for SPI receivers appears only in 2026.6. The options: a transmitter on 3.x for this model, or a separate receiver on a UART (link-elrs).

### MSP limits

The configurator and some devices need **MSP**. The limit: **no more than three** ports with **MSP** enabled at the same time; with a fourth, the port configuration is considered invalid, and at boot **all of it** is reset to defaults. The check is done by `isSerialConfigValid()` in `io/serial.c` (the same in 4.5 and 2025.12.5): USB VCP, on which MSP is mandatory, counts toward the three; MSP can share a port only with telemetry, Blackbox or VTX (MSP + Displayport), and any other pair of functions on one port — except a few pairs with Serial RX (for example, an SBUS receiver on the RX line and FrSky Hub, LTM or MAVLink telemetry on the TX line) — also makes the configuration invalid. A port with only the VTX_MSP bit and no MSP is invalid too: this function is allowed only in a pair (`bitCount == 1` in the same function).

{{diagram:bf-serial-valid-tree|The port check at boot: more than three ports with MSP or a disallowed pair of functions on one port — and the whole port configuration is reset to defaults.}}

**Tip:** the **USB** connection to the PC usually uses a separate channel; do not reassign it to the receiver without understanding the board schematic.

### The `serial` command: what is actually stored
The Ports tab is a wrapper around `serial <id> <function mask> <msp baud> <gps baud> <telemetry baud> <blackbox baud>`: the port identifier (in 2025.12 it is a name: `UART1`, `UART3`, `VCP`, `SOFT1`…; `diff` writes names, for example `serial UART3 64 …`. In 4.5 it is a number: 0 = UART1, 1 = UART2, … 20 = VCP/USB, 30+ = SoftSerial; 2025.12 accepts the numbers too), the function bit mask (MSP = 1, GPS = 2, … Serial RX = 64, Blackbox = 128, ESC Sensor, SmartAudio, Tramp and MSP DisplayPort have their own bits; the exact values are in the `serialPortFunction_e` enum in `src/main/io/serial.h`), and the baud rates. That is why `diff all` contains lines such as `serial UART3 64 115200 57600 0 115200` (in 4.5, `serial 2 64 115200 57600 0 115200`), where UART3 = Serial RX. Reading them is useful when moving configs between boards: UART numbers differ from board to board.

The bits of the function mask (`serialPortFunction_e`, `src/main/io/serial.h`; the same in 4.5 and 2025.12, except for bit 262144, GIMBAL (a serial gimbal), added in 2025.12); the port mask is the sum of the bits of its functions:

| Bit | Function (Ports tab label) | Bit | Function (Ports tab label) |
|---|---|---|---|
| 1 | MSP | 1024 | ESC Sensor (ESC) |
| 2 | GPS | 2048 | SmartAudio (VTX (TBS SmartAudio)) |
| 4 | FrSky Hub telemetry (FrSky) | 4096 | IBUS telemetry (iBUS) |
| 8 | HoTT telemetry (HoTT) | 8192 | IRC Tramp (VTX (IRC Tramp)) |
| 16 | LTM telemetry (LTM) | 16384 | RunCam Device Protocol (Camera (RunCam Protocol)) |
| 32 | SmartPort telemetry (SmartPort) | 32768 | TF lidar (Benewake LIDAR) |
| 64 | Serial RX (Serial Rx) | 65536 | FrSky OSD (OSD (FrSky Protocol)) |
| 128 | Blackbox (Blackbox logging) | 131072 | VTX_MSP (VTX (MSP + Displayport)) |
| 512 | MAVLink telemetry (MAVLink) | | |

Examples (in 2025.12 notation; 4.5 uses the numbers 1, 0 and 2 instead of the names): `serial UART2 64 …` is the receiver; `serial UART1 131073 115200 …` is an HD system (DJI/Walksnail/HDZero): 131073 = MSP (1) + VTX_MSP (131072), and the 131072 bit alone without MSP gives no OSD (bf-hd-osd-video); `serial UART3 2048 …` is SmartAudio. Bit 256 is not used. CRSF telemetry has no separate bit: it goes over the Serial RX port with `feature TELEMETRY`.

### Receiver parameters that are not in the Ports tab
- `serialrx_inverted` (OFF by default) changes the polarity **relative to the protocol standard**: for SBUS (inverted by the standard) ON = a normal non-inverted signal, for CRSF/FPort ON = inverted (`rx/sbus.c`, `rx/fport.c`, `rx/crsf.c`). On F7, H7 and G4, the UART itself does the inversion; on F4 only the board's hardware inverter does (the `INVERTER` resource), if this UART has one; without it, SBUS on an F4 goes to the pad marked SBUS.
- `serialrx_halfduplex`: receive and transmit over the single wire of the TX pad (FPort, SRXL2). The default depends on the build (`pg/rx.c`): ON if the firmware has FPort or SRXL2 but not the whole set of CRSF, GHST, IBUS, SBUS, Spektrum, XBUS; otherwise OFF. After a Cloud Build, check `get serialrx_halfduplex`.
- `crsf_use_negotiated_baud` (OFF by default): CRSF starts at 420000 baud (`CRSF_BAUDRATE`); with ON the FC accepts a baud rate change command from the receiver (CRSF v3) and starts at the last negotiated rate from the persistent area (`getCrsfCachedBaudrate()` in `telemetry/crsf.c`; if nothing is stored there, 420000 again). For ELRS, keep it OFF: an ELRS 4.1.0 receiver does not send the baud rate change command (subcommand 0x70 is in neither `src/include/crsf_protocol.h` nor `src/lib/CrsfProtocol`), and the rate of its UART is set by the receiver firmware option `uart_baud` (`rx_main.cpp`). Use ON only with a receiver that sends such a command.

### Setup from a phone
On the FC side this is ordinary MSP on a UART: a free port with the MSP function (bit 1, 115200), no more than three MSP ports. On the application side, according to the Betaflight App documentation (2025.12.1+), the web version connects over Bluetooth to boards with built-in BLE (those supported by the SpeedyBee app and some others), and the native Android app connects over USB OTG and over Wi-Fi through an ELRS receiver (TCP). An external UART ↔ Bluetooth/Wi-Fi bridge (HC-05, ESP32) works only with an application that can connect to it. Save the config from a phone the same way: `diff all` to a file at the end.

### Functions by port: compatibility
| Function | Wires | Can share the port with | Notes |
|---|---|---|---|
| Serial RX (CRSF) | TX+RX | nothing | full duplex, telemetry on the same port |
| Serial RX (SBUS) | RX | FrSky Hub, LTM or MAVLink telemetry (on TX) | an inverter on F4 |
| GPS | TX+RX | — | 57600 (the default; at 115200 the documentation reports dropped frames, `bf-gps-setup`), UBX; `gps_auto_config` |
| MSP (configurator/computer) | TX+RX | telemetry or Blackbox; VTX_MSP | ≤ 3 ports with MSP |
| MSP DisplayPort (HD OSD) | TX+RX | it is already MSP + VTX_MSP; plus telemetry or Blackbox | 115200, the VTX settings go through the same port |
| ESC Sensor (ESC telemetry) | RX | — | one shared wire from all the ESCs |
| VTX SmartAudio / Tramp | TX | — | one wire; SA at 4800 baud |
| Telemetry (SmartPort/MAVLink/LTM) | TX (or TX+RX) | MSP; FrSky Hub/LTM/MAVLink also with an SBUS-type Serial RX | for the radio/ground station |
| Blackbox (an external OpenLog logger) | TX | MSP | rare |
| SoftSerial | any 2 pins | — | up to 19200 (the firmware limits it), MSP and Serial RX are not allowed on it |
Out of resources? Put softserial on a free pad (LED, PPM) with `resource SOFTSERIAL_TX 1 <free pin>`/`resource SOFTSERIAL_RX 1 <free pin>`, never on the pins of a UART that is in use (A09/A10 are UART1 on an F4), and watch the CPU load.

### A worked example: distributing 5 devices over 4 UARTs on an F405
The devices: ELRS (CRSF), GPS, a digital VTX (DisplayPort), ESC telemetry, a SmartAudio VTX — no: a digital and an analog VTX are never fitted together; so take an analog VTX with SmartAudio + a camera with the RunCam protocol. UART1 takes CRSF (the SBUS port is not what we need), UART2 takes GPS, UART3 SmartAudio (the TX pin), UART4 ESC Sensor (the RX pin), and RunCam Device goes on SoftSerial 1 (`SOFT1`) on the LED pad. The rule: full-duplex devices first (CRSF, GPS, DisplayPort), then single-wire ones, then softserial for anything non-critical.

{{diagram:bf-uart-plan|A worked example: five devices on the four UARTs of an F405 — full-duplex ones first, then single-wire ones, then softserial.}}

### Place in the system

- **Receives:** the physical UARTs of the board and their pinout (`f-fc-sensors`); the protocol and signal polarity of the receiver (`link-protocols`); the set of protocols included in the build (`bf-custom`).
- **Provides:** RC frames for the firmware (`bf-rates-rc`); ports for GPS (`bf-gps-setup`), HD OSD and VTX (`bf-hd-osd-video`); the `serial` lines for `diff all` (`bf-cli`).
- **If you get it wrong here:** MSP is enabled on a fourth port → at boot the whole port configuration is reset to defaults, the receiver disappears, and arming is blocked by the `RXLOSS` flag (`bf-arming-safety`). SBUS is fed to a UART of an F4 board without an inverter → garbage instead of frames, no channels; the electrical side of the signal is covered in `link-protocols`.

## practice
> **Lab card**
> - **Goal:** find the UARTs on the board, connect the receiver, assign Serial Rx and the provider, see the channels move in Receiver and learn to read and fix `serial` masks
> - **Equipment and software:** an FC with its pinout, a receiver (CRSF/ELRS, SBUS, FPort, IBUS or Spektrum), a soldering iron, USB, Betaflight App (Configurator 10.10 for 4.5); paper for the exercise
> - **Input data:** the board pinout; part A: the five devices of the F405 example and USB VCP; part B: a seven-row table of `serial` lines with masks and the list of what is actually connected
> - **Steps:** 1–2 (the board and soldering) with power removed; 3–5 (Ports, Receiver and the channel check) on the bench over USB; 6 (Channel Map, endpoints, telemetry); the mask exercise on paper
> - **Expected result:** the receiver on a free UART, channel bars moving within ~1000–2000; the masks of parts A and B; the corrected masks; `diff all` with one `serial` line per port
> - **Pass criteria:** part A: UART1 = 64, UART2 = 2, HD system = 131073, logger = 128; part B: four MSP ports against a limit of three, exactly four violations; UART6 = 131073; in full in the self-check at the end
> - **Typical errors:** VCP not counted among the MSP ports; an HD-system mask of 131072 without the MSP bit, which gives no OSD; 2050 read as one function; an extra MSP on a port, which makes settings “roll back” after the reboot
> - **Safety:** remove power from the FC before soldering or plugging a connector, check the joints and that neighboring pins are not shorted; the exercise involves no hardware and no physical risk


### Step 1. Identifying the UARTs on the FC

1. Find the **pinout** (the silkscreen on the board or the manufacturer's site).
2. The UARTs are labeled **UART1…** or **RX1/TX1** and correspond to the rows in the **Ports** tab.

**Tip:** **USB** on STM32 boards is a separate virtual port (the USB VCP row in Ports), not UART1; the exception is rare boards with an external USB-UART bridge; do not choose that port for the receiver without reading the schematic.

### Step 2. Physically connecting the receiver

1. **Remove power** from the FC before soldering or plugging into a connector.
2. Take a **free** UART for the receiver (it is often convenient to leave the USB channel as is and use **UART2/UART3**).
3. Wire it according to the list above (**SBUS → RX**, **CRSF → crossover** and so on).
4. Check the **solder joints** and that there are no **shorts** between neighboring pins.

### Step 3. The Ports tab

1. Connect the FC over **USB** and open **Betaflight App** (Configurator 10.10 for 4.5).
2. In **Ports**, find the **UART** row that the receiver is connected to.
3. **Do not disable MSP** on a UART that is also needed for the connection to the PC (see the board manual).
4. Enable only **Serial Rx** on the chosen UART; turn **the other functions** on the same UART off (**MSP**, extra telemetry and so on, if they conflict with your wiring).
5. **Save and Reboot**.

**Exercise without hardware: `serial` masks.** Part A. Write down the function mask for every port of the worked example (F405, five devices):
- UART1: the CRSF receiver
- UART2: GPS
- UART3: SmartAudio
- UART4: ESC Sensor
- SoftSerial: RunCam Device Protocol
- USB VCP: MSP
Separately, write down the mask of an HD system's port (MSP + VTX) and of an external Blackbox logger's port.

Part B. Decode the masks in the table, count the ports with MSP and find all the violations (a teaching example, assembled by hand; the baud rates are omitted). Then write down the corrected masks, knowing what is physically connected:
- UART1: a Bluetooth bridge for setup from a phone
- UART2: the ELRS receiver
- UART3: GPS
- UART4: the ESC telemetry wire
- UART5: empty
- UART6: an HD system with OSD
There is no analog VTX on the aircraft.

| `diff` line | Mask |
|---|---|
| `serial VCP …` | 1 |
| `serial UART1 …` | 1 |
| `serial UART2 …` | 64 |
| `serial UART3 …` | 2050 |
| `serial UART4 …` | 1025 |
| `serial UART5 …` | 1 |
| `serial UART6 …` | 131072 |

### Step 4. The receiver protocol (the Receiver tab)

1. After the reboot, open the **Receiver** tab.
2. **Receiver Mode:** **Serial (via UART)** (as in the configurator hint).
3. **Serial Receiver Provider**: set it strictly to match the hardware:

   - TBS Crossfire / **ELRS** → **CRSF**
   - FrSky **SBUS** → **SBUS**
   - FrSky **FPort** → **FrSky FPort**
   - FlySky / Turnigy → **IBUS**
   - Spektrum → **SPEKTRUM1024** / **SPEKTRUM2048**

4. **Save and Reboot**.

### Step 5. Checking Receiver

1. The receiver is **bound** to the radio (see its manual for the indication).
2. On the **Receiver** tab, moving the sticks and switches **moves the channel bars**.
3. The range is typically **~1000–2000**, the center **~1500**.

### Step 6. Extra checks

- If the bars move the “wrong” channels, use **Channel Map** (**AETR**, **TAER** …) in **Receiver**.
- If the ends of the range are off, adjust the **endpoints** on the radio or `rxrange` in the **CLI**.
- **Telemetry to the radio** (CRSF/ELRS): it usually goes over the same UART as control; if needed, check the **Telemetry** options in **Configuration** for your setup.

Self-check: the lab is complete when:
- part A: UART1 = 64, UART2 = 2, UART3 = 2048, UART4 = 1024, SoftSerial = 16384, VCP = 1; the HD system = 131073; the Blackbox logger = 128;
- part B, decoding: 2050 = 2 + 2048 (GPS + SmartAudio), 1025 = 1 + 1024 (MSP + ESC Sensor), 131072 is the VTX bit alone without MSP;
- part B, the count: there are four ports with MSP (VCP, UART1, UART4, UART5) against a limit of three;
- exactly four violations are found, and you have written down how a boot with such a configuration will end (the reference is below);
- the corrected masks: VCP = 1, UART1 = 1, UART2 = 64, UART3 = 2, UART4 = 1024, UART5 = 0, UART6 = 131073; there are now three ports with MSP (VCP, UART1, UART6);
- on hardware (if you have it): after steps 3–5, `diff all` contains one `serial` line per port in use, and every mask decodes into the function that is actually wired.

**Reference for self-check.** The four violations:
1. four ports with MSP instead of at most three
2. UART3 has two functions of different devices on one port (GPS and SmartAudio)
3. UART4 has MSP together with ESC Sensor, while MSP shares a port only with telemetry, Blackbox or VTX
4. UART6 has bit 131072 without MSP, so there will be no OSD.
The result: the port configuration is invalid, and at boot all of it is reset to defaults: the receiver disappears, and arming is blocked by the `RXLOSS` flag. Common wrong answers: “there are three ports with MSP, the limit is not exceeded”, which forgets to count VCP; the HD system's mask written as 131072, which omits the MSP bit (1); 2050 read as one function, although a port mask always decomposes into powers of two from the table and every term is a separate function; a telemetry bit added for CRSF in part A, although CRSF has none: telemetry goes over the Serial RX port with `feature TELEMETRY`.

## diagnostics

- **Symptom:** After the ports are saved and the FC reboots, the settings “roll back”.
  - Possible cause: a function conflict on one UART (**Serial Rx** + an extra **MSP** and the like) or the limit of three **MSP** ports.
  - What to do: in the **Ports** tab leave only what is needed on the receiver's UART; make sure there are no more than three ports with **MSP**; save and reboot.

- **Symptom:** The bars in **Receiver** do not move, although the receiver is linked.
  - Possible cause: **Serial Rx** is on the wrong UART; the wrong **Provider**; firmware without the required protocol (**Cloud Build**).
  - What to do: check **Ports** and **Configuration**; for BF **4.4+**, rebuild the firmware with the required receiver protocol.

- **Symptom:** CRSF/ELRS works, but there is no telemetry on the radio.
  - Possible cause: telemetry is off in the link settings, or the provider is not **CRSF**.
  - What to do: **Serial Receiver Provider = CRSF**; enable telemetry according to the ELRS/radio manual.

- **Symptom:** SBUS on an F4 does not work.
  - Possible cause: no inverter; the signal is not on the **SBUS** pin / is on the wrong UART.
  - What to do: use the **SBUS** pin on the board, switch the protocol to CRSF (or FPort for a FrSky receiver), or fit an external inverter.

- **Symptom:** The bars move but do not fit within 1000–2000.
  - Possible cause: **endpoints** on the radio; `rxrange` is not set.
  - What to do: set the travel on the radio; if needed, use **`rxrange`** in the CLI.

- **Symptom:** After GPS passthrough was set up, the MSP settings “disappear”.
  - Possible cause: the limit of **three** ports with **MSP** is exceeded.
  - What to do: disable **MSP** where it is not needed; leave no more than three ports with MSP.
- **Symptom:** after Ports is saved, the configurator “drops out”
  - Possible cause: MSP is disabled on the USB/VCP port, or MSP is enabled on a 4th port.
  - What to do: reboot the board (power cycle): an invalid port configuration is reset to defaults at boot, so USB VCP gets MSP back; then set up the Ports tab again (or paste the saved `diff`) with MSP on VCP and on no more than three ports in total.
- **Symptom:** ESC Sensor gives no telemetry
  - Possible cause: the wire is on TX instead of RX, the ESC has no telemetry, `esc_sensor` is not enabled.
  - What to do: use the RX pin, check the ESC firmware, enable `feature ESC_SENSOR` in the CLI (or bidirectional DShot as an alternative for RPM).

## references

- Ports Tab — Betaflight Documentation | https://www.betaflight.com/docs/wiki/app/ports-tab | primary | A
- Serial (UART) configuration — Betaflight Documentation | https://betaflight.com/docs/wiki/guides/current/Serial | primary | A
- Betaflight Setup Guide — receiver and ports | https://betaflight.com/docs/wiki/getting-started/setup-guide | primary | A
- ExpressLRS — Configuring the flight controller | https://www.expresslrs.org/quick-start/receivers/configuring-fc/ | primary | A
- Connecting EZ ID to Betaflight for GPS Passthrough — Flite Test | https://www.flitetest.com/articles/connecting-ez-id-to-betaflight-for-gps-passthrough | secondary | B

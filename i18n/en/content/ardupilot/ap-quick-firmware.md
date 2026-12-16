---
id: ap-quick-firmware
title: "ArduPilot in brief: flashing and first connection to Mission Planner"
level: L1
readingTime: 10 min
firmware: ArduCopter 4.7 · Mission Planner
status: published
added: 2026-12-16
tags:
  - ArduPilot
  - Mission Planner
  - firmware
  - in brief
related:
  - ap-setup-scratch
  - ap-intro
  - f-fc-sensors
next:
  - ap-setup-scratch
source: content/ardupilot/ap-quick-firmware.md
source_hash: 5cc520ead8c7
---

## summary
A short article for anyone installing ArduPilot for the first time: how to tell what is already on the board, which file to flash and with which program, how to connect to Mission Planner and how to check that everything works. No formulas, ten minutes. The full setup from scratch, all 17 steps, is in the `ap-setup-scratch` module. Lab: flash the board (or build SITL if you have no board), connect, save the parameters to a file and write down what the boot messages said.

## theory

### The bootloader decides everything
Firmware is put on the board by a small program that lives in flash permanently: the bootloader. The ArduPilot bootloader (and its relative, the PX4 bootloader) accepts firmware from a ground station over USB. The Betaflight and INAV bootloaders do not. That gives two paths, and you do not choose the path: you only check which bootloader is installed.

| On the board now | How the computer sees the board | What to flash and with what |
|---|---|---|
| ArduPilot or PX4, a board from an ArduPilot partner | a COM port named after the board, for example `CubeOrange+ (COM3)`; with `-BL` at the end the board is sitting in the bootloader, which is also fine | Mission Planner → SETUP → Install Firmware, the file is picked for you |
| Betaflight, INAV, "factory" | a COM port named `Betaflight`, `INAV` or `STM32 Virtual ComPort` | once: `arducopter_with_bl.hex` over DFU with STM32CubeProgrammer |

Checking is easy. Plug the board in the usual way, without the BOOT button. On Windows, open Device Manager → "Ports (COM & LPT)". If the entry reads only `USB Serial Device (COM3)`, open Properties → Details → "Bus reported device description": that is the name the board reports itself. On Linux, run `ls /dev/serial/by-id/`: a board with the ArduPilot bootloader shows up under its own name (`usb-CubePilot_CubeOrange+_…`; the first word is the manufacturer, `ArduPilot` unless the vendor set its own), and in DFU mode it shows up only in `lsusb` as `0483:df11 STMicroelectronics STM Device in DFU Mode`. On macOS, use `ls /dev/cu.usbmodem*`, and the board's name is in System Information → USB.

### Which file to take
All firmware is on firmware.ardupilot.org: vehicle type (Copter, Plane, Rover) → `stable` → the folder whose name is closest to your board. The folder holds several files, and mixing them up is the main reason for "I flashed it and nothing works":

| File | What is inside | When you need it |
|---|---|---|
| `arducopter.apj` | firmware only | through a ground station, when the ArduPilot bootloader is already there |
| `arducopter_with_bl.hex` | bootloader and firmware together | over DFU, the first time on a board with Betaflight or INAV |
| `arducopter.abin` | firmware for an SD card | only on boards that can update from a card |

You cannot flash an `.apj` over DFU: only the ArduPilot bootloader understands it. And do not pick a `.hex` in Mission Planner's "Load custom firmware": it is for DFU and programmers. The `stable` version is what Mission Planner installs by default, and the right choice for almost everyone. You only download a file by hand for DFU, for `latest` or for a custom build: Mission Planner installs `stable` itself and has a separate Beta firmware option on the same screen. A downloaded `.apj` goes in through "Load custom firmware"; if that link is not shown, set Config → Planner → Layout to Advanced.

### The first time: DFU
A board with Betaflight moves to ArduPilot once; after that, updates go through the ground station:
1. Install STM32CubeProgrammer (Windows, Linux, macOS; it may ask for Java).
2. Hold the board's DFU (BOOT) button or bridge its BOOT pins, plug in USB, and release the button once the board is powered.
3. `STM32 BOOTLOADER` should appear in Device Manager under "Universal Serial Bus devices".
4. In STM32CubeProgrammer pick USB → Connect → Open file → `arducopter_with_bl.hex` → Download.
5. Reboot the board. From now on it shows up as a COM port named after the board.

The DFU loader of the STM32 chip itself is burned into ROM, so you can go back to Betaflight the same way over DFU; save `diff all` from the Betaflight CLI before you flash. The exception is boards with external flash, such as the SPRacing series: ArduPilot is first loaded there through a second-stage bootloader (SSBL) with `dfu-util` and the `.bin` file, Mission Planner cannot update them, and installing the ArduPilot bootloader on them is one-way, with no going back to Betaflight.

### Connecting to Mission Planner
In the top right of Mission Planner there are two drop-down lists and a CONNECT button. The first holds the COM port (its number does not matter, Windows assigns it) or AUTO, the second the baud rate: **115200** for USB, **57600** for a SiK telemetry radio. Press CONNECT and the station downloads all parameters, and the button turns into DISCONNECT. You do not press CONNECT to flash: Install Firmware works with the station disconnected.

Three things break the connection most often:
- **A charge-only cable.** If the board does not show up at all, change the cable first and think about the board later.
- **A hub and haste.** Use a port on the computer itself, not a hub, and if it does not work, try another physical port. After power-up wait a couple of seconds: while the bootloader runs the connection drops, and sometimes only replugging USB helps.
- **A broken port protocol.** On F7/H7 boards with CAN the USB port is double (composite). If you load a parameter file from another board onto such a board and the protocol of its "own" `SERIALn` changes, the link is lost after a reboot. The fix is to switch to the Composite USB driver and set the protocol back to 2 (MAVLink2).

### How to tell that it worked
After CONNECT, the Messages tab and the HUD show the firmware version and the vehicle type. On the Flight Data screen tilt the board: the HUD horizon should tilt the same way, which means the firmware runs and reads the IMU. `PreArm: …` messages on a fresh board are normal: the accelerometer and compass are not calibrated yet, and without a receiver you get `RC not found`. Calibrations and these messages are covered in the next short articles of this series.

{{lesson:ap-setup-scratch|Next in order: frame, ports, receiver, motors and calibrations, all 17 steps of setup from scratch.}}

### Place in the system
- **Receives:** the board with its processor, flash and hwdef name (`f-fc-sensors`); a USB cable with data wires; when moving from Betaflight, `diff all` as a rollback point.
- **Provides:** a board the ground station can see, and a default parameter file: the starting point for setup (`ap-setup-scratch`), calibrations and the analysis of arming refusals (`PreArm`).
- **If you get this wrong:** an `.apj` flashed instead of a `.hex` → the board is "silent", and people start changing wires and drivers; firmware for another board → ports or sensors do not work, and `PreArm` complains about things the board does not have; parameters not saved before changes → nothing to roll back to.

## practice
> **Lab card**
> - **Goal:** install ArduPilot on the board the right way, connect to Mission Planner, check that the firmware runs and save the default parameters
> - **Equipment and software:** a flight controller supported by ArduPilot (listed among the boards on ardupilot.org), a USB cable with data, Mission Planner, STM32CubeProgrammer for a board with Betaflight; without a board, SITL (`ap-sitl`)
> - **Input data:** the board's name and its page on ardupilot.org; the "On the board now" and "Which file to take" tables from the theory
> - **Steps:** 1 — identify the bootloader; 2 — flash the right way; 3 — connect and check the HUD; 4 — save the parameters and write down the messages
> - **Expected result:** a note of "what was on the board and how it was flashed"; the version line from the Messages tab; a `.param` file with the date in its name; the list of `PreArm` messages of a fresh board
> - **Pass criteria:** the flashing path matches the table; version and vehicle type written down; the HUD horizon follows the tilt of the board; the parameter file saved before any change
> - **Typical errors:** an `.apj` over DFU; CONNECT pressed during flashing; a cable without data; USB through a hub; connecting in the first seconds after power-up
> - **Safety:** the board on USB, no battery and no motors; propellers off if the board is already in a vehicle; `diff all` saved before flashing a board with Betaflight

### Step 1. What is on the board
Plug the board in without the BOOT button and see how the computer sees it: Device Manager on Windows or `ls /dev/serial/by-id/` on Linux. Write down what you saw and find the row in the "On the board now" table. If nothing appeared, change the cable: cables from chargers often have no data wires. Expect one of two outcomes: a COM port named after the board (the ArduPilot bootloader is there) or `Betaflight`, `INAV`, `STM32 Virtual ComPort` (DFU is needed).

### Step 2. Flashing
The ArduPilot bootloader is there: Mission Planner → pick the COM port and 115200, do not press CONNECT → SETUP → Install Firmware → the icon of your frame type → "Yes". The station detects the board itself (it may ask you to replug USB) and sometimes offers firmware variants, for example with bidirectional DShot. At the bottom you will see `erase…`, `program…`, `verify…`, `Upload Done`.

No bootloader: save `diff all` from Betaflight, download `arducopter_with_bl.hex` from your board's folder in `Copter/stable` and flash it following the five points of "The first time: DFU".

No board: build and start SITL as in the `ap-sitl` module and connect Mission Planner to it over UDP 14550. There is no flashing in SITL, but steps 3 and 4 are the same.

### Step 3. Connecting and checking
Wait a few seconds after flashing and press CONNECT. Write down the firmware version and vehicle type from the Messages tab. Open Flight Data and tilt the board forward, back and sideways: the HUD horizon should follow the movement. If it stands still or the connection drops, see the diagnostics section.

### Step 4. Save and write down
Config → Full Parameter List → Save to file, with a name like `2026-12-16_defaults.param`. This is the rollback point: you come back to it when setup has gone the wrong way. It is valid only for this firmware version: never load an old parameter file onto newer firmware. Copy the `PreArm: …` messages from the Messages tab. A fresh board will show several of them, and that is expected: in the short article on `PreArm` you will go through each one.

Self-check: the lab is done when you have written down what was on the board and how it was flashed, you have the version line from Messages, the HUD horizon follows the board, and the dated `.param` file was saved before any change.

**Reference for the self-check.** A MatekH743 board with Betaflight shows up as `Betaflight` or `STM32 Virtual ComPort` → the DFU path, the file `arducopter_with_bl.hex` from `Copter/stable/MatekH743`; after a reboot it shows up as a COM port named after the board, Mission Planner connects at 115200, Messages shows `ArduCopter V4.7.x` and the board name, and the horizon follows the tilt. Among the messages of a fresh board, expect `3D Accel calibration needed`, `Compass not calibrated` and, if no receiver is connected, `RC not found`; in SITL there are almost none, because the calibrations are already set by the simulator parameters (`copter.parm`).

## diagnostics
- **Symptom:** the board does not show up in the system at all
  - Possible cause: a charge-only cable, a port through a hub.
  - What to do: another cable, a port on the computer itself; on Linux, check `lsusb`.
- **Symptom:** after flashing, Mission Planner does not see the board
  - Possible cause: an `.apj` or a `.hex` without the bootloader flashed onto a board with Betaflight; the board did not enter DFU.
  - What to do: DFU (BOOT + USB), `arducopter_with_bl.hex`, STM32CubeProgrammer; after that, only `.apj` and Install Firmware.
- **Symptom:** CONNECT drops right after power-up
  - Possible cause: connecting while the bootloader is running.
  - What to do: wait a few seconds; if that does not help, replug USB and restart Mission Planner if needed.
- **Symptom:** the link is lost after loading a parameter file from another board
  - Possible cause: on an F7/H7 board with CAN, the protocol of the `SERIALn` that carried the link changed.
  - What to do: the Composite USB driver in Device Manager, connect to the second COM port, set the protocol back to 2 (MAVLink2).
- **Symptom:** connected over radio, but parameters do not download and commands are not executed
  - Possible cause: MAVLink2 signing is enabled on the vehicle.
  - What to do: the "Stats…" link under the port box shows whether signing is active; connect over USB and check the signing settings.

## references
- Loading Firmware — ArduPilot (accessed 2026-12-16) | https://ardupilot.org/copter/docs/common-loading-firmware.html | primary | A
- Loading Firmware to Boards with an ArduPilot Compatible Bootloader — ArduPilot | https://ardupilot.org/copter/docs/common-loading-firmware-onto-pixhawk.html | primary | A
- Loading Firmware to Boards without an ArduPilot Compatible Bootloader — ArduPilot | https://ardupilot.org/copter/docs/common-loading-firmware-onto-chibios-only-boards.html | primary | A
- Connect Mission Planner to AutoPilot — ArduPilot | https://ardupilot.org/copter/docs/common-connect-mission-planner-autopilot.html | primary | A
- ArduPilot firmware server | https://firmware.ardupilot.org/ | primary | A

## checklist
- I can tell from the port name whether the ArduPilot bootloader is installed
- I know `.apj` from `_with_bl.hex` and when to use each
- I flash with the station disconnected and connect after waiting a few seconds
- I check the firmware by tilting the board on the HUD
- I save the parameters to a file before the first change

## notes
- This article retells in its own words the ArduPilot Wiki pages on flashing and connecting (listed in references). ArduPilot Wiki content is © ArduPilot Dev Team, licensed CC BY-SA 3.0 (https://creativecommons.org/licenses/by-sa/3.0/); as an adaptation, this article is distributed under CC BY-SA 4.0, not under the course's general license.
- Facts checked against the wiki source text (the ArduPilot/ardupilot_wiki repository, 2026-12-16); details, formulas and the SITL check are in the `ap-setup-scratch` module.
- Language: the English version is written from the English primary sources above; the Russian and Ukrainian versions are translations of it. The build still keeps Russian in `content/` until the source flip described in `docs/I18N.md`.

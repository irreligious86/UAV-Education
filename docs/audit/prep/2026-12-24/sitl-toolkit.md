# Simulator toolkit: how to build the six SITL binaries (step S022)

Built and run on 2 January 2027 in a cloud session: Ubuntu 24.04, gcc 13.3.0, cmake 3.28.3, ninja 1.11.1, make 4.3, ruby 3.3.6, Python 3.13.18. All of these were already in the container; nothing was installed with apt. All six binaries built and answered (section 4). Nothing was flown or armed.

**The shared folder `uav-sitl/` exists since 2 January 2027** (project files, about 14 MB): `bin/` with the six binaries under the names of the smoke test, `default_params/` with `copter.parm` and `plane.parm`, `README.md` (tag, commit, size and run line of each binary) and `smoke.sh`. The binaries were built again with the commands below in a second session; every size equals section 1. The shared folder does not keep the execute bit: copy it to a local disk and `chmod +x` before a run (the README says how). A session without the folder builds what it needs with the commands below; one firmware takes from half a minute to about seven minutes.

## 1. What comes out

| Firmware | Tag | Commit | Binary | Size, bytes | Build time |
|---|---|---|---|---|---|
| ArduCopter | `Copter-4.7.3` | `d9c5097c3d83` | `build/sitl/bin/arducopter` | 5 660 200 | 7 min 6 s |
| ArduPlane | `Plane-4.7.3` (same commit) | `d9c5097c3d83` | `build/sitl/bin/arduplane` | 5 588 184 | 1 min 23 s after ArduCopter, in the same tree |
| INAV | `9.1.0` | `e519b69b02e2` | `build_SITL/inav_9.1.0_SITL` | 1 481 440 | 42 s |
| Betaflight | `4.5.3` | `0e533ba76cb9` | `obj/main/betaflight_SITL.elf` | 370 592 | 30 s |
| Betaflight | `4.5.5` | `4adbd3ef7cb5` | `obj/main/betaflight_SITL.elf` | 375 320 | 23 s |
| Betaflight | `2025.12.5` | `7348054f268f` | `obj/betaflight_2025.12.5_SITL` | 416 360 | 32 s |

Times are wall time with `nice -n 19` and `-j2` on 4 cores shared with other work, without the clone. Disk before the clones are deleted: ArduPilot over 800 MB, INAV 619 MB, each Betaflight 176–259 MB.

## 2. Build

The commands are the ones that were run, only the folder names are shortened. Start each block in an empty working folder.

**ArduCopter and ArduPlane.** One tree: both tags are the same commit.

```bash
git clone -q --depth 1 --branch Copter-4.7.3 https://github.com/ArduPilot/ardupilot ardupilot-Copter-4.7.3
python3 -m venv venv && venv/bin/pip install empy==3.3.4 pexpect dronecan pymavlink
. venv/bin/activate
cd ardupilot-Copter-4.7.3
git submodule update -q --init --recursive --depth 1 modules/waf modules/mavlink modules/littlefs \
  modules/DroneCAN/DSDL modules/DroneCAN/dronecan_dsdlc modules/DroneCAN/libcanard modules/DroneCAN/pydronecan \
  modules/gtest modules/gbenchmark modules/lwip
nice -n 19 ./waf configure --board sitl
nice -n 19 ./waf copter -j2
nice -n 19 ./waf plane -j2
```

`modules/lwip` is needed: without it the build stops at `AP_Networking.cpp:487`, `lwip/ip4_addr.h: No such file or directory`. ChibiOS, gsoap, CrashDebug and the two Micro-XRCE modules are not needed.

**INAV.**

```bash
git clone -q --depth 1 --branch 9.1.0 https://github.com/iNavFlight/inav inav-9.1.0
mkdir -p inav-9.1.0/build_SITL && cd inav-9.1.0/build_SITL
nice -n 19 cmake -GNinja -DSITL=ON .. && nice -n 19 ninja -j2
```

**Betaflight.** The Makefile asks for the ARM compiler also for SITL but does not use it, so links with its names to the system tools are enough (as in `bf-cli-automation`, step 1).

```bash
mkdir -p fakesdk/bin
for t in gcc g++ gdb objcopy objdump readelf size; do ln -sf /usr/bin/$t fakesdk/bin/arm-none-eabi-$t; done
for v in 4.5.3 4.5.5 2025.12.5; do
  git clone -q --depth 1 --branch $v https://github.com/betaflight/betaflight betaflight-$v
done
mkdir -p betaflight-2025.12.5/src/config/configs      # only 2025.12.5 was given this empty folder
for v in 4.5.3 4.5.5 2025.12.5; do
  (cd betaflight-$v && nice -n 19 make TARGET=SITL ARM_SDK_DIR=$PWD/../fakesdk -j2)
done
```

## 3. Run

Start each program in its own empty folder: it writes its `eeprom.bin` and logs there. `$AP` is the ArduPilot tree.

| Binary | Run line | First answer on |
|---|---|---|
| ArduCopter | `arducopter --model + --speedup 1 -w --defaults $AP/Tools/autotest/default_params/copter.parm` | MAVLink, TCP 5760 |
| ArduPlane | `arduplane --model plane --speedup 1 -w --defaults $AP/Tools/autotest/models/plane.parm` | MAVLink, TCP 5760 |
| INAV | `inav_9.1.0_SITL` | MSP, TCP 5760 (UART1) |
| Betaflight, all three | `betaflight_SITL.elf` or `betaflight_2025.12.5_SITL` | MSP, TCP 5761 (UART1) |

- ArduPilot waits on 5760 and starts only when a client connects. `-w` wipes the parameters. The plane file is in `models/`, not in `default_params/`; a wrong path ends in `PANIC: Failed to load defaults`.
- Two simulators at once: ArduPilot takes `--base-port 7860`, INAV `--tcpbaseport=7760` (both run). Betaflight has no such option (`BASE_PORT` is fixed in `drivers/serial_tcp.c:41`): use a network of its own, `unshare -n` as root, with `lo` brought up.
- INAV in such a network opens no port (`[SOCKET] Unable to create tcp socket`) when `127.0.0.1` is the only address and the kernel has no IPv6: it then picks IPv6 (`target/SITL/target.c:533`). A second IPv4 address on `lo` cures it.

## 4. Smoke test

Each binary was started in an empty folder and a network of its own. ArduPilot had to send a HEARTBEAT with a right checksum and the right vehicle type (2 quadrotor, 1 fixed wing); INAV and Betaflight had to answer `MSP_FC_VARIANT` and `MSP_FC_VERSION` with the right name and version.

```
PASS arducopter_4.7.3 1.2s HEARTBEAT type=2 autopilot=3 base_mode=89 system_status=1
PASS arduplane_4.7.3 1.2s HEARTBEAT type=1 autopilot=3 base_mode=17 system_status=2
PASS inav_9.1.0_SITL 1.5s MSP INAV 9.1.0
PASS betaflight_4.5.3_SITL 0.7s MSP BTFL 4.5.3
PASS betaflight_4.5.5_SITL 0.6s MSP BTFL 4.5.5
PASS betaflight_2025.12.5_SITL 0.6s MSP BTFL 25.12.5
```

`AUTOPILOT_VERSION` of both ArduPilot binaries: `flight_sw_version` 0x040703ff (4.7.3, official release), git `d9c5097c`. Betaflight reports 2025.12.5 as 25.12.5.

`smoke.sh` in the folder takes an absolute or a relative path from any folder (the first version stopped with exit 127 on a relative path). On 2 January 2027 it passed with the same six lines from a copy of the shared folder in a fresh empty folder, called both ways, with an empty environment and the build trees moved away.

Not run: a start in a container that did not build the binaries, arming or flight, a link to an external simulator.

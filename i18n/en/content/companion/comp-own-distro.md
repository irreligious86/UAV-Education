---
id: comp-own-distro
title: "Your own onboard distribution: Buildroot, Yocto or a customised Raspberry Pi OS"
level: L3
readingTime: 45 min
firmware: Buildroot 2026.11 · Yocto Project Wrynose · rpi-image-gen
status: published
added: 2026-12-20
tags:
  - Linux
  - Buildroot
  - Yocto
  - Raspberry Pi
related:
  - comp-resilient-linux
  - comp-field-updates
  - comp-raspberry
next:
  - ap-companion
---

## summary
Raspberry Pi OS is a general-purpose system: a desktop distribution's package set, hundreds of services, a root you change by hand over SSH. On a companion that flies, every package is a thing that can fail, slow the boot or need a security fix, and every manual change is a difference between two drones that nobody wrote down. This module builds the onboard system from a description instead: the same source and configuration give the same image every time, with only what the vehicle needs. It compares the three ways to do that on a Raspberry Pi 5 (Buildroot, the Yocto Project with meta-raspberrypi, and rpi-image-gen on top of Raspberry Pi OS packages), and the lab builds a minimal image with Buildroot, adds a read-only root and Python, and measures its size and boot time against the Raspberry Pi OS card from `comp-resilient-linux`. This image is what goes into the A/B slots of `comp-field-updates`.

## theory
### Why build your own image
Three problems of a hand-made card on a drone, and what an image built from a description changes:

| Problem with a hand-made card | With a built image |
|---|---|
| Nobody knows exactly what is on it; two drones differ | the configuration files in git are the full description |
| Hundreds of packages and services: a slow boot, more to fail and to patch | only what the vehicle needs is in the image |
| A change is typed over SSH and lost when the card dies | a change is a commit, and the next build has it |

The price is build time and a new tool to learn. For one drone on a bench, Raspberry Pi OS is fine; for a fleet, an update system (`comp-field-updates`) or a certification, the image has to be reproducible.

### Three tools for a Raspberry Pi 5

| | Buildroot | Yocto Project | rpi-image-gen |
|---|---|---|---|
| What it does | builds a toolchain (or takes one), the kernel and every package from source into one root file system | builds a whole distribution from layers of recipes with BitBake | assembles an image from prebuilt Raspberry Pi OS (Debian) packages |
| Pi 5 support | `make raspberrypi5_defconfig` | `MACHINE = "raspberrypi5"` from the meta-raspberrypi layer | the tool's own configs, for example `trixie-minbase` |
| Configuration | one `.config` (Kconfig, `make menuconfig`), saved with `make savedefconfig` | layers, recipes (`.bb`) and appends (`.bbappend`), `local.conf` | YAML configuration, layers and hooks |
| Rebuild after a change | does not track configuration changes: the manual lists when a full rebuild is needed | tracks the inputs of every task and reuses the shared state cache | rebuilds from packages, fast |
| Package management on the target | none: the image is the unit | optional package feeds | Debian packages |
| Typical use | small, fixed-function systems | products with many variants, long maintenance, an SDK | a Raspberry Pi product that wants Raspberry Pi OS binaries |

Buildroot's own manual says it does not try to detect which parts of the system must be rebuilt after a configuration change, and that knowing when a full rebuild is needed is the user's responsibility: a changed toolchain or architecture means a full rebuild. BitBake instead records the inputs of every task and reuses the results it already has, which is why the first Yocto build takes hours and the following ones much less.

### What the Pi 5 defconfig of Buildroot gives you
`configs/raspberrypi5_defconfig` (checked in Buildroot 2026.11) is a good picture of "minimal": a Cortex-A76 target with an external Bootlin AArch64 glibc toolchain, the Raspberry Pi kernel with the `bcm2712` defconfig and the Pi 5 device trees, the Raspberry Pi firmware with its own `config.txt` and `cmdline.txt`, a 120 MB ext4 root file system, and the default init system, which in Buildroot is BusyBox init. The result in `output/images/` is `sdcard.img` with a FAT boot partition (`boot.vfat`) and the root (`rootfs.ext4`). Everything else (Python, systemd, your services) you add.

Two settings connect this module with the ones before it. `BR2_INIT_SYSTEMD` replaces BusyBox init with systemd, which the watchdog and unit dependencies of `comp-resilient-linux` need. `BR2_TARGET_GENERIC_REMOUNT_ROOTFS_RW` is on by default: the root is mounted read-only at boot and remounted read-write early; turned off, the root stays read-only, and the data partition is the only place that is written.

### Yocto in five words: layers, recipes, MACHINE, DISTRO, image
A Yocto build is a stack of layers. `openembedded-core` holds the core recipes and classes, `meta-yocto` the Poky reference distribution, `meta-raspberrypi` the board support (kernel, firmware, `MACHINE` files), and your own layer holds your services. `MACHINE` picks the board (`raspberrypi5` here), `DISTRO` the policy (`poky`), and the image recipe what goes in (`core-image-minimal` is "a small image just capable of allowing a device to boot"). All layers must come from the same release series: for Wrynose, openembedded-core, meta-yocto and meta-raspberrypi each have a `wrynose` branch, and the core asks for BitBake 2.18 or newer. Two things to know before the first build:

- `INIT_MANAGER = "systemd"` selects systemd, and `EXTRA_IMAGE_FEATURES += "read-only-rootfs"` in `local.conf` makes the root read-only, the same two decisions as in Buildroot.
- meta-raspberrypi builds the Wi-Fi and Bluetooth firmware only if you accept its `synaptics-killswitch` license flag (`LICENSE_FLAGS_ACCEPTED`); the layer's IP compliance note explains the risk. Accepting a license is a decision for whoever ships the drone; a companion that talks over a UART and Ethernet does not need that firmware.

### rpi-image-gen: Raspberry Pi OS, but declared
rpi-image-gen, from Raspberry Pi, builds an image from the same prebuilt packages as Raspberry Pi OS, described in YAML layers, and does not compile from source, so a build is quick. It runs best on a Raspberry Pi with 64-bit Raspberry Pi OS, it can produce partitioned layouts, and it can generate a software bill of materials and CVE reports. The Raspberry Pi documentation points to it for the A/B update layout of `comp-field-updates`. It keeps Debian's packages and their security updates; it does not make the system as small as Buildroot.

### Choosing
- **Buildroot:** one fixed-function companion, a small team, the image as the only unit of update. The configuration fits in one file.
- **Yocto:** several vehicle variants, long maintenance, an SDK for the developers, or a framework like RAUC or Mender with ready-made layers.
- **rpi-image-gen:** you want Raspberry Pi OS binaries and their updates, but built from a description instead of by hand.

Whichever you pick, the same rules hold: the configuration is in git, the build is repeated from a clean checkout before a release, and the image is tested on the flight hardware with the survivability matrix from `comp-resilient-linux`.

### Place in the system

- **Receives:** the read-only root, systemd units and watchdog setup from `comp-resilient-linux`; the A/B partition layout and the health check from `comp-field-updates`; the onboard stack from `comp-raspberry`.
- **Provides:** a reproducible image with only the onboard stack, ready to go into an update slot; a configuration in git that describes every drone of the fleet.
- **If you get this wrong here:** a changed Buildroot toolchain without a full rebuild mixes old and new binaries; layers from different Yocto release series do not build together; a license flag accepted without reading it ships firmware under terms nobody checked; an image tested only in the build directory fails on the flight card.

## practice
> **Lab card**
> - **Goal:** build a minimal Raspberry Pi 5 image with Buildroot from a pinned release, add a read-only root and Python as a saved configuration, boot it, and compare its size and boot time with Raspberry Pi OS; then build the same idea with Yocto or rpi-image-gen
> - **Equipment and software:** a Linux PC (Debian or Ubuntu) with the Buildroot mandatory packages and tens of GB of free disk, a Raspberry Pi 5, a spare SD card, an HDMI screen or the Pi 5 debug UART for the console, a stopwatch; the Raspberry Pi OS card and boot times from `comp-resilient-linux`
> - **Input data:** none; the commands and the configuration fragment are in steps 1 to 4
> - **Steps:** 1 build the stock Pi 5 image; 2 boot it and measure; 3 read-only root and Python as a saved defconfig; 4 the same with Yocto or rpi-image-gen; 5 compare and decide
> - **Expected result:** `sdcard.img` from Buildroot 2026.11; a table with image size, root size, number of running processes and boot time for the Buildroot image and Raspberry Pi OS; `/proc/mounts` showing a read-only root; a saved defconfig in git; the second image built; a written choice for your companion
> - **Pass criteria:** the stock image boots on the Pi 5 and its boot time is measured from power-on to the login prompt; the rebuilt image has Python and a root that `/proc/mounts` reports as `ro`; the defconfig rebuilds the same image from a clean checkout; the second tool's image boots; the choice names its reason in terms of your vehicle
> - **Typical errors:** building from Buildroot's `master` instead of a release; changing the toolchain and running only `make`; editing `output/target` by hand; mixing Yocto layers from different release series; accepting a license flag without reading it; writing the image to the wrong device with `dd`
> - **Safety:** no props, no FC power needed in this lab; check the SD card's device name twice with `lsblk` before writing an image, because `dd` or `bmaptool` overwrites whatever it is given; keep the flight card aside and use a spare one

**Not verified on hardware.** The commands of this lab were checked against the documentation and source code listed in the references; nobody has run the lab on a Raspberry Pi 5 for this course yet. If a step behaves differently, trust what you see and write it down.

### Step 1. The stock Pi 5 image
Install the mandatory packages the Buildroot manual lists (on Debian or Ubuntu `sudo apt install build-essential bc cpio file rsync unzip wget`; the rest are usually there already) and `libncurses-dev`, which `make menuconfig` in step 3 needs, then build from a release (a tarball from the download page, or the Git repository at the tag `2026.11`), not from `master`:

```
wget https://buildroot.org/downloads/buildroot-2026.11.tar.gz
tar xf buildroot-2026.11.tar.gz && cd buildroot-2026.11
make raspberrypi5_defconfig
time make 2>&1 | tee build.log
ls -lh output/images/sdcard.img output/images/rootfs.ext4
```

**Where to type this.** In a terminal on the Linux PC, as an ordinary user without `sudo`, one line at a time, in a folder on a disk with tens of GB free. Line 1 downloads the release archive; line 2 unpacks it and enters the new folder. Line 3 loads the ready-made set of options for the Pi 5 and saves it in the file `.config`. Line 4 builds everything from source and takes a long time: `tee` shows the output on the screen and saves a copy in `build.log`, and `time` prints the build time at the very end (the `real` line; it is only on the screen, not in `build.log`). Line 5 shows the results: `sdcard.img` is the image of the whole card, and `rootfs.ext4` is only the root file system. If `ls` shows `rootfs.ext4` as a link with an arrow, `ls -lhL output/images/rootfs.ext4` prints the size of the file it points to. If the build stops with an error, look for the first `Error` line near the end of `build.log`: it names the package that failed. These commands write nothing to the SD card yet; that is step 2.

Write down the build time and both sizes. The first build downloads every source and the toolchain; a second `make` with nothing changed is much faster, because only the final steps that assemble the images run again.

### Step 2. Boot and measure
`lsblk`, find the spare card (here `/dev/sdX`; check the size matches the card), then `sudo dd if=output/images/sdcard.img of=/dev/sdX bs=4M conv=fsync status=progress`. Boot the Pi 5 with the HDMI screen or the debug UART (the console is on `ttyAMA10`). With a stopwatch, time power-on to the login prompt. Log in as `root` (the stock configuration sets no password: this image is for the bench only) and record `df -h /`, `ps | wc -l` and `cat /proc/uptime`. Put the numbers next to the Raspberry Pi OS card from `comp-resilient-linux`:
- image size
- root used
- number of processes
- time to a prompt

### Step 3. Read-only root and Python, as a saved configuration
`make menuconfig`, then:

- System configuration → untick "remount root filesystem read-write during boot" (`BR2_TARGET_GENERIC_REMOUNT_ROOTFS_RW`);
- Target packages → Interpreter languages and scripting → `python3`;
- System configuration → Root password: set one, since this image will sit on a network. Type a hash and not the password itself: Buildroot saves this field as you typed it, and later in this step the file goes to git. `openssl passwd -6` on the PC asks for the password and prints the hash; double every `$` in it (`$6$ab` becomes `$$6$$ab`). A short password can be guessed from its hash, so keep the repository private.

`mkdir -p $HOME/uav-br/configs && make savedefconfig BR2_DEFCONFIG=$HOME/uav-br/configs/uav_rpi5_defconfig` writes only the options that differ from the defaults; commit that file to git. Adding a package needs a rebuild of what depends on it, and the manual's rules say when that is a full one; after this change run `make clean all` once to be sure, and time it. Write the new image, boot, and check: `grep ' / ' /proc/mounts` shows `ro` in the options (BusyBox has no `findmnt`), `python3 --version` answers, `touch /x` fails with a read-only error. Then prove the configuration is the description: in a fresh copy of the same release, `make BR2_DEFCONFIG=$HOME/uav-br/configs/uav_rpi5_defconfig defconfig && make` must give an image that behaves the same.

### Step 4. The same idea with a second tool
Pick one, by what you would use for your fleet.

**Yocto (Wrynose), the first build takes hours:**

```
mkdir ~/yocto && cd ~/yocto
git clone -b 2.18 https://git.openembedded.org/bitbake
git clone -b wrynose https://git.openembedded.org/openembedded-core
git clone -b wrynose https://git.yoctoproject.org/meta-yocto
git clone -b wrynose https://github.com/agherzan/meta-raspberrypi
. openembedded-core/oe-init-build-env build
bitbake-layers add-layer ../meta-yocto/meta-poky ../meta-raspberrypi
cat >> conf/local.conf <<'EOF'
MACHINE = "raspberrypi5"
DISTRO = "poky"
INIT_MANAGER = "systemd"
EXTRA_IMAGE_FEATURES += "read-only-rootfs allow-empty-password empty-root-password allow-root-login"
EOF
time bitbake core-image-minimal
```

**Where to type this.** In a terminal on the Linux PC, as an ordinary user without `sudo`; first install the host packages that the Yocto documentation lists for your distribution. The four `git clone` lines download BitBake, the program that runs the build, and three sets of recipes that Yocto calls layers. The line that starts with a dot prepares this terminal for the build, creates the `build` folder and moves you into it; in every new terminal repeat it from `~/yocto` before you call `bitbake`. `bitbake-layers add-layer` connects the layers to the build. The lines from `cat` to the lone `EOF` are one command, so paste them together: it adds the four settings between them to the end of `conf/local.conf`. Run it once, because a second run adds them again. The last three words of the fourth setting let you log in as `root` without a password, which you need for the measurements; without them the image has no account you can log in to. They are for the bench only: remove them from an image that flies. The last line builds the image; read the next paragraph before you run it.

Before the build, read `meta-raspberrypi/docs/ipcompliance.md` and decide about the `synaptics-killswitch` flag (theory). The image is a `.wic.bz2` with a `.bmap` in `tmp/deploy/images/raspberrypi5/`; write it with `bmaptool copy <image>.wic.bz2 /dev/sdX` after the same `lsblk` check. A second `bitbake core-image-minimal` with nothing changed finishes in a fraction of the first build's time: that is the shared state cache.

**rpi-image-gen, on a Raspberry Pi with 64-bit Raspberry Pi OS:**

```
git clone https://github.com/raspberrypi/rpi-image-gen.git
cd rpi-image-gen
sudo ./install_deps.sh
./rpi-image-gen build -c ./config/trixie-minbase.yaml -- IGconf_device_user1pass='<password>'
```

**Where to type this.** In a terminal on the Raspberry Pi itself, one line at a time. Line 1 downloads the tool, and line 2 enters its folder. Line 3 installs the packages the tool depends on, so it needs `sudo`. Line 4 builds the image as an ordinary user, without `sudo`; the file after `-c` is the description of the image in YAML format, and you can open it in a text editor to see what goes into the image. The part after `--` sets the password of the user `pi`: replace `<password>` with your own, at least 8 characters with an upper-case letter, a lower-case letter, a digit and one of `@$!%*?&`. It stays in the history of your terminal, so use one for the bench only. The result is a file in the `work` folder: the card the Pi is running from is not replaced, and you write the new image to the spare card yourself.

The image is in `./work/image-deb13-arm64-min/deb13-arm64-min.img`; without the password setting the account is locked, and you could boot the image but not log in to measure it.

Boot the second image and measure it the same way as in step 2.

### Step 5. Compare and decide
Fill in one table for the images you built and Raspberry Pi OS: build time (first and repeated), image size, root used, processes after boot, power-on to a prompt, read-only root yes or no, how a change is made (a file in git, a recipe, a YAML layer, SSH). Then write three lines for your companion: which tool, why in terms of your vehicle (fleet size, variants, who maintains it, the update system from `comp-field-updates`), and what you would add next (your services from `comp-raspberry` as a Buildroot package or a Yocto recipe).

Self-check: the lab is done when the stock Buildroot image booted on the Pi 5 with its boot time measured from power-on; the rebuilt image has Python and a read-only root confirmed by `/proc/mounts` and a failing `touch`; the saved defconfig rebuilt the same image from a fresh copy of the same release; the second tool's image booted and was measured; and the comparison table and your three-line choice are written.

## diagnostics
- **Symptom:** after changing the toolchain in menuconfig, programs on the target crash or do not link
  - Possible cause: Buildroot does not detect configuration changes; the old build mixed with the new toolchain.
  - What to do: `make clean all` after a toolchain or architecture change, as the manual's rules say.
- **Symptom:** a fix made in `output/target` disappears
  - Possible cause: `make clean` deletes `output/target`, and the fix was never part of the configuration.
  - What to do: put the change in the configuration, a rootfs overlay or a post-build script, and save the defconfig.
- **Symptom:** the image builds on your PC but not in a fresh clone
  - Possible cause: built from `master`, or an option set in `.config` but never saved.
  - What to do: pin a release tag, `make savedefconfig`, rebuild from the saved file.
- **Symptom:** BitBake stops with a layer compatibility error
  - Possible cause: layers from different release series (for example meta-raspberrypi `master` with openembedded-core `wrynose`).
  - What to do: check out the same series in every layer and the matching BitBake branch.
- **Symptom:** the Yocto build refuses the Wi-Fi firmware
  - Possible cause: the `synaptics-killswitch` license flag is not accepted.
  - What to do: read the layer's IP compliance note and decide: accept the flag, or build without that firmware.
- **Symptom:** the Pi 5 shows nothing on the screen and nothing on the UART
  - Possible cause: the wrong console (the Pi 5 debug UART is `ttyAMA10`), or the image written to the wrong device.
  - What to do: check `cmdline.txt` on the boot partition, rewrite the card after `lsblk`.
- **Symptom:** the read-only root breaks a service that writes to `/var` or `/etc`
  - Possible cause: the service expects a writable root.
  - What to do: move its data to the data partition or a tmpfs, as in `comp-resilient-linux`.

## references
- Buildroot — configs/raspberrypi5_defconfig (2026.11) | https://github.com/buildroot/buildroot/blob/2026.11/configs/raspberrypi5_defconfig | primary | A
- Buildroot — board/raspberrypi/readme.txt (build, images, SD card) | https://github.com/buildroot/buildroot/blob/2026.11/board/raspberrypi/readme.txt | primary | A
- Buildroot manual — System requirements; Understanding when a full rebuild is necessary | https://buildroot.org/downloads/manual/manual.html | primary | A
- Buildroot — system/Config.in (BR2_INIT_SYSTEMD, BR2_TARGET_GENERIC_REMOUNT_ROOTFS_RW) | https://github.com/buildroot/buildroot/blob/2026.11/system/Config.in | primary | A
- meta-raspberrypi — README, raspberrypi5 machine, IP compliance (wrynose) | https://github.com/agherzan/meta-raspberrypi/tree/wrynose | primary | A
- openembedded-core — wrynose (layer series, BB_MIN_VERSION, core-image-minimal, init-manager-systemd) | https://git.openembedded.org/openembedded-core/tree/?h=wrynose | primary | A
- Yocto Project — documentation | https://docs.yoctoproject.org/ | primary | A
- rpi-image-gen — README | https://github.com/raspberrypi/rpi-image-gen | primary | A

## checklist
- The image is built from a pinned release, not from a moving branch
- The configuration (defconfig, layers and local.conf, or YAML) is in git
- A clean checkout rebuilds the same image
- The image has only the onboard stack, systemd and a read-only root
- Size, processes and boot time are measured against Raspberry Pi OS
- License flags are read and decided by whoever ships the drone
- The image is tested on the flight hardware before it goes into an update slot

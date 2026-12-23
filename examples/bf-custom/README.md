# bf-custom: an old `diff all` in a trimmed Betaflight build

`lab.py` is the lab script of the lesson `bf-custom`. It answers two questions without a flight controller:

1. You paste an old `diff all` into a Cloud Build that has fewer options. Which lines does the CLI accept,
   which fail, and does `save` work?
2. How full is the flash: what share of the main code region `FLASH1` a build of a given size takes.

The script does not guess the build's contents. It reads them from a Betaflight 4.5.3 source tree:
the command table and `cliFeature()` from `src/main/cli/cli.c`, the settings and their value lists from
`src/main/cli/settings.c` and `settings.h`, and the size of `FLASH1` from `src/link/stm32_flash_f411.ld` and
`stm32_flash_f405.ld`. For every option you leave out it drops the lines that the preprocessor would drop
(`#ifdef USE_GPS` and so on), then plays your lines through the same rules as `cli.c`: `batch start`, an
error inside the batch, `save` refused, a second `save` that works.

```bash
# once: the source of the same version as your old build (about 170 MB, no build needed)
git clone --depth 1 --branch 4.5.3 https://github.com/betaflight/betaflight.git ~/src/betaflight-4.5.3
# from the folder that holds examples/
python3 -I examples/bf-custom/lab.py ~/src/betaflight-4.5.3
# your own lines and your own list of removed options
python3 -I examples/bf-custom/lab.py ~/src/betaflight-4.5.3 --without GPS OSD_SD --diff my_diff.txt
```

Only Python 3 is needed (standard library). `--without` takes the option names as Cloud Build shows them
(`GPS`, `LED_STRIP`, `SERVOS`, ...); the default is the lesson's build without `GPS`, `LED_STRIP` and
`SERVOS`. Without `--diff` the script uses the ten lines of the lesson between `batch start` and two `save`
lines (the first `save` is the one at the end of `diff all`, the second is the one you type by hand).

The model is a Cloud Build for an F405 board: every `USE_*` option is on except the ones you remove and the
ones that go with them (`GPS` takes `GPS_RESCUE`, `GPS_UBLOX`, `GPS_NMEA`, `GPS_PLUS_CODES`,
`GPS_LAP_TIMER`; `LED_STRIP` takes `LED_STRIP_STATUS_MODE`, which the `led` command needs). Commands other
than `batch`, `feature`, `set ... = ...` and `save` are only checked for existence.

Tests: `python3 -m pytest -q examples/bf-custom/tests` (a small synthetic tree; set `BF_SRC_45` to `src/main` of a
4.5.x checkout that also has `src/link` to check the lesson's numbers on the real tables; the output is the same
on 4.5.3 and 4.5.5).

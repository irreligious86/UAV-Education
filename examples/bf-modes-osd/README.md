# bf-modes-osd lab check

`pos_lab.py` holds the two functions of the `bf-modes-osd` lesson, `osd_pos` and `osd_decode`, and
checks them against Betaflight's own macros (`OSD_POS`, `OSD_X`, `OSD_Y`, `OSD_TYPE`,
`OSD_PROFILE_FLAG` in `osd/osd.h`) on every x, y, profile set and variant. For each source tree it
also prints the warning bits with the default `osd_warn_bitmask` and the default positions of an HD
build. It compares a copy of the Betaflight Configurator 10.10 packer with `osd_pos`, and ends with the
three example lines of step 3. Standard library only; nothing is written to disk.

```bash
git clone --depth 1 -b 4.5.5 https://github.com/betaflight/betaflight.git ~/src/betaflight-4.5
git clone --depth 1 -b 2025.12.5 https://github.com/betaflight/betaflight.git ~/src/betaflight-2025.12
python3 -I examples/bf-modes-osd/pos_lab.py ~/src/betaflight-4.5/src/main ~/src/betaflight-2025.12/src/main
```

One tree is enough; give as many as you like. `tests/` holds the full output for 4.5.5 + 2025.12.5;
4.5.3 prints the same apart from the version in its first line.

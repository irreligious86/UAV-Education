# bf-led-buzzer: LED strip and beeper logic of Betaflight, without a flight controller

Two lab scripts of the lesson `bf-led-buzzer` and their shared module:

| File | Lesson step | What it does |
|---|---|---|
| `led_lab.py` | 1–5 | parses `led` lines like `parseLedStripConfig()` and prints them back like the CLI; the STATUS colours of the lab layout (`applyLedFixedLayers()`, `hsvToRgb24()`); strip current with `ledstrip_brightness`; the `beeper` / `beacon` masks; a 10 ms timeline of the RX_LOST beeper and the DShot beacon (4.5 `beeperUpdate()`); `--svg` draws the layout |
| `lab2.py` | 6 | the beeper condition table of 4.5 and 2025.12 side by side; `beeper_off_flags`; `rxfail` answers (`cliRxFailsafe()`); four "who beeps after a crash" scenarios on both versions (the 300 ms channel hold, `failsafe_delay`, the 5 s power-on delay, both beacon rules) |
| `bfsrc.py` | — | reads the beeper tables from a source tree; the beeper port of both versions |

No firmware table is copied into the scripts: they read `io/ledstrip.c`, `io/ledstrip.h`, `io/beeper.h`,
`io/beeper.c`, `cli/cli.c`, `rx/rx.h`, `rx/rx.c` and `flight/failsafe.c` from the trees you give them.

```bash
# once: the sources (nothing to build), about 170 MB and 250 MB
git clone --depth 1 --branch 4.5.5 https://github.com/betaflight/betaflight.git ~/src/betaflight-4.5
git clone --depth 1 --branch 2025.12.5 https://github.com/betaflight/betaflight.git ~/src/betaflight-2025.12
# from the folder that holds examples/
python3 -I examples/bf-led-buzzer/led_lab.py ~/src/betaflight-4.5/src/main ~/src/betaflight-2025.12/src/main --svg grid.svg
python3 -I examples/bf-led-buzzer/lab2.py ~/src/betaflight-4.5/src/main ~/src/betaflight-2025.12/src/main
```

Only Python 3 is needed (standard library). The output is the same on 4.5.3, 4.5.5 and the 4.5-maintenance
branch. Limits of the model: time runs in 10 ms ticks; the RX task's re-check is taken at its deadline; arming
is not simulated (each scenario says whether the aircraft was armed before); the current is the course model
of 20 mA per colour channel at 255, to be checked with an ammeter on the real strip.

Tests: `python3 -m pytest -q examples/bf-led-buzzer/tests` (a small synthetic tree in `tests/conftest.py`; set
`BF_SRC_45` and `BF_SRC_2025` to the `src/main` folders of real checkouts to also check the lesson's numbers).

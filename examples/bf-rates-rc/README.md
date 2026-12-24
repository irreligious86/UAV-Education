# bf-rates-rc lab scripts

Two calculators for the `bf-rates-rc` lesson: ports of the Betaflight 4.5 formulas in Python. They need only Python 3:
no packages, no flight controller. They print to the terminal and write nothing to disk.

```bash
python3 examples/bf-rates-rc/rates_lab.py
python3 examples/bf-rates-rc/ff_lab.py
```

| Script | Lesson step | What it prints |
|---|---|---|
| `rates_lab.py` | 1 | Actual → Betaflight and Quick converter with its error |
| | 2 | RC smoothing (PT3): cutoff, delay and stepping per packet rate and per `rc_smoothing_auto_factor` |
| | 3 | the feedforward jitter multiplier, the 4.5 throttle curve, `throttle_limit_*` |
| `ff_lab.py` | 4 | `calculateFeedforward()` of 4.5.3: jitter filter, duplicate packets, a fast flick with the debug channels, the RX-rate estimator |

`tests/` compares the output with the blocks printed in the lesson, in all three languages, so it needs the whole
repository. If you change a formula or a printed number, change both sides.

In the smoothing table the packets are counted in whole PID loops, so without smoothing the `ripple` column is simply
the number of loops in one packet: 8000 / 50 = 160.

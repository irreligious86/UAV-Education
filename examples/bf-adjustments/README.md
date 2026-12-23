# bf-adjustments lab model

`adj_lab.py` is a Python model of Betaflight in-flight adjustments (`adjrange`, `vtx` slots, the
save-settings sticks) for the `bf-adjustments` lesson. It reads the tables from a Betaflight source
tree and repeats the firmware logic of `rc_adjustments.c`, `vtx_control.c` and `rc_controls.c`.
Standard library only; nothing is written to disk.

```bash
git clone --depth 1 -b 4.5.5 https://github.com/betaflight/betaflight.git ~/src/betaflight-4.5
python3 -I examples/bf-adjustments/adj_lab.py ~/src/betaflight-4.5/src/main
```

| Section | Lesson step | What it shows |
|---|---|---|
| `== 1.` | 1 | CLI function number vs enum value, empty slots |
| `== 2.` | 2 | step mode on a momentary switch, 500 ms repeat, thresholds |
| `== 3.` | 3 | absolute mode on a pot, float maths cut toward zero at the end, the jump on enable |
| `== 4.` | 4 | select-mode switch positions |
| `== 5.` | 5 | VTX power and band slots, the lock after the first arm |
| `== 6.` | 6 | save-settings stick gesture |

`tests/` holds the full reference output for 4.5.5 and 2025.12.5; CI runs the script on both trees.
If the firmware changes a piece of logic the model copies, the script stops with
`expected firmware code not found` instead of printing wrong numbers.

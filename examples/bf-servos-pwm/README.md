# bf-servos-pwm lab model

`servo_lab.py` is a Python model of Betaflight servo outputs on a real board for the `bf-servos-pwm`
lesson. It reads a board config (`TIMER_PIN_MAPPING`, pins) from the betaflight/config repository and
the STM32F4 timer table and servo code from a Betaflight 4.5 source tree, then repeats
`timerGetByTagAndIndex()`, `servoDevInit()`, `writeServos()`, `servoTable()` and `servoMixer()` with C
integer arithmetic. STM32F405 boards only. Standard library only; nothing is written to disk.

```bash
git clone --depth 1 -b 4.5.5 https://github.com/betaflight/betaflight.git ~/src/betaflight-4.5
git clone --depth 1 -b 4.5-config https://github.com/betaflight/config.git ~/src/betaflight-config
python3 -I examples/bf-servos-pwm/servo_lab.py ~/src/betaflight-config/configs/SPEEDYBEEF405V4/config.h ~/src/betaflight-4.5/src/main
```

| Section | Lesson step | What it shows |
|---|---|---|
| `== 1.` | 1 | the board's timer map: pin, timer, channel, clock, DMA option |
| `== 2.` | 2 | which pads can drive a 50 Hz servo next to DShot600, servoDevInit order |
| `== 3.` | 3 | what each servo output carries for QUADX + SERVO_TILT and CUSTOMAIRPLANE |
| `== 4.` | 4 | the CAMSTAB gimbal pulse for rate 100 and rate 56 |
| `== 5.` | 5 | `smix` rules: clamping, rate, reverse, the rate-0 end of the table, speed |
| `== 6.` | 6 | servo frame rate vs pulse width |

`tests/` holds the full reference output for 4.5.5 with the 4.5-config SPEEDYBEEF405V4 config.

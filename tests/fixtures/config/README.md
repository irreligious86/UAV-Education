# Configuration files for tests/js/config-check.test.js

Real exports, not written by hand:

- `ardu-copter-sitl-defaults.param` — full parameter dump (1397 parameters) of ArduCopter SITL (quad, the course's
  `copter.parm` defaults), fetched with pymavlink `PARAM_REQUEST_LIST` on 2026-12-06.
- `inav-9.1-sitl-defaults.txt` — `diff all` of INAV 9.1.0 SITL after a wiped EEPROM.
- `inav-9.1-sitl-lab.txt` — `diff all` of INAV 9.1.0 SITL after the inav-setup-scratch configuration (Quad X `mmix`,
  ARM/ANGLE/POSHOLD/RTH `aux`, failsafe RTH, battery scales, hover throttle, `motor_pwm_protocol = DSHOT300`, which the
  SITL target replaces with MULTISHOT, as the lesson's diagnostics describe).
- `ardu-frame-holybro-qav250.param`, `ardu-frame-solo-greencube.param` — partial frame parameter sets from ArduPilot
  `Tools/Frame_params` (GPLv3, ArduPilot project).

- `bf-4.5.6-sitl-defaults.txt`, `bf-4.5.6-sitl-lab.txt` — `diff all` of Betaflight 4.5.6 SITL (4.5-maintenance, 7dcc851,
  built here with `make TARGET=SITL`, as in bf-setup-scratch) after a wiped EEPROM, and after the lab's step 7 commands;
  the second matches the lesson's step 7 block line for line. The SITL target's motor protocol default is DISABLED, so
  `set motor_pwm_protocol = PWM` appears in the diff.

No real PX4 export is included yet (no PX4 SITL here): the PX4 cases use a QGC-format file built from parameter
definitions.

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

No real Betaflight or PX4 export is included yet: the Betaflight cases use the lab's own SITL `diff all` (bf-setup-scratch
step 7), the PX4 cases a QGC-format file built from parameter definitions.

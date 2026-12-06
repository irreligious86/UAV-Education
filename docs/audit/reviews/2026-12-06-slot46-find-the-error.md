# Slot 46: find-the-error items, estimation, navigation and companion computer (2026-12-06)

Seven application items (`kind: "apply"`), Russian, English, and Ukrainian where the module has a Ukrainian bank
(all but per-vision-pipeline). No correct option is the unique longest one.

| Module | Error | Checked against |
|---|---|---|
| est-gnss | `GPS_HDOP_GOOD,1.4`: the parameter is HDOP × 100, an integer parameter, so 1.4 is stored as 1 and the threshold is 0.01 (corrected after the independent check) | ArduPilot `ArduCopter/Parameters.cpp` (`GPS_HDOP_GOOD`, range 100–900); est-gnss ("хранится как HDOP × 100; по умолчанию 140") |
| est-sensors | VIBE below 30 called fine while `Clip` grows | est-sensors (clipping: saturation ±16 g, symptom `VIBE.Clip` > 0) |
| est-kalman | gain inverted: R/(P⁻+R) instead of P⁻/(P⁻+R) | est-kalman worked example (P⁻ = 4, R = 1, K = 0.8, x = 8 m, P = 0.8 m²) |
| est-alt-sources | `EK3_SRC1_POSZ,2` (rangefinder) as primary height at 60 m with a 10 m rangefinder | est-alt-sources (`EK3_SRC1_POSZ` 2 rangefinder near the ground, 3 GPS; `EK3_RNG_USE_HGT`) |
| comp-mavlink | companion script uses system 1 / component 1, i.e. poses as the autopilot | comp-mavlink (onboard computer is a separate component of the same system); MAVLink `minimal.xml` `MAV_COMP_ID_ONBOARD_COMPUTER` = 191 |
| emb-protocols | UART time counted with 8 bits per byte instead of 10 (8N1) | emb-protocols ("UART 8N1: 10 бит на байт") |
| per-vision-pipeline | lost target: script keeps the last velocity setpoint | `examples/vision-pipeline/follow_core.py` `interlock()` (HOLD sends explicit zero, never "keep the last command") |

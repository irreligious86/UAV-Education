# Setup lessons in the simulator

Scripts behind the printed outputs of `ap-setup-scratch` and `px4-setup-scratch`.
**SITL only:** they change parameters, arm and take off by themselves. Never point them at a real flight controller.

Both need pymavlink: `python3 -m pip install pymavlink`.

## ap_setup_run.py: ArduCopter, steps 1-17

```bash
sim_vehicle.py -v ArduCopter -f X -w --no-mavproxy          # terminal 1, in any empty folder
python3 examples/sitl-setup/ap_setup_run.py                 # terminal 2, in the course folder
python3 examples/sitl-setup/ap_setup_run.py --log <the newest .BIN in the logs folder of terminal 1>
```

The first run sets the copter up and flies it: backup, receiver, motor protocol, motor test, idle speed, arming
refusals, hover, battery monitor, RC and battery failsafes. The second prints the summary of the flight log (step 17).
Works with Copter 4.6 and 4.7. It asks for a `SIM_` parameter first and stops if the autopilot has none.

## px4_rc_loss.py: PX4, step 6

```bash
HEADLESS=1 make px4_sitl sihsim_quadx                       # terminal 1, in PX4-Autopilot
python3 examples/sitl-setup/px4_rc_loss.py                  # terminal 2, in the course folder; close QGroundControl
```

Plays a joystick over MAVLink, takes off, flies in Position, stops the joystick and prints the modes PX4 goes through.

## Tests

`tests/` checks the log summary on a synthetic log and that a serial port is refused. The flights run in GitHub Actions
(`.github/workflows/field-sitl.yml`): ArduCopter stable and PX4 v1.18.0, and the printed lines are compared with the lessons.

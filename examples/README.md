# Starter repositories

Minimal, runnable starting points for the autonomy and companion modules.
Each folder is self-contained; copy it out of this repository to begin a project.

| Folder | What it gives you | Course modules |
|---|---|---|
| `sitl-pymavlink/` | ArduPilot SITL in Docker + a pymavlink script that arms, takes off, flies a square and lands; a failsafe test runnable in CI | comp-mavlink, ap-sitl, eng-ci-configs, per-tracking |
| `mavlink/` | MAVLink from the wire up: frame decoder and CRC, reliable command/param/mission client, a virtual rangefinder component, a lossy fake vehicle; 12 pytest tests without SITL | mav-protocol, mav-services, mav-routing, mav-component, mav-sdk |
| `ros2-docker/` | Docker Compose environment (ROS 2 Humble, PX4 SITL + Gazebo, ArduPilot SITL with DDS) and the `uav_ros2_labs` package: telemetry logger, PX4 offboard square, ArduPilot AP_DDS square; flight logic as a tested state machine | ros2-basics, ros2-px4, ros2-ardupilot |
| `ros2-skeleton/` | ROS 2 package layout for a companion node talking to PX4 (uXRCE-DDS) or ArduPilot (MAVROS), with a velocity-setpoint publisher stub | px4-ros2, per-tracking |
| `web-gcs/` | Project #1 starter: MAVLink → WebSocket bridge with ACK-confirmed commands and link-loss detection, a Leaflet UI, protocol doc, 6 tests | mav-services, mav-routing, projects/proj-web-gcs |
| `perception/` | Camera geometry (pixel → ground, distortion, mount extrinsics, GSD/survey spacing, LANDING_TARGET angles), depth → OBSTACLE_DISTANCE sectors, stopping-distance budget, inference latency bench; 14 tests | per-geometry, per-landing, per-depth-avoid, per-mapping, per-edge-ml |
| `precision-landing/` | Project #5 starter: synthetic downward camera over SITL state, delayed LANDING_TARGET sender (sign convention checked against ArduPilot), touchdown statistics; 7 tests | per-landing, projects/proj-precision-landing |
| `follow-target/` | Project #4 starter: follow controller as a pure function (bbox → body velocity + yaw rate, limits, slew, target-lost watchdog); 7 tests | per-tracking, projects/proj-detect-follow |
| `blackbox-grader/` | Betaflight Blackbox grader (filters, tracking, motors, RPM telemetry) on blackbox_decode CSV, synthetic fixtures with known defects; 8 tests | bf-blackbox, bf-filters, bf-rpm-filter, bf-pid |
| `px4-log-report/` | PX4 ULog first-pass report with pyulog (dropouts, modes, vibration and clipping, rate tracking, motors, battery, GPS jamming, EKF2 test ratios) and a byte-level synthetic ULog writer with planted defects; 5 tests | px4-logs, px4-intro |
| `inav-blackbox-report/` | INAV Blackbox first-pass report over the `blackbox_decode --merge-gps` CSV (gaps, navState and RTH by failsafe, failsafePhase, RC signal, accVib, rate tracking, motors, battery per cell, satellites and navEPH, POS_TRUSTED, position error, sensor health) and a synthetic CSV writer with planted defects; 5 tests, no packages | inav-blackbox, inav-gps |
| `inspection/` | Project #6 starter: offset mission along a line object with distance triggering on the inspected stretch, photo ↔ CAM matching by time with clock-offset estimation, findings → GeoJSON; 5 tests | per-mapping, ap-missions, projects/proj-inspection |
| `tx16s-companion/` | Project #12 starter: CRSF telemetry parser in C99 (CRC8, framing state machine, battery/link/attitude/GPS) with a Python frame generator; 4 tests compile the C with -Werror | projects/proj-tx16s-companion |
| `fleet-telemetry/` | Project #2 starter: versioned message schema, store-and-forward publisher (outage buffer, ordered backfill, thinning), ingest core with de-duplication and alerts; 6 tests | mav-routing, comp-raspberry, nav-resilience, projects/proj-fleet-telemetry |
| `cell-bridge/` | Project #9 starter: MAVLink uplink scheduler for a cellular tunnel (control first, token-bucket budget, per-stream coalescing, quality-driven telemetry share, reconnect backoff), tested on a simulated lossy link; 5 tests | mav-routing, nav-resilience, ap-safety-fs, projects/proj-cell-bridge |
| `lua-protection/` | Project #11 starter: ArduPilot Lua guard (vibration → LAND, keep-in polygon → RTL, self-protection on script errors) run by a lupa mock of the bindings; 6 tests | ap-lua, ap-safety-fs, projects/proj-lua-protection |

| `vision-pipeline/` | Onboard vision end to end: synthetic flight video, detector → tracker → geo-referenced target with per-stage latency log, slice scoring, ArduCopter SITL follow with timeout/speed/fence interlocks | per-vision-pipeline |
| `nav-vtrn/` | Vision-based terrain navigation: synthetic orthophoto, visual odometry vs map matching vs fused, closed loop GPS_INPUT into ArduCopter SITL | nav-vtrn |
| `sitl-nav-labs/` | ArduCopter 4.7.2 SITL labs: Dijkstra object avoidance around an exclusion fence, ExternalNav fault injection (frozen pose, stopped feed, jump, frozen-pose detector), GNSS pre-arm thresholds; one runner keeps run folders and logs | ros2-nav, per-visual-nav, est-gnss |
| `capstone/` | Templates for the end-to-end project (`cap-end-to-end`): requirements and tests in the columns `trace_lab.py` reads, bill of materials, power budget, wiring table, a filled test protocol, the report's skeleton, and `check_package.py`, which exits 1 on a hole in the traceability matrix | eng-systems, eng-method-101, des-sizing, el-power-design, cap-end-to-end |
| `elrs-uid/` | ExpressLRS 4.1 binding phrase → UID → FHSS/CRC seeds, hop sequences per domain, Model Match outcomes, margin → range; standard library only, saved reference output | link-elrs |
| `bf-custom/` | An old `diff all` played into a trimmed Betaflight 4.5.3 build (tables read from the source: commands, settings, value lists, `cliFeature`), batch and `save` behaviour, `FLASH1` budget from the linker scripts; 8 tests | bf-custom |
| `bf-led-buzzer/` | Betaflight LED strip and beeper logic read from the 4.5 / 2025.12 sources: `led` parsing and STATUS colours, strip current, beeper and beacon masks, RX_LOST / DShot beacon timeline, `rxfail`, "who beeps after a crash" on both versions; 9 tests | bf-led-buzzer |
| `bf-rates-rc/` | Betaflight 4.5 rates, RC smoothing, throttle and 4.5.3 feedforward as Python ports: rate converter, PT3 delay per packet rate, jitter filter, duplicate packets, RX-rate estimator; the tests compare the output with the lesson | bf-rates-rc |
| `sitl-setup/` | The setup lessons flown in the simulator by a script: ArduCopter from backup to failsafes and log summary, PX4 on loss of the joystick; CI flies both | ap-setup-scratch, px4-setup-scratch |

Goal: a simulation on screen in 15 minutes, not an afternoon of dependencies.

---
id: ros2-basics
title: "ROS 2 on board: nodes, topics, QoS, tf2, bag"
level: L3
readingTime: 50 min
firmware: ROS 2 Jazzy (Humble differences noted) · PX4 1.18 (checked against v1.18.0) · ArduPilot 4.7 (checked against 4.7.3)
status: published
added: 2026-11-08
tags:
  - ROS 2
  - QoS
  - tf2
  - rosbag
  - launch
related:
  - math-linalg-rot
  - px4-ros2
  - mav-sdk
next:
  - ros2-px4
---

## summary
ROS 2 is not a "drone library". It is a way to build onboard software out of independent processes that talk over DDS. What it gives a UAV is ready-made nodes (cameras, lidars, SLAM, Nav2), shared message types and debugging tools: recording and replaying all traffic, the node graph, visualization. What it costs is complexity: QoS, coordinate frames, time. This module covers exactly the part of ROS 2 that every offboard node needs before it can fly: the node graph, topics/services/actions, parameters and launch, QoS and why a subscription to PX4 with the default profile stays silent, REP-103/105 and `tf2`, simulation time and `ros2 bag`. Lab: a telemetry logger node, recording and replaying a bag, and reproducing a QoS incompatibility yourself. The environment is `examples/ros2-docker/`.

## theory
### The graph: nodes, topics, services, actions
- A **node** is a process, or part of one, with a name, parameters and interfaces. Design rule: one node, one responsibility (bridge, perception, decision, safety).
- A **topic** is a one-to-many stream of messages of one type; publishers and subscribers do not know about each other. Telemetry, setpoints, images.
- A **service** is request/response (`ArmMotors`, `ModeSwitch`). The semantics are synchronous, but inside a node you call it asynchronously (`call_async`), or you can deadlock your own executor.
- An **action** is a long-running goal with feedback and cancellation (`NavigateToPose` in Nav2). It is topics and services assembled into a protocol.
- **Parameters** are typed node settings (`ros2 param set /node alt 7.0`) with a callback that validates changes.

DDS finds the participants on the network by itself (discovery) within one `ROS_DOMAIN_ID`. With a companion computer and a laptop on the same Wi-Fi, this means that unless you use different domains or filters, the laptop will "see" the vehicle's topics and can publish to them. For field flights use a separate domain, or better, `ROS_AUTOMATIC_DISCOVERY_RANGE=LOCALHOST` (Jazzy; in Humble, `ROS_LOCALHOST_ONLY=1`) on board plus a bridge to the outside for only the topics you need.

{{diagram:ros2-graph|The course system as a graph: the autopilot bridge, logger, state machine, perception and watchdog are separate nodes.}}

### QoS: why the subscription is silent
Every publisher and subscription has a QoS profile: **reliability** (RELIABLE/BEST_EFFORT), **durability** (VOLATILE/TRANSIENT_LOCAL: whether a late-joining subscription gets the last message), **history/depth** (how many samples to keep), deadline, lifespan, liveliness. A connection is made only when the profiles are **compatible**, and an incompatibility does not raise an error: the subscription simply receives nothing (an "incompatible QoS" warning may show up in the log).

The main rule: a BEST_EFFORT publisher + a RELIABLE subscription = no connection. The same happens with a VOLATILE publisher + a TRANSIENT_LOCAL subscription: a subscription must not ask for more than the publisher offers. PX4 publishes `/fmu/out/*` as BEST_EFFORT (and TRANSIENT_LOCAL), while a ROS 2 subscription is RELIABLE by default. That is why you subscribe to PX4 with `qos_profile_sensor_data` (BEST_EFFORT) or an explicit `QoSProfile`. Why BEST_EFFORT for telemetry: when a packet is lost over Wi-Fi, retransmitting a stale position is useless; you need the next one. It is the same logic as UDP versus TCP in the mav-routing module.

To check: `ros2 topic info -v /fmu/out/vehicle_status_v4` (PX4 1.18; `_v1` in 1.16–1.17) shows the profiles of both sides. The course container runs PX4 1.16: there the names are `/fmu/out/vehicle_status_v1` and `/fmu/out/vehicle_local_position` (no suffix).

{{diagram:ros2-qos|Reliability compatibility: a BEST_EFFORT publisher does not connect to a RELIABLE subscription, silently.}}

### Coordinate frames: REP-103 and REP-105
ROS lives in **ENU** (world) and **FLU** (body), per REP-103; autopilots live in NED/FRD. This is the main source of integration bugs (module math-linalg-rot): x and y swap, z changes sign, yaw is ψ_enu = 90° − ψ_ned, and ROS stores quaternions as (x, y, z, w). REP-105 defines the standard frames: `map` (global, no drift, may jump), `odom` (continuous, drifts), `base_link` (the body). The bridges handle this differently: AP_DDS publishes directly in ENU/FLU (except `/ap/imu/experimental/data`, which stays in FRD axes; poses with `frame_id = base_link`, and it accepts `cmd_vel` setpoints in `map` or `base_link`), while PX4 uXRCE-DDS publishes in NED/FRD, as PX4 uses internally, and the conversion is on your side.

`tf2` is a tree of transforms between frames over time: "where was the camera relative to `map` at the moment of the frame". A node publishes `TransformStamped` to `/tf` (dynamic) and `/tf_static` (sensor mounts), and a consumer asks `lookup_transform(target, source, time)`. A camera on a bracket is a static transform `base_link → camera_link`, set once in the launch file.

### Time
Every message with a header has `header.stamp`. In simulation time comes from `/clock` (the parameter `use_sim_time:=true`); otherwise the nodes and the bag live in different times, and `tf2` refuses to give transforms "from the future". PX4 uses its own timestamps in microseconds (`timestamp`) and synchronizes them with the agent; ArduPilot publishes `/ap/time` and `/ap/clock`.

### Launch and parameters
A launch file (Python) starts a set of nodes with parameters, namespaces and topic remapping (`remappings`). This is what runs on board at startup: systemd service → `ros2 launch`. Parameters live in a YAML file, not in the code, so the same package works on two different vehicles.

### ros2 bag
`ros2 bag record -o run1 /topic1 /topic2` writes traffic to a file (the default storage is MCAP in Jazzy and SQLite3 in Humble; the `-s` option selects the format); `ros2 bag play run1` replays it, and your nodes cannot tell the replay from a flight. This is the main debugging tool: record a flight with a bug, then replay it and fix the node on the bench as many times as you like. Recording every topic including cameras on board quickly eats disk and CPU: record compressed images or at a reduced rate.

### Place in the system

- **Receives:** topics from the autopilot bridge: `/fmu/out/*` in NED with BEST_EFFORT (`ros2-px4`) or `/ap/*` in ENU (`ros2-ardupilot`); `/clock` time in simulation (`tools-gazebo`); axis conventions (`math-linalg-rot`).
- **Provides:** the node graph, QoS, `tf2` and bags to the application architecture (`ros2-app-arch`) and navigation (`ros2-nav`); the static transform `base_link → camera_link` to camera geometry (`per-geometry`).
- **If you get it wrong here:** a RELIABLE subscription to `/fmu/out/*` → no connection and no error → the node never gets the status, and the state machine does not start (`ros2-px4`). `use_sim_time` not set → `tf2` refuses transforms → the planner has no pose (`ros2-nav`).

## practice
> **Lab card**
> - **Goal:** build a ROS 2 graph in a container, show a QoS mismatch, record a telemetry CSV from SITL, reproduce it from a bag and check a camera transform in tf2
> - **Equipment and software:** Docker with ROS 2 Jazzy (`examples/ros2-docker`) or ROS 2 Jazzy on Ubuntu 24.04; PX4 SITL or ArduPilot SITL with DDS; SITL only
> - **Input data:** `examples/ros2-docker` with the `uav_ros2_labs` package (the `telemetry_logger` node); a flight bag recorded during the lab
> - **Steps:** 1 — environment, 2 — graph and QoS by hand, 3–4 — SITL (telemetry logger, bag record and replay), 5 — tf2
> - **Expected result:** `topic info -v` output for both QoS cases; the logger CSV from SITL and from the bag; `tf2_echo base_link camera_link` output; an explanation of the pitch sign in FLU
> - **Pass criteria:** in the reliability test, no connection only with a BEST_EFFORT publisher and a RELIABLE subscriber; the track (x, y, z) in the bag CSV matches the SITL CSV; `tf2_echo` gives x = 0.1, z = −0.05, pitch 0.5; in full in the self-check at the end
> - **Typical errors:** your node receives nothing while the topic is listed — RELIABLE subscription to a BEST_EFFORT publisher or wrong version suffix (`_v1`, `_v4`, …); tf2 “extrapolation into the future” on bag replay — use `ros2 bag play --clock` and `use_sim_time:=true`
> - **Safety:** no hardware, so no physical risk

### Step 1. Environment
```bash
cd examples/ros2-docker
docker compose build ros
docker compose run --rm ros bash
ros2 doctor --report | head -20
```
**Where to type this.** In a terminal on your computer, with Docker and its Compose plugin installed (`docker compose version` prints a version if they are). `examples/ros2-docker` is a folder of the course repository: get it with `git clone https://github.com/irreligious86/UAV-Education.git` and start from the `UAV-Education` folder. `docker compose build ros` builds the image with ROS 2 and the course package; the first build downloads a lot and takes about 10 minutes, and later ones reuse the cache. `docker compose run --rm ros bash` starts a container from that image and opens a shell inside it: the prompt changes, and the `ros2 ...` commands of this lesson are typed there, not in the host terminal. The last line is already typed inside the container: `ros2 doctor --report` prints a long report on the environment, and `| head -20` keeps its first 20 lines; at this step it is enough that the command runs and prints a report, which shows that ROS 2 is installed in the container. `exit` leaves the container, and `--rm` deletes it then; the `ws/src/uav_ros2_labs` and `bags` folders are shared with the host, so the files in them stay.

The image is built and checked in CI on ROS 2 Jazzy (Ubuntu 24.04 inside the container, so the host can also be on 22.04). The build with `ROS_DISTRO=humble` currently fails: the humble branch of micro-ROS-Agent does not compile against Fast-CDR 2.x. If Docker is not available, install ROS 2 Jazzy on Ubuntu 24.04 (or Humble on 22.04) following the official instructions and build `ws/` with `colcon build`. Supported in December 2026: Humble (until May 2027), Jazzy (until May 2029) and Lyrical (Ubuntu 26.04, until May 2031).

### Step 2. The graph by hand
In two terminals run `ros2 run demo_nodes_py talker` and `listener`; look at `ros2 node list`, `ros2 topic info -v /chatter`, `ros2 topic hz`. Then use a topic of your own: publish with BEST_EFFORT, `ros2 topic pub --qos-reliability best_effort /qos_test std_msgs/msg/String "{data: hi}"`, and in another terminal subscribe with RELIABLE, `ros2 topic echo --qos-reliability reliable /qos_test std_msgs/msg/String`. No messages arrive, and a warning says "offering incompatible QoS". Repeat the echo with `best_effort`: the messages appear. For both cases save the output of `ros2 topic info -v /qos_test` (it lists the profiles of both sides, not whether they are connected) and of the echo.

**How to get two terminals in one container.** The image from step 1 is built on the `ros-base` set of ROS 2, and the `demo_nodes_py` package is not in that set. Install it in the container's shell: `apt-get update && apt-get install -y ros-jazzy-demo-nodes-py`. Then start `ros2 run demo_nodes_py talker` there: it prints a line every second and occupies this terminal until Ctrl+C. For the second terminal, open one more terminal on your computer, run `docker ps`, find the container's name in the `NAMES` column and enter the same container with `docker exec -it <name> bash`; this shell also knows the `ros2` command. Start `ros2 run demo_nodes_py listener` in it: it repeats the talker's lines, which shows that the two programs are connected. Open a third terminal the same way for `ros2 node list` and the other commands that only look. When you leave the first shell with `exit`, the container is deleted together with the package, so next time install it again.

### Step 3. Telemetry logger
You need QGroundControl on the same computer (without it PX4 refuses to arm) and three terminals in `examples/ros2-docker`.

1. `docker compose --profile px4 up` starts PX4 SITL and the agent; the first build takes 30+ minutes and about 20 GB. (For ArduPilot SITL with DDS the profile is `ardupilot` and the logger parameter is `source:=ardupilot`.)
2. `docker compose run --rm ros bash`, then `ros2 run uav_ros2_labs telemetry_logger --ros-args -p source:=px4 -p out:=/bags/sitl.csv`: the logger writes the position to a CSV file, which appears on your computer in `bags/`.
3. A second `docker compose run --rm ros bash`, for the bag in step 4.

Take off from QGroundControl. Read the code: the subscription QoS, the write timer that is independent of the message rate, the NED→ENU conversion for PX4 (and its absence for AP_DDS, which is already in ENU). After step 4 come back to the QoS: in `ws/src/uav_ros2_labs/uav_ros2_labs/telemetry_logger.py` change `ReliabilityPolicy.BEST_EFFORT` to `ReliabilityPolicy.RELIABLE` and rebuild in the container, `cd /ws && colcon build --packages-select uav_ros2_labs && source install/setup.bash`; without the rebuild the old code runs. With SITL running again, run the logger for 30 s with `-p out:=/bags/reliable.csv` and press Ctrl+C (rows reach the disk in blocks, so look at the file only then): it holds only the header. Then change the line back and rebuild.

### Step 4. Bag: record and replay
A bag is a file with recorded topics. While the logger runs and the vehicle flies, record in terminal 3 (check the exact name with `ros2 topic list`): `ros2 bag record -o /bags/flight1 /fmu/out/vehicle_local_position`. After 60 s press Ctrl+C in terminals 2 and 3, land, and stop SITL in terminal 1. Start the logger again with `-p out:=/bags/bag.csv`, run `ros2 bag play /bags/flight1` in terminal 3, and stop the logger when the playback ends. For the recorded 60 s the track (x, y, z) should be the same; the time column differs, and rows can differ by up to 0.1 s of motion. That is "debugging without the vehicle".

### Step 5. tf2
Publish the static camera transform (`ros2 run tf2_ros static_transform_publisher --x 0.1 --z -0.05 --pitch 0.5 --frame-id base_link --child-frame-id camera_link`; angles are in radians, 0.5 is about 28.6°) and query it with `ros2 run tf2_ros tf2_echo base_link camera_link`. Explain why a positive pitch means "the camera looks down" in FLU.

Self-check: the lab is done when the `topic info -v` and echo outputs are saved for both cases and show that the connection is missing exactly with a BEST_EFFORT publisher and a RELIABLE subscriber, the logger CSV is produced in SITL and holds only the header with a RELIABLE subscription, the track in the CSV from the bag matches the CSV from SITL, `tf2_echo base_link camera_link` returns the offsets you set (x = 0.1, z = −0.05) and pitch 0.5, and your explanation of the pitch sign matches the reference below.

**Reference for the self-check.** In FLU the x axis points forward, y to the left, z up; a positive rotation about y by the right-hand rule tilts the x axis toward −z, that is, down, so a positive pitch means "the camera looks down". Typical wrong results: (1) your node receives nothing although the topic is in the list: a RELIABLE subscription to a BEST_EFFORT publisher, or the version suffix (`_v1`, `_v4`, …) is missing / wrong; (2) during bag replay tf2 reports "extrapolation into the future": the nodes run on system time; use `ros2 bag play --clock` and `use_sim_time:=true`.

## diagnostics
- **Symptom:** your node receives nothing from `/fmu/out/...`, although `ros2 topic echo` prints messages (it picks a matching QoS by itself)
  - Possible cause: QoS, a RELIABLE subscription to a BEST_EFFORT publisher; or the version suffix (`_v1`, `_v4`, …) is missing / wrong.
  - What to do: subscribe with `qos_profile_sensor_data`; check the exact topic name.
- **Symptom:** a laptop on the same network "interferes" with the vehicle's topics
  - Possible cause: a shared ROS_DOMAIN_ID and open discovery.
  - What to do: your own domain, localhost-only on board, an explicit bridge to the outside.
- **Symptom:** tf2 "extrapolation into the future" during bag replay
  - Possible cause: the nodes run on system time, the bag on recording time.
  - What to do: `ros2 bag play --clock` and `use_sim_time:=true` on every node.
- **Symptom:** the vehicle flies "sideways" after a coordinate conversion
  - Possible cause: ENU/NED or FLU/FRD mixed up, or the quaternion component order.
  - What to do: conversion tests (`frames.py`), a check on a stationary vehicle with a known heading.

## references
- ROS 2 Jazzy — Concepts (nodes, topics, services, actions) | https://docs.ros.org/en/jazzy/Concepts.html | primary | A
- ROS 2 — About Quality of Service settings (compatibility table) | https://docs.ros.org/en/jazzy/Concepts/Intermediate/About-Quality-of-Service-Settings.html | primary | A
- REP-103 — Standard units and coordinate conventions | https://www.ros.org/reps/rep-0103.html | primary | A
- REP-105 — Coordinate frames for mobile platforms | https://www.ros.org/reps/rep-0105.html | primary | A
- PX4 — ROS 2 user guide (QoS for /fmu/out topics) | https://docs.px4.io/v1.18/en/ros2/user_guide.html | primary | A

## checklist
- I can tell a topic, a service, an action and a parameter apart and pick the right one
- I can explain QoS compatibility and why a subscription to PX4 needs BEST_EFFORT
- I know REP-103/105 and where the bridge converts frames and where it does not
- I use tf2 for sensor mounts
- I manage time (sim time) and record/replay bags
- I isolate the vehicle's ROS 2 from other participants on the network

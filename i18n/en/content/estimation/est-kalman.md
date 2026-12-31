---
id: est-kalman
title: "The Kalman filter made simple, and the EKF"
level: L3
readingTime: 40 min
firmware: ArduPilot 4.7 (checked against 4.7.3) · PX4 1.18 (checked against v1.18.0)
status: published
added: 2026-11-08
tags:
  - Kalman filter
  - EKF
  - innovations
  - covariance
related:
  - est-attitude
  - ap-ekf
  - data-python
next:
  - est-gnss
---

## summary
EKF3 in ArduPilot and EKF2 in PX4 are the same technique repeated for 24 states. Here you take it apart on one number, the altitude, and then on two: altitude and vertical speed. After the lesson you can explain why the filter trusts a sensor more at one moment and less at another, and what its two tuning knobs change. In an ArduPilot log you can read how far the filter's expectation was from the measurement. In the lab you write an altitude filter in ~30 lines, spoil its barometer and watch how it copes. No hardware is needed: only Python and, for the last step, an ArduPilot log.

{{lesson:ap-ahrs-choice|How this filter lives inside ArduPilot: a lane per IMU, innovation gates, source sets and the DCM backup, with real SITL logs.}}

## theory
### The problem
The barometer gives you the altitude, but its reading is noisy, and prop wash or a door makes it jump. The accelerometer notices every maneuver at once, but it has a small constant error, a bias, and an altitude computed from the accelerometer alone drifts away. Neither sensor is good enough alone.

In the filter's language, you have a motion model (how the state evolves on its own) and measurements (noisy, sometimes infrequent). You want a state estimate better than either one alone, plus an honest estimate of its uncertainty. The Kalman filter is the recipe for mixing the two.

### One Kalman step (scalar)
At every step the filter does two things: first it guesses, then it corrects the guess from the measurement. The less sure it is of the guess, the more it trusts the measurement. Below is the same thing in symbols; the numbers follow right after, in the worked example.

The state is x (for example, altitude), and its uncertainty is P (the variance of the estimate).
1. **Prediction**: x⁻ = f(x) (from the model: x + v·Δt), P⁻ = P + Q, where Q is the process noise ("how wrong the model can be over one step").
2. **Innovation**: y = z − h(x⁻), the measurement minus what you expected. S = P⁻ + R is its variance (R is the measurement noise).
3. **Gain**: K = P⁻ / S ∈ (0, 1). If the measurement is precise (small R), K → 1 and you trust the measurement; if the model is precise (small P⁻), K → 0 and you ignore the measurement.
4. **Correction**: x = x⁻ + K·y, P = (1 − K)·P⁻.

Everything else is the same scheme with vectors and matrices: P is the covariance matrix, H describes how the state becomes a measurement, K = P Hᵀ (H P Hᵀ + R)⁻¹. **Extended** (EKF) means the model is nonlinear (rotations through a quaternion), and it is linearized around the current point (Jacobians).

### Worked example: two steps by hand
The altitude is unknown: x = 0 m, P = 4 m² (σ = 2 m, "roughly, give or take two meters"). The barometer noise is R = 1 m².
1. A measurement z = 10 m arrives. Prediction without motion: x⁻ = 0, P⁻ = 4 (Q = 0). S = 4 + 1 = 5, K = 4/5 = 0.8. Innovation y = 10. x = 0 + 0.8·10 = **8 m**, P = 0.2·4 = **0.8 m²**. The measurement is four times more precise than our guess, and it got 80% of the weight.
2. A step passes, and the model allows a drift of Q = 0.1: P⁻ = 0.9. A measurement z = 9 m arrives: S = 1.9, K = 0.47, y = 1, x = 8 + 0.47 = **8.47 m**, P = 0.53·0.9 = **0.47 m²**.

The point: K dropped from 0.8 to 0.47 by itself, because the estimate became more precise. After a dozen measurements K will be ~0.1–0.3 and will stop falling: Q "pumps up" the uncertainty every step and R keeps it from reaching zero, so an equilibrium sets in. You can see this in the chart below.

### Where the scalar model stops working
The scalar filter is optimal only when one number describes the state, the model predicts that number by itself (or gets what drives it as a known input), the model and the sensor are linear, and the sensor measures the state directly with white Gaussian noise of known variance. Each of these breaks in a vehicle:
- **The state changes through a quantity you do not measure.** Altitude changes through vertical speed, and the baro sees only altitude. Unless the speed comes in as a known input (as in the worked example above, x + v·Δt), a scalar filter can only declare the change as process noise Q: a small Q makes it lag every climb, a large Q makes it repeat the baro noise. The fix is to put the speed into the state.
- **Errors are correlated.** After a prediction, an altitude error and a speed error are linked (too high a speed now means too high an altitude later). A single variance P cannot store that link; a covariance matrix can, and that link is what lets a measurement of one quantity correct the other.
- **The sensor has a bias or a nonlinear relation to the state.** A bias that is not a state either goes unnoticed (one sensor and nothing else: the estimate simply inherits it) or, when another source disagrees, shows up as innovations of one sign (the filter "argues" with the sensor forever); a nonlinear f or h (attitude, a GPS position from a rotating body) needs linearization, which is the EKF.
- **Noise is not white.** Vibration and prop wash are correlated in time; the filter treats them as independent samples and becomes overconfident. This is handled by a larger R, by notch filtering before the filter, or by modeling the disturbance as a state.

### Two states: height and vertical speed
{{lesson:math-linalg-rot|Matrix times vector, the order in a product of matrices and the transpose are shown there on rotations; here the same operations work on a 2×2 covariance, which holds two variances on the diagonal and, off it, how strongly the two errors are linked.}}

State x = [h, v]ᵀ, covariance P is a 2×2 matrix: the variances of h and v on the diagonal, their covariance off it. Model "constant speed plus an unknown acceleration a with variance σa²", time step Δt:
- **Transition matrix** F = [[1, Δt], [0, 1]]: h⁻ = h + v·Δt, v⁻ = v. If the accelerometer is used as an input u, add B·u with B = [Δt²/2, Δt]ᵀ (practice step 1 uses this B, with a simpler diagonal Q and a bias as a third state).
- **Process noise** Q = G·Gᵀ·σa² with G = [Δt²/2, Δt]ᵀ, that is Q = σa²·[[Δt⁴/4, Δt³/2], [Δt³/2, Δt²]]: an unknown constant acceleration during one step moves h by a·Δt²/2 and v by a·Δt, so the noise enters both states, correlated (the discrete white-noise acceleration model, also called piecewise white noise; the continuous-time model gives a different Q).
- **Measurement matrix** H = [1, 0]: the baro measures h and nothing else.
- **Predict:** x⁻ = F·x, P⁻ = F·P·Fᵀ + Q. **Update:** y = z − H·x⁻, S = H·P⁻·Hᵀ + R, K = P⁻·Hᵀ / S (now a 2-vector), x = x⁻ + K·y, P = (I − K·H)·P⁻.

One step by hand, Δt = 1 s, Q = 0, R = 1 m²: x = [0, 0], P = diag(1, 1). Prediction: P⁻ = F·P·Fᵀ = [[2, 1], [1, 1]]; the off-diagonal 1 appeared by itself, because an unknown speed has already moved the altitude. A baro reading z = 2 m arrives: S = 2 + 1 = 3, K = [2/3, 1/3], y = 2, x = [**1.33 m**, **0.67 m/s**], P = [[0.67, 0.33], [0.33, 0.67]]. The speed was never measured, yet its estimate moved and its variance fell from 1 to 0.67: the baro corrected it through the covariance. This is observability at work (speed is observable from a series of altitude readings), and in EKF3 the same mechanism lets GPS position correct velocity (EKF3 also fuses GPS velocity directly) and the baro correct the Z accelerometer bias.

The same filter on a synthetic 10 Hz baro (σ = 0.3 m) during a climb at 2 m/s, a hover and a descent, σa = 1 m/s², with no accelerometer at all:
```python
import numpy as np
def kf2(baro, dt, sigma_a=1.0, r_baro=0.3**2):
    """Two-state filter, state [h, v]; constant-velocity model, baro measures h only."""
    F = np.array([[1.0, dt], [0.0, 1.0]]); H = np.array([1.0, 0.0])
    G = np.array([0.5 * dt * dt, dt]); Q = np.outer(G, G) * sigma_a ** 2
    x = np.array([baro[0], 0.0]); P = np.diag([1.0, 4.0]); out = []
    for z in baro:
        x = F @ x; P = F @ P @ F.T + Q                                  # predict
        S = H @ P @ H + r_baro; K = P @ H / S                           # gain is a 2-vector
        x = x + K * (z - H @ x); P = (np.eye(2) - np.outer(K, H)) @ P   # update
        out.append(x.copy())
    return np.array(out), K

dt, n = 0.1, 600; t = np.arange(n) * dt
v_true = np.where(t < 10, 2.0, np.where(t < 40, 0.0, -1.0)); h_true = np.cumsum(v_true) * dt
baro = h_true + np.random.default_rng(0).normal(0, 0.3, n)
est, K = kf2(baro, dt); w = (t >= 3) & (t < 10)
print("steady gain K:", K.round(3))
print("climb 3-10 s: v estimate mean", est[w, 1].mean().round(2), "m/s, rms v error", np.sqrt(np.mean((est[w, 1] - 2) ** 2)).round(2))
print("rms h error:", np.sqrt(np.mean((est[:, 0] - h_true) ** 2)).round(3), "m (baro noise 0.3 m)")
print("after the stop at 10 s, v estimate falls below 1 m/s after", round(t[(t >= 10) & (est[:, 1] < 1.0)][0] - 10, 1), "s")
```
Output (NumPy, `seed=0`):
- `steady gain K: [0.227 0.293]`
- `climb 3-10 s: v estimate mean 2.01 m/s, rms v error 0.15`
- `rms h error: 0.134 m (baro noise 0.3 m)`
- `after the stop at 10 s, v estimate falls below 1 m/s after 0.6 s`
The gain settles at a constant pair that depends only on σa, R and Δt, not on the data: 0.23 of each altitude innovation goes into h, and v changes by 0.29 m/s per meter of innovation. The speed comes out of a sensor that does not measure speed, and the altitude error is less than half the baro noise. The 0.6 s lag after the stop (0.6–0.8 s with other seeds; the altitude error briefly reaches about 0.4 m) is the price of σa = 1: the model does not know about the stop and learns it only from the following baro readings. With an accelerometer as an input (practice step 1) this lag almost disappears.

### Q and R: what they mean and how to tune them
- **R** is the rated measurement noise: the barometer variance at rest, the σ² of the GPS position (it grows with HDOP). You can **measure** it: log on the ground, take the signal variance.
- **Q** is how far reality can depart from the model in one step: unmodeled accelerations, bias drift. You **cannot measure it directly**; it is a tuning knob.
- Q too small → the filter is "overconfident": K is small. This does harm when the model really is wrong by more than Q promises (an acceleration missing from the model input, a bias jump, vibration): the estimate lags reality, the innovations are systematically of one sign and NIS is above 1, and if the gates are narrow, measurements start being rejected and the filter diverges. As long as the model is accurate, an underestimated Q gives no sign of itself; the estimate is even a little smoother. That is why Q is checked during a maneuver or a disturbance, not on a quiet segment.
- Q too large → the filter is "nervous": K is close to 1, the estimate repeats the measurement noise, and the model adds nothing.
- The honesty check: the normalized innovation y/√S should be ~N(0, 1), so its square averages ≈ 1 (the NIS test). A mean of 5 means the filter underestimates its uncertainty (Q or R too small); 0.1 means it overestimates it.

### Observability: what the filter can learn at all
You can estimate only what affects the measurements. The Z accelerometer bias is visible because the baro "catches" the altitude drift. Heading without a compass is unobservable in hover: GPS velocity is zero, and you can turn 180° with the same measurements. That is why ArduPilot runs a separate heading estimator from GPS velocity during motion (GSF), and with `COMPASS_USE = 0` the EKF waits until the vehicle accelerates. The practical rule: if a state is unobservable, its P grows, and you see it in the log before you see it in flight.

### Delays: the filter lives in the past
GPS arrives with a delay of 100–200 ms, and so do optical flow and external navigation. EKF3 and EKF2 therefore run the filter on a "delayed time horizon": a measurement is fused with the state at the moment it was taken, and for the control loops the current state is predicted forward from the IMU (the output predictor). A wrong delay (`GPS1_DELAY_MS`, `EK3_FLOW_DELAY`) is the classic reason why innovations grow during maneuvers and drop in hover.

### Why this beats a complementary filter
A complementary filter is a Kalman filter with a fixed K. A real Kalman filter adjusts K by itself: when GPS gives poor data (a large R from HDOP), trust drops; when there have been no measurements for a while, P grows and the first measurement is taken with a large weight. And it estimates **sensor biases** as states, the job that Ki does blindly in a complementary filter.

### Innovations and gates
An innovation y with variance S gives the normalized quantity y²/S. In ArduPilot, `XKF4.SV/SP/SH/SM` (velocity, position, height, compass) are the square root of the test ratio, that is, the ratio "innovation / largest allowed innovation" itself, where the allowance is set by the gates (`EK3_VEL_I_GATE`, `EK3_HGT_I_GATE`, `EK3_MAG_I_GATE`, as a percentage of σ): < 1 means the measurement is accepted, > 1 means it is **rejected**. A healthy flight shows values < 0.5. This protects against GPS and compass outliers: one bad sample will not break the estimate. But if measurements stay outside the gates, the filter "drifts off" on the model until it resets (a lane switch, a reset, an EKF failsafe).

The innovations themselves are logged in `XKF3`, and the states and bias in `XKF1/XKF2`.

### What is in the EKF3 state vector
24 states: quaternion (4), NED velocity (3), NED position (3), gyro bias (3), accelerometer bias (3), earth magnetic field NED (3), body magnetic field (3), NE wind (2). Measurements:
- GPS position/velocity
- baro
- compass
- airspeed
- rangefinder
- optical flow
- external navigation
- beacons
- wheel encoders
There are several **cores (lanes)**, one per IMU; the active one is chosen by the smallest error (`XKF4.PI`, `NKF`→`XKF`).

{{diagram:estimation-sources|EKF3 inputs and outputs: what the filter takes from the sensors and what it gives to the control loops.}}

### Parameters worth touching
`EK3_GPS_CHECK`, `EK3_*_M_NSE` (R per source), `EK3_*_I_GATE`, `EK3_ACC_P_NSE/GYRO_P_NSE` (Q), `EK3_SRCn_*` (sources). Touch everything else only after reading the code and the logs, not before.

{{diagram:chart-kalman-1d|A Kalman filter on a constant value: the first measurements move the estimate at once (K close to 1), then the gain falls, the estimate settles and the ±√P band narrows. Q = 0: the model is sure the value does not change.}}

{{widget:kalman-1d}}

### Place in the system

- **Receives:** IMU readings for the prediction step (`est-sensors`); GPS measurements with an accuracy estimate and delay (`est-gnss`); baro, rangefinder and flow (`est-alt-sources`); the language of variances and covariances (`math-prob-est`).
- **Provides:** the estimate of attitude, velocity, position and sensor biases to the control loops; the `XKF4` normalized innovations to filter health diagnostics (`ap-ekf`) and the EKF failsafe (`ap-safety-fs`).
- **If you get this wrong:** a wrong measurement delay (`GPS1_DELAY_MS`, `EK3_FLOW_DELAY`) → innovations grow during maneuvers and drop in hover, and measurements fall outside the gates (`ap-ekf`). Measurements staying outside the gates because of compass or GPS interference → the filter drifts off on the model until a reset or an EKF failsafe: a landing where nobody expected it (`nav-resilience`, `ap-safety-fs`).

## practice
> **Lab card**
> - **Goal:** build a 1D altitude Kalman filter with bias estimation, show the effect of Q, R and gating on a synthetic signal and compare its innovations with EKF3 from an ArduPilot log
> - **Equipment and software:** Python 3 with numpy (the `make` and `report` functions from the text), an ArduPilot log with `XKF4`, `XKF3`, `XKF2`
> - **Input data:** none; `make` builds the synthetic signal (bias 0.2 m/s², baro noise 0.3 m, `seed=0`); for step 3, your own ArduPilot log
> - **Steps:** 1 is calculation (the [h, v, b] filter on synthetic data); 1b is twelve runs of the Q and R knobs; 2 is a barometer outlier with and without gating; 3 is recorded data (comparison with the log)
> - **Expected result:** the `report` numbers (bias, h RMS error, NIS); the step 1b table from your own run; an outlier plot with and without gating; `XKF4.SH`, `XKF3.IPD`, `XKF2.AZ` compared with your filter's innovation and bias
> - **Pass criteria:** bias around 0.2, altitude RMS error clearly below 0.3 m, mean NIS around 1; the step 1b table matches the one given; outlier plotted with and without gating; in full in the self-check at the end
> - **Typical errors:** NIS far from 1 on the baseline run means variance and σ were mixed up (R = 0.3², not 0.3); a bias that does not converge to 0.2 means the bias sign in the model differs from the generator's; if your filter diverges, the gate is rejecting everything after a systematic error
> - **Safety:** no hardware, so no physical risk

### Step 1. A 1D altitude filter
State: [h, v, b], that is, altitude, vertical velocity and accelerometer bias. Model: h += v·dt, v += (a − b)·dt. Measurement: baro h_b with R = 0.3² m².

```python
import numpy as np
def kf_alt(acc_z, baro, dt, q_acc=0.5, r_baro=0.3**2, q_bias=1e-4):
    """1D altitude filter: state [h, v, accel_bias]; predict with accel, correct with baro."""
    x = np.array([baro[0], 0.0, 0.0]); P = np.diag([1.0, 1.0, 0.1]); h = np.array([1.0, 0, 0])
    F = np.array([[1, dt, -0.5*dt*dt], [0, 1, -dt], [0, 0, 1]]); B = np.array([0.5*dt*dt, dt, 0])
    Q = np.diag([0, (q_acc*dt)**2, q_bias*dt]); out = []; innov = []
    for a, z in zip(acc_z, baro):
        x = F @ x + B * a; P = F @ P @ F.T + Q                        # predict
        y = z - h @ x; S = h @ P @ h + r_baro                         # innovation and its variance
        if y * y / S < 9:                                             # 3-sigma gate
            K = P @ h / S; x = x + K * y; P = (np.eye(3) - np.outer(K, h)) @ P
        out.append(x.copy()); innov.append(y / np.sqrt(S))
    return np.array(out), np.array(innov)
```
Generate the truth (climb at 2 m/s, hover, descend), an accel with a 0.2 m/s² bias and noise, and a baro with 0.3 m noise. Check: the h estimate is smoothed, v is close to the truth, b converges to 0.2. The `make` generator can do one more thing you will need in step 1b: from second 20 it adds a `bias_step` jump to the accelerometer readings that the filter model knows nothing about. `report` runs the filter and prints the numbers for the whole flight and separately for the 20–30 s window.

```python
def make(bias_step=0.0, seed=0, dt=0.01, n=6000):
    """Truth and sensors, 100 Hz, 60 s: climb 2 m/s, hover, descend. Accel bias 0.2 m/s^2 (+ bias_step from t = 20 s)."""
    t = np.arange(n) * dt
    v_true = np.where(t < 10, 2.0, np.where(t < 40, 0.0, -1.0))
    h_true = np.cumsum(v_true) * dt
    a_true = np.gradient(v_true, dt)
    rng = np.random.default_rng(seed)
    acc = a_true + 0.2 + rng.normal(0, 0.3, n) + bias_step * (t >= 20)
    baro = h_true + rng.normal(0, 0.3, n)
    return t, h_true, acc, baro

def report(bias_step=0.0, **kw):
    """Run the filter; print whole-flight numbers, then the numbers of the 20..30 s window."""
    t, h_true, acc, baro = make(bias_step)
    est, nu = kf_alt(acc, baro, 0.01, **kw)
    err = est[:, 0] - h_true; w = (t >= 20) & (t < 30)
    print("bias:", est[-1, 2].round(3), "RMS h error:", np.sqrt(np.mean(err ** 2)).round(3),
          "NIS mean:", np.mean(nu ** 2).round(2),
          "| 20-30 s: mean error:", err[w].mean().round(3), "max |error|:", np.abs(err[w]).max().round(2),
          "NIS mean:", np.mean(nu[w] ** 2).round(2), "rejected:", int(np.sum(nu[w] ** 2 >= 9)))

report()
```
Expected: a bias of about 0.2 by the end of the flight, an altitude error well below the 0.3 m baro noise, a mean NIS of about 1. With `seed=0` it prints `bias: 0.202 RMS h error: 0.044 NIS mean: 1.0 | 20-30 s: mean error: 0.014 max |error|: 0.1 NIS mean: 0.95 rejected: 1`.

**How to run it and how to read it.** Save both blocks one after the other into one file, `kalman_lab.py`, install numpy once (`python3 -m pip install numpy`, in a virtual environment if pip answers `externally-managed-environment`, as in `tools-overview`) and run `python3 kalman_lab.py`. The `report()` call at the end prints one line: the bias estimate at the end of the flight, the RMS altitude error and the mean NIS for the whole flight, then, after `|`, the same for the 20–30 s window plus `rejected`, the number of baro readings in that window that the 3σ gate threw out. NIS is the squared normalized innovation: a mean near 1 means the filter's own uncertainty matches the real errors.

### Step 1b. The Q and R knobs
Four settings:
- the baseline `report()`
- `report(q_acc=5)` (×10)
- `report(q_acc=0.05)` (×0.1)
- `report(r_baro=0.9)` (×10)
Run each on three signals: quiet (`bias_step` not set), with an accelerometer error jump `bias_step=0.5`, and with a jump `bias_step=1.0`, for example `report(0.5, q_acc=0.05)`. The jump is a model error, exactly what Q is supposed to cover: from second 20 the accelerometer reads 0.5 or 1 m/s² high (this is what vibration after a change in motor regime or sensor warm-up does), while the filter expects only slow drift from the bias (`q_bias`).

On the quiet signal the model is almost exact: the accelerometer measures the maneuvers itself, so little depends on `q_acc` there, and the time for the v estimate to reach 1.8 m/s is the same (0.21 s) for any `q_acc`; this metric does not distinguish the Q knob. Three numbers in the 20–30 s window, right after the jump, do: the mean h error (the systematic lag of the estimate, in meters), the maximum |error| and the mean NIS. For an honest filter the mean NIS over the window's 1000 samples lies within 1 ± 0.09 (95%), and over the whole flight (6000 samples) within 1 ± 0.04. The last column is how many of the window's measurements the 3σ gate rejected.

| signal | setting | RMS h error, whole flight | NIS, whole flight | mean h error, 20–30 s | max abs h error, 20–30 s | NIS, 20–30 s | rejected |
|---|---|---|---|---|---|---|---|
| quiet | baseline | 0.044 m | 1.00 | 0.014 m | 0.10 m | 0.95 | 1 |
| quiet | `q_acc` ×10 | 0.068 m | 0.99 | 0.018 m | 0.21 m | 0.94 | 1 |
| quiet | `q_acc` ×0.1 | 0.039 m | 1.01 | 0.016 m | 0.08 m | 0.96 | 2 |
| quiet | `r_baro` ×10 | 0.045 m | 0.10 | 0.005 m | 0.07 m | 0.10 | 0 |
| jump 0.5 | baseline | 0.079 m | 1.05 | 0.145 m | 0.30 m | 1.19 | 9 |
| jump 0.5 | `q_acc` ×10 | 0.070 m | 0.99 | 0.043 m | 0.19 m | 0.95 | 3 |
| jump 0.5 | `q_acc` ×0.1 | 0.120 m | 1.15 | 0.193 m | 0.56 m | 1.83 | 34 |
| jump 0.5 | `r_baro` ×10 | 0.183 m | 0.14 | 0.385 m | 0.61 m | 0.28 | 0 |
| jump 1.0 | baseline | 0.148 m | 1.22 | 0.300 m | 0.65 m | 2.19 | 46 |
| jump 1.0 | `q_acc` ×10 | 0.075 m | 1.00 | 0.066 m | 0.21 m | 0.97 | 3 |
| jump 1.0 | `q_acc` ×0.1 | 223 m | 630 | 11.2 m | 35.2 m | 652 | 792 |
| jump 1.0 | `r_baro` ×10 | 0.355 m | 0.24 | 0.765 m | 1.21 m | 0.86 | 0 |

The numbers are the output of `report` with `seed=0`; with the same seed yours should match to the last digit. State in one line what each knob does (this is exactly what `EK3_ACC_P_NSE` and `EK3_ALT_M_NSE` do), and separately: which number in the table shows that Q is too small, and why the quiet signal does not show it.

**How to run the twelve variants.** Replace the last line `report()` of `kalman_lab.py` with the calls you need, one per line (for example `report(0.5, q_acc=0.05)`), or run `python3 -i kalman_lab.py` and type them one at a time at the `>>>` prompt. Each call prints one line in the format of step 1, and each line gives one row of the table.

### Step 2. A barometer outlier
On the quiet signal (`t, h_true, acc, baro = make()`), insert a +5 m jump into `baro` for 1 s (prop wash, a door): without the gate the estimate jumps; with the gate the measurement is rejected, the normalized innovation is > 3, and the estimate follows the accelerometer. Make the jump long (10 s): the filter eventually "gives in," as it should (gates do not protect against a systematic error).

{{lesson:data-python|For the plot with and without the gate you need matplotlib; it is installed there together with the rest of the Python stack for data.}}

### Step 3. Connecting to the log
Take an ArduPilot log: `XKF4.SH` (the normalized height innovation) and `XKF3.IPD` (the down position innovation) during takeoff and landing; `XKF2.AZ` is the accel Z bias estimate. Compare with what your filter did.

{{lesson:ap-sitl|No log of your own yet? A simulator flight writes the same kind of log into the working folder, and the same tools read it: MAVExplorer, Mission Planner, pymavlink.}}

Self-check: the lab is done when the filter on the synthetic signal gives the expected result (a bias of about 0.2, an RMS altitude error well below 0.3 m, a mean NIS of about 1) and the outlier is plotted with and without the gate. In addition, the step 1b table for the twelve runs comes from your own run and matches the one above (RMS h error, mean and maximum error in the 20–30 s window, mean NIS, number of rejected measurements), and `XKF4.SH`, `XKF3.IPD` and `XKF2.AZ` from your own log are compared with the normalized innovation and bias of your filter.

**Reference for the self-check.** The knobs in one line:
- Q (`q_acc`, `EK3_ACC_P_NSE` in the firmware) is how much you distrust the model.
- R (`r_baro`, `EK3_ALT_M_NSE` in the firmware) is how much you distrust the measurement.

How to see it in the table:
- `q_acc` ×10 makes the estimate follow the baro noise more: on the quiet signal the RMS h error grows from 0.044 to 0.068 m, but the accelerometer error jump becomes barely noticeable (a mean error in the window of 0.04–0.07 m, NIS 0.95–0.97, within 1 ± 0.09).
- `q_acc` ×0.1 on the quiet signal gives an RMS even slightly below the baseline (0.039 m) and NIS around 1: the model is accurate, and the small Q gives no sign of itself.
- With the 0.5 m/s² jump the same small Q means lag: a mean error of 0.19 m against 0.15 m for the baseline and 0.04 m for ×10, a maximum of 0.56 m, a window NIS of 1.83, 1.7 times the 1.09 bound, and the gate rejected 34 measurements out of 1000.
- With the 1.0 m/s² jump the small-Q filter diverges: the last measurement is accepted at 22.5 s, after that the gate rejects everything, the estimate follows the accelerometer with the wrong bias, and the error is 7.9 m at second 25, 35 m at second 30 and over 600 m by the end of the flight; the bias estimate freezes at 0.41 instead of 1.2.
- The baseline survives the same jump (a maximum of 0.65 m, NIS 2.19: the filter is already dishonest, but measurements still get through), and ×10 does not notice it.
- `r_baro` ×10 tells the filter the baro is noisier than it is: the mean NIS falls far below 1 (0.10), the filter overestimates its uncertainty; with the jump it lags the most (0.39 and 0.77 m), while NIS stays below 1: an inflated R hides the model error, so NIS below 1 does not mean "all is well."

With another seed the numbers shift: for the 0.5 jump on seeds 1–4 the whole-flight RMS is 0.074–0.079 m (baseline) and 0.105–0.117 m (×0.1), the window NIS 1.23–1.30 and 1.58–1.78; the order of the settings stays the same.

The conclusion about Q: a small Q does harm exactly when the real model error is larger than the declared one; on a quiet segment you see it neither in the RMS nor in the NIS.

The barometer outlier:
- A 1 s jump with the gate: normalized innovation > 3, measurements rejected, the estimate follows the accelerometer and does not jump by 5 m.
- A 10 s jump: the estimate eventually moves to the false +5 m.

Common wrong results:
- NIS far from 1 already on the baseline run, which means variance and σ were mixed up (R = 0.3², not 0.3).
- The bias does not converge to 0.2, which means the sign of the bias in the model (v += (a − b)·dt) does not match the sign in the generator.

In the log, `XKF4.SH` < 0.5 is a healthy flight, and > 1 means the height measurement was rejected by the gate.

## diagnostics
- **Symptom:** `XKF4.SH` > 1 on takeoff
  - Possible cause: the baro is in prop wash or in the airflow; the configured R (`EK3_ALT_M_NSE`) is not enough to cover this error.
  - What to do: cover the baro with foam, `EK3_ALT_M_NSE`, `EK3_RNG_USE_HGT` with a rangefinder near a flat take-off area (not `EK3_SRC1_POSZ = 2`, see `est-alt-sources`).
- **Symptom:** position innovations grow, then "EKF variance" and a failsafe
  - Possible cause: a GPS glitch or multipath, or a lying compass, and the model drifts away.
  - What to do: `GPS.NSats/HDOP`, `XKF4.SM`; EKF sources, GPS check.
- **Symptom:** your own filter diverges (P grows without bound)
  - Possible cause: all measurements are rejected by the gate after a systematic error.
  - What to do: widen the gate temporarily, or reset to the measurement after a prolonged rejection (like an EKF reset).
- **Symptom:** a lane switch in the log
  - Possible cause: one IMU is noisier (vibration), and the core using it accumulated error.
  - What to do: mechanics, check the IMU; it is normal if rare.

## references
- ArduPilot — EKF overview and lanes | https://ardupilot.org/copter/docs/common-apm-navigation-extended-kalman-filter-overview.html | primary | A
- ArduPilot — EKF3 source (AP_NavEKF3, state vector and fusion) | https://github.com/ArduPilot/ardupilot/tree/master/libraries/AP_NavEKF3 | primary | A
- PX4 — ECL EKF tuning (innovations, gates, noise parameters) | https://docs.px4.io/v1.18/en/advanced_config/tuning_the_ecl_ekf.html | primary | A
- R. E. Kalman — A New Approach to Linear Filtering and Prediction Problems, Trans. ASME J. Basic Engineering 82(1):35–45, 1960 | https://doi.org/10.1115/1.3662552 | primary | A
- Welch, Bishop — An Introduction to the Kalman Filter (UNC TR 95-041) | https://techreports.cs.unc.edu/papers/95-041.pdf | secondary | A
- R. Labbe — Kalman and Bayesian Filters in Python (open book, notebooks) | https://github.com/rlabbe/Kalman-and-Bayesian-Filters-in-Python | secondary | A

## checklist
- I can explain prediction, innovation, gain and correction
- I understand that covariance measures uncertainty and K is the trade-off
- I can compute a Kalman step by hand and explain what Q and R do
- I can write F, Q and H for a height and speed filter and explain how the baro corrects speed through the covariance
- I check the filter's honesty with normalized innovations (NIS)
- I understand observability and the EKF's delayed time horizon
- I implemented a 1D altitude filter with a gate
- I showed the behavior with a short and a long baro outlier
- I can read XKF1–XKF4 in a log and understand what is there

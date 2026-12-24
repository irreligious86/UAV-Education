#!/usr/bin/env python3
"""bf-rates-rc lab, step 4: feedforward and the RX-rate estimator of Betaflight 4.5.3.

Usage:  python3 ff_lab.py

A port of applyActualRates() and calculateFeedforward() (fc/rc.c) with the coefficients of pid_init.c.
Simplifications: one axis (roll), rcCommand is a smooth ramp, the RC smoothing PT3 after feedforward is
not modelled. It only calculates: no flight controller is needed and nothing is written to disk.
Standard library only.
"""

KF = 0.013754 * 120 / 100                         # feedforward gain, f_roll = 120
MAX_RATE = 670.0


def actual(x, centre=70.0, maximum=MAX_RATE, expo=0.0):
    a = abs(x)
    return x * centre + max(0.0, maximum - centre) * a * (x**5 * expo + x * (1 - expo))


class Feedforward:
    def __init__(self, jitter=7, boost=15, max_rate_limit=90, averaging=1, smooth=25, transition=0,
                 interpolate=True):
        self.max_rate = MAX_RATE
        self.jit, self.boost, self.mrl, self.win = jitter, 0.1 * boost, max_rate_limit, averaging
        self.k = 1 - smooth / 100
        self.tr = transition / 100
        self.tr_inv = 1 / self.tr if transition else 0.0
        self.interpolate = interpolate
        self.prev_rc = self.prev_sp = self.prev_speed = self.prev_acc = self.prev_dabs = 0.0
        self.prev_interval = 0.0
        self.prev_dup = True                      # the stick was at rest before the first packet
        self.history = []

    def _avg(self, ff):
        self.history = (self.history + [ff])[-self.win:]
        return sum(self.history) / len(self.history)

    def step(self, rc_command, setpoint, deflection_abs, interval_us):
        interval_us = min(max(interval_us, 950), 65500)        # RX_INTERVAL_MIN/MAX_US
        rx_interval, rx_rate = interval_us * 1e-6, 1e6 / interval_us
        dabs = abs(rc_command - self.prev_rc); self.prev_rc = rc_command
        speed = setpoint - self.prev_sp; self.prev_sp = setpoint
        zero_acc, jitter_att = 1.0, 1.0
        if self.jit and dabs < self.jit:                        # rc.c:535
            j = max(1.0 - (dabs + self.prev_dabs) / (2 * self.jit), 0.0)
            jitter_att = 1.0 - j * j
        self.prev_dabs = dabs
        if not self.interpolate:                                # section 3 only: no duplicate logic at all
            speed *= rx_rate
        elif dabs:                                              # movement
            if self.prev_dup:
                rx_rate = 1.0 / (rx_interval + self.prev_interval); zero_acc = 0.0
            speed *= rx_rate; self.prev_dup = False
        else:                                                   # duplicate packet
            if not self.prev_dup:
                speed = self.prev_speed + (self.prev_acc if abs(setpoint) < 0.95 * self.max_rate else 0.0)
            else:
                speed = 0.0; self.prev_speed = 0.0
            zero_acc = 0.0; self.prev_dup = True
        self.prev_interval = rx_interval
        speed = self.prev_speed + self.k * (speed - self.prev_speed)          # k = 1 - smooth/100
        acc = (speed - self.prev_speed) * rx_rate * 0.01; self.prev_speed = speed
        acc = self.prev_acc + self.k * (acc - self.prev_acc); self.prev_acc = acc * zero_acc
        boost_part = acc * self.boost * jitter_att * zero_acc                 # boost = 0.1 * feedforward_boost
        ff = speed + boost_part
        self.jitter_att, self.speed, self.boost_part = jitter_att, speed, boost_part     # for the printout
        if self.tr and deflection_abs < self.tr: ff *= deflection_abs * self.tr_inv
        if self.win > 1: ff = self._avg(ff)                                   # feedforward_averaging
        ff *= jitter_att
        if self.mrl and ff * setpoint > 0.0:                                  # max rate limit, roll/pitch
            limit = (self.max_rate - abs(setpoint)) * self.mrl
            ff = max(-limit, min(limit, ff)) if limit > 0.0 else 0.0
        return ff


def at_rest(rx_hz, **settings):
    """A Feedforward that has already received two packets with the stick at rest."""
    f = Feedforward(**settings)
    for _ in range(2):
        f.step(0.0, 0.0, 0.0, 1e6 / rx_hz)
    return f


def ramp_to_half(rx_hz, **settings):
    """Stick ramp 1500 rcCommand/s from rest; stop at the packet nearest to x = 0.5."""
    f = at_rest(rx_hz, **settings)
    delta = 1500 / rx_hz
    for n in range(1, round(250 / delta) + 1):
        x = n * delta / 500
        ff = f.step(n * delta, actual(x), x, 1e6 / rx_hz)
    return f, ff


def section_1():
    print("== 1. Actual rates, deg/s ==")
    print(" stick  70/670/0  200/850/0.20")
    for x in (0.1, 0.25, 0.5, 0.75, 0.9, 1.0):
        print(f"  {x:.2f}{actual(x):10.1f}{actual(x, 200, 850, 0.2):14.1f}")


def section_2():
    print("\n== 2. jitter attenuator (4.5.3), stick ramp 1500 rcCommand/s, read at x = 0.5 ==")
    print(f"Kf = 0.013754 * f_roll/100 = {KF:.5f} (f_roll = 120)")
    print(" rate_Hz  delta/packet  jitter_att  speed_deg/s2  FF_raw  F_term")
    for rx in (50, 150, 250, 500, 1000):
        f, ff = ramp_to_half(rx)
        print(f"{rx:8d}{1500 / rx:14.1f}{f.jitter_att:12.3f}{f.speed:14.0f}{ff:8.0f}{ff * KF:8.1f}")
    print("jitter factor sweep at 500 Hz (delta 3.0/packet):")
    for jitter in (0, 5, 7, 10, 12, 20):
        f, ff = ramp_to_half(500, jitter=jitter)
        print(f"  feedforward_jitter_factor {jitter:2d}: jitter_att {f.jitter_att:.3f}, FF_raw {ff:5.0f}")


def section_3():
    print("\n== 3. duplicates: ELRS 500 Hz, MODEL ASSUMPTION: channels change every 4 ms (mixer not synced), jitter 0 ==")
    print("  zigzag = mean |FF_i - (FF_i-1 + FF_i+1)/2| / mean FF, packets with stick 0.30...0.36")
    for interpolate, interp_name in ((True, "4.5.3 interpolation, "), (False, "no interpolation,   ")):
        for window, avg_name in ((1, "OFF  "), (2, "2_POINT")):
            f = at_rest(500, jitter=0, averaging=window, interpolate=interpolate)
            ff = []
            for n in range(1, 100):
                rc = (n + 1) // 2 * 6.0           # 1500 rcCommand/s in 4 ms steps, every packet sent twice
                value = f.step(rc, actual(rc / 500), rc / 500, 2000)
                if 0.30 <= rc / 500 <= 0.36:
                    ff.append(value)
            zigzag = sum(abs(b - (a + c) / 2) for a, b, c in zip(ff, ff[1:], ff[2:])) / (len(ff) - 2)
            print(f"  {interp_name}averaging {avg_name}: FF_raw " + " ".join(f"{v:5.0f}" for v in ff[:6])
                  + f" | zigzag {zigzag / (sum(ff) / len(ff)):.3f}")


def section_4():
    print("\n== 4. fast flick 0 -> full stick in 40 ms, ELRS 250 Hz, Actual 70/670/0 ==")
    print("  max_rate_limit 90 vs 0, boost 15 vs 0; FF_raw in deg/s^2, debug = FEEDFORWARD[0..3], FEEDFORWARD_LIMIT[0..3]")
    print("  t_ms  setpoint  FF(lim90,b15)  FF(lim0)  FF(boost0)  boost_part  debug FEEDFORWARD       debug FF_LIMIT")
    runs = {"lim90_b15": at_rest(250), "lim0_b15": at_rest(250, max_rate_limit=0), "lim90_b0": at_rest(250, boost=0)}
    trace = {name: [] for name in runs}
    for t in range(0, 64, 4):
        x = min(t / 40, 1.0)
        sp = actual(x)
        for name, f in runs.items():
            trace[name].append(f.step(500 * x, sp, x, 4000))
        full, nolimit, noboost = (trace[name][-1] for name in runs)
        f = runs["lim90_b15"]
        debug = [round(v) for v in (sp * 10, f.speed * 0.1, (f.speed + f.boost_part) * 0.1, full * 0.1)]
        limit = [round(v) for v in (f.jitter_att * 100, MAX_RATE, sp, full)]
        print(f"{t:6d}{sp:10.0f}{full:15.0f}{nolimit:10.0f}{noboost:12.0f}{f.boost_part:12.0f}  {str(debug):<22}  {limit}")
    for name, ff in trace.items():                # ff[11] is t = 44 ms, the first packet after the stop
        print(f"  {name:<9}: peak FF_raw {max(ff):6.0f}, FF one packet after the stop = {ff[11]:5.0f}, "
              f"F_term peak {max(ff) * KF:.1f}")


def section_5():
    print("\n== 5. feedforward_smooth_factor 25: PT1 time constant tau = T * s / (1 - s) ==")
    for rx in (50, 250, 500):
        print(f"{rx:5d} Hz: tau {1000 / rx * 0.25 / 0.75:5.2f} ms")


def section_6():
    print("\n== 6. RX-rate estimator 4.5.3 (rc.c:370-452), telemetry slot every 8th packet ==")
    for rx in (50, 500):
        period = 1_000_000 // rx
        final = cutoff_hz(rx)
        rate = previous = counter = last = 0      # Hz, us, samples, us
        first = None
        for n in range(1, 10 * rx):
            if n % 8 == 0:                        # the telemetry slot: no RC packet
                continue
            now, interval = n * period, n * period - last
            last = now
            if now <= 1_000_000:                  # guard time after power-up
                continue
            accepted = abs(interval - previous) < previous - previous // 8
            previous = interval
            if not accepted:
                continue
            rate += 0.1 * (1e6 / interval - rate)
            if counter:
                counter -= 1
                continue
            counter = 3
            cutoff = cutoff_hz(rate)
            first = first or (cutoff, now)
            if abs(cutoff - final) <= 1:
                break
        print(f"{rx:5d} Hz: first cutoff {first[0]:3d} Hz at {first[1] // 1000:6d} ms, within 1 Hz of final {final} Hz "
              f"at {now // 1000:6d} ms after power-up")


def cutoff_hz(rate, auto_factor=30):
    return max(15, int(rate * 1.5 / (1 + auto_factor / 10)))


if __name__ == "__main__":
    for section in (section_1, section_2, section_3, section_4, section_5, section_6):
        section()

#!/usr/bin/env python3
"""bf-rates-rc lab, steps 1-3: Betaflight rates, RC smoothing, the jitter filter and the throttle curve.

Usage:  python3 rates_lab.py

The formulas are ports of Betaflight 4.5 (fc/rc.c, common/filter.c). It only calculates: no flight
controller is needed and nothing is written to disk. Standard library only.
"""
import math

# ---- step 1: the rate functions (fc/rc.c) and the converter ---------------------------------------


def bf_rates(x, rc_rate, srate, expo):            # applyBetaflightRates
    a = abs(x)
    if expo:
        e = expo / 100
        x = x * a**3 * e + x * (1 - e)
    r = rc_rate / 100
    if r > 2.0:
        r += 14.54 * (r - 2.0)                    # RC_RATE_INCREMENTAL
    rate = 200.0 * r * x
    if srate:
        rate *= 1.0 / min(max(1.0 - a * srate / 100, 0.01), 1.0)
    return rate

def actual_rates(x, rc_rate, srate, expo):        # applyActualRates
    a = abs(x)
    e = expo / 100
    ex = a * (x**5 * e + x * (1 - e))
    centre = rc_rate * 10.0
    stick = max(0.0, srate * 10.0 - centre)
    return x * centre + stick * ex

def quick_rates(x, rc_rate, srate, expo, rc_expo=False):   # applyQuickRates
    a = abs(x)
    rcr = rc_rate * 2
    max_dps = max(srate * 10, rcr)
    e = expo / 100
    sfc = (max_dps / rcr - 1) / (max_dps / rcr)
    if rc_expo:
        curve = x**3 * e + x * (1 - e)
        sf = 1 / min(max(1 - a * sfc, 0.01), 1)
        return max(-1998, min(1998, curve * rcr * sf))
    curve = a**3 * e + a * (1 - e)
    sf = 1 / min(max(1 - curve * sfc, 0.01), 1)
    return max(-1998, min(1998, x * rcr * sf))


STICKS = [i / 100 for i in range(101)]


def rms(fn, cfg, target):
    return math.sqrt(sum((fn(x, *cfg) - t) ** 2 for x, t in zip(STICKS, target)) / len(STICKS))


def bf_candidates(centre, maximum):
    """For every expo the rc_rate that keeps the centre and the srate that keeps the maximum, as integers."""
    for expo in range(100):                       # expo 100 has a zero centre
        r = centre / (200 * (1 - expo / 100))
        if r > 2.0:
            r = (r + 14.54 * 2.0) / 15.54         # RC_RATE_INCREMENTAL, solved for rc_rate
        rc_rate = round(r * 100)
        srate = round(100 * (1 - bf_rates(1.0, rc_rate, 0, 0) / maximum))
        if rc_rate <= 255 and 0 <= srate <= 100:  # the CLI limits
            yield rc_rate, srate, expo


def convert(rc_rate, srate, expo):
    cfg = rc_rate, srate, expo
    centre, maximum = rc_rate * 10, srate * 10
    target = [actual_rates(x, *cfg) for x in STICKS]
    print(f"\n== converter, target ACTUAL rc_rate={rc_rate} srate={srate} expo={expo} "
          f"(centre {centre}, max {maximum} deg/s) ==")
    bf = min(bf_candidates(centre, maximum), key=lambda c: rms(bf_rates, c, target))
    quick = min(((round(centre / 2), srate, e) for e in range(101)), key=lambda c: rms(quick_rates, c, target))
    for name, fn, c in (("BETAFLIGHT", bf_rates, bf), ("QUICK", quick_rates, quick)):
        print(f"{name:<10} rc_rate={c[0]:3d} srate={c[1]:3d} expo={c[2]:3d}  RMS {rms(fn, c, target):5.1f} deg/s")
    curves = (actual_rates, cfg), (bf_rates, bf), (quick_rates, quick)
    print("stick  ACTUAL  BETAFL   QUICK")
    for x in (0.10, 0.25, 0.50, 0.75, 0.90, 1.00):
        print(f" {x:.2f}" + "".join(f"{fn(x, *c):8.0f}" for fn, c in curves))
    print("centre" + "".join(f"{centre_slope(fn, c):{w}.0f}" for (fn, c), w in zip(curves, (6, 8, 8))))
    for name, fn, c in (("BF", bf_rates, bf), ("Quick", quick_rates, quick)):
        err, x = max((abs(fn(x, *c) - t), x) for x, t in zip(STICKS, target))
        print(f"max |{name}-Actual| = {err:.0f} deg/s at stick {x:.2f}")


def centre_slope(fn, cfg):
    return fn(0.001, *cfg) / 0.001


# ---- step 2: PT3 smoothing of the setpoint (pt3FilterGain, pt3FilterApply) --------------------------
LOOP_HZ = 8000
FULL = 670.0                                      # deg/s at full stick


def cutoff_hz(rx_hz, factor):
    return max(15, int(rx_hz * 1.5 / (1 + factor / 10)))


def smooth(rx_hz, cutoff, stick):
    """0.25 s of setpoint at the PID loop rate; the first packet comes after T/2. cutoff None = smoothing off."""
    k = 1.0
    if cutoff:
        dt = 1 / LOOP_HZ
        k = dt / (1 / (2 * math.pi * cutoff * 1.961459177) + dt)
    s1 = s2 = out = held = 0.0
    packets, trace = 0, []
    for i in range(LOOP_HZ // 4):
        received = (2 * i * rx_hz + LOOP_HZ) // (2 * LOOP_HZ)
        if received > packets:
            packets, held = received, stick(i / LOOP_HZ)
        s1 += k * (held - s1)
        s2 += k * (s1 - s2)
        out += k * (s2 - out)
        trace.append(out)
    return trace


def times_ms(rx_hz, cutoff):
    trace = smooth(rx_hz, cutoff, lambda t: FULL)
    return [next(i for i, v in enumerate(trace) if v >= share * FULL) / LOOP_HZ * 1000 for share in (0.5, 0.9)]


def ripple(rx_hz, cutoff):
    """The steepest setpoint slope during an even 100 ms stick move to the stop; 1 = as even as the stick."""
    trace = smooth(rx_hz, cutoff, lambda t: FULL * min(t / 0.1, 1.0))
    return max(b - a for a, b in zip(trace, trace[1:])) * LOOP_HZ / (FULL / 0.1)


# ---- step 3: the jitter filter and the throttle, 4.5 formulas ---------------------------------------
def jitter_factor(delta, jitter):
    return 1.0 if delta >= jitter else 1 - (1 - delta / jitter) ** 2


def throttle_us(stick, mid, expo):
    """One point of lookupThrottleRC (initRcProcessing); int() repeats the C integer division."""
    tmp = stick - mid
    y = 100 - mid if tmp > 0 else mid if tmp < 0 else 1
    return 1000 + 10 * mid + int(tmp * (100 - expo + expo * tmp * tmp // (y * y)) / 10)


def main():
    default = 7, 67, 0
    print("== default 4.5 profile: ACTUAL 7/67/0 ==")
    print(f"centre {centre_slope(actual_rates, default):.0f} deg/s, max {actual_rates(1.0, *default):.0f} deg/s, "
          f"50% stick {actual_rates(0.5, *default):.0f} deg/s")
    convert(20, 67, 54)
    convert(*default)

    print("\n== RC smoothing (rc_smoothing_auto_factor = 30), step 0 -> 670 deg/s, PID loop 8 kHz ==")
    print("link        rx_Hz  cutoff_Hz  t50_ms  t90_ms  | OFF: t50  ripple ON  ripple OFF")
    for link, rx in (("CRSF 50", 50), ("ELRS 150", 150), ("ELRS 250", 250), ("ELRS 500", 500), ("ELRS F1000", 1000)):
        fc = cutoff_hz(rx, 30)
        t50, t90 = times_ms(rx, fc)
        print(f"{link:<11}{rx:6d}{fc:10d}{t50:8.1f}{t90:8.1f}  |{times_ms(rx, None)[0]:9.1f}"
              f"{ripple(rx, fc):10.2f}{ripple(rx, None):11.1f}")
    print("\nauto_factor sweep at ELRS 250 Hz:")
    for factor in (0, 10, 30, 60, 90, 120):
        fc = cutoff_hz(250, factor)
        t50, t90 = times_ms(250, fc)
        print(f"factor {factor:3d}: cutoff {fc:3d} Hz, t50 {t50:5.1f} ms, t90 {t90:5.1f} ms, ripple {ripple(250, fc):.2f}")

    print("\n== feedforward_jitter_factor = 7: same slow stick move (half travel in 0.5 s) ==")
    for rx in (50, 150, 250, 500, 1000):
        delta = 500 / 0.5 / rx                    # rcCommand units per packet
        print(f"{rx:5d} Hz: rcCommand delta {delta:5.1f}/packet -> FF x {jitter_factor(delta, 7):.2f}")

    print("\n== throttle curve: rcCommand[THROTTLE] (us) vs stick % ==")
    print("stick   mid50/expo0  mid50/expo50  mid40/expo50")
    for stick in (10, 30, 40, 50, 60, 90):
        print(f"{stick:4d}%" + "".join(f"{throttle_us(stick, m, e):{w}d}"
                                       for (m, e), w in zip(((50, 0), (50, 50), (40, 50)), (13, 14, 14))))
    print("\nthrottle_limit_percent = 80:  stick 50% / 90% / 100%")
    for mode, limit in (("OFF", lambda t: t), ("SCALE", lambda t: t * 80 // 100), ("CLIP", lambda t: min(t, 80))):
        print(f"{mode:<5}: " + " / ".join(f"{limit(t)}%" for t in (50, 90, 100)))


if __name__ == "__main__":
    main()

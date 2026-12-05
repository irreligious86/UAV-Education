"""Pure logic shared by the follow scripts (module per-vision-pipeline).

`interlock` is the TRACK / HOLD / LOITER decision that sitl_follow.py makes every 0.1 s;
`field_preflight` is the list of reasons why follow_field.py refuses to send anything on a real vehicle.
Both are plain functions so they can be tested without a vehicle (tests/test_follow_core.py).
"""
from __future__ import annotations

from dataclasses import dataclass

# limits of the first field step in per-vision-pipeline (tether or a 3 m hover)
FIELD_KP = 0.3
FIELD_V_MAX = 1.0                 # m/s
FIELD_FENCE_RADIUS_MAX = 30.0     # m
FIELD_FENCE_ALT_MAX = 10.0        # m
FIELD_ALT_MIN, FIELD_ALT_MAX = 2.0, 6.0   # m, relative altitude at which the pilot hands over in GUIDED
FIELD_GUID_TIMEOUT_MAX = 3.0      # s


@dataclass
class Command:
    state: str                    # "TRACK", "HOLD" or "LOITER"
    vn: float = 0.0               # m/s north, sent only in TRACK and HOLD
    ve: float = 0.0
    send: bool = False            # True: send a velocity setpoint this cycle
    to_loiter: bool = False       # True: switch the autopilot to LOITER now (once)


def clamp(x: float, lim: float) -> float:
    return max(-lim, min(lim, x))


def interlock(age: float, tgt_n: float, tgt_e: float, latched: bool, kp: float, v_max: float,
              watchdog_s: float = 0.5, timeout_s: float = 3.0) -> Command:
    """age: seconds since the last frame with the target in TRACK; tgt_n/e: target offset, m.

    TRACK  — fresh target: proportional velocity toward it, limited to v_max on each axis
    HOLD   — target older than the watchdog: explicit zero velocity (never "keep the last command")
    LOITER — target older than the timeout: hand the aircraft back once and latch; nothing is sent after that
    """
    if latched:
        return Command("LOITER")
    if age <= watchdog_s:
        return Command("TRACK", clamp(kp * tgt_n, v_max), clamp(kp * tgt_e, v_max), send=True)
    if age <= timeout_s:
        return Command("HOLD", 0.0, 0.0, send=True)
    return Command("LOITER", to_loiter=True)


def field_preflight(params: dict, armed: bool, mode: str, rel_alt_m: float) -> list[str]:
    """Reasons to refuse. Empty list: the pilot has armed and handed over, the autopilot interlocks are set."""
    problems = []
    if not armed:
        problems.append("not armed: the pilot arms and takes off in Loiter by hand; this script never arms")
    if mode != "GUIDED":
        problems.append(f"mode is {mode}: the pilot switches to GUIDED when ready; this script never changes into GUIDED")
    if not (FIELD_ALT_MIN <= rel_alt_m <= FIELD_ALT_MAX):
        problems.append(f"relative altitude {rel_alt_m:.1f} m is outside {FIELD_ALT_MIN:g}-{FIELD_ALT_MAX:g} m")
    if params.get("FENCE_ENABLE") != 1:
        problems.append("FENCE_ENABLE is not 1")
    r = params.get("FENCE_RADIUS")
    if r is None or r > FIELD_FENCE_RADIUS_MAX:
        problems.append(f"FENCE_RADIUS is {r}, must be at most {FIELD_FENCE_RADIUS_MAX:g} m")
    a = params.get("FENCE_ALT_MAX")
    if a is None or a > FIELD_FENCE_ALT_MAX:
        problems.append(f"FENCE_ALT_MAX is {a}, must be at most {FIELD_FENCE_ALT_MAX:g} m")
    g = params.get("GUID_TIMEOUT")
    if g is None or g <= 0 or g > FIELD_GUID_TIMEOUT_MAX:
        problems.append(f"GUID_TIMEOUT is {g}, must be above 0 and at most {FIELD_GUID_TIMEOUT_MAX:g} s")
    return problems

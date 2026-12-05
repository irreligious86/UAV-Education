"""Field mode of OffboardFSM: never arms, never lands by itself, hands back once."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from uav_ros2_labs.offboard_fsm import S, Obs, OffboardFSM  # noqa: E402

AIR = (0.0, 0.0, -2.0)          # the pilot has taken off to 2 m


def run(fsm, script):
    """script: list of (t, Obs kwargs); returns the actions."""
    out = []
    for t, kw in script:
        base = dict(t=t, status_age=0.0, pos_valid=True, armed=True, offboard=False, pos=AIR)
        base.update(kw)
        out.append(fsm.step(Obs(**base)))
    return out


def flown(fsm, n=400, dt=0.05):
    """A toy vehicle that follows setpoints at 2 m/s once offboard; returns all actions."""
    pos, off, acts = list(AIR), False, []
    for i in range(n):
        t = i * dt
        a = fsm.step(Obs(t, 0.0, True, True, off, tuple(pos), start=True))
        acts.append(a)
        if a.request_offboard:
            off = True
        if a.setpoint is not None and off:
            for k in range(3):
                d = a.setpoint[k] - pos[k]; pos[k] += max(-2 * dt, min(2 * dt, d))
        if fsm.state == S.DONE:
            break
    return acts


def test_waits_for_explicit_start_and_for_the_pilot_to_arm():
    f = OffboardFSM(field_mode=True, alt=0.0, side=5.0)
    acts = run(f, [(0.0, dict(start=False)), (0.1, dict(start=False)), (0.2, dict(start=True, armed=False))])
    assert f.state == S.WAIT_READY and all(a.setpoint is None and not a.request_arm for a in acts)
    run(f, [(0.3, dict(start=True))])
    assert f.state == S.STREAM_SETPOINTS


def test_field_never_arms_or_lands_and_releases_once():
    f = OffboardFSM(field_mode=True, alt=0.0, side=5.0, prestream_s=0.2)
    acts = flown(f)
    assert f.state == S.DONE and f.log[-1][3] == "square complete"
    assert not any(a.request_arm for a in acts)
    assert not any(a.request_land for a in acts)
    assert sum(a.request_release for a in acts) == 1
    # the square is flown at the altitude where it was started
    assert all(a.setpoint[2] == AIR[2] for a in acts if a.setpoint is not None)


def test_pilot_switching_out_ends_it_without_any_command():
    f = OffboardFSM(field_mode=True, alt=0.0, side=5.0, prestream_s=0.0)
    run(f, [(0.0, {}), (0.1, {}), (0.2, dict(offboard=True)), (0.3, dict(offboard=True))])
    a = run(f, [(0.4, dict(offboard=False))])[0]
    assert f.state == S.DONE and a.setpoint is None and not a.request_release and not a.request_land
    assert run(f, [(0.5, {})])[0] == type(a)()        # nothing after DONE


def test_disarm_and_stale_status():
    f = OffboardFSM(field_mode=True, alt=0.0, prestream_s=0.0)
    run(f, [(0.0, {}), (0.1, {})])
    a = run(f, [(0.2, dict(armed=False))])[0]
    assert f.state == S.DONE and not a.request_release
    g = OffboardFSM(field_mode=True, alt=0.0, prestream_s=0.0)
    run(g, [(0.0, {}), (0.1, {})])
    a = run(g, [(0.2, dict(status_age=5.0))])[0]
    assert g.state == S.DONE and a.request_release and not a.request_land


def test_default_mode_unchanged_for_sitl():
    f = OffboardFSM()
    run(f, [(0.0, dict(armed=False, pos=(0.0, 0.0, 0.0))), (1.5, dict(armed=False, pos=(0.0, 0.0, 0.0)))])
    a = run(f, [(1.6, dict(armed=False, pos=(0.0, 0.0, 0.0)))])[0]
    assert f.state == S.ARMING and a.request_arm


def test_hover_only_holds_then_releases():
    f = OffboardFSM(field_mode=True, alt=0.0, side=0.0, hold_s=2.0, prestream_s=0.0)
    acts = flown(f, n=200)
    assert f.state == S.DONE and f.log[-1][3] == "held 2 s"
    pts = {a.setpoint for a in acts if a.setpoint is not None}
    assert pts == {AIR}                                   # never leaves the start point
    assert sum(a.request_release for a in acts) == 1 and not any(a.request_arm or a.request_land for a in acts)
    t_release = f.log[-1][0]
    assert t_release >= 2.0

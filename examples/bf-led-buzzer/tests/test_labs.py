"""Tests of led_lab.py and lab2.py. The synthetic tree (conftest.py) covers the logic in CI; set BF_SRC_45 and
BF_SRC_2025 to the src/main folders of real 4.5.x and 2025.12.5 checkouts to also check the lesson's numbers."""
import os
import subprocess
import sys
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))
import lab2  # noqa: E402
import led_lab  # noqa: E402
from bfsrc import BeeperTables  # noqa: E402


def test_hsv_to_rgb_inverted_saturation():
    assert led_lab.hsv_to_rgb(0, 255, 255) == (255, 255, 255)      # WHITE
    assert led_lab.hsv_to_rgb(0, 0, 255) == (255, 0, 0)            # RED
    assert led_lab.hsv_to_rgb(270, 0, 255) == (127, 0, 255)        # DARK_VIOLET
    assert led_lab.hsv_to_rgb(0, 255, 255 * 30 // 100) == (76, 76, 76)


def test_led_parse_and_print(tree45):
    led = led_lab.Led(tree45)
    p = led.parse("14,1:EN:FW:0")
    assert p == 0x0C0401E1 and led.text(p) == "14,1:NE:FW:0"
    assert led.text(led.parse("1,1:NW:FCW:0")) == "1,1:NW:CW:0"     # the last base letter wins
    assert led.text(led.parse("17,1::C:2")) == "1,1::C:2"           # 4-bit mask
    assert led.text(led.parse("3,3::C:16")) == "3,3::C:0"           # colour 16 -> 0
    assert led.parse("1,1:NW:FWIOBYTVACL:0") is None                # 11 characters > CHUNK_BUFFER_SIZE - 1
    assert led.parse("0,0::C:0") == 0                               # ends the strip


def test_status_colours(tree45):
    led = led_lab.Led(tree45)
    assert led.status_hsv(led.parse("14,14:SE:FW:0"), 100) == (270, 0, 255)   # F takes E, the first bit
    assert led.status_hsv(led.parse("14,14:S:FW:0"), 100) == (0, 0, 255)
    assert led.status_hsv(led.parse("7,8::L:0"), 100)[0] == 120
    assert led.status_hsv(led.parse("7,8::L:0"), 20)[0] == 0
    assert led.status_hsv(led.parse("7,8::A:0"), 100) == (120, 0, 255)         # disarmed = GREEN


def test_layout_total_current(tree45):
    led = led_lab.Led(tree45)
    total = sum(led_lab.current_ma(led_lab.hsv_to_rgb(*led.status_hsv(led.parse(l), 100)))
                for l in led_lab.LAYOUT[:10])
    assert round(total) == 380


def test_beeper_masks(tree45, tree2025):
    bt, bt2 = BeeperTables(tree45), BeeperTables(tree2025)
    off = 0
    for cmd, expect in (("-GYRO", "Disabled GYRO_CALIBRATED"), ("-ON_USB", "Disabled ON_USB"),
                        ("-RX", "Disabled RX_LOST"), ("-ARM", "Disabled ARMING")):
        off, msg = bt.command(cmd, off, bt.allowed_all())
        assert msg == expect
    assert off == 0x00020013
    assert bt.decode(0x00800000) == ["ARMING_GPS_NO_FIX"] and bt2.decode(0x00400000) == ["ARMING_GPS_NO_FIX"]
    assert bt.command("-NOPE", 0, bt.allowed_all())[1] == "###ERROR IN beeper: INVALID NAME: NOPE###"
    assert bt.command("-ALL", 0, 0x202)[0] == 0x202


def test_timeline_45(tree45):
    bt = BeeperTables(tree45)
    b = led_lab.timeline(bt, armed_until=1000, disarm_at=1000, rx_lost_from=1500)
    assert b.on_times[:5] == [1500, 2510, 3520, 4530, 5540]
    assert [t for t, _ in b.beacons] == [2500, 3510, 4520, 5530]              # guard 1.2 s, then > 950 ms
    assert not led_lab.timeline(bt, rx_lost_from=0).on_times                   # never armed: silent in 4.5
    assert not led_lab.timeline(bt, armed_until=6000, rx_lost_from=1500).beacons   # motors running
    d = led_lab.timeline(bt, switch=True, rx_lost_from=None, beacon="RX_SET")
    assert d.on_times[:4] == [0, 210, 420, 630]
    assert [t for t, _ in d.beacons][:4] == [0, 520, 1040, 1570]


def test_rxfail_commands(tree45):
    rf = lab2.RxFail(lab2.Version(tree45))
    out = [rf.command(c) for c in ("10", "10 a", "10 s", "10 s 2000", "7 s 1990", "7 s 2500", "3 a",
                                   "10 h 2000", "18 h")]
    assert out == ["rxfail 10 h", "###ERROR IN rxfail: PARSING FAILED###",
                   "###ERROR IN rxfail: INVALID ARGUMENT COUNT###", "rxfail 10 s 2000", "rxfail 7 s 1975",
                   "rxfail 7 s 2250", "rxfail 3 a", "###ERROR IN rxfail: PARSING FAILED###",
                   "###ERROR IN rxfail: CHANNEL NOT BETWEEN 0 AND 17###"]


def run(v, name):
    return lab2.simulate(v, **dict(lab2.SCENARIOS)[name])


def test_scenarios(tree45, tree2025):
    v45, v25 = lab2.Version(tree45), lab2.Version(tree2025)
    a = [k for k, _ in lab2.SCENARIOS]
    bp, _ = run(v45, a[0])
    assert bp.on_times[0] == 3500 and len(bp.beacons) == 9                   # 1.5 s after the last packet
    bp, _ = run(v25, a[0])
    assert bp.on_times[0] == 3500 and len(bp.beacons) == 19                  # one 450 ms interval, every call
    assert not run(v45, a[1])[0].on_times                                     # reboot cleared WAS_EVER_ARMED
    assert run(v25, a[1])[0].on_times[0] == 5010                              # after the 5 s power-on delay
    bp, strip = run(v45, a[2])
    assert bp.on_times[0] == 300 and bp.beacons[0] == (1240, "RX_SET") and strip == 300
    bp, strip = run(v25, a[2])
    assert bp.on_times[0] == 300 and bp.beacons[0] == (5010, "RX_LOST")      # RX_SET beacon needs a live link
    assert not run(v25, a[3])[0].on_times and not run(v45, a[3])[0].on_times  # USB in


@pytest.mark.skipif(not (os.environ.get("BF_SRC_45") and os.environ.get("BF_SRC_2025")),
                    reason="set BF_SRC_45 and BF_SRC_2025 to src/main of real checkouts")
def test_lesson_numbers_on_real_trees():
    a, b = os.environ["BF_SRC_45"], os.environ["BF_SRC_2025"]
    out1 = subprocess.run([sys.executable, "-I", str(HERE / "led_lab.py"), a, b],
                          capture_output=True, text=True, check=True).stdout
    for s in ("strip length = 10", "total 380 mA", "beeper_off_flags = 0x00020013", "572 mA",
              "dshotBeaconOffFlags = 0x00000200", "ARMING_GPS_NO_FIX bit 23 -> 22",
              "buzzer on at [1.5, 2.51, 3.52, 4.53, 5.54] s", "DShot beacon at [2.5, 3.51, 4.52, 5.53] s"):
        assert s in out1
    out2 = subprocess.run([sys.executable, "-I", str(HERE / "lab2.py"), a, b],
                          capture_output=True, text=True, check=True).stdout
    for s in ("4.5 0x00020082, 2025.12 0x00020082", "rxfail 7 s 1990     -> rxfail 7 s 1975",
              "first 0.3 s, sequences RX_SET x56", "first 1.24 s (RX_SET)", "= +140 mA"):
        assert s in out2

"""Runs the real lua/echo.lua against a mock of the EdgeTX calls it uses (needs: pip install lupa)."""
from __future__ import annotations

from pathlib import Path

import pytest

lupa = pytest.importorskip("lupa")

SCRIPT = Path(__file__).resolve().parents[1] / "lua" / "echo.lua"
ENTER, EXIT = 101, 102
LINE = "0123456789" * 21 + "\n"


class Radio:
    """AUX serial port and clock; `reply` decides what the far end sends back for each write."""

    def __init__(self, reply=lambda s: s):
        self.t = 0                    # getTime(): 10 ms ticks
        self.rx = ""                  # bytes waiting for serialRead
        self.sent: list[str] = []
        self.screen: list[str] = []
        self.reply = reply

    def serial_read(self, num=0):     # EdgeTX: up to and including the first newline, "" when empty
        if not self.rx:
            return ""
        i = self.rx.find("\n")
        n = len(self.rx) if i < 0 else i + 1
        out, self.rx = self.rx[:n], self.rx[n:]
        return out

    def serial_write(self, s):
        self.sent.append(s)
        self.rx += self.reply(s)


def tool(radio: Radio):
    lua = lupa.LuaRuntime(unpack_returned_tuples=True)
    g = lua.globals()
    g.EVT_VIRTUAL_ENTER, g.EVT_VIRTUAL_EXIT = ENTER, EXIT
    g.getTime = lambda: radio.t
    g.serialRead = radio.serial_read
    g.serialWrite = radio.serial_write
    g.lcd = lua.table_from({"clear": lambda: radio.screen.clear(),
                            "drawText": lambda x, y, text, flags: radio.screen.append(str(text))})
    t = lua.execute(SCRIPT.read_text())
    t.init()
    return t


def step(radio, t, event=0, ticks=3):
    radio.t += ticks
    return t.run(event)


def test_clean_echo_is_ok():
    r = Radio()
    t = tool(r)
    assert step(r, t) == 0 and "ENTER" in r.screen[1]
    step(r, t, ENTER)
    assert r.sent == [LINE] and len(LINE) == 211
    assert r.screen[1:] == ["OK", "211 of 211 back"]


def test_reply_split_across_cycles_is_joined():
    r = Radio(reply=lambda s: "")
    t = tool(r)
    step(r, t, ENTER)
    r.rx = LINE[:100]
    step(r, t)
    assert r.screen[1] == "waiting..."
    r.rx = LINE[100:]
    step(r, t)
    assert r.screen[1] == "OK"


def test_lost_character_is_reported():
    r = Radio(reply=lambda s: s[:50] + s[51:])
    t = tool(r)
    step(r, t, ENTER)
    assert r.screen[1:] == ["MISMATCH", "got 210, diff at 51"]


def test_no_reply_times_out_after_2_s():
    r = Radio(reply=lambda s: "")
    t = tool(r)
    step(r, t, ENTER)
    step(r, t, ticks=150)
    assert r.screen[1] == "waiting..."
    step(r, t, ticks=60)
    assert r.screen[1:] == ["NO REPLY in 2 s", "got 0 chars"]


def test_stale_bytes_are_dropped_before_sending():
    r = Radio()
    t = tool(r)
    r.rx = "junk\n"
    step(r, t, ENTER)
    assert r.screen[1] == "OK"


def test_every_screen_line_fits_21_characters():
    for reply in (lambda s: s, lambda s: s[:50] + s[51:], lambda s: ""):
        r = Radio(reply=reply)
        t = tool(r)
        step(r, t)
        step(r, t, ENTER)
        step(r, t, ticks=210)
        assert all(len(line) <= 21 for line in r.screen), r.screen


def test_exit_leaves_the_tool():
    r = Radio()
    t = tool(r)
    assert step(r, t, EXIT) == 1

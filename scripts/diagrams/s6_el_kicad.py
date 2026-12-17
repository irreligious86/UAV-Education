"""Diagrams for module el-kicad, section "Reading a schematic before drawing one" (audit item S3, 2026-12-17).

schematic-input-stage   a drawn power input stage for the practice step "Reading a drawn input stage": J1 XT60, fuse F1,
                        P-MOSFET Q1 in the positive line with Zener D1 (source-gate) and gate resistor R1 to ground (the
                        circuit of el-power-design, "Protection"), local label VBUS, TVS D2 SMBJ26A, bus capacitor C1,
                        battery divider R2/R3 to the global label VBAT_SENS, buck BEC U1 with EN tied to VIN and PG left
                        open with a no-connect flag, power symbol +5V, output capacitor C2 and a DNP capacitor C3
                        (desaturated with a red X, as KiCad 10.0 draws DNP symbols). Roles are not written on the sheet:
                        the learner finds them. Values are written the way schematics write them (1000u, 10k, 4k7).
"""
from __future__ import annotations

from svg import DANGER, INK, MUTED, svg, text

RAIL = 80          # y of the positive rail
GND_Y = 216        # y where ground symbols sit


def _l(x1, y1, x2, y2, col=INK, w=1.3, extra=""):
    return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{col}" stroke-width="{w}"{extra}/>'


def _dot(x, y):
    return f'<circle cx="{x}" cy="{y}" r="2.6" fill="{INK}"/>'


def _gnd(x, y=GND_Y):
    """Ground power symbol: lead down to y, three bars."""
    return (_l(x - 9, y, x + 9, y) + _l(x - 6, y + 4, x + 6, y + 4) + _l(x - 3, y + 8, x + 3, y + 8))


def _res_v(x, y1, y2, ref, val, side=1):
    """Vertical resistor (zigzag) between y1 and y2 with leads."""
    top, bot = y1 + (y2 - y1) * 0.25, y1 + (y2 - y1) * 0.75
    n, w = 6, 5
    pts = [(x, top)]
    for i in range(n):
        pts.append((x + (w if i % 2 == 0 else -w), top + (bot - top) * (i + 0.5) / n))
    pts.append((x, bot))
    d = "M" + " L".join(f"{a:.1f} {b:.1f}" for a, b in pts)
    tx = x + 10 * side
    anc = "start" if side > 0 else "end"
    return (_l(x, y1, x, top) + f'<path d="{d}" fill="none" stroke="{INK}" stroke-width="1.3"/>' + _l(x, bot, x, y2)
            + text(tx, (top + bot) / 2 - 2, ref, "t b", anc) + text(tx, (top + bot) / 2 + 11, val, "m t", anc))


def _cap_v(x, y1, y2, ref, val, polar=False, dnp=False):
    mid = (y1 + y2) / 2
    col = MUTED if dnp else INK
    op = ' opacity="0.45"' if dnp else ""
    s = (_l(x, y1, x, mid - 4, col, extra=op) + _l(x - 10, mid - 4, x + 10, mid - 4, col, 2, op)
         + _l(x, mid + 4, x, y2, col, extra=op))
    if polar:
        s += f'<path d="M{x - 10} {mid + 7} Q{x} {mid + 1} {x + 10} {mid + 7}" fill="none" stroke="{col}" stroke-width="2"{op}/>'
        s += text(x - 13, mid - 6, "+", "t", "end", 10)
    else:
        s += _l(x - 10, mid + 4, x + 10, mid + 4, col, 2, op)
    s += text(x + 13, mid - 2, ref, "t b" if not dnp else "m t b", "start") + text(x + 13, mid + 11, val, "m t", "start")
    if dnp:
        s += _l(x - 12, mid - 12, x + 12, mid + 12, DANGER, 2) + _l(x - 12, mid + 12, x + 12, mid - 12, DANGER, 2)
    return s


def _diode_v(x, y1, y2, ref, val, kind="plain"):
    """Vertical diode, cathode at the top (y1): triangle pointing up, bar on top; zener bar has bent ends."""
    mid = (y1 + y2) / 2
    s = _l(x, y1, x, mid - 6) + _l(x, mid + 6, x, y2)
    s += f'<path d="M{x - 7} {mid + 6} L{x + 7} {mid + 6} L{x} {mid - 6} Z" fill="none" stroke="{INK}" stroke-width="1.3"/>'
    s += _l(x - 7, mid - 6, x + 7, mid - 6, INK, 1.6)
    if kind == "zener":
        s += _l(x - 7, mid - 6, x - 10, mid - 2, INK, 1.6) + _l(x + 7, mid - 6, x + 10, mid - 10, INK, 1.6)
    s += text(x + 14, mid - 2, ref, "t b", "start") + text(x + 14, mid + 11, val, "m t", "start")
    return s


def input_stage() -> str:
    out = [text(16, 18, "Входной каскад: найди защиту от переполюсовки и TVS (шаг 6)", "m t", "start")]
    # J1 connector
    out.append(f'<rect class="box" x="24" y="{RAIL - 14}" width="40" height="62" rx="3"/>')
    out.append(text(44, RAIL - 22, "J1 XT60", "t b", "middle"))
    out.append(text(56, RAIL + 4, "1", "m t", "end", 10) + text(56, RAIL + 39, "2", "m t", "end", 10))
    out.append(_l(64, RAIL, 96, RAIL))
    out.append(_l(64, RAIL + 35, 80, RAIL + 35) + _l(80, RAIL + 35, 80, GND_Y) + _gnd(80))
    # F1 fuse
    out.append(f'<rect x="96" y="{RAIL - 6}" width="40" height="12" fill="none" stroke="{INK}" stroke-width="1.3"/>')
    out.append(_l(96, RAIL, 136, RAIL, INK, 1))
    out.append(text(116, RAIL - 12, "F1", "t b") + text(116, RAIL + 20, "40A", "m t"))
    out.append(_l(136, RAIL, 176, RAIL))
    # Q1 P-MOSFET: drain on the battery side (left), source on the load side (right), gate below
    dx, sx, gx = 176, 236, 206
    out.append(_l(dx, RAIL, dx + 12, RAIL) + _l(dx + 12, RAIL, dx + 12, RAIL + 10))
    out.append(_l(sx - 12, RAIL, sx, RAIL) + _l(sx - 12, RAIL, sx - 12, RAIL + 10))
    out.append(_l(dx + 8, RAIL + 10, sx - 8, RAIL + 10, INK, 2))          # channel
    out.append(_l(dx + 10, RAIL + 16, sx - 10, RAIL + 16, INK, 2))        # gate plate
    out.append(_l(gx, RAIL + 16, gx, RAIL + 60))
    # body diode above the channel, pointing from drain to source (direction of normal current)
    by = RAIL - 14
    out.append(_l(dx + 12, RAIL, dx + 12, by) + _l(sx - 12, RAIL, sx - 12, by))
    out.append(_l(dx + 12, by, gx - 6, by) + _l(gx + 6, by, sx - 12, by))
    out.append(f'<path d="M{gx - 6} {by - 6} L{gx - 6} {by + 6} L{gx + 6} {by} Z" fill="none" stroke="{INK}" stroke-width="1.2"/>')
    out.append(_l(gx + 6, by - 6, gx + 6, by + 6, INK, 1.4))
    out.append(text(gx, by - 12, "Q1 AOD4185", "t b"))
    out.append(text(dx + 2, RAIL + 30, "D", "m t", "middle", 10) + text(sx - 2, RAIL + 30, "S", "m t", "middle", 10)
               + text(gx + 6, RAIL + 44, "G", "m t", "start", 10))
    # gate node: D1 zener from source rail down to the gate node, R1 from the gate node to ground
    zx, gy = 262, RAIL + 60
    out.append(_l(sx, RAIL, 300, RAIL) + _dot(zx, RAIL))
    out.append(_l(gx, gy, zx, gy) + _dot(gx, gy))
    out.append(_diode_v(zx, RAIL, gy, "D1", "12V", "zener"))
    out.append(_res_v(gx, gy, GND_Y, "R1", "10k", side=-1) + _gnd(gx))
    # local label VBUS on the rail
    lx = 300
    out.append(f'<path d="M{lx} {RAIL} L{lx + 6} {RAIL - 12} L{lx + 48} {RAIL - 12}" fill="none" stroke="{INK}" stroke-width="1"/>')
    out.append(text(lx + 8, RAIL - 16, "VBUS", "a t b", "start"))
    # D2 TVS, C1 bus capacitor, R2/R3 divider
    tvs, cap, dv = 360, 450, 540
    for x in (tvs, cap, dv):
        out.append(_dot(x, RAIL))
    out.append(_diode_v(tvs, RAIL, GND_Y, "D2", "SMBJ26A", "zener") + _gnd(tvs))
    out.append(_cap_v(cap, RAIL, GND_Y, "C1", "1000u", polar=True) + _gnd(cap))
    ty = 156
    out.append(_res_v(dv, RAIL, ty, "R2", "47k", side=-1) + _res_v(dv, ty, GND_Y, "R3", "4k7", side=-1) + _gnd(dv) + _dot(dv, ty))
    # global label VBAT_SENS (flag with a pointed end)
    g0 = dv + 12
    out.append(_l(dv, ty, g0, ty))
    out.append(f'<path d="M{g0} {ty} L{g0 + 8} {ty - 8} L{g0 + 78} {ty - 8} L{g0 + 86} {ty} L{g0 + 78} {ty + 8} L{g0 + 8} {ty + 8} Z" '
               f'fill="none" stroke="{INK}" stroke-width="1"/>')
    out.append(text(g0 + 43, ty + 4, "VBAT_SENS", "a t b", "middle", 10))
    # U1 buck BEC
    ux, uy, uw, uh = 600, 56, 76, 80
    out.append(_l(300, RAIL, ux - 14, RAIL))
    out.append(f'<rect class="box" x="{ux}" y="{uy}" width="{uw}" height="{uh}" rx="3"/>')
    out.append(text(ux + uw / 2, uy - 6, "U1 BEC 5V", "t b"))
    pins_l = [("VIN", RAIL), ("EN", RAIL + 28)]
    for name, y in pins_l:
        out.append(_l(ux - 14, y, ux, y) + text(ux + 4, y + 4, name, "m t", "start", 10))
    out.append(_l(ux - 14, RAIL, ux - 14, RAIL + 28))
    gpx = ux + uw - 26
    out.append(text(gpx, uy + uh - 6, "GND", "m t", "middle", 10) + _l(gpx, uy + uh, gpx, GND_Y) + _gnd(gpx))
    vy, py = RAIL, RAIL + 32
    out.append(text(ux + uw - 4, vy + 4, "VOUT", "m t", "end", 10) + text(ux + uw - 4, py + 4, "PG", "m t", "end", 10))
    out.append(_l(ux + uw, vy, 800, vy))
    # no-connect flag on PG: a short lead ending in a cross
    nx = ux + uw + 16
    out.append(_l(ux + uw, py, nx, py) + _l(nx - 5, py - 5, nx + 5, py + 5, INK, 1.6) + _l(nx - 5, py + 5, nx + 5, py - 5, INK, 1.6))
    # power symbol +5V on the output rail
    px = 708
    out.append(_dot(px, vy) + _l(px, vy, px, vy - 22) + _l(px - 9, vy - 22, px + 9, vy - 22, INK, 1.6)
               + text(px, vy - 28, "+5V", "a t b"))
    out.append(_dot(740, vy) + _cap_v(740, vy, GND_Y, "C2", "22u") + _gnd(740))
    out.append(_cap_v(800, vy, GND_Y, "C3", "100n", dnp=True) + _gnd(800))
    # legend
    ly = 252
    legend = ["Обозначения: VBUS — локальная метка, VBAT_SENS — глобальная метка, +5V и «земля» — символы питания;",
              "крестик на выводе PG — флаг no-connect; C3 бледный с красным X — DNP, место на плате есть, детали нет.",
              "Порядок чтения: вход J1 → защита → регулятор U1 → нагрузка на +5V, потом сигнал VBAT_SENS."]
    for i, s in enumerate(legend):
        out.append(text(16, ly + 16 * i, s, "m t", "start"))
    return svg(850, ly + 16 * len(legend) + 8, "Входной каскад питания для упражнения на чтение схемы", "".join(out))


def build(D: dict) -> None:
    D["schematic-input-stage"] = input_stage()

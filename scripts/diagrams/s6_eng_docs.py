"""Diagram for eng-docs (plan slot 63, part 1: schematics, connection tables, BOM).

eng-wiring-schematic — a fragment of a vehicle wiring schematic drawn by the module's conventions: the main
                       power pair (battery XT60 + and - to the PDB, 12 AWG, 80 A peak of the `main` branch of
                       examples/capstone/power-budget.csv; the 60 A fuse of the test harness drawn dashed) and the
                       receiver line (FC 5V / GND / UART2 TX / UART2 RX to ELRS VCC / GND / RX / TX). Every wire is
                       one row of examples/capstone/wiring.csv; pin names and colours are the template's.
"""
from __future__ import annotations

from svg import svg, text


def _rect(x, y, w, h, cls="box", extra=""):
    return f'<rect class="{cls}" x="{x}" y="{y}" width="{w}" height="{h}" rx="6"{extra}/>'


def _wire(x1, y, x2, power=True, arrow_to_right=None):
    """A conductor: power/ground thick ink without an arrow, signal in accent with an arrow TX -> RX."""
    if power:
        return f'<path class="ln" style="stroke-width:3" d="M{x1} {y} L{x2} {y}"/>'
    a, b = (x1, x2) if arrow_to_right else (x2, x1)
    return f'<path class="lna" d="M{a} {y} L{b} {y}" marker-end="url(#ara)"/>'


def wiring_schematic() -> str:
    W, H = 720, 330
    out = [text(16, 18, "Схема проводки: каждая линия — один провод от пина до пина", "m t", "start")]
    # blocks
    out.append(_rect(20, 60, 90, 100))
    out.append(text(65, 50, "XT60", "m t"))
    out.append(text(40, 116, "АКБ 6S", "b", "start"))
    out.append(text(102, 89, "+", "", "end"))
    out.append(text(102, 139, "−", "", "end"))
    out.append(_rect(230, 60, 100, 100))
    out.append(text(300, 116, "PDB", "b"))
    out.append(text(238, 89, "VBAT", "t", "start"))
    out.append(text(238, 139, "GND", "t", "start"))
    out.append(_rect(380, 60, 110, 210, "boxa"))
    out.append(text(420, 84, "FC", "b"))
    out.append(text(482, 114, "5V pad", "t", "end"))
    out.append(text(482, 154, "GND pad", "t", "end"))
    out.append(text(482, 194, "UART2 TX", "t", "end"))
    out.append(text(482, 234, "UART2 RX", "t", "end"))
    out.append(_rect(620, 60, 90, 210))
    out.append(text(665, 84, "ELRS RX", "b"))
    out.append(text(628, 114, "VCC", "t", "start"))
    out.append(text(628, 154, "GND", "t", "start"))
    out.append(text(628, 194, "RX", "t", "start"))
    out.append(text(628, 234, "TX", "t", "start"))
    # main power pair: + through the test-harness fuse (dashed), - straight
    out.append(_wire(110, 85, 150))
    out.append(_rect(150, 77, 40, 16, "box", ' style="stroke-dasharray:4 3"'))
    out.append(_wire(190, 85, 230))
    out.append(text(170, 70, "60 А · стенд", "m t"))
    out.append(text(170, 104, "12 AWG, пик 80 А", "t"))
    out.append(_wire(110, 135, 230))
    out.append(text(170, 154, "12 AWG", "t"))
    # receiver line: power, ground, and the crossed UART pair
    out.append(_wire(490, 110, 620))
    out.append(text(555, 103, "красный, 5 В", "t"))
    out.append(_wire(490, 150, 620))
    out.append(text(555, 143, "чёрный", "t"))
    out.append(_wire(490, 190, 620, power=False, arrow_to_right=True))
    out.append(text(555, 183, "белый, CRSF", "a t"))
    out.append(_wire(490, 230, 620, power=False, arrow_to_right=False))
    out.append(text(555, 223, "жёлтый, CRSF", "a t"))
    # legend
    out.append(text(16, 294, "Толстая линия — питание и земля: калибр и пиковый ток ветки. Цветная со стрелкой — сигнал:",
                    "m t", "start"))
    out.append(text(16, 309, "протокол, направление TX → RX. Пунктир — элемент только стендового жгута.", "m t", "start"))
    out.append(text(16, 324, "Шесть линий — шесть строк wiring.csv; ключ строки — пара концов (from, from_pin, to, to_pin).",
                    "m t", "start"))
    return svg(W, H + 6, "Фрагмент схемы проводки: силовая пара и линия приёмника", "".join(out))


def build(D: dict) -> None:
    D["eng-wiring-schematic"] = wiring_schematic()

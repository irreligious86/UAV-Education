"""scripts/check_measure.py: every field's source must name a number its limits are built from."""
import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("check_measure", ROOT / "scripts/check_measure.py")
cm = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cm)


def test_real_specs_pass():
    assert cm.main() == 0


def test_source_must_name_the_limit():
    ok = cm.states_limit
    assert ok("ошибка меньше 0.05 В на банку", -0.05, 0.05)
    assert ok("в пределах ±3 %", -3, 3)
    assert ok("UART ниже 50 %", 0, 49.99)                      # strict "<" stored just below the number
    assert ok("1500 мкс — это −35°", -35.5, -34.5)
    assert ok("для 5 А — 2,9 мин", 2.85, 2.95)                 # decimal comma
    assert not ok("мА·ч в пределах 5 %", 0, 2)
    assert not ok("без клиппинга", 0, 0)
    assert not ok("1100, 1754, 1427 мкс", 1571, 1572)

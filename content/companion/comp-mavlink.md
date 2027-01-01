---
id: comp-mavlink
title: "MAVLink и MAVSDK"
level: L2
readingTime: 30 мин
firmware: MAVLink 2 · ArduPilot 4.7 (сверено с 4.7.3)
status: published
added: 2026-11-07
tags:
  - MAVLink
  - pymavlink
  - MAVSDK
related:
  - ap-sitl
  - comp-esp32
next:
  - comp-esp32
source: i18n/en/content/companion/comp-mavlink.md
source_hash: 95ed3e2cf84f
---

## summary
MAVLink — язык, на котором полётник говорит с наземной станцией, бортовым компьютером, телеметрией и твоими скриптами. Всё, что ты делал в SITL через pymavlink, — это MAVLink. Модуль разбирает протокол на уровне, достаточном чтобы писать свои клиенты: структуру пакета, систему и компонент, heartbeat, команды с подтверждением, параметры, потоки телеметрии. Два инструмента на выбор: pymavlink (низкий уровень, всё видно) и MAVSDK (высокоуровневый API).

## theory
### Пакет
MAVLink 2 — бинарный протокол поверх UART, UDP или TCP. Пакет: стартовый байт `0xFD`, длина, флаги, порядковый номер, `system_id`, `component_id`, трёхбайтный ID сообщения, полезная нагрузка, CRC. Контрольная сумма включает «соль» из описания сообщения, поэтому обе стороны обязаны использовать одинаковые определения (диалект). Сообщения описаны в XML: `common.xml` — общие, `ardupilotmega.xml` — расширения ArduPilot. Из XML генерируются библиотеки для C, Python и других языков.

### Система и компонент
`system_id` — аппарат (по умолчанию 1), `component_id` — что внутри: автопилот (1), камера, гимбал, бортовой компьютер. GCS обычно система 255. Команды адресуются паре система+компонент; бортовой компьютер — это отдельный компонент той же системы.

### Heartbeat
`HEARTBEAT` (ID 0) раз в секунду от каждого участника:
- тип аппарата
- автопилот
- режим
- состояние арма
Пока нет heartbeat, нет и связи — поэтому любой клиент начинается с `wait_heartbeat()`. Отсутствие heartbeat от GCS дольше таймаута — это GCS-failsafe.

### Основные сообщения
- Телеметрия от аппарата: `SYS_STATUS` (1), `ATTITUDE` (30), `GLOBAL_POSITION_INT` (33), `RC_CHANNELS` (65), `BATTERY_STATUS` (147), `STATUSTEXT` (253 — текстовые сообщения, в том числе pre-arm).
- Команды: `COMMAND_LONG` (76) с кодом `MAV_CMD_*` и семью параметрами; ответ — `COMMAND_ACK` (77) с результатом. Примеры кодов: `MAV_CMD_COMPONENT_ARM_DISARM` (400), `MAV_CMD_NAV_TAKEOFF` (22), `MAV_CMD_DO_SET_MODE` (176).
- Частота потоков: `MAV_CMD_SET_MESSAGE_INTERVAL` (511) — попросить конкретное сообщение с нужным интервалом; `MAV_CMD_REQUEST_MESSAGE` (512) — один раз.
- Параметры: `PARAM_REQUEST_READ` (20) → `PARAM_VALUE` (22); запись `PARAM_SET` (23), подтверждение тем же `PARAM_VALUE`.
- Управление в GUIDED: `SET_POSITION_TARGET_LOCAL_NED` (84) и `SET_POSITION_TARGET_GLOBAL_INT` (86) — цель по позиции или скорости; основа offboard-управления с companion.
- Миссии: `MISSION_COUNT` (44), `MISSION_ITEM_INT` (73), `MISSION_REQUEST_INT` (51; ArduPilot 4.7 при приёме миссии шлёт `MISSION_REQUEST` (40) и принимает в ответ `MISSION_ITEM_INT`), `MISSION_ACK` (47) — диалог из модуля про миссии.

### Правило подтверждений
Команда без проверки `COMMAND_ACK` — это надежда, а не управление. Результат `MAV_RESULT_ACCEPTED` (0) означает «принято»; 5 (`IN_PROGRESS`) — «ещё выполняется, жди»; остальные коды — отказ, и его причина обычно приходит в `STATUSTEXT`.

### pymavlink против MAVSDK
- **pymavlink** — тонкая обёртка над протоколом: видишь каждое сообщение, подходит для обучения, диагностики и нестандартных вещей. Код многословный.
- **MAVSDK** (C++, Python) — высокоуровневые действия: `arm()`, `takeoff()`, `goto_location()`, подписки на телеметрию. Быстрее писать приложения, меньше видно изнутри. Исторически ближе к PX4, но с ArduPilot работает.

### Кадр MAVLink 2 побайтно
`FD | len | incompat_flags | compat_flags | seq | sysid | compid | msgid(3) | payload(len) | crc(2) | [signature(13)]`. `incompat_flags` бит 0 — пакет подписан; подпись — первые 48 бит SHA-256 от (секретный ключ + заголовок + payload + CRC + link_id + timestamp), не HMAC (защита от подмены команд по открытому радиоканалу — ключ задаётся в Mission Planner/QGC и передаётся автопилоту сообщением `SETUP_SIGNING`). CRC-16/MCRF4XX по кадру + `CRC_EXTRA` байт сообщения (из XML) — несовпадение диалектов = «молчание». Payload сжимается обрезанием нулевых байтов в конце (поэтому `len` меньше размера структуры). Параметры в `PARAM_VALUE` — всегда float (32 бит), целые ArduPilot передаёт приведением к float (C-cast), PX4 — побайтно; тип значения — в `param_type` (`MAV_PARAM_TYPE`), о чём легко споткнуться в pymavlink.

{{diagram:mavlink2-frame|Кадр MAVLink 2: заголовок, идентификаторы системы и компонента, полезная нагрузка, CRC с CRC_EXTRA, необязательная подпись.}}

### Потоки телеметрии: кто задаёт частоту
ArduPilot шлёт потоки по параметрам `MAVn_*` MAVLink-канала (`MAV3_EXTRA1` — ATTITUDE, `MAV3_POSITION` — GLOBAL_POSITION_INT, `MAV3_RAW_SENS` — RAW_IMU…) в Гц; до 4.7 это были `SRn_*` с нумерацией с нуля (`SR2_EXTRA1` = нынешний `MAV3_EXTRA1`), и значения `SRn_*` при обновлении не переносятся; современный способ — `MAV_CMD_SET_MESSAGE_INTERVAL` (511) от клиента: интервал в мкс (−1 — выключить, 0 — по умолчанию). PX4 — профили `MAV_x_MODE` (Normal/Onboard/OSD…). Порт 921600 бод вмещает ~90 КБ/с: ATTITUDE на 50 Гц + позиция (GLOBAL_POSITION_INT) 10 Гц + RAW_IMU 50 Гц — кадры MAVLink 2 по 40, 40 и 41 байт (payload 28, 28 и 29 байт + 12 байт заголовка и CRC, без подписи) дают ~4.5 КБ/с, запас есть; на 57600 (~5.8 КБ/с при 10 битах на байт) тот же набор занял бы ~77 % порта, а эфир радиомодема ещё и делится полудуплексом и урезается ECC — поэтому там всё, что выше 5–10 Гц, захлёбывается.

### Разобранный пример: надёжная команда
```python
def cmd(m, command, *params, retries=3, timeout=1.0):
    """Send COMMAND_LONG and wait for a matching ACK; retry on timeout; raise on rejection."""
    p = list(params) + [0] * (7 - len(params))
    for _ in range(retries):
        m.mav.command_long_send(m.target_system, m.target_component, command, 0, *p)
        t0 = time.time()
        while time.time() - t0 < timeout:
            ack = m.recv_match(type="COMMAND_ACK", blocking=True, timeout=timeout)
            if ack and ack.command == command:
                if ack.result == mavutil.mavlink.MAV_RESULT_ACCEPTED: return True
                if ack.result == mavutil.mavlink.MAV_RESULT_IN_PROGRESS: t0 = time.time(); continue
                raise RuntimeError(f"cmd {command} rejected: result {ack.result}")
    raise TimeoutError(f"cmd {command}: no ACK")
```
`STATUSTEXT` параллельно объясняет отказ («Arm: …»). MAVSDK делает то же под капотом — но понимать, что внутри, нужно, чтобы читать tlog при разборе.

{{diagram:mav-cmd-ack-flow|Разобранная команда как схема: ждать ACK именно этой команды, IN_PROGRESS — ждать дальше, отказ — исключение с причиной в STATUSTEXT, тишина — повтор, после трёх — TimeoutError.}}

### Место в системе

- **Получает:** байты от транспорта — UART, UDP, радиомодем (`mav-routing`, `link-telemetry-radios`); определения сообщений из XML-диалекта, одинаковые на обеих сторонах (`mav-protocol`).
- **Отдаёт:** телеметрию (`ATTITUDE`, `GLOBAL_POSITION_INT`, `STATUSTEXT`) скриптам и GCS; команды, параметры и уставки GUIDED автопилоту (`ap-companion`); диалог загрузки миссий (`ap-missions`).
- **Если ошибиться здесь:** команда без проверки `COMMAND_ACK` → скрипт считает, что арм или взлёт прошёл, а автопилот отказал по pre-arm; причина лежит в `STATUSTEXT`, диалог разобран в `mav-services`. Потоки выше 5–10 Гц на 57600 → радиомодем захлёбывается, наземка теряет пакеты (`link-telemetry-radios`).

## practice
> **Паспорт лабораторной**
> - **Цель:** на pymavlink в SITL принять телеметрию с заданной частотой, отправить команду с проверкой `COMMAND_ACK`, прочитать и записать параметр и сверить поток с MAVProxy
> - **Оборудование и ПО:** только SITL (ArduPilot Copter), Python и pymavlink, MAVProxy (`mavproxy.py --master=tcp:127.0.0.1:5762`)
> - **Исходные данные:** нет; код — в тексте шагов, подключение `tcp:127.0.0.1:5762`
> - **Шаги:** 1–4 — SITL (телеметрия `ATTITUDE` с запросом интервала, арм и взлёт с подтверждением, параметр `FS_THR_ENABLE`, `watch ATTITUDE` в MAVProxy)
> - **Ожидаемый результат:** измеренная частота `ATTITUDE` по `time_boot_ms`; строки `COMMAND_ACK` и `STATUSTEXT` отказа арма; записанный параметр; сравнение частоты с `watch ATTITUDE`
> - **Критерии зачёта:** частота измерена и лежит в 9.5–10.5 Гц при интервале 100 000 мкс; отказ арма — результат 4 и `Arm:`, успешный арм — 0; `assert` после `PARAM_SET` прошёл; полностью — в «Самопроверке» в конце
> - **Типичные ошибки:** `ATTITUDE` не приходит — команда интервала не дошла, на порту 5762 `MAV2_EXTRA1` равна 0; около 4 Гц — частота, которую MAVProxy запрашивает на порту 5760; команда «выполнилась», а аппарат ничего не сделал — `COMMAND_ACK` не проверен
> - **Безопасность:** код армит и набирает 15 м — только SITL; на реальном аппарате — только на столе со снятыми пропеллерами и без строки `MAV_CMD_NAV_TAKEOFF`; полёт с companion на железе — по `ap-companion`: пилот армит и взлетает вручную

### Шаг 1. Слушать телеметрию
**Что это и что нужно.** Это короткие скрипты на Python, которые разговаривают с автопилотом так же, как наземная станция или компаньон-компьютер, — по MAVLink. Ты запускаешь их на своём компьютере против SITL, симулированного ArduCopter из `ap-sitl`, так что ничего настоящего не двигается. Запусти SITL, как там описано, и оставь его работать: он принимает MAVLink-клиентов на TCP-порту 5762, своём втором последовательном порту, — это и значит `tcp:127.0.0.1:5762` в коде. Один раз поставь библиотеку командой `python3 -m pip install pymavlink` (в Windows `py -m pip install pymavlink`), сохрани блок ниже как `listen.py` и запусти `python3 listen.py` во втором терминале. Если pip отвечает `externally-managed-environment` (Ubuntu 24.04, Raspberry Pi OS Bookworm), сначала сделай в этой папке виртуальное окружение, как в `tools-overview`: `python3 -m venv .venv`, затем `source .venv/bin/activate`, и поставь снова.

**Что он печатает.** Сначала `system 1 component 1`: автопилот ответил своим heartbeat. Потом двадцать строк с креном, тангажом и рысканием аппарата в радианах (0 — горизонт, 0.1 рад — около 6°) или текстовое сообщение полётного контроллера после `FC says:`. Если после первой строки ничего не приходит, смотри шаг 1 в разделе «Что должно получиться и что записать».

```python
from pymavlink import mavutil

m = mavutil.mavlink_connection("tcp:127.0.0.1:5762")
m.wait_heartbeat()
print(f"system {m.target_system} component {m.target_component}")

# ask for ATTITUDE at 10 Hz (interval in microseconds)
m.mav.command_long_send(
    m.target_system, m.target_component,
    mavutil.mavlink.MAV_CMD_SET_MESSAGE_INTERVAL, 0,
    mavutil.mavlink.MAVLINK_MSG_ID_ATTITUDE, 100_000, 0, 0, 0, 0, 0)

for _ in range(20):
    msg = m.recv_match(type=["ATTITUDE", "STATUSTEXT"], blocking=True)
    if msg.get_type() == "ATTITUDE":
        print(f"roll {msg.roll:+.2f} pitch {msg.pitch:+.2f} yaw {msg.yaw:+.2f} rad")
    else:
        print("FC says:", msg.text)
```

### Шаг 2. Команда с подтверждением
Только SITL: этот код армит моторы и набирает 15 м. На реальном аппарате — только на столе со снятыми пропеллерами и без строки `MAV_CMD_NAV_TAKEOFF` (успешный арм крутит моторы на холостых). Полёт с companion на железе — по шагу 3 из `ap-companion`: пилот армит и взлетает вручную, код сам никогда не армит.

**Как запустить.** Допиши этот блок в конец `listen.py` (он пользуется тем же соединением `m`) или положи его в отдельный файл под строки `import`, `mavlink_connection` и `wait_heartbeat` из шага 1, и запусти при работающем SITL. Если всё прошло, увидишь `command 176: result 0`, `command 400: result 0` и `command 22: result 0` (режим, арм, взлёт), а между ними строки `FC says:`, например `Arming motors`: аппарат переходит в GUIDED, армится и набирает 15 м, что видно на карте SITL или в MAVProxy. Если команду отклонили, скрипт печатает причину после `FC says:` и останавливается с `command … rejected: result N`; что значит N, перечислено у шага 2 в разделе «Что должно получиться и что записать». Каждый ACK сверяется с командой, на которую он отвечает: смена режима тоже подтверждается, и скрипт, который берёт первый попавшийся ACK, сообщает об отказе, когда моторы уже крутятся.

```python
import time

def command(m, cmd, *params, timeout=3):
    """Send COMMAND_LONG and wait for the ACK of this very command."""
    m.mav.command_long_send(m.target_system, m.target_component, cmd, 0, *params)
    end = time.time() + timeout
    while time.time() < end:
        msg = m.recv_match(type=["COMMAND_ACK", "STATUSTEXT"], blocking=True, timeout=0.5)
        if msg is None:
            continue
        if msg.get_type() == "STATUSTEXT":
            print("FC says:", msg.text)
        elif msg.command == cmd and msg.result != mavutil.mavlink.MAV_RESULT_IN_PROGRESS:
            print(f"command {cmd}: result {msg.result}")
            if msg.result != mavutil.mavlink.MAV_RESULT_ACCEPTED:
                for _ in range(5):                      # the reason comes after the ACK
                    text = m.recv_match(type="STATUSTEXT", blocking=True, timeout=0.5)
                    if text:
                        print("FC says:", text.text)
                raise RuntimeError(f"command {cmd} rejected: result {msg.result}")
            return
    raise RuntimeError(f"no ACK for {cmd}: the vehicle may still have done it, check its state")

command(m, mavutil.mavlink.MAV_CMD_DO_SET_MODE,
        mavutil.mavlink.MAV_MODE_FLAG_CUSTOM_MODE_ENABLED, m.mode_mapping()["GUIDED"], 0, 0, 0, 0, 0)
command(m, mavutil.mavlink.MAV_CMD_COMPONENT_ARM_DISARM, 1, 0, 0, 0, 0, 0, 0)
command(m, mavutil.mavlink.MAV_CMD_NAV_TAKEOFF, 0, 0, 0, 0, 0, 0, 15)
```

### Шаг 3. Параметры
```python
def param_value(m, name, timeout=3):
    """Wait for the PARAM_VALUE of this very parameter."""
    end = time.time() + timeout
    while time.time() < end:
        p = m.recv_match(type="PARAM_VALUE", blocking=True, timeout=0.5)
        if p and p.param_id == name:
            return p
    raise RuntimeError(f"no PARAM_VALUE for {name}")

m.mav.param_request_read_send(m.target_system, m.target_component, b"FS_THR_ENABLE", -1)
p = param_value(m, "FS_THR_ENABLE")
print(p.param_id, p.param_value)
```

**Что он печатает.** Имя `FS_THR_ENABLE` и его текущее значение. MAVLink передаёт любой параметр как дробное число, поэтому целая настройка печатается, например, как `1.0`. Допиши этот блок в тот же скрипт, что и остальные: ему нужно соединение `m`.

### Шаг 4. Прослушать эфир
**Что такое MAVProxy.** Наземная станция, которая работает в терминале. Если `sim_vehicle.py` её ещё не поставил, поставь командой `python3 -m pip install MAVProxy`.

Запусти `mavproxy.py --master=tcp:127.0.0.1:5762` и команду `watch ATTITUDE`: видно живой поток сообщений. Это лучший способ понять, что именно летает по линии, прежде чем писать код.

### Что должно получиться и что записать
- **Шаг 1.** В SITL первый heartbeat приходит от системы 1, компонента 1 (автопилот). Частоту не принимай на веру — измерь: собери 50 сообщений `ATTITUDE` и раздели число интервалов (49) на разницу `time_boot_ms` первого и последнего (в секундах). Ожидаемо 9.5–10.5 Гц при интервале 100 000 мкс. Если `ATTITUDE` не приходит вовсе, команда интервала не дошла: на порту 5762 у Copter частота по умолчанию (`MAV2_EXTRA1`; до 4.7 — `SR1_EXTRA1`) равна 0. Около 4 Гц — это частота, которую MAVProxy сам запрашивает на своём порту 5760.
- **Шаг 2.** Запусти скрипт сразу после старта SITL, пока EKF не сошёлся. Придёт `COMMAND_ACK` с результатом 4 (`MAV_RESULT_FAILED`), а причина — в `STATUSTEXT` с префиксом `Arm:` (строки `PreArm:` шлёт фоновая проверка, см. `ap-quick-prearm`). Запиши обе строки: так выглядит отказ, который код обязан обработать. Коды результата: 0 — принято, 1 — временно отклонено, 2 — запрещено, 3 — не поддерживается, 4 — ошибка, 5 — выполняется.
- **Шаг 3.** Запись параметра — это `PARAM_SET` и ответный `PARAM_VALUE` с новым значением. Пока ответ не пришёл, параметр не записан:

```python
m.mav.param_set_send(m.target_system, m.target_component, b"FS_THR_ENABLE", 1,
                     mavutil.mavlink.MAV_PARAM_TYPE_REAL32)
p = param_value(m, "FS_THR_ENABLE")
assert p.param_value == 1, p
```

- **Шаг 4.** В `watch ATTITUDE` видна частота и живые углы. Сравни её с измеренной в шаге 1. В полёте из модуля «SITL» углы меняются на каждом манёвре — так проверяется, что поток живой, а не застывший.

Самопроверка: лабораторная выполнена, когда частота `ATTITUDE` измерена (а не задана) и лежит в 9.5–10.5 Гц, отказ арма дал `COMMAND_ACK` с результатом 4 и `STATUSTEXT` с префиксом `Arm:`, а успешный арм — результат 0, параметр записан с проверкой ответа `PARAM_VALUE` (`assert` из шага 3 прошёл), а частота в `watch ATTITUDE` в MAVProxy сходится с измеренной в шаге 1.

## diagnostics
- **Симптом:** `wait_heartbeat()` не возвращается
  - Возможная причина: неверный адрес/порт, не тот диалект, скорость UART.
  - Что сделать: проверить порт, baud (57600 или 115200 на телеметрии), что SITL запущен.
- **Симптом:** команда «выполнилась», а аппарат ничего не сделал
  - Возможная причина: `COMMAND_ACK` не проверен, команда отклонена.
  - Что сделать: читать ACK и `STATUSTEXT`.
- **Симптом:** телеметрия приходит редко
  - Возможная причина: интервалы потоков по умолчанию.
  - Что сделать: `MAV_CMD_SET_MESSAGE_INTERVAL` для нужных сообщений.
- **Симптом:** CRC-ошибки, сообщения «unknown»
  - Возможная причина: разные версии определений на двух сторонах.
  - Что сделать: обновить pymavlink/MAVSDK, использовать тот же диалект (ardupilotmega).

## references
- MAVLink Developer Guide | https://mavlink.io/en/ | primary | A
- MAVLink common message set | https://mavlink.io/en/messages/common.html | primary | A
- pymavlink — source code (GitHub) | https://github.com/ArduPilot/pymavlink | primary | A
- MAVSDK — Documentation | https://mavsdk.mavlink.io/main/en/ | primary | A
- MAVLink Interface — ArduPilot Dev | https://ardupilot.org/dev/docs/mavlink-basics.html | primary | A

## checklist
- Понимаю system_id / component_id и heartbeat
- Каждая команда проверяется по `COMMAND_ACK`
- Умею запросить телеметрию с нужной частотой
- Читаю и пишу параметры из кода
- Знаю, когда брать pymavlink, а когда MAVSDK

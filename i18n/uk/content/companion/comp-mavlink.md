---
id: comp-mavlink
title: "MAVLink і MAVSDK"
level: L2
readingTime: 30 хв
firmware: MAVLink 2 · ArduPilot 4.7 (звірено з 4.7.3)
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
MAVLink — мова, якою польотний контролер говорить із наземною станцією, бортовим комп'ютером, телеметрією і твоїми скриптами. Усе, що ти робив у SITL через pymavlink, — це MAVLink. Модуль розбирає протокол на рівні, достатньому, щоб писати власні клієнти: структуру пакета, систему й компонент, heartbeat, команди з підтвердженням, параметри, потоки телеметрії. Два інструменти на вибір: pymavlink (низький рівень, усе видно) і MAVSDK (високорівневий API).

## theory
### Пакет
MAVLink 2 — бінарний протокол поверх UART, UDP або TCP. Пакет: стартовий байт `0xFD`, довжина, прапорці, порядковий номер, `system_id`, `component_id`, трибайтовий ID повідомлення, корисне навантаження, CRC. Контрольна сума включає «сіль» з опису повідомлення, тому обидві сторони зобов'язані використовувати однакові визначення (діалект). Повідомлення описано в XML: `common.xml` — загальні, `ardupilotmega.xml` — розширення ArduPilot. З XML генеруються бібліотеки для C, Python та інших мов.

### Система і компонент
`system_id` — апарат (типово 1), `component_id` — що всередині: автопілот (1), камера, гімбал, бортовий комп'ютер. GCS зазвичай система 255. Команди адресуються парі система+компонент; бортовий комп'ютер — це окремий компонент тієї самої системи.

### Heartbeat
`HEARTBEAT` (ID 0) раз на секунду від кожного учасника:
- тип апарата
- автопілот
- режим
- стан арму
Поки немає heartbeat, немає і зв'язку — тому будь-який клієнт починається з `wait_heartbeat()`. Відсутність heartbeat від GCS довше за таймаут — це GCS-failsafe.

### Основні повідомлення
- Телеметрія від апарата: `SYS_STATUS` (1), `ATTITUDE` (30), `GLOBAL_POSITION_INT` (33), `RC_CHANNELS` (65), `BATTERY_STATUS` (147), `STATUSTEXT` (253 — текстові повідомлення, зокрема pre-arm).
- Команди: `COMMAND_LONG` (76) з кодом `MAV_CMD_*` і сімома параметрами; відповідь — `COMMAND_ACK` (77) з результатом. Приклади кодів: `MAV_CMD_COMPONENT_ARM_DISARM` (400), `MAV_CMD_NAV_TAKEOFF` (22), `MAV_CMD_DO_SET_MODE` (176).
- Частота потоків: `MAV_CMD_SET_MESSAGE_INTERVAL` (511) — попросити конкретне повідомлення з потрібним інтервалом; `MAV_CMD_REQUEST_MESSAGE` (512) — один раз.
- Параметри: `PARAM_REQUEST_READ` (20) → `PARAM_VALUE` (22); запис `PARAM_SET` (23), підтвердження тим самим `PARAM_VALUE`.
- Керування в GUIDED: `SET_POSITION_TARGET_LOCAL_NED` (84) і `SET_POSITION_TARGET_GLOBAL_INT` (86) — ціль за позицією або швидкістю; основа offboard-керування з companion.
- Місії: `MISSION_COUNT` (44), `MISSION_ITEM_INT` (73), `MISSION_REQUEST_INT` (51; ArduPilot 4.7 під час приймання місії надсилає `MISSION_REQUEST` (40) і приймає у відповідь `MISSION_ITEM_INT`), `MISSION_ACK` (47) — діалог із модуля про місії.

### Правило підтверджень
Команда без перевірки `COMMAND_ACK` — це надія, а не керування. Результат `MAV_RESULT_ACCEPTED` (0) означає «прийнято»; 5 (`IN_PROGRESS`) — «ще виконується, чекай»; решта кодів — відмова, і її причина зазвичай приходить у `STATUSTEXT`.

### pymavlink проти MAVSDK
- **pymavlink** — тонка обгортка над протоколом: бачиш кожне повідомлення, підходить для навчання, діагностики й нестандартних речей. Код багатослівний.
- **MAVSDK** (C++, Python) — високорівневі дії: `arm()`, `takeoff()`, `goto_location()`, підписки на телеметрію. Швидше писати застосунки, менше видно зсередини. Історично ближчий до PX4, але з ArduPilot працює.

### Кадр MAVLink 2 побайтово
`FD | len | incompat_flags | compat_flags | seq | sysid | compid | msgid(3) | payload(len) | crc(2) | [signature(13)]`. `incompat_flags` біт 0 — пакет підписано; підпис — перші 48 біт SHA-256 від (секретний ключ + заголовок + payload + CRC + link_id + timestamp), не HMAC (захист від підміни команд відкритим радіоканалом — ключ задається в Mission Planner/QGC і передається автопілоту повідомленням `SETUP_SIGNING`). CRC-16/MCRF4XX по кадру + байт `CRC_EXTRA` повідомлення (з XML) — невідповідність діалектів = «мовчання». Payload стискається обрізанням нульових байтів у кінці (тому `len` менший за розмір структури). Параметри в `PARAM_VALUE` — завжди float (32 біт), цілі ArduPilot передає приведенням до float (C-cast), PX4 — побайтово; тип значення — у `param_type` (`MAV_PARAM_TYPE`), на чому легко спіткнутися в pymavlink.

{{diagram:mavlink2-frame|Кадр MAVLink 2: заголовок, ідентифікатори системи й компонента, корисне навантаження, CRC з CRC_EXTRA, необов'язковий підпис.}}

### Потоки телеметрії: хто задає частоту
ArduPilot надсилає потоки за параметрами `MAVn_*` MAVLink-каналу (`MAV3_EXTRA1` — ATTITUDE, `MAV3_POSITION` — GLOBAL_POSITION_INT, `MAV3_RAW_SENS` — RAW_IMU…) у Гц; до 4.7 це були `SRn_*` з нумерацією від нуля (`SR2_EXTRA1` = нинішній `MAV3_EXTRA1`), і значення `SRn_*` під час оновлення не переносяться; сучасний спосіб — `MAV_CMD_SET_MESSAGE_INTERVAL` (511) від клієнта: інтервал у мкс (−1 — вимкнути, 0 — типовий). PX4 — профілі `MAV_x_MODE` (Normal/Onboard/OSD…). Порт 921600 бод вміщує ~90 КБ/с: ATTITUDE на 50 Гц + позиція (GLOBAL_POSITION_INT) 10 Гц + RAW_IMU 50 Гц — кадри MAVLink 2 по 40, 40 і 41 байт (payload 28, 28 і 29 байт + 12 байт заголовка і CRC, без підпису) дають ~4.5 КБ/с, запас є; на 57600 (~5.8 КБ/с при 10 бітах на байт) той самий набір зайняв би ~77 % порту, а ефір радіомодема ще й ділиться напівдуплексом і урізається ECC — тому там усе, що вище 5–10 Гц, захлинається.

### Розібраний приклад: надійна команда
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
`STATUSTEXT` паралельно пояснює відмову («Arm: …»). MAVSDK робить те саме під капотом — але розуміти, що всередині, потрібно, щоб читати tlog під час розбору.

{{diagram:mav-cmd-ack-flow|Розібрана команда як схема: чекати ACK саме цієї команди, IN_PROGRESS — чекати далі, відмова — виняток із причиною в STATUSTEXT, тиша — повтор, після трьох — TimeoutError.}}

### Місце в системі

- **Отримує:** байти від транспорту — UART, UDP, радіомодем (`mav-routing`, `link-telemetry-radios`); визначення повідомлень з XML-діалекту, однакові на обох сторонах (`mav-protocol`).
- **Віддає:** телеметрію (`ATTITUDE`, `GLOBAL_POSITION_INT`, `STATUSTEXT`) скриптам і GCS; команди, параметри й уставки GUIDED автопілоту (`ap-companion`); діалог завантаження місій (`ap-missions`).
- **Якщо помилитися тут:** команда без перевірки `COMMAND_ACK` → скрипт вважає, що арм чи зліт пройшов, а автопілот відмовив через pre-arm; причина лежить у `STATUSTEXT`, діалог розібрано в `mav-services`. Потоки вище 5–10 Гц на 57600 → радіомодем захлинається, наземна станція втрачає пакети (`link-telemetry-radios`).

## practice
> **Паспорт лабораторної**
> - **Мета:** на pymavlink у SITL прийняти телеметрію із заданою частотою, надіслати команду з перевіркою `COMMAND_ACK`, прочитати й записати параметр і звірити потік із MAVProxy
> - **Обладнання і ПЗ:** лише SITL (ArduPilot Copter), Python і pymavlink, MAVProxy (`mavproxy.py --master=tcp:127.0.0.1:5762`)
> - **Вихідні дані:** немає; код — у тексті кроків, підключення `tcp:127.0.0.1:5762`
> - **Кроки:** 1–4 — SITL (телеметрія `ATTITUDE` із запитом інтервалу, арм і зліт із підтвердженням, параметр `FS_THR_ENABLE`, `watch ATTITUDE` у MAVProxy)
> - **Очікуваний результат:** виміряна частота `ATTITUDE` за `time_boot_ms`; рядки `COMMAND_ACK` і `STATUSTEXT` відмови арму; записаний параметр; порівняння частоти з `watch ATTITUDE`
> - **Критерії зарахування:** частоту виміряно, і вона лежить у межах 9.5–10.5 Гц при інтервалі 100 000 мкс; відмова арму — результат 4 і `Arm:`, успішний арм — 0; `assert` після `PARAM_SET` пройшов; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** `ATTITUDE` не приходить — команда інтервалу не дійшла, на порту 5762 `MAV2_EXTRA1` дорівнює 0; близько 4 Гц — частота, яку MAVProxy запитує на порту 5760; команда «виконалася», а апарат нічого не зробив — `COMMAND_ACK` не перевірено
> - **Безпека:** код армить і набирає 15 м — лише SITL; на реальному апараті — лише на столі зі знятими пропелерами і без рядка `MAV_CMD_NAV_TAKEOFF`; політ із companion на залізі — за `ap-companion`: пілот армить і злітає вручну

### Крок 1. Слухати телеметрію
**Що це і що потрібно.** Це короткі скрипти на Python, які розмовляють з автопілотом так само, як наземна станція або компаньйон-комп'ютер, — по MAVLink. Ти запускаєш їх на своєму комп'ютері проти SITL, симульованого ArduCopter з `ap-sitl`, тож нічого справжнього не рухається. Запусти SITL, як там описано, і залиш його працювати: він приймає MAVLink-клієнтів на TCP-порту 5762, своєму другому послідовному порту, — це й означає `tcp:127.0.0.1:5762` у коді. Один раз постав бібліотеку командою `python3 -m pip install pymavlink` (у Windows `py -m pip install pymavlink`), збережи блок нижче як `listen.py` і запусти `python3 listen.py` у другому терміналі. Якщо pip відповідає `externally-managed-environment` (Ubuntu 24.04, Raspberry Pi OS Bookworm), спочатку зроби в цій теці віртуальне оточення, як у `tools-overview`: `python3 -m venv .venv`, потім `source .venv/bin/activate`, і постав знову.

**Що він друкує.** Спершу `system 1 component 1`: автопілот відповів своїм heartbeat. Потім двадцять рядків із креном, тангажем і рисканням апарата в радіанах (0 — горизонт, 0.1 рад — близько 6°) або текстове повідомлення польотного контролера після `FC says:`. Якщо після першого рядка нічого не приходить, дивись крок 1 у розділі «Що має вийти і що записати».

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

### Крок 2. Команда з підтвердженням
Лише SITL: цей код армить мотори й набирає 15 м. На реальному апараті — лише на столі зі знятими пропелерами і без рядка `MAV_CMD_NAV_TAKEOFF` (успішний арм крутить мотори на холостому ходу). Політ із companion на залізі — за кроком 3 з `ap-companion`: пілот армить і злітає вручну, код сам ніколи не армить.

**Як запустити.** Допиши цей блок у кінець `listen.py` (він користується тим самим з'єднанням `m`) або поклади його в окремий файл під рядки `import`, `mavlink_connection` і `wait_heartbeat` із кроку 1, і запусти при працюючому SITL. Якщо все пройшло, побачиш `command 176: result 0`, `command 400: result 0` і `command 22: result 0` (режим, арм, зліт), а між ними рядки `FC says:`, наприклад `Arming motors`: апарат переходить у GUIDED, армиться й набирає 15 м, що видно на мапі SITL або в MAVProxy. Якщо команду відхилили, скрипт друкує причину після `FC says:` і зупиняється з `command … rejected: result N`; що означає N, перелічено біля кроку 2 у розділі «Що має вийти і що записати». Кожен ACK звіряється з командою, на яку він відповідає: зміна режиму теж підтверджується, і скрипт, який бере перший-ліпший ACK, повідомляє про відмову, коли мотори вже крутяться.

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

### Крок 3. Параметри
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

**Що він друкує.** Ім'я `FS_THR_ENABLE` і його поточне значення. MAVLink передає будь-який параметр як дробове число, тому ціле налаштування друкується, наприклад, як `1.0`. Допиши цей блок у той самий скрипт, що й решту: йому потрібне з'єднання `m`.

### Крок 4. Прослухати ефір
**Що таке MAVProxy.** Наземна станція, яка працює в терміналі. Якщо `sim_vehicle.py` її ще не поставив, постав командою `python3 -m pip install MAVProxy`.

Запусти `mavproxy.py --master=tcp:127.0.0.1:5762` і команду `watch ATTITUDE`: видно живий потік повідомлень. Це найкращий спосіб зрозуміти, що саме літає лінією, перш ніж писати код.

### Що має вийти і що записати
- **Крок 1.** У SITL перший heartbeat приходить від системи 1, компонента 1 (автопілот). Частоту не бери на віру — виміряй: збери 50 повідомлень `ATTITUDE` і поділи кількість інтервалів (49) на різницю `time_boot_ms` першого й останнього (у секундах). Очікувано 9.5–10.5 Гц при інтервалі 100 000 мкс. Якщо `ATTITUDE` не приходить зовсім, команда інтервалу не дійшла: на порту 5762 у Copter типова частота (`MAV2_EXTRA1`; до 4.7 — `SR1_EXTRA1`) дорівнює 0. Близько 4 Гц — це частота, яку MAVProxy сам запитує на своєму порту 5760.
- **Крок 2.** Запусти скрипт одразу після старту SITL, поки EKF не зійшовся. Прийде `COMMAND_ACK` з результатом 4 (`MAV_RESULT_FAILED`), а причина — у `STATUSTEXT` з префіксом `Arm:` (рядки `PreArm:` надсилає фонова перевірка, див. `ap-quick-prearm`). Запиши обидва рядки: так виглядає відмова, яку код зобов'язаний обробити. Коди результату: 0 — прийнято, 1 — тимчасово відхилено, 2 — заборонено, 3 — не підтримується, 4 — помилка, 5 — виконується.
- **Крок 3.** Запис параметра — це `PARAM_SET` і `PARAM_VALUE` у відповідь з новим значенням. Поки відповідь не прийшла, параметр не записано:

```python
m.mav.param_set_send(m.target_system, m.target_component, b"FS_THR_ENABLE", 1,
                     mavutil.mavlink.MAV_PARAM_TYPE_REAL32)
p = param_value(m, "FS_THR_ENABLE")
assert p.param_value == 1, p
```

- **Крок 4.** У `watch ATTITUDE` видно частоту й живі кути. Порівняй її з виміряною в кроці 1. У польоті з модуля «SITL» кути змінюються на кожному маневрі — так перевіряється, що потік живий, а не застиглий.

Самоперевірка: лабораторну виконано, коли частоту `ATTITUDE` виміряно (а не задано) і вона лежить у межах 9.5–10.5 Гц, відмова арму дала `COMMAND_ACK` з результатом 4 і `STATUSTEXT` з префіксом `Arm:`, а успішний арм — результат 0, параметр записано з перевіркою відповіді `PARAM_VALUE` (`assert` із кроку 3 пройшов), а частота у `watch ATTITUDE` у MAVProxy збігається з виміряною в кроці 1.

## diagnostics
- **Симптом:** `wait_heartbeat()` не повертається
  - Можлива причина: неправильна адреса/порт, не той діалект, швидкість UART.
  - Що зробити: перевірити порт, baud (57600 або 115200 на телеметрії), що SITL запущено.
- **Симптом:** команда «виконалася», а апарат нічого не зробив
  - Можлива причина: `COMMAND_ACK` не перевірено, команду відхилено.
  - Що зробити: читати ACK і `STATUSTEXT`.
- **Симптом:** телеметрія приходить рідко
  - Можлива причина: типові інтервали потоків.
  - Що зробити: `MAV_CMD_SET_MESSAGE_INTERVAL` для потрібних повідомлень.
- **Симптом:** CRC-помилки, повідомлення «unknown»
  - Можлива причина: різні версії визначень на двох сторонах.
  - Що зробити: оновити pymavlink/MAVSDK, використовувати той самий діалект (ardupilotmega).

## references
- MAVLink Developer Guide | https://mavlink.io/en/ | primary | A
- MAVLink common message set | https://mavlink.io/en/messages/common.html | primary | A
- pymavlink — source code (GitHub) | https://github.com/ArduPilot/pymavlink | primary | A
- MAVSDK — Documentation | https://mavsdk.mavlink.io/main/en/ | primary | A
- MAVLink Interface — ArduPilot Dev | https://ardupilot.org/dev/docs/mavlink-basics.html | primary | A

## checklist
- Розумію system_id / component_id і heartbeat
- Кожна команда перевіряється за `COMMAND_ACK`
- Умію запитати телеметрію з потрібною частотою
- Читаю й пишу параметри з коду
- Знаю, коли брати pymavlink, а коли MAVSDK

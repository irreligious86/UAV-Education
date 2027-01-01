---
id: px4-companion-jetson
title: "PX4 + Jetson Orin: companion через UART, MAVLink і uXRCE-DDS"
level: L3
readingTime: 45 хв
firmware: PX4 1.18 (звірено з вихідним кодом v1.17.0; відмінності 1.18.0 за параметрами позначено, розрахунок каналу — за топіками 1.17.0) · JetPack 7.2.2 (Jetson Linux 39.2.2, Ubuntu 24.04) / JetPack 6.2.x (Ubuntu 22.04)
status: published
added: 2026-03-23
tags:
  - Jetson
  - companion
  - uXRCE-DDS
  - offboard
related:
  - comp-intro
  - px4-ros2
  - per-cv
  - per-edge-ml
next:
  - per-cv
source: i18n/en/content/px4/px4-companion-jetson.md
source_hash: 2be0c60a9232
---

## summary
Jetson Orin Nano/NX — стандартний companion для зору на PX4: CUDA і TensorRT у 7–40 Вт. Модуль збирає зв'язку повністю: ролі та межа відповідальності, вибір JetPack і ROS 2 під одну Ubuntu (станом на листопад 2026 — JetPack 7.2.2 на Ubuntu 24.04 підтримує все сімейство Orin), режими потужності та Super Mode, живлення і тепло, фізичне підключення до TELEM2, як **знайти** правильний UART на своїй версії JetPack (ім'я пристрою в різних версій різне), два канали зв'язку — MAVLink і uXRCE-DDS — з параметрами PX4, пропускною здатністю та перевіркою, автозапуск агента через systemd, бюджет затримки ланцюжка «камера → команда». Лабораторна починається з розрахунку бюджету каналу і живлення (скрипт, запускається на будь-якому комп'ютері), потім — підключення і вимірювання на залізі. Перше покоління Jetson Nano знято з підтримки (JetPack 4, Ubuntu 18.04) — для нових проєктів його не беруть.

## theory
### Ролі та межа
Pixhawk (PX4) — стабілізація, EKF, failsafe, місії; Jetson — зір, планування, ROS 2, мережа. Межа та сама, що в модулі «Companion: роль і межі»: без Jetson апарат зобов'язаний летіти й повертатися, а втрату companion в offboard обробляє failsafe PX4 (`COM_OF_LOSS_T`, `COM_OBL_RC_ACT`), а не надія. PX4 стежить за companion і другим способом: якщо через MAVLink перестав надходити HEARTBEAT від компонента типу «onboard controller», через 5 с (до 1.18 — `COM_OBC_LOSS_T`, типово 5 с) commander пише «Connection to mission computer lost». Якщо зв'язок лише через uXRCE-DDS, такого HEARTBEAT немає, і повідомлення не буде. Це лише попередження, дії немає (`Commander.cpp`, v1.17.0 і v1.18.0) — реакцію задає offboard-failsafe. У 1.18 таймаут параметром не задається: 5 с зашито в коді, `COM_OBC_LOSS_T` видалено.

### Який Jetson і яка система
| Плата | Режими потужності: початкові → Super (`nvpmodel`) | INT8 sparse, TOPS: початково → Super | Що дає |
|---|---|---|---|
| Orin Nano 4 ГБ | 7, 10 Вт → 7 (або 10), 25 Вт, MAXN SUPER | 20 → 34 | мінімальний детектор |
| Orin Nano 8 ГБ | 7, 15 Вт → 15, 25 Вт, MAXN SUPER | 40 → 67 | основний вибір для детекції та трекінгу |
| Orin NX 8 ГБ | 10, 15, 20 Вт, MAXN → +40 Вт, MAXN SUPER | 70 → 117 | той самий форм-фактор модуля, удвічі більше обчислень |
| Orin NX 16 ГБ | 10, 15, 25 Вт, MAXN → +40 Вт, MAXN SUPER | 100 → 157 | кілька моделей одночасно |
| Jetson Nano (2019) | знято з підтримки, JetPack 4 | — | не для нових проєктів |

Цифри режимів і TOPS — з анонсу Super Mode NVIDIA (JetPack 6.2, січень 2025). Для Orin Nano 4 ГБ анонс суперечить сам собі (10 або 7 Вт у нижньому режимі Super) — дивися список на своїй платі: `grep 'POWER_MODEL ID' /etc/nvpmodel.conf`. TOPS — пікові розріджені INT8; реальна швидкість моделі — у `per-edge-ml` і `comp-jetson-nano`.

Версія JetPack визначає Ubuntu, а отже й дистрибутив ROS 2. Станом на листопад 2026 поточний — JetPack 7.2.2 (Jetson Linux 39.2.2): Ubuntu 24.04, ядро 6.8, CUDA 13.2.2, підтримує Thor і все сімейство Orin; йому відповідає ROS 2 Jazzy та агент Micro XRCE-DDS v2.4.3. Попередня лінія — JetPack 6.2.x на Ubuntu 22.04 з ROS 2 Humble та агентом v2.4.2. Документація PX4 1.17 називає рекомендованою платформою Humble на 22.04, але Jazzy в ній теж описано (таблиця версій агента). Правило: обирай пару «JetPack — ROS 2» за однією Ubuntu і не став ROS 2 «не своєї» Ubuntu — це шлях до збирання з вихідного коду і вічних проблем із залежностями. Новий проєкт на Orin — JetPack 7.2.x + Jazzy; наявний стек на Humble переносити заради одного Jetson сенсу немає.

Дві пастки JetPack 7.2.x для Orin Nano devkit. SD-образу більше немає — система ставиться з ISO-образу або з x86-хоста. ISO версії 7.2 не переводив плату в Super (відповідь інженера NVIDIA на форумі, червень 2026); з 7.2.1 (серпень 2026) ISO ставить конфігурацію Super типово. У плат без неї — зокрема тих, що продаються як Super Developer Kit, — у списку режимів лишаються 7 і 15 Вт, а режим, виставлений вручну через `nvpmodel`, після перезавантаження відкочується на 15 Вт. Ознака — у `/etc/nv_boot_control.conf` немає суфікса `-super`. Лікується встановленням з ISO 7.2.1 або новішого чи перепрошиванням з x86-хоста з конфігурацією `jetson-orin-nano-devkit-super`; перевірка — у виводі `grep 'POWER_MODEL ID' /etc/nvpmodel.conf` є MAXN_SUPER (`nvpmodel -q` друкує лише поточний режим).

### Живлення і тепло
- Jetson — **окремий** BEC або DC-DC від силової шини із запасом за потужністю, не від польотного контролера; спільна земля з Pixhawk. Струм з боку батареї I = P / (η·U_min). Приклад лабораторної: модуль у режимі 25 Вт плюс 5 Вт на несучу плату і камеру, ККД 0.9: на 4S при 13.2 В (3.3 В на елемент) — 2.53 А, на 6S при 19.8 В — 1.68 А; перетворювач беруть на 1.5 × 30 = 45 Вт (орієнтир курсу, як для BEC в `el-power-design`). Вхідний діапазон несучої плати дивися в її документації: devkit і сторонні плати відрізняються.
- Режим потужності: `sudo nvpmodel -q` показує поточний, `nvpmodel -m <N>` перемикає (номери режимів залежать від модуля й описані в `/etc/nvpmodel.conf`); `jetson_clocks` фіксує частоти (стабільна затримка ціною енергії). Режим — це стеля частот, а не гарантія: при перегріві частоти знизяться і в MAXN.
- Тепло: у закритому корпусі без обдуву Orin тротлить через кілька хвилин, і затримка детекції росте вдвічі (модуль «ML на борту»). Радіатор із вентилятором або обдув від пропів, `tegrastats --interval 1000 --logfile tegra.log` у лозі польоту: у рядку видно навантаження і частоти CPU та GPU (`GR3D_FREQ`), температури вузлів і потужність на шинах. Тротлінг має вигляд падіння частоти GPU за того самого навантаження і температури біля верхньої межі.

### Фізичне підключення
- **UART (рекомендовано для польоту)**: TELEM2 Pixhawk — TX, RX, GND; Jetson — піни 8 (TX) і 10 (RX) 40-пінової гребінки, земля на пін 6. TX↔RX перехресно. Логіка 3.3 В з обох боків; **5 В із роз'єму TELEM2 до Jetson не підключати**.
- **Ім'я пристрою залежить від плати і JetPack**: на Orin цей UART буває `/dev/ttyTHS0` або `/dev/ttyTHS1`, на старому Nano — `/dev/ttyTHS1`; налагоджувальна консоль Orin — `/dev/ttyTCU0`. Не вір статті — перевір петлею (практика, крок 2).
- **Ethernet** (Pixhawk 6X, 6X Pro та ін.): MAVLink і uXRCE-DDS через UDP, без обмеження швидкості UART — найкращий варіант, якщо є. На `px4/fmu-v6x` PX4 1.17 типово ставить `MAV_2_CONFIG` = 1000 (Ethernet, `rc.board_defaults`; там само `MAV_2_MODE` = 0 Normal — для companion постав 2 Onboard).
- **USB** — для стенда; у польоті USB-з'єднання ненадійне: вібрація роз'єму і перезапуск енумерації обривають зв'язок.

### Два канали зв'язку
1. **MAVLink** (MAVSDK, pymavlink, MAVROS): `MAV_1_CONFIG = TELEM2` (102), `MAV_1_MODE = Onboard` (набір потоків для companion), `SER_TEL2_BAUD = 921600`. Типово другий екземпляр MAVLink вимкнено (економія ОЗП, коментар у `src/modules/mavlink/module.yaml`), а `MAV_1_MODE` уже дорівнює 2 — Onboard. `MAV_1_RATE` = 0 означає «половина теоретичної смуги»: baud/20 = 46 080 байт/с при 921600. Плюс: стандарт, той самий код працює з ArduPilot; мінус: обмежений набір даних і частот.
2. **uXRCE-DDS**: `UXRCE_DDS_CFG = TELEM2` (102), та сама швидкість, MAVLink на цьому порту вимкнено (`MAV_1_CONFIG = Disabled` або перенесено на інший порт). На Jetson — `MicroXRCEAgent serial --dev <порт> -b 921600`; топіки `/fmu/out/*`, `/fmu/in/*` з `px4_msgs` **тієї самої версії**, що й прошивка (повідомлення версіонуються: у 1.17 у частини топіків суфікс `_v1` — `vehicle_status_v1`, `vehicle_local_position_v1`, `battery_status_v1`; у 1.16 — лише у `vehicle_status`, у 1.15 суфіксів немає; у 1.18 — уже `vehicle_status_v4`). Плюс: внутрішні топіки PX4 з малою затримкою; мінус: лише PX4, версії мають збігатися.

На одному порту живе щось одне. Потрібні обидва — MAVLink на TELEM1/USB/Ethernet, DDS на TELEM2. Через Ethernet обидва живуть на одному кабелі, але на різних UDP-портах: `MAV_2_CONFIG` = 1000 для MAVLink і `UXRCE_DDS_CFG` = 1000 для DDS. Адреса самого Pixhawk лежить у `/fs/microsd/net.cfg` (записується з консолі, розділ Ethernet Setup у документації PX4); для companion документація PX4 ставить `MAV_2_UDP_PRT` і `MAV_2_REMOTE_PRT` = 14540 і `MAV_2_MODE` = 2. Адресу агента клієнт бере з `UXRCE_DDS_AG_IP` — це IPv4, записаний як знакове 32-бітне ціле (192.168.1.2 → −1062731518, 127.0.0.1 → 2130706433 — типове значення), порт — `UXRCE_DDS_PRT` (8888).

### Пропускна здатність каналу
UART 8N1 переносить байт за 10 біт: 921600 бод — 92 160 байт/с, 3 000 000 бод (межа ключа `-b` в `uxrce_dds_client`) — 300 000 байт/с. Клієнт DDS шле всі вихідні топіки своєї збірки, незалежно від підписників; за розрахунком модуля `px4-ros2` усі 27 вихідних топіків PX4 1.17.0 на своїх межах частоти дають 107 495 байт/с (верхня оцінка), тобто 117 % від 921600 і 36 % від 3 Мбод. У 1.18.0 топіків 31, а типові частоти вищі — до 198 077 байт/с: 215 % від 921600, 132 % від 1.5 Мбод і 66 % від 3 Мбод, тому на 1.18 бери 3 Мбод, Ethernet або урізаний список топіків. Підмножина, яка зазвичай потрібна вузлу (`vehicle_odometry`, `vehicle_local_position_v1`, `vehicle_status_v1`, `timesync_status`), — 26 835 байт/с, 29 % від 921600. Реальна частота частини топіків нижча за межу, тому справжнє навантаження показує `Payload tx` в `uxrce_dds_client status` — але лише дані CDR, без заголовків (до ~23 байт на семпл; за всіх топіків на межах ~78 900 байт/с замість до 107 495 по проводу). Тримай `Payload tx` нижче ~50 % ємності (орієнтир курсу: із заголовками це близько 70 % лінії; при 921600 — нижче ~46 000 байт/с). Час на передавання одного кадру уставки — t = 10·N / baud: `TrajectorySetpoint` (64 байти CDR плюс ~23 байти заголовків) при 921600 — 0.94 мс, при 3 Мбод — 0.29 мс. Саме передавання майже нічого не коштує в бюджеті затримки; дорого обходиться черга, коли канал перевантажено.

{{diagram:jetson-link-choice|Ethernet знімає питання смуги; на UART DDS з усіма топіками не вміщується в 921600 (117 %), тому або 3 Мбод і контроль Payload tx, або MAVLink, а два протоколи — на різних портах.}}

### Розібраний приклад: бюджет затримки
Камера CSI 60 кадр/с (до 16 мс до готового кадру) → TensorRT YOLO-nano FP16 ~12 мс → трекер 2 мс → DDS через UART 921600 ~2 мс (кадр 0.94 мс плюс очікування циклу клієнта) → контролер швидкості PX4 (стала часу ~0.5 с). Чиста затримка 16 + 12 + 2 + 2 = 32 мс, з округленням ~35 мс: контур стеження з Kp ≈ 1 1/с стійкий із запасом (модуль «Стеження»). USB-камера з MJPEG додає 40–80 мс (разом 72–112 мс), Wi-Fi-міст замість проводу — ще 20–50 мс із джитером (разом 92–162 мс, у 3–5 разів більше, ніж на проводі); дві такі «дрібниці» з'їдають увесь запас. Звідси правило: CSI і провід, не USB і радіо.

{{diagram:jetson-latency-budget|На проводі та CSI ланцюжок укладається в 32 мс; USB-камера і Wi-Fi-міст разом дають 92–162 мс — у 3–5 разів більше.}}

{{diagram:px4-jetson-link|PX4 і Jetson: камера на Jetson, зв'язок із польотним контролером через TELEM2 за допомогою MAVLink або uXRCE-DDS.}}

{{lesson:per-edge-ml|Там — як чесно виміряти затримку і тепловий режим самої моделі (прогрів, перцентилі, 20 хвилин у корпусі), щоб цифра 12 мс у цьому бюджеті була твоєю, а не з реклами.}}

### Довідник: параметри і команди
| Параметр / команда | Типове значення (PX4 1.17.0) | Значення | Навіщо |
|---|---|---|---|
| `MAV_1_CONFIG` | вимк. | 102 TELEM2, 1000 Ethernet | порт MAVLink для companion |
| `MAV_1_MODE` | 2 (Onboard) | 0 Normal, 2 Onboard, 7 Minimal… | набір потоків |
| `MAV_1_RATE` | 0 | байт/с; 0 → baud/20 | смуга MAVLink |
| `SER_TEL2_BAUD` | 921600 | бод | швидкість TELEM2 |
| `UXRCE_DDS_CFG` | 0 (вимк.) | 102 TELEM2, 1000 Ethernet | порт клієнта DDS |
| `UXRCE_DDS_AG_IP` / `UXRCE_DDS_PRT` | 2130706433 / 8888 | int32 / 0–65535 | агент через Ethernet |
| — (до 1.18 `COM_OBC_LOSS_T`) | 5 с | у 1.18 не налаштовується | попередження про втрату companion (MAVLink) |
| `COM_OF_LOSS_T` / `COM_OBL_RC_ACT` | 1 с / 0 (Position) | с / 0–7 | втрата Offboard (`px4-ros2`) |
| `sudo nvpmodel -q` / `-m <N>` | — | режими модуля | режим потужності |
| `sudo jetson_clocks` | — | — | частоти на максимум режиму |
| `tegrastats --interval 1000 --logfile f` | — | мс | частоти, температури, потужність |
| `MicroXRCEAgent serial --dev <порт> -b 921600` | — | агент v2.4.3 (Jazzy) / v2.4.2 (Humble) | сторона Jetson |

### Місце в системі

- **Отримує:** живлення від окремого BEC із запасом за струмом (`el-power-design`); топіки і команди PX4 через TELEM2 (`px4-ros2`); кадри камери CSI (`per-camera`); порт, звільнений від інших драйверів (`px4-setup-scratch`).
- **Віддає:** уставки Offboard — контролеру швидкості PX4 (`px4-control`); бюджет затримки «камера → команда» — контуру стеження (`per-tracking`); систему з ROS 2 — вузлам (`ros2-px4`).
- **Якщо помилитися тут:** Jetson у закритому корпусі без обдуву → тротлінг → затримка детекції росте вдвічі → контур стеження втрачає запас і розгойдується (`per-edge-ml`, `per-tracking`). MAVLink і uXRCE-DDS на одному TELEM2 → топіків `/fmu/*` немає, вузол мовчить (`px4-ros2`). DDS з усіма топіками на 921600 → канал переповнено, уставки чекають у черзі, пауза довша за `COM_OF_LOSS_T` вибиває з Offboard (`px4-ros2`).

## practice
> **Паспорт лабораторної**
> - **Мета:** розрахувати бюджет каналу і живлення Jetson, знайти робочий UART, підняти канали MAVLink і uXRCE-DDS до PX4 з автозапуском агента і перевірити Jetson на тротлінг під навантаженням
> - **Обладнання та ПЗ:** Python 3 (`link_lab.py`); Jetson Orin Nano, Pixhawk (TELEM2), перемичка на піни 8 і 10, окремий DC-DC; pymavlink, `MicroXRCEAgent`, ROS 2, systemd, `tegrastats`
> - **Вихідні дані:** результати лабораторної `px4-ros2` для PX4 1.17.0 у скрипті: `DDS_ALL_CAPS` = 107495 B/s і `DDS_TYPICAL`
> - **Кроки:** 0 — розрахунок (бюджет каналу і живлення), 1–6 — стенд без пропів (підготовка Jetson, петля UART, MAVLink, uXRCE-DDS, автозапуск агента, тепло під навантаженням)
> - **Очікуваний результат:** вивід `link_lab.py`; режим потужності; «свій» порт; частоти ATTITUDE і LOCAL_POSITION_NED; частота `vehicle_attitude` і `Payload tx`; час повернення агента; `tegra.log` із моментом тротлінгу і затримкою детекції до і після
> - **Критерії зарахування:** 92160 і 46080 B/s для 921600; 117 % / 72 % / 36 %; −1062731518 для 192.168.1.2; 2.53 A для 25 Вт на 4S; петля OK на одному порту; `Payload tx` нижче 50 % ємності; агент повертається сам; 20 хвилин детектора в корпусі — момент тротлінгу знайдено або його немає, затримку до і після записано; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** OK немає на жодному порту — піни не ті або UART вимкнено в device tree; MAVLink працює, а DDS ні — `MAV_1_CONFIG` не Disabled, інша швидкість або агент v3.x; затримка детекції виросла вдвічі — тротлінг у корпусі без обдуву
> - **Безпека:** пропелери знято до кінця стенда; Jetson — від свого DC-DC; відбій при просіданні входу Jetson більше ніж на 5 %, перезавантаженні Jetson на стенді, `Payload tx` вище 50 %, обриві сесії агента або `timesync converged: false`; перед польотом задати `COM_OBL_RC_ACT` (0 Position або 4 Land) і пам'ятати, що PX4 сам повернеться в Offboard, коли уставки знову підуть, політ — за заходом 3 `px4-ros2`

### Крок 0. Бюджет каналу і живлення (розрахунок, без заліза)
Перед паянням порахуй, що саме піде по проводу і скільки струму візьме Jetson. Скрипт нижче запускається на будь-якому комп'ютері з Python 3; числа `DDS_ALL_CAPS` і `DDS_TYPICAL` — результат лабораторної `px4-ros2` для PX4 1.17.0. Збережи як `link_lab.py`:
```python
"""Jetson <-> PX4 link budget: UART capacity, MAVLink auto rate, uXRCE-DDS load, agent IP, latency, power."""
import ipaddress
import struct

BAUDS = (921600, 1500000, 3000000)       # 921600 = SER_TEL2_BAUD default; 3000000 = uxrce_dds_client -b max
DDS_ALL_CAPS = 107495                    # B/s, px4-ros2 lab: all 27 /fmu/out topics of PX4 1.17.0 at their caps
DDS_TYPICAL = {"vehicle_odometry": 13700, "vehicle_local_position_v1": 11950,
               "vehicle_status_v1": 515, "timesync_status": 670}     # same lab, B/s at cap
SETPOINT_FRAME = 64 + 23                 # TrajectorySetpoint CDR 64 B + ~23 B XRCE/serial overhead (course estimate)

print("1) UART capacity (8N1 = 10 bit per byte) and MAV_1_RATE = 0 (PX4 uses baud/20):")
for b in BAUDS:
    print(f"   {b:>8} baud: {b // 10:>6} B/s raw, MAVLink auto rate {b // 20:>6} B/s")

print("\n2) uXRCE-DDS load on the same UART:")
typ = sum(DDS_TYPICAL.values())
for b in BAUDS:
    print(f"   {b:>8}: all topics at caps {100 * DDS_ALL_CAPS / (b / 10):5.0f} %, "
          f"odometry+local_position+status+timesync {100 * typ / (b / 10):4.0f} %")

print("\n3) Time to send one TrajectorySetpoint frame (%d B):" % SETPOINT_FRAME)
for b in BAUDS:
    print(f"   {b:>8}: {SETPOINT_FRAME * 10 / b * 1000:.2f} ms")

print("\n4) UXRCE_DDS_AG_IP is the IPv4 address as a signed int32:")
for ip in ("127.0.0.1", "192.168.1.2", "10.41.10.1"):
    u = int(ipaddress.IPv4Address(ip))
    s = struct.unpack("<i", struct.pack("<I", u))[0]
    print(f"   {ip:>12} -> {s}")

print("\n5) Latency budget camera -> setpoint, ms (module worked example):")
chains = {"CSI + wire": [16, 12, 2, 2], "USB MJPEG + wire": [16 + 40, 12, 2, 2], "USB MJPEG + Wi-Fi": [16 + 80, 12, 2, 2 + 50]}
for name, parts in chains.items():
    print(f"   {name:18s} {' + '.join(map(str, parts))} = {sum(parts)} ms")

print("\n6) Battery-side current of the Jetson DC-DC (module + 5 W carrier/camera, efficiency 0.9):")
for mode_w in (15, 25):
    for cells, vmin in ((4, 13.2), (6, 19.8)):
        i = (mode_w + 5) / 0.9 / vmin
        print(f"   {mode_w} W mode, {cells}S at {vmin} V: {i:.2f} A, size the converter for {1.5 * (mode_w + 5):.0f} W")
```
**Як запустити.** Скрипт використовує лише стандартну бібліотеку Python, ставити нічого не треба: збережи його і запусти `python3 link_lab.py` (у Windows `py link_lab.py`). Він друкує шість пронумерованих блоків, з тими самими номерами, що в його коментарях; абзац після виводу розбирає їх по черзі.

Вивід `python3 link_lab.py` (2026-11-26):
```
1) UART capacity (8N1 = 10 bit per byte) and MAV_1_RATE = 0 (PX4 uses baud/20):
     921600 baud:  92160 B/s raw, MAVLink auto rate  46080 B/s
    1500000 baud: 150000 B/s raw, MAVLink auto rate  75000 B/s
    3000000 baud: 300000 B/s raw, MAVLink auto rate 150000 B/s

2) uXRCE-DDS load on the same UART:
     921600: all topics at caps   117 %, odometry+local_position+status+timesync   29 %
    1500000: all topics at caps    72 %, odometry+local_position+status+timesync   18 %
    3000000: all topics at caps    36 %, odometry+local_position+status+timesync    9 %

3) Time to send one TrajectorySetpoint frame (87 B):
     921600: 0.94 ms
    1500000: 0.58 ms
    3000000: 0.29 ms

4) UXRCE_DDS_AG_IP is the IPv4 address as a signed int32:
      127.0.0.1 -> 2130706433
    192.168.1.2 -> -1062731518
     10.41.10.1 -> 170461697

5) Latency budget camera -> setpoint, ms (module worked example):
   CSI + wire         16 + 12 + 2 + 2 = 32 ms
   USB MJPEG + wire   56 + 12 + 2 + 2 = 72 ms
   USB MJPEG + Wi-Fi  96 + 12 + 2 + 52 = 162 ms

6) Battery-side current of the Jetson DC-DC (module + 5 W carrier/camera, efficiency 0.9):
   15 W mode, 4S at 13.2 V: 1.68 A, size the converter for 30 W
   15 W mode, 6S at 19.8 V: 1.12 A, size the converter for 30 W
   25 W mode, 4S at 13.2 V: 2.53 A, size the converter for 45 W
   25 W mode, 6S at 19.8 V: 1.68 A, size the converter for 45 W
```
Як читати. Пункт 1 — ємність проводу і смуга, яку MAVLink візьме сам при `MAV_1_RATE` = 0. Пункт 2 — рішення щодо швидкості: на 921600 повний набір DDS-топіків не вміщується, на 1.5 Мбод займає 72 %, на 3 Мбод — 36 % (це 1.17.0; на 1.18.0 — 215 %, 132 % і 66 %, тобто 1.5 Мбод не вистачить); якщо Pixhawk і Jetson на твоєму кабелі стійко працюють на 3 Мбод (перевіряється петлею кроку 2 на цій швидкості), це найпростіший запас. Пункт 4 — значення для `UXRCE_DDS_AG_IP`, якщо зв'язок через Ethernet: перші два збігаються з прикладами з опису параметра в PX4, тож формулу перевірено. Пункт 6 — від нього залежить вибір DC-DC і переріз проводу живлення Jetson.

### Крок 1. Підготовка Jetson
```bash
sudo usermod -aG dialout $USER        # access to serial ports (log out and in)
systemctl status nvgetty              # on boards where the header UART is a console, stop it:
sudo systemctl disable --now nvgetty
sudo nvpmodel -q                      # current power mode
grep 'POWER_MODEL ID' /etc/nvpmodel.conf   # all modes of this board
```
Запиши режим потужності; рядок із `grep` друкує список усіх. Для Orin Nano 8 ГБ, прошитого конфігурацією Super, очікувані режими 15 Вт, 25 Вт і MAXN SUPER; якщо у списку лише 7 і 15 Вт — плату прошито без Super (розділ «Який Jetson і яка система»).

### Крок 2. Знайти «свій» UART петлею
Перемичка між пінами 8 і 10, Pixhawk не підключено. Для кожного кандидата:
```python
import serial, sys
for dev in ("/dev/ttyTHS0", "/dev/ttyTHS1"):
    try:
        with serial.Serial(dev, 921600, timeout=0.2) as s:
            s.reset_input_buffer(); s.write(b"loopback-test\n")
            print(dev, "OK" if s.readline() == b"loopback-test\n" else "no echo")
    except serial.SerialException as e:
        print(dev, "error:", e)
```
**Що це і як запустити.** Петля з'єднує вивід TX порту з його ж RX, тож усе, що Jetson надіслав, одразу повертається; так видно, яке ім'я `/dev/ttyTHS*` належить пінам 8 (TX) і 10 (RX) роз'єму. Збережи блок на Jetson як `loopback.py`, один раз постав pyserial (`sudo apt install python3-serial`) і запусти `python3 loopback.py`. Він друкує по рядку на порт: `OK` (текст повернувся), `no echo` (нічого не повернулося) або `error:` з причиною.

Рівно один порт має відповісти OK — це і є піни 8/10 на твоїй системі. «Permission denied» — група dialout або консоль на порту; «no echo» на обох — піни не ті або UART вимкнено в device tree (Jetson-IO: `sudo /opt/nvidia/jetson-io/jetson-io.py`). Якщо плануєш 3 Мбод, повтори петлю з `3000000` замість `921600`: петля перевіряє UART Jetson, але не кабель до Pixhawk — фінальна перевірка швидкості робиться в кроці 4 за лічильником `Payload tx` без обривів сесії.

### Крок 3. MAVLink-канал
Параметри PX4 у QGC:
- `MAV_1_CONFIG = TELEM 2`
- `MAV_1_MODE = Onboard`
- `SER_TEL2_BAUD = 921600`
- перезавантаження
Перемичку зняти, підключити TX/RX/GND (живлення Jetson — від свого DC-DC, пропелери знято на весь час кроків 3–6). Перевірка:
```python
from pymavlink import mavutil
m = mavutil.mavlink_connection("/dev/ttyTHS1", baud=921600)   # your port from step 2
m.wait_heartbeat(); print("sys", m.target_system, "comp", m.target_component)
import time, collections
cnt, t0 = collections.Counter(), time.time()
while time.time() - t0 < 10:
    msg = m.recv_match(type=["ATTITUDE", "LOCAL_POSITION_NED"], blocking=True, timeout=1)
    if msg: cnt[msg.get_type()] += 1
print({k: v / 10 for k, v in cnt.items()}, "Hz")
```
**Як запустити і як читати.** Збережи блок на Jetson як `mav_check.py`, один раз постав pymavlink у власне оточення — окрему теку для пакетів Python, бо Ubuntu 24.04 поза нею не дає запустити pip (`sudo apt install python3-venv`, `python3 -m venv ~/uav`, `~/uav/bin/pip install pymavlink`), впиши свій порт із кроку 2 у рядок `mavlink_connection` і запусти `~/uav/bin/python mav_check.py`. Перший надрукований рядок, зазвичай `sys 1 comp 1`, — ідентифікатори системи й компонента Pixhawk, чий HEARTBEAT прийшов; якщо скрипт висить до нього, до Jetson не доходить нічого читабельного (переплутані TX і RX, інша швидкість або не той `MAV_1_CONFIG`). Через 10 с скрипт друкує словник із кількістю повідомлень ATTITUDE і LOCAL_POSITION_NED за секунду; якщо повідомлення в ньому немає, воно цим каналом не надсилається.

Записати частоти ATTITUDE і LOCAL_POSITION_NED.

### Крок 4. uXRCE-DDS-канал
`MAV_1_CONFIG = Disabled`, `UXRCE_DDS_CFG = TELEM2`, перезавантаження. На Jetson:
```bash
MicroXRCEAgent serial --dev /dev/ttyTHS1 -b 921600   # your port from step 2
ros2 topic list | grep fmu                     # versioned names, e.g. ..._v1 since PX4 1.16/1.17
ros2 topic hz /fmu/out/vehicle_attitude
ros2 topic echo --once /fmu/out/timesync_status
```
**Що тут запускається.** `MicroXRCEAgent` — агент з уроку `px4-ros2`; постав його, як там описано, разом із ROS 2 і робочим простором `px4_msgs`. Запусти агента в одному терміналі й залиш працювати. Три команди `ros2` виконуй у другому терміналі, де підключено (source) ROS 2 і цей робочий простір, інакше `ros2 topic hz` і `echo` не зможуть розібрати повідомлення PX4. `ros2 topic hz` друкує середню частоту приблизно раз на секунду, доки не зупиниш його Ctrl+C.

Порівняти частоту `vehicle_attitude` з ATTITUDE з кроку 3. У консолі PX4 (MAVLink Shell у QGC через USB) — `uxrce_dds_client status`: записати `Payload tx` і порівняти з половиною ємності з кроку 0 (~46 000 із 92 160 байт/с при 921600: `Payload tx` не рахує заголовки).

### Крок 5. Автозапуск агента
`/etc/systemd/system/xrce-agent.service` (в `ExecStart` — свій порт із кроку 2, `ttyTHS0` або `ttyTHS1`):
```ini
[Unit]
Description=Micro XRCE-DDS Agent for PX4
After=network.target

[Service]
ExecStart=/usr/local/bin/MicroXRCEAgent serial --dev /dev/ttyTHS1 -b 921600
Restart=always
RestartSec=2
User=nvidia

[Install]
WantedBy=multi-user.target
```
**Що це за файл.** Юніт systemd: текстовий файл, який каже Linux запускати агента під час завантаження і запускати знову через 2 с після того, як він упав (`Restart=always`, `RestartSec=2`). Створи його командою `sudo nano /etc/systemd/system/xrce-agent.service`, встав блок і виправ три речі: порт із кроку 2, шлях до агента (його друкує `which MicroXRCEAgent`) і `User` — ім'я твого користувача (`whoami`). Власні повідомлення агента видно в `journalctl -u xrce-agent -f`.

Спершу зупини агента з кроку 4 через Ctrl+C: два агенти на одному порту відбирають байти один в одного. Потім `sudo systemctl enable --now xrce-agent`; перевірити, що після `sudo pkill MicroXRCEAgent` топіки повертаються самі — у межах ~10 с (орієнтир курсу: 2 с `RestartSec` + ~3 с на три пропущені пінги + перестворення сесії); заміряй і запиши свій час. Шлях до бінарника, користувач і порт — свої. Клієнт PX4 перепідключається сам: при зникненні агента після трьох пропущених пінгів (~3 с) він перестворює сесію, тож FC перезавантажувати не потрібно (висновок із коду; якщо `/fmu/in/*` після перезапуску не доходять — увімкни `UXRCE_DDS_RX_TO`).

### Крок 6. Тепло під навантаженням
Запустити детектор (модуль «Комп'ютерний зір») на 20 хвилин у корпусі, писати `tegrastats --interval 1000 --logfile tegra.log`. Знайти момент тротлінгу (частота GPU падає, температура біля межі) і затримку детекції до і після.

**Як читати `tegra.log`.** `tegrastats` пише один рядок на секунду (`--interval 1000` — у мілісекундах) і працює на передньому плані, тож запускай його в окремому терміналі (або додай `--start`, щоб він працював у фоні); він пише, доки не зупиниш його Ctrl+C або `tegrastats --stop`. У кожному рядку знайди поле GPU `GR3D_FREQ` (завантаження і частота) і температури у вигляді `ім'я@температураC`. Тротлінг — момент, коли температура дійшла до межі й частота GPU падає, хоча детектор і далі навантажує GPU.

### Перехід на реальне залізо: відбій і приймання
Кроки 1–6 і є залізо; порядок безпеки такий. Пропелери знято до кінця кроку 6. Відбій і розбір, якщо: напруга на вході Jetson під навантаженням детектора просідає більше ніж на 5 % від номіналу DC-DC (орієнтир курсу), Jetson перезавантажується під час обертання моторів на стенді (пропелери так само знято: батарею це навантажує слабше, ніж політ, але ставити їх заради перевірки не можна), `Payload tx` тримається вище 50 % ємності (орієнтир курсу), сесія агента рветься (у лозі агента — повторне створення сесії) або `timesync converged: false`. Приймання для польоту: 20 хвилин детектора в корпусі без тротлінгу або з тротлінгом, за якого затримка ланцюжка лишається в бюджеті модуля «Стеження»; агент піднімається сам після `kill` і після холодного старту. Це приймання лише каналу і комп'ютера. Перед першим польотом із вузлом, який шле уставки, задай `COM_OBL_RC_ACT` (0 Position або 4 Land): перезапуск агента приблизно за 10 с завжди викликає цю дію через `COM_OF_LOSS_T` = 1 с. **Коли уставки знову підуть, PX4 сам повернеться в Offboard** і полетить за ними, якщо пілот за цей час не змінив режим (`failsafe.cpp`, v1.18.0; висновок із коду). Тому після будь-якої втрати Offboard насамперед клацни перемикачем режиму в Altitude і назад у Position (якщо він просто стоїть на Position, нічого не станеться: PX4 реагує лише на зміну положення), а вузол пиши так, щоб після обриву зв'язку він припиняв слати уставки й чекав нової команди на старт. Далі політ — за третім заходом із `px4-ros2`.

Самоперевірка: лабораторну виконано, коли (розрахунок) твій запуск кроку 0 дав 92160 B/s і 46080 B/s для 921600, 117 % / 72 % / 36 % для трьох швидкостей, −1062731518 для 192.168.1.2 і 2.53 A для 25 Вт на 4S; (залізо) петля на пінах 8/10 дала OK рівно на одному порту, MAVLink-канал віддає ATTITUDE і LOCAL_POSITION_NED із записаними частотами, через uXRCE-DDS видно `vehicle_attitude` і його частоту записано поруч з ATTITUDE з кроку 3, `Payload tx` записано, і він нижчий за 50 % ємності обраної швидкості, після `sudo kill` агента топіки повертаються самі (час записано, орієнтир курсу — до ~10 с), а у 20-хвилинному `tegra.log` знайдено момент тротлінгу (або видно, що його не було) і записано затримку детекції до і після.

**Еталон для самоперевірки.** Правильний результат: один порт, два канали з виміряними частотами, `Payload tx` нижче 50 % ємності, агент піднімається сам. Типові неправильні:
1. OK не відповів жоден порт — піни не ті або UART вимкнено в device tree, а «Permission denied» — група dialout або консоль на порту
2. MAVLink працював, а топіків DDS немає — MAVLink лишився на тому самому порту (`MAV_1_CONFIG` не Disabled), в агента інша швидкість, агент гілки v3.x або `px4_msgs` іншої версії
3. затримка детекції виросла приблизно вдвічі через кілька хвилин — тротлінг у закритому корпусі без обдуву
4. у кроці 0 вийшло 115 200 байт/с для 921600 — пораховано 8 біт на байт замість 10 (старт- і стоп-біт забуто)
5. для IP вийшло 3232235778 — це беззнакове значення, параметр чекає на знакове int32.

## diagnostics
- **Симптом:** `Permission denied: /dev/ttyTHS*`
  - Можлива причина: користувач не в dialout або на порту консоль.
  - Що зробити: `usermod -aG dialout`, перелогінитися, `systemctl disable --now nvgetty`.
- **Симптом:** порт відкривається, даних немає
  - Можлива причина: не той ttyTHS, TX/RX не перехрещено, немає спільної землі, MAVLink на TELEM2 не ввімкнено.
  - Що зробити: петля з кроку 2, перевірка проводки, `MAV_1_CONFIG`.
- **Симптом:** MAVLink працює, uXRCE-DDS — ні
  - Можлива причина: MAVLink досі на тому самому порту, агент не тієї швидкості, агент v3.x, `px4_msgs` іншої версії.
  - Що зробити: `MAV_1_CONFIG = Disabled`, однаковий baud, агент v2.4.3/v2.4.2, `px4_msgs` із гілки, що збігається з прошивкою.
- **Симптом:** топіки є, але `ros2 topic echo` мовчить
  - Можлива причина: незбіг QoS (PX4 публікує best effort).
  - Що зробити: підписник із `qos_profile_sensor_data`, `ros2 topic echo --qos-reliability best_effort`.
- **Симптом:** топіки то є, то зникають; частоти нижчі за очікувані
  - Можлива причина: UART переповнено — повний набір DDS-топіків вимагає 117 % від 921600.
  - Що зробити: `uxrce_dds_client status` → `Payload tx`; підняти швидкість до 3 Мбод, на 1.17 вистачить 1.5 (обидві сторони), Ethernet або урізаний `dds_topics.yaml`.
- **Симптом:** через Ethernet клієнт не знаходить агента
  - Можлива причина: `UXRCE_DDS_AG_IP` введено як беззнакове число або з переставленими октетами, агент слухає інший порт.
  - Що зробити: перерахувати IP у знакове int32 (крок 0), звірити `UXRCE_DDS_PRT` і `MicroXRCEAgent udp4 -p`.
- **Симптом:** після встановлення JetPack 7.2 немає режимів 25 Вт і MAXN SUPER, ручний режим скидається після перезавантаження
  - Можлива причина: плату прошито без конфігурації Super; ISO версії 7.2 її в Super не переводив (виправлено в 7.2.1).
  - Що зробити: поставити систему з ISO 7.2.1 або новішого чи перепрошити з x86-хоста конфігурацією `jetson-orin-nano-devkit-super`; перевірити список режимів у `/etc/nvpmodel.conf`.
- **Симптом:** у QGC «Connection to mission computer lost»
  - Можлива причина: HEARTBEAT companion через MAVLink зник довше ніж на 5 с (до 1.18 — `COM_OBC_LOSS_T`): упав процес, перезавантаження Jetson.
  - Що зробити: це попередження без дії — перевірити, що offboard-failsafe (`COM_OBL_RC_ACT`) налаштовано; розібрати `journalctl` на Jetson.
- **Симптом:** затримка детекції росте через 10 хвилин польоту
  - Можлива причина: тротлінг Jetson.
  - Що зробити: обдув, режим `nvpmodel`, `tegrastats` у лозі польоту.
- **Симптом:** Jetson перезавантажується на газу
  - Можлива причина: просідання спільного BEC або DC-DC без запасу (розрахунок струму — крок 0).
  - Що зробити: окремий DC-DC із запасом 1.5×, конденсатор на вході, виміряти напругу осцилографом під навантаженням.

## references
- PX4 — Pixhawk + Companion Computer | https://docs.px4.io/v1.18/en/companion_computer/pixhawk_companion.html | primary | A
- PX4 — uXRCE-DDS (PX4–ROS 2/DDS bridge) | https://docs.px4.io/v1.18/en/middleware/uxrce_dds.html | primary | A
- PX4-Autopilot v1.17.0 — mavlink module.yaml (MAV_n_CONFIG, MAV_n_MODE, MAV_n_RATE) | https://github.com/PX4/PX4-Autopilot/blob/v1.17.0/src/modules/mavlink/module.yaml | primary | A
- PX4-Autopilot v1.17.0 — uxrce_dds_client module.yaml (UXRCE_DDS_AG_IP int32 encoding) | https://github.com/PX4/PX4-Autopilot/blob/v1.17.0/src/modules/uxrce_dds_client/module.yaml | primary | A
- NVIDIA — JetPack SDK / Jetson Linux 39.2.2 (JetPack 7.2.2) | https://developer.nvidia.com/embedded/jetson-linux | primary | A
- NVIDIA — JetPack 7.2.1 release notes and downloads | https://developer.nvidia.com/embedded/jetpack/downloads/archive-7.2.1 | primary | A
- NVIDIA Technical Blog — JetPack 6.2 brings Super Mode to Orin Nano and Orin NX | https://developer.nvidia.com/blog/nvidia-jetpack-6-2-brings-super-mode-to-nvidia-jetson-orin-nano-and-jetson-orin-nx-modules | primary | A
- NVIDIA Developer Forums — 25W and MAXN SUPER not seen in JetPack 7.2 | https://forums.developer.nvidia.com/t/25w-and-maxn-super-not-seen-in-jetpack-7-2/372627 | secondary | B
- eProsima — Micro XRCE-DDS Agent | https://github.com/eProsima/Micro-XRCE-DDS-Agent | primary | A
- NVIDIA Developer Forums — UART1 on expansion pins 8/10 (Orin) | https://forums.developer.nvidia.com/t/how-to-access-uart1-on-expansion-pins-8-10/328934 | secondary | B

## checklist
- Розумію межу Jetson і PX4 та що робить PX4 при втраті companion
- Обираю JetPack і ROS 2 під одну Ubuntu; перевіряю, що Orin прошито з Super, якщо потрібен 25 Вт
- Живлю Jetson окремо із запасом 1.5×, рахую струм з боку батареї, стежу за теплом і режимом потужності
- Знаходжу свій UART петлею, не за статтею
- Налаштовую MAVLink і uXRCE-DDS на різних портах і перевіряю частоти
- Рахую пропускну здатність: `Payload tx` (без заголовків) нижче 50 % ємності каналу
- Піднімаю агент через systemd з автоперезапуском
- Рахую бюджет затримки «камера → команда»

---
id: mav-sdk
title: "Бібліотеки над MAVLink: pymavlink, MAVSDK, MAVROS — що і коли"
level: L3
readingTime: 55 хв
firmware: ArduPilot 4.7 (звірено з 4.7.3; лабораторну знято на SITL 4.7.2) · PX4 1.18 (параметри звірено з v1.18.0) · MAVSDK 4.2.1 · pymavlink 2.4.50
status: published
added: 2026-11-08
tags:
  - MAVSDK
  - pymavlink
  - MAVROS
  - async
  - архітектура
related:
  - mav-services
  - px4-ros2
  - ap-companion
next:
  - per-tracking
source: i18n/en/content/companion/mav-sdk.md
source_hash: 7e86cf01dd16
---

## summary
Після чотирьох модулів «по проводу» можна вибирати інструмент свідомо. pymavlink — прямий доступ до кожного повідомлення; MAVSDK — готові дії (`arm`, `takeoff`, `upload_mission`, offboard) поверх тих самих мікросервісів; MAVROS — міст MAVLink ↔ ROS; DroneKit — історичний, не підтримується. З осені 2026 у MAVSDK для Python нова архітектура: пакет `mavsdk` 4.x — нативна прив'язка до C++-ядра без gRPC і без `mavsdk_server`, із власним API; старий код живе в пакеті `mavsdk-grpc`. Модуль порівнює бібліотеки за шарами, розбирає асинхронну модель MAVSDK 4 (підписки, скасування, таймаути), п'ять пасток зв'язки MAVSDK + ArduPilot 4.7, знайдених прогоном у SITL, і що відбувається в разі обриву зв'язку на кожному рівні. Лабораторна: скрипт на MAVSDK 4.2.1 проти ArduCopter 4.7.2 SITL — підключення, здоров'я, місія, зліт у GUIDED, прогрес і RTL, з розбором сирого вмісту місії.

## theory
### Шари
| Шар | Що дає | Чого не дає | Коли брати |
|---|---|---|---|
| Сирий протокол (mav-protocol) | усе | нічого готового | драйвер на МК, власний діалект, налагодження |
| **pymavlink** | кодек, з'єднання, `recv_match`, tlog | логіку діалогів (місії, ACK, повтори — самотужки) | скрипти, аналіз логів, тести, нестандартні повідомлення |
| **MAVSDK** (C++, Python, Kotlin, …) | дії й мікросервіси: action, telemetry, mission, offboard, param, ftp, camera, gimbal | екзотичні повідомлення прошивки (через плагін `MavlinkDirect`; `MavlinkPassthrough` оголошено застарілим) | застосунки на companion, автотести польотів |
| **MAVROS** | MAVLink ↔ топіки/сервіси ROS 1/2, TF, setpoints | незалежність від ROS; накладні витрати | система на ROS з ArduPilot; PX4 + ROS 2 — краще uXRCE-DDS (модуль px4-ros2) |
| DroneKit-Python | — | не розвивається, проблеми із сучасним Python і прошивками | лише читання старого коду |

Усі верхні шари реалізують ті самі діалоги, що ти писав руками: `upload_mission()` усередині — це MISSION_COUNT/REQUEST_INT/ITEM_INT/ACK з повторами. Розуміння нижнього шару потрібне, щоб читати tlog, коли верхній шар каже «timeout» або, гірше, мовчки робить не те.

{{lesson:mav-services|Діалоги місії, параметрів і команд з ACK і повторами — те, що MAVSDK ховає всередині; без них tlog не прочитати.}}

### MAVSDK 4: нативна прив'язка замість gRPC
До версії 3.x включно `pip install mavsdk` ставив MAVSDK-Python: асинхронну обгортку, яка запускала вбудований процес `mavsdk_server` і говорила з ним через gRPC. З MAVSDK v4 ім'я `mavsdk` на PyPI зайняв інший продукт — нативна прив'язка, яка через C-обгортку `libcmavsdk` викликає C++-ядро прямо в процесі Python (ctypes). Випуски на PyPI: 3.17.4 — 17.09.2026 (останній старого типу), 4.0.0 — 22.09.2026, 4.2.1 — 17.11.2026 (на ньому знято лабораторну; ядро повідомляє `MAVSDK v4.2.1`), 4.3.0 — 27.11.2026. Старий gRPC-клієнт і далі розвивається під назвою `mavsdk-grpc` (імпорт `mavsdk_grpc`, теж 4.2.1).

Що з цього випливає на практиці:

- **Немає другого процесу.** Немає `mavsdk_server`, немає порту 50051, немає залежності `grpcio`. Менше рухомих частин на companion, але й менше ізоляції: падіння ядра валить процес Python.
- **Два інтерфейси з одного пакета.** `mavsdk` — синхронний API з колбеками, `mavsdk.asyncio` — асинхронний. Асинхронна обгортка виносить блокувальні виклики в пул потоків (`run_in_executor`), а колбеки ядра приходять з його власного потоку й передаються в цикл подій через `call_soon_threadsafe` (висновок із коду пакета 4.2.1, `mavsdk/asyncio/plugins/*`).
- **Виявлення систем окремо від підключення.** `add_any_connection(url)` лише відкриває канал; апарат з'являється через `first_autopilot(timeout_s)` або `get_systems()`. Це важливо, коли в мережі більше ніж один апарат.
- **Плагіни створюються явно.** Було `drone.action.arm()`, стало `ActionAsync(drone).arm()`.
- **Підписку й разове читання розділено.** У gRPC-пакеті `telemetry.position()` був нескінченним потоком; у 4.x потік — `subscribe_position()`, а `position()` повертає останнє значення один раз. Перенесений «як є» цикл `async for p in telemetry.position()` впаде.

Старий код не ламається мовчки: пакет 4.x перехоплює імпорт старих модулів і виклик `System()` і друкує підказку (перевірено: `TypeError: System is not constructed directly, get it from Mavsdk instead…`). Три шляхи: замінити імпорт на `import mavsdk_grpc as mavsdk` (більше нічого не чіпати), закріпити `mavsdk<4` у `requirements.txt` (оновлень не буде) або переписати на нативний API — він виграє на companion без зайвого процесу й із синхронним варіантом для простих утиліт.

| Було (gRPC, `mavsdk<4`) | Стало (`mavsdk.asyncio`, 4.x) |
|---|---|
| `drone = System()` | `sdk = Mavsdk(Configuration.create_with_component_type(ComponentType.GROUND_STATION))` |
| `await drone.connect(system_address=url)` | `await sdk.add_any_connection(url)` |
| неявно всередині `connect()` | `drone = await sdk.first_autopilot(timeout_s)` → `System` або `None` |
| `drone.core.connection_state()` | `drone.is_connected_state()` |
| `drone.action`, `drone.telemetry` | `ActionAsync(drone)`, `TelemetryAsync(drone)` |
| `async for p in drone.telemetry.position()` | `async for p in tel.subscribe_position()` |
| `e._result.result` в `ActionError` | `e.result` |

Той самий сценарій, що в старій редакції модуля (місія з трьох точок, арм, старт, прогрес, RTL), на API 4.x:

```python
import asyncio
from mavsdk.asyncio import Mavsdk, Configuration, ComponentType
from mavsdk.asyncio.plugins.action import ActionAsync
from mavsdk.asyncio.plugins.telemetry import TelemetryAsync
from mavsdk.asyncio.plugins.mission import MissionAsync, MissionItem, MissionPlan

async def main():
    cfg = Configuration.create_with_component_type(ComponentType.GROUND_STATION)
    async with Mavsdk(cfg) as sdk:
        await sdk.add_any_connection("udpin://0.0.0.0:14540")      # older gRPC package: drone.connect(...)
        drone = await sdk.first_autopilot(timeout_s=10.0)
        if drone is None:
            raise SystemExit("no autopilot in 10 s")
        tel, act, mis = TelemetryAsync(drone), ActionAsync(drone), MissionAsync(drone)
        async def ready():
            async for h in tel.subscribe_health():
                if h.is_global_position_ok and h.is_home_position_ok:
                    return
        await asyncio.wait_for(ready(), 120)                        # never wait without a timeout
        items = [MissionItem(latitude_deg=lat, longitude_deg=lon, relative_altitude_m=20, speed_m_s=5,
                             is_fly_through=True, vehicle_action=MissionItem.VehicleAction.NONE)
                 for lat, lon in [(47.3978, 8.5456), (47.3982, 8.5460), (47.3980, 8.5465)]]
        await mis.upload_mission(MissionPlan(items))
        await act.arm()
        await mis.start_mission()
        async for p in mis.subscribe_mission_progress():
            print(f"{p.current}/{p.total}")
            if p.current == p.total:
                break
        await act.return_to_launch()

asyncio.run(main())
```

Як надруковано, запускай цей приклад лише із SITL: він сам армить і запускає місію.

Конструктор `MissionItem` у 4.x приймає іменовані аргументи з типовими значеннями (NaN для «не задано»), тому довгий позиційний виклик із gRPC-версії більше не потрібен. Так виглядає шлях для PX4; для ArduPilot цього коду недостатньо — наступний розділ.

### MAVSDK і ArduPilot 4.7: п'ять пасток
MAVSDK історично писали навколо PX4, а ArduPilot підтримують гілки `if (autopilot == ArduPilot)` у ядрі. Прогін лабораторної цього модуля проти ArduCopter 4.7.2 SITL показав п'ять місць, де «працює в прикладі» і «працює з ArduPilot» розходяться. Усі п'ять — висновок із прогону, підтверджений вихідним кодом MAVSDK v4.2.1 і ArduPilot Copter-4.7.2.

**1. Потоки телеметрії типово вимкнені.** У 4.7 параметри частот потоків переїхали з `SRn_*` у `MAVn_*` (`MAV1_EXT_STAT`, `MAV1_POSITION`, …), і для Copter їхні типові значення — 0 (`libraries/GCS_MAVLink/GCS_MAVLink_Parameters.cpp`, блок `APM_BUILD_COPTER_OR_HELI`). Наземна станція сама запитує потоки, тому в Mission Planner усе «як раніше». Скрипт MAVSDK без запиту отримує від ArduCopter майже лише HEARTBEAT; перший прогін лабораторної без запитів простояв 120 с з `global_pos=False`. Лікується викликами `set_rate_*` до підписки: `set_rate_health(2)` запитує SYS_STATUS і EKF_STATUS_REPORT, `set_rate_position(5)` — GLOBAL_POSITION_INT. Для повідомлень, які не мають власного `set_rate_*` (MISSION_CURRENT, від якого залежить прогрес місії), — `MAV_CMD_SET_MESSAGE_INTERVAL` (511) через `MavlinkDirectAsync.send_command`. Запит діє на той канал, яким прийшов.

**2. Здоров'я позиції в ArduPilot — з EKF, а не з GPS.** Для ArduPilot `is_global_position_ok` обчислюється з прапорців EKF_STATUS_REPORT: поки апарат не заармлений, досить `EKF_POS_HORIZ_ABS` або передбаченої `EKF_PRED_POS_HORIZ_ABS`, після арму — лише `EKF_POS_HORIZ_ABS` і не в режимі сталої позиції (`telemetry_impl.cpp`, `process_ekf_status_report`). Це правильніше, ніж прапорець GPS у SYS_STATUS (ArduPilot ставить його, щойно приймач живий), але означає: без потоку EKF_STATUS_REPORT прапорець спирається на GPS, а з ним — чесно чекає на EKF. У прогоні `home=True` прийшов на 20.0 с, `armable` (біт `MAV_SYS_STATUS_PREARM_CHECK`) — на 23.5 с, `global_pos` — на 42.0 с, після «EKF3 IMU0 is using GPS».

**3. Пункт seq 0 — це дім.** ArduPilot зберігає в елементі 0 місії точку дому й затирає те, що туди завантажили. Плагін Mission надсилає перший `MissionItem` саме в seq 0, тому без пункту-заглушки перша точка зникає: у першому прогоні з трьох точок долетіли дві, а seq 0 під час вивантаження містив координати дому. Рішення — першим пунктом класти заглушку (наприклад, копію першої точки) або працювати через `MissionRaw` з явним домом.

**4. Вивантаження місії плагіном Mission не підтримується.** `download_mission()` на ArduPilot повертає `UNSUPPORTED` (лог ядра: `Waypoint frame 0 not supported` — дім у seq 0 записано в кадрі MAV_FRAME_GLOBAL). Сирий шлях `MissionRawAsync(drone).download_mission()` працює й показує правду: кожен `MissionItem` зі швидкістю перетворився на два елементи — `MAV_CMD_NAV_WAYPOINT` (16) і `MAV_CMD_DO_CHANGE_SPEED` (178), тому 4 пункти плану стали 8 елементами. Неприємна деталь: після невдалого `download_mission()` плагін забув завантажений план — прогрес показував `-1/0`, хоча MISSION_CURRENT ішов; повторне завантаження повернуло нормальний прогрес `1/4 … 4/4` (висновок із прогону).

**5. Режими називаються на манір PX4.** Телеметрія MAVSDK віддає `FlightMode` зі словника PX4: GUIDED в ArduCopter приходить як `OFFBOARD`, AUTO — як `MISSION`, STABILIZE — як `STABILIZED`, а `Hold` під час перемикання перетворюється на BRAKE (не LOITER: той бере вертикаль зі стіка й без пілота знижується; коментар у `system_impl.cpp`). `action.arm()` армить у поточному режимі, а `action.takeoff()` для ArduPilot сам перемикає в GUIDED і шле `MAV_CMD_NAV_TAKEOFF` з висотою з `set_takeoff_altitude()` (`action_impl.cpp`, `takeoff_async_apm`). Якщо апарат стоїть в AUTO, RTL або LAND, `arm()` спершу перемкне його в Hold, тобто в BRAKE.

{{diagram:mav-sdk-ap-startup-seq|Скрипт MAVSDK проти ArduCopter 4.7 спершу просить потоки (типово їх немає), потім чекає на здоров'я з EKF_STATUS_REPORT, а під час завантаження місії втрачає seq 0 під дім — звідси пункт-заглушка.}}

### Асинхронність без сюрпризів
- **Підписки нескінченні**: `async for x in tel.subscribe_position()` не закінчиться сам. Вихід — `break` за умовою, `asyncio.wait_for` навколо корутини з циклом або окрема задача зі скасуванням. Під час виходу з генератора обгортка 4.x сама відписується в ядрі (блок `finally` з `unsubscribe_*`).
- **Таймаути — твої**: «чекати, поки GPS ok» без `asyncio.wait_for(..., timeout)` зависне назавжди на апараті без GPS — або, як показав пункт 1 вище, на ArduPilot без запитаних потоків.
- **Черга не обмежена**: кожна підписка в обгортці 4.x — `asyncio.Queue()` без межі (висновок із коду пакета). Повільний споживач потоку 50 Гц не втрачає дані, а накопичує їх у пам'яті й обробляє дедалі старіші значення. Якщо потрібен лише останній відлік, читай його разовим методом (`await tel.position()`) або скидай чергу сам.
- **Паралельні задачі**: телеметрія, логування й керування — окремі `asyncio.create_task`; помилка в задачі без `await` її результату губиться мовчки.
- **Одна система — один власник каналу**: два процеси на одному UDP-порту або на одному TCP-порту SITL заважають один одному (TCP-порт SITL приймає одного клієнта: другий скрипт у прогоні отримав `no autopilot in 10 s`). Розводь клієнтів роутером і різними compid (`mav-routing`).

### Offboard і GUIDED
Високорівневе керування з companion: у PX4 — режим Offboard (`OffboardAsync.set_velocity_ned(...)`, потім `start()`; уставки треба слати безперервно частіше ніж 2 Гц, інакше PX4 вийде з Offboard за таймаутом), в ArduPilot — GUIDED із `SET_POSITION_TARGET_LOCAL_NED` (плагін Offboard MAVSDK теж працює з ArduPilot через ті самі повідомлення, `FlightMode.OFFBOARD` для нього і є GUIDED; підтримка набору полів може відрізнятися). Правило безпеки з модуля comp-intro: companion радить, автопілот вирішує; коли companion мовчить, апарат зобов'язаний сам перейти в безпечну поведінку — це перевіряють тестом, а не вірою.

{{lesson:ap-companion|Таймаути GUIDED за типом цілі, параметри порту й вимірювання зупинки після мовчання companion — на ArduPilot 4.7.2 SITL.}}

### Що відбувається в разі обриву зв'язку
| Рівень | Поведінка |
|---|---|
| pymavlink | `recv_match` повертає None за таймаутом; рішення — твоє |
| MAVSDK 4.x | `is_connected_state()` видає `False` після зникнення heartbeat автопілота; дії завершуються помилкою; offboard-уставки не доходять |
| Автопілот | GCS failsafe (якщо ввімкнено і є зв'язок із GCS), PX4 виходить з Offboard через `COM_OF_LOSS_T` (типово 1 с) у режим `COM_OBL_RC_ACT` (типово 0 — Position; без пульта — дія `NAV_RCL_ACT`, типово 2 — Return); ArduPilot лишається в GUIDED і через `GUID_TIMEOUT` (типово 3 с; лише для уставок швидкості, прискорення й кутів) обнуляє уставку — за уставок швидкості апарат зупиняється, за кутових вирівнюється |

Проєктуй так, щоб безпеку забезпечував нижній рівень (автопілот), а верхній — лише відновлював роботу.

{{diagram:mav-offboard-loss-timeline|Після kill -9 скрипта PX4 через 1 с виходить з Offboard, а ArduPilot ще 3 с летить із попередньою швидкістю і лише потім зупиняється, лишаючись у GUIDED.}}

{{diagram:mav-sdk-layers|pymavlink, MAVSDK і MAVROS — різні рівні абстракції над тим самим MAVLink.}}

### Довідник: пакети, виклики, версії
| Що | Значення (перевірено) | Джерело |
|---|---|---|
| `mavsdk` (PyPI) | 4.2.1, нативна прив'язка, `import mavsdk` / `mavsdk.asyncio` | PyPI, пакет 4.2.1 |
| `mavsdk-grpc` | 4.2.1, старий API, `import mavsdk_grpc as mavsdk` | PyPI; README MAVSDK v4.2.1 |
| останній `mavsdk` старого типу | 3.17.4 (`pip install "mavsdk<4"`) | PyPI |
| `pymavlink` | 2.4.50 | PyPI |
| URL з'єднань | `udpin://0.0.0.0:14540`, `tcpout://127.0.0.1:5760`, `serial:///dev/ttyUSB0:57600` | migration.md, docstring `add_any_connection`, прогін |
| `first_autopilot(timeout_s)` | `System` або `None`; 0 — перевірити один раз, < 0 — чекати вічно | `mavsdk/asyncio/mavsdk.py` |
| `TelemetryAsync.set_rate_health(hz)` | SYS_STATUS (+ EKF_STATUS_REPORT для ArduPilot) | `telemetry_impl.cpp` |
| `MavlinkDirectAsync.send_command()` | COMMAND_LONG/INT з JSON, чекає на COMMAND_ACK, сам повторює | `mavlink_direct.py` |
| `MissionRawAsync.download_mission()` | список сирих елементів: `seq`, `frame`, `command`, `x`/`y` (градуси·10⁷), `z` | прогін |
| ArduCopter: потоки | `MAVn_RAW_SENS … MAVn_ADSB`, Copter типово 0; до 4.7 — `SRn_*` | `GCS_MAVLink_Parameters.cpp` |
| ArduCopter: власний sysid | `MAV_SYSID` (до 4.7 — `SYSID_THISMAV`) | прогін, `ArduCopter/Parameters.cpp` |

### Місце в системі

- **Отримує:** діалоги команд, параметрів і місій, які SDK ховає всередині (`mav-services`); потік через роутер із власним compid (`mav-routing`); heartbeat автопілота й потоки телеметрії, які на ArduPilot 4.7 треба запитати самому.
- **Віддає:** дії й місії автопілотові; уставки Offboard і GUIDED (`px4-ros2`, `ap-companion`); основу для контуру стеження (`per-tracking`).
- **Якщо помилитися тут:** очікування «GPS ok» без таймауту й без запиту потоків → застосунок висить, уставки не йдуть, автопілот за своїм таймаутом виходить з Offboard (PX4) або зупиняється в GUIDED (ArduPilot) (`ap-companion`). Місія без пункту-заглушки → на ArduPilot першу точку мовчки замінено домом, маршрут коротший за задуманий (`ap-missions`). Два процеси MAVSDK на одному порту → однакові ідентифікатори, маршрутизація непередбачувана; розводять роутером і різними compid (`mav-routing`).

## practice
> **Паспорт лабораторної**
> - **Мета:** поставити MAVSDK 4, провести в SITL місію скриптом із таймаутом на кожному очікуванні, перевірити сиру місію й прогрес за числами й перенести скрипт на companion
> - **Обладнання та ПЗ:** Python venv з `mavsdk==4.2.1` і pymavlink, ArduCopter 4.7.2 SITL (`sim_vehicle.py -v ArduCopter`, екземпляр `-I 7`); для заліза — companion за mavlink-router, Mission Planner
> - **Вихідні дані:** немає; скрипт і вивід еталонного прогону (MAVSDK 4.2.1, ArduCopter 4.7.2 SITL) — у тексті другого кроку, точки маршруту 40/80/120 м на 20 м
> - **Кроки:** 1 — встановлення й перевірка версії; 2–3 — SITL (скрипт до `landed and disarmed`, розбір сирої місії); 4 — SITL на своїй машині (offboard, `kill -9`, `tc netem loss 100%`); перехід на залізо — стіл без пропелерів, потім поле
> - **Очікуваний результат:** версія пакета; прогін без TimeoutError; сирі елементи місії з перерахунком зміщень; прогрес і MISSION_CURRENT; частота відліків позиції; на залізі — вивантажена місія й прогрес
> - **Критерії зарахування:** `mavsdk.__version__` = 4.2.1, немає `mavsdk_server`; 2·N елементів, seq 0 — дім із `frame=0`; зміщення 40/80/120 м ±0.5 м; частота позиції = запитаній ±10 %; на залізі — вивантажена місія збіглася із завантаженою до 0.5 м, прогрес N/N, після RTL сам дизармиться; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** `TimeoutError: health: no result in 120 s` — не викликано `set_rate_health`/`set_rate_position`; облітаються дві точки з трьох — немає пункту-заглушки; прогрес `-1/0` — план «забутий» після невдалого `download_mission()`
> - **Безпека:** стіл — прогін до `arm()` без пропелерів; пропелери — лише після проходження скрипта в SITL; пілот сам армить і злітає в LOITER на 10 м, лишає стік газу посередині й тримає тумблер режимів; нікого ближче 15 м (7″ і більші та X8 — 30 м), геозона 150 м, стеля 30 м, дія RTL, failsafe за батареєю; тумблер в ALT_HOLD і назад у LOITER або в RTL (тумблер, який уже стоїть на LOITER, нічого не робить) — відхилення від лінії більше ніж 10 м, курс на людей, зміна режиму без команди, посадковий резерв

### Крок 1. Встановити MAVSDK 4 і переконатися, що це потрібна версія
Окреме віртуальне оточення, щоб не змішати з `mavsdk<4` із чужих проєктів. Перевірка версії й того, що старий виклик `System()` дає підказку, а не загадкову помилку:

```bash
python3 -m venv venv && ./venv/bin/pip install mavsdk==4.2.1 pymavlink
./venv/bin/python -c "import mavsdk; print(mavsdk.__version__)"
# 4.2.1
./venv/bin/python -c "from mavsdk import System; System()"
# TypeError: System is not constructed directly, get it from Mavsdk instead. Since v4, the 'mavsdk' package
# is the native MAVSDK binding ... To keep the old API, install 'mavsdk-grpc' ...
```

У встановленому пакеті немає каталогу `bin` з `mavsdk_server`, лише `lib/libcmavsdk.so` — так і має бути в 4.x.

### Крок 2. SITL і скрипт із таймаутом на кожному очікуванні
ArduCopter 4.7.2 SITL (зібраний `./waf copter` або через `sim_vehicle.py -v ArduCopter`) з параметрами `copter.parm`, дім — CMAC (−35.363261, 149.165230). У прогоні використано екземпляр `-I 7`, тому TCP-порт SERIAL0 — 5760 + 70 = 5830. Скрипт нижче проганявся цілком; кожен крок очікування обгорнуто в `first()` з таймаутом, потоки запитано явно (пастка 1), місія — з пунктом-заглушкою (пастка 3), вивантаження — через `MissionRaw` (пастка 4).

```python
"""MAVSDK-Python 4.x lab against ArduCopter 4.7.2 SITL: connect, health, GUIDED arm, takeoff,
telemetry subscription, mission upload + progress, RTL. Every wait has a timeout."""
import asyncio, json, sys, time
from mavsdk import log_subscribe, LogLevel
from mavsdk.asyncio import Mavsdk, Configuration, ComponentType
from mavsdk.asyncio.plugins.action import ActionAsync
from mavsdk.asyncio.plugins.telemetry import TelemetryAsync, FlightMode
from mavsdk.asyncio.plugins.mission import MissionAsync, MissionItem, MissionPlan, MissionError
from mavsdk.asyncio.plugins.mission_raw import MissionRawAsync
from mavsdk.asyncio.plugins.mavlink_direct import MavlinkDirectAsync, MavlinkMessage

URL = sys.argv[1] if len(sys.argv) > 1 else "tcpout://127.0.0.1:5830"
T0 = time.monotonic()
# keep only warnings/errors of the C++ core; print autopilot STATUSTEXT ourselves
log_subscribe(lambda lvl, msg, f, l: lvl < LogLevel.WARN)
def log(*a): print(f"[{time.monotonic()-T0:6.1f} s]", *a, flush=True)

async def first(gen, cond, timeout, what):
    """First item of an endless subscription that satisfies cond, or TimeoutError."""
    async def run():
        async for x in gen:
            if cond(x):
                return x
    try:
        return await asyncio.wait_for(run(), timeout)
    except asyncio.TimeoutError:
        raise TimeoutError(f"{what}: no result in {timeout} s") from None

async def main():
    cfg = Configuration.create_with_component_type(ComponentType.GROUND_STATION)
    async with Mavsdk(cfg) as sdk:
        log("MAVSDK", await sdk.version())
        await sdk.add_any_connection(URL)
        drone = await sdk.first_autopilot(timeout_s=10.0)
        if drone is None:
            raise TimeoutError("no autopilot in 10 s")
        log("autopilot:", (await drone.autopilot_type()).name, "sysid", await drone.get_system_id(),
            "vehicle:", (await drone.vehicle_type()).name)
        tel, act, mis = TelemetryAsync(drone), ActionAsync(drone), MissionAsync(drone)
        # ArduCopter 4.7: MAVn_* stream rates default to 0 -> ask for what we subscribe to
        await tel.set_rate_health(2.0)        # SYS_STATUS + EKF_STATUS_REPORT
        await tel.set_rate_position(5.0)      # GLOBAL_POSITION_INT
        # Mission progress comes from MISSION_CURRENT (id 42): no MAVSDK set_rate_* for it -> raw command
        ack = await MavlinkDirectAsync(drone).send_command(MavlinkMessage(
            message_name="COMMAND_LONG", system_id=245, component_id=190, target_system_id=1, target_component_id=1,
            fields_json=json.dumps({"target_system": 1, "target_component": 1, "command": 511,   # SET_MESSAGE_INTERVAL
                                    "param1": 42, "param2": 500000})))                       # 42 = MISSION_CURRENT, 2 Hz
        log("rates requested: health 2 Hz, position 5 Hz, MISSION_CURRENT 2 Hz -> ack", json.loads(ack.fields_json)["result"])
        last = None
        def ready(h):
            nonlocal last
            k = (h.is_global_position_ok, h.is_home_position_ok, h.is_armable)
            if k != last:
                log(f"health: global_pos={k[0]} home={k[1]} armable={k[2]}"); last = k
            return k[0] and k[1]
        await first(tel.subscribe_health(), ready, 120, "health")

        home = await tel.home()
        wp = lambda dn: MissionItem(latitude_deg=home.latitude_deg + dn / 111_320, longitude_deg=home.longitude_deg,
                                        relative_altitude_m=20, speed_m_s=5, is_fly_through=True,
                                        vehicle_action=MissionItem.VehicleAction.NONE)
        # ArduPilot keeps seq 0 for home and overwrites it: without a placeholder the first point is lost
        plan = MissionPlan([wp(0)] + [wp(dn) for dn in (40, 80, 120)])
        t = time.monotonic(); await mis.upload_mission(plan)
        log(f"mission uploaded: {len(plan.mission_items)} items in {time.monotonic()-t:.2f} s")
        try:
            await mis.download_mission()
        except MissionError as e:
            log("Mission.download_mission ->", e.result.name)   # ArduPilot item 0 = home
            await mis.upload_mission(plan)                       # the failed download dropped the plan: upload again
            log("re-uploaded after the failed download")
        raw = await MissionRawAsync(drone).download_mission()
        for it in raw:
            log(f"  raw seq={it.seq} frame={it.frame} cmd={it.command} x={it.x} y={it.y} z={it.z:.1f}")

        await act.set_takeoff_altitude(10.0)
        await act.arm(); log("armed in", FlightMode(await tel.flight_mode()).name)
        await act.takeoff(); log("takeoff accepted, mode now", FlightMode(await tel.flight_mode()).name, "(= ArduCopter GUIDED)")
        p = await first(tel.subscribe_position(), lambda p: p.relative_altitude_m > 9.0, 40, "climb to 9 m")
        log(f"altitude {p.relative_altitude_m:.1f} m reached")

        await mis.start_mission(); log("mission started, mode:", FlightMode(await tel.flight_mode()).name, "(= AUTO)")
        n = 0
        async def progress():
            async for pr in mis.subscribe_mission_progress():
                log(f"progress {pr.current}/{pr.total}")
                if pr.current == pr.total:
                    return
        async def pos_log():
            nonlocal n
            async for p in tel.subscribe_position():
                n += 1
        async def raw_current():
            async for msg in MavlinkDirectAsync(drone).subscribe_message("MISSION_CURRENT"):
                f = json.loads(msg.fields_json)
                if f["seq"] != getattr(raw_current, "seq", None):
                    raw_current.seq = f["seq"]; log(f"MISSION_CURRENT seq={f['seq']} total={f.get('total')} state={f.get('mission_state')}")
        logger = asyncio.create_task(pos_log()); rc = asyncio.create_task(raw_current())
        await asyncio.wait_for(progress(), 150); rc.cancel()
        logger.cancel()
        log(f"position samples received during mission: {n}")
        await act.return_to_launch(); log("RTL sent, mode:", FlightMode(await tel.flight_mode()).name)
        await first(tel.subscribe_armed(), lambda a: not a, 120, "disarm after RTL")
        log("landed and disarmed")

asyncio.run(main())
```

**Як запустити і як читати.** Збережи блок як `mavsdk_lab.py` поруч із текою `venv` з кроку 1, запусти SITL в іншому терміналі й виконай `./venv/bin/python mavsdk_lab.py`. Без аргументу він підключається до `tcpout://127.0.0.1:5830`, екземпляра SITL 7, як вище; для SITL, запущеного без `-I`, вкажи адресу сам: `./venv/bin/python mavsdk_lab.py tcpout://127.0.0.1:5760` для голого `arducopter` або порт 5762 під `sim_vehicle.py`, де 5760 уже займає MAVProxy. Як надруковано, запускай його лише із SITL: він сам армить і злітає; що прибрати перед залізом, дивись нижче в розділі «Перехід на реальне залізо». Кожен рядок виводу починається із секунд від старту скрипта, далі один крок:
- підключення
- здоров'я
- арм
- зліт
- хід місії
- RTL
- посадка
Якщо очікування сплило, скрипт зупиняється з `TimeoutError` та іменем кроку, на який чекав.

Вивід прогону (MAVSDK 4.2.1, ArduCopter 4.7.2 SITL, 25.11.2026; рядок `[Error]` — лог ядра MAVSDK рівня ERROR, його пропускає фільтр):

```text
[   0.0 s] MAVSDK v4.2.1
[   0.9 s] autopilot: ARDUPILOT sysid 1 vehicle: MULTICOPTER
[   1.1 s] rates requested: health 2 Hz, position 5 Hz, MISSION_CURRENT 2 Hz -> ack 0
[   1.9 s] health: global_pos=False home=False armable=False
[  20.0 s] health: global_pos=False home=True armable=False
[  23.5 s] health: global_pos=False home=True armable=True
[  42.0 s] health: global_pos=True home=True armable=True
[  42.1 s] mission uploaded: 4 items in 0.09 s
[09:25:53|Error] Waypoint frame 0 not supported (mission_impl.cpp:709)
[  42.1 s] Mission.download_mission -> UNSUPPORTED
[  42.2 s] re-uploaded after the failed download
[  42.3 s]   raw seq=0 frame=0 cmd=16 x=-353632610 y=1491652299 z=584.1
[  42.3 s]   raw seq=1 frame=0 cmd=178 x=0 y=0 z=0.0
[  42.3 s]   raw seq=2 frame=3 cmd=16 x=-353629017 y=1491652299 z=20.0
[  42.3 s]   raw seq=3 frame=0 cmd=178 x=0 y=0 z=0.0
[  42.3 s]   raw seq=4 frame=3 cmd=16 x=-353625424 y=1491652299 z=20.0
[  42.3 s]   raw seq=5 frame=0 cmd=178 x=0 y=0 z=0.0
[  42.3 s]   raw seq=6 frame=3 cmd=16 x=-353621830 y=1491652299 z=20.0
[  42.3 s]   raw seq=7 frame=0 cmd=178 x=0 y=0 z=0.0
[  42.3 s] armed in STABILIZED
[  42.3 s] takeoff accepted, mode now OFFBOARD (= ArduCopter GUIDED)
[  50.8 s] altitude 9.2 m reached
[  50.8 s] mission started, mode: MISSION (= AUTO)
[  51.0 s] progress 1/4
[  51.0 s] MISSION_CURRENT seq=2 total=7 state=3
[  61.5 s] progress 2/4
[  61.5 s] MISSION_CURRENT seq=4 total=7 state=3
[  69.5 s] progress 3/4
[  69.5 s] MISSION_CURRENT seq=6 total=7 state=3
[  80.0 s] progress 4/4
[  80.0 s] position samples received during mission: 146
[  80.0 s] RTL sent, mode: RETURN_TO_LAUNCH
[ 137.0 s] landed and disarmed
```

### Крок 3. Прочитати сиру місію і прогрес
Розбери вивід, а не вір йому на слово. Координати в сирих елементах — градуси·10⁷: seq 2 відрізняється від дому за широтою на −353629017 − (−353632610) = 3593 одиниці = 0.0003593°, це 3593·10⁻⁷·111 320 м ≈ 40.0 м на північ; seq 4 — 7186 одиниць ≈ 80.0 м, seq 6 — 10 780 одиниць ≈ 120.0 м. Пункт-заглушка (0 м) ліг у seq 0 і був замінений домом: `frame=0` (MAV_FRAME_GLOBAL, висота AMSL 584.1 м), а всі справжні точки — `frame=3` (MAV_FRAME_GLOBAL_RELATIVE_ALT, 20 м над домом). Непарні seq — `cmd=178` (DO_CHANGE_SPEED), їх додав MAVSDK з `speed_m_s=5`. MISSION_CURRENT показує сирий seq (2, 4, 6) і `total=7` (8 елементів мінус дім — так поле визначено в common.xml), а плагін Mission — свій лік пунктів плану (1/4 … 4/4); `state=3` — MISSION_STATE_ACTIVE. 146 відліків позиції за 80.0 − 50.8 = 29.2 с дають 5.0 Гц — рівно запитане `set_rate_position(5)`.

### Крок 4. Розширення на своїй машині: offboard і обрив каналу
У цій редакції модуля не проганялося, критерії — з теорії. (а) Швидкості NED по 5 с у чотири боки через `OffboardAsync` (PX4: Offboard; ArduPilot: той самий GUIDED). Посеред квадрата `kill -9` скрипта й за логом — час до зміни режиму (PX4, порівняй із `COM_OF_LOSS_T` = 1 с) або до зупинки в GUIDED (ArduPilot; вимірювання на SITL 4.7.2 у модулі ap-companion: спад швидкості починається через 3.2–3.3 с після останньої цілі за `GUID_TIMEOUT` = 3 с, зупинка < 0.2 м/с — через 4.3 с). (б) Між SITL і скриптом `tc netem loss 100%` на 5 с під час місії: що видав `is_connected_state()`, що зробив автопілот, чи продовжив скрипт без перезапуску.

### Перехід на реальне залізо
Той самий скрипт на companion з адресою `serial:///dev/ttyAMA0:921600` або, краще, `udpin://0.0.0.0:14540` за mavlink-router (модуль comp-raspberry). Порядок: пропелери знято; запуск до кроку `arm()` — перевірити, що здоров'я приходить і що потоки запитано на цьому каналі (у Mission Planner MAVLink Inspector видно частоти, які попросив скрипт); місію завантажити й вивантажити назад через `MissionRaw`, звірити координати за методикою кроку 3. Пропелери ставлять лише після того, як увесь скрипт пройшов у SITL до `landed and disarmed`. Нікого ближче 15 м (для 7″ і більших та для X8 — 30 м) від маршруту 120 м; геозону задано (циліндр радіусом 150 м навколо точки зльоту, стеля 30 м, дія RTL); failsafe за батареєю задано. Виклики `act.arm()` і `act.takeoff()` зі скрипта прибрано: пілот армить і злітає в LOITER на 10 м вручну, лишає стік газу посередині й тримає тумблер режимів (положення LOITER, ALT_HOLD і RTL), і лише потім скрипт запускає місію (точки на 20 м, як у скрипті). Переривання: перевести тумблер режимів в ALT_HOLD і, коли режим змінився, назад у LOITER, або в RTL, якщо апарат відхилився від лінії між точками більше ніж на 10 м, іде на людей, змінив режим без команди або батарея дійшла до резерву на посадку. Скрипт вмикає AUTO через MAVLink, тому тумблер від зльоту так і стоїть на LOITER, а ArduPilot реагує лише на зміну його положення: просто «перемкнути в LOITER» нічого не дасть. Зі стіком газу внизу ALT_HOLD і LOITER знижуються на повній швидкості. Приймання на залізі: вивантажена місія збігається із завантаженою до 0.5 м за кожною точкою; прогрес доходить до N/N; після RTL апарат дизармиться сам.

Самоперевірка: лабораторну виконано, коли (SITL) `mavsdk.__version__` = 4.2.1 і в пакеті є `lib/libcmavsdk.so`, але немає `mavsdk_server`; скрипт проходить до `landed and disarmed` без жодного TimeoutError; у сирій місії 2·N елементів для N пунктів зі швидкістю, seq 0 — дім із `frame=0`, а зміщення точок за широтою, перераховані за формулою Δ·10⁻⁷·111 320, збігаються із заданими 40/80/120 м з точністю ±0.5 м; прогрес плагіна йде 1/N … N/N, а MISSION_CURRENT — за парними seq; частота відліків позиції = запитаній ±10 %. На залізі додатково виконано три критерії приймання з попереднього підрозділу.

**Еталон для самоперевірки.** Правильний прогін виглядає як вивід кроку 2: здоров'я за 40–45 с після старту SITL (EKF починає використовувати GPS), 8 сирих елементів для 4 пунктів, прогрес 1/4 … 4/4, 5 Гц позиції. Типові неправильні результати:
1. `TimeoutError: health: no result in 120 s` за живого SITL — не викликано `set_rate_health`/`set_rate_position`, потоки ArduCopter 4.7 типово 0
2. із трьох точок маршруту облітаються дві, а seq 0 містить координати дому — немає пункту-заглушки
3. прогрес `-1/0`, хоча MISSION_CURRENT іде, — план «забутий» після невдалого `download_mission()`, його треба завантажити знову
4. `no autopilot in 10 s`, хоча SITL працює, — TCP-порт уже зайнятий іншим клієнтом.

## diagnostics
- **Симптом:** скрипт MAVSDK висить на старті або падає за таймаутом здоров'я
  - Можлива причина: на ArduPilot 4.7 не запитано потоки (`MAVn_*` = 0 у Copter); очікування `health` без таймауту на апараті без GPS/home; не та адреса підключення (udpin проти udpout).
  - Що зробити: `set_rate_health`, `set_rate_position` до підписки; `asyncio.wait_for`; перевірити адресу й версію MAVSDK.
- **Симптом:** `ModuleNotFoundError`/`ImportError: No module named 'mavsdk.action'` або `TypeError: System is not constructed directly`
  - Можлива причина: код під gRPC-пакет (`mavsdk<4`) запущено з `mavsdk` 4.x.
  - Що зробити: `import mavsdk_grpc as mavsdk` після `pip install mavsdk-grpc`, або `mavsdk<4` у requirements, або переписати за таблицею відповідності.
- **Симптом:** на ArduPilot маршрут коротший, перша точка зникла
  - Можлива причина: seq 0 зайнятий домом, перший `MissionItem` затерто.
  - Що зробити: пункт-заглушка першим або `MissionRaw` з явним домом; перевіряти вивантаженням через `MissionRaw`.
  - Що видно в лозі: у вивантаженій місії seq 0 з `frame=0` і координатами дому.
- **Симптом:** `download_mission()` → `UNSUPPORTED`, після цього прогрес `-1/0`
  - Можлива причина: плагін Mission не приймає дім у MAV_FRAME_GLOBAL; невдале вивантаження скинуло збережений план.
  - Що зробити: вивантажувати через `MissionRawAsync`, план завантажити заново.
- **Симптом:** PX4 одразу виходить з Offboard
  - Можлива причина: уставки не йшли до `offboard.start()` або йдуть рідше ніж 2 Гц.
  - Що зробити: надіслати початкову уставку до старту; окрема задача з частотою 10–20 Гц.
- **Симптом:** `upload_mission` іноді падає з timeout по радіо
  - Можлива причина: втрати на повільному каналі, замало повторів типово.
  - Що зробити: завантажувати швидким каналом/через companion; дивитися tlog — який пункт загублено.
- **Симптом:** два скрипти заважають один одному, другий не бачить автопілот
  - Можлива причина: обидва займають один порт (TCP-порт SITL приймає одного клієнта) або один compid.
  - Що зробити: роутер з окремими endpoints, різні compid.

## references
- MAVSDK — Guide and Python API | https://mavsdk.mavlink.io/main/en/ | primary | A
- MAVSDK v4.2.1 — README (bindings, mavsdk-grpc) | https://github.com/mavlink/MAVSDK/blob/v4.2.1/README.md | primary | A
- MAVSDK v4.2.1 — Migrating from MAVSDK-Python (docs source) | https://github.com/mavlink/MAVSDK/blob/v4.2.1/docs/en/python/migration.md | primary | A
- MAVSDK v4.2.1 — telemetry_impl.cpp (ArduPilot health from EKF_STATUS_REPORT) | https://github.com/mavlink/MAVSDK/blob/v4.2.1/cpp/src/mavsdk/plugins/telemetry/telemetry_impl.cpp | primary | A
- MAVSDK v4.2.1 — action_impl.cpp (takeoff on ArduPilot) | https://github.com/mavlink/MAVSDK/blob/v4.2.1/cpp/src/mavsdk/plugins/action/action_impl.cpp | primary | A
- mavsdk on PyPI (release dates) | https://pypi.org/project/mavsdk/ | primary | A
- ArduPilot Copter-4.7.2 — GCS_MAVLink_Parameters.cpp (MAVn_* stream rates) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/libraries/GCS_MAVLink/GCS_MAVLink_Parameters.cpp | primary | A
- MAVSDK-Python (gRPC client, now mavsdk-grpc) | https://github.com/mavlink/MAVSDK-Python | primary | A
- MAVROS | https://github.com/mavlink/mavros | primary | A
- PX4 — Offboard mode (timeouts, COM_OF_LOSS_T; v1.18.0 docs source) | https://github.com/PX4/PX4-Autopilot/blob/v1.18.0/docs/en/flight_modes/offboard.md | primary | A
- ArduPilot — Copter commands in Guided mode | https://ardupilot.org/dev/docs/copter-commands-in-guided-mode.html | primary | A

## checklist
- Вибираю шар (сирий протокол, pymavlink, MAVSDK, MAVROS) під задачу й пояснюю чому
- Знаю, який пакет MAVSDK стоїть (`mavsdk` 4.x нативний або `mavsdk-grpc`), і переношу код за таблицею відповідності
- На ArduPilot 4.7 запитую потоки, кладу пункт-заглушку в seq 0, вивантажую місію через MissionRaw
- Пишу асинхронний код із таймаутами й скасуванням задач, пам'ятаю про необмежені черги підписок
- Керую в Offboard/GUIDED і знаю таймаути уставок
- Перевіряю поведінку системи в разі обриву зв'язку і «смерті» скрипта

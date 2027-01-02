---
id: ros2-ardupilot
title: "ROS 2 + ArduPilot: AP_DDS і MAVROS, один вузол — два маршрути"
level: L3
readingTime: 60 хв
firmware: ArduPilot 4.7 (AP_DDS; звірено з 4.7.3, лабораторну знято на SITL 4.7.2) · ROS 2 Humble
status: published
added: 2026-11-08
tags:
  - ROS 2
  - ArduPilot
  - AP_DDS
  - MAVROS
  - GUIDED
related:
  - ros2-px4
  - ap-companion
  - mav-sdk
next:
  - per-tracking
source: i18n/en/content/ros2/ros2-ardupilot.md
source_hash: 08d3c6f7cf20
---

## summary
В ArduPilot два шляхи в ROS 2. **AP_DDS** — вбудований у прошивку DDS-клієнт (той самий принцип, що й uXRCE-DDS у PX4): топіки `/ap/*` в ENU і стандартних типах ROS, сервіси арму й зміни режиму, керування швидкістю через `/ap/cmd_vel`. **MAVROS** — міст MAVLink ↔ ROS, який працює з будь-якою прошивкою і з повним набором функцій MAVLink, ціною зайвого шару. Модуль розбирає обидва за вихідним кодом і документацією, порівнює з маршрутом PX4 і показує, як той самий автомат станів з модуля ros2-px4 літає квадрат на ArduPilot через AP_DDS. Усе про AP_DDS звірено з вихідним кодом Copter-4.7.2: параметри `DDS_*` та їхні типові значення (`DDS_ENABLE` у збірці з DDS уже 1), цикл підключення до агента й гонитва завантаження з companion, повний список топіків і сервісів з QoS і частотами, перетворення кадрів — зокрема місце, де `base_link` у 4.7.2 поводиться не за REP-103. Лабораторна: перевірка, чи є AP_DDS у твоїй збірці, і чисельна перевірка перетворень кадрів (виконано), потім квадрат у SITL через AP_DDS і через MAVROS з порівняльною таблицею затримок — процедура за документацією ArduPilot, в оточенні автора не проганялася (немає ROS 2 Humble).

## theory
### AP_DDS: як підключити
У прошивці — клієнт DDS (`libraries/AP_DDS`, eProsima Micro XRCE-DDS Client), ззовні — агент micro-ROS (`micro_ros_agent`), який виводить дані в DDS-мережу ROS 2. Клієнт легкий: він сам не бере участі у виявленні DDS, а через агента створює учасника `ap`, видавців, підписників і сервіси.

{{diagram:uxrce-scheme|Схема та сама, що в PX4: клієнт у прошивці, агент на companion, звичайні топіки ROS 2 ззовні.}}

**Збірка.** AP_DDS компілюється лише з ключем `--enable-DDS` (`Tools/ardupilotwaf/boards.py`: без ключа `AP_DDS_ENABLED=0`, якщо його не ввімкнув hwdef плати). Для збірки потрібні генератор `microxrceddsgen` у `PATH` (`libraries/AP_DDS/wscript` шукає його як обов'язковий) і підмодулі `modules/Micro-XRCE-DDS-Client` та `modules/Micro-CDR`. Генератор — форк ArduPilot `Micro-XRCE-DDS-Gen`, для ArduPilot 4.7 і новіших — гілка `v4.7.0`, до 4.7 — `v4.5.1` (ArduPilot dev wiki, «Install ROS 2»). Підтримувана версія ROS 2 за тією самою сторінкою — лише Humble (на листопад 2026); агент — `micro-ROS-Agent`, гілка `humble` (`Tools/ros2/ros2.repos`). Звичайна збірка SITL цих параметрів не має: у SITL 4.7.2 без ключа `DDS_ENABLE` відповідає «немає такого параметра», а в бінарнику немає жодного рядка `rt/ap/` (перевірено в практиці). Це перша перевірка, коли «топіків немає».

**Транспорт.** UDP — `DDS_UDP_PORT` (типово 2019) і адреса агента `DDS_IP0`…`DDS_IP3`; типово 127.0.0.1 у SITL і 192.168.144.2 на платах ChibiOS (`AP_DDS_config.h`). UDP на залізі потребує мережевого стека ArduPilot (`AP_NETWORKING_ENABLED`: Ethernet на платі або PPP по UART), інакше — послідовний порт: `SERIALn_PROTOCOL = 45` (DDS XRCE) і швидкість `SERIALn_BAUD` (у `dds_serial.parm` пакета `ardupilot_sitl` — 115). Один порт — один протокол: UART під DDS уже не віддає MAVLink, тому companion з ROS 2 і MAVLink-роутером займає два порти FC або Ethernet.

| Параметр (4.7.2) | Типово | Діапазон | Що робить |
|---|---|---|---|
| `DDS_ENABLE` | 1 (якщо DDS вкомпільовано) | 0, 1; перезавантаження | вмикає клієнт; 0 — вимкнути, не чіпаючи збірку |
| `DDS_UDP_PORT` | 2019 | 1–65535 | порт агента |
| `DDS_IP0`…`DDS_IP3` | 127.0.0.1 (SITL), 192.168.144.2 (ChibiOS) | октети | адреса агента |
| `DDS_DOMAIN_ID` | 0 | 0–232 | `ROS_DOMAIN_ID` (0 — типове значення ROS 2, як за незаданої ROS_DOMAIN_ID) |
| `DDS_TIMEOUT_MS` | 1000 мс | 1–10000 | очікування відповіді агента на пінг |
| `DDS_MAX_RETRY` | 10 | 0–100; 0 — без межі | пінгів у пачці до повідомлення «exiting» |
| `SERIALn_PROTOCOL` | — | 45 = DDS XRCE | DDS по UART |

Усі параметри `DDS_*` потребують перезавантаження (`@RebootRequired: True` в `AP_DDS_Client.cpp`). У пакеті `ardupilot_sitl` є готові набори: `dds_udp.parm` (`DDS_ENABLE 1`, `DDS_UDP_PORT 2019`) і `dds_serial.parm` (`DDS_ENABLE 1`, `SERIAL1_BAUD 115`, `SERIAL1_PROTOCOL 45`). Типи специфічних для ArduPilot повідомлень — пакет `ardupilot_msgs` (`Tools/ros2/ardupilot_msgs`): повідомлення `Status`, `GlobalPosition`, `Rc`, `Airspeed`, сервіси `ArmMotors`, `ModeSwitch`, `Takeoff`; гілка пакета має збігатися з прошивкою.

### Цикл підключення і гонитва завантаження
Потік AP_DDS (`AP_DDS_Client::main_loop`, 4.7.2) після ініціалізації транспорту пінгує агента: кожен пінг чекає відповіді `DDS_TIMEOUT_MS`, пачка — `DDS_MAX_RETRY` пінгів. Якщо пачка без відповіді, у GCS іде `DDS: No ping response, exiting` — і цикл **триває** (`continue`), попри слово «exiting»: за типових значень клієнт пробує знову кожні 10 с, безкінечно. З `DDS_MAX_RETRY = 0` він пінгує без пачок і пише `No ping response, retrying` після кожного невдалого пінгу — раз на секунду, що засмічує повідомлення GCS. Після відповіді створюються сесія і сутності (`DDS: Initialization passed`); усередині сесії клієнт пінгує агента кожні 500 мс (`DELAY_PING_MS`) і після трьох пропусків поспіль (> 2) пише `No ping response, disconnecting` і повертається до пінгів. Усе це — висновок із коду; поведінку «exiting, але триває» варто один раз побачити в SITL.

Практичний наслідок — гонитва завантаження. FC готовий за секунди, Raspberry Pi з агентом — за десятки секунд. Якщо агент піднімається на 35-й секунді (орієнтир курсу для Pi із systemd-сервісом), GCS встигає показати три «exiting» (на 12, 22 і 32 с), а сесія створюється за першого пінгу після старту агента. Це не помилка конфігурації; помилка — вирішити за цими повідомленнями, що DDS «впав», і полізти змінювати параметри.

{{diagram:ros2-ap-dds-boot-race|Клієнт ArduPilot пінгує агента пачками по 10 × 1 с і після кожної пише «exiting», але не здається: агент, який піднявся на 35-й секунді, підключається за наступного пінгу.}}

### Що публікує і приймає AP_DDS
Повний список 4.7.2 — з `AP_DDS_Topic_Table.h` і `AP_DDS_Service_Table.h`; частоти — із затримок в `AP_DDS_config.h` (публікація, коли від попередньої минуло більше за затримку, тому 33 мс дають ≈ 30 Гц). Ім'я DDS-топіка `rt/ap/…` у ROS 2 видно як `/ap/…`; запит сервісу `rq/ap/get_parametersRequest` — як сервіс `/ap/get_parameters`.

| Топік/сервіс | Тип | Частота, QoS | Призначення |
|---|---|---|---|
| `/ap/pose/filtered` | `geometry_msgs/PoseStamped` | ≈ 30 Гц, BEST_EFFORT | локальна поза з EKF відносно home, ENU (у `header.frame_id` прошивка пише `base_link`) |
| `/ap/twist/filtered` | `geometry_msgs/TwistStamped` | ≈ 30 Гц, BEST_EFFORT | швидкість: лінійна у світових ENU, кутова в осях корпусу FLU; у `header.frame_id` стоїть `base_link` — для лінійної частини йому не вір |
| `/ap/geopose/filtered`, `/ap/navsat` | `geographic_msgs/GeoPoseStamped`, `sensor_msgs/NavSatFix` | ≈ 30 Гц / за GPS, BEST_EFFORT | глобальна поза, GNSS (`frame_id` = номер приймача) |
| `/ap/gps_global_origin/filtered` | `geographic_msgs/GeoPointStamped` | 1 Гц, BEST_EFFORT | початок координат EKF |
| `/ap/goal_lla` | `geographic_msgs/GeoPointStamped` | при зміні (перевірка 5 Гц), RELIABLE + TRANSIENT_LOCAL | поточна ціль навігації |
| `/ap/battery` | `sensor_msgs/BatteryState` | 1 Гц, BEST_EFFORT | батарея |
| `/ap/status` | `ardupilot_msgs/Status` | у разі зміни, інакше 2 Гц; RELIABLE + TRANSIENT_LOCAL | armed, mode, flying, external_control, failsafe |
| `/ap/rc`, `/ap/airspeed` | `ardupilot_msgs/Rc`, `ardupilot_msgs/Airspeed` | 10 Гц / ≈ 30 Гц, BEST_EFFORT | пульт; повітряна швидкість |
| `/ap/imu/experimental/data` | `sensor_msgs/Imu` | 200 Гц, BEST_EFFORT | IMU, експериментально, осі корпусу FRD, без перетворення |
| `/ap/tf_static`, `/ap/clock`, `/ap/time` | tf2, `rosgraph_msgs/Clock`, `builtin_interfaces/Time` | одноразово (RELIABLE + TRANSIENT_LOCAL) / 100 Гц (RELIABLE) | кріплення GPS до `base_link`, годинник для sim time |
| `/ap/cmd_vel` (вхід) | `geometry_msgs/TwistStamped` | BEST_EFFORT | швидкість у GUIDED; frame `map` (ENU) або `base_link` |
| `/ap/cmd_gps_pose` (вхід) | `ardupilot_msgs/GlobalPosition` | BEST_EFFORT | глобальна ціль у GUIDED (frame `map`) |
| `/ap/joy`, `/ap/tf` (вхід) | `sensor_msgs/Joy`, `tf2_msgs/TFMessage` | BEST_EFFORT | `/ap/joy` підміняє канали пульта 1–8, можливо й тумблер режимів (відпускає через `RC_OVERRIDE_TIME`, 3 с): у польоті без потреби не використовуй; `/ap/tf` — зовнішня одометрія |
| `/ap/arm_motors`, `/ap/mode_switch`, `/ap/prearm_check`, `/ap/experimental/takeoff` | сервіси | — | арм, режим (номер режиму Copter: GUIDED = 4, LAND = 9), передарм (`std_srvs/Trigger`), зліт |
| `/ap/set_parameters`, `/ap/get_parameters` | `rcl_interfaces` сервіси | — | параметри ArduPilot як параметри ROS 2 |

Важливо: AP_DDS сам перетворює ENU ↔ NED — для `cmd_vel` за `header.frame_id` (`map` — світові ENU, `base_link` — корпус). Позиція: x_ENU = схід = y_NED, y_ENU = північ = x_NED, z_ENU = −z_NED; орієнтація — перестановка компонент кватерніона й поворот на 90° навколо z, щоб курс «на північ» став 90° за ENU. Швидкість рискання в `cmd_vel` інвертується (ROS: проти годинникової стрілки — додатно). Будь-який інший `frame_id` (наприклад, `odom`) мовчки відкидається. Тобто на відміну від PX4 твій ROS-вузол живе в домовленостях ROS — з двома застереженнями. `/ap/imu/experimental/data` не перетворюється: він в осях корпусу FRD (`base_link_ned`), а кватерніон лежить у полях x, y, z, w у порядку w, x, y, z. Для `base_link` код 4.7.2 інвертує лише z (`{x, y, -z}`), а y лишає як є і повертає вектор матрицею корпусу FRD (`AP_DDS_ExternalControl.cpp`, так само в master на листопад 2026): за REP-103 `linear.y > 0` — ліворуч, а за кодом апарат піде праворуч. Це висновок із коду, перевірений чисельно в практиці (крок 2), але не польотом; перш ніж використовувати `base_link` для бічного руху, перевір знак у SITL, а надійний шлях — надсилати швидкості в `map`.

Ще два факти з коду. Уставки `cmd_vel` і `cmd_gps_pose` приймаються, лише якщо апарат у GUIDED (або в AUTO на пункті NAV_GUIDED) і заармлений (`AP_ExternalControl_Copter::ready_for_external_control`), інакше мовчки відкидаються. Поле `external_control` в `/ap/status` у 4.7.2 завжди `true` («to be filled after PR#28429» в `AP_DDS_Client.cpp`) — спиратися на нього не можна. QoS: пози й швидкості — BEST_EFFORT, `/ap/status`, `/ap/goal_lla` і `tf_static` — RELIABLE + TRANSIENT_LOCAL (підписник BEST_EFFORT сумісний і з тим, і з іншим; `tf_static` зручніше читати з `--qos-durability transient_local`, як у README).

### Порядок дій в ArduPilot
ArduCopter армиться лише в режимі, який дозволяє арм (GUIDED підходить), і лише після pre-arm перевірок. Зліт у GUIDED — окрема команда (сервіс takeoff — аналог `MAV_CMD_NAV_TAKEOFF`, викликає `AP_Vehicle::start_takeoff`), без неї апарат на землі ігнорує будь-які уставки швидкості, і вгору теж. Не шли `cmd_vel`, поки набір висоти не закінчено: перша ж уставка замінить зліт, і апарат залишиться на землі або перестане підніматися (`mode_guided.cpp`). Послідовність у вузлі: GUIDED → arm → takeoff(alt) → уставки швидкості/позиції → LAND. Таймаут уставок швидкості в GUIDED — `GUID_TIMEOUT` (секунди, типово 3 с — `ArduCopter/Parameters.cpp` 4.7.2): якщо `cmd_vel` перестав надходити, апарат зупиниться і зависне в GUIDED. Коли потік повернеться, він одразу полетить знову, без підтвердження. У цілі `/ap/cmd_gps_pose` такої зупинки немає: апарат долетить до точки, навіть якщо вузол помер. `cmd_vel` іде в той самий підрежим VelAccel (`set_vel_NED_ms` → `set_vel_accel_NED_m`), що й `SET_POSITION_TARGET_LOCAL_NED` з маскою швидкості, тому вимір з модуля ap-companion переноситься один до одного: спад швидкості через 3.2–3.3 с після останньої уставки, стоп < 0.2 м/с — через 4.3 с. Це той самий принцип «доказу життя», що й Offboard у PX4.

{{diagram:ap-dds-guided-seq|Порядок важливий: GUIDED, арм, окремий takeoff і лише потім потік cmd_vel у фреймі map; замовк — через GUID_TIMEOUT апарат зупиняється.}}

### MAVROS
MAVROS — вузол, який тримає MAVLink-з'єднання і розкладає його по плагінах: `/mavros/state` (підключення, armed, mode), `/mavros/local_position/pose`, `/mavros/setpoint_position/local`, `/mavros/setpoint_velocity/cmd_vel`, сервіси `/mavros/cmd/arming`, `/mavros/set_mode`, `/mavros/cmd/takeoff`, `/mavros/mission/push`, параметри, геозони, повний доступ до будь-якого MAVLink-повідомлення через `mavros_msgs/Mavlink`. Він теж перетворює ENU ↔ NED. Запуск: `ros2 launch mavros apm.launch fcu_url:=udp://:14550@` (підключення до SITL або до роутера на companion).

Коли MAVROS кращий за AP_DDS:
- потрібен функціонал, якого немає в AP_DDS (місії, геозона, камера, довільні MAVLink-повідомлення, увесь список параметрів)
- парк змішаний (одна кодова база для ArduPilot і PX4 через MAVLink)
- прошивка без DDS
Коли AP_DDS кращий:
- менше шарів і затримка
- стандартні типи ROS
- немає MAVLink-трафіку на companion для ROS-частини

### Порівняння маршрутів
| | PX4 uXRCE-DDS | ArduPilot AP_DDS | MAVROS |
|---|---|---|---|
| Що на дроті | uORB-структури через XRCE | DDS-клієнт, стандартні типи ROS | MAVLink |
| Система координат на боці ROS | NED/FRD (перетворюєш сам) | ENU/FLU (перетворює прошивка) | ENU/FLU (перетворює MAVROS) |
| Сумісність версій | px4_msgs = версія PX4, суфікси _vN | ardupilot_msgs з тієї самої гілки | діалект MAVLink, стабільно |
| Охоплення функцій | усе, що в dds_topics.yaml | набір /ap/*, зростає | майже весь MAVLink |
| Зовнішнє керування | Offboard, потік > 2 Гц | GUIDED, `GUID_TIMEOUT` | GUIDED/Offboard через setpoint_* |

### Один автомат, дві обгортки
`ap_dds_square.py` використовує той самий `OffboardFSM`, що й вузол PX4. Відмінності лише в обгортці: спостереження з `/ap/status` і `/ap/pose/filtered` (ENU → NED для автомата), «режим зовнішнього керування» = GUIDED, запит арму перетворюється на «спершу GUIDED, потім arm», для виходу на висоту після арму — сервіс takeoff (у стані TAKEOFF), уставки позиції автомата перетворюються на швидкість (П-регулятор з обмеженням 3 м/с) на `/ap/cmd_vel` у фреймі `map`. Логіка захистів і всі тести автомата лишаються чинними.

### Місце в системі

- **Отримує:** збірку прошивки з `--enable-DDS` і вільний UART або Ethernet FC (`ap-companion`); позу й швидкість з EKF як `/ap/pose/filtered` і `/ap/twist/filtered` (`ap-ekf`); правила GUIDED і `GUID_TIMEOUT` (`ap-companion`); автомат `OffboardFSM` (`ros2-px4`); для MAVROS — потік MAVLink (`mav-sdk`).
- **Віддає:** `/ap/cmd_vel` — режиму GUIDED; топіки `/ap/*` в ENU і стандартних типах ROS — плануванню (`ros2-nav`) і вузлам застосунку (`ros2-app-arch`).
- **Якщо помилитися тут:** у `cmd_vel` вказано `frame_id` `base_link` замість `map` → швидкість трактується в осях корпусу → план з `ros2-nav` веде апарат не туди (а бічні команди в `base_link` у 4.7.2 ще й з оберненим знаком). Агент на companion стартує пізніше за FC → у GCS «DDS: No ping response, exiting», що легко сприйняти за відмову, хоча клієнт підключиться сам. Уставки пішли до команди takeoff або до кінця набору висоти → апарат на землі їх ігнорує, автомат чекає висоту до таймауту; порядок дій GUIDED — в `ap-companion`.

## practice
> **Паспорт лабораторної**
> - **Мета:** перевірити, чи є AP_DDS у збірці, чисельно перевірити перетворення кадрів і гонитву завантаження, пролетіти квадрат через AP_DDS і MAVROS у SITL і порівняти їх
> - **Обладнання та ПЗ:** ArduPilot 4.7.2 SITL, Python 3; для SITL з DDS — ROS 2 Humble, збірка з `--enable-DDS`, агент `micro_ros_agent`, MAVROS, або `examples/ros2-docker` (`docker compose --profile ardupilot up --build`)
> - **Вихідні дані:** бінарник `build/sitl/bin/arducopter`; для розрахунку — DDS на 2-й секунді, `DDS_TIMEOUT_MS = 1000`, `DDS_MAX_RETRY = 10`, агент готовий на 35-й секунді
> - **Кроки:** 1–3 — без ROS (перевірка збірки, скрипт перетворень, розрахунок гонитви завантаження), 4–7 — SITL з DDS (агент, квадрат через AP_DDS, через MAVROS, порівняння); перехід на залізо — стіл без пропелерів, потім поле
> - **Очікуваний результат:** чи є AP_DDS у збірці; вивід скрипта перетворень; кількість повідомлень «exiting»; траєкторія з `/tmp/ap_flight.csv`; час зупинки проти `GUID_TIMEOUT`; таблиця затримки й навантаження CPU для AP_DDS і MAVROS
> - **Критерії зарахування:** поза ENU (5, 10, 20), курси 90.0° і 0.0°, NED-швидкість (2, 1, −0.5); 3 повідомлення «exiting» і 1.5–2 с до виявлення зникнення агента; зупинка через `GUID_TIMEOUT` (3 с) ± 0.5 с; затримка за 20+ уставками; на столі `DDS: Initialization passed`, `/ap/pose/filtered` ≈ 30 Гц, `mode_switch` і `arm_motors` успішні, `cmd_vel` без арму ігнорується; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** три «DDS: No ping response, exiting» — гонитва завантаження, клієнт підключиться сам; бічна команда в `base_link` веде праворуч — поведінка коду 4.7.2, надсилати в `map`; `cmd_vel` ігнорується на землі — немає takeoff у GUIDED або апарат не заармлено
> - **Безпека:** на столі пропелери зняті (`arm_motors` крутить мотори); поле — лише після SITL, нікого ближче 15 м (7″ і більші та X8 — 30 м), пілот з тумблером LOITER/RTL, який під час арму стоїть в іншому положенні, геозона 50 м і стеля 20 м; зліт сервісом на 5 м, потім стік газу в середину, `cmd_vel` 1 м/с на північ 3 с; LOITER, якщо рух не в той бік, немає зупинки за `GUID_TIMEOUT` + 1 с або зник `/ap/status`

Кроки 1–3 виконано в оточенні автора (ArduPilot 4.7.2, Python 3); кроки 4–7 потребують ROS 2 Humble і збірки SITL з `--enable-DDS` — їх там не було, тому команди взято з ArduPilot dev wiki і `libraries/AP_DDS/README.md` 4.7.2 і позначено як такі, що не проганялися. Критерії самоперевірки нижче розділено так само.

### Крок 1. Чи є AP_DDS у твоїй збірці
Перш ніж шукати помилку в ROS, переконайся, що клієнт узагалі вкомпільовано. Два способи: параметр `DDS_ENABLE` (у наземній станції або скриптом аудиту з модуля ap-companion) і рядки DDS-топіків у бінарнику SITL:

```bash
strings build/sitl/bin/arducopter | grep -c "rt/ap/"      # stock 4.7.2 SITL build (./waf copter)
# 0
# param audit of the same SITL (companion_lab.py from ap-companion):
# DDS_ENABLE        = None
```

**Де запускати.** У твоїй копії ArduPilot після збірки SITL з `ap-sitl`. `strings` друкує весь читабельний текст усередині файлу програми (в Ubuntu він іде з `binutils`), а `grep -c "rt/ap/"` рахує рядки, у яких є ім'я топіка DDS.

Нуль рядків і відсутній параметр — збірка без `--enable-DDS`. У збірці з DDS `strings` знайде імена з `AP_DDS_Topic_Table.h` (`rt/ap/pose/filtered` тощо), а `DDS_ENABLE` дорівнюватиме 1 без жодного налаштування.

### Крок 2. Перетворення кадрів — чисельно
Скрипт повторює формули AP_DDS 4.7.2 (`AP_DDS_Client.cpp` для `/ap/pose/filtered`, `AP_DDS_ExternalControl.cpp` для `/ap/cmd_vel`) і проганяє їх на простих випадках, де відповідь відома заздалегідь. Для `base_link` взято горизонтальний політ (поворот лише за курсом), як у коді через `body_to_earth`.

```python
"""Re-implementation of the AP_DDS frame conversions of ArduPilot 4.7.2 (AP_DDS_Client.cpp,
AP_DDS_ExternalControl.cpp) to check by numbers what a ROS 2 node sends and receives."""
import math

def qmul(a, b):
    w1, x1, y1, z1 = a; w2, x2, y2, z2 = b
    return (w1*w2 - x1*x2 - y1*y2 - z1*z2, w1*x2 + x1*w2 + y1*z2 - z1*y2,
            w1*y2 - x1*z2 + y1*w2 + z1*x2, w1*z2 + x1*y2 - y1*x2 + z1*w2)

def yaw_q(yaw):                                   # rotation about z (NED: about Down)
    return (math.cos(yaw / 2), 0.0, 0.0, math.sin(yaw / 2))

def q_yaw_deg(q):
    w, x, y, z = q
    return math.degrees(math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z)))

# /ap/pose/filtered: position NED -> ENU, orientation NED -> ENU with a 90 deg z rotation
def pose_out(pos_ned, q_ned):
    pos_enu = (pos_ned[1], pos_ned[0], -pos_ned[2])
    aux = (q_ned[0], q_ned[2], q_ned[1], -q_ned[3])
    return pos_enu, qmul(aux, (math.sqrt(2) * 0.5, 0, 0, math.sqrt(2) * 0.5))

# /ap/cmd_vel in: frame "map" (ENU) or "base_link"
def cmd_vel_in(frame, lin, yaw_rate_ros, heading_ned):
    if frame == "map":
        v_ned = (lin[1], lin[0], -lin[2])
    elif frame == "base_link":
        body = (lin[0], lin[1], -lin[2])          # as in 4.7.2: only z is negated
        c, s = math.cos(heading_ned), math.sin(heading_ned)
        v_ned = (c * body[0] - s * body[1], s * body[0] + c * body[1], body[2])   # body_to_earth, level flight
    else:
        return None                                # any other frame_id is ignored (returns false)
    return v_ned, -yaw_rate_ros

print("pose: vehicle 10 m north, 5 m east, 20 m up, heading north (NED yaw 0)")
p, q = pose_out((10, 5, -20), yaw_q(0))
print(f"  /ap/pose/filtered position ENU = {p}, ENU yaw = {q_yaw_deg(q):.1f} deg")
p, q = pose_out((0, 0, -20), yaw_q(math.radians(90)))
print(f"  heading east (NED yaw 90): ENU yaw = {q_yaw_deg(q):.1f} deg")

print("cmd_vel frame 'map': linear (x=1 east, y=2 north, z=0.5 up), angular.z = 0.3 rad/s (CCW)")
v, r = cmd_vel_in("map", (1, 2, 0.5), 0.3, 0)
print(f"  -> NED velocity {v} (north, east, down), yaw rate {r} rad/s (NED, CW positive)")

for hdg in (0, 90):
    print(f"cmd_vel frame 'base_link', heading {hdg} deg: linear.y = +1 (REP-103: to the LEFT)")
    v, _ = cmd_vel_in("base_link", (0, 1, 0), 0, math.radians(hdg))
    print(f"  -> NED velocity ({v[0]:.2f}, {v[1]:.2f}, {v[2]:.2f})")
print("cmd_vel frame 'odom' ->", cmd_vel_in("odom", (1, 0, 0), 0, 0))
```

**Як запустити і як читати.** Збережи блок як `ap_dds_frames.py` і запусти `python3 ap_dds_frames.py`; йому вистачає стандартної бібліотеки. Кожна група починається з випадку словами, далі показує, що AP_DDS опублікував би чи скомандував для нього, а систему координат названо на початку рядка.

```text
pose: vehicle 10 m north, 5 m east, 20 m up, heading north (NED yaw 0)
  /ap/pose/filtered position ENU = (5, 10, 20), ENU yaw = 90.0 deg
  heading east (NED yaw 90): ENU yaw = 0.0 deg
cmd_vel frame 'map': linear (x=1 east, y=2 north, z=0.5 up), angular.z = 0.3 rad/s (CCW)
  -> NED velocity (2, 1, -0.5) (north, east, down), yaw rate -0.3 rad/s (NED, CW positive)
cmd_vel frame 'base_link', heading 0 deg: linear.y = +1 (REP-103: to the LEFT)
  -> NED velocity (0.00, 1.00, 0.00)
cmd_vel frame 'base_link', heading 90 deg: linear.y = +1 (REP-103: to the LEFT)
  -> NED velocity (-1.00, 0.00, 0.00)
cmd_vel frame 'odom' -> None
```

Читаємо. Поза: 10 м на північ і 5 м на схід у NED стали (5, 10, 20) в ENU — x схід, y північ, z угору; курс «на північ» за ENU — 90°, «на схід» — 0°, як вимагає REP-103. `cmd_vel` у `map`: (1 на схід, 2 на північ, 0.5 угору) → NED (2, 1, −0.5), рискання 0.3 рад/с проти годинникової стрілки → −0.3 за NED. `base_link`, `linear.y = +1`: за курсу 0° апарат отримує швидкість на схід (праворуч), за курсу 90° — на південь (теж праворуч), хоча за REP-103 +y — ліворуч. Це і є застереження з теорії. `frame_id = odom` → None: уставку відкинуто.

### Крок 3. Гонитва завантаження — розрахунок
Вихідні: FC ініціалізує DDS на 2-й секунді, `DDS_TIMEOUT_MS = 1000`, `DDS_MAX_RETRY = 10`, агент на companion готовий на 35-й секунді. Пачка — 10 × 1 с = 10 с, повідомлення «exiting» — на 12, 22 і 32 с, тобто ⌊(35 − 2) / 10⌋ = 3 штуки; сесія — за першого пінгу після 35 с. З `DDS_MAX_RETRY = 40` пачка триває 40 с: агент, який піднявся на 35-й секунді, підключиться всередині першої пачки, і «exiting» не буде взагалі (воно з'явилося б на 42-й секунді, лише якщо агента немає й на той час). Якщо агент відпаде в польоті, клієнт помітить це після 3 пропущених пінгів по 500 мс — за 1.5–2 с залежно від фази (відповідь на пінг перевіряється на наступному такті).

### Крок 4. SITL з DDS і агент (тут не проганялося)
Нативно, за ArduPilot dev wiki («Install ROS 2», «ROS 2 with SITL»; ROS 2 Humble на Ubuntu 22.04), для ArduPilot 4.7.x:

```bash
mkdir -p ~/ardu_ws/src && cd ~/ardu_ws
vcs import --recursive --input https://raw.githubusercontent.com/ArduPilot/ardupilot/master/Tools/ros2/ros2.repos src
(cd src/ardupilot && git checkout Copter-4.7.2 && git submodule update --init --recursive)   # match firmware and ardupilot_msgs
sudo apt update && rosdep update && source /opt/ros/humble/setup.bash
rosdep install --from-paths src --ignore-src -r -y
sudo apt install default-jre
git clone --recurse-submodules --branch v4.7.0 https://github.com/ardupilot/Micro-XRCE-DDS-Gen.git
(cd Micro-XRCE-DDS-Gen && ./gradlew assemble) && export PATH=$PATH:$PWD/Micro-XRCE-DDS-Gen/scripts
colcon build --packages-up-to ardupilot_sitl && source install/setup.bash
ros2 launch ardupilot_sitl sitl_dds_udp.launch.py transport:=udp4 synthetic_clock:=True wipe:=False model:=quad \
  speedup:=1 slave:=0 instance:=0 \
  defaults:=$(ros2 pkg prefix ardupilot_sitl)/share/ardupilot_sitl/config/default_params/copter.parm,$(ros2 pkg prefix ardupilot_sitl)/share/ardupilot_sitl/config/default_params/dds_udp.parm \
  sim_address:=127.0.0.1 master:=tcp:127.0.0.1:5760 sitl:=127.0.0.1:5501
# second terminal
source ~/ardu_ws/install/setup.bash
ros2 node list                      # /ap
ros2 topic list | grep /ap/
ros2 topic echo /ap/status --once
ros2 service call /ap/mode_switch ardupilot_msgs/srv/ModeSwitch "{mode: 4}"
ros2 service call /ap/arm_motors ardupilot_msgs/srv/ArmMotors "{arm: True}"
ros2 service call /ap/experimental/takeoff ardupilot_msgs/srv/Takeoff "{alt: 10.5}"
```

Перед армом дочекайся, поки `/ap/prearm_check` відповість, що армити можна, а takeoff виклич не пізніше ніж за 10 с після арму, інакше апарат сам дизармиться (`DISARM_DELAY`). Варіант курсу з Docker — `examples/ros2-docker` (`docker compose --profile ardupilot up --build`); у ньому ROS 2 Jazzy і ArduPilot `master`, а не 4.7.2. Без launch-файлу вручну: агент `ros2 run micro_ros_agent micro_ros_agent udp4 -p 2019`, SITL — `sim_vehicle.py -v ArduCopter --enable-DDS` з `DDS_ENABLE 1`. Очікуване (за README 4.7.2): вузол `/ap`, сервіси `/ap/arm_motors`, `/ap/mode_switch`, `/ap/prearm_check`, `/ap/experimental/takeoff`; у MAVProxy — `DDS: Initialization passed`. Переривання: якщо за 60 с після старту агента немає `/ap` у `ros2 node list` — звірити `DDS_DOMAIN_ID` з `ROS_DOMAIN_ID` і порт агента з `DDS_UDP_PORT`, а не перезбирати.

### Крок 5. Квадрат через AP_DDS (тут не проганялося)
`ros2 launch uav_ros2_labs ap_square.launch.py`. **Лише симулятор:** цей файл запуску сам армить і злітає, на справжньому апараті його не запускай. Для нього у вузла є польовий режим, де армить і злітає пілот (`ros2 run uav_ros2_labs ap_dds_square --ros-args -p field:=true -p side:=5.0`). Звір переходи автомата в лозі з режимами в Mission Planner/QGC. Побудуй траєкторію з `/tmp/ap_flight.csv`. Зупини вузол посеред квадрата й виміряй за логом ArduPilot, через скільки апарат зупинився — порівняй з `GUID_TIMEOUT`.

**Якщо користуєшся контейнером курсу.** `examples/ros2-docker` підходить і для цього кроку: `docker compose --profile ardupilot up` у цій теці запускає ArduPilot SITL з DDS і агентом. До завантаження SITL чекає на наземну станцію, тому підключи QGC або Mission Planner до TCP 127.0.0.1, порт 5760, інакше топіки `/ap/*` не з'являться (висновок із коду, не запускалося). Потім `docker compose run --rm ros bash` у другому терміналі дає оболонку для `ros2 launch`. `/tmp/ap_flight.csv` лишається всередині контейнера, тож скопіюй його командою `cp /tmp/ap_flight.csv /bags/`, перш ніж вийти з оболонки; він опиниться в `examples/ros2-docker/bags`.

### Крок 6. Той самий квадрат через MAVROS (тут не проганялося)
Напиши обгортку `mavros_square.py` (той самий автомат): `/mavros/state` → armed/mode, `/mavros/local_position/pose` → позиція, `/mavros/setpoint_position/local` → уставки, сервіси `cmd/arming`, `set_mode` (custom_mode "GUIDED"), `cmd/takeoff`. Перевір, що тести автомата не довелося чіпати.

### Крок 7. Порівняння (тут не проганялося)
Виміряй затримку «уставка → зміна швидкості в позі» для AP_DDS і MAVROS (за мітками часу в bag), навантаження CPU агента й MAVROS, і заповни таблицю з теорії своїми цифрами.


### Що має вийти і що записати
- **Квадрат через AP_DDS.** У лозі вузла переходи автомата збігаються з режимами в наземній станції (GUIDED на всьому квадраті), а траєкторія з CSV — квадрат з кутами в межах пари метрів від заданих точок. Збережи графік.
- **GUID_TIMEOUT.** Після зупинки вузла посеред квадрата апарат зависає через `GUID_TIMEOUT` (типово 3 с). Час від останньої уставки до зупинки за логом ArduPilot має збігтися з параметром ± період публікації уставок.
- **MAVROS.** Той самий автомат через обгортку проходить ті самі тести. Якщо поведінка відрізняється, шукай різницю в системах координат і одиницях топіків, а не в автоматі.
- **Таблиця порівняння:** затримка «уставка → початок зміни швидкості» (медіана й максимум за 20+ уставками) і навантаження CPU агента AP_DDS і MAVROS. Записуй свої цифри: вони залежать від машини й збірки, чужі тобі не допоможуть.

### Перехід на реальне залізо
За README AP_DDS 4.7.2 (розділ про Pixhawk 6X) — DDS по UART: прошивка, зібрана `./waf configure --board <плата> --enable-DDS` і `./waf copter --upload`, параметри `DDS_ENABLE 1`, `SERIALn_PROTOCOL 45`, `SERIALn_BAUD 115` на вільному порту, перезавантаження; на companion — `ros2 run micro_ros_agent micro_ros_agent serial -b 115200 -D /dev/serial/by-id/<порт>`. Порядок: (1) стіл, пропелери зняті — у GCS `DDS: Initialization passed`, `ros2 topic hz /ap/pose/filtered` ≈ 30 Гц; переривання: «No ping response» довше ніж дві хвилини після старту агента — перевірити TX/RX, швидкість з обох боків і що порт не зайнятий MAVLink; (2) той самий стіл, пропелери все ще зняті (успішний `arm_motors` крутить мотори на холостих): сервіси `mode_switch` (4) і `arm_motors` повертають успіх (для арму в GUIDED потрібна позиція, тому роби це надворі з GPS; у приміщенні відмова — це нормально), `cmd_vel` без арму ігнорується; (3) там само, без пропелерів, вимкни пульт і переконайся, що спрацював failsafe за радіо, і перевір налаштування failsafe батареї. За каналом DDS не стежить жоден failsafe: якщо вузол ROS помер, апарат висить у GUIDED, поки пілот не змінить режим або не спрацює інший failsafe; (4) поле — лише після того, як ту саму послідовність пройдено в SITL з виміряною зупинкою через `GUID_TIMEOUT`: нікого ближче 15 м (для 7″ і більших та для X8 — 30 м), пілот з пультом і тумблером LOITER/RTL, геозона (циліндр радіусом 50 м, стеля 20 м) — зліт сервісом на 5 м, `cmd_vel` 1 м/с у `map` на північ 3 с, тиша; приймання: апарат рухається на північ і зупиняється через `GUID_TIMEOUT` ± 0.5 с; до `arm_motors` постав тумблер режиму не на LOITER і не на RTL (наприклад, на ALT_HOLD): GUIDED вмикає сервіс, а ArduPilot реагує лише на зміну положення тумблера, і той, що вже стоїть на LOITER, нічого не зробить; після зльоту постав стік газу в середину, інакше LOITER почне зі зниження на повній швидкості; переривання: LOITER за будь-якого руху не в той бік, або якщо апарат не зупинився за `GUID_TIMEOUT` + 1 с (4 с за типового значення 3 с) після останньої уставки, або якщо перестав надходити `/ap/status`.

Самоперевірка: лабораторну виконано, коли **(можна виконати без ROS)** за кроком 1 ти визначив, чи є AP_DDS у своїй збірці (`strings … | grep -c "rt/ap/"` > 0 і `DDS_ENABLE` = 1 — є; 0 і «немає параметра» — немає); скрипт кроку 2 дає рівно: позу ENU (5, 10, 20), курси 90.0° і 0.0°, NED-швидкість (2, 1, −0.5) з рисканням −0.3, для `base_link` за курсів 0° і 90° — (0, 1, 0) і (−1, 0, 0), для `odom` — None; розрахунок кроку 3 дає 3 повідомлення «exiting» і 1.5–2 с до виявлення зникнення агента. **(З ROS 2 Humble і DDS-збіркою)** квадрат пролетіли через AP_DDS — траєкторія з `/tmp/ap_flight.csv` дає квадрат з кутами в межах пари метрів від заданих точок, а переходи автомата збігаються з режимами в наземній станції; час від останньої уставки до початку гальмування за логом ArduPilot — `GUID_TIMEOUT` (3 с) ± 0.5 с, як у вимірі ap-companion (3.2–3.3 с); обгортка MAVROS проходить ті самі тести автомата без їхнього виправлення; таблицю порівняння заповнено медіаною й максимумом затримки за 20+ уставками і навантаженням CPU для AP_DDS і MAVROS. На залізі — три критерії з попереднього підрозділу.

**Еталон для самоперевірки.** Правильний результат: один автомат і одні тести, дві обгортки, відмінність — лише в системах координат і одиницях топіків; скрипт кроку 2 друкує рівно вивід вище. Типові неправильні:
1. апарат летить «на схід замість півночі» — уставку в ENU надіслано як NED (або навпаки) чи не той `frame_id`
2. бічна команда в `base_link` веде праворуч замість ліворуч — це поведінка коду 4.7.2 (y не інвертується), а не помилка вузла: переходь на `map`
3. уставки `cmd_vel` ігноруються на землі — не виконано takeoff у GUIDED або апарат не заармлено
4. у GCS три «DDS: No ping response, exiting», і ти вирішив, що DDS зламаний, — це гонитва завантаження, клієнт підключиться сам
5. для MAVROS довелося виправляти тести автомата — логіка витекла з автомата в обгортку.

## diagnostics
- **Симптом:** топіків `/ap/*` немає
  - Можлива причина: SITL зібрано без `--enable-DDS`, `DDS_ENABLE = 0`, агент на іншому порту або в іншому домені.
  - Що зробити: збірка з DDS; порт 2019; однаковий `ROS_DOMAIN_ID`/`DDS_DOMAIN_ID`.
- **Симптом:** `arm_motors` повертає false
  - Можлива причина: режим не дозволяє арм або не пройдено pre-arm перевірки.
  - Що зробити: спершу GUIDED; `/ap/prearm_check`; STATUSTEXT у GCS.
- **Симптом:** уставки `cmd_vel` ігноруються на землі
  - Можлива причина: не виконано takeoff у GUIDED.
  - Що зробити: сервіс takeoff, дочекатися висоти, потім швидкості.
- **Симптом:** у GCS повторюється «DDS: No ping response, exiting», топіків немає
  - Можлива причина: агент ще не запущений (companion завантажується довше за FC), не та адреса/порт (`DDS_IP0..3`, `DDS_UDP_PORT`) або UART під DDS з іншою швидкістю.
  - Що зробити: дочекатися старту агента — клієнт продовжує спроби кожні `DDS_TIMEOUT_MS × DDS_MAX_RETRY` (10 с); перевірити адресу, порт, швидкість; не перезбирати прошивку.
  - Що видно в лозі: повідомлення раз на 10 с за типових значень, потім `DDS: Initialization passed`.
- **Симптом:** `DDS_ENABLE` немає в списку параметрів
  - Можлива причина: прошивку або SITL зібрано без `--enable-DDS`.
  - Що зробити: збірка з `--enable-DDS` і `microxrceddsgen` у PATH (Gen v4.7.0 для 4.7); перевірка `strings … | grep rt/ap/`.
- **Симптом:** бічна уставка в `base_link` веде в протилежний бік
  - Можлива причина: у 4.7.2 для `base_link` інвертується лише z, y трактується як «праворуч» (висновок з коду `AP_DDS_ExternalControl.cpp`).
  - Що зробити: надсилати швидкості в `map` (ENU) і повертати вектор у вузлі; для `base_link` перевірити знак у SITL.
- **Симптом:** вузол спирається на `/ap/status.external_control`, а воно завжди true
  - Можлива причина: у 4.7.2 поле не заповнюється (у коді — «to be filled after PR#28429»).
  - Що зробити: судити про зовнішнє керування за `mode` (GUIDED = 4) і `armed`.
- **Симптом:** апарат летить «на схід замість півночі»
  - Можлива причина: уставку в ENU надіслано як NED (або навпаки), frame_id не той.
  - Що зробити: frame_id `map` для світових ENU; перетворення лише на межі.

## references
- ArduPilot — AP_DDS README (setup, topics, services) | https://github.com/ArduPilot/ardupilot/blob/master/libraries/AP_DDS/README.md | primary | A
- ArduPilot — ROS 2 with ArduPilot (dev docs) | https://ardupilot.org/dev/docs/ros2.html | primary | A
- ArduPilot — AP_DDS topic and service tables (source) | https://github.com/ArduPilot/ardupilot/tree/master/libraries/AP_DDS | primary | A
- ArduPilot Copter-4.7.2 — AP_DDS_Client.cpp (DDS_* params, main_loop, QoS use) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/libraries/AP_DDS/AP_DDS_Client.cpp | primary | A
- ArduPilot Copter-4.7.2 — AP_DDS_ExternalControl.cpp (cmd_vel frames) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/libraries/AP_DDS/AP_DDS_ExternalControl.cpp | primary | A
- ArduPilot Copter-4.7.2 — AP_DDS_Topic_Table.h / AP_DDS_config.h | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/libraries/AP_DDS/AP_DDS_Topic_Table.h | primary | A
- ArduPilot dev wiki — Install ROS 2 (Humble only, Micro-XRCE-DDS-Gen v4.7.0) | https://ardupilot.org/dev/docs/ros2.html | primary | A
- ArduPilot dev wiki — ROS 2 with SITL (sitl_dds_udp.launch.py) | https://ardupilot.org/dev/docs/ros2-sitl.html | primary | A
- MAVROS | https://github.com/mavlink/mavros | primary | A
- ArduPilot — Copter commands in Guided mode | https://ardupilot.org/dev/docs/copter-commands-in-guided-mode.html | primary | A

## checklist
- Підключаю ArduPilot до ROS 2 через AP_DDS (параметри, агент, збірка SITL)
- Знаю топіки й сервіси /ap/* і в яких фреймах вони
- Дотримуюся порядку GUIDED → arm → takeoff → уставки → LAND і знаю GUID_TIMEOUT
- Використовую MAVROS там, де бракує AP_DDS
- Порівнюю маршрути PX4/AP_DDS/MAVROS за фактами й вимірюваннями
- Перевіряю, чи вкомпільовано AP_DDS, до пошуку помилок у ROS
- Розумію цикл підключення клієнта й не плутаю гонитву завантаження з відмовою
- Надсилаю `cmd_vel` у `map`; `base_link` для бічного руху — лише після перевірки знака
- Перевикористовую один автомат станів для різних автопілотів

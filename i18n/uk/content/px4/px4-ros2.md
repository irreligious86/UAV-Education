---
id: px4-ros2
title: "PX4 і ROS 2: uXRCE-DDS та offboard"
level: L4
readingTime: 45 хв
firmware: PX4 1.18 (звірено з вихідним кодом v1.17.0; відмінності 1.18.0 позначено) · ROS 2 Humble (рекомендований документацією v1.17) / Jazzy · Micro XRCE-DDS Agent v2.4.2/v2.4.3
status: published
added: 2026-11-08
tags:
  - ROS 2
  - uXRCE-DDS
  - offboard
related:
  - px4-architecture
  - ap-companion
next:
  - px4-companion-jetson
source: i18n/en/content/px4/px4-ros2.md
source_hash: ad3cd5b81283
---

## summary
Твоя програма на бортовому комп'ютері хоче знати, де дрон і куди він повернутий, і хоче командувати ним сама. У PX4 для цього є міст у ROS 2: польотний контролер і бортовий комп'ютер пересилають один одному повідомлення. Після уроку ти піднімеш цей міст у симуляторі й напишеш програму, яка тримає дрон на висоті 3 м. Треба знати основи ROS 2 і контролер позиції PX4: картки обох уроків стоять під цим абзацом. Кроки лабораторної йдуть без дрона: розрахунковий скрипт (вистачить Python 3 та інтернету), потім симулятор; реальне залізо йде окремим розділом наприкінці.

{{lesson:ros2-basics|Там розібрано вузли, топіки і QoS у ROS 2; тут усі три потрібні з першого абзацу.}}

{{lesson:px4-control|Там розібрано каскад контурів PX4; його контролер позиції приймає уставки, які твій вузол шле в цьому уроці.}}

## theory
### Міст uXRCE-DDS
Польотний контролер із PX4 і бортовий комп'ютер (companion) із ROS 2 — це два комп'ютери, і в кожного своя система повідомлень. Усередині PX4 модулі обмінюються даними через **uORB**, внутрішню шину повідомлень за схемою «публікація-підписка». Вузли ROS 2 на бортовому комп'ютері спілкуються через **DDS**. В обох системах дані йдуть **топіками**: топік — це потік повідомлень одного типу, у якого є видавці й підписники. Щоб вузол ROS 2 отримав топік uORB, між системами потрібен перекладач із двох половин: одна працює в прошивці, друга — на бортовому комп'ютері. Цей міст називається uXRCE-DDS.
- **Клієнт** `uxrce_dds_client` у PX4 публікує/підписує обмежений набір топіків uORB (список — `dds_topics.yaml`).
- **Агент** `MicroXRCEAgent` на companion або ПК приймає їх через UDP або serial і виставляє в DDS — тобто в ROS 2.
- Повідомлення на боці ROS 2 — пакет `px4_msgs`; **гілка `px4_msgs` має відповідати версії PX4** (для 1.17 — `release/1.17`), інакше визначення не збігаються.

З 1.16 повідомлення версіонуються: топік повідомлення з версією більше 0 отримує суфікс `_vN`. Для різних версій є вузол-перекладач повідомлень (Message Translation Node, експериментальний з 1.16).

Топіки з'являються в ROS 2 як `/fmu/out/*` (з PX4) і `/fmu/in/*` (у PX4). Ім'я збирає клієнт: рядок із `dds_topics.yaml` плюс `_vN`, якщо в `.msg` задано `MESSAGE_VERSION` = N > 0 (`generate_topic_name()` у `src/modules/uxrce_dds_client/utilities.hpp`). Тому `VehicleLocalPosition.msg` (версія 1) дає `/fmu/out/vehicle_local_position_v1`, а `TrajectorySetpoint.msg` (версія 0) — `/fmu/in/trajectory_setpoint` без суфікса. Топіка немає в `dds_topics.yaml` — немає його і в ROS 2, скільки не шукай: у 1.17.0 там 27 вихідних і 38 вхідних топіків, а `vehicle_angular_velocity`, наприклад, закоментовано. Щоб додати топік, правлять `dds_topics.yaml` і перезбирають прошивку — параметра для цього немає.

{{diagram:px4-dds-topic-naming|Суфікс _v1 залежить від версії повідомлення, а не від напрямку: старе ім'я без суфікса після оновлення до 1.17 мовчить.}}

Версія змінюється при несумісній зміні полів, і наступний реліз може її підняти. У PX4 1.18.0 `VehicleStatus` став версії 4, і топік називається `/fmu/out/vehicle_status_v4`. Висновок: ім'я топіка у вузлі не пишуть руками, а збирають із константи `MESSAGE_VERSION` класу повідомлення — тоді оновлення `px4_msgs` разом із прошивкою саме змінює ім'я. Які топіки несуть суфікс у кожній версії і що ще змінилося в 1.18.0, зібрано в довіднику наприкінці теорії.

Усередині клієнт працює так (висновок із коду `uxrce_dds_client`, v1.17.0). На старті він створює сесію з агентом (ключ `UXRCE_DDS_KEY`, домен `UXRCE_DDS_DOM_ID`), потім для кожного рядка `publications` — DataWriter, для кожного рядка `subscriptions` — DataReader.

Зв'язок клієнт перевіряє пінгами: якщо потік в один із боків нульовий, він раз на секунду пінгує агента і після трьох пропущених відповідей (~3 с) розриває сесію і створює її заново (`checkConnectivity()`). `UXRCE_DDS_TX_TO` (3 с) рве сесію, якщо клієнт сам нічого не надіслав стільки секунд, `UXRCE_DDS_RX_TO` (типово −1, вимк.) — якщо нічого не прийняв. Тому після перезапуску агента клієнт зазвичай відновлює сесію сам, без перезавантаження польотного контролера (висновок із коду, на стенді не перевірено); якщо після перезапуску топіки `/fmu/in/*` не доходять, увімкни `UXRCE_DDS_RX_TO`.

Клієнт шле всі топіки з `publications` незалежно від того, чи підписаний на них хтось у ROS 2: навантаження на канал визначається списком у прошивці, а не твоїми вузлами.

### Частоти, QoS і пропускна здатність
Частоту кожного вихідного топіка обмежує поле `rate_limit` у `dds_topics.yaml`: клієнт викликає `orb_set_interval()` з періодом 1000/`rate_limit` мс, округленим униз до цілих мілісекунд, а без `rate_limit` — 10 мс (`UXRCE_DEFAULT_POLL_INTERVAL_MS`). Отже, топік без `rate_limit` іде **не частіше ніж 100 Гц**, навіть якщо в uORB він публікується на 250 Гц, а в стоковому `dds_topics.yaml` 1.17.0 немає значень вище 100 — тож усі вихідні топіки обмежені 100 Гц (свій `rate_limit: 200.` у власній збірці підняв би межу):
- `vehicle_odometry` і `vehicle_attitude` — до 100 Гц
- `vehicle_local_position_v1` — до 50
- `vehicle_status_v1` — до 5
- `battery_status_v1` — до 1 Гц
Реальна частота може бути нижчою за межу, якщо модуль PX4 публікує рідше. У 1.18.0 типовий інтервал — 4 мс (250 Гц), період округлюється до найближчої мілісекунди, а `rate_limit: 0` (або `unlimited`) знімає межу (`generate_dds_topics.py`, `dds_topics.h.em`, v1.18.0).

**QoS** (Quality of Service) у ROS 2 — це налаштування доставки, які є в кожного видавця і підписника: надійність, глибина черги, durability. Видавець і підписник із несумісними QoS не з'єднуються, і помилки при цьому немає: підписник нічого не отримує.

QoS зашито в клієнт: вихідні DataWriter — BEST_EFFORT, TRANSIENT_LOCAL, KEEP_LAST; вхідні DataReader — BEST_EFFORT, VOLATILE, KEEP_LAST. За правилами сумісності DDS із цього випливає просте правило: **підписник у ROS 2 на `/fmu/out/*` зобов'язаний бути BEST_EFFORT** (RELIABLE-підписник із best-effort-записувачем не сумісний — топік видно в `ros2 topic list`, але даних немає), а видавець у `/fmu/in/*` може бути будь-яким. Готовий профіль — `qos_profile_sensor_data`.

Пропускна здатність — головний обмежувач на UART. Байт 8N1 займає 10 біт, тому 921600 бод — це 92160 байт/с.

Розмір повідомлення після пакування (формат CDR) рахується за полями з вирівнюванням кожного поля на його розмір (той самий обхід, що в `Tools/msg/templates/ucdr/msg.h.em`):
- `VehicleOdometry` — 114 байт
- `VehicleLocalPosition` — 216
- `TrajectorySetpoint` — 64
- `OffboardControlMode` — 15
На serial кожен семпл додає підзаголовок і заголовок WRITE_DATA (4 + 4 байти, з вирівнюванням до 4), а кожне повідомлення — заголовок XRCE (4 байти: у сесії PX4 0x81 немає ключа клієнта) і кадрування (прапорець 0x7E, адреси, довжина, CRC — 7 байт), спільні для надісланих разом семплів. Це не більше ніж ~23 байти на семпл, якщо кожен іде окремо (песимістична оцінка курсу за вихідним кодом клієнта).

Якщо всі 27 вихідних топіків 1.17.0 підуть на своїх межах, це до 107 495 байт/с (верхня оцінка) — більше, ніж вміщує 921600 бод. На практиці частина топіків публікується рідше за межу (`vehicle_command_ack` — лише на команду), але запас тонкий: фактичний потік показує `uxrce_dds_client status` (рядки `Payload tx` і `Payload rx`, байт/с). `Payload tx` рахує лише дані CDR, без заголовків (до ~23 байт на семпл) (`num_payload_sent += topic_size` у `dds_topics.h.em`): при всіх топіках на межах він покаже ~78 900 байт/с, а по проводу піде до ~107 500.

Тому тримай `Payload tx` нижче ~50 % байт/с вибраної швидкості (орієнтир курсу: із заголовками це близько 70 % лінії; при 921600 — нижче ~46 000 байт/с). Рішення: 1.5–3 Мбод (клієнт приймає `-b` до 3000000), Ethernet, де він є, або урізаний `dds_topics.yaml` у своїй збірці.

### Мітки часу і timesync
В агента і PX4 різні годинники: Linux рахує час від епохи або запуску системи, PX4 — від увімкнення польотного контролера. При `UXRCE_DDS_SYNCT = 1` (типово) клієнт вимірює зміщення між ними і перераховує поля `timestamp` і `timestamp_sample` кожного повідомлення: на виході додає зміщення, на вході віднімає його.

Для вхідних повідомлень є два правила з шаблону серіалізації (`Tools/msg/templates/ucdr/msg.h.em`): `timestamp = 0` замінюється часом надходження (`hrt_absolute_time()`), а мітка «з майбутнього» обрізається до поточного часу PX4. Мітка з минулого не виправляється — і це пастка. Вузол, який бере час із годинника, зсунутого на півтори секунди (симуляційний час при `use_sim_time`, неправильне зміщення, timesync вимкнено), шле `OffboardControlMode`, який PX4 бачить уже застарілим: Offboard недоступний, хоча потік іде 10 Гц.

Перевірка — `ros2 topic echo --once /fmu/out/timesync_status` і рядок `timesync converged: true` в `uxrce_dds_client status`. Надійний варіант для своїх вузлів — ставити мітку годинником вузла після збіжності timesync або надсилати 0 і віддати штампування PX4.

### Offboard: три повідомлення
1. **`OffboardControlMode`** — каже PX4, *чим* ти керуєш (позиція, швидкість, прискорення, орієнтація, кутові швидкості, тяга і моменти, напряму актуатори). Має йти потоком **до** переходу в Offboard і весь час у ньому; правило виходу — нижче.
2. **`TrajectorySetpoint`** — сама ціль: позиція/швидкість/прискорення в NED (Z униз!), yaw і yawspeed. Поле зі значенням NaN означає «не керувати цією величиною»: так задають, наприклад, лише швидкість при `position = [NaN, NaN, NaN]`.
3. **`VehicleCommand`** — команди: змінити режим (`VEHICLE_CMD_DO_SET_MODE` = 176, Offboard = base 1, custom 6), арм (`VEHICLE_CMD_COMPONENT_ARM_DISARM` = 400, param1 = 1). Підтвердження — `VehicleCommandAck` у `/fmu/out/vehicle_command_ack`.

Та сама філософія, що GUIDED в ArduPilot: companion радить потоком, автопілот стежить за таймаутом і завжди може бути перехоплений пілотом. Перехоплення безпечне за однієї умови: у повітрі вузол шле `TrajectorySetpoint`, лише поки апарат в Offboard. PX4 не відрізняє твої уставки від своїх (документація PX4 1.18, Offboard Mode), і вузол, який шле їх після переходу пілота в Position, бореться з пілотом. Підпишися на `vehicle_status` і припиняй уставки, щойно `nav_state` перестав бути Offboard. Два короткі вузли цього уроку так не роблять — ще одна причина запускати їх лише в SITL.

### Системи координат — головне джерело помилок
PX4 працює в NED (північ-схід-униз) і FRD (вперед-праворуч-униз); ROS 2 (REP-103) — ENU і FLU. `TrajectorySetpoint.position = [x, y, z]` — NED: z = −10 означає 10 м угору. Перетворення: ENU→NED: (x, y, z) → (y, x, −z); FLU→FRD: (x, y, z) → (x, −y, −z); курс: yaw_NED = π/2 − yaw_ENU (в ENU курс відлічують від сходу проти годинникової стрілки, в NED — від півночі за годинниковою). Пакет `px4_ros_com` містить утиліти перетворення; MAVROS робить це сам. Помилка знака по z — класичний «апарат пішов у землю під час зльоту в симуляторі».

{{lesson:math-linalg-rot|Якщо перетворення ENU↔NED і кватерніони курсу робиш сам, а не утилітою, там розібрано математику поворотів без помилок знака.}}

### Що саме перевіряє PX4 і що буде при обриві
Документація формулює правило як «PX4 виходить з Offboard, якщо частота `OffboardControlMode` нижча приблизно за 2 Гц».

Код точніший (`HealthAndArmingChecks/checks/offboardCheck.cpp`, v1.17.0): сигнал Offboard вважається доступним, якщо в останньому повідомленні піднято хоча б один прапорець **і** `timestamp` цього повідомлення молодший за `COM_OF_LOSS_T` (типово 1.0 с). Плюс умови щодо оцінювання стану: прапорець `position` потребує валідної локальної позиції, `velocity` — валідної швидкості, `acceleration` (а з 1.18.0 і `attitude`) — валідної орієнтації.

Звідси три висновки з коду:
1. Час виходу — це мітка останнього повідомлення плюс `COM_OF_LOSS_T`; вузол на 10 Гц, зупинений у 5.0 с, востаннє надіслав у 4.9 с, і PX4 вийде з Offboard у 5.9 с.
2. «2 Гц» — запас, а не поріг: на 2 Гц один пропуск дає паузу рівно 1.0 с — з урахуванням затримки доставки сигнал уже втрачається.
3. Зависання вузла на 1.2 с (важкий інференс у тому самому процесі) вибиває з Offboard за будь-якої частоти — таймер публікації тримають в окремому потоці або процесі.

Що станеться далі, задає `COM_OBL_RC_ACT`: 0 — Position (типово), 1 — Altitude, 2 — Stabilized (до 1.16 — Manual), 3 — Return, 4 — Land, 5 — Hold, 6 — Terminate, 7 — Disarm. Перехід виконує `checkModeFallback()` у `failsafe.cpp`. У 1.17, якщо вибрано Position, Altitude або Stabilized, а ручного керування в цей момент немає, PX4 виконує дію втрати RC `NAV_RCL_ACT` (типово 2 — Return; в 1.15 і 1.16 цієї перевірки не було; в 1.18 те саме, а при новому `NAV_RCL_ACT` = 7 «Hold без failsafe» замість ручного режиму береться Hold — `failsafe.h`, v1.18.0). Для апарата без пульта, керованого лише companion, розумно одразу ставити `COM_OBL_RC_ACT` = 4 (Land) або 3 (Return): у 1.17 без ручного керування PX4 і так підмінить Position на `NAV_RCL_ACT`, але в 1.16 і раніше, а також у 1.17 при живому пульті без пілота, Position означає зависання на місці до розряду батареї. **Зворотний перехід автоматичний.** Failsafe не скасовує вибір Offboard: якщо потік `OffboardControlMode` у повітрі повернувся, PX4 знімає дію failsafe і сам повертається в Offboard, навіть посеред Return або Land, і летить туди, що вузол шле в цей момент (`failsafe.cpp`, `framework.h`, v1.18.0; висновок із коду). Зміна режиму пілотом цьому запобігає. Terminate і Disarm самі не скасовуються.

Два суміжні захисти плутають із цим. `NAV_DLL_ACT` (втрата зв'язку з GCS, типово 0 — вимкнено, таймаут `COM_DL_LOSS_T` = 10 с) спрацьовує за heartbeat MAVLink від наземної станції; DDS-канал companion у ньому участі не бере. `COM_RCL_EXCEPT` біт 2 і `COM_DLL_EXCEPT` біт 2 вимикають реакцію на втрату RC і GCS у режимі Offboard — вмикай їх, лише якщо companion справді має летіти без пульта і станції, а `COM_OBL_RC_ACT` налаштовано безпечно.

{{diagram:px4-offboard-loss-timeline|PX4 виходить з Offboard через COM_OF_LOSS_T після мітки останнього повідомлення (4.9 → 5.9 с); з мітками з минулого Offboard недоступний узагалі, навіть при потоці 10 Гц.}}

{{lesson:ros2-px4|Там із цих трьох повідомлень зібрано автомат станів місії з обробкою втручання пілота і налагодженням за bag-файлами.}}

### Проти MAVLink/MAVSDK
MAVLink через MAVSDK простіший для простих задач і не потребує ROS. uXRCE-DDS — коли потрібні ROS-екосистема (навігація, зір, планування), низька затримка і доступ до внутрішніх топіків. Ціна — прив'язка до версії прошивки: MAVLink-повідомлення стабільні роками, а `px4_msgs` змінюються з кожним релізом.

### Налаштування моста на реальному борту
PX4: `UXRCE_DDS_CFG` = TELEM2 (значення 102), `SER_TEL2_BAUD` = 921600 (це й типове значення TELEM2); на companion: `MicroXRCEAgent serial --dev /dev/ttyTHS1 -b 921600` (Jetson; ім'я порту залежить від плати і JetPack — `ttyTHS0` або `ttyTHS1`, перевірка петлею в px4-companion-jetson) або `udp4 -p 8888` для SITL/Wi-Fi/Ethernet. Після зміни цих параметрів перезавантаж польотний контролер.

Агент — гілки v2.x: документація PX4 1.17 дає v2.4.3 для Jazzy і v2.4.2 для Humble і Foxy, а v3.x зі стоковим клієнтом PX4 не сумісний (1.18 можна зібрати під нього з `UXRCE_DDS_CLIENT_USE_DDS_V3`).

Для Ethernet `UXRCE_DDS_CFG` = 1000, адреса агента — `UXRCE_DDS_AG_IP` у вигляді int32 (192.168.1.2 → −1062731518), порт — `UXRCE_DDS_PRT` (8888).

Перевірка: `ros2 topic list | grep fmu`, `ros2 topic hz /fmu/out/vehicle_odometry` (очікувано до 100 Гц). Якщо топіків немає: порт зайнятий MAVLink (`MAV_1_CONFIG` на тому самому TELEM2 — конфлікт), швидкість, `uxrce_dds_client status` у консолі PX4.

Ще три параметри розв'язують «топіків не видно» на системах із кількома учасниками. `UXRCE_DDS_DOM_ID` має збігатися з `ROS_DOMAIN_ID` вузлів (у SITL скрипт `rcS` копіює `ROS_DOMAIN_ID` з оточення сам). `UXRCE_DDS_NS_IDX` = N (з 1.17) додає простір імен: топіки стають `/uav_N/fmu/...`. При кількох польотних контролерах на одному агенті в кожного свій `UXRCE_DDS_KEY` (ключ сесії, типово 1) — інакше сесії витісняють одна одну.

### Мінімальний offboard-вузол (Python, rclpy)
```python
import rclpy
from rclpy.node import Node
from px4_msgs.msg import OffboardControlMode, TrajectorySetpoint, VehicleCommand
from rclpy.qos import QoSProfile, ReliabilityPolicy, HistoryPolicy, DurabilityPolicy

class Offboard(Node):
    def __init__(self):
        super().__init__("offboard_min")
        qos = QoSProfile(reliability=ReliabilityPolicy.BEST_EFFORT, durability=DurabilityPolicy.TRANSIENT_LOCAL,
                         history=HistoryPolicy.KEEP_LAST, depth=1)   # PX4 publishes best-effort
        self.mode_pub = self.create_publisher(OffboardControlMode, "/fmu/in/offboard_control_mode", qos)
        self.sp_pub = self.create_publisher(TrajectorySetpoint, "/fmu/in/trajectory_setpoint", qos)
        self.cmd_pub = self.create_publisher(VehicleCommand, "/fmu/in/vehicle_command", qos)
        self.n = 0
        self.create_timer(0.1, self.step)                               # 10 Hz > 2 Hz minimum

    def cmd(self, command, p1=0.0, p2=0.0):
        m = VehicleCommand(command=command, param1=p1, param2=p2, target_system=1, target_component=1,
                           source_system=1, source_component=1, from_external=True,
                           timestamp=int(self.get_clock().now().nanoseconds / 1000))
        self.cmd_pub.publish(m)

    def step(self):
        now = int(self.get_clock().now().nanoseconds / 1000)
        self.mode_pub.publish(OffboardControlMode(position=True, timestamp=now))
        self.sp_pub.publish(TrajectorySetpoint(position=[0.0, 0.0, -5.0], yaw=0.0, timestamp=now))  # 5 m up (NED)
        if self.n == 10:                                                # after 1 s of setpoints
            self.cmd(VehicleCommand.VEHICLE_CMD_DO_SET_MODE, 1.0, 6.0)  # Offboard
            self.cmd(VehicleCommand.VEHICLE_CMD_COMPONENT_ARM_DISARM, 1.0)
        self.n += 1

rclpy.init(); rclpy.spin(Offboard())
```
Як надруковано, запускай цей вузол лише із SITL: ніколи не запускай його, коли агент uXRCE-DDS підключено до реального польотного контролера, бо він вмикає Offboard, армить і злітає.

Захисти з модуля «Стеження» (ліміти, watchdog, таймаути `COM_OF_LOSS_T` = 1 с і дія `COM_OBL_RC_ACT`) обов'язкові й тут. Мітка `timestamp` тут — годинник вузла; це працює, поки timesync зійшовся і вузол не на симуляційному часі (розділ про мітки часу вище).

{{diagram:px4-offboard-seq|Offboard із ROS 2: потік OffboardControlMode і TrajectorySetpoint до перемикання режиму, потім команди режиму й арму; при обриві — failsafe.}}

### Довідник: топіки за версіями PX4
Які топіки несуть суфікс `_vN`, залежить від версії PX4:
- у 1.17.0 це вихідні `vehicle_status_v1`, `vehicle_local_position_v1`, `battery_status_v1`, `home_position_v1`, `airspeed_validated_v1`, `arming_check_request_v1` і вхідні `vehicle_attitude_setpoint_v1`, `arming_check_reply_v1`
- у 1.16 — лише `vehicle_status_v1`
- у 1.15 суфіксів немає

Що змінилося в PX4 1.18.0 (вийшов 24 листопада 2026, UTC):
- `VehicleStatus` став версії 4, і топік називається `/fmu/out/vehicle_status_v4`
- `vehicle_command_ack` отримав суфікс `_v1`
- межу `vehicle_attitude` знижено зі 100 до 50 Гц
- `arming_check_request_v1` втратив межу 5 Гц (без `rate_limit` тепер діє типовий інтервал 4 мс, до 250 Гц)
- додалися вихідні топіки (`vtx`, `input_rc`, `config_overrides_confirm_v1` та інші) — повний список — у `dds_topics.yaml` тега v1.18.0
Перевірено лабораторною нижче на тегах v1.17.0 і v1.18.0.

### Довідник: параметри та інтерфейси (PX4 1.17.0)
| Параметр / інтерфейс | Типове значення | Значення, одиниця | Що робить |
|---|---|---|---|
| `UXRCE_DDS_CFG` | 0 (вимк.) | 101 TELEM1, 102 TELEM2, 1000 Ethernet… | порт клієнта |
| `SER_TEL2_BAUD` | 921600 | бод | швидкість TELEM2 |
| `UXRCE_DDS_DOM_ID` | 0 | ціле | домен DDS = `ROS_DOMAIN_ID` |
| `UXRCE_DDS_KEY` | 1 | ≠ 0, унікальний | ключ сесії на агенті |
| `UXRCE_DDS_PRT` | 8888 | 0–65535 | UDP-порт агента (Ethernet) |
| `UXRCE_DDS_AG_IP` | 2130706433 (127.0.0.1) | int32 | IP агента (Ethernet) |
| `UXRCE_DDS_PTCFG` | 0 | 0 звичайний, 1 localhost, 2 свій профіль | учасник на агенті |
| `UXRCE_DDS_SYNCT` | 1 | 0/1 | перерахунок міток часу |
| `UXRCE_DDS_SYNCC` | 0 | 0/1 | ставити системний годинник PX4 за агентом |
| `UXRCE_DDS_TX_TO` / `RX_TO` | 3 / −1 | с (< 1 — вимк.) | розрив сесії, якщо клієнт стільки секунд нічого не надіслав / не прийняв; зникнення агента ловлять 3 пропущені пінги |
| `UXRCE_DDS_NS_IDX` | −1 | −1…9999 (з 1.17) | простір імен `uav_N` |
| `UXRCE_DDS_FLCTRL` | — | 0/1 | апаратне керування потоком; **лише з 1.18.0** |
| `COM_OF_LOSS_T` | 1.0 | 0–60 с | таймаут сигналу Offboard |
| `COM_OBL_RC_ACT` | 0 (Position) | 0–7 | дія при втраті Offboard |
| `NAV_RCL_ACT` | 2 (Return) | 1–7 (7 — з 1.18) | втрата RC; з 1.17 — і підміна для 0–2 вище |
| `NAV_DLL_ACT` / `COM_DL_LOSS_T` | 0 / 10 | дія / с | втрата GCS (MAVLink) |
| `COM_RCL_EXCEPT`, `COM_DLL_EXCEPT` | 0 | біт 2 = Offboard | винятки failsafe; біт 1 у 1.18 — усі авторежими (у 1.17 — Hold) |
| `rate_limit` у `dds_topics.yaml` | немає → 10 мс (100 Гц) | Гц | межа частоти вихідного топіка; у стоку ≤ 100 |
| `MicroXRCEAgent serial --dev <порт> -b <бод>` / `udp4 -p 8888` | — | агент v2.4.x | бік companion |
| `uxrce_dds_client status` | — | консоль PX4 | зв'язок, `Payload tx/rx`, timesync |

### Місце в системі

- **Отримує:** топіки uORB через `uxrce_dds_client` (`px4-architecture`); порт і швидкість `UXRCE_DDS_CFG` на борту (`px4-companion-jetson`); QoS і угоди про осі ROS 2 (`ros2-basics`).
- **Віддає:** `/fmu/out/*` — вузлам ROS 2; `TrajectorySetpoint` — контролеру позиції (`px4-control`); три повідомлення Offboard — автомату станів (`ros2-px4`) і контуру стеження (`per-tracking`).
- **Якщо помилитися тут:** надіслав уставку в ENU без перетворення в NED → z зі знаком «угору» веде апарат у землю на зльоті (`math-linalg-rot`). Вузол завис на інференсі довше за `COM_OF_LOSS_T` → PX4 виходить з Offboard за `COM_OBL_RC_ACT`, збоку — самовільна зміна режиму (`ros2-app-arch`). Ім'я топіка вписано руками → після оновлення прошивки до 1.18 `vehicle_status_v1` мовчить, вузол вважає статус застарілим (`ros2-px4`).

## practice
> **Паспорт лабораторної**
> - **Мета:** розрахувати міст uXRCE-DDS на папері (імена, розміри, навантаження UART, таймаут Offboard), підняти ROS 2 із SITL і написати вузол, який веде апарат по колу в Offboard
> - **Обладнання та ПЗ:** Python 3 з інтернетом (`px4_dds_lab.py`); ROS 2 Humble або Jazzy, `px4_msgs` і `px4_ros_com`, агент `MicroXRCEAgent udp4 -p 8888`, `make px4_sitl gz_x500`, QGroundControl; для заліза — польотний контролер із companion
> - **Вихідні дані:** `dds_topics.yaml` і `.msg` тегів v1.17.0 і v1.18.0 з GitHub (скрипт завантажує сам); приклад offboard із `px4_ros_com`; каркас вузла `rclpy` з уроку
> - **Кроки:** 1 — папір (скрипт моста), 2–3 — оточення ROS 2 і SITL із клієнтом, 4–5 — SITL (offboard-приклад, свій вузол); перехід на залізо — стіл без пропів у два заходи, потім поле
> - **Очікуваний результат:** вивід скрипта для v1.17.0 і v1.18.0; `uxrce_dds_client status` з `Payload tx`; `.ulg` з `trajectory_setpoint` і `vehicle_local_position`; режим, у який PX4 перейшов після `Ctrl+C` вузла
> - **Критерії зарахування:** «out 27, in 38», 107495 B/s, 5.9 і 5.5 с; коло 5 м на 3 м, ціль кожні 10 с, наздоганяння за 2–4 с, переліт до 0.5 м; вихід з Offboard через 1.0 ± 0.1 с; на залізі `connected`, одометрія ≤ 100 Гц, `Payload tx` нижче 50 %, три заходи без спрацювання відбою; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** PX4 не входить в Offboard — потік не йшов до команди, мітки з минулого або немає локальної позиції; летить угору замість униз — знак z у NED (3 м — z = −3); `ros2 topic list` порожній — агент не на 8888 або гілка v3.x
> - **Безпека:** на столі пропи знято, Offboard без арму; політ — зависання 2 м, нікого ближче ніж 15 м (7″ і більші та X8 — 30 м), геозона 30 м / 10 м з Return, `COM_OBL_RC_ACT` перевірено, переривання перевірено до зльоту: перемикач режиму в Altitude і назад у Position (той, що вже стоїть на Position, нічого не робить); не вузол із колом, а курсовий з `-p field:=true`, старт після зльоту пілота в Position; відбій — похибка висоти більше 0.5 м, зміна режиму без команди, `timesync converged: false`

### Крок 1. Міст на папері: імена, частоти, навантаження, таймаут
Цей крок виконується на будь-якому комп'ютері з Python 3 та інтернетом, без ROS і симулятора. Нижче скрипт `px4_dds_lab.py`. Ось що він робить:
1. завантажує `dds_topics.yaml` і потрібні `.msg` вибраного тега PX4 з GitHub
2. збирає ROS-імена із суфіксами
3. рахує розмір повідомлень у CDR тим самим обходом полів, що генератор PX4, межу частоти за `rate_limit` і навантаження на UART
4. рахує момент втрати сигналу Offboard за правилом `offboardCheck.cpp`
Збережи його під цим іменем:
```python
import math, re, sys, urllib.request

TAG = sys.argv[1] if len(sys.argv) > 1 else "v1.17.0"
RAW = f"https://raw.githubusercontent.com/PX4/PX4-Autopilot/{TAG}/"
SIZE = {"bool": 1, "char": 1, "int8": 1, "uint8": 1, "int16": 2, "uint16": 2,
        "int32": 4, "uint32": 4, "float32": 4, "int64": 8, "uint64": 8, "float64": 8}
MSG = {}

def get(rel):
    try:
        return urllib.request.urlopen(RAW + rel, timeout=20).read().decode()
    except Exception:
        return None

def msg(name):                       # -> (MESSAGE_VERSION, [(type, count)])
    if name not in MSG:
        ver, fields = 0, []
        for line in (get(f"msg/versioned/{name}.msg") or get(f"msg/{name}.msg")).splitlines():
            s = line.split("#")[0].strip()
            m = re.match(r"uint32\s+MESSAGE_VERSION\s*=\s*(\d+)", s)
            ver = int(m.group(1)) if m else ver
            if s and "=" not in s:
                t = s.split()[0]
                n = int(t[t.index("[") + 1:-1]) if "[" in t else 1
                fields.append((t.split("[")[0].split("/")[-1], n))
        MSG[name] = (ver, fields)
    return MSG[name]

def cdr(name, off=0):                # same walk as Tools/msg/templates/ucdr/msg.h.em
    for t, n in msg(name)[1]:
        if t in SIZE:
            off += (SIZE[t] - off % SIZE[t]) & (SIZE[t] - 1)
            off += SIZE[t] * n
        else:
            for _ in range(n):
                off = cdr(t, off)
    return off

sec, rows = None, []
for line in get("src/modules/uxrce_dds_client/dds_topics.yaml").splitlines():
    s = line.split("#")[0].strip()
    if re.match(r"^[a-z_]+:$", s):
        sec = s[:-1]
    elif s.startswith("- topic:"):
        rows.append([sec, s.split(":", 1)[1].strip(), None, None])
    elif s.startswith("type:"):
        rows[-1][2] = s.split("::")[-1]
    elif s.startswith("rate_limit:"):
        rows[-1][3] = float(s.split(":")[1])

total = 0
for sec, topic, typ, r in rows:
    ver = msg(typ)[0]
    name = topic + (f"_v{ver}" if ver else "")
    if sec == "publications":
        cap = 1000 / (int(1e3 / r) if r else 10)          # orb_set_interval in whole ms, 10 ms default
        total += cap * (cdr(typ) + 23)                    # +23 B XRCE/serial overhead (course estimate)
    if ver or typ in ("TrajectorySetpoint", "OffboardControlMode", "VehicleOdometry"):
        print(f"{name:40s} v{ver}  {cdr(typ):4d} B" + (f"  cap {cap:5.1f} Hz" if sec == "publications" else ""))
print(f"out {sum(r[0] == 'publications' for r in rows)}, in {sum(r[0] != 'publications' for r in rows)}; "
      f"all /fmu/out at caps: {total:.0f} B/s vs {921600 // 10} B/s on UART 921600")

LOSS_T = 1.0                                              # COM_OF_LOSS_T, s
for hz, stop, shift in ((10, 5.0, 0.0), (2, 5.0, 0.0), (10, 99.0, -1.5)):
    last = math.floor((stop - 1e-9) * hz) / hz + shift    # timestamp PX4 sees for the last message
    print(f"{hz:2d} Hz, stop {stop:4.1f} s, stamp shift {shift:+.1f} s -> " +
          ("never available" if shift <= -LOSS_T else f"signal lost at {last + LOSS_T:.1f} s"))
```
Запуск `python3 px4_dds_lab.py v1.17.0` дав (2026-11-26):
```
/fmu/out/arming_check_request_v1         v1    16 B  cap   5.0 Hz
/fmu/out/battery_status_v1               v1   176 B  cap   1.0 Hz
/fmu/out/vehicle_local_position_v1       v1   216 B  cap  50.0 Hz
/fmu/out/vehicle_odometry                v0   114 B  cap 100.0 Hz
/fmu/out/vehicle_status_v1               v1    80 B  cap   5.0 Hz
/fmu/out/airspeed_validated_v1           v1    44 B  cap  50.0 Hz
/fmu/out/home_position_v1                v1    60 B  cap   5.0 Hz
/fmu/in/arming_check_reply_v1            v1   227 B
/fmu/in/offboard_control_mode            v0    15 B
/fmu/in/trajectory_setpoint              v0    64 B
/fmu/in/vehicle_attitude_setpoint_v1     v1    40 B
/fmu/in/vehicle_mocap_odometry           v0   114 B
/fmu/in/vehicle_visual_odometry          v0   114 B
out 27, in 38; all /fmu/out at caps: 107495 B/s vs 92160 B/s on UART 921600
10 Hz, stop  5.0 s, stamp shift +0.0 s -> signal lost at 5.9 s
 2 Hz, stop  5.0 s, stamp shift +0.0 s -> signal lost at 5.5 s
10 Hz, stop 99.0 s, stamp shift -1.5 s -> never available
```
Прочитай вивід як карту моста:
- Перші сім рядків — саме ті імена, на які треба підписуватися в 1.17.0; суфікс є у `vehicle_local_position`, але не у `vehicle_odometry`.
- Рядок із сумою показує, що всі вихідні топіки на своїх межах не вміщуються в 921600 бод: 107 495 проти 92 160 байт/с, тобто 117 % (з них даних CDR — ~78 900 байт/с, це й покаже `Payload tx`) — на реальному борту дивись `Payload tx`.
- Останні три рядки — правило виходу з Offboard: останнє повідомлення плюс 1 с, і «вічна недоступність» при мітках із минулого.

Потім запусти `python3 px4_dds_lab.py v1.18.0`: у виводі з'явиться `/fmu/out/vehicle_status_v4` замість `_v1` і `/fmu/out/vehicle_command_ack_v1`, а сума зросте до 117 077 байт/с (31 вихідний топік) — так виглядає оновлення прошивки для вузла із захардкодженими іменами. Скрипт рахує за правилом 1.17 (типово 10 мс, відкидання дробової частини); за правилом 1.18.0 (типово 4 мс, округлення) ті самі 31 топік на межах дають 198 077 байт/с.

### Крок 2. Оточення ROS 2 (на своїй машині)
**Не перевірено курсом.** Кроки 2–5 та їхні критерії взято з документації PX4 і коду v1.17.0; сам курс їх не запускав (на сервері авторів немає ROS 2 і місця під збірку SITL). Якщо в тебе щось іде інакше, звірся з документацією PX4 зі списку джерел (ROS 2 User Guide, ROS 2 Offboard Control Example).
```
# ROS 2 Humble (Ubuntu 22.04, recommended by the PX4 v1.17 docs) or Jazzy (Ubuntu 24.04), sourced
mkdir -p ~/ws_px4/src && cd ~/ws_px4/src
git clone -b release/1.17 https://github.com/PX4/px4_msgs.git      # branch matching your PX4 version
git clone https://github.com/PX4/px4_ros_com.git
cd .. && colcon build && source install/setup.bash
```

**Що роблять ці команди.** Вони створюють робочий простір ROS 2 у `~/ws_px4`: у `px4_msgs` типи повідомлень PX4, у `px4_ros_com` приклади, зокрема offboard із кроку 4; `colcon build` збирає обидва. У кожному новому терміналі спершу підключи ROS 2 (`source /opt/ros/humble/setup.bash` або `jazzy`), потім `~/ws_px4/install/setup.bash`, інакше `ros2` не знає повідомлень PX4.

Агент: `MicroXRCEAgent udp4 -p 8888` (збірка з вихідного коду гілки v2.4.3 для Jazzy або v2.4.2 для Humble, або snap із каналу `--edge` — стабільний snap, за документацією PX4, помиляється при створенні топіків).

### Крок 3. SITL із клієнтом
Тут потрібні три термінали і QGroundControl (QGC):
1. Термінал 1, агент: `MicroXRCEAgent udp4 -p 8888` (де його взяти, сказано в кроці 2).
2. Термінал 2, симулятор: `make px4_sitl gz_x500` у теці вихідного коду PX4. У SITL клієнт uXRCE-DDS стартує сам (`uxrce_dds_client start -t udp -p 8888` у `rcS`) і шукає агента на 8888.
3. Термінал 3, ROS 2 (підготовлений, як сказано в кроці 2). Перевірка: `ros2 topic list` показує `/fmu/out/vehicle_attitude` та інші; `ros2 topic echo /fmu/out/vehicle_local_position_v1` (до 1.17 — `/fmu/out/vehicle_local_position`, без суфікса).
4. QGC на тому самому комп'ютері: відкрий, дочекайся, поки в ньому з'явиться апарат, і не закривай у кроках 4 і 5. Модель `gz_x500` ставить `NAV_DLL_ACT` = 2, тому без QGC PX4 не дасть заармити (немає зв'язку з наземною станцією), а якщо закрити QGC у польоті, апарат вийде з Offboard і полетить додому.

{{lesson:px4-intro|Як завантажити вихідний код PX4 і вперше запустити цей симулятор, показано в кроці 1 тієї лабораторної. Там у команді стоїть тег v1.18.0, а ця лабораторна бере `px4_msgs` із `release/1.17`: або візьми тег v1.17.0, або в кроці 2 візьми гілку `px4_msgs` під свою версію PX4. Версії мають збігатися.}}

У консолі PX4 (у SITL це термінал 2, де запущено симулятор) `uxrce_dds_client status` — `Running, connected`, `timesync converged: true` і `Payload tx` у байт/с: порівняй із сумою кроку 1 без заголовків (~78 900 байт/с, якщо всі топіки йдуть на межах).

### Крок 4. Offboard-приклад
Запусти приклад із `px4_ros_com` (offboard control): вузол 10 циклів шле `OffboardControlMode` + `TrajectorySetpoint`, потім перемикає режим і армить через `VehicleCommand`, після чого тримає точку на 5 м. Запусти його командою `ros2 run px4_ros_com offboard_control` у підготовленому терміналі, поки працюють SITL і агент. Запускай його лише із SITL: він сам армить і злітає. Прочитай код: порядок «спершу потік, потім режим» — ключовий.

### Крок 5. Свій вузол
Напиши вузол на Python (`rclpy`), який тримає квадрокоптер на висоті 3 м і кожні 10 с змінює ціль по колу радіусом 5 м. Перевір: зупинив вузол — через ~1 с (`COM_OF_LOSS_T`, типово 1 с) PX4 виходить з Offboard (у SITL — перехід за `COM_OBL_RC_ACT`; без пульта з 1.17 — за `NAV_RCL_ACT`). Потім запусти вузол знову, поки апарат ще в повітрі: PX4 сам повернеться в Offboard.

Каркас (структура як у прикладі `px4_ros_com`, імена топіків звірити з `ros2 topic list` своєї версії PX4):
```python
import math
import rclpy
from rclpy.node import Node
from rclpy.qos import QoSProfile, ReliabilityPolicy, DurabilityPolicy, HistoryPolicy
from px4_msgs.msg import OffboardControlMode, TrajectorySetpoint, VehicleCommand

QOS = QoSProfile(reliability=ReliabilityPolicy.BEST_EFFORT, durability=DurabilityPolicy.TRANSIENT_LOCAL,
                 history=HistoryPolicy.KEEP_LAST, depth=1)

class Circle(Node):
    def __init__(self):
        super().__init__("circle")
        self.mode_pub = self.create_publisher(OffboardControlMode, "/fmu/in/offboard_control_mode", QOS)
        self.sp_pub = self.create_publisher(TrajectorySetpoint, "/fmu/in/trajectory_setpoint", QOS)
        self.cmd_pub = self.create_publisher(VehicleCommand, "/fmu/in/vehicle_command", QOS)
        self.ticks = 0
        self.create_timer(0.1, self.tick)                       # 10 Hz, well above the 2 Hz minimum

    def now_us(self):
        return self.get_clock().now().nanoseconds // 1000

    def command(self, cmd, p1=0.0, p2=0.0):
        m = VehicleCommand(command=cmd, param1=p1, param2=p2, target_system=1, target_component=1,
                           source_system=1, source_component=1, from_external=True, timestamp=self.now_us())
        self.cmd_pub.publish(m)

    def tick(self):
        self.mode_pub.publish(OffboardControlMode(position=True, timestamp=self.now_us()))
        a = 2 * math.pi * (self.ticks // 100) / 6               # next point on the circle every 10 s
        sp = TrajectorySetpoint(timestamp=self.now_us())
        sp.position = [5.0 * math.cos(a), 5.0 * math.sin(a), -3.0]   # NED: z = -3 is 3 m up
        sp.yaw = float(a + math.pi)
        self.sp_pub.publish(sp)
        if self.ticks == 10:                                    # stream first, then switch mode and arm
            self.command(VehicleCommand.VEHICLE_CMD_DO_SET_MODE, 1.0, 6.0)   # custom mode 6 = Offboard
            self.command(VehicleCommand.VEHICLE_CMD_COMPONENT_ARM_DISARM, 1.0)
        self.ticks += 1

def main():
    rclpy.init(); rclpy.spin(Circle())

if __name__ == "__main__":
    main()
```
**Як запустити.** Збережи заготовку як `circle_node.py`, допиши її і запусти `python3 circle_node.py` у підготовленому терміналі, поки працюють SITL і агент: вузол `rclpy` запускається як звичайний скрипт, пакет не потрібен. `Ctrl+C` зупиняє його — це і є перевірка втрати. PX4 SITL пише логи `.ulg` у `build/px4_sitl_default/rootfs/log/` у теці своїх вихідних кодів. Як надруковано, запускай `circle_node.py` лише із SITL: він сам вмикає Offboard, армить і летить; що змінюється перед залізом, дивись нижче в розділі «Перехід на реальне залізо».

Що перевірити за логом: у `.ulg` `trajectory_setpoint` сходинкою змінюється кожні 10 с, `vehicle_local_position` наздоганяє за 2–4 с без перельоту більше 0.5 м (орієнтир курсу); при `Ctrl+C` вузла — перехід режиму через `COM_OF_LOSS_T` після останньої мітки `offboard_control_mode` (у лозі — різниця часу 1.0 ± 0.1 с у реальному часі SITL; при `PX4_SIM_SPEED_FACTOR` ≠ 1 `rcS` множить таймаут на цей множник).

### Перехід на реальне залізо
Міст на борту піднімають у три заходи, пропелери знято до останнього.
1. На столі, без пропелерів, польотний контролер і companion заживлено: `uxrce_dds_client status` — `connected`, `ros2 topic hz /fmu/out/vehicle_odometry` показує частоту не вище 100 Гц, `Payload tx` нижче 50 % байт/с вибраної швидкості (орієнтир курсу: `Payload tx` не рахує заголовки, з ними це близько 70 % лінії; при 921600 — нижче ~46 000 байт/с). Якщо вище — підняти швидкість або урізати список топіків.
2. Там само: вузол шле потік, режим перемикається в Offboard **без арму** (арм пропусти в коді), перевір, що при працюючому вузлі `listener failsafe_flags` показує `offboard_control_signal_lost: False` (уже True — немає придатної позиції, у приміщенні без GPS це нормально: перейди під відкрите небо), потім `Ctrl+C` — через ~1 с `listener failsafe_flags` показує `offboard_control_signal_lost: True`, QGC повідомляє, що Offboard недоступний; сам режим не змінюється: дії failsafe виконуються лише в армі (`framework.cpp`). Дію `COM_OBL_RC_ACT` перевіряють в армі, у SITL (перевірка в лабораторній вище).
3. Політ: пілот тримає пульт із перемикачем режиму Position, перший тест — зависання 2 м, нікого ближче ніж 15 м (для 7″ і більших та для X8 — 30 м), геозону задано (`GF_MAX_HOR_DIST` 30 м, `GF_MAX_VER_DIST` 10 м, `GF_ACTION` 3 — Return; спершу постав `RTL_RETURN_ALT` трохи вище за перешкоди навколо: Return насамперед набирає цю висоту, а типове значення — 60 м) і `COM_OBL_RC_ACT` перевірено (0 Position або 4 Land); якщо Offboard зник, пілот одразу клацає перемикачем режиму в Altitude і назад у Position: потік, що повернувся, сам повертає апарат в Offboard (після зльоту перемикач і так стоїть на Position, а PX4 реагує лише на зміну його положення; стіки в цьому стані керують апаратом, але Offboard не скасовують); на апараті запускається польовий режим курсового вузла, а не твій вузол із колом (той армить і при вході в Offboard летить до точки кола за 5 м): `ros2 run uav_ros2_labs px4_offboard_square --ros-args -p field:=true -p alt:=0.0 -p side:=0.0 -p hold_s:=30.0` (`examples/ros2-docker`, перевірено в `test/test_offboard_fsm_field.py`; на companion скопіюй `examples/ros2-docker/ws/src/uav_ros2_labs` із репозиторію курсу в `~/ws_px4/src`, виконай у `~/ws_px4` `colcon build` і `source install/setup.bash`, а спершу пролети його в SITL). Він ніколи не армить і не садить, стартує лише за `ros2 service call /px4_offboard_square/start std_srvs/srv/Trigger` при заармленому апараті, 30 с тримає точку, де його запустили, і один раз просить Position; пілот армить і злітає в Position на 2 м, і лише потім викликає сервіс старту; переривання — перемикач режиму в інше положення (Altitude, потім Position) або різкий рух стіка (`MAN_OVERRIDE_SPD` більше 0); те й інше перевірено в SITL, перемикач — ще й на столі до зльоту. Відбій: будь-яке розходження висоти більше 0.5 м від уставки (орієнтир курсу), зміна режиму без команди, `timesync converged: false`.

### Лабораторна
Самоперевірка: лабораторну виконано, коли (шлях без симулятора) твій запуск кроку 1 для v1.17.0 дав ті самі шість імен `/fmu/out/*_v1` і `vehicle_odometry`, «out 27, in 38», суму 107495 B/s і моменти 5.9 с і 5.5 с, а запуск для v1.18.0 показав `vehicle_status_v4`; (шлях SITL) вузол тримає 3 м і кожні 10 с змінює ціль по колу радіусом 5 м, у `.ulg` `trajectory_setpoint` змінюється сходинкою кожні 10 с, а `vehicle_local_position` наздоганяє її за 2–4 с без перельоту більше 0.5 м (орієнтир курсу), і після `Ctrl+C` вузла PX4 виходить з Offboard через 1.0 ± 0.1 с після останньої мітки (SITL у реальному часі) — у твоїх нотатках записано, у який режим він перейшов; (залізо) три заходи з підрозділу вище пройдено без спрацювання умов відбою.

**Еталон для самоперевірки.** Правильний результат: порядок «спершу потік `OffboardControlMode` + `TrajectorySetpoint`, потім режим і арм», висоту 3 м задано як z = −3, підписники BEST_EFFORT, імена топіків зібрано з `MESSAGE_VERSION`. Типові неправильні:
1. PX4 не входить в Offboard — уставки не йшли потоком до команди, мітки часу з минулого (симуляційний час, timesync не зійшовся) або немає валідної локальної позиції при прапорці `position`
2. апарат летить угору замість униз або злітає «в землю» — знак z у NED
3. `ros2 topic list` порожній — агент не запущено на 8888, не та гілка агента (v3.x) або `UXRCE_DDS_DOM_ID` ≠ `ROS_DOMAIN_ID`
4. у задачі на `rate_limit` (наприклад, 60 Гц) вийшло 60 Гц замість 62.5 — забуто, що період 16.67 мс відкидається до 16 мс; у кроці 1 округлення ні на що не впливає, усі межі 1.17.0 ділять 1000 націло.

## diagnostics
- **Симптом:** `ros2 topic list` порожній
  - Можлива причина: агент не запущено, не той порт, агент гілки v3.x, `UXRCE_DDS_DOM_ID` не дорівнює `ROS_DOMAIN_ID`.
  - Що зробити: агент v2.4.x на 8888, `uxrce_dds_client status` у консолі PX4, звірити домен.
- **Симптом:** топік видно в `ros2 topic list`, а твій вузол нічого не отримує (`ros2 topic echo` при цьому може друкувати: він сам добирає відповідний QoS)
  - Можлива причина: підписник RELIABLE проти best-effort-записувача PX4; не та гілка `px4_msgs` (інше визначення типу).
  - Що зробити: `qos_profile_sensor_data` у вузлі; `px4_msgs` із `release/1.17`.
- **Симптом:** після оновлення прошивки вузол перестав бачити статус
  - Можлива причина: суфікс версії змінився (1.17 → 1.18: `vehicle_status_v1` → `vehicle_status_v4`), ім'я вписано руками.
  - Що зробити: збирати ім'я з `MESSAGE_VERSION`, оновлювати `px4_msgs` разом із прошивкою або запустити Message Translation Node.
- **Симптом:** PX4 не входить в Offboard, хоча потік 10 Гц
  - Можлива причина: мітки `timestamp` з минулого (вузол на симуляційному часі, timesync не зійшовся), немає валідної локальної позиції при прапорці `position`, потік не йшов до команди.
  - Що зробити: `timesync converged: true` в `uxrce_dds_client status`, мітка 0 або годинник вузла після збіжності; перевірити `estimator_status_flags`; потік до зміни режиму.
  - Що видно в лозі: `offboard_control_mode` приходить, а у `failsafe_flags` `offboard_control_signal_lost` = true.
- **Симптом:** викидає з Offboard у польоті
  - Можлива причина: пауза потоку довша за `COM_OF_LOSS_T` — вузол завис на інференсі або збиранні сміття, перевантажено UART.
  - Що зробити: таймер публікації в окремому потоці або процесі, `Payload tx` проти ємності каналу, навантаження companion.
  - Що видно в лозі: розрив в `offboard_control_mode` ≥ 1 с прямо перед зміною режиму.
- **Симптом:** після втрати Offboard апарат пішов на Return, хоча `COM_OBL_RC_ACT` = Position
  - Можлива причина: з 1.17 за відсутності ручного керування замість Position виконується `NAV_RCL_ACT` (типово Return; у 1.18 при `NAV_RCL_ACT` = 7 — Hold).
  - Що зробити: це задумана поведінка; задати потрібну дію прямо в `COM_OBL_RC_ACT` (Land/Return/Hold) і `NAV_RCL_ACT`.
- **Симптом:** летить угору замість униз, зліт «у землю» в SITL
  - Можлива причина: знак Z у NED, уставка в ENU без перетворення.
  - Що зробити: Z униз додатний, висота 3 м — Z = −3; ENU→NED: (x, y, z) → (y, x, −z).
- **Симптом:** топіки зникають при високій частоті, `Payload tx` біля межі
  - Можлива причина: UART 921600 переповнено (усі топіки на межах — 117 % ємності).
  - Що зробити: 1.5–3 Мбод, Ethernet або урізаний `dds_topics.yaml` у своїй збірці.

## references
- PX4 ROS 2 User Guide | https://docs.px4.io/v1.18/en/ros2/user_guide.html | primary | A
- PX4 uXRCE-DDS | https://docs.px4.io/v1.18/en/middleware/uxrce_dds.html | primary | A
- PX4 ROS 2 Offboard Control Example | https://docs.px4.io/v1.18/en/ros2/offboard_control.html | primary | A
- PX4-Autopilot v1.17.0 — dds_topics.yaml (topic list, rate_limit) | https://github.com/PX4/PX4-Autopilot/blob/v1.17.0/src/modules/uxrce_dds_client/dds_topics.yaml | primary | A
- PX4-Autopilot v1.17.0 — uxrce_dds_client module.yaml (UXRCE_DDS_* parameters) | https://github.com/PX4/PX4-Autopilot/blob/v1.17.0/src/modules/uxrce_dds_client/module.yaml | primary | A
- PX4-Autopilot v1.17.0 — offboardCheck.cpp (offboard signal rule) | https://github.com/PX4/PX4-Autopilot/blob/v1.17.0/src/modules/commander/HealthAndArmingChecks/checks/offboardCheck.cpp | primary | A
- PX4 ROS 2 Message Translation Node | https://docs.px4.io/v1.18/en/ros2/px4_ros2_msg_translation_node.html | primary | A
- px4_msgs (GitHub, branch release/1.17) | https://github.com/PX4/px4_msgs | primary | A
- px4_ros_com (GitHub) | https://github.com/PX4/px4_ros_com | primary | A
- eProsima Micro XRCE-DDS Agent | https://github.com/eProsima/Micro-XRCE-DDS-Agent | primary | A

## checklist
- Агент v2.4.x і клієнт з'єднані, топіки видно в ROS 2, домен збігається
- Гілка `px4_msgs` відповідає версії PX4, імена топіків збираються з `MESSAGE_VERSION`
- Підписники на `/fmu/out/*` — BEST_EFFORT
- `Payload tx` нижче ємності каналу із запасом
- Мітки часу вузла перевірено (timesync зійшовся, не симуляційний час)
- Свій вузол тримає потік `OffboardControlMode` без пауз, довших за `COM_OF_LOSS_T`
- `COM_OBL_RC_ACT` і `NAV_RCL_ACT` вибрано свідомо, поведінку при зупинці вузла перевірено

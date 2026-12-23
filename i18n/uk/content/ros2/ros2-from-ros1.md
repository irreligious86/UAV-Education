---
id: ros2-from-ros1
title: "З ROS 1 у ROS 2: читати старі проєкти й переносити їх"
level: L3
readingTime: 45 хв
firmware: ROS 2 Humble · Jazzy · Lyrical · ROS 1 Noetic (EOL) · PX4 · ArduPilot
status: published
added: 2026-11-08
tags:
  - ROS 1
  - ROS 2
  - міграція
  - MAVROS
  - catkin
related:
  - ros2-basics
  - ros2-ardupilot
next:
  - ros2-app-arch
source: i18n/en/content/ros2/ros2-from-ros1.md
source_hash: bfdbe8c5eaea
---

## summary
ROS 1 Noetic завершив підтримку 31 травня 2025 року, але половина відкритих дронових проєктів, статей і туторіалів — на ROS 1: MAVROS 1, catkin-воркспейси, launch у XML, `rospy`. Модуль учить швидко читати такий проєкт («що тут головне і що від чого залежить»), знати відповідності понять ROS 1 → ROS 2, вирішувати, переносити чи запускати поруч через міст, і переносити невеликий пакет. Модуль дає статус дистрибутивів на листопад 2026 і як вибрати цільовий, що замінило `roscore` (DDS discovery, домени, RMW), які неявні властивості ROS 1 доводиться явно задавати через QoS, як переносяться збірка (catkin → colcon) і launch-файли. Лабораторна (виконана без установленого ROS): ROS 1 bag з еталонним виходом старого вузла → `rosbags-convert` → ROS 2 bag у MCAP → перенесена логіка з pytest і порівняння виходів; плюс перевірка сумісності QoS на типових випадках MAVROS 2.

## theory
### Чим ROS 2 відрізняється по суті
| ROS 1 | ROS 2 | Що це змінює |
|---|---|---|
| `roscore` (master) — центральний вузол імен | немає master, DDS discovery | немає єдиної точки відмови; потрібні домени/обмеження discovery |
| TCPROS/UDPROS | DDS з QoS | треба думати про QoS (модуль ros2-basics) |
| `rospy`, `roscpp` | `rclpy`, `rclcpp` | API інший, але ідеї ті самі |
| catkin, `catkin_make`/`catkin build` | ament, `colcon build` | інша збірка, `package.xml` format 3 |
| launch XML (`.launch`) | launch Python/XML/YAML (`.launch.py`) | логіка в launch-файлі |
| параметри в глобальному сервері | параметри в кожного вузла | `rosparam` → `ros2 param` до конкретного вузла |
| `rosbag` (`.bag`) | `ros2 bag` (MCAP типово з Iron, SQLite3 на вибір) | конвертери є (rosbags) |
| `tf` | `tf2` (був і в ROS 1) | майже без змін |
| nodelets | компоненти (composable nodes) | кілька вузлів в одному процесі без копіювання |
| MAVROS 1 | MAVROS 2 (`mavros` у ROS 2) | ті самі плагіни, інші імена сервісів/QoS |

### Статус версій на листопад 2026 і вибір цілі
ROS 1 Noetic завершив підтримку 31 травня 2025 року, того самого дня, що й стандартна підтримка Ubuntu 20.04; остання синхронізація пакетів була 29 травня 2025 року. Після EOL виправлень у бінарних пакетах не буде. У грудні 2025 року Open Robotics оголосила виведення з експлуатації інфраструктури ROS 1: збиральної ферми build.ros.org (після вимкнення вона перенаправлятиме на build.ros2.org) і внутрішнього repositories.ros.org; уже зібрані пакети лишаються на packages.ros.org. Читати й запускати старий проєкт можна — у контейнері на Ubuntu 20.04, — але розвивати його на ROS 1 означає накопичувати борг.

| Дистрибутив | Випуск | Кінець підтримки | Ubuntu (Tier 1) | Статус на 26.11.2026 |
|---|---|---|---|---|
| Noetic (ROS 1) | травень 2020 | 31.05.2025 | 20.04 | EOL |
| Foxy | 05.06.2020 | 20.06.2023 | 20.04 | EOL |
| Humble (LTS) | 23.05.2022 | травень 2027 | 22.04 | підтримується, пів року до EOL |
| Iron | 23.05.2023 | 04.12.2024 | 22.04 | EOL |
| Jazzy (LTS) | 23.05.2024 | травень 2029 | 24.04 | підтримується |
| Kilted | 23.05.2025 | 30.11.2026 | 24.04 | доживає останні дні (EOL 30.11.2026) |
| Lyrical (LTS) | 22.05.2026 | травень 2031 | 26.04 (24.04 — Tier 3, лише з вихідного коду) | підтримується, найсвіжіший LTS |

Як вибрати ціль для перенесення дронового проєкту. Ціль задає не найновіший дистрибутив, а найбільш «вузька» залежність. AP_DDS в ArduPilot 4.7 офіційно підтримує лише Humble (`ros2-ardupilot`), документація PX4 (main) рекомендує Jazzy на Ubuntu 24.04, а документація релізів до v1.18 включно — Humble на 22.04 (`ros2-px4`), MAVROS 2.18.0 (12.12.2026) випущено для Humble, Jazzy і Lyrical, а в Kilted лишився 2.17.0 (rosdistro, грудень 2026). Звідси правило курсу:
- ArduPilot через AP_DDS — Humble, але з планом переїзду до травня 2027
- PX4 або MAVROS — Jazzy
- Lyrical — для нового проєкту, якщо всі потрібні пакети вже випущено під нього (перевіряється в `distribution.yaml` rosdistro)
Kilted як ціль перенесення не беруть: його підтримка закінчилася 30.11.2026.

{{diagram:ros2-distro-timeline|Вікна підтримки за роками: у листопаді 2026 живі Humble (до травня 2027), Jazzy, Lyrical і Kilted, що відходить; Noetic і міст до нього вже за межею.}}

### Що замінило `roscore`: DDS, домени, RMW
У ROS 1 вузол спершу реєструвався в майстра (`roscore`), дізнавався в нього, хто публікує потрібний топік, і лише потім відкривав пряме TCP-з'єднання. Упав майстер — нові вузли не знаходять одне одного. У ROS 2 майстра немає: кожен процес — учасник DDS, який сам розсилає оголошення про себе по UDP-multicast і слухає чужі (discovery). Плюси — немає єдиної точки відмови; мінуси — кожен вузол у мережі бачить усіх, і це треба обмежувати.

Обмежують трьома способами. **Домен** `ROS_DOMAIN_ID`: учасники різних доменів одне одного не бачать; безпечний діапазон — 0–101 (документація ROS 2 називає безпечними на Linux ще 215–232; решта перетинаються з ефемерними портами). **Дальність discovery** `ROS_AUTOMATIC_DISCOVERY_RANGE` (з'явилася в Iron, тобто є в Jazzy і новіших, у Humble її немає; `LOCALHOST` — лише своя машина, `SUBNET` — типово) замінила застарілу `ROS_LOCALHOST_ONLY=1` з Humble. **Реалізація middleware (RMW)**: типово `rmw_fastrtps_cpp` (eProsima Fast DDS) в усіх підтримуваних дистрибутивах, є Cyclone DDS, Connext і, з Kilted, `rmw_zenoh_cpp` рівня Tier 1. Зв'язок між різними реалізаціями DDS (Fast DDS і Cyclone DDS часто з'єднуються за спільним протоколом RTPS) не гарантовано, а `rmw_zenoh_cpp` з DDS-RMW не спілкується взагалі, тому `RMW_IMPLEMENTATION`, домен і дистрибутив мають збігатися на борту й на ноутбуці. У ROS 1 цих налаштувань не було взагалі, тому в перенесеному проєкті їх треба явно прописати в launch або в оточенні сервісу.

### QoS: що в ROS 1 було неявним
ROS 1 майже завжди передавав через TCPROS — по суті, «надійно», з чергою `queue_size`, а «защіпнутий» (`latch=True`) видавець віддавав останнє повідомлення підписникові, який запізнився. У ROS 2 ці властивості стали політиками QoS, і для видавця й підписника їх задають окремо. З'єднання виникає, лише якщо підписник просить не більше, ніж видавець пропонує (модель «request vs offered»).

| Політика | Видавець | Підписник | Зв'язок |
|---|---|---|---|
| Reliability | best effort | best effort | так |
| | best effort | reliable | **ні** |
| | reliable | best effort / reliable | так |
| Durability | volatile | transient local | **ні** |
| | transient local | volatile | так, лише нові повідомлення |
| | transient local | transient local | так, нові й останнє збережене («latched») |

Типовий профіль — keep last 10, reliable, volatile; профіль sensor data — keep last 5, best effort, volatile (`rmw/qos_profiles.h`). Аналог ROS 1: `queue_size` ≈ depth, TCPROS ≈ reliable, `latch=True` ≈ transient local **з обох боків**. Головна пастка перенесення дронових вузлів: MAVROS 2 публікує телеметрію (`~/pose`, швидкості) з `SensorDataQoS`, тобто best effort, а перенесений вузол підписується з типовим профілем (reliable) — з'єднання немає, помилки немає, даних немає. `/mavros/state` MAVROS 2 публікує з transient local (видавця створено в `plugins/sys_status.cpp` з профілем `StateQoS()` з `mavros/qos.hpp`), тому типова підписка на нього працює. Перевірка — `ros2 topic info -v <топік>`: там видно профілі всіх видавців і підписників.

{{lesson:ros2-basics|Вузли, топіки, QoS і discovery в ROS 2 з нуля — основа, на яку лягає перенесення.}}

### Збірка й launch: catkin → colcon, XML → Python
**Збірка.** catkin замінено на ament (система збирання пакета) і colcon (інструмент збирання воркспейсу). Пакет на Python тепер — звичайний setuptools-пакет: у `package.xml` (формат 3; формат 2 теж приймається) `<build_type>ament_python</build_type>`, вузли оголошують як `console_scripts` у `setup.py`; пакет на C++ — `ament_cmake`. Команди:
- `colcon build --symlink-install` замість `catkin_make` (з `--symlink-install` зміни Python-коду не потребують перезбирання)
- `colcon build --packages-select <pkg>` для одного пакета
- `source install/setup.bash` замість `devel/setup.bash`
- `colcon test` і `colcon test-result --verbose` для тестів
Каталогу `devel/` більше немає: лише `build/`, `install/`, `log/`.

**Launch.** ROS 2 читає launch-файли на Python, XML і YAML, але XML ROS 1 не сумісний один до одного (посібник з міграції launch-файлів): атрибут `type` став `exec`, `ns` — `namespace`, `required="true"` — `on_exit="shutdown"`, `$(find pkg)` — `$(find-pkg-share pkg)`, `<rosparam>` замінено атрибутом `from` у `<param>`, глобальних параметрів немає — кожен параметр належить вузлу. Мінімальне перенесення — XML із цими замінами; Python-launch потрібен, коли з'являється логіка: умови, цикли за апаратами, обчислювані параметри. Приклад Python-launch для перенесеного вузла: `Node(package="descent_guard", executable="guard", name="guard", parameters=[{"k": 0.5}], remappings=[("pose", "/mavros/local_position/pose")])` усередині `LaunchDescription([...])`.

### Як прочитати проєкт ROS 1 за 30 хвилин
1. **Корінь**: `package.xml`/`CMakeLists.txt` — залежності (які датчики, чи є MAVROS, чи є OpenCV).
2. **Launch-файли** (`launch/*.launch`) — що запускається, з якими параметрами й remap-ами. Це «схема системи».
3. **Вузли** (`scripts/*.py`, `src/*.cpp`): знайди `init_node`, `Subscriber`, `Publisher`, `Service`, `Timer`/`Rate`. Намалюй граф: що слухає, що публікує.
4. **Параметри** (`config/*.yaml`, `rospy.get_param`) — що налаштовується.
5. **Повідомлення** (`msg/`, `srv/`) — власні типи.
6. **Специфіка MAVROS**: `/mavros/setpoint_*`, `/mavros/set_mode`, `/mavros/cmd/arming` — де проєкт керує апаратом і в якій системі координат.

Підсумок — граф вузлів (як у ros2-basics) і список зовнішніх залежностей. З ним зрозуміло, скільки коштує перенесення.

### Перенесення чи міст
- **ros1_bridge** — двонапрямний міст топіків/сервісів між ROS 1 і ROS 2, коли запущено обидва. Міст на C++ знає лише типи, з якими його зібрано: стандартні інтерфейси він знає і за звичайної збірки з вихідного коду, власні — лише якщо зібраний з обома воркспейсами. Бінарний пакет був до Foxy/Galactic включно. На листопад 2026 у жодному дистрибутиві ROS 2 немає бінарного пакета `ros1_bridge` (rosdistro: у Humble є запис про release-репозиторій без версії, у Jazzy, Kilted, Lyrical — без релізу), а README моста прямо пише: на Ubuntu 24.04 ROS 1 немає, отже, моста немає; повна підтримка — лише Ubuntu 20.04 (Noetic), на 22.04 — збірка з вихідного коду без офіційної підтримки ROS 1. Практично міст — тимчасова милиця в контейнері на 20.04, а не шлях.
- **Перенесення** — правильний шлях для живого коду. Порядок: повідомлення → бібліотечний код без ROS (винести!) → вузли → launch → тести на записаних даних.
- **Запуск ROS 1 у контейнері** — щоб «подивитися, як це працювало», і для запису еталонних даних до перенесення.

### Дані: bag-файли й еталон
Записані в ROS 1 bag-файли — головний актив перенесення: на них перевіряють, що новий вузол поводиться як старий. Чистий Python-пакет `rosbags` (0.11.11 від 27.11.2026; лабораторну нижче знято на 0.11.10, на 0.11.11 вивід той самий) читає й пише ROS 1 bag і ROS 2 bag без установленого ROS, а `rosbags-convert --src old.bag --dst new_dir --dst-storage mcap` перетворює один формат на інший. Під час конвертації змінюються самі типи: у ROS 2 `std_msgs/Header` не має поля `seq`, час — `builtin_interfaces/Time` з полями `sec` і `nanosec`, а не `rospy.Time` із `secs`/`nsecs`; конвертер відкидає `seq` сам. Власні типи повідомлень (`msg/`) треба зареєструвати в typestore `rosbags`, інакше конвертер їх не розбере. Виходи порівнюють за часом запису: таймер у ROS 2 має тикати на тій самій сітці, що й `rospy.Rate` у старому вузлі, інакше кількість виходів і їхні моменти не збіжаться — це і є «розбіжності в часі», які лабораторна показує на числах.

### Типові заміни в коді (Python)
| ROS 1 (rospy) | ROS 2 (rclpy) |
|---|---|
| `rospy.init_node("n")` | `rclpy.init(); node = Node("n")` |
| `rospy.Subscriber("/t", T, cb)` | `node.create_subscription(T, "/t", cb, qos)` |
| `rospy.Publisher("/t", T, queue_size=10)` | `node.create_publisher(T, "/t", 10)` |
| `rospy.Rate(20); while not rospy.is_shutdown(): ... rate.sleep()` | `node.create_timer(0.05, tick); rclpy.spin(node)` |
| `rospy.get_param("~alt", 5.0)` | `node.declare_parameter("alt", 5.0); node.get_parameter("alt").value` |
| `rospy.ServiceProxy("/s", S)(req)` | `cli = node.create_client(S, "/s"); cli.call_async(req)` |
| `rospy.Time.now()` | `node.get_clock().now()` |
| `rospy.loginfo(...)` | `node.get_logger().info(...)` |

Головна зміна мислення — **цикл `while` з `rate.sleep()` замінюється таймером і колбеками**, а синхронний виклик сервісу всередині колбека — асинхронним, інакше вузол заблокує сам себе (той самий executor обслуговує відповідь).

{{diagram:ros2-sync-call-deadlock|Синхронний cli.call() у колбеку займає єдиний потік executor: відповідь нікому доставити, тики таймера пропадають; call_async() повертається одразу, і уставки йдуть кожні 50 мс.}}

### MAVROS 1 → MAVROS 2
Імена топіків здебільшого ті самі (`/mavros/state`, `/mavros/local_position/pose`, `/mavros/setpoint_position/local`), але:
- QoS телеметрії — sensor data
- деякі сервіси й параметри перейменовано
- запуск — `ros2 launch mavros apm.launch fcu_url:=...` (або `px4.launch`)
Для PX4 у ROS 2 замість MAVROS зазвичай переходять на uXRCE-DDS (модуль ros2-px4), для ArduPilot — на AP_DDS там, де його функцій вистачає (модуль ros2-ardupilot).

{{diagram:ros1-migration|Що робити зі старим проєктом ROS 1: тимчасовий міст, перенесення, MAVROS 2 або переписати за ідеями.}}

### Місце в системі

- **Отримує:** старий проєкт — launch-файли, вузли, звернення до `/mavros/*`; поняття QoS, таймерів і параметрів вузла (`ros2-basics`); еталонні дані, записані до перенесення.
- **Віддає:** граф вузлів і список залежностей — для рішення «міст чи перенесення»; перенесений вузол — в архітектуру застосунку (`ros2-app-arch`); вибір моста до автопілота: uXRCE-DDS (`ros2-px4`), AP_DDS (`ros2-ardupilot`) або MAVROS 2 (`mav-sdk`).
- **Якщо помилитися тут:** лишив синхронний виклик сервісу всередині колбека → вузол блокує сам себе → уставки перестають іти → автопілот виходить з Offboard або зупиняється за таймаутом (`ros2-px4`). Переніс підписки MAVROS без QoS sensor data → телеметрія не надходить (`ros2-basics`).

## practice
> **Паспорт лабораторної**
> - **Мета:** перенести вузол ROS 1 на ROS 2 з логікою в окремому модулі з тестами й показати на сконвертованому bag, що виходи збігаються з еталоном
> - **Обладнання та ПЗ:** відкритий проєкт ROS 1 з MAVROS 1, контейнер ROS 1 Noetic із SITL, ROS 2 (`rclpy`), pytest, `rosbags-convert`; для розібраного перенесення — Python 3 і `pip install rosbags pytest`
> - **Вихідні дані:** власний проєкт ROS 1 і `rosbag` його входів і виходів (або bag з відкритих джерел, синтетичні входи); для розібраного перенесення — синтетичний політ: зниження з 8 м зі швидкістю 1 м/с, поза 30 Гц
> - **Кроки:** 1 — папір (граф проєкту за 30 хвилин), 2 — SITL ROS 1 (еталонний bag), 3 — перенесення вузла й звірка за bag, 4 — підсумкова таблиця; 5 — розібране перенесення без ROS на синтетичному польоті
> - **Очікуваний результат:** граф вузлів і залежностей; модуль логіки з pytest-тестами й тонка обгортка `rclpy`; збіг виходів на сконвертованому bag; таблиця замін і розбіжностей у поведінці (QoS, час)
> - **Критерії зарахування:** 4 тести проходять, `rosbags-convert` з кодом 0, «timer port» — 200 виходів і MATCH, «callback port» — 300 і DIFFERENT, `qos_check.py` — NO рівно для двох випадків; виходи власного вузла збігаються з еталоном; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** вузол «зависає» на виклику сервісу — синхронний виклик у колбеку, потрібен `call_async`; немає телеметрії MAVROS 2 — підписка несумісна з QoS видавця; «timer port» дав 199 або 201 вихід — сітку таймера зсунуто (крок не 50 мс)
> - **Безпека:** робота без заліза — ризиків немає

### Крок 1. Читання проєкту
Візьми відкритий дроновий проєкт ROS 1 (наприклад, приклад offboard з документації PX4 для ROS 1 / MAVROS або будь-який репозиторій з MAVROS 1). За 30 хвилин намалюй граф вузлів, список залежностей і місце, де проєкт керує апаратом.

### Крок 2. Еталонні дані
Якщо є можливість — запусти проєкт у контейнері ROS 1 Noetic із SITL і запиши `rosbag` входів і виходів вузла. Якщо ні — використай bag з відкритих джерел або синтетичні входи.

### Крок 3. Перенесення
Перенеси один вузол (до ~200 рядків): логіку без ROS — в окремий модуль з pytest-тестами (як `offboard_fsm.py` з модуля `ros2-px4`), вузол — тонка обгортка `rclpy`. Сконвертуй bag у формат ROS 2 (пакет `rosbags`: `rosbags-convert`) і перевір, що виходи перенесеного вузла збігаються з еталонними.

### Крок 4. Підсумковий запис
Таблиця: що замінено, скільки рядків логіки стали тестованими без ROS, які розбіжності в поведінці знайдено (зазвичай — QoS і час).

### Крок 5. Розібране перенесення на синтетичному польоті (виконано, без ROS)
Кроки 1–4 потребують справжнього проєкту і ROS; цей крок проходиться на будь-якій машині з Python 3 і показує весь цикл на маленькому вузлі. Вузол «захист зниження» підписаний на позу MAVROS і 20 разів на секунду публікує вертикальну швидкість: не швидше за 1.5 м/с, нижче 2 м — не швидше за 0.3 м/с, на землі — 0. Старий вузол на rospy (для читання, не запускали):

```python
# ROS 1 (rospy) — the node being ported; shown for reading, not run (no ROS 1 here)
import rospy
from geometry_msgs.msg import PoseStamped
from std_msgs.msg import Float32
from descent_guard import descent_cmd

z = None
def on_pose(msg):
    global z
    z = msg.pose.position.z

rospy.init_node("descent_guard")
rospy.Subscriber("/mavros/local_position/pose", PoseStamped, on_pose)
pub = rospy.Publisher("/descent_guard/vz", Float32, queue_size=10)
rate = rospy.Rate(20)
while not rospy.is_shutdown():
    if z is not None:
        pub.publish(Float32(descent_cmd(z)))
    rate.sleep()
```

Логіку без ROS винесено в модуль і покрито тестами — вона переноситься без жодної правки:

```python
"""ROS-free logic of the ported node: vertical speed command for a guarded descent (ENU, up positive)."""
def descent_cmd(z, z_land=0.0, k=0.5, v_max=1.5, slow_alt=2.0, v_slow=0.3):
    """z — altitude above the landing point, m. Returns vz, m/s (negative = down)."""
    err = z - z_land
    if err <= 0.05:
        return 0.0
    limit = v_slow if err < slow_alt else v_max
    return -min(k * err, limit)
```

```python
from descent_guard import descent_cmd
def test_high_altitude_is_limited():   assert descent_cmd(10.0) == -1.5
def test_proportional_zone():           assert descent_cmd(2.4) == -1.2
def test_slow_zone_below_2m():          assert descent_cmd(1.0) == -0.3
def test_stop_on_ground():              assert descent_cmd(0.03) == 0.0
```

Обгортка на rclpy (синтаксис перевірено `py_compile`; в оточенні автора ROS 2 немає, тому не запускали). Зверни увагу на QoS підписки й таймер замість циклу:

```python
# ROS 2 (rclpy) — thin wrapper around the same logic; syntax checked, not run (no ROS 2 here)
import rclpy
from rclpy.node import Node
from rclpy.qos import qos_profile_sensor_data
from geometry_msgs.msg import PoseStamped
from std_msgs.msg import Float32
from descent_guard import descent_cmd


class Guard(Node):
    def __init__(self):
        super().__init__("descent_guard")
        self.z = None
        # MAVROS 2 publishes pose with SensorDataQoS (best effort): a default (reliable) subscription gets nothing
        self.create_subscription(PoseStamped, "/mavros/local_position/pose", self.on_pose, qos_profile_sensor_data)
        self.pub = self.create_publisher(Float32, "/descent_guard/vz", 10)
        self.create_timer(0.05, self.tick)          # replaces rospy.Rate(20) + while loop

    def on_pose(self, msg):
        self.z = msg.pose.position.z

    def tick(self):
        if self.z is not None:
            self.pub.publish(Float32(data=descent_cmd(self.z)))


def main():
    rclpy.init()
    rclpy.spin(Guard())


if __name__ == "__main__":
    main()
```

Перевірка поведінки без ROS: скрипт пише ROS 1 bag (поза 30 Гц, 10 с зниження з 8 м зі швидкістю 1 м/с, плюс еталонний вихід старого вузла на сітці 20 Гц), конвертує його `rosbags-convert` у ROS 2 bag у MCAP з типами Jazzy, читає назад і проганяє логіку двома способами: як таймер на тій самій сітці й «наївно» — публікацією прямо в колбеку пози. Потрібен лише `pip install rosbags pytest`.

```python
"""ros2-from-ros1 lab without ROS: ROS 1 bag (reference) -> rosbags-convert -> ROS 2 bag -> ported logic -> compare."""
import subprocess, sys, shutil
from pathlib import Path
from rosbags.rosbag1 import Writer as W1
from rosbags.highlevel import AnyReader
from rosbags.typesys import Stores, get_typestore
from descent_guard import descent_cmd
work = Path(sys.argv[1]); shutil.rmtree(work, ignore_errors=True); work.mkdir()
ts1 = get_typestore(Stores.ROS1_NOETIC)
Pose, Stamped, Hdr, Time = (ts1.types[n] for n in ("geometry_msgs/msg/Pose", "geometry_msgs/msg/PoseStamped",
                                                    "std_msgs/msg/Header", "builtin_interfaces/msg/Time"))
P, Q, F32 = ts1.types["geometry_msgs/msg/Point"], ts1.types["geometry_msgs/msg/Quaternion"], ts1.types["std_msgs/msg/Float32"]
NS = 1_000_000_000; T0 = 100 * NS
def alt(t): return max(0.0, 8.0 - 1.0 * t)          # descent from 8 m at 1 m/s (synthetic flight)
# 1) ROS 1 bag: pose at 30 Hz + output of the OLD node (rospy.Rate(20) loop, latest pose) as the reference
bag1 = work / "flight_ros1.bag"
with W1(bag1) as w:
    cp = w.add_connection("/mavros/local_position/pose", Stamped.__msgtype__, typestore=ts1)
    cc = w.add_connection("/descent_guard/vz", F32.__msgtype__, typestore=ts1)
    poses = [(T0 + i * NS // 30, alt(i / 30)) for i in range(300)]          # 10 s
    for t, z in poses:
        m = Stamped(Hdr(seq=0, stamp=Time(sec=t // NS, nanosec=t % NS), frame_id="map"),
                    Pose(P(x=0.0, y=0.0, z=z), Q(x=0.0, y=0.0, z=0.0, w=1.0)))
        w.write(cp, t, ts1.serialize_ros1(m, Stamped.__msgtype__))
    latest = None; j = 0
    for n in range(200):                                                     # while not shutdown: ... rate.sleep()
        tick = T0 + n * NS // 20
        while j < len(poses) and poses[j][0] <= tick: latest = poses[j][1]; j += 1
        if latest is not None:
            w.write(cc, tick, ts1.serialize_ros1(F32(data=descent_cmd(latest)), F32.__msgtype__))
# 2) convert to ROS 2 (MCAP, Jazzy message definitions)
bag2 = work / "flight_ros2"
r = subprocess.run(["rosbags-convert", "--src", str(bag1), "--dst", str(bag2), "--dst-storage", "mcap",
                    "--dst-typestore", "ros2_jazzy"], capture_output=True, text=True)
print("rosbags-convert exit", r.returncode, "->", sorted(p.name for p in bag2.iterdir()))
# 3) read the ROS 2 bag, run the ported node two ways
ts2 = get_typestore(Stores.ROS2_JAZZY)
pose_in, ref = [], []
with AnyReader([bag2], default_typestore=ts2) as rd:
    for c in rd.connections: print(f"  {c.topic:30s} {c.msgtype:28s} {c.msgcount} msgs")
    for c, t, raw in rd.messages():
        msg = rd.deserialize(raw, c.msgtype)
        (pose_in if c.topic.endswith("pose") else ref).append((t, msg.pose.position.z if c.topic.endswith("pose") else msg.data))
def timer_port():                      # node.create_timer(0.05, tick): latest pose, same 20 Hz grid
    out, latest, j = [], None, 0
    for n in range(200):
        tick = T0 + n * NS // 20
        while j < len(pose_in) and pose_in[j][0] <= tick: latest = pose_in[j][1]; j += 1
        if latest is not None: out.append((tick, descent_cmd(latest)))
    return out
def callback_port():                   # naive port: publish inside the pose callback (30 Hz)
    return [(t, descent_cmd(z)) for t, z in pose_in]
import struct
f32 = lambda v: struct.unpack("f", struct.pack("f", v))[0]     # Float32 on the wire
for name, out in (("timer port", timer_port()), ("callback port", callback_port())):
    same = len(out) == len(ref) and all(abs(f32(a[1]) - b[1]) < 1e-6 and a[0] == b[0] for a, b in zip(out, ref))
    print(f"{name:13s}: {len(out)} outputs vs {len(ref)} reference -> {'MATCH' if same else 'DIFFERENT'}")
```

Останній скрипт — правила сумісності QoS з документації ROS 2 на типових випадках перенесення:

```python
"""Request-vs-offered QoS rules from the ROS 2 docs (reliability, durability) applied to typical migration cases."""
RANK_REL = {"best_effort": 0, "reliable": 1}
RANK_DUR = {"volatile": 0, "transient_local": 1}
def compatible(pub, sub):
    """pub/sub: (reliability, durability). A subscription may request no more than the publisher offers."""
    return RANK_REL[pub[0]] >= RANK_REL[sub[0]] and RANK_DUR[pub[1]] >= RANK_DUR[sub[1]]
DEFAULT, SENSOR = ("reliable", "volatile"), ("best_effort", "volatile")
LATCHED = ("reliable", "transient_local")
cases = [
    ("MAVROS 2 telemetry (sensor data) -> port with default QoS", SENSOR, DEFAULT),
    ("MAVROS 2 telemetry (sensor data) -> port with sensor data", SENSOR, SENSOR),
    ("default publisher -> sensor-data subscriber", DEFAULT, SENSOR),
    ("ROS 1 latched map, ported as default -> late subscriber wants transient_local", DEFAULT, LATCHED),
    ("transient_local publisher -> default subscriber (no old samples)", LATCHED, DEFAULT),
]
for name, pub, sub in cases:
    print(f"{'OK ' if compatible(pub, sub) else 'NO '} {name}")
```

**Куди покласти файли і як їх запустити.** Зроби одну теку, наприклад `port-lab`, і збережи блоки туди під тими іменами, що видно у виводі нижче: другий блок як `descent_guard.py` (решта скриптів імпортує його за цим іменем), третій як `test_descent_guard.py`, п'ятий як `migrate_lab.py`, шостий як `qos_check.py`. Перший (rospy) і четвертий (rclpy) блоки — лише для читання. У цій теці один раз виконай `python3 -m pip install rosbags pytest`; заодно ставиться команда `rosbags-convert`, яку викликає лабораторна. Потім запусти три команди, що стоять після `$` у виводі, у тому ж порядку, набираючи `python3` там, де у виводі `python` (у Windows `py`). `./work` — робоча тека для bag-файлів: `migrate_lab.py` під час кожного запуску видаляє її і створює знову, тож не вказуй теку зі своїми файлами. У виводі `MATCH` і `DIFFERENT` порівнюють перенесення з еталонними значеннями старого вузла, а `OK`/`NO` кажуть, чи з'єднаються взагалі підписник і видавець із такими налаштуваннями QoS.

Вивід в оточенні автора (Python 3.13, rosbags 0.11.10, pytest 9.2.0):

```text
$ python -m pytest -q test_descent_guard.py
4 passed in 0.01s
$ python migrate_lab.py ./work
rosbags-convert exit 0 -> ['flight_ros2.mcap', 'metadata.yaml']
  /mavros/local_position/pose    geometry_msgs/msg/PoseStamped 300 msgs
  /descent_guard/vz              std_msgs/msg/Float32         200 msgs
timer port   : 200 outputs vs 200 reference -> MATCH
callback port: 300 outputs vs 200 reference -> DIFFERENT
$ python qos_check.py
NO  MAVROS 2 telemetry (sensor data) -> port with default QoS
OK  MAVROS 2 telemetry (sensor data) -> port with sensor data
OK  default publisher -> sensor-data subscriber
NO  ROS 1 latched map, ported as default -> late subscriber wants transient_local
OK  transient_local publisher -> default subscriber (no old samples)
```

Що тут видно. Логіка пройшла тести й дала на сконвертованому bag ті самі 200 значень у ті самі моменти, що й еталон, — коли таймер тикає на сітці старого `rospy.Rate(20)`. «Наївне» перенесення в колбек дало 300 виходів: частота виходу стала частотою входу (30 Гц), і порівняння з еталоном не проходить — це приклад «розбіжності в часі» без жодної помилки в логіці. Підписка з типовим профілем на телеметрію MAVROS 2 (best effort) несумісна; на «защіпнутий» топік підписник із transient local, який запізнився, отримає щось, лише якщо видавець теж transient local.

Самоперевірка: лабораторну виконано, коли **(крок 5, без ROS)** 4 тести проходять, `rosbags-convert` завершився з кодом 0 і створив `flight_ros2.mcap`, у ROS 2 bag 300 повідомлень пози й 200 еталонних, «timer port» дає 200 виходів і MATCH, «callback port» — 300 і DIFFERENT, а `qos_check.py` друкує NO рівно для двох випадків: sensor data → default і default → transient local; **(власний проєкт, кроки 1–4)** намальовано граф вихідного проєкту (вузли, топіки, залежності й місце, де проєкт керує апаратом), перенесений вузол — тонка обгортка `rclpy` навколо модуля логіки без ROS, тести логіки проходять через pytest, виходи перенесеного вузла на сконвертованому bag збігаються з еталонними виходами з кроку 2, а в таблиці кроку 4 кожну знайдену розбіжність у поведінці віднесено до причини.

**Еталон для самоперевірки.** Правильний результат: на тих самих входах старий і новий вузол дають однакові виходи, а розбіжності пояснюються QoS і часом. Типові неправильні:
1. перенесений вузол «зависає» на виклику сервісу — синхронний виклик усередині колбека, потрібен `call_async`
2. вузол не отримує телеметрію або параметри «не застосовуються» — підписка несумісна з QoS видавця або параметр не оголошено через `declare_parameter`
3. у вузлі лишився цикл `while` з `rate.sleep()` — у ROS 2 його замінюють таймер і колбеки
4. у кроці 5 у тебе «timer port» дав 199 або 201 вихід — сітку таймера зсунуто відносно еталона (старт не з T0 або крок не 50 мс)
5. `rosbags-convert` падає на власному типі — тип не зареєстровано в typestore.

## diagnostics
- **Симптом:** перенесений вузол «зависає» на виклику сервісу
  - Можлива причина: синхронний виклик у колбеку однопотокового executor-а.
  - Що зробити: call_async + обробка future, або окрема група колбеків.
- **Симптом:** вузол не отримує телеметрію MAVROS 2
  - Можлива причина: QoS (sensor data у видавця) або інше ім'я топіка.
  - Що зробити: `ros2 topic info -v`, профіль підписки.
- **Симптом:** параметри «не застосовуються»
  - Можлива причина: у ROS 2 параметр треба оголосити (`declare_parameter`) і передати конкретному вузлу.
  - Що зробити: оголошення в конструкторі, YAML з ім'ям вузла в launch.
- **Симптом:** вузли на борту й на ноутбуці не бачать одне одного, хоча мережа є
  - Можлива причина: різні `ROS_DOMAIN_ID`, `RMW_IMPLEMENTATION` або дистрибутив; на одній із машин `ROS_AUTOMATIC_DISCOVERY_RANGE=LOCALHOST`; multicast ріже Wi-Fi-точка.
  - Що зробити: `printenv | grep ROS` і `ros2 doctor --report` на обох машинах; вирівняти домен і RMW.
- **Симптом:** після конвертації bag порівняння з еталоном «майже збігається»: інша кількість виходів
  - Можлива причина: у перенесеному вузлі публікація в колбеку входу замість таймера на сітці старого `rospy.Rate`.
  - Що зробити: таймер із тим самим періодом; порівнювати за часом запису, як у кроці 5.
- **Симптом:** `apt` не знаходить `ros-<distro>-ros1-bridge`
  - Можлива причина: бінарного пакета немає в жодному підтримуваному дистрибутиві ROS 2 (rosdistro, листопад 2026), а на Ubuntu 24.04 немає ROS 1.
  - Що зробити: контейнер Ubuntu 20.04 з Noetic і збіркою моста з вихідного коду — лише як тимчасовий захід; краще переносити.
- **Симптом:** ros1_bridge не передає власний тип повідомлення
  - Можлива причина: міст зібрано без цього типу або визначення відрізняються.
  - Що зробити: зібрати міст з вихідного коду з обома воркспейсами; краще — переносити.

## references
- ROS 2 — Migration guide from ROS 1 | https://docs.ros.org/en/jazzy/How-To-Guides/Migrating-from-ROS1.html | primary | A
- ros1_bridge | https://github.com/ros2/ros1_bridge | primary | A
- rosbags (bag conversion, pure Python) | https://gitlab.com/ternaris/rosbags | primary | A
- MAVROS (ROS 2 branch) | https://github.com/mavlink/mavros | primary | A
- ROS 2 Documentation, вихідний файл — Distributions (дати випуску й EOL, листопад 2026) | https://github.com/ros2/ros2_documentation/blob/rolling/source/Releases.rst | primary | A
- REP 2000 — ROS 2 Releases and Target Platforms | https://github.com/ros-infrastructure/rep/blob/master/rep-2000.rst | primary | A
- ROS Noetic End-of-Life: May 31, 2025 — Open Robotics Discourse | https://discourse.openrobotics.org/t/ros-noetic-end-of-life-may-31-2025/43160 | primary | A
- ROS 2 Documentation (Lyrical) — Migrating launch files from ROS 1 | https://github.com/ros2/ros2_documentation/blob/lyrical/source/Migration-and-Upgrades/Migrating-from-ROS1/Migrating-Launch-Files.rst | primary | A
- ROS 2 Documentation — About Quality of Service settings (сумісність політик) | https://github.com/ros2/ros2_documentation/blob/rolling/source/ROS-Framework/interfaces/topics/About-Quality-of-Service-Settings.rst | primary | A
- ros2/rmw — qos_profiles.h (профілі default і sensor data) | https://github.com/ros2/rmw/blob/jazzy/rmw/include/rmw/qos_profiles.h | primary | A
- rosdistro — distribution.yaml (mavros 2.18.0 у Humble/Jazzy/Lyrical, 2.17.0 у Kilted; ros1_bridge без релізу в Humble/Jazzy/Kilted/Lyrical) | https://github.com/ros/rosdistro/blob/master/jazzy/distribution.yaml | primary | A

## checklist
- Знаю відповідності понять ROS 1 → ROS 2 і що змінюється по суті
- Вибираю цільовий дистрибутив за найвужчою залежністю (AP_DDS — Humble, PX4 — Jazzy) і знаю дати EOL
- Прописую домен, RMW і QoS підписок явно; підписку на телеметрію MAVROS 2 роблю з sensor data
- Читаю проєкт ROS 1 через launch-файли й малюю граф вузлів
- Вибираю між мостом і перенесенням
- Заміняю цикл з rate.sleep таймером, синхронні сервіси — асинхронними
- Перевіряю перенесення на еталонних записаних даних

---
id: tools-gazebo
title: "Симуляція в Gazebo: світи, датчики, камера в ROS 2 і сценарні тести"
level: L3
readingTime: 40 хв
firmware: ArduPilot 4.5+ (звірено з 4.7.3) · PX4 1.15+ (звірено з v1.18.0) · Gazebo Harmonic · ardupilot_gazebo (звірено з f116b03, жовтень 2026) · ROS 2 Jazzy
status: published
added: 2026-11-08
tags:
  - Gazebo
  - симуляція
  - SITL
  - сценарні тести
related:
  - ap-sitl
  - ros2-basics
  - per-camera
  - eng-ci-configs
next:
  - per-cv
source: i18n/en/content/tools/tools-gazebo.md
source_hash: 3420922a8820
---

## summary
SITL без зовнішнього симулятора рахує фізику простою вбудованою моделлю і не знає, що таке дерево, стіна чи зображення з камери. Для зору, обходу перешкод, точної посадки й підвісів потрібен світ: Gazebo дає фізику, освітлення, камери, лідари й далекоміри, а автопілот працює з ним як зі справжнім апаратом. Модуль розбирає зв'язку ArduPilot SITL і PX4 SITL з Gazebo (новим, `gz`), будову світу на SDF, додавання перешкоди й камери, міст зображень у ROS 2, сценарні тести без графіки для CI і що таке HITL та чим він відрізняється від SITL.

## theory
### Який Gazebo
- **Gazebo (gz)** — нова лінійка (колишній Ignition). Для ROS 2 Jazzy парна LTS-версія — **Gazebo Harmonic**; її ж рекомендує плагін ArduPilot.
- **Gazebo Classic** (gazebo11) завершив підтримку в січні 2025 — старі інструкції з `gazebo --verbose` і `.world` для Classic не переносити.
- Пара «ROS 2 — Gazebo» фіксована: змішувати версії в обхід рекомендованих пар — джерело важковловимих проблем зі збиранням мостів.

### Як автопілот говорить зі світом
- **ArduPilot**: плагін `ardupilot_gazebo` (система `ArduPilotPlugin` у моделі). Gazebo рахує фізику й датчики, плагін надсилає стан у SITL і отримує від нього команди моторам/сервам; обмін — JSON по UDP, у режимі lockstep (симуляція чекає на автопілот, час узгоджено). Запуск: в одному терміналі `gz sim -v4 -r iris_runway.sdf`, в іншому `sim_vehicle.py -v ArduCopter -f gazebo-iris --model JSON --map --console`. Зв'язок із Gazebo дає модель `JSON` (`--model JSON`), а фрейм `gazebo-iris` лише підвантажує параметри Iris (`default_params/gazebo-iris.parm`).
- **PX4**: Gazebo вбудовано в збирання SITL: `make px4_sitl gz_x500`; варіанти моделей із датчиками (наприклад `gz_x500_depth`, `gz_x500_mono_cam`) і літаки/VTOL; світ обирають змінною `PX4_GZ_WORLD`.
- Змінні середовища: `GZ_SIM_SYSTEM_PLUGIN_PATH` — де шукати плагіни (збирання `ardupilot_gazebo`), `GZ_SIM_RESOURCE_PATH` — моделі й світи.

### Світ на SDF
Світ — XML-файл SDF: фізика (крок, наприклад 1 мс), освітлення, земля, моделі. Модель — ланки (`link`) з геометрією зіткнень (`collision`) і видимою (`visual`), масою та інерцією, шарніри (`joint`), датчики (`sensor`) і системи-плагіни. Перешкода — статична модель:
```xml
<model name="pole">
  <static>true</static>
  <pose>10 0 5 0 0 0</pose>
  <link name="link">
    <collision name="collision">
      <geometry><cylinder><radius>0.3</radius><length>10</length></cylinder></geometry>
    </collision>
    <visual name="visual">
      <geometry><cylinder><radius>0.3</radius><length>10</length></cylinder></geometry>
    </visual>
  </link>
</model>
```
Стовп заввишки 10 м, за 10 м на схід від початку координат світу (ENU: x — схід, y — північ, z — угору).

### Датчики й міст у ROS 2
- Камери, камери глибини, лідари (`gpu_lidar`), IMU — елементи `sensor` у моделі; публікують у шину Gazebo (gz-transport), список — `gz topic -l`.
- **ros_gz_bridge** переносить топіки між Gazebo і ROS 2: `ros2 run ros_gz_bridge parameter_bridge /camera@sensor_msgs/msg/Image@gz.msgs.Image` — ім'я топіка, тип ROS 2, тип Gazebo; `@` — в обидва боки, `[` — з Gazebo в ROS, `]` — з ROS у Gazebo.
- Окремий плагін `GstCameraPlugin` з `ardupilot_gazebo` віддає відео з камери через GStreamer (H.264, UDP 5600) — як справжня камера на companion; потік вмикається повідомленням у топік `.../enable_streaming`. Приклад світу з підвісом і камерою — `gimbal.sdf`; підвіс Iris в `iris_runway.sdf` (SITL з `gazebo-iris-gimbal.parm`) керується каналами RC6–RC8.
- Реалізм: ідеальна камера без шуму й розмиття обманює — алгоритми зору варто перевіряти із шумом, зміною освітлення й розмиттям руху (параметри шуму в описі датчика).

### Швидкість і ресурси
- **Real-time factor (RTF)** — відношення швидкості симуляції до реального часу; з камерами й лідарами на слабкій машині падає нижче 1. Lockstep зберігає коректність, але тест триває довше.
- Рендеринг потрібен датчикам, які рахуються через графічний рушій: камерам (зокрема глибини й сегментації) і `gpu_lidar`; для тестів логіки без таких датчиків — сервер без графіки `gz sim -s -r світ.sdf`, для камер на машині без екрана — режим `--headless-rendering`.

### HITL і SITL
- **SITL** — прошивку зібрано під комп'ютер, усе віртуальне.
- **HITL** (hardware in the loop) — справжній польотний контролер зі своєю прошивкою, датчики підміняються даними симулятора через USB/MAVLink, мотори не крутяться. Перевіряє реальне залізо: таймінги, навантаження процесора, драйвери, що SITL приховує. Підтримка й спосіб налаштування відрізняються в PX4 і ArduPilot та між версіями — за документацією своєї версії.

{{diagram:sim-stand-choice-tree|Стенд обирають за тим, що перевіряють: логіці без світу досить SITL, світу без камер і CI — Gazebo без графіки, зору — Gazebo з камерою, а таймінгам і драйверам польотного контролера — HITL.}}

### Сценарні тести
Сценарій — відтворюваний політ із перевіркою результату: «зліт на 10 м, обліт стовпа, посадка; не ближче за 2 м до стовпа, висота в допуску». Запуск без графіки, перевірка через MAVLink і лог, результат — pass/fail для CI (модуль «Конфігурації в CI»). Один сценарій на кожну функцію безпеки (failsafe, геозона, RTL) ловить регресії під час оновлення прошивки й параметрів раніше за поле.

{{diagram:gazebo-sitl|Gazebo рахує фізику й датчики, плагін обмінюється із SITL через JSON у lockstep; зображення йдуть у ROS 2 через ros_gz_bridge, наземна станція й тести підключаються до SITL через MAVLink.}}

### Місце в системі

- **Отримує:** команди моторам і сервам від SITL (`ap-sitl`, `px4-intro`); моделі й світи SDF; ROS 2 Jazzy з образу курсу (`ros2-basics`).
- **Віддає:** фізику й показання датчиків — автопілоту; зображення й лідар — у ROS 2 через `ros_gz_bridge` (`ros2-nav`, `per-cv`); відео через GStreamer, як зі справжньої камери (`per-camera`); сценарні тести — в CI (`eng-ci-configs`).
- **Якщо помилитися тут:** залишив ідеальну камеру без шуму й розмиття → детектор «працює» в симуляції, а в полі зривається на відблисках, тінях і розмитті руху — класах зривів з `per-cv`. Змішав версії ROS 2 і Gazebo в обхід рекомендованої пари (Jazzy + Harmonic) → проблеми зі збиранням мостів, топіків камери в ROS 2 немає; версія ROS 2 курсу — в `ros2-basics`.

## practice
> **Паспорт лабораторної**
> - **Мета:** запустити ArduPilot SITL з Gazebo Harmonic, побудувати свій світ зі стовпом, вивести камеру в ROS 2 і написати сценарні pytest-тести, які самі відповідають pass/fail
> - **Обладнання та ПЗ:** Gazebo Harmonic, `ardupilot_gazebo`, ArduPilot SITL (`-f gazebo-iris --model JSON`), MAVProxy, ROS 2 (`ros_gz_bridge`, `rqt_image_view`), pytest
> - **Вихідні дані:** немає; світ `iris_runway.sdf`, стовп з теорії, `gimbal.sdf`; каркас pytest-сценарію — в коді кроку 4
> - **Кроки:** 1–2 — SITL: Iris у Gazebo, свій світ зі стовпом і місія; 3 — SITL: камера в ROS 2; 4 — SITL без графіки: сценарні тести зліт–утримання–посадка й геозона
> - **Очікуваний результат:** RTF під час зависання; світ зі стовпом і перенесена точка; частота кадрів за `ros2 topic hz` і роздільність; час прогону кожного тесту
> - **Критерії зарахування:** Iris злітає на 10 м; маршрут проходить за 3 м від стовпа; обидва тести проходять без графіки (вище 9 м і тримає 10 ± 1 м; геозона 50 м — перехід у дію геозони); повністю — в «Самоперевірці» наприкінці
> - **Типові помилки:** апарат «висить» на землі — не виставлено `GZ_SIM_SYSTEM_PLUGIN_PATH` або SITL не з моделлю `JSON`; RTF помітно нижче 1 — рендеринг у вікні або камери на слабкій машині; топіка зображення в ROS 2 немає — неправильне ім'я або тип, звір з `gz topic -l`
> - **Безпека:** робота без заліза — ризиків немає

### Крок 1. Iris у Gazebo
Установити Gazebo Harmonic і зібрати `ardupilot_gazebo` за README (залежності, `cmake`, `make`), виставити `GZ_SIM_SYSTEM_PLUGIN_PATH` і `GZ_SIM_RESOURCE_PATH`. Запустити `iris_runway.sdf` і SITL з `-f gazebo-iris --model JSON`. Зліт у GUIDED на 10 м з MAVProxy. Записати RTF під час зависання.

### Крок 2. Свій світ зі стовпом
Скопіювати `iris_runway.sdf` у свій світ, додати стовп з теорії. Місія: зліт, точка за 20 м на схід на висоті 5 м, повернення. Що відбувається з апаратом без обходу перешкод? Перенести точку так, щоб маршрут проходив за 3 м від стовпа.

### Крок 3. Камера в ROS 2
Запустити світ із камерою (`gimbal.sdf` або модель із камерою), знайти топік зображення (`gz topic -l`), підняти міст у ROS 2 і перевірити `ros2 topic hz` і `rqt_image_view` (або `ros2 run image_tools showimage`). Записати частоту кадрів і роздільність.

### Крок 4. Сценарний тест
pytest-сценарій проти SITL (Gazebo без графіки: `gz sim -s -r світ.sdf`):
```python
import time
from pymavlink import mavutil

def test_takeoff_hold_land():
    m = mavutil.mavlink_connection("udpin:0.0.0.0:14550")
    m.wait_heartbeat(timeout=30)
    m.set_mode("GUIDED")
    deadline = time.time() + 60
    while not m.motors_armed():                    # pre-arm checks pass once EKF and GPS are ready
        assert time.time() < deadline, "не армиться за 60 с"
        m.arducopter_arm()
        m.recv_match(type="HEARTBEAT", blocking=True, timeout=2)
    m.mav.command_long_send(m.target_system, m.target_component,
                            mavutil.mavlink.MAV_CMD_NAV_TAKEOFF, 0, 0, 0, 0, 0, 0, 0, 10)
    alts, t0 = [], time.time()
    while time.time() - t0 < 30:
        p = m.recv_match(type="GLOBAL_POSITION_INT", blocking=True, timeout=2)
        if p:
            alts.append(p.relative_alt / 1000)
    assert max(alts) > 9.0, f"не набрав висоту: {max(alts):.1f} м"
    assert abs(alts[-1] - 10) < 1.0, f"не тримає висоту: {alts[-1]:.1f} м"
    m.set_mode("LAND")
```
**Як запустити.** Збережи блок як `test_scenario.py`: pytest запускає кожну функцію `test_*` у файлах, чия назва починається з `test_`. Постав `python3 -m pip install pytest pymavlink`. Якщо pip відповідає `externally-managed-environment` (Ubuntu 24.04, Raspberry Pi OS Bookworm), спочатку зроби віртуальне оточення, як у `tools-overview`: `python3 -m venv .venv`, потім `source .venv/bin/activate`, і постав знову. Тест не запускає симулятор, тому підніми його заздалегідь, у двох терміналах зі змінними оточення з кроку 1: `gz sim -s -r <твій світ>.sdf` (`-s` — лише сервер, без вікна, `-r` одразу запускає годинник), потім `sim_vehicle.py -v ArduCopter -f gazebo-iris --model JSON --console`. MAVProxy шле потік на UDP 14550, і саме цей порт слухає тест. У третьому терміналі запусти `python3 -m pytest -v test_scenario.py`. Успіх закінчується рядком `1 passed in … s`, і цей час і є часом прогону, який треба записати; у разі провалу pytest друкує повідомлення з `assert`, на якому тест зупинився, наприклад `did not climb`. Перед повторним запуском дочекайся, поки апарат сяде й дизармиться. Запускай `test_scenario.py` лише із SITL: ніколи не спрямовуй на його порт потік реального польотного контролера, бо він армить і злітає.

Додати другий тест: геозона (`FENCE_ENABLE = 1`, радіус 50 м) і політ у точку за нею — апарат має перейти в дію геозони. Записати час прогону кожного тесту.

Самоперевірка: лабораторну виконано, коли Iris злітає в Gazebo на 10 м з MAVProxy і RTF під час зависання записано, свій світ зі стовпом завантажується й точку перенесено так, що маршрут проходить за 3 м від стовпа, зображення з камери видно в ROS 2, а частоту кадрів за `ros2 topic hz` і роздільність записано, обидва сценарні тести проходять під pytest без графіки (зліт–утримання–посадка — вище 9 м і тримає 10 ± 1 м; геозона 50 м — апарат переходить у дію геозони) і час прогону кожного записано.

**Еталон для самоперевірки.** Правильний результат: тест відповідає pass/fail сам, без погляду на екран. Типові хибні:
1. апарат «висить» на землі, SITL не бачить Gazebo — не виставлено `GZ_SIM_SYSTEM_PLUGIN_PATH` або SITL запущено не з моделлю `JSON`
2. RTF помітно нижче 1 — камери й лідари на слабкій машині або рендеринг у вікні: запускай сервер без графіки
3. міст запущено, а топіка зображення в ROS 2 немає — неправильне ім'я або тип, звір з `gz topic -l`.

## diagnostics
- **Симптом:** SITL не бачить Gazebo, апарат «висить» на землі
  - Можлива причина: не виставлено `GZ_SIM_SYSTEM_PLUGIN_PATH`, плагін не зібрано або SITL запущено не з моделлю `JSON`.
  - Що зробити: перевірити змінні, збирання плагіна, аргументи `sim_vehicle.py`.
- **Симптом:** світ не знаходить моделі
  - Можлива причина: не виставлено `GZ_SIM_RESOURCE_PATH`.
  - Що зробити: додати шляхи `models` і `worlds`.
- **Симптом:** симуляція йде повільніше за реальний час
  - Можлива причина: камери й лідари на слабкій машині, дрібний крок фізики, рендеринг у вікні.
  - Що зробити: сервер без графіки, менше датчиків і нижча роздільність, `--headless-rendering` для камер.
- **Симптом:** ros_gz_bridge запущено, топіка в ROS 2 немає
  - Можлива причина: неправильне ім'я топіка або тип, розбіжність версій ROS 2 і Gazebo.
  - Що зробити: `gz topic -l` і `gz topic -i`, точне ім'я й тип, рекомендована пара версій.
- **Симптом:** алгоритм зору чудово працює в симуляції й погано в полі
  - Можлива причина: ідеальна картинка без шуму, розмиття й зміни освітлення.
  - Що зробити: шум датчика в SDF, різне освітлення й текстури, перевірка на записаних реальних даних.

## references
- ArduPilot — ardupilot_gazebo plugin (README) | https://github.com/ArduPilot/ardupilot_gazebo | primary | A
- ArduPilot — Using SITL with Gazebo | https://ardupilot.org/dev/docs/sitl-with-gazebo.html | primary | A
- PX4 — Gazebo simulation | https://docs.px4.io/v1.18/en/sim_gazebo_gz/ | primary | A
- Gazebo — documentation (Harmonic) | https://gazebosim.org/docs/harmonic/getstarted/ | primary | A
- ros_gz — ROS 2 ↔ Gazebo bridge | https://github.com/gazebosim/ros_gz | primary | A

## checklist
- Обираю версію Gazebo в парі з ROS 2 і не плутаю з Gazebo Classic
- Запускаю ArduPilot і PX4 SITL з Gazebo
- Описую світ і моделі на SDF і додаю перешкоди
- Передаю зображення камери в ROS 2 через ros_gz_bridge
- Пишу сценарні тести, що йдуть без графіки в CI
- Пояснюю різницю SITL і HITL

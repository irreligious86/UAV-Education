---
id: px4-intro
title: "Вступ до PX4"
level: L2
readingTime: 20 хв
firmware: PX4 1.18 (звірено з v1.18.0)
status: published
added: 2026-11-08
tags:
  - PX4
  - QGroundControl
related:
  - ap-intro
  - px4-architecture
next:
  - px4-architecture
source: i18n/en/content/px4/px4-intro.md
source_hash: 2ff6c123a0e6
---

## summary
PX4 — другий великий відкритий автопілот поряд з ArduPilot. Він виріс з академічного середовища і ближчий до дослідницьких задач: модульна архітектура, строгі інтерфейси, глибока інтеграція з ROS 2. Модуль пояснює, чим PX4 відрізняється від ArduPilot на практиці — наземна станція, режими польоту, параметри, симуляція, вимоги до заліза, — і коли його обирати.

## theory
### PX4 проти ArduPilot
Обидві прошивки — повноцінні автопілоти з навігацією, місіями та companion-інтерфейсами. Відмінності в характері:

- **Екосистема.** PX4 — Dronecode Foundation, стандарти (Pixhawk, MAVLink, MAVSDK), QGroundControl як «рідна» GCS. ArduPilot — спільнота, Mission Planner, величезна база підтримуваного заліза.
- **Архітектура.** PX4 — модулі, що спілкуються через шину uORB; кожен модуль можна зупинити й перезапустити на льоту. ArduPilot — монолітніший, але з Lua-скриптами всередині.
- **ROS 2.** У PX4 — нативно через uXRCE-DDS: топіки PX4 видно в ROS 2 напряму. В ArduPilot (4.5+) — теж нативний DDS-клієнт (AP_DDS), але з меншим набором топіків.
- **Тюнінг.** У PX4 добре опрацьовано autotune мультиротора й літака, параметри структуровано за контурами (`MC_*RATE_*`, `MC_*_P`, `MPC_*`).

Правило вибору: дослідження, комп'ютерний зір і ROS 2 — PX4; підтримка екзотичного заліза, Lua на борту, велика спільнота практиків — ArduPilot. Літають обидва.

### Наземна станція
QGroundControl: прошивка, вибір airframe, калібрування, параметри, місії, аналіз логів (`.ulg`). Працює і з ArduPilot, але для PX4 це основний інструмент.

### Режими польоту мультиротора
- **Manual/Stabilized** — стабілізація кутів, газ ручний.
- **Acro** — кутові швидкості.
- **Altitude** — утримання висоти.
- **Position** — утримання позиції за GPS; стік — швидкість.
- **Hold**, **Return**, **Land**, **Takeoff**, **Mission**, **Orbit**, **Follow Me** — автономні.
- **Offboard** — керування з companion-комп'ютера.

Як і всюди: режим обирають за тим, яким датчикам довіряєш. Position без надійного GPS не ввімкнеться. Вимоги режимів із пілотом у вихідному коді (`src/modules/commander/ModeUtil/mode_requirements.cpp`, v1.17.0 і v1.18.0) вкладені одна в одну: Acro — кутова швидкість, Stabilized — плюс орієнтація, Altitude — плюс висота, Position — плюс локальна позиція; усім чотирьом потрібен пульт. Зникла оцінка в польоті — PX4 спускається на сходинку: з Position в Altitude, без оцінки висоти — у Stabilized (з 1.17 ця поведінка не налаштовується, див. `COM_POSCTL_NAVL` у таблиці переходу).

{{diagram:px4-mode-ladder|Кожен наступний режим потребує ще однієї оцінки й тримає за пілота ще одну величину; у разі втрати оцінки PX4 спускається на сходинку нижче.}}

### Параметри й логи
Параметри — через QGC або консоль `param set/show`. Логи ULog (`.ulg`) містять усі топіки uORB, які ввімкнено в логування; аналіз — Flight Review (веб) або `pyulog`.

### Залізо
Стандарт — Pixhawk-сумісні польотні контролери (FMUv5/v6, H7). PX4 вимогливіший до ресурсів, ніж Betaflight, і F4-плати для нього — рідкість.

### Симуляція
`make px4_sitl gz_x500` піднімає SITL з Gazebo і моделлю квадрокоптера x500; QGC підключається сама. Для ROS 2 це той самий стенд, що й для реального апарата.

### Перше налаштування в QGroundControl: порядок, який не можна порушувати
1. **Прошивка** (Firmware → PX4 stable) і **airframe** (Airframe → тип рами: задає `CA_AIRFRAME`, `CA_ROTOR_COUNT`, геометрію і стартові параметри). Зміна airframe скидає параметри.
2. **Датчики**: компас (обертання за всіма осями), гіроскоп (нерухомо), акселерометр (6 положень), рівень горизонту; орієнтація плати `SENS_BOARD_ROT`, зовнішнього компаса — автодетект.
3. **Радіо**: калібрування стіків, `RC_MAP_*`; режими на тумблерах (Flight Modes), kill switch — обов'язковий на тестах.
4. **Мотори**: Actuators — призначення виходів, протокол (DShot/PWM — за групами таймерів в Actuators, `PWM_MAIN_TIMx`), тест кожного **без пропів**, напрямок за схемою airframe.
5. **Живлення**: `BAT1_N_CELLS`, калібрування дільника напруги і струму за мультиметром/ватметром, пороги `BAT_LOW_THR`/`BAT_CRIT_THR`.
6. **Safety**: дії в разі втрати RC (`COM_RC_LOSS_T` = 0.5 с типово, `NAV_RCL_ACT`), втрати каналу даних із GCS (`NAV_DLL_ACT`, типово 0 — вимкнено, вмикають самі), низької АКБ (`COM_LOW_BAT_ACT`), геозона (`GF_*`), висота повернення `RTL_RETURN_ALT`; kill switch `RC_MAP_KILL_SW` — мотори зупиняються одразу, у будь-якому режимі й у повітрі (повна матриця — `px4-safety-return`).
Перевірки перед армом повідомляються в QGC текстом («Preflight Fail: …»); `CBRK_*` circuit breakers вимикають їх лише на стенді.

### Екрани QGC: що де налаштовується
Правило: вхід — що треба налаштувати; рішення — екран за таблицею; перевірка — параметр зі стовпця «Що записує» в Parameters після перезавантаження. Назви екранів — QGC Stable 5.0 (PX4); у новіших збірках QGC сторінки Safety і Power розбито на окремі (порти, батарея, ESC, failsafe, Return і Land) — назви залежать від версії QGC, параметри ті самі.

| Екран | Що записує (PX4 1.18) | Де в курсі |
|---|---|---|
| Summary | нічого: червоні/зелені плашки готовності сторінок | — |
| Firmware | прошивка PX4 stable / beta / свій `.px4`, завантажувач | `px4-setup-scratch` |
| Airframe | `SYS_AUTOSTART` → типові значення airframe (геометрія `CA_*`, підсилення, `rc.mc_defaults`); Apply and Restart скидає параметри, крім калібрувань `CAL_*` (і, до 1.18, `RC*` та `COM_FLTMODE*`; `rcS` v1.18.0 їх більше не зберігає) | `px4-setup-scratch` |
| Sensors | калібрування компаса, гіроскопа, акселерометра, горизонту, датчика швидкості; орієнтації `SENS_BOARD_ROT`, `CAL_MAGn_ROT` | `px4-setup-scratch`, `px4-hardware-peripherals` |
| Radio | `RCn_MIN/TRIM/MAX/REV`, `RC_MAP_ROLL…THROTTLE`; Copy Trims; канали AUX `RC_MAP_AUX1…6`; канали підлаштування `RC_MAP_PARAM1…3` | `px4-setup-scratch`, `px4-rc-tuning` |
| Flight Modes | `RC_MAP_FLTMODE` + `COM_FLTMODE1…6`, `RC_MAP_ARM_SW`, `RC_MAP_KILL_SW`, `RC_MAP_RETURN_SW`, `RC_MAP_LOITER_SW`, `RC_MAP_OFFB_SW` | `px4-rc-tuning` |
| Power | `BAT1_N_CELLS`, `BAT1_V_CHARGED/EMPTY`, `BAT1_V_DIV`, `BAT1_A_PER_V` (кнопки Calculate), калібрування ESC, налаштування UAVCAN | `px4-setup-scratch` |
| Actuators | геометрія `CA_*`, функція кожного виходу `PWM_MAIN_FUNCn`, протокол групи `PWM_MAIN_TIMn`, Disarmed/Min/Max/Failsafe на вихід, реверс `PWM_MAIN_REV`, слайдери тесту, Set Spin Direction (DShot) | `px4-outputs-servos` |
| Safety | low battery, втрата RC і каналу даних, геозона, Return, Land, kill switch | `px4-safety-return` |
| PID Tuning | кнопка Start AutoTune (потрібен `MC_AT_EN` = 1; кнопка надсилає `MAV_CMD_DO_AUTOTUNE_ENABLE`), повзунки rate / attitude / velocity / position, графіки відгуку | `px4-control` |
| Camera | тригер камери `TRIG_*`, зворотний зв'язок `CAM_CAP_*` (сторінка є в посібнику QGC, але у вихідному коді Stable 5.0 для PX4 її немає — задавати в Parameters) | `px4-camera-gimbal` |
| Parameters | увесь список, Save/Load `.params`, Reset all to firmware's defaults / Reset to vehicle's configuration defaults, Set RC to Param, Reboot Vehicle | `px4-console-params`, `px4-rc-tuning` |
| Joystick | геймпад замість пульта через MAVLink (`COM_RC_IN_MODE`) | `px4-setup-scratch` |
| Analyze Tools | MAVLink Console (`nsh>`), Log Download (ULog), MAVLink Inspector | `px4-console-params` |
| Plan → Fence, Rally | полігони й кола геозони, rally-точки для Return | `px4-safety-return` |

### Параметри: як їх улаштовано
Імена — групами за модулем: `MC_*` (контролери мультиротора), `MPC_*` (позиція), `EKF2_*`, `IMU_*`, `COM_*` (commander/failsafe), `NAV_*`, `RTL_*`, `BAT*`, `CA_*` (control allocation), `SER_*`/`MAV_*`/`UXRCE_*` (порти). Повний довідник із діапазонами й типовими значеннями — «Parameter Reference» у документації (генерується з вихідного коду, як в ArduPilot). Експорт/імпорт — QGC → Parameters → Tools (файл `.params`), версіонується (модуль «CI»).

### Числа для орієнтира (типові значення, мультиротор)
Значення — для PX4 1.18 (звірено з v1.18.0; у 1.17 ті самі), попередні типові значення — у дужках. Внутрішній контур на `IMU_GYRO_RATEMAX` = 800 Гц: у самого параметра типове значення 400, але airframe мультиротора піднімає його до 800 (`rc.mc_defaults`); максимум — 2000 Гц. Фільтр гіроскопа `IMU_GYRO_CUTOFF` = 40 Гц, D-term `IMU_DGYRO_CUTOFF` = 20 Гц (до 1.17 — 30) — помітно нижче за Betaflight: PX4 розрахований на більші й повільніші апарати, для 5" їх піднімають (гіроскоп близько 120, D-term 50–80 — за посібником PX4 з фільтрів) разом із notch за ESC (`IMU_GYRO_DNF_EN`, потрібні оберти ESC: bidirectional DShot — у 1.18 значення −6/−7/−8 у `PWM_AUX_TIMn` групи моторів, у 1.16–1.17 — `DSHOT_BIDIR_EN`; у 1.15 була лише телеметрія ESC через UART `DSHOT_TEL_CFG`). Максимальний нахил `MPC_TILTMAX_AIR` = 45°, у ручних режимах `MPC_MAN_TILT_MAX` = 35°; максимальна швидкість `MPC_XY_VEL_MAX` = 12 м/с.

### Логи ULog і Flight Review
Лог вмикається під час арму (`SDLOG_MODE`), містить топіки uORB із заданою частотою (`SDLOG_PROFILE` — профілі: типовий, висока частота для тюнінгу, ...). З 1.18 ротацію ввімкнено типово: файл не більший за `SDLOG_MAX_SIZE` = 1024 МіБ, на старті запису старі логи видаляються, доки вільно менше ніж (100 − `SDLOG_ROTATE`) = 10 % карти; свій `etc/logging/logger_topics.txt` на SD додається до профілю, а не замінює його. Flight Review (веб) малює: відгук rate (setpoint vs actual), спектр вібрацій (acceleration power spectral density — за ним видно мотори й резонанси), оцінку EKF («Estimator Flags»; точність GPS — «GPS Uncertainty», «GPS Noise & Jamming»), навантаження CPU і RAM, входи RC і прапорці failsafe (втрату RC видно там як `manual_control_signal_lost`). Innovation test ratios (ті самі «ворота», що в модулі про Калмана) Flight Review не малює — їх беруть з `estimator_innovation_test_ratios` через `pyulog`. `pyulog` (`ulog2csv`) — для Python-аналізу (модуль «Python для даних»).

### Перехід 1.15 → 1.17: що перейменовано і що змінилося
До 27 листопада 2026 курс було звірено з PX4 v1.17.0; таблиця нижче — перехід на нього з 1.15 (v1.15.4) і 1.16 (v1.16.2), наступний крок — «Перехід 1.17 → 1.18» після неї. Таблицю отримано порівнянням визначень параметрів і airframe-типових значень трьох тегів. Порядок оновлення:
- **Бекап до прошивки.** QGC → Parameters → Tools → Save to file (`.params`), логи з SD, версія з `ver all`. Цей файл — довідка, а не те, що потім завантажують цілком.
- **Оновлення через QGC параметрів не стирає, але зберігаються лише значення, які відрізняються від типового.** Усе, що збігалося з типовим, — зокрема й виставлене тобою вручну в те саме число, — після прошивки мовчки отримує типове значення 1.17: `MC_ROLL_P`/`MC_PITCH_P` 4.0 замість 6.5, `IMU_DGYRO_CUTOFF` 20 замість 30. Апарат, який літав на типових значеннях, полетить інакше — тюн перевіряють заново.
- **Вилучені параметри не переносяться.** Автоматично перекладаються лише поодинокі імена (у `param_translation.cpp` 1.17 з актуального — `SDLOG_MODE` = −1 → `SDLOG_BACKEND` = 0 і `ASPD_FALLBACK_GW` → `ASPD_FALLBACK`). `MPC_HOLD_DZ` → `MAN_DEADZONE`, `BAT1_V_LOAD_DROP`, `COM_POSCTL_NAVL` та решта рядків таблиці — руками.
- **Чистий старт надійніший.** Скидання до типових значень (QGC: Parameters → Tools → Reset all to firmware's defaults; у консолі `param reset_all` — він стирає і `SYS_AUTOSTART`, різниця в `px4-console-params`), заново airframe, калібрування датчиків і радіо, потім перенесення своїх значень із файла за списком, звіряючись із таблицею.
- **Не переноситься взагалі:** `.params` із SITL на апарат; збірка ROS 2 зі старим `px4_msgs` (гілка має відповідати прошивці, частина топіків отримала суфікс `_v1`); на fmu-v6x — налаштування приймача через `RC_PORT_CONFIG` (у збірці 1.17 інший набір RC-драйверів).
- **Після оновлення:** тест моторів без пропів, перевірка failsafe на столі, коротке зависання з логом — як під час першого налаштування (px4-setup-scratch).

{{diagram:px4-upgrade-param-tree|Найнебезпечніша права гілка: параметр, який збігався зі старим типовим значенням, після прошивки мовчки отримує нове — MC_ROLL_P 4.0 замість 6.5.}}

| Було (1.15 / 1.16) | Стало (1.17) | Що змінилося | З версії |
|---|---|---|---|
| `BAT1_V_LOAD_DROP` (і `BAT2_`, `BAT3_`) | вилучено | поправки на навантаження «газ × падіння» більше немає; без датчика струму напруга елемента не виправляється | 1.16 |
| `BAT1_R_INTERNAL` = 0.005 Ом | `BAT1_R_INTERNAL` = −1 | −1 — опір оцінюється в польоті; значення ≥ 0 задає його вручну | 1.16 |
| `BAT_N_CELLS`, `BAT_V_EMPTY`, `BAT_V_CHARGED`, `BAT_V_LOAD_DROP` | `BAT1_N_CELLS`, `BAT1_V_EMPTY`, `BAT1_V_CHARGED` | старі імена без номера батареї вилучено | 1.16 |
| `COM_ARM_BAT_MIN` = 0 | `COM_ARM_BAT_MIN` = −1 | −1 — порогом заборони арму слугує `BAT_CRIT_THR` | 1.16 |
| `COM_ARM_WO_GPS`: 0 — потрібен GPS, 1 — не потрібен | 0 — заборона арму, 1 — лише попередження, 2 — перевірку вимкнено | типове значення 1 те саме, зміст значень інший: це реакція на провалену перевірку `EKF2_GPS_CHECK` | 1.16 |
| — | `COM_RAM_MAX` = 95 % | заборона арму, коли зайнято більше пам'яті, ніж поріг; −1 — перевірку вимкнено (так у SITL) | 1.16 |
| лише телеметрія ESC через UART (`DSHOT_TEL_CFG`) | `DSHOT_BIDIR_EN` (у 1.18 вилучено, див. нижче) | bidirectional DShot (eRPM для динамічного notch) з'явився в 1.16; лише на підтримуваних платах і виходах FMU | 1.16 |
| `DSHOT_MIN`, одиниця % | `DSHOT_MIN`, одиниця norm (0…1) | типове значення 0.055 те саме, змінився лише підпис одиниці | 1.17 |
| `PWM_MAIN_TIMn` / `PWM_AUX_TIMn` = −2 — DShot1200 (1.15) | значення немає: DShot лише −5 / −4 / −3 (150 / 300 / 600) | DShot1200 прибрано | 1.16 |
| — | `PWM_MAIN_CENTn`, `PWM_AUX_CENTn` (−1 або 800…2200 мкс; на виходах IO — з 1.18) | центр серви в мікросекундах: дві прямі `MIN`–`CENT`–`MAX` (`px4-outputs-servos`) | 1.17 |
| `CA_SV_CSn_TRIM` для будь-яких серв | для PWM-серв замінено на `CENTn`; за будь-якого `CENTn` ≠ −1 прошивка обнуляє всі ненульові `CA_SV_CSn_TRIM` | нейтраль переїхала з міксера на вихід | 1.17 |
| функції виходів до 440 (1.15) | + 450–453 IC Engine Ignition / Throttle / Choke / Starter, + 2070 RPM Input | нові функції | 1.16 |
| `PD_GRIPPER_EN` (0), `PD_GRIPPER_TO` = 3 с (1.15) | `PD_GRIPPER_EN` вилучено, `PD_GRIPPER_TO` = 1 с | окремого ввімкнення захвата більше немає: досить `PD_GRIPPER_TYPE` = 0 (Servo, типове значення) і виходу з функцією Gripper | 1.16 |
| `msp_osd`: елементи DJI legacy MSP | `msp_osd`: MSP DisplayPort, новий `OSD_RC_STICK` | драйвер переписано; сумісності з конкретними окулярами PX4 не документує | 1.16 |
| `EKF2_EV_CTRL` = 15 | `EKF2_EV_CTRL` = 0 | зовнішній зір типово вимкнено — біти вмикають самі | 1.16 |
| `EKF2_OF_CTRL` = 0 | `EKF2_OF_CTRL` = 1 | оптичний потік типово ввімкнено | 1.16 |
| `EKF2_AGP_CTRL` = 1 | `EKF2_AGP_CTRL` = 0; новий `EKF2_AGP_MODE` (у 1.18 — `EKF2_AGP0_*`, див. нижче) | вхід абсолютної позиції типово вимкнено (1.16); режим скидання — 1.17 | 1.16 / 1.17 |
| `EKF2_GPS_CHECK` = 245 (макс. 511) | `EKF2_GPS_CHECK` = 2047 | 1.16: 1023, додано біт 9 «Spoofing»; 1.17: біт 10 — тип fix (`EKF2_REQ_FIX`, типово 3D) | 1.16 / 1.17 |
| `EKF2_TERR_MASK` | вилучено | — | 1.16 |
| `COM_ARM_EKF_HGT/POS/VEL/YAW`, `COM_POS_FS_DELAY` | вилучено | пороги pre-arm за EKF і затримка failsafe позиції більше не налаштовуються | 1.16 |
| — | `COM_POS_LOW_ACT` (3 = Return) | дія за низької точності позиції в Mission/Hold; поріг `COM_POS_LOW_EPH` був і раніше, типово −1 (вимкнено) | 1.16 |
| — | `COM_DLL_EXCEPT` | режими, у яких втрата каналу даних ігнорується: біт 0 Mission, біт 1 Hold (у 1.18 — усі авторежими), біт 2 Offboard | 1.16 |
| `COM_RCL_EXCEPT`: біти 0–2 (Mission, Hold, Offboard) | + біт 3 External Mode, біт 4 Altitude Cruise | нові винятки втрати RC | 1.17 |
| `COM_POS_FS_EPH` = 50 м у літака і VTOL (`rc.fw_defaults`, `rc.vtol_defaults`) | 5 м (типове значення параметра) | airframe більше не перевизначає поріг: позиція втрачається при eph > 2.5 × 5 = 12.5 м замість 125 м | 1.17 |
| `COM_POSCTL_NAVL` (0 — Altitude, 1 — Land) | вилучено | у разі втрати позиції в Position завжди Altitude, без оцінки висоти — Stabilized | 1.17 |
| `COM_FLTT_LOW_ACT` = 3 (Return) | `COM_FLTT_LOW_ACT` = 0 (None) | повернення за залишком часу польоту типово вимкнено (у 1.18 параметр вилучено: повернення за часом знову входить у `COM_LOW_BAT_ACT` = 3) | 1.17 |
| `COM_RC_IN_MODE` 0…4 | `COM_RC_IN_MODE` 0…8 | додано пріоритети 5–8 (RC і два MAVLink-джерела); «Joystick» у підписах замінено на «MAVLink»; типове значення 3 те саме | 1.17 |
| `COM_OBL_RC_ACT`: 2 = Manual | 2 = Stabilized | підпис значення (1.16); у 1.17, якщо вибрано перехід у Position/Altitude/Stabilized, а ручного керування немає, виконується `NAV_RCL_ACT` | 1.16 / 1.17 |
| `COM_FLTMODEn`: до 13 | додано 16 — Altitude Cruise | новий режим польоту | 1.17 |
| `RC_MAP_ACRO_SW`, `RC_MAP_MAN_SW`, `RC_MAP_POSCTL_SW`, `RC_MAP_RATT_SW`, `RC_MAP_STAB_SW` | вилучено | режими — лише через `RC_MAP_FLTMODE` і `COM_FLTMODEn` | 1.16 |
| `MPC_HOLD_DZ` | `MAN_DEADZONE` (0.1) | мертва зона стіків, спільна для режимів | 1.17 |
| `MPC_XY_MAN_EXPO`, `MPC_Z_MAN_EXPO`, `MPC_YAW_EXPO` | вилучено | експонента стіків у Position більше не налаштовується (використовується попереднє типове значення) | 1.17 |
| `RCn_DZ` (`RC1_DZ`…`RC18_DZ`) | вилучено | мертвої зони на канал більше немає; для режимів — `MAN_DEADZONE` | 1.17 |
| `MC_ROLL_P`, `MC_PITCH_P` = 6.5 | = 4.0 | м'якший контур кута; після оновлення перевірити відгук | 1.17 |
| `IMU_DGYRO_CUTOFF` = 30 Гц | = 20 Гц | фільтр D-складової нижче | 1.17 |
| `MPC_YAWRAUTO_MAX` = 45 °/с, `MPC_YAWRAUTO_ACC` = 60 °/с² | 60 °/с, 20 °/с² | рискання в автоматичних режимах | 1.17 |
| `GPS_UBX_DYNMODEL` = 6 у мультиротора (`rc.mc_defaults`) | 7 (типове значення параметра) | airframe більше не перевизначає динамічну модель u-blox | 1.17 |
| модуль `fw_pos_control` | `fw_mode_manager` + `fw_lat_lon_control` | контролер положення літака розділено на два модулі; імена параметрів здебільшого ті самі (вилучені — нижче), у `top` і `work_queue status` інші імена (`px4-setup-vtol`) | 1.17 |
| `FW_SPOILERS_DESC` | вилучено | — | 1.16 |
| — | `FW_T_F_ALT_ERR`, `FW_T_THR_LOW_HGT`, `LNDFW_ROT_MAX` | нові параметри TECS і посадки літака | 1.16 |
| `FW_AT_SYSID_AMP`, `RWTO_HDG`, `RWTO_NPFG_PERIOD`, `NPFG_EN_MIN_GSP`, `NPFG_GSP_MAX_TK`, `NPFG_TRACK_KEEP`, `NPFG_WIND_REG` | вилучено | під час перенесення `.params` літака ці рядки пропускаються | 1.17 |
| `FW_AT_SYSID_F1` = 20 Гц, `FW_AT_SYSID_TYPE` = 0 (Step) | 10 Гц, 1 (Linear sine sweep) | автотюн літака типово збуджує систему інакше | 1.17 |
| — | `FW_AIRSPD_FLP_SC` (1.0, 0.5…1) | масштаб мінімальної швидкості з випущеними закрилками | 1.17 |
| підвіс: уставка швидкості з MAVLink або пульта тримається, доки не прийде нова | обнуляється через 2 с без оновлень | підвіс не крутиться нескінченно в разі обриву зв'язку (`px4-camera-gimbal`) | 1.16 |
| `GIMBAL_MANAGER_INFORMATION`: фіксовані межі ±90° за тангажем, ±180° за рисканням | з відомостей пристрою (`MNT_MODE_OUT` = 2) або з `MNT_RANGE_*` (AUX; у 1.18 — `MNT_MIN/MAX_PITCH`) | наземна станція бачить реальні межі підвісу | 1.16 |
| `MAV_PROTO_VER` = 0 | = 2 | MAVLink 2 з першого пакета (значення 0 більше немає: 1 — версія 1 з автопереходом на 2, 2 — версія 2) | 1.17 |
| `MAV_n_MODE` до 12 (1.15) | + 13 Low Bandwidth | новий набір потоків для вузького каналу | 1.16 |
| — | `GPS_CFG_WIPE` = 0 | 1 — стерти налаштування у flash u-blox під час завантаження | 1.17 |
| `ASPD_PRIMARY` 0…3 | 0…4 | 4 — оцінка швидкості за тягою; `ASPD_FALLBACK` = 2 — вона ж як запасна | 1.17 |
| fmu-v6x: `SENS_EN_AUAVX` немає у збірці | є | драйвер датчика швидкості AUAV додано в `default.px4board` | 1.17 |
| `UAVCAN_RNG_MIN` / `_MAX` = 0.3 / 200 (1.15) | 0 / 999 | типові значення меж далекоміра через CAN | 1.16 |
| — (1.15) | `UAVCAN_SUB_FUEL` = 0 | приймання рівня пального через CAN | 1.16 |
| — | `UAVCAN_ESC_IFACE` = 255 | маска інтерфейсів CAN для команд ESC | 1.17 |
| fmu-v6x: порту 300 у списку немає | 300 «Radio Controller» = `/dev/ttyS5` | це лінія PX4IO; на платі з IO-процесором не призначати (`px4-hardware-peripherals`) | 1.17 |
| `MIS_PD_TO` | `MIS_COMMAND_TOUT` | перейменовано | 1.16 |
| `MIS_DIST_1WP` = 900 м | = 10000 м | допустима відстань до першої точки місії | 1.16 |
| `RTL_TYPE` 0…3 | `RTL_TYPE` 0…4 | 4 — посадка місії або дім за місією у зворотному порядку, що ближче за кількістю точок; rally-точки не враховуються | 1.16 |
| Return мультиротора і VTOL у зависанні: завжди зупинка і зниження до `RTL_DESCEND_ALT` | при `RTL_LAND_DELAY` = 0 посадка починається прямо з висоти повернення | зупинка на `RTL_DESCEND_ALT` з очікуванням — лише за ненульової затримки | 1.16 |
| `COM_OBS_AVOID`, повідомлення `TRAJECTORY_REPRESENTATION_*` | вилучено | інтерфейс зовнішнього планувальника обходу прибрано; Collision Prevention (`CP_*`) залишився | 1.16 |
| файл параметрів вибирає `rcS`: `/fs/mtd_params`, якщо є, інакше SD | шлях задає збірка плати (`CONFIG_BOARD_PARAM_FILE`, типово `/fs/mtd_params`) | на частині плат параметри на SD або у flash (`px4-console-params`) | 1.16 |
| — | `SYS_PARAM_VER` | розбіжність із `PARAM_DEFAULTS_VER` airframe під час завантаження ставить `SYS_AUTOCONFIG` = 1: параметри скидаються до типових значень (крім `SYS_AUTOSTART` і калібрувань `CAL_*`; у v1.18.0 `RC*` теж скидаються, див. рядок Airframe), плата перезавантажується | 1.16 |
| `SDLOG_MODE` = −1 (вимкнено) | `SDLOG_BACKEND` = 0 | новий параметр: біт 0 — SD, біт 1 — MAVLink, типово 3 | 1.17 |
| `msg/VehicleCommand.msg` | `msg/versioned/VehicleCommand.msg` | версіоновані повідомлення перенесено в `msg/versioned/` | 1.16 |
| `/fmu/out/vehicle_status` | `/fmu/out/vehicle_status_v1` | суфікс `_vN` у топіків із версією повідомлення > 0 | 1.16 |
| `/fmu/out/vehicle_local_position`, `battery_status`, `home_position`, `airspeed_validated`; `/fmu/in/vehicle_attitude_setpoint` | ті самі імена з `_v1` | версію повідомлень піднято | 1.17 |
| — | `UXRCE_DDS_RX_TO`, `UXRCE_DDS_TX_TO` (1.16), `UXRCE_DDS_NS_IDX` (1.17) | таймаути й індексний простір імен клієнта; `UXRCE_DDS_CFG` без змін | 1.16 / 1.17 |
| fmu-v6x, default-збірка: `rc_input` (`RC_PORT_CONFIG`) | `crsf_rc`, `sbus_rc`, `dsm_rc`, `ghst_rc` (`RC_CRSF_PRT_CFG`, `RC_SBUS_PRT_CFG`, `RC_DSM_PRT_CFG`, `RC_GHST_PRT_CFG`) | CRSF/ELRS працює без власної збірки, `rc_input` у збірці немає (так само fmu-v5x, fmu-v6xrt) | 1.17 |
| SITL: `COM_LOW_BAT_ACT` = 2 | SITL: `COM_LOW_BAT_ACT` = 3 | типове значення симулятора (`init.d-posix/rcS`); на польотному контролері, як і раніше, 0 | 1.16 |
| SITL `gz_x500`: `NAV_DLL_ACT` = 0 | = 2 (Return) | лише airframe 4001 симулятора; на польотному контролері 0 | 1.16 |

Не змінилося і перевірено ще раз за v1.17.0: `IMU_GYRO_RATEMAX` 400 (у мультиротора 800), `RTL_RETURN_ALT` 60 м (у мультиротора 30 м, `RTL_DESCEND_ALT` 10 м), `NAV_DLL_ACT` 0, `NAV_RCL_ACT` 2, `COM_RC_LOSS_T` 0.5 с, `COM_FAIL_ACT_T` 5 с, `COM_OF_LOSS_T` 1 с, `MC_AT_EN` 0 (SITL — 1), пороги `BAT_*_THR`, `MAV_1_CONFIG` = Disabled, цілі `make px4_sitl gz_x500` і `make px4_sitl sihsim_quadx`.

### Перехід 1.17 → 1.18
PX4 v1.18.0 (тег від 23 листопада 2026, коміт 935addf) — ціль курсу з 27 листопада 2026. За порівнянням визначень параметрів тегів v1.17.0 і v1.18.0: 65 параметрів вилучено, 237 додано, у 9 змінилося типове значення (у двох — лише для одного типу апарата). Ті самі списки лежать у тезі в `Tools/migrate_param_file.py` (`CONVERSIONS`, `REMOVED`, `DEFAULT_CHANGES`). Значення нових і відсутність вилучених параметрів перевірено командою `param show` у SITL v1.18.0 (SIH, `sihsim_quadx`). Порядок оновлення:
1. **Бекап до прошивки** — як для 1.17: `.params`, логи, `ver all`.
2. **Прошивати поверх.** Під час першого завантаження 1.18 перекладає збережені на борту значення (`param_translation.cpp`): `EKF2_GPS_POS_X/Y/Z`, `EKF2_GPS_DELAY`, `MNT_RANGE_PITCH`, `MOT_POLE_COUNT`, `SENS_IMU_TEMP*`, `SENS_TEMP_ID`, `MPC_LAND_RC_HELP`, `EKF2_AGP_*`, `RCn_REV` (із дробового в ціле) і лише значення «вимкнено» у `COM_RC_OVERRIDE`. Решта вилучених параметрів не переноситься зовсім.
3. **Файл `.params` від 1.17 так не перекладається.** QGC ставить параметри за іменем, і старі імена мовчки пропускаються, а нові залишаються на типовому значенні. Перед завантаженням прожени файл через `Tools/migrate_param_file.py старий.params новий.params` із тега v1.18.0: він робить ті самі переклади, пише `RCn_REV` цілими, викидає вилучені параметри й перелічує значення, що залишилися на старому типовому. QGC може завантажити збережене `-1.000000` у цілий `RCn_REV` як 0 (так попереджає `migrate_param_file.py`; версій QGC, де це виправлено, у тезі не названо) — перевір напрямок кожного каналу.
4. **Типові значення.** Апарат, який стояв на типовому значенні, отримує нове: `FD_ACT_EN` і `SENS_MAG_AUTOCAL` стають 0, `NAV_ACC_RAD` у мультиротора — 10 м замість 2.
5. **Після оновлення:** перехоплення стіками на зависанні (новий поріг), failsafe на столі (біти винятків, `COM_LOW_BAT_ACT`), підвіс на столі (`px4-camera-gimbal`), оберти ESC в `esc_status`, якщо був bidirectional DShot.

| Було (1.17) | Стало (1.18) | Що робити | Де в коді (v1.18.0) |
|---|---|---|---|
| `COM_RC_OVERRIDE` (1: біт 0 — авторежими, біт 1 — Offboard), `COM_RC_STICK_OV` (30 → поріг 0.3 /с) | `MAN_OVERRIDE_SPD` = 1 /с (−1…10, від'ємне — вимк.): перехоплення за швидкістю стіка в усіх авторежимах і в Offboard, мультиротор і VTOL у зависанні | переноситься лише «вимкнено» (0 → −1); перевір перехоплення різким рухом стіка (`px4-safety-return`) | `manual_control_params.yaml:43`, `ManualControl.cpp:142`, `param_translation.cpp:247` |
| `COM_DISARM_MAN` = 1 | вилучено: дизарм із пульта в повітрі в Stabilized і Acro дозволено завжди | якщо стояв 0 — арм на тумблер із фіксацією (`px4-rc-tuning`) | `Commander.cpp:766` |
| `COM_KILL_DISARM` = 5 с, `COM_RC_ARM_HYST` = 1000 мс, `COM_LKDOWN_TKO` = 3 с, `COM_OBC_LOSS_T` = 5 с | вилучено, попередні типові значення зашито | нічого; інші часи більше не задаються | `Commander.cpp:849`, `ManualControl.cpp:355`, `failsafe.cpp:681`, `Commander.cpp:3049` |
| `COM_ARM_SDCARD`, `COM_IMB_PROP_ACT`, `COM_MOT_TEST_EN`, `COM_TAKEOFF_ACT`, `COM_HLDL_REG_T`, `COM_FLT_PROFILE` | вилучено: SD і дисбаланс гвинта — завжди попередження, тест моторів завжди дозволено, після Takeoff завжди Hold | потрібен зліт одразу в місію — заарми в Mission | `migrate_param_file.py:134–142`, `failsafe.cpp:694`, `Commander.cpp:1786`, `Commander.cpp:2219` |
| `COM_FLTT_LOW_ACT` = 0 (повернення за залишком часу вимкнено) | вилучено; повернення за залишком часу входить у `COM_LOW_BAT_ACT` = 3, нове значення 5 — те саме без нього | не переноситься: при 3 і заданій `BAT1_CAPACITY` (або «розумній» АКБ) Return може початися раніше за critical; не потрібно — 5 | `commander_params.yaml:156`, `failsafe.cpp:666` |
| `COM_RCL_EXCEPT`, `COM_DLL_EXCEPT`: біт 1 — Hold (і Takeoff) | біт 1 — усі авторежими (Hold, Takeoff, VTOL Takeoff, Land, Return, Descend, Follow Target, Precision Land, Orbit, Guided Course літака) | збережене значення не змінюється: стояв біт 1 — тепер і Return з Land ігнорують втрату зв'язку | `commander_params.yaml:437`, `:454` |
| `COM_PARACHUTE` 0 / 1 (1 — заборона арму) | 0–4: 1 — лише попередження, 2 — заборона арму, 3 Return, 4 Land | потрібна заборона арму — 2 і вище | `commander_params.yaml:484` |
| `COM_ARM_ODID` 0–2 | 0–5: 3 Return, 4 Land, 5 Terminate у разі втрати Remote ID в польоті | — | `commander_params.yaml:569` |
| `NAV_RCL_ACT` 1, 2, 3, 5, 6 | + 7 — Hold без failsafe | для зовнішніх режимів і Offboard без пульта | `commander_params.yaml:416` |
| `FD_ESCS_EN` = 1; `FD_ACT_EN` = 1 | `FD_ESCS_EN` вилучено, `FD_ACT_EN` = **0**; ESC offline і несправності — при `COM_ARM_CHK_ESCS` = 1 | хочеш перевірку струму моторів і дизарм при незаармлених ESC — `FD_ACT_EN` = 1 | `esc_check_params.yaml:5`, `escCheck.cpp:84` |
| `FD_ACT_MOT_C2T` (2 А/%), `FD_ACT_MOT_THR`, `FD_ACT_MOT_TOUT` | `MOTFAIL_C2T` 35 А, `MOTFAIL_OFF` 10 А, `MOTFAIL_TIME` 1 с: спрацьовує і недострум, і перевантаження | не переносяться — задати заново | `esc_check_params.yaml:15–40`, `escCheck.cpp:311` |
| `DSHOT_BIDIR_EN` (лише таймер 0 на STM32) | `PWM_MAIN/AUX_TIMn` = −6 / −7 / −8 — BDShot600/300/150 на групу; `DSHOT_BIDIR_EDT` | не переноситься: вибрати BDShot у кожної групи моторів (`px4-outputs-servos`) | `pwm_out/module.yaml:24`, `dshot.c:303` |
| `MOT_POLE_COUNT` = 14 | `DSHOT_MOT_POL1…12` = 14 | переноситься в усі 12 | `dshot/module.yaml:77`, `param_translation.cpp:212` |
| `MNT_RANGE_PITCH` = 90, `MNT_OFF_ROLL/PITCH/YAW` | `MNT_MIN_PITCH` = −45, `MNT_MAX_PITCH` = 45 (несиметрично можна); зміщень немає — трим виходу; новий параметр `MNT_TAU` (0.3 с), нові значення `MNT_DO_STAB` = 3 і `MNT_MODE_IN` = 5 (`MNT_FIXED_PITCH`; типові значення самих параметрів попередні, 0 і −1) | діапазон переноситься як ±range/2, зміщення — ні; ручка в режимі швидкості — `MNT_TAU` = 0; при `MNT_DO_STAB` = 0 кутові уставки у світовій системі не проходять (SITL) — `px4-camera-gimbal` | `gimbal_params.yaml:101–171`, `output.cpp`, `param_translation.cpp:167` |
| `EKF2_GPS_POS_X/Y/Z`, `EKF2_GPS_DELAY` = 110 мс | `SENS_GPS0_OFFX/Y/Z`, `SENS_GPS0_DELAY` / `SENS_GPS1_DELAY` = 110, прив'язка до приймача — `SENS_GPS0_ID` / `SENS_GPS1_ID` | переносяться; із двома GNSS перевір кожен приймач (`est-gnss`) | `vehicle_gps_position/module.yaml:58–110`, `param_translation.cpp:181, 202` |
| `EKF2_AGP_CTRL/MODE/DELAY/NOISE/GATE` (шум 0.9 м) | `EKF2_AGP0…3_*` + `EKF2_AGP0_ID`; шум 1.0 м; вмикає лише біт 0 `CTRL` | переносяться в набір 0, при `CTRL` ≠ 0 — `EKF2_AGP0_ID` = 1; джерело з іншим id — задати його (`nav-vtrn`) | `params_aux_global_position.yaml:7–68`, `param_translation.cpp:318` |
| `SENS_IMU_TEMP*`, `SENS_TEMP_ID` | `HEATER1_TEMP*`, `HEATER1_SENS_ID` (0 — автовибір; збережений 0 стає −1, вимк.) | переносяться | `param_translation.cpp:273` |
| `MC_AT_START`, `FW_AT_START` | вилучено: автотюн — командою `MAV_CMD_DO_AUTOTUNE_ENABLE` (QGC) | — | `mc_autotune_attitude_control.cpp:112` |
| `LNDMC_TRIG_TIME` = 1 с | вилучено: 1 с, 3 с із далекоміром без даних | — | `MulticopterLandDetector.cpp:127` |
| `GF_PREDICT`, `MPC_USE_HTE` = 1 | вилучено; оцінювач тяги зависання працює завжди | — | `migrate_param_file.py:155, 160` |
| `MPC_LAND_RC_HELP` | біт 1 `MPC_AUTO_NUDGING`; біт 0 — рискання стіком в усіх авторежимах. Для будь-якого біта, включно з підрулюванням на посадці, потрібен `MAN_OVERRIDE_SPD` = −1 (`multicopter_nudging_params.yaml:20`) | переноситься, але `MAN_OVERRIDE_SPD` залишається 1: різке підрулювання в Land буде перехопленням у Position — постав −1 | `multicopter_nudging_params.yaml:5`, `param_translation.cpp:302` |
| `NAV_ACC_RAD` у мультиротора 2 м (`rc.mc_defaults`) | 10 м (типове значення параметра; у човнів і airframe 4016, 4020, 24001 — 2) | на старому типовому значенні радіус зросте: точки місії приймаються раніше, висота Return біля дому — 2·d (`px4-safety-return`) | `navigator_params.yaml:20`, `rc.mc_defaults` |
| `SENS_MAG_AUTOCAL` = 1 | 0: некалібрований компас сам початкове калібрування не зберігає | калібрувати компас у QGC | `sensor_params_mag.yaml:77` |
| `VT_PITCH_MIN`, `VT_LND_PITCH_MIN` = −5° | 0° | — | `vtol_att_control_params.yaml:267, 280` |
| `EKF2_REQ_PDOP` у літака 2.5 | 4.0 (`rc.fw_defaults`); у решти 2.5 | — | `rc.fw_defaults:31` |
| `FW_T_HRATE_FF` 0.3; `MPC_LAND_RADIUS` 1000 | 0.5; −1 | — | `fw_lat_long_params.yaml:146`, `multicopter_nudging_params.yaml:26` |
| `RCn_REV` — дробовий | цілий (−1 / 1) | у разі завантаження `.params` старим QGC перевірити реверс | `rc_update/params.yaml:32`, `param_translation.cpp:236` |
| функції Servo 1…8 (201…208) | Servo 1…15 (201…215) | — | `output_functions.yaml:14` |
| — | `COM_FLTMODE_BOOT` = 4 (Hold) — режим до першої команди; `SYS_HAS_NUM_GNSS` + `COM_GNSSLOSS_ACT`; `FD_ALT_LOSS`; `ESC_TEMP_WARN_TH` 90 °C; `COM_CC_TEMP_WARN` 80 °C; `MC_REF_FF` 0; `MPC_Z_ERR_MAX` 1 м; `EKF2_POS_LOCK`; `EKF2_SENS_EN`; `RTL_TYPE` = 5 | нові можливості, типово попередня поведінка, крім попереджень про температуру і `MPC_Z_ERR_MAX` = 1 м: розтягнення вертикальної траєкторії в авторежимах увімкнено (0 — як у 1.17; `multicopter_autonomous_params.yaml:134`, `FlightTaskAuto.cpp:782`) | `commander_params.yaml:132, 309, 612`, `system_params.yaml:139`, `failure_detector_params.yaml:94` |
| логи: без обмеження розміру файла, старі каталоги видалялися лише коли вільного місця менше ніж 300 МіБ (`logger/util.cpp:192`, v1.17.0); `logger_topics.txt` замінює профіль | `SDLOG_MAX_SIZE` = 1024 МіБ, `SDLOG_ROTATE` = 90 % (вільно ≥ 10 % карти); `logger_topics.txt` додається до профілю | у своєму `logger_topics.txt` залишити лише зайві топіки | `logger/module.yaml:105, 120` |
| MAVLink-підпису в 1.17.0 немає | підпис за стандартом MAVLink: ключ на SD-карті, `SETUP_SIGNING` будь-яким каналом, але не в армі | — (`mav-protocol`) | `mavlink_sign_control.h:46`, `mavlink_main.cpp:1224` |
| `MAV_CMD_REQUEST_AUTOPILOT_CAPABILITIES`, `GET_HOME_POSITION` та ін. | вилучено — лише `MAV_CMD_REQUEST_MESSAGE`; команди з таблиці перевірки з ненульовим невикористовуваним параметром (1–7) відхиляються `DENIED`, а місія з таким пунктом не завантажується (`MAV_MISSION_INVALID_PARAMn`, `mavlink_mission.cpp`) | скрипти companion: невикористовувані параметри — 0 або NaN | `mavlink_command_params.hpp`, `mavlink_receiver.cpp:685` |
| топіки uXRCE-DDS `_v1` | `vehicle_status_v4`, `vehicle_command_ack_v1` та ін. | `px4_msgs` гілки v1.18.0 (`px4-ros2`) | `msg/versioned/` |

Не змінилося і перевірено ще раз за v1.18.0: ті самі типові значення, що у списку вище для 1.17 (`IMU_GYRO_RATEMAX`, фільтри гіроскопа, `MC_ROLL_P` 4.0, `RTL_RETURN_ALT`/`RTL_DESCEND_ALT`, `NAV_DLL_ACT`, `NAV_RCL_ACT`, `COM_RC_LOSS_T`, `COM_FAIL_ACT_T`, `COM_OF_LOSS_T`, `MC_AT_EN`, `GPS_UBX_DYNMODEL`, `MIS_TAKEOFF_ALT` 2.5 м), склад груп таймерів fmu-v6x (`timer_config.cpp`), арифметика `rc_update`, слоти `COM_FLTMODEn`, вибір найважчої дії failsafe (`framework.cpp`; уточнено: Warn більше не викликає відкладений Hold, вимкнені умови пропускаються, сповіщення надходить і про нову умову, яку поглинула дія, що вже триває), формула конуса Return, драйвери тригера і зворотного зв'язку камери. Вимоги режимів (`mode_requirements.cpp`) ті самі, додано лише Guided Course літака.

{{diagram:px4-qgc-order|Порядок першого налаштування PX4 у QGroundControl.}}

### Місце в системі

- **Отримує:** Pixhawk-сумісний польотний контролер із H7 (`f-fc-sensors`); результати калібрувань датчиків (`est-sensors`); звички ArduPilot для порівняння (`ap-intro`).
- **Віддає:** порядок екранів QGC — покроковому налаштуванню (`px4-setup-scratch`); таблиці переходу 1.15 → 1.17 і 1.17 → 1.18 — тюнінгу, failsafe і мосту ROS 2 (`px4-control`, `px4-safety-return`, `px4-ros2`); лог ULog — Flight Review і `data-python`.
- **Якщо помилитися тут:** оновив прошивку, не звіривши таблицю → значення, що збігалися зі старим типовим, мовчки отримали нове → апарат летить інакше, тюн перевіряти заново (`px4-control`). Залишив старий `px4_msgs` → топіки із суфіксом `_v1` не знаходяться → offboard-вузол не бачить статусу (`ros2-px4`).

## practice
> **Паспорт лабораторної**
> - **Мета:** зібрати й запустити PX4 SITL з QGC, порівняти режими Position, Altitude і Stabilized, виконати місію і знайти у Flight Review уставки проти факту
> - **Обладнання та ПЗ:** лише SITL: PX4-Autopilot (`make px4_sitl gz_x500`), Gazebo, QGC з віртуальним джойстиком, Flight Review
> - **Вихідні дані:** немає; репозиторій PX4-Autopilot, оточення з `ubuntu.sh`
> - **Кроки:** 1–3 — SITL (збірка і `commander takeoff`, режими, `param show MPC_THR_HOVER`, місія і лог у Flight Review)
> - **Очікуваний результат:** рядок на режим: що тримає автопілот і що пілот; `.ulg` із `build/px4_sitl_default/rootfs/log/<дата>/`; два скриншоти Flight Review (кут і позиція) з фразою висновку
> - **Критерії зарахування:** `commander takeoff` підняв апарат на `MIS_TAKEOFF_ALT` (2.5 м); місію з трьох точок виконано до посадки; розбіжність за кутом у SITL не більша за кілька градусів; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** QGC не підключилася — інша машина, порт 14550 зайнятий або залишився старий екземпляр PX4; кут розходиться більше ніж на кілька градусів — річ у налаштуванні, вітру в SITL немає; `make` падає — не виконано `ubuntu.sh`
> - **Безпека:** робота без заліза — ризиків немає

### Крок 1. SITL і QGC
```
git clone --branch v1.18.0 --recursive https://github.com/PX4/PX4-Autopilot.git
cd PX4-Autopilot
bash ./Tools/setup/ubuntu.sh
make px4_sitl gz_x500
```
**Куди це вводити.** У термінал Ubuntu 24.04 або 22.04 — ці релізи підтримує документація PX4 v1.18; вводь рядки по одному. `git clone` завантажує вихідний код PX4 релізу v1.18.0 з усіма підмодулями в нову теку `PX4-Autopilot` усередині поточної, а `cd` заходить у неї. `ubuntu.sh` ставить компілятори й симулятор Gazebo; він спитає твій пароль `sudo`, а документація PX4 велить перезавантажити комп'ютер, коли він закінчить. Після перезавантаження відкрий термінал, знову зайди через `cd` у `PX4-Autopilot` і виконай `make px4_sitl gz_x500`: команда збирає прошивку для симулятора й запускає її з квадрокоптером x500 у Gazebo. Коли в тому самому терміналі з'явилося запрошення `pxh>`, PX4 працює: це запрошення і є консоль PX4, і команди нижче вводяться там, без `pxh>`. Запусти QGroundControl до `commander takeoff`: типово PX4 не дозволяє зліт без підключеної наземної станції. Щоб зупинити симуляцію, введи в консолі `shutdown` або натисни Ctrl+C.

У консолі PX4 (`pxh>`): `commander takeoff`, `commander land`. QGC підключиться через UDP сама.

### Крок 2. Режими
У QGC перемкни Position → Altitude → Stabilized на симуляторі, спостерігай, як змінюється реакція на стік (у QGC є віртуальний джойстик).

### Крок 3. Параметри й лог
`param show MPC_THR_HOVER` у консолі; після польоту вивантаж `.ulg` через QGC (Analyze → Log Download) і відкрий у Flight Review.

### Що має вийти і що записати
- **Крок 1.** Перша збірка і перший запуск Gazebo тривають довго: збірка — хвилини, моделі світу завантажуються під час першого старту. Далі запуск займає секунди. `commander takeoff` піднімає x500 на висоту зльоту `MIS_TAKEOFF_ALT` (типово 2.5 м) і тримає її. QGC підключається сама через UDP. Якщо зв'язку немає, перевір, що QGC запущено на тій самій машині і порт 14550 не зайнятий іншим клієнтом.
- **Крок 2.** У Position відпущені стіки тримають точку. В Altitude тримається лише висота, і апарат зносить. У Stabilized стік задає кут, а висоту тримаєш ти. Запиши одним рядком на режим, що тримає автопілот і що пілот, — це головний висновок модуля.
- **Крок 3.** Місія в QGC (Plan): зліт, три точки на 20 м, Return. `.ulg` у SITL лежить у `build/px4_sitl_default/rootfs/log/<дата>/`. У Flight Review знайди графіки кута за креном і тангажем (оцінка проти уставки) і позиції проти уставки. Розбіжність більша за кілька градусів у SITL означає, що щось не так із налаштуванням, а не з вітром: вітру в SITL немає, доки ти його не ввімкнеш.

### Лабораторна
Зліт, коротка місія з QGC і посадка в SITL; лог завантажено у Flight Review, знайдено графіки attitude і position setpoint проти фактичних.

Самоперевірка: лабораторну виконано, коли SITL `gz_x500` запущено і QGC підключилася сама, `commander takeoff` підняв апарат на `MIS_TAKEOFF_ALT` (типово 2.5 м), місію з трьох точок виконано до посадки, по рядку на режим записано, що тримає автопілот і що пілот, а поряд із `.ulg` у твоїх нотатках лежать два скриншоти з Flight Review (кут і позиція: уставка проти факту) з однією фразою висновку до кожного — розбіжність за кутом у SITL не більша за кілька градусів.

**Еталон для самоперевірки.** Position: при відпущених стіках автопілот тримає точку. Altitude: тримає лише висоту, апарат зносить. Stabilized: стік задає кут, висоту тримаєш ти. Типові неправильні: (1) кут розходиться з уставкою більше ніж на кілька градусів — вітру в SITL немає, доки ти його не ввімкнув, отже, річ у налаштуванні; (2) QGC не підключилася — її запущено на іншій машині, порт 14550 зайнятий іншим клієнтом або залишився старий екземпляр PX4.

## diagnostics
- **Симптом:** QGC не підключається до SITL
  - Можлива причина: інший екземпляр PX4 або зайнятий UDP-порт.
  - Що зробити: закрити старі процеси, перезапустити SITL.
- **Симптом:** Position не вмикається
  - Можлива причина: немає GPS-фікса (у SITL — чекати ініціалізації).
  - Що зробити: дочекатися «Ready To Fly» у QGC.
- **Симптом:** прошивка не ставиться на F4-плату
  - Можлива причина: PX4 не підтримує це залізо.
  - Що зробити: Pixhawk-сумісний FMUv5/v6 або ArduPilot.
- **Симптом:** `make` падає на залежностях
  - Можлива причина: не виконано `ubuntu.sh`.
  - Що зробити: запустити скрипт налаштування оточення, перелогінитися.
- **Симптом:** «Preflight Fail: Compass Sensor 0 missing» / «Preflight Fail: Accel 0 inconsistent - check cal»
  - Можлива причина: не виконано калібрування або датчик не знайдено (орієнтація, шлейф).
  - Що зробити: калібрувати по порядку, перевірити `SENS_BOARD_ROT`, лог `dmesg` у консолі.
- **Симптом:** Position mode не вмикається
  - Можлива причина: EKF не довіряє GPS (`EKF2_GPS_CHECK`), немає fix, компас бреше.
  - Що зробити: QGC → MAVLink Console `ekf2 status`, кількість супутників, калібрування компаса в полі.
- **Симптом:** у Flight Review високий рівень вібрацій
  - Можлива причина: механіка, жорстке кріплення FC.
  - Що зробити: модуль «Рама і вібрації», демпфери, балансування.

## references
- PX4 User Guide — Flight Modes (Multicopter) | https://docs.px4.io/v1.18/en/flight_modes_mc/index.html | primary | A
- PX4 User Guide — Simulation | https://docs.px4.io/v1.18/en/simulation/ | primary | A
- PX4-Autopilot — source code (GitHub) | https://github.com/PX4/PX4-Autopilot | primary | A
- PX4-Autopilot v1.18.0: docs/en/releases/1.18.md (release notes, Upgrade Guide) | https://github.com/PX4/PX4-Autopilot/blob/v1.18.0/docs/en/releases/1.18.md | primary | A
- PX4-Autopilot v1.18.0: Tools/migrate_param_file.py (переклад .params 1.17 → 1.18) | https://github.com/PX4/PX4-Autopilot/blob/v1.18.0/Tools/migrate_param_file.py | primary | A
- PX4-Autopilot v1.18.0: src/lib/parameters/param_translation.cpp | https://github.com/PX4/PX4-Autopilot/blob/v1.18.0/src/lib/parameters/param_translation.cpp | primary | A
- QGroundControl — User Guide | https://docs.qgroundcontrol.com/Stable_V5.0/en/ | primary | A

## checklist
- Можу пояснити, коли PX4, а коли ArduPilot
- SITL з Gazebo запущено, QGC підключено
- Режими Stabilized/Altitude/Position спробувано
- Лог .ulg відкрито у Flight Review

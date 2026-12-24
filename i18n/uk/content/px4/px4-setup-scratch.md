---
id: px4-setup-scratch
title: "PX4 з нуля: Vehicle Setup у QGroundControl"
level: L2
readingTime: 55 хв
firmware: PX4 1.18 (звірено з v1.18.0 за вихідним кодом; вивід SITL знято на v1.15.4, SIH)
status: published
added: 2026-11-10
tags:
  - PX4
  - QGroundControl
  - налаштування з нуля
  - failsafe
  - калібрування живлення
related:
  - px4-intro
  - px4-architecture
  - px4-control
  - f-motors-esc
  - link-elrs
  - link-protocols
next:
  - px4-control
source: i18n/en/content/px4/px4-setup-scratch.md
source_hash: 2d4c3e34f30f
---

## summary
Один мультиротор від порожнього польотного контролера до записаного першого зависання на PX4 1.18 (лабораторний вивід знято на v1.15.4) — у порядку 17 кроків налаштування. Половину кроків проходиш у SITL (`make px4_sitl sihsim_quadx` або `gz_x500` + QGroundControl): airframe, геометрія моторів, тест моторів, режими, failsafe з ін'єкцією відмов, autotune, лог і експорт параметрів. Решта — на столі без пропів і в полі: порти `*_CONFIG`, приймач CRSF/ELRS, калібрування радіо, DShot або PWM з калібруванням ESC, `BAT1_V_DIV` і `BAT1_A_PER_V` за мультиметром і зарядним пристроєм, перше зависання в Position. Лабораторна: експортовані параметри, тест моторів за геометрією, RC loss і low battery в ULog, звіт Flight Review першого польоту.

## theory
### Що тут нового, а що — посилання
Модуль px4-intro дає загальний порядок екранів QGC, px4-architecture — модулі та uORB, px4-control — каскад і тюнінг. Протоколи моторів — f-motors-esc, приймач і бінд ELRS — link-elrs, кадр CRSF і розведення UART — link-protocols. Тут — те, чого в курсі для PX4 не було:
- порти
- вхід RC
- Actuators
- живлення
- failsafe з перевіркою
- зависання
- бекап

{{diagram:px4-setup-flow|Із 17 кроків SITL закриває airframe, тест моторів, режими, failsafe, RTL, autotune і лог; приймач, ESC, датчики і живлення робляться лише на залізі, пропи ставляться на кроці 15.}}

### Три речі, які в PX4 влаштовані інакше
- **Порт призначається функції, а не функція порту.** У кожної служби свій параметр `*_CONFIG` / `*_CFG`: `MAV_0_CONFIG` (типово TELEM1), `MAV_1_CONFIG` (зазвичай для TELEM2, типово 0 = Disabled), `GPS_1_CONFIG` (GPS1), `RC_PORT_CONFIG`, `RC_CRSF_PRT_CFG`, `MSP_OSD_CONFIG`, `DSHOT_TEL_CFG`. Після вибору порту — перезавантаження, потім з'являється швидкість порту `SER_<порт>_BAUD`: `SER_GPS1_BAUD` (0 = Auto), для MAVLink на TELEM1 — `SER_TEL1_BAUD` (57600). `MAV_0_RATE` — не швидкість порту, а стеля потоку MAVLink у байтах/с (1200; 0 = baud/20). Два драйвери на одному порту PX4 не заборонить і не попередить: порт треба звільнити, поставивши чужий `*_CONFIG` у Disabled. Номери портів fmu-v6x, параметри всієї периферії — GPS, компаса, далекомірів, датчика швидкості, DroneCAN, OSD — і спосіб знайти конфлікт портів за рядком `Conflicting config` у `dmesg` розібрано в `px4-hardware-peripherals`.
- **Вихід призначається функції.** В Actuators кожному виходу ставиться функція: `PWM_MAIN_FUNCn` / `PWM_AUX_FUNCn` = 101…112 — Motor 1…12. Протокол вибирається на групу таймера (`PWM_MAIN_TIMx` / `PWM_AUX_TIMx`: −5 / −4 / −3 = DShot150 / 300 / 600, з 1.18 −8 / −7 / −6 = те саме з bidirectional DShot, −1 = OneShot, 50…400 = PWM, Гц; значення −2 = DShot1200 було лише в 1.15 і прибране в 1.16). Геометрія — у `CA_*`: `CA_ROTOR_COUNT`, `CA_ROTORn_PX/PY` (м, FRD від центру мас), `CA_ROTORn_KM` (> 0 — CCW, < 0 — CW).
- **Failsafe — із затримкою.** Більшість дій спершу дають Hold на `COM_FAIL_ACT_T` = 5 с (пілот може перехопити), потім — дію. SITL стартує з іншими типовими значеннями, ніж польотний контролер: `COM_RC_IN_MODE` = 1 (лише MAVLink-джойстик), `COM_LOW_BAT_ACT` = 3 (до 1.16 — 2), `SYS_FAILURE_EN` = 1, `MC_AT_EN` = 1, `SDLOG_MODE` = 1. Файл `.params` із SITL на апарат не переносять.

### Вхід RC: CRSF/ELRS
Два драйвери. `crsf_rc` — окремий драйвер CRSF: порт `RC_CRSF_PRT_CFG`, телеметрія `RC_CRSF_TEL_EN`. `rc_input` — загальний: розбирає CRSF серед інших (`RC_INPUT_PROTO`: −1 авто, 6 CRSF) на порту `RC_PORT_CONFIG`. Що є у твоїй прошивці, залежить від плати і версії і видно з того, який параметр показує QGC. У 1.17 default-збірки fmu-v6x, fmu-v6xrt і fmu-v5x містять набір `crsf_rc`, `sbus_rc`, `dsm_rc`, `ghst_rc` і не містять `rc_input`: ELRS там налаштовують через `RC_CRSF_PRT_CFG`. У fmu-v5 є і цей набір, і `rc_input`; у fmu-v6c немає ні того, ні іншого (перевірено за `default.px4board` v1.17.0). До 1.17 було інакше: у default-збірці fmu-v6x стояв `rc_input` (`RC_PORT_CONFIG`), а `crsf_rc` потребував своєї збірки через `make <board> boardconfig` з вимкненим `rc_input` — сторінка CRSF Telemetry документації 1.17 досі описує цей порядок. Порт RC IN через IO-процесор Pixhawk розуміє SBUS/DSM/PPM/ST24/SUMD, але не CRSF: ELRS підключають до UART (TELEM2, GPS2).

### Живлення: як PX4 рахує напругу, струм і залишок
З `analog_battery.cpp`: `V = V_adc · BAT1_V_DIV`, `I = (V_adc − BAT_V_OFFS_CURR) · BAT1_A_PER_V`. Обидва коефіцієнти стоять у чисельнику, тому калібрування — пропорція:

| Що | Формула | Чим міряти |
|---|---|---|
| Дільник | `BAT1_V_DIV_new = BAT1_V_DIV_old × V_мультиметр / V_QGC` | мультиметр на балансирі або XT60 |
| Струм | `BAT1_A_PER_V_new = BAT1_A_PER_V_old × мА·год_зарядка / мА·год_лог` | зарядний пристрій після польоту; кліщі — для перевірки |

Залишок (`battery.cpp`): напруга елемента, виправлена на навантаження (`+ R · I`, де R — `BAT1_R_INTERNAL`, якщо він ≥ 0, інакше опір, який PX4 оцінює в польоті; типове значення −1, стартова оцінка 0.005 Ом на елемент; без датчика струму поправки немає), лінійно інтерполюється між `BAT1_V_EMPTY` (3.6 В) і `BAT1_V_CHARGED` (4.05 В). З `BAT1_CAPACITY` > 0 до цього додається інтеграл струму; документація радить ≈ 90 % паспортної ємності. Пороги: `BAT_LOW_THR` 0.15, `BAT_CRIT_THR` 0.07, `BAT_EMERGEN_THR` 0.05. До 1.16 формула була іншою: `BAT1_R_INTERNAL` типово 0.005 Ом, а без датчика струму додавалося `газ · BAT1_V_LOAD_DROP` (параметр видалено в 1.16). Дія — `COM_LOW_BAT_ACT`: 0 попередження (типове значення на польотному контролері), 2 Land, 3 Return на critical і Land на emergency.

### Газ зависання і тягоозброєність
`MPC_THR_HOVER` (0.5) — стартове значення. У польоті його уточнює оцінювач тяги зависання (топік `hover_thrust_estimate`; у 1.18 його ввімкнено завжди, вимикач `MPC_USE_HTE` видалено). При лінійній тязі частка зависання = m·g / (n·T_max) = 1/(T/W). Реальний проп дає тягу ближче до квадрата сигналу, це враховує `THR_MDL_FAC`: `тяга = f·s² + (1 − f)·s`.

### Що зберігається саме, що чекає перезавантаження і що ставить airframe
Правило на кожен змінений параметр:
- вхід — ім'я параметра
- рішення — за таблицею
- перевірка — значення після перезавантаження в QGC → Parameters

| Що змінюєш | Коли діє | Як перевірити |
|---|---|---|
| Звичайний параметр (підсилення, пороги, failsafe) | одразу; на flash/SD записується сам — автозбереження (`autosave.cpp`), окремий `param save` не потрібен | значення видно після перезавантаження |
| Порт `*_CONFIG`, `BAT1_V_DIV` / `BAT1_A_PER_V`, `SENS_EN_*`, `MC_AT_EN` | лише після перезавантаження: у перших трьох в описі стоїть «reboot required», `MC_AT_EN` читає стартовий скрипт `rc.mc_apps` | драйвер видно в `<модуль> status`, порт — у `dmesg` |
| `SYS_AUTOSTART` (airframe) | після Apply and Restart: `SYS_AUTOCONFIG` = 1 скидає всі параметри, крім калібрувань `CAL_*` (а також `TC_*`, `LND_FLIGHT*`, `COM_FLIGHT*`; до 1.18 зберігалися ще `RC*` і `COM_FLTMODE*`, `rcS` v1.18.0), потім скрипт airframe заново ставить свої типові значення | `param show SYS_AUTOSTART` — новий номер; `param show-for-airframe` друкує лише відмінності від типових значень — залишаються калібрування (до 1.18 — і режими); калібрування радіо і режими в 1.18 повторюють |

Докладно — сховище, BSON, `param reset` — у `px4-console-params`.

Airframe мультиротора поверх типових значень параметрів запускає `rc.mc_defaults` (v1.17.0; у v1.18.0 з нього прибрано рядок `NAV_ACC_RAD`). Тому значення «з документації параметра» на квадрокоптері не те, що ти побачиш у QGC:

| Параметр | Типове значення параметра | Ставить `rc.mc_defaults` | Де важливо |
|---|---|---|---|
| `IMU_GYRO_RATEMAX` | 400 Гц | 800 Гц (лише якщо стоїть 400) | частота циклу кутової швидкості, `px4-control` |
| `RTL_RETURN_ALT` | 60 м | 30 м | крок 11 нижче; літаку `rc.fw_defaults` ставить 100 м |
| `RTL_DESCEND_ALT` | 30 м | 10 м | висота, на якій Return переходить до посадки |
| `NAV_ACC_RAD` | 10 м | 2 м — в 1.15–1.17; у 1.18 рядок прибрано, у мультиротора 10 м | радіус прийняття точки місії |
| `EKF2_RNG_FOG` | 3.0 м | 1.0 м (з 1.16) | далекомір, `nav-indoor` |
| `GPS_UBX_DYNMODEL` | 7 | 6 — в 1.15 і 1.16; у 1.17 рядок прибрано | `px4-hardware-peripherals` |

### Що змінилося в 1.16 і 1.17 (для старих інструкцій і `.params`)
Перехід 1.17 → 1.18 (перехоплення стіками, bidirectional DShot по групах, `NAV_ACC_RAD`, `FD_ACT_EN`, `SENS_MAG_AUTOCAL`, переведення `.params` скриптом `Tools/migrate_param_file.py`) — окремою таблицею в `px4-intro`; тут — раніші зміни.

Вхід — інструкція або файл `.params` під 1.15; рішення — за рядком таблиці; перевірка — параметр є чи немає в QGC → Parameters прошивки 1.17.

| Було в 1.15 | У 1.16 / 1.17 | Що робити |
|---|---|---|
| `RC_MAP_ACRO_SW`, `RC_MAP_MAN_SW`, `RC_MAP_POSCTL_SW`, `RC_MAP_RATT_SW`, `RC_MAP_STAB_SW` | видалено в 1.16 | режими — лише через `RC_MAP_FLTMODE` + `COM_FLTMODE1…6`; `RC_MAP_ARM_SW`, `RC_MAP_KILL_SW`, `RC_MAP_RETURN_SW`, `RC_MAP_LOITER_SW` залишилися, у 1.17 додано `RC_MAP_TERM_SW` |
| `COM_POS_FS_DELAY` | видалено в 1.16 | втрата позиції — `px4-safety-return` |
| `BAT1_V_LOAD_DROP`, `BAT1_R_INTERNAL` = 0.005 | `BAT1_V_LOAD_DROP` видалено в 1.16, `BAT1_R_INTERNAL` = −1 (оцінка в польоті) | див. «Живлення» вище |
| eRPM — лише телеметрія ESC через UART (`DSHOT_TEL_CFG`) | з 1.16 bidirectional DShot: `DSHOT_BIDIR_EN`; у 1.18 — значення −6/−7/−8 у `PWM_AUX_TIMx` групи | `px4-outputs-servos`, `px4-control` |
| `EKF2_OF_CTRL` = 0 | з 1.16 типове значення 1: оптичний потік зливається, щойно є датчик | `nav-indoor` |
| DShot1200 (`PWM_*_TIMx` = −2) | видалено в 1.16 | DShot600 |
| Топіки ROS 2 без версії | версійні повідомлення отримують суфікс `_vN`: у 1.16 — `vehicle_status_v1`, у 1.17 ще `vehicle_local_position_v1`, `battery_status_v1` та ін. | `px4-ros2` |

### Місце в системі

- **Отримує:** порядок екранів QGC і типові значення (`px4-intro`); протокол моторів (`f-motors-esc`); приймач ELRS і кадр CRSF (`link-elrs`, `link-protocols`).
- **Віддає:** зайняті та вільні порти — розкладці периферії (`px4-hardware-peripherals`); функції виходів і геометрію `CA_*` — control allocation (`px4-control`); `BAT1_V_DIV` і `BAT1_A_PER_V` — оцінці залишку і `COM_LOW_BAT_ACT`; вільний порт TELEM2 — companion (`px4-companion-jetson`); перший ULog — Flight Review.
- **Якщо помилитися тут:** два драйвери на одному порту — QGroundControl не заборонить; під час завантаження стартує лише перший, другий мовчки не запускається (у `dmesg` рядок `Conflicting config`, на платах з урізаною прошивкою його немає — `px4-hardware-peripherals`) → мовчить приймач або міст до companion (`px4-companion-jetson`). `BAT1_A_PER_V` не відкалібровано за зарядним пристроєм → залишок рахується неправильно → low-battery failsafe спрацьовує не вчасно; звірка — за мА·год зарядного пристрою і логом ULog (`px4-intro`).

## practice
> **Паспорт лабораторної**
> - **Мета:** пройти 17 кроків налаштування PX4 з нуля: спершу в SITL (геометрія, мотори, failsafe з ін'єкцією відмов, зависання, autotune), потім на реальному квадрокоптері до першого зависання і тесту failsafe
> - **Обладнання та ПЗ:** SITL v1.15.4 (SIH `sihsim_quadx` або `gz_x500`), QGC, pymavlink; залізо — рама 450–500 мм, Pixhawk FMUv6, 4S 5000 мА·год, 1.6 кг, приймач ELRS, мультиметр
> - **Вихідні дані:** для SITL — `SIH_MASS` 1 кг, `SIH_T_MAX` 5 Н, пороги `COM_LOW_BAT_ACT 3`, `BAT_CRIT_THR 0.12`, `BAT_LOW_THR 0.20`; на залізі — старий конфіг, збережений у `.params` до прошивання
> - **Кроки:** 1–7 — SITL (збірка, airframe і геометрія, порти, тест моторів, режими, failsafe з ін'єкцією відмов, зависання й autotune); перехід на залізо: пункти 1–12 — стіл без пропів, 13–16 — поле
> - **Очікуваний результат:** таблиця моторів; журнали RC loss і battery з часами; HTE проти розрахунку; таблиця autotune до/після; вивід `param show-for-airframe`; на залізі — `.params`, калібрування `BAT1_V_DIV` і `BAT1_A_PER_V`, звіт Flight Review зависання
> - **Критерії зарахування:** таблиця моторів збігається з `CA_ROTOR*`; HTE збігся з 1/(T/W) в межах 0.01; похибка напруги < 0.05 В/ел; мА·год за логом у межах 5 % від зарядного пристрою; RC loss і low battery видно в ULog; `.params` експортовано, звіт Flight Review першого 60-секундного зависання в Position; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** `failure rc_signal off` відповідає «Timeout waiting for ack» або «Result: 3» — ін'єкція не обробляється, припинити `MANUAL_CONTROL`; канали в QGC Radio стоять — RC IN через IO, порт зайнятий MAVLink або TX/RX переплутано; перевертання на зльоті — мотори не за `CA_ROTOR*`
> - **Безпека:** пропи знято до пункту 13; failsafe на столі — газ у нуль; нікого ближче ніж 30 м (пропи 9–10″), kill під пальцем, арм лише з `RC_MAP_ARM_SW`; зависання в Position 2–3 м, 60 с; переривати при розгойдуванні > ±5°, дрейфі > 1 м, «toilet bowl», газі > 0.7; failsafe у повітрі — після столу і SITL на 10 м, спершу Return тумблером; autotune в Altitude на 4–20 м, вітер < 3 м/с

### Крок 1. Прошивка → збірка SITL (крок 1 із 17)
Замість прошивання — збірка SITL. Я збирав v1.15.4 у контейнері (2 ядра, 7 ГБ): `make px4_sitl_default` — 1024 цілі. Python-залежності ставив у venv за `Tools/setup/requirements.txt`, а не скриптом `ubuntu.sh`. Gazebo в контейнері немає, тому основний шлях тут — SIH: фізика рахується всередині самого PX4. З Gazebo команда та сама, що в px4-intro: `make px4_sitl gz_x500`.

Вивід знято на v1.15.4; у 1.17 і 1.18 цілі `sihsim_quadx` і `gz_x500` називаються так само, для цільового релізу клонуй `--branch v1.18.0` (SITL v1.18.0 з `sihsim_quadx` зібрано і запущено під час підготовки переходу на 1.18; сам вивід нижче не перезнімався; 1.18 друкує той самий рядок 250 Hz і ще `Simulation with 1.0x speedup. Loop with (4000 us wall time interval)`).
```
git clone --branch v1.15.4 --recursive https://github.com/PX4/PX4-Autopilot.git
cd PX4-Autopilot && bash ./Tools/setup/ubuntu.sh --no-nuttx
HEADLESS=1 make px4_sitl sihsim_quadx
```

**Куди це вводити і що воно робить.** У термінал Linux (Ubuntu або WSL у Windows), по одному рядку, починаючи з домашньої теки (`cd ~`). Перший рядок завантажує вихідний код одного релізу PX4 з усім, від чого він залежить: це кілька гігабайтів. Для релізу, на який розрахований курс, постав `v1.18.0` замість `v1.15.4`, як сказано вище. Другий переходить у нову теку й запускає власний установник PX4, який питає твій пароль; `--no-nuttx` пропускає компілятор для справжніх плат, бо тут потрібен лише симулятор. Третій збирає симулятор і запускає його: `sihsim_quadx` — модель квадрокоптера, а `HEADLESS=1` означає, що 3D-вікно не відкриється. Перша збірка довга, наступні запуски швидкі: тоді набирай лише `cd ~/PX4-Autopilot` і третій рядок. Ctrl+C зупиняє симулятор.

```
INFO  [init] found model autostart file as SYS_AUTOSTART=10040
INFO  [simulator_sih] Simulation loop with 250 Hz (4000 us sim time interval)
INFO  [logger] Opened full log file: ./log/2026-11-10/20_22_32.ulg
pxh> INFO  [commander] Ready for takeoff!
```

**Як це читати.** Це чотири з багатьох рядків, які симулятор друкує під час запуску; дата в назві логу буде твоя. `SYS_AUTOSTART=10040` — номер завантаженої рами. `Ready for takeoff!` означає, що перевірки пройдено: поки нічого не летить. `pxh>` — запрошення власної консолі PX4, і в блоках нижче ти набираєш лише те, що стоїть після `pxh>`; решта рядків — це відповідь.

QGC підключається сама через UDP 14550. Усі команди нижче вводяться в `pxh>` або в QGC → Analyze Tools → MAVLink Console.

### Крок 2. Airframe і геометрія (2)
Airframe задається `SYS_AUTOSTART`: 10040 — SIH Quad X, 4001 — gz_x500, на залізі 4001 — Generic Quadcopter. Зміна airframe перезаписує параметри. Перевір геометрію:
```
pxh> param show CA_ROTOR0_KM
x   CA_ROTOR0_KM [132,252] : 0.0500
```

**Як це читати.** Значення — це число після двокрапки; два числа в дужках — внутрішні номери PX4, на них можна не зважати. PX4 рахує ротори з нуля, тому `CA_ROTOR0` — це мотор 1 у таблиці нижче. `KM` — напрям обертання: плюс — проти годинникової стрілки, мінус — за годинниковою. Набери `param show CA_ROTOR*`, щоб надрукувати всі ротори одразу, і порівняй `PX`, `PY` і `KM` кожного з таблицею.

| Мотор | `PX` | `PY` | `KM` | Де і куди |
|---|---|---|---|---|
| 1 | 1 | 1 | 0.05 | перед-право, CCW |
| 2 | −1 | −1 | 0.05 | зад-ліво, CCW |
| 3 | 1 | −1 | −0.05 | перед-ліво, CW |
| 4 | −1 | 1 | −0.05 | зад-право, CW |

Це нумерація PX4, не Betaflight: там мотор 1 — зад-право. `PWM_MAIN_FUNC1…4` = 101…104.

### Крок 3. Порти, приймач, радіо, протокол (3–6) — чого SITL не вміє
У SITL немає UART: MAVLink іде через UDP, вхід RC — джойстик QGC (`COM_RC_IN_MODE` = 1). Кроки 3–6, 8–10 і 13 SITL не проходить. Вони нижче, у «Переході на реальне залізо».

### Крок 4. Тест моторів (7)
```
pxh> actuator_test set -m 3 -v 0.15 -t 3
pxh> listener actuator_outputs -n 1
    output: [900.00000, 900.00000, 1150.00000, 900.00000, ...]
```

**Як це повторити.** У першій команді `-m 3` — номер мотора, `-v 0.15` — 15 % повного газу, а `-t 3` — тривалість у секундах. Другу команду набери, поки команда на мотор ще йде: вона друкує одне повідомлення з поточними виходами. Руками за три секунди не встигнути, тому в першій команді постав `-t 15`. Повтори з `-m 1`, `-m 2` і `-m 4`. У симуляторі нічого не крутиться. На справжньому апараті та сама команда крутить мотор, тому там набирай її лише зі знятими пропами.

Крутиться лише вихід 3: 900 мкс — disarmed, 1000 + 0.15 × 1000 = 1150 мкс. У QGC це Actuators → Enable sliders. Запиши таблицю «слайдер → який мотор → куди крутиться». У SITL перевіряється лише номер, напрямок — на столі.

### Крок 5. Режими й арм (11; кроки 8–10 — лише залізо)
```
pxh> commander check
INFO  [commander] Preflight check: OK
```

**Як це читати.** `commander check` виконує ті самі перевірки, які PX4 робить перед армом, і мотори не запускає. `OK` означає, що апарат заармився б. Інакше консоль натомість друкує причини: прочитай їх, прибери по одній і набери команду знову.

У QGC → Flight Modes: канал `RC_MAP_FLTMODE`, слоти `COM_FLTMODE1…6` (0 Manual, 1 Altitude, 2 Position, 4 Hold, 5 Return, 8 Stabilized; у 1.17 додано 16 — Altitude Cruise). Арм-тумблер — `RC_MAP_ARM_SW`, `COM_ARM_SWISBTN` = 0 (тумблер) або 1 (кнопка). Kill — `RC_MAP_KILL_SW`. Без зльоту PX4 сам зніме арм через `COM_DISARM_PRFLT` = 10 с.

### Крок 6. Failsafe з ін'єкцією відмов (12, 14)
Ін'єкція працює при `SYS_FAILURE_EN` = 1 (у SITL — типово). `failure rc_signal off` у SIH не реалізовано. Вивід цього кроку знято на v1.15.4; у 1.17 обробника `rc_signal` теж немає (батарею обробляє `battery_simulator`, мотори — `FailureInjector`), а в 1.18 новий `failure_injection_manager` явно відхиляє її (у консолі `ERROR [failure] Result: 3`, UNSUPPORTED; підтримано датчики, GPS, повітряну швидкість, мотори, батарею):
```
pxh> failure rc_signal off
ERROR [failure] Timeout waiting for ack
```

**Як це читати.** Помилка тут — очікувана відповідь, а не твій промах: команда існує, але для сигналу RC у симуляторі її ніхто не виконує. Набери її один раз, щоб побачити відмову, і йди далі.

Тому втрату RC я робив чесно: скрипт pymavlink `examples/sitl-setup/px4_rc_loss.py` (`udpin:127.0.0.1:14550`) шле `MANUAL_CONTROL` 20 Гц як джойстик, зліт, Position, через 25 с надсилання припиняється. Реальний журнал:
```
[  38.0 s] >>> joystick (manual control) stopped
[  39.4 s] mode=HOLD armed=True
[  44.5 s] mode=RTL armed=True
[  54.6 s] mode=POSCTL armed=False
WARN  [failsafe] Failsafe activated: entering Hold for 5 seconds
INFO  [navigator] RTL: start return at 35 m (3 m above destination)
INFO  [commander] Disarmed by landing
```

**Як це читати.** Цей журнал читають, а не вводять; як отримати свій, сказано в наступному абзаці. У рядках із дужками число — час скрипту в секундах, `mode` — режим польоту, а `armed` — чи ввімкнені мотори. Останні три рядки — повідомлення самого PX4 про ті самі події. Відніми часи: через 1.4 с після зупинки джойстика режим став Hold, ще через 5.1 с — Return, а ще через 10.1 с апарат сів і дизармився. Абзац, який починається зі слова «Ланцюжок», називає параметр, який стоїть за кожним інтервалом.

**Як повторити.** `examples/sitl-setup/px4_rc_loss.py` лежить у файлах курсу (кнопка «Файли лаби» цього уроку або `git clone` курсу). Потрібен pymavlink (`python3 -m pip install pymavlink`; якщо pip відповідає `externally-managed-environment`, спочатку зроби віртуальне оточення, як у `tools-overview`). Симулятор із кроку 1 лиши працювати, апарат має стояти на землі в дизармі, а QGC закрий: обидва слухають UDP 14550. У другому терміналі, у теці, де лежить `examples/`, набери `python3 examples/sitl-setup/px4_rc_loss.py`. Скрипт зображає джойстик, злітає, 25 с летить у Position, замовкає і друкує кожну зміну режиму; після посадки він завершується сам. Рядки до `>>>` — це зліт, а рядки `WARN` і `INFO` з'являються в терміналі симулятора. Перевіркові прогони на v1.18.0 дали той самий ланцюжок: Hold через 1.5 с, Return ще через 5 с, дизарм ще через 8–10 с. Запускай його лише із SITL: ніколи не давай йому адресу реального польотного контролера, бо він армить і злітає.

Ланцюжок: 0.5 с `COM_RC_LOSS_T` (плюс затримка детектора) → Hold на `COM_FAIL_ACT_T` = 5 с → `NAV_RCL_ACT` = 2 (Return) → посадка → дизарм після посадки (`COM_DISARM_LAND` = 2 с). Апарат був за 3 м від дому, тому RTL не набирав `RTL_RETURN_ALT`. У 1.18 у мультиротора `NAV_ACC_RAD` = 10 м (в 1.15–1.17 — 2 м), і ближче ніж 10 м до дому висота повернення рахується як 2·d (`px4-safety-return`): число в рядку `RTL: start return` буде іншим.

Батарея: `failure battery off` підмінює напругу на 3.6 В/ел (14.4 В). З типовими значеннями 1.15 (`BAT_CRIT_THR` 0.07) у зависанні приходить лише LOW: компенсація навантаження `BAT1_V_LOAD_DROP` додає 0.49 × 0.1 = 0.049 В, залишок (3.649 − 3.6)/0.45 = 0.109. У 1.17 і 1.18 цього параметра немає (поправка — `R · I` за струмом), а SITL сам ставить `COM_LOW_BAT_ACT` = 3, тому рівні й часи на 1.17 і 1.18 будуть іншими — журнал нижче знято на v1.15.4. У 1.18 значення 3 вмикає ще й повернення за залишком часу польоту, але в SITL `BAT1_CAPACITY` = −1 (перевірено `param show` на v1.18.0), оцінки часу немає, і воно не спрацьовує. Для тесту я поставив `COM_LOW_BAT_ACT 3`, `BAT_CRIT_THR 0.12`, `BAT_LOW_THR 0.20`:
```
[  38.0 s] failure cmd output: WARN  [failure] inject failure unit: battery (100), type: off (1), instance: 0
[  40.1 s] vehicle_status: nav_state=POSCTL armed; battery 14.40000 V warning=1
[  42.2 s] vehicle_status: nav_state=AUTO_LOITER(Hold) armed; battery 14.40000 V warning=2
[  47.2 s] vehicle_status: nav_state=AUTO_RTL armed; battery 14.40000 V warning=2
[  59.4 s] vehicle_status: nav_state=AUTO_RTL armed; battery 14.40000 V warning=3
[  60.0 s] vehicle_status: nav_state=AUTO_LAND armed; battery 14.40000 V warning=3
[  62.5 s] vehicle_status: nav_state=POSCTL disarmed; battery 14.40000 V warning=3
```

**Як це читати і як повторити.** Число в дужках — час у секундах, `nav_state` — режим польоту. `warning` — рівень батареї, яким його бачить PX4: 1 — низький, 2 — критичний, 3 — аварійний. Тобто низький рівень лише попереджає, критичний дає Hold і через 5 с Return, а аварійний — Land. Щоб повторити, постав три названі вище параметри через `param set ІМ'Я ЗНАЧЕННЯ` у запрошенні `pxh>` (спочатку подивись старі значення через `param show ІМ'Я`), злети командою `commander takeoff` (QGC має бути запущений, як у кроці 1) і у висінні набери `failure battery off`. Після посадки набери `failure battery ok`, інакше симульована батарея лишиться порожньою і для наступних польотів. Ці пороги лише для тесту: поверни й старі значення.

Висновок: пороги перевіряють на реальній напрузі під навантаженням, а не за таблицею.

### Крок 7. Зависання, autotune, лог і бекап (15–17)
Розрахунок для SIH: `SIH_MASS` 1 кг, `SIH_T_MAX` 5 Н на мотор → T/W = 20 / 9.81 = 2.04 → частка зависання 0.4905. Оцінювач у лозі:

{{diagram:chart-px4-hte|HTE за ~25 с виходить на 0.488–0.493 і збігається з розрахунком 1/(T/W) = 0.4905; MPC_THR_HOVER = 0.5 — лише стартова точка.}}

Autotune: Position на 2.5 м, `MAV_CMD_DO_AUTOTUNE_ENABLE` (у QGC — PID Tuning → Start AutoTune). За `autotune_attitude_control_status` ідентифікація тривала 26 с (35.4 → 61.2 с від арму), коефіцієнти застосувалися після дизарму (`MC_AT_APPLY` = 1). Таблицю знято на v1.15.4: стартове `MC_ROLL_P` там 6.5, у 1.17 типове значення — 4.0:

| Параметр | До | Після |
|---|---|---|
| `MC_ROLLRATE_P` | 0.1500 | 0.1564 |
| `MC_ROLLRATE_D` | 0.0030 | 0.0001 |
| `MC_PITCHRATE_P` | 0.1500 | 0.1567 |
| `MC_ROLL_P` | 6.5000 | 6.1074 |

D біля нуля — властивість SIH: модель без затримок і шуму. На реальній рамі так не буває.

Бекап. `param save <файл>` пише бінарний BSON. Текстовий `.params` зберігає QGC → Parameters → Tools → Save to file. Зміни відносно airframe в консолі:
```
pxh> param show-for-airframe
param set-default BAT_CRIT_THR 0.1200
param set-default COM_LOW_BAT_ACT 3
param set-default MC_ROLLRATE_P 0.1564
# Make sure to add all params from the current airframe (ID=10040) as well
```

**Як це читати.** Набираєш ти лише перший рядок; PX4 відповідає параметрами, значення яких відрізняються від значень самої рами. Тут це два налаштування батареї з кроку 6 і коефіцієнт, який змінив автотюн; твій список буде іншим. Рядки записано так, як їх пишуть у файлах рам, тому назад у консоль їх не вводь. Скопіюй їх у текстовий файл: це короткий запис того, що ти змінив. Для відновлення апарата потрібен файл `.params` із QGC.

Лог SITL лежить у `build/px4_sitl_default/rootfs/log/<дата>/`, із заліза — QGC → Analyze Tools → Log Download, потім завантаження на review.px4.io.

### Перехід на реальне залізо
Приклад: рама 450–500 мм, Pixhawk FMUv6, 4S 5000 мА·год, злітна маса 1.6 кг, ESC з PWM або DShot. **Пропи знято до пункту 13.**

1. **Прошивка.** QGC → Vehicle Setup → Firmware, USB підключаєш після відкриття екрана, PX4 Pro Stable. Якщо прошивка вже стояла — спершу Parameters → Save to file (старий конфіг).
2. **Airframe** (Generic Quadcopter, 4001) → Apply and Restart. Орієнтація плати `SENS_BOARD_ROT`, компас GPS визначається сам (`SENS_MAG_AUTOROT` = 1).
3. **Порти.** GPS — GPS1 (`GPS_1_CONFIG`), телеметрія — TELEM1 (`MAV_0_CONFIG`). Для ELRS на TELEM2: перевірити, що `MAV_1_CONFIG` = Disabled (це типове значення; якщо TELEM2 було віддано companion — вимкнути), потім `RC_CRSF_PRT_CFG` = TELEM 2 (`crsf_rc`; default-збірка fmu-v6x у 1.17) або `RC_PORT_CONFIG` = TELEM 2 (`rc_input`; fmu-v6x до 1.17, fmu-v5), перезавантаження. TX контролера йде на RX приймача, RX — на TX.
4. **Приймач.** Бінд і packet rate — за link-elrs; приймач і телеметрійний модем — лише з установленими антенами. Перевірка: Radio — усі повзунки рухаються, каналів ≥ 8.
5. **Калібрування радіо.** QGC → Radio → Calibrate: пишуться `RC1_MIN/TRIM/MAX`…, `RC_MAP_*`. Норма — близько 1000/1500/2000 мкс. Потім режими й арм/kill із кроку 5 SITL.
6. **Протокол.** Actuators: мотори на виходах FMU. На Pixhawk з IO DShot працює лише на AUX, MAIN іде через IO. Група таймера → DShot600 (якщо ESC вміє) або PWM 400 Гц.
7. **Порядок і напрямок.** Слайдери по одному на 10–15 %. Номер мотора — за таблицею кроку 2, напрямок — за стрілками схеми. Неправильний напрямок у DShot: `dshot reverse -m 2`, потім `dshot save -m 2`; у PWM — поміняти два фазні проводи. Disarmed — мотор стоїть, minimum — ледве крутиться.
8. **Калібрування ESC (лише PWM/OneShot).** FC від USB, АКБ від'єднано, QGC → Power → Calibrate, підключити АКБ за підказкою. Калібрування йде за 1000/2000 мкс. Після призначення функції Motor в Actuators драйвер сам записує min/max = 1100/1900 мкс (типове значення параметрів — 1000/2000); disarmed залишається 1000 мкс. DShot калібрувати не потрібно. Межі задаються на кожен вихід окремо: `PWM_MAIN_MINn` / `PWM_MAIN_MAXn` / `PWM_MAIN_DISn` / `PWM_MAIN_FAILn` (на AUX — `PWM_AUX_*`); правило «minimum піднімаєш, поки мотор не почне ледве крутитися, на всіх моторах однаково» і розбір для серв — у `px4-outputs-servos`.
9. **Датчики.** Accelerometer (6 положень), Gyroscope (нерухомо), Compass (обертання, далеко від заліза), Level Horizon (на рівній поверхні).
10. **Живлення.** QGC → Power: `BAT1_N_CELLS` 4, `BAT1_V_EMPTY` 3.6, `BAT1_V_CHARGED` 4.05. Напруга: QGC показує 16.42 В, мультиметр — 16.71 В, `BAT1_V_DIV` 18.000 → 18.000 × 16.71 / 16.42 = 18.318 (похибка була 0.072 В/ел). Кнопка Calculate у QGC рахує ту саму пропорцію. Типове значення `BAT1_V_DIV` і `BAT1_A_PER_V` у самому параметрі — −1 («значення плати»): число ставить скрипт плати `rc.board_defaults` (fmu-v6c — 18.1 і 36.37), код `analog_battery.cpp` підстановки не робить. Якщо в QGC бачиш −1, плата аналоговий дільник не задала — введи коефіцієнт із паспорта силового модуля, потім калібруй пропорцією; обидва параметри потребують перезавантаження. Струм перевіряється після першого польоту: у лозі 2310 мА·год, зарядний пристрій залив 2465 → `BAT1_A_PER_V` 36.0 × 2465 / 2310 = 38.416. `BAT1_CAPACITY` = 4500.
11. **Failsafe.** `COM_LOW_BAT_ACT` = 3 (у 1.18 із заданою на кроці 10 `BAT1_CAPACITY` це ще й повернення за залишком часу польоту: Return може початися раніше за рівень critical; не потрібне — 5), `NAV_RCL_ACT` = 2, `RTL_RETURN_ALT` вище перешкод (airframe мультиротора ставить 30 м, `RTL_DESCEND_ALT` 10 м; 60 м — типове значення самого параметра), `GF_ACTION` за задачею (типове значення 2 = Hold). Геозону за радіусом вимкнено, поки `GF_MAX_HOR_DIST` = 0 (і `GF_MAX_VER_DIST` = 0): для першого польоту постав радіус і висоту із запасом над зоною польотів, наприклад 150 м і 60 м. Втрата зв'язку з QGC `NAV_DLL_ACT` = 0 — вимкнено. Рішення: літаєш із пульта, телеметрія лише для спостереження — залиш 0 (інакше обрив SiK-радіо на краю зони викличе Return при живому пульті); літаєш місію без пульта, QGC — єдиний канал — став 2 (Return) після `COM_DL_LOSS_T` = 10 с. Уся матриця — у `px4-safety-return`. На столі без пропів і без арму: вимкнути пульт → у QGC повідомлення про втрату ручного керування, у консолі `listener failsafe_flags` → `manual_control_signal_lost: True`. Потім те саме в армі в Stabilized на столі, пропи знято, газ у нуль (етап 3 з `f-safety`): приблизно через 1 с у QGC видно втрату ручного керування і дію failsafe, мотори не піднімаються вище холостих, апарат дизармиться (через failsafe або через `COM_DISARM_PRFLT` = 10 с); запиши, що і коли сталося.
12. **OSD і телеметрія.** MSP OSD — `MSP_OSD_CONFIG` на вільний UART, якщо драйвер є у збірці плати. У default-збірках v1.17.0 `msp_osd` є у px4 fmu-v5x, fmu-v6x, fmu-v6xrt, ark fpv, cuav 7-nano, cuav fmu-v6x, cuav x25-evo, micoair h743 / h743-aio / h743-v2, radiolink PIX6, hkust nxt-dual, zeroone x6, accton-godwit ga1, nxp tropic-community і mr-tropic, modalai voxl2 (і SITL); у v1.18.0 до них додалися нові плати aedrox aedroxh7, corvon 743v2, cuav x25-mega і x25-super, gearup airbrainh743, svehicle e2; у 1.15.4 — лише fmu-v5x, fmu-v6x, fmu-v6xrt і voxl2 (і SITL). У fmu-v6c і fmu-v5 його немає: немає параметра `MSP_OSD_CONFIG` → потрібна своя збірка (`px4-console-params`); з 1.16 драйвер шле MSP DisplayPort (до 1.16 — елементи DJI legacy MSP), сумісність із конкретними окулярами PX4 не документує. Інакше телеметрія на пульті через CRSF (`RC_CRSF_TEL_EN`).
13. **Передпольотна перевірка і зависання.** Пропи — за схемою CW/CCW. GPS ≥ 10 супутників, «Ready To Fly», kill-тумблер під пальцем, нікого ближче ніж 30 м (рама 450–500 мм крутить пропи 9–10″), арм лише з тумблера (`RC_MAP_ARM_SW`). Зліт у Position, 2–3 м, 60 с зависання, по 2 м у боки, посадка. Переривай (kill або Land), якщо: розгойдування більше ±5°, дрейф більше 1 м при відпущених стіках, «toilet bowl» (розкручування по колу — компас), газ зависання вище 0.7.
14. **Тест failsafe у повітрі.** Лише після перевірки на столі (пункт 11) і прогону в SITL, за етапами та умовами майданчика з `f-safety` («Перевірка failsafe: чотири етапи»). Position на 10 м: спершу Return тумблером (`RC_MAP_RETURN_SW`, розкладка в `px4-rc-tuning`) і повернення керування перемикачем режиму; лише потім пульт вимкнути → Hold 5 с → Return. Увімкнути пульт, зміною режиму перехопити. Перервати так само (пульт, зміна режиму або Land), якщо Hold не почався за 1 с, апарат іде на людей або АКБ дійшла до резерву.
15. **Autotune.** Спершу `MC_AT_EN` = 1 і перезавантаження: на польотному контролері типове значення 0 і модуль не запущено, а SITL ставить 1 сам. Altitude, 4–20 м, вітер < 3 м/с, повна батарея, нікого ближче ніж 30 м. Переривання: рух стіком крену або тангажа чи зміна режиму (і те, і те зупиняє ідентифікацію, а при `MC_AT_APPLY` = 1 коефіцієнти не застосовуються), потім посадка в Position. Порядок — як у кроці 7 SITL, але фільтри і вібрації заздалегідь перевірено за px4-control.
16. **Лог і бекап.** ULog у Flight Review: вібрації, газ зависання, RC і батарея. `.params` із QGC — у репозиторій апарата.

Самоперевірка: лабораторну виконано, коли:
- **SITL:** таблиця моторів (номер, позиція, KM) збігається з `CA_ROTOR*`; у журналі є ланцюжок RC loss → Hold → Return → дизарм і battery → Hold → Return → Land з часами; HTE збігся з розрахунком 1/(T/W) в межах 0.01; таблицю autotune до/після заповнено (у SIH `MC_ROLLRATE_D` після тюну біля нуля — модель без затримок і шуму) і збережено вивід `param show-for-airframe`.
- **Залізо:** експортований `.params`; таблиця тесту моторів збігається з геометрією airframe; похибка напруги < 0.05 В/ел; мА·год за логом у межах 5 % від зарядного пристрою після правки `BAT1_A_PER_V`; RC loss і low battery видно в ULog (`failsafe_flags`, зміна `nav_state`); звіт Flight Review першого 60-секундного зависання в Position.

## diagnostics
- **Симптом:** ELRS-приймач світиться «зв'язок є», а в QGC Radio канали не рухаються
  - Можлива причина: приймач підключено до RC IN через IO (CRSF там не розбирається), порт зайнятий MAVLink (`MAV_1_CONFIG`) або переплутано TX/RX.
  - Що зробити: UART + `RC_PORT_CONFIG` або `RC_CRSF_PRT_CFG`, звільнити порт, перезавантаження; у MAVLink Console — `rc_input status` або `crsf_rc status`.
- **Симптом:** `RC_CRSF_PRT_CFG` немає у списку параметрів
  - Можлива причина: драйвер `crsf_rc` не зібрано для цієї плати (до 1.17 — звична річ; у 1.17 і 1.18 у fmu-v6x він є, а немає вже `RC_PORT_CONFIG`).
  - Що зробити: `rc_input` на UART або своя збірка через `boardconfig`.
- **Симптом:** мотор не крутиться в тесті Actuators, решта крутяться
  - Можлива причина: вихід не призначено Motor N або DShot стоїть на MAIN через IO.
  - Що зробити: `PWM_AUX_FUNCn` = 10x, протокол на групу AUX.
- **Симптом:** при армі один мотор не запускається або стартує пізніше
  - Можлива причина: PWM ESC без калібрування, min 1100 мкс нижче точки старту.
  - Що зробити: калібрування ESC у Power (USB, без пропів) або підняти minimum, поки мотор не почне ледве крутитися.
- **Симптом:** апарат одразу перевертається на зльоті
  - Можлива причина: порядок моторів або напрямок не збігаються з `CA_ROTOR*`, пропи переплутано.
  - Що зробити: повторити тест моторів за таблицею, звірити CW/CCW.
  - Наслідки: зламані пропи, ризик для людей поруч.
- **Симптом:** у польоті «Low battery», хоча АКБ повна; або навпаки — сідає на 3.3 В/ел без попередження
  - Можлива причина: не відкалібровано `BAT1_V_DIV`, не задано `BAT1_N_CELLS`, `COM_LOW_BAT_ACT` = 0.
  - Що зробити: калібрування за мультиметром, пороги, дія 3.
  - Що видно в лозі: `battery_status.voltage_v` розходиться з мультиметром на сталий відсоток.
- **Симптом:** мА·год у лозі на 7–10 % менше, ніж залив зарядний пристрій
  - Можлива причина: `BAT1_A_PER_V` від іншого силового модуля.
  - Що зробити: помножити на мА·год_зарядка / мА·год_лог, перевірити ще одним польотом.
- **Симптом:** після втрати RC апарат 5 с висить і лише потім іде додому
  - Можлива причина: це норма — Hold на `COM_FAIL_ACT_T`.
  - Що зробити: враховувати при плануванні дистанції; зменшувати затримку свідомо.
- **Симптом:** `failure rc_signal off` у SITL відповідає «Timeout waiting for ack» (1.15–1.17) або «Result: 3» (1.18)
  - Можлива причина: ця ін'єкція в симуляторах не обробляється (відповідь знято на 1.15.4; у вихідному коді 1.17 обробника теж немає, а в 1.18 `failure_injection_manager` повідомляє, що вона не підтримується).
  - Що зробити: імітувати втрату, припинивши `MANUAL_CONTROL` (джойстик QGC або скрипт).

## references
- PX4 User Guide v1.18 — Actuator Configuration and Testing | https://docs.px4.io/v1.18/en/config/actuators.html | primary | A
- PX4 User Guide v1.18 — ESC Calibration | https://docs.px4.io/v1.18/en/advanced_config/esc_calibration.html | primary | A
- PX4 User Guide v1.18 — Battery Estimation Tuning | https://docs.px4.io/v1.18/en/config/battery.html | primary | A
- PX4 User Guide v1.18 — Serial Port Configuration | https://docs.px4.io/v1.18/en/peripherals/serial_configuration.html | primary | A
- PX4 User Guide v1.18 — CRSF Telemetry (TBS Crossfire / ExpressLRS) | https://docs.px4.io/v1.18/en/telemetry/crsf_telemetry.html | primary | A
- PX4 User Guide v1.18 — DShot ESCs | https://docs.px4.io/v1.18/en/peripherals/dshot.html | primary | A
- PX4 User Guide v1.15 — Safety Configuration (Failsafes) | https://docs.px4.io/v1.15/en/config/safety.html | primary | A
- PX4 User Guide v1.18 — System Failure Injection | https://docs.px4.io/v1.18/en/debug/failure_injection.html | primary | A
- PX4 User Guide v1.18 — Multicopter Auto-Tuning | https://docs.px4.io/v1.18/en/config/autotune_mc.html | primary | A
- PX4 User Guide v1.18 — Simulation-In-Hardware (SIH) | https://docs.px4.io/v1.18/en/sim_sih/ | primary | A
- PX4-Autopilot v1.17.0 — analog_battery.cpp (V_DIV, A_PER_V) | https://github.com/PX4/PX4-Autopilot/blob/v1.17.0/src/modules/battery_status/analog_battery.cpp | primary | A
- PX4-Autopilot v1.17.0 — battery.cpp (state of charge) | https://github.com/PX4/PX4-Autopilot/blob/v1.17.0/src/lib/battery/battery.cpp | primary | A
- QGroundControl User Guide — Power Setup | https://docs.qgroundcontrol.com/Stable_V4.3/en/qgc-user-guide/setup_view/power.html | primary | A
- PX4 User Guide v1.18 — Radio Control Systems | https://docs.px4.io/v1.18/en/getting_started/rc_transmitter_receiver.html | primary | B

## checklist
- Збірка SITL працює, QGC підключено
- Геометрія `CA_ROTOR*` і тест моторів збігаються з рамою
- Порти звільнено і призначено через `*_CONFIG`, перезавантаження зроблено
- ELRS на UART, канали рухаються в Radio, калібрування радіо зроблено
- DShot на FMU-виходах або PWM ESC відкалібровано
- `BAT1_V_DIV` і `BAT1_A_PER_V` відкалібровано за мультиметром і зарядним пристроєм
- RC loss і low battery перевірено в SITL і на столі
- Перше зависання в Position записано, лог у Flight Review, `.params` збережено

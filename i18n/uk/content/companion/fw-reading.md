---
id: fw-reading
title: "Як читати вихідний код прошивки: Betaflight і ArduPilot"
level: L4
readingTime: 45 хв
firmware: Betaflight 2025.12 (звірено з 2025.12.5 і 2026.6.2) · ArduPilot 4.7 (звірено з 4.7.3)
status: published
added: 2026-11-08
tags:
  - вихідний код
  - Betaflight
  - ArduPilot
  - SITL
  - патч
related:
  - bf-custom
  - emb-basics
  - ctl-theory
  - ap-sitl
next:
  - eng-ci-configs
source: i18n/en/content/companion/fw-reading.md
source_hash: c707bc5dcc97
---

## summary
Документація описує, що параметр «робить»; лише код показує, що він робить **насправді** — з порядком операцій, обмеженнями й побічними ефектами. Модуль учить орієнтуватися у двох великих кодових базах, не читаючи всього: як знайти шлях від гіроскопа до моторів, де живуть PID і фільтри, як звірити реалізацію з теорією (і знайти розбіжності), і як внести мінімальну зміну, зібрати й перевірити в SITL — не торкаючись реального апарата. Лабораторна: патч і сторінка розбору у твоєму репозиторії.

## theory
### Інструменти читання
`git clone` + `grep -rn`/`rg` + редактор із переходом до визначення (VS Code з clangd або просто `rg "pidController\("`). Для прошивок на C/C++ головний прийом — іти від **точки входу планувальника** вниз за викликами, а від **параметра** (його імені в коді) — до місця використання. `git blame`/`git log -S "ім'я"` показує, коли й навіщо рядок додали — коментар до PR часто пояснює більше, ніж вікі.

### Betaflight: шлях gyro → PID → mixer
Репозиторій `betaflight/betaflight`, код у `src/main/`:

1. **Планувальник**: `scheduler/scheduler.c` — вибирає задачі з таблиці `fc/tasks.c`. Задача `TASK_GYRO` (`taskGyroSample`) і `TASK_FILTER`/`TASK_PID` (`taskMainPidLoop` у `fc/core.c`).
2. **Гіроскоп**: `sensors/gyro.c` — `gyroUpdate()` читає драйвер (`drivers/accgyro/accgyro_spi_icm426xx.c` та ін., через DMA), LPF2 (`common/filter.c`: PT1/PT2/PT3/biquad) застосовується ще на частоті гіроскопа, далі `gyroFiltering()` (`sensors/gyro_filter_impl.c`) застосовує ланцюжок: RPM-notch (`flight/rpm_filter.c`), статичні notch 1 і 2, LPF1 і останнім динамічний notch (`flight/dyn_notch_filter.c`). Порядок фільтрів — саме тут, і з конфігуратора він не очевидний.
3. **PID**: `flight/pid.c` — `pidController()`: для кожної осі похибка = setpoint − gyro, P, I з anti-windup та iterm_relax, D на відфільтрованому гіроскопі (D-LPF, D max: `d_max_*` у 2025.12, `d_min_*` у 4.5), feedforward (`flight/pid_init.c`, `fc/rc.c` — FF рахується з похідної setpoint з інтерполяцією/згладжуванням), TPA, anti-gravity, `pidSum` у `pidData[axis].Sum`.
4. **Мікшер**: `flight/mixer.c` — `mixTable()`: pidSum по осях × матриця мікшера (`mixer_init.c`/`mixer_tricopter.c`) + газ → мотори, `airmode`, обмеження (`mixer_type`: LEGACY/LINEAR/DYNAMIC/EZLANDING), idle (`motor_idle`, до 2025.12 — `dshot_idle_value`), `motorOutputLimit`.
5. **Вивід**: `drivers/dshot.c` (кодування кадру), `drivers/pwm_output.c`; платформна частина на поточному master — `src/platform/STM32/dshot_bitbang.c`, `src/platform/common/stm32/dshot_dpwm.c`, `pwm_output_dshot_shared.c` — формування кадрів DShot через таймер+DMA; декодування eRPM bidirectional DShot — `drivers/dshot_bitbang_decode.c` (у 4.5 `dshot_dpwm.c` лежав у `src/main/drivers/`).
6. **Blackbox**: `blackbox/blackbox.c` — що і як логується (таблиця полів `blackboxMainFields[]` у тому ж файлі).

Перевірка на теорію: у `pid.c` знайти, як рахується D — `-(gyroRateDterm[axis] - previousGyroRateDterm[axis]) * pidFrequency`, де `gyroRateDterm` — гіроскоп, уже пропущений через D-notch і D-LPF1/LPF2 (фільтри стоять до диференціювання), далі множення на `pidCoefficient[axis].Kd` і `dMinFactor` (у 4.5; з 2025.12 — `dMaxMultiplier`): D береться від **гіроскопа**, а не від похибки (немає «derivative kick» під час руху стіка), а масштаб коефіцієнта — константи в `pid.h`, що застосовуються в `pid_init.c` (`PTERM_SCALE`, `ITERM_SCALE`, `DTERM_SCALE`: звідси «безрозмірні» значення в конфігураторі).

### ArduPilot: шлях IMU → rate → motors
Репозиторій `ArduPilot/ardupilot`, тип апарата в `ArduCopter/`, бібліотеки в `libraries/`:

{{diagram:ardupilot-fast-loop|Швидкий цикл ArduCopter (fast loop): задачі, які планувальник викликає кожного такту, і повільні задачі з власною частотою.}}

1. **Планувальник**: `ArduCopter/Copter.cpp` — таблиця `scheduler_tasks[]`: `FAST_TASK_CLASS(AP_InertialSensor, &copter.ins, update)` → `FAST_TASK(run_rate_controller_main)` → `FAST_TASK(motors_output_main)` → `FAST_TASK(read_AHRS)` → … → `FAST_TASK(update_flight_mode)`; повільні задачі `SCHED_TASK(rc_loop, 250, 130, 3)` з частотою, бюджетом (мкс) і пріоритетом. Нові версії вміють виділений rate-потік (`ArduCopter/rate_thread.cpp`, `FSTRATE_ENABLE`) на частоті гіроскопа.
2. **IMU і фільтри**: `libraries/AP_InertialSensor/` — `AP_InertialSensor.cpp` (`update()`), backend-драйвери (`AP_InertialSensor_Invensensev3.cpp`), гармонічний notch `libraries/Filter/HarmonicNotchFilter.cpp`, LPF `Filter/LowPassFilter2p.cpp`.
3. **Rate-контур**: `ArduCopter/Attitude.cpp` — `run_rate_controller_main()` → `attitude_control->rate_controller_run()` у `libraries/AC_AttitudeControl/AC_AttitudeControl_Multi.cpp`: для кожної осі `_motors.set_roll(get_rate_roll_pid().update_all(target, gyro, dt, _motors.limit.roll, …))` у `libraries/AC_PID/AC_PID.cpp` (P, I з limit, D з фільтром `FLTD`, FF, похибка через `FLTE`, ціль через `FLTT`) → `_motors.set_roll(...)`.
4. **Angle-контур**: `AC_AttitudeControl.cpp` — `input_euler_angle_roll_pitch_euler_rate_yaw_rad()` та ін. → кватерніонна похибка → `rate_target_ang_vel` з `ATC_ANG_*_P` і обмеженнями прискорення (`ATC_ACC_*_MAX`, до 4.7 — `ATC_ACCEL_*_MAX`) — реалізація input shaping.
5. **Мотори**: `ArduCopter/motors.cpp` `motors_output_main()` → `libraries/AP_Motors/AP_MotorsMulticopter.cpp` `output()` (фільтр газу, lift_max за напругою АКБ, spool-логіка) → `AP_MotorsMatrix.cpp` `output_armed_stabilizing()` (розподіл roll/pitch/yaw/throttle за матрицею з пріоритетом і `MOT_YAW_HEADROOM`) → `output_to_motors()` → `SRV_Channel`/`AP_HAL` RCOutput (DShot/PWM).
6. **EKF**: `libraries/AP_NavEKF3/` — `AP_NavEKF3_core.cpp` (`UpdateFilter`), по файлу на тип вимірювань (`*_PosVelFusion.cpp`, `*_MagFusion.cpp`, `*_OptFlowFusion.cpp`), джерела в `AP_NavEKF/AP_NavEKF_Source.cpp`.
7. **Параметри**: `ArduCopter/Parameters.cpp` і `*_Params.cpp` у бібліотеках — блоки `// @Param:` з описом, діапазоном і `@Values` — це джерело вікі параметрів.

Перевірка на теорію: в `AC_PID::update_all()` побачити, що D — похідна похибки (уже згладженої `FLTE`), пропущена через фільтр `FLTD`, а не похідна сирого гіроскопа; що I обмежується `IMAX` і не накопичується при `limit` (насичення моторів) — це anti-windup; `AP_MotorsMatrix::output_armed_stabilizing()` — порядок: спершу roll/pitch, потім yaw — скільки вміщається (`MOT_YAW_HEADROOM` — гарантований мінімум), і лише потім добирається throttle, що вміщається в залишок діапазону.

{{diagram:fw-gyro-motor-paths|Той самий шлях гіроскоп → мотори у двох кодових базах із файлом на кожному кроці; виділено PID: D від гіроскопа в Betaflight і від похибки через FLTD в ArduPilot.}}

### Мінімальний патч і SITL
Betaflight: `make SITL` збирає прошивку під Linux (`obj/main/betaflight_SITL.elf`), з'єднується із симулятором (RealFlight/gazebo через UDP) або просто дає під'єднатися конфігуратором через TCP: зміни в логіці CLI/параметрів перевіряються без заліза; для PID-логіки — юніт-тести в `src/test/unit/` (`make test` — gtest), наприклад `pid_unittest.cc`.
ArduPilot:
- `Tools/autotest/sim_vehicle.py -v ArduCopter --console --map` збирає й запускає SITL
- патч → перезбирання → політ у SITL → лог
- автотести `Tools/autotest/arducopter.py` (`./Tools/autotest/autotest.py build.Copter test.Copter.<Test>`)

Мінімальна зміна для лабораторної (безпечна, перевірювана): додати GCS-повідомлення/поле логу (ArduPilot `gcs().send_text(MAV_SEVERITY_INFO, ...)` за подією; Betaflight — новий режим `DEBUG_` зі своїм значенням) або змінити обмеження/типове значення параметра й побачити ефект у SITL.

### Місце в системі

- **Отримує:** модель планувальника, переривань і DMA (`emb-basics`); теорію, з якою звіряють код (`ctl-theory`); SITL для перевірки патча (`ap-sitl`).
- **Віддає:** порядок фільтрів і місце D-складової в коді — налаштуванню (`bf-filters`, `ap-tuning`); логіку мікшера й пріоритет осей — розподілу керування (`ctl-allocation`); основу для власної збірки (`bf-custom`).
- **Якщо помилитися тут:** висновок «D рахується від гіроскопа» перенесено з Betaflight на ArduPilot, де D береться від похибки через `FLTD` → хибно читаєш дію фільтрів під час налаштування (`ap-tuning`). Патч перевірено лише збиранням, без польоту в SITL → регресія спливає в повітрі; автотест на кожен PR — `eng-ci-configs`.

## practice
> **Паспорт лабораторної**
> - **Мета:** знайти в коді двох прошивок шлях gyro → фільтри → PID → mixer → output, відповісти за кодом на чотири запитання звіряння з цитатами, зібрати й перевірити в SITL мінімальний патч і написати сторінку розбору
> - **Обладнання та ПЗ:** вихідний код Betaflight і ArduPilot (git, `git grep`), збирання SITL (`./waf configure --board sitl && ./waf copter`, `make TARGET=SITL`), MAVProxy
> - **Вихідні дані:** немає; вихідний код на поточному master, посилання — на конкретний коміт
> - **Кроки:** 1–2 — читання коду (карта викликів, звіряння з теорією); 3 — SITL (патч, збирання, перевірка); 4 — сторінка розбору у твоєму репозиторії
> - **Очікуваний результат:** карта викликів «файл → функція → що робить»; чотири відповіді з цитатами коду й посиланнями на коміт; `git diff` патча, команда збирання, рядок із консолі або поле логу; що не вдалося
> - **Критерії зарахування:** карта на 6–10 рядків; відповіді з цитатами по 2–5 рядків; патч (зазвичай 1–10 рядків) зібрано, і твій рядок видно в консолі MAVProxy під час старту SITL; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** висновок «D від гіроскопа» перенесено з Betaflight на ArduPilot; відповідь без цитати й посилання на коміт — переказ вікі; патч не впливає на поведінку — змінено не той шлях або значення перевизначене параметром; рядка немає — запущено не ту збірку
> - **Безпека:** робота без заліза — ризиків немає

### Крок 1. Карта викликів
Для однієї прошивки — список файлів і функцій шляху gyro → фільтри → PID → mixer → output із посиланнями (шлях + рядок/функція на поточному master). Для другої — лише файли.

### Крок 2. Звіряння з теорією
Відповісти за кодом із цитатами: звідки береться D (похибка чи гіроскоп)? де anti-windup? у якому порядку застосовуються фільтри гіроскопа? як обмежується вихід мікшера при насиченні?

### Крок 3. Патч
Вибрати мінімальну зміну; гілка; збирання SITL; перевірка (повідомлення в консолі / поле в лозі / поведінка); `git diff` — на сторінку розбору.

### Крок 4. Сторінка розбору
Сторінка у твоєму репозиторії, для себе через пів року: карта, відповіді на звіряння, diff, як перевірялося, що не вдалося.

### Як шукати в коді, а не гортати
- `git grep -n "pidController\|mixTable" src/main/flight/` (Betaflight) або `git grep -n "rate_controller_run" ArduCopter libraries/AC_AttitudeControl` (ArduPilot) знаходить точки входу швидше за будь-який зміст.
- Посилання на сторінці розбору — на конкретний коміт, а не на `master`: `https://github.com/<org>/<repo>/blob/<sha>/<path>#L<n>`. За місяць `master` поїде далі, а посилання на коміт лишиться правильним.
- На запитання «звідки береться D» відповідай цитатою з коду: диференціюється похибка (уставка мінус гіроскоп) чи лише гіроскоп. Від цього залежить, чи смикається апарат під час різкого руху стіка.

### Приклад мінімального патча
Найбезпечніший патч — повідомлення під час старту або нове поле в лозі. Воно нічого не змінює в керуванні, зате доводить, що твоя збірка справді та, що запущена. ArduPilot: рядок `gcs().send_text(MAV_SEVERITY_INFO, "my build: hello");` в ініціалізації Copter, збирання `./waf configure --board sitl && ./waf copter`, запуск SITL. Повідомлення видно в консолі MAVProxy. Betaflight: збирання `make TARGET=SITL`, твій рядок у виводі під час старту.

### Що має вийти і що записати
- Карта викликів: 6–10 рядків «файл → функція → що робить», у порядку проходження даних від гіроскопа до виходу.
- Відповіді на чотири запитання звіряння, кожна з цитатою коду (2–5 рядків) і посиланням на коміт.
- `git diff` патча (зазвичай 1–10 рядків), команда збирання, доказ роботи: рядок із консолі або поле з логу.
- Що не вдалося — чесний пункт сторінки розбору, а не провал.

Самоперевірка: лабораторну виконано, коли шлях gyro → PID → mixer знайдено в коді з посиланнями на файли й коміт, мінімальний патч зібрано й перевірено в SITL із доказом із консолі чи логу, а сторінка розбору у твоєму репозиторії містить карту на 6–10 рядків, чотири відповіді на звіряння з цитатами коду і diff.

**Еталон для самоперевірки.** Відповіді на звіряння порівняй із розбором у теорії. Betaflight: D рахується від гіроскопа, що вже пройшов D-notch і D-LPF (`gyroRateDterm` у `pid.c`), а не від похибки; порядок фільтрів гіроскопа: LPF2 — ще на частоті гіроскопа в `gyroUpdate()`, далі в `gyroFiltering()` (`sensors/gyro_filter_impl.c`) — RPM-notch, статичні notch 1 і 2, LPF1 і останнім динамічний notch. ArduPilot: в `AC_PID::update_all()` D береться від похибки через `FLTD`, I обмежений `IMAX` і не накопичується при `limit` — це anti-windup; в `AP_MotorsMatrix::output_armed_stabilizing()` при насиченні спершу йдуть roll/pitch, потім yaw — скільки вміщається, і лише потім throttle. Часта помилка №1: висновок «D від гіроскопа» перенесено з Betaflight на ArduPilot. Часта помилка №2: відповідь без цитати коду й посилання на коміт — це переказ вікі, звірити його нема з чим. Патч перевірено, якщо твій рядок видно в консолі MAVProxy під час старту SITL; рядка немає — запущено не ту збірку.

## diagnostics
- **Симптом:** не знаходжу, де використовується параметр
  - Можлива причина: ім'я в коді відрізняється від імені в GUI (Betaflight: `pidProfile()->pid[PID_ROLL].D`; ArduPilot: `_pid_rate_roll` з `ATC_RAT_RLL_*`).
  - Що зробити: шукати за `@Param`/`PG_REGISTER`/`parameter_names.h`, далі за полем структури.
- **Симптом:** збирання SITL падає
  - Можлива причина: не ті залежності/тулчейн.
  - Що зробити: `Tools/environment_install/install-prereqs-ubuntu.sh` (ArduPilot), `make arm_sdk_install`/`make SITL` за README Betaflight.
- **Симптом:** патч не впливає на поведінку в SITL
  - Можлива причина: змінено не той шлях (інший контролер/режим) або значення перевизначене параметром.
  - Що зробити: `printf`/send_text у точці зміни, перевірити, що код виконується.
- **Симптом:** «теорія не сходиться» з кодом
  - Можлива причина: це нормально — масштаби, фільтри, порядок операцій; іноді — баг.
  - Що зробити: записати розбіжність на сторінку розбору з цитатою; якщо підозрюєш баг — issue з відтворенням у SITL.

## references
- Betaflight — source tree (src/main) | https://github.com/betaflight/betaflight/tree/master/src/main | primary | A
- ArduPilot — ArduCopter scheduler and attitude control sources | https://github.com/ArduPilot/ardupilot/tree/master/ArduCopter | primary | A
- ArduPilot — Developer docs: SITL setup and autotest | https://ardupilot.org/dev/docs/sitl-simulator-software-in-the-loop.html | primary | A

## checklist
- Знайшов шлях gyro → PID → mixer у Betaflight і ArduPilot з файлами
- Звірив реалізацію D-term і anti-windup з теорією за кодом
- Знаю порядок фільтрів гіроскопа за кодом, а не за вікі
- Зібрав SITL і перевірив мінімальний патч
- Сторінка розбору з diff і посиланнями лежить у моєму репозиторії

---
id: bf-features-tour
title: "Решта режимів і функцій Betaflight: turtle, launch control, 3D, acro trainer, Angle/Horizon, dynamic idle, camera control"
level: L2
readingTime: 55 хв
firmware: Betaflight 2025.12 (звірено з 2025.12.5); лабораторну знято на вихідному коді 4.5.x (гілка 4.5-maintenance, 7dcc851; version.h 4.5.6, останній випуск 4.5.5)
status: published
added: 2026-11-15
tags:
  - Betaflight
  - режими
  - turtle mode
  - dynamic idle
  - Angle
  - Horizon
  - launch control
  - 3D
related:
  - bf-modes-osd
  - bf-arming-safety
  - bf-pid-reg-in-bf
  - bf-pid
  - bf-rpm-filter
  - bf-rates-rc
  - f-esc-firmware
  - bf-setup-scratch
  - bf-adjustments
  - bf-ports
  - bf-cli
  - bf-led-buzzer
next:
  - bf-blackbox
source: i18n/en/content/betaflight/bf-features-tour.md
source_hash: 07fc247628ce
---

## summary
Довідник із режимів і функцій Betaflight 2025.12 за межами базового налаштування: turtle mode, launch control, 3D, acro trainer, Angle і Horizon (редакція 4.5, у 2025.12 та сама), dynamic idle і `MOTOR_STOP`, camera control, PARALYZE і USER1–4. Для кожної функції: що робить код (файл і функція), змінні з типовими значеннями й діапазонами, коли вмикати, пастки. Є таблиця всіх режимів із `permanentId` для `aux` і зведена таблиця `set`-змінних. Лабораторна на Python повторює математику прошивки: закон Angle і сила Horizon, регулятор dynamic idle на синтетичних обертах, виходи моторів у turtle. На залізі: turtle на траві, launch control на землі, 3D спочатку без пропів.

## theory
### Режими: таблиця `permanentId` для `aux`
Формат `aux` (`cli/cli.c`, однаковий у 4.5 і 2025.12): `aux <слот 0–19> <permanentId> <AUX-канал, 0 = AUX1> <початок> <кінець> <логіка 0 OR / 1 AND> <пов'язаний режим>`. Друге поле береться з `msp/msp_box.c`, не з `rc_modes.h`. Вкладка Modes показує лише режими, дозволені `initActiveBoxIds()`: немає режиму — не виконано умову з правої колонки.

| id | Режим | Що робить | Коли видно |
|---|---|---|---|
| 0 / 1 / 2 | ARM / ANGLE / HORIZON | арм; самовирівнювання; змішаний режим (нижче) | ARM завжди; ANGLE і HORIZON за наявності акселерометра |
| 4 | ANTI GRAVITY | вмикає anti-gravity тумблером | лише якщо `feature ANTI_GRAVITY` вимкнено (типово її ввімкнено) |
| 5 / 6 / 7 | MAG / HEADFREE / HEADADJ | утримання курсу; керування відносно пілота; новий «ніс» для headfree | MAG за наявності компаса; 6 і 7 за наявності акселерометра |
| 8 | CAMSTAB | стабілізація сервопідвісу | `feature SERVO_TILT` |
| 12 | PASSTHRU | ручне керування сервами | лише літакові міксери |
| 13 / 52 | BEEPER / BEEPER MUTE | увімкнути пищалку (пошук у траві) / заглушити її | завжди |
| 15 | LEDLOW | гасить LED-стрічку (`ledStripDisable()`) | `feature LED_STRIP` |
| 17 | CALIB | калібрування акселерометра в польоті | `feature INFLIGHT_ACC_CAL` |
| 19 | OSD DISABLE | ховає OSD | завжди |
| 20 | TELEMETRY | телеметрія працює лише при ввімкненому тумблері | `feature TELEMETRY` |
| 23–25 | SERVO1–3 | сервовиходи літака | `mixer CUSTOMAIRPLANE` |
| 26 / 31 | BLACKBOX / BLACKBOX ERASE | лог лише за тумблером / стирання флеш | завжди; 31 за наявності бортової флеш |
| 27 | FAILSAFE | тест failsafe тумблером | завжди |
| 28 | AIR MODE | airmode тумблером | лише якщо `feature AIRMODE` вимкнено |
| 29 | 3D DISABLE (у 4.5 — «3D DISABLE / SWITCH») | 3D: вимкнути реверс або реверс на тумблері (нижче) | `feature 3D` |
| 30 | FPV ANGLE MIX | змішування рискання і крену під нахил камери `fpv_mix_degrees` | за наявності акселерометра |
| 32–34 | CAMERA CONTROL 1–3 | кнопки камери за RunCam Device Protocol (нижче) | завжди (`USE_RCDEVICE`) |
| 35 | FLIP OVER AFTER CRASH | turtle mode | лише якщо вибрано DShot |
| 36 | PREARM | другий ключ арму (bf-arming-safety) | завжди |
| 37 | GPS BEEP SATELLITE COUNT | пищалка рахує супутники | `feature GPS` |
| 39 / 48 | VTX PIT MODE / VTX CONTROL DISABLE | піт-режим VTX / заборона змінювати VTX з OSD | за підтримки VTX у збірці |
| 40–43 | USER1–4 | перемикають піни PINIO (живлення VTX, камери, BT-модуля) | лише якщо `pinio_box` посилається на 40–43 |
| 44 | PID AUDIO | звук стану PID | лише у збірках із `USE_PID_AUDIO` |
| 45 | PARALYZE | «паралізувати» апарат до перезавантаження (нижче) | завжди |
| 46 | GPS RESCUE | повернення додому (bf-failsafe) | `feature GPS`, не 3D, не літак |
| 47 | ACRO TRAINER | обмеження кута в ACRO (нижче) | акселерометр і опція збірки ACRO_TRAINER |
| 49 | LAUNCH CONTROL | старт з упору (нижче) | завжди (`USE_LAUNCH_CONTROL` у стандартних збірках) |
| 50 | MSP OVERRIDE | підміна каналів по MSP | `msp_override_channels_mask` ≠ 0 |
| 51 | STICK COMMANDS DISABLE | заборона стік-команд (арм стіками, збереження, меню камери) | завжди |
| 53 | READY | напис READY в OSD до арму (для гонок) | завжди |
| 54 | LAP TIMER RESET | скидання GPS-таймера кола | збірки з `USE_GPS_LAP_TIMER` |

Номери 0–54 у 4.5 і 2025.12 ті самі. У 2025.12 додано id 3 ALTHOLD (утримання висоти), id 11 POS HOLD (утримання позиції за GPS) та id 55 CHIRP (генератор чирпу, `ctl-sysid`) — кожен видно лише з відповідною опцією збірки; у 4.5 цих номерів немає. Увімкнені ALTHOLD і POS HOLD забороняють арм (прапорці `ALT_HOLD_SW`, `POS_HOLD_SW`). USER1–4 стоять на 40–43, ім'я задається через `box_user_N_name` (до 16 символів, є і в 4.5).

{{lesson:bf-led-buzzer|BEEPER, BEEPER MUTE і LEDLOW із цієї таблиці: умови пищалки за вихідним кодом, `rxfail` для самоввімкнення BEEPER і маяк моторів.}}

**PARALYZE (45)** — «липкий» режим (`fc/rc_modes.c`). Він стає готовим до спрацювання, лише якщо тумблер хоч раз був вимкнений пізніше ніж через 5 с від старту (`STICKY_MODE_BOOT_DELAY_US`): увімкнений на старті тумблер нічого не робить. Після спрацювання прапорець `PARALYZE` забороняє арм, а без арму вимкнено стік-команди, підлаштування і меню OSD. Знімається лише перезавантаженням. У повітрі не дизармить. Призначення — гонки: розбитий апарат не заармлять випадково, поки несуть із траси.

**USER1–4 і PINIO.** Пін PINIO на багатьох платах комутує живлення VTX або камери. Зв'язка: `set pinio_box = 40,255,255,255` (PINIO1 слідує за USER1, 255 — не призначено), потім `aux` з id 40. `pinio_config` (1 — вихід, +128 — інверсія) задано в target плати.

### Turtle mode (FLIP OVER AFTER CRASH)
Апарат на спині, мотори крутяться назад, стік вибирає, який бік штовхає. Код 2025.12: `tryArm()` і `updateArmingStatus()` у `fc/core.c`, `applyCrashFlipModeToMotors()` у `flight/mixer.c` (у 4.5 — `applyFlipOverAfterCrashModeToMotors()`; алгоритм там інший, його розібрано в кроці 3 практики).

- **Вимоги.** Режим видно лише при DShot. При армі з режимом FC шле всім ESC DShot-команду 21 `SPIN_DIRECTION_REVERSED`, при дизармі — 20 `SPIN_DIRECTION_NORMAL`: прошивка ESC має їх виконувати (Bluejay, BLHeli_32, AM32 — перевір на столі). Двонапрямлений DShot не потрібен. При `feature 3D` команди не шлються, міксер просто бере зворотну половину діапазону.
- **Вхід.** Спочатку тумблер turtle, потім ARM. Прапорці `ANGLE` і `GPS` при ввімкненому режимі не ставляться. OSD: до арму `CRASHFLIP SW`, після — `>CRASH FLIP<` (у 4.5 — `CRASH FLIP SWITCH` і `> CRASH FLIP <`), пищалка пищить.
- **Вихід.** Дизарм, turtle вимк., знову ARM — це працює в будь-якій версії. У 2025.12 можна й вимкнути тумблер turtle, не чіпаючи ARM: при `crashflip_auto_rearm = OFF` (типове значення) FC дизармиться сам і ставить прапорець `FLIP_SWITCH`, який знімається лише ручним дизармом (опустити ARM), після чого армишся заново; при `crashflip_auto_rearm = ON` апарат залишається в армі, мотори перемикаються на нормальне обертання — пропи закрутяться вперед одразу, руки й обличчя прибери заздалегідь. У 4.5 вимкнений при армі тумблер нічого не змінює: стан скидається лише дизармом. Із забутим тумблером апарат після арму крутить мотори назад і не злетить.
- **Стік.** Крен — пара моторів одного боку, тангаж — передня або задня пара, діагональ (до 30° від бісектриси) — один мотор, домінує рискання — діагональна пара. Мотори «іншого боку» стоять або крутяться на `crashflip_motor_percent`. Мертва зона стіка 15 %; вище за неї потужність у 2025.12 дорівнює відхиленню стіка (лінійно, без кривої), вихід менше 2 % діапазону — стоп. У 4.5 була крива `crashflip_expo` (35): x' = (1 − e)·x + e·x³, e = expo/100, і стоп нижче «мінімум + 20» DShot; у 2025.12 `crashflip_expo` видалено.
- **Автозупинка (`crashflip_rate`, з 2025.12).** 0 (типове значення) — вимкнено, мотори тягнуть, поки тримаєш стік. При значенні більше 0 потужність знижується двома множниками: за швидкістю обертання (без послаблення до половини порога `crashflip_rate` × 10 °/с, далі лінійно до нуля на порозі) і, якщо є акселерометр, за пройденим кутом (нуль після повороту приблизно на 90° від початкового положення). Апарат перестає штовхати, коли вже перевертається. У збірці RACE_PRO типові значення інші: `crashflip_rate = 30`, `crashflip_auto_rearm = ON`.
- **Чому гріються мотори.** У turtle `motorRangeMax = motorOutputHigh`: повний стік — повний газ (2047; у 4.5 — 2027 через віднімання мертвої зони). Проп упирається в траву, ротор майже стоїть, проти-ЕРС немає, струм обмежений опором обмотки. Таймера немає ні в 4.5, ні у 2025.12 (при `crashflip_rate = 0`). Правило: поштовхи по 0.5–1 с; не перевернувся за 3 спроби — іди пішки.
- Runaway takeoff у turtle не перевіряється, а арм у turtle знову вмикає захист для наступного зльоту.

Перенесення налаштувань із 4.5: рядок `set crashflip_expo = …` зі старого `diff` 2025.12 не прийме (`INVALID NAME`); `crashflip_motor_percent` переноситься як є.

### Launch control
Гоночний старт: апарат стоїть на батареї або стенді, нахилений уперед і тримає кут до газу. Код: `canUseLaunchControl()` і `processRx()` у `fc/core.c`, `applyLaunchControl()` у `flight/pid.c`.

- **Умови.** Режим 49 увімкнено **в момент арму**, арм тумблером, режим ACRO, немає `feature 3D`, а при `MOTOR_STOP` — ще й airmode. Поки launch активний, airmode вважається ввімкненим.
- **Що робить PID.** Стік задає швидкість 100 °/с·2·x при ході, обмеженому ±50 % (у `NORMAL` і `FULL` — за всіма трьома осями, у `PITCHONLY` — лише тангаж): 100 °/с досягається на половині ходу і не залежить від твоїх рейтів. Поставив кут — відпустив стік, I тримає позицію з власним коефіцієнтом `launch_control_gain` (40). D і feedforward вимкнено. `NORMAL`: рискання без утримання (I за рисканням обнуляється). `FULL`: рискання теж утримується, I за рисканням обмежено ±50. `PITCHONLY`: працюють лише P та I тангажу, I не йде в мінус, а передні мотори в міксері затиснуто на мінімумі, щоб апарат не сповз зі стенда.
- **Старт.** Газ вище `launch_trigger_throttle_percent` (20 %) — I скидається, launch закінчено, апарат летить у звичайному ACRO. `launch_angle_limit` > 0 (потрібен акселерометр) забороняє нахил уперед більше заданого. За 10° до межі швидкість нахилу плавно падає до 5 °/с.
- **Повтор.** `launch_trigger_allow_reset = ON` — після дизарму перемкни тумблер режиму; `OFF` — лише перезавантаження. До старту арм і дизарм можна повторювати. OSD: `LAUNCH 25` (тангаж), блимає за 10 % до порога.

Типово `launch_control_mode = PITCHONLY` (у 4.5 типове значення було `NORMAL`); решта логіки launch control у 2025.12 не змінювалася.

### 3D (реверсивні мотори)
`feature 3D`: газ у центрі — нуль, униз — тяга назад, угору — вперед. Це **не** двонапрямлений DShot із bf-rpm-filter: потрібен ESC у режимі Bidirectional (3D) (f-esc-firmware). Betaflight сам ESC не перемикає: це роблять у конфігураторі ESC або `dshotprog 255 10 12` (3D_MODE_ON + збереження), якщо прошивка ESC це підтримує.

- **DShot.** Поділ задає протокол (`drivers/dshot.c`): 48–1047 — назад, 1048–2047 — вперед, 0 — стоп. `3d_deadband_low/high`, `3d_neutral`, `3d_limit_low/high` при DShot **не використовуються**: це кінцеві точки для PWM/OneShot (`analogInitEndpoints()` у `drivers/motor.c`). Холостий хід `motor_idle` (до 2025.12 — `dshot_idle_value`) діє в обидва боки.
- **Стік.** `3d_deadband_throttle` (50 мкс) — мертва зона навколо `mid_rc` і «газ унизу» для арму: арм лише при 1451–1549 мкс. У зоні міксер тримає напрямок, з якого стік увійшов. Після зміни напрямку I обнуляється на 250 мс. Дизарм тумблером — миттєво (`processRx`).
- **Режим 29.** `3d_switched_mode = OFF`: режим вимикає реверс, увесь хід стіка — вперед. `ON`: тумблер вибирає напрямок, хід стіка — від нуля до повного газу в цей бік.
- **Що вимикається:** dynamic idle (його код у гілці «не 3D»), `MOTOR_STOP`, launch control, GPS Rescue, команди turtle.

### Acro trainer
ACRO з обмеженням крену і тангажу кутом `acro_trainer_angle_limit` (20°), `applyAcroTrainer()` у `flight/pid.c`. Не діє в ANGLE, HORIZON і GPS Rescue. Потрібен акселерометр і опція збірки ACRO_TRAINER у Cloud Build: без неї немає режиму 47, а `set acro_trainer_*` дає `INVALID NAME`. Кут за межею і стік тягне далі — уставка = (межа − кут)·`acro_trainer_gain`/10 (не більше ±1000 °/с), I обнуляється. До межі кут прогнозується на `acro_trainer_lookahead_ms` (50 мс), вікно пропорційне гіро до 500 °/с, і при виході прогнозу за межу уставка гальмує заздалегідь. Стік у зворотний бік знімає обмеження. Фліп неможливий за побудовою.

### Angle і Horizon (редакція 4.5, діє і у 2025.12)
Код `pidLevel()` і `calcHorizonLevelStrength()` у `flight/pid.c`, коефіцієнти у `flight/pid_init.c`. Закон Angle:

- Ціль = `angle_limit` · setpoint / max_rate, де setpoint — уставка ACRO за твоїми рейтами, max_rate — швидкість на повному стіку. **Форма рейтів задає форму Angle:** при типових значеннях (Actual 7/67/0) пів стіка — 185 із 670 °/с, тобто 16.6°, а не 30° (крок 1 практики).
- Швидкість = (ціль − кут) · `angle_p_gain`/10: 5 °/с на градус при 50. Плюс `angle_feedforward` (50) від руху стіка, згладжений PT3 (`angle_feedforward_smoothing_ms` 80 мс ≈ 2 Гц). Сума проходить PT3 50 Гц і стає уставкою контуру швидкості.
- `angle_earth_ref` (100): рискання в Angle множиться на cos(кута цілі), частина переноситься у крен і тангаж — розворот навколо вертикалі Землі. 0 — стара поведінка.
- `level_race_mode = ON` (типово OFF) — Angle лише за креном, тангаж в ACRO (гоночний «NFE»-режим).

Horizon: уставка = acro·(1 − s) + angle·s, де s = `horizon_level_strength`/100 · (1 − нахил/`horizon_limit_degrees`) · (1 − стік/`horizon_limit_sticks`), множники не менші за 0, нахил — більший із |крен|, |тангаж|. При 75/135/75: горизонт і стік у центрі — s = 0.75; стік 75 % або нахил ≥ 135° — s = 0, чистий ACRO, тому фліп проходить без «боротьби» на спині. Зростання s згладжено PT1 `horizon_delay_ms` (500 мс), спад миттєвий. `horizon_ignore_sticks = ON` прибирає залежність від стіка.

{{diagram:chart-bf-horizon-strength|У Horizon (4.5 і 2025.12) вирівнювання лінійно згасає до нахилу 135° і до 75 % ходу стіка: на пів стіка біля горизонту залишається лише третина сили (0.25 із 0.75), а догори ногами апарат летить як в ACRO.}}

Перейменування 4.4 → 4.5:
- `level_limit` (55, до 90) → `angle_limit` (60; до 85 у 4.5, до 80 у 2025.12)
- `angle_level_strength` → `angle_p_gain`
- `horizon_transition` → `horizon_limit_sticks`
- `horizon_tilt_effect` і `horizon_tilt_expert_mode` → `horizon_limit_degrees`
- `roll_level_expo`/`pitch_level_expo` видалено, їхню роль відіграють рейти
Старий `diff all` із 4.4 ці рядки не застосує. У 2025.12 додано `angle_pitch_offset` (лише у збірці WING), а в режимі POS HOLD кут, запитаний стіком, обмежено половиною `ap_max_angle`.

Ще одна функція з цієї групи (з'явилася в 4.5) — EZ landing: при `mixer_type = EZLANDING` міксер обмежує «підйом газу заради PID» (те, що робить airmode) при малому газі, стіках біля центру й малій швидкості за GPS. Пороги — `ez_landing_threshold/limit/speed` (25/15/50). Апарат менше підстрибує під час посадки. Без цього типу міксера змінні нічого не роблять.

### Dynamic idle і MOTOR_STOP
Без dynamic idle нижня межа мотора — `motor_idle` (550 = 5.5 % діапазону DShot; до 2025.12 — `dshot_idle_value`), оберти не контролюються: у плоскому падінні потік знизу гальмує пропи до порога desync. Dynamic idle (`calculateThrottleAndCurrentMotorEndpoints()` у `mixer.c`) читає оберти найповільнішого мотора по двонапрямленому DShot і регулятором PID піднімає **нижню межу всіх моторів**:

- ціль: `dyn_idle_min_rpm` × 100 об/хв (30 → 3000 об/хв = 50 об/с), типово 0 — вимкнено;
- P = похибка (об/с) · `dyn_idle_p_gain` · 0.00015, I = Σ похибка · `dyn_idle_i_gain` · 0.01 · dT (униз I спускається повільно: похибку обмежено −0.1 об/с), D — від згладжених (~20 мс) обертів із коефіцієнтом `dyn_idle_d_gain` · 3·10⁻⁷ · f_PID;
- надбавку обмежено `dyn_idle_max_increase` (150 = 15 %) після першого підйому газу вище порога airmode, а до нього, тобто на землі, — значенням `motor_idle` (550 = 5.5 %). У 4.5 межу на землі задавала окрема змінна `dyn_idle_start_increase` (50 = 5 %), у 2025.12 її немає;
- при ввімкненому dynamic idle `motor_idle` як нижня межа **не діє**: нижня межа стає 48 (0 %) плюс надбавка, а газ не опускається нижче 1 %. У 2025.12 `motor_idle` при цьому залишається межею надбавки на землі (пункт вище), у 4.5 `dshot_idle_value` ігнорувався повністю;
- потрібні `dshot_bidir = ON` і `motor_poles`. Без телеметрії `mixerInitProfile()` мовчки обнуляє ціль: помилки немає, функції теж немає. У 3D функція не працює;
- усі `dyn_idle_*` зберігаються у профілі PID: в іншому профілі може бути 0.

Документація радить 30–40 для 5″. Перед увімкненням dynamic idle на вупах спочатку підбери `motor_idle` так, щоб мотори впевнено стартували (коментар у `mixer_init.c` 2025.12).

{{diagram:chart-bf-dyn-idle|Регулятор із mixer.c на синтетичному моторі: зі статичним idle 5.5 % найповільніший мотор у плоскому падінні просідає до 2100 об/хв, dynamic idle додає 6.3 % тяги і тримає 3000; на землі той самий регулятор опускає холостий хід із 6100 до 3000 об/хв.}}

{{lesson:bf-pid-reg-in-bf|Dynamic idle у загальному тракті газу поруч із `thrust_linear`, `vbat_sag_compensation`, TPA й anti-gravity — із формулами з `mixer.c` і `pid.c` та розрахунковою лабораторною.}}

**`feature MOTOR_STOP`**: мотори стоять при газі нижче `min_check`, але лише без airmode, без 3D і поза GPS Rescue (у 2025.12 також поза ALT HOLD і POS HOLD; `mixTable()`). Airmode типово ввімкнено, тож у більшості `MOTOR_STOP` нічого не робить. З ним пов'язаний `auto_disarm_delay` (bf-arming-safety). У польоті зупинений мотор стартує із затримкою — для фристайлу й гонок це шкідливо.

### Anti-gravity та I-term relax — коротко
**Anti-gravity** (`anti_gravity_gain` 80, 0–250; `anti_gravity_cutoff_hz` 5, 2–50; `anti_gravity_p_gain` 100, 0–250; `feature ANTI_GRAVITY` увімкнено). Похідна газу фільтрується PT2 з акцентом на нижню частину ходу і тимчасово прискорює накопичення I на крені й тангажі, плюс дає надбавку до P при стіках біля центру. Це проти клювка носом при різкому ударі газом. Налаштування і логи — у bf-pid-reg-in-bf.

**I-term relax** (`iterm_relax = RP`, `iterm_relax_type = SETPOINT`, `iterm_relax_cutoff = 15`, 1–50). При швидкому русі стіка накопичення I призупиняється, щоб після фліпа I не «довіз» зайвий кут (bounce-back). Вимикається в launch control і crash recovery. Докладно — у bf-pid-reg-in-bf і bf-pid.

### Camera control: меню камери з пульта
**RunCam Device Protocol** (`io/rcdevice*.c`, завжди у збірці). Камера (RunCam Split, Micro Swift 3, Racer 2, частина Caddx) на UART TX+RX, функція порту RunCam Device (біт 16384). Під час старту FC опитує її `rcdevice_init_dev_attempts` = 6 разів через 1000 мс. Режими 32–34 спрацьовують за фронтом тумблера: 1 — кнопка Wi-Fi (без арму), 2 — живлення або запис (і в польоті), 3 — зміна режиму (без арму). Меню камери — стіками без арму (`rcdevice_cam.c`): газ 1350–1650, крен і тангаж у центрі, рискання > 1920 — вхід; у меню крен і тангаж за 1080/1920 — стрілки, рискання вправо — Enter, вліво — вихід. Меню Betaflight (CMS) — інший жест: рискання вліво + тангаж угору.

**Емуляція джойстика** (`drivers/*/camera_control.c`) — для камер з одним дротом OSD і резистивною клавіатурою (HS1177 і споріднені). Опція збірки CAMERA_CONTROL, `resource CAMERA_CONTROL <пін із таймером>`, резистор 150–600 Ом у розрив. Натискання імітується напругою U = U_ref · R_кн / (R_вн + R_кн): `camera_control_ref_voltage` 330 (3.3 В), `camera_control_internal_resistance` 470 (47 кОм), `camera_control_button_resistance` 450,270,150,68,0 (×100 Ом: Enter, Left, Up, Right, Down), натискання `camera_control_key_delay` 180 мс. Стіки без арму (`rc_controls.c`): газ у середині + рискання вправо — Enter, крен і тангаж — стрілки, газ униз + тангаж угору — «Up» на 2 с.

### Довідник параметрів (2025.12)
| Параметр | Типово | Діапазон | Зміст |
|---|---|---|---|
| `crashflip_motor_percent` | 0 | 0–100 % | частка для моторів «іншого боку» в turtle |
| `crashflip_rate` | 0 | 0–250 (×10 °/с) | автозупинка turtle за швидкістю і кутом, 0 — вимк. (з 2025.12; у 4.5 на цьому місці `crashflip_expo` 35, 0–100 — крива стіка) |
| `crashflip_auto_rearm` | OFF | OFF/ON | при вимкненні тумблера turtle залишитися в армі (з 2025.12) |
| `launch_control_mode` | PITCHONLY | NORMAL / PITCHONLY / FULL | що утримується (у 4.5 типове значення NORMAL) |
| `launch_trigger_throttle_percent` | 20 | 0–90 % | газ старту |
| `launch_angle_limit` | 0 | 0–80° | межа нахилу вперед (0 — немає) |
| `launch_control_gain` | 40 | 0–200 | I утримання позиції |
| `launch_trigger_allow_reset` | ON | OFF/ON | повтор через тумблер |
| `3d_deadband_throttle` | 50 | 1–100 мкс | мертва зона стіка навколо `mid_rc` |
| `3d_deadband_low` / `_high`, `3d_neutral`, `3d_limit_low` / `_high` | 1406 / 1514, 1460, 1000 / 2000 | 750–1500 / 1500–2250, 750–2250, 750–1500 / 1500–2250 | лише PWM: межі реверсу, імпульс у дизармі, крайні імпульси |
| `3d_switched_mode` | OFF | OFF/ON | режим 29 вибирає напрямок |
| `acro_trainer_angle_limit` | 20 | 10–80° | межа кута |
| `acro_trainer_lookahead_ms` / `_gain` | 50 / 75 | 10–200 мс / 25–255 | прогноз; жорсткість (/10) |
| `acro_trainer_debug_axis` | ROLL | ROLL/PITCH | вісь для debug |
| `angle_limit` | 60 | 10–80° | кут на повному стіку (у 4.5 — до 85°) |
| `angle_p_gain` | 50 | 0–200 | °/с на градус похибки ×10 |
| `angle_feedforward` / `_smoothing_ms` | 50 / 80 | 0–200 / 10–250 мс | FF від стіка і його згладжування |
| `angle_earth_ref` | 100 | 0–100 % | розворот в Angle відносно Землі |
| `horizon_level_strength` | 75 | 0–100 | сила вирівнювання біля горизонту |
| `horizon_limit_sticks` | 75 | 10–200 % | стік, на якому вирівнювання = 0 |
| `horizon_limit_degrees` | 135 | 10–250° | нахил, на якому вирівнювання = 0 |
| `horizon_ignore_sticks` | OFF | OFF/ON | не послаблювати за стіком |
| `horizon_delay_ms` | 500 | 10–5000 мс | плавність наростання вирівнювання |
| `level_race_mode` | OFF | OFF/ON | Angle лише за креном |
| `ez_landing_threshold` / `_limit` / `_speed` | 25 / 15 / 50 | 0–200 / 0–75 / 0–250 | EZ landing (`mixer_type = EZLANDING`) |
| `dyn_idle_min_rpm` | 0 | 0–200 (×100 об/хв) | ціль dynamic idle, 0 = вимк |
| `dyn_idle_p_gain` / `_i_gain` / `_d_gain` | 50 / 50 / 50 | 1–250 / 1–250 / 0–250 | коефіцієнти регулятора |
| `dyn_idle_max_increase` | 150 | 10–255 (×0.1 %) | межа надбавки після airmode |
| `motor_idle` | 550 | 0–2000 (×0.01 %) | статичний idle (до 2025.12 — `dshot_idle_value`); при dynamic idle — межа надбавки на землі |
| `dyn_idle_start_increase` | — | — | лише 4.5: 50, 10–255 (×0.1 %), межа надбавки до airmode; у 2025.12 видалено |
| `anti_gravity_gain` / `_cutoff_hz` / `_p_gain` | 80 / 5 / 100 | 0–250 / 2–50 / 0–250 | anti-gravity |
| `iterm_relax` / `_type` / `_cutoff` | RP / SETPOINT / 15 | OFF…RPY_INC / GYRO, SETPOINT / 1–50 | I-term relax |
| `camera_control_mode` | HARDWARE_PWM | HARDWARE_PWM / SOFTWARE_PWM / DAC | спосіб емуляції (SOFTWARE_PWM — з конденсатором) |
| `camera_control_ref_voltage` / `_key_delay` | 330 / 180 | 200–400 (×10 мВ) / 100–500 мс | напруга піна OSD; натискання |
| `camera_control_internal_resistance` / `_button_resistance` | 470 / 450,270,150,68,0 | 10–1000 / масив (×100 Ом) | резистор камери; кнопки Enter…Down |
| `camera_control_inverted` | OFF | OFF/ON | інверсія виходу |
| `rcdevice_init_dev_attempts` / `rcdevice_init_dev_attempt_interval` | 6 / 1000 | 0–10 / 0–5000 мс | опитування камери під час старту |
| `rcdevice_protocol_version` / `rcdevice_feature` | 0 / 0 | 0–1 / 0–65535 | версія протоколу, маска функцій |
| `pinio_box` | 255,255,255,255 | `permanentId` | який режим веде PINIO1–4 |
| `box_user_1_name` … `_4_name` | порожньо | до 16 символів | імена USER1–4 |

Функції:
- `feature 3D`
- `feature MOTOR_STOP`
- `feature ANTI_GRAVITY` (увімк.)
- `feature AIRMODE` (увімк.)

### Місце в системі

- **Отримує:** `permanentId` і діапазони AUX (`bf-modes-osd`); оберти найповільнішого мотора по двонапрямленому DShot для dynamic idle (`bf-rpm-filter`); форму рейтів — вона задає форму Angle (`bf-rates-rc`); DShot-команди розвороту моторів, які має виконувати прошивка ESC (`f-esc-firmware`).
- **Віддає:** режими, що змінюють уставку й нижню межу моторів для PID і міксера (`bf-pid-reg-in-bf`); прапорці `PARALYZE`, `FLIP_SWITCH` і заборону арму при ввімкнених ALTHOLD і POS HOLD (`bf-arming-safety`).
- **Якщо помилитися тут:** увімкнув dynamic idle без `dshot_bidir` → ціль мовчки обнуляється: помилки немає, функції теж; перевіряється телеметрією — `dshot_telemetry_info` (`bf-cli`), налаштування bidir — у `bf-rpm-filter`. Забув тумблер turtle ввімкненим → після арму мотори крутяться назад, апарат не злітає; схоже на помилку напрямку моторів із `bf-setup-scratch`.

## practice
> **Паспорт лабораторної**
> - **Мета:** на Python-порті прошивки порахувати закон Angle і силу Horizon, роботу dynamic idle і виходи моторів у turtle, зібрати рядки `aux` і перевірити turtle, 3D, launch control і dynamic idle на залізі
> - **Обладнання та ПЗ:** Python (`lab.py`, математика Betaflight 4.5 за вихідним кодом), CLI; свій апарат із DShot і bidir-ESC, Blackbox, OSD
> - **Вихідні дані:** типові значення 4.5 (рейти 7/67, `angle_limit` 60, `angle_p_gain` 50, `dyn_idle_min_rpm` 30, `crashflip_expo` 35); синтетичний мотор і сценарій польоту; таблиця режимів `permanentId`
> - **Кроки:** 1–3 — розрахунок на Python (Angle/Horizon, dynamic idle, turtle); 4 — конфігурація в CLI; залізо: 1–2 — стіл без пропів (Modes, turtle, 3D), 3 — turtle на траві, 4 — launch control, 5 — dynamic idle в полі
> - **Очікуваний результат:** вивід трьох частин скрипта; розрахунки для своїх рейтів, `dyn_idle_min_rpm` і `crashflip_expo`; рядки `aux` своєї розкладки; лог dynamic idle з `debug_mode = DYN_IDLE`
> - **Критерії зарахування:** Angle при 25/50/75 % стіка — 4.9° / 16.6° / 34.9°, Horizon при 45° і 30 % — 0.300; turtle — переворот за ≤ 3 поштовхи; launch control тримає кут 5 с; 3D перевірено в чотирьох точках; debug[3] не нижче 450, debug[0] + debug[1] + debug[2] < 1500; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** 30° на половині стіка — пораховано лінійний Angle, а не свої рейти; немає eRPM — ціль dynamic idle мовчки обнулено; turtle увімкнено після ARM — мотори крутяться вперед
> - **Безпека:** пропи знято до пункту 3, АКБ через «димовловлювач»; пропи 3D — після перевірки в чотирьох точках; turtle — нікого ближче 15 м (7″+ та X8 — 30 м), стоп після трьох поштовхів або при гарячому моторі; launch control — нікого в 30 м і на 100 м за курсом; dynamic idle — після пунктів 1–4, від 40 м, скидання ≤ 2 с, підхоплення на 50 %, вітер до 5 м/с; перекидання або заїкання — газ угору

Основний шлях — Python, що повторює математику прошивки порядково: ті самі формули, константи й типові значення 4.5 (SITL Betaflight тут не збирається). Що з цього чинне для 2025.12:
- крок 1 (Angle, Horizon) — формули не змінилися у 2025.12
- крок 2 (dynamic idle) — регулятор той самий, але межа до зльоту там `motor_idle` (5.5 %), а не `dyn_idle_start_increase` (5 %)
- крок 3 (turtle) — алгоритм 4.5, у 2025.12 його замінено (кривої `crashflip_expo` і віднімання 20 одиниць DShot немає)
Моделі апарата і мотора — навчальні заглушки, так і позначені. Три блоки нижче склеюються в один файл `lab.py`.

**Як запустити.** Три блоки Python кроків 1–3 — це один скрипт `lab.py` із трьох частин: скопіюй їх один за одним, по черзі, у файл `lab.py` у будь-якій теці й запусти `python3 lab.py` (у Windows `py lab.py`). Йому потрібен лише Python 3 зі стандартною бібліотекою, без польотника і без збірки Betaflight. Він друкує частини 1a–1c, 2a–2b і 3 за один запуск, і його вивід має збігтися з блоками нижче рядок у рядок; заразом так перевіряється, що ти все скопіював правильно. Для своїх rates, `dyn_idle_min_rpm` або `crashflip_expo` зміни значення за замовчуванням у скрипті й запусти знову.

### Крок 1. Закон Angle і сила Horizon із `pidLevel()`
Мета: побачити, що рейти змінюють Angle, що `angle_p_gain` — це стала часу, і як Horizon 4.5 змішує ACRO та Angle.

```python
# bf-features-tour lab: Betaflight 4.5 maths reproduced from the source (4.5-maintenance 7dcc851; version.h says 4.5.6, not a release; src/ equals 4.5.5 except the version number in version.h).
# Part 1: Angle/Horizon setpoint law (flight/pid.c pidLevel, calcHorizonLevelStrength; flight/pid_init.c gains).
import math

def pt1_gain(f, dt):                      # common/filter.c pt1FilterGain
    w = 2 * math.pi * f * dt
    return w / (w + 1)

def pt3_gain(f, dt):                      # pt3FilterGain: cutoff shifted by CUTOFF_CORRECTION_PT3
    return pt1_gain(f * 1.961459177, dt)

RC_RATE, SRATE, EXPO = 7, 67, 0           # 4.5 default rates: Actual, roll_rc_rate 7, roll_srate 67, roll_expo 0

def actual_rate(x, rc=RC_RATE, sr=SRATE, ex=EXPO):   # fc/rc.c applyActualRates
    e = ex / 100
    expof = abs(x) * (x ** 5 * e + x * (1 - e))
    centre = rc * 10
    return x * centre + max(0, sr * 10 - centre) * expof

ANGLE_LIMIT, ANGLE_P = 60, 50             # angle_limit, angle_p_gain (pid[PID_LEVEL].P)
def angle_target(x, rc=RC_RATE, sr=SRATE):           # pidLevel: angleLimit * setpoint / maxRcRate
    return ANGLE_LIMIT * actual_rate(x, rc, sr) / actual_rate(1.0, rc, sr)

print("Part 1a. Angle target vs stick (angle_limit 60)")
print(" stick | setpoint 7/67 | target 4.5 defaults | target if rc_rate = srate (linear) | 4.4 level_limit 55 * stick")
for x in (0.1, 0.25, 0.5, 0.75, 1.0):
    print(f"  {x:4.2f} | {actual_rate(x):6.1f} deg/s  | {angle_target(x):6.1f} deg          |"
          f" {angle_target(x, 67, 67):6.1f} deg                          | {55 * x:5.1f} deg")

def angle_step(stick, p_gain=ANGLE_P, T=1.0, dt=125e-6, tau_rate=0.030):
    """Roll axis, stick step at t = 0. angleRate = (target - angle) * P/10 -> PT3 50 Hz (ATTITUDE_CUTOFF_HZ)
    -> rate setpoint. Inner rate loop: synthetic first-order lag tau_rate (stand-in for the rate PID + quad)."""
    k = pt3_gain(50, dt); s1 = s2 = s3 = 0.0
    gain = p_gain / 10.0                  # pid_init.c: angleGain = pid[PID_LEVEL].P / 10
    target = angle_target(stick)
    angle = rate = 0.0; t = 0.0; t63 = t90 = None; peak = 0.0; peak_rate = 0.0
    while t < T:
        cmd = (target - angle) * gain     # deg/s per deg of error
        s1 += k * (cmd - s1); s2 += k * (s1 - s2); s3 += k * (s2 - s3)
        rate += (s3 - rate) * dt / tau_rate
        angle += rate * dt; t += dt
        peak = max(peak, angle); peak_rate = max(peak_rate, rate)
        if t63 is None and angle >= 0.632 * target: t63 = t
        if t90 is None and angle >= 0.9 * target: t90 = t
    return target, t63, t90, peak, peak_rate

print("\nPart 1b. Step response: stick 0 -> 50 %, inner rate loop tau 30 ms (synthetic)")
for p in (25, 50, 100):
    tg, t63, t90, pk, pr = angle_step(0.5, p)
    print(f"  angle_p_gain {p:3d}: target {tg:5.1f} deg, 63 % at {t63*1e3:4.0f} ms, 90 % at {t90*1e3:4.0f} ms,"
          f" overshoot {max(0, pk - tg):4.1f} deg, peak rate {pr:5.0f} deg/s")

def horizon_strength(incl_deg, stick, level=75, lim_sticks=75, lim_deg=135, ignore_sticks=False):
    """calcHorizonLevelStrength (steady state, horizon_delay_ms PT1 not applied)."""
    s = max((lim_deg - incl_deg) / lim_deg, 0.0)
    ls = lim_sticks / 100
    s *= max((ls - stick) / ls, 1.0 if ignore_sticks else 0.0)
    return s * min(level / 100, 1.0)

print("\nPart 1c. Horizon level strength (4.5 defaults: level 75, limit_sticks 75, limit_degrees 135)")
print(" inclination |" + "".join(f" stick {x:4.2f} |" for x in (0, 0.25, 0.5, 0.75)))
for inc in (0, 30, 60, 90, 135, 180):
    print(f"   {inc:5d} deg |" + "".join(f"    {horizon_strength(inc, x):5.3f}   |" for x in (0, 0.25, 0.5, 0.75)))

dt = 125e-6
kh = pt1_gain(1e3 / (2 * math.pi * 500), dt)   # horizon_delay_ms 500 -> PT1 at 0.318 Hz on increases
st, t = 0.0, 0.0
while True:
    st += kh * (0.75 - st); t += dt
    if st >= 0.632 * 0.75: break
print(f"  horizon_delay_ms 500: after the stick returns to centre, strength reaches 63 % of 0.75 in {t*1e3:.0f} ms")
for a in (10, 30, 45):
    print(f"  angle_earth_ref 100, angle target {a:2d} deg: yaw setpoint x {math.cos(math.radians(a)):.3f}")
```

```text
Part 1a. Angle target vs stick (angle_limit 60)
 stick | setpoint 7/67 | target 4.5 defaults | target if rc_rate = srate (linear) | 4.4 level_limit 55 * stick
  0.10 |   13.0 deg/s  |    1.2 deg          |    6.0 deg                          |   5.5 deg
  0.25 |   55.0 deg/s  |    4.9 deg          |   15.0 deg                          |  13.8 deg
  0.50 |  185.0 deg/s  |   16.6 deg          |   30.0 deg                          |  27.5 deg
  0.75 |  390.0 deg/s  |   34.9 deg          |   45.0 deg                          |  41.2 deg
  1.00 |  670.0 deg/s  |   60.0 deg          |   60.0 deg                          |  55.0 deg

Part 1b. Step response: stick 0 -> 50 %, inner rate loop tau 30 ms (synthetic)
  angle_p_gain  25: target  16.6 deg, 63 % at  401 ms, 90 % at  873 ms, overshoot  0.0 deg, peak rate    36 deg/s
  angle_p_gain  50: target  16.6 deg, 63 % at  205 ms, 90 % at  410 ms, overshoot  0.0 deg, peak rate    67 deg/s
  angle_p_gain 100: target  16.6 deg, 63 % at  112 ms, 90 % at  184 ms, overshoot  0.1 deg, peak rate   122 deg/s

Part 1c. Horizon level strength (4.5 defaults: level 75, limit_sticks 75, limit_degrees 135)
 inclination | stick 0.00 | stick 0.25 | stick 0.50 | stick 0.75 |
       0 deg |    0.750   |    0.500   |    0.250   |    0.000   |
      30 deg |    0.583   |    0.389   |    0.194   |    0.000   |
      60 deg |    0.417   |    0.278   |    0.139   |    0.000   |
      90 deg |    0.250   |    0.167   |    0.083   |    0.000   |
     135 deg |    0.000   |    0.000   |    0.000   |    0.000   |
     180 deg |    0.000   |    0.000   |    0.000   |    0.000   |
  horizon_delay_ms 500: after the stick returns to centre, strength reaches 63 % of 0.75 in 500 ms
  angle_earth_ref 100, angle target 10 deg: yaw setpoint x 0.985
  angle_earth_ref 100, angle target 30 deg: yaw setpoint x 0.866
  angle_earth_ref 100, angle target 45 deg: yaw setpoint x 0.707
```

Що видно:
- **1a.** Повний стік — ті самі 60°, але пів стіка — лише 16.6°. «Мертвий» центр в Angle — це рейти, а не `angle_p_gain`. Лінійний Angle дає `roll_rc_rate` = `roll_srate`, але це змінює й ACRO; окремий профіль рейтів перемикається через `adjrange` (bf-adjustments).
- **1b.** `angle_p_gain` 50 — стала часу близько 1/5 с (63 % за 205 мс). Подвоєння прискорює в 1.8 раза, не у 2: заважають PT3 50 Гц і внутрішній контур. Перерегулювання немає. Мілісекунди модельні, співвідношення переносяться.
- **1c.** Це графік із теорії. На спині Horizon не вирівнює; після фліпа 63 % сили набирається за 0.5 с.

### Крок 2. Dynamic idle на синтетичних обертах
Регулятор — із `calculateThrottleAndCurrentMotorEndpoints()`, коефіцієнти — з `mixerInitProfile()` (PID 8 кГц), фільтр обертів — PT1 `rpm_filter_lpf_hz` 150 Гц (`dshot.c`). Мотор — спрощена модель: 26000·√u об/хв (u — частка діапазону DShot), інерція 40 мс, у плоскому падінні потік знизу віднімає 4000 об/хв. Сценарій: 0–0.3 с арм на землі (airmode не защепнуто), 0.3–0.8 с набір на 35 %, газ у нуль, 0.9–1.6 с плоске падіння.

```python
# Part 2: dynamic idle controller (flight/mixer.c calculateThrottleAndCurrentMotorEndpoints; mixer_init.c gains)
#         on a synthetic motor (the motor model is NOT from Betaflight, it is a stand-in to close the loop).
PID_HZ = 8000; DT = 1 / PID_HZ
def dyn_idle_gains(min_rpm=30, p=50, i=50, d=50, max_inc=150, start_inc=50):   # mixer_init.c mixerInitProfile
    return dict(min_rps=min_rpm * 100 / 60, P=p * 0.00015, I=i * 0.01 * DT, D=d * 0.0000003 * PID_HZ,
                max_inc=max_inc * 0.001, start_inc=start_inc * 0.001, k_delay=800 * DT / 20)

g = dyn_idle_gains()
print("\nPart 2a. Dynamic idle gains (dyn_idle_min_rpm 30, P/I/D 50, max 150, start 50; PID 8 kHz)")
print(f"  target {g['min_rps']:.1f} rps = {g['min_rps']*60:.0f} rpm; P {g['P']:.4f} /rps; I {g['I']:.3e} /rps per loop;"
      f" D {g['D']:.3f}; limits {g['max_inc']*100:.0f} % (airmode) / {g['start_inc']*100:.0f} % (before airmode)")
for rpm in (2900, 2500, 2000, 1500, 1000):
    err = g['min_rps'] - rpm / 60
    p_term = err * g['P']
    print(f"  slowest motor {rpm:4d} rpm: error {err:5.2f} rps -> P alone {p_term*100:5.2f} % of motor range"
          f" (cap {min(p_term, g['max_inc'])*100:5.2f} %)")

RPM_MAX = 26000.0                          # synthetic motor: rpm_ss = 26000 * sqrt(u) - inflow brake
IDLE = 0.055                               # dshot_idle_value 550 = 5.5 %
def motor_rpm_ss(u, inflow):
    return max(0.0, RPM_MAX * math.sqrt(max(u, 0.0)) - inflow)

def scenario(t):                           # (mixer output of the slowest motor 0..1, inflow brake rpm, airmode latched)
    if t < 0.3: return 0.0, 0.0, False     # armed on the ground, throttle low, airmode not latched
    if t < 0.8: return 0.35, 0.0, True     # take-off and climb (airmode latches above 25 % throttle)
    if 0.9 <= t < 1.6: return 0.0, 4000.0, True   # throttle chop, flat drop: air from below slows the props
    return 0.0, 0.0, True

def run_idle(dyn, T=2.0, g=g, tau_motor=0.040, rpm_lpf_hz=150):
    k_rpm = pt1_gain(rpm_lpf_hz, DT)       # dshot.c motorFreqLpf (rpm_filter_lpf_hz 150)
    rpm = motor_rpm_ss(IDLE, 0); f_rps = rpm / 60; prev = f_rps; I = 0.0; inc = 0.0
    rows = []; t = 0.0; n = 0; lowest = 1e9
    while t < T:
        m, inflow, airmode = scenario(t)
        if dyn:
            max_inc = g['max_inc'] if airmode else g['start_inc']
            min_rps = f_rps
            err = g['min_rps'] - min_rps
            min_rps = prev + g['k_delay'] * (min_rps - prev)          # PT1 delay for D (~20 ms)
            d_term = (prev - min_rps) * g['D']; prev = min_rps
            p_term = err * g['P']
            err = max(-0.1, err)                                      # "I rises fast, falls slowly"
            I = min(max(I + err * g['I'], 0.0), max_inc)
            inc = min(max(p_term + I + d_term, 0.0), max_inc)
            low = 0.0                                                 # motorOutputLow = DSHOT_MIN_THROTTLE
            m = max(m, 0.01)                                          # throttle = MAX(throttle, 0.01)
            u = low + inc * (1 - low) + m * (1 - low - inc * (1 - low))
        else:
            u = IDLE + m * (1 - IDLE)                                 # static idle: floor = dshot_idle_value
            p_term = d_term = 0.0
        rpm += (motor_rpm_ss(u, inflow) - rpm) * DT / tau_motor
        f_rps += k_rpm * (rpm / 60 - f_rps)
        if t > 0.2: lowest = min(lowest, rpm)
        if n % 800 == 0: rows.append((t, rpm, u, inc, p_term, I))
        t += DT; n += 1
    return rows, lowest

print("\nPart 2b. Slowest motor, synthetic flight: ground idle 0-0.3 s, climb 0.3-0.8 s, chop + flat drop 0.9-1.6 s")
st_rows, st_low = run_idle(False)
dy_rows, dy_low = run_idle(True)
print("   t s | static idle 5.5 %: rpm  drive | dynamic idle 30: rpm  drive  increase  P term  I term")
for a, b in zip(st_rows, dy_rows):
    print(f"  {a[0]:4.1f} | {a[1]:21.0f} {a[2]*100:5.1f} % | {b[1]:19.0f} {b[2]*100:5.1f} %  {b[3]*100:6.2f} %"
          f"  {b[4]*100:6.2f} %  {b[5]*100:5.2f} %")
print(f"  lowest rpm after 0.2 s: static idle {st_low:.0f}, dynamic idle {dy_low:.0f} (target 3000)")
```

```text
Part 2a. Dynamic idle gains (dyn_idle_min_rpm 30, P/I/D 50, max 150, start 50; PID 8 kHz)
  target 50.0 rps = 3000 rpm; P 0.0075 /rps; I 6.250e-05 /rps per loop; D 0.120; limits 15 % (airmode) / 5 % (before airmode)
  slowest motor 2900 rpm: error  1.67 rps -> P alone  1.25 % of motor range (cap  1.25 %)
  slowest motor 2500 rpm: error  8.33 rps -> P alone  6.25 % of motor range (cap  6.25 %)
  slowest motor 2000 rpm: error 16.67 rps -> P alone 12.50 % of motor range (cap 12.50 %)
  slowest motor 1500 rpm: error 25.00 rps -> P alone 18.75 % of motor range (cap 15.00 %)
  slowest motor 1000 rpm: error 33.33 rps -> P alone 25.00 % of motor range (cap 15.00 %)

Part 2b. Slowest motor, synthetic flight: ground idle 0-0.3 s, climb 0.3-0.8 s, chop + flat drop 0.9-1.6 s
   t s | static idle 5.5 %: rpm  drive | dynamic idle 30: rpm  drive  increase  P term  I term
   0.0 |                  6098   5.5 % |                6087   1.0 %    0.00 %  -38.72 %   0.00 %
   0.1 |                  6098   5.5 % |                2999   1.3 %    0.30 %    0.00 %   0.00 %
   0.2 |                  6098   5.5 % |                2999   1.3 %    0.34 %    0.01 %   0.32 %
   0.3 |                  6098   5.5 % |                3000   1.3 %    0.33 %    0.00 %   0.33 %
   0.4 |                 15326  38.6 % |               14369  35.0 %    0.00 %  -141.73 %   0.00 %
   0.5 |                 16081  38.6 % |               15299  35.0 %    0.00 %  -153.71 %   0.00 %
   0.6 |                 16143  38.6 % |               15375  35.0 %    0.00 %  -154.69 %   0.00 %
   0.7 |                 16148  38.6 % |               15381  35.0 %    0.00 %  -154.77 %   0.00 %
   0.8 |                 16117   5.5 % |               15342   1.0 %    0.00 %  -154.77 %   0.00 %
   0.9 |                  6904   5.5 % |                3634   1.0 %    0.00 %   -8.42 %   0.00 %
   1.0 |                  2491   5.5 % |                2997   7.3 %    6.32 %    0.04 %   6.26 %
   1.1 |                  2130   5.5 % |                3000   7.2 %    6.31 %    0.00 %   6.31 %
   1.2 |                  2100   5.5 % |                3000   7.2 %    6.31 %    0.00 %   6.31 %
   1.3 |                  2098   5.5 % |                3000   7.2 %    6.31 %    0.00 %   6.31 %
   1.4 |                  2098   5.5 % |                3000   7.2 %    6.31 %    0.00 %   6.31 %
   1.5 |                  2098   5.5 % |                3000   7.2 %    6.31 %    0.00 %   6.31 %
   1.6 |                  2098   5.5 % |                3000   7.2 %    6.31 %    0.00 %   6.31 %
   1.7 |                  5770   5.5 % |                3408   1.7 %    0.71 %   -5.10 %   5.81 %
   1.8 |                  6071   5.5 % |                3371   1.7 %    0.67 %   -4.65 %   5.31 %
   1.9 |                  6095   5.5 % |                3334   1.6 %    0.64 %   -4.19 %   4.81 %
   2.0 |                  6097   5.5 % |                3297   1.6 %    0.60 %   -3.72 %   4.31 %
  lowest rpm after 0.2 s: static idle 2098, dynamic idle 2734 (target 3000)
```

Розбір:
- **2a.** 100 об/хв недобору — 1.25 % тяги від самого P; межі 15 % (`dyn_idle_max_increase`) сам P досягає при недоборі 1200 об/хв (мотор на 1800). При довгому desync це береже решту моторів.
- **2b, земля.** Регулятор **знижує** холостий хід: 3000 об/хв при 1.3 % тяги проти 6100 при 5.5 %. До airmode надбавка не більша за 5 %.
- **2b, падіння.** Статичний idle просідає до 2100 об/хв, dynamic idle тримає 3000 ціною 6.3 % надбавки — її тримає I, P при нульовій похибці ≈ 0. Провал до 2734 об/хв — затримка фільтра й інерція мотора.
- **2b, після.** I спускається повільно (−0.1 об/с у похибці), але від'ємний P одразу гасить надбавку.

### Крок 3. Turtle: що отримує кожен мотор
Вивід знято на алгоритмі 4.5; у 2025.12 функція називається `applyCrashFlipModeToMotors()`, `crashflip_expo` немає, потужність дорівнює відхиленню стіка вище мертвої зони 15 %, повний стік дає 2047. Перенесення `applyFlipOverAfterCrashModeToMotors()` для QUADX (`mixerQuadX`: M1 задній правий, M2 передній правий, M3 задній лівий, M4 передній лівий), без dynamic idle, `dshot_idle_value` 5.5 % → нижня межа 157.9.

```python
# Part 3: crash flip motor outputs (flight/mixer.c applyFlipOverAfterCrashModeToMotors, QUADX mixer).
QUADX = [(-1.0, 1.0, -1.0), (-1.0, -1.0, 1.0), (1.0, 1.0, 1.0), (1.0, -1.0, -1.0)]  # roll, pitch, yaw: M1 RR, M2 FR, M3 RL, M4 FL
DSHOT_MIN, DSHOT_MAX = 48, 2047
def crashflip(roll, pitch, yaw, expo=35, motor_pct=0, idle=IDLE, yaw_reversed=False):
    low = DSHOT_MIN + idle * (DSHOT_MAX - DSHOT_MIN)          # motorOutputMin (no dynamic idle)
    rng = DSHOT_MAX - low                                     # motorRangeMax = motorOutputHigh while flipping
    f = 1 - expo / 100
    ex = lambda a: f * a + a ** 3 * (1 - f)
    ap, ar, ay = abs(pitch), abs(roll), abs(yaw)
    sp = 1 if pitch < 0 else -1; sr = 1 if roll < 0 else -1
    sy = (1 if yaw < 0 else -1) * (1 if yaw_reversed else -1)
    length = math.hypot(ap, ar); elen = math.hypot(ex(ap), ex(ar))
    if ay > max(ap, ar):
        length, elen, sr, sp = ay, ex(ay), 0, 0
    else:
        sy = 0
    cosphi = (ap + ar) / (math.sqrt(2) * length) if length > 0 else 0
    if cosphi < math.sqrt(3) / 2:
        if ar > ap: sp = 0
        else: sr = 0
    smin = f * 0.15 + 0.15 ** 3 * (1 - f)                     # CRASH_FLIP_STICK_MINF 0.15
    power = max(0.0, elen - smin) / (1 - smin)
    out = []
    for r, p, y in QUADX:
        v = sp * p + sr * r + sy * y
        if v < 0: v = -v * motor_pct / 100 if motor_pct > 0 else 0
        v = min(1.0, power * v)
        o = low + v * rng
        out.append(0 if o < low + 20 else round(o - 20))      # CRASH_FLIP_DEADBAND 20 -> DSHOT_CMD_MOTOR_STOP
    return out, power

print("\nPart 3. Crash flip DShot outputs (0 = stop; 48..2047 throttle), crashflip_expo 35, dshot_idle_value 5.5 %")
print("  stick (roll, pitch, yaw)       | M1 RR  M2 FR  M3 RL  M4 FL | flip power")
cases = [((0.10, 0, 0), {}), ((0.30, 0, 0), {}), ((0.60, 0, 0), {}), ((1.0, 0, 0), {}), ((0, 1.0, 0), {}),
         ((0, 0, 0.8), {}), ((0.7, 0.7, 0), {}), ((0.6, 0, 0), {"motor_pct": 30}), ((0.6, 0, 0), {"expo": 0})]
for (r, p, y), kw in cases:
    out, pw = crashflip(r, p, y, **kw)
    tag = (" " + ",".join(f"{k}={v}" for k, v in kw.items())) if kw else ""
    print(f"  ({r:4.2f}, {p:4.2f}, {y:4.2f}){tag:15s} | " + "  ".join(f"{o:5d}" for o in out) + f" | {pw:5.3f}")
```

```text
Part 3. Crash flip DShot outputs (0 = stop; 48..2047 throttle), crashflip_expo 35, dshot_idle_value 5.5 %
  stick (roll, pitch, yaw)       | M1 RR  M2 FR  M3 RL  M4 FL | flip power
  (0.10, 0.00, 0.00)                |     0      0      0      0 | 0.000
  (0.30, 0.00, 0.00)                |   360    360      0      0 | 0.117
  (0.60, 0.00, 0.00)                |   907    907      0      0 | 0.407
  (1.00, 0.00, 0.00)                |  2027   2027      0      0 | 1.000
  (0.00, 1.00, 0.00)                |     0   2027      0   2027 | 1.000
  (0.00, 0.00, 0.80)                |     0   1397   1397      0 | 0.666
  (0.70, 0.70, 0.00)                |     0   2027      0      0 | 0.793
  (0.60, 0.00, 0.00) motor_pct=30   |   907    907    369    369 | 0.407
  (0.60, 0.00, 0.00) expo=0         |  1138   1138      0      0 | 0.529
```

Що видно: 10 % стіка — мертва зона. Крен вправо — права пара, тангаж уперед — передня, діагональ — один M2, рискання — M2+M3. Повний стік — 2027 із 2047, майже повний газ в упертий гвинт. `crashflip_motor_percent = 30` розкручує другий бік на 30 % від першого. `crashflip_expo = 0` дає на 60 % стіка потужність 0.53 замість 0.41: expo пом'якшує початок ходу, але не обмежує максимум.

### Крок 4. Конфігурація в CLI (процедура за вихідним кодом, не запускалася на залізі)
Формат рядків — `cliAux()` (`cli/cli.c`), значення — за таблицею режимів. **Ці рядки перезаписують слоти правил 0–6 твого конфігу, разом з ARM і FAILSAFE.** Спочатку `diff all` і збережи його у файл. Потім постав у рядки свої канали й вільні слоти (`aux` без аргументів покаже всі), а після `save` на вкладці Modes, без пропів, перевір, що ARM і FAILSAFE досі на своїх тумблерах. Приклад розкладки:
- ARM на AUX1
- ANGLE/HORIZON на трипозиційному AUX2
- turtle на AUX3
- launch control на AUX4
- BEEPER на AUX5
- PARALYZE на AUX6

```text
aux 0 0 0 1700 2100 0 0
aux 1 1 1 1300 1700 0 0
aux 2 2 1 1700 2100 0 0
aux 3 35 2 1700 2100 0 0
aux 4 49 3 1700 2100 0 0
aux 5 13 4 1700 2100 0 0
aux 6 45 5 1700 2100 0 0
set dshot_bidir = ON
set motor_poles = 14
set dyn_idle_min_rpm = 30
set crashflip_motor_percent = 0
set crashflip_rate = 0
set launch_trigger_throttle_percent = 20
save
```

`dyn_idle_*` і `launch_*` — змінні профілю PID: вони записуються в поточний профіль (`profile`), решта три PID-профілі залишаються з типовими значеннями. Після `save` перевір `get dyn_idle_min_rpm` у кожному профілі, яким літаєш.

### Перехід на реальне залізо
Пропи знято до пункту 3. АКБ на столі — через smoke stopper. Арм — без підключеного Betaflight App (інакше прапорець `MSP`).

**1. Стіл.** Вкладка Motors, повзунки на ~1100: в усіх моторів є оберти, помилок DShot < 1 % (або CLI `dshot_telemetry_info`). Вкладка Modes: кожен тумблер підсвічує лише свій режим. Turtle: тумблер turtle, потім ARM — в OSD `> CRASH FLIP <`, пищить. Крен вправо — крутяться лише праві мотори і **назад** (смужка скотчу на дзвоні). Дизарм, turtle вимк., ARM — мотори знову вперед. Dynamic idle на столі не перевірити: розвантажений мотор і на 1 % крутиться швидше за ціль. Його перевірка — пункт 5.

**2. 3D — лише без пропів, окремою конфігурацією.** ESC у Bidirectional, `feature 3D`, `save`. Газ у центр, ARM. Угору — мотори вперед, униз — назад, центр — холостий у напрямку, звідки прийшов стік. Кожен мотор в обидва боки за номером. ARM вимк. — мотори стоять миттєво при будь-якому газі. Симетричні 3D-пропи — лише після цього.

**3. Turtle на траві, пропи стоять.** Апарат на спині в траві, нікого ближче 15 м (для 7″+ та для X8 — 30 м). Turtle, ARM, крен у бік перевороту поштовхами 0.5–1 с; перевернувся — дизарм, turtle вимк., ARM. Перервати:
- не перевернувся за три поштовхи (іди пішки)
- запах горілого або мотор гарячий на дотик
- після перевороту мотори крутяться назад (забуто тумблер — дизарм)

**4. Launch control на рівному майданчику.** Нікого ближче 30 м і нікого на 100 м за курсом вильоту; після старту вирівнятися й сісти; якщо перекидається — дизарм. ACRO, тумблер LAUNCH CONTROL, ARM — в OSD `LAUNCH 0`. Стіком тангажу нахили апарат на батарею на 20–30°, відпусти: кут тримається ±5° 5 с, мотори не розганяються (розганяються — `launch_control_gain` завеликий). Плавно газ: за 10 % до порога OSD блимає, вище 20 % апарат іде вперед в ACRO. Перервати (одразу дизарм; вимкнений тумблер LAUNCH CONTROL старт, що очікує, не скасовує): перекидання через ніс (менший кут або `launch_angle_limit`), апарат повзе по землі, немає `LAUNCH` в OSD (дивись умови в теорії).

**5. Dynamic idle в польоті.** `set dyn_idle_min_rpm = 30`, `debug_mode = DYN_IDLE`, Blackbox. Лише після пунктів 1–4, на відкритому місці, нікого ближче 30 м, вітер до 5 м/с: набрати не менше 40 м, скинути газ не більше ніж на 2 с і підхопити на 50 %. Падіння ніколи не починати нижче 40 м. Перервати (одразу газ, потім посадка й дизарм), якщо апарат перекидається, мотор «спотикається» або в OSD попередження. У лозі debug[3] (мінімальні оберти, об/с ×10) не нижче 450 (−10 % від 500), сума debug[0] + debug[1] + debug[2] (P, I та D надбавки, ×10000) менша за 1500. На виході з падіння немає хлопків і провалів.

**Самоперевірка залізної частини:** turtle на столі крутить потрібні мотори назад, після дизарму напрямок відновлюється; на траві переворот за ≤ 3 поштовхи без перегріву. Launch control тримає кут 5 с і стартує на порозі газу. 3D перевірено без пропів у чотирьох точках (вперед, назад, центр, дизарм). Лог dynamic idle показує утримання цілі в плоскому падінні: debug[3] не нижче 450, сума debug[0] + debug[1] + debug[2] менша за 1500.

Самоперевірка: лабораторну виконано, коли:
- **Розрахунковий шлях (Python):** три частини скрипта запущено, виводи збігаються з наведеними. За кроком 1 для своїх рейтів пораховано цільовий кут Angle на 25/50/75 % стіка і силу Horizon при нахилі 45° і стіку 30 %. За кроком 2 знайдено мінімальну ціль `dyn_idle_min_rpm`, при якій надбавка в падінні зі сценарію впирається в 15 %, і ти записав, чому саме вона (у стовпці `increase` стоїть 15.00 %, а оберти залишаються нижчими за ціль). За кроком 3 пораховано вихід DShot для свого `crashflip_expo` на 50 % стіка (алгоритм 4.5) і поруч — що дасть 2025.12 при тому самому стіку.
- **Конфігурація:** рядки `aux` для своєї розкладки написано за таблицею `permanentId`, `get dyn_idle_min_rpm` перевірено в усіх використовуваних профілях.
- **Залізо:** виконано самоперевірку залізної частини вище.

**Еталон для самоперевірки.** Контрольні точки при типових значеннях 4.5: цільовий кут Angle на 25/50/75 % стіка — 4.9° / 16.6° / 34.9°; сила Horizon при нахилі 45° і стіку 30 % — 0.300 (між рядками 30° і 60° таблиці 1c); turtle на 60 % стіка — 907 при `crashflip_expo = 35` і 1138 при 0, тож твій результат для 50 % має бути меншим за ці числа при тому самому expo. Якщо на пів стіка вийшло 30° — пораховано лінійний Angle (`rc_rate` = `srate`), а не твої рейти. Якщо надбавка dynamic idle в падінні більша за 15 % — у моделі не застосовано межу `dyn_idle_max_increase`; якщо на землі більша за 5 % — не враховано межу до airmode. Для 2025.12 правильна відповідь за кроком 3 — «кривої `crashflip_expo` і віднімання 20 одиниць DShot немає», а не те саме число.

## diagnostics
- **Симптом:** режиму FLIP OVER AFTER CRASH немає у вкладці Modes
  - Можлива причина: протокол моторів не DShot.
  - Що зробити: DSHOT300/600; без DShot turtle неможливий (ні в 4.5, ні у 2025.12).
- **Симптом:** turtle увімкнено, а мотори при армі крутяться вперед або стоять
  - Можлива причина: ESC не виконує DShot-команди 20/21; тумблер turtle піднято після ARM; стік у мертвій зоні 15 %.
  - Що зробити: порядок «turtle → ARM», вихід — лише дизармом; перевірити на столі; оновити прошивку ESC (f-esc-firmware).
- **Симптом:** dynamic idle «не працює», хоча `dyn_idle_min_rpm` = 30
  - Можлива причина: немає eRPM (`dshot_bidir = OFF`, ESC без bidir) — ціль мовчки обнуляється; значення в іншому профілі PID; `feature 3D`.
  - Що видно в лозі: debug `DYN_IDLE` [0] завжди 0.
  - Що зробити: `dshot_telemetry_info`, `profile`, `get dyn_idle`.
- **Симптом:** launch control не вмикається (немає `LAUNCH` в OSD)
  - Можлива причина: арм стіками; ANGLE/HORIZON; `feature 3D`; `MOTOR_STOP` без airmode; старт уже був при `launch_trigger_allow_reset = OFF`.
  - Що зробити: арм тумблером в ACRO; перемкнути тумблер режиму або перезавантажитися.
- **Симптом:** 3D не армиться, або правка `3d_deadband_low/high` нічого не змінює
  - Можлива причина: газ поза 1451–1549 мкс; `3d_deadband_*` діють лише на PWM, при DShot поділ фіксований.
  - Що зробити: газ у центр; холостий при DShot — `motor_idle` (до 2025.12 — `dshot_idle_value`), він діє в обидва боки.
- **Симптом:** Angle млявий біля центру стіка, Horizon не вирівнює в крутих віражах
  - Можлива причина: Angle повторює рейти (16.6° на пів стіка типово); Horizon згасає до 75 % стіка і 135°.
  - Що зробити: підняти `roll_rc_rate` або взяти окремий профіль рейтів; для Horizon — `horizon_limit_sticks` > 100 або `horizon_ignore_sticks = ON`.
- **Симптом:** `set acro_trainer_angle_limit` дає `###ERROR IN set: INVALID NAME`, режиму ACRO TRAINER немає
  - Можлива причина: збірка без опції ACRO_TRAINER або немає акселерометра.
  - Що зробити: перезібрати в Cloud Build з опцією (bf-custom).
- **Симптом:** меню камери не відкривається стіками
  - Можлива причина: апарат заармлений; STICK COMMANDS DISABLE; газ не в 1350–1650; камера не відповіла під час старту FC.
  - Що зробити: порт RunCam Device і TX↔RX; `rcdevice_init_dev_attempts` більше; для джойстика — `resource CAMERA_CONTROL` і `camera_control_internal_resistance` своєї камери.
- **Симптом:** не армиться, прапорець `PARALYZE`, тумблер уже вимкнено
  - Можлива причина: режим «липкий».
  - Що зробити: перезавантажити FC.

## checklist
- Знаю формат `aux` (7 полів) і знаходжу `permanentId` у таблиці, а не в `rc_modes.h`
- Turtle: DShot, порядок «turtle → ARM», вихід через дизарм; короткі поштовхи, нагрів перевірено
- `crashflip_motor_percent` розумію за виходами моторів (крок 3); знаю, що `crashflip_expo` є лише в 4.5, а у 2025.12 — `crashflip_rate` і `crashflip_auto_rearm`
- Launch control: умови активації та `launch_trigger_allow_reset` під свою розкладку
- 3D: ESC у Bidirectional, `3d_deadband_*` лише для PWM, перевірка без пропів
- Acro trainer є у збірці, межу кута задано
- Angle повторює рейти; Horizon згасає до 75 % стіка і 135°
- Dynamic idle: bidir DShot працює, `dyn_idle_min_rpm` задано в усіх профілях, `motor_idle` при ньому — лише межа надбавки на землі
- `MOTOR_STOP` без airmode розумію як виняток, а не норму
- Camera control: тип камери визначено (UART або дріт OSD), меню відкривається без арму

## references
- Betaflight pid.c, 4.5-maintenance (pidLevel, calcHorizonLevelStrength, applyAcroTrainer, applyLaunchControl, типові значення профілю) | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/flight/pid.c | primary | A
- Betaflight pid_init.c, 4.5-maintenance (angleGain, horizon*, acroTrainer*, launchControlKi) | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/flight/pid_init.c | primary | A
- Betaflight mixer.c, 4.5-maintenance (3D, dynamic idle, crash flip, MOTOR_STOP) | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/flight/mixer.c | primary | A
- Betaflight mixer_init.c, 4.5-maintenance (коефіцієнти dynamic idle, crashflip, launchControlMixer) | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/flight/mixer_init.c | primary | A
- Betaflight core.c, 4.5-maintenance (tryArm, disarm, canUseLaunchControl, PARALYZE, 3D) | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/fc/core.c | primary | A
- Betaflight msp_box.c, 4.5-maintenance (permanentId режимів, initActiveBoxIds) | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/msp/msp_box.c | primary | A
- Betaflight cli/settings.c, 4.5-maintenance (імена й діапазони змінних) | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/cli/settings.c | primary | A
- Betaflight dshot.c, 4.5-maintenance (кінцеві точки DShot і 3D, оберти моторів) | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/drivers/dshot.c | primary | A
- Betaflight rcdevice_cam.c, 4.5-maintenance (кнопки камери, стіки меню) | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/io/rcdevice_cam.c | primary | A
- Betaflight rc_controls.c, 4.5-maintenance (стік-команди camera control, типові значення 3D) | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/fc/rc_controls.c | primary | A
- Betaflight mixer.c, тег 2025.12.5 (applyCrashFlipModeToMotors, crashflip_rate, dynamic idle) | https://raw.githubusercontent.com/betaflight/betaflight/2025.12.5/src/main/flight/mixer.c | primary | A
- Betaflight core.c, тег 2025.12.5 (crashflip_auto_rearm, FLIP_SWITCH, ALT_HOLD_SW, POS_HOLD_SW) | https://raw.githubusercontent.com/betaflight/betaflight/2025.12.5/src/main/fc/core.c | primary | A
- Betaflight cli/settings.c, тег 2025.12.5 (імена, типові значення й діапазони) | https://raw.githubusercontent.com/betaflight/betaflight/2025.12.5/src/main/cli/settings.c | primary | A
- Betaflight docs: Dynamic Idle | https://betaflight.com/docs/wiki/guides/current/Dynamic-Idle | primary | A
- Betaflight docs: Launch Control | https://betaflight.com/docs/wiki/guides/current/Launch-Control | primary | A
- Betaflight docs: 3D Setup | https://betaflight.com/docs/wiki/guides/current/3D-Setup | primary | B
- Betaflight docs: Acro Trainer | https://betaflight.com/docs/wiki/guides/current/Acro-Trainer | primary | A
- Betaflight docs: RunCam Device Protocol | https://betaflight.com/docs/wiki/guides/current/RunCam-Device-Protocol | primary | B
- Betaflight docs: FPV Camera Control (joystick emulation) | https://betaflight.com/docs/wiki/guides/current/FPV-Camera-Control-Joystick-Emulation | primary | B

## notes
Де документація розходиться з вихідним кодом, модуль іде за вихідним кодом:
- Сторінка Dynamic Idle пише, що до airmode надбавку обмежено «фіксованими 4 %». У 4.5 це `dyn_idle_start_increase` = 50, тобто 5 %, у 2025.12 — `motor_idle`, типово 5.5 %. Секцію «4.2» з підбором через `dshot_idle_value` до 4.3+ не застосовуй: як нижня межа значення не діє.
- Сторінка 3D Setup описує `3d_deadband_*` без застереження про DShot. У коді вони використовуються лише в `analogInitEndpoints()`.
- Моделі мотора (крок 2) і внутрішнього контуру (крок 1) навчальні. Числа обертів і мілісекунд на твоєму апараті будуть іншими, а логіку регуляторів узято з прошивки порядково.

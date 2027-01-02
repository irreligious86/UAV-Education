---
id: bf-arming-safety
title: "Чому не армиться і як не полетіти геть: прапорці арму, runaway takeoff, yaw spin recovery"
level: L2
readingTime: 45 хв
firmware: Betaflight 2025.12 (звірено з 2025.12.5); лабораторну знято на вихідному коді 4.5.x (гілка 4.5-maintenance, 7dcc851; version.h 4.5.6, останній випуск 4.5.5)
status: published
added: 2026-11-14
tags:
  - Betaflight
  - арм
  - безпека
  - runaway takeoff
  - yaw spin
  - airmode
related:
  - bf-setup-scratch
  - f-safety
  - bf-modes-osd
  - bf-failsafe
  - bf-cli
  - bf-blackbox
  - bf-pid-reg-in-bf
  - f-motors-esc
  - diag-troubleshooting
  - bf-led-buzzer
next:
  - bf-filters
source: i18n/en/content/betaflight/bf-arming-safety.md
source_hash: b21c6077f9a5
---

## summary
Довідковий модуль про найчастіше запитання Betaflight: «чому не армиться». Тут повна таблиця 29 прапорців заборони арму версії 2025.12 (`armingDisableFlagNames[]` у `fc/runtime_config.c`; у 4.5 прапорців 26): що зводить кожен прапорець у вихідному коді та як його зняти. Розібрано, де ці прапорці читати: вкладка Setup, `status` у CLI, `MSP_STATUS_EX`, попередження в OSD і код пищалки. Далі — арм тумблером і стіками, PREARM, дизарм, airmode. Окремо розібрано захисти, які спрацьовують уже після арму: runaway takeoff prevention (пороги й умови вимкнення взято з `fc/core.c`), yaw spin recovery і crash recovery. Ще один розділ — який вигляд мають на зльоті переплутані мотори, хибний напрямок обертання і не той проп. Лабораторна на Python: декодер маски прапорців на реальних масках, зокрема пастка з номерами бітів під час переходу 4.5 → 2025.12, і логіка runaway, відтворена з вихідного коду на синтетичних даних. Потім на залізі: зняття прапорців по одному без пропів, тест порядку й напрямку моторів, перший арм без пропів і перше низьке зависання з критеріями переривання.

## theory
### Де читати прапорці
{{diagram:bf-arming-flag-groups|Прапорці заборони арму (26 у 4.5, 29 у 2025.12) зводяться до п'яти дій: прибрати тумблер або газ, дати датчикам заспокоїтися, закрити застосунок/CLI/меню, полагодити моторний протокол або ESC, а після RUNAWAY, CRASH і PARALYZE — дизарм або перезавантаження.}}

Причини заборони арму зберігаються в одній 32-бітній масці (`armingDisableFlags_e`, `fc/runtime_config.h`). Видно її в чотирьох місцях:
- **Betaflight App → Setup → Arming Disable Flags.** Застосунок отримує маску через `MSP_STATUS_EX`. У відповіді є байт із кількістю прапорців (29 у 2025.12, 26 у 4.5) і `uint32` самої маски (`msp/msp.c`).
- **CLI, команда `status`.** Рядок `Arming disable flags:` перелічує імена всіх зведених прапорців від молодшого біта до старшого (`cliStatus()`). Документація попереджає, що на деяких урізаних збірках друкується лише hex. Тоді розшифровуй маску за таблицею своєї версії (крок 1 практики).
- **OSD, елемент Warnings.** Прапорці показуються, **лише поки тумблер ARM увімкнено** і арм заборонено. Імена змінюються кожні 0.5 с. `ARM_SWITCH` (до 2025.12 — `ARMSWITCH`) приховано, якщо є інші причини (`osd/osd_warnings.c`).
- **Пищалка.** Код звучить за кожної невдалої спроби арму з новою причиною: `tryArm()` → `beeperWarningBeeps(ffs(flags))`. Спочатку 4 швидкі сигнали по 50 мс (у 4.5 — 5; `beeperWarningBeeps()` в `io/beeper.c`), потім N/5 довгих (250 мс) і N%5 коротких (50 мс). N = номер біта + 1. Пищалка повідомляє **лише наймолодший біт**, тобто найкритичнішу причину: прапорці відсортовано за важливістю. Приклад: 1 довгий + 1 короткий = 6 = `RUNAWAY`.

{{lesson:bf-led-buzzer|Решта сигналів пищалки: пріоритети умов, маска `beeper`, RX_LOST після падіння і DShot beacon моторами.}}

### Усі 29 прапорців Betaflight 2025.12
Код — це номер для пищалки (біт + 1). Джерело — файл, де прапорець зводиться. Коди 1–25 однакові в 4.5 і 2025.12; умови в рядках 1–25 звірено за вихідним кодом 4.5.x (гілка `4.5-maintenance`, коміт `7dcc851`: у `version.h` стоїть 4.5.6, але такого випуску немає; останній випуск 4.5.5, код `src/` збігається з ним, крім номера версії у `version.h`), рядки 26–29 — за 2025.12.5. У 4.5 прапорців 26: кодів 26–28 немає, а останній прапорець називається `ARMSWITCH` і має код 26.

| Код | Прапорець | Коли зводиться | Що робити |
|---|---|---|---|
| 1 | `NOGYRO` | гіроскоп не знайдено на старті (`fc/init.c`) | не той target або мертвий гіро; у рядку датчиків `status` немає `GYRO=` |
| 2 | `FAILSAFE` | failsafe зняв арм (`FAILSAFE_LANDED`, `flight/failsafe.c`); тримається, доки зв'язок не повернеться на `failsafe_recovery_delay` | повернути зв'язок; знімається після відновлення |
| 3 | `RXLOSS` | немає валідних RC-кадрів 150 мс (у 4.5 — 100 мс); після появи зв'язку тримається `failsafe_recovery_delay` = 5 (0.5 с) | проводка RX, bind, `serialrx_provider`, вкладка Receiver |
| 4 | `NOT_DISARMED` | зв'язок повернувся, а тумблер ARM увімкнено | вимкнути ARM |
| 5 | `BOXFAILSAFE` | увімкнено тумблер режиму FAILSAFE | вимкнути |
| 6 | `RUNAWAY` | спрацював захист runaway takeoff | вимкнути ARM (або дизарм стіками), шукати причину |
| 7 | `CRASH` | `crash_recovery = DISARM` побачив краш | вимкнути ARM, оглянути апарат |
| 8 | `THROTTLE` | газ ≥ `min_check` (1050) | газ униз; перевірити ходи, тример, `rxrange` |
| 9 | `ANGLE` | нахил > `small_angle` (25°) або горизонт ще не оцінено (`isUpright()`) | поставити рівно, відкалібрувати акселерометр; з увімкненим FLIP OVER AFTER CRASH прапорець не ставиться |
| 10 | `BOOTGRACE` | минуло менше за `pwr_on_arm_grace` (5 с) після старту; з DShot — ще й поки не дозволено DShot-команди | почекати |
| 11 | `NOPREARM` | задано діапазон PREARM, а режим вимкнено або він не перемикався з минулого арму | вимкнути й увімкнути PREARM |
| 12 | `LOAD` | за останню секунду запізнилося більше ніж `cpu_late_limit_permille` = 10 (1.0 %) задач | знизити навантаження: частоту PID, зайві функції; дивитися `tasks` |
| 13 | `CALIB` | калібрується гіро, акселерометр, баро або компас; калібрування гіро перезапускається, якщо СКВ > `gyro_calib_noise_limit` (48) | не чіпати апарат ~1.25 с (`gyro_calib_duration` = 125 × 10 мс) |
| 14 | `CLI` | відкрито CLI; прапорець тримається до перезавантаження, `exit noreboot` (є з 4.5.4) його не знімає | `exit` або `save` |
| 15 | `CMS` | відкрито меню OSD (CMS) | вийти з меню |
| 16 | `BST` | Black Sheep Telemetry; ні в 4.5, ні в 2025.12 прапорець ніде не зводиться | — |
| 17 | `MSP` | Betaflight App (Configurator) надіслав `MSP_ARMING_DISABLE` | кнопка Disconnect (за документацією висмикування USB прапорець не знімає) |
| 18 | `PARALYZE` | спрацював режим PARALYZE; режим «липкий» | лише перезавантаження |
| 19 | `GPS` | GPS Rescue налаштовано, а фікса або супутників < `gps_rescue_min_sats` (8) немає; лише до першого арму | чекати супутники або `gps_rescue_allow_arming_without_fix = ON` |
| 20 | `RESCUE_SW` | увімкнено тумблер GPS RESCUE | вимкнути |
| 21 | `DSHOT_TELEM` | `dshot_bidir = ON`, але якийсь ESC не шле eRPM | прошивка ESC з bidir (Bluejay, BLHeli_32, AM32) або `dshot_bidir = OFF` |
| 22 | `REBOOT_REQD` | змінено налаштування, що потребує перезавантаження | перезавантажити |
| 23 | `DSHOT_BBANG` | bit-bang DShot не запустився: конфлікт таймерів або пінів | `dshot_bitbang`, `resource`, `timer` (bf-cli) |
| 24 | `NO_ACC_CAL` | акселерометр не відкалібровано, а ним користується ANGLE, HORIZON, GPS RESCUE, ACRO TRAINER, OSD-елемент або failsafe GPS-RESCUE | Calibrate Accelerometer на рівному столі |
| 25 | `MOTOR_PROTO` | `motor_pwm_protocol = DISABLED` або протокол не запустився | вибрати DSHOT300/600 |
| 26 | `FLIP_SWITCH` | під час turtle (crashflip) тумблер режиму повернули назад за `crashflip_auto_rearm = OFF` (`fc/core.c`) | вимкнути ARM: прапорець знімається ручним дизармом |
| 27 | `ALT_HOLD_SW` | увімкнено тумблер ALTHOLD | вимкнути режим перед армом |
| 28 | `POS_HOLD_SW` | увімкнено тумблер POS HOLD | вимкнути режим перед армом |
| 29 | `ARM_SWITCH` (у 4.5 — `ARMSWITCH`, код 26) | тумблер ARM увімкнено, поки зведено будь-який інший прапорець; після дизарму GPS Rescue | вимкнути ARM, спочатку зняти решту прапорців |

Старі імена з форумів: `RPMFILTER` = `DSHOT_TELEM`, `BADRX` = `NOT_DISARMED`; `RESC` — ім'я в enum для `RESCUE_SW`. Прапорця `LAUNCH` немає: launch control арм не забороняє.

Відмінність від **4.5**: там немає `FLIP_SWITCH` (біт 25), `ALT_HOLD_SW` (26) і `POS_HOLD_SW` (27), а останній прапорець називається `ARMSWITCH` і стоїть на біті 25, а не 28. У 2026.6 (2026.6.2 вийшла 17.09.2026, поза базовою версією курсу) на біт 28 став `AUTOPILOT_SW` (код 29: увімкнено тумблер режиму AUTOPILOT; `fc/core.c` зводить його лише під `#if ENABLE_FLIGHT_PLAN && !defined(USE_WING)`, а в тегу 2026.6.2 `USE_FLIGHT_PLAN` задано тільки в цілі SITL), `ARM_SWITCH` зсунувся на біт 29 (код 30), прапорців стало 30 (`fc/runtime_config.h` і `runtime_config.c` тегу 2026.6.2). У декодері нижче це таблиця `F2606` під ключем 30. Номери бітів і коди пищалки після 24-го залежать від версії, тому декодер вибирає таблицю за кількістю прапорців із `MSP_STATUS_EX`.

### Арм тумблером і стіками, PREARM, дизарм
`fc/rc_controls.c`: арм стіками вмикається, лише якщо **немає** діапазону ARM на вкладці Modes **і** `enable_stick_arming = ON` (типово OFF). Жест арму — газ униз + рискання вправо, жест дизарму — газ униз + рискання вліво, обидва утримуються 500 мс (`ARM_DELAY_MS`). Жест арму ігнорується, якщо ввімкнено режим STICK COMMANDS DISABLE.

Арм тумблером: кожен цикл RC, поки ARM увімкнено, викликається `tryArm()`. Якщо в цей момент зведено будь-який прапорець, ставиться `ARM_SWITCH`. Він не дасть апарату заармитися самому, коли зникне причина, — тумблер треба опустити й підняти знову. Для дизарму тумблером потрібно більше ніж три поспіль RC-кадри з вимкненим ARM: випадковий поодинокий кадр дизарму не викличе. За справжньої втрати зв'язку дизарм тумблером не спрацює, доки не повернуться валідні дані (`failsafeIsReceivingRxData()`).

**PREARM**: якщо для нього задано діапазон, арм можливий лише з увімкненим PREARM. Після кожного арму його треба вимкнути й увімкнути знову (прапорець `WAS_ARMED_WITH_PREARM`). Для апаратів 7″ і більших це другий ключ. `prearm_allow_rearm` (з 2025.12, типово OFF) дозволяє переарм без перемикання PREARM; у 4.5 такої змінної немає.

`auto_disarm_delay` = 5 с працює лише в одному поєднанні: увімкнено `MOTOR_STOP`, airmode вимкнено, арм стіками. Тоді після 5 с газу внизу апарат дизармиться сам. За арму тумблером у тій самій ситуації FC лише пищить (`BEEPER_ARMED`). `gyro_cal_on_first_arm = ON` переносить калібрування гіро на момент першого арму. Пищалка повідомляє про арм (`ARMING`; з GPS — `ARMING_GPS_FIX` або `ARMING_GPS_NO_FIX` за кількістю супутників) і про дизарм (`DISARMING`). Після RUNAWAY і CRASH замість сигналу дизарму звучить код прапорця. Окремі події вимикаються командою `beeper -ARMING` та аналогічними.

### Airmode: що робить PID одразу після арму
`feature AIRMODE` увімкнена типово (`config/feature.c`), `pid_at_min_throttle = ON` (і в 4.5, і в 2025.12). Після арму на холостому ході P і D уже працюють, а I обнуляється, поки газ нижче `min_check` і airmode не «заклацнувся». Airmode заклацується, коли газ хоч раз перевищив `airmode_start_throttle_percent` = 25 %. Із цього моменту PID має повну владу й за нульового газу — до самого дизарму (`processRx()`). Два наслідки:
- Переплутаний мотор проявляється вже на холостому ході: апарат «совається», а на відриві одразу перевертається.
- Після посадки із заклацнутим airmode апарат підстрибує і може перевернутися: PID намагається тримати горизонт, упираючись пропами в землю. Лікується дизармом одразу після дотику, а не налаштуванням; автоматично це робить `landing_disarm_threshold` (з 2025.12; 0 = вимк., у 4.5 його немає).

### Runaway takeoff prevention
«Taz», runaway — апарат після арму або на відриві йде в шалене обертання. Захист у `fc/core.c` влаштовано так.

**Спрацювання** (`subTaskPidController`, кожен цикл PID): |pidSum| за будь-якою віссю ≥ 600 **і** гіро за креном або тангажем > 15 °/с чи за рисканням > 50 °/с. Умова має триматися без перерви 75 мс. Після цього `setArmingDisabled(RUNAWAY)` і дизарм. Масштаб: pidSum 1000 = 100 % розмаху мотора, міксер обрізає його до `pidsum_limit` = 500 (рискання 400). Сам pidSum при цьому не обрізається, тож 600 означає, що регулятор уперся в межу й усе одно програє. Гіро-пороги потрібні для столу: без пропів pidSum росте від самих лише стіків, а апарат стоїть — дизарму немає. Перевірка не працює на літаках, під час crash flip, у GPS Rescue і поки підключений застосунок (Betaflight App) тимчасово її вимкнув (`runawayTakeoffTemporaryDisable`). За `MOTOR_STOP` без airmode вона не працює і на газі нижче `min_check`.

**Вимкнення** (`processRx`): накопичується час «нормального польоту». Це моменти, коли газ ≥ `runaway_takeoff_deactivate_throttle_percent` (20 %) і якийсь стік крену, тангажа або рискання відхилено ≥ 15 %, або газ ≥ 40 % (2 × 20, але не більше ніж 75). Додатково |pidSum| за всіма осями має бути < 100. Коли накопичиться `runaway_takeoff_deactivate_delay` = 500 мс (250 мс за газу ≥ 75 %), захист вимикається до перезавантаження. Виняток — арм у режимі crash flip: він вмикає його знову. Відсоток газу рахується як (rc − `min_check`) × 100 / (2000 − `min_check`), тобто 20 % — це приблизно 1240 мкс. Отже, у зависанні без руху стіків на газі 26 % захист не вимкнеться ніколи.

**Зняття прапорця `RUNAWAY`**: опустити ARM або зробити жест дизарму стіками. Потім шукай причину: хибні спрацювання рідкісні, і якщо захист спрацював на відриві, причина майже завжди в моторах, пропах або орієнтації плати. Вимикати його (`runaway_takeoff_prevention = OFF`) документація прямо не радить.

{{diagram:chart-bf-runaway-trip|За інвертованого зворотного зв'язку за креном pidSum проходить 600 через 217 мс після відриву, крен лише близько 12°; через 75 мс підтвердження дизарм на 292 мс за крену 45° — до перевертання.}}

### Який вигляд мають помилки моторів на зльоті
| Помилка | Що робить апарат | RUNAWAY? | Перевірка (bf-setup-scratch) |
|---|---|---|---|
| Ліві та праві мотори переставлено (M1↔M3, M2↔M4) або плату повернуто на 180° без `align_board_yaw` | миттєве перевертання через бік на відриві | так, ~0.3 с | вкладка Motors по одному мотору; Setup — модель повторює нахил |
| Переставлено два мотори одного боку (M1↔M2) | втрачає керування за тангажем і рисканням, перекид уперед або назад | так | те саме |
| Один мотор крутиться не в той бік або на ньому проп іншого напрямку | цей кут майже не тягне: перевертання на нього плюс рискання | зазвичай так | смужка скотчу на дзвоні, `dshotprog <i> 7\|8 12` |
| `yaw_motors_reversed` не збігається з пропами (props out/in) | пірует за рисканням на відриві | так (рискання > 50 °/с) | рискання стіком на холостому ході без пропів: які мотори прискорюються |
| Акселерометр не відкалібровано (ANGLE) | дрейф убік, без перевертання | ні | Calibrate Accelerometer |

У QUADX мотор 1 задній правий (CW за props in), 2 передній правий (CCW), 3 задній лівий (CCW), 4 передній лівий (CW). Порядок виправляє `motor_output_reordering` (діалог Reorder motors), напрямок — команди DShot 7/8 + 12. Докладно — у bf-setup-scratch.

### Yaw spin recovery і crash recovery
**Yaw spin recovery** (`sensors/gyro.c`). Якщо |гіро Z| > порога, вмикається режим порятунку. У ньому уставка рискання = 0, I за всіма осями обнуляється, P, D і FF за креном і тангажем обнуляються, межа pidSum за рисканням піднімається до 1000. Без airmode газ ставиться в 0.5 (`flight/mixer.c`). Уся тяга йде на зупинку обертання. Режим вимикається, коли швидкість рискання протримається нижче порога − 100 °/с довше ніж 20 мс. Поріг залежить від `yaw_spin_recovery`: `ON` — рівно `yaw_spin_threshold` (1950, діапазон 500–1950); `AUTO` (типово) — max_yaw + max(max_yaw/4, 200), обмежене 500…1950, де max_yaw — максимальна швидкість рискання поточного профілю рейтів. Для типових рейтів (Actual, `yaw_srate` = 67 → 670 °/с; ті самі в 4.5 і 2025.12) поріг 870 °/с. `OFF` — функцію вимкнено.

**Crash recovery** (`flight/pid.c`) типово `OFF`. Краш детектується, коли одночасно:
- міксер у насиченні
- |ΔD| > `crash_dthreshold` (50 °/с²)
- |похибка| > `crash_gthreshold` (400 °/с)
- |уставка| < `crash_setpoint_threshold` (350 °/с)
Реакція залежить від режиму. `ON` — FC вирівнює апарат до горизонту й обнуляє I. Вихід — коли крен і тангаж менші за `crash_recovery_angle` (10°) і при цьому або минуло `crash_time` (500 мс), або міксер вийшов із насичення, а швидкості за всіма осями менші за `crash_recovery_rate` (100 °/с). `BEEP` — за вихідним кодом (4.5 і 2025.12) те саме вирівнювання плюс пищалка (див. notes). `DISARM` — дизарм і прапорець `CRASH`. У GPS Rescue детектор працює завжди. Для фристайлу й гонок функцію зазвичай не вмикають: удар об ворота вона сприйме за краш.

### Довідник параметрів (2025.12; значення й діапазони ті самі, що в 4.5, крім позначених)
| Параметр | Типово | Діапазон | Зміст |
|---|---|---|---|
| `small_angle` | 25 | 0–180° | максимальний нахил для арму (180 лише у збірках RACE_PRO) |
| `pwr_on_arm_grace` | 5 | 0–30 с | заборона арму після ввімкнення (`BOOTGRACE`) |
| `enable_stick_arming` | OFF | OFF/ON | арм стіками, якщо немає діапазону ARM |
| `auto_disarm_delay` | 5 | 0–60 с | автодизарм за газу внизу (MOTOR_STOP, без airmode, стіки) |
| `gyro_cal_on_first_arm` | OFF | OFF/ON | калібрувати гіро під час першого арму |
| `gyro_calib_duration` | 125 | 50–3000 (×10 мс) | тривалість калібрування гіро |
| `gyro_calib_noise_limit` | 48 | 0–200 | СКВ, за якого калібрування перезапускається |
| `min_check` | 1050 | 750–2250 мкс | поріг «газ унизу» для арму і стік-команд |
| `airmode_start_throttle_percent` | 25 | 0–100 % | газ, після якого airmode заклацується |
| `pid_at_min_throttle` | ON | OFF/ON | P/D працюють на холостому ході |
| `cpu_late_limit_permille` | 10 | 0–100 ‰ | частка запізнілих задач для `LOAD` |
| `runaway_takeoff_prevention` | ON | OFF/ON | захист runaway |
| `runaway_takeoff_deactivate_delay` | 500 | 100–1000 мс | скільки «нормального польоту» накопичити до вимкнення |
| `runaway_takeoff_deactivate_throttle_percent` | 20 | 0–100 % | мінімальний газ для накопичення |
| `yaw_spin_recovery` | AUTO | OFF/ON/AUTO | порятунок із розкручування за рисканням |
| `yaw_spin_threshold` | 1950 | 500–1950 °/с | поріг для режиму ON |
| `crash_recovery` | OFF | OFF/ON/BEEP/DISARM | реакція на краш (профіль PID) |
| `crash_dthreshold` / `crash_gthreshold` / `crash_setpoint_threshold` | 50 / 400 / 350 | 10–2000 / 100–2000 / 50–2000 | пороги детектора крашу |
| `crash_time` / `crash_delay` | 500 / 0 | 100–5000 / 0–500 мс | тривалість і затримка вирівнювання |
| `crash_recovery_angle` / `crash_recovery_rate` / `crash_limit_yaw` | 10 / 100 / 200 | 5–30° / 50–255 °/с / 0–1000 °/с | критерії виходу; обмеження похибки рискання |
| `gps_rescue_allow_arming_without_fix` | OFF | OFF/ON | арм без фікса за налаштованого GPS Rescue |
| `prearm_allow_rearm` | OFF | OFF/ON | переарм без перемикання PREARM (з 2025.12) |
| `landing_disarm_threshold` | 0 | 0–250 | дизарм за ударом під час посадки, 0 = вимк. (з 2025.12, профіль PID) |
| `crashflip_auto_rearm` | OFF | OFF/ON | після turtle армити без ручного дизарму; за OFF зводиться `FLIP_SWITCH` (з 2025.12) |
| `yaw_motors_reversed` | OFF | OFF/ON | props out |
| `motor_output_reordering` | 0,1,2,…,7 | масив | перестановка виходів моторів |
| `dshot_bidir` | OFF | OFF/ON | bidir DShot; за ON потрібен eRPM від кожного ESC |

### Місце в системі

- **Отримує:** валідні RC-кадри й положення тумблерів ARM і PREARM (`bf-modes-osd`); стан failsafe (`bf-failsafe`); eRPM від кожного ESC за `dshot_bidir = ON` (`bf-rpm-filter`); фікс і кількість супутників, якщо налаштовано GPS Rescue (`bf-gps-setup`).
- **Віддає:** дозвіл на арм — міксеру й моторам; ім'я прапорця — в OSD і в `status` (`bf-cli`), код причини — пищалці (`bf-led-buzzer`); дизарм за RUNAWAY — першому зльоту (`bf-setup-scratch`).
- **Якщо помилитися тут:** дозволив арм без фікса (`gps_rescue_allow_arming_without_fix = ON`) → дім не записано → у разі втрати зв'язку GPS Rescue недоступний; розбирається в `bf-failsafe` і `bf-gps-setup`. Не дизармив одразу після дотику із заклацнутим airmode → PID упирається пропами в землю, апарат підстрибує й перевертається; лікується дизармом, а не налаштуванням PID (`bf-pid`).

## practice
> **Паспорт лабораторної**
> - **Мета:** розшифрувати маску прапорців заборони арму, відтворити логіку runaway takeoff і поріг yaw spin recovery, потім зняти прапорці по одному й виконати перше зависання на своєму апараті
> - **Обладнання та ПЗ:** Python (декодер маски, модель `Runaway` за `fc/core.c`); свій апарат на Betaflight 4.5 або 2025.12, Betaflight App, `status`, пульт з ARM на тумблері
> - **Вихідні дані:** п'ять масок із практики й маска 2025.12 `0x10000080`; константи runaway з `fc/core.c`; профіль рейтів для порога AUTO; своя маска зі `status`
> - **Кроки:** 1–3 — розрахунок на Python (декодер, сценарії A–E runaway, поріг yaw spin); залізо: 1–3 — стіл без пропів (прапорці, мотори, перший арм), 4 — перше низьке зависання з пропами
> - **Очікуваний результат:** вивід декодера для своєї маски (прапорці, код пищалки, рядок OSD); результати сценаріїв і свого сценарію; таблиця зняття прапорців; три коди пищалки; газ відриву
> - **Критерії зарахування:** сценарій B — дизарм (217 → 292 мс), сценарій A — вимкнення захисту на 1171 мс; поріг AUTO в межах 500…1950 °/с, 670 °/с дають 870; на залізі — таблиця прапорців і три коди біпера збіглися з декодером, порядок, напрямок і реакція на нахил за QUADX, зависання 10–20 с без критеріїв переривання, газ відриву записано; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** маску прочитано за таблицею не тієї версії — `BIT28?` або `THROTTLE FLIP_SWITCH`; прапорець `MSP` з підключеним Betaflight App; дизарм RUNAWAY на столі — апарат рухали рукою під час арму
> - **Безпека:** пропи зняті до пункту 4, АКБ через «димовловлювач»; нахил рукою не довше ніж 1–2 с, зворотна реакція — стоп; зависання 0.3–0.5 м 10–20 с над травою, нікого ближче ніж 15 м, ти за 5 м позаду; 7″+ та X8 — PREARM, нікого ближче ніж 30 м, прив'язь до кілочка в землі або до вантажу, важчого за сумарну максимальну тягу всіх моторів із запасом 1.5× (крок 4); дизарм за крену понад 20°, обертання за рисканням, RUNAWAY, газу відриву вище 60 % або нижче 12 %, осциляцій

### Крок 1. Декодер маски прапорців
Маску ти побачиш як hex (урізаний `status`, сирий `MSP_STATUS_EX`, лог свого скрипта) або як список імен. Скрипт переводить маску в імена за таблицею потрібної версії, обчислює код пищалки (за молодшим бітом) і показує, що напише OSD. П'ять масок узято з практики: SITL-конфіг із bf-setup-scratch, стіл із підключеним застосунком, увімкнення з піднятим газом і ввімкненим ARM, дизарм після runaway, ESC без bidir. Шоста маска — та сама ситуація «газ + тумблер» у 2025.12, розшифрована спочатку таблицею 4.5, а потім за кількістю прапорців із відповіді MSP. Перші п'ять масок і рядок «5 fast» у виводі знято для 4.5-maintenance; у 2025.12 ті самі ситуації дають `ARM_SWITCH` на біті 28 (маски `0x10000080`, `0x10000020`, `0x10100000`) і 4 швидкі сигнали в преамбулі пищалки.

```python
# Betaflight arming-disable flags: decode a mask from `status` / MSP_STATUS_EX (fc/runtime_config.c, msp/msp.c)
import struct
F45 = ("NOGYRO FAILSAFE RXLOSS NOT_DISARMED BOXFAILSAFE RUNAWAY CRASH THROTTLE ANGLE BOOTGRACE NOPREARM LOAD "
       "CALIB CLI CMS BST MSP PARALYZE GPS RESCUE_SW DSHOT_TELEM REBOOT_REQD DSHOT_BBANG NO_ACC_CAL "
       "MOTOR_PROTO ARMSWITCH").split()                                          # 4.5: 26 flags
F2512 = F45[:25] + ["FLIP_SWITCH", "ALT_HOLD_SW", "POS_HOLD_SW", "ARM_SWITCH"]  # 2025.12: 29 flags
F2606 = F2512[:28] + ["AUTOPILOT_SW", "ARM_SWITCH"]                     # 2026.6: 30 flags
TABLE = {26: F45, 29: F2512, 30: F2606}

def decode(mask, count=26):
    names = TABLE[count]
    nm = lambda b: names[b] if b < len(names) else f"BIT{b}?"
    bits = [b for b in range(32) if mask >> b & 1]
    code = bits[0] + 1                       # tryArm(): beeperWarningBeeps(ffs(flags)) -> lowest bit only
    osd = [nm(b) for b in bits if b != count - 1] or [nm(count - 1)]   # osd_warnings.c hides ARMSWITCH
    print(f"0x{mask:08X} [{count}] {' '.join(nm(b) for b in bits)}")
    print(f"   beeper: 5 fast + {code // 5} long + {code % 5} short = {code} ({nm(bits[0])}); OSD: {' '.join(osd)}")

def mask_of(words, names=F45):
    return sum(1 << names.index(w) for w in words.split())

for words in ("RXLOSS ANGLE BOOTGRACE CLI MOTOR_PROTO", "ANGLE MSP", "THROTTLE ARMSWITCH",
              "RUNAWAY ARMSWITCH", "DSHOT_TELEM ARMSWITCH"):
    decode(mask_of(words))

m = mask_of("THROTTLE ARM_SWITCH", F2512)        # the same situation on 2025.12
decode(m, 26)                                     # wrong table: bit 28 unknown
payload = struct.pack("<HHHIBHBBB", 125, 0, 0b100001, 0, 0, 120, 4, 0, 0) + struct.pack("<BIB", 29, m, 0)
nb = payload[15]; count, flags = struct.unpack_from("<BI", payload, 16 + nb)   # MSP_STATUS_EX layout
decode(flags, count)                              # flag count from the FC picks the right table
```

**Як запустити і як читати.** Збережи блок як `armflags.py` у будь-якій папці й запусти там у терміналі `python3 armflags.py` (у Windows `py armflags.py`); потрібен лише Python, без додаткових пакетів і без польотного контролера. Скрипт збирає три таблиці прапорців (26 прапорців для 4.5, 29 для 2025.12, 30 для 2026.6), переводить кожну маску в імена прапорців, бере молодший встановлений біт для коду пищалки і прибирає прапорець тумблера арму з рядка OSD, коли є інші прапорці. Кожна маска дає два рядки: у першому стоять маска в hex, кількість прапорців у використаній таблиці та імена прапорців; у другому стоять малюнок сигналу пищалки і те, що напише OSD. У `0x01002304 [26]` код дорівнює 3, бо `RXLOSS` займає біт 2, молодший зі встановлених. Для своєї маски допиши рядок у кінець, наприклад `decode(0x02000080)` зі своїм hex або `decode(mask_of("THROTTLE ARMSWITCH"))`, якщо в тебе список імен із 4.5; на 2025.12 передай 29 другим аргументом, як у `decode(0x10000080, 29)`. Блок нижче показує вивід, який має вийти, а список під ним каже, на що дивитися.

```text
0x01002304 [26] RXLOSS ANGLE BOOTGRACE CLI MOTOR_PROTO
   beeper: 5 fast + 0 long + 3 short = 3 (RXLOSS); OSD: RXLOSS ANGLE BOOTGRACE CLI MOTOR_PROTO
0x00010100 [26] ANGLE MSP
   beeper: 5 fast + 1 long + 4 short = 9 (ANGLE); OSD: ANGLE MSP
0x02000080 [26] THROTTLE ARMSWITCH
   beeper: 5 fast + 1 long + 3 short = 8 (THROTTLE); OSD: THROTTLE
0x02000020 [26] RUNAWAY ARMSWITCH
   beeper: 5 fast + 1 long + 1 short = 6 (RUNAWAY); OSD: RUNAWAY
0x02100000 [26] DSHOT_TELEM ARMSWITCH
   beeper: 5 fast + 4 long + 1 short = 21 (DSHOT_TELEM); OSD: DSHOT_TELEM
0x10000080 [26] THROTTLE BIT28?
   beeper: 5 fast + 1 long + 3 short = 8 (THROTTLE); OSD: THROTTLE BIT28?
0x10000080 [29] THROTTLE ARM_SWITCH
   beeper: 5 fast + 1 long + 3 short = 8 (THROTTLE); OSD: THROTTLE
```

Що видно у виводі:
- З п'яти прапорців SITL пищалка повідомить лише `RXLOSS` (код 3). Полагодь його, спробуй заармити й слухай наступний код.
- Коди 6 (`RUNAWAY`) і 21 (`DSHOT_TELEM`) збігаються з таблицею документації для 4.2+. Це перевірка, що декодер і прошивка рахують однаково.
- Маска `0x10000080` з 2025.12 за таблицею 4.5 дає невідомий біт 28, а маска 4.5 `0x02000080` за таблицею 2025.12 читається як `THROTTLE FLIP_SWITCH` — правдоподібно й хибно. Hex без версії прошивки не розшифрувати: номер версії беруть із `version` або з кількості прапорців у `MSP_STATUS_EX`.

### Крок 2. Логіка runaway takeoff на синтетичних даних
Клас `Runaway` — це перенесення рядок у рядок двох шматків `fc/core.c` з тими самими константами: накопичення «нормального польоту» в `processRx()` і перевірка спрацювання в `subTaskPidController()`. Модель апарата навмисно проста: одна вісь крену, P = 45 та I = 80 з типових значень (ті самі в 4.5 і 2025.12; D і FF відкинуто), 12 °/с² кутового прискорення на одиницю pidSum, затримка моторів 20 мс, обмеження `pidsum_limit` 500 і стеля I 400. Скрипт написано за 4.5-maintenance, де стеля — це `iterm_limit` = 400; у 2025.12 змінної `iterm_limit` немає, але стеля та сама: `iterm_windup` 80 % × `pidsum_limit` 500 = 400. Логіка runaway у `fc/core.c` у 2025.12 не змінилася (перейменовано лише `flipOverAfterCrashActive` → `crashFlipModeActive` і `airmodeIsEnabled()` → `isAirmodeEnabled()`), тож вивід чинний для обох версій. Сценарії:
- A — нормальний зліт
- B — інвертований зворотний зв'язок (переплутано ліві та праві мотори)
- C і D — стіл без пропів
- E — зависання без руху стіків

```python
# Betaflight 4.5 runaway takeoff prevention, reproduced from fc/core.c (processRx + subTaskPidController)
# and run on synthetic data. Constants are the firmware's #defines; settings are 4.5 defaults (flight/pid.c).
PIDSUM_TRIP, ACTIVATE_US = 600, 75_000          # RUNAWAY_TAKEOFF_PIDSUM_THRESHOLD, _ACTIVATE_DELAY
GYRO_RP, GYRO_YAW = 15, 50                      # RUNAWAY_TAKEOFF_GYRO_LIMIT_RP/_YAW, deg/s
STICK_PCT, PIDSUM_OK, HIGH_THR = 15, 100, 75    # _DEACTIVATE_STICK_PERCENT, _DEACTIVATE_PIDSUM_LIMIT, _HIGH_THROTTLE_PERCENT
DEACT_THR, DEACT_DELAY_MS = 20, 500             # runaway_takeoff_deactivate_throttle_percent, _deactivate_delay
MIN_CHECK = 1050

class Runaway:
    def __init__(s): s.trig = 0; s.deact = 0; s.acc = 0; s.off = False; s.off_at = None; s.disarmed_at = None
    def rx(s, t, thr_us, stick, pidsum):        # processRx(): learn "stable flight", then switch off
        if s.off: return
        pct = max(0, min(100, (thr_us - MIN_CHECK) * 100 // (2000 - MIN_CHECK)))
        mid = min(DEACT_THR * 2, HIGH_THR)       # constrain(low*2, low*2, 75)
        ok = ((pct >= DEACT_THR and stick >= STICK_PCT) or pct >= mid) and max(map(abs, pidsum)) < PIDSUM_OK
        if ok:
            if s.deact == 0: s.deact = t
            delay = DEACT_DELAY_MS // 2 if pct >= HIGH_THR else DEACT_DELAY_MS
            if t - s.deact + s.acc > delay * 1000: s.off = True; s.off_at = t
        else:
            if s.deact: s.acc += t - s.deact
            s.deact = 0
    def pid(s, t, pidsum, gyro):                 # subTaskPidController(): trip -> setArmingDisabled(RUNAWAY), disarm
        if s.off or s.disarmed_at is not None: return
        if max(map(abs, pidsum)) >= PIDSUM_TRIP and (abs(gyro[0]) > GYRO_RP or abs(gyro[1]) > GYRO_RP or abs(gyro[2]) > GYRO_YAW):
            if s.trig == 0: s.trig = t + ACTIVATE_US
            elif t > s.trig: s.disarmed_at = t
        else:
            s.trig = 0

# Roll axis of a 5" quad: P = 45, I = 80 (PTERM_SCALE 0.032029, ITERM_SCALE 0.244381, flight/pid.h), D/FF omitted.
# Plant: roll acceleration 12 deg/s^2 per pidSum unit (12 000 deg/s^2 at full authority), motor lag tau = 20 ms,
# I is clamped to iterm_limit = 400; mixer clamps the roll command to pidsum_limit = 500 (flight/mixer.c); pidSum itself is not clamped.
KP, KI = 0.032029 * 45, 0.244381 * 80
def fly(sign, thr_profile, stick_profile, setpoint_profile, props=True, hand=None, T=2.0, dt=125e-6):
    r = Runaway(); w = ang = cmd = I = 0.0; w = 5.0 if props else 0.0   # 5 deg/s disturbance at lift-off
    trace = []; t_us = 0; k = 0
    while t_us < T * 1e6:
        t = t_us / 1e6
        sp = setpoint_profile(t)
        err = sp - w
        I = max(-400, min(400, I + KI * err * dt))      # iterm_limit = 400 (flight/pid.c)
        P = KP * err; pidsum = P + I
        if r.disarmed_at is None and props:
            cmd += (max(-500, min(500, pidsum)) - cmd) * dt / 0.020
            w += sign * 12.0 * cmd * dt                 # sign = -1: left/right swapped -> positive feedback
            ang += w * dt
        elif not props:
            w = hand(t) if hand else 0.3                # props off: gyro sees noise or the hand
        if k % 8 == 0:                                  # PID loop 8 kHz, RX checks at ~1 kHz are enough here
            r.rx(t_us, thr_profile(t), stick_profile(t), (pidsum, 0, 0))
        r.pid(t_us, (pidsum, 0, 0), (w, 0, 0))
        if k % 80 == 0: trace.append((round(t, 3), round(pidsum), round(w), round(ang)))
        if r.disarmed_at is not None and t_us > r.disarmed_at + 50_000: break
        t_us += 125; k += 1
    return r, trace

ramp = lambda t: 1000 + min(t / 0.4, 1) * 330          # throttle 1000 -> 1330 us (29 %) in 0.4 s
roll_stick = lambda t: 25 if 0.6 < t < 1.6 else 0       # pilot moves roll 25 % between 0.6 and 1.6 s
sp_stick = lambda t: 100 if 0.6 < t < 1.6 else 0        # setpoint 100 deg/s while the stick is out

def report(name, r, tr, every=None):
    print(f"--- {name}")
    if r.disarmed_at is not None:
        row = min(tr, key=lambda x: abs(x[0] - r.disarmed_at / 1e6))
        print(f"  RUNAWAY: disarm at t = {r.disarmed_at/1e3:.0f} ms, pidSum {row[1]}, gyro {row[2]} deg/s, roll {row[3]} deg")
        trip_start = (r.trig - ACTIVATE_US) / 1e3
        print(f"  pidSum first >= 600 with gyro > 15 deg/s at {trip_start:.0f} ms, +75 ms confirmation")
    when = f" at t = {r.off_at/1e3:.0f} ms" if r.off else ""
    print(f"  prevention switched off for this battery: {r.off}{when}")
    print(f"  max |pidSum| {max(abs(x[1]) for x in tr)}, max |gyro| {max(abs(x[2]) for x in tr)} deg/s")
    if every:
        for row in tr[::every]: print("   t={:5.2f}s pidSum={:5d} gyro={:5d} roll={:4d}".format(*row))

r, tr = fly(+1, ramp, roll_stick, sp_stick)
report("A. correct motor order, normal take-off, roll stick 25 % from 0.6 s", r, tr)
r, tr = fly(-1, ramp, lambda t: 0, lambda t: 0, T=1.0)
report("B. roll feedback inverted (left/right motors swapped M1<->M3, M2<->M4)", r, tr, every=4)
r, tr = fly(+1, lambda t: 1300, lambda t: 60, lambda t: 300, props=False, T=2.0)
report("C. bench, props OFF, roll stick held 60 % (setpoint 300 deg/s), quad on the table", r, tr)
r, tr = fly(+1, lambda t: 1300, lambda t: 60, lambda t: 300, props=False, hand=lambda t: 40 if t > 1.0 else 0.3, T=2.0)
report("D. as C, but from 1.0 s the quad is tilted by hand at 40 deg/s", r, tr)
for lim in (20, 10):
    DEACT_THR = lim
    r, tr = fly(+1, lambda t: 1000 + min(t / 0.4, 1) * 300, lambda t: 0, lambda t: 0, T=3.0)
    print(f"--- E. hover at throttle 1300 us (26 %), sticks centred, deactivate_throttle_percent = {lim}")
    print(f"  prevention switched off: {r.off}")
```

**Як запустити і як читати.** Збережи блок як `runaway.py` і запусти `python3 runaway.py` (у Windows `py runaway.py`); потрібен лише Python. Реального апарата тут ніщо не торкається: скрипт крокує просту одноосьову модель кожні 125 мкс, подає її pidSum і швидкість за гіроскопом у клас `Runaway` і друкує по одному блоку на сценарій, від A до E. У блоці рядок `RUNAWAY: disarm at t = … ms` з'являється, лише коли захист спрацював; рядок після нього дає момент, коли умова спрацювання вперше виконалась, і 75 мс підтвердження; `prevention switched off for this battery: True at t = … ms` означає, що прошивка визнала політ нормальним і перестала перевіряти. Сценарій B ще друкує рядок кожні 40 мс, де видно, як pidSum і швидкість за гіроскопом ростуть разом. Щоб перевірити свій випадок, скопіюй у кінець одну пару `fly(...)` і `report(...)` та зміни газ, стік або функцію `hand`. Блок нижче показує очікуваний вивід, а розбір після нього проходить від A до E.

```text
--- A. correct motor order, normal take-off, roll stick 25 % from 0.6 s
  prevention switched off for this battery: True at t = 1171 ms
  max |pidSum| 162, max |gyro| 147 deg/s
--- B. roll feedback inverted (left/right motors swapped M1<->M3, M2<->M4)
  RUNAWAY: disarm at t = 292 ms, pidSum -1361, gyro 667 deg/s, roll 45 deg
  pidSum first >= 600 with gyro > 15 deg/s at 217 ms, +75 ms confirmation
  prevention switched off for this battery: False
  max |pidSum| 1380, max |gyro| 680 deg/s
   t= 0.00s pidSum=   -7 gyro=    5 roll=   0
   t= 0.04s pidSum=  -16 gyro=    8 roll=   0
   t= 0.08s pidSum=  -36 gyro=   16 roll=   1
   t= 0.12s pidSum=  -82 gyro=   35 roll=   2
   t= 0.16s pidSum= -187 gyro=   79 roll=   4
   t= 0.20s pidSum= -425 gyro=  178 roll=   9
   t= 0.24s pidSum= -917 gyro=  374 roll=  19
   t= 0.28s pidSum=-1275 gyro=  608 roll=  39
   t= 0.32s pidSum=-1380 gyro=  680 roll=  47
--- C. bench, props OFF, roll stick held 60 % (setpoint 300 deg/s), quad on the table
  prevention switched off for this battery: False
  max |pidSum| 832, max |gyro| 0 deg/s
--- D. as C, but from 1.0 s the quad is tilted by hand at 40 deg/s
  RUNAWAY: disarm at t = 1075 ms, pidSum 775, gyro 40 deg/s, roll 0 deg
  pidSum first >= 600 with gyro > 15 deg/s at 1000 ms, +75 ms confirmation
  prevention switched off for this battery: False
  max |pidSum| 832, max |gyro| 40 deg/s
--- E. hover at throttle 1300 us (26 %), sticks centred, deactivate_throttle_percent = 20
  prevention switched off: False
--- E. hover at throttle 1300 us (26 %), sticks centred, deactivate_throttle_percent = 10
  prevention switched off: True
```

Розбір:
- **A.** До 0.6 с газ 29 % (менше ніж 40 %), стіки в центрі — час не накопичується. З 0.6 с стік крену на 25 %, але перші ~70 мс |pidSum| доходить до 162 (> 100), поки апарат розганяється до уставки. Тому захист вимикається на 1171 мс, а не на 1100.
- **B.** Це і є «перевертання на зльоті». Похибка у 5 °/с росте експоненційно, подвоюючись приблизно кожні 35 мс. Поріг 600 пройдено на 217 мс за крену близько 12°, дизарм — на 292 мс за крену 45°. Мотори гаснуть раніше, ніж апарат ляже на спину й піде в бік пілота. Це графік у теорії вище. В I-члені видно насичення на 400: злам кривої близько 245 мс.
- **C і D.** Без пропів pidSum доходить до 832, але гіро біля нуля, тому стіл із гойданням стіків безпечний. Варто нахилити апарат рукою на 40 °/с — через 75 мс дизарм. Це збігається з «Known issues» у документації.
- **E.** Рівне зависання на 26 % газу без руху стіків захист не вимикає. З `runaway_takeoff_deactivate_throttle_percent = 10` поріг «без стіків» падає до 20 %, і захист вимикається. Не знижуй цей параметр заради легкого апарата без потреби: захист вимкнеться раніше, ніж ти переконаєшся, що апарат летить правильно.

### Крок 3. Поріг yaw spin recovery в режимі AUTO
```python
# yaw_spin_recovery = AUTO threshold (sensors/gyro.c initYawSpinRecovery) from the max yaw rate
# of the rate profile (fc/rc.c: maxRcRate = applyRates(axis, 1.0, 1.0)); Actual rates: max = rates * 10 deg/s.
def auto_threshold(max_yaw):
    return max(500, min(1950, max_yaw + max(max_yaw // 4, 200)))   # YAW_SPIN_RECOVERY_THRESHOLD_MIN/MAX
for name, srate in (("4.5 default (yaw_srate 67)", 67), ("cinematic (40)", 40), ("freestyle (100)", 100), ("max (200)", 200)):
    m = srate * 10
    th = auto_threshold(m)
    print(f"{name:28s} max yaw {m:4d} deg/s -> trip {th:4d} deg/s, release below {th - 100} deg/s for 20 ms")
```

**Як запустити і як читати.** Збережи блок як `yawspin.py` і запусти `python3 yawspin.py` (у Windows `py yawspin.py`); потрібен лише Python. Для чотирьох профілів рейтів скрипт бере максимальну швидкість за yaw (`yaw_srate`, помножений на 10, для рейтів Actual), додає її чверть, але не менше 200 °/с, і утримує результат між 500 і 1950 °/с. Кожен рядок виводу показує профіль, його максимальну швидкість за yaw, швидкість за гіроскопом, за якої спрацьовує yaw spin recovery, і швидкість, нижче якої воно відпускає. Для свого профілю додай у список у рядку `for` пару виду `("mine", 80)`, де 80 дорівнює твоєму `yaw_srate`. Блок нижче показує очікуваний вивід.

```text
4.5 default (yaw_srate 67)   max yaw  670 deg/s -> trip  870 deg/s, release below 770 deg/s for 20 ms
cinematic (40)               max yaw  400 deg/s -> trip  600 deg/s, release below 500 deg/s for 20 ms
freestyle (100)              max yaw 1000 deg/s -> trip 1250 deg/s, release below 1150 deg/s for 20 ms
max (200)                    max yaw 2000 deg/s -> trip 1950 deg/s, release below 1850 deg/s for 20 ms
```

AUTO тримає поріг на 25 %, але не менше ніж на 200 °/с вище твоєї максимальної швидкості рискання. За типових рейтів це 870 °/с — близько до значення 850, яке документація радила ставити вручну за `ON`. Останній рядок — пастка: рейти рискання 2000 °/с вищі за стелю 1950. Довгий пірует за стіком запускатиме порятунок, і апарат почне «заїкатися» за рисканням — саме так документація описує надто низький поріг.

### Перехід на реальне залізо
Пропи зняті до пункту 4. АКБ підключається через smoke stopper або з обмеженням струму на першому ввімкненні після паяння.

**1. Зняти прапорці по одному (стіл, пропи зняті).** Увімкни апарат, підключи Betaflight App і запиши в таблицю прапорці з вкладки Setup. Потім виконуй дії по черзі й після кожної знову дивись `status`:

| Дія | Прапорець має зникнути |
|---|---|
| Почекати 5 с, не чіпаючи апарат | `BOOTGRACE`, `CALIB` |
| Увімкнути пульт, дочекатися зв'язку | `RXLOSS` (через 0.5 с) |
| Газ у нуль; перевірити на Receiver, що < 1050 | `THROTTLE` |
| Поставити на рівний стіл; калібрування акселерометра | `ANGLE`, `NO_ACC_CAL` |
| Вибрати DShot, зберегти, перезавантажити | `MOTOR_PROTO`, `REBOOT_REQD` |
| Вийти з CLI (`exit`) | `CLI` |
| Disconnect у Betaflight App | `MSP` |
| Тумблери FAILSAFE і GPS RESCUE вимкнути, PREARM (якщо задано) увімкнути | `BOXFAILSAFE`, `RESCUE_SW`, `NOPREARM` |

Останній `status` знімай через MSP-міст без застосунку або дивись в OSD: застосунок сам ставить `MSP`. Потім навмисно виклич три прапорці й перевір пищалку. ARM увімкнено з піднятим газом → `THROTTLE` (1 довгий + 3 короткі). Апарат нахилено на 40° → `ANGLE` (1 + 4). Тумблер ARM увімкнено до появи зв'язку → спочатку `RXLOSS` (3 короткі), через 0.5 с `NOT_DISARMED` (4 короткі): пищалка повторює код, коли змінюється головна причина.

**2. Порядок і напрямок моторів.** Вкладка Motors, «I understand the risks». По черзі підніми кожен повзунок до ~1100, роз'єм АКБ під рукою: якщо завис застосунок або USB, мотори тримають останнє значення, доки не від'єднаєш АКБ. Має крутитися мотор 1 — задній правий CW, 2 — передній правий CCW, 3 — задній лівий CCW, 4 — передній лівий CW (props in). Напрямок видно за смужкою скотчу на дзвоні. Виправлення — Reorder motors і Motor direction (bf-setup-scratch, крок 7). Потім перевірка без застосунку, апарат заармлено на столі. Нахили його рукою на 10–15° управо: праві мотори мають прискоритися, ліві сповільнитися. Якщо навпаки — це і є «перевертання на зльоті», далі не йди. Нахили вперед: передні мають прискоритися. Рискання стіком управо: мають прискоритися мотори, що обертаються проти годинникової (2 і 3 за props in). Тримай нахил не довше ніж 1–2 с: довгий нахил рукою — це сценарій D, і він закінчиться дизармом за `RUNAWAY`.

**3. Перший арм без пропів.** Betaflight App відключено (інакше `MSP`), ARM на тумблері. Очікуване: сигнал `ARMING`, мотори на холостому ході однаково. Перевір дизарм тумблером, потім повторний арм. Якщо GPS Rescue налаштовано — перевір, що без супутників висить `GPS`. На пропах 7″+ і на X8 PREARM обов'язковий, радіус — 30 м. Якщо стоїть PREARM — перевір, що повторний арм без перемикання PREARM заборонено (`NOPREARM`).

**4. Перше низьке зависання — пропи ставляться тут.** Перевір пропи за схемою props in і затягування. Майданчик — трава, нікого ближче ніж 15 м (7″ і більші та X8 — 30 м), ти за 5 м позаду апарата. Арм в ANGLE, плавно газ до відриву. Зависання 0.3–0.5 м, 10–20 с, посадка, дизарм. Для великого або важкого апарата (7″+) замість вільного зависання — прив'язь: 1.5–2 м шнура від центру рами знизу до кілочка в землі або до вантажу, важчого за сумарну максимальну тягу всіх моторів за даташитом із запасом 1.5× (у 7″ тягоозброєність часто 4–8, і легкий вантаж перетворюється на кистень на шнурі); нікого ближче ніж 30 м. Шнур не має діставати до пропів. **Негайний дизарм** за будь-якої з ознак:
- на відриві апарат нахиляється сильніше ніж на 20° або крутиться за рисканням;
- пищалка видає RUNAWAY (1 довгий + 1 короткий);
- газ відриву вище 60 % або нижче 12 %;
- чути осциляції;
- апарат «ходить» по землі до відриву.

Після зависання посадка й дизарм одразу після дотику (airmode уже заклацнуто, див. теорію). Запиши газ відриву й прапорці після посадки.

**Самоперевірка залізної частини:** таблицю з пункту 1 заповнено, кожен прапорець знято своєю дією, три коди пищалки записано, і вони збігаються з декодером. Порядок, напрямок і реакція на нахил рукою відповідають QUADX. Арм і дизарм тумблером перевірено без пропів. Перше зависання 10–20 с минуло без спрацювання критеріїв переривання, газ відриву записано.

Самоперевірка: лабораторну виконано, коли:
- **Розрахунковий шлях (Python)**: декодер із кроку 1 запущено на п'яти масках і на масці 2025.12 з вибором таблиці за кількістю прапорців. Для своєї маски зі `status` (реальної або з SITL bf-setup-scratch) розписано прапорці, код пищалки й рядок OSD. Скрипт кроку 2 запущено, отримано дизарм у сценарії B (217 → 292 мс) і вимкнення захисту в сценарії A (на 1171 мс). Додано свій сценарій — наприклад, газ ≥ 75 % (затримка 250 мс); його результат ти пояснив собі за умовами спрацювання з теорії, так само як у розборі сценаріїв A–E. Поріг AUTO yaw spin пораховано для твого профілю рейтів, і він лежить у межах 500…1950 °/с; контроль формули — 670 °/с дає 870.
- **Залізо**: виконано самоперевірку залізної частини вище.

**Еталон для самоперевірки.** Декодер правильний, якщо п'ять масок кроку 1 дають ті самі рядки, що в модулі: `0x02000020` — код 6 (`RUNAWAY`), `0x02100000` — код 21 (`DSHOT_TELEM`), а з п'яти прапорців `0x01002304` пищалка повідомляє лише `RXLOSS` (код 3). У розшифруванні з'явився `BIT28?` або правдоподібний `THROTTLE FLIP_SWITCH` — маску прочитано за таблицею не тієї версії: вибирай таблицю за кількістю прапорців (26 або 29). У сценарії A захист вимкнувся на 1100 мс замість 1171 — модель накопичує час і тоді, коли |pidSum| > 100; у сценарії C вийшов дизарм — пропущено умову за гіроскопом (> 15 °/с).

## diagnostics
- **Симптом:** апарат не армиться, у Betaflight App прапорець `MSP`
  - Можлива причина: застосунок сам забороняє арм, поки підключений.
  - Що зробити: Disconnect; за документацією висмикування USB прапорець не знімає. Арм перевіряти без застосунку.
- **Симптом:** на столі армиться, у полі — ні (або навпаки)
  - Можлива причина: `ANGLE` на нерівній землі (> 25°), `MSP`/`CLI` на столі, `GPS` без супутників у полі.
  - Що зробити: прочитати прапорець в OSD з увімкненим ARM; не піднімати `small_angle` замість того, щоб знайти рівне місце.
- **Симптом:** прапорців у `status` немає, але тумблер не армить
  - Можлива причина: `status` знято з вимкненим ARM; діапазон ARM на вкладці Modes не збігається з реальним значенням каналу; увімкнено ARM і висить `ARM_SWITCH` (у 4.5 — `ARMSWITCH`) після попередньої причини.
  - Що зробити: увімкнути ARM і дивитися Setup/OSD; на Receiver перевірити, що значення каналу не ближче ніж 50 мкс до межі діапазону; опустити й знову підняти тумблер.
- **Симптом:** під час підняття газу апарат миттєво перевертається й дизармиться, пищить 1 довгий + 1 короткий
  - Можлива причина: `RUNAWAY` — переплутано мотори, напрямок обертання, пропи або орієнтацію плати.
  - Що зробити: зняти пропи, пункт 2 практики, вкладка Setup (модель повторює нахил?); `runaway_takeoff_prevention` не вимикати.
  - Наслідки: без захисту — перевертання через 0.3 с, зламані пропи, ризик для пілота.
- **Симптом:** дизарм RUNAWAY на столі без пропів
  - Можлива причина: апарат рухали рукою із заармленими моторами, або довге рискання стіком (поріг 50 °/с).
  - Що зробити: не тримати заармлений апарат у руках; для довгих стендових тестів — Motors tab.
  - Що видно в лозі: `debug_mode = RUNAWAY_TAKEOFF`, debug[1] = 1 за 75 мс до дизарму.
- **Симптом:** `CALIB` не зникає
  - Можлива причина: апарат гойдається або вібрує (вентилятор, стіл), СКВ гіро > `gyro_calib_noise_limit`.
  - Що зробити: поставити нерухомо; не збільшувати ліміт, доки не переконався, що гіро справний.
- **Симптом:** `DSHOT_TELEM` після ввімкнення `dshot_bidir`
  - Можлива причина: ESC без bidir-прошивки (BLHeli_S без Bluejay) або один ESC не відповідає.
  - Що зробити: `dshot_telemetry_info`, прошити Bluejay/AM32 або `dshot_bidir = OFF` (bf-rpm-filter).
- **Симптом:** після кліпу воріт апарат крутиться за рисканням і йде вгору
  - Можлива причина: yaw spin; за `yaw_spin_recovery = OFF` або порога 1950 порятунок вмикається пізно.
  - Що зробити: `AUTO` або `ON` з порогом на 100–200 °/с вище max yaw; газ у нуль, стіки в центр, за затяжного розкручування понад 0.5 с — дизарм.
- **Симптом:** апарат підстрибує або перевертається після дотику під час посадки
  - Можлива причина: airmode заклацнуто, PID тримає горизонт пропами в землю.
  - Що зробити: дизарм одразу після дотику; `landing_disarm_threshold` (з 2025.12) робить це за ударом.

## checklist
- Знаю чотири місця, де читати прапорці, і що OSD показує їх лише з увімкненим ARM
- Можу за кодом пищалки (довгі × 5 + короткі) знайти прапорець у таблиці своєї версії
- Декодер маски запущено; пам'ятаю, що `ARM_SWITCH` — біт 28 (у 4.5 `ARMSWITCH` — біт 25)
- `small_angle`, `pwr_on_arm_grace`, `min_check` — типові значення відомі й не змінювалися без причини
- Порядок, напрямок моторів і реакцію на нахил рукою перевірено без пропів
- `runaway_takeoff_prevention = ON`, `yaw_spin_recovery = AUTO` (або ON з порогом над max yaw)
- Перше зависання — низько або на прив'язі, з критеріями негайного дизарму
- Дизарм одразу після дотику з airmode

## references
- Betaflight runtime_config.c / runtime_config.h (імена й біти прапорців), 4.5-maintenance | https://github.com/betaflight/betaflight/blob/4.5-maintenance/src/main/fc/runtime_config.c | primary | A
- Betaflight core.c (updateArmingStatus, tryArm, runaway takeoff, auto-disarm), 4.5-maintenance | https://github.com/betaflight/betaflight/blob/4.5-maintenance/src/main/fc/core.c | primary | A
- Betaflight rc_controls.c (арм стіками й тумблером, дизарм) | https://github.com/betaflight/betaflight/blob/4.5-maintenance/src/main/fc/rc_controls.c | primary | A
- Betaflight gyro.c (yaw spin recovery, калібрування гіро) | https://github.com/betaflight/betaflight/blob/4.5-maintenance/src/main/sensors/gyro.c | primary | A
- Betaflight pid.c (crash recovery, типові значення runaway і crash_*) | https://github.com/betaflight/betaflight/blob/4.5-maintenance/src/main/flight/pid.c | primary | A
- Betaflight beeper.c (коди попереджень, сигнали арму) | https://github.com/betaflight/betaflight/blob/4.5-maintenance/src/main/io/beeper.c | primary | A
- Betaflight runtime_config.h, тег 2025.12.5 (29 прапорців, ARM_SWITCH = біт 28) | https://github.com/betaflight/betaflight/blob/2025.12.5/src/main/fc/runtime_config.h | primary | A
- Betaflight core.c, тег 2025.12.5 (FLIP_SWITCH, ALT_HOLD_SW, POS_HOLD_SW) | https://github.com/betaflight/betaflight/blob/2025.12.5/src/main/fc/core.c | primary | A
- Betaflight docs: Arming Sequence & Safety | https://betaflight.com/docs/wiki/guides/current/Arming-Sequence-And-Safety | primary | A
- Betaflight docs: Runaway Takeoff Prevention | https://betaflight.com/docs/wiki/guides/current/Runaway-Takeoff-Prevention | primary | A
- Betaflight docs: Yaw Spin Recovery and Gyro Overflow Detect | https://betaflight.com/docs/wiki/guides/current/Yaw-Spin-Recovery-and-Gyro-Overflow-Detect | primary | A
- Oscar Liang: Why your Betaflight drone won't arm | https://oscarliang.com/quad-arming-issue-fix | secondary | B

## notes
Де документація розходиться з вихідним кодом (4.5 і 2025.12), модуль іде за вихідним кодом:
- Сторінка Crash Recovery пише, що `crash_limit_yaw` «скасовує» порятунок у разі перевищення швидкості рискання. У `pid.c` він лише обмежує похибку рискання під час порятунку.
- Та сама сторінка називає `BEEP` режимом «лише пищалка». У `handleCrashRecovery()` (4.5 і 2025.12) вирівнювання виконується і за `BEEP`.
- Сторінка Yaw Spin Recovery описує режими ON/OFF і поріг 1950 як типове значення. Типово `AUTO` (і в 4.5, і в 2025.12), і поріг рахується від рейтів.
- Сторінка Runaway Takeoff Prevention каже, що підключений конфігуратор тимчасово вимикає захист. У прошивці це другий байт команди `MSP_ARMING_DISABLE`, коли застосунок дозволяє арм. За яких дій в інтерфейсі він його шле, тут не перевірено.

Модель апарата в кроці 2 навчальна: часи на реальному апараті будуть іншими, логіка порогів — рядок у рядок із прошивки.

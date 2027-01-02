---
id: diag-logs
title: "Розбір логу після інциденту: один порядок для Betaflight, INAV, ArduPilot і PX4"
level: L2
readingTime: 35 хв
firmware: "Betaflight 2025.12, INAV 9.1, ArduPilot 4.7, PX4 1.18"
status: published
added: 2026-12-16
tags:
  - логи
  - діагностика
  - Blackbox
  - DataFlash
  - ULog
  - розбір інциденту
related:
  - diag-troubleshooting
  - bf-blackbox
  - inav-blackbox
  - ap-logs
  - px4-logs
next:
  - ops-case-studies
source: i18n/en/content/foundation/diag-logs.md
source_hash: 4cfb48a5aab3
---

## summary
Лог відповідає на запитання «що сталося», лише якщо читати його по порядку: спершу чи він цілий, потім хто зупинив мотори і чому, потім що змінилося перед цим — режим, зв’язок, живлення, — і лише після цього вібрації, мотори й навігація. Модуль дає цей порядок один на чотири прошивки: таблицю, де в Betaflight, INAV, ArduPilot і PX4 лежить відповідь на кожен крок, налаштування запису до польоту, інструменти, пастки, спільні для всіх, і картку інциденту, яку заповнюєш після будь-якого розбору. Подробиці кожної прошивки — у `bf-blackbox`, `inav-blackbox`, `ap-logs` і `px4-logs`; тут — те, що їх пов’язує.

## theory
### П’ять запитань до будь-якого логу
1. **Лог цілий?** Скільки він триває, чи є діри в часі, як він закінчується. Лог, обірваний у повітрі без події дизарму, — це живлення або перезавантаження польотника, а не «прошивка збожеволіла».
2. **Хто зупинив мотори і чому?** У кожної прошивки є код причини дизарму. Це перший рядок розбору, а не останній.
3. **Що змінилося за 10–20 секунд до цього?** Режим і хто його змінив, сигнал пульта, напруга, супутники.
4. **Що робила механіка?** Вібрації, мотор в упорі, розбаланс моторів.
5. **Що бачила навігація?** Супутники, точність, довіра оцінювача до позиції.

Порядок важливий. Графіки PID і спектр шуму цікаві, але якщо лог закінчився через failsafe, розбирати фільтри безглуздо: спершу зв’язок. І навпаки, «втрата сигналу» на графіку RSSI нічого не пояснює, якщо дизарм був тумблером.

### Увімкнути запис до польоту
Лог, якого немає, не розбереш. Найчастіші причини порожнього розбору — запис вимкнено або він закінчується раніше, ніж сталося цікаве.

| | Betaflight 2025.12 | INAV 9.1 | ArduPilot 4.7 | PX4 1.18 |
|---|---|---|---|---|
| Куди пише | `blackbox_device`: SPIFLASH, SDCARD, SERIAL | функцію `BLACKBOX` увімкнено (`feature`), `blackbox_device`: SPIFLASH, SDCARD, SERIAL | `LOG_BACKEND_TYPE`, зазвичай файл на карті: `/APM/LOGS/00000042.BIN` | `SDLOG_BACKEND`: біт 0 — карта, біт 1 — MAVLink |
| Що і як часто | `blackbox_sample_rate` (1/1, 1/2, … від частоти PID), групи полів | `blackbox_rate_num`/`denom`, групи полів (`blackbox` у CLI) | `LOG_BITMASK` (Copter: 180222 за замовчуванням) | `SDLOG_PROFILE` (за замовчуванням 1, Default) |
| Коли | від арму до дизарму; `blackbox_mode = ALWAYS` — завжди | `blackbox_arm_control`: 0 — до дизарму, 1…60 — ще стільки секунд після, −1 — завжди | від арму і ще 15 с після дизарму; `LOG_DISARMED` — і до арму | `SDLOG_MODE`: 0 — від арму до дизарму, 1 — від завантаження до дизарму, 2 — до вимкнення |
| Як забрати | Betaflight App, вкладка Blackbox, режим USB-диска | Configurator; карта або команда CLI `msc` | вийняти карту; Mission Planner: DataFlash Logs, Download DataFlash Log Via Mavlink | вийняти карту; QGC: Analyze Tools, Log Download |
| Формат | `.BBL` (Blackbox) | `.TXT` (Blackbox INAV) | `.BIN` (DataFlash) | `.ulg` (ULog) |

Два налаштування варто змінити до першого серйозного польоту:
- **Хвіст після дизарму.** В INAV за замовчуванням лог закінчується в момент дизарму; `blackbox_arm_control = 5` дає п’ять секунд після — видно, що було після удару. ArduPilot пише 15 секунд після дизарму сам.
- **Місце на носії.** Флеш Betaflight та INAV на 2–16 МБ заповнюється за хвилини: перед важливим польотом скачай і зітри. ArduPilot під час завантаження сам стирає старі `.BIN`, доки не звільниться `LOG_FILE_MB_FREE` (500 МБ на SD-карті за замовчуванням), — потрібний лог забирай одразу.

### Один порядок розбору на чотири прошивки
Кроки ті самі, відрізняється лише, де лежить відповідь.

| Крок | Betaflight 2025.12 | INAV 9.1 | ArduPilot 4.7 | PX4 1.18 |
|---|---|---|---|---|
| 1. Лог цілий | кінець: подія `End of log`; діри в часі | рядок `End of log (disarm reason:N)`; діри в часі | час останнього повідомлення проти посадки; `DSF.Dp` — відкинуті записи | `Dropouts` в `ulog_info` |
| 2. Хто зупинив мотори | подія дизарму з кодом причини | число N в `End of log` | `ARM`: `ArmState` = 0 і `Method` | `vehicle_status.latest_disarming_reason` |
| 3. Хто змінив режим | `flightModeFlags` — це перемикачі, не режим | `activeFlightModeFlags` проти `flightModeFlags` | `MODE`: `Mode` і `Rsn` (причина) | `vehicle_status.nav_state` і прапорець `failsafe` |
| 4. Зв’язок | `rxSignalReceived`, `failsafePhase` | `rxSignalReceived`, `failsafePhase` | `ERR` Subsys 5 (`ECode` 1 — failsafe, 0 — знято), `RCIN` | `failsafe_flags.manual_control_signal_lost`, `input_rc` |
| 5. Живлення | `vbatLatest`, струм | `vbat (V)`, `sagCompensatedVBat` | `BAT`, `POWR.Vcc`, `ERR` Subsys 6 | `battery_status`, `failsafe_flags.battery_warning` |
| 6. Вібрації | спектр `gyroUnfilt` в Explorer | `accVib` | `VIBE`: `VibeX/Y/Z`, `Clip` | `vehicle_imu_status.accel_vibration_metric` |
| 7. Мотори | `motor[n]`, `eRPM[n]` | `motor[n]` | `RCOU.Cn` | `actuator_motors.control[]` |
| 8. Навігація | поля GPS (для GPS Rescue) | `GPS_numSat`, `navEPH`, біт `POS_TRUSTED` у `navFlags` | `GPS.NSats`, `GPS.HDop`, `XKF4`, `ERR` Subsys 11 і 16 | `sensor_gps`, `estimator_status_flags` |

Коди причин дизарму, часті на практиці (повні таблиці — у модулях прошивок і в дереві 6 `diag-troubleshooting`):

| Що сталося | Betaflight | INAV | ArduPilot Copter (`ARM.Method`) | PX4 (`latest_disarming_reason`) |
|---|---|---|---|---|
| тумблер арму | 4 SWITCH | 4 | 2 AUXSWITCH | 2 RC_SWITCH |
| стіки | 3 STICKS | 2 | 0 RUDDER | 1 STICK_GESTURE |
| failsafe зв’язку | 1 FAILSAFE | 6 | 16 RADIOFAILSAFE | 14 FAILSAFE |
| автодизарм після посадки | 9 LANDING (ривок під час торкання), 2 THROTTLE_TIMEOUT | 8 | 13 LANDED, 17 DISARMDELAY | 6 LANDING |
| захист від аварії | 5 CRASH_PROTECTION, 6 RUNAWAY_TAKEOFF | — | 12 CRASH | 14 FAILSAFE і прапорці `failure_detector_status` (власного коду в детектора немає) |

Режим і причину його зміни однаково легко сплутати на всіх прошивках. В ArduPilot причину записано прямо: `MODE.Rsn` 1 — пульт, 3 — failsafe радіо, 4 — failsafe АКБ, 6 — failsafe EKF. У PX4 зміну режиму failsafe-ом показує прапорець `vehicle_status.failsafe` і поля `failsafe_flags`. В INAV відповідь — у різниці двох полів: режим є в `activeFlightModeFlags`, а в `flightModeFlags` (перемикачі) його немає — увімкнув не пілот. У Betaflight режими в лозі — лише перемикачі, тому GPS Rescue через failsafe відрізняють за `failsafePhase` = 6 (GPS_RESCUE).

### Інструменти
| Прошивка | Перший погляд | Свій розбір | Приклад курсу |
|---|---|---|---|
| Betaflight | вкладка Blackbox Viewer у Betaflight App (з 2026.6; окремий Blackbox Explorer, betaflight/blackbox-log-viewer, заморожено) | `blackbox_decode` з betaflight/blackbox-tools → CSV; PIDscope для тюнінгу | `examples/blackbox-grader` |
| INAV | INAV Blackbox Explorer (iNavFlight/blackbox-log-viewer) | `blackbox_decode --merge-gps` з iNavFlight/blackbox-tools → CSV | `examples/inav-blackbox-report` |
| ArduPilot | Mission Planner, UAV Log Viewer | MAVExplorer, `mavlogdump.py --format csv`, `pymavlink` | `examples/log-report` |
| PX4 | Flight Review | `pyulog`: `ulog_info`, `ulog_messages`, `ulog_params`, `ulog2csv`; PlotJuggler | `examples/px4-log-report` |

Бери інструмент своєї прошивки. Explorer і декодер Betaflight відкривають лог INAV лише частково, а Mission Planner не читає ULog.

### Пастки, спільні для всіх прошивок
- **Час логу — не час на годиннику.** Відлік іде від завантаження або від початку запису. Щоб зіставити лог із відео, шукай спільну подію: звуковий сигнал арму (`SYNC_BEEP` у Betaflight та INAV), момент зльоту, удар.
- **Назва коду в програмі може не збігтися з прошивкою.** Окремий Explorer Betaflight 2025.12.1 називає причини дизарму лише до 8, а 9 і 10 показує числом; Explorer INAV узяв таблицю причин у Betaflight. Звіряй число з таблицею з вихідного коду.
- **Перемикач — не режим.** Це правило вище, але в ньому помиляються найчастіше.
- **Детектор аварії — наслідок.** Дизарм через CRASH або RUNAWAY_TAKEOFF каже, що прошивка побачила втрату керування; причина — вище в лозі: мотор, ESC, пропелер.
- **Діра в записі ховає подію.** Якщо в момент відмови в часі діра, спершу носій (флеш повна, повільна карта), потім висновки.
- **Один лог — одна гіпотеза.** Висновок «винен GPS» без рядка логу, де це видно, — здогадка.

### Як ділитися логом
У лозі є координати точки зльоту й маршрут: поля GPS у Blackbox, повідомлення `GPS` і `POS` у DataFlash, `vehicle_global_position` і `sensor_gps` в ULog. Flight Review за замовчуванням публікує лог відкрито на logs.px4.io. Перш ніж викласти лог на форум, виріши, чи готовий показати, де живеш і літаєш; якщо ні — злітай для тестового логу в іншому місці або викладай вивід звіту, а не файл.

### Картка інциденту
Після будь-якого розбору заповни одну картку. Вона коротша за звіт і змушує відповісти на всі п’ять запитань.

```text
Апарат, прошивка:         квадрокоптер 5", INAV 9.1
Що бачив пілот:           у місії сам пішов додому, сів
Лог:                      LOG00001.TXT, 104 с, діра 304 мс на 63 с
Хто зупинив мотори:       disarm reason 6 (failsafe), посадка вдома
Що змінилося перед цим:   70.0 с сигнал зник, 70.6 с RTH через failsafe (у перемикачах NAVWP)
Механіка:                 accVib x3.5 з 40 с, мотор 3 на 9 % вище за інші
Живлення:                 4S, мінімум 3.24 В на банку на 71.7 с, 547 мА·год
Навігація:                52–56 с 5 супутників, navEPH 11.5 м, відхід на 8.6 м
Висновок:                 зв’язок — антена приймача; пропелер або мотор 3; GPS — установка антени
Що полагодити й перевірити: пропелер 3 і вібрації — висіння 1 хв, accVib у нормі;
                          приймач — перевірка дальності; GPS — 10 хв на землі, супутники >= 8
```

Якщо причину знайти не вдалося, так і пиши: «не встановлено». Картка з чесним «не встановлено» корисніша за вигадану причину: вона лишається відкритою, і наступний лог доповнить її.

### Місце в системі
- **Отримує:** логи та їхній формат із модулів прошивок (`bf-blackbox`, `inav-blackbox`, `ap-logs`, `px4-logs`); запитання, з якого починати, — з дерева діагностики (`diag-troubleshooting`, дерево 6).
- **Віддає:** картку інциденту в журнал апарата (`ops-maintenance`) і в розбір випадків (`ops-case-studies`); причину — у свою підсистему: зв’язок, живлення, механіка, навігація.
- **Якщо помилитися тут:** почав із графіків PID → розбираєш фільтри, а лог закінчився через failsafe зв’язку. Сприйняв перемикач за режим → шукаєш несправність пульта, а RTH увімкнув failsafe. Не ввімкнув хвіст після дизарму → після удару нічого дивитися. Увімкнув і перепрошив апарат до копіювання логу → логу більше немає.

## practice
> **Паспорт лабораторної**
> - **Мета:** опанувати один порядок розбору логу: налаштувати запис на своїй прошивці, знайти в лозі причину дизарму, заповнити картку інциденту за синтетичним логом і прочитати чотири фрагменти різних прошивок
> - **Обладнання та ПЗ:** свій апарат на будь-якій із чотирьох прошивок або SITL (ArduPilot, INAV, PX4); Configurator, Mission Planner або QGroundControl; Python 3 і приклад курсу `examples/inav-blackbox-report` (без сторонніх пакетів)
> - **Вихідні дані:** таблиці теорії; синтетичний лог `make_bbcsv.py`; чотири фрагменти в кроці 3; свій лог або лог із форуму
> - **Кроки:** 1 — стіл без пропелерів (запис і дизарм тумблером); 2 — синтетичний лог і картка; 3 — чотири фрагменти; 4 — свій лог
> - **Очікуваний результат:** лог зі столу, у якому знайдено код дизарму тумблером; дві картки інциденту (синтетика і свій лог); відповіді за чотирма фрагментами
> - **Критерії зарахування:** код дизарму зі столу збігся з таблицею; у картці кожен рядок підтверджено полем логу й часом; за фрагментами названо причину і поле, де її видно; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** логу немає — запис вимкнено (в INAV — функцію `BLACKBOX`) або флеш повна; причину дизарму шукають у графіках замість коду; перемикач сприймають за режим; час логу порівнюють із годинником
> - **Безпека:** крок 1 — лише без пропелерів; апарат на столі, АКБ під наглядом; свій політ для кроку 4 — за правилами майданчика, нікого ближче 15 м (30 м для 7″+ та для X8), при розгойдуванні чи зносі — одразу посадка

### Крок 1. Запис і дизарм на столі
Зніми пропелери. Перевір запис за таблицею «Увімкнути запис до польоту» для своєї прошивки: носій, коли пише, чи є місце. В INAV постав `blackbox_arm_control = 5`. Арм тумблером, 20–30 секунд поворуши стіками, газ у нуль, дизарм тумблером (PX4 — у Stabilized: в Altitude і Position він відмовляє в дизармі, доки не вирішить, що сів). Якщо мотори не зупинилися, від'єднай АКБ. Скачай лог і знайди в ньому код дизарму: Betaflight — подія дизарму в Explorer, INAV — `grep -a "End of log" LOG00001.TXT`, ArduPilot — повідомлення `ARM` з `ArmState` = 0, PX4 — `latest_disarming_reason` в `ulog_messages` або Flight Review. Якщо апарата немає, зроби те саме в SITL: арм і дизарм із пульта або з наземної станції.

### Крок 2. Картка за синтетичним логом
```bash
cd examples/inav-blackbox-report
python make_bbcsv.py LOG00001.01.csv
python bb_report.py LOG00001.01.csv --acc1g 4096
```

**Куди це вводити.** У термінал, у теці репозиторію курсу: отримай його командою `git clone https://github.com/irreligious86/UAV-Education.git` і починай із теки `UAV-Education` (у Linux, macOS або WSL; якщо `python` не знайдено, набирай `python3`). Потрібен лише Python 3: ні бібліотеки, ні плата, ні власний лог не потрібні. Перший рядок переходить у теку з двома скриптами. Другий записує `LOG00001.01.csv` — вигаданий політ INAV завдовжки 104 с із навмисно закладеними дефектами, у тому самому форматі, який друкує `blackbox_decode`. Третій читає цей файл і друкує по рядку на кожну знахідку, з `info`, `WARN` або `FAIL` на початку; `--acc1g 4096` повідомляє йому, який показ акселерометра дорівнює 1 g. Ти маєш побачити 26000 кадрів, втрату RC-сигналу з 70 с разом із `RTH by failsafe` і рядки `FAIL` щодо вібрації та GPS. Ці рядки і є звіт, за яким ти заповнюєш картку інциденту; її шаблон стоїть вище, у теорії («Картка інциденту»).

Заповни картку інциденту за звітом, ідучи п’ятьма запитаннями: цілісність, хто зупинив мотори, що змінилося, механіка, навігація. У синтетиці немає файлу `.TXT`, тому причину дизарму візьми з уроку `inav-blackbox`: failsafe-посадка закінчує лог причиною 6.

### Крок 3. Чотири фрагменти: хто зупинив мотори і чому
Для кожного фрагмента дай відповідь: хто зупинив мотори, чому, у якому полі це видно і що робити далі.
1. **Betaflight.** `rxSignalReceived` падає в 0 на 182.40 с і більше не повертається; на 183.90 с подія дизарму з причиною 1; `failsafe_procedure` = DROP.
2. **INAV.** На 61.0 с у `flightModeFlags` з’являється `NAVRTH`, в `activeFlightModeFlags` — `NAV_RTH`; `navState` проходить RTH до посадки; `rxSignalReceived` = 1 весь час; файл закінчується рядком `End of log (disarm reason:8)`.
3. **ArduPilot Copter.** `MODE` з `ModeNum` 9 (Land) і `Rsn` 4; поруч `ERR` з `Subsys` 6 і `ECode` 1; потім `EV` 18 (LAND_COMPLETE) і `ARM` з `ArmState` 0 і `Method` 13.
4. **PX4.** `nav_state` змінюється з 2 (POSCTL) на 5 (AUTO_RTL), прапорець `failsafe` = true, `failsafe_flags.manual_control_signal_lost` = true; після посадки `latest_disarming_reason` = 6.

### Крок 4. Свій лог
Візьми свій лог із польоту (або лог із форуму з описом, що бачив пілот) і заповни картку. Кожен рядок картки має посилатися на поле логу й час. Якщо причину не знайдено, напиши «не встановлено» і що треба записати наступного разу, щоб її знайти.

### Лабораторна
Запис налаштовано й перевірено дизармом на столі, дві картки заповнено за п’ятьма запитаннями, чотири фрагменти розібрано.

Самоперевірка: лабораторну виконано, коли в лозі зі столу знайдено код дизарму тумблером і він збігся з таблицею (Betaflight 4, INAV 4, ArduPilot `Method` 2, PX4 2); картка за синтетикою називає діру запису 304 мс на 63 с, втрату сигналу на 70.0 с і RTH через failsafe на 70.6 с при перемикачах на місії, вібрації з 40 с і мотор 3, поганий GPS на 52–56 с; за кожним із чотирьох фрагментів названо причину, поле й наступний крок; а в картці свого логу в кожного рядка є поле й час або стоїть «не встановлено».

**Еталон для самоперевірки.** Фрагменти: (1) Betaflight — failsafe зв’язку: сигнал зник на 182.40 с, через 1.5 с (`failsafe_delay` = 15 за замовчуванням) прошивка дизармила з причиною 1 FAILSAFE, а DROP — це падіння; далі — чому зник зв’язок (дерево 5 `diag-troubleshooting`) і чи варто ставити GPS Rescue; (2) INAV — нічого не зламано: RTH увімкнув пілот (`NAVRTH` є в перемикачах), зв’язок був, апарат сів і дизармився за посадкою, причина 8; (3) ArduPilot — failsafe АКБ увімкнув Land (`Rsn` 4, `ERR` 6/1), апарат сів і дизармився після посадки (`Method` 13 LANDED); далі — `BAT`: напруга, струм і ємність, пороги `BATT_LOW_VOLT` і `BATT_LOW_MAH`; (4) PX4 — failsafe втрати пульта ввімкнув повернення, апарат сів, дизарм за посадкою (6), а не через failsafe: мотори зупинив детектор посадки. Типові неправильні: «у фрагменті 2 спрацював failsafe» — ні, `rxSignalReceived` = 1 і режим є в перемикачах; «у фрагменті 3 дизармив failsafe АКБ» — ні, failsafe змінив режим, а дизарм зробила посадка; «у фрагменті 4 причина 14» — 14 була б, якби failsafe дизармив сам.

## diagnostics
- **Симптом:** логу після польоту немає зовсім
  - Можлива причина: запис вимкнено (в INAV — функцію `BLACKBOX`), не той носій, флеш повна, у PX4 `SDLOG_MODE` або карта не та.
  - Що зробити: перевірити за таблицею «Увімкнути запис до польоту», записати лог на столі (крок 1) до наступного польоту.
- **Симптом:** лог обривається в повітрі, коду дизарму немає
  - Можлива причина: зникло живлення або польотник перезавантажився (brownout); відлетіла АКБ.
  - Що зробити: напруга в останні секунди, роз’єм і пайка АКБ, BEC — дерево 6, крок 2 `diag-troubleshooting`.
- **Симптом:** код причини в програмі має вигляд числа або назва не пасує до події
  - Можлива причина: програма знає не всі коди або взяла таблицю в іншої прошивки.
  - Що зробити: звірити число з таблицею з вихідного коду в модулі своєї прошивки.
- **Симптом:** RTH або посадка «увімкнулися самі»
  - Можлива причина: failsafe, геозона, батарея; або зачеплено перемикач.
  - Що зробити: крок 3 порядку — перемикачі проти режиму (INAV), `MODE.Rsn` (ArduPilot), прапорець `failsafe` (PX4), `failsafePhase` (Betaflight).
- **Симптом:** у момент відмови діра в часі
  - Можлива причина: повільна або повна карта, флеш закінчилася.
  - Що зробити: спершу носій, потім висновки; в ArduPilot — `DSF.Dp`, у PX4 — `Dropouts`.

## references
- Betaflight 2025.12.5 — src/main/fc/core.h, причини дизарму (дата звернення 2026-12-16) | https://github.com/betaflight/betaflight/blob/2025.12.5/src/main/fc/core.h | primary | A
- Betaflight 2025.12.5 — src/main/blackbox/blackbox.c (дата звернення 2026-12-16) | https://github.com/betaflight/betaflight/blob/2025.12.5/src/main/blackbox/blackbox.c | primary | A
- Blackbox flight data recorder — Betaflight Documentation | https://betaflight.com/docs/wiki/guides/current/Black-Box-logging-and-usage | primary | A
- Blackbox Explorer Is Now Part of the App — Betaflight blog, 2026-08-20 (accessed 2026-12-21) | https://betaflight.com/blog/2026/08/20/blackbox-explorer-is-now-part-of-the-app | primary | A
- betaflight/blackbox-log-viewer 2025.12.1 — src/flightlog_fielddefs.js, FLIGHT_LOG_DISARM_REASON (accessed 2026-12-21) | https://github.com/betaflight/blackbox-log-viewer/blob/2025.12.1/src/flightlog_fielddefs.js | primary | A
- INAV 9.1.0 — src/main/fc/fc_core.h, disarmReason_t (дата звернення 2026-12-16) | https://github.com/iNavFlight/inav/blob/9.1.0/src/main/fc/fc_core.h | primary | A
- INAV 9.1.0 — src/main/blackbox/blackbox.c (дата звернення 2026-12-16) | https://github.com/iNavFlight/inav/blob/9.1.0/src/main/blackbox/blackbox.c | primary | A
- ArduPilot Copter-4.7.2 — libraries/AP_Arming/AP_Arming.h, поле Method (дата звернення 2026-12-16) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/libraries/AP_Arming/AP_Arming.h | primary | A
- ArduPilot Copter-4.7.2 — libraries/AP_Vehicle/ModeReason.h (дата звернення 2026-12-16) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/libraries/AP_Vehicle/ModeReason.h | primary | A
- Diagnosing problems using Logs — ArduPilot Copter | https://ardupilot.org/copter/docs/common-diagnosing-problems-using-logs.html | primary | A
- PX4-Autopilot v1.18.0 — msg/versioned/VehicleStatus.msg (дата звернення 2026-12-16) | https://github.com/PX4/PX4-Autopilot/blob/v1.18.0/msg/versioned/VehicleStatus.msg | primary | A
- PX4-Autopilot v1.18.0 — msg/FailsafeFlags.msg (дата звернення 2026-12-16) | https://github.com/PX4/PX4-Autopilot/blob/v1.18.0/msg/FailsafeFlags.msg | primary | A
- PX4 Guide v1.18: Flight Log Analysis | https://docs.px4.io/v1.18/en/log/flight_log_analysis.html | primary | A

## checklist
- Запис на своїй прошивці перевірено на столі до першого серйозного польоту
- Хвіст після дизарму ввімкнено (INAV `blackbox_arm_control`; ArduPilot пише сам)
- Розбір починаю з цілісності логу й коду дизарму, а не з графіків
- Перемикач відрізняю від режиму і знаю, де на своїй прошивці записано, хто змінив режим
- Після розбору заповнюю картку інциденту, у кожному рядку — поле й час
- Перед публікацією логу вирішую, чи можна показувати координати

## notes
- Коди причин дизарму й режимів — за вихідним кодом: Betaflight 2025.12.5 (`fc/core.h`, `blackbox.c`, `flight/failsafe.h`), INAV 9.1.0 (`fc/fc_core.h`, `blackbox.c`), ArduPilot Copter-4.7.2 (`AP_Arming.h`, `ModeReason.h`, `AP_Logger.h`, `ArduCopter/events.cpp`, `mode_land.cpp`, `motors.cpp`), PX4 v1.18.0 (`VehicleStatus.msg`, `FailsafeFlags.msg`). Налаштування запису — за тими самими тегами; подробиці й посилання на файли — у модулях прошивок.
- Формат INAV перевірено на справжніх логах із SITL INAV 9.1.0 і `blackbox_decode` cf74006 (див. `inav-blackbox`). Фрагменти кроку 3 складено за вихідним кодом, а не знято зі справжніх польотів: числа часу умовні, коди й поля — справжні.
- Картка інциденту в теорії — за звітом синтетичного логу `examples/inav-blackbox-report`, знятим запуском скрипта.

---
id: diag-logs
title: "Разбор лога после инцидента: один порядок для Betaflight, INAV, ArduPilot и PX4"
level: L2
readingTime: 35 мин
firmware: "Betaflight 2025.12, INAV 9.1, ArduPilot 4.7, PX4 1.18"
status: published
added: 2026-12-16
tags:
  - логи
  - диагностика
  - Blackbox
  - DataFlash
  - ULog
  - разбор инцидента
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
Лог отвечает на вопрос «что случилось», только если читать его по порядку: сначала цел ли он, потом кто остановил моторы и почему, потом что изменилось перед этим — режим, связь, питание, — и только после этого вибрации, моторы и навигация. Модуль даёт этот порядок один на четыре прошивки: таблицу, где в Betaflight, INAV, ArduPilot и PX4 лежит ответ на каждый шаг, настройку записи до полёта, инструменты, ловушки, общие для всех, и карточку инцидента, которую заполняешь после любого разбора. Подробности каждой прошивки — в `bf-blackbox`, `inav-blackbox`, `ap-logs` и `px4-logs`; здесь — то, что их связывает.

## theory
### Пять вопросов к любому логу
1. **Лог целый?** Сколько он длится, есть ли дыры во времени, как он кончается. Лог, оборванный в воздухе без события дизарма, — это питание или перезагрузка полётника, а не «прошивка сошла с ума».
2. **Кто остановил моторы и почему?** У каждой прошивки есть код причины дизарма. Это первая строчка разбора, а не последняя.
3. **Что изменилось за 10–20 секунд до этого?** Режим и кто его сменил, сигнал пульта, напряжение, спутники.
4. **Что делала механика?** Вибрации, мотор в упоре, разбаланс моторов.
5. **Что видела навигация?** Спутники, точность, доверие оценщика к позиции.

Порядок важен. Графики PID и спектр шума интересны, но если лог кончился по failsafe, разбирать фильтры бессмысленно: сначала связь. И наоборот, «потеря сигнала» на графике RSSI ничего не объясняет, если дизарм был тумблером.

### Включить запись до полёта
Лог, которого нет, не разберёшь. Самые частые причины пустого разбора — запись выключена или кончается раньше, чем случилось интересное.

| | Betaflight 2025.12 | INAV 9.1 | ArduPilot 4.7 | PX4 1.18 |
|---|---|---|---|---|
| Куда пишет | `blackbox_device`: SPIFLASH, SDCARD, SERIAL | функция `BLACKBOX` включена (`feature`), `blackbox_device`: SPIFLASH, SDCARD, SERIAL | `LOG_BACKEND_TYPE`, обычно файл на карте: `/APM/LOGS/00000042.BIN` | `SDLOG_BACKEND`: бит 0 — карта, бит 1 — MAVLink |
| Что и как часто | `blackbox_sample_rate` (1/1, 1/2, … от частоты PID), группы полей | `blackbox_rate_num`/`denom`, группы полей (`blackbox` в CLI) | `LOG_BITMASK` (Copter: 180222 по умолчанию) | `SDLOG_PROFILE` (по умолчанию 1, Default) |
| Когда | от арма до дизарма; `blackbox_mode = ALWAYS` — всегда | `blackbox_arm_control`: 0 — до дизарма, 1…60 — ещё столько секунд после, −1 — всегда | от арма и ещё 15 с после дизарма; `LOG_DISARMED` — и до арма | `SDLOG_MODE`: 0 — от арма до дизарма, 1 — от загрузки до дизарма, 2 — до выключения |
| Как забрать | Betaflight App, вкладка Blackbox, режим USB-диска | Configurator; карта или CLI `msc` | вынуть карту; Mission Planner: DataFlash Logs, Download DataFlash Log Via Mavlink | вынуть карту; QGC: Analyze Tools, Log Download |
| Формат | `.BBL` (Blackbox) | `.TXT` (Blackbox INAV) | `.BIN` (DataFlash) | `.ulg` (ULog) |

Две настройки стоит поменять до первого серьёзного полёта:
- **Хвост после дизарма.** В INAV по умолчанию лог кончается в момент дизарма; `blackbox_arm_control = 5` даёт пять секунд после — видно, что было после удара. ArduPilot пишет 15 секунд после дизарма сам.
- **Место на носителе.** Флеш Betaflight и INAV на 2–16 МБ заполняется за минуты: перед важным полётом скачай и сотри. ArduPilot при загрузке сам стирает старые `.BIN`, пока не освободится `LOG_FILE_MB_FREE` (500 МБ на SD-карте по умолчанию), — нужный лог забирай сразу.

### Один порядок разбора на четыре прошивки
Шаги те же, отличается только, где лежит ответ.

| Шаг | Betaflight 2025.12 | INAV 9.1 | ArduPilot 4.7 | PX4 1.18 |
|---|---|---|---|---|
| 1. Лог целый | конец: событие `End of log`; дыры во времени | строка `End of log (disarm reason:N)`; дыры во времени | время последнего сообщения против посадки; `DSF.Dp` — отброшенные записи | `Dropouts` в `ulog_info` |
| 2. Кто остановил моторы | событие дизарма с кодом причины | число N в `End of log` | `ARM`: `ArmState` = 0 и `Method` | `vehicle_status.latest_disarming_reason` |
| 3. Кто сменил режим | `flightModeFlags` — это переключатели, не режим | `activeFlightModeFlags` против `flightModeFlags` | `MODE`: `Mode` и `Rsn` (причина) | `vehicle_status.nav_state` и флаг `failsafe` |
| 4. Связь | `rxSignalReceived`, `failsafePhase` | `rxSignalReceived`, `failsafePhase` | `ERR` Subsys 5 (`ECode` 1 — failsafe, 0 — снят), `RCIN` | `failsafe_flags.manual_control_signal_lost`, `input_rc` |
| 5. Питание | `vbatLatest`, ток | `vbat (V)`, `sagCompensatedVBat` | `BAT`, `POWR.Vcc`, `ERR` Subsys 6 | `battery_status`, `failsafe_flags.battery_warning` |
| 6. Вибрации | спектр `gyroUnfilt` в Explorer | `accVib` | `VIBE`: `VibeX/Y/Z`, `Clip` | `vehicle_imu_status.accel_vibration_metric` |
| 7. Моторы | `motor[n]`, `eRPM[n]` | `motor[n]` | `RCOU.Cn` | `actuator_motors.control[]` |
| 8. Навигация | поля GPS (для GPS Rescue) | `GPS_numSat`, `navEPH`, бит `POS_TRUSTED` в `navFlags` | `GPS.NSats`, `GPS.HDop`, `XKF4`, `ERR` Subsys 11 и 16 | `sensor_gps`, `estimator_status_flags` |

Коды причин дизарма, частые на практике (полные таблицы — в модулях прошивок и в дереве 6 `diag-troubleshooting`):

| Что случилось | Betaflight | INAV | ArduPilot Copter (`ARM.Method`) | PX4 (`latest_disarming_reason`) |
|---|---|---|---|---|
| тумблер арма | 4 SWITCH | 4 | 2 AUXSWITCH | 2 RC_SWITCH |
| стики | 3 STICKS | 2 | 0 RUDDER | 1 STICK_GESTURE |
| failsafe связи | 1 FAILSAFE | 6 | 16 RADIOFAILSAFE | 14 FAILSAFE |
| автодизарм после посадки | 9 LANDING (рывок при касании), 2 THROTTLE_TIMEOUT | 8 | 13 LANDED, 17 DISARMDELAY | 6 LANDING |
| защита от аварии | 5 CRASH_PROTECTION, 6 RUNAWAY_TAKEOFF | — | 12 CRASH | 14 FAILSAFE и флаги `failure_detector_status` (своего кода у детектора нет) |

Режим и причину его смены одинаково просто перепутать на всех прошивках. В ArduPilot причина записана прямо: `MODE.Rsn` 1 — пульт, 3 — failsafe радио, 4 — failsafe АКБ, 6 — failsafe EKF. В PX4 смену режима failsafe-ом показывает флаг `vehicle_status.failsafe` и поля `failsafe_flags`. В INAV ответ — в разнице двух полей: режим есть в `activeFlightModeFlags`, а в `flightModeFlags` (переключатели) его нет — включил не пилот. В Betaflight режимы в логе — только переключатели, поэтому GPS Rescue по failsafe отличают по `failsafePhase` = 6 (GPS_RESCUE).

### Инструменты
| Прошивка | Первый взгляд | Свой разбор | Пример курса |
|---|---|---|---|
| Betaflight | вкладка Blackbox Viewer в Betaflight App (с 2026.6; отдельный Blackbox Explorer, betaflight/blackbox-log-viewer, заморожен) | `blackbox_decode` из betaflight/blackbox-tools → CSV; PIDscope для тюнинга | `examples/blackbox-grader` |
| INAV | INAV Blackbox Explorer (iNavFlight/blackbox-log-viewer) | `blackbox_decode --merge-gps` из iNavFlight/blackbox-tools → CSV | `examples/inav-blackbox-report` |
| ArduPilot | Mission Planner, UAV Log Viewer | MAVExplorer, `mavlogdump.py --format csv`, `pymavlink` | `examples/log-report` |
| PX4 | Flight Review | `pyulog`: `ulog_info`, `ulog_messages`, `ulog_params`, `ulog2csv`; PlotJuggler | `examples/px4-log-report` |

Бери инструмент своей прошивки. Explorer и декодер Betaflight открывают лог INAV лишь частично, а Mission Planner не читает ULog.

### Ловушки, общие для всех прошивок
- **Время лога — не время на часах.** Отсчёт идёт от загрузки или от начала записи. Чтобы сопоставить лог с видео, ищи общее событие: звуковой сигнал арма (`SYNC_BEEP` в Betaflight и INAV), момент взлёта, удар.
- **Имя кода в программе может не совпасть с прошивкой.** Отдельный Explorer Betaflight 2025.12.1 называет причины дизарма только до 8, а 9 и 10 показывает числом; Explorer INAV взял таблицу причин у Betaflight. Сверяй число с таблицей из исходников.
- **Переключатель — не режим.** Это правило выше, но ошибаются в нём чаще всего.
- **Детектор аварии — следствие.** Дизарм по CRASH или RUNAWAY_TAKEOFF говорит, что прошивка увидела потерю управления; причина — выше по логу: мотор, ESC, пропеллер.
- **Дыра в записи прячет событие.** Если в момент отказа во времени дыра, сначала носитель (флеш полна, медленная карта), потом выводы.
- **Один лог — одна гипотеза.** Вывод «виноват GPS» без строчки лога, где это видно, — догадка.

### Как делиться логом
В логе есть координаты точки взлёта и маршрут: поля GPS в Blackbox, сообщения `GPS` и `POS` в DataFlash, `vehicle_global_position` и `sensor_gps` в ULog. Flight Review по умолчанию публикует лог открыто на logs.px4.io. Перед тем как выложить лог на форум, реши, готов ли ты показать, где живёшь и летаешь; если нет — взлетай для тестового лога в другом месте или выкладывай вывод отчёта, а не файл.

### Карточка инцидента
После любого разбора заполни одну карточку. Она короче отчёта и заставляет ответить на все пять вопросов.

```text
Аппарат, прошивка:        квадрокоптер 5", INAV 9.1
Что видел пилот:          в миссии ушёл домой сам, сел
Лог:                      LOG00001.TXT, 104 с, дыра 304 мс в 63 с
Кто остановил моторы:     disarm reason 6 (failsafe), посадка дома
Что изменилось до этого:  70.0 с сигнал пропал, 70.6 с RTH по failsafe (в переключателях NAVWP)
Механика:                 accVib x3.5 с 40 с, мотор 3 на 9 % выше остальных
Питание:                  4S, минимум 3.24 В на банку в 71.7 с, 547 мА·ч
Навигация:                52–56 с 5 спутников, navEPH 11.5 м, уход на 8.6 м
Вывод:                    связь — антенна приёмника; пропеллер или мотор 3; GPS — установка антенны
Что починить и проверить: пропеллер 3 и вибрации — висение 1 мин, accVib в норме;
                          приёмник — проверка дальности; GPS — 10 мин на земле, спутники >= 8
```

Если причину найти не удалось, так и пиши: «не установлено». Карточка с честным «не установлено» полезнее выдуманной причины: она остаётся открытой, и следующий лог дополнит её.

### Место в системе
- **Получает:** логи и их формат из модулей прошивок (`bf-blackbox`, `inav-blackbox`, `ap-logs`, `px4-logs`); вопрос, с которого начинать, — из дерева диагностики (`diag-troubleshooting`, дерево 6).
- **Отдаёт:** карточку инцидента в журнал аппарата (`ops-maintenance`) и в разбор случаев (`ops-case-studies`); причину — в свою подсистему: связь, питание, механика, навигация.
- **Если ошибиться здесь:** начал с графиков PID → разбираешь фильтры, а лог кончился по failsafe связи. Принял переключатель за режим → ищешь неисправность пульта, а RTH включил failsafe. Не включил хвост после дизарма → после удара нечего смотреть. Включил и перепрошил аппарат до копирования лога → лога больше нет.

## practice
> **Паспорт лабораторной**
> - **Цель:** освоить один порядок разбора лога: настроить запись на своей прошивке, найти в логе причину дизарма, заполнить карточку инцидента по синтетическому логу и прочитать четыре фрагмента разных прошивок
> - **Оборудование и ПО:** свой аппарат на любой из четырёх прошивок или SITL (ArduPilot, INAV, PX4); Configurator, Mission Planner или QGroundControl; Python 3 и пример курса `examples/inav-blackbox-report` (без сторонних пакетов)
> - **Исходные данные:** таблицы теории; синтетический лог `make_bbcsv.py`; четыре фрагмента в шаге 3; свой лог или лог с форума
> - **Шаги:** 1 — стол без пропеллеров (запись и дизарм тумблером); 2 — синтетический лог и карточка; 3 — четыре фрагмента; 4 — свой лог
> - **Ожидаемый результат:** лог со стола, в котором найден код дизарма тумблером; две карточки инцидента (синтетика и свой лог); ответы по четырём фрагментам
> - **Критерии зачёта:** код дизарма со стола совпал с таблицей; в карточке каждая строка подтверждена полем лога и временем; по фрагментам названы причина и поле, где она видна; полностью — в «Самопроверке» в конце
> - **Типичные ошибки:** лога нет — запись выключена (в INAV — функция `BLACKBOX`) или флеш полна; причину дизарма ищут в графиках вместо кода; переключатель принят за режим; время лога сравнивают с часами
> - **Безопасность:** шаг 1 — только без пропеллеров; аппарат на столе, АКБ под присмотром; свой полёт для шага 4 — по правилам площадки, никого ближе 15 м (30 м для 7″+ и для X8), при раскачке или уводе — сразу посадка

### Шаг 1. Запись и дизарм на столе
Сними пропеллеры. Проверь запись по таблице «Включить запись до полёта» для своей прошивки: носитель, когда пишет, есть ли место. В INAV поставь `blackbox_arm_control = 5`. Арм тумблером, 20–30 секунд поиграй стиками, газ в ноль, дизарм тумблером (PX4 — в Stabilized: в Altitude и Position он отказывает в дизарме, пока не решит, что сел). Если моторы не остановились, отключи АКБ. Скачай лог и найди в нём код дизарма: Betaflight — событие дизарма в Explorer, INAV — `grep -a "End of log" LOG00001.TXT`, ArduPilot — сообщение `ARM` с `ArmState` = 0, PX4 — `latest_disarming_reason` в `ulog_messages` или Flight Review. Если аппарата нет, сделай то же в SITL: арм и дизарм с пульта или из наземной станции.

### Шаг 2. Карточка по синтетическому логу
```bash
cd examples/inav-blackbox-report
python make_bbcsv.py LOG00001.01.csv
python bb_report.py LOG00001.01.csv --acc1g 4096
```

**Куда это вводить.** В терминал, в папке репозитория курса: получи его командой `git clone https://github.com/irreligious86/UAV-Education.git` и начинай из папки `UAV-Education` (в Linux, macOS или WSL; если `python` не найден, набирай `python3`). Нужен только Python 3: ни библиотеки, ни плата, ни свой лог не нужны. Первая строка переходит в папку с двумя скриптами. Вторая записывает `LOG00001.01.csv` — выдуманный полёт INAV длиной 104 с с нарочно заложенными дефектами, в том же формате, который печатает `blackbox_decode`. Третья читает этот файл и печатает по строке на каждую находку, с `info`, `WARN` или `FAIL` в начале; `--acc1g 4096` сообщает ей, какое показание акселерометра равно 1 g. Ты должен увидеть 26000 кадров, потерю RC-сигнала с 70 с вместе с `RTH by failsafe` и строки `FAIL` по вибрации и GPS. Эти строки и есть отчёт, по которому ты заполняешь карточку инцидента; её шаблон стоит выше, в теории («Карточка инцидента»).

Заполни карточку инцидента по отчёту, идя по пяти вопросам: целость, кто остановил моторы, что изменилось, механика, навигация. В синтетике нет файла `.TXT`, поэтому причину дизарма возьми из урока `inav-blackbox`: failsafe-посадка заканчивает лог причиной 6.

### Шаг 3. Четыре фрагмента: кто остановил моторы и почему
Для каждого фрагмента ответь: кто остановил моторы, почему, в каком поле это видно и что делать дальше.
1. **Betaflight.** `rxSignalReceived` падает в 0 на 182.40 с и больше не возвращается; на 183.90 с событие дизарма с причиной 1; `failsafe_procedure` = DROP.
2. **INAV.** В 61.0 с в `flightModeFlags` появляется `NAVRTH`, в `activeFlightModeFlags` — `NAV_RTH`; `navState` проходит RTH до посадки; `rxSignalReceived` = 1 всё время; файл кончается строкой `End of log (disarm reason:8)`.
3. **ArduPilot Copter.** `MODE` с `ModeNum` 9 (Land) и `Rsn` 4; рядом `ERR` с `Subsys` 6 и `ECode` 1; затем `EV` 18 (LAND_COMPLETE) и `ARM` с `ArmState` 0 и `Method` 13.
4. **PX4.** `nav_state` меняется с 2 (POSCTL) на 5 (AUTO_RTL), флаг `failsafe` = true, `failsafe_flags.manual_control_signal_lost` = true; после посадки `latest_disarming_reason` = 6.

### Шаг 4. Свой лог
Возьми свой лог с полёта (или лог с форума с описанием, что видел пилот) и заполни карточку. Каждая строка карточки должна ссылаться на поле лога и время. Если причина не найдена, напиши «не установлено» и что нужно записать в следующий раз, чтобы её найти.

### Лабораторная
Запись настроена и проверена дизармом на столе, две карточки заполнены по пяти вопросам, четыре фрагмента разобраны.

Самопроверка: лабораторная выполнена, когда в логе со стола найден код дизарма тумблером и он совпал с таблицей (Betaflight 4, INAV 4, ArduPilot `Method` 2, PX4 2); карточка по синтетике называет дыру записи 304 мс в 63 с, потерю сигнала в 70.0 с и RTH по failsafe в 70.6 с при переключателях на миссии, вибрации с 40 с и мотор 3, плохой GPS 52–56 с; по каждому из четырёх фрагментов названы причина, поле и следующий шаг; а в карточке своего лога у каждой строки есть поле и время или стоит «не установлено».

**Эталон для самопроверки.** Фрагменты: (1) Betaflight — failsafe связи: сигнал пропал на 182.40 с, через 1.5 с (`failsafe_delay` = 15 по умолчанию) прошивка дизармила с причиной 1 FAILSAFE, а DROP — это падение; дальше — почему пропала связь (дерево 5 `diag-troubleshooting`) и стоит ли ставить GPS Rescue; (2) INAV — ничего не сломано: RTH включил пилот (`NAVRTH` есть в переключателях), связь была, аппарат сел и дизармился по посадке, причина 8; (3) ArduPilot — failsafe АКБ включил Land (`Rsn` 4, `ERR` 6/1), аппарат сел и дизармился после посадки (`Method` 13 LANDED); дальше — `BAT`: напряжение, ток и ёмкость, пороги `BATT_LOW_VOLT` и `BATT_LOW_MAH`; (4) PX4 — failsafe потери пульта включил возврат, аппарат сел, дизарм по посадке (6), а не по failsafe: моторы остановил детектор посадки. Типичные неверные: «во фрагменте 2 сработал failsafe» — нет, `rxSignalReceived` = 1 и режим есть в переключателях; «во фрагменте 3 дизармил failsafe АКБ» — нет, failsafe сменил режим, а дизарм сделала посадка; «во фрагменте 4 причина 14» — 14 была бы, если бы failsafe дизармил сам.

## diagnostics
- **Симптом:** лога после полёта нет совсем
  - Возможная причина: запись выключена (в INAV — функция `BLACKBOX`), не тот носитель, флеш полна, в PX4 `SDLOG_MODE` или карта не та.
  - Что сделать: проверить по таблице «Включить запись до полёта», записать лог на столе (шаг 1) до следующего полёта.
- **Симптом:** лог обрывается в воздухе, кода дизарма нет
  - Возможная причина: пропало питание или полётник перезагрузился (brownout); отлетела АКБ.
  - Что сделать: напряжение в последние секунды, разъём и пайка АКБ, BEC — дерево 6, шаг 2 `diag-troubleshooting`.
- **Симптом:** код причины в программе выглядит как число или имя не подходит к событию
  - Возможная причина: программа знает не все коды или взяла таблицу у другой прошивки.
  - Что сделать: сверить число с таблицей из исходников в модуле своей прошивки.
- **Симптом:** RTH или посадка «включились сами»
  - Возможная причина: failsafe, геозона, батарея; или переключатель задет.
  - Что сделать: шаг 3 порядка — переключатели против режима (INAV), `MODE.Rsn` (ArduPilot), флаг `failsafe` (PX4), `failsafePhase` (Betaflight).
- **Симптом:** в момент отказа дыра во времени
  - Возможная причина: медленная или полная карта, флеш кончилась.
  - Что сделать: сначала носитель, потом выводы; в ArduPilot — `DSF.Dp`, в PX4 — `Dropouts`.

## references
- Betaflight 2025.12.5 — src/main/fc/core.h, причины дизарма (дата обращения 2026-12-16) | https://github.com/betaflight/betaflight/blob/2025.12.5/src/main/fc/core.h | primary | A
- Betaflight 2025.12.5 — src/main/blackbox/blackbox.c (дата обращения 2026-12-16) | https://github.com/betaflight/betaflight/blob/2025.12.5/src/main/blackbox/blackbox.c | primary | A
- Blackbox flight data recorder — Betaflight Documentation | https://betaflight.com/docs/wiki/guides/current/Black-Box-logging-and-usage | primary | A
- Blackbox Explorer Is Now Part of the App — Betaflight blog, 2026-08-20 (accessed 2026-12-21) | https://betaflight.com/blog/2026/08/20/blackbox-explorer-is-now-part-of-the-app | primary | A
- betaflight/blackbox-log-viewer 2025.12.1 — src/flightlog_fielddefs.js, FLIGHT_LOG_DISARM_REASON (accessed 2026-12-21) | https://github.com/betaflight/blackbox-log-viewer/blob/2025.12.1/src/flightlog_fielddefs.js | primary | A
- INAV 9.1.0 — src/main/fc/fc_core.h, disarmReason_t (дата обращения 2026-12-16) | https://github.com/iNavFlight/inav/blob/9.1.0/src/main/fc/fc_core.h | primary | A
- INAV 9.1.0 — src/main/blackbox/blackbox.c (дата обращения 2026-12-16) | https://github.com/iNavFlight/inav/blob/9.1.0/src/main/blackbox/blackbox.c | primary | A
- ArduPilot Copter-4.7.2 — libraries/AP_Arming/AP_Arming.h, поле Method (дата обращения 2026-12-16) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/libraries/AP_Arming/AP_Arming.h | primary | A
- ArduPilot Copter-4.7.2 — libraries/AP_Vehicle/ModeReason.h (дата обращения 2026-12-16) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/libraries/AP_Vehicle/ModeReason.h | primary | A
- Diagnosing problems using Logs — ArduPilot Copter | https://ardupilot.org/copter/docs/common-diagnosing-problems-using-logs.html | primary | A
- PX4-Autopilot v1.18.0 — msg/versioned/VehicleStatus.msg (дата обращения 2026-12-16) | https://github.com/PX4/PX4-Autopilot/blob/v1.18.0/msg/versioned/VehicleStatus.msg | primary | A
- PX4-Autopilot v1.18.0 — msg/FailsafeFlags.msg (дата обращения 2026-12-16) | https://github.com/PX4/PX4-Autopilot/blob/v1.18.0/msg/FailsafeFlags.msg | primary | A
- PX4 Guide v1.18: Flight Log Analysis | https://docs.px4.io/v1.18/en/log/flight_log_analysis.html | primary | A

## checklist
- Запись на своей прошивке проверена на столе до первого серьёзного полёта
- Хвост после дизарма включён (INAV `blackbox_arm_control`; ArduPilot пишет сам)
- Разбор начинаю с целости лога и кода дизарма, а не с графиков
- Переключатель отличаю от режима и знаю, где на своей прошивке записано, кто сменил режим
- После разбора заполняю карточку инцидента, в каждой строке — поле и время
- Перед публикацией лога решаю, можно ли показывать координаты

## notes
- Коды причин дизарма и режимов — по исходникам: Betaflight 2025.12.5 (`fc/core.h`, `blackbox.c`, `flight/failsafe.h`), INAV 9.1.0 (`fc/fc_core.h`, `blackbox.c`), ArduPilot Copter-4.7.2 (`AP_Arming.h`, `ModeReason.h`, `AP_Logger.h`, `ArduCopter/events.cpp`, `mode_land.cpp`, `motors.cpp`), PX4 v1.18.0 (`VehicleStatus.msg`, `FailsafeFlags.msg`). Настройки записи — по тем же тегам; подробности и ссылки на файлы — в модулях прошивок.
- Формат INAV проверен на настоящих логах из SITL INAV 9.1.0 и `blackbox_decode` cf74006 (см. `inav-blackbox`). Фрагменты шага 3 составлены по исходникам, а не сняты с настоящих полётов: числа времени условные, коды и поля — настоящие.
- Карточка инцидента в теории — по отчёту синтетического лога `examples/inav-blackbox-report`, снятому запуском скрипта.

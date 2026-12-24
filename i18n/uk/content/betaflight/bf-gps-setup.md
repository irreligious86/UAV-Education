---
id: bf-gps-setup
title: "GPS у Betaflight: модулі M8/M10, конфігурація, точність і домашня точка"
level: L2
readingTime: 50 хв
firmware: Betaflight 2025.12 (звірено з 2025.12.5); розбір автоконфігурації і лабораторна — за вихідним кодом 4.5.x (гілка 4.5-maintenance, 7dcc851; version.h 4.5.6, останній випуск 4.5.5) · u-blox M8 (SPG 3.01), M10 (SPG 5.00/5.10)
status: published
added: 2026-11-14
tags:
  - GPS
  - GNSS
  - u-blox
  - M10
  - домашня точка
  - Betaflight
related:
  - bf-failsafe
  - bf-setup-scratch
  - bf-ports
  - bf-cli
  - bf-modes-osd
  - bf-arming-safety
  - est-gnss
  - inav-gps
  - el-peripherals
  - el-emi
  - link-vtx
next: []
source: i18n/en/content/betaflight/bf-gps-setup.md
source_hash: 26749427d2bf
---

## summary
GPS на Betaflight потрібен для GPS Rescue, стрілки дому і швидкості в OSD. Важливо не «супутники є», а «дім записано правильно і курс відомий». Модуль розбирає вибір і підключення u-blox M8 або M10, що Betaflight пише в приймач за `gps_auto_config = ON` (за кодом `io/gps.c`, який у чотирьох місцях розходиться з документацією), змінні `gps_*` і `mag_*`, прапорець арму GPS, запис дому, курс без компаса, OSD, `gpspassthrough` з u-center, холодний, теплий і гарячий старт, DOP і CEP. Лабораторна на Python: парсер UBX за правилами 4.5 перевіряється на реальному записі M8030 (DOP збігся з приймачем до 0.02), потім шість синтетичних логів показують вплив сузір'їв і шуму VTX, плюс навантаження UART. На залізі — супутники за вимкненого і ввімкненого VTX, хронометраж холодного старту і перевірка дому. Сам GPS Rescue — у `bf-failsafe` і `bf-setup-scratch`.

## theory
### Що GPS дає Betaflight 2025.12
Betaflight 2025.12 не літає за точками (це INAV і ArduPilot, `inav-gps`). У 2026.6 з'явилися режими AUTOPILOT (permanentId 56) і WP CAPTURE (57) та команда CLI `waypoint`, але все це під `ENABLE_FLIGHT_PLAN`, а в тегу 2026.6.2 `USE_FLIGHT_PLAN` задано лише в таргеті SITL (`target/common_post.h`, `platform/SIMULATOR/target/SITL/target.h`): на польотних контролерах це експериментальна функція, не для польотів. З 2025.12 він уміє утримувати позицію (режим POS HOLD, id 11, змінні `pos_hold_*` і `ap_position_*`; опція збірки) і висоту (ALTHOLD); у 4.5 цих режимів немає. Координати йдуть у GPS Rescue, у дім, дистанцію і стрілку OSD, у швидкість і координати OSD та телеметрії, у висоту (`flight/position.c` змішує GPS із баро з вагою `gpsTrust = min(1/PDOP, 0.9)`) і в таймер кіл `gps_lap_timer_*`. Без компаса GPS ще й задає курс; POS HOLD без компаса дозволяє `pos_hold_without_mag` (типово OFF). У 2026.6 `pos_hold_without_mag` видалено: POS HOLD за GPS і GPS Rescue вимагають достовірного курсу (POS HOLD лише за оптичним потоком — ні, `positionEstimatorIsHeadingRequired()` у `flight/pos_hold_multirotor.c`) — від компаса, лише якщо `trust_mag = ON` (типово OFF, `flight/imu.c`, `sensors/compass.c`), інакше від GPS після розгону; джерело позиції вибирає `poshold_position_source` (AUTO, GPS_ONLY, OPTICALFLOW_ONLY). Рядок `set pos_hold_without_mag` зі старого `diff` у 2026.6 дає `INVALID NAME`.

### Модуль: M8 чи M10
| Параметр | u-blox M8 (NEO-M8N, FW 3.01) | u-blox M10 (MAX-M10S, ROM SPG 5.10) |
|---|---|---|
| Сузір'я типово | GPS + GLONASS (+ SBAS, QZSS), Galileo вимкнено | GPS + Galileo + BeiDou B1I (+ QZSS, SBAS) |
| Холодний старт | 26 с (GPS+GLO), 29 с лише GPS | 27 с типово, 23–28 с в інших наборах |
| Гарячий старт | 1 с | 1 с |
| Точність CEP (24 год, статика) | 2.5 м (2.0 м із SBAS) | 1.5 м |
| Макс. частота навігації | NEO-M8N: 5 Гц за двох систем, 10 Гц за однієї | 3 Гц типово (GPS+GAL+BDS), 10 Гц для GPS+GAL, 6 Гц для GPS+GAL+GLO; 18 Гц за однієї системи |
| Живлення самого модуля | 2.7–3.6 В | 1.76–3.6 В, 9.5 мА за 3 В (GPS+GAL+BDS) |
| UART типово | 9600 8N1, NMEA | 9600 8N1, NMEA |

Цифри — з даташитів u-blox. M10 точніший, економніший і бачить більше супутників, але заводський MAX-M10S за GPS+GAL+BDS не видає 10 Гц, на які його налаштовує Betaflight: стеля 3 Гц. Типові значення M10 залежать від прошивки: у ROM 5.00 це GPS+GAL, у SAM-M10Q — GPS+GAL+GLO+BDS B1C. Версію і набір сузір'їв дивись в u-center (MON-VER, MON-GNSS).

FPV-модуль — це приймач, LDO, патч-антена, іноді конденсатор або батарейка на V_BCKP і компас на I²C. «5 В» на шовкографії — вхід LDO, сам чип живиться від 3.3 або 1.8 В; без LDO потрібен пад 3.3 В, вирішує маркування плати. Живлення V_BCKP зберігає ефемериди й годинник — повторний старт за секунди. Пусковий струм SAM-M10Q — до 100 мА.

### Проводка і встановлення
- **UART навхрест:** TX модуля → RX польотного контролера, RX → TX, спільний GND. Потрібні обидва проводи: Betaflight шле модулю конфігурацію. Лише апаратний UART: на SoftSerial швидкість ріжеться до 19200 (`serial.c`), цього мало (крок 3). Компас (SDA/SCL) — на I²C-пади.
- **Антена** дивиться в небо, над нею нічого провідного. SAM-M10Q дає оптимальну діаграму на земляній площині 50 × 50 мм; плата FPV-модуля 20–25 мм, тому великий модуль на щоглі зазвичай кращий за дрібний у рамі.
- **Завади:** сигнали L1 біля Землі — близько −130 дБм на 1561–1602 МГц (BeiDou B1I 1561.098, GPS і Galileo 1575.42, GLONASS ≈ 1602). Модуль — якнайдалі від VTX і його антени, цифрового модуля з камерою, ESC і силових проводів; відео 1.2–1.3 ГГц найближче до L-діапазону. Наскільки заважає твій VTX, покаже стендовий тест у практиці.
- **Нахил:** документація радить нахилити апарат на 45° в усі боки — супутники не повинні губитися, додому апарат летить із нахилом.

### Як Betaflight налаштовує модуль (за кодом)
Послідовність нижче прочитано за `io/gps.c` 4.5.x (гілка `4.5-maintenance`, коміт `7dcc851`: у `version.h` стоїть 4.5.6, але такого випуску немає; останній випуск 4.5.5, код `src/` збігається з ним, крім номера версії у `version.h`). У 2025.12 файл переформатовано; за ним звірено лише те, що названо явно: швидкості автопошуку (додано 230400), провайдер VIRTUAL, типові значення `pg/gps.c`, поріг `GPS_MIN_SAT_COUNT` = 4, перемикання моделі через `gps_ublox_acquire_model` / `gps_ublox_flight_model` і те, що `gps_auto_baud` і далі читається лише в `status`.

{{diagram:bf-gps-boot-flow|Після ввімкнення Betaflight сам шукає швидкість модуля, переводить його на швидкість із `serial`, пише налаштування в RAM і перемикає динамічну модель на першому 3D fix. Дім записується під час арму (і під час калібрування гіро стіками) і лише за кількості супутників не менше `gps_rescue_min_sats`.}}

За `gps_provider = UBLOX` автомат `gpsConfigureUblox()` робить таке.
1. **Пошук швидкості.** Три запити MON-VER через 330 мс. Немає відповіді — наступна швидкість: від швидкості з `serial` вгору до 115200, потім із 9600 вгору по колу. Відповідь (hwVersion `00080000` = M8, `000A0000` = M10) вибирає гілку: для M9 і новіших CFG-VALSET, для M8 і старіших старі повідомлення CFG.
2. **Зміна швидкості.** Модулю йде `$PUBX,41,…` зі швидкістю GPS із команди `serial`, потім пауза 990 мс.
3. **Конфігурація** (лише за `gps_auto_config = ON`): пауза 1 с, потім 16 (M10) або 22 (M8) кроки не частіше ніж раз на 110 мс: частота 1 Гц, вимкнення NMEA, модель `gps_ublox_acquire_model`, SBAS, живлення FULL, NAV-PVT кожен цикл, NAV-SAT кожен 5-й, `gps_update_rate_hz`, CFG-GNSS (Galileo). Усе — у RAM модуля (`UBX_VAL_LAYER_RAM`). Оцінка за константами: заводський модуль на 9600 за `serial … 57600` готовий через 2 + 0.3 + 1 + 1 + 1.8 ≈ 6 с.
4. **Приймання.** На першому 3D fix (не під час арму!) модуль отримує `gps_ublox_flight_model`. Якщо NAV-даних немає 2.5 с, автомат знову йде в пошук швидкості.

Де документація розходиться з кодом (перевірено на 4.5-maintenance):
- Сторінка GPS каже: Stationary до арму, Airborne <4g після. У коді перемикання відбувається на першому 3D fix (`gpsUpdate()`), арм тут ні до чого.
- Там само сказано, що `gps_sbas_mode` типово AUTO. У `pg/gps.c` (4.5 і 2025.12) — `SBAS_NONE`.
- За документацією GPS Rescue переривається, коли супутників менше за половину `gps_rescue_min_sats`. У коді поріг фіксований: `GPS_MIN_SAT_COUNT` = 4. Це 10 с у польоті (`RESCUE_LOWSATS`), а для «Rescue доступний» вистачає 2 с нижче 4. За min_sats 8 результат той самий, за 12 уже ні.
- `gps_auto_baud` (і в 4.5, і в 2025.12) ні на що не впливає, крім тексту `status` («set to AUTO»): для UBLOX пошук швидкості йде завжди, для NMEA не йде ніколи.

Ще наслідки коду. Galileo перемикається лише старим UBX-CFG-GNSS (опитування → правка → запис), і крок пропускається за ввімкненого SBAS і вимкненого Galileo: `gps_ublox_use_galileo = OFF` із `gps_sbas_mode = AUTO` залишає Galileo як у модулі (у M10 — увімкнено). Опис інтерфейсу M10 з CFG-повідомлень знає лише CFG-CFG, CFG-RST і VALSET/VALGET/VALDEL, тому результат перевіряй списком супутників E на вкладці GPS. `gps_ublox_mode` із 4.4 видалено: старий `diff` із ним дає `INVALID NAME`.

### Довідник: змінні й команди (2025.12)
| Змінна / команда | Типово | Діапазон | Зміст |
|---|---|---|---|
| `feature GPS` | вимк. | — | без неї GPS-задача не запускається, `status` → `NOT ENABLED` |
| `serial <id> 2 … <gps_baud> …` | 57600 | 9600–115200 (SoftSerial ≤ 19200) | функція GPS (значення 2 = біт 1) і швидкість; порт у 2025.12 пишеться іменем (`serial UART2 2 …`), автопошук швидкості знає 230400 (у 4.5 — до 115200, порт номером) |
| `gps_provider` | UBLOX | NMEA, UBLOX, MSP, VIRTUAL | NMEA — без конфігурації і пошуку швидкості; VIRTUAL — GPS у SITL (з 2025.12, у 4.5 його немає) |
| `gps_auto_config` | ON | OFF, ON | кроки CONFIGURE; OFF — модуль має бути налаштований в u-center |
| `gps_auto_baud` | OFF | OFF, ON | лише текст у `status` |
| `gps_update_rate_hz` | 10 | 1–20 | частота навігації; не вище стелі модуля |
| `gps_ublox_use_galileo` | OFF | OFF, ON | Galileo через CFG-GNSS (див. вище) |
| `gps_sbas_mode` | NONE | AUTO, EGNOS, WAAS, MSAS, GAGAN, NONE | SBAS і маска PRN (EGNOS: 123, 126, 136) |
| `gps_sbas_integrity` | OFF | OFF, ON | використовувати прапорці цілісності SBAS |
| `gps_ublox_acquire_model` | STATIONARY | PORTABLE, STATIONARY, PEDESTRIAN, AUTOMOTIVE, AT_SEA, AIRBORNE_1G/2G/4G | модель до першого 3D fix |
| `gps_ublox_flight_model` | AIRBORNE_4G | ті самі | модель після першого 3D fix |
| `gps_ublox_utc_standard` | AUTO | AUTO, USNO, EU, SU, NTSC | джерело UTC |
| `gps_set_home_point_once` | OFF | OFF, ON | ON: дім пишеться на першому армі (або раніше — калібруванням гіро стіками) і тримається до перезавантаження |
| `gps_use_3d_speed` | OFF | OFF, ON | швидкість в OSD і пройдений шлях з урахуванням вертикалі |
| `gps_nmea_custom_commands` | порожньо | рядок | команди модулю за `gps_provider = NMEA` |
| `gps_rescue_min_sats` | 8 | 5–50 | супутників для зняття прапорця GPS і для запису дому |
| `gps_rescue_allow_arming_without_fix` | OFF | OFF, ON | арм без фікса, тоді без дому: Rescue недоступний |
| `mag_hardware` | AUTO | AUTO, NONE, HMC5883, AK8975, AK8963, QMC5883, LIS2MDL, LIS3MDL, MPU925X_AK8963, IST8310 | лише у збірці з магнітометром |
| `align_mag`, `mag_align_roll/pitch/yaw` | DEFAULT, 0 | −3600…3600 (0.1°) | орієнтація компаса |
| `mag_declination` | 0 | −300…300 (0.1°) | магнітне схилення, західне — зі знаком мінус (у 4.5 діапазон 0–3599) |
| `gps_rescue_use_mag` | ON | OFF, ON | використовувати компас у Rescue (якщо він є); у 2026.6 видалено — компас для курсу вмикає загальний `trust_mag` (OFF) |
| `osd_gps_sats_show_pdop` | OFF | OFF, ON | PDOP поруч із кількістю супутників |
| `gpspassthrough` | — | — | міст USB ↔ UART GPS до перезавантаження |
| `status` | — | — | рядок `GPS: connected, UART2 57600 (set to 57600), configured, version =  M10` |
| `debug_mode = GPS_CONNECTION` / `GPS_DOP` | — | — | інтервал NAV, крок конфігурації; супутники і DOP у Blackbox |

### Супутники, прапорець арму і домашня точка
- **3D fix** = NAV-PVT `fixType == 3` і біт `gnssFixOK`; супутники — `numSV` звідти ж.
- **Прапорець арму GPS** є, лише якщо Rescue налаштовано (`failsafe_procedure = GPS-RESCUE` або режим GPS RESCUE). Знімається за 3D fix і `numSat ≥ gps_rescue_min_sats`, після першого арму або за `gps_rescue_allow_arming_without_fix = ON`. Rescue налаштовано, а `feature GPS` вимкнено — прапорець вічний.
- **Сигнали:** коли умову виконано до арму — один READY_BEEP. На армі — двічі «коротко-довго» за fix і `numSat ≥ gps_rescue_min_sats`, інакше три довгі по 300 мс.
- **Дім** `GPS_reset_home_position()` пише на армі (і під час калібрування гіро стіками газ униз + рискання вліво + тангаж униз), лише за fix і `numSat ≥ gps_rescue_min_sats`. За `gps_set_home_point_once = OFF` дім стирається на кожному дизармі: дизарм у полі переносить дім. За ON дім тримається до перезавантаження — перший арм роби там, куди повертатися, і не калібруй гіро стіками в іншому місці.
- **У польоті** поріг Rescue — 4 супутники, на армі — 8.
- На армі NAV-SAT вимикається до перезавантаження: список супутників на вкладці GPS «застигає», це штатно.

### Курс без компаса і сам компас
Без магнітометра рискання інтегрується гіроскопом від увімкнення. `imu.c` поправляє його за шляховим кутом GPS за fix, більше ніж 4 супутників і після першого перевищення 1 м/с. Вага:
- 0 за 0 м/с, ∝ v² до 1 м/с, лінійно до ×10 за 10 м/с
- множиться на нахил уперед за тангажем (0 за горизонталі або нахилу назад, ×1 за 45°)
- крен понад 12° і стік рискання її гасять
Стрілка дому малюється як `напрямок на дім − yaw`, тому до першого прямого прольоту вона бреше. Документація: 30–50 м прямо швидше за 1–2 м/с, потім вірити стрілці.

Компас — опція збірки (у Cloud Build вибирається окремо; так і в 4.5, і в 2025.12). На 5″ його зазвичай не ставлять: поле від десятків ампер у силових проводах і ESC заважає більше, ніж компас допомагає; документація радить не вмикати його без логу «квадрата» з чистими поворотами на 90°. Якщо він є: `align_mag`, калібрування з Betaflight App (15 с на початок обертання, потім 30 с за всіма осями), `mag_declination` у 0.1°, звірка з телефоном (істинна північ) у межах 10°. Здоровий компас вимикає поправку за GPS-курсом; Rescue сам вимикає компас, якщо 30 с не наближається до дому.

### Елементи OSD
| Елемент | Змінна | Що показує (перевірено на 4.5-maintenance) |
|---|---|---|
| Супутники | `osd_gps_sats_pos` | `NC`, поки GPS не в стані приймання даних; важливість «критично» без fix або за < 4, «увага» за < `gps_rescue_min_sats` і налаштованого Rescue |
| Швидкість | `osd_gps_speed_pos` | лише за fix; `gps_use_3d_speed` додає вертикаль |
| Стрілка дому | `osd_home_dir_pos` | `-`, поки немає fix і дому; символ «над домом» за дистанції 0 |
| Дистанція до дому | `osd_home_dist_pos` | метри від записаного дому |
| Координати | `osd_gps_lat_pos`, `osd_gps_lon_pos` | широта і довгота для пошуку після падіння |
| Висота | `osd_altitude_pos` | суміш баро і GPS (`position.c`) |
| Попередження | `osd_warnings_pos` | `RESCUE N/A` (Rescue налаштовано, але він недоступний), `RESCUE OFF` |

Мінімум:
- супутники
- стрілка і дистанція до дому
- координати
- попередження
Координати останнього кадру в записі окулярів — найкращий спосіб знайти апарат, що впав.

Телеметрія CRSF/ELRS (питання № 47): кадр GPS іде за `feature GPS`, якщо не всі чотири `telemetry_disabled_lat_long`, `_ground_speed`, `_heading`, `_altitude` = ON; датчики в EdgeTX — через «Discover new». У 4.5 режим на пульті `WAIT`, поки апарат не заармлено і немає fix або дому. У 2025.12 `WAIT` немає: без арму до режиму додається суфікс, `!`, поки арм заблоковано (з налаштованим GPS Rescue і без fix це прапор арму GPS, якщо не ввімкнено `gps_rescue_allow_arming_without_fix = ON`), `?`, коли арм дозволено, але немає 3D fix і супутників менше за `gps_rescue_min_sats`, `*`, коли готовий (`telemetry/crsf.c`, `fc/core.c`). Дім на суфікс не впливає. Дому до першого арму немає, а за `gps_set_home_point_once = OFF` він стирається на кожному дизармі, тож `WAIT` (4.5) на землі — норма; у 2025.12 чекай `!`, доки не буде fix і супутників.

### Точність і час старту
**Холодний старт** (немає альманаху, ефемерид, часу): 26–29 с за даташитами під відкритим небом. **Теплий** — час і альманах є, ефемериди застаріли (u-blox: придатні до 4 год); їх однаково треба завантажувати (GPS шле їх у підкадрах 1–3 по 6 с), тож теплий ближчий до холодного, даташити цифр не дають. **Гарячий** — свіжі ефемериди в BBR за живого V_BCKP: 1 с, довше йде автоконфігурація Betaflight (близько 6 с).

DOP — множник геометрії: похибка позиції ≈ DOP × похибка дальності (`est-gnss`). Betaflight працює з **PDOP** (перевірено на 4.5-maintenance): NAV-DOP на M7+ вимкнено, поле `hdop` не оновлюється, застосунок і MSP отримують PDOP. PDOP близько 1.0 і нижче — добре (документація Rescue), вище 2.5 — слабка геометрія. Добрий модуль на місці: 1–2 м CEP, швидкість не більше 10–20 см/с; стабільно вище 25 см/с — модуль або місце непридатні (документація Rescue).

### `gpspassthrough` і u-center
`gpspassthrough` замикає USB-порт CLI на UART GPS на поточній швидкості порту (після автоконфігурації — 57600) у нескінченному циклі: вихід лише перезавантаженням. Потрібні `feature GPS` і порт із функцією GPS; якщо плата не живить GPS-пад від USB (документація називає SPRacingF3), підключи АКБ без пропелерів. Порядок: `gpspassthrough` → закрити Betaflight App → u-center на тому самому COM-порту. Дивитися: MON-VER (ROM SPG 5.00 або 5.10), MON-GNSS, C/N0 у NAV-SAT; записати `.ubx` для лабораторної. Налаштовувати те, чого Betaflight не чіпає: сузір'я M10 через CFG-SIGNAL (GPS+GAL заради 10 Гц), живлення у ROM 5.00. Зберігати в BBR/flash; у MAX-M10S flash немає, BBR живе, поки є V_BCKP. Свої пункти (швидкість, модель, SBAS, частота, повідомлення) Betaflight перепише в RAM за кожного завантаження.

### Чим відрізняється 4.5 і що далі
Змінні `gps_*` у 4.5 і 2025.12 ті самі (за `cli/settings.c` відрізняється лише діапазон `mag_declination`). У 4.5 пошук швидкості не знає 230400, провайдера VIRTUAL немає (у SITL 4.5 GPS немає зовсім), а висоту посадки і газ GPS Rescue задають `gps_rescue_landing_alt` і `gps_rescue_throttle_*` — у 2025.12 їх замінили загальні `ap_landing_altitude_m`, `ap_hover_throttle`, `ap_throttle_min/max`, `ap_altitude_*`. Типове значення `gps_rescue_disarm_threshold` у 2025.12 — 30 (у 4.5 — 20). У 2026.6 GPS Rescue переписано на загальний оцінювач позиції: видалено `gps_rescue_velocity_p/i/d`, `gps_rescue_max_angle`, `gps_rescue_roll_mix`, `gps_rescue_pitch_cutoff`, `gps_rescue_imu_yaw_gain`, `gps_rescue_use_mag` і `gps_rescue_disarm_threshold`, `gps_rescue_yaw_p` залишився; додано `trust_mag` (OFF); у `gps_rescue_min_start_dist` і `gps_rescue_descent_dist` мінімум 5 м замість 10; `ap_altitude_p/i/d/f` типово 30 (у 2025.12 — 15), `ap_throttle_max` — 1900 (було 1700) (за `cli/settings.c` і `pg/` тегу 2026.6.2; цільової версії курсу не стосується). `master` (2026.12): `gps_uart`, `gps_baud`, `gps_ublox_enable_ana` (AssistNow Autonomous, у 4.5 закоментовано).

### Місце в системі

- **Отримує:** апаратний UART із функцією GPS і швидкістю з `serial` (`bf-ports`); опції GPS і магнітометра у збірці (`bf-custom`); завади від VTX і силових проводів, через які падає кількість супутників (`el-emi`); геометрію супутників — DOP (`est-gnss`).
- **Віддає:** дім, дистанцію і курс — GPS Rescue (`bf-failsafe`); прапорець арму `GPS` (`bf-arming-safety`); супутники, стрілку дому і координати — в OSD (`bf-modes-osd`) і в телеметрію CRSF (`link-elrs`).
- **Якщо помилитися тут:** дизарм і повторний арм у полі за `gps_set_home_point_once = OFF` → дім перенесено, Rescue поверне апарат не туди, звідки він злітав (`bf-failsafe`). GPS повішено на SoftSerial → швидкість обмежена 19200, цього мало; виглядає як поганий модуль, а причина — у розподілі портів (`bf-ports`).

## practice
> **Паспорт лабораторної**
> - **Мета:** прочитати UBX так, як його читає Betaflight, порівняти сузір'я, шум VTX і старти на синтетиці, вибрати швидкість UART і перевірити свій GPS-модуль на холодний старт, завади VTX і дім
> - **Обладнання та ПЗ:** Python і `numpy` (`gps_lab.py`), u-center через `gpspassthrough`; свій апарат із модулем u-blox M8 або M10, Betaflight App, OSD
> - **Вихідні дані:** реальний запис M8030 `pygpsdata-MIXED.log` із тестів pyubx2; шість синтетичних сценаріїв блоку 2; свій 10-хвилинний запис `.ubx`
> - **Кроки:** 1–3 — розрахунок на Python (парсер, синтетика, навантаження UART); 4 — конфігурація; залізо: 1–5 — стіл без пропелерів (проводка, холодний старт, VTX, нахил, дім), 6 — перший політ із GPS
> - **Очікуваний результат:** таблиця шести сценаріїв із нотатками; вибрана швидкість UART; `status` із версією модуля; час до фікса і до 8 супутників; таблиця «VTX вимк./за потужностями»; `diff all` поруч із записом `.ubx`
> - **Критерії зарахування:** DOP із NAV-DOP — до 0.03; UART нижче 50 %; фікс за 60 с; PDOP ≤ 1.5, v95 ≤ 20 см/с, R95 ≤ 3 м; VTX забирає ≤ 2 супутників, ≤ 3 дБ C/N0; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** DOP відрізняється від NAV-DOP на 5–23 % — пораховано годинник для кожної системи; R95 короткого запису кращий за 1 м — не точність; завади VTX — мало супутників під час холодного старту; `NOT CONNECTED` — TX/RX не перехрещено
> - **Безпека:** пропелери зняті на пунктах 1–5, GPS Rescue — лише після процедури; перший політ із вимкненим Rescue — нікого на 100 м за маршрутом, висота 5–10 м; переривання (розворот, посадка) — стрілка не вирівнялася після 80 м, менше 8 супутників, `RESCUE N/A`, швидкість на зависанні в штиль більша за 1 м/с

### Крок 1. Парсер UBX за правилами 4.5 і перевірка на реальному записі
**Що це за лабораторна.** GPS-модуль квадрика передає свою позицію польотному контролеру двійковими повідомленнями UBX. `gps_lab.py` — програма на Python, яка читає ці повідомлення точно так само, як Betaflight 4.5, тому на своєму комп'ютері, без дрона, ти бачиш те, що побачив би польотний контролер:
- скільки супутників
- наскільки точна позиція
- скільки чекати першого фіксу
- наскільки завантажений послідовний порт

**Куди покласти і що встановити.** Створи теку, наприклад `gps-lab`, і встав чотири блоки коду цієї лабораторної один за одним в один файл у ній, `gps_lab.py`. Потрібні Python 3 і numpy (`python3 -m pip install numpy`; у Windows `py -m pip install numpy`). Завантаж тестовий запис командою `curl` нижче в ту саму теку і запусти `python3 gps_lab.py out pygpsdata-MIXED.log`: `out` — тека, куди скрипт пише свої синтетичні файли, а другий аргумент — реальний запис для перевірки. Якщо pip відповідає `externally-managed-environment` (Ubuntu 24.04, Raspberry Pi OS Bookworm), спочатку зроби в цій теці віртуальне оточення, як у `tools-overview`: `python3 -m venv .venv`, потім `source .venv/bin/activate`, і постав знову.

Скрипт і вивід усієї лабораторної знято за `io/gps.c` 4.5-maintenance; розбір кадрів у 2025.12 порядково не перевірявся повторно (фаза 2 перезапустить лабораторну). У SITL Betaflight 4.5 GPS немає (у 2025.12 є віртуальний), тому лабораторна — Python, який читає UBX так само, як `UBLOX_parse_gps()`. Файл `gps_lab.py` — це чотири блоки цього модуля поспіль. Блок 1: кадри з контрольною сумою, поля NAV-PVT і NAV-SAT, DOP із геометрії.

```python
"""bf-gps-setup lab: read a u-blox UBX capture the way Betaflight 4.5 reads it.

Block 1 - UBX framing and the fields io/gps.c (4.5) takes from NAV-PVT / NAV-SAT, DOP from geometry.
Block 2 - SYNTHETIC capture generator (no real log in the course repo): fixed sky, 10 Hz NAV-PVT +
          NAV-SAT every 5th epoch, exactly the message set Betaflight 4.5 auto-config enables.
          Every number of the sky / signal / error model is an assumption and is printed in the header.
Block 3 - analysis: TTFF, time to "8 sats + 3D fix" (arming flag GPS clears), sats, PDOP, HDOP,
          position scatter (CEP50 / R95), still-speed, UART load, for six scenarios; check_real() runs
          the same parser on a real capture and compares our DOP with the receiver's NAV-DOP.
Run:  python3 gps_lab.py [outdir] [real_capture.ubx]
"""
import math
import random
import struct
import sys
from pathlib import Path

import numpy as np

# ---------------- Block 1: UBX as Betaflight 4.5 parses it ----------------
GNSS = {0: "G", 1: "S", 2: "E", 3: "C", 5: "J", 6: "R"}   # u-blox gnssId: GPS, SBAS, GAL, BDS, QZSS, GLO


def ubx(cls, mid, payload):
    body = bytes([cls, mid]) + struct.pack("<H", len(payload)) + payload
    a = b = 0
    for x in body:                                # 8-bit Fletcher over class..payload
        a = (a + x) & 0xFF
        b = (b + a) & 0xFF
    return b"\xb5\x62" + body + bytes([a, b])


def frames(data, stats):
    i = 0
    while True:
        i = data.find(b"\xb5\x62", i)
        if i < 0 or i + 8 > len(data):
            return
        n = struct.unpack_from("<H", data, i + 4)[0]
        end = i + 8 + n
        if end > len(data):
            return
        a = b = 0
        for x in data[i + 2:i + 6 + n]:
            a = (a + x) & 0xFF
            b = (b + a) & 0xFF
        if data[end - 2] == a and data[end - 1] == b:
            yield data[i + 2], data[i + 3], data[i + 6:i + 6 + n]
            i = end
        else:
            stats["bad"] += 1
            i += 2


def nav_pvt(p):
    """UBLOX_parse_gps(), case NAV-PVT: fix = gnssFixOK && fixType == 3D; numSV; pDOP; gSpeed/10."""
    fix_type, flags, num_sv = p[20], p[21], p[23]
    lon, lat, _h, hmsl, hacc = struct.unpack_from("<iiiiI", p, 24)
    gspeed = struct.unpack_from("<i", p, 60)[0]
    return dict(t=struct.unpack_from("<I", p, 0)[0] / 1000, fix=bool(flags & 1) and fix_type == 3,
                sats=num_sv, lat=lat * 1e-7, lon=lon * 1e-7, alt_cm=int(hmsl / 10),
                hacc=hacc / 1000, speed_cms=int(gspeed / 10), pdop=struct.unpack_from("<H", p, 76)[0] / 100)


def nav_sat(p):
    t, _ver, n = struct.unpack_from("<IBB", p, 0)
    svs = [struct.unpack_from("<BBBbhhI", p, 8 + 12 * k) for k in range(n)]
    return t / 1000, [(GNSS[g], sv, cno, el, az, bool(fl & 8)) for g, sv, cno, el, az, _pr, fl in svs]


def dop(used, clock_per_system=False):
    """used: [(system, el_deg, az_deg)]. Unknowns E, N, U + receiver clock(s). One common clock reproduces
    the receiver's NAV-DOP (checked on the real capture); a clock per system is the stricter LS model."""
    systems = sorted({s for s, _, _ in used}) if clock_per_system else ["*"]
    H = []
    for s, el, az in used:
        e, a = math.radians(el), math.radians(az)
        H.append([-math.cos(e) * math.sin(a), -math.cos(e) * math.cos(a), -math.sin(e)]
                 + [1.0 if k in (s, "*") else 0.0 for k in systems])
    H = np.array(H)
    Q = np.linalg.inv(H.T @ H)
    return math.sqrt(Q[0, 0] + Q[1, 1]), math.sqrt(Q[0, 0] + Q[1, 1] + Q[2, 2]), H, Q
```

Перевірка на справжньому приймачі — відкритий запис u-blox M8030 із тестів pyubx2: `curl -O https://raw.githubusercontent.com/semuconsulting/pyubx2/master/tests/pygpsdata-MIXED.log`. `check_real()` (блок 4) друкує, що побачив би Betaflight, і порівнює DOP за кутами з NAV-SAT із NAV-DOP приймача:

```text
real capture pygpsdata-MIXED.log: HW UBX-M8030 00080000, NAV-PVT 39, NAV-SAT 28, NAV-DOP 17, bad checksums 0
  Betaflight view: 3D fix 39/39, numSV 13-15, pDOP 1.35-1.75, hAcc 6.3-7.0 m, scatter over 38 s: max 0.88 m
  epoch     used (sys)          HDOP rx / 1 clk / clk per sys   PDOP rx / 1 clk / clk per sys
     473615  15 {'G': 8, 'R': 7}    0.78 /  0.78 /  0.78              1.35 /  1.35 /  1.36
     473621  13 {'G': 7, 'R': 6}    1.07 /  1.05 /  1.29              1.75 /  1.75 /  1.92
     473627  14 {'G': 7, 'R': 7}    0.94 /  0.94 /  1.00              1.66 /  1.67 /  1.74
     473645  13 {'G': 6, 'R': 7}    0.96 /  0.97 /  1.02              1.68 /  1.68 /  1.74
     473648  14 {'G': 7, 'R': 7}    0.94 /  0.94 /  1.00              1.66 /  1.66 /  1.73
```

**Як це читати.** Перший рядок каже, що в записі: модель приймача і скільки повідомлень кожного виду прочитано, пошкоджених немає. `Betaflight view` — те, що показав би польотний контролер: 3D-фікс у кожному повідомленні, 13–15 супутників, PDOP (наскільки добра геометрія супутників; менше — краще), точність, яку заявляє приймач (`hAcc`), і наскільки далеко пішла позиція, поки приймач стояв на місці. У таблиці кожен рядок — одна мить (`epoch`): скільки супутників кожної системи використано та HDOP і PDOP, які повідомив приймач (`rx`), поруч із тими самими значеннями, порахованими скриптом двома способами: з одним спільним годинником приймача і з окремим годинником для кожної супутникової системи.

Показано 5 із 14 епох, решта такі самі. Модель «один годинник» повторює DOP приймача до 0.02; «годинник на кожну систему» за 13–14 супутників дає на 5–23 % більше — отже, звітний DOP M8 у цьому записі рахується з одним годинником. Приймач оцінює hAcc у 6–7 м, а за 38 с точка відійшла на 0.88 м: короткий запис точності не вимірює, похибка змінюється хвилинами. Тому на залізі пишемо 10 хвилин.

### Крок 2. Синтетичні логи: сузір'я, шум VTX, старт
Блок 2 пише **синтетичні** `.ubx` із тим самим набором повідомлень, що після автоконфігурації 4.5 (NAV-PVT 10 Гц, NAV-SAT кожен 5-й цикл). Небо, C/N0 і похибки — припущення, вони друкуються в заголовку виводу; декодування ефемерид (18–30 с після захоплення) підібрано під холодний старт 26–29 с із даташитів. Похибка позиції — справжній розв'язок МНК за геометрією з корельованою похибкою дальності кожного супутника. Фікс: 3 + кількість систем супутників і PDOP ≤ 25 (маска, яку Betaflight пише в M8).

```python
# ---------------- Block 2: SYNTHETIC capture (assumptions, not measurements) ----------------
VISIBLE = {"G": 10, "E": 8, "C": 10, "R": 7}     # sats above 5 deg, mid-latitude open sky (assumed)
CNO_TRACK, CNO_DECODE = 20, 30                   # dB-Hz: keep tracking / decode ephemeris from cold (assumed)
SIGMA_SLOW, TAU_S, SIGMA_WHITE = 1.5, 60.0, 0.3  # m per sat: multipath+atmosphere (Gauss-Markov) + noise
LAT0, LON0, ALT0 = 50.45, 30.52, 180.0           # arbitrary bench location


def sky(seed=7):
    rnd = random.Random(seed)
    out = []
    for s, n in VISIBLE.items():
        for k in range(n):
            el = math.degrees(math.asin(rnd.uniform(math.sin(math.radians(5)), 1.0)))
            out.append(dict(sys=s, sv=k + 1, el=el, az=rnd.uniform(0, 360),
                            cno0=28 + 18 * math.sin(math.radians(el)) + rnd.gauss(0, 1.5)))
    return out


def make_capture(path, systems, start="cold", noise_db=0.0, seed=1, duration=600, rate=10):
    rnd = random.Random(seed)
    sats = [dict(s) for s in sky() if s["sys"] in systems]
    for s in sats:
        s["cno"] = max(0.0, s["cno0"] - noise_db)
        acq = rnd.uniform(2, 10) if start == "cold" else rnd.uniform(0.3, 1.0)
        s["t_acq"] = acq if s["cno"] >= CNO_TRACK else math.inf
        if start == "hot":
            s["t_eph"] = s["t_acq"]                      # ephemeris kept in BBR (V_BCKP), < 4 h old
        else:
            s["t_eph"] = acq + rnd.uniform(18, 30) if s["cno"] >= CNO_DECODE else math.inf
        s["err"] = rnd.gauss(0, SIGMA_SLOW)
    phi = math.exp(-1 / (rate * TAU_S))
    m_per_deg = 111_320.0
    out = bytearray()
    for k in range(1, duration * rate + 1):
        t = k / rate
        for s in sats:
            s["err"] = phi * s["err"] + math.sqrt(1 - phi * phi) * rnd.gauss(0, SIGMA_SLOW)
        used = [s for s in sats if t >= s["t_eph"] and s["cno"] >= CNO_TRACK]
        fix, pdop_v, hdop_v, dE = False, 99.99, 99.99, np.zeros(3)
        if len(used) >= 3 + len({s["sys"] for s in used}):
            geo = [(s["sys"], s["el"], s["az"]) for s in used]
            hdop_v, pdop_v, _, _ = dop(geo)              # what the receiver reports
            _, _, H, Q = dop(geo, clock_per_system=True)  # solution with an inter-system clock bias
            eps = np.array([s["err"] + rnd.gauss(0, SIGMA_WHITE) for s in used])
            dE = (Q @ H.T @ eps)[:3]                     # least-squares position error, metres E/N/U
            fix = pdop_v <= 25.0                          # pDOP mask Betaflight writes to M8 (NAV5 pDOP = 250)
        lat = LAT0 + dE[1] / m_per_deg
        lon = LON0 + dE[0] / (m_per_deg * math.cos(math.radians(LAT0)))
        vel = [rnd.gauss(0, 0.05 * hdop_v) if fix else 0.0 for _ in range(2)]   # 0.05 m/s per axis x HDOP
        pvt = bytearray(92)
        struct.pack_into("<I", pvt, 0, int(t * 1000))
        pvt[20], pvt[21], pvt[23] = (3 if fix else 0), (1 if fix else 0), (len(used) if fix else 0)
        struct.pack_into("<iiiiII", pvt, 24, round(lon * 1e7), round(lat * 1e7), round((ALT0 + dE[2]) * 1000),
                         round((ALT0 + dE[2]) * 1000), round(hdop_v * SIGMA_SLOW * 1000), 9999)
        struct.pack_into("<i", pvt, 60, round(math.hypot(*vel) * 1000))
        struct.pack_into("<H", pvt, 76, min(9999, round(pdop_v * 100)))
        out += ubx(0x01, 0x07, bytes(pvt))
        if k % 5 == 0:                                   # setSatInfoMessageRate(5): NAV-SAT every 5th epoch
            inv = {v: g for g, v in GNSS.items()}
            body = struct.pack("<IBBH", int(t * 1000), 1, len(sats), 0)
            for s in sats:
                cno = round(s["cno"]) if t >= s["t_acq"] else 0
                flags = 4 | (8 if s in used and fix else 0)
                body += struct.pack("<BBBbhhI", inv[s["sys"]], s["sv"], cno, round(s["el"]), round(s["az"]), 0, flags)
            out += ubx(0x01, 0x35, body)
    Path(path).write_bytes(bytes(out))
    return len(sats)
```

Блок 3 — аналіз: TTFF (перший 3D fix), «8sat» (прапорець арму GPS знявся б за `gps_rescue_min_sats = 8`), медіани супутників і DOP, CEP50/R95 і v95 після першої хвилини фікса, навантаження UART.

```python
# ---------------- Block 3: analysis ----------------
def analyze(path, min_sats=8):
    stats = {"bad": 0}
    pvts, sat_epochs = [], []
    for cls, mid, p in frames(Path(path).read_bytes(), stats):
        if (cls, mid) == (0x01, 0x07):
            pvts.append(nav_pvt(p))
        elif (cls, mid) == (0x01, 0x35):
            sat_epochs.append(nav_sat(p))
    t_fix = next((e["t"] for e in pvts if e["fix"]), None)
    t_arm = next((e["t"] for e in pvts if e["fix"] and e["sats"] >= min_sats), None)
    if t_fix is None:
        return dict(n=len(pvts), bad=stats["bad"], ttff=None, t_arm=None)
    late = [e for e in pvts if e["fix"] and e["t"] >= t_fix + 60]     # skip the first minute after fix
    lat0 = np.mean([e["lat"] for e in late])
    lon0 = np.mean([e["lon"] for e in late])
    east = np.array([(e["lon"] - lon0) * 111_320 * math.cos(math.radians(lat0)) for e in late])
    north = np.array([(e["lat"] - lat0) * 111_320 for e in late])
    r = np.hypot(east, north)
    hd = [dop([(s, el, az) for s, _sv, _c, el, az, u in svs if u])[0]
          for t, svs in sat_epochs if t >= t_fix + 60]
    last = sat_epochs[-1][1]
    return dict(n=len(pvts), bad=stats["bad"], ttff=t_fix, t_arm=t_arm,
                sats=float(np.median([e["sats"] for e in late])), pdop=float(np.median([e["pdop"] for e in late])),
                hdop=float(np.median(hd)), cep50=float(np.percentile(r, 50)), r95=float(np.percentile(r, 95)),
                rmax=float(r.max()), v95=float(np.percentile([e["speed_cms"] for e in late], 95)),
                trk=sum(1 for sv in last if sv[2] > 0), used=sum(1 for sv in last if sv[5]))


def uart_load(n_svs, rate=10, sat_div=5):
    pvt = 8 + 92                                        # header 6 + checksum 2 + payload
    sat = 8 + 8 + 12 * n_svs
    bps = 10 * (rate * pvt + rate / sat_div * sat)      # 8N1 = 10 bits per byte
    return bps, {b: 100 * bps / b for b in (9600, 19200, 38400, 57600, 115200)}
```

Вивід `python3 gps_lab.py out pygpsdata-MIXED.log`, синтетична частина:

```text
SYNTHETIC capture - model assumptions:
  visible sats {'G': 10, 'E': 8, 'C': 10, 'R': 7}, track >= 20 dB-Hz, cold decode >= 30 dB-Hz,
  pseudorange error 1.5 m (tau 60 s) + 0.3 m white, 10 Hz NAV-PVT, NAV-SAT 1:5, 600 s

scenario                             file kB TTFF s 8sat s trk sats  PDOP  HDOP CEP50   R95  v95 bad
GPS only                                 745   26.7   32.8  10   10  1.57  0.79  1.13  2.61    9   0
M8 default: GPS+GLO (galileo OFF)        844   25.8   27.1  17   16  1.38  0.60  0.70  1.30    7   0
M8 + gps_ublox_use_galileo=ON            956   28.6   29.3  25   24  1.06  0.50  0.44  0.90    6   0
M10 default: GPS+GAL+BDS                 998   25.4   26.5  28   28  0.87  0.46  0.55  1.23    5   0
M10 default, VTX noise +10 dB            998   27.8   29.2  28    9  4.70  1.31  1.91  3.33   15   0
M10 default, hot start                   998    0.5    0.6  28   28  0.87  0.46  0.59  1.09    5   0
  (TTFF and 8sat: s from power-on; trk = sats with C/N0 > 0 in the last NAV-SAT; sats/DOP/scatter: medians after the first 60 s of fix; CEP50/R95 m; v95 = 95th pct still speed, cm/s; bad = frames with a wrong checksum)
```

{{diagram:chart-bf-gps-cold-sats|Холодний старт за синтетичними логами: GPS+GLONASS і M10 проходять поріг 8 супутників за 1–2 с після фікса, лише GPS — за 6 с. Шум VTX +10 дБ залишає в розв'язку 9 супутників із 28 видимих.}}

**Як це читати.** Заголовок перелічує припущення вигаданого неба. Кожен рядок таблиці — один сценарій: приймач і налаштування або завада на кшталт шуму VTX. Читай зліва направо: `TTFF s` — секунди від увімкнення до першого 3D-фіксу, `8sat s` — коли приймач набирає 8 супутників, поріг `gps_rescue_min_sats = 8` з цієї лабораторної, `trk` — скільки супутників чутно, `sats` — скільки використовується, `PDOP` і `HDOP` описують геометрію (менше — краще), `CEP50` і `R95` — радіуси в метрах, у яких лежать половина і 95 % позицій, `v95` — хибна швидкість у нерухомості (см/с), а `bad` рахує пошкоджені кадри. Рядок під таблицею повторює ці означення.

Що показує таблиця (числа — властивості моделі, причини — фізичні):
1. **Сузір'я.** Лише GPS: 10 супутників, PDOP 1.57, R95 2.6 м; з GLONASS — 16 і 1.38; з Galileo — 24 і 1.06, R95 0.9 м проти 1.3 м. M10 з коробки за геометрією кращий за M8 з коробки. TTFF в усіх 25–29 с: його задає декодування ефемерид, а не кількість супутників.
2. **Прапорець GPS.** «Лише GPS» доходить до 8 супутників через 6 с після фікса (32.8 проти 26.7 с), із двома системами — через 1 с.
3. **Шум VTX** +10 дБ знижує C/N0 усіх супутників на 10 дБ. Відстежуються всі 28 (`trk`), але ефемериди з холодного старту завантажено лише в 9 сильних: PDOP 4.70, R95 3.3 м, швидкість на місці 15 см/с. Механізм — у даташиті: чутливість холодного старту −148 дБм, стеження −167 дБм. Тому стенд порівнює і супутники після фікса, і холодний старт з увімкненим VTX.
4. **Гарячий старт:** фікс за 0.5 с, довше чекати автоконфігурацію Betaflight (близько 6 с).

### Крок 3. Швидкість UART
```text
UART load, 10 Hz NAV-PVT + NAV-SAT 1:5 (disarmed):
  10 SVs in NAV-SAT:  12720 bit/s -> 9600: 132.5%  19200:  66.2%  38400:  33.1%  57600:  22.1%  115200:  11.0%
  28 SVs in NAV-SAT:  17040 bit/s -> 9600: 177.5%  19200:  88.8%  38400:  44.4%  57600:  29.6%  115200:  14.8%
  32 SVs in NAV-SAT:  18000 bit/s -> 9600: 187.5%  19200:  93.8%  38400:  46.9%  57600:  31.2%  115200:  15.6%
```

**Як це читати.** Кожен рядок — один обсяг супутникових даних (10, 28 або 32 супутники в NAV-SAT): скільки біт на секунду шле GPS і яка це частка порту на кожній швидкості. Усе, що біля 100 % або вище, означає втрату повідомлень.

На 9600 за 10 Гц не вміщується навіть NAV-PVT. На 19200 (межа SoftSerial) навантаження 89–94 % до арму — кадри губитимуться. 57600 (типове значення) — 30 %; на 115200 документація відзначає втрати пакетів і радить 57600.

Четвертий блок — перевірка реального запису і запуск. Свій запис підстав другим аргументом: `python3 gps_lab.py out my_m10.ubx`.

```python
def check_real(path):
    """A real capture: what Betaflight would read, and our DOP from NAV-SAT vs the receiver's NAV-DOP."""
    data = Path(path).read_bytes()
    hw = [ln.split(",")[-1].split("*")[0] for ln in data.decode("ascii", "replace").splitlines()
          if ln.startswith("$GNTXT") and "HW" in ln]
    stats, pvt, sat, rx = {"bad": 0}, {}, {}, {}
    for cls, mid, p in frames(data, stats):
        if (cls, mid) == (0x01, 0x07):
            e = nav_pvt(p)
            pvt[e["t"]] = e
        elif (cls, mid) == (0x01, 0x35):
            t, svs = nav_sat(p)
            sat[t] = svs
        elif (cls, mid) == (0x01, 0x04):                 # NAV-DOP: gDOP pDOP tDOP vDOP hDOP (x0.01)
            t = struct.unpack_from("<I", p, 0)[0] / 1000
            rx[t] = [v / 100 for v in struct.unpack_from("<5H", p, 4)]
    print(f"real capture {Path(path).name}: {hw[0] if hw else '?'}, NAV-PVT {len(pvt)}, NAV-SAT {len(sat)},"
          f" NAV-DOP {len(rx)}, bad checksums {stats['bad']}")
    e = list(pvt.values())
    lat0, lon0 = np.mean([x["lat"] for x in e]), np.mean([x["lon"] for x in e])
    r = [math.hypot((x["lon"] - lon0) * 111_320 * math.cos(math.radians(lat0)), (x["lat"] - lat0) * 111_320) for x in e]
    print(f"  Betaflight view: 3D fix {sum(x['fix'] for x in e)}/{len(e)}, numSV {min(x['sats'] for x in e)}-"
          f"{max(x['sats'] for x in e)}, pDOP {min(x['pdop'] for x in e):.2f}-{max(x['pdop'] for x in e):.2f},"
          f" hAcc {min(x['hacc'] for x in e):.1f}-{max(x['hacc'] for x in e):.1f} m,"
          f" scatter over {e[-1]['t'] - e[0]['t']:.0f} s: max {max(r):.2f} m")
    print("  epoch     used (sys)          HDOP rx / 1 clk / clk per sys   PDOP rx / 1 clk / clk per sys")
    for t in sorted(set(sat) & set(rx)):
        used = [(s, el, az) for s, _sv, _c, el, az, u in sat[t] if u]
        h1, p1, _, _ = dop(used)
        h2, p2, _, _ = dop(used, clock_per_system=True)
        by = {k: sum(1 for u in used if u[0] == k) for k in sorted({u[0] for u in used})}
        print(f"  {t:9.0f}  {len(used):2d} {str(by):16s}   {rx[t][4]:5.2f} / {h1:5.2f} / {h2:5.2f}"
              f"             {rx[t][1]:5.2f} / {p1:5.2f} / {p2:5.2f}")


SCENARIOS = [  # name, constellations, start, VTX noise rise dB
    ("GPS only", "G", "cold", 0),
    ("M8 default: GPS+GLO (galileo OFF)", "GR", "cold", 0),
    ("M8 + gps_ublox_use_galileo=ON", "GRE", "cold", 0),
    ("M10 default: GPS+GAL+BDS", "GEC", "cold", 0),
    ("M10 default, VTX noise +10 dB", "GEC", "cold", 10),
    ("M10 default, hot start", "GEC", "hot", 0),
]

if __name__ == "__main__":
    out = Path(sys.argv[1] if len(sys.argv) > 1 else ".")
    out.mkdir(parents=True, exist_ok=True)
    if len(sys.argv) > 2:
        check_real(sys.argv[2])
        print()
    print("SYNTHETIC capture - model assumptions:")
    print(f"  visible sats {VISIBLE}, track >= {CNO_TRACK} dB-Hz, cold decode >= {CNO_DECODE} dB-Hz,")
    print(f"  pseudorange error {SIGMA_SLOW} m (tau {TAU_S:.0f} s) + {SIGMA_WHITE} m white, 10 Hz NAV-PVT, NAV-SAT 1:5, 600 s")
    print()
    print(f"{'scenario':36s} {'file kB':>7s} {'TTFF s':>6s} {'8sat s':>6s} {'trk':>3s} {'sats':>4s} {'PDOP':>5s} {'HDOP':>5s}"
          f" {'CEP50':>5s} {'R95':>5s} {'v95':>4s} {'bad':>3s}")
    for i, (name, systems, start, noise) in enumerate(SCENARIOS):
        f = out / f"synthetic_{i}_{systems}_{start}_{noise}dB.ubx"
        make_capture(f, systems, start, noise, seed=100 + i)
        a = analyze(f)
        kb = f.stat().st_size / 1024
        if a["ttff"] is None:
            print(f"{name:36s} {kb:7.0f}  no 3D fix in 600 s")
            continue
        arm = f"{a['t_arm']:6.1f}" if a["t_arm"] is not None else "  never"
        print(f"{name:36s} {kb:7.0f} {a['ttff']:6.1f} {arm} {a['trk']:3d} {a['sats']:4.0f} {a['pdop']:5.2f} {a['hdop']:5.2f}"
              f" {a['cep50']:5.2f} {a['r95']:5.2f} {a['v95']:4.0f} {a['bad']:3d}")
    print("  (TTFF and 8sat: s from power-on; trk = sats with C/N0 > 0 in the last NAV-SAT; sats/DOP/scatter: medians after the first 60 s of fix;"
          " CEP50/R95 m; v95 = 95th pct still speed, cm/s; bad = frames with a wrong checksum)")
    print()
    print("UART load, 10 Hz NAV-PVT + NAV-SAT 1:5 (disarmed):")
    for n in (10, 28, 32):
        bps, util = uart_load(n)
        print(f"  {n:2d} SVs in NAV-SAT: {bps:6.0f} bit/s -> " + "  ".join(f"{b}: {u:5.1f}%" for b, u in util.items()))
```

### Крок 4. Конфігурація (процедура за вихідним кодом і документацією)
Betaflight App: Ports → UART2 → Sensor Input «GPS», 57600 → Save and Reboot. Configuration → GPS увімкнути, протокол UBLOX, Auto Config. Те саме в CLI:

```text
feature GPS
serial UART2 2 115200 57600 0 115200
set gps_provider = UBLOX
set gps_auto_config = ON
set gps_ublox_use_galileo = ON
set gps_sbas_mode = AUTO
set gps_update_rate_hz = 10
set gps_set_home_point_once = OFF
set gps_rescue_min_sats = 8
set osd_gps_sats_show_pdop = ON
save
```

`serial UART2 2 …` (у 4.5 — `serial 1 2 …`): UART2, функція GPS (значення 2 = біт 1), четверте число — швидкість GPS. Для MAX-M10S із заводським набором GPS+GAL+BDS (стеля 3 Гц) є два шляхи. Перший — `set gps_update_rate_hz = 3`. Другий — u-center через `gpspassthrough`: CFG-SIGNAL GPS+GAL, зберегти в BBR, тоді 10 Гц. Після перезавантаження `status` має показати `GPS: connected, UART2 57600 (set to 57600), configured, version =  M10` (два пробіли після `=` — так у `cli.c`).

### Перехід на реальне залізо
Пропелери зняті на кроках 1–5. GPS Rescue вмикається лише після цієї процедури, за `bf-failsafe`.
1. **Проводка.** Продзвонити TX→RX і RX→TX, GND. Напруга пада живлення GPS без модуля — за маркуванням плати модуля (5 В на вхід LDO або 3.3 В). `status` → `connected … configured, version = M8|M10`. Якщо `NOT CONNECTED`, дивись діагностику.
2. **Холодний старт, відкрите небо.** Апарат на столі в полі або на даху, VTX без живлення або в pit mode. Модуль без живлення понад 4 год, або скидання через u-center (CFG-RST cold). Засікти час від підключення АКБ до 3D fix і до 8 супутників (вкладка GPS або OSD). Записати через `gpspassthrough` і u-center 10 хвилин `.ubx` і прогнати `gps_lab.py`. Критерій: фікс до 60 с, супутників не менше 12 через 2 хвилини (документація: «близько 20»), PDOP ≤ 1.5, швидкість на місці p95 ≤ 20 см/с, R95 ≤ 3 м.
3. **VTX вимк./увімк.** Після стійкого фікса VTX на мінімальній, потім на робочих потужностях (25 / 200 / 400 мВт або режими цифрового модуля), по 2 хвилини на ступінь: супутники, PDOP, середній C/N0 із NAV-SAT (u-center). Потім холодний старт з увімкненим VTX. Критерій: на робочій потужності супутників менше не більш як на 2, C/N0 нижчий не більш як на 3 дБ, холодний старт не довший за 90 с. Інакше переносити модуль і повторювати.
4. **Нахил.** Нахилити апарат на 45° вперед, назад і вбік. Кількість супутників у фіксі не падає більше ніж на 2.
5. **Дім.** Арм без пропелерів (`bf-arming-safety`): два «коротко-довго», в OSD стрілка і 0 м. Дизарм, перенесення на 20 м: за `gps_set_home_point_once = OFF` стрілка показує `-`, після нового арму дім — у новій точці. Координати в OSD видно.
6. **Перший політ із GPS** (Rescue вимкнено): відкрите місце, нікого на 100 м за маршрутом, висота 5–10 м: зліт, прямий проліт 50 м швидше за 2 м/с. Стрілка дивиться додому в межах сектора символу (документація: за 5–10 с або 50–80 м), на зворотному шляху дистанція зменшується. Перервати політ, якщо стрілка не вирівнялася після 80 м, супутників менше 8, з'явилося `RESCUE N/A` або швидкість на зависанні в штиль більша за 1 м/с; перервати — означає розвернутися й сісти.

Самоперевірка: лабораторну виконано, коли:
- **Розрахунок (без заліза):** `gps_lab.py` запущено. Реальний запис M8030 дав збіг DOP із NAV-DOP не гірше 0.03 (модель «один годинник»). Таблицю шести синтетичних сценаріїв відтворено, і для кожного ти записав, чим він відрізняється від типового M10, і звірив запис із розбором під таблицею. Вибрано швидкість UART із навантаженням менше 50 % (за виводом кроку 3 це 38400 і вище).
- **Залізо:** `status` із версією модуля записано. Холодний старт засічено (час фікса і 8 супутників), і він укладається в 60 с. 10-хвилинний запис `.ubx` свого модуля прогнано через `gps_lab.py`, і числа проходять критерій пункту 2: PDOP ≤ 1.5, v95 ≤ 20 см/с, R95 ≤ 3 м. Таблицю «VTX вимк./за ступенями потужності» заповнено, і вона проходить критерій пункту 3 (супутників менше не більш як на 2, C/N0 нижчий не більш як на 3 дБ), перевірено нахил 45° і дім під час арму. `diff all` після налаштування збережено поруч із записом `.ubx`.

**Еталон для самоперевірки.** Розрахунок правильний, якщо рядки таблиці сценаріїв збігаються з модулем: «GPS only» — 10 супутників і PDOP 1.57, «M10 default» — 28 і 0.87, «VTX noise +10 dB» — `trk` 28, але в розв'язку 9 і PDOP 4.70. Правильне пояснення відмінностей — у розборі під таблицею: кількість сузір'їв змінює геометрію і R95, але не TTFF (25–29 с задає декодування ефемерид); шум VTX залишає стеження, але не дає завантажити ефемериди слабких супутників. DOP моделі відрізняється від NAV-DOP на 5–23 % — пораховано «годинник на кожну систему» замість одного годинника. На залізі R95 за коротким записом виглядає кращим за 1 м — це не точність: записано менше 10 хвилин, похибка змінюється хвилинами.

## diagnostics
- **Симптом:** `status` → `GPS: NOT CONNECTED` або `NOT ENABLED`
  - Можлива причина: `feature GPS` вимкнено; TX/RX не навхрест; модуль без живлення (на USB деякі плати не живлять GPS-пад); функція GPS не на тому UART; SoftSerial.
  - Що зробити: `feature GPS`, `serial` із функцією 2 (GPS) на потрібному UART, продзвонювання, живлення від АКБ без пропелерів.
- **Симптом:** не армиться, у `status` прапорець `GPS`
  - Можлива причина: Rescue налаштовано (процедура або режим), а fix немає або супутників менше за `gps_rescue_min_sats`; або Rescue налаштовано за вимкненої `feature GPS` — тоді прапорець вічний.
  - Що зробити: чекати під відкритим небом, дивитися OSD і вкладку GPS; не знижувати `gps_rescue_min_sats` нижче 8 і не вмикати `gps_rescue_allow_arming_without_fix` заради арму.
  - Наслідки: арм без дому дає `RESCUE N/A` — за failsafe апарат не полетить додому.
- **Симптом:** супутників мало або фікс довгий, за вимкненого VTX усе нормально (питання № 17)
  - Можлива причина: завади від VTX або цифрового модуля піднімають шумовий поріг; холодний старт особливо чутливий (декодування ефемерид).
  - Що зробити: стендовий тест «VTX вимк./увімк.», модуль далі від антени VTX і вище, антена в небо, VTX вмикати після фікса, батарейка або конденсатор на V_BCKP для гарячого старту.
- **Симптом:** M10 не дає 10 Гц, інтервал NAV у `debug_mode = GPS_CONNECTION` більший за 100 мс
  - Можлива причина: заводський набір GPS+GAL+BDS у MAX-M10S обмежений 3 Гц (даташит).
  - Що зробити: `gps_update_rate_hz = 3`, або через u-center набір GPS+GAL (10 Гц) зі збереженням у BBR.
- **Симптом:** M10 на Betaflight 4.4 і раніших версіях працює погано або «абияк»
  - Можлива причина: 4.4 не знає M10 і шле лише старі CFG-повідомлення; документація вкладки GPS вимагає 4.5 для M10.
  - Що зробити: оновитися до 2025.12 (або хоча б до 4.5, якщо плата не підтримується новішими).
- **Симптом:** M10 із прошивкою ROM SPG 5.00 (MON-VER) втрачає точність за сильного сигналу
  - Можлива причина: відоме обмеження 14 із release notes 5.00 — «balanced» режим живлення. Betaflight (перевірено на 4.5-maintenance) шле M9+ лише CFG-PM-OPERATEMODE = FULL, а CFG-PMS — лише модулям M8.
  - Що зробити: u-center → CFG-PMS full power зі збереженням у BBR, або модуль із SPG 5.10.
- **Симптом:** стрілка дому показує не туди одразу після зльоту
  - Можлива причина: компаса немає, курс за GPS ще не вивчено (потрібна швидкість понад 1 м/с, ніс нахилено вперед, крен менше 12°, стік рискання в центрі).
  - Що зробити: прямий проліт 30–50 м на швидкості понад 2 м/с, потім перевірити стрілку; якщо не вирівнялася — сісти, перезавантажити.
- **Симптом:** дім опинився в точці посадки, а не зльоту
  - Можлива причина: `gps_set_home_point_once = OFF` і дизарм у полі — новий арм перезаписав дім.
  - Що зробити: `gps_set_home_point_once = ON` для польотів із проміжними посадками, перший арм — на місці старту.
- **Симптом:** `gps_ublox_use_galileo = ON`, але супутників Galileo (E) на вкладці GPS немає — або вони є за OFF
  - Можлива причина: Galileo змінюється лише через CFG-GNSS; крок пропускається за SBAS ≠ NONE і Galileo OFF; M10 документує лише VALSET.
  - Що зробити: перевірити список супутників на вкладці GPS; за потреби задати CFG-SIGNAL в u-center і зберегти в BBR.
- **Симптом:** втрата GPS у польоті, `status` показує швидкість 115200, у логах інтервали NAV стрибають
  - Можлива причина: втрати кадрів на 115200 (документація).
  - Що зробити: `serial … 57600 …` для GPS, перевірити навантаження за кроком 3.

## checklist
- Модуль M8 або M10, версія прошивки і набір сузір'їв відомі (MON-VER, MON-GNSS)
- Живлення за маркуванням плати модуля, UART навхрест, апаратний UART, `feature GPS`
- Антена в небо, модуль на щоглі або зверху, далі від VTX і силових проводів; тест «VTX вимк./увімк.» пройдено
- `status` → `connected, configured`, швидкість 57600, частота не вища за стелю модуля
- Знаю розбіжності документації і коду (перевірені на 4.5-maintenance): модель на першому фіксі, SBAS NONE, мало супутників — поріг 4, `gps_auto_baud` ні на що не впливає
- `gps_rescue_min_sats` ≥ 8, `gps_rescue_allow_arming_without_fix = OFF`, дім записується під час арму (два «коротко-довго»)
- В OSD: супутники з PDOP, стрілка і дистанція до дому, координати, попередження
- Без компаса: прямий проліт 30–50 м перед тим, як вірити стрілці
- GPS Rescue налаштовано і перевірено за `bf-failsafe`

## references
- Betaflight io/gps.c — автомат конфігурації u-blox, NAV-PVT, дім, 4.5-maintenance | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/io/gps.c | primary | A
- Betaflight pg/gps.c — типові значення gpsConfig, 4.5-maintenance | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/pg/gps.c | primary | A
- Betaflight cli/settings.c — змінні gps_*, mag_*, osd_gps_*, 4.5-maintenance | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/cli/settings.c | primary | A
- Betaflight cli/cli.c — status (рядок GPS), gpspassthrough, serial, 4.5-maintenance | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/cli/cli.c | primary | A
- Betaflight fc/core.c — прапорець арму GPS, сигнали арму, 4.5-maintenance | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/fc/core.c | primary | A
- Betaflight flight/gps_rescue.c — поріг GPS_MIN_SAT_COUNT, LOWSATS, 4.5-maintenance | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/flight/gps_rescue.c | primary | A
- Betaflight flight/imu.c — курс за GPS без компаса, 4.5-maintenance | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/flight/imu.c | primary | A
- Betaflight flight/position.c — довіра GPS за PDOP, 4.5-maintenance | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/flight/position.c | primary | A
- Betaflight osd/osd_elements.c — елементи супутників, швидкості, дому, 4.5-maintenance | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/osd/osd_elements.c | primary | A
- Betaflight sensors/compass.c — mag_hardware, калібрування, 4.5-maintenance | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/sensors/compass.c | primary | A
- Betaflight io/gps.c, тег 2025.12.5 (230400, GPS_VIRTUAL) | https://raw.githubusercontent.com/betaflight/betaflight/2025.12.5/src/main/io/gps.c | primary | A
- Betaflight cli/settings.c, тег 2025.12.5 (gps_*, mag_declination, ap_*, pos_hold_*) | https://raw.githubusercontent.com/betaflight/betaflight/2025.12.5/src/main/cli/settings.c | primary | A
- Betaflight cli/settings.c, 4.4-maintenance (gps_ublox_mode) | https://raw.githubusercontent.com/betaflight/betaflight/4.4-maintenance/src/main/cli/settings.c | primary | A
- Betaflight docs — GPS guide (u-center, моделі, SBAS) | https://betaflight.com/docs/wiki/guides/current/Gps | primary | B
- Betaflight docs — GPS Rescue (перевірка модуля, курс без компаса, компас) | https://betaflight.com/docs/wiki/guides/current/GPS-Rescue | primary | B
- Betaflight App — GPS tab (M10 вимагає 4.5, PDOP) | https://betaflight.com/docs/wiki/app/gps-tab | primary | B
- u-blox MAX-M10S Data sheet UBX-20035208 (сузір'я, TTFF, частота, живлення) | https://content.u-blox.com/sites/default/files/MAX-M10S_DataSheet_UBX-20035208.pdf | primary | A
- u-blox M10 SPG 5.10 Interface Description UBX-21035062 (CFG-SIGNAL, DYNMODEL, PM) | https://cdn.sparkfun.com/assets/f/1/2/9/e/u-blox-M10-SPG-5.10_InterfaceDescription_UBX-21035062.pdf | primary | A
- u-blox MAX-M10S Integration manual UBX-20053088 (ефемериди 4 год, V_BCKP, шари RAM/BBR) | https://cdn.sparkfun.com/assets/5/c/a/0/b/MAX-M10S_IntegrationManual_UBX-20053088.pdf | primary | A
- u-blox M10 ROM 5.00 Release notes UBX-20050981 (відомі обмеження) | https://cdn.sparkfun.com/assets/2/0/d/7/4/u-blox_M10_ROM_5.00_ReleaseNotes_UBX-20050981.pdf | primary | A
- u-blox NEO-M8 FW3 Data sheet UBX-15031086 | https://www.mouser.lt/datasheet/3/3699/1/NEO_M8_FW3_DataSheet_UBX_15031086.pdf | primary | A
- u-blox SAM-M10Q Data sheet UBX-22013293 (земляна площина 50 × 50 мм, пусковий струм) | https://cdn.sparkfun.com/assets/1/1/d/f/4/SAM-M10Q_DataSheet_UBX-22013293.pdf | primary | A
- pyubx2 test data — реальний запис u-blox M8030 (pygpsdata-MIXED.log) | https://raw.githubusercontent.com/semuconsulting/pyubx2/master/tests/pygpsdata-MIXED.log | secondary | B

## notes
Імена, типові значення і діапазони звірено з таблицею налаштувань і типовими значеннями 2025.12.5; поведінку автоконфігурації і парсера взято з вихідного коду 4.5-maintenance (код = 4.5.5) і перевірено за ходом коду, а не за назвами. Цифри модулів — із даташитів u-blox. Синтетичні логи — модель із припущеннями із заголовка виводу: їхні числа показують напрямок ефекту, а не властивості конкретного модуля. Реальна перевірка — один чужий запис M8030 завдовжки 38 с. Не перевірено: чи відповідає M10 на опитування UBX-CFG-GNSS, тобто чи працює `gps_ublox_use_galileo` на M10; що робить MAX-M10S, якщо запросити 10 Гц понад стелю 3 Гц; чи збігається CFG-PM-OPERATEMODE = FULL із «full power» CFG-PMS на ROM 5.00. Час автоконфігурації близько 6 с — оцінка за константами `gps.c`, без вимірювання. Пороги прийнятності на стенді (C/N0 −3 дБ, ±2 супутники) — правило курсу, не норма виробника.

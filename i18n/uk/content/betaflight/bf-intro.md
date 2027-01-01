---
id: bf-intro
title: "Вступ до Betaflight"
level: L1
readingTime: 25 хв
firmware: Betaflight 2025.12 (звірено з 2025.12.5)
status: published
added: 2026-03-23
image:
  src: bf-intro.webp
  kind: render
  alt: "Серце квадрокоптера на Betaflight: стек 30,5 мм — плата 4-в-1 ESC знизу, польотний контролер зверху з процесором, гіроскопом і падами для пайки, на гумових демпферах; у роз’єм USB-C вставлено кабель; позаду 5-дюймовий квадрокоптер"
  caption: "Стек FC і ESC, під’єднаний через USB до конфігуратора, і апарат, яким він керує"
  license: CC BY-NC-SA 4.0
  license_url: https://creativecommons.org/licenses/by-nc-sa/4.0
  source_url: https://github.com/irreligious86/UAV-Education/blob/main/tools/img/render3d/scenes/bf-intro.js
tags:
  - Betaflight
  - початок роботи
  - конфігуратор
  - налаштування
references:
  - title: "Getting Started — Betaflight Documentation"
    url: "https://betaflight.com/docs/wiki/getting-started"
    tier: primary
    stack: betaflight
  - title: "Betaflight 2025.12 Release Notes"
    url: "https://betaflight.com/docs/wiki/release/Betaflight-2025-12-Release-Notes"
    tier: primary
    stack: betaflight
  - title: "Betaflight 4.5 Release Notes"
    url: "https://www.betaflight.com/docs/wiki/release/Betaflight-4-5-Release-Notes"
    tier: primary
    stack: betaflight
  - title: "Betaflight Configurator — Official Web App"
    url: "https://app.betaflight.com"
    tier: primary
    stack: betaflight
  - title: "Betaflight Advanced Guide — iFlight"
    url: "https://help.iflight-rc.eu/en-US/betaflight-advanced-guide-951396"
    tier: secondary
    stack: betaflight
  - title: "Betaflight FAQ — How to Start"
    url: "https://www.betaflight.com/docs/wiki/guides/current/FAQ"
    tier: primary
    stack: betaflight
  - title: "Betaflight Configurator — Releases"
    url: "https://github.com/betaflight/betaflight-configurator/releases"
    tier: primary
    stack: betaflight
related:
  - bf-ports
  - bf-modes-osd
  - bf-cli
next:
  - bf-ports
source: i18n/en/content/betaflight/bf-intro.md
source_hash: ee65be61077f
---

## summary

Betaflight — відкрита прошивка для польотних контролерів мультикоптерів з акцентом на **низьку затримку** керування та гнучке налаштування. У статті — ланцюжок від встановлення конфігуратора до першого безпечного вильоту.

**Після прочитання ти зможеш:**

- прошити FC і зробити **бекап** конфігурації (`diff all`);
- налаштувати **порти, приймач, режими** та калібрування датчиків;
- перевірити **мотори й failsafe** перед польотом.

## theory

### Що таке Betaflight

Betaflight — форк **Cleanflight** (спадкоємець Baseflight / STM32-порт MultiWii). Головний акцент стека — **продуктивність**: мінімальна **latency** і висока частота контуру гіроскопа (до **8 кГц**).

**Підтримка:** польотні контролери на **STM32** (F4, F7, H7, G4) **AT32F435**, **APM32** і **RP2350** (останні два — з 2025.12; у 4.5 їх немає). **Можливості прошивки:**

- багатопрофільні **PID**;
- фільтрація гіроскопа і **D-term**;
- цифрові протоколи до ESC (**DShot**, ProShot);
- **Blackbox** для логів;
- **CLI** для точного налаштування.

### Архітектура прошивки

Прошивка модульна, задачі виконуються в реальному часі. **Основні задачі (tasks):**

- **Gyro task** — читання гіроскопа (до 8 кГц), фільтри.
- **PID task** — вихід на мотори за похибкою **setpoint** vs **gyro**.
- **RX task** — приймач (CRSF, SBUS, ELRS та ін.).
- **Scheduler** — розподіл часу між задачами.

**PID-цикл:** параметр `pid_process_denom` задає частоту контуру PID. Приклад: gyro **8 кГц**, `pid_process_denom = 1` (типово) → PID **8 кГц**; `= 2` → **4 кГц**. На F4/G4 з bidirectional DShot і gyro вище 4 кГц прошивка сама піднімає denom щонайменше до 2 і змінює DSHOT600 на DSHOT300.

### Версії прошивки та сумісність

Курс ведеться за **Betaflight 2025.12** (звірено з 2025.12.5). Із цієї гілки номер версії календарний: рік.місяць.патч. Попередня значуща гілка — **4.5** (у курсі відлік перейменувань іде від 4.5.3; останній випуск 4.5.5, гілка `4.5-maintenance` несе номер 4.5.6, але це не випуск: код `src/` збігається з 4.5.5, крім номера версії у `version.h`; з неї зібрано SITL у модулі «Betaflight з нуля»). Теги 2026.6 існують, але цільовою версією курсу не є. Що додала 2025.12 до 4.5:

- утримання висоти й позиції (режими ALTHOLD і POS HOLD), спільний автопілот `ap_*` для них і GPS Rescue;
- дизарм за ударом під час посадки (`landing_disarm_threshold`), новий turtle (`crashflip_rate`);
- для крила: S-term, TPA за швидкістю, криві TPA;
- генератор чирпу для ідентифікації (режим CHIRP);
- нові гіроскопи (IIM-42653, ICM-456xx), платформи APM32 і RP2350.

Гілка 4.5 свого часу принесла GPS M10 і перероблений GPS Rescue, *Earth referencing* для Angle / Horizon, шрифти для HD VTX і RPM-фільтр із вагами гармонік — усе це у 2025.12 збережено.

**Важливо:** під час переходу **4.5 → 2025.12** (як і раніше 4.4 → 4.5) потрібен **Full Chip Erase** і налаштування за розділами. Старі **CLI-дампи** порядково **несумісні** через перейменування, діапазони та змінений зміст параметрів — див. таблицю наприкінці теорії.

### Екосистема Betaflight

Крім прошивки — конфігуратор. Із **2025.12** це **Betaflight App**: вебзастосунок і PWA (`https://app.betaflight.com`), працює через **WebUSB / WebSerial**, номер версії збігається з прошивкою (до 2025.12 — Betaflight Configurator 10.10, окрема програма з власною нумерацією; вебверсія була доступна вже для 4.5). Для Android є нативний застосунок. У курсі слово «конфігуратор» означає Betaflight App, назви вкладок ті самі.

### Target, unified target і Cloud Build
Прошивка збирається під **target** — опис плати: процесор, які ніжки на що заведено (`resource`), який гіроскоп на якому SPI. Із 4.3 майже всі плати — **unified targets**: один бінарник на сімейство процесора (наприклад, `STM32F405`) плюс текстовий конфіг плати (`board_name`, `manufacturer_id`, набір `resource`/`set`), який конфігуратор підвантажує під час прошивання. Cloud Build (4.4+) збирає бінарник на сервері з вибраним набором функцій: протокол приймача, OSD (аналоговий `USE_OSD_SD` та/або HD `USE_OSD_HD`), GPS, магнітометр, телеметрія, LED, серви або пакет WING, утримання висоти й позиції — чого не позначив, того в прошивці немає (типові причини «приймач мовчить» і «після 2025.12 зник OSD»). `version` у CLI показує версію, target, дату й git-ревізію збірки; `BUILD KEY` (ключ збірки для відтворення) друкує `status`, а список опцій віддає build.betaflight.com за цим ключем.

### Що робить планувальник кожні 125 мкс
`fc/tasks.c` описує задачі з періодом і пріоритетом; `scheduler/scheduler.c` вибирає їх. Критичні: `GYRO` (читання, фільтри) і `PID` (`taskMainPidLoop`: RC-команда → PID → міксер → DShot) — на частоті гіроскопа / `pid_process_denom`. Решта — за залишковим принципом: `RX` (приймання й обробка кадрів, подієво), `SERIAL`, `BATTERY_*`, `GPS`, `OSD` (за `osd_framerate_hz`), `BLACKBOX`, `TELEMETRY`, `LED_STRIP`. CLI `tasks` показує фактичний період, середній і максимальний час кожної задачі та навантаження CPU; `status` — частоту гіроскопа, навантаження і прапорці арму. Перевантаження (> 85–90% на F4 з 8 кГц) — пропуски задач, джитер, прапорець `LOAD`: лікується `pid_process_denom = 2` або вимкненням функцій.

### Карта налаштування: де що живе
| Що | Де в конфігураторі | Ключові параметри CLI |
|---|---|---|
| Порти та пристрої | Ports | `serial`, `resource`, `serialrx_provider` |
| Приймач, канали | Receiver | `map`, `serialrx_provider`, `rxrange`, `rc_smoothing_*` |
| Рейти, експо, крива газу | PID Tuning → Rateprofile Settings | `rates_type`, `roll_rc_rate`, `roll_srate`, `roll_expo`, `thr_mid`, `thr_expo`, `rateprofile` (bf-rates-rc) |
| Режими на тумблерах | Modes | `aux` |
| Підлаштування в польоті | Adjustments | `adjrange` (bf-adjustments) |
| Відеопередавач | Video Transmitter | `vtxtable`, `vtx_band`, `vtx_channel`, `vtx_power`, `vtx` — VTX на тумблері (link-vtx, bf-adjustments) |
| LED-стрічка | LED Strip | `led`, `color`, `mode_color`, `ledstrip_*` (bf-led-buzzer) |
| Готові набори налаштувань | Presets | власних параметрів немає: пресет — це блок CLI-команд із репозиторію спільноти; застосовувати поверх типових значень, `diff all` до і після |
| Мотори, ESC, протокол | Motors | `motor_pwm_protocol`, `dshot_bidir`, `motor_poles`, `motor_idle` (до 2025.12 — `dshot_idle_value`) |
| PID, фільтри, FF | PID Tuning | `set p_roll`… `simplified_*`, `gyro_lpf*`, `rpm_filter_*` |
| OSD | OSD | `osd_*_pos`, `osd_warn_bitmask` |
| Blackbox | Blackbox | `blackbox_device`, `blackbox_sample_rate`, `debug_mode` |
| Failsafe | Failsafe | `failsafe_procedure`, `failsafe_delay`, `rxfail` |
| Прошивка | Firmware Flasher | — |
Профілі: до 4 PID-профілів (`profile`) і 4 профілів рейтів (`rateprofile`) — один «спокійний», один «гоночний». Тумблером/adjustment у польоті перемикається лише рейт-профіль; PID-профіль — на землі при знятому армі (стіками, OSD-меню, `profile N`).

### Розібраний приклад: порядок першого налаштування
Прошивка (Cloud Build: CRSF, OSD HD, GPS якщо є) → `resource`/target типово → Ports (UART приймача) → Receiver (CRSF, перевірка каналів і `map` AETR) → Motors (DShot600, `motor_poles`, `dshot_bidir`, напрямок без пропів) → Modes (ARM, ANGLE, BEEPER, FAILSAFE) → Failsafe (DROP для першого польоту) → OSD (напруга, LQ, таймер, попередження) → Blackbox (2 кГц) → `diff all` у репозиторій (модуль «CI»). Перший політ — на типових значеннях PID: Betaflight «з коробки» літає на 5" краще, ніж більшість ручних тюнів новачка; тюнінг — після логів.

{{diagram:bf-setup-map|Порядок першого налаштування: резервна копія → Ports → Receiver → Modes → Motors (без пропелерів) → OSD → PID і фільтри за логом.}}

### Перехід 4.5.3 → 2025.12: що перейменовано і змінилося
Цей розділ — чек-лист переходу і єдина таблиця курсу: решта модулів посилаються сюди. Таблицю отримано порівнянням `cli/settings.c`, `cli/cli.c`, `fc/runtime_config.c`, `io/beeper.c`, `msp/msp_box.c`, `osd/osd.h` і типових значень PG на тегах 4.5.3 і 2025.12.5. Між 4.5.3 і 4.5.5 таблиця налаштувань не змінювалася; єдина помітна відмінність усередині 4.5.x — аргумент `noreboot` (з 4.5.4).

Порядок оновлення і пастки:

1. На старій прошивці збережи у файл `diff all` і `dump all`, запиши вивід `version` і `status` (назва плати, BUILD KEY), зроби скриншоти вкладок Modes, OSD, Failsafe. Завантаж логи Blackbox: Full chip erase їх зітре.
2. Перевір, що плата є у списку target для 2025.12 у Firmware Flasher. Плату без підтримки залишай на 4.5.x: «чужий» target дає хибні `resource` (типова скарга — газ доходить до 30 %).
3. Працюй у **Betaflight App** (`https://app.betaflight.com`) тієї самої версії, що й прошивка: із 2025.12 номер застосунку збігається з номером прошивки. Configurator 10.10 розрахований на 4.5.
4. У Cloud Build познач усе, чим користуєшся: протокол приймача, OSD (аналоговий та/або HD), GPS, магнітометр, LED Strip, SERVOS або пакет WING, утримання висоти й позиції. Немає OSD після прошивання — не та опція OSD у збірці.
5. Прошивай із **Full chip erase**. Старий `diff all` цілком не вставляй: рядки з видаленими іменами дають `INVALID NAME`, а рядки, чиє ім'я збереглося при іншому змісті (`d_roll`, `iterm_windup`, `osd_warn_bitmask`, `beeper`), мовчки дають інший результат. Переноси за розділами, звіряючись із таблицею.
6. Не переносяться взагалі: D-складова PID (зміст `d_*` перевернуто), числові маски `osd_warn_bitmask` і пищалки (поле `beeper_off_flags` у MSP), номери бітів прапорців арму, `failsafe_off_delay` (інші одиниці), газ GPS Rescue (`gps_rescue_throttle_*`), вирівнювання гіроскопа `gyro_1_sensor_align`.
7. Після налаштування: `status` без зайвих прапорців арму, тест моторів без пропів, перевірка failsafe на столі, перший політ на типових значеннях PID 2025.12.
8. Плата з вбудованим SPI-приймачем ELRS під 2025.12 залишається на ELRS 3 (`ELRS_OTA_VERSION_ID 3` у вихідному коді 2025.12.5): із передавачем на ELRS 4 вона не зв'яжеться. Підтримка ELRS 4 для SPI-приймачів з'являється лише у 2026.6; до цього — передавач на 3.x для цієї моделі або окремий приймач на UART.

| Старе (4.5.3) | Нове (2025.12) | Що змінилося | З якого випуску |
|---|---|---|---|
| `d_min_roll`, `d_min_pitch`, `d_min_yaw` (база 30 / 34 / 0) | `d_roll`, `d_pitch`, `d_yaw` (база 30 / 34 / 0) | у 2025.12 `d_*` — базовий D; `d_min_*` видалено | 2025.12 |
| `d_roll`, `d_pitch`, `d_yaw` (пік 40 / 46 / 0) | `d_max_roll`, `d_max_pitch`, `d_max_yaw` (пік 40 / 46 / 0) | піковий D отримав власне ім'я; `d_max_gain` 37 і `d_max_advance` 20 без змін; у 2026.6 типові значення `d_max_gain` 0 і `d_max_advance` 35: D піднімається до піка лише від швидкості стіка, а не від гіроскопа (пропвош) | 2025.12 |
| `simplified_dmax_gain` | `simplified_d_max_gain` | лише ім'я | 2025.12 |
| `iterm_limit` (400) | — | видалено; стелю I тепер задає `iterm_windup` | 2025.12 |
| `iterm_windup` 85, 30–100 | `iterm_windup` 80, 20–100 | інший зміст: було «поріг насичення моторів, вище якого I послаблюється», стало «стеля I у % від `pidsum_limit`» | 2025.12 |
| `dshot_idle_value` (550) | `motor_idle` (550) | ім'я; одиниці ті самі (×0.01 %), 0–2000 | 2025.12 |
| `min_throttle` (1070) | — | видалено; для колекторних моторів типове значення `motor_idle` = 700 | 2025.12 |
| `dyn_idle_start_increase` (50) | — | видалено; межа надбавки до airmode береться з `motor_idle` | 2025.12 |
| `feedforward_averaging` OFF, `feedforward_smooth_factor` 25 | 2_POINT і 65 | нові типові значення; додано `feedforward_yaw_hold_gain` (15) і `feedforward_yaw_hold_time` (100) | 2025.12 |
| `rc_smoothing_feedforward_cutoff` | — | видалено; зріз FF рахується разом із setpoint | 2025.12 |
| `tpa_mode` PD / D | PD / D; у збірці WING — ще PDS | на коптері набір значень не змінювався; PDS, `tpa_curve_*`, `tpa_speed_*` і від'ємні значення `tpa_low_rate` є лише у збірці WING (на коптері `tpa_low_rate` як і раніше 0–100, типове значення 20) | 2025.12 |
| `angle_limit` 10–85 | `angle_limit` 10–80 | типове значення 60 не змінювалося; у збірці WING додано `angle_pitch_offset` | 2025.12 |
| `dyn_notch_count` 0–5 | `dyn_notch_count` 0–7 | діапазон | 2025.12 |
| `debug_mode = GYRO_SCALED` | поле логу `gyroUnfilt` | режим видалено; `DUAL_GYRO_*` → `MULTI_GYRO_*`, `D_MIN` → `D_MAX`, `GPS_RESCUE_THROTTLE_PID` → `AUTOPILOT_ALTITUDE`; додано TPA, S_TERM, SPA, TASK, GIMBAL, WING_SETPOINT, AUTOPILOT_POSITION, CHIRP, OPTICALFLOW, FLASH_TEST_PRBS, MAVLINK_TELEMETRY | 2025.12 |
| `failsafe_off_delay` (10 = 1 с; 0–200, десяті секунди) | `failsafe_landing_time` (60 с; 0–250, секунди) | ім'я, одиниці й типове значення; значення перераховувати: старе ÷ 10 | 2025.12 |
| `gps_rescue_throttle_hover` / `_min` / `_max` (1275 / 1100 / 1700) | `ap_hover_throttle` (1275; 1100–1700), `ap_throttle_min` (1100; 1050–1400), `ap_throttle_max` (1700; 1400–2000) | спільні змінні автопілота: їх використовують GPS Rescue, ALTHOLD і POS HOLD; у 2026.6 `ap_throttle_max` типово 1900, а `ap_hover_throttle` приймає 0–1700 | 2025.12 |
| `gps_rescue_throttle_p` / `_i` / `_d` (15 / 15 / 20) | `ap_altitude_p` / `_i` / `_d` / `_f` (15 / 15 / 15 / 15) | контур висоти спільний; діапазон 0–200; у 2026.6 типові значення 30 / 30 / 30 / 30, `altitude_lpf` і `altitude_d_lpf` — до 5000 (було до 1000) | 2025.12 |
| `gps_rescue_landing_alt` (4 м; 1–15) | `ap_landing_altitude_m` (4 м; 0–200) | ім'я і діапазон | 2025.12 |
| `gps_rescue_disarm_threshold` 20 | 30 | типове значення; у 2026.6 змінну видалено | 2025.12 |
| `gps_rescue_velocity_p/i/d`, `gps_rescue_yaw_p` 0–255 | 0–200 | діапазон; у 2026.6 `gps_rescue_velocity_p/i/d` видалено, `gps_rescue_yaw_p` залишився (20; 0–200) | 2025.12 |
| `gps_provider` NMEA / UBLOX / MSP | + VIRTUAL | GPS у SITL; автопошук швидкості знає 230400 | 2025.12 |
| `mag_declination` 0–3599 | −300…300 | як і раніше десяті частки градуса; західне схилення пишеться від'ємним | 2025.12 |
| — | `alt_hold_climb_rate` (50), `alt_hold_deadband` (20), `pos_hold_deadband` (5), `pos_hold_without_mag` (OFF), `ap_position_*`, `ap_max_angle` (50) | нові режими ALTHOLD (id 3) і POS HOLD (id 11); у 2026.6 `pos_hold_without_mag` видалено (POS HOLD потрібен курс від GPS або від компаса при `trust_mag = ON`, типово OFF), `ap_position_cutoff` 80 → 30 при діапазоні 10–50 замість 10–250 | 2025.12 |
| — | `landing_disarm_threshold` (0 = вимк; 0–250) | дизарм за ударом під час посадки | 2025.12 |
| — | `prearm_allow_rearm` (OFF) | переарм без перемикання PREARM | 2025.12 |
| прапорець арму `ARMSWITCH`, біт 25 (усього 26) | `ARM_SWITCH`, біт 28 (усього 29) | на бітах 25–27 нові `FLIP_SWITCH`, `ALT_HOLD_SW`, `POS_HOLD_SW`; hex-маску розшифровувати таблицею своєї версії | 2025.12 |
| `beeper` … `CRASH_FLIP`, `RC_SMOOTHING_INIT_FAIL` | `CRASHFLIP`; `RC_SMOOTHING_INIT_FAIL` видалено | номер `ALL` 24 → 23; числову маску пищалки (MSP) зсунуто — переносити іменами | 2025.12 |
| попередження OSD `RC_SMOOTHING` (біт 8 `osd_warn_bitmask`) | — | видалено; біти 9–18 зсунулися на один униз, на біті 18 нове `POSHOLD_FAILED` | 2025.12 |
| `crashflip_expo` (35; 0–100) | `crashflip_rate` (0; 0–250), `crashflip_auto_rearm` (OFF) | інший алгоритм turtle; звук і попередження `CRASH_FLIP` → `CRASHFLIP` | 2025.12 |
| `launch_control_mode` NORMAL | PITCHONLY | типове значення | 2025.12 |
| adjustments 0–30 | + 31 `LED_DIMMER` | функція `SIMPLIFIED_MASTER_MULTIPLIER` з документації у 2025.12 відсутня | 2025.12 |
| режим id 29 «3D DISABLE / SWITCH» | «3D DISABLE» | додано id 3 ALTHOLD, 11 POS HOLD, 55 CHIRP; решта permanentId ті самі | 2025.12 |
| `serial 2 64 …` (номер порту) | `serial UART3 64 …` (ім'я порту) | `diff` пише імена; старі номери приймаються (0 = UART1) | 2025.12 |
| `save`, `exit` — завжди з перезавантаженням | `save noreboot`, `exit noreboot` | необов'язковий аргумент | 4.5.4 |
| `flash_read <length> <address>` | `flash_read <address> <length>` | порядок аргументів | 2025.12 |
| `gyro_to_use` FIRST / SECOND / BOTH | `gyro_enabled_bitmask`, `gyro_1_enabled` … `gyro_8_enabled` | до 8 гіроскопів; `gyro_1_sensor_align`, `gyro_1_align_*`, `gyro_2_*` видалено — після оновлення перевір, що стрілка на платі дивиться вперед, а `align_board_*` правильні | 2025.12 |
| `dshot_edt` OFF / ON | OFF / ON / FORCE | нове значення | 2025.12 |
| `expresslrs_rate_index`, `expresslrs_switch_mode` | — | видалено (SPI-приймач ELRS) | 2025.12 |
| `serialrx_provider` … SPEK1024 | + MAVLINK | новий протокол приймача | 2025.12 |
| `blackbox_device` NONE / SPIFLASH / SDCARD / SERIAL | + VIRTUAL | додано `blackbox_disable_attitude`, `blackbox_disable_servos` | 2025.12 |
| порт: функції до 131072 | + GIMBAL = 262144 | послідовний підвіс `gimbal_*` | 2025.12 |
| компас IST8310, адреса I2C 0x0C | 0x0E | компас «зник» після оновлення — `set mag_i2c_address = 12` | 2025.12 |
| Betaflight Configurator 10.10 | Betaflight App 2025.12 | вебзастосунок і PWA; версія збігається з прошивкою | 2025.12 |

Не зачеплено й переноситься як є:
- `aux`
- `adjrange` (номери функцій 0–30)
- `rxrange`
- `map`
- `vtxtable`
- `led`
- `color`
- `mode_color`
- рейти (`rates_type`, `*_rc_rate`, `*_srate`, `*_expo`)
- фільтри (`gyro_lpf*`, `dterm_lpf*`, `rpm_filter_*`, `dyn_notch_*` крім верхньої межі кількості notch)
- `failsafe_delay`
- `failsafe_procedure`
- `failsafe_throttle`
- `vbat_*`
- `ibata_*`
Відмінності 2026.6 у курсі не розбираються, крім тих, об які спотикаються: ELRS 4 для SPI-приймачів, виправлений діапазон гіроскопа IIM-42652 (за примітками до випуску 2026.6 після оновлення PID фактично подвоюються) і нотатки «у 2026.6» в таблиці вище (за вихідним кодом тега 2026.6.2). `diff all` із 2025.12 завантажиться у 2026.6 не цілком: на видалені імена `set` відповідає `INVALID NAME` (`cli/cli.c`). Видалено 15 змінних:
- `gps_rescue_velocity_p/i/d`
- `gps_rescue_max_angle`
- `gps_rescue_roll_mix`
- `gps_rescue_pitch_cutoff`
- `gps_rescue_imu_yaw_gain`
- `gps_rescue_use_mag`
- `gps_rescue_disarm_threshold`
- `pos_hold_without_mag`
- `abs_control_gain/limit/error_limit/cutoff`
- `transient_throttle_limit`
Новий прапорець арму `AUTOPILOT_SW` зсуває `ARM_SWITCH` на біт 29 (`bf-arming-safety`).

{{diagram:bf-migrate-line-tree|Рядок старого diff all переносять лише якщо ім'я, зміст і одиниці ті самі; небезпечні рядки з колишнім іменем і новим змістом — вони приймаються мовчки.}}

### Місце в системі

- **Отримує:** target плати й набір опцій Cloud Build (`bf-custom`); гіроскоп на частоті до 8 кГц; кадри приймача в задачі RX (`bf-ports`, `link-protocols`).
- **Віддає:** порядок першого налаштування і карту «де що живе» — решті модулів; частоту PID-циклу, на якій працюють фільтри й регулятор (`bf-filters`, `bf-pid-reg-in-bf`); єдину таблицю перейменувань 4.5 → 2025.12 (`bf-cli-automation`).
- **Якщо помилитися тут:** старий `diff all` вставлено цілком після оновлення → рядки зі збереженим іменем (`d_roll`, `iterm_windup`, `beeper`) мовчки отримують інший зміст; проявляється як змінений тюн (`bf-pid-reg-in-bf`) та інші сигнали пищалки (`bf-led-buzzer`). Перевантаження CPU на F4 при 8 кГц → пропуски задач і прапорець `LOAD`, арм заборонено (`bf-arming-safety`).

## practice
> **Паспорт лабораторної**
> - **Мета:** підключити FC до Betaflight App, зробити бекап, прошити й налаштувати основні вкладки, а у вправі без заліза вирішити, як перенести 13 рядків `diff` з 4.5.3 на 2025.12
> - **Обладнання та ПЗ:** Betaflight App (веб або PWA; для 4.5 — Configurator 10.10), USB-кабель із лініями даних, FC з ESC і моторами; для вправи — таблиця переходу з теорії
> - **Вихідні дані:** 13 рядків бекапу апарата на 4.5.3 (навчальний приклад); два запитання з архітектури прошивки: гіроскоп 8 кГц із `pid_process_denom = 2` і F405 з `dshot_bidir = ON` і DSHOT600
> - **Кроки:** 1–9 — встановлення, підключення, бекап, прошивання, вкладки Configuration/Ports/Receiver/Modes, калібрування — на столі по USB; 10–11 — мотори й передпольотна перевірка — стіл без пропелерів; 12 — вправа — папір
> - **Очікуваний результат:** файл `diff all`; прошитий і налаштований FC; рішення й новий рядок для кожного з 13 рядків; відповіді на запитання (а) і (б)
> - **Критерії зарахування:** усі 13 рішень збіглися з еталоном; 7 рядків дають `INVALID NAME`, 3 мовчки змінюють зміст, 3 переносяться без змін; (а) 4 кГц і 250 мкс; (б) PID 4 кГц і DSHOT300; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** рядок 1 залишено — базовий D стане 44, а не 33; рядок 6 перенесено числом 50 — посадка 50 с, а не 5; рядок 11 як `serial UART2 …` — номери портів із нуля
> - **Безпека:** пропелери знято перед будь-яким тестом моторів, перше підключення АКБ після паяння — через «димовловлювач»; failsafe — на столі без пропів, політ — лише за етапами з `f-safety`; вправа — без заліза, ризиків немає


### Крок 1. Встановлення Betaflight App (конфігуратора)

**Варіант А — веб (рекомендовано для ПК):**

1. Браузер на базі **Chromium** (Chrome, Edge, Opera).
2. Відкрити `https://app.betaflight.com`.
3. Під час першого підключення FC дозволити доступ до **USB**.

**Варіант Б — офлайн або прошивка 4.5:**

- встановити Betaflight App як PWA з тієї самої адреси (кнопка встановлення в адресному рядку браузера); застосунок оновлюється з мережі;
- для плат, що залишилися на 4.5.x, — Configurator 10.10 з GitHub Releases: `https://github.com/betaflight/betaflight-configurator/releases` (Windows / macOS / Linux).

### Крок 2. Підключення польотного контролера

1. USB-кабель **із передаванням даних** (не «лише заряджання»).
2. У конфігураторі: порт (**COM*** / `/dev/ttyACM*`) → **Connect**.
3. Якщо порту немає — драйвери (**ImpulseRC Driver Fixer** або вручну у Windows).

**Перевірка:** вкладка **Setup** — 3D-модель повторює нахили. Немає реакції — акселерометр або з'єднання.

### Крок 3. Резервна копія (CLI)

Перед будь-якими правками: вкладка **CLI** → введи команду нижче → **Save to File**.

```text
diff all
```
**Куди це вводити.** У рядок вводу внизу вкладки CLI; потім натисни Enter. Команда нічого не змінює на платі: вона лише друкує. Вікно заповнюється текстом: заголовок із версією прошивки й назвою плати, потім рядки команд на кшталт `set …`, по одному на кожне налаштування, яке відрізняється від типових. **Save to File** записує цей текст у звичайний файл `.txt` на твоєму комп'ютері; впиши в ім'я файлу назву апарата й дату та збережи файл. Як відновити налаштування з такого файлу, розібрано в `bf-cli`.

`diff all` зберігає лише **відмінності від типових значень** — зручно для відновлення. `dump all` — для глибокої діагностики; **між мажорними версіями** для перенесення конфігу не рекомендовано.

### Крок 4. Оновлення прошивки (Firmware Flasher)

1. **Firmware Flasher** — цільовий контролер (часто визначається по USB).
2. Версія — остання з гілки **2025.12.x** (курс звірено з 2025.12.5); у Cloud Build позначити протокол приймача, тип OSD, GPS та інші потрібні опції.
3. Увімкнути **Full chip erase** при зміні гілки (4.5 → 2025.12 — обов'язково).
4. **Load Firmware [Online]** → **Flash Firmware**; не від'єднувати USB до кінця.
5. Після перезавантаження — налаштувати заново або перенести конфіг із бекапу за розділами; бекап від 4.5 цілком не вставляти (розділ «Перехід 4.5.3 → 2025.12» у теорії).

### Крок 5. Вкладка Configuration

- **Mixer** — тип рами (**Quad X** для типового FPV-квада).
- **Board Alignment** — **Yaw Degrees** (підписи App 2025.12), якщо FC повернуто на рамі.
- Вкладка **Power & Battery** — джерело вимірювання напруги для її відображення.
- **ESC/Motor Features** — у поточному застосунку протокол DShot, **Bidirectional DShot** і Motor idle налаштовуються у вкладці **Motors**.
- **MOTOR_STOP** («Don't spin the motors when armed») — якщо мотори не мають крутитися на нульовому газі після арму. Працює лише з вимкненим Airmode (типово він увімкнений). Обережно: заармлений дрон із нерухомими моторами виглядає вимкненим, а від газу пропи стартують одразу.

### Крок 6. Вкладка Ports

- **USB VCP** — окремий рядок у Ports (не UART1), MSP на ньому обов'язковий; UART1 — звичайний апаратний порт.
- **UART2/3/4** — **Serial Rx** на тому порту, куди припаяно приймач.
- **UART5** (приклад) — **GPS**, швидкість **57600** або **115200**.

### Крок 7. Вкладка Receiver

- Режим приймача **Serial (via UART)** для CRSF / SBUS / FPORT.
- **Provider:** **CRSF** (ELRS, TBS), **SBUS** (FrSky, DJI та ін.).
- Стіки на пульті → повзунки в конфігураторі мають рухатися.
- Діапазон **1000–2000** (центр **1500**); інакше **rxrange** у CLI або endpoints на пульті.
- **Channel Map** (наприклад **AETR**, **TAER**) при переплутаних каналах.

### Крок 8. Вкладка Modes

Признач **AUX** на режими. Коротко за змістом:

- **ARM** — увімкнення моторів (краще 2-поз. тумблер).
- **ANGLE** — самовирівнювання, навчання.
- **HORIZON** — гібрид стабілізації та акро.
- **ACRO** — типово, у списку окремого рядка немає.
- **BEEPER** — пошук дрона.
- **GPS RESCUE** — якщо налаштовано GPS.

Для кожного режиму: **Add Range** → вибрати канал і діапазон положення перемикача.

### Крок 9. Калібрування датчиків

- **Акселерометр:** **Setup**, горизонтальна поверхня → **Calibrate Accelerometer**.
- **Магнітометр:** **Calibrate Magnetometer** (підпис App 2025.12), ~30 с обертань за осями; перевірити узгодженість із реальним курсом.

### Крок 10. ESC і мотори (без пропелерів!)

**Небезпека:** завжди **знімай пропелери** перед тестом моторів.

1. **Motors** — увімкнути **I understand the risks** (пропи знято; перше підключення АКБ після паяння — через smoke stopper, `f-safety`). Роз'єм АКБ тримай під рукою: якщо завис застосунок або USB, мотори тримають останнє значення повзунка, доки не від'єднаєш АКБ.
2. **Motor 1** — перевірити відповідність фізичному мотору (у Betaflight Quad X: Motor 1 — задній правий, 2 — передній правий, 3 — задній лівий, 4 — передній лівий).
3. Напрямок обертання — за схемою рами; виправляти дротами або **BLHeli / Bluejay**.
4. Розбіжність порядку/напрямку — типова причина перевертання під час зльоту.

### Крок 11. Передпольотна перевірка

- **ARM без пропів** — мотори крутяться на малих обертах.
- **Нахил уперед** — передні мотори коротко додають газ (стабілізація реагує).
- **Failsafe** — на столі без пропів: заармити, вимкнути пульт; мотори зупиняються (DROP) або йде вибрана процедура (посадка / **GPS Rescue**). Щоб закінчити: увімкни пульт, відхили стік крену або тангажа щонайменше на третину ходу (у GPS Rescue доти тумблер арму не читається) і дизарми; не вийшло — від'єднай АКБ. Перевірку в польоті роблять лише за етапами з `f-safety`.
- **OSD** — напруга, таймер, режим (якщо використовуєш відеолінк).

### Крок 12. Вправа без заліза: перенесення `diff` з 4.5.3 на 2025.12
Плата не потрібна — лише таблиця «Перехід 4.5.3 → 2025.12» з теорії. Нижче 13 рядків із бекапу апарата на 4.5.3 (навчальний приклад, зібраний вручну). Для кожного рядка запиши одне з чотирьох рішень і, де потрібно, новий рядок для 2025.12:
- **як є**
- **перейменувати**
- **перерахувати**
- **не переносити** (з причиною)
Потім порахуй, скільки рядків при вставленні блока цілком дали б `INVALID NAME` і скільки мовчки отримали б інший зміст.

| № | Рядок із `diff all` на 4.5.3 |
|---|---|
| 1 | `set d_roll = 44` |
| 2 | `set d_min_roll = 33` |
| 3 | `set iterm_windup = 70` |
| 4 | `set iterm_limit = 350` |
| 5 | `set dshot_idle_value = 600` |
| 6 | `set failsafe_off_delay = 50` |
| 7 | `set gps_rescue_throttle_hover = 1300` |
| 8 | `set simplified_dmax_gain = 120` |
| 9 | `set osd_warn_bitmask = 8191` |
| 10 | `aux 0 0 0 1700 2100 0` |
| 11 | `serial 2 64 115200 57600 0 115200` |
| 12 | `set failsafe_delay = 10` |
| 13 | `set min_throttle = 1050` |

І два запитання за розділом «Архітектура прошивки»: (а) гіроскоп 8 кГц, `pid_process_denom = 2` — яка частота PID і період циклу в мікросекундах? (б) плата F405, `dshot_bidir = ON`, гіроскоп 8 кГц, у конфігу `pid_process_denom = 1` і DSHOT600 — що насправді виставить прошивка?

Самоперевірка: лабораторну виконано, коли:
- рішення за рядками збіглися з таблицею еталона нижче — усі 13;
- `INVALID NAME` дали б 7 рядків (2, 4, 5, 6, 7, 8, 13), мовчки змінили б зміст 3 рядки (1, 3, 9), без змін переносяться 3 рядки (10, 11, 12);
- (а) 4 кГц і 250 мкс; (б) denom не менше 2, тобто PID 4 кГц, і DSHOT300;
- на залізі (якщо воно є): після перенесення за розділами `status` не показує зайвих прапорців арму, а `diff all` на 2025.12 не містить жодного імені з лівого стовпця таблиці перейменувань.

**Еталон для самоперевірки.**

| № | Рішення | Рядок для 2025.12 |
|---|---|---|
| 1 | перейменувати: у 4.5 це піковий D | `set d_max_roll = 44` |
| 2 | перейменувати: у 4.5 це базовий D | `set d_roll = 33` |
| 3 | не переносити: ім'я те саме, зміст інший (став стелею I у % від `pidsum_limit`) | залишити типове значення 80 |
| 4 | не переносити: параметр видалено | — |
| 5 | перейменувати, одиниці ті самі | `set motor_idle = 600` |
| 6 | перерахувати: десяті частки секунди → секунди, 50 ÷ 10 | `set failsafe_landing_time = 5` |
| 7 | перейменувати | `set ap_hover_throttle = 1300` |
| 8 | перейменувати | `set simplified_d_max_gain = 120` |
| 9 | не переносити числом: біти зсунулися | позначити попередження заново у вкладці OSD |
| 10 | як є | `aux 0 0 0 1700 2100 0` |
| 11 | як є: номер порту приймається, `diff` запише його іменем | `serial UART3 64 115200 57600 0 115200` |
| 12 | як є | `set failsafe_delay = 10` |
| 13 | не переносити: параметр видалено | — |

Часті хибні відповіді:
- рядок 1 залишено як є — тоді базовий D стане 44 замість 33, і це головна пастка переходу
- рядок 6 перенесено числом 50 — посадка за failsafe тривала б 50 с замість 5
- рядок 3 віднесено до `INVALID NAME` — ім'я `iterm_windup` існує, тому CLI прийме його мовчки
- рядок 11 записано як `serial UART2 …` — номери портів рахуються з нуля, 2 — це UART3

## diagnostics
- **Симптом:** Конфігуратор не бачить контролер, порт не з'являється
  - Можлива причина: не встановлено драйвери (Windows), неякісний USB-кабель, конфлікт портів.
  - Що перевірити/зробити: замінити кабель на кабель із передаванням даних. Для Windows встановити драйвери через ImpulseRC Driver Fixer. Перезавантажити комп'ютер. Спробувати інший порт USB.

- **Симптом:** Контролер підключається, але 3D-модель не реагує на рух
  - Можлива причина: не відкалібровано акселерометр, пошкоджено датчик.
  - Що перевірити/зробити: виконати калібрування акселерометра на горизонтальній поверхні. Якщо не допомагає — у CLI перевірити status і переконатися, що ACCEL розпізнається. Перевірити цілісність дротів і паяння.

- **Симптом:** Дрон не армиться, у правому верхньому куті блимає помилка (наприклад, RXLOSS)
  - Можлива причина: приймач не отримує сигнал, не налаштовано порт, хибний протокол.
  - Що перевірити/зробити: перевірити, що вибрано правильний UART для Serial RX, вибрано правильний протокол (CRSF/SBUS). Переконатися, що пульт увімкнено і приймач зв'язаний (індикатор на приймачі світиться). У вкладці Receiver перевірити, що повзунки рухаються.

- **Симптом:** Мотори обертаються, але дрон не злітає або перевертається під час спроби
  - Можлива причина: неправильний напрямок обертання моторів, хибний порядок підключення, неправильна орієнтація FC.
  - Що перевірити/зробити: на вкладці Motors перевірити відповідність порядку моторів (Motor 1 — задній правий, Motor 2 — передній правий тощо). Перевірити напрямок обертання (за маркуванням на пропелерах). Переконатися, що кут повороту FC (Yaw degrees) встановлено правильно.

- **Симптом:** Стіки в конфігураторі рухаються, але значення не досягають 1000–2000
  - Можлива причина: кінцеві точки на пульті налаштовано неправильно.
  - Що перевірити/зробити: у налаштуваннях пульта відрегулювати Travel/Endpoints до 1000–2000 мкс. Як альтернатива — використати CLI-команду rxrange для корекції.

- **Симптом:** Дрон армиться, але мотори не обертаються (при вимкненому MOTOR_STOP)
  - Можлива причина: холостий хід моторів занизький для старту.
  - Що перевірити/зробити: змінної `min_throttle` у 2025.12 немає (у 4.5 вона була, але з DShot не використовувалася): на вкладці Motors підняти Motor Idle (`motor_idle`, до 2025.12 — `dshot_idle_value`; типово 5.5%).
- **Симптом:** після прошивання приймач/GPS не працюють, хоча проводка правильна
  - Можлива причина: функцію не ввімкнено в Cloud Build.
  - Що зробити: `status` → BUILD KEY, за ним на build.betaflight.com — список опцій збірки (`version` друкує лише версію, target, дату й git-ревізію); перепрошити з потрібними.
- **Симптом:** `LOAD` у прапорцях арму або CPU > 90%
  - Можлива причина: F4 на 8 кГц з усіма функціями.
  - Що зробити: `pid_process_denom = 2`, вимкнути LED/зайві телеметрії, `tasks` для пошуку важких.

## references
- Getting Started — Betaflight Documentation | https://betaflight.com/docs/wiki/getting-started | primary | A
- Betaflight 2025.12 Release Notes | https://betaflight.com/docs/wiki/release/Betaflight-2025-12-Release-Notes | primary | A
- Betaflight 4.5 Release Notes | https://www.betaflight.com/docs/wiki/release/Betaflight-4-5-Release-Notes | primary | A
- Betaflight cli/settings.c, тег 2025.12.5 (таблиця налаштувань) | https://github.com/betaflight/betaflight/blob/2025.12.5/src/main/cli/settings.c | primary | A
- Betaflight cli/settings.c, тег 4.5.3 | https://github.com/betaflight/betaflight/blob/4.5.3/src/main/cli/settings.c | primary | A
- Betaflight Configurator — Official Web App | https://app.betaflight.com | primary | A
- Betaflight CLI Documentation — Command Reference | https://betaflight.com/docs/wiki/guides/current/Cli | primary | A
- Betaflight Configurator — GitHub Releases | https://github.com/betaflight/betaflight-configurator/releases | primary | A
- Betaflight FAQ — How to Start | https://www.betaflight.com/docs/wiki/guides/current/FAQ | primary | A
- Betaflight Advanced Guide — iFlight | https://help.iflight-rc.eu/en-US/betaflight-advanced-guide-951396 | secondary | B
- GPS Rescue (4.4 and later) — Betaflight Documentation | https://betaflight.com/docs/wiki/guides/current/GPS-Rescue | primary | A
- Betaflight — Arming sequence and safety (arming flags) | https://www.betaflight.com/docs/wiki/guides/current/Arming-Sequence-And-Safety | secondary | B
- Joshua Bardwell — Betaflight Setup Tutorial | https://www.youtube.com/watch?v=xSzO6HP6yzs | secondary | B


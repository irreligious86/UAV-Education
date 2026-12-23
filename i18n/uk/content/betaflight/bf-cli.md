---
id: bf-cli
title: "CLI і ремапінг ресурсів у Betaflight"
level: L3
readingTime: 45 хв
firmware: Betaflight 2025.12 (звірено з 2025.12.5)
status: published
added: 2026-03-23
image:
  src: bf-cli.webp
  kind: render
  alt: "CLI: відкритий ноутбук, на екрані термінал — рядки команд, запрошення й курсор; кабель USB-C до польотного контролера з падами для пайки та штирьовим роз’ємом; поруч картка з розпіновкою"
  caption: "CLI: термінал, плата через USB і розпіновка під рукою"
  license: CC BY-NC-SA 4.0
  license_url: https://creativecommons.org/licenses/by-nc-sa/4.0
  source_url: https://github.com/irreligious86/UAV-Education/blob/main/tools/img/render3d/scenes/bf-cli.js
tags:
  - CLI
  - resource
  - remapping
  - backup
  - Betaflight
references:
  - title: "Betaflight CLI Documentation"
    url: "https://betaflight.com/docs/wiki/guides/current/Cli"
    tier: primary
    stack: betaflight
  - title: "Betaflight Resource Remapping Guide"
    url: "https://www.betaflight.com/docs/wiki/guides/current/Resource-remapping"
    tier: primary
    stack: betaflight
  - title: "Betaflight 4.5 CLI Command Reference"
    url: "https://betaflight.com/docs/wiki/guides/archive/Betaflight-4.5-CLI-commands"
    tier: primary
    stack: betaflight
  - title: "How to Check Betaflight Build Options"
    url: "https://oscarliang.com/check-betaflight-build-options/"
    tier: secondary
    stack: betaflight
related:
  - bf-custom
  - bf-ports
next:
  - bf-custom
source: i18n/en/content/betaflight/bf-cli.md
source_hash: 46ed0257b6b2
---

## summary

Командний рядок (CLI) Betaflight — це текстовий інтерфейс, що відкриває доступ до конфігурації польотного контролера на рівні, недоступному в графічному інтерфейсі. Із CLI можна змінювати будь-які параметри, зокрема не винесені у вкладки конфігуратора, перевіряти апаратний стан, керувати ресурсами (виводами мікроконтролера) і створювати резервні копії.

Ключове практичне завдання статті — дати навичку впевненої роботи з `resource` і ремапінгом виводів без перепрошивання, а також навчити діагностувати склад прошивки й відновлювати конфігурацію після збоїв.

## theory

### Архітектура CLI

CLI працює поверх послідовного порту (UART), використовуючи той самий канал, що й конфігуратор (`MSP`, `MultiWii Serial Protocol`). Для входу в CLI через термінал (наприклад, PuTTY/screen) потрібно надіслати символ `#` — він перемикає контролер у командний режим.

### Ключові команди та їх призначення

- Керування сесією: `save`, `exit`, `batch start`, `batch end`
- Перегляд конфігурації: `get`, `diff`, `dump`, `status`, `version`
- Зміна параметрів: `set`, `feature`, `profile`, `rateprofile`
- Ремапінг ресурсів: `resource`, `timer`
- Діагностика й налагодження: `tasks`, `flash_info`, `dma`

### Diff vs Dump: що і коли використовувати

`diff all` виводить лише змінені параметри. Це основний формат для резервних копій і безпечного перенесення в межах однієї версії прошивки.

`dump all` виводить повний знімок конфігурації, включно з типовими значеннями. Підходить для глибокої діагностики, але небезпечний для перенесення між різними версіями.

Рекомендовано зберігати окремо:
- `diff all`
- `resource show`
- `status` (версія/збірка)

### Області `diff`/`dump` і прапорці
Синтаксис (однаковий у 4.5 і 2025.12): `diff [master|profile|rates|hardware|all] {defaults|bare}`, у `dump` ті самі слова (`printConfig()` у `cli/cli.c`). Що потрапляє у вивід:

| Команда | Що виводить | Обгортка |
|---|---|---|
| `diff` = `diff master` | загальні налаштування (resource, timer, dma, feature, serial, mixer, beeper, map, led, aux, adjrange, rxrange, vtxtable, vtx, rxfail, усі `set` рівня master) **плюс лише поточний** PID-профіль і **лише поточний** рейт-профіль | `batch start` … `batch end`, без `defaults nosave` і без `save` |
| `diff profile` | лише поточний PID-профіль | без обгортки |
| `diff rates` | лише поточний рейт-профіль | без обгортки |
| `diff hardware` | resource, timer, dma, feature, serial і «залізні» `set` (`blackbox_device`, шини датчиків…), без профілів | `batch` |
| `diff all` | усе з `master`, `mcu_id` і `signature`, **усі 4 PID-профілі й усі 4 рейт-профілі**, наприкінці — повернення до активних профілів (`profile N`, `rateprofile N`) | `batch start`, `defaults nosave`, …, `save` (без `batch end`: він друкується лише в `diff`/`dump` без `all`) |
| прапорець `defaults` | до кожного зміненого рядка додає закоментований рядок із типовим значенням | — |
| прапорець `bare` | прибирає `batch`/`defaults nosave`/`save`, `mcu_id`, `signature` і відновлення вибору профілів | — |

Пастка: `diff` без `all` губить три профілі з чотирьох. Бекап «із профілем 2 під Li-Ion» через `diff` при активному профілі 1 вставиться без профілю 2. Для бекапу — лише `diff all`; для порівняння версій — `diff all defaults` (видно, яке типове значення було у зміненого параметра). Прапорці `defaults` і `bare` разом не працюють: обробляється лише перший.

{{diagram:bf-diff-scopes|Простий diff пише лише активні PID- і рейт-профіль; усі 4 + 4 профілі, mcu_id та обгортку із save містить лише diff all.}}

### Усі команди CLI
Команди з пріоритетом A/B (`cmdTable[]` у `cli/cli.c`, усього 59 — набір однаковий у 4.5 і 2025.12; змінився лише порядок аргументів `flash_read`: у 2025.12 `<address> <length>`, у 4.5 `<length> <address>`; команди за `#ifdef` є не в кожній збірці):

| Команда | Що робить |
|---|---|
| `adjrange` | слоти підлаштувань у польоті (bf-adjustments) |
| `aux` | режими на AUX-каналах (bf-modes-osd) |
| `batch start` / `batch end` | застосувати вставлений блок одним пакетом |
| `beacon` | умови DShot-маячка (мотори пищать): `beacon list`, `beacon RX_LOST`, `beacon -RX_LOST` (bf-led-buzzer) |
| `beeper` | умови пищалки: `beeper list`, `beeper -BAT_LOW` (bf-led-buzzer) |
| `bind_rx` | перевести приймач SPI, SRXL2 або CRSF (ELRS) у режим прив'язки; без підтримки — `Not supported.` |
| `bl` | перезавантаження в завантажувач (`bl rom`; на платах із зовнішньою flash — `bl flash`) |
| `color`, `led`, `mode_color` | палітра, розкладка й кольори режимів LED-стрічки (bf-led-buzzer) |
| `defaults` | скидання до типових значень і перезавантаження; `defaults nosave` — без запису |
| `diff`, `dump` | конфіг: зміни / повністю (таблиця вище) |
| `dma` | DMA-потоки: `dma show`, `dma <пристрій> <індекс> list` |
| `dshot_telemetry_info` | eRPM і помилки DShot-телеметрії за моторами |
| `dshotprog` | сирі DShot-команди ESC: `dshotprog <індекс\|255> <команда>…` |
| `exit` | вихід із CLI з перезавантаженням; `exit noreboot` (з 4.5.4) |
| `feature` | список і перемикання функцій: `feature`, `feature list`, `feature GPS`, `feature -GPS` |
| `flash_erase`, `flash_info` | стерти / показати вбудовану flash для Blackbox (bf-blackbox) |
| `get`, `set` | прочитати (пошук за підрядком: `get gps_rescue`) / змінити параметр |
| `gpspassthrough` | міст USB ↔ UART GPS для u-center; вихід — перепідключення USB/живлення (bf-gps-setup) |
| `help` | список команд, `help <рядок>` — пошук |
| `map` | порядок каналів (`map AETR1234`) |
| `mixer`, `mmix` | тип рами (`mixer list`, `mixer QUADX`) / власний мікс моторів |
| `motor` | значення мотора на дизармі, як повзунок вкладки Motors: `motor 0 1100` (індекс із 0, 255 — усі, 1000–2000), **без пропів** |
| `msc` | перезавантаження в режим USB-накопичувача (вивантаження логів із flash/SD) |
| `profile`, `rateprofile` | вибрати PID-профіль 0–3 / рейт-профіль 0–3 (bf-rates-rc) |
| `rc_smoothing_info` | поточні частоти RC smoothing: знайдена частота RX, зрізи setpoint/FF/газу (bf-rates-rc) |
| `resource` | піни: `resource`, `resource show all`, `resource MOTOR 1 B00`, `… none` |
| `rxfail`, `rxrange` | значення каналів у Stage 1 failsafe (bf-failsafe) / масштаб каналів |
| `save` | зберегти й перезавантажити; `save noreboot` (з 4.5.4) |
| `sd_info` | стан SD-карти (`Not configured` / `None inserted` / `Startup failed` / параметри карти) |
| `serial` | функції та швидкості портів (bf-ports) |
| `serialpassthrough` | міст USB ↔ будь-який UART: прошивання приймача ELRS, налаштування GPS/VTX (нижче) |
| `servo`, `smix` | кінці ходу й мікшер серв (bf-servos-pwm) |
| `simplified_tuning` | `apply` / `disable` — перерахувати PID і фільтри за слайдерами |
| `status`, `tasks`, `version` | стан і BUILD KEY / навантаження за задачами / версія |
| `timer` | таймери пінів: `timer show`, `timer <pin> list` |
| `vtx`, `vtx_info`, `vtxtable` | VTX на тумблері / що повідомив VTX / таблиця частот і потужностей (link-vtx, bf-adjustments) |

Список функцій для `feature` — масив `featureNames[]` у `cli/cli.c`; `feature list` друкує список імен. Вивід знято на 4.5; у 2025.12 `feature` і `feature list` друкують три рядки — `Enabled:`, `Available:` і `Unavailable:` (функції, яких немає у збірці), імені `RX_MSP` у списку немає, додано `OPTICALFLOW`:

```text
Available: RX_PPM INFLIGHT_ACC_CAL RX_SERIAL MOTOR_STOP SERVO_TILT SOFTSERIAL GPS RANGEFINDER TELEMETRY 3D RX_PARALLEL_PWM RX_MSP RSSI_ADC LED_STRIP DISPLAY OSD CHANNEL_FORWARDING TRANSPONDER AIRMODE RX_SPI ESC_SENSOR ANTI_GRAVITY
```

У 2025.12 відсутні у збірці функції (LED_STRIP, SERVO_TILT, GPS залежать від опцій Cloud Build) потрапляють у рядок `Unavailable:`, а спроба ввімкнути таку функцію відповідає `Unavailable <ім'я>`. У 4.5 список `Available:` друкувався з таблиці імен цілком, і наявність імені не означала, що функція є у збірці (перевірка за BUILD KEY нижче).

### Ремапінг ресурсів: концепція та обмеження

Команда `resource` керує прив'язкою «функція -> фізичний пін»:

```text
resource <ФУНКЦІЯ> <ІНДЕКС> <ПІН> 
resource MOTOR 1 B00 
resource MOTOR 5 NONE
```

- ADC-ресурси (`ADC_BATT`, `ADC_CURR`, `ADC_RSSI`) призначаються лише на ADC-піни.
- UART обмежений апаратними блоками контролера — не будь-який пін можна використати як серіал.
- Для DShot критичні таймери й DMA: через хибний пін/канал мотори не працюють.

### Специфіка Betaflight 2025.12 (що змінилося після 4.5)

Між версіями змінюються назви й логіка частини параметрів:

- D-term naming: у 2025.12 `d_roll` — базовий D, `d_max_roll` — піковий (у 4.5 навпаки: `d_roll` — піковий, `d_min_roll` — базовий; `d_min_*` видалено).
- GPS rescue: газ і контур висоти переїхали у спільні `ap_*` (`ap_hover_throttle` — до 2025.12 `gps_rescue_throttle_hover`).
- Failsafe landing: `failsafe_landing_time` у секундах (до 2025.12 — `failsafe_off_delay` у десятих частках секунди).
- `serial`: `diff` пише імена портів (`serial UART3 64 …`); номери з 4.5 (`serial 2 64 …`) приймаються.

Через це старі бекапи не можна бездумно вставляти в нову прошивку. Повна таблиця — у модулі «Вступ до Betaflight», розділ «Перехід 4.5.3 → 2025.12: що перейменовано і змінилося».

### Перевірка складу прошивки через BUILD KEY

У `status` (4.5 і 2025.12) відображається `BUILD KEY`. Підставивши його в URL нижче, можна отримати JSON зі списком увімкнених опцій (`Options`):

```text
https://build.betaflight.com/api/builds/<BUILD_KEY>/json
```

Це допомагає діагностувати відсутність функцій (наприклад, GPS/LED/VTX) без перепрошивання.

### Рецепти, які потрібні найчастіше (команди з `cli/cli.c`)
| Завдання | Команда |
|---|---|
| Дізнатися версію, target / BUILD KEY | `version` / `status` |
| Навантаження CPU, прапорці арму, частота гіроскопа | `status`, `tasks` |
| Перепризначити мотор на інший пад | `resource MOTOR 3 B01` → `save` (`resource show all` — зайнятість) |
| Змінити порядок моторів без перепаювання | `resource` своп пар або кнопки «Reorder motors» / «Motor direction» на вкладці Motors |
| Реверс напрямку одного мотора (DShot-команди) | `dshotprog 0 8` (7 — `SPIN_DIRECTION_1`, 8 — `SPIN_DIRECTION_2`: постійний напрямок в ESC), потім `dshotprog 0 12` (save settings); команди 20/21 — тимчасовий розворот для turtle, їх шле сама прошивка; мотори без пропів, індекс із 0 (255 — усі мотори) |
| Перевірити DShot-телеметрію | `dshot_telemetry_info` |
| Таймери/DMA (конфлікти моторів, LED, serial) | `timer`, `dma show` |
| Скидання до типових значень без збереження / зі збереженням | `defaults nosave`, `defaults` |
| Увійти в завантажувач DFU | `bl` (або `bl rom`) |
| Flash як USB-диск (вивантаження логів) | `msc` |
| Прошити ESC/налаштувати | `serialpassthrough`/`escprog` через конфігуратор ESC |
| Покрутити один мотор із CLI (без пропів!) | `motor 0 1100` … `motor 0 1000`; `motor 255 1000` — усі мотори |
| Прив'язати ELRS/CRSF-приймач без кнопки | `bind_rx` (якщо збірка з `USE_RX_BIND`; інакше — binding phrase або 3 перезапуски живлення приймача) |
| Налаштувати GPS в u-center через FC | `gpspassthrough` → закрити Configurator → u-center на той самий COM-порт; вихід — перепідключити USB |
| Прошити приймач ELRS через FC | `serialpassthrough <id UART> <baud>`: id як у `serial` (UART1 = 0; у 2025.12 можна й іменем — `UART1`); зазвичай це робить сам ELRS Configurator методом прошивання через Betaflight passthrough — Configurator Betaflight при цьому закрито |
| Стерти flash Blackbox / перевірити SD | `flash_erase` (чекати кінця крапок) / `sd_info` |
| Яку частоту RX побачив RC smoothing | `rc_smoothing_info` (на підключеному приймачі, що працює) |
| Пакетне завантаження diff без проміжних перезавантажень | `batch start` … `batch end` → `save` |
| Діапазони каналів, карта стіків | `rxrange`, `map AETR1234` |
| Профілі | `profile 1`, `rateprofile 2` (команди `battery_profile` у Betaflight немає) |
| Тест пищалки/звуку, сенсори | `beeper`, `play_sound`, `gyroregisters` (знайдені датчики — у виводі `status`) |
| Підпис та ідентифікація плати | `board_name`, `manufacturer_id`, `mcu_id`, `signature` |

### Розібраний приклад: згорів пад мотора 2
Плата F405, пад M2 відвалився. `resource show all` — вільні таймерні пади: `LED_STRIP 1 A08`. Перевірка `timer A08 list` — є таймер із DMA; `resource LED_STRIP 1 NONE`, `resource MOTOR 2 A08`, `timer A08 AF1` (якщо потрібен), `dma pin A08 0`, `save`; Motors tab — мотор 2 крутиться на правильній позиції без пропів; `diff all` у репозиторій із коментарем. Якщо таймер пада конфліктує з DShot інших моторів (одна DMA-група) — `dma show` покаже, і bitbang DShot (`dshot_bitbang = ON`) обходить частину конфліктів.

{{diagram:bf-resource-remap|Перенесення мотора на інший пад: перевірити таймер і DMA, звільнити старий ресурс, призначити новий, зберегти й перевірити на вкладці Motors.}}

### Місце в системі

- **Отримує:** той самий послідовний канал, що й конфігуратор (`bf-intro`); склад збірки — функції, яких немає в прошивці, CLI не ввімкне (`bf-custom`); карту таймерів і DMA конкретної плати.
- **Віддає:** `diff all` як бекап і матеріал для скриптів (`bf-cli-automation`); призначення пінів через `resource` моторам, сервам і стрічці (`bf-servos-pwm`, `bf-led-buzzer`); `status` із прапорцями арму (`bf-arming-safety`).
- **Якщо помилитися тут:** бекап знято командою `diff` без `all` → три PID-профілі й три рейт-профілі з чотирьох втрачено, і профіль, під який ішов тюнінг, після відновлення не повернеться (`bf-pid`, `bf-rates-rc`). Мотор перенесено на пад, чий таймер або DMA конфліктує з DShot решти → мотори не працюють або висить прапорець `DSHOT_BBANG` (`bf-arming-safety`).

## practice
> **Паспорт лабораторної**
> - **Мета:** зробити повний бекап через CLI, перепризначити мотори командами `resource` під поворот FC і на папері скласти блоки для інших поворотів, знайти помилки в чужій послідовності
> - **Обладнання та ПЗ:** FC по USB, Betaflight App (для 4.5 — Configurator 10.10) або термінал на `115200`; для вправи — лише папір
> - **Вихідні дані:** призначення `A06` — MOTOR 1, `A07` — MOTOR 2, `A11` — MOTOR 3, `A12` — MOTOR 4; таблиця з п'яти рядків із помилками; таблиця областей `diff`/`dump`
> - **Кроки:** 1–4 — доступ до CLI, бекап, `get`/`set`, ремапінг (4.1–4.4) — на платі по USB, перевірка моторів — стіл без пропів; вправа без заліза в кроці 4 — папір (повороти на 90° проти годинникової і 180°, помилки, профілі); 5–6 — BUILD KEY і відновлення з бекапу — на платі по USB
> - **Очікуваний результат:** файл бекапу (`diff all`, `resource show`, `timer show`); два блоки `resource` на папері; чотири знайдені помилки з наслідками; кількість профілів для чотирьох видів `diff`
> - **Критерії зарахування:** 90° проти годинникової — `MOTOR 1 A11`, 180° — `MOTOR 1 A12`; у кожному блоці 9 рядків, кожен пад рівно один раз; рівно чотири помилки; `diff all` — 4 і 4 профілі; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** призначення без попереднього `resource MOTOR N none` — помилки `also used by MOTOR`; поворот за годинниковою замість проти; дзеркало «перед ↔ зад» замість повороту; бекап `diff` без `all` — губляться профілі
> - **Безпека:** вправа — робота без заліза, ризиків немає; після ремапінгу порядок і напрямок моторів перевіряти у вкладці Motors при знятих пропах до будь-якого польоту — хибна перестановка перевертає апарат на зльоті


### Крок 1. Доступ до CLI

1. Підключи польотний контролер по USB і відкрий Betaflight App (для 4.5 — Configurator 10.10).
2. Перейди на вкладку CLI.
3. Натисни `Connect`, якщо з'єднання не піднялося автоматично.

Альтернатива через термінал:
- підключися до порту (`/dev/ttyACM0` у Linux або `COMx` у Windows);
- встанови швидкість `115200`;
- надішли символ `#`.

### Крок 2. Створення повної резервної копії

Перед будь-якими змінами збережи стан:

```text
status
version
diff all
resource show
timer show
```

Збережи вивід у файл — це дасть:
- версію і збірку;
- список змінених параметрів;
- призначення ресурсів;
- конфігурацію таймерів.

### Крок 3. Перегляд і зміна параметрів

Перегляд:

```text
get gyro_
get acc
set dyn_notch_min_hz = 150
```

Зміна:

```text
set dyn_notch_min_hz = 150
set dyn_notch_q = 250
save
```

Для пакетного редагування (менше перезавантажень):

```text
batch start
set gyro_lpf1_static_hz = 0
set gyro_lpf2_static_hz = 300
set dterm_lpf2_static_hz = 150
batch end
save
```

### Крок 4. Ремапінг моторів: повний приклад

Сценарій: поворот FC на 90° за годинниковою стрілкою без зміни орієнтації в прошивці.

Крок 4.1. Перевірити поточні призначення:

```text
resource show
```

Приклад виводу:

```text
A06: MOTOR 1
A07: MOTOR 2
A11: MOTOR 3
A12: MOTOR 4
```

Крок 4.2. Поточна схема:

```text
         FRONT
4 (A12)        2 (A07)

3 (A11)        1 (A06)
         BACK
```

Крок 4.3. Після повороту FC цільова схема:

```text
         FRONT
3 (A11)        4 (A12)

1 (A06)        2 (A07)
         BACK
```

Крок 4.4. Призначити нові відповідності:

```text
resource MOTOR 1 none
resource MOTOR 2 none
resource MOTOR 3 none
resource MOTOR 4 none
resource MOTOR 1 A07
resource MOTOR 2 A12
resource MOTOR 3 A06
resource MOTOR 4 A11
save
```

Після `save` контролер перезавантажиться з новою схемою. Потім, пропи знято й АКБ підключено, перевір порядок і напрямок моторів у вкладці Motors до будь-якого польоту: хибна перестановка перевертає апарат на зльоті.

**Вправа без заліза: той самий апарат, інші повороти.** Початкові призначення ті самі: `A06` — MOTOR 1, `A07` — MOTOR 2, `A11` — MOTOR 3, `A12` — MOTOR 4. Номер мотора прив'язано до місця на рамі (схема кроку 4.2):
- 1 — задній правий
- 2 — передній правий
- 3 — задній лівий
- 4 — передній лівий
На папері склади блок `resource` для двох інших установок плати: (а) FC повернуто на 90° **проти** годинникової стрілки; (б) FC повернуто на 180°. Прийом той самий, що в кроках 4.2–4.4: намалювати, на яке місце рами переїхав кожен пад, і призначити паду номер мотора цього місця.

Потім знайди чотири помилки в послідовності з таблиці. Її автор розв'язував ту саму задачу, що й кроки 4.1–4.4 (поворот на 90° за годинниковою стрілкою), і закінчив бекапом (навчальний приклад, зібраний вручну):

| № | Що введено в CLI |
|---|---|
| 1 | `resource MOTOR 1 A07` |
| 2 | `resource MOTOR 2 A12` |
| 3 | `resource MOTOR 3 A06` |
| 4 | `resource MOTOR 4 A12` |
| 5 | `diff` — вивід збережено у файл як бекап |

І останнє: за таблицею «Області `diff`/`dump` і прапорці» запиши, скільки PID-профілів і скільки рейт-профілів потрапить у файл після `diff`, `diff all`, `diff profile` і `diff hardware`.

### Крок 5. Перевірка build-опцій через BUILD KEY

```text
status
```

Далі відкрий:

```text
https://build.betaflight.com/api/builds/<BUILD_KEY>/json
```

Приклад секції опцій:

```json
"Options": [
  "CLOUD_BUILD",
  "USE_DSHOT",
  "USE_GPS",
  "USE_OSD",
  "USE_SERIALRX",
  "USE_SERIALRX_CRSF",
  "USE_TELEMETRY",
  "USE_VTX"
]
```

### Крок 6. Відновлення конфігурації з бекапу

1. Виконай скидання:

```text
defaults
```

2. Після перезавантаження знову ввійди в CLI.
3. Встав команди з бекапу частинами (не одним величезним блоком).
4. Перевір критичні параметри для своєї версії прошивки.
5. Виконай `save`.

Самоперевірка: лабораторну виконано, коли:
- блок для повороту на 90° проти годинникової стрілки дає `MOTOR 1 A11`, `MOTOR 2 A06`, `MOTOR 3 A12`, `MOTOR 4 A07`;
- блок для 180° дає `MOTOR 1 A12`, `MOTOR 2 A11`, `MOTOR 3 A07`, `MOTOR 4 A06`;
- у кожному блоці 9 рядків, як у кроці 4.4: чотири `resource MOTOR N none`, чотири призначення, `save`; кожен із чотирьох падів трапляється в призначеннях рівно один раз;
- у послідовності з таблиці знайдено рівно чотири помилки, і для кожної записано наслідок (еталон нижче);
- за профілями вийшло: `diff` — 1 PID і 1 рейт; `diff all` — 4 і 4; `diff profile` — 1 і 0; `diff hardware` — 0 і 0.

**Еталон для самоперевірки.** Перевірка поворотів без підказки: після 180° кожен мотор отримує пад діагонального сусіда (1 ↔ 4, 2 ↔ 3), а поворот на 90° проти годинникової, застосований до власного результату ще раз, мусить дати блок для 180°. Чотири помилки таблиці: немає рядків `resource MOTOR N none` перед призначеннями — під час введення з'являться повідомлення `also used by MOTOR`; у рядку 4 пад `A12` призначено вдруге, а `A11` не призначено нікому (має бути `resource MOTOR 4 A11`); немає `save` — після перезавантаження схема залишиться старою; бекап знято `diff` без `all` — у файлі один PID-профіль і один рейт-профіль із чотирьох. Часті хибні відповіді: у завданні (а) вийшов блок кроку 4 (`A07`, `A12`, `A06`, `A11`) — плату повернуто за годинниковою стрілкою, а не проти; у завданні (б) вийшло `A07`, `A06`, `A12`, `A11` — це дзеркало «перед ↔ зад», а не поворот: лівий і правий борт залишилися на місці; у відповіді про `diff hardware` записано профілі — ця область містить лише resource, timer, dma, feature, serial і «залізні» `set`.

## diagnostics

- Симптом: CLI не відповідає, команди не виконуються.
  - Можлива причина: хибний вхід у CLI (не надіслано `#`), конфлікт порту, некоректна швидкість.
  - Що зробити: переконатися, що активна вкладка CLI, закрити інші застосунки з доступом до COM-порту, звірити швидкість MSP на порту (`serial`/вкладка Ports) і швидкість термінала (для USB VCP вона не важлива).

- Симптом: після вставлення бекапу дрон працює некоректно.
  - Можлива причина: версійна невідповідність прошивки.
  - Що зробити: звірити `version` із бекапу й поточну версію, відновлювати через `diff all`, а не через `dump all`, вручну перевірити критичні параметри.

- Симптом: під час ремапінгу з'являються помилки `also used by MOTOR`.
  - Можлива причина: тимчасове перекриття ресурсів при послідовному призначенні.
  - Що зробити: спочатку очистити призначення (`resource MOTOR N none`), потім призначити нові, зберегти через `save`.

- Симптом: після ремапінгу мотори не працюють або працюють неправильно.
  - Можлива причина: хибний пін, конфлікт таймера/DMA, відсутня підтримка DShot на вибраному піні.
  - Що зробити: виконати `resource show` і `timer show`, звірити розпіновку плати й підтримувані функції пінів.

- Симптом: команда `save` зависає або контролер не перезавантажується.
  - Можлива причина: нестабільне USB-підключення, живлення, пошкоджена конфігурація.
  - Що зробити: перепідключити живлення й USB, перевірити кабель, у разі повторення виконати `defaults` і відновлення за кроками.

- Симптом: не вдається отримати BUILD KEY або URL повертає помилку.
  - Можлива причина: стара версія Betaflight (< 4.4, до Cloud Build), ключ скопійовано не повністю, хибний URL.
  - Що зробити: переконатися, що версія не нижча за 4.4, повторно скопіювати ключ, за потреби перевірити альтернативний endpoint `.../<BUILD_KEY>/log`.

## references

- Betaflight CLI Documentation | https://betaflight.com/docs/wiki/guides/current/Cli | primary | A
- Betaflight Resource Remapping Guide | https://www.betaflight.com/docs/wiki/guides/current/Resource-remapping | primary | A
- Betaflight 4.5 CLI Command Reference | https://betaflight.com/docs/wiki/guides/archive/Betaflight-4.5-CLI-commands | primary | A
- How to Check Betaflight Build Options | https://oscarliang.com/check-betaflight-build-options/ | secondary | B

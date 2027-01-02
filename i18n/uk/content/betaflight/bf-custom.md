---
id: bf-custom
title: "Власні збірки прошивок"
level: L4
readingTime: 40 хв
firmware: Betaflight 4.5 (звірено з 4.5.3, Configurator 10.10) і 2025.12 (2025.12.5) / ArduPlane 4.7 (звірено з 4.7.3)
status: published
added: 2026-11-07
tags:
  - cloud build
  - збірка
  - targets
related:
  - bf-cli
  - ap-quadplane
  - bf-hd-osd-video
  - bf-led-buzzer
next: []
source: i18n/en/content/betaflight/bf-custom.md
source_hash: 60d3ddedb769
---

## summary
Флеш-пам'ять польотного контролера не гумова: увімкнути все одразу не можна, а отже, прошивка під твій апарат — це вибір. Модуль розбирає Cloud Build у Betaflight за вихідним кодом 4.5.3 і Configurator 10.10: що йде на сервер збирання, які групи опцій є, що роблять Core Only і Custom Defines, де на платі видно ключ збірки і як перевірити, що всередині прошивки. Окремо — чому відсутня опція зникає мовчки і як перенести `diff all` у збірку з іншим набором опцій, не втративши половини налаштувань. Для ArduPilot — збирання з вихідного коду з вимкненням підсистем (кейс HeeWing F405). Лабораторна без заліза — Python-порт логіки CLI 4.5.3, який передбачає, які рядки `diff all` не приймуться і чи збережеться конфіг.

## theory
### Навіщо взагалі збирати
- На F411/F722 стандартна прошивка з усіма опціями не влазить або влазить без потрібної функції.
- Потрібна опція, якої немає в стандартному наборі (далекомір, транспондер, екзотичний протокол).
- Треба прибрати те, чого на борту немає й не буде (GPS, компас, OSD-чип), звільнивши місце й пам'ять.

Скільки місця насправді (скрипти компонувальника 4.5.3): у F411 і F722 512 КБ флешу, у F405 1 МБ, у H743 — 2 МБ. Після сектора конфігу (16 КБ) і першого 16-КБ сектора (таблиця векторів, на F411 ще ініціалізовані дані) основний код (`.text`) має влізти в регіон `FLASH1` (на F722 він називається `AXIM_FLASH1`): 480 КБ на F411/F722 і 992 КБ на F405. Сума регіонів коду більша (496 і 1008 КБ), але впирається збирання зазвичай саме у `FLASH1`; далі в курсі рахуємо за ним. «Класична» збірка без хмари (так збирає CI проєкту і локальний `make` без опцій) вмикає майже всі функції лише на платах із флешем від 1024 КБ. На 512-кілобайтних платах цей блок `common_pre.h` пропускається цілком: немає GPS, LED-стрічки, транспондера, далекоміра, MAVLink-телеметрії. Тому GPS на F411 — лише через власну збірку.

### Betaflight: Cloud Build
Починаючи з 4.4 прошивку збирає сервер build.betaflight.com під твій список опцій. Прошивка Betaflight складається з двох частин:

- **target** — сімейство процесора (`STM32F405`, `STM32F411`, `STM32H743`…), спільний код;
- **конфіг плати** (`config.h` з репозиторію betaflight/config): піни, гіроскоп, флеш, OSD-чип. Драйвери конкретної плати приходять із нього самі, їх вибирати не треба.

Що відбувається після натискання кнопки збирання (за `firmware_flasher.js` Configurator 10.10):

1. Configurator надсилає на `/api/builds` запит із трьох полів: `target` (плата), `release` (версія) і `options` — список рядків (в Expert Mode для Development ще `commit`). Перший рядок — `CLOUD_BUILD`, далі значення вибраних пунктів усіх списків, наприклад `USE_SERIALRX_CRSF`, `USE_DSHOT`, `USE_OSD_SD`, `USE_GPS`.
2. Сервер збирає прошивку з цими прапорцями. У вихідному коді `CLOUD_BUILD` вимикає класичний набір (`common_pre.h:52–272`): у прошивку потрапляє те, що прийшло у списку, і те, що опції тягнуть за собою. Крім того, сервер явно додає базові прапорці, яких немає у списку Configurator (наприклад, без `USE_SERIALRX` і `USE_TELEMETRY` `common_post.h` вирізав би CRSF цілком); які саме — у відкритому коді не видно, це висновок курсу з того, що хмарні збірки з CRSF працюють. Точний набір показують `/api/builds/<ключ>/json` і лог збирання. Наприклад, `USE_GPS` додає GPS Rescue і драйвери NMEA/UBLOX, а `USE_OSD_SD` або `USE_OSD_HD` — OSD, CMS і меню.
3. У прошивку вшивається ключ збірки `BUILD_KEY` (`build/version.c:33–43`). Це 32 символи, за якими сервер знаходить запит і лог збирання. Однаковий запит сервер віддає з кешу: статус `success (cached)`.
4. Прошивання. Якщо Expert Mode вимкнено, Configurator завжди стирає флеш цілком (Full chip erase, `firmware_flasher.js:581–585`): конфіг зникає, `diff all` потрібен до прошивання, а не після.

Якщо плату підключено до Firmware Flasher, Configurator читає її ключ і підставляє у списки опції поточної збірки (`loadOptionsByBuildKey`). Це найпростіший спосіб «повторити, але додати одну опцію».

{{diagram:bf-cloud-build-pipeline|Шлях Cloud Build: опції, якої не було в запиті, немає в коді — зникають налаштування, команда CLI і вкладка, без жодного повідомлення про помилку.}}

Типи випусків у списку версій: `Release`, `Release And Release Candidate`, `Development`. Для `Development` в Expert Mode можна вибрати конкретний коміт.

### Групи опцій (Configurator 10.10 ↔ Betaflight 4.5)
Список приходить із сервера (`/api/options/<версія>`). Прошивка 4.5 зберігає його копію в `msp/msp_build_info.h`: за нею плата повідомляє Configurator, що в неї зібрано (MSP_BUILD_INFO, API 1.46).

| Група в інтерфейсі | Опції 4.5 (`USE_` + ім'я) | Нотатки |
|---|---|---|
| Radio Protocol | SERIALRX_CRSF, SERIALRX_FPORT, SERIALRX_GHST, SERIALRX_IBUS, SERIALRX_JETIEXBUS, RX_PPM, SERIALRX_SBUS, SERIALRX_SPEKTRUM, SERIALRX_SRXL2, SERIALRX_SUMD, SERIALRX_SUMH, SERIALRX_XBUS | для CRSF, FPort і GHST поле телеметрії блокується з позначкою `Automatically Included` |
| Telemetry Protocol | TELEMETRY_FRSKY_HUB, TELEMETRY_HOTT, TELEMETRY_IBUS_EXTENDED, TELEMETRY_LTM, TELEMETRY_MAVLINK, TELEMETRY_SMARTPORT, TELEMETRY_SRXL | телеметрія ELRS/CRSF окремо не вибирається |
| Other Options | ACRO_TRAINER, AKK_SMARTAUDIO, BATTERY_CONTINUE, CAMERA_CONTROL, DASHBOARD, EMFAT_TOOLS, ESCSERIAL_SIMONK, FRSKYOSD, GPS, LED_STRIP, LED_STRIP_64, MAG, OSD_SD, OSD_HD, PINIO, RACE_PRO, SERVOS, VTX | тут-таки OSD: `OSD_SD` — аналоговий (MAX7456), `OSD_HD` — цифровий через MSP DisplayPort |
| Motor Protocol | BRUSHED, DSHOT, MULTISHOT, ONESHOT, PROSHOT, PWM_OUTPUT | за `CLOUD_BUILD` DShot сам не вмикається (`common_pre.h:52–53`): без `DSHOT` у списку DShot у прошивці немає |

*2025.12:* до списку додано `SERIALRX_MAVLINK`, `ALTITUDE_HOLD`, `POSITION_HOLD`, `WING`, `CHIRP`, `SOFTSERIAL`, MSP API 1.47. Configurator 10.10 працює лише з API до 1.46, тому прошивки 2025.12 збирають і прошивають у Betaflight App (`bf-intro`).

Пастки залежностей із `common_pre.h` 4.5.3:

- лише `OSD_HD` без `OSD_SD` → драйвер MAX7456 вирізається (`#undef USE_MAX7456`, рядок 414), навіть якщо чип розпаяно на платі: аналоговий OSD зникне;
- `LED_STRIP` дає 32 світлодіоди, `LED_STRIP_64` — 64 (`LED_STRIP_MAX_LENGTH`); на F411 `LED_STRIP_64` не підтримується: `#error` у `target/STM32F411/target.h:87–88`, збирання впаде;
- `VTX` тягне SmartAudio, Tramp, MSP VTX і таблиці VTX;
- без `MAG` немає компаса, без `GPS` немає GPS Rescue, і вкладку GPS приховано.

{{lesson:bf-hd-osd-video|Які типові значення `vcd_video_system` і `osd_displayport_device` дає опція OSD (HD), маска порту MSP + VTX_MSP і налаштування DJI, Walksnail і HDZero.}}

### Core Only і Custom Defines
**Core Only** (чекбокс `coreBuildModeCheckbox`) шле замість списку один рядок `CORE_BUILD`. За описом у Configurator це драйвери заліза й обмежений набір функцій: збірка потрібна, щоб перевірити, чи бачить плата гіроскоп, флеш і OSD-чип, а не для польоту. У вихідному коді 4.5.3 `CORE_BUILD` напряму вимикає небагато (наприклад, Launch Control, `common_pre.h:380–389`); повного набору того, що сервер додає до такого запиту, у відкритому коді не видно.

**Custom Defines** — поле в Expert Mode. Імена вводяться через пробіл **без** префікса `USE_`, сервер додасть його сам (підказка `firmwareFlasherCustomDefinesDescription`). Кожне слово йде в той самий список `options`. Приклади прапорців, які є у вихідному коді 4.5.3, але яких немає у списках:

| Увести | Прапорець | Що дає |
|---|---|---|
| `RANGEFINDER RANGEFINDER_TF` | `USE_RANGEFINDER`, `USE_RANGEFINDER_TF` | лідари Benewake TFmini/TF02, `feature RANGEFINDER` |
| `GPS_LAP_TIMER` | `USE_GPS_LAP_TIMER` | GPS-секундомір кола і пункт меню OSD (лише разом із `GPS`) |
| `TRANSPONDER` | `USE_TRANSPONDER` | ІЧ-транспондер хронометражу; у Configurator 10.10 вкладка і пункт Features не з'являться (опції немає в MSP_BUILD_INFO 4.5), а через CLI задаються лише `feature TRANSPONDER` і пін: систему й код пишуть лише через MSP (`msp.c:4073`) |
| `ESC_SENSOR` | `USE_ESC_SENSOR` | телеметрія ESC проводом. Для 4.5.3 не вводь: вмикається сам разом із DShot (`common_pre.h:315`, `common_post.h:160–162`; без DShot його немає), а друге визначення зупиняє збирання: `"USE_ESC_SENSOR" redefined` |

Одруківка в імені зазвичай не ламає збирання: невідомий `USE_…` компілятор просто не помітить, і функції не буде. `build request error (please check build configuration, e.g. custom defines)` означає, що сервер відхилив сам запит `POST /api/builds`; чому — з коду Configurator не видно. Імена розбиваються за одиночним пробілом (`split(' ')`): подвійний пробіл дає порожній елемент списку. `failed (please check log)` — запит прийнято, але він не зібрався; посилання `Show Log.` відкриває лог компілятора. Опції, якій потрібен пін, призначають його через `resource` у CLI.

### Як дізнатися, що всередині прошивки
Довідник команд і місць, де видно склад збірки (рядки формату — з `cli.c` 4.5.3):

| Де | Що видно про збірку | Який вигляд має |
|---|---|---|
| `version` | ім'я прошивки, target, ідентифікатор плати, версія, дата, git-ревізія, MSP API | `# Betaflight / STM32F405 (S405) 4.5.3 <дата> / <час> (<git>) MSP API: 1.46`; нижче `# config rev: …` (збірка з конфігом плати) і `# board: manufacturer_id: …, board_name: …` |
| `status` | ключ збірки, лише в хмарної | `BUILD KEY: <32 символи> (<ім'я випуску>)`; у локальної рядка немає |
| `get <частина імені>` | чи є параметри підсистеми (пошук за підрядком) | немає жодного → `###ERROR IN get: INVALID NAME: gps_provider###` |
| `help <рядок>` | чи є команда | немає збігів → `###ERROR IN help: NO MATCHES FOR 'smix'###` |
| `feature list` | **не** перевірка збірки: таблиця імен одна на всі збірки | 4.5.3: `feature GPS` без GPS друкує `unavailable`, `feature LED_STRIP` без стрічки вмикається мовчки; *2025.12:* будь-який відсутній пункт — `Unavailable <ІМ'Я>`, помилкою batch це не вважається |
| `diff all` | версія на початку, ключа немає | `# version`, потім закоментований рядок `# Betaflight / … MSP API: 1.46` (без `# board:`) |
| Setup → Firmware info | посилання `Config`, `Log`, `Options` на build.betaflight.com/api/builds/<ключ>/… | локальна збірка: `Local Build - no Cloud information` |
| Firmware Flasher і журнал Configurator | опції поточної збірки підставляються у списки флешера | після підключення в журналі `Build Key: <ключ>` |

Configurator 10.10 за списком опцій іще й **ховає вкладки**: GPS, LED Strip, OSD і Servos показуються, лише якщо у збірці є відповідна опція (`gui.js:57–63`, `serial_backend.js:611–620`; підрядок `osd` дає і `USE_FRSKYOSD`). Вкладку Race Transponder у 4.5 приховано на будь-якій збірці: такої опції немає в MSP_BUILD_INFO. Список опцій плата повідомляє сама (MSP_BUILD_INFO, API 1.46), тому так само поводяться і локальні збірки. У списку Other Features вкладки Configuration так само зникають пункти, чиєї опції немає (`Features.js:44–51`), зокрема TRANSPONDER і SONAR.

{{lesson:bf-cli|Як зберігати `diff all`, читати `dump` і автоматизувати перевірки CLI — там докладно.}}

### Чого немає у збірці, того немає ніде
Головний ризик власної збірки в тому, що помилки мовчать. Прапорець `USE_*` прибирає код цілком:
- параметри
- команди CLI
- елементи OSD
- режими
Прошивка при цьому завантажується й літає, просто функції немає. Найпідступніші — таблиці значень: імена протоколів у `serialrx_provider` і `motor_pwm_protocol` одні на всі збірки. Тому `set serialrx_provider = CRSF` і `set motor_pwm_protocol = DSHOT600` приймаються без помилки і у збірці без CRSF або DShot, а приймач і мотори мовчать, і це схоже на помилку проводки (`bf-ports`). Зникають зовсім параметри підсистеми (`dshot_bidir`, `gps_*`) і команди (`servo`, `smix`, `led`, `gpspassthrough`). Якщо збірка не влазить, компонувальник GNU ld повідомляє, що регіон `FLASH1` переповнено на N байтів; заповнення кожного регіону друкує `-Wl,--print-memory-usage` (`Makefile:295`).

### Відновлення конфігу після зміни збірки
`diff all` улаштовано так (`cli.c:6197–6376`):
1. рядок версії
2. `batch start`
3. `defaults nosave` (скидання до типових значень)
4. потім `board_name`
5. `manufacturer_id`
6. `resource`
7. `feature`
8. `serial`
9. `set` за розділами
10. профілі
11. наприкінці `save`
Поки йде batch, **будь-яка** помилка позначає весь пакет. Рядок із неіснуючим параметром дає `INVALID NAME`, відсутня команда — `###ERROR IN input: UNKNOWN COMMAND, TRY 'HELP'###`. Тоді `save` наприкінці не зберігає нічого і друкує:

- `###ERROR IN save: ERRORS WERE DETECTED - PLEASE REVIEW BEFORE CONTINUING###`
- `###ERROR IN save: PLEASE FIX ERRORS THEN 'SAVE'###`

Після цього batch скидається. Прийняті рядки вже застосовано в пам'яті, і другий `save`, набраний вручну, запише їх. Порядок дій:

1. До прошивання: `diff all`, `version`, `status` — у файл (ключ збірки є лише у виводі `status`).
2. Після прошивання вставити `diff all` цілком і прочитати **всі** рядки `###ERROR`.
3. Кожну помилку пояснити: опції немає в новій збірці (це нормально, якщо від неї відмовилися свідомо) або ім'я перейменовано між версіями (тоді це не та версія, `bf-intro`).
4. `save` вручну, перезавантаження, потім `diff all` ще раз і порівняння з початковим файлом порядково (`git diff`).
5. Якщо в новій збірці немає `GPS`: набери `get failsafe_procedure`. Старий `diff all` повертає `GPS-RESCUE`, і CLI приймає його без помилки (таблиця значень однакова в усіх збірках), а самої процедури в прошивці немає. У 4.5.3 і старіших плата в разі втрати зв'язку в армі зависає: код failsafe нескінченно повторює той самий крок (`flight/failsafe.c`), політник більше не реагує ні на стіки, ні на тумблер ARM, ні на USB, і допомагає лише вимкнення живлення. Постав `set failsafe_procedure = DROP` (або `AUTO-LAND` із дібраним газом, `bf-failsafe`), `save`, перечитай значення і повтори стендову перевірку failsafe. Починаючи з 4.5.4 прошивка сама змінює таке значення на `DROP`, тому для збірки без GPS бери 4.5.5. Режим GPS RESCUE у будь-якому разі зникає з тумблера без повідомлення.

Переносити `diff all` між **версіями** (4.5 → 2025.12) так не можна: імена і зміст параметрів мінялися, і частина рядків прийметься з іншим результатом без помилки (`bf-intro`, таблиця перейменувань).

### ArduPilot: збирання з вихідного коду
ArduPilot збирається `waf`: `./waf configure --board <board>` і `./waf copter` (або `plane`). Таргет описується в `libraries/AP_HAL_ChibiOS/hwdef/<board>/hwdef.dat`: піни, шини, які драйвери вмикати. Там-таки через `define`-рядки вимикають непотрібне.

Для плат із малою флеш-пам'яттю існують урізані конфігурації: багато функцій у коді обгорнуто перевірками `#if AP_<FEATURE>_ENABLED`, і hwdef може задати `define AP_<FEATURE>_ENABLED 0`. Вебінструмент Custom Firmware Builder (посилання в документації «Building the code») робить те саме через інтерфейс: ставиш галочки, отримуєш прошивку.

### Кейс: HeeWing F405 без GPS
Стоковий F405 у проєкті HeeWing T1 — плата з обмеженою флеш-пам'яттю: немає Lua-скриптингу, частину можливостей урізано. Варіанти прошивки, які планувалися для нього: прибрати підтримку GPS (на цій збірці він не використовується для базового польоту) і зайві драйвери, щоб звільнити місце під потрібне. У Plane 4.7.3 прибрати можна лише драйвери GPS: `AP_GPS_UBLOX_ENABLED` і `AP_GPS_NMEA_ENABLED`; параметри `GPS1_` лишаються. З `AP_GPS_ENABLED 0` прошивка не збирається (`'gps' is not a member of 'AP'`): бібліотека GPS потрібна коду навігації. На платі HEEWING-F405 це звільняє 16 КБ: було вільно 88928 байтів, стало 104920. Це осмислене рішення, якщо розумієш наслідки: без GPS не буде ні повернення додому, ні геозони за координатами — не лише «зараз», а взагалі. Арм: з усіма ввімкненими перевірками (`ARMING_SKIPCHK = 0`) Plane відмовляє в армі: без драйверів повідомлення завжди `AHRS: waiting for home`; `GPS 1: Bad fix` буває, лише коли приймач виявлено (`AP_Arming.cpp:693–778`, `AP_GPS.cpp:1071–1076`).

**Небезпечно: режим RTL лишається в прошивці й додому апарат не повертає.** Plane входить у нього без позиції, але код, який веде до дому, не виконується (`navigation.cpp:90`). Після втрати зв'язку у FBWA значення за замовчуванням дають CIRCLE, а коли мине `FS_LONG_TIMEOUT` (5 с) — RTL (`events.cpp:162`): крила вирівнюються, і апарат відлітає по прямій із працюючим мотором. У SITL 4.7.3 без GPS зв'язок зник за 0,8 км від дому; через дві хвилини апарат був за 3,5 км і летів далі. Тому на такій збірці став `FS_LONG_ACTN = 2` (Glide: FBWA з нульовим газом); за 0, 1, 4 і 5 апарату потрібна позиція. Після втрати самого лише зв'язку з наземною станцією (`FS_GCS_ENABL`) газ у FBWA йде від стика. Якщо апарат уже в RTL, Glide нічого не робить (`events.cpp:220`), тому не став RTL на перемикач режимів; поки зв'язок є, виходь з RTL перемикачем режимів: якщо він уже стоїть на FBWA, переведи його в інше положення, потримай там близько пів секунди й поверни назад — прошивка реагує лише на зміну положення. Апарат знизиться там, де опиниться, тому під усією зоною польоту не має бути людей. Перевір до першого польоту, пропелери зняті: у FBWA вимкни передавач; наземна станція має показати `RC Long Failsafe On: switched to FBWA`. Показала інше або нічого — не лети. Ця перевірка доводить режим, а не нульовий газ (`radio.cpp:225`). Не обирай дії за батареєю та геозоною, яким потрібна позиція, вони закінчуються таким самим відльотом: 1, 2, 6 і 7 у `BATT_FS_LOW_ACT` і `BATT_FS_CRT_ACT` (на літаку без QuadPlane ще й 4: вона закінчується RTL), 1, 6, 7 і 8 у `FENCE_ACTION`. З режимів QuadPlane значення за замовчуванням дають QLAND: зниження без утримання точки.

### Правила власних збірок
1. Зберігати конфігурацію збірки в git поряд із параметрами: список опцій Betaflight або `hwdef`-патч ArduPilot.
2. Називати збірку з датою і хешем коміту; вивід `version` і BUILD KEY зі `status` мають збігатися із записом.
3. Перед прошиванням — повний бекап (`diff all` / файл параметрів), після — перечитати все критичне.
4. Не змішувати: власна збірка + стандартний конфіг від іншої версії = непередбачуваність.
5. Орієнтир курсу: тримати запас не менше ніж 5 % регіону `FLASH1` (на F411 це 24 КБ). Патч-випуск тієї самої гілки може виявитися товщим, і збірка «впритул» перестане збиратися з тими самими опціями.

### Локальне збирання Betaflight (коли Cloud Build не підходить)
```bash
git clone --branch 4.5.3 https://github.com/betaflight/betaflight && cd betaflight
make arm_sdk_install                      # toolchain
make configs && git -C src/config switch 4.5-config   # unified target configs for 4.5
make STM32H743 EXTRA_FLAGS="-DUSE_GPS_LAP_TIMER"   # family target + extra define
# або з конфігом конкретної плати:
make SPEEDYBEEF405V4 EXTRA_FLAGS="-DUSE_..."
```
`make configs` клонує репозиторій betaflight/config у `src/config`. Його гілка `master` тепер розкладена під нові прошивки, тому для 4.5.3 потрібна гілка `4.5-config`: без перемикання `make <ІМ'Я_ПЛАТИ>` відповідає `No rule to make target`. `make <ІМ'Я_ПЛАТИ>` — те саме, що `make CONFIG=<ІМ'Я_ПЛАТИ>`: target береться з `FC_TARGET_MCU` у `config.h` плати (`mk/config.mk`), а `TARGET` і `CONFIG` одночасно задавати не можна. Ім'я плати в прикладі умовне, бери своє зі списку конфігів. Результат: `obj/betaflight_4.5.3_STM32F405_<ПЛАТА>.hex` (`Makefile:309–324`). Його прошивають кнопкою «Load Firmware [Local]».

Два способи передати прапорці:

- `OPTIONS="CLOUD_BUILD USE_SERIALRX USE_SERIALRX_CRSF USE_TELEMETRY USE_TELEMETRY_CRSF USE_DSHOT USE_OSD_SD USE_GPS"` — `Makefile:252` додає кожному слову `-D`. З `CLOUD_BUILD` класичний набір вимкнено, і в прошивку потрапляє лише перелічене. Список Configurator дослівно не годиться: `USE_SERIALRX`, `USE_TELEMETRY` і `USE_TELEMETRY_CRSF` визначено лише в класичному блоці (`common_pre.h:178`, `191`, `195`), а без них `common_post.h:198–223` виріже CRSF і його телеметрію. Хмара додає такі базові прапорці сама (їхній набір видно в `/api/builds/<ключ>/json`) — звіряй свій список із ним. Так на F411 отримують GPS, якого немає в класичній 512-кілобайтній збірці;
- `EXTRA_FLAGS="-DUSE_…"` — прапорці дописуються в кінець рядка компілятора. Це спосіб **додати**, а не прибрати: `-U` з командного рядка не скасує `#define` у `common_pre.h`, який спрацьовує пізніше. Пастка: прапорець, який `common_pre.h` для цього target уже задає без `#ifndef` (наприклад, `USE_RANGEFINDER` на H743 із флешем ≥ 1024 КБ), через `EXTRA_FLAGS` дає `error: "USE_RANGEFINDER" redefined` — збирання йде з `-Werror`. Прибирають опції лише через гейт `CLOUD_BUILD` з явним списком (сам `CORE_BUILD` лишає класичний набір увімкненим) — байдуже, через `OPTIONS` чи `EXTRA_FLAGS="-DCLOUD_BUILD …"`.

У локальної збірки немає `BUILD_KEY`: рядка у `status` немає, Setup пише `Local Build - no Cloud information`. Вкладки й пункти Features Configurator ховає так само, як у хмарної: список опцій плата повідомляє сама (MSP_BUILD_INFO). Тому список `OPTIONS` і хеш коміту записуй сам. Для перевірки без заліза є `make SITL` і `make test` (юніт-тести gtest, модуль «Як читати вихідний код»).

### Що ламається після власної збірки і як перевіряти
1. За BUILD KEY зі `status` (`https://build.betaflight.com/api/builds/<key>/json`) — очікувані опції.
2. `status` — гіроскоп знайдено.
3. Ports/Receiver — приймач відповідає.
4. Motors — DShot і bidir працюють без пропів.
5. OSD видно.
6. `diff all` збігається з бекапом за змістом.
7. `get failsafe_procedure` — така процедура є в цій збірці (без `GPS` немає й `GPS-RESCUE`), і до першого польоту повторено стендову перевірку failsafe з `f-safety`.

Чек-лист — у журнал апарата разом із хешем коміту й `EXTRA_FLAGS`/`OPTIONS`.

{{diagram:bf-custom-verify-flow|Шість перевірок складу власної збірки (перевірка failsafe — понад них): мовчазний приймач або зниклий OSD — це зазвичай склад збірки, а не проводка.}}

{{diagram:fw-build-paths|Який шлях збирання вибрати: опції — Cloud Build або custom.ardupilot.org, свій код — локальне збирання.}}

### Місце в системі

- **Отримує:** список того, що реально стоїть на борту: протокол приймача (`bf-ports`), тип OSD — аналоговий або HD (`bf-hd-osd-video`), GPS (`bf-gps-setup`), серви (`bf-servos-pwm`); обмеження — обсяг флеш-пам'яті польотного контролера.
- **Віддає:** прошивку з вибраним набором опцій і BUILD KEY у `status`, за яким склад збірки перевіряється й відтворюється (`bf-cli`).
- **Якщо помилитися тут:** не позначив протокол приймача → приймач «мовчить» за будь-якого розпаювання, а має це вигляд помилки проводки або портів (`bf-ports`). Зібрав без HD OSD → відео в окулярах є, OSD немає за будь-якої маски порту (`bf-hd-osd-video`). Зібрав без SERVOS → у CLI немає команд `servo` і `smix` (`bf-servos-pwm`).

## practice
> **Паспорт лабораторної**
> - **Мета:** передбачити, які рядки старого `diff all` прийме урізана збірка і чи збережеться конфіг, порахувати бюджет флешу і на залізі підтвердити зникнення вимкненої підсистеми
> - **Обладнання та ПЗ:** Betaflight Cloud Build (Firmware Flasher), ArduPilot `waf`, скрипт `examples/bf-custom/lab.py` (логіка `cli.c` 4.5.3) і вихідний код Betaflight 4.5.3; своя плата на столі, git
> - **Вихідні дані:** десять рядків старого `diff all` збірки 4.5.3 для F405 (з GPS, стрічкою, DShot) і збірка без `GPS`, `LED_STRIP` і `SERVOS`; розміри `FLASH1`: F411 — 480 КБ, F405 — 992 КБ
> - **Кроки:** 1 — вправа без заліза (перенесення `diff all`), 2 — розрахунок бюджету флешу, 3 — залізо: дві збірки на платі на столі, пропелери зняті
> - **Очікуваний результат:** прогноз для кожного рядка; розрахунок заповнення флешу; розміри двох збірок; вивід `version`/`status` з BUILD KEY; підтвердження зникнення підсистеми; конфігурація збірки в git
> - **Критерії зарахування:** усі десять прогнозів збіглися, «збережено: ні, після другого `save` — так»; 450 КБ на F411 — 93.8 % ± 0.1 %, 30 КБ вільно (470 КБ — 97.9 %, 10 КБ); повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** чекати помилки від `feature LED_STRIP` — вона вмикається мовчки; чекати збереження рядків без помилок — помилка блокує `save`; збірки одного розміру — прапорець не потрапив у збірку
> - **Безпека:** пропелери зняті на всіх кроках — перевіряються лише CLI і вкладки; вправа й розрахунок — робота без заліза, ризиків немає; якщо в урізаній збірці немає `GPS`, до польоту перевір `failsafe_procedure` (пункт 6 нижче)

### Betaflight: збірка під конкретний апарат
1. Firmware Flasher → таргет плати → версія. Якщо плату підключено, Configurator підставить опції її поточної збірки — почни з них.
2. Опції: приймач (CRSF), Motor Protocol (DShot — обов'язково, у хмарній збірці він сам не вмикається), OSD (`OSD_SD` для аналога, `OSD_HD` для цифри, обидва — якщо не впевнений), телеметрія, GPS лише якщо він є.
3. Expert Mode → Custom Defines, якщо потрібно щось поза списками: імена без `USE_`, через пробіл.
4. Build → Flash. Після прошивання в CLI: `version` і `status` — зберегти вивід (BUILD KEY — у `status`) в папку дрона.
5. Відновити конфіг із `diff all` **тієї самої** версії, прочитати всі рядки `###ERROR`, потім `save` вручну, якщо помилки пояснено.
6. Failsafe, пропелери зняті, до першого польоту нової збірки. `get failsafe_procedure` має назвати процедуру, яка є в цій збірці: без `GPS` це `DROP` або `AUTO-LAND`. Потім стендова перевірка: заарм, на мить підніми газ вище `min_check` (1050) і протягом 10 с вимкни пульт. Якщо газ не піднімати, плата в разі втрати зв'язку просто дизармиться, і перевірка виглядає пройденою навіть із хибним налаштуванням. Зараховано: з DROP мотори стають приблизно за 1.5 с, і CLI далі відповідає. **Переривання:** якщо через 3 с мотори ще крутяться або плата не відповідає — від'єднай акумулятор, потім USB-кабель; із цією збіркою не літай.

### ArduPilot: збирання з вихідного коду
```
git clone --branch Plane-4.7.3 --recurse-submodules https://github.com/ArduPilot/ardupilot.git
cd ardupilot
Tools/environment_install/install-prereqs-ubuntu.sh -y
./waf configure --board MatekF405-Wing   # example board name; use yours
./waf plane
ls build/MatekF405-Wing/bin/             # arduplane.apj / arduplane.bin / arduplane_with_bl.hex
```

Вимкнення функції: додати в `hwdef.dat` плати (або в окремий файл, його передають як `./waf configure --board <board> --extra-hwdef=<file>`) рядок виду `define AP_<FEATURE>_ENABLED 0`. Якщо плата вже задає це ім'я (багато малих плат роблять це через `include`), рядком вище постав `undef AP_<FEATURE>_ENABLED` (у `hwdef.dat` обидва рядки йдуть після `include`), інакше збирання зупиниться з `redefined`. Потім перезібрати, перевірити розмір у виводі збирання. Для першого досвіду простіше Custom Firmware Builder на сайті.

### Крок 1. Вправа без заліза: перенесення `diff all` в іншу збірку
Ситуація. На F405 стояла хмарна збірка 4.5.3 з GPS, LED-стрічкою, DShot і аналоговим OSD. GPS зняли, стрічку й серви теж, і зібрали нову прошивку без `GPS`, `LED_STRIP` і `SERVOS`. У нову збірку вставляють старий `diff all`; у ньому, серед іншого, такі рядки:
- `feature GPS`
- `feature LED_STRIP`
- `led 0 0,0::C:0`
- `set serialrx_provider = CRSF`
- `set motor_pwm_protocol = DSHOT600`
- `set dshot_bidir = ON`
- `set gps_provider = UBLOX`
- `set gps_rescue_min_sats = 7`
- `set ledstrip_profile = STATUS`
- `set osd_vbat_pos = 2401`
- наприкінці `save`

Передбач для кожного рядка: прийметься, `unavailable`, `INVALID NAME` чи `UNKNOWN COMMAND`, — і чи збережеться конфіг. Потім звір прогноз зі скриптом.

**Як повторити.** Скрипт лежить у репозиторії курсу: `examples/bf-custom/lab.py`. Це програма на Python, яка проганяє твої рядки за правилами `cli.c` 4.5.3. Вона не вгадує, що є у збірці: читає таблицю команд, налаштування та списки їхніх значень із вихідного коду Betaflight 4.5.3, викидає те, що препроцесор викине у збірці без `GPS`, `LED_STRIP` і `SERVOS`, і відповідає на кожен рядок так, як відповів би CLI. Потрібен лише Python 3 (встановлювати нічого не треба) і вихідний код тієї самої версії: `git clone --depth 1 --branch 4.5.3 https://github.com/betaflight/betaflight.git ~/src/betaflight-4.5.3` (близько 170 МБ, збирати нічого не потрібно). З теки, де лежить `examples/`, запусти `python3 -I examples/bf-custom/lab.py ~/src/betaflight-4.5.3`. Без інших аргументів скрипт бере десять рядків вище в тій рамці, у якій їх дає `diff all`: на початку `batch start`, наприкінці `save`, і ще один `save`, який ти набереш руками. Розділ 1 виводу:

```text
== 1. old diff into a build without GPS, LED_STRIP, SERVOS
   also off with them: GPS_LAP_TIMER, GPS_NMEA, GPS_PLUS_CODES, GPS_RESCUE, GPS_UBLOX, LED_STRIP_STATUS_MODE
batch start                        -> Command batch started
feature GPS                        -> unavailable
feature LED_STRIP                  -> Enabled LED_STRIP
led 0 0,0::C:0                     -> ###ERROR IN input: UNKNOWN COMMAND, TRY 'HELP'###   [command not in this build]
set serialrx_provider = CRSF       -> serialrx_provider set to CRSF
set motor_pwm_protocol = DSHOT600  -> motor_pwm_protocol set to DSHOT600
set dshot_bidir = ON               -> dshot_bidir set to ON
set gps_provider = UBLOX           -> ###ERROR IN set: INVALID NAME: gps_provider = UBLOX###   [not in this build]
set gps_rescue_min_sats = 7        -> ###ERROR IN set: INVALID NAME: gps_rescue_min_sats = 7###   [not in this build]
set ledstrip_profile = STATUS      -> ###ERROR IN set: INVALID NAME: ledstrip_profile = STATUS###   [not in this build]
set osd_vbat_pos = 2401            -> osd_vbat_pos set to 2401
save                               -> ###ERROR IN save: ERRORS WERE DETECTED - PLEASE REVIEW BEFORE CONTINUING###
                                      ###ERROR IN save: PLEASE FIX ERRORS THEN 'SAVE'###
                                      saved: False
save                               -> # saving
                                      Rebooting
                                      saved: True
errors: 6, applied in memory: 5 lines
```

Як читати. Ліворуч твій рядок, праворуч відповідь CLI, у квадратних дужках скрипт пише, чому рядок не пройшов. Другий рядок виводу — опції, що пішли разом із прибраними: без `GPS` немає й `GPS_RESCUE`, без `LED_STRIP` немає `LED_STRIP_STATUS_MODE`, а команді `led` потрібна саме вона. `feature GPS` відповідає `unavailable` без помилки, а `feature LED_STRIP` вмикається мовчки, хоча коду стрічки у збірці немає: `cliFeature` у 4.5.3 перевіряє лише GPS і RANGEFINDER. Команда `led`, налаштування GPS і `ledstrip_profile` зі збірки зникли, і кожен такий рядок встановлює прапорець помилки пакета. Тому перший `save` відмовляє ще двома помилками (усього 6) — `saved: False`; п'ять прийнятих рядків при цьому застосовано в пам'яті, і другий `save` їх записує — `saved: True`. Далі звір вивід зі своїм прогнозом. Для своєї збірки запусти скрипт із `--without` і її опціями (`--without GPS OSD_SD`) та `--diff` із файлом своїх рядків.

### Крок 2. Бюджет флешу
Розділ 2 того самого виводу — місце під основний код (регіон `FLASH1`); його розмір скрипт читає зі скриптів компонувальника `src/link/stm32_flash_f411.ld` і `stm32_flash_f405.ld`: F411 — 480 КБ, F405 — 992 КБ. Прошивка 450 КБ на F411 займає 93.8 % `FLASH1`, вільно 30 КБ: проходить за орієнтиром курсу (запас ≥ 5 %, 24 КБ). 470 КБ — 97.9 %, вільно 10 КБ: збирається, але орієнтир не виконано. 490 КБ не влазить: компонувальник повідомить про переповнення `FLASH1` на 10 КБ. Прибирати починай із того, чого немає на борту: другий тип OSD, зайві протоколи приймача й телеметрії.

### Крок 3. Лабораторна на залізі
Збери дві прошивки ArduPlane для своєї плати: стандартну і без однієї підсистеми. Порівняй розмір бінарників, проший другу в SITL-подібний стенд (плата на столі) і переконайся, що вимкнена підсистема справді зникла з параметрів. Для Betaflight те саме: дві хмарні збірки, що відрізняються однією опцією (наприклад, `GPS`). Пропелери зняті на всіх кроках — перевіряються лише CLI і вкладки. Якщо збірка без `GPS` лишається на платі, до польоту виконай пункт 6 розділу «збірка під конкретний апарат». Для ArduPlane без GPS виконай перевірку failsafe з кейсу HeeWing.

### Що має вийти і що записати
- **Betaflight.** Після прошивання урізаної збірки `version` і `status` збережено у файл поряд із конфігом (BUILD KEY дає змогу перезібрати точно ту саму прошивку). Конфіг відновлено з `diff all` тієї самої версії, усі рядки `###ERROR` пояснено, ключові параметри перечитано через `get`. Налаштувань вимкнених опцій у CLI немає: після збірки без GPS `get gps_provider` відповідає `INVALID NAME`, `help gps` — `NO MATCHES FOR 'gps'`, вкладки GPS у Configurator немає.
- **ArduPilot.** Вивід збирання показує розмір прошивки і вільну flash. Запиши обидва числа для двох збірок: різниця — ціна вимкненої підсистеми в байтах. Після прошивання параметри підсистеми (її префікс) зникають із повного списку параметрів у наземці — зроби скриншот пошуку за префіксом до і після.
- **Git.** Файл з опціями збірки (`hwdef` з `define AP_<FEATURE>_ENABLED 0` або список опцій Cloud Build / `OPTIONS` локальної збірки) лежить у репозиторії поряд із конфігом. Через пів року на питання «чому на цьому дроні немає X» відповість коміт, а не пам'ять.

Самоперевірка: лабораторну виконано, коли (без заліза) для всіх десяти рядків кроку 1 передбачено той самий результат, що у виводі лабораторної, і відповідь «збережено: ні, після другого `save` — так» збіглася; у кроці 2 пораховано 93.8 % ± 0.1 % і 30 КБ вільно для 450 КБ на F411 (97.9 % і 10 КБ для 470 КБ); (на залізі) зібрано стандартну й урізану прошивки, розміри порівняно, вивід `version`/`status` з BUILD KEY збережено, зникнення вимкненої підсистеми підтверджено виводом CLI (`INVALID NAME`) або скриншотом, а конфігурація збірки лежить у git.

**Еталон для самоперевірки.** Правильний результат кроку 1: приймаються `serialrx_provider`, `motor_pwm_protocol`, `dshot_bidir`, `osd_vbat_pos` і обидва рядки `feature` (GPS — з відповіддю `unavailable`); помилки дають `led` і три `set` для GPS і стрічки; `save` відмовляється зберігати. Типові помилки: «`feature LED_STRIP` дасть помилку» — ні, `cliFeature` 4.5.3 перевіряє лише GPS і RANGEFINDER, решту вмикає мовчки (у 2025.12 друкує `Unavailable LED_STRIP`, але теж без помилки batch), тому `feature list` не говорить про склад збірки; «прийняті рядки втрачено» — ні, їх застосовано в пам'яті, другий `save` їх запише; «конфіг збережеться без рядків із помилками» — ні, batch із помилкою блокує `save` цілком. На залізі: розміри двох збірок збіглися — прапорець у збірку не потрапив (`define AP_<FEATURE>_ENABLED 0` не в тому `hwdef`, опцію не позначено в Cloud Build): звір `/api/builds/<ключ>/json` або вивід збирання. Параметри підсистеми лишилися — на платі прошито стару збірку: звір `version` і BUILD KEY із записом.

## diagnostics
- **Симптом:** Cloud Build падає з помилкою розміру
  - Можлива причина: забагато опцій для флешу плати (F411/F722 — 480 КБ у `FLASH1`).
  - Що зробити: відкрити `Show Log.`, знайти повідомлення про переповнення `FLASH1`; прибрати невикористовуване (другий OSD, зайві протоколи, GPS без GPS).
- **Симптом:** `build request error (please check build configuration, e.g. custom defines)`
  - Можлива причина: сервер відхилив сам запит; найчастіше винні Custom Defines.
  - Що зробити: одне ім'я через одиночний пробіл, без `USE_`, без ком; звірити ім'я з вихідним кодом потрібної версії. Невідоме ім'я зазвичай не ламає збирання, а просто не дає функції.
- **Симптом:** після власної збірки функція «є», але не працює
  - Можлива причина: опції потрібен пін, не призначений через `resource`; або `feature` увімкнено, а коду у збірці немає (LED_STRIP).
  - Що зробити: `get` за іменем параметрів функції і `help` за іменем команди; якщо `INVALID NAME` — перезібрати з опцією; інакше `resource`, перезавантаження, `status`.
- **Симптом:** після вставлення `diff all` налаштування не збереглися, у виводі `ERRORS WERE DETECTED`
  - Можлива причина: у пакеті є рядки для опцій, яких немає в новій збірці; batch із помилкою блокує `save`.
  - Що зробити: прочитати всі `###ERROR`, переконатися, що це лише свідомо прибрані опції, набрати `save` вручну.
- **Симптом:** аналоговий OSD зник після перезбирання
  - Можлива причина: зібрано лише `OSD_HD` — драйвер MAX7456 вирізано.
  - Що зробити: додати `OSD_SD` (або обидва).
- **Симптом:** мотори не відповідають на DShot, `get dshot_bidir` → `INVALID NAME`
  - Можлива причина: хмарна збірка без `DSHOT` у Motor Protocol; `motor_pwm_protocol = DSHOT600` при цьому приймається, але коду DShot немає. Те саме з приймачем: `serialrx_provider = CRSF` приймається і без `SERIALRX_CRSF` у збірці.
  - Що зробити: перезібрати з `DSHOT`; після прошивання `get dshot_bidir` має відповідати значенням.
- **Симптом:** у Configurator немає вкладки GPS / OSD / LED Strip / Servos
  - Можлива причина: опції немає у збірці — Configurator ховає вкладку за списком опцій.
  - Що зробити: Setup → Firmware info → `Options`; перезібрати.
- **Симптом:** ArduPilot `waf configure` не знаходить плату
  - Можлива причина: одруківка в імені, немає сабмодулів.
  - Що зробити: `./waf list_boards`, `git submodule update --init --recursive`.
- **Симптом:** після власної збірки частина параметрів зникла
  - Можлива причина: це і є ефект вимкненої підсистеми.
  - Що зробити: звірити із записом про збірку; якщо параметр потрібен — повернути функцію.

## references
- Betaflight 4.5.3 — src/main/cli/cli.c (status, version, get, help, batch) | https://raw.githubusercontent.com/betaflight/betaflight/4.5.3/src/main/cli/cli.c | primary | A
- Betaflight 4.5.3 — src/main/target/common_pre.h (CLOUD_BUILD, CORE_BUILD, залежності опцій) | https://raw.githubusercontent.com/betaflight/betaflight/4.5.3/src/main/target/common_pre.h | primary | A
- Betaflight 4.5.3 — src/main/msp/msp_build_info.h (список опцій Cloud Build 4.5) | https://raw.githubusercontent.com/betaflight/betaflight/4.5.3/src/main/msp/msp_build_info.h | primary | A
- Betaflight 4.5.3 — Makefile і mk/config.mk (OPTIONS, EXTRA_FLAGS, CONFIG) | https://raw.githubusercontent.com/betaflight/betaflight/4.5.3/Makefile | primary | A
- Betaflight Configurator 10.10.0 — firmware_flasher.js (запит збирання, Custom Defines, Core Only) | https://raw.githubusercontent.com/betaflight/betaflight-configurator/10.10.0/src/js/tabs/firmware_flasher.js | primary | A
- Build Options — Betaflight Documentation | https://betaflight.com/docs/wiki/guides/current/Build-Options | primary | A
- Defines — Betaflight Development | https://betaflight.com/docs/development/Defines | primary | A
- Building the code — ArduPilot Dev | https://ardupilot.org/dev/docs/building-the-code.html | primary | A
- Setting up SITL / build environment — ArduPilot Dev | https://ardupilot.org/dev/docs/SITL-setup-landingpage.html | primary | A

## checklist
- Знаю, які опції реально потрібні моєму апарату, і що DShot у хмарній збірці треба позначити явно
- Збірку описано в git: опції / `OPTIONS` / hwdef-патч, дата, хеш
- Вивід `version` і `status` (BUILD KEY) збережено після прошивання
- Конфіг відновлюється з тієї самої версії; усі `###ERROR` прочитано й пояснено
- Перевіряю склад збірки через `get` і `help`, а не через `feature list`
- Після збірки без GPS `failsafe_procedure` — не `GPS-RESCUE`, і стендову перевірку failsafe повторено з піднятим газом
- Розумію, що втрачаю, вимикаючи підсистему

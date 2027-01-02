---
id: bf-setup-scratch
title: "Betaflight з нуля: від порожньої плати до першого зависання"
level: L2
readingTime: 55 хв
firmware: Betaflight 2025.12 (звірено з 2025.12.5); SITL-лабораторну знято на 4.5.x (гілка 4.5-maintenance, 7dcc851; version.h 4.5.6, останній випуск 4.5.5)
status: published
added: 2026-11-10
image:
  src: bf-setup-scratch.webp
  kind: render
  alt: "Перше ввімкнення на столі: 5-дюймовий квадрокоптер без пропелерів — голі вали моторів, пропелери відкладено вбік; акумулятор під’єднано через smoke stopper із лампою; до польотного контролера йде кабель USB"
  caption: "Перше ввімкнення: пропелери зняті, живлення через smoke stopper, кабель до конфігуратора"
  license: CC BY-NC-SA 4.0
  license_url: https://creativecommons.org/licenses/by-nc-sa/4.0
  source_url: https://github.com/irreligious86/UAV-Education/blob/main/tools/img/render3d/scenes/bf-setup-scratch.js
tags:
  - Betaflight
  - налаштування
  - SITL
  - калібрування
  - failsafe
  - перший політ
related:
  - bf-intro
  - bf-ports
  - link-elrs
  - link-protocols
  - f-motors-esc
  - bf-modes-osd
  - bf-failsafe
  - link-vtx
  - bf-filters
  - bf-pid
  - bf-blackbox
  - bf-cli
next:
  - bf-filters
  - bf-blackbox
source: i18n/en/content/betaflight/bf-setup-scratch.md
source_hash: 4afb655bb84b
---

## summary
Один 5″ квадрокоптер (Betaflight 2025.12, приймач ELRS, ESC з DShot, аналоговий або цифровий VTX) проходить шлях від порожньої плати до записаного зависання. Порядок — 17 кроків налаштування курсу. Кроки, які вже розібрано в інших модулях, тут подано одним рядком: що натиснути в цій прошивці й куди йти по подробиці. Докладно розписано те, чого в курсі раніше не було: калібрування `vbat_scale`, `ibata_scale` та `ibata_offset` за мультиметром і мА·год зарядного пристрою (формули перевірено за вихідним кодом 4.5 і 2025.12 — вони однакові), порядок і напрямок моторів (`motor_output_reordering`, `resource`, DShot-команди через `dshotprog` і діалог Motor direction), калібрування PWM-ESC, передпольотна перевірка й перше зависання з критеріями переривання, основи GPS Rescue. Основний шлях — Betaflight SITL, зібраний із вихідного коду. Лабораторна: конфіг і тест failsafe у SITL, потім той самий конфіг на реальному апараті, калібрування АКБ, `diff all` і лог 60-секундного зависання.

## theory
### Карта кроків: що, де і чим
{{diagram:bf-setup-flow|17 кроків ідуть строго по порядку: конфігурація, режими, failsafe і бекап перевіряються в SITL; приймач, мотори, ESC і АКБ — лише на столі без пропів; пропи ставляться на кроці 15.}}

| # | Крок | Де | Betaflight 2025.12: вкладка / CLI | Докладно |
|---|---|---|---|---|
| 1 | Прошивка, бекап старого конфігу | SITL, USB | Firmware Flasher, `diff all` | bf-intro |
| 2 | Орієнтація, міксер | SITL, USB | Setup, `mixer QUADX`, `align_board_*` | bf-intro |
| 3 | Порти UART | SITL (лише CLI), USB | Ports, `serial` | bf-ports |
| 4 | Приймач, bind | стіл | Receiver, `serialrx_provider = CRSF` | link-elrs |
| 5 | Канали, кінці, центри | стіл | Receiver, `map`, `min_check`, `max_check` | тут, link-protocols |
| 6 | Протокол моторів | стіл | Motors, `motor_pwm_protocol` | f-motors-esc |
| 7 | Порядок і напрямок | стіл, без пропів | Motors, `motor_output_reordering`, `dshotprog` | тут, bf-cli |
| 8 | Калібрування ESC (лише PWM) | стіл, без пропів | Motors, майстер-повзунок | тут |
| 9 | Акселерометр | SITL, стіл | Setup → Calibrate Accelerometer | bf-intro |
| 10 | Напруга і струм | стіл + політ | Power & Battery, `vbat_scale`, `ibata_scale`, `ibata_offset` | тут |
| 11 | Режими, арм, блокування | SITL | Modes, `aux`, `status` | bf-modes-osd |
| 12 | Failsafe: налаштувати й перевірити | SITL + стіл | Failsafe, `failsafe_*` | bf-failsafe |
| 13 | OSD і відео | стіл | OSD, Video Transmitter | bf-modes-osd, link-vtx |
| 14 | GPS і GPS Rescue (якщо є GPS) | стіл + поле | `gps_rescue_*`, `ap_hover_throttle` | тут, bf-failsafe |
| 15 | Передпольотна перевірка й перше зависання | поле | — | тут |
| 16 | Перше налаштування | поле | фільтри, PID, повзунки | bf-filters, bf-pid |
| 17 | Лог, `diff all`, відновлення | SITL + поле | Blackbox, CLI | bf-blackbox, bf-cli |

### Що вміє Betaflight SITL, а що ні
Розділ і лабораторну нижче перевірено на SITL 4.5.x (гілка `4.5-maintenance`, коміт `7dcc851`: у `version.h` стоїть 4.5.6, але такого випуску немає; останній випуск 4.5.5, код `src/` збігається з ним, крім номера версії у `version.h`); для 2025.12 лабораторну буде перезапущено, відомі відмінності названо по ходу. SITL — та сама прошивка, зібрана звичайним gcc під Linux (`make TARGET=SITL`). Датчики віртуальні (`GYRO=VIRTUAL, ACC=VIRTUAL, BARO=VIRTUAL`), UART замінено TCP-портами `127.0.0.1:576x`: UART1 = 5761, UART2 = 5762. Конфіг зберігається в `eeprom.bin` у поточній папці, а `save` і `exit` завершують процес — його треба запустити заново. Із симулятором SITL спілкується по UDP: приймає стан апарата (FDM) на порт 9003 і RC-канали на 9004, віддає мотори на 9002 (Gazebo) і 9001 (RealFlight). Без симулятора апарат не летить, але CLI, режими, блокування арму, failsafe і `diff all` працюють як на платі.

Чого в SITL 4.5 немає: це видно в `src/main/target/SITL/target.h` (у 2025.12 файл лежить у `src/platform/SIMULATOR/target/SITL/`), де вимкнено потрібні `USE_*`, і у відповідях CLI:
- **DShot.** Протокол типово `DISABLED`, тому висить прапорець `MOTOR_PROTO`. У SITL ставлять `PWM`, DShot-налаштувань (`dshot_bidir` і `dshot_idle_value` — ім'я 4.5; у 2025.12 це `motor_idle`) у CLI SITL 4.5 немає.
- **Послідовний приймач, ADC, OSD, VTX, GPS, Blackbox, `resource`.** На `get gps_provider` і `get blackbox_device` CLI відповідає `INVALID NAME`, на `resource` — `UNKNOWN COMMAND`. У SITL 2025.12 віртуальні GPS (`gps_provider = VIRTUAL`) і Blackbox (`blackbox_device = VIRTUAL`) увімкнено в `target.h`.
- **Втрата зв'язку.** Щойно прийшов перший UDP-пакет RC, `rxRCFrameStatus()` у `sitl.c` завжди повертає «кадр отримано». Якщо зупинити потік RC, прапорця `RXLOSS` не буде. Failsafe у SITL перевіряють режимом FAILSAFE на тумблері.

### Датчики напруги і струму: формули з вихідного коду
`src/main/sensors/voltage.c` (формула не змінилася у 2025.12) переводить відлік АЦП у напругу (одиниця 0.01 В):

`V = ((ADC · vbat_scale · Vref_мВ / 10 + 0xFFF · 5) / (0xFFF · vbat_divider)) / vbat_multiplier`

Напруга **прямо пропорційна** `vbat_scale` (типово 110 при `vbat_divider` 10 і `vbat_multiplier` 1: V = U_пін · vbat_scale / (vbat_divider · vbat_multiplier) = U_пін · 110/10 = 11 · U_пін — резисторний дільник 10 кОм : 1 кОм; тобто `vbat_scale` = коефіцієнт дільника × 10, а не × 100, як в INAV). Звідси **new = old × V_мультиметр / V_FC**. Крок в одну одиницю — 0.9 %, на повній 6S-банці це ≈ 36 мВ на елемент. Критерій лабораторної (похибка менше 50 мВ на банку) досяжний без дробових значень.

`src/main/sensors/current.c`: `centiAmps = (mV · 10000 / ibata_scale + ibata_offset) / 10`, тобто струм у мА дорівнює `10000 · mV / ibata_scale + ibata_offset`. `ibata_scale` задано в мВ на 10 А (400 = 40 мВ/А, датчик ACS758), `ibata_offset` — у мА. Документація betaflight.com дає ті самі одиниці. Струм **обернено пропорційний** scale, тому **new = old × мА·год_FC / мА·год_зарядки**. Поправка зміщення: **new_offset = old_offset + (I_амперметр − I_FC) × 1000**. Від'ємний `ibata_scale` (діапазон −16000…16000) потрібен, якщо датчик стоїть «задом наперед» і показує від'ємний струм.

мА·год Betaflight інтегрує з моменту подачі живлення, а не з арму (`updateCurrentmAhDrawnState()` працює завжди). Вмикай апарат від повністю зарядженої банки і від'єднуй одразу після посадки: тоді зарядний пристрій рахує рівно те саме, що й FC.

{{diagram:chart-bf-mah-calibration|Показання мА·год обернено пропорційне ibata_scale: політ, який при 400 дав 905 мА·год проти 1032 за зарядним пристроєм, при 351 читається як 1031 — усередині смуги ±5 %.}}

### Мотори: порядок, напрямок, протокол
У міксері `QUADX` (`flight/mixer_init.c`) мотори йдуть так: 1 — задній правий, 2 — передній правий, 3 — задній лівий, 4 — передній лівий. При `yaw_motors_reversed = OFF` (props in) обертання таке: 1 — CW, 2 — CCW, 3 — CCW, 4 — CW, якщо дивитися згори. `ON` (props out) змінює всі чотири напрямки. Помилку виправляють по-різному:
- **Порядок.** Найпростіший спосіб — діалог Reorder motors на вкладці Motors. Він пише масив `motor_output_reordering` (команда MSP `MSP2_SET_MOTOR_OUTPUT_REORDERING`). У драйвері мотор міксера `i` виводиться на пад `resource MOTOR` з номером `motor_output_reordering[i] + 1`. Типово масив `0,1,2,3,4,5,6,7`. Другий спосіб — перепризначити піни командою `resource MOTOR n <pin>`: це вже ремапінг таймерів і DMA, його розібрано в bf-cli.
- **Напрямок.** Параметра `motor_direction` **немає** (ні в 4.5, ні у 2025.12): напрямок зберігається в ESC. DShot-ESC (BLHeli_S, Bluejay, BLHeli_32, AM32) приймають команди `DSHOT_CMD_SPIN_DIRECTION_1` (7), `_2` (8) і `DSHOT_CMD_SAVE_SETTINGS` (12). Діалог Motor direction у Betaflight App шле саме 7 або 8, потім 12 (`MSP2_SEND_DSHOT_COMMAND`). Із CLI те саме робить `dshotprog <індекс> <команди>`, де індекс із 0, а 255 — усі мотори. FC сам повторює команди напрямку і збереження 10 разів, як вимагає специфікація DShot. Який із напрямків 1/2 виявиться «нормальним», залежить від того, як розпаяно фази, тому після команди завжди перевіряй очима. Без DShot напрямок змінюють у конфігураторі ESC або перекиданням двох фазних дротів.
- **Протокол.** DShot калібрувати не потрібно: газ передається числом 48…2047. Холостий хід — `motor_idle` = 550 (5.5 %; до 2025.12 — `dshot_idle_value`), тобто 48 + 0.055 · 1999 ≈ 158. PWM, OneShot і Multishot передають газ тривалістю імпульсу, тому ESC треба один раз навчити меж 1000 і 2000 мкс (`min_command` = 1000, `max_throttle` = 2000; холостий хід у 2025.12 задає той самий `motor_idle`, а в 4.5 для PWM був окремий `min_throttle` = 1070, у 2025.12 його видалено).

### Газ зависання: навіщо знати заздалегідь
Тяга приблизно пропорційна квадрату обертів, а оберти — газу. Тому газ зависання ≈ √(m / T_max). Для 5″ масою 650 г із моторами по 1600 г тяги (T/W ≈ 9.8) це √(650/6400) ≈ 0.32, тобто близько 30 %. Квадрат — верхня оцінка: реальна крива тяги лежить між прямою і квадратом, і за кривою ArduPilot 0.65 для того самого T/W виходить близько 21 % (таблиця і смуги за класами — `f-physics`, «Газ зависання»). Реальні 5″ на 6S висять на 20–35 %. Це число потрібне тричі: як критерій переривання першого зависання (газ вище 60 % — щось не так), як `ap_hover_throttle` (газ зависання автопілота: GPS Rescue, ALTHOLD, POS HOLD; до 2025.12 — `gps_rescue_throttle_hover`) і як газ AUTO-LAND у failsafe (bf-failsafe).

### Місце в системі

- **Отримує:** готові частини з решти модулів: порти (`bf-ports`), приймач (`link-elrs`), режими (`bf-modes-osd`), failsafe (`bf-failsafe`); покази мультиметра і мА·год зарядного пристрою для калібрування датчиків.
- **Віддає:** відкалібровані напругу і струм — попередженням OSD (`bf-modes-osd`); правильний порядок і напрямок моторів — першому арму (`bf-arming-safety`); газ зависання — для газу AUTO-LAND і `ap_hover_throttle` (`bf-failsafe`); лог зависання і `diff all` (`bf-blackbox`).
- **Якщо помилитися тут:** переплутано порядок або напрямок моторів → перевертання на відриві, спрацьовує RUNAWAY; таблиця симптомів — у `bf-arming-safety`. `ibata_scale` не відкалібровано → мА·год в OSD брешуть, попередження за ємністю приходить не вчасно (`bf-modes-osd`).

## practice
> **Паспорт лабораторної**
> - **Мета:** пройти налаштування Betaflight з нуля в SITL (режими, арм, failsafe, бекап і відновлення), порахувати калібрування АКБ, потім повторити його на своєму апараті до першого зависання
> - **Обладнання та ПЗ:** SITL Betaflight 4.5.5 або 2025.12.5, Betaflight App 2025.12 через websockify, Python; свій апарат Quad X, пульт з ELRS, мультиметр, амперметр, зарядний пристрій, Blackbox
> - **Вихідні дані:** приклад 6S 1300 мА·год: мультиметр 24.42 В при 24.04 В на FC, струм спокою 0.42 А при 0.19 А, 905 мА·год в OSD проти 1032 мА·год від зарядного пристрою; `vbat_scale` 110, `ibata_scale` 400
> - **Кроки:** 1–7 — SITL і розрахунок на Python; залізо: 1–12 — стіл без пропів (прошивка, порти, канали, мотори, калібрування, режими, failsafe, OSD, GPS Rescue), 13 — перше зависання в полі, 14 — перше налаштування і бекап
> - **Очікуваний результат:** `diff all` із SITL у репозиторії; лог скрипта арму і failsafe; таблиця каналів; похибка напруги у двох точках; Stage 2 failsafe на записі; лог зависання 60 с і газ зависання в журналі
> - **Критерії зарахування:** арм із моторами 0.07, блок `THROTTLE`, `FAILSAFE`/`BOXFAILSAFE`, потім `ARMSWITCH`; калібрування 112, 230 мА, 351; похибка менше 0.05 В на банку; мА·год у межах 5 %; газ зависання 12–60 %; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** прапорець `ANGLE` у SITL — скрипт не подає FDM; failsafe не дизармить одразу — немає `failsafe_switch_mode = STAGE2`; апарат перевертається на зльоті — порядок або напрямок моторів
> - **Безпека:** пропи знято до пункту 13, перше живлення через «димовловлювач»; калібрування ESC — лише з усіма знятими пропами; перше зависання — трава, нікого ближче 15 м (7″ і більші та X8 — 30 м), пілот за 5 м позаду, 1–1.5 м 60 с; дизарм при крені або обертанні на відриві; посадка при осциляціях, газі вище 60 % або нижче 12 %, гарячому моторі; GPS Rescue — після пункту 13, з тумблера на 30–50 м

### Крок 1. Зібрати SITL, підключити Betaflight App, зберегти початковий конфіг
Крок 1 із 17. Команди й вивід знято на гілці 4.5-maintenance (коміт 7dcc851). Гілка рухається, тому клонуй тег `-b 4.5.5`: у ньому той самий код `src/`, крім номера версії, і SITL назве себе 4.5.5. Для 2025.12 бери `-b 2025.12.5`, розмір ELF буде іншим. Збірка на gcc 13.3 зайняла близько хвилини:

```bash
git clone --depth 1 -b 4.5.5 https://github.com/betaflight/betaflight.git && cd betaflight
make arm_sdk_install        # Makefile перевіряє arm-none-eabi-gcc навіть для SITL
make TARGET=SITL            # -> obj/main/betaflight_SITL.elf
mkdir -p ~/bfsitl && cd ~/bfsitl && ~/betaflight/obj/main/betaflight_SITL.elf
```

**Куди це вводити.** У термінал Linux (Ubuntu або Ubuntu під WSL у Windows), по одному рядку. Для збирання потрібні `git`, `make`, `gcc` і `curl`: `sudo apt install git build-essential curl`. Почни в домашній теці (`cd ~`), бо рядок 4 шукає симулятор там; термінал WSL часто відкривається в теці Windows. Рядок 1 завантажує вихідний код Betaflight у нову теку `betaflight` і переходить у неї. Рядок 2 завантажує в цю теку компілятор ARM; це велике завантаження, воно триває кілька хвилин. Рядок 3 збирає симулятор: той самий код Betaflight, скомпільований як звичайна програма для твого комп'ютера, без плати й без моторів. Рядок 4 створює робочу теку `~/bfsitl` і запускає в ній симулятор; свої налаштування він зберігає там у файлі `eeprom.bin`, як плата зберігає їх у флеш-пам'яті. Ця остання команда не повертає керування: симулятор працює в цьому терміналі, доки не натиснеш Ctrl+C. Залиш його працювати й відкрий другий термінал для наступних команд.

Без ARM-тулчейна `make` зупиняється з `arm-none-eabi-gcc not in the PATH`. Для SITL цей компілятор не використовується, тому вистачає фіктивного скрипта `arm-none-eabi-gcc` у PATH, який друкує `10.3.1`. Я збирав так:

```text
   text	   data	    bss	    dec	    hex	filename
 291764	  16456	  73832	 382052	  5d464	./obj/main/betaflight_SITL.elf
```

**Що це за блок.** Останні рядки, які `make` друкує після успішного збирання, а не те, що треба вводити. Це таблиця розмірів зібраного файлу: `text`, `data` і `bss` — розміри коду та двох видів даних у байтах, `dec` — їхня сума, `hex` — та сама сума в шістнадцятковому вигляді. У тебе числа будуть іншими з іншим компілятором або іншим тегом. Якщо збирання не вдалося, `make` закінчується рядком з `Error` і такої таблиці не друкує.

Офіційний шлях підключення — Betaflight App 2025.12 (вебверсія) через websockify. Увімкни в Options «Enable manual connection mode» і в поле порту впиши `ws://127.0.0.1:6761`:

```bash
pip3 install --user websockify
python3 -m websockify 127.0.0.1:6761 127.0.0.1:5761
```

**Куди це вводити.** У другий термінал, поки симулятор із першого блоку далі працює. Betaflight App працює в браузері, а сторінка в браузері не може відкрити звичайний TCP-порт симулятора 5761. `websockify` — невелика програма-ретранслятор: вона приймає WebSocket-з'єднання браузера на порту 6761 і передає байти далі на порт 5761. Рядок 1 встановлює її один раз; якщо pip відповідає `externally-managed-environment`, спочатку зроби й активуй віртуальне оточення, як у `tools-overview`, і виконай у ньому рядок 1 без `--user` (усередині віртуального оточення pip відхиляє цю опцію). Рядок 2 запускає ретранслятор, і він теж не повертає керування: залиш його працювати, натисни Connect у застосунку, а коли закінчиш, зупини ретранслятор через Ctrl+C.

Міст я перевірив MSP-запитами через websocket: `MSP_API_VERSION` повернув 1.46 (це 4.5; SITL із гілки називає себе 4.5.6), `MSP_FC_VARIANT` — `BTFL`. CLI доступний і без застосунку: надішли `#` у TCP 5761. Насамперед виконай `diff all` і збережи результат. На реальній платі це бекап старого конфігу перед прошиванням.

### Крок 2. Quad X, орієнтація, порти
Кроки 2–3. У SITL `mixer` відповідає `Mixer: QUADX`, `align_board_yaw = 0`. Порти в SITL налаштовуються лише командою `serial` (функція 64 = Serial RX), але послідовного приймача у збірці немає. Тому розподіл UART для ELRS, GPS і VTX відпрацьовуй за таблицею з bf-ports, а перевіряй уже на платі.

### Крок 3. Акселерометр
Крок 9. Калібрування виконується і в SITL, якщо подати в порт 9003 FDM-пакети нерухомого апарата (питома сила в NED (0, 0, −g), кватерніон w = 1) і надіслати `MSP_ACC_CALIBRATION` (205). Я подав невеликий нахил (0.3; −0.2 м/с²), після калібрування `get acc_calibration` показав `-6,5,0,1`. Перші три числа — зміщення, четверте (`calibrationCompleted` = 1) — ознака виконаного калібрування. На платі те саме робить кнопка Calibrate Accelerometer на рівному столі.

### Крок 4. Розрахунок калібрування АКБ
Крок 10, розрахункова частина. Вимірювання робляться на залізі, але формули перевіряєш до цього. Приклад: 6S 1300 мА·год. Мультиметр на XT60 показав 24.42 В, FC — 24.04 В. На столі (мотори стоять, VTX 25 мВт) амперметр показав 0.42 А, FC — 0.19 А. Після польоту з уже виправленим offset в OSD було 905 мА·год, зарядний пристрій залив 1032 мА·год.

Формули скрипта не змінилися у 2025.12 (`sensors/voltage.c`, `sensors/current.c`).

```python
# Betaflight 4.5 battery-sensor calibration (formulas from sensors/voltage.c and sensors/current.c)
# V ~ vbat_scale (linear)      ->  new = old * V_meter / V_fc
# I = 10000*mV/ibata_scale + ibata_offset [mA]   ->  slope ~ 1/scale  ->  new = old * mAh_fc / mAh_charger
def vbat(old, v_meter, v_fc, cells):
    new = round(old * v_meter / v_fc)
    v_after = v_fc * new / old
    return new, v_after, abs(v_after - v_meter) / cells

def ibat_offset(old_offset_ma, i_meter_a, i_fc_a):
    return round(old_offset_ma + (i_meter_a - i_fc_a) * 1000)

def ibat_scale(old, mah_fc, mah_charger):
    new = round(old * mah_fc / mah_charger)
    return new, mah_fc * old / new

new, v_after, err = vbat(110, 24.42, 24.04, 6)
print(f"vbat_scale: 110 -> {new}; FC would show {v_after:.2f} V; error {err*1000:.0f} mV/cell")
print(f"one vbat_scale step = {100/new:.2f} % = {24.42/new/6*1000:.0f} mV/cell on a full 6S")
print(f"ibata_offset: 0 -> {ibat_offset(0, 0.42, 0.19)} mA")
new_i, mah_after = ibat_scale(400, 905, 1032)
print(f"ibata_scale: 400 -> {new_i}; same flight would read {mah_after:.0f} mAh "
      f"({(mah_after/1032-1)*100:+.1f} % vs charger)")
```

**Як запустити і як читати.** Ця невелика програма на Python лише рахує: їй не потрібні ні симулятор, ні плата, тільки Python 3. Збережи блок як `battery_cal.py` у будь-якій теці (у текстовому редакторі на кшталт VS Code або Notepad++, не у Word) і запусти `python3 battery_cal.py` у терміналі, відкритому в цій теці (у Windows `py battery_cal.py`). Вона друкує чотири рядки з блоку нижче. Рядок 1 — новий `vbat_scale` і напруга, яку FC показав би з ним. Рядок 2 — наскільки один крок `vbat_scale` змінює показ; тому невелика похибка лишається. Рядок 3 — новий `ibata_offset`. Рядок 4 — новий `ibata_scale` і те, що той самий політ показав би з ним. Для свого апарата підстав свої числа замість чисел прикладу в рядках під трьома функціями (`24.42` і `1032` стоять там по два рази) і запусти програму знову; результати ти вводиш на столі, у пункті 8 нижче (напруга і струм).

```text
vbat_scale: 110 -> 112; FC would show 24.48 V; error 10 mV/cell
one vbat_scale step = 0.89 % = 36 mV/cell on a full 6S
ibata_offset: 0 -> 230 mA
ibata_scale: 400 -> 351; same flight would read 1031 mAh (-0.1 % vs charger)
```

Строго кажучи, offset теж входить у мА·год: 0.23 А за 6 хвилин від увімкнення до від'єднання — це 23 мА·год. Точна формула 400 × (905 − 23) / (1032 − 23) дає 350 замість 351, різниця 0.3 %. Струм у польоті в десятки разів більший за струм спокою, тому спочатку виставляють offset, потім scale, а контрольний політ перевіряє обидві поправки.

### Крок 5. Режими й арм
Крок 11. Налаштування з чистого `eeprom.bin` одним пакетом CLI:
- ARM на AUX1 (1700–2100)
- ANGLE на AUX2
- режим FAILSAFE (id 27) на AUX3
- протокол PWM (DShot у SITL немає)
Реальний вивід, рядки `Allowed …` прибрано:

```text
# status
GYRO=VIRTUAL, ACC=VIRTUAL, BARO=VIRTUAL
Arming disable flags: RXLOSS ANGLE BOOTGRACE CLI MOTOR_PROTO
# mixer
Mixer: QUADX
# set motor_pwm_protocol = PWM
motor_pwm_protocol set to PWM
# aux 0 0 0 1700 2100 0 0
# aux 1 1 1 1300 2100 0 0
# aux 2 27 2 1700 2100 0 0
# set failsafe_switch_mode = STAGE2
failsafe_switch_mode set to STAGE2
# set craft_name = SCRATCH5
# save
Rebooting
SITL exit code after save: 0
```

**Що це за блок.** Запис одного сеансу CLI, який тобі треба повторити. Рядок, що починається з `# `, — команда: `#` — це запрошення CLI, а вводиш ти лише те, що після нього. Рядки без нього — відповіді симулятора; `status` друкує більше рядків, ніж два залишені тут. Вводь команди у вкладці CLI в Betaflight App, по одній у рядку. `status` і `mixer` лише друкують, решта змінюють налаштування. Рядок `aux` читається так: номер слота, id режиму (0 — ARM, 1 — ANGLE, 27 — FAILSAFE), канал AUX, рахуючи з 0, початок і кінець діапазону в мкс і ще два поля, залишені рівними 0. `save` записує налаштування в `eeprom.bin` і перезавантажує; у SITL перезавантаження завершує програму, тому запусти симулятор знову рядком 4 першого блоку кроку 1 і знову натисни Connect. Останній рядок, `SITL exit code after save`, — не вивід CLI: його додав скрипт, який записував цей сеанс.

П'ять прапорців блокування — п'ять причин, через які апарат не армиться:
- немає RC
- невідомий горизонт
- не минув час завантаження
- відкрито CLI
- не вибрано протокол моторів
Кожен наступний крок знімає свій прапорець.

### Крок 6. Арм і failsafe за тумблером
Крок 12. Скрипт запускає SITL і робить три речі: шле RC-пакети (`double` timestamp + 16 × `uint16`) на UDP 9004, подає FDM нерухомого апарата на 9003 і читає виходи моторів із 9002. Прапорці арму він бере з `MSP_STATUS_EX` (150) через TCP 5761:

Скрипт і вивід знято на 4.5-maintenance; у 2025.12 останній прапорець називається `ARM_SWITCH` і стоїть на біті 28, на бітах 25–27 — `FLIP_SWITCH`, `ALT_HOLD_SW`, `POS_HOLD_SW`, тому таблицю `NAMES` для 2025.12 потрібно доповнити.

```python
# Betaflight SITL: arming + failsafe check over MSP (TCP 5761) with RC over UDP 9004
import socket, struct, subprocess, threading, time, sys
NAMES=("NOGYRO FAILSAFE RXLOSS NOT_DISARMED BOXFAILSAFE RUNAWAY CRASH THROTTLE ANGLE BOOTGRACE NOPREARM LOAD "
       "CALIB CLI CMS BST MSP PARALYZE GPS RESCUE_SW DSHOT_TELEM REBOOT_REQD DSHOT_BBANG NO_ACC_CAL "
       "MOTOR_PROTO ARMSWITCH").split()   # fc/runtime_config.c, armingDisableFlagNames[]
sitl=subprocess.Popen([sys.argv[1]],cwd=sys.argv[2],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(2)
rc=[1500,1500,1000,1500]+[1000]*12   # AETR + AUX1..12, throttle low, arm switch low
sending=True; t0=time.time()
def rc_thread():
    u=socket.socket(socket.AF_INET,socket.SOCK_DGRAM)
    while True:
        if sending: u.sendto(struct.pack('<d16H',time.time()-t0,*rc),('127.0.0.1',9004))
        time.sleep(0.02)
threading.Thread(target=rc_thread,daemon=True).start()
def fdm_thread():  # stationary, level airframe on the ground: NED specific force (0,0,-g), quaternion w=1
    u=socket.socket(socket.AF_INET,socket.SOCK_DGRAM)
    while True:
        u.sendto(struct.pack('<d3d3d4d3d3dd',time.time()-t0,0,0,0,0,0,-9.80665,1,0,0,0,0,0,0,0,0,0,101325),('127.0.0.1',9003))
        time.sleep(0.002)
threading.Thread(target=fdm_thread,daemon=True).start()
motors=[0,0,0,0]
def pwm_thread():  # SITL sends motor outputs (0..1) to the simulator port 9002
    u=socket.socket(socket.AF_INET,socket.SOCK_DGRAM); u.bind(('127.0.0.1',9002))
    while True:
        d=u.recv(64); motors[:]=struct.unpack('<4f',d[:16])
threading.Thread(target=pwm_thread,daemon=True).start()
m=socket.create_connection(('127.0.0.1',5761)); m.settimeout(1)
def msp(cmd):
    m.sendall(b'$M<'+bytes([0,cmd,cmd])); buf=b''
    while True:
        buf+=m.recv(4096)
        while True:
            i=buf.find(b'$M>')
            if i<0 or len(buf)<i+6 or len(buf)<i+6+buf[i+3]: break
            n=buf[i+3]; c=buf[i+4]; payload=buf[i+5:i+5+n]; buf=buf[i+6+n:]
            if c==cmd: return payload
def status():
    p=msp(150); fm=struct.unpack_from('<I',p,6)[0]; bc=p[15]; o=16+bc
    flags=struct.unpack_from('<I',p,o+1)[0]
    return fm&1, [NAMES[b] for b in range(26) if flags>>b&1]
def show(tag): a,f=status(); print(f"t={time.time()-t0:5.1f}s {tag:34s} armed={a} motors={[round(x,3) for x in motors]} disable={f}")
time.sleep(1); show("boot: RC + FDM, arm switch low")
time.sleep(3); show("after gyro calibration")
rc[2]=1300; rc[4]=1800; time.sleep(0.5); show("arm attempt, throttle 1300")
rc[4]=1000; rc[2]=1000; time.sleep(0.3); rc[4]=1800; time.sleep(0.5); show("arm, throttle 1000 (idle)")
rc[2]=1400; time.sleep(0.5); show("throttle 1400")
rc[6]=1800; time.sleep(0.1); show("FAILSAFE switch on, 0.1 s")
time.sleep(1.0); show("FAILSAFE switch on, 1.1 s")
rc[6]=1000; rc[2]=1000; time.sleep(0.5); show("switch off, arm switch still high")
rc[4]=1000; time.sleep(0.5); show("arm switch low")
rc[4]=1800; time.sleep(0.5); show("re-arm")
sitl.terminate()
```

**Як запустити і як читати.** Ця програма на Python грає для симулятора роль пульта пілота й самого апарата: вона сама запускає SITL, подає йому положення стіків і тумблерів та друкує, що робить симульований польотний контролер. Вона спілкується лише з цим симулятором на твоєму комп'ютері (адреса `127.0.0.1`), тож ніщо справжнє розкрутитися не може; та сама перевірка на залізі — пункт 10 нижче, зі знятими пропами. Збережи блок як `arm_check.py` у будь-якій теці (у текстовому редакторі на кшталт VS Code або Notepad++, не у Word); потрібен лише Python 3. Спочатку натисни Disconnect у застосунку й зупини свій симулятор через Ctrl+C у його терміналі: програма запускає власну копію, а дві копії не можуть ділити ті самі порти. Потім запусти `python3 arm_check.py ~/betaflight/obj/main/betaflight_SITL.elf ~/bfsitl`: перший аргумент — симулятор, зібраний у кроці 1, другий — тека з `eeprom.bin`, збереженим у кроці 5. Вона працює близько 10 секунд і друкує 10 рядків із блоку нижче. У кожному рядку: час від старту, що програма щойно зробила, `armed` (1 означає заармлений: моторам дозволено крутитися), чотири виходи моторів за шкалою від 0 до 1 і `disable` — список причин, які в цей момент забороняють армінг.

```text
t=  1.0s boot: RC + FDM, arm switch low     armed=0 motors=[0.0, 0.0, 0.0, 0.0] disable=['BOOTGRACE']
t=  4.0s after gyro calibration             armed=0 motors=[0.0, 0.0, 0.0, 0.0] disable=[]
t=  4.5s arm attempt, throttle 1300         armed=0 motors=[0.0, 0.0, 0.0, 0.0] disable=['THROTTLE', 'ARMSWITCH']
t=  5.4s arm, throttle 1000 (idle)          armed=1 motors=[0.07, 0.07, 0.07, 0.07] disable=[]
t=  5.9s throttle 1400                      armed=1 motors=[0.412, 0.412, 0.412, 0.412] disable=[]
t=  6.0s FAILSAFE switch on, 0.1 s          armed=0 motors=[0.0, 0.0, 0.0, 0.0] disable=['FAILSAFE', 'RXLOSS', 'BOXFAILSAFE', 'ARMSWITCH']
t=  7.0s FAILSAFE switch on, 1.1 s          armed=0 motors=[0.0, 0.0, 0.0, 0.0] disable=['FAILSAFE', 'RXLOSS', 'BOXFAILSAFE', 'ARMSWITCH']
t=  7.5s switch off, arm switch still high  armed=0 motors=[0.0, 0.0, 0.0, 0.0] disable=['ARMSWITCH']
t=  8.1s arm switch low                     armed=0 motors=[0.0, 0.0, 0.0, 0.0] disable=[]
t=  8.6s re-arm                             armed=1 motors=[0.07, 0.07, 0.07, 0.07] disable=[]
```

Що видно у виводі:
- Без FDM висить прапорець `ANGLE`: горизонт не оцінено. З FDM він зникає, `BOOTGRACE` іде через 3–4 с. На залізі той самий прапорець ставить нахил: `isUpright()` у `flight/imu.c` вимагає оцінений горизонт **і** нахил менше `small_angle` (25° типово, 0–180). Прапорець не ставиться, поки ввімкнено FLIP OVER AFTER CRASH.
- Газ 1300 при армі дає `THROTTLE`: армити можна лише при газі нижче `min_check` (1050).
- Холостий хід 0.07 — це `min_throttle` 1070 у шкалі 1000–2000 (SITL 4.5 з протоколом PWM; у 2025.12 `min_throttle` немає, холостий хід задає `motor_idle`). При газі 1400 вихід 0.412 = 0.07 + 0.93 × (1400 − 1050) / (2000 − 1050).
- З `failsafe_switch_mode = STAGE2` тумблер одразу запускає Stage 2. Процедура типово `DROP`, тому через 0.1 с арм знято. Прапорець `ARMSWITCH` (у 2025.12 — `ARM_SWITCH`) не дає переармитися, поки тумблер арму не опущено. Це захист від випадкового рестарту моторів після відновлення зв'язку.

### Крок 7. Перше налаштування і бекап
Кроки 16–17. Фільтри й PID типово годяться для першого зависання. Без фізичної моделі SITL їх не перевірить, вони налаштовуються за логом (bf-filters, bf-pid). `diff all` із SITL містить лише те, що ти змінив:

```text
# name: SCRATCH5
feature -GPS
feature -TELEMETRY
aux 0 0 0 1700 2100 0 0
aux 1 1 1 1300 2100 0 0
aux 2 27 2 1700 2100 0 0
set motor_pwm_protocol = PWM
set failsafe_switch_mode = STAGE2
set craft_name = SCRATCH5
```

**Що це за блок.** Те, що симулятор відповідає на `diff all`, введену в CLI: по одній команді CLI в рядку, лише для налаштувань, які відрізняються від типових. Програма з кроку 6 зупинила свою копію симулятора, тому спочатку знову запусти свою, як у кроці 1, і перепідключи застосунок. Твій вивід довший: у ньому є ще рядки-коментарі, що починаються з `#`, і службові рядки на кшталт `batch start`. Три рядки `aux` і три рядки `set` — ті, що введені в кроці 5; рядок `feature -ІМ'Я` вимикає функцію. Скопіюй увесь текст із вікна CLI у звичайний текстовий файл, наприклад `sitl-scratch.txt`, і закоміть його у свій репозиторій: цього вимагає картка лабораторної.

Перевірка відновлення: видали `eeprom.bin`, встав diff у CLI нового SITL (`batch start`, `defaults nosave`, команди, `save`) і знову зроби `diff all`. У мене рядки `set`/`aux`/`feature` збіглися повністю. Саме так ти відновиш апарат після перепрошивання.

### Перехід на реальне залізо
Пропи знято до пункту 13. Перше ввімкнення після паяння — через smoke stopper. Перед підключенням АКБ мультиметр між + і − має показувати не менше сотень Ом.

**1. Прошивка (крок 1).** `diff all` старої прошивки — у файл. У Betaflight App: target плати, Cloud Build з опціями під цей апарат (CRSF, DShot, OSD SD або HD, GPS, магнітометр якщо є, протокол VTX), Full chip erase (bf-intro; там само чек-лист переходу з 4.5).

**2. Орієнтація і порти (кроки 2–3).** На вкладці Setup нахили апарат: модель має повторювати рух. Якщо плату повернуто, вистав `align_board_yaw`. На Ports:
- UART приймача → Serial Rx
- GPS (якщо є) → GPS
- VTX → Peripherals: SmartAudio або Tramp для аналога, MSP + `osd_displayport_device = MSP` для HD (bf-ports, link-vtx)

**3. Приймач і канали (кроки 4–5).** Receiver: Serial, `serialrx_provider = CRSF`. Bind ELRS — binding phrase, мажорні версії ELRS на TX і RX збігаються (4.x з 4.x; 3.x і 4.x між собою не зв'язуються). Вбудований SPI-приймач під Betaflight 2025.12 — це ELRS 3: для модуля на 4.x потрібен окремий приймач на UART (link-elrs). Пульт: `map AETR1234`. CRSF у Betaflight дає 988–2012 мкс (`rx/crsf.c`: 172 → 988, 1811 → 2012). Заповни таблицю каналів:

| Перевірка | Норма |
|---|---|
| Крен вправо / тангаж уперед / газ угору / рискання вправо | відповідний канал зростає |
| Центр крену, тангажу, рискання | 1500 ± 5 |
| Газ унизу | нижче `min_check` = 1050 (інакше прапорець `THROTTLE`) |
| Газ угорі | вище `max_check` = 1900 |
| Тумблери AUX | кожне положення не ближче 50 мкс до межі діапазону режиму |

**4. Протокол (крок 6).** `motor_pwm_protocol = DSHOT600` або `DSHOT300` (вибір за частотою PID — f-motors-esc). Для Bluejay, BLHeli_32 і AM32: `dshot_bidir = ON`, `motor_poles = 14` — це основа RPM-фільтра. У Motors перевір, що в усіх чотирьох моторів немає помилок телеметрії.

**5. Порядок і напрямок (крок 7).** Підключи АКБ, вкладка Motors → «I understand the risks». По черзі підніми кожен повзунок до ~1100 і познач, який мотор крутиться і в який бік (смужка скотчу на дзвоні). Роз'єм АКБ тримай під рукою: якщо завис застосунок або USB, мотори лишаються на останньому значенні повзунка (таймауту в прошивці немає), і зупинить їх лише від'єднання АКБ. Приклад: повзунок 1 крутить передній правий, повзунок 2 — задній правий, 3 і 4 на місці. Отже, пад M2 підключено до заднього правого, а M1 — до переднього правого: `set motor_output_reordering = 1,0,2,3,4,5,6,7` або діалог Reorder motors. Якщо мотор 3 крутиться CW замість CCW: діалог Motor direction або в CLI `dshotprog 2 8 12`. Якщо стало гірше — `dshotprog 2 7 12`. Повтори перевірку всіх чотирьох і збережи (`save`).

**6. Калібрування ESC (крок 8, лише PWM/OneShot/Multishot).** АКБ від'єднано, тест моторів увімкнено, майстер-повзунок на 2000. Ще раз перевір, що всі пропи знято: якщо калібрування не пройде, мотори закрутяться на повному газі. Підключи АКБ. Після сигналу «максимум» опусти повзунок на 1000, дочекайся підтвердження і від'єднай АКБ. Перевірка: усі мотори рушають з одного значення повзунка (різниця ≤ 10 мкс). DShot-ESC не калібрують.

**7. Акселерометр (крок 9).** Calibrate Accelerometer на рівному столі. Прапорець `ANGLE` зникає в `status`, коли апарат стоїть рівно.

**8. Напруга і струм (крок 10).** Power & Battery: `battery_meter = ADC`, `current_meter = ADC`, `bat_capacity = 1300`. Напруга — мультиметр на XT60, FC — рядок `Voltage:` у `status`. Порахуй `vbat_scale` за кроком 4 і повтори перевірку на банці в storage (≈ 3.85 В на елемент): похибка менше 50 мВ на банку в обох точках. Струм спокою — амперметр послідовно з АКБ (діапазон 10 А) → `ibata_offset`. Потім політ із витратою 50–70 % ємності (650–900 мА·год), від'єднати АКБ одразу після посадки, зарядити з балансуванням до кінця → `ibata_scale` за мА·год. Контрольний політ: розбіжність із зарядним пристроєм менше 5 %. Кількість банок прошивка вгадує під час підключення АКБ: `V / vbat_max_cell_voltage + 1` з відкиданням дробової частини (`sensors/battery.c`, не більше 8). При 4.30 В/банку типово це ламається на HV-LiPo (4S по 4.35 В = 17.4 В → «5S») і на сильно розрядженій 6S (21.0 В → «5S»); тоді `force_battery_cell_count = 6` (0 — авто). `vbat_detect_cell_voltage` = 300 (3.00 В) — нижче акумулятор вважається непідключеним; `vbat_full_cell_voltage` = 410 — нижче до першого арму OSD показує `BATT < FULL`. Для Li-Ion корисні `use_cbat_alerts = ON` і `cbat_alert_percent` (типово 10): попередження за витраченою ємністю `bat_capacity`, а не за напругою, яка в Li-Ion під навантаженням просідає завчасно. `vbat_cutoff_percent` (типово 100 = вимк.): при критичній напрузі газ за 10 с плавно обмежується до цього відсотка (`batteryUpdateLVC()`, `fc/rc.c`); 100 залишає газ повністю пілотові.

**9. Режими (крок 11).** Встав `aux` із SITL, на вкладці Modes перевір, що тумблери підсвічують ARM, ANGLE і FAILSAFE. Для 5″ корисні BEEPER і FLIP OVER AFTER CRASH (bf-modes-osd).

**10. Failsafe на столі (крок 12).** Пропи знято, АКБ підключено. Заарм і вимкни TX-модуль у меню пульта. Спочатку тримається Stage 1 (`failsafe_delay` = 15, 1.5 с), потім Stage 2: при `DROP` арм знімається, в OSD — `FAILSAFE`. Повтори тест тумблером. Запиши Stage 2 на відео OSD або в Blackbox (bf-failsafe).

**11. OSD і відео (крок 13).** Мінімум елементів: середня напруга на банку, мА·год, LQ/RSSI, режим, таймер, попередження. VTX на столі — 25 мВт і лише з антеною (link-vtx).

**12. GPS Rescue, якщо стоїть GPS (крок 14).** `gps_provider = UBLOX`, 5 Гц і вище. Типові значення конфігурації модуля (`pg/gps.c`): `gps_auto_config = ON` (FC сам налаштовує u-blox при кожному старті; при OFF усі налаштування нижче не надсилаються), `gps_update_rate_hz` = 10, `gps_ublox_flight_model = AIRBORNE_4G`, `gps_ublox_use_galileo = OFF`, `gps_sbas_mode = NONE` (AUTO, EGNOS, WAAS, MSAS, GAGAN, NONE), `gps_set_home_point_once = OFF`. Для M8/M10: `gps_ublox_use_galileo = ON` (більше супутників — швидший fix), `gps_sbas_mode = AUTO` або своя регіональна система (у Європі — `EGNOS`). При NONE прошивка вимикає SBAS у модулі. Докладно — bf-gps-setup. Типові значення у 2025.12 (`pg/gps_rescue_multirotor.c`, `pg/autopilot_multirotor.c`; ті самі числа, що в 4.5): `gps_rescue_min_sats` = 8 (документація радить 10), `gps_rescue_min_start_dist` = 15 м, `gps_rescue_alt_mode = MAX_ALT`, `gps_rescue_initial_climb` = 10 м, `gps_rescue_return_alt` = 30 м, `gps_rescue_ground_speed` = 750 см/с, `ap_hover_throttle` = 1275 (до 2025.12 — `gps_rescue_throttle_hover`), `gps_rescue_sanity_checks = RESCUE_SANITY_FS_ONLY`, `gps_rescue_allow_arming_without_fix = OFF`. Без підтвердженої точки дому не армити: при реальному failsafe апарат упаде. `failsafe_procedure = GPS-RESCUE` вмикай лише після пункту 13, коли `ap_hover_throttle` взято з логу. Перші тести — тумблером із `failsafe_switch_mode = STAGE1` над травою, на 30–50 м, і лише після тесту на столі (пункт 10): етапи, умови майданчика і коли переривати — у `f-safety` («Перевірка failsafe: чотири етапи»). Спочатку постав газу в Stage 1 Hold (`rxfail 3 h`): типово тумблер скидає газ у нуль на весь `failsafe_delay`, це до 11 м падіння за 1.5 с (`bf-failsafe`, крок 4). Відпущений тумблер припиняє повернення одразу; після справжньої втрати зв'язку потрібні відновлений сигнал і стік, відхилений щонайменше на 30 %, а доти тумблери режимів і арму не діють.

**13. Передпольотна перевірка й перше зависання (крок 15) — пропи ставляться тут.** Перед вильотом:
- пропи стоять за схемою props in і затягнуті;
- АКБ на ремені, антени далеко від пропів;
- `status` без прапорців, крім `ARM_SWITCH` (у 4.5 — `ARMSWITCH`);
- в OSD напруга 4.15–4.20 В на банку;
- Blackbox стерто, режим ANGLE.

Майданчик: трава, 10 × 10 м вільно, нікого ближче 15 м (7″ і більші та X8 — 30 м), пілот за 5 м позаду апарата. Першого разу лети в прямій видимості, без окулярів. Арм → плавно газ до відриву → зависання на 1–1.5 м 60 с → посадка → дизарм. **Негайний дизарм**, якщо під час відриву апарат кренить або крутиться на місці: це порядок або напрямок моторів, а не PID. Саджай і розбирайся, якщо:
- чути або видно осциляції;
- газ зависання вище 60 % або нижче 12 %;
- в ANGLE без стіків апарат зносить більше ніж на 1 м за 5 с у штиль (підправ трим акселерометра);
- під навантаженням напруга нижче 3.5 В на банку;
- LQ упав або зникло відео;
- після 60 с мотор гарячий: палець не тримається 5 с.

Запиши газ зависання: `rcCommand[3]` у Blackbox Explorer, медіана за 60 с. Це значення йде в `ap_hover_throttle` (діапазон 1100–1700; у 4.5 — `gps_rescue_throttle_hover`).

**14. Перше налаштування і бекап (кроки 16–17).** Спектр гіроскопа з логу зависання → фільтри й RPM-фільтр (bf-filters, bf-rpm-filter). Потім повзунки PID (bf-pid). Після кожної зміни — `diff all` з датою і версією у файлі та в git.

Самоперевірка: лабораторну виконано, коли:
- **SITL**: зібрано Betaflight SITL (лабораторну знято на 4.5-maintenance). У твоєму репозиторії лежить `diff all` з `aux` для ARM, ANGLE і FAILSAFE та `failsafe_switch_mode`; його рядки `set`/`aux`/`feature` збігаються з кроком 7. Лог скрипта показує ту саму послідовність, що в кроці 6: арм (`armed=1`, мотори 0.07), блокування `THROTTLE`, спрацювання `FAILSAFE`/`BOXFAILSAFE` і блокування `ARMSWITCH` (у 2025.12 — `ARM_SWITCH`) після failsafe. Відновлення diff у чистий SITL перевірено: повторний `diff all` збігся з початковим. Розрахунок `vbat_scale`, `ibata_offset` та `ibata_scale` виконано за формулами з вихідного коду, і на даних прикладу він дає 112, 230 мА і 351.
- **Залізо**: таблицю каналів заповнено, порядок і напрямок моторів відповідають `QUADX`, для PWM-ESC виконано калібрування. Похибка напруги менше 0.05 В на банку у двох точках, мА·год FC у межах 5 % від зарядного пристрою. Stage 2 failsafe записано. Збережено Blackbox 60-секундного зависання і `diff all` з реального апарата; газ зависання (медіана `rcCommand[3]`) записано в журнал апарата, і він лежить між 12 і 60 %.

**Еталон для самоперевірки.** SITL-частина правильна, якщо рядки логу збігаються з кроком 6 за змістом:
- спроба арму з газом 1300 — `armed=0` і `['THROTTLE', 'ARMSWITCH']`
- газ 1400 в армі — вихід 0.412
- тумблер FAILSAFE — `armed=0` уже через 0.1 с
- після нього арм можливий лише через опущений тумблер
Залишився прапорець `ANGLE` і арму немає взагалі — скрипт не подає FDM, горизонт не оцінено. Failsafe не зняв арм одразу — у конфігу не `failsafe_switch_mode = STAGE2`. У розрахунку АКБ `ibata_scale` 350 замість 351 — не помилка: це точна формула з урахуванням offset (різниця 0.3 %). На залізі газ зависання типового 5″ на 6S — 20–35 %; значення поза 12–60 % означає проблему з гвинтомоторною групою або вагою, а не з налаштуванням.

## diagnostics
- **Симптом:** `make TARGET=SITL` зупиняється з `arm-none-eabi-gcc not in the PATH`
  - Можлива причина: `mk/tools.mk` перевіряє ARM-тулчейн для будь-якого target.
  - Що зробити: `make arm_sdk_install` або фіктивний скрипт `arm-none-eabi-gcc` у PATH, що друкує потрібну версію (10.3.1).
- **Симптом:** Betaflight App або CLI бачать не Betaflight, а INAV (`MSP_FC_VARIANT` = `INAV`)
  - Можлива причина: на тій самій машині запущено INAV SITL, він займає ті самі TCP 5760–5761.
  - Що зробити: закрити його або запустити Betaflight SITL в окремому мережевому просторі (`unshare -n`, підняти `lo`).
- **Симптом:** у SITL арм не проходить із прапорцем `ANGLE`
  - Можлива причина: немає FDM-даних, горизонт не оцінено (`isUpright()` вимагає `attitudeIsEstablished`).
  - Що зробити: подавати FDM нерухомого апарата на UDP 9003 або підключити симулятор.
- **Симптом:** RC-потік зупинено, а `RXLOSS` не з'являється
  - Можлива причина: у SITL статус кадру завжди «отримано» після першого пакета.
  - Що зробити: перевіряти failsafe режимом FAILSAFE на тумблері, втрату зв'язку — лише на залізі.
- **Симптом:** під час першого відриву апарат перевертається або крутиться на місці
  - Можлива причина: мотори не в порядку `QUADX`, хибний напрямок або `yaw_motors_reversed` не збігається з пропами.
  - Що зробити: зняти пропи, тест на вкладці Motors, `motor_output_reordering`, `dshotprog`/Motor direction.
  - Наслідки: зламані пропи, рама, іноді ESC; на столі це ловиться за 5 хвилин.
- **Симптом:** після `dshotprog` напрямок не змінився
  - Можлива причина: протокол не DShot, апарат заармлений або не надіслано команду 12.
  - Що зробити: DShot, дизарм, `dshotprog <i> 8 12`, перепідключити АКБ і перевірити.
- **Симптом:** напруга в OSD відрізняється від мультиметра на 0.3–1 В
  - Можлива причина: `vbat_scale` від іншої плати або виправлено не в той бік.
  - Що зробити: new = old × V_мультиметр / V_FC; при збільшенні scale показання зростає.
- **Симптом:** мА·год в OSD на 10–30 % менше, ніж заливає зарядний пристрій
  - Можлива причина: `ibata_scale` завищено (струм обернено пропорційний scale).
  - Що зробити: new = old × мА·год_FC / мА·год_зарядки, контрольний політ.
- **Симптом:** PWM-ESC: один мотор стартує пізніше за решту
  - Можлива причина: ESC не відкалібровано за 1000/2000 мкс.
  - Що зробити: калібрування майстер-повзунком без пропів; перейти на DShot, якщо ESC підтримує.
- **Симптом:** після реального failsafe GPS Rescue знімає арм і апарат падає
  - Можлива причина: не було точки дому, мало супутників або `ap_hover_throttle` (до 2025.12 — `gps_rescue_throttle_hover`) замалий.
  - Що зробити: армити лише з домом, газ зависання з логу, тести тумблером зі `STAGE1` на малій дистанції.

## checklist
- SITL зібрано, початковий `diff all` збережено
- Quad X, орієнтацію, порти й канали перевірено, таблицю каналів заповнено
- Протокол DShot, порядок і напрямок моторів перевірено без пропів; PWM-ESC відкалібровано
- `vbat_scale`, `ibata_offset`, `ibata_scale` розраховано й перевірено мультиметром і зарядним пристроєм
- ARM, ANGLE, FAILSAFE на тумблерах; failsafe перевірено в SITL і на столі
- OSD показує напругу на банку, мА·год, LQ; GPS Rescue налаштовано, якщо є GPS
- Перше зависання 60 с із Blackbox, газ зависання записано
- `diff all` з реального апарата і лог збережено, відновлення перевірено

## references
- Betaflight voltage.c (формула vbat_scale), гілка 4.5-maintenance | https://github.com/betaflight/betaflight/blob/4.5-maintenance/src/main/sensors/voltage.c | primary | A
- Betaflight current.c (формула ibata_scale, ibata_offset) | https://github.com/betaflight/betaflight/blob/4.5-maintenance/src/main/sensors/current.c | primary | A
- Betaflight dshot_command.h (команди DShot 7, 8, 12, 20, 21) | https://github.com/betaflight/betaflight/blob/4.5-maintenance/src/main/drivers/dshot_command.h | primary | A
- Betaflight SITL README | https://github.com/betaflight/betaflight/blob/4.5-maintenance/src/main/target/SITL/README.md | primary | A
- Betaflight SITL (збірка, websockify, Betaflight App) | https://betaflight.com/docs/development/SITL | primary | A
- Betaflight Power & Battery tab | https://betaflight.com/docs/wiki/app/power-tab | primary | A
- Betaflight Battery (одиниці amperage_meter_scale, offset) | https://betaflight.com/docs/wiki/guides/current/Battery | primary | A
- Betaflight Motors tab | https://betaflight.com/docs/wiki/app/motors-tab | primary | A
- Betaflight GPS Rescue (4.4 and later) | https://betaflight.com/docs/wiki/guides/current/GPS-Rescue | primary | A
- Betaflight Configurator: діалог Motor direction (команди 7/8 + 12) | https://github.com/betaflight/betaflight-configurator/blob/master/src/composables/motors/escDshotDirection/EscDshotDirectionMotorDriver.ts | primary | A

## notes
GPS Rescue: вихідний код (`pg/gps_rescue.c` у 4.5, `pg/gps_rescue_multirotor.c` у 2025.12.5) задає `minStartDistM = 15` (діапазон 10–30); поточна сторінка документації значення за замовчуванням не називає, тож посібник з іншим числом застарів. Вір вихідному коду своєї прошивки: `get gps_rescue_min_start_dist`.

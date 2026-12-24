---
id: bf-hd-osd-video
title: "Цифрове відео на Betaflight: DJI, Walksnail, HDZero — підключення, OSD і налаштування"
level: L2
readingTime: 50 хв
firmware: Betaflight 2025.12 (звірено з 2025.12.5); лабораторну знято на вихідному коді 4.5.x (гілка 4.5-maintenance, 7dcc851; version.h 4.5.6, останній випуск 4.5.5) · INAV 9.1 (звірено з 9.1.0) · ArduPilot 4.7 (звірено з 4.7.3)
status: published
added: 2026-11-14
tags:
  - цифрове відео
  - HD OSD
  - MSP DisplayPort
  - DJI
  - Walksnail
  - HDZero
related:
  - link-digital-video
  - link-vtx
  - bf-modes-osd
  - bf-ports
  - bf-cli
  - el-power-design
  - bf-setup-scratch
  - inav-setup-scratch
  - ap-setup-scratch
  - bf-custom
next: []
source: i18n/en/content/betaflight/bf-hd-osd-video.md
source_hash: 6e35e944357a
---

## summary
Огляд чотирьох сімейств цифрового відео — у `link-digital-video`, VTX-таблиці аналога — у `link-vtx`. Тут — як підключити конкретний повітряний модуль до польотного контролера Betaflight 2025.12, щоб він не згорів, OSD з'явився в окулярах, а запис і потужність були налаштовані. Для DJI (O3, O4, старі Air Unit і Vista), Walksnail Avatar і HDZero: живлення, розведення, маска порту, `osd_displayport_device`, `vcd_video_system`, канва, шрифти і завантажувальний логотип (аналог і HD), сторона окулярів, порядок увімкнення, нагрівання, запис, потужність, затримка й аналоги в INAV і ArduPilot. Лабораторна — Python-калькулятор за логікою прошивки (маски портів, перевірка `isSerialConfigValid()`, перенесення елементів OSD між канвами за `osd.h`), потім стіл: продзвонювання, вентилятор, лінк, OSD, запис.

## theory
### Хто що робить
У цифровій системі OSD малюють окуляри. Польотний контролер лише повідомляє, який символ і в якій клітинці сітки намалювати: команди MSP DisplayPort (`MSP_DP_WRITE_STRING`, `MSP_DP_DRAW_SCREEN`, heartbeat) ідуть по одному UART. По тому самому UART повітряний модуль може керувати VTX за MSP (канал, потужність, pit mode) і повідомляє польотному контролеру розмір своєї сітки — канви. Тому для HD-відео потрібні три речі: правильне розведення UART, правильна маска функцій порту і HD-режим OSD. Якщо бракує хоча б однієї, виходить головне питання форумів: відео є, OSD немає.

### Три системи: живлення і проводи
Цифри взято з документації виробників (посилання в references). Живлення — головне, що відрізняє моделі всередині однієї системи.

| Система / модель | Живлення за специфікацією | Звідки брати | UART (провід модуля → пад FC) | RC з окулярів | Затримка (заявлено) |
|---|---|---|---|---|---|
| DJI FPV Air Unit (2019) | 7.4–17.6 В, 4–9 Вт | VBAT 2S–4S | MSP по UART | DJI-пульт → S.Bus | < 28 мс 720p/120 |
| Caddx Vista | 7.4–26.4 В | VBAT 2S–6S | як в Air Unit | те саме | 21–28 мс 720p/120 |
| DJI O3 Air Unit | 7.4–26.4 В (2S–6S) | VBAT або BEC | білий UART_RX → TX, сірий UART_TX → RX, чорний і коричневий — землі | жовтий DJI HDL/S.Bus → S.Bus-пад | < 28 мс 810p/120 (Goggles V2), 30 мс 1080p/100 (Goggles 2) |
| DJI O4 Air Unit | 3.7–13.2 В, BEC ≥ 10 Вт | лише BEC (5 В/2 А) | ті самі кольори | те саме | від 20 мс 1080p/100 (Goggles 3) |
| DJI O4 Air Unit Pro | 7.4–26.4 В, BEC ≥ 13.5 Вт | VBAT або BEC 9 В/1.5 А | ті самі кольори | те саме | від 15 мс 1080p/100 (Goggles 3) |
| Walksnail Avatar HD Pro | 6–25.2 В | VBAT (6S — з конденсатором 50 В/47 мкФ) | RX модуля → TX, TX модуля → RX | немає, окремий приймач | у середньому 22 мс |
| Walksnail Avatar Mini V3 | 3.1–13 В (1–3S) | 4S і вище — лише через BEC | те саме | немає | у середньому 22 мс |
| HDZero Race V3 | 4–12 В, 5–6 Вт | BEC 5–12 В | білий TX → RX, жовтий RX → TX | немає | модель: ≈ 3 мс + період кадру (14 мс за 90 к/с) |
| HDZero Freestyle V2 | 7–25 В, 6–15 Вт | BEC рекомендовано | жовтий RX → TX, білий TX → RX | немає | те саме |

Правила, що випливають із таблиці:
- Модуль із верхньою межею 13 В від 4S напряму не живити: у зарядженого 3S LiHV 13.05 В, у 4S 16.8 В. HDZero прямо пише, що, крім Freestyle другої партії і новіших, їхні VTX не розраховані на 6S VBAT, і рекомендує BEC: він гасить сплески напруги, які вбивають VTX. Пад «10V/12V HD» на польотному контролері зазвичай підходить для будь-якого модуля з таблиці, але його струм треба звірити з 13.5 Вт O4 Pro і 15 Вт Freestyle V2. Розрахунок гілки — у `el-power-design`.
- TX↔RX завжди навхрест, логіка 3.3 В. У DJI два проводи землі: силова і сигнальна. Обидві йдуть на польотний контролер.
- Керування з окулярів є лише в DJI. Жовтий провід S.Bus підключається на S.Bus-пад польотного контролера, `serialrx_provider = SBUS`, на F4 — пад з інвертором (`bf-ports`). Якщо керування йде по ELRS, жовтий провід не підключають, а приймач ставлять на свій UART із CRSF.
- SoftSerial для DisplayPort не годиться: HDZero це прямо забороняє, а Betaflight вирізає MSP із SoftSerial-портів під час перевірки конфігу (див. нижче).

{{diagram:bf-hd-wiring|Розібраний приклад: ELRS на UART1, повітряний модуль на UART4 з маскою 131073 = MSP + VTX_MSP; живлення модуля за його специфікацією — від VBAT або лише від BEC.}}

### Сторона Betaflight: маска порту
Вкладка Ports зберігає для кожного порту рядок `serial <id> <маска> <msp_baud> <gps_baud> <telemetry_baud> <blackbox_baud>` (`id`: 0 = UART1 … 9 = UART10, 20 = USB VCP, 30/31 = SoftSerial, 40 = LPUART1). Маска — сума бітів `serialPortFunction_e` з `io/serial.h`. Для відео важливі чотири біти: MSP = 1, VTX SmartAudio = 2048, VTX Tramp = 8192, **VTX_MSP = 131072** (`1 << 17`). Пункт Peripherals «VTX (MSP + Displayport)» разом з увімкненим MSP дає маску **131073**. Значення 131072 з аудиту курсу за вихідним кодом (4.5 і 2025.12) підтверджено, але це один біт VTX_MSP. На порту має стояти 131073.

Що прошивка робить із маскою під час завантаження (`io/serial.c`, `config/config.c`; логіка однакова в 4.5 і 2025.12):
1. `isSerialConfigValid()`: VTX_MSP поодинці неприпустимий, лише разом із MSP або Serial RX. MSP може бути не більш як на 3 портах, на VCP MSP обов'язковий. MSP і Serial RX на SoftSerial мовчки знімаються. За будь-якого порушення **весь** конфіг портів скидається до типових значень плати, і приймач «зникає» разом з OSD.
2. Порт для DisplayPort шукається так: перший порт, крім VCP, у якого одночасно стоять MSP і VTX_MSP. Окремої змінної для вибору порту більше немає. `displayport_msp_serial` існувала в 4.2–4.3 і видалена в 4.4 (у `settings.c` гілок 4.4, 4.5 і 2025.12 її немає). Аудит називав її параметром 4.4 — це неточність. Інструкції DJI O3/O4 і стара quickstart Walksnail досі її показують із застереженням «для 4.3». І на 4.5, і на 2025.12 команда `set displayport_msp_serial` поверне помилку `INVALID NAME`.
3. Швидкість — поле `msp_baud`, 115200. HDZero підтримує 115200 і 230400 (Race V3 — лише 115200), DJI і Walksnail в інструкціях указують 115200.

### Режим HD і канва
- `vcd_video_system = HD`. За HD `fc/init.c` бере MSP-дисплей незалежно від `osd_displayport_device`. Сам OSD має бути ввімкнений (`feature OSD`, тумблер OSD у Configuration).
- `osd_displayport_device = MSP` (варіанти `NONE`, `AUTO`, `MAX7456`, `MSP`, `FRSKYOSD`).
- Типові значення залежать від опцій Cloud Build. Якщо у збірці є «OSD (HD)» (`USE_OSD_HD`), то `vcd_video_system = HD`, `osd_displayport_device = MSP`, канва 53×20 (`OSD_HD_COLS/ROWS` в `osd.h`). Лише «OSD (SD)» — `AUTO` і 30×16. У збірці без HD-опції ввімкнути HD не можна: `displayport_msp.c` відкочує `HD` на `AUTO`. Якщо у збірці обидві опції, типове значення — HD, і для аналогової камери треба вручну ставити `PAL`/`NTSC`/`AUTO`.
- Канву повідомляють окуляри. Коли модуль надсилає `MSP_SET_OSD_CANVAS`, польотний контролер записує `osd_canvas_width/height`. Якщо до цього він був не в HD/MSP, то сам перемикається, зберігає конфіг і **перезавантажується**. Одне зайве перезавантаження під час першого підключення — норма. Прошивка HDZero VTX надсилає Betaflight режим `HD_5018`, тобто 50×18. Для DJI і Walksnail типово залишається 53×20; реальний розмір дивись у `get osd_canvas` після лінка.
- Позиція елемента — 16 біт (`osd.h`): x — біти 0–4 плюс біт 10 (x до 63), y — біти 5–9, профілі OSD 1–3 — біти 11–13, тип — біти 14–15. `OSD_POS(x,y) = (x & 31) | ((x << 5) & 0x400) | ((y & 31) << 5)`. Під час старту `osdInit()` притискає елементи, що вилізли за канву, до останнього стовпця або рядка. Нічого не переносить пропорційно, тому сусідні елементи можуть лягти один на одного (крок 3 практики).
- Шрифти: `displayport_msp_fonts` — чотири номери сторінок шрифту для рівнів важливості (звичайний, info, warning, critical), типово `0,1,2,3`. Так прошивка (4.5 і 2025.12) фарбує попередження, якщо в окулярах чотиристорінковий кольоровий шрифт Betaflight. З односторінковим шрифтом частина елементів зникне — тоді `set displayport_msp_fonts = 0,0,0,0` (документація msp-osd). У 4.3 це була `displayport_msp_attrs`.
- `displayport_msp_col_adjust/row_adjust` працюють лише в SD-режимі MSP-дисплея, за `HD` їх не читають.

{{lesson:bf-modes-osd|Як розставити елементи і зібрати профілі OSD «повний / гонка / запис»: біти `osd_*_pos`, маски попереджень і статистики, перемикання тумблером.}}

### Завантажувальний логотип і шрифт: що зберігає чип OSD, а що — окуляри
**Що малює прошивка (4.5 і 2025.12).** Під час старту OSD `osdCompleteInitialization()` (`osd/osd.c`) чистить екран і викликає `osdDrawLogo()`: 24 × 4 символи поспіль, починаючи з коду 160 (0xA0) до `SYM_END_OF_FONT` 255 (0xFF), з лівим верхнім кутом у (`середина − 12`, `середина − 5`) канви. Під логотипом — версія прошивки і, якщо зібрано CMS, підказка входу в меню «MENU:THR MID / + YAW LEFT / + PITCH UP». Якщо в польотному контролері є годинник (RTC), нижче виводиться рядок дати й часу. Екран тримається 4 с; газ або тангаж угору (> 1750 мкс) у дизармі, а також тумблер режиму перевертання (FLIP OVER AFTER CRASH, у 2025.12 — CRASHFLIP) прибирають його раніше. Логотипа як картинки в прошивці немає: це 96 символів шрифту, і в окулярах видно те, що лежить у комірках 160–255 того шрифту, яким малюють.

**Аналог: MAX7456 і сумісні.** Символ — 12 × 18 пікселів по 2 біти (`OSD_CHAR_WIDTH/HEIGHT`, `drivers/osd.h`), 54 значущі байти з 64 у записі. Увесь шрифт, 256 символів, лежить в енергонезалежній пам'яті (NVM) самого чипа OSD, а не у flash польотного контролера. Прошивка пише туди лише за командою `MSP_OSD_CHAR_WRITE` (`max7456WriteNvm()` у `drivers/max7456.c`; інших викликів у вихідному коді немає), тому перепрошивання польотного контролера шрифт і логотип не чіпає. Логотип 24 × 4 символи — картинка 288 × 72 пікселі.

**Betaflight Configurator 10.10, Font Manager.** Шрифт — файл `.mcm`: пресети default, bold, large, extra_large, betaflight, digital, clarity, vision, impact, impact_mini або свій файл. Кнопка «Select custom image…» приймає PNG або BMP рівно 288 × 72 px із трьох кольорів: 0,255,0 — зелений, стає прозорим (код пікселя 01), 0,0,0 — чорний (00), 255,255,255 — білий (10). На будь-якому іншому пікселі, зокрема від згладжування під час експорту, застосунок відмовляє і пише його координати (`src/js/LogoManager.js`). Картинка ріжеться на 96 клітинок і підставляється в символи 160–255 шрифту, **завантаженого в застосунок**. У чип вона потрапляє лише кнопкою «Upload Font»: та пише всі 256 символів за `MSP_OSD_CHAR_WRITE` і перезавантажує польотний контролер (`FONT.upload()` у `src/js/tabs/osd.js`). Звідси правило: логотип живе в пам'яті чипа як частина шрифту, і наступне заливання будь-якого іншого шрифту поверне в 160–255 логотип із того шрифту. Порядок: вибрати шрифт → підставити логотип → Upload Font; орієнтир курсу — свій `.mcm` із логотипом збережи поруч із `diff all` апарата. Бери застосунок тієї самої версії, що й прошивка: Configurator 10.10 розрахований на API до 1.46 (4.5), а 2025.12 повідомляє API 1.47 — для неї Betaflight App 2025.12, де Font Manager за вихідним кодом я не перевіряв. Font Manager активний, лише якщо OSD-пристрій — MAX7456 або FrSky OSD і його виявлено (прапорці `MSP_OSD_CONFIG` у `msp/msp.c`). За `osd_displayport_device = MSP` кнопка сіра.

{{diagram:bf-osd-logo-grid|Логотип — це символи шрифту 160–255, 24 × 4 клітинки по 12 × 18 px; Upload Font переписує всі 256 символів, тому новий шрифт приносить свій логотип.}}

**HD: DJI, Walksnail, HDZero та інші MSP DisplayPort.** Польотний контролер надсилає ті самі коди 160–255, версію і підказку CMS звичайними символами за MSP, а картинку малює шрифт окулярів (або VTX — де система тримає шрифт, залежить від неї). Залити шрифт у HD-систему з Betaflight не можна: у 4.5.3 в MSP-дисплея немає функції запису символу, а у 2025.12 вона є лише під опцією `USE_MSP_DISPLAYPORT_FONT` (команда `MSP_DP_FONTCHAR_WRITE` = 7, у коментарі «New OSD chip works over MSP»), якої у вихідних кодах 2025.12.5 не визначає ні `common_pre.h`, ні жоден таргет (це висновок за деревом вихідних кодів; опції Cloud Build не перевірено); прапорець пов'язаний із чипом AIRBOT THEIA OSD (`OSD_FLAGS_OSD_HARDWARE_AIRBOT_THEIA_OSD` у `msp/msp.c`). Тому на HD свій логотип — це правка шрифту на стороні окулярів за інструкцією виробника. **Не перевірено за вихідними кодами Betaflight:** формати і спосіб заміни шрифту в DJI O3/O4, Walksnail, HDZero і WTFOS; чи є в їхніх стокових шрифтах логотип Betaflight у 160–255; чи можлива своя картинка на стоковій прошивці DJI.

**Логотип під час арму.** `osd_logo_on_arming`: OFF (типово), ON — за кожного арму, FIRST_ARMING — лише за першого арму після ввімкнення. `osd_logo_on_arming_duration` — у десятих частках секунди, 5–50 (0.5–5 с), типово 5 = 0.5 с. Без логотипа напис ARMED висить ті самі 0.5 с. Поки висить екран арму, інші елементи OSD не малюються: поки не настане `resumeRefreshAt`, `osdProcessStats2()` нічого не робить, а автомат `osdUpdate()` пропускає відмальовування елементів (`osd/osd.c`). У 2025.12 додано `osd_arming_logo` (0–3, типово 0): рівень важливості, яким малюється логотип під час арму. На MSP-дисплеї він через `displayport_msp_fonts` вибирає сторінку шрифту окулярів, тому в чотиристорінковому HD-шрифті можна показати під час арму іншу картинку зі сторінки 1–3 (чи є вона в конкретному шрифті, за вихідними кодами не перевірити); MAX7456 рівень ігнорує. Орієнтир курсу: на гоночному апараті — OFF, на решті FIRST_ARMING із 10–15 (1–1.5 с): на першому армі видно, чи той апарат і чи та прошивка, а довше сліпий екран на зльоті не потрібен.

### Довідник: змінні й команди (2025.12; імена, типові значення і діапазони ті самі, що в 4.5)
| Змінна / команда | Типово | Діапазон | Зміст |
|---|---|---|---|
| `serial <id> 131073 115200 …` | за платою | маска 32 біт | MSP + VTX_MSP: порт DisplayPort |
| `vcd_video_system` | `HD` за OSD (HD) у збірці, інакше `AUTO` | AUTO, PAL, NTSC, HD | HD = MSP-дисплей із канвою |
| `osd_displayport_device` | `MSP` за OSD (HD), інакше `AUTO` | NONE, AUTO, MAX7456, MSP, FRSKYOSD | пристрій OSD |
| `osd_canvas_width` / `osd_canvas_height` | 53 / 20 (HD), 30 / 16 (SD) | 0–63 / 0–31 | сітка; переписується окулярами |
| `displayport_msp_fonts` | `0,1,2,3` | 4 значення | сторінка шрифту за рівнем важливості |
| `displayport_msp_use_device_blink` | OFF | OFF, ON | блимання роблять окуляри, а не FC |
| `displayport_msp_col_adjust` / `row_adjust` | 0 / 0 | −6…0 / −3…0 | лише SD-режим MSP |
| `osd_framerate_hz` | 12 | 1–60 | частота оновлення OSD |
| `osd_logo_on_arming` | OFF | OFF, ON, FIRST_ARMING | логотип на екрані арму |
| `osd_logo_on_arming_duration` | 5 (0.5 с) | 5–50, у 0.1 с | скільки тримати логотип під час арму |
| `osd_arming_logo` (лише 2025.12) | 0 | 0–3 | рівень важливості (сторінка шрифту через `displayport_msp_fonts`) для логотипа під час арму |
| `osd_*_pos` | центр, приховано | 0–65535 | `(x & 31) + (y<<5) + ((x>>5)<<10) + (профілі<<11)` |
| `osd_sys_*_pos` (`goggle_voltage`, `vtx_voltage`, `vtx_temp`, `bitrate`, `delay`, `lq`, `goggle_dvr`, `vtx_dvr`, `fan_speed`, `warnings`, `distance`) | приховано | 0–65535 | елементи, які малюють самі окуляри (`USE_MSP_DISPLAYPORT`) |
| `vtx_power` | 0 | індекс таблиці | потужність MSP-VTX (HDZero) |
| `vtx_low_power_disarm` | OFF | OFF, ON, UNTIL_FIRST_ARM | під час дизарму MSP-VTX отримує індекс 1 (`vtx_msp.c`) |
| `status` | — | — | рядок `OSD: MSP (53 x 20)` — тип і розмір дисплея |
| `vtx_info` | — | — | що повідомив VTX |

`vcd_h_offset`/`vcd_v_offset` стосуються лише аналогового MAX7456, до HD стосунку не мають. Для `vtx_low_power_disarm` аудит писав, що цифри це не стосується. Це не так для VTX, керованих за MSP (і в 4.5, і в 2025.12): `prepareMspFrame()` надсилає індекс потужності 1, поки апарат не заармлено, але лише коли завантажено VTX-таблицю (інакше статус MSP-VTX не стає READY). HDZero заповнює таблицю сам. Чи є MSP-VTX у DJI і Walksnail, залежить від прошивки модуля — перевіряється вкладкою Video Transmitter.

### Сторона окулярів
- **DJI O3/O4.** За інструкцією DJI режим Canvas працює з Betaflight 4.3+. Набір елементів і їхні місця задаються в Betaflight, у меню окулярів окремої розкладки немає. Потужність, канал, смуга і запис (`Record With`, `Auto Record on Takeoff`) налаштовуються в меню окулярів, VTX-таблиці аналога не потрібні. Порядок лінкування: спершу модуль з окулярами, потім пульт.
- **Старі DJI FPV Air Unit/Vista.** Стокова прошивка малює власний OSD DJI з даних MSP: до 24 елементів, прошивка v01.00.02.00 (2019). Порт — лише MSP (маска 1). Повний OSD Betaflight через DisplayPort дає неофіційний WTFOS із пакетом msp-osd. Його ставлять на окуляри і на кожен модуль, а польотний контролер налаштовують як HD (маска 131073, `vcd_video_system = HD`).
- **Walksnail Avatar.** OSD — «Canvas mode». Польотний контролер налаштовується так само: Peripherals «VTX (MSP + Displayport)», `osd_displayport_device = MSP`, `vcd_video_system = HD`. Режим standby знижує потужність, поки апарат не заармлено.
- **HDZero.** VTX сам заповнює VTX-таблицю польотного контролера. Потужність і канал задаються з Betaflight (вкладка Video Transmitter, CMS) або з меню VTX: `LP_MODE` (25 мВт до арму), `PIT_MODE` (P1MW = 0.1 мВт, 0MW), стік-команди виходу з 0 мВт. Режим `VTX PIT MODE` на тумблері (`bf-modes-osd`) і `vtx_low_power_disarm` доходять до VTX за тим самим MSP. Синій світлодіод блимає тричі після завантаження, якщо обмін MSP виявлено. Запису на VTX немає, DVR — в окулярах.

### Порядок увімкнення, нагрівання, запис
- Антену підключати до подачі живлення (Walksnail прямо забороняє вмикати без антени).
- Спершу окуляри, потім АКБ апарата. У разі підключення по USB спершу АКБ, потім USB: HDZero попереджає, що VTX може не завантажитися, якщо АКБ підключити до польотного контролера, уже підключеного до ПК.
- Нагрівання. DJI після ввімкнення тримає модуль у режимі зниженої потужності до зльоту або початку запису, а в разі перегріву на землі вимикає його. У польоті в разі перегріву зупиняється запис, а якщо нагрівання триває, знижується якість. Час на столі від холодного старту за 25 °C без обдуву: O4 Pro близько 20 хв, O4 близько 2.5 хв. Walksnail у разі перегріву поперемінно блимає червоним і зеленим. HDZero блимає трьома короткими: це захист від перегріву, у Freestyle при цьому вимикається RF до арму або перепідключення живлення. Усі три виробники пишуть: на столі потрібен вентилятор. P1MW у HDZero теж гріє, для паузи — 0MW.
- Запис. O3 — у вбудовану пам'ять модуля. O4 — за налаштуванням `Record With` в окулярах, і запис не стартує, поки модуль на землі в режимі зниженої потужності. Walksnail — у вбудовану пам'ять модуля (8 ГБ у Mini V3, 32 ГБ у комплекті HD Pro), 1080p/720p. HDZero — лише DVR окулярів, запис того, що прийшло по радіо.

### Потужність і закон
EIRP за специфікаціями. DJI O3/O4 Pro: FCC < 33 дБм (≈ 2 Вт), CE < 14 дБм (25 мВт), SRRC < 30 дБм. Walksnail: FCC < 30 дБм (Mini V3 — < 27 дБм), CE < 14 дБм, MIC < 25 дБм, а канали 1, 2, 6, 7 у FCC-регіонах потрапляють в аматорський діапазон. HDZero: 25/200 мВт, 500 мВт і 1 Вт — лише за аматорською ліцензією і з окремою прошивкою. Режим (FCC/CE) вибирають в окулярах за правилами своєї країни. У ЄС дозволено лише CE, < 14 дБм. Більше потужності — більше нагрівання і завад сусідам, а дальності додає мало (`rf-link-budget`).

### INAV і ArduPilot — коротко
| | Betaflight 2025.12 | INAV 9.1 | ArduPilot 4.7 |
|---|---|---|---|
| Функція порту | VTX (MSP + Displayport), маска 131073 | MSP DisplayPort (`FUNCTION_MSP_OSD` = 1 << 25) | `SERIALn_PROTOCOL = 42` (DisplayPort); 33 — старий «DJI FPV» |
| Тип OSD | `osd_displayport_device = MSP` | вибір порту | `OSD_TYPE = 5` (MSP_DISPLAYPORT); 3 — MSP |
| Сітка | `vcd_video_system = HD`, канва від окулярів | `osd_video_system` = HDZERO, DJIWTF, AVATAR, BF43COMPAT, BFHDCOMPAT, DJI_NATIVE | задає польотний контролер, на кожен екран: `OSDn_TXT_RES` 0 — 30×16 (типово: HD-окуляри покажуть SD-сітку), 1 — 50×18, 2 — 60×22; `MSP_OPTIONS` біт 2 — символи Betaflight, біт 3 — INAV (біт 0 — лише для протоколу 33); повна таблиця за системами — `ap-osd-video` |
| Швидкість | 115200 | 115200 | `SERIALn_BAUD = 115` |

Яке значення INAV 9.1 (у 8.0.1 так само) ставити під систему:
- HDZero — HDZERO (50×18)
- Walksnail — AVATAR (53×20)
- DJI O4 і окуляри з INAV-шрифтом — DJI_NATIVE (53×20, в окулярах тип OSD «INAV»)
- DJI O3 на стоковій прошивці — BFHDCOMPAT (53×20, шрифт Betaflight, частина значків «?»)
- Air Unit/Vista під WTFOS — DJIWTF (60×22)
- старий DJI без WTFOS — BF43COMPAT (30×16)

Номери бітів у масках у прошивок різні: 131072 в INAV — це `FUNCTION_VTX_FFPV`. Рядки `serial` між прошивками не копіюють.

### Чим відрізняється 4.5 і що далі
Імена і діапазони всіх змінних із довідника в 4.5 і 2025.12 однакові. У 2025.12 `diff` пише порти за іменами (`serial UART4 131073 …`; у 4.5 — номерами, `serial 3 131073 …`, і 2025.12 такі рядки приймає), додано біт `FUNCTION_GIMBAL` = 262144, а тип OSD (аналоговий або HD) — окрема опція Cloud Build: без `USE_OSD_HD` у збірці DisplayPort не запрацює за будь-якої маски. У гілці розробки 2026.12 порти призначаються змінними `*_uart` (`msp_uart_2 = UART4`). Це ще не випуск.

### Місце в системі

- **Отримує:** живлення модуля від VBAT або BEC за його специфікацією (`el-power-design`); вільний апаратний UART і маску MSP + VTX_MSP (`bf-ports`); опцію «OSD (HD)» у збірці (`bf-custom`); розмір канви — від окулярів.
- **Віддає:** команди MSP DisplayPort — окулярам, які малюють OSD (`link-digital-video`, `bf-modes-osd`); індекс потужності і pit mode — VTX, керованому за MSP (`link-vtx`).
- **Якщо помилитися тут:** на порту один біт VTX_MSP без MSP або MSP опинився на четвертому порту → прошивка скидає весь конфіг портів до типових значень, і разом з OSD «зникає» приймач: арм заборонено прапорцем `RXLOSS` (`bf-ports`, `bf-arming-safety`). Модуль із межею 13 В заживлено від 4S напряму → сплески напруги його вбивають; розрахунок гілки — у `el-power-design`.

## practice
> **Паспорт лабораторної**
> - **Мета:** розкласти маску порту, перевірити конфіг портів так, як це робить прошивка, перенести розкладку OSD на канву своєї системи і підключити цифровий модуль з OSD і записом
> - **Обладнання та ПЗ:** Python (`hd_osd_calc.py`), вихідний код `serial.h` гілки 4.5; свій апарат із цифровим модулем (O3/O4, Walksnail, HDZero, DJI V1 з WTFOS), окуляри, мультиметр, вентилятор
> - **Вихідні дані:** таблиця 17 бітів функцій; п'ять конфігів `serial` (A–E) для 5″ 6S; аналогова розкладка PAL 30×16 профілю 1
> - **Кроки:** 1–3 — розрахунок на Python (маски, конфіги портів, канва); 4 — конфіг для трьох систем; залізо: 1–5 — стіл без пропелерів (продзвонювання, обдув, лінк і OSD, потужність, запис), 6 — політ
> - **Очікуваний результат:** рядок `serial` свого апарата з розкладеною маскою і вердиктом `validate()`; таблиця `set osd_*_pos` для своєї канви; таблиця проводки; `status` і `get osd_canvas`; 60-секундний запис; `diff all`
> - **Критерії зарахування:** `17 bits OK`; сума бітів дорівнює масці (131073 = MSP + VTX_MSP); VALID, DisplayPort на потрібному UART; позицію перераховано вручну, як (46, 1) → 3118; на залізі — напруга пада в таблиці проводки, `status` і `get osd_canvas` записано, OSD в окулярах, запис 60 с; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** маска 131072 (VTX_MSP без MSP) або четвертий порт із MSP — скидання всіх портів, приймач зник; маска лише MSP — відео є, OSD немає; розкладка 53×20 на 50×18 — напруга лягає на mAh
> - **Безпека:** пропелери зняті всюди, крім польоту; напруга пада — через «димовловлювач» за відключеного модуля; антена й обдув — до подачі живлення (O4 без обдуву не довше 2.5 хв), у разі спрацювання захисту від перегріву — зупинити сесію; політ — нікого ближче 15 м (для 7″ і більших та для X8 — 30 м) від точки зльоту й траєкторії польоту, 60 с зависання, потім коло 2–3 хв; переривання (посадка, дизарм) — запах, перегрів, зник приймач, OSD блимає або зник

### Крок 1. Маски портів із вихідного коду
Усе в лабораторній — Python, який повторює логіку прошивки. Скрипт і вивід знято на вихідному коді 4.5.x (гілка `4.5-maintenance`, коміт `7dcc851`: у `version.h` стоїть 4.5.6, але такого випуску немає; останній випуск 4.5.5, код `src/` збігається з ним, крім номера версії у `version.h`); `isSerialConfigValid()`, пошук порту DisplayPort, `telemetryCheckRxPortShared()` і макроси `OSD_POS` у 2025.12 не змінилися (у таблицю бітів додано лише GIMBAL = 1 << 18, у список приймачів із телеметрією на своєму порту — MAVLINK), а рядки `serial` у сценаріях записано номерами портів, як у `diff` 4.5. SITL тут не допомагає: у ньому немає OSD і VTX. Файл `hd_osd_calc.py` складається з трьох блоків: цей, блок кроку 3 і `__main__` наприкінці кроку 3. Перший блок розкладає маску і перевіряє конфіг портів. Таблиця бітів під час запуску звіряється з `src/main/io/serial.h`.

```python
import re, sys

FUNC = {  # Betaflight 4.5 io/serial.h, serialPortFunction_e
    "MSP": 1 << 0, "GPS": 1 << 1, "TELEMETRY_FRSKY_HUB": 1 << 2, "TELEMETRY_HOTT": 1 << 3,
    "TELEMETRY_LTM": 1 << 4, "TELEMETRY_SMARTPORT": 1 << 5, "RX_SERIAL": 1 << 6,
    "BLACKBOX": 1 << 7, "TELEMETRY_MAVLINK": 1 << 9, "ESC_SENSOR": 1 << 10,
    "VTX_SMARTAUDIO": 1 << 11, "TELEMETRY_IBUS": 1 << 12, "VTX_TRAMP": 1 << 13,
    "RCDEVICE": 1 << 14, "LIDAR_TF": 1 << 15, "FRSKY_OSD": 1 << 16, "VTX_MSP": 1 << 17,
}
TLM_SHAREABLE = FUNC["TELEMETRY_FRSKY_HUB"] | FUNC["TELEMETRY_LTM"] | FUNC["TELEMETRY_MAVLINK"]
TLM_PORT = TLM_SHAREABLE | FUNC["TELEMETRY_HOTT"] | FUNC["TELEMETRY_SMARTPORT"]
SHARABLE_WITH_MSP = FUNC["BLACKBOX"] | TLM_PORT | FUNC["VTX_MSP"]
MAX_MSP_PORT_COUNT = 3                                   # msp/msp_serial.h
RX_TLM_SHARED = {"SPEKTRUM1024", "SPEKTRUM2048", "SBUS", "SUMD", "SUMH", "XB-B", "XB-B-RJ01", "IBUS"}
PORT_NAME = {20: "VCP", 30: "SOFTSERIAL1", 31: "SOFTSERIAL2", 40: "LPUART1",
             **{i: f"UART{i + 1}" for i in range(10)}}


def check_source(path):
    src = open(path, encoding="utf-8").read()
    found = {m.group(1): 1 << int(m.group(2))
             for m in re.finditer(r"FUNCTION_(\w+)\s*=\s*\(1 << (\d+)\)", src)}
    assert found == FUNC, f"table differs from {path}: {set(found.items()) ^ set(FUNC.items())}"
    print(f"function table == {path.split('/src/')[-1] if '/src/' in path else path}: {len(found)} bits OK")


def encode(*names):
    return sum(FUNC[n] for n in names)


def decode(mask):
    names = [n for n, b in FUNC.items() if mask & b]
    rest = mask & ~sum(FUNC.values())
    return names + ([f"UNKNOWN(0x{rest:X})"] if rest else [])


def rx_port_shared(mask, provider):            # telemetry.c telemetryCheckRxPortShared (4.5)
    if mask & FUNC["RX_SERIAL"] and mask & TLM_SHAREABLE and provider in RX_TLM_SHARED:
        return True
    if mask & FUNC["TELEMETRY_IBUS"] and mask & FUNC["RX_SERIAL"] and provider == "IBUS":
        return True
    return bool(mask & FUNC["RX_SERIAL"] and mask & FUNC["VTX_MSP"])   # USE_MSP_OVER_TELEMETRY


def validate(lines, provider="CRSF"):
    """Returns (ok, notes, displayport_port). Mirrors isSerialConfigValid() order of checks."""
    ports, notes = [], []
    for ln in lines:
        p = ln.split()
        pid, mask, msp_baud = int(p[1]), int(p[2]), int(p[3])
        if not 9600 <= msp_baud <= 1000000:
            notes.append(f"{ln}: CLI rejects msp baud {msp_baud} (allowed 9600..1000000)")
        ports.append((pid, mask, msp_baud))
    msp_ports = 0
    for pid, mask, _ in ports:
        name = PORT_NAME.get(pid, str(pid))
        if pid in (30, 31) and mask & (FUNC["MSP"] | FUNC["RX_SERIAL"]):
            notes.append(f"{name}: MSP/Serial RX silently removed (not allowed on SoftSerial)")
            mask &= ~(FUNC["MSP"] | FUNC["RX_SERIAL"])
        if mask & FUNC["MSP"]:
            msp_ports += 1
        elif pid == 20:
            return False, notes + ["VCP without MSP -> INVALID"], None
        bits = bin(mask).count("1")
        if mask & FUNC["VTX_MSP"] and bits == 1:
            return False, notes + [f"{name}: VTX_MSP alone -> INVALID (must share with MSP or Serial RX)"], None
        if bits > 1:
            if bits > bin(FUNC["MSP"] | SHARABLE_WITH_MSP).count("1"):
                return False, notes + [f"{name}: too many shared functions -> INVALID"], None
            if mask & FUNC["MSP"] and mask & SHARABLE_WITH_MSP:
                pass
            elif rx_port_shared(mask, provider):
                pass
            else:
                return False, notes + [f"{name}: {'+'.join(decode(mask))} cannot share a port -> INVALID"], None
    if msp_ports == 0 or msp_ports > MAX_MSP_PORT_COUNT:
        return False, notes + [f"{msp_ports} MSP ports (allowed 1..{MAX_MSP_PORT_COUNT}) -> INVALID"], None
    dp = next((pid for pid, mask, _ in sorted(ports)
               if pid != 20 and mask & FUNC["MSP"] and mask & FUNC["VTX_MSP"]), None)
    if dp is not None:
        baud = next(b for pid, _, b in ports if pid == dp)
        if baud != 115200:
            notes.append(f"{PORT_NAME[dp]}: MSP baud {baud}; DJI, Walksnail and HDZero Race V3 expect 115200")
    return True, notes, dp
```

**Як зібрати файл.** `hd_osd_calc.py` — один файл із трьох Python-блоків цього уроку по черзі: блок вище, функції з кроку 3 і блок `__main__` з кроку 3. Встав їх один за одним у `hd_osd_calc.py`; потрібен лише Python 3. Аргумент — шлях до сирців Betaflight, з яких скрипт звіряє свою таблицю бітів: завантаж їх поруч зі скриптом командою `git clone --depth 1 -b 4.5-maintenance https://github.com/betaflight/betaflight.git` (близько 170 МБ). Без аргументу скрипт пропускає цю звірку і друкує лише приклади, починаючи з `== 1. masks`.

Запуск: `python3 hd_osd_calc.py betaflight/src/main/io/serial.h` (клон гілки 4.5-maintenance; на `serial.h` із 2025.12.5 скрипт повідомить про зайвий біт GIMBAL). Початок виводу:

```text
function table == main/io/serial.h: 17 bits OK

== 1. masks
 131073 = MSP + VTX_MSP
 131072 = VTX_MSP
     64 = RX_SERIAL
 131201 = MSP + BLACKBOX + VTX_MSP
   2048 = VTX_SMARTAUDIO
encode(MSP, VTX_MSP) = 131073
```

Таблиця із 17 бітів збіглася з вихідним кодом. Запиши у свої нотатки маску свого порту відео і її розкладання.

### Крок 2. П'ять конфігів портів: який завантажиться
Розібраний приклад — 5″ 6S: ELRS на UART1, повітряний модуль на UART4. П'ять варіантів `serial` проганяються через `validate()`:

```text
== 2. port configs (serialrx_provider shown in brackets)
A good: ELRS UART1 + HD on UART4 [CRSF]: VALID; DisplayPort on UART4
B VTX bit only on UART4 [CRSF]: INVALID -> whole serial config reset to defaults
    UART4: VTX_MSP alone -> INVALID (must share with MSP or Serial RX)
C DJI SBUS on UART2, MSP only on UART4 [SBUS]: VALID; no DisplayPort port
D four MSP ports [CRSF]: INVALID -> whole serial config reset to defaults
    4 MSP ports (allowed 1..3) -> INVALID
E HD on UART4 at 230400 [CRSF]: VALID; DisplayPort on UART4
    UART4: MSP baud 230400; DJI, Walksnail and HDZero Race V3 expect 115200
```

Що з цього випливає:
- B — маска 131072, узята з таблиці бітів без MSP. Прошивка скине **всі** порти, і приймач зникне разом з OSD. Це найнеприємніша помилка: збоку виглядає як «злетіли налаштування».
- C — стоковий старий DJI (Vista/Air Unit): порт лише MSP, OSD малює сама DJI. Для O3/O4 і WTFOS цей самий конфіг означає «відео є, OSD немає».
- E — конфіг завантажиться, але Race V3 працює лише на 115200. Інші HDZero самі перебирають 115200/230400, DJI і Walksnail за документацією чекають 115200.
- D — MSP на VCP, UART1, UART2 і UART4: четвертий порт із MSP неприпустимий.

### Крок 3. Канва: з аналога в HD і між системами
Друга частина файлу переносить розкладку елементів. Функції `osd_pos`/`osd_xy` — це макроси `OSD_POS`/`OSD_X`/`OSD_Y`. `fw_clamp` повторює те, що робить `osdInit()`. `edge_map` — власне правило калькулятора, у прошивці його немає: елементи в крайніх чвертях зберігають відстань до свого краю, центральна половина зсувається разом із центром.

```python
def osd_pos(x, y, profiles=(1,), typ=0):
    v = (x & 31) | ((x << 5) & 0x400) | ((y & 31) << 5)      # OSD_POS(x, y): x bit 5 -> bit 10
    for p in profiles:
        v |= 1 << (p - 1 + 11)                               # OSD_PROFILE_FLAG(p)
    return v | ((typ & 3) << 14)                             # OSD_TYPE bits 14-15


def osd_xy(v):
    return (v & 31) | ((v & 0x400) >> 5), (v >> 5) & 31     # OSD_X(v), OSD_Y(v)


def osd_profiles(v):
    return [p for p in (1, 2, 3) if v & (1 << (p - 1 + 11))]


def fw_clamp(v, cols, rows):                                 # osd.c osdInit(): what the FC itself does
    x, y = osd_xy(v)
    keep = v & (0x3800 | 0xC000)                             # OSD_PROFILE_MASK | OSD_TYPE_MASK
    return keep | osd_pos(min(x, cols - 1), min(y, rows - 1), profiles=())


def edge_map(v, src, dst):
    """Own rule: outer quarters keep their distance to that edge, the middle half shifts with the centre."""
    (sc, sr), (dc, dr) = src, dst
    x, y = osd_xy(v)
    nx = x if x < sc / 4 else (dc - (sc - x) if x >= 3 * sc / 4 else x + (dc - sc) // 2)
    ny = y if y < sr / 4 else (dr - (sr - y) if y >= 3 * sr / 4 else y + (dr - sr) // 2)
    return (v & (0x3800 | 0xC000)) | osd_pos(nx, ny, profiles=())
```

Блок `__main__` — ті самі виклики з даними прикладу:

```python
if __name__ == "__main__":
    if len(sys.argv) > 1:
        check_source(sys.argv[1])

    print("\n== 1. masks")
    for m in (131073, 131072, 64, 1 + 128 + 131072, 2048):
        print(f"{m:>7} = {' + '.join(decode(m))}")
    print("encode(MSP, VTX_MSP) =", encode("MSP", "VTX_MSP"))

    print("\n== 2. port configs (serialrx_provider shown in brackets)")
    cases = {
        "A good: ELRS UART1 + HD on UART4": (["serial 20 1 115200 57600 0 115200",
            "serial 0 64 115200 57600 0 115200", "serial 3 131073 115200 57600 0 115200"], "CRSF"),
        "B VTX bit only on UART4": (["serial 20 1 115200 57600 0 115200",
            "serial 0 64 115200 57600 0 115200", "serial 3 131072 115200 57600 0 115200"], "CRSF"),
        "C DJI SBUS on UART2, MSP only on UART4": (["serial 20 1 115200 57600 0 115200",
            "serial 1 64 115200 57600 0 115200", "serial 3 1 115200 57600 0 115200"], "SBUS"),
        "D four MSP ports": (["serial 20 1 115200 57600 0 115200", "serial 0 1 115200 57600 0 115200",
            "serial 1 1 115200 57600 0 115200", "serial 3 131073 115200 57600 0 115200"], "CRSF"),
        "E HD on UART4 at 230400": (["serial 20 1 115200 57600 0 115200",
            "serial 0 64 115200 57600 0 115200", "serial 3 131073 230400 57600 0 115200"], "CRSF"),
    }
    for title, (lines, prov) in cases.items():
        ok, notes, dp = validate(lines, prov)
        print(f"{title} [{prov}]: {'VALID' if ok else 'INVALID -> whole serial config reset to defaults'}"
              f"{'; DisplayPort on ' + PORT_NAME[dp] if dp is not None else ('; no DisplayPort port' if ok else '')}")
        for n in notes:
            print("   ", n)

    print("\n== 3. OSD positions: analog PAL 30x16 layout -> HD")
    sd = {  # element: (x, y) on the analog canvas, profile 1
        "osd_craft_name_pos": (11, 0), "osd_link_quality_pos": (23, 1),
        "osd_flymode_pos": (13, 14), "osd_avg_cell_voltage_pos": (1, 14),
        "osd_mah_drawn_pos": (1, 13), "osd_tim_2_pos": (23, 14), "osd_warnings_pos": (9, 10),
    }
    print(f"{'element':26}{'SD x,y':>8}{'value':>7}{'53x20 edge':>12}{'value':>7}{'50x18 edge':>12}{'value':>7}")
    hd53 = {}
    for name, (x, y) in sd.items():
        v = osd_pos(x, y)
        assert osd_xy(v) == (x, y) and osd_profiles(v) == [1]
        a, b = edge_map(v, (30, 16), (53, 20)), edge_map(v, (30, 16), (50, 18))
        hd53[name] = a
        print(f"{name:26}{x:>4},{y:<3}{v:>7}{'%d,%d' % osd_xy(a):>12}{a:>7}{'%d,%d' % osd_xy(b):>12}{b:>7}")

    print("\n== 4. firmware clamp: the 53x20 layout booted on HDZero (50x18) and on analog (30x16)")
    for name, v in hd53.items():
        h, s = fw_clamp(v, 50, 18), fw_clamp(v, 30, 16)
        print(f"{name:26} {'%d,%d' % osd_xy(v):>6} -> 50x18 {'%d,%d' % osd_xy(h):>6}   -> 30x16 {'%d,%d' % osd_xy(s):>6}")

    print("\n== 5. CLI for the 53x20 layout")
    for name, v in hd53.items():
        print(f"set {name} = {v}")
```

Вихідні дані: розкладка аналогового PAL 30×16 із профілю 1. Вивід:

```text
== 3. OSD positions: analog PAL 30x16 layout -> HD
element                     SD x,y  value  53x20 edge  value  50x18 edge  value
osd_craft_name_pos          11,0     2059        22,0   2070        21,0   2069
osd_link_quality_pos        23,1     2103        46,1   3118        43,1   3115
osd_flymode_pos             13,14    2509       24,18   2648       23,16   2583
osd_avg_cell_voltage_pos     1,14    2497        1,18   2625        1,16   2561
osd_mah_drawn_pos            1,13    2465        1,17   2593        1,15   2529
osd_tim_2_pos               23,14    2519       46,18   3662       43,16   3595
osd_warnings_pos             9,10    2377       20,12   2452       19,11   2419

== 4. firmware clamp: the 53x20 layout booted on HDZero (50x18) and on analog (30x16)
osd_craft_name_pos           22,0 -> 50x18   22,0   -> 30x16   22,0
osd_link_quality_pos         46,1 -> 50x18   46,1   -> 30x16   29,1
osd_flymode_pos             24,18 -> 50x18  24,17   -> 30x16  24,15
osd_avg_cell_voltage_pos     1,18 -> 50x18   1,17   -> 30x16   1,15
osd_mah_drawn_pos            1,17 -> 50x18   1,17   -> 30x16   1,15
osd_tim_2_pos               46,18 -> 50x18  46,17   -> 30x16  29,15
osd_warnings_pos            20,12 -> 50x18  20,12   -> 30x16  20,12

== 5. CLI for the 53x20 layout
set osd_craft_name_pos = 2070
set osd_link_quality_pos = 3118
set osd_flymode_pos = 2648
set osd_avg_cell_voltage_pos = 2625
set osd_mah_drawn_pos = 2593
set osd_tim_2_pos = 3662
set osd_warnings_pos = 2452
```

Перевірка вручну: LQ у точці (46, 1) дає 46 & 31 = 14, біт 5 від x = 1 → 1024, y = 1 → 32, профіль 1 → 2048. Сума 3118 — збігається. Висновки:
1. Під час переходу з аналога в HD прошивка нічого не притискає: 30×16 повністю вміщується в 53×20, але вся розкладка залишається в лівому верхньому куті. Переставляти елементи треба самому, за таблицею або в OSD-вкладці.
2. Розкладка під 53×20, завантажена на HDZero 50×18, ламається: `osdInit()` притискає напругу (1,18) до рядка 17, і вона лягає на mAh (1,17). Під кожну систему потрібна своя розкладка. Тримай її в окремому `diff`, OSD-профілі для цього не годяться: канва в них спільна.
3. Той самий HD-конфіг на аналогу: LQ і таймер притискаються до стовпця 29, і текст обрізається правим краєм.

### Крок 4. Конфіг для трьох систем (процедура за документацією)
Betaflight App: Ports → UART4 → Peripherals «VTX (MSP + Displayport)», MSP увімкнено, 115200 → Save and Reboot; Configuration → OSD увімкнено; OSD → Video Format HD. Те саме в CLI (спільна частина для O3/O4, Walksnail, HDZero і DJI V1 з WTFOS):

```text
serial UART4 131073 115200 57600 0 115200
set osd_displayport_device = MSP
set vcd_video_system = HD
set displayport_msp_fonts = 0,1,2,3
save
```

На 4.5 перший рядок пишеться номером порту: `serial 3 131073 115200 57600 0 115200`. DJI з керуванням від пульта DJI: додати `serial UART2 64 115200 57600 0 115200` (у 4.5 — `serial 1 64 …`; UART2, на який заведено S.Bus-пад) і `set serialrx_provider = SBUS`. HDZero: VTX-таблицю не вводити, її завантажить VTX. Для гонок — `set vtx_low_power_disarm = UNTIL_FIRST_ARM`. Збережи три `diff all` і порівняй їх порядково: відрізнятися мають лише приймач, розкладка `osd_*_pos` і `vtx_*`.

### Перехід на реальне залізо
Пропелери зняті на всіх кроках. Літати потрібно лише на кроці 6.
1. **Продзвонювання до подачі живлення.** Мультиметр: + і − силового проводу модуля — не КЗ. Напруга на паді, до якого підключено модуль, вимірюється за живлення від АКБ через smoke stopper, але **з від'єднаним модулем**. Значення має потрапити в діапазон із таблиці: наприклад, 9–12 В BEC для O4 і Race V3, але не VBAT 4S. Продзвонити TX модуля → RX польотного контролера і навпаки, землі на GND.
2. **Стіл з обдувом.** Антену підключено, на модуль спрямовано вентилятор. Порядок: окуляри → АКБ → USB. Якщо модуль гріється так, що спрацював захист (LED, попередження в окулярах), стенд зупинити. Час до спрацювання O4 без обдуву — 2.5 хв, перевищувати його не можна.
3. **Перший лінк і OSD.** Лінкування за інструкцією системи. Після завантаження: `status` показує `OSD: MSP (… x …)`, `get osd_canvas` — розмір від окулярів (HDZero 50×18). У HDZero синій LED блимнув 3 рази. В окулярах видно напругу, LQ, режим. Арм без пропелерів перевіряє, що попередження (`ARMING_DISABLED`) малюються, а в HDZero/MSP-VTX потужність виходить із LP.
4. **Потужність.** У CE-режимі виставити 25 мВт. У HDZero перевірити вкладку Video Transmitter: тип MSP, потужність із таблиці.
5. **Запис.** 60 с запису на столі. Файл відкривається на ПК, у ньому видно OSD (якщо він пишеться) і час. Познач, куди йде запис: модуль чи окуляри.
6. **Політ.** Відкрите місце, нікого ближче 15 м (для 7″ і більших та для X8 — 30 м) від точки зльоту й траєкторії польоту; за будь-якої ознаки переривання — посадка і дизарм. Зависання 60 с, потім коло 2–3 хвилини. Попередження OSD видно, запис увімкнувся сам (`Auto Record on Takeoff` у DJI). Затримка вимірюється методом із `link-digital-video`.

Перервати:
- запах
- блимання захисту від перегріву
- зникнення приймача після збереження Ports (ознака скидання конфігу)
- OSD блимає або зникає в польоті

Самоперевірка: лабораторну виконано, коли:
- **Розрахунок (без заліза)**: `hd_osd_calc.py` запущено проти `serial.h` гілки 4.5 (рядок `17 bits OK`; для 2025.12 познач у нотатках, що додано біт GIMBAL). Для свого апарата в нотатках лежать рядок `serial` і розкладання маски (сума бітів дорівнює масці, як 131073 = MSP + VTX_MSP), вердикт `validate()` (VALID, DisplayPort на потрібному UART), таблиця `set osd_*_pos` під канву своєї системи, де хоча б одну позицію перераховано вручну за зразком перевірки LQ (46, 1) → 3118, і список елементів, які притиснув би `osdInit()` на іншій канві, — він збігається з частиною 4 виводу скрипта на твоїй розкладці.
- **Залізо**: заповнено таблицю розведення (провід → пад, напруга пада від АКБ за від'єднаного модуля), на столі працював обдув, `status` і `get osd_canvas` записано, OSD видно в окулярах, є 60-секундний запис із зазначенням носія. Потужність виставлено за правилами своєї країни, `diff all` після налаштування збережено в папці апарата.

**Еталон для самоперевірки.** Правильний результат розрахунку: скрипт друкує `17 bits OK`, конфіг твого апарата — `VALID; DisplayPort on UART…` із потрібним портом, а значення `osd_*_pos` розбираються назад у ті самі x, y. Вердикт `INVALID -> whole serial config reset to defaults` найчастіше означає маску 131072 (VTX_MSP без MSP, варіант B) або четвертий порт із MSP (варіант D). `VALID; no DisplayPort port` — на порту лише MSP (варіант C): відео буде, OSD ні. Під час перевірки іншої канви еталон — частина 4 виводу: розкладка 53×20 на 50×18 втрачає рядок 18 (напруга лягає на mAh у рядку 17), на 30×16 елементи правіше стовпця 29 притискаються до нього й обрізаються.

{{diagram:bf-hd-no-osd|«Відео є, OSD немає»: спершу маска 131073, потім HD-режим і OSD, потім обмін по UART і лише потім налаштування окулярів.}}

## diagnostics
- **Симптом:** відео є, OSD в окулярах немає (питання № 11)
  - Можлива причина: маска порту 1 або 131072 замість 131073; `vcd_video_system` не HD; OSD вимкнено; TX/RX не навхрест; порт — SoftSerial.
  - Що зробити: `serial` → маска 131073 на UART модуля, `get vcd_video_system`, `feature OSD`, продзвонювання; дерево перевірок нижче.
- **Симптом:** після збереження Ports зник приймач, порти повернулися до типових значень
  - Можлива причина: VTX_MSP без MSP або четвертий порт із MSP — `isSerialConfigValid()` скинув увесь конфіг портів.
  - Що зробити: `validate()` із практики, потім виправити маску і перевірити кількість портів із MSP (≤ 3).
- **Симптом:** `set displayport_msp_serial = 3` → `INVALID NAME`
  - Можлива причина: змінну видалено в 4.4, інструкцію написано під 4.3.
  - Що зробити: нічого вводити не потрібно — порт визначається маскою 131073.
- **Симптом:** OSD з'їхав у лівий верхній кут або елементи налазять один на одного
  - Можлива причина: розкладка від SD (30×16) або від іншої HD-канви; `osdInit()` лише притискає до краю.
  - Що зробити: розкладка під свою канву (`get osd_canvas`), окремий `diff` на систему.
  - Наслідки: напруги, закритої mAh, не видно в польоті.
- **Симптом:** частина елементів OSD або попередження не малюються, решта на місці
  - Можлива причина: `displayport_msp_fonts = 0,1,2,3` за односторінкового шрифту в окулярах.
  - Що зробити: кольоровий шрифт Betaflight в окуляри або `set displayport_msp_fonts = 0,0,0,0`.
- **Симптом:** під час першого підключення окулярів польотний контролер сам перезавантажився
  - Можлива причина: окуляри надіслали `MSP_SET_OSD_CANVAS`, FC був не в HD/MSP — прошивка перемкнулася, збереглася і перезавантажилася.
  - Що зробити: нічого, це штатно; перевірити `get vcd_video_system` = HD.
- **Симптом:** модуль вимикається або запис обривається на столі
  - Можлива причина: перегрів без обдуву; в O4 холодний старт без обдуву — близько 2.5 хв.
  - Що зробити: вентилятор, не тримати ввімкненим на землі; HDZero — 0MW замість P1MW.
- **Симптом:** VTX HDZero не завантажився (немає синього LED) за підключеного USB
  - Можлива причина: АКБ підключено до польотного контролера, уже підключеного до ПК.
  - Що зробити: спершу АКБ, потім USB; живлення VTX — у межах специфікації.
- **Симптом:** DJI-пульт зв'язано, але в Receiver повзунки стоять
  - Можлива причина: жовтий S.Bus не на S.Bus-паді (F4 без інвертора), `serialrx_provider` не SBUS.
  - Що зробити: S.Bus-пад, Serial RX на цьому UART, `serialrx_provider = SBUS` (`bf-ports`).
- **Симптом:** свій логотип зник, під час увімкнення знову стандартний (аналог)
  - Можлива причина: залито інший шрифт — «Upload Font» переписує всі 256 символів, зокрема 160–255 із логотипом.
  - Що зробити: вибрати шрифт, заново підставити картинку 288 × 72, Upload Font; зберігати свій `.mcm` із логотипом.
- **Симптом:** Font Manager сірий або «Select custom image…» відмовляє
  - Можлива причина: OSD-пристрій — MSP (HD) або MAX7456 не виявлено; картинка не 288 × 72 px або в ній є пікселі не з трьох кольорів (згладжування, PNG із палітрою відтінків).
  - Що зробити: для HD шрифт змінюється в окулярах; для аналога перевірити `status` (тип OSD), експортувати картинку без згладжування строго в 0,255,0 / 0,0,0 / 255,255,255.
- **Симптом:** на аналоговому апараті OSD немає або він тремтить (питання № 12)
  - Можлива причина: у збірці є «OSD (HD)», і типове значення — `HD`/`MSP`; не та відеосистема в камери.
  - Що зробити: `set vcd_video_system = PAL` (або NTSC/AUTO), `osd_displayport_device = MAX7456` або AUTO, центрування `vcd_h_offset`/`vcd_v_offset`.


## checklist
- Знаю діапазон живлення свого модуля і звідки його брати — VBAT чи лише BEC
- TX/RX навхрест, обидві землі на польотному контролері, не SoftSerial
- На порту модуля маска 131073 і 115200, MSP увімкнено не більш як на 3 портах
- `vcd_video_system = HD`, `osd_displayport_device = MSP`, OSD увімкнено
- Знаю, що `displayport_msp_serial` видалено в 4.4
- Розкладку OSD зроблено під канву своєї системи, `displayport_msp_fonts` відповідає шрифту в окулярах
- Знаю, що логотип — символи 160–255 шрифту: на аналогу він у пам'яті MAX7456 і затирається заливанням шрифту, на HD — у шрифті окулярів
- На столі працює обдув, порядок увімкнення: антена → окуляри → АКБ → USB
- Запис перевірено, потужність виставлено за правилами країни

## references
- Betaflight io/serial.h — serialPortFunction_e, тег 2025.12.5 (FUNCTION_GIMBAL = 1 << 18) | https://raw.githubusercontent.com/betaflight/betaflight/2025.12.5/src/main/io/serial.h | primary | A
- Betaflight io/serial.h — serialPortFunction_e (FUNCTION_VTX_MSP = 1 << 17), 4.5-maintenance | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/io/serial.h | primary | A
- Betaflight io/serial.c — isSerialConfigValid(), 4.5-maintenance | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/io/serial.c | primary | A
- Betaflight osd/osd.h — OSD_POS, OSD_HD_COLS/ROWS 53×20, 4.5-maintenance | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/osd/osd.h | primary | A
- Betaflight cli/settings.c — displayport_msp_*, vcd_video_system, osd_canvas_*, 4.5-maintenance | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/cli/settings.c | primary | A
- Betaflight cli/settings.c 4.3-maintenance — displayport_msp_serial, displayport_msp_attrs | https://raw.githubusercontent.com/betaflight/betaflight/4.3-maintenance/src/main/cli/settings.c | primary | A
- Betaflight App — OSD tab (HD 53×20, канва від VTX) | https://betaflight.com/docs/wiki/app/osd-tab | primary | A
- Betaflight osd/osd.c — osdDrawLogo, osd_logo_on_arming, osd_arming_logo, 2025.12.5 | https://raw.githubusercontent.com/betaflight/betaflight/2025.12.5/src/main/osd/osd.c | primary | A
- Betaflight drivers/max7456.c — max7456WriteNvm (font NVM), 2025.12.5 | https://raw.githubusercontent.com/betaflight/betaflight/2025.12.5/src/main/drivers/max7456.c | primary | A
- Betaflight Configurator 10.10 — LogoManager.js (288×72, three colours, PNG/BMP) | https://raw.githubusercontent.com/betaflight/betaflight-configurator/10.10.0/src/js/LogoManager.js | primary | A
- Betaflight Configurator 10.10 — tabs/osd.js (Font Manager, .mcm, Upload Font) | https://raw.githubusercontent.com/betaflight/betaflight-configurator/10.10.0/src/js/tabs/osd.js | primary | A
- DJI O3 Air Unit User Manual v1.0 (розпіновка, Canvas mode, перегрів, лінкування) | https://xcopter.com/download/DJI_O3_Air_Unit_User_Manual_v1.0_ENo.pdf | primary | A
- DJI O3 Air Unit specifications | https://www.cliftoncameras.co.uk/uploads/specifications/DJI%20O3%20Air%20Unit.pdf | primary | A
- DJI O4 Air Unit / O4 Air Unit Pro specs | https://www.dji.com/o4-air-unit/specs | primary | A
- DJI O4 Air Unit Series User Manual v1 (BEC ≥ 10/13.5 Вт, час на столі) | https://hobbydrone.cz/user/related_files/dji_o4_air_unit_series_user_manual_v1_en.pdf | primary | A
- DJI FPV Air Unit specs (7.4–17.6 В, < 28 мс) | https://www.dji.com/fpv/info | primary | A
- DJI Digital FPV System Release Notes (кастомний OSD, 24 елементи) | https://manuals.plus/m/21886e9a1f15ac666e592e9149600fb1e60f9d4a47d083ae5c8f773ecd562a25 | primary | B
- Walksnail Avatar HD Pro Kit specifications | https://www.caddxfpv.com/products/walksnail-avatar-hd-pro-kit-dual-antenna | primary | A
- Walksnail Avatar kit Quickstart guide V1.1 | https://cdn.shopify.com/s/files/1/0618/3020/1566/files/Avatar_kit_Quickstart_guide_EN_CN_V1.1.pdf | primary | A
- Walksnail Avatar HD Mini VTX V3 manual (живлення 3.1–13 В, обдув на столі, CE) | https://www.rotorama.com/assets/docs/5f2b6df00100231feac11bb2a7480570/47716-1/walksnail-avatar-hd-mini-vtx-v3-manual-en.pdf | primary | A
- HDZero VTX docs — targets (живлення, BEC vs VBAT, розпіновка) | https://hd-zero.github.io/hdzero-vtx-docs/latest/vtx_targets | primary | A
- HDZero VTX docs — user manual (baud, LP_MODE, PIT_MODE, VTX table) | https://raw.githubusercontent.com/hd-zero/hdzero-vtx-docs/main/docs/vtx_user_manual.md | primary | A
- HDZero VTX docs — troubleshoot (перегрів, порядок USB/АКБ) | https://raw.githubusercontent.com/hd-zero/hdzero-vtx-docs/main/docs/vtx_troubleshoot.md | primary | A
- HDZero VTX firmware msp_displayport.c (MSP_SET_OSD_CANVAS, HD_5018) | https://raw.githubusercontent.com/hd-zero/hdzero-vtx/main/src/msp_displayport.c | primary | A
- Divimath — Latency analysis, analog vs HDZero (white paper) | https://www.helicomicro.com/wp-content/uploads/2022/09/WhitePaper-LatencyAnalysis-AnalogvsHDZero.pdf | primary | B
- fpv-wtf msp-osd README (WTFOS, displayport_msp_fonts, 4.3 vs 4.4) | https://raw.githubusercontent.com/fpv-wtf/msp-osd/main/README.md | secondary | B
- Caddx Vista unit specifications (retailer listing) | https://www.getfpv.com/caddx-vista-unit-for-dji-digital-hd-fpv-no-camera.html | secondary | B

## notes
Імена, типові значення і діапазони Betaflight — з вихідного коду 4.5-maintenance (код = 4.5.5), звірено з таблицею налаштувань 2025.12.5 (відмінностей у змінних довідника немає); маски перевірено програмою за `serial.h`, позиції — за `osd.h`. Живлення, потужність і затримка — заяви виробників; затримка HDZero — оцінка за моделлю Divimath. Логотип і шрифти: прошивка — `osd/osd.c`, `drivers/max7456.c`, `io/displayport_msp.c` (4.5.3 і 2025.12.5), застосунок — Configurator 10.10.0 (`LogoManager.js`, `tabs/osd.js`). Не перевірено: як змінювати шрифт і логотип на стороні HD-окулярів. Не перевірено: канва, яку повідомляють DJI O3/O4 і Walksnail (читай `get osd_canvas`); MSP-VTX у DJI і Walksnail; версія прошивки DJI, що дала старим окулярам Canvas mode. Порядок «окуляри → апарат» — практика, а не вимога виробника.

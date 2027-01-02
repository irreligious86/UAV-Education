---
id: bf-servos-pwm
title: "Серви, PWM і таймери: `resource SERVO`, `servo`, `smix`, SERVO_TILT і channel forwarding"
level: L2
readingTime: 50 хв
firmware: Betaflight 2025.12 (звірено з 2025.12.5); лабораторну знято на вихідному коді 4.5.x (гілка 4.5-maintenance, 7dcc851; version.h 4.5.6, останній випуск 4.5.5)
status: published
added: 2026-11-14
tags:
  - Betaflight
  - серви
  - PWM
  - таймери
  - resource
  - підвіс
  - CLI
related:
  - bf-cli
  - f-motors-esc
  - el-power-design
  - inav-setup-wing
  - ap-quadplane
  - payload-gimbal
  - bf-custom
next:
  - payload-gimbal
source: i18n/en/content/betaflight/bf-servos-pwm.md
source_hash: 76566b8ee838
---

## summary
Серва на квадрику Betaflight — це не «підключив і працює»: прошивка має вміти серви (у Cloud Build — опція SERVOS), вихід має сидіти на таймері, не зайнятому DShot, живлення — від окремого BEC, а `smix` на квадрику взагалі не застосовується. Модуль розводить три різні «PWM» (моторний PWM/OneShot, DShot, сервоімпульс 1000–2000 мкс на 50–333 Гц), пояснює таймери й канали STM32/AT32, читання `timer`, `resource`, `dma show` і перенесення серви на вільний пад, розбирає за вихідним кодом команди `servo` і `smix` (однакові в 4.5 і 2025.12), фічі SERVO_TILT і CHANNEL_FORWARDING і збирає простий підвіс пан/тілт. Лабораторна: Python-скрипт розбирає справжній конфіг SpeedyBee F405 V4 з гілки `4.5-config` і таблицю таймерів F405 з вихідного коду, знаходить пади під 50 Гц за DShot600 на моторах і рахує імпульс серви за формулами `servos.c`; потім стіл без пропів, серва від окремого BEC, тестер або осцилограф, і тест підвісу.

## theory
### Три різні «ШІМ» на одній платі
Новачок називає «ШІМом» усе, що йде з пада. Насправді це три різні сигнали:

| Сигнал | Що передається | Період / частота | У Betaflight 2025.12 |
|---|---|---|---|
| Моторний PWM | імпульс 1000–2000 мкс | `motor_pwm_rate` 480 Гц (200–32000); для PWM завжди асинхронно і не вище ніж 480 Гц, для OneShot/Multishot — лише за `use_unsynced_pwm` | `motor_pwm_protocol = PWM`, старі ESC з калібруванням |
| OneShot125 / 42 / Multishot | короткий імпульс 125–250 / 42–84 / 5–25 мкс | раз на цикл PID (синхронно) | там само; аналог, потрібне калібрування |
| DShot150/300/600 | **цифровий** 16-бітний кадр із CRC; DShot600 = 600 кбіт/с, біт 1.667 мкс, кадр ≈ 26.7 мкс | раз на цикл PID, «частоти» немає | `DSHOT600` типово; на F4/G4 з bidir прошивка сама ставить DSHOT300 (`config/config.c`) |
| Сервоімпульс | ширина 1000–2000 мкс (центр 1500) задає кут | 50 Гц (20 мс) в аналогових, до ~333 Гц у цифрових | `servo_pwm_rate` 50 (50–498) |

DShot — не ШІМ: ESC читає біти, а не ширину імпульсу. Серві байдуже, як часто приходить імпульс (у межах її специфікації), важлива **ширина**. Аналогова серва на 333 Гц може гудіти й грітися — частоту, вищу за 50 Гц, став лише для цифрових і за паспортом (в описі `servo_pwm_rate` в INAV: «більшість цифрових серв підтримують близько 330 Гц»). На 498 Гц період 2008 мкс — імпульс 2000 ще влазить, а межа CLI `servo` (до 2500 мкс) уже ні.

PWM-*входи* теж живі: `feature RX_PPM` і `RX_PARALLEL_PWM` (`input_filtering_mode`, типово OFF) захоплюють імпульси приймача таймером у режимі input capture. `USE_RX_PPM`/`USE_RX_PWM` (і в 4.5, і в 2025.12) стоять у класичному (не хмарному) блоці `common_pre.h`, а у списку опцій Cloud Build API їх немає. Для хмарної збірки вважай, що їх немає.

### Таймер, канал, пад
У STM32 (і AT32F435) ШІМ робить апаратний **таймер** TIMx: лічильник із переддільником PSC і періодом ARR. У таймера до 4 **каналів** CH1–CH4 (у TIM1/TIM8 ще інверсні CH1N–CH3N), кожен канал виведено на одну-дві ніжки через альтернативну функцію AF. Канал вибирає лише **ширину** імпульсу (регістр CCR), а **період і тактування спільні** для всього таймера. Звідси головне правило: усі виходи одного таймера працюють в одному протоколі й на одній частоті.

Цифри з лабораторної (F405, таймер на шині 84 МГц):
- DShot600: PSC 6, ARR 19 → біт 1.667 мкс (`MOTOR_DSHOT600_HZ` 12 МГц, `MOTOR_BITLENGTH` 20);
- серва 50 Гц: PSC 83, ARR 19999 → тік 1 мкс, кадр 20 мс (`servoDevInit()` → `pwmOutConfig(…, PWM_TIMER_1MHZ, 1 МГц / servo_pwm_rate, …)`).

Один таймер не може тримати обидва режими. Betaflight цього **не перевіряє**: `timerAllocate()` відмовляє, лише якщо зайнято той самий пін-канал, а сусідній канал того самого таймера віддає без питань. Серви ініціалізуються після моторів (`fc/init.c`: `motorDevInit` раніше за `servoDevInit`), тому серва на каналі моторного таймера перепише його базу часу, і DShot на цих моторах зламається. Те саме з усім, що живе на таймері: LED_STRIP (800 кГц + DMA), CAMERA_CONTROL (апаратний ШІМ 84 МГц / 128), PPM.

DShot буває двох видів. **Timer + DMA**: кожен моторний пад — канал свого таймера плюс потік DMA. **Bitbang**: мотори смикаються як GPIO через DMA, а такт задає таймер-«пейсер» TIM1 або TIM8 (`dshot_bitbang_timer` AUTO/TIM1/TIM8). За bitbang таймери моторних падів вільні, але TIM1/TIM8 чіпати не можна. `dshot_bitbang = AUTO` на F4 вмикає bitbang лише разом із `dshot_bidir`, на F7/H7/G4/AT32 — завжди (`isDshotBitbangActive()`). Конфіг плати може це перевизначити: у SpeedyBee F405 V4 `DEFAULT_DSHOT_BITBANG = OFF`. Серві DMA не потрібен; у пада серви dmaopt може бути −1.

### Як читати карту плати
- `resource` — які функції призначено на які піни (`resource SERVO 1 B15`). `resource show` — хто реально володіє пінами після завантаження, `resource show all` — плюс `timer show` і `dma show`.
- `timer show` — які канали яких таймерів зайнято і ким (`TIM12: CH2 : SERVO 1`), `timer <pin> list` — які таймери є в ніжки (`# AF9: TIM12 CH2`), `timer <pin> AF<n>` — вибрати. `timer list` без піна друкує «NOT IMPLEMENTED YET» (і в 4.5, і в 2025.12).
- `dma show` — зайняті потоки DMA, `dma pin <pin> <opt>` — змінити потік.
- Нумерація: `resource SERVO` і `resource MOTOR` рахують **з 1**, а `servo`, `smix` і вкладка Servos — **з 0**. `resource SERVO 1` = серва 0 на вкладці.
- `resource SERVO 2 B10`, коли B10 тримає `MOTOR 7`, лише друкує `NOTE: B10 already assigned to MOTOR 7.` і не відв'язує мотор. Звільняй явно: `resource MOTOR 7 NONE`.
- `servoDevInit()` бере `SERVO 1, 2, 3…` по порядку. Що він робить із порожнім, залежить від версії. У 4.5, а у 2025.12 на платах AT32 і APM32, він на ньому зупиняється: `SERVO 1 NONE` + `SERVO 2 B10` = жодної серви. У 2025.12 на STM32 він пропускає порожній і йде далі: SERVO 2 працює, але отримує, як і раніше, другий вихід зі списку нижче, а не перший. Призначай із SERVO 1 підряд, і всюди буде однаково.

{{diagram:bf-servo-timer-map|На SpeedyBee F405 V4 мотори M1–M4 цілком займають TIM4 і TIM3, тому серва йде на TIM2 (пад M7) і TIM12 (S9), а TIM12 треба звільнити від CAMERA_CONTROL.}}

### Живлення: ніколи від 5 В польотного контролера (крім мікросерви)
Серва — мотор із редуктором. MG996R за паспортом бере 500–900 мА в русі і **2.5 А на упорі** за 6 В. Дві такі серви на упорі — 5 А. BEC польотного контролера розраховано на одиниці ампер (дивись паспорт своєї плати), і він уже живить приймач, камеру й GPS. Просідання 5 В перезавантажує MCU в повітрі. Правила:
1. Серву, більшу за мікро (клас 9 г), живи від **окремого BEC** 5–6 В або 7.4–8.4 В для HV-серв, із запасом за струмом ≥ суми струмів упору.
2. **Спільна земля** BEC, серви й FC обов'язкова: сигнал міряється відносно землі FC.
3. Від FC до серви йде лише сигнал (і земля). Плюс від BEC.
4. Електроліт 470–1000 мкФ на шині серв біля роз'єму гасить кидки під час старту. Якщо серва смикається на газу — шукай спільну землю й наведення, а не «баг прошивки».
5. Серви рухаються **і в дизармі**: `writeServos()` іде кожен цикл PID без перевірки арму (крім хвостової серви трикоптера за `tri_unarmed_servo = OFF`). Підвіс смикнеться під час подачі живлення.

### Серви в Betaflight 2025.12: що зібрано і як роздаються виходи
`USE_SERVOS` стоїть у блоці `#if !defined(CLOUD_BUILD) && !defined(SITL)` файла `target/common_pre.h`. Локальна «повна» збірка серви має, а **Cloud Build — лише з опцією SERVOS** (Other Options у Cloud Build API) або з пакетом WING, який вмикає `USE_SERVOS` сам (WING — з 2025.12, у 4.5 лише SERVOS). SITL серв не має взагалі (ні в 4.5, ні в 2025.12), тому лабораторна — модель на Python. Немає команд `servo`/`smix` у CLI і вкладки Servos — отже, немає опції у збірці. До 8 серв (`MAX_SUPPORTED_SERVOS`), 1 за `USE_QUAD_MIXER_ONLY`.

Серви вмикаються, якщо їх потребує міксер (`TRI`, `FLYING_WING`, `AIRPLANE`, `CUSTOMAIRPLANE`, `CUSTOMTRI`, `GIMBAL`…) або ввімкнено `feature SERVO_TILT` / `feature CHANNEL_FORWARDING`. Порядок фізичних виходів задає `writeServos()` (вивід моделі, крок 3):
- спершу серви міксера (для `CUSTOMAIRPLANE`: SERVO 1 ← servo[2] FLAPS, SERVO 2 ← servo[3] FLAPPERON_1, … SERVO 6 ← servo[7] THROTTLE);
- потім дві серви підвісу (servo[0] — тангаж, servo[1] — крен), якщо SERVO_TILT;
- потім серви, у яких задано канал `forward` і які ще не виведено, за порядком номерів;
- потім AUX-канали, якщо CHANNEL_FORWARDING.

**`smix` на квадрику не робить нічого.** `servoTable()` викликає `servoMixer()` лише для літакових та інших «серво»-міксерів. Власні правила `smix` вантажаться лише для `CUSTOMAIRPLANE` і `CUSTOMTRI` (`servoConfigureOutput()`). У `QUADX` підвіс працює за окремою формулою SERVO_TILT.

### `servo`: кінцеві точки, rate, forward
`servo <i> <min> <max> <middle> <rate> <forward>` — 6 чисел, i = 0…7. Типово `servo 0 1000 2000 1500 100 -1`. CLI вимагає 500 ≤ min ≤ middle ≤ max ≤ 2500 і rate −100…100. `forward` — індекс RC-каналу з 0 (4 = AUX1, 5 = AUX2), −1 — немає. Документація betaflight.com (Mixer) дає старий синтаксис з `angleMin/angleMax` — ні в 4.5, ні в 2025.12 його немає. Якщо задано `forward`, замість `middle` береться канал, перерахований з 1000…2000 у min…max (`determineServoMiddleOrForwardFromChannel()`). Результат завжди обрізається в min…max. Реверс підвісу SERVO_TILT — від'ємним `rate`. Реверс forward-каналу — на пульті: min > max CLI не прийме.

`servo_center_pulse` (1500) використовується лише в `servoDevInit()` як початкове значення каналу, і `pwmOutConfig()` тут-таки обнуляє CCR. Центр задає `middle` у `servo`.

### `smix`: правила міксера серв
`smix <rule> <servo> <source> <rate> <speed> <min> <max> <box>`: rule 0…15 (`MAX_SERVO_RULES` = 2 × 8), servo 0…7, source 0…13, rate −100…100, speed 0…255, min/max 0…100 (min < max), box 0…3. Джерела: 0–2 — стабілізовані крен/тангаж/рискання (`pidSum × 0.7`, у PASSTHRU — команда стіка), 3 — газ, 4–7 — RC крен/тангаж/рискання/газ, 8–11 — AUX1–AUX4, 12–13 — тангаж/крен підвісу. Правила підсумовуються. Кожне правило ріжеться в min…max відсотків ходу **цільової** серви (0 % = min, 50 % = центр). Сума множиться на `rate` із `servo` і додається до `middle`. Особливості коду:
- правило з `rate = 0` **обриває** таблицю: усе після нього ігнорується;
- `speed` — крок на **цикл PID**: speed 10 на 8 кГц проходить 0 → 500 за 6.2 мс, практично без сповільнення;
- `smix reverse <servo> <source> r|n` перевертає знак після обмеження правила; `smix reset` стирає правила й усі реверси;
- box 1–3 — правило працює лише в режимі SERVO1–3 (є в Modes лише за `CUSTOMAIRPLANE`).

Таблиця номерів серв на сторінці Mixer (2 = ELEVATOR, 6 = THROTTLE, 7 = FLAPS) **не збігається** з `servoIndex_e` (4.5 і 2025.12): 2 = FLAPS, 3/4 = FLAPPERON_1/2, 5 = RUDDER, 6 = ELEVATOR, 7 = THROTTLE. Вір вихідному коду.

### SERVO_TILT, CAMSTAB і channel forwarding
`feature SERVO_TILT` дає дві серви підвісу й режим CAMSTAB (id 8) у Modes. Без CAMSTAB серви стоять у `middle` (або йдуть за forward-каналом). З CAMSTAB у режимі `gimbal_mode = NORMAL` (типово):

`імпульс = constrain(middle_або_forward + rate × кут_у_десятих_градуса / 50, min, max)`

Тобто **rate/5 мкс на градус** нахилу рами. Для серви, що проходить 90° за 1000 мкс (11.1 мкс/°), потрібен rate = 5 × 11.1 ≈ 56. З rate 100 підвіс перекомпенсовує в 1.8 раза й упирається в 1000/2000 уже на ±25°. `MIXTILT` змішує тангаж і крен для диференціального підвісу. Якщо камера йде не туди — міняй знак `rate`.

`feature CHANNEL_FORWARDING` виводить AUX-канали на решту виходів серв **як є**, починаючи з `channel_forwarding_start` (типово 4 = AUX1). Значення не обмежуються min/max — кінцеві точки задаються на пульті. Із SERVO_TILT forwarding починається з SERVO 3.

{{diagram:chart-bf-servo-tilt-pulse|SERVO_TILT додає rate/5 мкс на градус: за rate 100 підвіс перекомпенсовує й упирається в 1000/2000 на ±25°, rate 56 для серви 90°/1000 мкс тримає камеру з похибкою ≤ 0.3°.}}

### Довідкова таблиця
| Команда / змінна | Типово | Діапазон | Зміст |
|---|---|---|---|
| `resource SERVO <n> <pin>` | з конфігу плати (`SERVO1_PIN`…) | n 1–8, пін або NONE | пад серви; номери з 1 |
| `servo <i> <min> <max> <mid> <rate> <fwd>` | `1000 2000 1500 100 -1` | i 0–7; 500–2500; rate ±100; fwd −1…17 | кінцеві точки, масштаб, forward-канал |
| `smix <r> <servo> <src> <rate> <speed> <min> <max> <box>` | порожньо | r 0–15, src 0–13, speed 0–255, box 0–3 | правило міксера; лише `CUSTOMAIRPLANE`/`CUSTOMTRI` |
| `smix reset` / `load <mixer>` / `reverse <s> <src> <r або n>` | — | — | стерти / завантажити шаблон / реверс джерела |
| `servo_pwm_rate` | 50 Гц | 50–498 | частота кадрів усіх серв |
| `servo_center_pulse` | 1500 | 750–2250 | початкове значення каналу під час ініціалізації |
| `servo_lowpass_hz` | 0 (вимк.) | 0–400 | biquad ФНЧ серв на частоті PID (у docs — `servo_lowpass_freq`/`_enable`, таких імен немає ні в 4.5, ні в 2025.12) |
| `channel_forwarding_start` | 4 (AUX1) | 4–18 | перший RC-канал для forwarding |
| `tri_unarmed_servo` | ON | OFF/ON | хвостова серва трикоптера в дизармі |
| `gimbal_mode` | NORMAL | NORMAL/MIXTILT | формула SERVO_TILT |
| `feature SERVO_TILT` / `CHANNEL_FORWARDING` | вимк. | — | підвіс (CAMSTAB, id 8) / AUX → серви |
| `motor_pwm_protocol` | DSHOT600 (від плати) | PWM…DSHOT600, PROSHOT1000, DISABLED | протокол ESC |
| `motor_pwm_rate`, `use_unsynced_pwm` | 480, OFF | 200–32000 | частота аналогового PWM ESC |
| `dshot_bitbang`, `dshot_bitbang_timer` | AUTO, AUTO | OFF/ON/AUTO, AUTO/TIM1/TIM8 | bitbang і його таймер-пейсер |
| `camera_control_mode` | HARDWARE_PWM | HARDWARE_PWM/SOFTWARE_PWM/DAC | режим пада CAMERA_CONTROL (займає таймер у HARDWARE_PWM) |
| `timer show`, `timer <pin> list`, `dma show` | — | — | карта таймерів, AF ніжки, потоки DMA |

### INAV і ArduPilot для порівняння
| Задача | Betaflight 2025.12 | INAV 9.1 | ArduPilot 4.6 |
|---|---|---|---|
| призначити вихід | `resource SERVO n <pin>` + міксер/фіча | вкладка Mixer, `timer_output_mode <timer> <режим>`, режим AUTO, MOTORS, SERVOS або LED | `SERVOn_FUNCTION` (7 — тілт підвісу, 8 — крен) |
| кінцеві точки | `servo i min max mid rate fwd` | `servo n min max middle rate` | `SERVOn_MIN/MAX/TRIM`, `SERVOn_REVERSED` |
| міксер | `smix … min max box`, лише літакові міксери | `smix rule servo source rate speed conditionId` на будь-якій платформі | функції виходів, без smix |
| частота | `servo_pwm_rate` 50 (50–498) | `servo_pwm_rate` 50 (50–498) | `SERVO_RATE` 50 (25–400) |
| підвіс | SERVO_TILT + CAMSTAB | джерела smix 12/13 (тангаж/крен підвісу) | `MNT1_TYPE = 1` + `SERVOn_FUNCTION` 7/8 |

Правило «один таймер — один протокол» спільне для всіх трьох (в ArduPilot — групи виходів, див. модуль про QuadPlane). Літакові серви INAV — модуль про налаштування крила, підвіси ArduPilot — модуль про корисне навантаження.

**Відмінності від 4.5:** імена, типові значення й діапазони `servo_*`, команди `smix` і `servo` та формули `servos.c` однакові. У 2025.12 додано:
- читання `SERVO5_PIN`…`SERVO8_PIN` з конфігу плати в `pgResetFn_servoConfig()` (у 4.5 типово призначалися лише чотири)
- на STM32 — пропуск порожнього `SERVO n` замість зупинки на ньому (`servoDevInit()`)
- пакет WING (вмикає SERVOS)
- запис серв у Blackbox (`servo[0..7]`, `blackbox_disable_servos`)
- послідовний підвіс `gimbal_*` (функція порту GIMBAL, опція GIMBAL)
Останній серв не стосується.

### Місце в системі

- **Отримує:** вільний таймер, не зайнятий DShot, і пад із карти плати (`bf-cli`); опцію SERVOS у збірці (`bf-custom`); живлення від окремого BEC зі спільною землею (`el-power-design`); режим CAMSTAB із тумблера (`bf-modes-osd`).
- **Віддає:** сервоімпульс 1000–2000 мкс підвісу; запис `servo[0..7]` у лог (`bf-blackbox`); правило «один таймер — один протокол», спільне зі стрічкою й моторами (`bf-led-buzzer`).
- **Якщо помилитися тут:** серву призначено на канал моторного таймера → вона переписує базу часу, DShot на цих моторах ламається; прошивка цього не перевіряє, а має це вигляд відмови ESC (`f-motors-esc`, `bf-cli`). Серва живиться від 5 В FC → на упорі шина просідає, MCU перезавантажується в повітрі (`el-power-design`).

## practice
> **Паспорт лабораторної**
> - **Мета:** за картою таймерів вибрати пад для серви, що не ламає DShot, розрахувати імпульс підвісу і `smix`, потім підключити серву від окремого BEC і перевірити стабілізацію камери
> - **Обладнання та ПЗ:** Python (`examples/bf-servos-pwm/servo_lab.py`), конфіг плати з `betaflight/config` і вихідний код 4.5; плата (приклад — SPEEDYBEEF405V4), серва, окремий BEC 5–6 В, конденсатор, мультиметр, сервотестер або осцилограф
> - **Вихідні дані:** таблиця `fullTimerHardware[]` і константи `servos.h`; даташит серви (мкс/°); правила `smix` елевонів літаючого крила
> - **Кроки:** 1–6 — розрахунок на Python-моделі (таймери, пади, виходи, CAMSTAB, `smix`, частота кадрів); залізо: 1–7 — стіл без пропів (збірка, `resource`, живлення, імпульс, Servos, мотори, підвіс); політ — за бажанням
> - **Очікуваний результат:** таблиця таймерів у нотатках; вибраний пад; розрахунок `rate` та імпульсу за 10° і 20°; `timer show` після `save`; струм серви на упорі; кут камери за нахилу рами
> - **Критерії зарахування:** серва 11.11 мкс/° дає `rate` 56, 1612 і 1724 мкс; період 20 мс і 1500 ± 5 мкс; мотори без помилок; нахил рами на 20° компенсовано з похибкою ≤ 3°; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** пад серви на каналі таймера моторів — два мотори не крутяться або смикаються; M5 з увімкненим `dshot_bitbang`; `rate` залишено 100 — камера йде на 36°; серва від 5 В FC — перезавантаження
> - **Безпека:** стіл — пропи зняті, АКБ через «димовловлювач»; переривання (зняти живлення, повернути `diff all` «до») — запах, гарячий BEC або серва, перезавантаження FC, мотори смикаються, серва гуде довше ніж 2 с; політ — 1–2 м в ANGLE, нікого ближче ніж 15 м (для 7″ і більших та для X8 — 30 м); переривання — картинка трясеться сильніше, ніж без стабілізації, скидання FC, просідання 5 В в OSD

Основний шлях — Python-модель. Вивід нижче — реальний прогін на вихідному коді 4.5.5 (гілка `4.5-maintenance` дає те саме) і конфігу плати з гілки `4.5-config`; формули `servos.c` (`servoTable()`, `servoMixer()`, `writeServos()`) у 2025.12 не змінилися, а драйвери таймерів переїхали з `src/main/drivers/stm32/` у `src/platform/STM32/`, тому шлях до `timer_stm32f4xx.c` для дерева 2025.12 інший. Betaflight SITL (4.5 і 2025.12) зібрано без `USE_SERVOS` (умова `!defined(SITL)` у `common_pre.h`), тож серву в симуляторі не спробуєш. Скрипт `examples/bf-servos-pwm/servo_lab.py` читає конфіг плати з `betaflight/config` гілки `4.5-config` і вихідний код 4.5: таблицю `fullTimerHardware[]` (`timer_stm32f4xx.c`), константи `servos.h`, `servos.c`, `dshot_dpwm.h`. Потім він повторює `timerGetByTagAndIndex()`, `servoDevInit()`, `writeServos()`, `servoTable()` і `servoMixer()` з цілочисельною арифметикою C.

**Як його запустити.** Файл лежить у файлах курсу (кнопка «Файли лаби» цього уроку або `git clone` курсу). Потрібен лише Python 3: ні пакетів, ні польотника. Скрипту потрібні два завантаження: вихідний код Betaflight 4.5 (близько 170 МБ) і репозиторій конфігів плат `betaflight/config` (близько 6 МБ, гілка `4.5-config`). Це перші дві команди в кроці 1. Третю запускай із папки курсу, тієї, де лежить `examples/`: першим аргументом шлях до `config.h` своєї плати, другим — до папки `src/main` вихідного коду. Скрипт друкує шість розділів, від `== 1.` до `== 6.`, по одному на крок нижче, і нічого не зберігає. Модель написана для STM32F405; для іншого процесора скрипт чесно зупиниться. Якщо він зупинився з `expected firmware code not found`, у цьому вихідному коді змінився шматок логіки, який повторює модель.

### Крок 1. Карта таймерів справжньої плати
```bash
git clone --depth 1 -b 4.5.5 https://github.com/betaflight/betaflight.git ~/src/betaflight-4.5
git clone --depth 1 -b 4.5-config https://github.com/betaflight/config.git ~/src/betaflight-config
python3 -I examples/bf-servos-pwm/servo_lab.py ~/src/betaflight-config/configs/SPEEDYBEEF405V4/config.h ~/src/betaflight-4.5/src/main
```

Ядро розбору — номер входження піна в таблиці таймерів (`TIMER_PIN_MAP(i, pin, occurrence, dmaopt)`):

```python
def timer_by_occurrence(rows, pin, occ):
    n = 0
    for p, tim, ch in rows:
        if p == pin:
            n += 1
            if n == occ:
                return tim, ch
```

```text
== 1. Timer map of SPEEDYBEEF405V4 (STM32F405), dshot_bitbang default DSHOT_BITBANG_OFF ==
resource         pin   timer  ch       clock  dmaopt
MOTOR1           B06   TIM4   CH1     84 MHz    0
MOTOR2           B07   TIM4   CH2     84 MHz    0
MOTOR3           B00   TIM3   CH3     84 MHz    0
MOTOR4           B01   TIM3   CH4     84 MHz    0
MOTOR5           C08   TIM8   CH3    168 MHz    0
MOTOR6           C09   TIM8   CH4    168 MHz    0
MOTOR7           B10   TIM2   CH3     84 MHz    0
MOTOR8           A15   TIM2   CH1     84 MHz    0
SERVO1           B15   TIM12  CH2     84 MHz   -1
CAMERA_CONTROL   B14   TIM12  CH1     84 MHz   -1
LED_STRIP        A08   TIM1   CH1    168 MHz    0
RX_PPM/UART2_RX  A03   TIM9   CH2    168 MHz   -1
```

Пад S9 (B15) уже призначено як `SERVO 1` у конфігу плати, але він ділить TIM12 із CAMERA_CONTROL (B14). `USE_CAMERA_CONTROL` вмикається автоматично, якщо у плати є `CAMERA_CONTROL_PIN` і у збірці є VTX (`common_post.h`).

### Крок 2. Які пади витримають 50 Гц за DShot600
```text
== 2. Pads for a 50 Hz servo with DShot600 on MOTOR1-4 (TIM3, TIM4) ==
TIM3: DShot600 needs PSC 6 ARR 19 (bit 1.667 us); a 50 Hz servo needs PSC 83 ARR 19999 (frame 20 ms) -> one timer cannot do both
pad/resource     timer  shares timer with  timer DShot (board)          dshot_bitbang = ON
MOTOR5           TIM8   MOTOR6             OK                           RISK: bitbang pacer
MOTOR6           TIM8   MOTOR5             OK                           RISK: bitbang pacer
MOTOR7           TIM2   MOTOR8             OK                           OK
MOTOR8           TIM2   MOTOR7             OK                           OK
SERVO1           TIM12  CAMERA_CONTROL     only if CAMERA_CONTROL off   only if CAMERA_CONTROL off
LED_STRIP        TIM1   -                  OK                           RISK: bitbang pacer
RX_PPM/UART2_RX  TIM9   -                  NO: UART RX pin              NO: UART RX pin
(bitbang pacer timers: TIM1, TIM8; serial RX: UART2 on A03)
servoDevInit(): outputs are taken in order until the first empty SERVO resource
  SERVO 1 NONE, SERVO 2 B10              -> active: none
  SERVO 1 B15, SERVO 2 NONE, SERVO 3 A15 -> active: SERVO 1=B15
```

Останні три рядки — поведінка 4.5. Betaflight 2025.12 на STM32 порожній SERVO пропускає: у першому випадку працював би SERVO 2 на B10, у другому — SERVO 1 і SERVO 3.

Висновок: для підвісу з двох серв найкращі пади — S9 (TIM12, після відв'язування камери) і M7 (TIM2). M7 надійніший за M5: TIM2 не чіпає ні DShot на TIM3/TIM4, ні bitbang, якщо його хтось увімкне пізніше. Готовий конфіг (відповідь на часте питання «як перенести серву на вільний пад, не зламавши DShot»):

```
resource CAMERA_CONTROL NONE
resource MOTOR 7 NONE
resource SERVO 2 B10
feature SERVO_TILT
servo 0 1000 2000 1500 56 -1
servo 1 1000 2000 1500 56 -1
save
```

Після перезавантаження `timer show` має показати `TIM2: CH3 : SERVO 2`, `TIM12: CH2 : SERVO 1`, мотори на TIM3/TIM4 (формат рядків — за `showTimers()` у `cli.c`).

### Крок 3. Що опиниться на кожному виході
```text
== 3. What ends up on each output ==
QUADX + SERVO_TILT + CHANNEL_FORWARDING:
   SERVO 1 <- servo[0] GIMBAL_PITCH; SERVO 2 <- servo[1] GIMBAL_ROLL; SERVO 3 <- rcData[4] = AUX1 raw, not constrained; SERVO 4 <- rcData[5] = AUX2 raw, not constrained ...
CUSTOMAIRPLANE (no features):
   SERVO 1 <- servo[2] FLAPS; SERVO 2 <- servo[3] FLAPPERON_1; SERVO 3 <- servo[4] FLAPPERON_2; SERVO 4 <- servo[5] RUDDER ...
```

Пана (рискання) камери в SERVO_TILT немає. Для пан/тілт без стабілізації простіше CHANNEL_FORWARDING: крутилка AUX1 → SERVO 1 (тілт), AUX2 → SERVO 2 (пан). Для тілту зі стабілізацією — SERVO_TILT, а пан через forwarding ляже на SERVO 3.

### Крок 4. Імпульс підвісу в CAMSTAB
```text
== 4. The gimbal pulse in CAMSTAB ==
servo: 90 deg over 1000 us -> 11.11 us/deg; firmware adds rate/5 us per deg -> rate = 5*11.11 = 56
 pitch |  rate 100 servo° |   rate 56  error
  -30° |   1000 us -45.0° |   1164 us  -0.2°
  -10° |   1300 us -18.0° |   1388 us  -0.1°
   10° |   1700 us +18.0° |   1612 us  +0.1°
   20° |   1900 us +36.0° |   1724 us  +0.2°
   30° |   2000 us +45.0° |   1836 us  +0.2°
forward AUX pot at 1300 us as tilt offset, pitch +10 deg, rate 56: 1412 us; CAMSTAB off: 1300 us
```

З rate 100 за нахилу 20° серва йде на 36° — камера «клює» у зворотний бік. Rate 56 тримає горизонт із похибкою ≤ 0.3°. Forward-канал (`servo 0 1000 2000 1500 56 4`) дає пілотові змогу задавати кут тілту крутилкою, стабілізація додається зверху.

### Крок 5. `smix` на літаковому міксері
Елевони літаючого крила з RC-джерел:
- `smix 0 3 4 100 0 0 100 0`
- `smix 1 3 5 100 0 0 100 0`
- `smix 2 4 4 -100 0 0 100 0`
- `smix 3 4 5 100 0 0 100 0`

```text
== 5. smix on an airplane mixer ==
smix 0 3 4 100 0 0 100 0 / smix 1 3 5 100 0 0 100 0 / smix 2 4 4 -100 0 0 100 0 / smix 3 4 5 100 0 0 100 0
RC roll 1700 pitch 1300 -> servo3 (SERVO 2 pad) 1500 us, servo4 (SERVO 3 pad) 1100 us
servo 3 1100 1900 1480 60 -1, roll 1700 pitch 1300 -> servo3 1480 us (rate 60 % of 0, middle 1480)
same servo, roll 2000 pitch 2000 -> servo3 1900 us (each rule clamped to +-400 = width/2, 800*60/100 = 480, 1480+480 = 1960 -> max 1900)
rule min 30 max 70 (width 1000 -> limits -200..+200), roll 2000 -> servo3 1700 us
smix reverse 4 5 r, pitch 1300 -> servo3 1300 us, servo4 1700 us (servo 4 pitch reversed)
rule 1 with rate 0 -> table ends there: 1 of 4 rules active
speed 10, PID 8000 Hz: 0 -> 500 (1500 -> 2000 us) in 50 loops =    6.2 ms
```

Ланцюжок такий: правило → обрізання min/max правила → сума → × `rate` серви → + `middle` → обрізання min/max серви. Серва 3 (FLAPPERON_1) виходить на пад SERVO 2: перший фізичний вихід зайнято FLAPS.

### Крок 6. Частота кадрів
```text
== 6. The frame rate ==
333 Hz: period  3003 us, ARR  3002; 1000-2000 us: OK; CLI max OK
498 Hz: period  2008 us, ARR  2007; 1000-2000 us: OK; CLI max max 2500 us >= period
```

### Перехід на реальне залізо
**Стіл, пропи зняті, АКБ через «димовловлювач».**
1. `diff all` → файл «до». Перевір збірку: `servo` і `smix` є в `help` (список опцій — за BUILD KEY зі `status`). Немає — перезбери з SERVOS.
2. Уведи конфіг кроку 2 під свою плату: спершу `timer <pin> list` і `resource show all`. Пад серви не має ділити таймер із моторами, LED_STRIP, CAMERA_CONTROL і пейсером bitbang. Після `save` перевір `timer show`.
3. Живлення: окремий BEC 5–6 В (за сервою), земля BEC ↔ GND FC, сигнал із пада. Конденсатор 470–1000 мкФ на шині. Мультиметром на упорі (рукою притримай качалку на 1 с) запиши струм. Він має бути менший за номінал BEC.
4. Імпульс: тестер серв у режимі вимірювання або осцилограф/логічний аналізатор на паді. Очікувано: період 20.0 мс (50 Гц), ширина 1500 ± 5 мкс у центрі. Пульт → AUX: 1000/2000 мкс на краях forward-каналу.
5. Betaflight App → Servos (номери з 0) або Motors: значення збігаються із заміром. Підбери `min`/`max` так, щоб серва не впиралася в механіку: гудіння і струм на краю — ознака упору. Скороти хід на 20–50 мкс.
6. Мотори: на вкладці Motors без пропів кожен мотор крутиться від свого повзунка, DShot-помилок немає. Серва при цьому не смикається.
7. Підвіс: `feature SERVO_TILT`, CAMSTAB на тумблер. Нахили раму рукою на 20° за тангажем — камера має лишитися горизонтальною (рівень або застосунок-рівнемір на камері, допуск ±3°). Іде вдвічі далі — зменш `rate`. Іде не в той бік — зміни знак.

**Переривання:** запах, гарячий BEC або серва, перезавантаження FC під час руху серви, мотори смикаються або не армляться після `resource`, серва гуде у спокої довше ніж 2 с — вимкни живлення й поверни `diff all` «до».

**Політ (за бажанням):** зависання 1–2 м в ANGLE, CAMSTAB увімкнено; відкрите місце, нікого ближче ніж 15 м (для 7″ і більших та для X8 — 30 м). Переривання:
- тремтіння картинки сильніше, ніж без стабілізації (увімкни `servo_lowpass_hz` 20–40)
- скидання FC
- просідання 5 В в OSD

Самоперевірка: лабораторну виконано, коли:
- (модель) скрипт запущено на конфігу своєї або навчальної плати й вихідному коді (запиши версію); таблицю таймерів збережено в нотатках (для SPEEDYBEEF405V4 вона збігається з кроком 1), і вибрано пад серви, для якого стовпець «shares timer with» не містить жодного мотора, LED_STRIP, CAMERA_CONTROL або пейсера bitbang;
- (модель) пораховано `rate` SERVO_TILT для своєї серви (`rate` = 5 × мкс/° з паспорта) та імпульс за нахилу 10° і 20°; контроль формули — серва 11.11 мкс/° дає `rate` 56, 1612 і 1724 мкс;
- (залізо) `timer show` після `save` показує серву на своєму таймері, мотори без помилок, на осцилографі або тестері 20 мс і 1500 ± 5 мкс;
- (залізо) серва живиться від окремого BEC зі спільною землею, струм упору записано, нахил рами на 20° компенсується з похибкою ≤ 3°.

**Еталон для самоперевірки.** Пад не ламає DShot, якщо його таймер не обслуговує жодного мотора: один таймер не тримає водночас базу DShot600 (PSC 6, ARR 19) і кадр 50 Гц (PSC 83, ARR 19999). Для навчальної плати правильна відповідь — S9 на TIM12 після `resource CAMERA_CONTROL NONE` і M7 на TIM2, а `timer show` показує `TIM2: CH3 : SERVO 2` і `TIM12: CH2 : SERVO 1`. Вибрано M5 — з увімкненим `dshot_bitbang` TIM8 зайнято пейсером. Після перенесення два мотори не крутяться або смикаються — пад серви стоїть на каналі моторного таймера. Імпульс за 20° вийшов 1900 мкс, а камера пішла на 36° — залишено `rate` 100 замість порахованого.

## diagnostics
- **Симптом:** у CLI немає команд `servo`/`smix`, вкладки Servos немає
  - Можлива причина: Cloud Build без опції SERVOS (`USE_SERVOS` лише у класичному (не хмарному) блоці `common_pre.h`).
  - Що зробити: перезібрати з SERVOS, відновити `diff all`.
- **Симптом:** серва не ворушиться, `resource` має правильний вигляд
  - Можлива причина: `SERVO 1` порожній (4.5, а також 2025.12 на AT32/APM32 зупиняються на першому порожньому), не ввімкнено фічу або міксер без серв, пін іще тримає `MOTOR n`.
  - Що зробити: `resource show` — власником піна має бути SERVO; призначати з SERVO 1 підряд; `resource MOTOR n NONE`; `feature SERVO_TILT` або `CHANNEL_FORWARDING`.
- **Симптом:** після перенесення серви два мотори не крутяться або смикаються
  - Можлива причина: пад серви на каналі моторного таймера — `servoDevInit()` переписав базу часу DShot.
  - Що зробити: `timer show`, перенести серву на таймер без моторів (на SpeedyBee F405 V4 — TIM2/M7).
- **Симптом:** `smix` уведено, а на квадрику нічого не відбувається
  - Можлива причина: правила `smix` застосовуються лише в `CUSTOMAIRPLANE`/`CUSTOMTRI`; правило з rate 0 обриває таблицю.
  - Що зробити: для підвісу — SERVO_TILT і `servo … rate`; для літака — `mixer CUSTOMAIRPLANE`, правила підряд із 0.
- **Симптом:** камера стабілізується надто сильно або у зворотний бік
  - Можлива причина: `rate` 100 дає 20 мкс/°; знак не той.
  - Що зробити: rate = 5 × (мкс/° серви), знак — за тестом нахилом.
- **Симптом:** серва впирається й гуде на краях forward-каналу
  - Можлива причина: CHANNEL_FORWARDING видає RC як є, min/max `servo` не діють.
  - Що зробити: обмежити хід на пульті (endpoints каналу) або перейти на SERVO_TILT із forward-полем.
- **Симптом:** FC перезавантажується, коли серва рухається
  - Можлива причина: серва на 5 В FC, просідання за струму упору.
  - Що зробити: окремий BEC, спільна земля, конденсатор; перевірити струм упору.
  - Наслідки: у польоті — дизарм і падіння.
- **Симптом:** кнопки камери через CAMERA_CONTROL перестали працювати після налаштування серви
  - Можлива причина: CAMERA_CONTROL у HARDWARE_PWM на тому самому таймері (на SpeedyBee F405 V4 — TIM12).
  - Що зробити: `resource CAMERA_CONTROL NONE` або `set camera_control_mode = SOFTWARE_PWM` (є на F405), або серву на інший таймер.
- **Симптом:** аналогова серва гріється й гуде
  - Можлива причина: `servo_pwm_rate` вище за її специфікацію.
  - Що зробити: повернути 50 Гц; 200–333 Гц — лише для цифрових за паспортом.

## checklist
- У збірці є SERVOS (команди `servo`/`smix` у CLI)
- Пад серви перевірено `timer <pin> list` і `timer show`: його таймер не ділить ні мотор, ні LED_STRIP, ні CAMERA_CONTROL, ні пейсер bitbang
- `resource SERVO` призначено підряд з 1, старих власників пінів звільнено
- Серва живиться від окремого BEC, земля спільна, конденсатор на шині
- Імпульс перевірено приладом: 20 мс і 1500 мкс у центрі, краї без упору
- Для підвісу `rate` пораховано за паспортом серви, знак перевірено нахилом
- Мотори на вкладці Motors без помилок після зміни `resource`
- `diff all` до і після збережено

## references
- servos.c — Betaflight 2025.12.5 (ті самі формули; SERVO5_PIN…SERVO8_PIN) | https://raw.githubusercontent.com/betaflight/betaflight/2025.12.5/src/main/flight/servos.c | primary | A
- servos.c — Betaflight 4.5-maintenance (servoTable, servoMixer, writeServos) | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/flight/servos.c | primary | A
- servos.h — servoIndex_e, input sources, defaults, Betaflight 4.5-maintenance | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/flight/servos.h | primary | A
- pwm_output.c — servoDevInit, pwmOutConfig, Betaflight 4.5-maintenance | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/drivers/stm32/pwm_output.c | primary | A
- pwm_output_hw.c — servoDevInit на STM32, Betaflight 2025.12.5 | https://raw.githubusercontent.com/betaflight/betaflight/2025.12.5/src/platform/STM32/pwm_output_hw.c | primary | A
- timer_common.c — timerAllocate, Betaflight 4.5-maintenance | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/drivers/timer_common.c | primary | A
- timer_stm32f4xx.c — fullTimerHardware and timerClock for F4 | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/drivers/stm32/timer_stm32f4xx.c | primary | A
- cli.c — servo, smix, resource, timer, dma commands, Betaflight 4.5-maintenance | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/cli/cli.c | primary | A
- common_pre.h — USE_SERVOS outside Cloud Build and SITL | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/target/common_pre.h | primary | A
- camera_control.c — CAMERA_CONTROL hardware PWM on a timer | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/drivers/stm32/camera_control.c | primary | B
- SPEEDYBEEF405V4 config.h — betaflight/config, branch 4.5-config | https://raw.githubusercontent.com/betaflight/config/4.5-config/configs/SPEEDYBEEF405V4/config.h | primary | A
- Servos & Servo Tilt — Betaflight docs | https://betaflight.com/docs/wiki/guides/current/Servos-And-SERVO_TILT-for-3-1 | primary | B
- Mixer (servo and smix sections) — Betaflight docs | https://betaflight.com/docs/wiki/guides/current/Mixer | primary | C
- Cloud Build API (build options SERVOS, WING) — Betaflight docs | https://betaflight.com/docs/development/API/Cloud-Build-API | primary | B
- INAV 9.1.0 settings.yaml (servo_pwm_rate, servo_lpf_hz) | https://raw.githubusercontent.com/iNavFlight/inav/9.1.0/src/main/fc/settings.yaml | primary | B
- ArduPilot SRV_Channels.cpp, ArduCopter-stable (SERVO_RATE) | https://raw.githubusercontent.com/ArduPilot/ardupilot/ArduCopter-stable/libraries/SRV_Channel/SRV_Channels.cpp | primary | B
- MG996R datasheet — Tower Pro (stall current 2.5 A at 6 V) | https://people.ece.cornell.edu/land/courses/ece4760/FinalProjects/f2017/kmv48_rp625/kmv48_rp625/kmv48_rp625/MG996RTowerPro.pdf | secondary | B

## notes
Сторінка Mixer на betaflight.com у частині серв застаріла відносно коду 4.5 і 2025.12: синтаксис `servo` з `angleMin/angleMax` (у коді — 6 чисел), `servo_lowpass_freq`/`servo_lowpass_enable` (у коді — одна `servo_lowpass_hz`), таблиця номерів серв для `smix` (у коді 2 = FLAPS, 6 = ELEVATOR, 7 = THROTTLE), «speed per loop (1 ms default)» (цикл PID зараз 8 кГц), «smix reverse per-profile» (реверси лежать у `servoParams`, профілів серв немає). Сторінка Servos & Servo Tilt правильно говорить про нумерацію `resource` з 1, але її приклади для F1/F3 (NAZE32, SPRacing F3) до 4.5 не стосуються. Аудит курсу передбачав серво-лабораторну в SITL. SITL (4.5 і 2025.12) зібрано без `USE_SERVOS`, тому тут модель.

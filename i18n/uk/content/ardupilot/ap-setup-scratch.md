---
id: ap-setup-scratch
title: "ArduPilot з нуля: Copter через Mission Planner / QGC"
level: L2
readingTime: 55 хв
firmware: ArduCopter 4.7 (звірено з 4.7.3; виводи SITL знято на Copter-4.6.3)
status: published
added: 2026-11-10
tags:
  - ArduPilot
  - налаштування з нуля
  - калібрування
  - Mission Planner
  - SITL
related:
  - ap-intro
  - ap-sitl
  - ap-safety-fs
  - ap-tuning
  - ap-logs
  - ap-ekf
  - link-elrs
  - f-motors-esc
next:
  - ap-tuning
source: i18n/en/content/ardupilot/ap-setup-scratch.md
source_hash: e061391725e4
---

## summary
Один квадрокоптер від порожнього польотного контролера до записаного в лог першого зависання, у порядку 17 кроків налаштування: прошивка із завантажувачем, карта портів `SERIALn_PROTOCOL`, ELRS-приймач (`SERIALn_PROTOCOL = 23`, `RC_PROTOCOLS`), калібрування радіо, DShot або PWM із калібруванням ESC, Motor Test і `MOT_SPIN_ARM/MIN`, акселерометр і компас, калібрування датчика АКБ за мультиметром і зарядкою, OSD, failsafe, зависання Stabilize → AltHold → Loiter, `MOT_THST_HOVER`, QuikTune/AutoTune і бекап `.param`. Основний шлях — SITL (`sim_vehicle.py`; імена параметрів — для Copter 4.7.2, виводи знято на Copter-4.6.3), кроки, яких у симуляторі немає, — на столі без пропів і в полі. Лабораторна: `.param` до і після, лог зависання з `MOT_THST_HOVER` 0.2–0.5 і записані RC- та battery-failsafe.

## theory
### Що вважаємо апаратом
Приклад на весь модуль:
- квадрик X на 7" пропах
- 1.4 кг
- 6S LiPo 4000 мА·год
- польотний контролер на H7 із барометром і SD-картою
- 4-в-1 ESC на BLHeli32/AM32
- ELRS-приймач
- GPS із компасом на щоглі
- аналогове відео
Тяга мотора 2806.5 з пропом 7×3.5 — близько 1200 г (модуль f-aero-props), T/W ≈ 4 × 1.2 / 1.4 = 3.4, очікуваний газ зависання `MOT_THST_HOVER` ≈ 1/3.4 ≈ 0.29.

Версія: ArduCopter 4.7 (звірено з вихідним кодом і параметрами 4.7.2). Імена, які відрізняються від 4.6 (повна таблиця — модуль ap-intro): `ARMING_SKIPCHK` (до 4.7 — `ARMING_CHECK`, зміст обернений), `RTL_ALT_M` у метрах (до 4.7 — `RTL_ALT` у сантиметрах), `PSC_D_ACC_P/I` (до 4.7 — `PSC_ACCZ_P/I`, значення в 10 разів більші). Виводи SITL у практиці знято на Copter-4.6.3 і залишено без змін.

### 17 кроків і де кожен виконується
| # | Крок | Що в ArduCopter 4.7 | Де | Докладно |
|---|---|---|---|---|
| 1 | Прошивка, бекап | `_with_bl.hex` через DFU, далі `.apj`; `.param` до змін | стіл, SITL | цей модуль |
| 2 | Рама, орієнтація | `FRAME_CLASS`, `FRAME_TYPE`, `AHRS_ORIENTATION` | SITL | ap-intro |
| 3 | Порти | `SERIALn_PROTOCOL`: 2 MAVLink2, 5 GPS, 23 RCIN, 16 ESC-телеметрія, 42 DisplayPort | SITL | цей модуль |
| 4 | Приймач | `SERIALn_PROTOCOL = 23`, `RC_PROTOCOLS`, `RC_OPTIONS`, `RSSI_TYPE = 3`, bind | стіл | link-elrs |
| 5 | Канали | `RCMAP_*`, калібрування `RCn_MIN/MAX/TRIM` | стіл | цей модуль |
| 6 | Протокол моторів | `MOT_PWM_TYPE`, `SERVO_DSHOT_ESC`, `SERVO_BLH_*` | SITL, стіл | f-motors-esc |
| 7 | Порядок, напрямок | Motor Test A–D, `SERVO_BLH_RVMASK` | SITL, стіл | цей модуль |
| 8 | ESC, холості | `ESC_CALIBRATION` (лише PWM), `MOT_SPIN_ARM/MIN` | стіл | цей модуль |
| 9 | Accel, компас | 6 положень, Onboard Mag Calibration | стіл (SITL) | ap-ekf |
| 10 | Датчик АКБ | `BATT_MONITOR`, `BATT_VOLT_MULT`, `BATT_AMP_PERVLT`, `BATT_AMP_OFFSET` | SITL, стіл | цей модуль |
| 11 | Режими, арм | `FLTMODE_CH`, `FLTMODE1..6`, `RCx_OPTION`, pre-arm | SITL | ap-intro |
| 12 | Failsafe | `FS_THR_ENABLE/VALUE`, `BATT_FS_LOW_ACT/CRT_ACT` | SITL, стіл | ap-safety-fs |
| 13 | OSD | `OSD_TYPE`: 1 MAX7456, 5 MSP DisplayPort | стіл | цей модуль |
| 14 | GPS, дім, RTL | `GPS1_TYPE`, `RTL_ALT_M` | SITL | ap-ekf |
| 15 | Перше зависання | Stabilize → AltHold → Loiter, `MOT_HOVER_LEARN = 2` | SITL → поле | цей модуль |
| 16 | Перший тюн | notch, QuikTune або AutoTune | поле | ap-tuning |
| 17 | Лог і бекап | `.BIN`, `.param`, порівняння файлів | SITL, поле | ap-logs |

{{diagram:ap-setup-flow|17 кроків налаштування ArduCopter 4.7: SITL проходить більше половини ланцюжка, а bind, калібрування радіо та ESC, OSD і тюн існують лише на залізі — і пропи з'являються лише на кроці 15.}}

### Завантажувач і два формати файла
ArduPilot на ChibiOS ставиться у два етапи. Першого разу на платі немає завантажувача ArduPilot (стоїть Betaflight або заводська прошивка), тому пишуть `arducopter_with_bl.hex` — завантажувач плюс прошивка — через DFU: затиснути BOOT, вставити USB, STM32CubeProgrammer. Файл `.apj` цим шляхом не прошити: його розуміє лише завантажувач ArduPilot. Усі наступні оновлення — `.apj` через Mission Planner (Install Firmware або Load custom firmware) чи QGroundControl (Vehicle Setup → Firmware, плату вставляти після відкриття вкладки). Файли лежать на firmware.ardupilot.org у теці Copter → stable (або stable-4.7.2) → ім'я плати, що збігається з її hwdef. DFU-завантажувач STM32 зашито в ПЗП, тому повернутися на Betaflight можна тим самим DFU; перед прошиванням збережи `diff all` з Betaflight CLI.

### Калібрування, які рахуються формулами
Аналоговий датчик АКБ в `AP_BattMonitor_Analog.cpp`: V = (V_pin − `BATT_VLT_OFFSET`) × `BATT_VOLT_MULT`, I = (V_pin − `BATT_AMP_OFFSET`) × `BATT_AMP_PERVLT`. Звідси:

- новий `BATT_VOLT_MULT` = старий × V_мультиметр / V_GCS;
- новий `BATT_AMP_OFFSET` = старий + I₀ / `BATT_AMP_PERVLT`, де I₀ — показання при нульовому струмі;
- новий `BATT_AMP_PERVLT` = старий × I_кліщі / I_GCS = старий × мА·год_зарядки / мА·год_контролера.

Спочатку нуль, потім нахил: масштаб, підібраний при неправильному нулі, правильний лише в одній точці.

{{diagram:chart-ap-batt-cal|Розібраний приклад: датчик реально дає 0.0125 В + I/44 А/В. Із заводськими 0 В і 40 А/В GCS показує 0.50 А у спокої та 9.59 А при 10 А на кліщах; зміщення 0.0125 В прибирає нуль (9.09 А), масштаб 40 × 10/9.09 = 44 дає точні 10.0 А.}}

Мотори: вихід = `MOT_SPIN_MIN` + (`MOT_SPIN_MAX` − `MOT_SPIN_MIN`) × r, де r — тяга після лінеаризації `MOT_THST_EXPO`; PWM = `MOT_PWM_MIN` + вихід × (`MOT_PWM_MAX` − `MOT_PWM_MIN`). `MOT_THST_HOVER` (0.125–0.6875, типово 0.35) — тяга зависання в частках від максимальної, тому ≈ 1 / (T/W). Значення 0.2–0.5 відповідає T/W від 5 до 2: нижче — газ надто «різкий», вище — немає запасу на маневр і вітер.

### Чому не армиться: `ARMING_SKIPCHK` і повідомлення PreArm
Поки апарат не заармлено, прошивка раз на секунду проганяє передармові перевірки (pre-arm checks), а в момент команди арму — ще раз і плюс фінальні перевірки арму. Причина відмови приходить текстом у повідомленні STATUSTEXT (`AP_Arming.cpp`, `check_failed`). Префікс каже, коли, а не що: `PreArm:` — фоновий прогін, текст повторюється раз на 30 с, а якщо перевірки щойно перестали проходити — одразу, але не раніше ніж через 4 с після попереднього показу; `Arm:` — той самий текст у відповідь на спробу арму, плюс фінальні перевірки, які у фоні не виконуються (газ, нахил, режим, дублі `RCx_OPTION`). Тому в таблиці нижче повідомлення `PreArm: X` при спробі арму приходить як `Arm: X`. Mission Planner показує текст на HUD і у вкладці Messages, QGC — у вікні повідомлень. Параметр причину не повідомляє: `ARMING_SKIPCHK` лише обирає, які групи перевірок пропустити.

`ARMING_SKIPCHK` (з 4.7, типово 0 — нічого не пропускати) — маска груп, які **пропускаються**. У 4.6 був `ARMING_CHECK` з оберненим змістом: маска виконуваних, 1 = усі. Під час першого запуску 4.7 прошивка переносить старе значення сама (`AP_Arming::init`): `ARMING_CHECK = 1` (і будь-яке значення з бітом 0) → 0, `ARMING_CHECK = 0` → −1, будь-яка інша маска → її інверсія за бітами 1–20.

| Біт | Значення | Група (ім'я в GCS) | Що перевіряє |
|---|---|---|---|
| 1 | 2 | Barometer | здоров'я баро; у коптера ще розбіжність висоти баро та EKF (`Altitude disparity`) |
| 2 | 4 | Compass | здоров'я, калібрування, зміщення, модуль поля, узгодженість компасів |
| 3 | 8 | GPS lock | фікс, HDOP, узгодженість приймачів між собою і з AHRS, точка дому |
| 4 | 16 | INS | гіроскопи й акселерометри: здоров'я, калібрування, узгодженість; нахил у момент арму |
| 5 | 32 | Parameters | суперечливі параметри: `FS_THR_VALUE`, `FRAME_CLASS`, `PILOT_SPD_UP`, `PSC`/`ATC` |
| 6 | 64 | RC Channels | RC є, калібрування, газ вище порога failsafe; у момент арму — газ унизу і дублі `RCx_OPTION` |
| 7 | 128 | Board voltage | живлення плати від `BRD_VBUS_MIN` (4.3 В) до 5.8 В |
| 8 | 256 | Battery Level | монітор здоровий, напруга і ємність вище `BATT_ARM_VOLT/MAH` і порогів failsafe |
| 9 | 512 | Airspeed | лише ArduPlane; у коптера біта в описі немає |
| 10 | 1024 | Logging Available | лог пишеться, SD-карта є |
| 11 | 2048 | Hardware safety switch | кнопку безпеки натиснуто |
| 12 | 4096 | GPS Configuration | GPS прийняв конфігурацію від польотного контролера |
| 13 | 8192 | System | сховище параметрів, частота основного циклу, пам'ять terrain і ADS-B, CAN |
| 14 | 16384 | Mission | обов'язкові пункти місії, rally |
| 15 | 32768 | Rangefinder | далекомір |
| 16 | 65536 | Camera | камера і підвіс |
| 17 | 131072 | AuxAuth | зовнішній дозвіл арму (скрипт, компаньйон) |
| 18 | 262144 | VisualOdometry | візуальна одометрія |
| 19 | 524288 | FFT | FFT для гармонічного notch |
| 20 | 1048576 | — (OSD) | є в `AP_Arming.h`, але не в описі параметра: GCS не покаже для нього прапорець |

Значення −1 пропускає всі групи, включно з майбутніми, і при армі приходить `Warning: Arming Checks Disabled`. Обов'язкові перевірки лишаються і тоді: оцінка положення і висоти для обраного режиму (`AHRS: …`, `Need Position Estimate`, `Need Alt Estimate`, `EKF … variance`), калібрування радіо, що триває, два порти з протоколом приймача, перевірки моторів і `Motor Interlock`, а при армі — здоров'я AHRS і компаса та те, що режим дозволяє арм (`AP_Arming_Copter::arm_checks`). Газ, нахил, кнопку безпеки та E-Stop при −1 прошивка вже не перевіряє. Правило: маску не чіпати; повідомлення читати цілком і усувати причину. Пропуск однієї групи — тимчасовий захід на столі (наприклад, біт 10 без SD-карти), і після нього значення повертається в 0.

Сімнадцять повідомлень першої збірки (рядки — з `AP_Arming.cpp` і `AP_Arming_Copter.cpp` тега Copter-4.7.2; «—» у стовпці біта — перевірку маскою не вимкнути):

| Повідомлення | Біт | Причина | Що зробити |
|---|---|---|---|
| `PreArm: RC not found` | 6 | при `FS_THR_ENABLE` ≠ 0: від завантаження не прийшло жодного кадру RC і жодного override | порт `SERIALn_PROTOCOL = 23`, `RC_PROTOCOLS`, RX↔TX, bind (крок 4) |
| `PreArm: Throttle below failsafe` | 6 | при `FS_THR_ENABLE` ≠ 0: вхід газу нижче `FS_THR_VALUE` (975): пульт вимкнено або приймач у failsafe віддає низький газ | увімкнути пульт; калібрування радіо (крок 5) |
| `PreArm: Throttle radio min too high` (`… radio max too low`, те саме для Roll/Pitch/Yaw) | 6 | в одного з чотирьох основних каналів `RCn_MIN` > 1300 або `RCn_MAX` < 1700 мкс: калібрування записали без крайніх положень | Radio Calibration зі стіками до упору |
| `PreArm: Check FS_THR_VALUE` | 5 | при `FS_THR_ENABLE` ≠ 0: `RC3_MIN` ≤ `FS_THR_VALUE` + 10 або `FS_THR_VALUE` < 910 | `FS_THR_VALUE` хоча б на 10 мкс нижче `RC3_MIN` (крок 12) |
| `Arm: Duplicate Aux Switch Options`, `Arm: Mode channel and RC5_OPTION conflict` (лише при спробі арму) | 6 | одна функція на двох каналах; функцію призначено на канал режимів `FLTMODE_CH` | одна функція — один канал (`ap-aux-tune`) |
| `PreArm: 3D Accel calibration needed` | 4 | акселерометр не відкалібровано | Accel Calibration (крок 9) |
| `PreArm: Gyros inconsistent`, `PreArm: Accels inconsistent` | 4 | IMU розходяться: плату рухали під час старту, триває прогрів, IMU несправний | перезавантажити нерухомо; не проходить — IMU |
| `PreArm: Compass not calibrated` | 2 | у компаса, що використовується для курсу, немає калібрування | Onboard Mag Calibration (крок 9, `ap-sensors`) |
| `PreArm: Compass calibrated requires reboot` | — | калібрування пройшло, значення застосуються після перезавантаження | перезавантажити |
| `PreArm: Compass offsets too high` | 2 | довжина вектора зміщень більша за `COMPASS_OFFS_MAX` (1800) | прибрати метал і силові проводи від компаса, перекалібрувати |
| `PreArm: Check mag field: 1050, max 875, min 185` | 2 | модуль поля поза 185–875 мГс (530 мГс ± 65 %) | калібрувати надворі, подалі від арматури і машин |
| `PreArm: Compasses inconsistent` | 2 | компаси показують різні курси: найчастіше неправильна орієнтація зовнішнього | `COMPASS_ORIENTn` або `COMPASS_AUTO_ROT = 2` і повторне калібрування; зайвий компас — `COMPASS_USEn = 0` |
| `PreArm: High GPS HDOP` | 3 | HDOP більше `GPS_HDOP_GOOD` (140 = 1.4) у режимі, якому потрібен GPS | чекати під відкритим небом; GPS далі від VTX |
| `PreArm: AHRS: EKF3 still initialising`, `PreArm: Need Position Estimate` | — | EKF не зійшовся; обрано режим із позицією (Loiter, PosHold, Auto) без оцінки положення | почекати «EKF3 IMU0 is using GPS» (крок 14) або армити в Stabilize/AltHold |
| `PreArm: Battery 1 below minimum arming voltage` (`… low voltage failsafe`) | 8 | напруга нижче `BATT_ARM_VOLT` або вже нижче порога failsafe | зарядити; перевірити `BATT_VOLT_MULT` (крок 10) |
| `PreArm: Hardware safety switch`, `Arm: Safety Switch` | 11 / — | кнопку безпеки не натиснуто | натиснути; на платі без кнопки — `BRD_SAFETY_DEFLT = 0` (`ap-outputs`) |
| `Arm: Throttle too high`, `Arm: Leaning` | 6 / 4 | газ вище мертвої зони навколо центру (будь-який режим) або не в нулі в режимі з ручним газом (Stabilize, Acro); нахил більше `ATC_ANGLE_MAX` (30°) | газ у нуль; поставити рівно, Calibrate Level |

Перевірка себе: за текстом повідомлення ти знаходиш рядок таблиці і біт; якщо біт є, `ARMING_SKIPCHK` із цим бітом прибере повідомлення, але не причину — наприклад, при `Compass offsets too high` EKF все одно отримає поганий курс (`ap-ekf`).

### Місце в системі

- **Отримує:** тягу мотора з пропом → T/W → очікуваний `MOT_THST_HOVER` (`f-aero-props`); протокол моторів (`f-motors-esc`); приймач і bind (`link-elrs`); імена параметрів 4.7 (`ap-intro`).
- **Віддає:** відкалібровані акселерометр, компас і датчик АКБ — EKF і failsafe (`ap-ekf`, `ap-safety-fs`); навчений газ зависання — старту тюнінгу (`ap-tuning`); перший лог і `.param` «до/після» (`ap-logs`).
- **Якщо помилитися тут:** підібрав масштаб струму при неправильному нулі → датчик правильний в одній точці → витрачені мА·год брешуть → failsafe за `BATT_LOW_MAH` спрацьовує невчасно (`ap-safety-fs`). Погане калібрування компаса → «EKF variance» при армі і в Loiter (`ap-ekf`).

## practice
> **Паспорт лабораторної**
> - **Мета:** налаштувати коптер з нуля спочатку в SITL, потім на залізі: резервна копія, рама, порти, приймач, протокол і порядок моторів, холостий хід, датчик батареї, режими, арм, фейлсейф, зависання і лог
> - **Обладнання та ПЗ:** SITL ArduCopter (рама `-f X`), Mission Planner або QGC, pymavlink; для заліза — плата з `arducopter_with_bl.hex`, приймач ELRS, ESC на DShot або PWM, батарея 6S, мультиметр, струмові кліщі
> - **Вихідні дані:** повний список параметрів при першому підключенні (`00_defaults.param`); параметри SITL з `copter.parm`; модель датчика батареї SITL
> - **Кроки:** 1–17 — SITL (1–14 налаштування, 15 зависання, 16 налаштування — лише на залізі, 17 лог); перехід на залізо: 1–10 — стіл без пропів, 11–14 — поле (передпольотна перевірка, перше зависання, перше налаштування, лог)
> - **Очікуваний результат:** `00_defaults.param` і `01_after_setup.param` із порівнянням; таблиця Motor Test; розрахунок і перевірка `BATT_VOLT_MULT`; три відмови арму; лог із фейлсейфами і `MOT_THST_HOVER`
> - **Критерії зарахування:** A→1, B→4, C→2, D→3; три відмови арму з текстами виводу; `ERR Subsys=5` і `Subsys=6` з RTL; `MOT_THST_HOVER` 0.2–0.5; на залізі — Motor Test збігся зі схемою, `VIBE` p95 < 30 м/с², `Clip` = 0, похибка < 0.02 В на банку, мА·год у межах 5 %, фейлсейфи за пультом і батареєю в лозі; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** ривок або обертання при відриві — мотор не на своєму місці або крутиться не туди; у SITL `SIM_RC_FAIL = 1` не спрацьовує — RC override вважається живим пультом; в AltHold коптер сідає сам — газ нижче мертвої зони (сплив override)
> - **Безпека:** пропелери знято до пункту 11, CompassMot — пропи перевернуто, апарат прив'язано; нікого ближче 15 м (для 7″+ — 30 м), вітер < 5 м/с; PreArm або EKF variance — не злітати; ривок або обертання — газ у нуль, дизарм; розгойдування — посадка; «унітаз» — AltHold, посадка; QuikTune на 10 м, вітер < 3 м/с; тести фейлсейфа на 5 м, спочатку RTL з тумблера; режим не змінився за 2 с — пульт, Loiter

Запуск SITL для всього розділу (модуль ap-sitl пояснює встановлення). Рама `-f X` — це Quad X; `-f quad` дає Plus (`FRAME_TYPE = 0`), не переплутай.

```bash
sim_vehicle.py -v ArduCopter -f X --console --map -w
# Mission Planner / QGC: UDP 14550 (MAVProxy віддає туди сам)
# без MAVProxy, для свого скрипта: sim_vehicle.py -v ArduCopter -f X -w --no-mavproxy  -> tcp:127.0.0.1:5760
```

Усі виводи нижче — з прогону скрипта на pymavlink (команди ті самі, що кнопки Mission Planner) проти SITL, зібраного з тега Copter-4.6.3: збірка `./waf copter` на 2 ядрах — 12 хв 24 с. У 4.7.2 інакше називаються лише `RTL_ALT` (став `RTL_ALT_M`, метри) і `ARMING_CHECK` (став `ARMING_SKIPCHK`), а повний список налічує іншу кількість параметрів.

### Крок 1. Прошивка і бекап
У SITL прошивка — це збірка; на залізі — DFU і `_with_bl.hex` (див. теорію). Одразу після першого підключення збережи повний список: Mission Planner → Config → Full Parameter List → Save to file, QGC → Parameters → Tools → Save to file, MAVProxy `param save 00_defaults.param`.

```text
== step 1: backup
params received: 1397 of 1397
  FRAME_CLASS = 1        FRAME_TYPE = 1        MOT_PWM_TYPE = 0
  SERIAL2_PROTOCOL = 2   RC_PROTOCOLS = 1      RC_OPTIONS = 32
  BATT_MONITOR = 4       BATT_VOLT_MULT = 10.1 BATT_AMP_PERVLT = 17
  FS_THR_ENABLE = 1      FS_THR_VALUE = 975    BATT_FS_LOW_ACT = 0
```

`BATT_FS_LOW_ACT = 0` типово: низька АКБ лише пищить. Запиши це — на кроці 12 виправимо.

### Крок 2. Рама і орієнтація
`FRAME_CLASS = 1` (Quad), `FRAME_TYPE = 1` (X); для рам із порядком моторів Betaflight — `FRAME_TYPE = 12` (BetaFlightX). `AHRS_ORIENTATION` — якщо плату повернуто стрілкою не вперед. Обидва параметри рами потребують перезавантаження. Типові значення у прошивки і в SITL різні: на чистій платі `FRAME_CLASS = 0` (раму не задано — арм заблоковано, мотори не налаштовано) і `FRAME_TYPE = 1`, а `copter.parm`, який вантажить `sim_vehicle.py`, ставить `FRAME_CLASS = 1` і `FRAME_TYPE = 0`, поверх чого ключ `-f X` обирає X. Тому на залізі раму задаєш завжди сам.

### Крок 3. Карта портів
`SERIALn` — логічний номер, до фізичного UARTx його прив'язує hwdef плати (таблиця UART в описі плати на ardupilot.org). Звичайна розкладка для прикладу: SERIAL0 — USB, SERIAL1 — телеметрія (2, MAVLink2), SERIAL3 — GPS (5), SERIAL4 — DisplayPort (42) або ESC-телеметрія (16), SERIAL6 — приймач (23). Протокол порту застосовується після перезавантаження.

### Крок 4. Приймач ELRS
Порт: `SERIALn_PROTOCOL = 23` (RCIN), швидкість не чіпаємо — прошивка виставляє її сама. `RC_PROTOCOLS = 512` (біт 9, CRSF; 1 = автовизначення всіх) прибирає хибне визначення. `RC_OPTIONS` = 32 (типово) + 512 (біт 9, не сваритися на rate ELRS) + 8192 (біт 13, 420 кбод для ELRS) = 8736. `RSSI_TYPE = 3` — RSSI/LQ з протоколу.

```text
  set SERIAL2_PROTOCOL = 23   set RC_PROTOCOLS = 512   set RC_OPTIONS = 8736   set RSSI_TYPE = 3
  after reboot SERIAL2_PROTOCOL = 23   RC_PROTOCOLS = 512   RC_OPTIONS = 8736
```

SITL подає RC своїм каналом, тому після перевірки поверни `RC_PROTOCOLS = 1`, `SERIAL2_PROTOCOL = 2`. Bind і перевірка зв'язку — лише залізо (link-elrs).

### Крок 5. Канали і калібрування радіо
У SITL канали вже відкалібровано (`RC1..8_MIN/MAX` = 1000/2000 у типових параметрах SITL — `copter.parm`, який вантажить `sim_vehicle.py`; у прошивки на чистій платі 1100/1900), крок виконується на залізі: Mission Planner → Radio Calibration або QGC → Radio, усі стіки й тумблери в крайні положення, потім центр. Порядок каналів типово AETR (`RCMAP_ROLL/PITCH/THROTTLE/YAW` = 1/2/3/4).

### Крок 6. Протокол моторів
`MOT_PWM_TYPE`: 0 Normal (PWM), 1 OneShot, 2 OneShot125, 4/5/6/7 — DShot150/300/600/1200, перезавантаження обов'язкове. Для DShot: `SERVO_DSHOT_ESC = 1` (BLHeli32/AM32/Kiss) або 2 (BLHeli_S/Bluejay), `SERVO_BLH_AUTO = 1` (passthrough на всіх моторах: BLHeliSuite32 або AM32 Configurator, для BLHeli_S — BLHeliSuite/JESC; веб-ESC Configurator — з 4.5, зв'язок через ArduPilot нестабільний; потрібні DShot, натиснутий або вимкнений safety і виходи не через IOMCU), двонапрямлений DShot — `SERVO_BLH_BDMASK` (бітова маска виходів, 15 = виходи 1–4) і `SERVO_BLH_POLES` (типово 14). `SERVO_DSHOT_ESC` 3 і 4 — ті самі типи ESC з EDT (температура, напруга і струм ESC у зворотному каналі BDShot); ставити лише при прошивці ESC з EDT. `SERVO_BLH_BDMASK` є лише у збірці, де таймерам видано DMA на приймання: якщо його немає у списку параметрів, а в плати є варіант `-bdshot` (MatekH743-bdshot, CubeOrange-bdshot), прошивай його — розкладка таймерів там інша, план виходів складається заново. `RC_SPEED` (490 Гц) — частота лише PWM-моторів; при DShot не використовується. Таймерні групи, EDT і passthrough цілком — модуль `ap-outputs`. У SITL параметр приймається, але `SERVO_BLH_*` у збірці немає:

```text
  set MOT_PWM_TYPE = 6   set SERVO_DSHOT_ESC = 1
  SERVO_BLH_AUTO: no such parameter in the SITL build (no BLHeli pass-through)
  after reboot MOT_PWM_TYPE = 6
```

Виходи однієї таймерної групи мають бути одного типу: DShot і PWM в одній групі не змішуються.

### Крок 7. Порядок моторів — Motor Test
Літери Motor Test ідуть за годинниковою стрілкою від першого мотора праворуч від носа, а не за номерами виходів. Для Quad X номери моторів:
- 1 — передній правий (CCW)
- 2 — задній лівий (CCW)
- 3 — передній лівий (CW)
- 4 — задній правий (CW)
Тест 10 % на 2 с (`MAV_CMD_DO_MOTOR_TEST`; MAVProxy `motortest 1 0 10 2`):

```text
  idle SERVO1-4 = [1000, 1000, 1000, 1000]
  seq 1 (A): ack 0, SERVO1-4 = [1100, 1000, 1000, 1000] -> output [1]
  seq 2 (B): ack 0, SERVO1-4 = [1000, 1000, 1000, 1100] -> output [4]
  seq 3 (C): ack 0, SERVO1-4 = [1000, 1100, 1000, 1000] -> output [2]
  seq 4 (D): ack 0, SERVO1-4 = [1000, 1000, 1100, 1000] -> output [3]
```

A → вихід 1, B → 4, C → 2, D → 3: по колу передній правий → задній правий → задній лівий → передній лівий. 10 % газу = 1000 + 0.10 × 1000 = 1100 мкс. Запиши таблицю «кнопка → вихід → позиція → напрямок»: на залізі її заповнюєш очима. Ті самі виходи видно в Mission Planner на екрані SETUP → Mandatory Hardware → Servo Output: на кожен вихід — функція (`SERVOn_FUNCTION`), Min/Trim/Max, Reverse і жива смужка поточного імпульсу. Рішення «мотор не на своїй позиції» приймається тут: функція 33–36 (Motor1–4) переноситься на потрібний вихід, а не літера в Motor Test. Перевірка — повторний Motor Test дає ту саму таблицю A→1, B→4, C→2, D→3.

### Крок 8. Холості оберти: MOT_SPIN_ARM і MOT_SPIN_MIN
Заармили в Stabilize з газом у нуль:

```text
  armed=True, throttle stick low: SERVO1-4 = [1100, 1100, 1100, 1100]
```

Це `MOT_PWM_MIN` + `MOT_SPIN_ARM` × (2000 − 1000) = 1000 + 0.10 × 1000. Реальні значення підбираються на столі за порогом рушання (див. залізо). Калібрування ESC у SITL не існує.

### Крок 9. Акселерометр і компас
У SITL датчики «відкалібровано» стандартними параметрами; MAVProxy вміє `accelcal` і `magcal`, але вчитися цього краще на платі — USB достатньо, АКБ не потрібна. Два параметри вирішують, чи прийме прошивка калібрування компаса: `COMPASS_CAL_FIT` (типово 16; 4 дуже суворо, 8 суворо, 32 м'яко) — межа fitness, для зовнішнього компаса в першому слоті вона береться як є, для решти подвоюється; `COMPASS_AUTO_ROT` (типово 2) — наприкінці калібрування перевірити орієнтацію зовнішнього компаса і виправити `COMPASS_ORIENT`. Правило: калібрування не проходить — спочатку місце й орієнтація, `COMPASS_CAL_FIT = 32` останнім; докладно — `ap-sensors`.

### Крок 10. Датчик АКБ
SITL моделює датчик 3DR Power Brick: V_pin = V / 10.1, I_pin = I / 17. Отже, неправильний множник видно так само, як на залізі. У зависанні (струм є лише з моторами):

```text
  SIM_BATT_VOLTAGE = 12.6 V; GCS: 12.600 V, 28.10 A
  BATT_VOLT_MULT 11.0 -> GCS 13.722 V; new = 11.0 * 12.6 / 13.722 = 10.101
  BATT_VOLT_MULT 10.1 -> GCS 12.600 V
  current in hover: PERVLT 17 -> 28.10 A, 20 -> 33.09 A, back to 17 -> 28.10 A
```

Показання напруги і струму прямо пропорційне множнику (33.09 / 28.10 = 1.178 ≈ 20/17), формула з теорії сходиться до третього знака. Запиши «еталон» (тут `SIM_BATT_VOLTAGE`), показання, розрахунок і перевірку.

### Крок 11. Режими і арм
`FLTMODE_CH = 5`, межі позицій 1230/1360/1490/1620/1749 мкс. Трипозиційний тумблер дає ≈ 1000/1500/2000 мкс, тобто позиції 1, 4 і 6 — тому став парами: `FLTMODE1 = FLTMODE2 = 0` (Stabilize), `FLTMODE3 = FLTMODE4 = 2` (AltHold), `FLTMODE5 = FLTMODE6 = 5` (Loiter). Арм — тумблером `RCx_OPTION = 153` (ArmDisarm) або стіком (`ARMING_RUDDER = 2`); аварійний стоп — `RCx_OPTION = 31` (Motor Emergency Stop). `ARMING_SKIPCHK = 0` не чіпати (до 4.7 — `ARMING_CHECK = 1`). Якщо арм не проходить, текст `PreArm: …` у Messages шукаєш у таблиці розділу «Чому не армиться» теорії: вона дає біт, причину і крок, на якому причина усувається. У SITL перевір три рядки сам (прогін на SITL Copter-4.7.2, `copter.parm`, RC через override, газ 1000 мкс): `RC5_OPTION = 153` при `FLTMODE_CH = 5` і спроба арму; потім `RC5_OPTION = 0`, `FS_THR_VALUE = 1000` при `RC3_MIN = 1000`; потім `FS_THR_VALUE = 975` і газ override 950 мкс:

```text
RC5_OPTION=153:     ['Arm: Mode channel and RC5_OPTION conflict']
FS_THR_VALUE=1000:  ['Arm: Check FS_THR_VALUE']
  40 s idle:        ['PreArm: Check FS_THR_VALUE', 'PreArm: Check FS_THR_VALUE']
throttle 950:       ['Arm: Throttle below failsafe', 'Arm: Radio failsafe on',
                     'PreArm: Throttle below failsafe', 'PreArm: Radio failsafe on']
```

Перший рядок — фінальна перевірка, у фоні її немає; другий — та сама перевірка параметрів при армі й у фоні раз на 30 с; третій — одразу дві причини, і обидві не зникають, поки газ нижче `FS_THR_VALUE`. Після прогону поверни `FS_THR_VALUE = 975`, `RC5_OPTION = 0`.

### Крок 12. Failsafe
RC: `FS_THR_ENABLE = 1` (RTL), `FS_THR_VALUE = 975`, `RC_FS_TIMEOUT = 1` с. АКБ для SITL: `BATT_LOW_VOLT = 11.0`, `BATT_LOW_TIMER = 5`, `BATT_FS_LOW_ACT = 2` (RTL). Пастка SITL: RC-override від GCS або скрипта вважається живим RC і маскує `SIM_RC_FAIL` — відпусти override, він спливає через `RC_OVERRIDE_TIME` = 3 с.

Вивід знято на Copter-4.6.3; у 4.7.2 `RTL_ALT = 1500` (см) називається `RTL_ALT_M = 15` (м).

```text
== step 12: RC failsafe (SIM_RC_FAIL=1) in Loiter
  mode after 1.7 s: RTL; texts: ['Radio Failsafe']
  alt 8 s into RTL: 12.6 m (RTL_ALT = 1500 cm)
  RC restored, texts: ['Radio Failsafe Cleared']
== step 12: battery failsafe in Loiter
  mode RTL; texts: ['Battery 1 is low 10.80V used 917 mAh', 'Battery Failsafe']
  disarmed after 29 s more
```

На землі той самий `SIM_RC_FAIL = 1` дав «Radio Failsafe - Disarming»: заармлений апарат на землі при втраті RC одразу дизармиться — це й перевіряють на столі. Повна матриця відмов — модуль ap-safety-fs.

### Крок 13. OSD
`OSD_TYPE = 1` для MAX7456 (аналог), 5 — MSP DisplayPort (DJI O3, Walksnail, HDZero) разом із `SERIALn_PROTOCOL = 42` на порту VTX; `OSD_CHAN` — канал перемикання екранів, `OSDn_ENABLE` — додаткові екрани. Для DisplayPort сітку задає польотний контролер, окремо для кожного екрана: `OSDn_TXT_RES` 0 — 30×16 (типово), 1 — 50×18, 2 — 60×22; з 0 HD-окуляри показують велику SD-сітку. `MSP_OPTIONS` (типово 0): біт 0 для DisplayPort не ставити, біт 2 (4) — шрифт Betaflight в окулярах (штатні DJI O3/O4), біт 3 (8) — шрифт INAV; після зміни — перезавантаження. Готові трійки «порт — `OSD_TYPE` — `MSP_OPTIONS`» для кожної системи — модуль `ap-osd-video`. Вікно OSD у SITL потребує збірки з SFML (`sim_vehicle.py --osd`), тому тут лише параметр, перевірка — на окулярах.

### Крок 14. GPS і RTL
У SITL GPS є одразу (`GPS1_TYPE = 1`): дочекайся «EKF3 IMU0 is using GPS» — без цього не ввімкнеться Loiter. `RTL_ALT_M` — у метрах, типово 15 (до 4.7 — `RTL_ALT` у сантиметрах, 1500); вище найвищих перешкод майданчика.

### Крок 15. Зависання Stabilize → AltHold → Loiter
```text
  Stabilize liftoff: throttle stick 1510 us, alt 1.0 m, SERVO1-4 [1622, 1622, 1621, 1622]
  AltHold 20 s, stick centred: 6.7 -> 6.7 m
  Loiter 30 s: alt 6.7 m, SERVO1-4 [1591, 1590, 1590, 1591], MOT_THST_HOVER = 0.361
  MOT_THST_HOVER after flight = 0.429
```

В AltHold висота не пішла ні на 0.1 м, `MOT_THST_HOVER` навчається сам (`MOT_HOVER_LEARN = 2`): 0.39 → 0.361 у Loiter і 0.429 до кінця польоту на АКБ, що просіла до 10.8 В. Перевірка формули: при 0.361 і `MOT_THST_EXPO` 0.65 r = 0.523, вихід 0.15 + 0.8 × 0.523 = 0.569, PWM ≈ 1569 мкс проти 1590 у лозі — різницю дають компенсація напруги (`MOT_BAT_VOLT_MAX` = 12.8 у SITL) і маневри утримання. Перша спроба цього прогону розбилася: override газу сплив через 3 с, в AltHold «газ у нуль» означає зниження з максимальною швидкістю — «SIM Hit ground at 2.49 m/s».

### Крок 16. Перший тюн
У SITL тюн не має сенсу: немає вібрацій (`VIBE` = 0), PID не переносяться на реальний апарат (ap-sitl). Порядок на залізі — ap-tuning; коротко нижче.

### Крок 17. Лог і .param
```text
VIBE p95 X/Y/Z: 0.0 / 0.0 / 0.0 m/s^2, clip total 0
CTUN.ThH in flight: first 0.390, last 0.429; MOT_THST_HOVER in log 0.429
events:
    141.6 s  ERR Subsys=5 ECode=1      141.6 s  MODE RTL (reason 3)
    151.9 s  ERR Subsys=5 ECode=0      167.8 s  ERR Subsys=6 ECode=1
    167.8 s  MODE RTL (reason 4)
```

ERR Subsys 5 — радіо, 6 — АКБ; MODE reason 3 і 4 — RADIO_FAILSAFE і BATTERY_FAILSAFE. Курсовий перевіряльник `check_lab_log.py --lab failsafe` на цьому лозі: PASS (реакція 0.0 с). `--lab hover` дав FAIL за просіданням АКБ (13.72 → 10.80 В) — його влаштували ми самі в кроках 10 і 12, тому для перевірки зависання (`--lab hover`) пиши окремий чистий лог. Другий `.param` після налаштування і порівняння з першим (Mission Planner → Compare Params або `diff` двох файлів) — це і є «diff all» ArduPilot.

### Перехід на реальне залізо
Пропи знято до пункту 11. АКБ під'єднувати лише коли пункт цього вимагає, польотний контролер — на USB.

1. **Прошивка.** Зберегти `diff all` з Betaflight. DFU, `arducopter_with_bl.hex` для своєї плати, STM32CubeProgrammer. Mission Planner бачить плату → зберегти `00_defaults.param`.
2. **Рама і порти.** `FRAME_CLASS = 1`, `FRAME_TYPE = 1` або 12; `SERIALn_PROTOCOL` за таблицею UART плати; перезавантаження; Mission Planner → Messages без помилок.
3. **Приймач.** `SERIALn_PROTOCOL = 23`, `RC_PROTOCOLS = 512`, `RC_OPTIONS = 8736`, `RSSI_TYPE = 3`. Антену приймача встановлено до подачі живлення. Bind (фраза ELRS або режим bind), пульт вмикати раніше за приймач. Radio Calibration: стіки рухаються в потрібний бік, кінці ≈ 988…2012 мкс в ELRS. Вимкнути пульт: канали завмирають, Mission Planner показує failsafe; газ при вимкненому пульті має бути хоча б на 10 мкс нижче `FS_THR_VALUE`, при ввімкненому і стіку вниз — хоча б на 10 мкс вище.
4. **Протокол моторів.** DShot: `MOT_PWM_TYPE = 6`, `SERVO_DSHOT_ESC`, `SERVO_BLH_AUTO = 1`, перезавантаження — калібрування ESC не потрібне, діапазон фіксований. PWM-ESC: `MOT_PWM_TYPE = 0` і калібрування ESC: `ESC_CALIBRATION = 3`, від'єднати USB і АКБ, під'єднати АКБ, натиснути safety (якщо є), дочекатися мелодії і писків за кількістю банок, від'єднати АКБ. Альтернатива з документації: газ угору, під'єднати АКБ, перепід'єднати, газ униз після двох писків.
5. **Motor Test** з АКБ, 10 % (якщо не крутиться — 15 %): A–D за годинниковою від переднього правого, напрямки CCW/CW за схемою рами. Неправильний напрямок: DShot — `SERVO_BLH_RVMASK` або ESC Configurator, PWM — поміняти два проводи мотора. Неправильна позиція — `SERVOn_FUNCTION` (33–36 = Motor1–4) або перепаювання, але не «поміняти літеру».
6. **Холості.** У Motor Test піднімати % до впевненого старту всіх чотирьох: поріг 6 % → `MOT_SPIN_ARM` = (6 + 2)/100 = 0.08, `MOT_SPIN_MIN` ≥ `MOT_SPIN_ARM` + 0.03 = 0.11. Заармити без пропів: усі мотори крутяться рівно, жоден не стоїть.
7. **Accel і компас.** Accel Calibration — 6 положень + Calibrate Level на рівному столі. Onboard Mag Calibration надворі, подалі від машин і арматури: обертати, поки всі боки не подивилися вниз, Fitness типово, три висхідні тони, перезавантаження. Внутрішній компас при щогловому, якщо він заважає, — `COMPASS_USE2 = 0` (або `COMPASS_USE3`), але номер тут — пріоритет, а не «внутрішній»: спочатку звірити `COMPASS_PRIO1_ID…3_ID` зі списком компасів у GCS. CompassMot — пізніше, з перевернутими пропами і закріпленим апаратом: < 30 % добре, 31–60 % сіра зона, > 60 % переносити компас.
8. **Датчик АКБ.** `BATT_MONITOR = 4`, піни і масштаби — за описом плати. (а) Нуль: USB, АКБ від'єднано, GCS показує I₀ → `BATT_AMP_OFFSET` = старий + I₀/`BATT_AMP_PERVLT`. (б) Напруга: АКБ, мультиметр на балансирі; Mission Planner → Battery Monitor → Measured battery voltage або формула; мета — похибка < 0.02 В на банку (0.12 В на 6S). (в) Струм: кліщі на силовому проводі при ~10 А (Motor Test 30–40 % без пропів не дасть 10 А — бери зависання і звірку за мА·год). (г) мА·год: після польоту порівняти `BAT.CurrTot` із числом, яке повернула зарядка; приклад — 1186 проти 1310 мА·год при `BATT_AMP_PERVLT` 40 → 40 × 1310/1186 = 44.2. Мета — розбіжність < 5 %.
9. **Режими і failsafe на столі.** Режими парами (`FLTMODE1/2` Stabilize, `3/4` AltHold, `5/6` Loiter) — перевірити за вкладкою Flight Modes, що кожна позиція тумблера підсвічує потрібний режим; тумблер арму, E-Stop. АКБ 6S LiPo: `BATT_LOW_VOLT = 21.6` (3.6 В/банка під навантаженням), `BATT_CRT_VOLT = 21.0` (3.5 В/банка), `BATT_FS_LOW_ACT = 2` (RTL), `BATT_FS_CRT_ACT = 1` (Land), `BATT_CAPACITY = 4000`, `BATT_LOW_MAH = 1000`, `BATT_ARM_VOLT = 22.1` — ті самі напруги запише Initial Tune Parameter у пункті 11 для 6S з мінімумом 3.3 В/банка; `MOT_BAT_VOLT_MAX = 25.2`, `MOT_BAT_VOLT_MIN = 19.8`. Тест без пропів: Stabilize, арм, газ у нуль, вимкнути пульт → негайний дизарм.
10. **OSD і відео.** `OSD_TYPE = 1` (аналог) або `5` + `SERIALn_PROTOCOL = 42` (цифра); в окулярах видно напругу, режим, RSSI/LQ; антену VTX прикрутити до подачі живлення, цифровий повітряний модуль на столі обдувати вентилятором.
11. **Передпольотна перевірка.** Стартові параметри тюну за розміром пропа і кількістю банок (Mission Planner → SETUP → Mandatory Hardware → Initial Tune Parameter, ap-tuning), `MOT_THST_HOVER = 0.25`, `ATC_THR_MIX_MAN = 0.1`, `MOT_HOVER_LEARN = 2`, `LOG_DISARMED = 0`, SD-карта є. Пропи на місце: напрямок лопатей за Motor Test, гайки затягнуто. Нікого ближче 15 м (для 7″ і більших — 30 м), вітер < 5 м/с, спостерігач.
12. **Перше зависання.** Stabilize: арм → дизарм → арм (перевірка дизарму), газ повільно до відриву, одразу посадити і дизармити. Потім зависання на 1 м з відхиленнями стіків ±5°. Потім Stabilize до 5 м → AltHold ≥ 30 с без входів → посадка; `PSC_D_ACC_P` = 0.1 × `MOT_THST_HOVER`, `PSC_D_ACC_I` = 0.2 × `MOT_THST_HOVER` (правило перевірено на 4.6: `PSC_ACCZ_P` = `MOT_THST_HOVER`, `PSC_ACCZ_I` = 2 × `MOT_THST_HOVER`; для 4.7 перераховано за множником конверсії 0.1 з вихідного коду 4.7.2). Потім Loiter 30 с: апарат стоїть у колі 1–2 м. Критерії переривання: ривок або обертання на відриві — газ у нуль, дизарм (порядок або напрямок моторів); чутні або видимі коливання — посадка і всі `ATC_RAT_RLL/PIT_P/I/D` −50 %; «унітаз» у Loiter — в AltHold і на посадку (компас); «PreArm»/«EKF variance» — не злітати.
13. **Перший тюн.** `INS_LOG_BAT_MASK = 1`, зависання 30 с → harmonic notch за спектром (ap-tuning). Потім QuikTune: `VTOL-quicktune.lua` в `APM/scripts`, `SCR_ENABLE = 1`, перезавантаження, `QUIK_ENABLE = 1`, тумблер `RCx_OPTION = 300`; Loiter на 10 м, вітер < 3 м/с, нікого ближче 15 м (для 7″ і більших — 30 м); тумблер у середину — тюн, угору — зберегти; переривання: при будь-якому дзвоні тумблер униз і посадка; перед наступним зльотом звірити `ATC_RAT_*` із записаними до тюну. Lua збирається лише при флеші більше 1 МБ (`AP_Scripting_config.h`): на F405 з 1 МБ скриптів немає, там AutoTune (`RCx_OPTION = 17`, `AUTOTUNE_AXES = 1` для roll, AltHold/Loiter на 20 м і вище, вітер < 3 м/с, збереження при дизармі з увімкненим тумблером).
14. **Лог і бекап.** Вивантажити `.BIN` (Mission Planner → DataFlash Logs), `check_lab_log.py --lab hover`, зберегти `01_after_setup.param` і порівняти з `00_defaults.param`.

Приймання заліза: Motor Test збігається зі схемою рами за позицією і напрямком; похибка напруги < 0.02 В/банка, мА·год у межах 5 % від зарядки; RC failsafe на землі дизармить, у повітрі на 5 м — RTL або Land (етап 4 з `f-safety`: нікого ближче 15 м, для 7″ і більших — 30 м; спочатку RTL з тумблера (`RCx_OPTION = 4` на вільному каналі, призначити в пункті 9), потім вимкнення пульта; переривання: якщо режим не змінився за 2 с — пульт увімкнути, Loiter, посадка); `MOT_THST_HOVER` 0.2–0.5; `VIBE` p95 < 30 м/с², `Clip` = 0.

Самоперевірка: лабораторну виконано, коли:
- SITL: `00_defaults.param` і `01_after_setup.param` збережено і порівняно, таблицю Motor Test (A→1, B→4, C→2, D→3) записано, калібрування `BATT_VOLT_MULT` пораховано і перевірено, три відмови арму кроку 11 отримано з тими самими текстами, що у виводі (`Arm: Mode channel and RC5_OPTION conflict`, `Check FS_THR_VALUE`, `Throttle below failsafe`), і параметри повернуто, у лозі SITL є `ERR Subsys=5` і `Subsys=6` з переходом у RTL, `MOT_THST_HOVER` з логу в межах 0.2–0.5;
- залізо: `.param` після налаштування закомічено разом із `.BIN` першого зависання (60 с, Stabilize → AltHold → Loiter), `MOT_THST_HOVER` 0.2–0.5, `VIBE` p95 < 30 м/с² без кліпінгу, RC- і battery-failsafe записано в лог (battery — порогом `BATT_LOW_VOLT` трохи нижче поточної напруги на зависанні, виставленим на землі, зависання на 5 м, нікого ближче 15 м (для 7″ і більших — 30 м); переривання: якщо RTL не почався за `BATT_LOW_TIMER` + 2 с — AltHold і посадка; перед наступним польотом повернути робочий `BATT_LOW_VOLT`), похибка напруги < 0.02 В/банка, мА·год у межах 5 %.

## diagnostics
- **Симптом:** Mission Planner не бачить плату після прошивання Betaflight-плати
  - Можлива причина: прошито `.apj` або `.hex` без завантажувача, або плата не в DFU.
  - Що зробити: DFU (BOOT + USB), `arducopter_with_bl.hex`, STM32CubeProgrammer; далі лише `.apj`.
- **Симптом:** канали RC не рухаються, приймач показує зв'язок
  - Можлива причина: не той `SERIALn` (hwdef), `RC_PROTOCOLS` без біта 9, RX/TX не перехрещено, UART без DMA на F4/F7.
  - Що зробити: звірити таблицю UART плати, `RC_PROTOCOLS = 1` для проби, RX приймача на TX плати.
  - Що видно в лозі: `RCIN` стоїть на одних значеннях.
- **Симптом:** «Bad DShot» / мотори не відповідають після `MOT_PWM_TYPE = 6`
  - Можлива причина: не перезавантажили, вихід на IOMCU MAIN (DShot лише на AUX без `BRD_IO_DSHOT`), у таймерній групі змішано DShot і PWM.
  - Що зробити: перезавантаження, мотори на виходи з DShot, однорідні групи.
- **Симптом:** на відриві коптер різко крениться або обертається
  - Можлива причина: мотор не на своїй позиції або крутиться не туди, пропи переплутано.
  - Що зробити: газ у нуль, дизарм; повторити Motor Test без пропів, звірити зі схемою рами.
  - Наслідки: переворот у перші 0.5 с, зламані пропи.
- **Симптом:** після арму один мотор не крутиться або смикається
  - Можлива причина: `MOT_SPIN_ARM` нижче порога рушання цього мотора; для PWM — ESC не відкалібровано.
  - Що зробити: знайти поріг у Motor Test, `MOT_SPIN_ARM` = поріг + 0.02; калібрування ESC для PWM.
- **Симптом:** напруга в OSD відрізняється від мультиметра на 0.3–0.5 В
  - Можлива причина: типовий `BATT_VOLT_MULT` для іншого датчика.
  - Що зробити: новий = старий × V_мультиметр / V_GCS, перевірити на двох рівнях заряду.
- **Симптом:** польотний контролер нарахував на 15–20 % менше мА·год, ніж повернула зарядка
  - Можлива причина: неправильний `BATT_AMP_PERVLT` або зміщення нуля.
  - Що зробити: спочатку `BATT_AMP_OFFSET` за нулем, потім масштаб за мА·год зарядки.
  - Наслідки: `BATT_LOW_MAH` спрацьовує пізно, апарат сідає на порожній АКБ.
- **Симптом:** у SITL `SIM_RC_FAIL = 1` не викликає failsafe
  - Можлива причина: GCS або скрипт шле RC-override, він вважається живим RC.
  - Що зробити: зняти override (спливає за `RC_OVERRIDE_TIME` = 3 с), повторити.
- **Симптом:** в AltHold коптер сам сідає або падає
  - Можлива причина: газ нижче мертвої зони (у SITL — override газу, що сплив), неправильний `MOT_THST_HOVER`, вібрації Z.
  - Що зробити: газ у центр перед перемиканням, `MOT_HOVER_LEARN = 2`, `VIBE.VibeZ` < 30.
- **Симптом:** «PreArm: Compass not calibrated» або «унітаз» у Loiter
  - Можлива причина: калібрування в приміщенні, завади від силових проводів, неправильна орієнтація зовнішнього компаса.
  - Що зробити: калібрування надворі, CompassMot, вимкнути внутрішній компас.

## checklist
- Плату прошито `_with_bl.hex`, далі оновлюю лише `.apj`
- `00_defaults.param` збережено до першої зміни
- Порти розписано за таблицею UART плати, приймач на `SERIALn_PROTOCOL = 23`
- Motor Test: A→B→C→D за годинниковою, напрямки за схемою рами, пропи знято
- `MOT_SPIN_ARM` = поріг + 0.02, `MOT_SPIN_MIN` ≥ `MOT_SPIN_ARM` + 0.03
- Датчик АКБ: нуль, напруга, струм, мА·год — у цьому порядку
- `BATT_FS_LOW_ACT` ≠ 0, RC failsafe перевірено на землі і в SITL
- Перше зависання Stabilize → AltHold → Loiter із критеріями переривання
- `.BIN` і `01_after_setup.param` збережено і порівняно з початковим

## references
- Loading Firmware onto boards without existing ArduPilot firmware — ArduPilot Copter | https://ardupilot.org/copter/docs/common-loading-firmware-onto-chibios-only-boards.html | primary | A
- Loading Firmware (boards with ArduPilot bootloader) — ArduPilot Copter | https://ardupilot.org/copter/docs/common-loading-firmware-onto-pixhawk.html | primary | A
- Crossfire and ELRS RC Systems — ArduPilot Copter | https://ardupilot.org/copter/docs/common-tbs-rc.html | primary | A
- DShot and Bi-directional DShot — ArduPilot Copter | https://ardupilot.org/copter/docs/common-dshot-escs.html | primary | A
- Connect ESCs and Motors (Motor Test) — ArduPilot Copter | https://ardupilot.org/copter/docs/connect-escs-and-motors.html | primary | A
- ESC Calibration — ArduPilot Copter | https://ardupilot.org/copter/docs/esc-calibration.html | primary | A
- Set Motor Range (MOT_SPIN_ARM / MOT_SPIN_MIN) — ArduPilot Copter | https://ardupilot.org/copter/docs/set-motor-range.html | primary | A
- Power Module Configuration in Mission Planner — ArduPilot Copter | https://ardupilot.org/copter/docs/common-power-module-configuration-in-mission-planner.html | primary | A
- Compass Calibration — ArduPilot Copter | https://ardupilot.org/copter/docs/common-compass-calibration-in-mission-planner.html | primary | A
- Radio Failsafe — ArduPilot Copter | https://ardupilot.org/copter/docs/radio-failsafe.html | primary | A
- Onscreen Display (OSD) — ArduPilot Copter | https://ardupilot.org/copter/docs/common-osd-overview.html | primary | A
- Initial Tuning Flight — ArduPilot Copter | https://ardupilot.org/copter/docs/initial-tuning-flight.html | primary | A
- QuikTune — ArduPilot Copter | https://ardupilot.org/copter/docs/quiktune.html | primary | A
- ArduPilot source, tag Copter-4.6.3 (AP_BattMonitor_Analog.cpp, AP_MotorsMulticopter.cpp, RC_Channels_VarInfo.h, AP_SerialManager.cpp) | https://github.com/ArduPilot/ardupilot/tree/Copter-4.6.3 | primary | A
- ArduPilot source, tag Copter-4.7.2 (імена і типові значення 4.7: ArduCopter/Parameters.cpp, mode_rtl.cpp, AP_Arming.cpp, AC_PosControl.cpp) | https://github.com/ArduPilot/ardupilot/tree/Copter-4.7.2 | primary | A
- Firmware tab — QGroundControl User Guide | https://docs.qgroundcontrol.com/master/en/qgc-user-guide/setup_view/firmware.html | primary | A
- ArduPilot setup — ExpressLRS documentation | https://www.expresslrs.org/quick-start/ardupilot-setup | secondary | A

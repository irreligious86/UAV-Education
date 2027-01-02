---
id: ap-ahrs-choice
title: "EKF3, EKF2 чи DCM: як ArduPilot оцінює положення і що вибрати"
level: L3
readingTime: 55 хв
firmware: ArduPilot 4.7 (звірено з 4.7.3; лабораторну знято на SITL 4.7.2)
status: published
added: 2026-11-23
tags:
  - AHRS
  - EKF3
  - DCM
  - EK3_SRC
  - GSF
  - lane switching
  - числення шляху
related:
  - ap-ekf
  - est-kalman
  - nav-resilience
  - per-visual-nav
  - ap-sensors
  - nav-indoor
  - est-gnss
  - est-alt-sources
  - est-attitude
  - ap-safety-fs
  - ap-quadplane
  - ap-logs
next:
  - est-alt-sources
source: i18n/en/content/ardupilot/ap-ahrs-choice.md
source_hash: a543d216b26b
---

## summary
В ArduPilot за питання «де я і як повернутий» відповідає не один фільтр, а front end `AP_AHRS` з кількома backend-ами: DCM, EKF3, EKF2, зовнішній AHRS і симулятор. Модуль розбирає, який із них реально веде апарат, коли прошивка сама перемикається на DCM, чи живий ще EKF2, як влаштовані ядра EKF3, набори джерел `EK3_SRC1..3_*`, курс без компаса (GSF), повітряна швидкість і вітер у літака, EKF-failsafe і повідомлення, які бачить пілот. Головний результат — правило вибору оцінювача й джерел для семи типових апаратів і дерево дій, коли EKF поводиться погано. Лабораторна: сім дослідів у SITL ArduCopter і ArduPlane 4.7.2 з реальним виводом — втрата GPS у Loiter, перемикання на оптичний потік, відмова IMU, коптер без компаса і літак без GPS у вітрі з датчиком швидкості та без нього.

## theory
### AHRS в ArduPilot: один front end, кілька backend-ів
Контури керування не питають EKF3 напряму. Вони беруть орієнтацію, швидкість і позицію в об'єкта `AP_AHRS` (`libraries/AP_AHRS`), а той на кожному циклі вирішує, чию відповідь віддати. Цей вибір називається активним backend-ом (`_active_EKF_type()`), і його зміну видно в GCS повідомленням `AHRS: EKF3 active` або `AHRS: DCM active`.

| Backend | Що це | Де є в 4.7.2 | Як вибрати | Лог |
|---|---|---|---|---|
| DCM | комплементарний фільтр на матриці повороту (`est-attitude`) плюс позиція за GPS або численням | усюди, рахується завжди | `AHRS_EKF_TYPE = 0` (лише Plane і Rover) або автоматичний відкат | `AHR2`, коли активний EKF |
| EKF3 | розширений фільтр Калмана, 24 стани (`est-kalman`) | усюди | `AHRS_EKF_TYPE = 3` (типове значення) | `XKF1…XKF5`, `XKFS`, `XKQ`, `XKY0` |
| EKF2 | попереднє покоління фільтра | лише SITL і збірки custom-сервера з опцією EKF2 | `AHRS_EKF_TYPE = 2`, `EK2_ENABLE = 1` | `NKF1…NKF5`, `NKQ` |
| External AHRS | готовий INS (VectorNav, MicroStrain, InertialLabs, SBG, Trimble, SensAItion, з 4.7.3 — Aeron PLX3 = 10; `EAHRS_TYPE`) | на платах із драйвером | `AHRS_EKF_TYPE = 11` | повідомлення драйвера |
| SIM | ідеальна орієнтація із симулятора | лише SITL | `AHRS_EKF_TYPE = 10` (нове в 4.7) | — |

Три важливі наслідки. Перший: DCM оновлюється на кожному циклі незалежно від вибору (`AP_AHRS::update()` викликає `update_DCM()` безумовно), тому він завжди готовий підхопити керування. Другий: у лог `AHR2` пишеться «другий» оцінювач — DCM, коли активний EKF3, і EKF3, коли при `AHRS_EKF_TYPE = 3` спрацював відкат на DCM (при `AHRS_EKF_TYPE = 0` рядків `AHR2` немає); порівняння `ATT` і `AHR2` — перша перевірка, чи не бреше основний. Третій: EKF3 рахується й тоді, коли він не активний (при `EK3_ENABLE = 1`), — літак на DCM пише повний `XKF*` у лог.

### AHRS_EKF_TYPE: що допустимо на якому апараті
Значення параметра в 4.7.3 (як і в 4.7.2): 0 — Disabled (тобто DCM), 2 — EKF2, 3 — EKF3, 10 — Sim, 11 — ExternalAHRS. Значення 1 (EKF1) видалено давно: при ньому плата видає помилку конфігурації `EKF1 not available`.

- **Copter, Heli, Sub.** У конструкторі `AP_AHRS` для них ставиться прапорець `FLAG_ALWAYS_USE_EKF`: літати на DCM вони не вміють. `AHRS_EKF_TYPE = 0` прошивка мовчки перетворює на EKF (EKF2, якщо його вкомпільовано, інакше EKF3), але pre-arm порівнює збережене значення з фактичним і не дає армити: `PreArm: AHRS: not using configured AHRS type` (перевірено в SITL, крок 2). DCM у коптера працює лише перші секунди після завантаження, поки EKF3 не стартував, і якщо EKF3 повідомляє про числові збої фільтра (`getFilterFaults` ≠ 0).
- **Plane і Rover.** `AHRS_EKF_TYPE = 0` — законна конфігурація: апарат літає на DCM, режими з позицією беруть її прямо з GPS. Так літав HeeWing без компаса з `ap-ekf`. Ціна: немає варіацій, порогів інновацій і числення за повітряною швидкістю з оцінкою вітру, нижча точність при GPS-глітчах.
- **Плати з Remote ID.** У `defaults.parm` збірок `*-ODID` стоїть `AHRS_EKF_TYPE 3 @READONLY` — змінити оцінювач на них не можна.

### EKF2 у 4.7: чесний вердикт
В `AP_AHRS_config.h` типово `HAL_NAVEKF2_AVAILABLE 0` з коментарем «compiled out by default in 4.5». У release notes Copter 4.5.0-beta1 — «EKF2 removed (can be re-enabled with Custom build server)». Жодна плата в `libraries/AP_HAL_ChibiOS/hwdef` 4.7.2 його не вмикає; вмикає лише waf-конфігурація SITL (`-DHAL_NAVEKF2_AVAILABLE=1`) та опція `EKF2` у `build_options.py` для custom.ardupilot.org. Якщо на звичайній прошивці поставити `AHRS_EKF_TYPE = 2`, при наступному завантаженні `AP_AHRS::init()` тихо замінить його на 3 (у пам'яті, без запису в параметри); до перезавантаження pre-arm відповідатиме `not using configured AHRS type`. Параметри `EK2_*` при цьому видно в документації та в pdef — це не ознака того, що фільтр є на платі.

Вердикт: на 4.7 EKF2 — не вибір, а музей. Він потрібен, лише щоб прочитати старий лог (`NKF*`) або порівняти фільтри в SITL. У SITL він реально працює: у Plane в нашому прогоні в лог ішли `EKF2 IMU0 is using GPS` поруч з EKF3. Курс без компаса, набори джерел, оцінка вітру коптера за опором, зовнішня навігація з `reset_counter` — усе це розвивається в EKF3, і перемикання наборів джерел (`set_posvelyaw_source_set`) в `AP_AHRS` викликає лише EKF3.

### DCM: що вміє і коли на нього відкочуються
DCM — комплементарний фільтр: гіроскоп інтегрується в матрицю повороту, крен і тангаж підтягуються до акселерометра (`AHRS_RP_P` = 0.2), курс — до компаса або GPS (`AHRS_YAW_P` = 0.2). Доцентрове прискорення у віражі компенсується за швидкістю GPS (`AHRS_GPS_GAIN` = 1.0, не менше ніж `AHRS_GPS_MINSATS` = 6 супутників). Курс для апарата, що летить уперед: компас, але якщо курс компаса розходиться з курсом GPS більше ніж на 45° довше за 2 с при швидкості від 3 м/с і вітрі менше ніж 80 % шляхової швидкості, DCM переходить на курс GPS — захист від вильоту з поганим компасом. Позицію DCM бере з GPS (`AHRS_GPS_USE`: 0 — ні, 1 — позиція, 2 — позиція і висота), без GPS — числення за повітряною швидкістю та оціненим у віражах вітром.

Автоматичний відкат на DCM є лише в літаків (включно з VTOL) і наземних апаратів (`_active_EKF_type()`, гілка `FIXED_WING`/`GROUND`). Насамперед, до будь-яких опцій: якщо EKF3 нездоровий (`EKF3.healthy()` = false — числові збої фільтра, усі три test ratio швидкості, позиції й висоти більші за 1 або перша секунда після старту), активний DCM. Далі умови в порядку перевірки:

1. EKF3 не дає орієнтації (наземному апарату більше нічого не треба; літаючому — ще вертикальну швидкість і висоту) — DCM без варіантів. Зворотний випадок: якщо в DCM немає джерела курсу (компас не використовується) і апарат не летить уперед, лишається EKF3.
2. Відкат заборонено бітом `AHRS_OPTIONS`: біт 0 DisableDCMFallbackFW (політ уперед) або біт 1 DisableDCMFallbackVTOL (зависання) — лишається EKF3. На нездоровий EKF3 і пункт 1 ця заборона не діє.
3. Апарат заармлений, GPS бачить 3D-фікс, EKF3 налаштований на GPS (і `AHRS_GPS_USE` ≠ 0), але GPS не зливає або втратив абсолютну позицію — DCM (DCM поїде за «сирим» GPS).
4. Апарат заармлений і EKF3 в режимі постійної позиції (`const_pos_mode`) — DCM.
5. Немає горизонтальної швидкості або позиції EKF3 — DCM; виняток: компас не використовується, GPS з 3D-фіксом і визнаний придатним, швидкість менша за 2 м/с — так літак без компаса може армитися до вирівнювання курсу.

Типове значення `AHRS_OPTIONS`: 0 у Plane, 3 у Rover (обидва відкати заборонено), 16 у Sub. Отже, на 4.7 Rover типово при втраті навігації (пункти 3–5) на DCM не відкочується — лише при нездоровому EKF3 і за пунктом 1, а Plane відкочується в усіх випадках. Пілот бачить відкат рядком `AHRS: DCM active` і повернення — `AHRS: EKF3 active`; у SITL Plane без датчика швидкості після вимкнення GPS ця пара майнула за один цикл, 20 мс (крок 7). Окремого «failsafe DCM» немає: режими з позицією продовжують працювати на тому, що дає DCM.

### EKF3 зсередини для початківців
Математика фільтра — в `est-kalman`; тут — як її розкладено по параметрах. Кожен крок IMU рухає передбачення (24 стани: кватерніон, швидкість і позиція NED, bias гіроскопа й акселерометра, магнітне поле Землі й борту, вітер NE). Вимірювання приходять із затримкою і зливаються «в минулому», на затриманому горизонті. Перед злиттям кожне проходить тест інновації:

test ratio = y² / ((G/100)² · S),

де y — інновація (різниця між передбаченням і вимірюванням; знак для тесту не важливий), S — її дисперсія (невизначеність передбачення плюс шум вимірювання), G — поріг (gate) у відсотках від σ. Для позиції GPS чисельник і S — суми за північною і східною осями (`AP_NavEKF3_PosVelFusion.cpp`). Відношення менше за 1 — вимірювання прийнято, більше за 1 — відкинуто. У `XKF4` і в `EKF_STATUS_REPORT` («варіації» в GCS) пишеться корінь із нього: `SP` = |y| / ((G/100)·√S). При G = 500 значення 1.0 означає інновацію в 5σ.

| Вимірювання | Поріг | Типове значення | Шум вимірювання | Типове значення Copter / Plane |
|---|---|---|---|---|
| Швидкість GPS | `EK3_VEL_I_GATE` | 500 | `EK3_VELNE_M_NSE` | 0.3 / 0.5 м/с |
| Позиція GPS | `EK3_POS_I_GATE` | 500 | `EK3_POSNE_M_NSE` | 0.5 / 0.5 м |
| Висота (баро, далекомір у ролі висоти) | `EK3_HGT_I_GATE` | 500 | `EK3_ALT_M_NSE` | 2.0 / 3.0 м |
| Компас (3 осі) | `EK3_MAG_I_GATE` | 300 | `EK3_MAG_M_NSE` | 0.05 / 0.05 Гс |
| Курс (GPS-yaw, зовнішній) | `EK3_YAW_I_GATE` | 300 | `EK3_YAW_M_NSE` | 0.5 рад |
| Повітряна швидкість | `EK3_EAS_I_GATE` | 400 | `EK3_EAS_M_NSE` | 1.4 м/с |
| Далекомір | `EK3_RNG_I_GATE` | 500 | `EK3_RNG_M_NSE` | 0.5 м |
| Оптичний потік | `EK3_FLOW_I_GATE` | 300 / 500 | `EK3_FLOW_M_NSE` | 0.25 / 0.15 рад/с |
| Маяки | `EK3_BCN_I_GTE` | 500 | `EK3_BCN_M_NSE` | 1.0 м |

Глибше за пороги працюють іще два механізми: `EK3_GLITCH_RAD` (25 м) — поки GPS відкидається порогом, невизначеність позиції зростає, і коли її σ (корінь із суми дисперсій за північною і східною осями) перевищує цей радіус, фільтр перестає сперечатися і скидає позицію до GPS (те саме — за таймаутом); і таймаути — без вимірювань позиції 7 с (10 с, якщо є швидкість) позиція оголошується втраченою, без будь-якого джерела, що обмежує нахил, 15 с — фільтр переходить у режим постійної позиції, у GCS `EKF3 IMU0 stopped aiding`. Чому так швидко: похибка нахилу δθ перетворює частину g на хибне горизонтальне прискорення g · sin δθ, і без корекції позиція відходить на ½ · g · sin δθ · t² — при 0.5° це 4.3 м за 10 с.

### Ядра (lanes): EK3_IMU_MASK, EK3_PRIMARY і перемикання
EKF3 запускає окреме ядро на кожен IMU, позначений в `EK3_IMU_MASK` (типово 3 — перші два, біти 0–5 для шести IMU). Маска урізається до фактичної кількості акселерометрів; на кожне ядро потрібна пам'ять, і за її нестачі буде `EKF3 not enough memory`. `EK3_PRIMARY` (0–2, типове значення 0) — індекс у масці, а не номер IMU: поки апарат не заармлений, прошивка примусово тримає це ядро, щоб кожен політ починався однаково.

Перемикання в польоті (`NavEKF3::UpdateFilter`) іде лише в заармленого апарата і не раніше ніж через 10 с здоров'я основного ядра. У кожного ядра є error score — максимум із ½·(test ratio швидкості + позиції) і test ratio висоти (плюс повітряна швидкість і компас, якщо ввімкнено біти `EK3_AFFINITY`). Ядро-кандидат має бути здоровим і не бути основним останні 10 с. Перехід відбувається, якщо в основного score > 1, воно нездорове, у нього не вирівняно курс, а в кандидата вирівняно (важливо в польоті без компаса), або кандидат стабільно кращий: на кожному кроці фільтра до відносної похибки кандидата додається різниця score кандидата й основного, але виграш зараховується, лише якщо він більший за `EK3_ERR_THRESH` (0.2); суму обмежено ±1, і при ≤ −0.5 ядро змінюється. Ще одна спроба — від самого автопілота: за одну ітерацію до EKF-failsafe він просить `check_lane_switch` (кандидат зі score < 0.9, не частіше ніж раз на 5 с). У GCS: `EKF3 lane switch 1` і `EKF primary changed:1`, у логу `ERR` підсистеми 24 з кодом нового ядра і `XKF4.PI`. `EK3_OPTIONS` біт 1 ManualLaneSwitching вимикає автоматику повністю — в описі параметра стоїть «DANGEROUS».

Головне для вибору: ядра захищають від відмови **одного IMU**. Усі ядра бачать ті самі GPS, компас і баро, тому спільної відмови датчика вони не лікують. У SITL при вимкненому GPS прошивка все одно перемкнула ядро за 0.1 с до failsafe (крок 3) — марно, бо друге ядро було в тому самому становищі.

### Набори джерел EK3_SRC1..3 і їх перемикання
Набір — п'ять параметрів:
- `EK3_SRCn_POSXY`
- `_VELXY`
- `_POSZ`
- `_VELZ`
- `_YAW`
Значення (`AP_NavEKF_Source.cpp`):
- POSXY — 0 None, 3 GPS, 4 Beacon, 6 ExternalNav
- VELXY — ті самі плюс 5 OpticalFlow і 7 WheelEncoder
- POSZ — 0, 1 Baro, 2 RangeFinder, 3 GPS, 4 Beacon, 6 ExternalNav
- VELZ — 0, 3, 4, 6
- YAW — 0 None, 1 Compass, 2 GPS, 3 GPS з відкатом на компас, 6 ExternalNav, 8 GSF
Типові значення: набір 1 — 3/3/1/3/1, набори 2 і 3 — усе 0, крім POSZ = 1 (баро). Які джерела для потоку, маяків і mocap — таблиця в `nav-indoor`.

Активний набір змінюють трьома способами, усі в польоті:

- **Тумблер** `RCx_OPTION = 90` (EKF Source Set): нижнє положення — набір 1, середнє — 2, верхнє — 3. Лише цей шлях пише в GCS `Using EKF Source Set 2`.
- **MAVLink** `MAV_CMD_SET_EKF_SOURCE_SET`, param1 = 1…3 (поза діапазоном — `MAV_RESULT_DENIED`). Так перемикає companion з VIO.
- **Lua** `ahrs:set_posvelyaw_source_set(0…2)`. Готовий скрипт `applets/ahrs-source-extnav-optflow.lua` вибирає між ExternalNav і потоком за їхніми інноваціями.

Поточний набір пишеться в `XKFS.SS` (0, 1, 2). `EK3_SRC_OPTIONS`: біт 0 FuseAllVelocities (зливати швидкості з усіх наборів; у 4.7 типово знятий), біт 1 AlignExtNavPosWhenUsingOptFlow, біт 3 UsePerCoreEKFSources (нове в 4.7: ядрам — різні набори). Неправильна комбінація ловиться pre-arm рядком `AHRS: Check EK3_SRC1_POSXY` (так само `_VELXY`, `_POSZ`, `_VELZ`, `_YAW`), а вибраний, але не налаштований датчик — рядком `AHRS: EK3 sources require GPS` (OpticalFlow, RangeFinder, Compass тощо).

### Курс: компас, GPS-yaw і GSF
Курс — найслабше місце оцінки (`est-attitude`): гравітація його не бачить, на зависанні він не спостережуваний за GPS. Джерела `EK3_SRC1_YAW`:

- **1 Compass** — типове значення. Як EKF вчить поле в польоті, задає `EK3_MAG_CAL`: 0 When flying (типове значення Plane), 1 When manoeuvring, 2 Never (типове значення Rover), 3 After first climb yaw reset (типове значення Copter; у SITL це рядок `EKF3 IMU0 MAG0 in-flight yaw alignment complete` через 5.6 с після арму), 4 Always. Старі значення 5 і 6 застаріли з 4.1 і дають pre-arm `EK3_MAG_CAL and EK3_SRC1_YAW inconsistent`.
- **2 GPS, 3 GPS з відкатом на компас** — курс із двох антен (moving baseline, `nav-rtk`). При 3 компас підлаштовується під GPS-курс і підхоплює після 50 узгоджених вибірок поспіль (10 с при 5 Гц).
- **6 ExternalNav** — курс із VIO або mocap (`nav-indoor`, `per-visual-nav`).
- **8 GSF** — оцінювач курсу за рухом: банк із п'яти маленьких фільтрів із різними початковими курсами (`XKY0.Y0…Y4` і ваги `W0…W4`), який за узгодженістю прискорень IMU зі швидкістю GPS вибирає правильний. Результат `XKY0.YC`, його σ — `XKY0.YCS`.

GSF працює і при компасі: `EK3_GSF_RUN_MASK` = 3 запускає його на перших двох ядрах, `EK3_GSF_USE_MASK` = 3 дозволяє аварійне скидання курсу за ним, `EK3_GSF_RST_MAX` = 2 — не більше двох скидань за політ. Автопілот просить скидання за дві ітерації до EKF-failsafe (коптер — лише якщо варіації вищі за поріг, а не при втраті позиції); у GCS тоді `EKF3 IMU0 emergency yaw reset`, а компас позначається як такий, що відмовив. При `EK3_SRC1_YAW = 8` (або без компаса) та сама операція штатна: `EKF3 IMU0 yaw aligned using GPS`. Літаки при поганому курсі компаса типово вирівнюють курс за шляховим кутом GPS (`EKF3 IMU0 yaw aligned to GPS velocity`), а GSF для цього беруть, лише якщо вибрано 8; аварійне скидання на запит автопілота працює і в них.

Коптер без компаса (`COMPASS_USE = 0` у всіх, `EK3_SRC1_YAW = 8`) армиться лише в режимі без позиції: у Loiter — `PreArm: Need Position Estimate`. Після зльоту в AltHold потрібен прямий політ: у SITL GSF збігся (σ 14.4° → 1.5°) за 1.5 с після розгону вище 1 м/с, а курс було прийнято на швидкості близько 3.2 м/с після приблизно 4.5 м прямого польоту (крок 6).

### Літак і VTOL: повітряна швидкість, ковзання, вітер і політ без GPS
Для апарата, який летить уперед (`fly_forward`, не наземний), EKF3 припускає мале ковзання (`assume_zero_sideslip()`). Це дає три речі, яких немає в коптера:

- **Стани вітру.** Вмикаються в польоті, коли шляхова швидкість більша за 5 м/с; початковий вітер береться «в лоб» курсу — фільтр вважає, що зліт був проти вітру. Швидкість їх зміни — `EK3_WIND_P_NSE` (0.1 м/с² у Plane, 0.2 у Copter), масштаб за вертикальною швидкістю `EK3_WIND_PSCALE` (1.0). Оцінка в `XKF2.VWN/VWE`.
- **Злиття повітряної швидкості** (`ARSPD_USE = 1`, шум `EK3_EAS_M_NSE` 1.4 м/с, поріг 400). Поки є GPS, повітряна швидкість уточнює вітер; без GPS вона разом із вітром дає швидкість відносно землі — так працює числення шляху.
- **Злиття ковзання** (`XKF2.IS`). При живому GPS типово коригує лише вітер; при численні (немає позиції і швидкості довше за 1 с) — усі стани. `EK3_BETA_MASK` біт 0 Always вмикає це завжди (апарат без датчика курсу), біт 1 WhenNoYawSensor — коли курсу немає; опис параметра радить його лише для польотів поза межами видимості, де мало розворотів.

Без датчика швидкості EKF3 при численні зливає останню оцінену повітряну швидкість із величезною невизначеністю (σ не менша за половину самої швидкості) — і похибка зростає набагато швидше. SITL ArduPlane 4.7.2, LOITER на 50 м, вітер 7.3 м/с, GPS вимкнено на 60 с: з датчиком швидкості похибка позиції EKF3 до істини 11.5 м, без датчика — 96.3 м (крок 7). Це і є відповідь на питання «чи потрібен літаку датчик швидкості»: для польоту з GPS — бажаний, для будь-якої втрати GPS — вирішальний.

Що бачать інші підсистеми. `AP_AHRS::airspeed_EAS()` віддає датчик, але якщо EKF3 відкидає його повітряну швидкість (прапорець `rejecting_airspeed`) у заармленому польоті вперед не під час числення, датчик підміняється синтетичною швидкістю |v_земля − вітер| з EKF3 (заборона підміни — `AHRS_OPTIONS` біт 2). Без EKF3 синтетику рахує DCM. Синтетика обмежується шляховою швидкістю ± `AHRS_WIND_MAX`, якщо він не 0. На цій величині тримаються TECS і поріг допомоги VTOL — подробиці переходів у модулях про VTOL. У коптера вітер EKF3 оцінює за опором: `EK3_DRAG_BCOEF_X/Y` (маса/лобова площа, кг/м²) і `EK3_DRAG_MCOEF` (опір гвинтів, 1/с), шум `EK3_DRAG_M_NSE` 0.5 м/с²; у SITL-файлі `copter-wind-estimates.parm` — 9.5, 9.5 і 0.082.

EKF-failsafe у Plane (`ArduPlane/ekf_check.cpp`) працює лише заармленим і лише у VTOL-режимах із керуванням позицією: автоматичний Q-режим → QLAND, пілотський → QHOVER. У літаковому польоті його немає — замість нього відкат на DCM. Поріг той самий `FS_EKF_THRESH` (0.8; у Plane діапазон 0.6–1.0), `FS_EKF_ACTION` у Plane немає. І на відміну від коптера, перевірка Plane дивиться лише на варіації: пункту «немає позиції» в ній немає.

### EKF-failsafe коптера і повідомлення пілоту
`Copter::ekf_check()` викликається 10 разів на секунду. Перевірка не пройшла, якщо (варіація позиції ≥ `FS_EKF_THRESH` і хоча б одна з компаса або швидкості теж) або і компас, і швидкість вищі за поріг (швидкість вище подвоєного порога без оптичного потоку рахується за обидві) — **або якщо в EKF немає позиції взагалі**. Перевірка починається лише після того, як в EKF з'явився origin і вона хоч раз пройшла. Десять невдалих перевірок поспіль (1 с) — failsafe: `EKF variance`, потім `EKF Failsafe: changed to Land Mode`; у логу `ERR` 16/2 і 17/1. На 8-й ітерації автопілот просить скидання курсу за GSF (лише якщо варіації вищі за поріг), на 9-й — зміну ядра. Відбій — `EKF Failsafe Cleared` після того, як лічильник повернеться до нуля.

Пункт про позицію — пастка: рядок називається «EKF variance», а варіації можуть бути нульовими. У SITL після вимкнення GPS усі чотири варіації лишалися 0.01, а failsafe прийшов, коли з прапорців EKF зникли біти горизонтальної позиції (0x033f → 0x0025, крок 3).

Поріг `FS_EKF_THRESH` у сигмах — `FS_EKF_THRESH` · G/100: 0.8 при порогах інновацій (gate) швидкості й позиції 500 — це інновація 4σ, при порозі інновацій компаса 300 — 2.4σ.

`FS_EKF_ACTION`: 0 — лише повідомлення (нове в 4.7), 1 — Land, якщо режим потребує позиції (типове значення), 2 — AltHold, якщо потребує (при RC failsafe, що вже спрацював, або невдачі — Land), 3 — Land з будь-якого режиму. У режимі без позиції при 1 і 2 буде лише `EKF Failsafe`. Land при цьому переводиться в посадку без GPS. `FS_EKF_THRESH` = 0.8 (0 вимикає перевірку), `FS_EKF_FILT` = 5 Гц — фільтр варіацій.

| Повідомлення | Звідки | Що означає |
|---|---|---|
| `PreArm: AHRS: EKF3 not started` | `AP_AHRS::pre_arm_check` | EKF3 ще не ініціалізовано (стартує не раніше ніж через 1 с після завантаження) або вимкнено `EK3_ENABLE = 0` |
| `PreArm: AHRS: not using configured AHRS type` | те саме | значення `AHRS_EKF_TYPE` неприпустиме для апарата або активний не той backend при використовуваному компасі |
| `PreArm: Need Position Estimate` | `AP_Arming_Copter` | режим потребує позиції, а її немає: немає GPS, немає origin, курс без компаса ще не вирівняно |
| `PreArm: AHRS: EKF3 Yaw inconsistent 25 deg. Wait or reboot` | `attitudes_consistent` | ядра або DCM розходяться за курсом (за креном і тангажем — `Roll/Pitch`) |
| `PreArm: AHRS: GPS HDOP 3.1 (needs 2.5)` і сусідні `GPS horiz error`, `GPS drift` | перевірки `EK3_GPS_CHECK` | GPS ще не годиться для вирівнювання; пороги масштабує `EK3_CHECK_SCALE` |
| `PreArm: AHRS: EKF3[1] vel error 2.4` | `NavEKF3_core::pre_arm_check` | на землі інновація швидкості GPS більша за 2 м/с |
| `PreArm: EKF attitude is bad` | `AP_Arming_Copter` | орієнтація EKF не збігається — найчастіше bias гіроскопа після руху при завантаженні |
| `EKF3 IMU0 stopped aiding` | ядро EKF3 | 15 с без джерела, що обмежує нахил: режим постійної позиції |
| `AHRS: DCM active` | `AP_AHRS::update` | у Plane або Rover спрацював відкат; у Copter — до старту EKF3 |

### Логи: що відкрити
- `XKF4` по ядрах (`C`): `SV`, `SP`, `SH`, `SM`, `SVT` — корені test ratio; `SS` — прапорці розв'язку (біти як у `nav_filter_status`: 0 орієнтація, 1 гориз. швидкість, 3 і 4 відносна й абсолютна позиція, 7 постійна позиція, 13 використовується GPS, 17 відкидається повітряна швидкість, 18 числення); `PI` — основне ядро; `FS`, `TS` — збої і таймаути.
- `XKF3` — інновації та `ErSc` (error score), `RErr` (відносна похибка ядра); `XKF2` — bias акселерометра, вітер, поле, інновації опору й ковзання; `XKF1` — стан; `XKF5` — потік і далекомір; `XKFS` — вибрані компас, баро, GPS, airspeed і набір джерел `SS`; `XKQ` — кватерніон ядра; `XKY0/XKY1` — GSF.
- `AHR2` — другий оцінювач (див. вище), `ATT` — що бачили контури. `NKF*` — те саме для EKF2.
- `EK3_LOG_LEVEL`: 0 — усе (типове значення), 1 — лише `XKF4`, 2 — `XKF4` і GSF, 3 — нічого потокового.
- Рядки `MSG`: `EKF3 IMU0 is using GPS` (ядро почало злиття GPS, чекати на нього перед армом у режимах із позицією), `EKF3 IMU0 fusing optical flow`, `EKF3 IMU0 is using external nav data`, `EKF3 IMU0 initialised`, `tilt alignment complete`, `origin set`.

### Правила вибору
| Апарат і умова | `AHRS_EKF_TYPE` | Набір 1 (POSXY/VELXY/POSZ/VELZ/YAW) | Запасні набори і перемикання | Ключові параметри | Чого не робити |
|---|---|---|---|---|---|
| Коптер із GPS і компасом | 3 | 3/3/1/3/1 (типові значення) | не потрібні | `EK3_IMU_MASK` на всі справні IMU, `FS_EKF_ACTION` 1 | піднімати `FS_EKF_THRESH` заради арму |
| Літак | 3 | 3/3/1/3/1, `ARSPD_USE = 1` | не потрібні | `EK3_MAG_CAL` 0, `AHRS_OPTIONS` 0 (відкат на DCM дозволено) | ставити 0 «бо простіше» без причини, як у кейсі HeeWing |
| VTOL (QuadPlane) | 3 | як у літака, компас для зависання | не потрібні | датчик швидкості, EKF-failsafe Q-режимів → QLAND або QHOVER | літати Q-режимами з позицією без перевіреного компаса |
| Без GPS у приміщенні | 3 | потік 0/5/1/0/1, UWB 4/0/4/0/1, mocap 6/6/6/6/6 | GPS у наборі 1 надворі, приміщення в наборі 2, `RCx_OPTION = 90` | origin через `SET_GPS_GLOBAL_ORIGIN`, `VISO_DELAY_MS`; маяки в 4.7 вкомпільовано лише при флеші понад 2 МБ (`AP_BEACON_ENABLED`), на типовій H7 — збірка custom-сервера | Loiter за потоком вище дальності далекоміра |
| Компас ненадійний | 3 | 3/3/1/3/8, `COMPASS_USE = 0`; з двома антенами 3/3/1/3/2 або 3 | не потрібні | арм в AltHold, прямий політ до `yaw aligned using GPS` | армитися в Loiter (`Need Position Estimate`) |
| VIO на companion | 3 | GPS (3/3/1/3/1) | набір 2: 6/6 (або VELXY 0)/1 або 6/6 або 0/6, перемикання `MAV_CMD_SET_EKF_SOURCE_SET` або Lua | `VISO_TYPE = 1`, `reset_counter` | слати «замерзлу» позу при втраті трекінгу (`per-visual-nav`) |
| Плата 1 МБ (F405) | 3 | GPS (3/3/1/3/1), потік 0/5/1/0/1, компас або GSF (8) | набори і тумблер є | ExternalNav, VisualOdom, drag-оцінку вітру й одометрію (у Copter і Plane) вирізано: потребують понад 1024 КБ; у `minimize_common.inc` немає ще MAVLink-GPS (`GPS_INPUT`) і двоантенного курсу — VIO на такій платі на стандартній прошивці не подати | шукати EKF2 або DCM-політ коптера; планувати VIO на F405 |

{{diagram:ahrs-choice-tree|Рішення ухвалюється у два кроки: тип апарата задає, чи допустимий DCM, а те, звідки беруться позиція і курс, задає набір EK3_SRC; в усіх гілках оцінювач — EKF3.}}

### Коли EKF поводиться погано
1. **Прочитай рядок цілком.** `PreArm: AHRS: …` — конфігурація або очікування GPS; `EKF variance` — відкривай `XKF4`; `EKF3 lane switch` — порівнюй ядра; `AHRS: DCM active` у літака — EKF3 втратив позицію або нездоровий.
2. **Знайди поле вище порога в `XKF4`.** `SM` — компас: завади від струму, калібрування (`ap-sensors`), курс 3 або 8. `SV`/`SP` — GPS: супутники, `GPA.HAcc`, глітч, затримка `GPS1_DELAY_MS` (`nav-resilience`). `SH` — баро або вібрації.
3. **Якщо все близько нуля** — дивися `SS`: зникли біти 3 і 4 — джерело позиції зникло, проблема не у «варіаціях», а в даних (GPS вимкнувся, набір джерел без позиції).
4. **Lane switch без зовнішньої причини** — порівняй `XKF4` ядер `C=0` і `C=1`: одне ядро зростає, інше ні — винен IMU, вібрації або кліпінг (`ap-logs`).
5. **Не чіпай ні поріг `FS_EKF_THRESH`, ні пороги інновацій (gate)**, поки не знайшов причину: `FS_EKF_THRESH` 0.8 при порозі інновацій 500 — це вже 4σ.

{{diagram:ahrs-ekf-trouble-tree|Гілка «все близько нуля» — найоманливіша: повідомлення називається EKF variance, а причина — зникле джерело позиції, що видно за прапорцями SS, а не за варіаціями.}}

### Місце в системі

- **Отримує:** IMU, GPS, компас, баро, повітряну швидкість, далекомір і потік (`est-sensors`, `est-gnss`, `est-alt-sources`, `ap-sensors`); зовнішню позу від companion (`per-visual-nav`, `nav-indoor`).
- **Віддає:** орієнтацію, швидкість, позицію і вітер — контурам керування та режимам із позицією (`ap-missions`, `ap-quadplane`); варіації і прапорці — в EKF-failsafe і pre-arm (`ap-safety-fs`); `XKF*`, `AHR2` — у лог (`ap-logs`).
- **Якщо помилитися тут:** коптер без компаса армлять у Loiter → `Need Position Estimate`, а після зльоту в AltHold курс без прямого польоту не збігається (`nav-resilience`). Літак без датчика швидкості втрачає GPS → числення відходить на 96 м за хвилину, RTL веде не туди (`ap-safety-fs`).

## practice
> **Паспорт лабораторної**
> - **Мета:** показати в SITL, хто активний при завантаженні, чому коптер не армиться на DCM, як EKF3 поводиться при втраті GPS, зміні набору джерел, відмові IMU і без компаса та на скільки відходить літак без GPS
> - **Обладнання та ПЗ:** SITL ArduCopter і ArduPlane 4.7.2, Python з pymavlink, скрипти кроків 1 і 7; для заліза — апарат, наземна станція, за наявності оптичний потік або VIO
> - **Вихідні дані:** `flow.parm` для кроку 4; `Tools/autotest/models/plane.parm` з `SIM_WIND_SPD 8` і `SIM_WIND_DIR 270` для кроку 7
> - **Кроки:** 1–7 — SITL (завантаження, `AHRS_EKF_TYPE = 0`, втрата GPS, набір 2, відмова IMU, без компаса, літак без GPS); перехід на залізо: 1–2 — стіл без пропів, 3 — перший політ, 4 — літак
> - **Очікуваний результат:** повідомлення і час подій, прапорці `EKF_STATUS_REPORT`, перерахунок у σ, час вирівнювання курсу, похибка позиції з датчиком швидкості та без
> - **Критерії зарахування:** LAND через 8.1 ± 0.5 с за логом, 0x033f → 0x0025; LOITER 35 с, 0x016f; зміна ядра через 0.75 ± 0.3 с, 2.2σ; курс за 4–6 с; 11.5 ± 2 м, 96 ± 10 м; на залізі — `XKF4.SV/SP/SM` < 0.5 на зависанні, жодного `lane switch` за 10 польотів, курс < 10 с, вітер `XKF2` у межах 3 м/с від прогнозу; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** фейлсейф не прийшов — `FS_EKF_ACTION = 0` або режим без позиції; у кроці 4 0x0025 і LAND — перемикач не в середині або немає `RC7_OPTION 90`; 0.44σ — забуто нормування на поріг; однакові числа — `ARSPD_USE` без перезапуску
> - **Безпека:** SITL — ризиків немає; на залізі спочатку стіл без пропів; перший політ на 5–10 м, AltHold на тумблері, нікого ближче 15 м (для 7″+ та для X8 — 30 м); набір 2 — лише після `Using EKF Source Set 2`, над рівною текстурною поверхнею в межах далекоміра; без компаса — зліт в AltHold, 5–10 с по прямій на 3–5 м/с, потім Loiter; GPS у повітрі не вимикати

Головний шлях — SITL ArduCopter і ArduPlane 4.7.2 (збірка `./waf configure --board sitl && ./waf copter plane`, як в `ap-sitl`). Час у виводі — секунди від завантаження; за тих самих параметрів часи подій у SITL повторюються з точністю до 0.1–0.5 с, а відхід за `SIM` — з точністю близько метра (повністю детермінованим SITL не є).

### Крок 1. Хто активний при завантаженні
Скрипт нижче (досліди кроків 3–5; кроки 2 і 6 виконано тими самими функціями `pump`, `setp`, `mode` з командами, переліченими в кроці) запускає SITL, веде апарат і друкує `STATUSTEXT`, зміну режиму та `EKF_STATUS_REPORT` (варіації і прапорці). Поклади його в корінь дерева ArduPilot; для досліду `flow` поруч потрібен `flow.parm` (крок 4). Останній аргумент — номер екземпляра SITL.

```python
"""EKF3 behaviour in ArduCopter 4.7.2 SITL: GPS loss, source set switch, IMU fault.
Run: python3 ahrs_lab.py gpsloss|flow|lane [instance]   (arducopter built with ./waf copter; flow.parm next to it for 'flow')."""
import subprocess, sys, time
from pymavlink import mavutil

BIN, DEF = 'build/sitl/bin/arducopter', 'Tools/autotest/default_params/copter.parm'
exp = sys.argv[1]
I = int(sys.argv[2]) if len(sys.argv) > 2 else 5        # SITL instance: ports 5760 + 10*I
defaults = DEF + (',flow.parm' if exp == 'flow' else '')
sitl = subprocess.Popen([BIN, '-S', '-w', '--model', '+', '--defaults', defaults, f'-I{I}',
                         '--home', '50.45,30.52,100,0'], stdout=subprocess.DEVNULL)
time.sleep(3)
m = mavutil.mavlink_connection(f'tcp:127.0.0.1:{5760 + 10 * I}', source_system=255)
m.wait_heartbeat()
m.mav.request_data_stream_send(m.target_system, 1, mavutil.mavlink.MAV_DATA_STREAM_ALL, 4, 1)
rc = [1500, 1500, 1000, 1500, 1800, 1000, 1000, 1000]   # RC override: throttle low, ch5 fixed
st = {'t': 0.0, 'mode': None, 'ekf': None}


def pump(sec, every=None, quiet=False):
    """Read MAVLink for sec seconds; print STATUSTEXT, mode changes and EKF_STATUS_REPORT."""
    t0 = last = time.time()
    while time.time() - t0 < sec:
        m.mav.rc_channels_override_send(m.target_system, 1, *rc)
        r = m.recv_match(blocking=True, timeout=0.1)
        if r is None:
            continue
        typ = r.get_type()
        if typ == 'SYSTEM_TIME':
            st['t'] = r.time_boot_ms / 1000
        elif typ == 'STATUSTEXT' and not quiet:
            print(f"{st['t']:7.1f} s  MSG  {r.text}")
        elif typ == 'HEARTBEAT' and r.get_srcComponent() == 1 and r.type != 6:
            md = mavutil.mode_string_v10(r)
            if md != st['mode'] and not quiet:
                print(f"{st['t']:7.1f} s  MODE {md}")
            st['mode'] = md
        elif typ == 'EKF_STATUS_REPORT':
            st['ekf'] = r
        if every and st['ekf'] and time.time() - last >= every:
            e, last = st['ekf'], time.time()
            print(f"{st['t']:7.1f} s  EKF  vel={e.velocity_variance:.2f} pos={e.pos_horiz_variance:.2f}"
                  f" hgt={e.pos_vert_variance:.2f} mag={e.compass_variance:.2f} flags=0x{e.flags:04x}")


def setp(name, value):
    m.mav.param_set_send(m.target_system, 1, name.encode(), value, mavutil.mavlink.MAV_PARAM_TYPE_REAL32)
    print(f"{st['t']:7.1f} s  SET  {name} = {value:g}")


def mode(name):
    m.mav.set_mode_send(m.target_system, mavutil.mavlink.MAV_MODE_FLAG_CUSTOM_MODE_ENABLED, m.mode_mapping()[name])
    pump(1)


pump(45, quiet=True)                                    # boot, EKF origin, "is using GPS"
mode('GUIDED')
m.mav.command_long_send(m.target_system, 1, mavutil.mavlink.MAV_CMD_COMPONENT_ARM_DISARM, 0, 1, 0, 0, 0, 0, 0, 0)
pump(2)
alt = 10 if exp == 'flow' else 20
m.mav.command_long_send(m.target_system, 1, mavutil.mavlink.MAV_CMD_NAV_TAKEOFF, 0, 0, 0, 0, 0, 0, 0, alt)
pump(15)
rc[2] = 1500                                            # throttle to mid before LOITER
mode('LOITER')
pump(5, every=5)
if exp == 'gpsloss':
    setp('SIM_GPS1_ENABLE', 0); pump(40, every=2)
elif exp == 'flow':
    rc[6] = 1500                                        # RC7_OPTION = 90: middle = source set 2
    pump(10, every=5)
    setp('SIM_GPS1_ENABLE', 0); pump(40, every=5)
elif exp == 'lane':
    pump(10)
    setp('SIM_ACC1_BIAS_Z', 3); pump(30, every=3)       # first IMU gets +3 m/s^2 on Z
sitl.terminate()
```

**Як запустити.** Збережи блок як `ahrs_lab.py` у корені своєї копії ArduPilot (`~/ardupilot`) і запускай звідти: він стартує `build/sitl/bin/arducopter` і читає `Tools/autotest/default_params/copter.parm` за цими відносними шляхами. Потрібен лише pymavlink (`python3 -m pip install pymavlink`). Якщо pip відповідає `externally-managed-environment` (Ubuntu 24.04, Raspberry Pi OS Bookworm), спочатку зроби віртуальне оточення, як у `tools-overview`: `python3 -m venv .venv`, потім `source .venv/bin/activate`, і постав знову. Скрипт сам запускає SITL, без MAVProxy: `python3 ahrs_lab.py gpsloss` для кроку 3, `flow` для кроку 4 (з `flow.parm` з кроку 4 у тій самій теці) і `lane` для кроку 5; другий аргумент змінює екземпляр (за замовчуванням 5, TCP 5810), якщо інший SITL уже працює. Прогін триває близько двох хвилин реального часу і наприкінці зупиняє SITL. Рядки завантаження нижче з'являться, лише якщо в рядку `pump(45, …)` змінити `quiet=True` на `quiet=False`. Кроки 2 і 6 власного режиму не мають: заміни рядки між `pump(45, quiet=True)` і `sitl.terminate()` командами кроку, для кроку 2 наприклад `setp('AHRS_EKF_TYPE', 0); mode('STABILIZE'); m.arducopter_arm(); pump(10); setp('AHRS_EKF_TYPE', 3); pump(2)`. Логи dataflash, із записами `XKF4` кроку 5, лягають у `logs/` тієї самої теки, і `mavlogdump.py --types XKF4 logs/<найновіший>.BIN` їх друкує (`logs/LASTLOG.TXT` зберігає номер найновішого). Запускай `ahrs_lab.py` лише із SITL: ніколи не давай йому адресу реального польотного контролера, бо він армить і злітає.

Завантаження (перші 45 с, у моєму прогоні друкувалися без `quiet`):

```
    0.0 s  MSG  AHRS: DCM active
    4.3 s  MSG  EKF3 IMU0 initialised
    4.3 s  MSG  EKF3 IMU1 initialised
    4.3 s  MSG  AHRS: EKF3 active
    5.8 s  MSG  EKF3 IMU0 tilt alignment complete
    5.8 s  MSG  EKF3 IMU0 MAG0 initial yaw alignment complete
   19.8 s  MSG  EKF3 IMU0 origin set
   41.5 s  MSG  EKF3 IMU0 is using GPS
   41.5 s  MSG  EKF3 IMU1 is using GPS
```

Два ядра — бо в SITL два IMU і `EK3_IMU_MASK = 3`. Перші 4.3 с активний DCM — це єдина штатна його роль у Copter: армити в цей час не можна, EKF3 ще не стартував.

### Крок 2. AHRS_EKF_TYPE = 0 на коптері
На землі, після `is using GPS`: `AHRS_EKF_TYPE = 0`, спроба арму в STABILIZE.

```
   46.0 s  SET  AHRS_EKF_TYPE = 0
   46.0 s  MSG  AHRS: DCM active
   47.0 s  MSG  EKF variance
   47.0 s  MSG  Arm: EKF attitude is bad
   47.0 s  MSG  Arm: AHRS: not using configured AHRS type
   52.3 s  SET  AHRS_EKF_TYPE = 3
   52.3 s  MSG  AHRS: EKF3 active
```

Коптер не армиться навіть у STABILIZE. Особливість SITL: у нього вкомпільовано EKF2, тому 0 перетворився на «EKF2», який вимкнено (`EK2_ENABLE = 0`), — і активним став DCM. На платі без EKF2 активним залишиться EKF3, але рядок `not using configured AHRS type` буде той самий: pre-arm порівнює збережене значення з фактичним.

### Крок 3. Втрата GPS у Loiter
`python3 ahrs_lab.py gpsloss`: зліт у GUIDED на 20 м, LOITER, потім `SIM_GPS1_ENABLE = 0` (до 4.7 — `SIM_GPS_DISABLE = 1`).

```
   69.8 s  SET  SIM_GPS1_ENABLE = 0
   76.1 s  EKF  vel=0.01 pos=0.01 hgt=0.00 mag=0.01 flags=0x033f
   77.8 s  MSG  EKF3 lane switch 1
   77.8 s  MSG  EKF primary changed:1
   78.1 s  MODE LAND
   78.1 s  MSG  EKF variance
   78.1 s  MSG  EKF Failsafe: changed to Land Mode
   78.1 s  EKF  vel=0.01 pos=0.01 hgt=0.00 mag=0.01 flags=0x0025
   85.1 s  MSG  EKF3 IMU1 stopped aiding
   85.1 s  MSG  EKF3 IMU0 stopped aiding
   86.6 s  EKF  vel=0.00 pos=0.00 hgt=0.00 mag=0.01 flags=0x00a7
   92.1 s  MSG  SmartRTL deactivated: bad position
```

Розшифрування прапорців (`EKF_STATUS_FLAGS`): 0x033f — орієнтація, обидві швидкості, відносна й абсолютна позиція, висота, прогноз позиції; 0x0025 — лишилося тільки 1 + 4 + 32: орієнтація, вертикальна швидкість, висота; 0x00a7 = 0x0025 + 2 + 128 — додалися горизонтальна швидкість (2) і режим постійної позиції (128). Варіації жодного разу не піднялися вище 0.01, а failsafe спрацював за пунктом «немає позиції»: у виводі скрипта через 8.3 с, за логом точніше — `PARM SIM_GPS1_ENABLE` в 70.06 с, `ERR` 17/1 в 78.14 с, тобто 8.1 с (друкований час відстає на 0.2–0.3 с: `SYSTEM_TIME` приходить кілька разів на секунду). Перемикання ядра в 78.04 с, за 0.1 с до failsafe, — та сама спроба `check_lane_switch`, марна при спільній відмові. `stopped aiding` прийшло в 85.21 с, через 15.2 с, — таймаут 15 с без джерела нахилу. За `SIM` у логу апарат на момент failsafe відійшов від точки на 1.2 м, до 16-ї секунди — на 4.3 м (вітру немає): Land без GPS позицію не тримає.

### Крок 4. Набір джерел 2 — оптичний потік
`flow.parm` (потік SITL і далекомір, як у `Tools/autotest/default_params/copter-optflow.parm`, але потік — у наборі 2):

```
FLOW_TYPE 10
SIM_FLOW_ENABLE 1
RNGFND1_TYPE 1
RNGFND1_MIN 0
RNGFND1_MAX 40.00
RNGFND1_PIN 0
RNGFND1_SCALING 12.12
EK3_SRC2_POSXY 0
EK3_SRC2_VELXY 5
EK3_SRC2_POSZ 1
EK3_SRC2_VELZ 0
EK3_SRC2_YAW 1
RC7_OPTION 90
```

`python3 ahrs_lab.py flow`: Loiter на 10 м за GPS, тумблер RC7 в середину, потім вимкнення GPS.

```
   69.8 s  EKF  vel=0.01 pos=0.01 hgt=0.00 mag=0.02 flags=0x037f
   70.3 s  MSG  Using EKF Source Set 2
   70.3 s  MSG  EKF3 IMU1 fusing optical flow
   70.3 s  MSG  EKF3 IMU0 fusing optical flow
   79.8 s  SET  SIM_GPS1_ENABLE = 0
   84.8 s  EKF  vel=0.01 pos=0.01 hgt=0.00 mag=0.01 flags=0x016f
  115.1 s  EKF  vel=0.01 pos=0.01 hgt=0.00 mag=0.01 flags=0x016f
```

0x016f = 1 + 2 + 4 + 8 + 32 + 64 + 256: абсолютна позиція зникла (знято прапорці 16 і 512), відносна лишилася, режим LOITER, failsafe немає 35 с. Істинний відхід від точки за `SIM` — близько 1 м (без вітру; у трьох прогонах максимум 0.8–1.4 м за 36–40 с). Порівняй із кроком 3: та сама відмова GPS, але запасний набір джерел перетворив посадку на продовження польоту.

### Крок 5. Відмова одного IMU і ядра
`python3 ahrs_lab.py lane`: у Loiter на 20 м першому IMU додається `SIM_ACC1_BIAS_Z = 3` м/с².

```
   79.8 s  SET  SIM_ACC1_BIAS_Z = 3
   80.8 s  MSG  EKF3 lane switch 1
   80.8 s  MSG  EKF primary changed:1
   82.8 s  EKF  vel=0.01 pos=0.01 hgt=0.00 mag=0.02 flags=0x033f
```

Лог (`XKF4` двох ядер, той самий прогін):

```
 80.06 PARM SIM_ACC1_BIAS_Z 3.0
 80.64 XKF4 C=0 SV=0.44 SP=0.00 SH=0.01 PI=0
 80.64 XKF4 C=1 SV=0.02 SP=0.00 SH=0.00 PI=0
 80.81 MSG EKF3 lane switch 1
 80.81 ERR Subsys=24 ECode=1
 81.84 XKF4 C=0 SV=1.32 SP=0.00 SH=0.24 PI=1
 81.84 XKF4 C=1 SV=0.02 SP=0.00 SH=0.00 PI=1
```

Ядро 0 перемкнуто через 0.75 с після застосування параметра (80.06 → 80.81 с). Останній запис перед перемиканням — `SV` = 0.44; на момент перемикання error score ядра 0 (`XKF3.ErSc`) дійшов до 0.21, це ½·SV² при SV ≈ 0.65. Різниця зі справним ядром перевищила `EK3_ERR_THRESH` = 0.2, відносна похибка ядра 1 за частки секунди вперлася в −1 (`XKF3.RErr`) — спрацювало правило «кандидат стабільно кращий», а не score > 1. Ще за секунду `SV` зіпсованого ядра дійшов до 1.32: його вимірювання швидкості вже відкидалися б. Порахуй руками, що означає 0.44: при `EK3_VEL_I_GATE = 500` інновація швидкості дорівнює 0.44 · 5 = 2.2σ. Апарат режиму не змінював: на справному IMU EKF здоровий.

### Крок 6. Коптер без компаса
Той самий SITL з `COMPASS_USE`, `COMPASS_USE2`, `COMPASS_USE3` = 0 і `EK3_SRC1_YAW = 8`. Арм у LOITER, потім в ALT_HOLD, підйом 6 с, тангаж 1300 мкс (політ уперед).

```
   47.0 s  MSG  Arm: Need Position Estimate
   51.0 s  MODE ALT_HOLD
   52.0 s  MSG  Arming motors
   60.0 s  EKF  vel=0.00 pos=0.00 hgt=0.00 mag=0.00 flags=0x00a7
   62.8 s  MSG  EKF3 IMU1 yaw aligned using GPS
   62.8 s  MSG  EKF3 IMU0 yaw aligned using GPS
   62.8 s  MSG  EKF3 IMU0 is using GPS
   63.0 s  EKF  vel=0.00 pos=0.00 hgt=0.00 mag=0.00 flags=0x033f
```

За логом `XKY0` (курс істинний 0°): у 60.5 с `YC` = 273.6°, `YCS` = 14.4°; у 61.0 с, при 1.0 м/с, — 356.3° і 5.1°; у 61.5 с — 357.3° і 2.6°; у 62.5 с — 357.8° і 1.5°. Курс прийнято в 62.8 с на швидкості близько 3.2 м/с, пройдено близько 4.5 м від початку розгону (за `GPS`: 2.4 м/с і 2.2 м до 62.0 с, 3.4 м/с і 5.1 м до 63.0 с). Після цього LOITER увімкнувся без відмови.

### Крок 7. Літак без GPS у вітрі
ArduPlane SITL (`--model plane`, `Tools/autotest/models/plane.parm`), `SIM_WIND_SPD 8`, `SIM_WIND_DIR 270`. Вітер у SITL зростає з висотою за коренем до `SIM_WIND_T_ALT` = 60 м, тому на 50 м він 8 · √(50/60) = 7.30 м/с. Зліт у TAKEOFF до 50 м, LOITER, `SIM_GPS1_ENABLE = 0` на 60 с. Два прогони: `ARSPD_USE = 1` і `ARSPD_USE = 0`. Похибку позиції EKF3 до істини рахує скрипт:

```python
"""EKF position error against SITL truth: python3 poserr.py <run dir> <t0 s> <t1 s> <step s>.
POS = AHRS position (EKF3 when active), SIM = simulator truth, XKF2.VWE = EKF wind estimate (moving-to-East)."""
import glob, math, sys
from pymavlink import mavutil

run, ta, tb, step = sys.argv[1], *map(float, sys.argv[2:5])
log = mavutil.mavlink_connection(sorted(glob.glob(run + '/logs/0*.BIN'))[-1])
sim = wind = xkf4 = None
last = -99
while (r := log.recv_match(type=['SIM', 'POS', 'XKF2', 'XKF4', 'MSG'])) is not None:
    t, typ = r.TimeUS / 1e6, r.get_type()
    if typ == 'SIM':
        sim = r
    elif typ == 'XKF2' and r.C == 0:
        wind = (r.VWN, r.VWE)
    elif typ == 'XKF4' and r.C == 0:
        xkf4 = r
    elif typ == 'MSG' and ta <= t <= tb:
        print(f'{t:7.1f} MSG {r.Message}')
    elif typ == 'POS' and sim and wind and xkf4 and ta <= t <= tb and t - last >= step:
        last = t
        dn = (r.Lat - sim.Lat) * 111320                                   # degrees -> metres
        de = (r.Lng - sim.Lng) * 111320 * math.cos(math.radians(sim.Lat))
        print(f'{t:7.1f} POS err vs truth {math.hypot(dn, de):.1f} m wind_est N={wind[0]:.1f} E={wind[1]:.1f}'
              f' SS=0x{xkf4.SS:x}')
```

**Як запустити.** Збережи цей блок як `poserr.py`. Перший аргумент — тека, з якої ти запускав SITL літака (скрипт читає найновіший `.BIN` у її `logs/`), далі початок і кінець вікна в секундах від завантаження і крок друку, наприклад `python3 poserr.py ~/plane-run 100 180 5` навколо провалу GPS 110–170 с. Готового скрипта для самого польоту літака в уроці немає: з порожньої теки запусти `~/ardupilot/build/sitl/bin/arduplane -S -w --model plane --defaults ~/ardupilot/Tools/autotest/models/plane.parm`, вистав `SIM_WIND_SPD`, `SIM_WIND_DIR` і `ARSPD_USE`, як написано вище, і пролети TAKEOFF і LOITER з MAVProxy або рядками pymavlink, як у `ap-sitl`.

Вивід (GPS вимкнено в 110.0 с, увімкнено в 170.0 с) — вибірка з двох прогонів поруч, частину рядків і поля `N=` та `SS` опущено:

```
ARSPD_USE = 1                                         ARSPD_USE = 0
  110.0 POS err vs truth 1.0 m wind_est E=7.1           110.0 POS err vs truth 1.0 m wind_est E=6.0
  125.1 POS err vs truth 2.2 m SS=0x5812f               117.3 MSG AHRS: DCM active
  140.1 POS err vs truth 6.9 m                          117.3 MSG AHRS: EKF3 active
  155.2 POS err vs truth 7.8 m                          125.1 POS err vs truth 17.7 m SS=0x5812f
  165.3 POS err vs truth 11.8 m                         140.1 POS err vs truth 39.7 m
  170.3 POS err vs truth 11.5 m                         155.2 POS err vs truth 75.0 m
                                                        170.3 POS err vs truth 96.3 m
```

`SS = 0x5812f` — біти 0–3, 5, 8, 15, 16 і 18: позиція відносна, прапорець числення (біт 18) піднято, абсолютної позиції немає. З датчиком вітер оцінено в 7.1 м/с при істинних 7.3; оцінка похибки Δw · t = 0.2 · 60 = 12 м збіглася з виміряними 11.5–11.8 м. Без датчика східна складова вітру 6.0 м/с (як у виводі; N пропущено), а похибка 96.3 м — більша, ніж пояснила б сама похибка вітру (1.3 · 60 = 78 м): невідома ще й сама повітряна швидкість.

{{diagram:chart-ahrs-deadreckon|З датчиком повітряної швидкості похибка числення за хвилину без GPS вкладається в оцінку Δw·t ≈ 12 м, без датчика вона у вісім разів більша — це й вирішує, чи потрібен датчик.}}

### Перехід на реальне залізо
1. **Без пропів, на столі.** Підключи GCS, дочекайся `EKF3 IMU0 is using GPS` (надворі). Перевір `AHRS_EKF_TYPE = 3`, `EK3_IMU_MASK` за кількістю IMU (`INS_*` у списку датчиків), набір 1. Порівняй `ATT.Yaw` і `AHR2.Yaw` у короткому логу з `LOG_DISARMED = 1`: розбіжність понад 20° — компас або його орієнтація. Поверни апарат по колу: `XKF4.SM` має лишатися < 0.3.
2. **Тумблер набору джерел.** Якщо є потік або VIO: `RCx_OPTION = 90`, на землі клацни в середнє положення — `Using EKF Source Set 2`, потім `fusing optical flow` або `is using external nav data`. Без цього рядка в повітря з набором 2 не виходити.
3. **Перший політ із пропами.** Висота 5–10 м, AltHold на тумблері, нікого ближче 15 м (для 7″ і більших та для X8 — 30 м). Перемикання на набір 2 — лише над рівною текстурною поверхнею в межах дальності далекоміра; тримай палець на AltHold. Коптер без компаса: зліт в AltHold, прямий політ 5–10 с на 3–5 м/с до `yaw aligned using GPS`, лише потім Loiter.
4. **Літак.** До польоту без GPS перевір `ARSPD_USE = 1` і що `XKF4.SS` біт 17 (rejecting airspeed) не піднімається на прямій; оцінка вітру `XKF2.VWN/VWE` за перші 2–3 віражі має зійтися з прогнозом погоди за напрямком. Вимкнення GPS у повітрі на реальному апараті не роби — використай лог реальної втрати, якщо вона була.

Критерії приймання заліза:
- `EKF3 IMU0 is using GPS` перед кожним армом у режимах із позицією
- `XKF4.SV/SP/SM` < 0.5 у спокійному зависанні
- жодного `lane switch` за 10 польотів
- у коптера без компаса курс вирівнюється менше ніж за 10 с прямого польоту
- у літака `XKF2` вітер відрізняється від прогнозу не більше ніж на 3 м/с

Самоперевірка: лабораторну виконано, коли для SITL-шляху:
1. у кроці 2 отримано рядок `AHRS: not using configured AHRS type` і арм не пройшов
2. у кроці 3 перехід у LAND з `EKF Failsafe: changed to Land Mode` настав через 8.1 ± 0.5 с за логом (`PARM` → `ERR` 17/1; 8.3 с за виводом скрипта) після `SIM_GPS1_ENABLE = 0`, при варіаціях не вище 0.02 і прапорцях 0x033f → 0x0025
3. у кроці 4 після `Using EKF Source Set 2` і вимкнення GPS апарат 35 с лишається в LOITER з прапорцями 0x016f
4. у кроці 5 перемикання ядра настало через 0.75 ± 0.3 с після `PARM SIM_ACC1_BIAS_Z` у логу, а 0.44 перераховано у 2.2σ
5. у кроці 6 `yaw aligned using GPS` прийшло через 4–6 с прямого польоту
6. у кроці 7 похибка через 60 с дорівнює 11.5 ± 2 м з датчиком і 96 ± 10 м без нього, і оцінка Δw · t = 12 м збіглася з першим числом у межах 3 м
Для заліза — критерії приймання вище.

**Еталон для самоперевірки.**

| Результат | Правильно | Типова помилка і причина |
|---|---|---|
| Крок 3, час до LAND | 8.1 с за логом, варіації 0.01 | «failsafe не прийшов» — стоїть `FS_EKF_ACTION = 0` або режим не потребує позиції; «прийшов за 1 с» — вимкнено не GPS, а EKF (`EK3_ENABLE`) |
| Крок 4, прапорці | 0x016f, LOITER | 0x0025 і LAND — тумблер не в середньому положенні або у `flow.parm` пропущено `RC7_OPTION 90`; немає `fusing optical flow` — не ввімкнено `SIM_FLOW_ENABLE` |
| Крок 5, сигми | 0.44 · 500/100 = 2.2σ | 0.44σ — забуто нормування на поріг; 0.44² — плутають корінь test ratio із самим відношенням |
| Крок 7, похибка 60 с | 11.5 і 96.3 м | однакові числа у двох прогонах — `ARSPD_USE` змінено без перезапуску; похибка близько нуля — не задано `SIM_WIND_SPD` |

## diagnostics
- **Симптом:** `PreArm: AHRS: not using configured AHRS type` на коптері
  - Можлива причина: `AHRS_EKF_TYPE = 0` або 2 на збірці без EKF2; у літака — EKF3 нездоровий і активний DCM при використовуваному компасі.
  - Що зробити: `AHRS_EKF_TYPE = 3`, `EK3_ENABLE = 1`, перезавантаження; у літака — знайти, чому EKF3 нездоровий (`XKF4`).
- **Симптом:** `EKF variance` і Land, хоча в GCS усі стовпчики варіацій зелені
  - Можлива причина: в EKF немає горизонтальної позиції — GPS зник або активний набір джерел без позиції.
  - Що видно в логу: `XKF4.SS` без бітів 3 і 4, `GPS.Status` упав, варіації близько 0.
  - Що зробити: знайти, чому зникло джерело (живлення GPS, роз'єм, набір `EK3_SRCn`), а не поріг; запасний набір із потоком або VIO (крок 4).
- **Симптом:** `EKF3 lane switch` у польоті без видимої причини
  - Можлива причина: один IMU шумніший — вібрації, кліпінг, нагрівання.
  - Що видно в логу: `XKF4.SV/SH` одного ядра зростають, в іншого ні; `VIBE.Clip` у цього IMU.
  - Що зробити: механіка і демпфування (`ap-logs`); рідкі перемикання нормальні, часті — ні.
- **Симптом:** у літака в GCS `AHRS: DCM active`
  - Можлива причина: EKF3 не зливає GPS або втратив позицію при живому 3D-фіксі, або перейшов у режим постійної позиції.
  - Наслідки: режими з позицією йдуть за «сирим» GPS, без порогів проти глітчів.
  - Що зробити: `XKF4.SP`, `GPA.HAcc`, глітчі; забороняти відкат (`AHRS_OPTIONS` біт 0) лише свідомо.
- **Симптом:** коптер без компаса не армиться в Loiter, а в AltHold після зльоту «рискає» і не входить у Loiter
  - Можлива причина: курс GSF не вирівняно — апарат зависає або летить повільніше за 1–2 м/с.
  - Що зробити: прямий політ 5–10 с на 3–5 м/с до `EKF3 IMU0 yaw aligned using GPS`; дивитися `XKY0.YCS` < 5°.
- **Симптом:** `EKF3 IMU0 emergency yaw reset` у польоті
  - Можлива причина: курс компаса поплив (завада від струму), GSF врятував курс і позначив компас як такий, що відмовив.
  - Що зробити: `ap-sensors` (CompassMot, винесення компаса); пам'ятати, що скидань не більше ніж `EK3_GSF_RST_MAX` = 2 за політ.
- **Симптом:** літак без GPS повертається «не туди» на десятки метрів
  - Можлива причина: немає датчика повітряної швидкості або EKF відкидає його (біт 17 у `XKF4.SS`).
  - Що зробити: поставити й відкалібрувати датчик (`ap-sensors`); числення з ним — близько 12 м за хвилину у вітрі 7 м/с проти 96 м без нього.

## references
- ArduPilot source 4.7.2 — AP_AHRS (front end, fallback, pre-arm) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/libraries/AP_AHRS/AP_AHRS.cpp | primary | A
- ArduPilot source 4.7.2 — AP_NavEKF3 (parameters, lanes, GSF, air data) | https://github.com/ArduPilot/ardupilot/tree/Copter-4.7.2/libraries/AP_NavEKF3 | primary | A
- ArduPilot source 4.7.2 — EKF source sets (AP_NavEKF_Source.cpp) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/libraries/AP_NavEKF/AP_NavEKF_Source.cpp | primary | A
- ArduPilot source 4.7.2 — Copter EKF failsafe (ekf_check.cpp) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/ArduCopter/ekf_check.cpp | primary | A
- ArduPilot docs — Extended Kalman Filter navigation overview | https://ardupilot.org/copter/docs/common-apm-navigation-extended-kalman-filter-overview.html | primary | A
- ArduPilot docs — EKF Source Selection and Switching | https://ardupilot.org/copter/docs/common-ekf-sources.html | primary | A
- ArduPilot docs — Compass-less Operation (EK3_SRC1_YAW = 8, GSF) | https://ardupilot.org/copter/docs/common-compassless.html | primary | A

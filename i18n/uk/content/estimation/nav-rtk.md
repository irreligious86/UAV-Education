---
id: nav-rtk
title: "RTK/PPK: база і ровер, NTRIP, moving baseline, GPS yaw"
level: L3
readingTime: 45 хв
firmware: ArduPilot 4.7 (звірено з 4.7.3; лабораторну знято на 4.6.3) · PX4 1.18 (параметри звірено з v1.18.0)
status: published
added: 2026-11-10
image:
  src: nav-rtk.webp
  kind: render
  alt: "Базова станція RTK: геодезичний штатив, на ньому грибоподібна антена GNSS, збоку приймач із радіоантеною"
  caption: "База стоїть на відомій точці й надсилає поправки — дрон отримує сантиметри замість метрів"
  license: CC BY-NC-SA 4.0
  license_url: https://creativecommons.org/licenses/by-nc-sa/4.0
  source_url: https://github.com/irreligious86/UAV-Education/blob/main/tools/img/genai/nav-rtk.json
tags:
  - RTK
  - RTCM
  - NTRIP
  - moving baseline
  - GPS yaw
  - F9P
related:
  - est-gnss
  - ap-ekf
  - est-kalman
  - nav-resilience
  - per-landing
next:
  - per-landing
source: i18n/en/content/estimation/nav-rtk.md
source_hash: 5da70d82d1c5
---

## summary
У модулі «GNSS» RTK був одним абзацом. Тут — увесь ланцюжок: як база дізнається свою точку (survey-in або відомі координати), які повідомлення RTCM3 вона шле, як вони доїжджають до ровера (NTRIP-кастер → Mission Planner/QGC → `GPS_RTCM_DATA` → UART приймача), що означають float/fixed і вік поправок, і як два F9P на рамі дають курс без компаса (moving baseline, «GPS for yaw»). Розібрано параметри ArduPilot 4.7 (`GPS1_TYPE = 17/18`, `GPS1_POS_*`, `GPS1_MB_*`, `GPS_DRV_OPTIONS`, `EK3_SRC1_YAW = 2`) і PX4-еквіваленти (`GPS_UBX_MODE`, `GPS_YAW_OFFSET`, `EKF2_GPS_CTRL`). Лабораторна: moving baseline у SITL із реальним виводом `GPS2_RAW.yaw`, лог із `GPS.Status = 6`, скрипт «тип fix → точність» на згенерованому лозі ровера, потім стенд із двох F9P.

## theory
### RTK і PPK — одна математика, різний час
Обидві прибирають спільні для бази й ровера похибки (іоносфера, тропосфера, орбіти, годинники) через різниці фази несної та фіксують цілочисельні неоднозначності (integer ambiguities). Різниця — коли.

| | RTK (real-time kinematic) | PPK (post-processed kinematic) |
|---|---|---|
| Коли | у польоті, кожну епоху | після польоту, за двома сирими логами |
| Потрібен зв'язок база→ровер | так, безперервно (радіо, 4G, NTRIP) | ні |
| Що дає автопілоту | позицію 1–3 см в EKF, точну посадку, GPS yaw | нічого в польоті; координати знімків для фотограмметрії |
| Що логувати | звичайний лог; статус fix | RXM-RAWX з обох приймачів: ArduPilot `GPS_RAW_DATA = 1` (повідомлення `GRAW/GRXH/GRXS`), PX4 `GPS_DUMP_COMM = 2` |

Цифри для ZED-F9P (data sheet ZED-F9P-04B): стандартний PVT 1.5 м CEP (1.0 м із SBAS), RTK 0.01 м + 1 ppm (1 ppm = 1 мм на кілометр базової лінії; для 20 км — 3 см), збіжність < 10 с за кількох сузір'їв, швидкість 0.05 м/с. Через «1 ppm» NTRIP-станцію беруть не далі ніж за ~50–100 км: на 100 км це 11 см і гірша збіжність. Для своєї бази та швидкого fix тримають базову лінію коротшою — 10–20 км (est-gnss).

### База: survey-in або відома точка
Похибка координат бази **цілком** переноситься на ровер — RTK дає сантиметри *відносно бази*. Два способи задати точку (u-blox `CFG-TMODE-MODE`):
- **Survey-in** (`SURVEY_IN`): приймач усереднює свою позицію, доки не виконано обидві умови — мінімальна тривалість `CFG-TMODE-SVIN_MIN_DUR` і межа 3D-точності `CFG-TMODE-SVIN_ACC_LIMIT`. У Mission Planner це поля «SurveyIn Acc (m)» і «Time (s)»; зазвичай 2 м і 60 с. Абсолютна точність такої бази — метри, відносна точність ровера — сантиметри: для посадки на той самий майданчик вистачає, для карти в державній системі координат — ні. Під час survey-in базі не можна подавати чужі поправки.
- **Відомі координати** (`FIXED`, `CFG-TMODE-POS_TYPE` + `_HP`-ключі з міліметровою точністю): точка від геодезиста, від багатогодинного survey-in або від PPK за мережею постійних станцій. Mission Planner зберігає її («Save»/«Use») — годиться, лише якщо база стоїть на тому самому місці.

### RTCM3: що саме летить від бази
Набір, який u-blox рекомендує для бази F9P і який вмикає Mission Planner (`ubx_m8p.cs`: 1005 і 1230 кожні 5 с, MSM раз на секунду):

| Повідомлення | Вміст | Навіщо |
|---|---|---|
| 1005 | координати антени бази (ECEF); 1006 — те саме плюс висота антени | без нього ровер не знає, відносно чого рахувати |
| 1074 / 1084 / 1094 / 1124 | MSM4: спостереження GPS / GLONASS / Galileo / BeiDou (псевдодальність, фаза, C/N0) | самі поправки; MSM4 компактніше |
| 1077 / 1087 / 1097 / 1127 | MSM7: ті самі сузір'я з повною точністю і доплером | альтернатива MSM4, набір QGC/PX4; не змішувати з MSM4 в одному потоці |
| 1230 | зміщення кодової фази GLONASS | без 1230 (або 1033) GLONASS лишається float навіть за RTK fixed |
| 4072.0 | пропрієтарне u-blox: PVT бази для moving baseline | обов'язково в кожній епосі для режиму MB; для статичної бази не потрібне |

Потік на 1 Гц за чотирьох сузір'їв — одиниці кБ/с; F9P піднімає MB до 5 Гц, але тоді UART2 потрібен 460800 бод, а затримка доставки має бути меншою за період навігації мінус 50 мс (≈150 мс для 5 Гц). Ровер перестає використовувати поправки, старші за `CFG-NAVSPG-CONSTR_DGNSSTO` (типово 60 с), і падає в 3D/DGNSS.

### Доставка: NTRIP, Mission Planner, MAVLink
**NTRIP** — HTTP-подібний протокол: кастер (caster) на порту 2101 віддає sourcetable з точками монтування (mount points), клієнт логіниться й отримує потік RTCM. Публічний приклад — RTK2go (безплатний, логін — валідний e-mail, пароль `none`); комерційні мережі дають віртуальну станцію поруч із тобою. Рядок у Mission Planner: `http://user:pass@host:2101/MOUNT`.

Далі поправки їдуть в апарат телеметрією: **Mission Planner → Setup → Optional Hardware → RTK/GPS Inject** ріже потік на пакети `GPS_RTCM_DATA` (id 233; `flags`: біт 0 — фрагментовано, біти 1–2 — номер фрагмента, біти 3–7 — sequence id; `data[180]`). Старий `GPS_INJECT_DATA` (id 123, 110 байтів) у MAVLink позначено superseded з 2022-05, ArduPilot його ще приймає. На борту `AP_GPS::handle_gps_rtcm_fragment()` збирає фрагменти й пише байти в UART приймача, вибраного `GPS_INJECT_TO` (0 — перший, 1 — другий, 127 — усі). `GPA.RTCMFU/RTCMFD` у лозі — фрагменти використані/викинуті. За двох джерел RTCM драйвер починає повний розбір повідомлень; біт 6 `GPS_DRV_OPTIONS` вмикає його примусово, біт 7 — забороняє. Альтернатива без GCS: радіомодем бази прямо в UART2 ровера.

### Стани fix і вік поправок
`GPS_RAW_INT.fix_type` і `GPS.Status` у лозі — одна шкала `AP_GPS::GPS_Status`: 0 немає GPS, 1 немає fix, 2 — 2D, 3 — 3D, 4 — DGPS, **5 — RTK float**, **6 — RTK fixed**. Float — неоднозначності ще дійснозначні, точність порядку 10–50 см і «пливе» (практичний орієнтир, у data sheet u-blox такої цифри немає); fixed — цілочисельні, 1–3 см. В u-blox статус береться з `carrSoln` в UBX-NAV-PVT. Важливо: драйвер u-blox в ArduPilot не заповнює `rtk_age_ms` (перевірено за вихідним кодом 4.6.3 і 4.7.3), тому `GPS2_RAW.dgps_age` для F9P завжди 0 (у `GPS_RAW_INT` такого поля немає зовсім) — вік поправок дивись у Mission Planner (вікно RTK) або за `RTCMFU`; `dgps_age` чесно заповнюють лише драйвери ERB, NOVA і SBF. EKF3 не розрізняє float і fixed: шум вимірювання позиції він бере як `max(GPA.HAcc, EK3_POSNE_M_NSE)²`, а `EK3_POSNE_M_NSE` у Copter типово 0.5 м (`AP_NavEKF3_PosVelFusion.cpp`, `R_OBS[3]`). Сантиметри RTK потрапляють у фільтр, лише якщо знизити цей параметр (0.1–0.2 м для посадки); те саме для швидкості — `EK3_VELNE_M_NSE` 0.3 м/с у Copter (0.5 у Plane і Rover).

### Moving baseline: курс за двома антенами
Якщо «база» стоїть на самій рамі, RTK розв'язує вектор між антенами з точністю близько сантиметра; його напрямок — курс. Похибка: σ_yaw ≈ atan(σ_rel / L); за σ_rel = 1 см і L = 1 м — 0.57°. Data sheet ZED-F9P-04B (табл. «moving base») дає heading accuracy 0.4° без зазначення довжини лінії в таблиці — залежність від довжини показано окремим графіком; за L = 30 см за тією самою формулою виходить близько 2° (оцінка, не специфікація). Вікі ArduPilot рекомендує ≥ 30 см між антенами (код відкидає лише < 5 см), u-blox для дрона називає 20–30 см. Курс є **стоячи на землі** — перевага перед GSF (`EK3_SRC1_YAW = 8`), якому потрібен рух, і перед компасом біля силових проводів.

{{diagram:rtk-mb-yaw-chain|База шле роверу 4072.0 + MSM4 по UART2, ровер віддає RELPOSNED, драйвер перевіряє довжину базової лінії проти GPSx_POS і лише за RTK fixed віддає курс в EKF3; будь-який збій перетворює GPS2_RAW.yaw на 65535.}}

ArduPilot 4.7 (імена з індексом приймача — з 4.6; до 4.6 вони були без індексу: `GPS_TYPE`, `GPS_TYPE2`, `GPS_POS1_X`, `GPS_MB1_TYPE` — апгрейд перейменовує автоматично; між 4.6 і 4.7 імена `GPS*` не змінювалися):
- `GPS1_TYPE = 17` (uBlox-MovingBaseline-Base), `GPS2_TYPE = 18` (Rover); DroneCAN — 22/23; Unicore UM982 — 25; Septentrio dual antenna — 26.
- `GPS1_POS_X/Y/Z`, `GPS2_POS_X/Y/Z` — фазові центри антен відносно центра апарата (X уперед, Y управо, Z униз); з них драйвер рахує очікувану лінію. Або `GPS1_MB_TYPE = 1` і `GPS1_MB_OFS_X/Y/Z` — вектор бази відносно ровера напряму. `GPS_YAW_OFFSET` в ArduPilot немає — орієнтацію лінії задають ці офсети.
- Перевірки: драйвер u-blox пропускає RELPOSNED лише за RTK-fixed відносного розв'язку (прапорці `carrSolnFixed`, `gnssFixOK`, `relPosValid`, `relPosHeadingValid`, `isMoving` виставлено, `carrSolnFloat`, `refPosMiss`, `refObsMiss` скинуто; `AP_GPS_UBLOX.cpp`), далі `calculate_moving_base_yaw()` вимагає лінію ≥ 5 см, розбіжність виміряної та заданої довжини ≤ 20 % від меншої з них, вертикальну складову в межах очікуваної за нахилом рами ± 20 % цієї довжини. Інакше курс не віддається.
- `GPS_AUTO_SWITCH = 1` (UseBest); **не 2 (Blend)**. `GPS_DRV_OPTIONS` біт 0 — RTCM між модулями по кросоверу UART2↔UART2 (інакше ArduPilot ганяє поправки бази через свій UART); біт 3 — те саме по окремому CAN.
- `EK3_SRC1_YAW = 2` (GPS) або `3` (GPS з відкатом на компас). EKF3 обмежує заявлену точність знизу 5° (`min_yaw_accuracy_deg`), поріг (gate) — `EK3_YAW_I_GATE`. У лозі: `GPS.Yaw`, `GPA.YAcc`, `XKF3.IYAW` (градуси), `XKF4.SM`.
- `GPS2_RAW.yaw`: 0 — курс не налаштовано, 65535 — налаштовано, але зараз недоступний, 1…36000 — соті частки градуса (36000 = північ). F9H як ровер повідомляє фіктивну довжину 1 м — перевірка за довжиною лінії з ним не працює.

### PX4 — коротко
`GPS_UBX_MODE = 2` на базі, `1` на ровері (UART1 обох — в автопілот, UART2 бази → UART2 ровера, 5 Гц; режими 3/4 — RTCM по UART1), `GPS_YAW_OFFSET` — кут лінії «база→ровер» від носа (0 — ровер попереду, 90 — праворуч), `EKF2_GPS_CTRL` біт 3 «Dual antenna heading» (типово 7, з курсом 15). Поправки йдуть із QGroundControl через `GPS_RTCM_DATA`; QGC налаштовує базу на 1005 (0.2 Гц), 1077, 1087, 1097, 1127, 1230 (1 Гц).

### Місце в системі

- **Отримує:** спостереження двочастотного приймача (`est-gnss`); потік RTCM від бази або NTRIP: наземна станція ріже його на пакети `GPS_RTCM_DATA` і шле телеметрійним MAVLink-каналом (сам канал — `comp-mavlink`); положення антен на рамі.
- **Віддає:** позицію із сантиметровою точністю — EKF, якщо знижено `EK3_POSNE_M_NSE` (`ap-ekf`); курс за двома антенами замість компаса (`est-attitude`); сирі логи для PPK — фотограмметрії (`per-mapping`).
- **Якщо помилитися тут:** неправильні `GPS1_POS_*` → виміряна довжина лінії не збігається із заданою, курс не віддається (`GPS2_RAW.yaw` = 65535), EKF лишається без yaw або відкочується на компас із його завадами (`ap-ekf`, `el-emi`). Зв'язок із базою рветься → поправки застарівають, статус падає з fixed у 3D, точність повертається до метрів. Похибка координат бази → на стільки ж зсунуто все знімання (`per-mapping`).

## practice
> **Паспорт лабораторної**
> - **Мета:** налаштувати в SITL курс за двома GPS (moving baseline), побачити відмову за зламаної базової лінії, розібрати зв'язок типу fix і точності за логом ровера, а на залізі — перевірити RTK, свою базу й курс за GPS
> - **Обладнання та ПЗ:** ArduCopter 4.6.3 SITL (`copter-gps-for-yaw.parm`), pymavlink, `rtk_mb_lab.py`, `rtk_mb_lab2.py`, `rtk_fixlog.py`; для заліза — два ZED-F9P, дві антени з ground plane на рейці, автопілот, Mission Planner, 4G для NTRIP
> - **Вихідні дані:** `Tools/autotest/default_params/copter-gps-for-yaw.parm`; `rtk_fixlog.csv` (або свій CSV з u-center чи з логу `GPS`+`GPA`); скрипти й README — в `examples/sitl-nav-labs/`
> - **Кроки:** 1–4 — SITL: параметри, fix 6 і курс, зламана базова лінія, точність і лог; 5 — записані дані: тип fix проти точності за CSV; потім стіл і візок без пропелерів: одиночний RTK, своя база, moving baseline, лог-критерії
> - **Очікуваний результат:** `GPS2_RAW.fix_type`, `yaw` і `h_acc` за часом; перехід у 65535; лог із `GPS.Status` і `XKF3.IYAW`; таблиця «тип fix → hAcc mean/p95», частка fixed, час до fixed, найгірший вік поправок; на залізі — часи деградації в разі обриву NTRIP і курс проти розмітки
> - **Критерії зарахування:** у SITL `GPS2_RAW.fix_type = 6` і `yaw` ±1° від курсу дому, показано перехід у 65535; на залізі fix 6 з `h_acc` ≤ 30 мм, курс у межах 2° від розмітки й 3° від компаса, своя база тримає fixed 10 хв, лог-критерії п. 4 виконано; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** fix застряг на 5 — база далеко, немає 1230 або антена без ground plane; `GPS2_RAW.yaw = 65535` — довжина лінії за `GPSx_POS` відрізняється від виміряної > 20 %; курс відрізняється від компаса на 90° або 180° — переплутано знаки `GPS1_POS_Y`/`GPS2_POS_Y`
> - **Безпека:** пропелери знято на всіх кроках — курс і RTK перевіряються на столі й візку, політ не потрібен

Головний шлях — SITL ArduCopter 4.6.3 (`arducopter -S --model + --defaults copter.parm,copter-gps-for-yaw.parm`). Симулятор u-blox завжди віддає `carrSoln = fixed` (`SIM_GPS_UBLOX.cpp`, `pvt.flags = 0b10000011`), тому `fix_type = 6` з'являється без бази — конвенція SITL, не досягнення. Зате moving baseline чесний: за `SIM_GPS2_HDG = 1` другий приймач рахує RELPOSNED із `SIM_GPS_POS_Y`/`SIM_GPS2_POS_Y` та істинного курсу моделі. SIM-параметри першого приймача в 4.6.3 без індексу (`SIM_GPS_ACC`), другого — з індексом (`SIM_GPS2_ACC`). У 4.7.3 (як і в 4.7.2) індекс є в обох (`SIM_GPS1_POS_Y`, `SIM_GPS1_ACC`, `SIM_GPS1_HDG`), `SIM_GPS2_DISABLE 0` став `SIM_GPS2_ENABLE 1`, а в еталонний файл додано `SIM_GPS1_HDG 4` — перший приймач оголошено базою moving baseline.

### Крок 1. Параметри стенда
`Tools/autotest/default_params/copter-gps-for-yaw.parm` — еталон: `EK3_SRC1_YAW 2`, `GPS_AUTO_CONFIG 0`, `GPS1_TYPE 17`, `GPS2_TYPE 18`, `GPS1_POS_Y -0.2`, `GPS2_POS_Y 0.2`, ті самі `SIM_GPS_POS_Y`/`SIM_GPS2_POS_Y`, `SIM_GPS2_DISABLE 0`, `SIM_GPS2_HDG 1` (файл із 4.6.3; у 4.7.3 в ньому `SIM_GPS1_POS_Y`, `SIM_GPS2_POS_Y`, `SIM_GPS2_ENABLE 1`, `SIM_GPS2_HDG 1`, `SIM_GPS1_HDG 4`). Лінія 0.4 м упоперек рами: база ліворуч, ровер праворуч. Читаємо параметри через pymavlink (скрипти `examples/sitl-nav-labs/rtk_mb_lab.py` і `rtk_mb_lab2.py`, запуск — у README теки; фрагмент виводу):

Вивід знято на Copter-4.6.3; у 4.7.3 `SIM_GPS_HDG` і `SIM_GPS_ACC` називаються `SIM_GPS1_HDG` і `SIM_GPS1_ACC`.

```
== params (copter-gps-for-yaw.parm)
  GPS1_TYPE = 17.0
  GPS2_TYPE = 18.0
  GPS1_POS_Y = -0.20000000298023224
  GPS2_POS_Y = 0.20000000298023224
  GPS1_MB_TYPE = 0.0
  GPS_AUTO_SWITCH = 1.0
  GPS_DRV_OPTIONS = 0.0
  EK3_SRC1_YAW = 2.0
  SIM_GPS_HDG = 0.0
  SIM_GPS2_HDG = 1.0
  SIM_GPS_ACC = 0.30000001192092896
```

### Крок 2. Дочекатися fix 6 і курсу
Цикл по `GPS2_RAW`, доки `fix_type < 6` — так само робить автотест `GPSForYaw` (`wait_gps_fix_type_gte(6, message_type="GPS2_RAW")`, далі yaw 270 ± 5° за дому з курсом 270). Наш дім задано з курсом 353°:

```
  t+ 8.4s fix_type=1 sats=3 yaw=35306 (cdeg) h_acc=0 mm dgps_age=0 ms
  t+ 8.6s fix_type=6 sats=10 yaw=35300 (cdeg) h_acc=300 mm dgps_age=0 ms
== GPS_RAW_INT (base, instance 1) vs GPS2_RAW (rover, instance 2)
  GPS_RAW_INT: fix_type=6 sats=10 eph=121 h_acc=300 mm v_acc=300 mm vel_acc=0 mm/s yaw=0
  GPS2_RAW:    fix_type=6 sats=10 eph=121 h_acc=300 mm yaw=35300 cdeg dgps_numch=0 dgps_age=0
== GPS yaw vs EKF yaw, 10 samples
  GPS2_RAW.yaw= 353.00 deg   ATTITUDE.yaw= 344.48 deg
  GPS2_RAW.yaw= 353.00 deg   ATTITUDE.yaw=   0.00 deg
  GPS2_RAW.yaw= 353.00 deg   ATTITUDE.yaw=   0.01 deg
  GPS2_RAW.yaw= 353.00 deg   ATTITUDE.yaw= 353.00 deg
  GPS2_RAW.yaw= 353.00 deg   ATTITUDE.yaw= 353.01 deg
```

Записати: у бази `yaw = 0` (курс не налаштовано), у ровера 35300; EKF на землі тримає 0°, потім вирівнюється на 353° без жодного метра руху. `h_acc = 300 мм` — це `SIM_GPS_ACC = 0.3` (у 4.7 — `SIM_GPS1_ACC`), не RTK; `dgps_age = 0` — драйвер u-blox поле не заповнює.

### Крок 3. Зламати базову лінію
`GPS2_POS_Y 0.2 → 0.5`: задана лінія стає 0.7 м, приймач, як і раніше, міряє 0.4 м, різниця 0.3 м > 20 % від меншої довжини (0.08 м):

```
== B. GPS2_POS_Y -> 0.5
  [bad-ofs] GPS2_RAW.yaw=35300 cdeg fix=6 h_acc=300 mm   EKF yaw=353.09 deg
  [bad-ofs] GPS2_RAW.yaw=65535 cdeg fix=6 h_acc=300 mm   EKF yaw=353.10 deg
  [bad-ofs] GPS2_RAW.yaw=65535 cdeg fix=6 h_acc=300 mm   EKF yaw=353.21 deg
== C. restored 0.2
  [restored] GPS2_RAW.yaw=35300 cdeg fix=6 h_acc=300 mm   EKF yaw=353.20 deg
== D. SIM_GPS2_HDG -> 0: rover stops sending UBX-NAV-RELPOSNED
  [no-relposned] GPS2_RAW.yaw=65535 cdeg fix=6 h_acc=300 mm   EKF yaw=353.17 deg
  [no-relposned] GPS2_RAW.yaw=65535 cdeg fix=6 h_acc=300 mm   EKF yaw=353.31 deg
```

Для паспорта: за 65535 апарат **не падає** — EKF3 веде курс за гіроскопом (дрейф 0.1–0.2° за 10 с у SITL, на реальному IMU — градуси за хвилину), і за `EK3_SRC1_YAW = 2` відкату на компас немає. Повтори з `= 3` і подивись `XKF4.SM`.

### Крок 4. Точність у SITL і лог
`SIM_GPS2_ACC 0.3 → 0.02`: через секунду `h_acc = 20 mm` — так виглядає RTK-fixed приймач у `GPS2_RAW` (в EKF3 це число впреться в `EK3_POSNE_M_NSE = 0.5`, доки його не знизити). Увімкни `LOG_DISARMED = 1` на 20 с і прочитай `.BIN` через `DFReader`:

```
GPS {'I': 0, 'Status': 6, 'NSats': 10, 'HDop': 1.21, 'Yaw': 353.0, 'U': 1}
GPA {'I': 0, 'HAcc': 0.3, 'VAcc': 0.3, 'SAcc': 0.0, 'YAcc': 0.0, 'Delta': 200, 'RTCMFU': 0, 'RTCMFD': 0}
GPS {'I': 1, 'Status': 6, 'NSats': 10, 'HDop': 1.21, 'Yaw': 353.0, 'U': 0}
XKF3 {'C': 0, 'IVN': 0.01, 'IPN': 0.0, 'IMX': 0, 'IYAW': -0.29, 'IVT': 0.0}
XKF4 {'C': 0, 'SV': 0.0, 'SP': 0.0, 'SM': 0.01, 'SS': 107327, 'PI': 0}
```

`GPS.Status = 6` в обох екземплярів, `GPA.Delta = 200` мс (5 Гц), `XKF3.IYAW = −0.29°` — інновація курсу, `GPA.YAcc = 0` — SITL не моделює `accHeading`; на залізі тут буде `accHeading` із RELPOSNED — порядку десятих часток градуса–одиниць градусів залежно від довжини лінії та неба (орієнтир, не специфікація).

### Крок 5. Тип fix проти точності на лозі ровера
Реального F9P-логу в курсу немає, тому скрипт `examples/sitl-nav-labs/rtk_fixlog.py` (60 рядків; той самий набір лежить поруч як `rtk_fixlog.csv`) генерує 300-секундний CSV (`t, fix_type, hacc_m, nsats, corr_age_s`): 3D → поправки з 20-ї секунди → DGPS → float → fixed на 60-й; зі 150-ї обрив NTRIP на 25 с, вік поправок зростає до 26 с, fix відкочується fixed → float → 3D; повторна збіжність 15 с. hAcc за станами — з data sheet (1.5 м / 0.014 м) і типового float 0.25 м. Той самий скрипт приймає справжній CSV з u-center або з логу `GPS`+`GPA`:

```python
# аналітична частина rtk_fixlog.py; generate()/load() і графік опущено
rows = load(sys.argv[1]) if len(sys.argv) > 1 else generate()
print(f"{len(rows)} fixes, {rows[-1][0] - rows[0][0]:.0f} s")
print(f"{'fix':10} {'n':>4} {'share':>6} {'hAcc mean':>10} {'hAcc p95':>9}")
for k in sorted(FIX):
    h = sorted(r[2] for r in rows if r[1] == k)
    if h:
        print(f"{FIX[k]:10} {len(h):4d} {len(h)/len(rows):6.1%} {sum(h)/len(h):8.3f} m {h[int(len(h)*0.95)]:7.3f} m")
fixed = [r for r in rows if r[1] == 6]
print(f"time-to-fixed from first correction: {fixed[0][0] - next(r[0] for r in rows if r[4] > 0):.0f} s")
lost = [r for r in rows if r[4] >= 10]
print(f"samples with correction age >= 10 s: {len(lost)}, worst age {max(r[4] for r in rows):.0f} s, "
      f"fix during them: {sorted(set(FIX[r[1]] for r in lost))}")
```

```
300 fixes, 299 s
fix           n  share  hAcc mean  hAcc p95
3D           27   9.0%    1.435 m   1.945 m
DGPS         15   5.0%    0.587 m   0.836 m
RTK float    50  16.7%    0.250 m   0.358 m
RTK fixed   208  69.3%    0.014 m   0.019 m
time-to-fixed from first correction: 40 s
samples with correction age >= 10 s: 17, worst age 26 s, fix during them: ['3D', 'RTK float']
```

{{diagram:chart-rtk-fix-hacc|Точність стрибає на два порядки між станами: float 25 см не годиться для посадки з порогом 5 см, а 25-секундний обрив поправок відкидає ровер до метрів — стеж за віком поправок, а не лише за прапорцем fixed.}}

Для паспорта: частка fixed (тут 69 %), час до fixed (40 с), найгірший вік поправок (26 с) і стан під час обриву.

### Перехід на реальне залізо
Стенд: два ZED-F9P (прошивка ≥ 1.3.2), дві антени з ground plane ≥ 40 мм на рейці 50 см, автопілот із двома вільними UART, Mission Planner, 4G для NTRIP. **Пропелери знято на всіх кроках** — курс і RTK перевіряються на столі й візку, політ не потрібен.
1. **Одиночний RTK.** Один F9P як `GPS1_TYPE = 2`, в RTK/GPS Inject — NTRIP `http://email:none@rtk2go.com:2101/MOUNT` з точкою ≤ 50 км. Критерій: `fix_type` 3 → 5 → 6 за < 60 с, `h_acc` ≤ 30 мм, `GPA.RTCMFU` зростає, `RTCMFD = 0`. Висмикни 4G на 30 с і запиши, через скільки секунд fix упав до 5 і до 3 (межа 60 с за `CONSTR_DGNSSTO`).
2. **Своя база.** Другий F9P на штативі через USB в Mission Planner, survey-in 2 м / 60 с до «Position is Valid», зберегти позицію. Ровер телеметрією має вийти в 6. Критерій: fixed тримається 10 хв, розкид позиції на місці < 3 см (скрипт із модуля «GNSS» на `GPS.Lat/Lng`).
3. **Moving baseline.** Обидва модулі на рамі: `GPS1_TYPE 17`, `GPS2_TYPE 18`, `GPS1_POS_Y −0.25`, `GPS2_POS_Y +0.25` (0.5 м упоперек, рулеткою до фазових центрів), `GPS_AUTO_SWITCH 1`, `EK3_SRC1_YAW 3`, кросовер UART2↔UART2 і `GPS_DRV_OPTIONS = 1`. Критерій: `GPS2_RAW.yaw` ≠ 0 і ≠ 65535 протягом 5 хв; повертай рейку по 90° за розміткою на столі — `GPS.Yaw` відрізняється від розмітки ≤ 2°; відкалібрований компас (`ATTITUDE.yaw` за `EK3_SRC1_YAW = 1`) і GPS-курс відрізняються ≤ 3° з урахуванням схилення. Потім впиши `GPS2_POS_Y 0.55` — курс має зникнути (65535): перевірка, що офсети читаються.
4. **Лог-критерії** для всіх трьох: `GPS.Status` ≥ 5 не менше ніж 95 % часу, `GPA.Delta` ≈ 200 мс без пропусків > 400 мс, `GPA.SAcc` < 0.1 м/с, `GPA.YAcc` < 2°, `XKF3.IYAW` < 5° за модулем, `XKF4.SM` < 0.5, відсутність `EKF3 ... yaw re-aligned` у повідомленнях після перших 30 с.

Самоперевірка: лабораторну виконано, коли (SITL) у виводі скрипта є `GPS2_RAW.fix_type = 6` і `yaw` у межах ±1° від курсу дому, показано перехід у 65535 за зламаного офсету й за вимкненого RELPOSNED із продовженням курсу EKF, лог містить `GPS.Status = 6` і `XKF3.IYAW`, а таблицю «тип fix → hAcc mean/p95» і графік побудовано за CSV із зазначенням частки fixed і найгіршого віку поправок; (залізо) одиночний RTK дійшов до fix 6 з `h_acc` ≤ 30 мм і зафіксовано час деградації в разі обриву NTRIP, своя база тримає fixed 10 хв, moving baseline дає курс у межах 2° від розмітки й 3° від компаса, а лог-критерії п. 4 виконано.

## diagnostics
- **Симптом:** fix застряг на 5 (float), fixed не настає
  - Можлива причина: база далі ніж за 50–100 км, немає 1230 (GLONASS float), антена ровера без ground plane / під пропелерами, багатопроменевість.
  - Що зробити: найближчий mount point, перевірити склад RTCM у вікні RTK (мають іти 1005 + MSM + 1230), підняти антену, вимкнути GLONASS у `GPS1_GNSS_MODE` на пробу.
- **Симптом:** fix 6 є, але позиція в Loiter зсувається на метри
  - Можлива причина: база після survey-in з похибкою 2 м — це відносна точність; або перезапущений survey-in дав іншу точку.
  - Що зробити: для абсолютної точності — відомі координати бази; дім/місію задавати вже за fixed.
- **Симптом:** `GPS2_RAW.yaw = 65535` за fix 6
  - Можлива причина: довжина лінії за `GPSx_POS` відрізняється від виміряної > 20 %, антени ближче ніж 5 см, різна висота антен, RELPOSNED не надходить (немає 4072.0 на UART2, не той `GPS_DRV_OPTIONS`).
  - Що видно в лозі: `GPS[1].Yaw = 0`, `GPA[1].YAcc = 0`, курс EKF повільно дрейфує.
  - Що зробити: переміряти офсети до фазових центрів, перевірити кросовер UART2 і бод (38400 для 1 Гц, 460800 для 5 Гц), `GPS_AUTO_CONFIG = 1`.
- **Симптом:** `GPS2_RAW.yaw = 0`
  - Можлива причина: ровер не сконфігуровано як 18/23/25, або ровер і базу переплутано (RELPOSNED віддає лише ровер).
  - Що зробити: `GPS2_TYPE = 18`, база 17; на PX4 — `GPS_UBX_MODE` 2 у бази й 1 у ровера.
- **Симптом:** курс за GPS відрізняється від компаса на 90° або 180°
  - Можлива причина: переплутано знаки `GPS1_POS_Y`/`GPS2_POS_Y` (на PX4 — неправильний `GPS_YAW_OFFSET`).
  - Що зробити: база ліворуч → `GPS1_POS_Y` від'ємний; повернути рейку і звірити напрямок зміни.
- **Симптом:** у лозі `RTCMFD` зростає, `RTCMFU` стоїть
  - Можлива причина: телеметрія втрачає фрагменти `GPS_RTCM_DATA` (низький бод, перевантажений канал), sequence id не сходиться.
  - Що зробити: 57600+ на телеметрії, MSM4 замість MSM7, знизити частоту бази до 1 Гц, або радіомодем в UART2 ровера.
- **Симптом:** EKF3 «yaw inconsistent» / `XKF4.SM` > 1 за `EK3_SRC1_YAW = 3`
  - Можлива причина: компас бреше (силові проводи), а GPS-курс правильний — конфлікт джерел.
  - Що зробити: compassmot або перенесення компаса; на стенді тимчасово `EK3_SRC1_YAW = 2`, порівняти `XKF3.IYAW`.

## references
- ArduPilot — GPS for Yaw (moving baseline) | https://ardupilot.org/copter/docs/common-gps-for-yaw.html | primary | A
- ArduPilot — RTK correction: Mission Planner RTK/GPS Inject, NTRIP | https://ardupilot.org/copter/docs/common-rtk-correction.html | primary | A
- ArduPilot source 4.6.3 — AP_GPS params, moving-base checks, SITL GPS (`libraries/AP_GPS/AP_GPS.cpp`, `GPS_Backend.cpp`, `libraries/SITL/SIM_GPS_UBLOX.cpp`, `Tools/autotest/default_params/copter-gps-for-yaw.parm`) | https://github.com/ArduPilot/ardupilot/tree/Copter-4.6.3 | primary | A
- MAVLink common.xml — GPS_RTCM_DATA (233), GPS_INJECT_DATA (123), GPS_FIX_TYPE, GPS_RTK | https://github.com/mavlink/mavlink/blob/master/message_definitions/v1.0/common.xml | primary | A
- u-blox — ZED-F9P-04B Data sheet (RTK accuracy, MB heading 0.4°, update rates) | https://content.u-blox.com/sites/default/files/ZED-F9P-04B_DataSheet_UBX-21044850.pdf | primary | A
- u-blox — ZED-F9H-01B Data sheet (heading rover) | https://content.u-blox.com/sites/default/files/ZED-F9H-01B_DataSheet_UBX-21025012.pdf | primary | A
- u-blox — ZED-F9P Integration manual (TMODE survey-in, RTCM set, DGNSS timeout) | https://content.u-blox.com/sites/default/files/ZED-F9P_IntegrationManual_UBX-18010802.pdf | primary | A
- u-blox — ZED-F9P Moving base application note | https://content.u-blox.com/sites/default/files/documents/ZED-F9P-MovingBase_AppNote_UBX-19009093.pdf | primary | A
- PX4 — RTK GPS heading with dual u-blox F9P | https://docs.px4.io/v1.18/en/gps_compass/u-blox_f9p_heading.html | primary | A
- PX4 — RTK GPS integration (QGC, GPS_RTCM_DATA, RTCM set) | https://docs.px4.io/v1.18/en/advanced/rtk_gps.html | primary | A
- PX4 source v1.18.0 — `src/drivers/gps/params.yaml`, `src/modules/ekf2/params_gnss.yaml` | https://github.com/PX4/PX4-Autopilot/tree/v1.18.0 | primary | A
- Mission Planner source — `ConfigSerialInjectGPS.cs`, `ExtLibs/Utilities/ubx_m8p.cs` (survey-in, RTCM rates, GPS_RTCM_DATA fragments) | https://github.com/ArduPilot/MissionPlanner | primary | B
- RTK2go — community NTRIP caster | http://rtk2go.com/ | secondary | B

## checklist
- Розрізняю RTK і PPK, знаю, що логувати для PPK
- Розумію різницю survey-in і відомих координат бази та куди йде похибка бази
- Знаю мінімальний набір RTCM3 (1005, MSM4 ×4, 1230; 4072.0 для MB) і його частоти
- Умію подати поправки через NTRIP → Mission Planner → `GPS_RTCM_DATA` і прочитати `RTCMFU/RTCMFD`
- Читаю fix 5/6 і вік поправок; знаю, що `dgps_age` в u-blox не заповнюється (4.6 і 4.7)
- Налаштовую moving baseline (`GPS1_TYPE 17/18`, `GPSx_POS`, `EK3_SRC1_YAW 2/3`) і розумію перевірки 5 см / 20 %
- Перевірив GPS-курс у SITL і на стенді проти розмітки й компаса

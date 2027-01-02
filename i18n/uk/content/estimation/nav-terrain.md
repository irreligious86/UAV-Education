---
id: nav-terrain
title: "Огинання рельєфу: terrain data, далекомір, TERRAIN_*, безпека"
level: L2
readingTime: 40 хв
firmware: ArduCopter 4.7 (звірено з 4.7.3; лабораторну знято на 4.6.3) · ArduPlane 4.7 · PX4 1.18 (параметри звірено з v1.18.0)
status: published
added: 2026-11-14
tags:
  - terrain following
  - SRTM
  - далекомір
  - RTL_ALT_TYPE
  - failsafe
related:
  - est-alt-sources
  - ap-missions
  - ap-safety-fs
  - ap-plane-tuning
  - aero-wing
next:
  - nav-resilience
source: i18n/en/content/estimation/nav-terrain.md
source_hash: faf89a1aae05
---

## summary
«40 м над землею» в пагорбах — це три системи відліку і два джерела даних про землю: база SRTM на борту й далекомір. Модуль розбирає, як ArduPilot (і коротко PX4) огинає рельєф, за що відповідають `TERRAIN_*`, `RNGFND*`, `SURFTRAK_*`, `RTL_ALT_TYPE`, що відбувається без даних і чому SRTM не бачить дерев. Лабораторна — місія в SITL через гору Маджура (перепад 288 м) з базою і з далекоміром, графік істинної висоти над землею за логом, удар об схил під час RTL з неправильним типом висоти й terrain failsafe в разі втрати далекоміра.

## theory
### Три висоти
Барометр, GPS і далекомір як джерела висоти розібрано в est-alt-sources; тут — що з них означає «над землею». Frame точки місії (модуль ap-missions): `MAV_FRAME_GLOBAL` (0) — над рівнем моря (AMSL); `MAV_FRAME_GLOBAL_RELATIVE_ALT` (3) — над точкою арму; `MAV_FRAME_GLOBAL_TERRAIN_ALT` (10, у Mission Planner «Terrain») — над землею: `h_AGL = h_AMSL − h_terrain(lat, lon)`. Звідки взяти `h_terrain` — і є весь модуль.

| Джерело | Що вимірює | Дальність / точність | Де бреше |
|---|---|---|---|
| База рельєфу на SD-карті («SRTM») | модель поверхні (DSM), а не голої землі: SRTM — радарне знімання 2000 р.; тайли terrain.ardupilot.org зібрано з JAXA ALOS, 0–84° широти; сітка `TERRAIN_SPACING` 100 м | зазвичай ±10 м, на вершині лижного схилу помічено 35 м (документація ArduPilot) | дерева, будівлі, кар'єри й відвали, новіші за знімання |
| Далекомір униз (лідар/радар) | відстань до найближчої поверхні під апаратом | 7–200 м залежно від моделі; лідар близько ±6 см до 6 м, ~1 % далі | крони й трава — «земля», вода й чорний асфальт для лідара, нахил, не бачить уперед |

База дає карту заздалегідь (профіль перевіряється до вильоту), далекомір — реальну поверхню, але лише під собою.

### База рельєфу на борту
`TERRAIN_ENABLE = 1` вмикає базу. Польотний контролер запитує клітинки, яких бракує, повідомленням `TERRAIN_REQUEST`, GCS (Mission Planner, QGC, MAVProxy `module load terrain`) відповідає `TERRAIN_DATA` блоками 4×4 точки; дані пишуться в `APM/TERRAIN/S36E149.DAT` (файл на градус, 2.5 МБ за кроку 100 м) і лишаються на SD. База SRTM3 у GCS — 100 м; `TERRAIN_SPACING` менше за 100 лише витрачає SD. Стан — `TERRAIN_REPORT` (`pending`, `loaded`, `terrain_height`, `current_height`) і лог `TERR.TerrH/CHeight/Pending/Loaded/ROfs`. Доки `pending != 0` або немає висоти дому й точок місії, terrain-місія не армиться: `PreArm: waiting for terrain data` (`AP_Terrain::pre_arm_checks`).

`TERRAIN_OFS_MAX` (30 м) — під час арму база зсувається так, щоб висота дому збіглася з GPS/баро (`TERR.ROfs`; у лабораторній +1.08 м), не більше ніж на це значення. `TERRAIN_MARGIN` (0.05) — допуск за координатами під час приймання блоків від GCS, не висота безпеки. Одиниця в метаданих — м, в описі — «centi-meters»; за кодом (`TERRAIN_LATLON_EQUAL`: `margin × 100` в одиницях 1e-7°) 0.05 ≈ 5 одиниць ≈ 5.6 см, тобто фактично метри. `TERRAIN_CACHE_SZ` (12 блоків 32×28 по ≈1.8 кБ) — кеш у пам'яті. У 4.7 додано біт 2 `TERRAIN_OPTIONS` «Accept Old Terrain Data»: тайли, створені до 24 лютого 2026 р., містять помилки старого генератора, без біта 4.7 не армить («terrain data expired, possible errors») — теку `APM/TERRAIN` видалити й завантажити заново.

### Як Copter тримає висоту над рельєфом
В AUTO точка з frame Terrain — це зміщення `terr_offset` над EKF-початком; джерело вибирає `AC_WPNav::get_terrain_source()`: **якщо далекомір униз налаштовано і `WP_RFND_USE = 1` (типово 1; до 4.7 — `WPNAV_RFND_USE`, як і всі `WPNAV_*`) — далекомір; інакше база, якщо `TERRAIN_ENABLE = 1`**. Фолбеку з далекоміра на базу немає: нездоровий далекомір за `WP_RFND_USE = 1` означає «даних немає». Висота за далекоміром — `дистанція × cos(нахилу)` (`AP_SurfaceDistance`, нахил обмежено 45°), далі фільтр `RNGFND_FILT` (0.5 Гц) і згладжування `SURFTRAK_TC` (1 с). Copter не дивиться вперед: ціль змінюється разом із землею під апаратом, набір обмежено `WP_SPD_UP` (2.5 м/с; до 4.7 — `WPNAV_SPEED_UP`, 250 см/с), спуск — `WP_SPD_DN` (1.5 м/с; до 4.7 — `WPNAV_SPEED_DN`, 150 см/с). Коли похибка за висотою більша за половину `WP_TER_MARGIN` (10 м), горизонтальна швидкість лінійно падає до 1 % (`AC_PosControl::terrain_scaler_D_m`, у 4.6 — `pos_offset_z_scaler`). Правило: на схилі `s` за швидкості `V` потрібен набір `V·s`; усе понад `WP_SPD_UP` — втрата висоти, доки TER_MARGIN не загальмує.

У Loiter, AltHold, PosHold з далекоміром працює surface tracking: `SURFTRAK_MODE` 1 — земля (типово), 0 — вимкнено, 2 — стеля. Ціль — `CTUN.DSAlt`, вимірювання — `CTUN.SAlt`. Вище за `RNGFND1_MAX` (метри; до 4.7 — `RNGFND1_MAX_CM`, сантиметри) датчик стає «OutOfRangeHigh», і трекінг мовчки відпускає ціль у баро-висоту. Аплет `copter_terrain_brake.lua` (`TERR_BRK_ENABLE`, `TERR_BRK_ALT`, `TERR_BRK_HDIST`) переводить Loiter у BRAKE, якщо висота над базою впала нижче від порога.

### RTL і повернення через гору
`RTL_ALT_TYPE = 0` (типово): `RTL_ALT_M` (до 4.7 — `RTL_ALT` у сантиметрах) — над домом, висота повернення `max(поточна, RTL_ALT_M)` з конусом `RTL_CONE_SLOPE`; гребінь, вищий за це, між апаратом і домом — зіткнення. `RTL_ALT_TYPE = 1`: `RTL_ALT_M` — над рельєфом, джерело як в AUTO. Pre-arm за типу 1: без джерела — «RTL_ALT_TYPE is above-terrain but no terrain data», з далекоміром — «RTL_ALT_TYPE is above-terrain but RTL_ALT_M above RNGFND_MAX», тобто потрібно `RTL_ALT_M ≤ RNGFND1_MAX`. Документація називає тип 1 «not recommended»: якщо даних немає в момент RTL, польотний контролер пише «RTL: no terrain data, using alt-above-home» (з далекоміром — «RTL: rangefinder unhealthy, using alt-above-home») і йде на `RTL_ALT_M` над домом — знову через гребінь. Компроміс для пагорбів: тип 0 і `RTL_ALT_M` вище за найвищу точку на шляху додому плюс запас, або rally-точки за гребенем.

### Terrain failsafe
Загальна логіка failsafe — в ap-safety-fs; у рельєфу свій, з двома тригерами (`ArduCopter/events.cpp`, `mode_auto.cpp`). Перший — таймаут: режим потребує рельєфу (AUTO, Guided, RTL) і `update_wpnav()` не отримує висоту довше за `FS_TERRAIN_TIMEOUT_MS` = 5000 мс (документація пише 2 с; у коді 4.6.3 і 4.7 — 5 с). Другий — миттєвий: чергова команда місії з frame Terrain не може задати ціль (`wp_start()` повернув false). Підсумок однаковий: повідомлення «Failsafe: Terrain …» (у 4.7 текст залежить від джерела: «data missing» — база, «Rangefinder Unhealthy» — далекомір, «Unavailable» — джерела немає; у 4.6.3 завжди «Failsafe: Terrain data missing»), `ERR Subsys 23 ECode 1`, RTL (`MODE.Rsn = 11`), на землі — дизарм; RTL, який втратив рельєф, перезапускається через `restart_without_terrain()` і йде на `RTL_ALT_M` над домом. Дія не налаштовується, бітів у `FS_OPTIONS` немає.

### Небезпеки, яких немає в параметрах
- **Дерева й будівлі.** База — DSM: крони й дахи входять у неї частково, сітка 100 м згладжує все менше за 50 м. Ліс 25 м + похибка 10 м = 35 м із запасу. Документація: за SRTM — не нижче ніж 60 м.
- **Діри в даних.** У вихідному SRTM є порожнечі (voids) на крутих схилах і воді; серверні тайли заповнено, але підозріло рівна ділянка посеред гір у профілі — привід не вірити.
- **Далекомір над водою і травою.** Лідар над водою втрачає відбиття → `NoData` → за `WP_RFND_USE = 1` terrain failsafe через 5 с (або одразу на зміні точки); над високою травою «земля» піднімається на висоту трави. Радарний висотомір (24 ГГц, наприклад Ainstein US-D1, Nanoradar NRA24) над водою працює.
- **Тайли не завантажено.** У полі без інтернету pre-arm не пройде, а якщо точки місії за краєм завантаженого — failsafe в повітрі.
- **Нахил.** За 29° тангажу далекомір бачить 45.5 м там, де земля за 39.9 м; поправка є, але `RNGFND1_MAX` потрібен із запасом `H / cos θ`.

### Plane і PX4
ArduPlane: `TERRAIN_FOLLOW` — бітова маска (типово 0 — вимкнено; біт 0, значення 1 — усі режими; біти 1–11 — FBWB, Cruise, Auto, RTL, Avoid_ADSB, Guided, Loiter, Circle, QRTL, QLand, QLoiter; з 4.7 біт 12 — AUTOLAND), де висота рахується над рельєфом; точки місії, як і раніше, задаються своїм frame; `TERRAIN_LOOKAHD` (2000 м) — літак дивиться вперед за курсом і починає набір до пагорба, бо його набір обмежено тягоозброєністю (aero-wing, ap-plane-tuning). У Copter параметра `TERRAIN_FOLLOW` немає ні в 4.6, ні в 4.7 — лише frame точок, `SURFTRAK_MODE` і `RTL_ALT_TYPE`.

PX4 1.18: бази рельєфу на борту немає, огинання лише за далекоміром у Position/Altitude: `MPC_ALT_MODE` 0 — висота за EKF, 1 — Terrain following (за оцінкою відстані до землі), 2 — Terrain hold (типово, як і в 1.15: над землею, доки горизонтальна швидкість менша за `MPC_HOLD_MAX_XY`, 0.8 м/с). Датчик поза діапазоном — PX4 мовчки переходить на висоту за EKF (перевірено на 1.15). Місії над рельєфом будує QGroundControl зі своєї карти; сам PX4 рельєфу в місії не знає.

### Що було інакше в 4.6
До 4.7 ті самі параметри називалися інакше: `WPNAV_RFND_USE`, `WPNAV_SPEED`, `WPNAV_SPEED_UP`, `WPNAV_SPEED_DN` (см/с), `WPNAV_TER_MARGIN` → `WP_RFND_USE`, `WP_SPD`, `WP_SPD_UP`, `WP_SPD_DN` (м/с), `WP_TER_MARGIN`; `RNGFND1_MIN_CM/MAX_CM` (см) → `RNGFND1_MIN/MAX` (м); `RNGFND1_GNDCLEAR` (см) → `RNGFND1_GNDCLR` (м); `RTL_ALT` (см) → `RTL_ALT_M` (м). Лише в 4.7: `TERRAIN_OPTIONS` біт 2 і pre-arm на старі DAT; за release notes 4.7.0-beta6 (PR 32943) terrain failsafe спрацьовує і тоді, коли не вдалося отримати висоту рельєфу точки місії: зрив `wp_start()` викликав його і в 4.6.3, у 4.7.3 (як і в 4.7.2) в `mode_auto.cpp` додано перевірки на отримання самої точки (10 викликів `failsafe_terrain_on_event()` проти 8). Вибір джерела і 5-секундний таймаут ті самі. Лабораторну нижче знято на 4.6.3: числа у виводах не залежать від імен параметрів.

### Місце в системі

- **Отримує:** висоту від баро, GPS і далекоміра (`est-alt-sources`); frame кожної точки місії (`ap-missions`); тайли рельєфу від GCS по телеметрії.
- **Віддає:** ціль за висотою над землею — контролеру позиції в AUTO і RTL; terrain failsafe — загальній схемі відмов (`ap-safety-fs`); запас висоти над деревами й будівлями — у планування місії (`ap-missions`).
- **Якщо помилитися тут:** `RTL_ALT_TYPE = 0` і гребінь, вищий за `RTL_ALT_M`, між апаратом і домом → під час RTL за будь-яким failsafe — зіткнення зі схилом (`ap-safety-fs`). Лідар над водою за `WP_RFND_USE = 1` → даних немає, через 5 с terrain failsafe і RTL; у лозі `ERR` Subsys 23 (`ap-logs`). Тайли не завантажено до виїзду → terrain-місія не армиться.

## practice
> **Паспорт лабораторної**
> - **Мета:** пролетіти в SITL місію над горою за базою рельєфу й за далекоміром, знайти мінімум висоти на підйомі, відтворити удар RTL об схил і terrain failsafe, а на залізі — підготувати тайли, далекомір і перший політ над схилом
> - **Обладнання та ПЗ:** ArduCopter Copter-4.6.3 SITL, MAVProxy (`module load terrain`) або Mission Planner, тайли SRTM, `plot_agl.py` (pymavlink, matplotlib); для заліза — апарат із далекоміром (приклад — TFmini-S), рулетка
> - **Вихідні дані:** місія з теорії: `NAV_TAKEOFF` 40 м, три `NAV_WAYPOINT` у frame 10 і `NAV_RETURN_TO_LAUNCH`; дім біля гори Маджура; для заліза — своя місія й тайли
> - **Кроки:** 1–4 — SITL: арм без даних рельєфу, місія за базою, та сама місія з далекоміром, втрата далекоміра; потім залізо: тайли вдома, далекомір на стенді без пропелерів, перший політ у Loiter над схилом
> - **Очікуваний результат:** кількість блоків і час завантаження; три логи (база, далекомір, втрата далекоміра); графік істинної AGL з мінімумом на підйомі; підібраний `RTL_ALT_M`; на залізі — таблиця далекоміра проти рулетки й лог Loiter над схилом
> - **Критерії зарахування:** мінімум на підйомі близький до прогону (близько 24 м за базою, близько 20 м з далекоміром); удар RTL відтворено й виправлено `RTL_ALT_M`; на залізі `TERRAIN_REPORT.pending = 0` у полі, похибка далекоміра ≤ 3 %, `SAlt` у ±2 м від `DSAlt`, жоден критерій переривання не спрацював; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** `PreArm: waiting for terrain data` і `pending` не зменшується — GCS без інтернету або не той `TERRAIN_SPACING`; дизарм одразу після арму — далекомір на землі нижче за `RNGFND1_MIN`; RTL у гребінь — `RTL_ALT_TYPE = 0` і `RTL_ALT_M` нижче за гребінь
> - **Безпека:** далекомір на стенді — пропелери знято; перший політ зі спостерігачем, нікого ближче ніж 15 м (7″+ та X8 — 30 м), Loiter на 15–20 м, ≤ 3 м/с, `RTL_ALT_M` гребінь + 30 м, батарея на повне повернення; Stabilize і повернення на око (спершу стік газу в середину; не AltHold: він іде за тим самим далекоміром), якщо `SAlt` відрізняється від окоміру > 5 м, статус далекоміра не 4 довше ніж 2 с, будь-який `Failsafe` або < 10 м над землею; лише потім AUTO на 60 м

SITL із тега Copter-4.6.3 (збирання — модуль ap-sitl), ArduCopter запущено напряму: `arducopter -S -I 2 --model + --speedup 8 --defaults copter.parm -w --home -35.238,149.150,588,90`. Дім — західне підніжжя гори Маджура (Канберра), 588 м за SRTM; вершина 876 м за 2.9 км на схід; східна долина 625 м за 4.5 км. Місія: `NAV_TAKEOFF` 40 м (frame 3), три `NAV_WAYPOINT` у frame 10 на 40 м — схил (1.4 км), вершина, долина — і `NAV_RETURN_TO_LAUNCH`.

Сервер terrain.ardupilot.org із контейнера недоступний (проксі відповідає 403), тому `TERRAIN_DATA` віддавав мій скрипт за алгоритмом `install_terrain_handlers_context()` з `Tools/autotest/vehicle_test_suite.py` із тайлів SRTM3, що лежать у репозиторії ArduPilot (`Tools/autotest/tilecache/srtm/S36E149.hgt.zip`, читає `MAVProxy...mp_elevation.ElevationModel(cachedir, offline=True)`). З інтернетом те саме робить MAVProxy: `module load terrain`, далі `terrain status` і `terrain check <lat> <lon>`.

### Крок 1. Без даних — не армиться
`TERRAIN_ENABLE = 1`, `RNGFND1_TYPE = 0`, місію завантажено, GCS на `TERRAIN_REQUEST` не відповідає:

```text
  [  42.3 s] PreArm: waiting for terrain data
  TERRAIN_REPORT: spacing=0 pending=336 loaded=0 terrain_height=0.0 current_height=588.1
== now serving terrain tiles (SRTM3 from Tools/autotest/tilecache/srtm)
  TERRAIN_REPORT: spacing=100 pending=0 loaded=392 terrain_height=587.0 current_height=1.1  (served 392 TERRAIN_DATA)
  ARM result: 0
```

**Що це за блок.** Це вивід, знятий автором курсу в прогоні SITL, описаному вище: його читають, а не вводять. Перший рядок містить повідомлення автопілота, відмову в армі з часом у секундах. Рядок `TERRAIN_REPORT` містить повідомлення MAVLink, у якому `pending` показує кількість ще не отриманих блоків рельєфу, а `loaded` показує кількість блоків уже на борту. Рядок, що починається з `==`, є позначкою тестового скрипта в момент, коли він почав віддавати тайли, а `ARM result: 0` дає відповідь на команду арму, де 0 означає «прийнято». У своєму прогоні ти побачиш відмову в повідомленнях наземної станції, а числа зі звіту і є тим, що ти записуєш у цьому кроці.

336 блоків чекають на дім і точки місії; після 392 пакетів `TERRAIN_DATA` `pending = 0`; `terrain_height` 587.0 проти 588 м дому за GPS — `TERR.ROfs = 1.08` м, це `TERRAIN_OFS_MAX` у роботі. Запиши кількість блоків і час завантаження для своєї місії.

### Крок 2. Місія за базою рельєфу
`RTL_ALT_TYPE = 0`, `RTL_ALT_M = 15` (у прогоні на 4.6.3 — `RTL_ALT = 1500`). Телеметрія раз на 40 с (`AGL_db` — `current_height` із `TERRAIN_REPORT`, `AGL_srtm` — `GLOBAL_POSITION_INT.alt` мінус інтерполяція сирого тайла в Python):

```text
  t= 419.8 AUTO lon=149.16316 AMSL= 654.3 relH=  66.3 terrDB= 614.5 AGL_db= 39.8 AGL_srtm= 39.8
  t= 541.3 AUTO lon=149.17653 AMSL= 773.9 relH= 185.9 terrDB= 738.4 AGL_db= 35.5 AGL_srtm= 35.0
  t= 581.5 AUTO lon=149.18001 AMSL= 865.8 relH= 277.8 terrDB= 833.0 AGL_db= 32.9 AGL_srtm= 28.8
  t= 662.3 AUTO lon=149.18605 AMSL= 831.8 relH= 243.7 terrDB= 783.8 AGL_db= 48.3 AGL_srtm= 46.8
  [ 837.0 s] Mission: 5 RTL
  t= 903.5 AUTO lon=149.19320 AMSL= 666.6 relH=  78.5 terrDB= 643.4 AGL_db= 23.2 AGL_srtm= 24.2
  [ 933.0 s] EKF3 lane switch 1
  t= 943.8 AUTO lon=149.18997 AMSL= 666.6 relH=  78.5 terrDB= 666.6 AGL_db=  0.0 AGL_srtm=  1.5
```

**Що це за блок.** Це телеметрія, яку скрипт автора друкував кожні 40 с у тому самому прогоні SITL; у блоці показано частину цих рядків. Її читають, а не вводять. У кожному рядку `t` показує час у секундах, далі йдуть режим польоту, довгота, `AMSL` як висота над рівнем моря, `relH` як висота над домом, `terrDB` як висота рельєфу з бази і дві висоти над землею, пояснені в реченні перед блоком. Рядки у квадратних дужках містять повідомлення автопілота з їхнім часом. Читай стовпці `AGL` згори вниз: абзац нижче розбирає ті самі числа по ділянках.

На пологій ділянці (0–1.7 км, ухил 3 %) істинна висота 40.5 м (39.0–41.6). На підйомі до вершини (2.5–2.85 км, у середньому 35 %, місцями 45 %) за 10 м/с земля росла б на 3.5 м/с, `WP_SPD_UP` дає 2.5: апарат відстає, `WP_TER_MARGIN` скидає шляхову швидкість до 6.4 м/с, мінімум — 23.5 м над сирим SRTM (`CTUN.TAlt` у цей момент 33.6: сітка 100 м згладжує схил на 10 м). На спуску 40 % обмежує `WP_SPD_DN` 1.5 м/с — до 52 м замість 40, швидкість падає до 4.7 м/с. RTL із долини: поточна 78.5 м над домом більша за `RTL_ALT_M`, ціль 666.6 м AMSL, східний схил на 3.63 км вищий — «EKF3 lane switch» на 933 с це удар об землю в симуляторі. На реальному апараті — аварія.

{{diagram:chart-terrain-profile|Профіль із логу: AUTO тримає 40 м над рельєфом, але RTL з RTL_ALT_TYPE 0 з долини йде на 666.6 м AMSL і впирається у схил на 3.63 км; RTL_ALT_TYPE 1 з далекоміром повертається через вершину.}}

### Крок 3. Та сама місія з далекоміром
`RNGFND1_TYPE = 100` (SITL), `RNGFND1_MAX = 60`, `RNGFND1_MIN = 0.1`, `WP_RFND_USE = 1`, `RTL_ALT_TYPE = 1`, `RTL_ALT_M = 40` (у прогоні на 4.6.3 — `RNGFND1_MAX_CM = 6000`, `RNGFND1_MIN_CM = 10`, `WPNAV_RFND_USE = 1`, `RTL_ALT = 4000`). Pre-arm «waiting for terrain data» не з'явився — джерело далекомір, база не обов'язкова (`AP_Arming_Copter::terrain_database_required`). Лог на 395 с: `RFND.Dist = 45.51`, `ATT.Pitch = −28.9°`, `CTUN.SAlt = 39.85` — 45.51·cos 28.9° = 39.8, поправка на нахил працює. Мінімум на підйомі — 19.9 м істинних, на 3.6 м гірше за базу: додалося запізнення `RNGFND_FILT` і `SURFTRAK_TC`. `SAlt` при цьому показував 30.9: далекомір SITL міряє до тієї самої сітки 100 м, що лежить у базі (`SIM_Aircraft::ground_height_difference`), тому «бачить» той самий згладжений схил. Справжній лідар показав би справжні 20 м — і це єдине, чим він тут кращий. RTL типу 1: 27–49 м над рельєфом через вершину, посадка вдома, «SIM Hit ground at 0.50 m/s».

{{diagram:chart-terrain-agl|Істинна висота над землею вздовж маршруту: на пологій ділянці база тримає 39–41.6 м, далекомір 37.5–41 м; на підйомі 35 % за 10 м/с обмеження WP_SPD_UP роняє висоту до ≈24 м (база) і ≈20 м (далекомір), на спуску 40 % WP_SPD_DN піднімає до ≈51 м (точки графіка через ~100 м; за повним логом 23.5, 19.9 і 52 м). Ліки — швидкість, а не датчик.}}

Скрипт `plot_agl.py` читає `.BIN` через `pymavlink.DFReader` (`SIM.Alt/Lat/Lng`, `CTUN.TAlt/SAlt/DAlt`, `TERR.*`, `RFND.Dist/Stat`), рахує істинну AGL як `SIM.Alt − SRTM(lat, lon)` і малює `matplotlib`. На залізі замість `SIM` — `GPS.Alt` і той самий тайл.

### Крок 4. Втрата далекоміра
`RNGFND1_MAX = 25` (на 4.6.3 — `RNGFND1_MAX_CM = 2500`), решта як у кроці 3, `RTL_ALT_TYPE = 0`:

```text
t=287.8 RFND.Stat 4 -> 3  Dist=25.0  CTUN.Alt=23.8      # OutOfRangeHigh на наборі 40 м
t=296.0 MSG Mission: 2 WP                                 # перша точка frame Terrain
t=296.0 MSG Failsafe: Terrain data missing
t=296.0 ERR Subsys 23 ECode 1
t=296.0 MODE Mode 6 Rsn 11                                # RTL, причина TERRAIN_FAILSAFE
```

**Що це за блок.** Це п'ять записів із польотного лога (`.BIN`) цього прогону SITL з коментарями автора після `#`: їх читають, а не вводять. Кожен запис починається з часу в секундах. `RFND.Stat 4 -> 3` показує, що статус далекоміра змінився зі справного на «поза діапазоном», записи `MSG` містять текстові повідомлення автопілота, `ERR` містить запис про помилку з номером підсистеми і кодом помилки, а `MODE` містить зміну режиму з номером режиму і причиною. У своєму лозі ти знайдеш ті самі записи в переглядачі логів Mission Planner або в MAVExplorer; абзац нижче пояснює, чому вони йдуть у такому порядку.

Базу було завантажено (`loaded = 392`), але джерело — далекомір, фолбеку немає. Доки тривав `NAV_TAKEOFF` (frame 3), рельєф не був потрібен; на 296.0 с місія перейшла до першої terrain-точки, `wp_start()` не отримав висоту — failsafe спрацював тієї ж секунди, без 5-секундного таймауту. Апарат пішов у RTL і сів. Для місій вище за дальність датчика — `WP_RFND_USE = 0`.

### Перехід на реальне залізо
1. **Тайли вдома.** Місія в Mission Planner з інтернетом, польотний контролер під'єднано (`TERRAIN_ENABLE = 1`), у `TERRAIN_REPORT` (MAVLink Inspector) `pending = 0`, `loaded = N`; профіль висот місії (правий клік на карті Flight Plan → Map Tool → Elevation Graph) і MAVProxy `terrain check <lat> <lon>` для крайніх точок. Альтернатива — тайли з terrain.ardupilot.org у `APM/TERRAIN` на SD. Приймання: `TERRAIN_REPORT.pending = 0` у полі без інтернету.
2. **Далекомір на стенді, пропелери знято.** `RNGFND1_TYPE` за моделлю, `RNGFND1_ORIENT = 25`, `RNGFND1_MIN/MAX` за паспортом (TFmini-S: 0.1/12 м), `RNGFND1_GNDCLR` — висота датчика на стоянці в метрах (під'єднання — est-alt-sources); `RNGFND1_MIN` менше за неї, інакше на землі датчик «нездоровий» і terrain failsafe дизармить одразу після арму. Апарат у руках над підлогою, травою, темною плиткою і відром води: `RFND.Dist` проти рулетки на 0.5 / 1 / 2 / 4 м, статус 4 (Good) скрізь, крім води; нахил 30° — `CTUN.SAlt` на місці, `RFND.Dist` × 1/cos 30° = 1.15. Приймання: похибка ≤ 3 % або 5 см, немає `NoData` над травою.
3. **Перший політ над рельєфом** — зі спостерігачем, нікого ближче ніж 15 м (для 7″ і більших та для X8 — 30 м) від траєкторії, Loiter на 15–20 м над схилом без дерев, `SURFTRAK_MODE = 1`, `TERR_BRK_ENABLE = 1` і `TERR_BRK_ALT = 10` (аплет працює за базою рельєфу й лише далі ніж `TERR_BRK_HDIST`, 100 м, від дому), `RTL_ALT_TYPE = 0`, `RTL_ALT_M` вище за гребінь + 30 м, батарея на повне повернення. Повільно (≤ 3 м/с) угору схилом і вниз, у телеметрії `CTUN.SAlt` і `DSAlt`. Переривання (Stabilize і повернення на око): `SAlt` відрізняється від окоміру більше ніж на 5 м; статус далекоміра не 4 довше ніж 2 с; будь-який `Failsafe`; на око менше ніж 10 м над землею. Не AltHold: за `SURFTRAK_MODE = 1` він іде за тим самим далекоміром, що й Loiter, зокрема за хибним показом. У Stabilize стік газу — це тяга: постав його в середину (приблизно зависання) до клацання тумблером, далі тримай висоту на око й саджай вручну. Якщо земля близько, не чекай набору висоти: клацай одразу й набирай висоту вже в Stabilize, бо в BRAKE (його вмикає аплет), RTL і Land стік газу типово не піднімає апарат. Поки радіозв'язок утрачено, перемикач не читається: клацни, коли зв'язок повернеться. Постав Stabilize на перемикач режимів і заздалегідь відпрацюй цей перехід над рівним майданчиком. Лише потім — AUTO з terrain-точками на 60 м, `WP_SPD` 5 м/с, ухили до 15 %.

Самоперевірка: лабораторну виконано, коли (SITL): є три логи — база, далекомір, втрата далекоміра; на графіку істинної AGL названо мінімум на підйомі, він близький до прогону модуля (близько 24 м за базою, близько 20 м з далекоміром), а пояснення сходиться з кроком 2: схил 35 % за 10 м/с потребує набору 3.5 м/с, `WP_SPD_UP` дає 2.5; у виводі є pre-arm «waiting for terrain data», і він зникає після завантаження (`pending = 0`); удар об схил за `RTL_ALT_TYPE = 0` відтворено й підібрано `RTL_ALT_M` вище за гребінь, з яким RTL проходить; terrain failsafe знайдено в лозі за `ERR Subsys 23` і `MODE Rsn 11`. (Залізо): `TERRAIN_REPORT.pending = 0` у полі; стендова таблиця далекоміра з похибкою ≤ 3 %; лог Loiter над схилом із `SAlt` у ±2 м від `DSAlt`, жоден критерій переривання не спрацював.

## diagnostics
- **Симптом:** `PreArm: waiting for terrain data`, `TERRAIN_REPORT.pending` не зменшується
  - Можлива причина: GCS не підтримує `TERRAIN_DATA` або без інтернету; `TERRAIN_SPACING` не той, що в сервера.
  - Що зробити: Mission Planner/QGC/MAVProxy (`module load terrain`) з інтернетом або тайли на SD в `APM/TERRAIN`; `TERRAIN_SPACING = 100`.
- **Симптом:** `PreArm: terrain data expired, possible errors` після оновлення на 4.7
  - Можлива причина: DAT-файли від старого сервера (до 24.02.2026).
  - Що зробити: видалити `APM/TERRAIN`, завантажити заново.
- **Симптом:** «Failsafe: Terrain Rangefinder Unhealthy» (у 4.6 — «Failsafe: Terrain data missing») і RTL в AUTO, хоча тайли завантажено
  - Можлива причина: джерело — далекомір (`WP_RFND_USE = 1`), вийшов за `RNGFND1_MAX` або втратив відбиття (вода).
  - Що видно в лозі: `RFND.Stat` 3 (OutOfRangeHigh) або 1 (NoData) за 5 с до `ERR Subsys 23 ECode 1` або в момент «Mission: N WP»; `MODE.Rsn = 11`.
  - Що зробити: `WP_RFND_USE = 0` для висоти вище за дальність датчика; радар над водою.
- **Симптом:** дизарм через секунди після арму в AUTO з «Failsafe: Terrain Rangefinder Unhealthy» (у 4.6 — «Failsafe: Terrain data missing»)
  - Можлива причина: на землі далекомір читає менше за `RNGFND1_MIN` (статус 2, OutOfRangeLow) і вважається нездоровим.
  - Що зробити: `RNGFND1_MIN` нижче за висоту встановлення датчика (документація: 5 см).
- **Симптом:** у Loiter над схилом висота над землею падає, пілот не чіпав газ
  - Можлива причина: далекомір вийшов із діапазону, surface tracking відпустив ціль у баро-висоту; або `SURFTRAK_MODE = 0`.
  - Що зробити: нижче за `RNGFND1_MAX` із запасом `H / cos θ`; `TERR_BRK_ENABLE = 1`.
- **Симптом:** на підйомі AGL нижча за ціль на 10–20 м, апарат сповільнюється
  - Можлива причина: ухил × швидкість більше за `WP_SPD_UP`; `WP_TER_MARGIN` гальмує.
  - Що зробити: `WP_SPD` униз або `WP_SPD_UP` угору; ціль вища на крутих ділянках.
- **Симптом:** RTL летить у гребінь між апаратом і домом
  - Можлива причина: `RTL_ALT_TYPE = 0` і `RTL_ALT_M` нижче за гребінь над домом; або тип 1, але «RTL: no terrain data, using alt-above-home».
  - Що зробити: `RTL_ALT_M` ≥ перевищення гребеня + 30 м; rally-точки за гребенем.
- **Симптом:** над лісом далекомір показує 20 м, база — 45 м
  - Можлива причина: це не помилка: далекомір бачить крони, SRTM — усереднену поверхню.
  - Наслідки: місія за базою пройде на 20 м над кронами за цілі 45.
  - Що зробити: ціль за базою ≥ 60 м над лісом або далекомір як джерело.

## checklist
- Три frame висоти; `h_AGL` з бази і з далекоміра
- Джерело рельєфу за `WP_RFND_USE = 1`; фолбеку на базу немає
- Тайли завантажено до вильоту, `pending = 0`
- `RTL_ALT_TYPE` і `RTL_ALT_M` під найвищий гребінь на шляху додому
- Ліміти: SRTM ≥ 60 м, дерева, вода, `WP_SPD_UP` проти ухилу
- Terrain failsafe у лозі: `ERR 23`, `MODE.Rsn 11`, `RFND.Stat`

## references
- ArduPilot Copter — Terrain Following (параметри, failsafe, SRTM, завантаження тайлів) | https://ardupilot.org/copter/docs/terrain-following.html | primary | A
- ArduPilot source — AP_Terrain parameters and pre-arm checks (`libraries/AP_Terrain/AP_Terrain.cpp`) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.6.3/libraries/AP_Terrain/AP_Terrain.cpp | primary | A
- ArduPilot source — terrain source selection and margin (`libraries/AC_WPNav/AC_WPNav.cpp`) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.6.3/libraries/AC_WPNav/AC_WPNav.cpp | primary | A
- ArduPilot source — terrain failsafe (`ArduCopter/events.cpp`, `config.h` FS_TERRAIN_TIMEOUT_MS) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.6.3/ArduCopter/events.cpp | primary | A
- ArduPilot source — RTL altitude type (`ArduCopter/mode_rtl.cpp`) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.6.3/ArduCopter/mode_rtl.cpp | primary | A
- ArduPilot source — Copter 4.7 release notes (WPNAV→WP, TERRAIN_OPTIONS, terrain failsafe) | https://github.com/ArduPilot/ardupilot/blob/master/ArduCopter/ReleaseNotes.txt | primary | A
- ArduPilot source — autotest terrain handler and SRTM3 tiles (`Tools/autotest/vehicle_test_suite.py`) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.6.3/Tools/autotest/vehicle_test_suite.py | primary | B
- PX4 — Terrain Following/Holding (MPC_ALT_MODE) | https://docs.px4.io/v1.18/en/flying/terrain_following_holding.html | primary | A
- PX4 — Parameter Reference (MPC_ALT_MODE, MPC_HOLD_MAX_XY) | https://docs.px4.io/v1.18/en/advanced_config/parameter_reference.html | primary | A
- ArduPilot Terrain Generator — джерело тайлів (JAXA ALOS, SRTM1 30 м / SRTM3 100 м, 0–84° широти) | https://terrain.ardupilot.org/ | primary | B
- ArduPilot Lua applet copter_terrain_brake (`libraries/AP_Scripting/applets/copter_terrain_brake.md`) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.6.3/libraries/AP_Scripting/applets/copter_terrain_brake.md | primary | B

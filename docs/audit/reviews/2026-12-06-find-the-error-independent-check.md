# Independent check: find-the-error items, slots 43–46 (2026-12-06)

**Summary: 29 items checked, 18 items clean in substance, 12 findings: 1 critical, 2 high, 7 medium, 2 low.**
(The 18 "clean" items are affected only by the cross-cutting medium finding M7, which covers the text of all 29 fragments.)

Scope: the 29 `kind: "apply"` items in `items-43-46.json`. I confirmed that they match the last entries of `content/quiz/<module>.json`,
`i18n/en/content/quiz/<module>.json` and `i18n/uk/content/quiz/<module>.json` byte for byte (q, options, answer, explain, fragment).
The scratch file also holds `uk` text for bf-led-buzzer, inav-setup-wing and inav-cli-backup. Those modules have no Ukrainian bank,
so that text is not deployed. This is not a defect.

I checked every firmware fact against the local sources: Betaflight 2025.12, INAV 9.1.0, ArduPilot master (4.7), PX4 v1.18 and the
MAVLink XML. Each wording fix below keeps the correct option from being the unique longest option in its language.

## Findings

| # | sev | module | lang | field | problem | evidence | exact fix |
|---|---|---|---|---|---|---|---|
| C1 | critical | inav-wing | ru, en, uk | fragment, explain | The bench-test line has the stabilisation direction backwards. Tilting the wing right should send the right elevon **down**, which is the same as a left-stick command. The fragment's "right elevon goes down" is the correct reaction, so it does not show the radio-reverse fault. The explanation then teaches the wrong rule: "the right elevon must go up". This contradicts the lesson. | `content/inav/inav-setup-wing.md:135-139` (table: "ANGLE, крыло наклонить вправо \| вверх \| вниз", columns left/right); `:255` "крыло наклонено вправо — левый элевон вверх, правый вниз"; `content/inav/inav-wing.md:117,123` "ANGLE, крен вправо — вниз / вверх", "накренили вправо — нужен крен влево, то есть та же строка, что «стик влево»" | **fragment** (all three files), replace the line `# bench test: tilt the wing right -> right elevon goes down` with `# bench test in ANGLE: tilt the wing right -> right elevon goes up` (see M7 for localised RU/UK fragments). **explain EN:** `A reverse on the radio flips only the pilot's command; stabilisation corrections bypass the radio and stay flipped. When the wing tilts right the right elevon must go down (the same as stick left), but it goes up and adds to the roll. Reverses go into servo (negative rate) or the sign of the smix weight, with the radio channels straight.` **RU:** `Реверс на пульте разворачивает только команду пилота; поправки стабилизации идут мимо пульта и остаются развёрнутыми. При наклоне вправо правый элевон должен идти вниз (как от стика влево), а он идёт вверх, то есть усиливает крен. Реверс делают в servo (отрицательный rate) или знаком веса в smix, на пульте каналы прямые.` **UK:** `Реверс на пульті розвертає лише команду пілота; поправки стабілізації йдуть повз пульт і лишаються розвернутими. При нахилі вправо правий елевон має йти вниз (як від стіка вліво), а він іде вгору, тобто посилює крен. Реверс роблять у servo (від'ємний rate) або знаком ваги в smix, на пульті канали прямі.` |
| H1 | high | est-gnss | ru, en, uk | options[2] (correct), explain | The correct option and the explanation say "1.4 means a 0.014 threshold". `GPS_HDOP_GOOD` is an `AP_Int16`, so a value of 1.4 is stored as the integer 1, and the real threshold is HDOP ≤ 0.01. Option 2 is still the only defensible answer, but the number taught is false. | `ArduCopter/Parameters.h:406` `AP_Int16 gps_hdop_good`; `libraries/AP_Param/AP_Param.cpp:2240-2256` (set_float adds 0.01, then casts to int16); `ArduCopter/AP_Arming_Copter.cpp:395` `get_hdop() > g.gps_hdop_good` | **options[2] EN:** `GPS_HDOP_GOOD is HDOP × 100: 1.4 is stored as 1, a 0.01 threshold` **RU:** `GPS_HDOP_GOOD — это HDOP × 100: 1.4 сохранится как 1, порог 0.01` **UK:** `GPS_HDOP_GOOD — це HDOP × 100: 1.4 збережеться як 1, поріг 0.01`. **explain EN:** `GPS_HDOP_GOOD is HDOP × 100 (range 100–900, default 140 = 1.4) and is an integer parameter: 1.4 is stored as 1, which demands HDOP ≤ 0.01. That never happens, so arming in GPS modes never passes. A lower HDOP is better geometry, 0.7 is excellent.` **RU:** `GPS_HDOP_GOOD задаётся как HDOP × 100 (диапазон 100–900, по умолчанию 140 = 1.4) и хранится целым числом: 1.4 сохранится как 1, то есть порог HDOP ≤ 0.01. Такого не бывает, и арм в GPS-режимах не пройдёт никогда. Меньший HDOP — лучшая геометрия, 0.7 — отлично.` **UK:** `GPS_HDOP_GOOD задається як HDOP × 100 (діапазон 100–900, за замовчуванням 140 = 1.4) і зберігається цілим числом: 1.4 збережеться як 1, тобто поріг HDOP ≤ 0.01. Такого не буває, і арм у GPS-режимах не пройде ніколи. Менший HDOP — краща геометрія, 0.7 — відмінно.` |
| H2 | high | inav-missions | ru, en, uk | explain | The explanation says nav_rth_altitude is "used only in the EXTRA, FIXED and AT_LEAST modes". This copies the settings.yaml description, but the code also uses it as a floor in MAX. The course's own lesson table shows the same thing: with 50 m set, MAX gives 95 from the flight maximum. The answer key is correct. | `navigation/navigation.c:3114-3119` (NAV_RTH_MAX_ALT: `MAX(..., home + rth_altitude)` if > 0); `content/inav/inav-gps.md:118,154` (table with MAX) | **explain EN:** `nav_rth_altitude (centimetres, 3000 = 30 m) is used in EXTRA (added to the current altitude), FIXED, AT_LEAST and, as a floor, in MAX; CURRENT ignores it. In CURRENT the aircraft returns at the altitude it was at, 8–12 m with 20 m trees around. AT_LEAST (or FIXED) with an altitude above the obstacles is needed.` **RU:** `nav_rth_altitude (в сантиметрах, 3000 = 30 м) используется в EXTRA (прибавляется к текущей высоте), FIXED, AT_LEAST и как нижняя граница в MAX; CURRENT его игнорирует. В CURRENT аппарат возвращается на той высоте, где был, то есть 8–12 м при деревьях 20 м. Нужен AT_LEAST (или FIXED) с высотой выше препятствий.` **UK:** `nav_rth_altitude (у сантиметрах, 3000 = 30 м) використовується в EXTRA (додається до поточної висоти), FIXED, AT_LEAST і як нижня межа в MAX; CURRENT його ігнорує. У CURRENT апарат повертається на тій висоті, де був, тобто 8–12 м за дерев 20 м. Потрібен AT_LEAST (або FIXED) з висотою над перешкодами.` |
| M1 | medium | px4-setup-scratch | ru, en | explain | The explanation says the charge "sits at 100 % almost to the end". With 4 cells set, even an empty 6S pack (18 V) gives 4.5 V per "cell", which is still above V_CHARGED. The voltage-based charge therefore stays at 100 % for the whole flight, and no low-battery warning ever comes. | `src/lib/battery/battery.cpp:251` `cell_voltage = voltage_v / _params.n_cells`; SoC interpolated between V_EMPTY and V_CHARGED (`:192`) | **explain EN:** `PX4 divides the pack voltage by BAT1_N_CELLS. A 6S pack at 22 V gives 5.5 V "per cell" with 4 cells, and even an empty pack at 18 V gives 4.5 V, above BAT1_V_CHARGED, so the voltage-based charge stays at 100 % for the whole flight. Capacity -1 only turns off the current-based count; BAT1_N_CELLS = 6 is needed.` **RU:** `PX4 делит напряжение пакета на BAT1_N_CELLS. 6S при 22 В даёт 5.5 В «на банку» при 4 банках, и даже пустой пакет на 18 В даёт 4.5 В — выше BAT1_V_CHARGED, поэтому оценка заряда по напряжению стоит на 100 % весь полёт. Ёмкость -1 лишь отключает подсчёт по току; нужно BAT1_N_CELLS = 6.` |
| M2 | medium | per-vision-pipeline | ru, en | explain | The explanation says the aircraft flies at the last velocity "for 3 s (longer if GUID_TIMEOUT is above 3 s)". In the fragment, the last setpoint goes out at target age ≈ 0.5 s and the script requests LOITER at 3.0 s. That leaves about 2.5 s at the last velocity, and a GUID_TIMEOUT above 3 s cannot make it longer. The GUIDED timeout matters only if it is shorter than the gap. | fragment logic; `ArduCopter/Parameters.cpp:869-875` (GUID_TIMEOUT, 0.1–5 s, default 3); lesson `content/companion/per-vision-pipeline.md:225` | **explain EN:** `The course rule (follow_core.py): after the watchdog, an explicit zero velocity, never "keep the last command". Here the script goes silent when the target is lost, and the aircraft flies on at the last velocity until the LOITER switch at 3 s, about 2.5 s after the last command (it stops sooner only if GUID_TIMEOUT is shorter), moving away from where the target vanished.` **RU:** `Правило курса (follow_core.py): после watchdog — явная нулевая скорость, никогда не «держать последнюю команду». Здесь при потере цели скрипт молчит, и аппарат летит последней заданной скоростью до перехода в LOITER на 3 с — около 2.5 с после последней команды (раньше остановится, только если GUID_TIMEOUT короче), уходя от того места, где цель пропала.` |
| M3 | medium | est-alt-sources | ru, en, uk | fragment, options[3] | The fragment uses `RNGFND1_MAX_CM`, but in ArduPilot 4.7 this parameter is `RNGFND1_MAX` in metres, and the course uses the 4.7 names. Distractor 3 is also self-contradictory: "in millimetres, so the rangefinder sees 1000 m" (1000 mm is 1 m). | `libraries/AP_RangeFinder/AP_RangeFinder_Params.cpp:109-115,198` (`MAX`, units m; upgrade `RNGFND1_MAX_CM=300->RNGFND1_MAX=3.00`); lesson `content/estimation/est-alt-sources.md:118` and `nav-indoor.md:58` use `RNGFND1_MAX` | **fragment EN** (all files, or localised per M7): `# ArduCopter 4.7 survey flight at 60 m AGL`↵`# rangefinder: max range 10 m`↵`EK3_SRC1_POSZ,2`↵`RNGFND1_MAX,10`. **options[3] EN:** `RNGFND1_MAX is in centimetres, so the limit is only 0.1 m` **RU:** `RNGFND1_MAX задан в сантиметрах, поэтому предел — всего 0.1 м` **UK:** `RNGFND1_MAX задано в сантиметрах, тому межа — лише 0.1 м` |
| M4 | medium | ap-safety-fs | ru | options[1] (correct) | RU says "круг (бит 2, значение 2)". The circle is bit 1 (value 2); bit 2 is polygons (value 4). EN ("bit value 2") and UK ("біт зі значенням 2") are correct. | `libraries/AC_Fence/AC_Fence.cpp:63` "0:Max altitude,1:Circle Centered on Home,2:Inclusion/Exclusion…"; lesson `ap-safety-fs.md:54` "бит 1 (2) круг" | **options[1] RU:** `FENCE_TYPE = 1 включает только потолок высоты; круг (бит со значением 2) не включён, радиус не работает` |
| M5 | medium | emb-protocols | ru | options[0] (correct) | RU is shortened to "В 8N1 на байт 10 бит, поэтому ≈ 2.8 мс". It drops "(start and stop)" and "32 × 10 / 115200", which EN and UK both give. | EN: "8N1 spends 10 bits per byte (start and stop), so 32 × 10 / 115200 ≈ 2.8 ms"; UK equivalent | **options[0] RU:** `В 8N1 на байт 10 бит (старт и стоп): 32 × 10 / 115200 ≈ 2.8 мс` (62 chars; ties options 1 and 3, so it is not the unique longest) |
| M6 | medium | el-power-design | uk | options[2] (correct) | UK adds "= 20.2 × 2" and "на 2 А з 6S потрібен імпульсний (buck)", which RU and EN do not have. | RU "LDO рассеивает (U_in − U_out)·I ≈ 40 Вт; здесь нужен buck"; EN "An LDO dissipates (U_in − U_out)·I ≈ 40 W; this needs a buck" | **options[2] UK:** `LDO розсіює (U_in − U_out)·I ≈ 40 Вт; тут потрібен buck` |
| M7 | medium | all 29 | ru, uk | fragment | The fragments' prose and comments are in English in the RU and UK banks. Before this batch, RU and UK fragments were localised: `el-power-design` q7, `inav-setup-scratch` q3, `link-elrs` q8, `mav-routing` q8, `ops-applications` q4 and `per-mapping` q8 all have Russian text in the RU file. Only verbatim tool output stays in English (`bf-filters` q9, `bf-pid` q9, `bf-rates-rc` q3). Russian and Ukrainian readers see English notes such as "Flight time estimate from a student's notebook". | the files listed; the new fragments are byte-identical across ru/en/uk | Replace `fragment` in the RU file (and in the UK file where one exists) with the text in the appendix "Localised fragments" below. Code lines are unchanged; only the prose and comment lines change. |
| L1 | low | bf-failsafe | ru, en, uk | fragment | BF 2025.12 resets `failsafe_procedure` from GPS-RESCUE to DROP unless `feature GPS` is configured and a serial port has the GPS function. The diff therefore makes sense only if the GPS port is still set up. A student who knows this could call the fragment impossible. The OSD line does pin the answer, so this is wording only. | `config/config.c:229-235` (FEATURE_GPS disabled without a GPS serial port), `:349-358` (GPS-RESCUE → DROP_IT) | Insert a line after the first one. **EN:** `# feature GPS and a GPS UART are still set from an earlier build` (RU/UK in the appendix) |
| L2 | low | est-sensors | ru, en, uk | options[0] (correct), explain | "the accelerometer hits ±16 g" is stated as a universal value. The clip limit depends on the sensor: 15.5 g on most, 29.5 g on ICM-20649 and 39.5 g on ADIS. The lesson also says ±16 g, so this is a precision issue only. | `libraries/AP_InertialSensor/AP_InertialSensor_Invensense.cpp:362` (29.5 g), `AP_InertialSensor_ADIS1647x.cpp:140` (39.5 g) | **options[0] EN:** `No: Clip > 0 means the accelerometer hits its range limit (usually ±16 g)` **RU:** `Нет: Clip > 0 — акселерометр упёрся в предел шкалы (обычно ±16 g)` **UK:** `Ні: Clip > 0 — акселерометр уперся в межу шкали (зазвичай ±16 g)`. In explain, replace `(±16 g)` with `(range limit, usually ±16 g)` / `(предел шкалы, обычно ±16 g)` / `(межа шкали, зазвичай ±16 g)`. |

## Appendix: localised fragments (M7, and the fragment parts of C1, M3 and L1)

Lines are separated by `\n` in JSON. EN fragments stay as they are, except for inav-wing (C1), est-alt-sources (M3) and bf-failsafe (L1),
whose new EN text is given in full. A UK fragment is listed only where `i18n/uk/content/quiz/<module>.json` exists.

**bf-blackbox**
- RU: `# diff all (Betaflight 2025.12), F7, гироскоп 8 кГц\nset pid_process_denom = 1\nset blackbox_sample_rate = 1/16`
- UK: `# diff all (Betaflight 2025.12), F7, гіроскоп 8 кГц\nset pid_process_denom = 1\nset blackbox_sample_rate = 1/16`

**bf-rpm-filter** (only the last line changes)
- RU: `# Blackbox: полей eRPM нет, пик моторов на 320 Гц не изменился`
- UK: `# Blackbox: полів eRPM немає, пік моторів на 320 Гц не змінився`

**bf-failsafe**
- EN: `# diff (Betaflight 2025.12), 5" freestyle, no GPS module fitted\n# feature GPS and a GPS UART are still set from an earlier build\nset failsafe_procedure = GPS-RESCUE\nset failsafe_delay = 15\n# OSD before takeoff: arming disabled: GPS`
- RU: `# diff (Betaflight 2025.12), 5" фристайл, GPS-модуль не установлен\n# feature GPS и UART для GPS остались от прошлой сборки\nset failsafe_procedure = GPS-RESCUE\nset failsafe_delay = 15\n# OSD перед взлётом: arming disabled: GPS`
- UK: `# diff (Betaflight 2025.12), 5" фрістайл, GPS-модуль не встановлено\n# feature GPS і UART для GPS лишилися з попередньої збірки\nset failsafe_procedure = GPS-RESCUE\nset failsafe_delay = 15\n# OSD перед зльотом: arming disabled: GPS`

**bf-led-buzzer** (first line only)
- RU: `# diff (Betaflight 2025.12), после добавления LED-ленты`

**bf-modes-osd** (first line only)
- RU: `# diff (Betaflight 2025.12); AUX1 — двухпозиционный тумблер, вниз = 1000 мкс`
- UK: `# diff (Betaflight 2025.12); AUX1 — двопозиційний тумблер, униз = 1000 мкс`

**inav-missions** (first line only)
- RU: `# diff (INAV 9), поле окружено деревьями 20 м, миссии на 8–12 м`
- UK: `# diff (INAV 9), поле оточене деревами 20 м, місії на 8–12 м`

**inav-setup-wing** (first line only)
- RU: `# diff (INAV 9), летающее крыло с двумя элевонами`

**inav-cli-backup**
- RU: `# вставлено в CLI INAV 9 из файла бэкапа\nset nav_rth_altitude = 2500\nset failsafe_procedure = RTH\nset nav_wp_radius = 300\nexit\n# после перезагрузки вернулись старые значения`

**inav-wing** (includes the C1 fix)
- EN: `# INAV 9 flying wing; on the bench the sticks move the elevons the right way\nservo 3 1000 2000 1500 100\nservo 4 1000 2000 1500 100\n# radio: channel reverse turned ON for aileron and elevator\n# bench test in ANGLE: tilt the wing right -> right elevon goes up`
- RU: `# INAV 9, летающее крыло; на столе стики двигают элевоны правильно\nservo 3 1000 2000 1500 100\nservo 4 1000 2000 1500 100\n# пульт: реверс канала включён для элеронов и руля высоты\n# проверка на столе в ANGLE: наклон крыла вправо -> правый элевон идёт вверх`
- UK: `# INAV 9, літаюче крило; на столі стіки рухають елевони правильно\nservo 3 1000 2000 1500 100\nservo 4 1000 2000 1500 100\n# пульт: реверс каналу ввімкнено для елеронів і руля висоти\n# перевірка на столі в ANGLE: нахил крила вправо -> правий елевон іде вгору`

**ap-outputs** (first line only)
- RU: `# ArduCopter, квадро X, часть файла .param`

**ap-safety-fs** (first line only)
- RU: `# геозона ArduCopter из файла .param`
- UK: `# геозона ArduCopter з файлу .param`

**ap-setup-scratch** (first line only)
- RU: `# ArduCopter после настройки; приёмник при потере сигнала: «нет импульсов»`

**px4-outputs-servos** (first line only)
- RU: `# PX4 v1.18, квадрокоптер, параметры выгружены из QGC`

**px4-safety-return** (first line only)
- RU: `# PX4 v1.18, мультикоптер, параметры безопасности`

**px4-setup-scratch** (first line only)
- RU: `# PX4 v1.18, аппарат летает на 6S LiPo`

**f-power**
- RU: `Оценка времени полёта из тетради студента\nC = 1500 мА·ч, средний ток I = 25 А\nt = 0.8 x C / I x 60 = 0.8 x 1500 / 25 x 60 = 2880 мин`
- UK: `Оцінка часу польоту із зошита студента\nC = 1500 мА·год, середній струм I = 25 А\nt = 0.8 x C / I x 60 = 0.8 x 1500 / 25 x 60 = 2880 хв`

**f-electricity-101**
- RU: `Нагрев силового провода АКБ\nI = 40 А, сопротивление провода R = 0.01 Ом\nпадение напряжения U = I x R = 0.4 В\nтепло P = I x R = 0.4 Вт  -> «провод останется холодным»`
- UK: `Нагрівання силового проводу АКБ\nI = 40 А, опір проводу R = 0.01 Ом\nпадіння напруги U = I x R = 0.4 В\nтепло P = I x R = 0.4 Вт  -> «провід лишиться холодним»`

**el-battery-packs**
- RU: `Сборка 4S2P из банок 21700, 3.6 В номинал, 3000 мА·ч каждая\nнапряжение = 4 x 3.6 = 14.4 В\nёмкость    = 4 x 2 x 3000 = 24000 мА·ч\nэнергия    = 14.4 В x 24 А·ч = 345.6 Вт·ч`
- UK: `Збірка 4S2P з банок 21700, 3.6 В номінал, 3000 мА·год кожна\nнапруга = 4 x 3.6 = 14.4 В\nємність = 4 x 2 x 3000 = 24000 мА·год\nенергія = 14.4 В x 24 А·год = 345.6 Вт·год`

**el-power-design**
- RU: `Ветка 5 В для камеры и приёмника, линейный стабилизатор (LDO) от 6S\nU_in = 25.2 В, U_out = 5 В, I = 2 А\nтепло P = U_out x I = 5 x 2 = 10 Вт -> хватит небольшого радиатора`
- UK: `Гілка 5 В для камери й приймача, лінійний стабілізатор (LDO) від 6S\nU_in = 25.2 В, U_out = 5 В, I = 2 А\nтепло P = U_out x I = 5 x 2 = 10 Вт -> вистачить невеликого радіатора`

**rf-link-budget**
- RU: `Планируем дальность больше\nмощность TX 200 мВт -> 400 мВт\n«удвоили мощность = +6 дБ, значит дальность удвоится»`
- UK: `Плануємо більшу дальність\nпотужність TX 200 мВт -> 400 мВт\n«подвоїли потужність = +6 дБ, отже дальність подвоїться»`

**el-measure**
- RU: `Заметка со стола: измерить ток АКБ квадрокоптера\n1. красный щуп в гнездо 10A, чёрный в COM\n2. переключатель на 10A DC\n3. коснуться щупами + и - подключённой АКБ`
- UK: `Нотатка зі столу: виміряти струм АКБ квадрокоптера\n1. червоний щуп у гніздо 10A, чорний у COM\n2. перемикач на 10A DC\n3. торкнутися щупами + і - підключеної АКБ`

**f-starter-kit**
- RU: `Мощность зарядника для одной АКБ током 1C\nАКБ 6S 1300 мА·ч LiPo\nI = 1C = 1.3 А\nP = 1.3 А x 3.7 В = 4.8 Вт -> зарядника на 10 Вт хватит`

**est-gnss**
- RU: `# ArduCopter .param, «более строгая проверка GPS перед армом»\nGPS_HDOP_GOOD,1.4\n# в поле: 3D fix, 17 спутников, HDOP 0.7\n# pre-arm не проходит в Loiter`
- UK: `# ArduCopter .param, «суворіша перевірка GPS перед армом»\nGPS_HDOP_GOOD,1.4\n# у полі: 3D fix, 17 супутників, HDOP 0.7\n# pre-arm не проходить у Loiter`

**est-sensors**
- RU: `Лог ArduPilot, висение, сообщение VIBE\nVibeX 12  VibeY 14  VibeZ 22  (м/с/с)\nClip 37 (счётчик растёт на рывках газа)\nвывод: «все оси ниже 30, вибрации в норме»`
- UK: `Лог ArduPilot, висіння, повідомлення VIBE\nVibeX 12  VibeY 14  VibeZ 22  (м/с/с)\nClip 37 (лічильник росте на ривках газу)\nвисновок: «усі осі нижче 30, вібрації в нормі»`

**est-kalman**
- RU: `Один шаг фильтра Калмана, позиция 1D\nпрогноз: x- = 0 м, P- = 4 м^2\nизмерение: z = 10 м, R = 1 м^2\nK = R / (P- + R) = 0.2\nx = x- + K (z - x-) = 2 м`
- UK: `Один крок фільтра Калмана, позиція 1D\nпрогноз: x- = 0 м, P- = 4 м^2\nвимірювання: z = 10 м, R = 1 м^2\nK = R / (P- + R) = 0.2\nx = x- + K (z - x-) = 2 м`

**est-alt-sources** (includes the M3 fix)
- EN: `# ArduCopter 4.7 survey flight at 60 m AGL\n# rangefinder: max range 10 m\nEK3_SRC1_POSZ,2\nRNGFND1_MAX,10`
- RU: `# ArduCopter 4.7, съёмочный полёт на 60 м над землёй\n# дальномер: максимальная дальность 10 м\nEK3_SRC1_POSZ,2\nRNGFND1_MAX,10`
- UK: `# ArduCopter 4.7, зйомковий політ на 60 м над землею\n# далекомір: максимальна дальність 10 м\nEK3_SRC1_POSZ,2\nRNGFND1_MAX,10`

**comp-mavlink** (first line only)
- RU: `# скрипт companion на том же аппарате (автопилот: system 1, component 1)`
- UK: `# скрипт companion на тому самому апараті (автопілот: system 1, component 1)`

**emb-protocols**
- RU: `Бюджет телеметрии по UART, 8N1 на 115200 бод\nсообщение: 32 байта\nвремя = 32 x 8 / 115200 = 2.2 мс`
- UK: `Бюджет телеметрії через UART, 8N1 на 115200 бод\nповідомлення: 32 байти\nчас = 32 x 8 / 115200 = 2.2 мс`

**per-vision-pipeline** (comments only)
- RU: `# цикл слежения, 10 Гц, скорости GUIDED`; `# цель свежая`; `# цель ненадолго потеряна`; `# держим последнюю уставку` (these replace `# follow loop, 10 Hz, GUIDED velocity setpoints`, `# target fresh`, `# target lost briefly`, `# keep the last setpoint` respectively, with the column alignment kept)

## Items clean (apart from M7)

Firmware facts verified: bf-blackbox (`blackbox.c:2298-2302`, I interval 256 at 8 kHz, P interval 16), bf-rpm-filter (`rpm_filter.c` returns with 0 harmonics without
DShot telemetry; `rpm_filter_harmonics` max 3; eRPM fields need `useDshotTelemetry`), bf-led-buzzer (CLI `resourceCheck()` clears only
same-type duplicates, so MOTOR 4 and LED_STRIP both keep B07), bf-modes-osd (BOXARM 0 / ANGLE 1, ARMSWITCH logic `core.c:467-475`), inav-setup-wing
(`platform_type`, smix speed 0 = no limit `servos.c:458-464`), inav-cli-backup (`cliExit()` "unsaved changes lost" + reboot; no `restore`
command; `nav_wp_radius` 10–10000), ap-outputs (k_motor1..4 = 33..36; FRAME_TYPE 1 = X), ap-setup-scratch (`read_radio()` returns without
failsafe when FS_THR_ENABLE = 0), px4-outputs-servos (Motor 101–112, Servo 201–215), px4-safety-return (NAV_RCL_ACT 6 = Disarm; Disarm is
excluded from the COM_FAIL_ACT_T delayed hold, `framework.cpp:496-500`), f-power, f-electricity-101, el-battery-packs, rf-link-budget,
el-measure, f-starter-kit, est-kalman (K = 0.8, x = 8, P = 0.8), comp-mavlink (MAV_COMP_ID_ONBOARD_COMPUTER = 191 in `minimal.xml:683`).
Arithmetic re-done for every numeric item. No second defensible option found in these 18.

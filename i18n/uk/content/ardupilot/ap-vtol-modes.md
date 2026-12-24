---
id: ap-vtol-modes
title: "Режими та переходи VTOL в ArduPilot"
level: L3
readingTime: 60 хв
firmware: ArduPlane 4.7 (звірено з 4.7.3; лабораторну знято на SITL 4.7.2)
status: published
added: 2026-11-23
tags:
  - QuadPlane
  - VTOL
  - режими
  - перехід
  - Q-assist
  - failsafe
related:
  - ap-vtol-anatomy
  - ap-quadplane
  - ap-setup-plane
  - ap-missions
  - ap-safety-fs
  - aero-wing
  - px4-setup-vtol
  - inav-mixer-vtol
next:
  - ap-tuning
source: i18n/en/content/ardupilot/ap-vtol-modes.md
source_hash: 0e90b4901278
---

## summary
У QuadPlane два набори режимів: Q-режими, де апарат — коптер, і літакові, де він літак, якому підйомні мотори допомагають на малій швидкості. Усе небезпечне відбувається на межі — у переходах, у допомозі Q-assist і на етапах VTOL-посадки, і майже все це прошивка робить сама, за порогами, які ти задав. Модуль розбирає за вихідним кодом ArduPlane 4.7.2 кожен Q-режим і його коптерного двійника, що роблять підйомні мотори в кожному літаковому режимі, перехід уперед за станами `AIRSPEED_WAIT → TIMER → DONE`, зворотний перехід і гальмування, усі тригери Q-assist, команди місії `NAV_VTOL_TAKEOFF`, `NAV_VTOL_LAND`, `DO_VTOL_TRANSITION` та етапи посадки від літакового заходу до торкання, QRTL проти RTL і VTOL-failsafe. Практика — реальні прогони SITL QuadPlane 4.7.2: перехід уперед за 9.2 с і 159 м, циклічний Q-assist у CRUISE, зворотний перехід у QLOITER із набором 19 м, місія з етапом airbrake, відмова датчика швидкості посеред переходу і RTL із переходом у QRTL.

## theory
### Дві групи режимів і межа між ними
Хто веде апарат у кожному режимі — розібрано в `ap-vtol-anatomy`; тут важливий один наслідок. Перемикання тумблера режимів на QuadPlane — це не зміна «характеру», як на коптері, а вибір, **яка половина відповідає за підйомну силу**. У Q-режимі її дають підйомні мотори за будь-якої швидкості. У літаковому — крило, а підйомні мотори вмикаються лише тоді, коли крилу не вистачає швидкості (перехід) або щось пішло не так (Q-assist). У MANUAL, ACRO і TRAINING підйомні мотори 4+1 вимкнено завжди — у цих режимах страховки немає.

Номери режимів ArduPlane 4.7.2 (`mode.h`), які потрібні для `FLTMODE1…6` і в лозі `MODE`:
- MANUAL 0
- FBWA 5
- FBWB 6
- CRUISE 7
- AUTO 10
- RTL 11
- LOITER 12
- TAKEOFF 13
- GUIDED 15
- QSTABILIZE 17
- QHOVER 18
- QLOITER 19
- QLAND 20
- QRTL 21
- QAUTOTUNE 22
- QACRO 23
- LOITER_ALT_QLAND 25

### Q-режими та їхні коптерні двійники
| Q-режим | Двійник в ArduCopter | Газ стіком | Позиція | Арм у режимі | Особливості |
|---|---|---|---|---|---|
| QSTABILIZE (17) | STABILIZE | прямий газ моторів, крива `Q_THROTTLE_EXPO` (0.2) | немає | так | кути стіка обмежено `Q_A_ANGLE_MAX` і літаковими `ROLL_LIMIT_DEG`, `PTCH_LIM_*_DEG`; режим зльоту при поганому GPS |
| QHOVER (18) | ALT_HOLD | вертикальна швидкість: угору `Q_PILOT_SPD_UP` (2.5 м/с), униз `Q_PILOT_SPD_DN` (0 — як угору), прискорення `Q_PILOT_ACCEL_Z` (2.5 м/с²) | немає | так | після арму мотори чекають на газ вище 10 % (`throttle_wait`); при нахилі (крен і тангаж разом) понад подвоєний `Q_A_ANGLE_MAX` віддає керування літаковому контуру для виходу |
| QLOITER (19) | LOITER | як QHOVER | так, `Q_LOIT_*`, `Q_P_NE_*` | так | на вітрі при `Q_FWD_THR_USE` маршовий мотор допомагає тримати точку, ніс не опускається нижче `Q_FWD_PIT_LIM` (3°) |
| QLAND (20) | LAND | немає (крім біта 15 `Q_OPTIONS`) | так | ні | зниження `Q_WP_SPD_DN` (1.5 м/с) до висоти `Q_LAND_FINAL_ALT` + 6 м, потім плавно до `Q_LAND_FINAL_SPD` (0.5 м/с) нижче `Q_LAND_FINAL_ALT` (6 м) |
| QRTL (21) | RTL | немає | так | ні | `Q_RTL_ALT` (15 м), `Q_RTL_ALT_MIN` (10 м); далеко від дому летить як літак і сідає вертикально |
| QAUTOTUNE (22) | AUTOTUNE | як QHOVER | за бібліотекою AutoTune коптера (**не перевірено** для Plane) | так | тюнить `Q_A_RAT_*`, `Q_A_ANG_*`, осі `Q_AUTOTUNE_AXES`; є не в усіх збірках |
| QACRO (23) | ACRO | прямий газ | немає | так | `Q_ACRO_RLL_RATE` 360, `Q_ACRO_PIT_RATE` 180, `Q_ACRO_YAW_RATE` 90 °/с |
| LOITER_ALT_QLAND (25) | — | немає | так | — | літаковий LOITER зі зниженням до `Q_RTL_ALT`, потім QLAND; дія 6 failsafe АКБ |

Арм у QLAND і QRTL заборонено (`_pre_arm_checks` повертає false). Біт 18 `Q_OPTIONS` дозволяє арм лише в Q-режимах (і в AUTO, якщо поточна команда — `NAV_VTOL_TAKEOFF`): захист від зльоту у FBWA з повним газом маршового мотора. У всіх Q-режимах керма працюють разом із моторами: у QACRO — через літаковий контур кутової швидкості ACRO (`mode_acro.run()`), у решті — через `stabilize_roll()`/`stabilize_pitch()`.

### Літакові режими на VTOL: що роблять підйомні мотори
| Режим | Підйомні мотори | Коли вмикаються | Пастка |
|---|---|---|---|
| MANUAL, ACRO, TRAINING | 4+1: вимкнено; tilt-rotor: нахилювані мотори вперед, працюють маршовими | ніколи | немає ні переходу, ні допомоги; із зависання в MANUAL — падіння |
| FBWA, STABILIZE, AUTOTUNE | перехід і Q-assist | швидкість нижче порога, крен поза межами, мала висота | перехід у FBWA біля землі з газом нижче половини — розгону немає, висиш на підйомних моторах |
| FBWB, CRUISE | перехід і Q-assist | те саме | стік газу задає повітряну швидкість: у нуль — `AIRSPEED_MIN`; якщо `Q_ASSIST_SPEED` вище, допомога вмикається циклічно (крок 2 практики) |
| AUTO | за командами місії | `NAV_VTOL_*` — VTOL повністю; точки — літак із переходом | `NAV_TAKEOFF` і `NAV_LAND` на QuadPlane виконуються як VTOL, якщо не задано біти 1 і 2 `Q_OPTIONS` |
| RTL | перехід і Q-assist; біля дому — QRTL за `Q_RTL_MODE` | див. розділ про QRTL | при `Q_RTL_MODE = 0` біля дому літак кружляє, а не сідає |
| LOITER, CIRCLE, TAKEOFF, GUIDED | перехід і Q-assist | те саме | `Q_GUIDED_MODE = 1` — після прибуття в точку GUIDED зависає у VTOL |

Допомога в літакових режимах узагалі можлива, лише якщо ввімкнення підйомних моторів безпечне: автоматичний газ не придушено, або газ стіка більший за нуль, або апарат летить (`VTOL_Assist::should_assist()`). На землі з газом у нуль вони не запустяться самі.

### Перехід уперед крок за кроком
Перехід уперед починається, коли ти (або місія) перемикаєшся з Q-режиму в літаковий режим, крім MANUAL, ACRO і TRAINING. Логіка — `SLT_Transition::update()` у `quadplane.cpp`, три стани, вони ж пишуться в лог як `QTUN.Trn`:

1. **AIRSPEED_WAIT (Trn = 0).** Повідомлення «Transition started airspeed X». Підйомні мотори тримають висоту як у зависанні (`hold_hover`), маршовий мотор розганяє апарат. TECS на цей час перемкнуто на синтетичну швидкість, інтегратори крену і тангажа крила скидаються кожного циклу — вони ще нічого не вирішують. Біт 0 `Q_OPTIONS` (Level Transition) забороняє набір висоти підйомними моторами 4+1 і тримає крила в `LEVEL_ROLL_LIMIT`. У tilt-rotor мотори в цій фазі нахиляються не далі за `Q_TILT_MAX` (45°) зі швидкістю `Q_TILT_RATE_DN` (типово 0 — тоді береться `Q_TILT_RATE_UP`, 40 °/с).
2. **Перехід у TIMER.** Умова (дослівно з коду): `have_airspeed && aspeed > AIRSPEED_MIN && !assisted_flight`. Останній складник важливий: доки швидкість нижча за `Q_ASSIST_SPEED`, Q-assist вважає, що допомога потрібна, і вийти з AIRSPEED_WAIT не можна. Отже, **перехід закінчується на більшому з `AIRSPEED_MIN` і `Q_ASSIST_SPEED`** — документація пише те саме: «AIRSPEED_MIN, or Q_ASSIST_SPEED if that is higher». Повідомлення «Transition airspeed reached X».
3. **TIMER (Trn = 1).** Газ підйомних моторів зменшується лінійно від останнього значення до 0 (не нижче 1 %) за `Q_TRANSITION_MS` (5000 мс, обмежено 500…30000), частка змішування газу коптера — з 0.5 до 0. Tilt-rotor у цей час довертає мотори вперед повністю. Кінець — коли минуло `Q_TRANSITION_MS` **і** нахилу досягнуто: «Transition done», `Trn = 2`, підйомні мотори вимикаються (`SHUT_DOWN`).

`Q_TRANSITION_MS` — це не таймаут і не «час без датчика швидкості»: опис параметра в 4.7.2 — «Transition time in milliseconds after minimum airspeed is reached». Таймаут переходу — окремий `Q_TRANS_FAIL` (с, типово 0 — без обмеження): якщо AIRSPEED_WAIT триває довше, «Transition failed, exceeded time limit», і режим змінюється за `Q_TRANS_FAIL_ACT`: 0 — QLAND (типово), 1 — QRTL, −1 — лише попередження. Біт 19 `Q_OPTIONS` замість цього завершує перехід примусово — але лише у tilt-rotor і лише при шляховій швидкості понад половину `AIRSPEED_MIN`.

**Звідки швидкість.** `have_airspeed` дає `AP_AHRS::airspeed_EAS()`: при `ARSPD_USE = 1` і справному датчику — датчик (якщо `AHRS_WIND_MAX` > 0, його покази обмежено коридором «шляхова швидкість ± `AHRS_WIND_MAX`»); без датчика — синтетична швидкість «шляхова швидкість мінус вітер». Вітер для неї EKF3 дає, лише доки апарат «летить уперед»: на переході та при Q-assist ArduPlane знімає цей прапорець (`Plane::update_fly_forward()`), EKF3 перестає оцінювати вітер (без `EK3_DRAG_*`), і AHRS бере оцінку DCM за GPS. Без GPS і без датчика оцінки немає взагалі, і перехід **ніколи** не вийде з AIRSPEED_WAIT: підйомні мотори триматимуть апарат, доки не скінчиться батарея або не спрацює `Q_TRANS_FAIL`. Біт 12 `Q_OPTIONS` забороняє допомогу за швидкістю, коли швидкість синтетична.

{{lesson:ap-ahrs-choice|На переході EKF3 має довіряти датчику швидкості та своїй оцінці вітру — розберися, коли він їх відкидає і що тоді бачить Q_ASSIST_SPEED.}}

**Tailsitter** закінчує перехід уперед не за швидкістю, а за кутом: тангаж більший за `Q_TAILSIT_ANGLE` (45°), або крен більший за max(45°, `ROLL_LIMIT_DEG` + 5°) — «Transition FW done, roll error», або за таймаутом 1.5 × (кут + початковий тангаж) / `Q_TAILSIT_RAT_FW` — «Transition FW done, timeout» (`tailsitter.cpp`). Типове значення `Q_TAILSIT_RAT_FW` у таблиці параметрів — 50 °/с, але якщо ти його не задавав, при ввімкненні tailsitter прошивка один раз записує `Q_TAILSIT_ANGLE` / (`Q_TRANSITION_MS` / 2000) — за типових значень 45 / 2.5 = 18 °/с; перевір фактичне значення у списку параметрів.

**Реальні числа SITL 4.7.2** (модель `quadplane`, крок 1 практики): FBWA з повним газом на висоті 62 м; швидкість 18.3 м/с через 4.2 с, «Transition done» ще через 5.0 с, загалом 9.2 с і 159 м по землі; швидкість на кінець — 28 м/с. Розгін до порога — близько 35 м.

{{diagram:chart-vtol-forward-transition|SITL 4.7.2: поріг закінчення розгону — не AIRSPEED_MIN 13 м/с, а Q_ASSIST_SPEED 18 м/с (4.2 с); підйомні мотори скидають газ ще на розгоні, коли крило починає нести, а після порога таймер Q_TRANSITION_MS = 5 с доводить їх до вимкнення — загалом 9.2 с і 159 м.}}

### Зворотний перехід і гальмування
**З літакового режиму в Q-режим тумблером.** Підйомні мотори вмикаються одразу, маршовий газ іде в нуль, і коптерний контур починає гальмувати нахилом носа вгору. Наскільки різко — вирішують `Q_A_ANGLE_MAX` (30°) і `Q_BACKTRANS_MS` (3000 мс): у літаків з окремими підйомними моторами (SLT) і tilt-rotor межа тангажа в режимах із керуванням позицією росте від останнього літакового тангажа (не нижче 0) до min(`Q_A_ANGLE_MAX`, `PTCH_LIM_MAX_DEG`) за цей час (`SLT_Transition::set_VTOL_roll_pitch_limit()`). Заводське `PTCH_LIM_MAX_DEG` — 20°, у `quadplane.parm` SITL — 30°. У SITL із CRUISE 28 м/с у QLOITER: тангаж за 3.6 с виріс до 29.5° (максимум 29.7°), апарат зупинився за 6.1 с і 91 м — і **набрав 19 м висоти**: крило на швидкості далі несе, а ніс піднято. Звідси правило: зворотний перехід тумблером — лише із запасом висоти зверху (стеля зони, хмарність) і не на швидкості, вищій за крейсерську.

**У місії та у QRTL — планове гальмування.** Тут прошивка заздалегідь рахує дистанцію зупинки (`QuadPlane::stopping_distance_m()`):

d_зуп = V² / (2 · `Q_TRANS_DECEL`), `Q_TRANS_DECEL` = 2 м/с² типово (0.2…5).

Етап airbrake починається, коли до точки лишається d_зуп + 2·V (двосекундний запас на розкручування моторів). Приклад SITL: V = 19.2 м/с → 19.2² / 4 + 2 · 19.2 = 92.2 + 38.4 = 130.6 м; у лозі — «VTOL airbrake v=19.2 d=130 sd=130». Той самий `Q_TRANS_DECEL` задає цільову швидкість зближення на наступному етапі: V_ціль = √(2 · `Q_TRANS_DECEL` · d).

Arming-перевірка «VTOL land too short, min X m»: якщо `NAV_VTOL_LAND` (або `NAV_LAND`) стоїть одразу після `NAV_WAYPOINT` ближче ніж 0.75 · V² / (2 · `Q_TRANS_DECEL`), де V — `TECS_LAND_ARSPD` або, якщо його не задано, `AIRSPEED_CRUISE`. Для SITL (25 м/с, 2 м/с²) це 117 м.

У tailsitter зворотний перехід теж за кутом: `Q_TAILSIT_ANG_VT` (0 — брати `Q_TAILSIT_ANGLE`) і швидкість `Q_TAILSIT_RAT_VT` (50 °/с).

### Q-assist: коли підйомні мотори втручаються самі
Q-assist (`VTOL_Assist::should_assist()`) вмикає підйомні мотори в літаковому режимі без зміни режиму — у цьому головна відмінність від quad-chute PX4 (`px4-setup-vtol`). Тригерів три плюс примусовий:

| Тригер | Параметр (типово) | Умова в коді | Затримка | Повідомлення |
|---|---|---|---|---|
| швидкість | `Q_ASSIST_SPEED` (0 — арм заборонено; −1 — лише переходи) | швидкість є і нижча за поріг | **немає**, одразу | лише «Transition started airspeed X» (його друкує будь-який тригер) |
| висота | `Q_ASSIST_ALT` (0 — вимк.), м над землею (далекомір, якщо в бітовій масці `RNGFND_LANDING` стоїть біт 0 All або біт 2 Assist; рельєф при `TERRAIN_FOLLOW = 1`; інакше над домом) | нижче порога | `Q_ASSIST_DELAY` (0.5 с) | «Alt assist X m» |
| кут | `Q_ASSIST_ANGLE` (30°) | крен або тангаж вийшли за літакові межі більше ніж на 5° **і** похибка кута більша за `Q_ASSIST_ANGLE` | `Q_ASSIST_DELAY` | «Angle assist r=.. p=..» |
| примусово | тумблер `RCx_OPTION = 82` угорі або біт 7 `Q_OPTIONS` | завжди | — | «QAssist: Force enabled» |

Усе це вимикається, якщо `Q_ASSIST_SPEED ≤ 0` (крім примусового), апарат не заармлено, тумблер 82 унизу («QAssist: Disabled»), на етапі вирівнювання літакової посадки і у tailsitter із кермами без векторної тяги (`Tailsitter::is_control_surface_tailsitter()`). Знімається допомога за висотою і кутом через 2 × `Q_ASSIST_DELAY` після того, як умова зникла. `Q_ASSIST_OPTIONS`: біт 0 забороняє примусове повернення до літакового контуру при крені або тангажі понад 2 × `Q_A_ANGLE_MAX`, біт 1 забороняє виведення зі штопора (кермом напрямку і нейтральним кермом висоти коли підйомні мотори працюють, `output_spin_recovery()`).

{{diagram:vtol-qassist-tree|Q-assist перевіряє по черзі: чи вимкнено його, чи потрібен і чи безпечний запуск моторів, потім швидкість (одразу), висоту і кут (із затримкою Q_ASSIST_DELAY); будь-яка гілка «так» вмикає підйомні мотори без зміни режиму.}}

**Як вибрати `Q_ASSIST_SPEED`.** Документація: на 3 м/с нижче за мінімальну швидкість, на якій ти літаєш, без датчика швидкості — на 5 м/с нижче. Мінімальна швидкість польоту — це `AIRSPEED_MIN` (≥ 1.2 V_s, `aero-wing`). Отже, розумна пара: `AIRSPEED_MIN` = 1.2…1.3 V_s, `Q_ASSIST_SPEED` = `AIRSPEED_MIN` − 3 м/с, але не нижче V_s. Якщо це суперечить (мале V_s, наприклад 9 м/с → `AIRSPEED_MIN` 11, `Q_ASSIST_SPEED` 8 < V_s), бери `Q_ASSIST_SPEED` ≈ V_s і піднімай `AIRSPEED_MIN`. Вище за `AIRSPEED_MIN` ставити не можна: FBWB і CRUISE на нульовому газі тримають саме `AIRSPEED_MIN`, і допомога вмикатиметься й вимикатиметься нескінченно, витрачаючи батарею (крок 2 практики).

### VTOL у місії
| Команда | ID | Що робить | Важливі поля і біти |
|---|---|---|---|
| `NAV_VTOL_TAKEOFF` | 84 | вертикальний зліт до висоти точки | біт 3 `Q_OPTIONS`: висота в системі координат команди, а не над поточним місцем; `Q_TKOFF_FAIL_SCL` — QLAND, якщо зліт затягнувся; `Q_TKOFF_ARSP_LIM` — QLAND при сильному вітрі |
| `NAV_TAKEOFF` | 22 | на QuadPlane — як `NAV_VTOL_TAKEOFF` | біт 1 `Q_OPTIONS` — дозволити літаковий зліт |
| `NAV_WAYPOINT` | 16 | літаковий політ; якщо до цього було зависання — перехід уперед | — |
| `DO_VTOL_TRANSITION` | 3000 | param1 = 3 (MC) — далі точки як коптер; 4 (FW) — як літак | працює лише в AUTO: «VTOL transition only in AUTO» |
| `NAV_VTOL_LAND` | 85 | VTOL-посадка в точці | param1 = 1 — літакова спіраль перед заходом; біт 4 `Q_OPTIONS` — спіраль завжди |
| `NAV_LAND` | 21 | на QuadPlane — як `NAV_VTOL_LAND` | біт 2 `Q_OPTIONS` — дозволити літакову посадку |

**Етапи VTOL-посадки** — стан `poscontrol` у `quadplane.cpp`, пишеться в лог `QPOS.State` і повідомленнями:

1. **APPROACH** («VTOL approach d=…»): літакова навігація L1 і TECS до точки посадки; цільова швидкість плавно знижується з `AIRSPEED_CRUISE` (більше ніж 60 с до точки гальмування) до швидкості заходу (менше ніж 20 с) — `TECS_LAND_ARSPD` або, якщо його не задано (−1), (`AIRSPEED_CRUISE` + `AIRSPEED_MIN`) / 2; у SITL (25 + 13) / 2 = 19 м/с (`QuadPlane::get_land_airspeed_ms()`).
2. **AIRBRAKE** («VTOL airbrake v d sd»): з дистанції d_зуп + 2V підйомні мотори розкручуються як повітряне гальмо, ніс не опускається нижче горизонту; мінімум 1 с. Tailsitter цей етап пропускає.
3. **POSITION1** («VTOL position1 …»): коптерний контур позиції гальмує до точки за профілем √(2·`Q_TRANS_DECEL`·d). Вхід з AIRBRAKE — коли швидкість нижча за max(`AIRSPEED_MIN` − 2, `Q_ASSIST_SPEED`), або зближення йде не туди, надто швидко чи повільно, або похибка кута більша за 10°. «VTOL Overshoot» — точку проскочили, апарат повертається.
4. **POSITION2** («VTOL position2 started»): ближче ніж 10 м і повільніше ніж 9 м/с — точне наведення.
5. **LAND_DESCEND** («Land descend started»): зниження 1.5 м/с.
6. **LAND_FINAL** («Land final started»): нижче `Q_LAND_FINAL_ALT` (6 м) — 0.5 м/с, потім «Land complete».

Біт 16 `Q_OPTIONS` вимикає APPROACH і AIRBRAKE (одразу POSITION1); `Q_APPROACH_DIST` — якщо до точки ближче за цю дистанцію, APPROACH і AIRBRAKE пропускаються, одразу POSITION1; якщо в момент початку посадки до точки менше ніж 1.5 × d_зуп(`AIRSPEED_CRUISE`), захід теж пропускається — одразу airbrake. Біт 17 дозволяє пілотові зсувати точку стіками на зниженні.

**Спіраль** (param1 = 1) додає перед цим етапи `VTOLApproach` з `commands_logic.cpp`: LOITER_TO_ALT — коло радіусом `Q_FW_LND_APR_RAD` (0 — `WP_LOITER_RAD`) навколо точки до її висоти → вибір курсу заходу проти вітру («Selected an approach path of …») → ENSURE_RADIUS → WAIT_FOR_BREAKOUT (вихід із кола) → APPROACH_LINE («Starting VTOL land approach path») → звичайна VTOL-посадка. Перехід до посадки — коли пройдено точку d_зуп до цілі по лінії заходу. Якщо радіус кола менший за d_зуп, апарат виходить на лінію вже ближче за дистанцію зупинки і проскакує точку — у SITL із `WP_LOITER_RAD` 60 м і 25 м/с: «VTOL airbrake v=25.6 d=62 sd=164», потім «VTOL Overshoot» і 34 с повернення. Звідси правило курсу (висновок цього модуля з коду і прогону, в документації ArduPilot не сформульовано): `Q_FW_LND_APR_RAD` ≥ V² / (2·`Q_TRANS_DECEL`) на швидкості, з якою апарат кружляє перед заходом (у прогоні — крейсерські 25 м/с).

{{diagram:vtol-landing-stages|VTOL-посадка в місії — ланцюжок літакових і коптерних етапів: L1 і TECS до дистанції зупинки, airbrake підйомними моторами, потім позиційний контур коптера; числа — з прогону SITL 4.7.2 при 19.2 м/с і Q_TRANS_DECEL = 2.}}

### QRTL проти RTL
`Q_RTL_MODE` (типово 0):

| Значення | Що робить RTL | Коли обирати |
|---|---|---|
| 0 | літаковий RTL: коло над домом на `RTL_ALTITUDE`, без посадки | лише з `RTL_AUTOLAND` і посадковою послідовністю в місії |
| 1 | літаком до дому, потім QRTL, коли до дому менше ніж max(`RTL_RADIUS` або `WP_LOITER_RAD`, d_зуп) | основний варіант для VTOL |
| 2 | літаком до дому, коло радіусом `Q_FW_LND_APR_RAD` зі зниженням до `Q_RTL_ALT`, захід проти вітру, потім QRTL | посадка у вітер на обмеженому майданчику |
| 3 | будь-який RTL одразу стає QRTL | короткі польоти поруч із домом |

QRTL сам по собі: якщо підйомні мотори вже працюють, апарат спочатку піднімається в зависанні по «конусу» до max(`Q_RTL_ALT` · d / max(R, d), `Q_RTL_ALT_MIN`), де R = 1.5 × max(`WP_LOITER_RAD`, `RTL_RADIUS`), а `Q_RTL_ALT_MIN` прошивка обмежує діапазоном від `Q_LAND_FINAL_ALT` до `Q_RTL_ALT` (далі за R — до повного `Q_RTL_ALT`); якщо до дому менше ніж R, він повертається в зависанні на поточній висоті (не вище за `Q_RTL_ALT`). Приклад: `WP_LOITER_RAD` 60 м → радіус 90 м; за 50 м від дому ціль max(15 · 50 / 90, 10) = max(8.3, 10) = 10 м. Далі — летить літаком з етапами посадки з попереднього розділу. RTL іде до найближчої точки збору (rally), якщо вона є. Арм заборонено, якщо `Q_RTL_MODE` ≠ 0 і водночас `RTL_AUTOLAND` ≠ 0.

У SITL `Q_RTL_MODE = 1`, RTL із ~700 м на 25 м/с: «MODE QRTL» і одразу «VTOL airbrake v=25.2 d=158 sd=158» — перемикання сталося на дистанції зупинки 25.2² / 4 = 158.8 м, бо вона більша за радіус 60 м; торкання через 40 с, «Land complete» через 46 с, 0.0 м від дому.

### VTOL-failsafe
| Подія | Режим у момент події | Що робить ArduPlane 4.7.2 |
|---|---|---|
| втрата RC (короткий і довгий) | QSTABILIZE, QHOVER, QLOITER, QACRO, QAUTOTUNE | QLAND; біт 5 `Q_OPTIONS` — QRTL; біт 20 — RTL (перебиває біт 5) |
| втрата RC | QLAND, QRTL, LOITER_ALT_QLAND | без зміни |
| втрата RC, довгий | AUTO на `NAV_VTOL_TAKEOFF` | QLAND |
| втрата RC | AUTO на етапі посадки (зокрема VTOL) | без зміни (`failsafe_in_landing_sequence()`) |
| втрата RC | FBWA, FBWB, CRUISE (зокрема посеред переходу) | за таблицями `FS_SHORT_ACTN`/`FS_LONG_ACTN` з `ap-setup-plane`: CIRCLE, потім RTL; підйомні мотори допомагають за Q-assist |
| АКБ | будь-який | `BATT_FS_*_ACT`: 4 — QLAND, 6 — LOITER_ALT_QLAND (із Q-режиму — одразу QLAND); ці дві дії перемикають режим одразу, зокрема посеред AUTO-посадки — апарат сяде на місці; перевірку «вже сідаємо» роблять лише дії 1 RTL, 2 Land і 7 AUTOLAND або RTL |
| EKF | Q-режим із позицією, AUTO у VTOL | AUTO у VTOL → QLAND; пілотський Q-режим із позицією → QHOVER; літакові режими — без зміни |
| затягнутий перехід | AIRSPEED_WAIT довше за `Q_TRANS_FAIL` — зокрема безперервний Q-assist на крейсері | `Q_TRANS_FAIL_ACT`: 0 QLAND, 1 QRTL, −1 попередження |
| втрата тяги підйомних моторів | VTOL | «Potential VTOL Thrust Loss», міксер перестає розраховувати на мотор, що відмовив; `Q_THRST_LOSS_OPT` = 0 — детектор працює всюди, біт 0 — вимкнено, біт 1 — лише в Q-режимах |

**Відмова датчика швидкості посеред переходу.** Небезпечний випадок — датчик бреше правдоподібно: показує 2–3 м/с при реальних 25 (забита трубка). Перехід не виходить з AIRSPEED_WAIT, підйомні мотори далі працюють на швидкості, де вони вже не потрібні, Q-assist за швидкістю вважає, що апарат на межі звалювання. У SITL (`SIM_ARSPD_FAIL = 3`, `Q_TRANS_FAIL = 8`): за 8 с шляхова швидкість виросла до 27.6 м/с, «Transition failed, exceeded time limit», QLAND — із гальмуванням, набором 20 м і посадкою. При `Q_TRANS_FAIL = 0` (типово) таймауту немає взагалі — апарат так і летить, «підтримуваний» підйомними моторами, доки не сяде батарея. Захист датчика `ARSPD_OPTIONS` біт 0 (вимкнути датчик, якщо він неправдоподібний) дивиться на розбіжність зі швидкістю GPS понад `ARSPD_WIND_MAX` (типово 0 — вимкнено, `ap-setup-plane`) і на узгодженість з EKF3 (біт 3, `ARSPD_WIND_GATE` = 5); у прогоні з типовими значеннями за 8 с він не спрацював. Другий прогін з `ARSPD_WIND_MAX = 10` і `Q_TRANS_FAIL = 0`: «Airspeed 1 warning 10.7m/s air to gnd speed diff» через 3.1 с, «Airspeed sensor 1 failure. Disabling» через 9.3 с (`ARSPD_USE` став 0) — але перехід не завершився і за наступні 20 с польоту на 30 м/с, підйомні мотори так і працювали. Чому синтетична швидкість не підхопила перехід, видно в лозі цього прогону: на переході EKF3 вітер не оцінює (`XKF2.VWN = VWE = 0`, див. «Звідки швидкість»), AHRS бере оцінку DCM, а DCM встиг «вивчити» за хибним датчиком вітер 18.4 м/с (`DCM.VWN`) — і синтетична швидкість після вимкнення датчика стала 10.8…12.3 м/с (`CTUN.As`, `DCM.SAs`) при шляховій 30 м/с, нижче і за `AIRSPEED_MIN` 13, і за `Q_ASSIST_SPEED` 18.

Звідси правило курсу (висновок із коду і прогонів, у документації ArduPilot числа немає): `Q_TRANS_FAIL` став завжди — приблизно вдвічі більше за час переходу до порога швидкості з логу (у SITL 4.2 с → 8–10 с, діапазон параметра 0…20 с). Але таймер рахує **будь-яке** безперервне перебування в AIRSPEED_WAIT, а Q-assist на крейсері теж переводить перехід в AIRSPEED_WAIT: прогін SITL з `Q_ASSIST_ALT = 120` на висоті 77 м у FBWA на 30 м/с і `Q_TRANS_FAIL = 5` — «Alt assist 76.6m», «Transition started airspeed 30.1» і рівно через 5.0 с «Transition failed, exceeded time limit» і QLAND посеред крейсера. Тому `Q_TRANS_FAIL` має бути більшим і за найдовший очікуваний епізод допомоги (низький прохід із `Q_ASSIST_ALT`), а з постійною примусовою допомогою (біт 7 `Q_OPTIONS` або тумблер 82 угорі) він за кодом спрацює в кожному польоті (**не перевірено** в SITL). `ARSPD_WIND_MAX` задавай заради попередження і вимкнення датчика, але не розраховуй, що воно врятує перехід.

Якщо ж датчик показує надто **багато** (трубка в потоці від підйомних гвинтів), перехід закінчиться передчасно, підйомні мотори згаснуть на швидкості, нижчій за звалювання, і Q-assist (якщо `Q_ASSIST_SPEED` налаштовано за тим самим датчиком) не ввімкнеться. Це сценарій «клювок одразу після Transition done» — місце трубки за `ap-plane-tuning`.

### Який режим у якій фазі польоту
| Фаза | Режим | Чому | Чого не робити |
|---|---|---|---|
| перший зліт, тюнінг зависання | QSTABILIZE, потім QHOVER | немає залежності від GPS та EKF-позиції | QLOITER до перевірки компаса |
| звичайний ручний зліт | QHOVER або QLOITER | висота тримається сама | FBWA із землі — висіти на переході біля землі |
| автоматичний зліт | AUTO з `NAV_VTOL_TAKEOFF` | `Q_TKOFF_FAIL_SCL`, `Q_TKOFF_ARSP_LIM` захищають | `NAV_TAKEOFF` із бітом 1 без літакового шасі |
| перехід уперед руками | FBWA, газ > 50 %, на висоті ≥ 60 м (`ap-quadplane`) | керма і газ під контролем пілота | FBWB/CRUISE з газом у нуль; MANUAL — немає страховки |
| крейсер | FBWA, CRUISE, AUTO | крило, підйомні мотори стоять | тримати `Q_ASSIST_SPEED` вище за крейсерську мінімальну |
| повернення | RTL з `Q_RTL_MODE` = 1 або 2 | літаком швидко, сяде сам | `Q_RTL_MODE = 0` без `RTL_AUTOLAND` — вічне коло |
| посадка руками | QHOVER або QLOITER з висоти ≥ 30 м, потім QLAND | зворотний перехід із запасом висоти | Q-режим на великій швидкості біля стелі зони — набере 15–20 м |
| посадка автоматично | AUTO з `NAV_VTOL_LAND` або QRTL | етапи airbrake і POSITION1 розраховано за `Q_TRANS_DECEL` | `NAV_VTOL_LAND` ближче ніж 0.75·d_зуп після точки |
| щось пішло не так на крейсері | QHOVER (якщо не впевнений в EKF) або QLOITER | коптер тримає за будь-якої швидкості | MANUAL заради «прямого керування» |

### Місце в системі

- **Отримує:** межу «хто керує в якому режимі» та адресу симптому (`ap-vtol-anatomy`); V_s і `AIRSPEED_MIN` (`aero-wing`, `ap-setup-plane`); таблиці RC-failsafe крила (`ap-setup-plane`); місію та її команди (`ap-missions`).
- **Віддає:** пороги переходу, `Q_ASSIST_*`, `Q_TRANS_FAIL`, `Q_RTL_MODE` та опорні числа першого переходу з SITL — у bring-up і перший політ (`ap-quadplane`); `QTUN.Trn`, `QTUN.Ast`, `QPOS.State` — у розбір логів (`ap-logs`).
- **Якщо помилитися тут:** `Q_ASSIST_SPEED` вище за `AIRSPEED_MIN` → у CRUISE на малому газі підйомні мотори вмикаються циклічно → батарея сідає раніше за розрахунок і спрацьовує її failsafe (`ap-safety-fs`). `Q_TRANS_FAIL = 0` при забитій трубці → перехід не завершується, підйомні мотори тягнуть увесь політ (`ap-quadplane`).

## practice
> **Паспорт лабораторної**
> - **Мета:** розібрати прогони SITL QuadPlane: прямий перехід, Q-assist у CRUISE, зворотний перехід, етапи посадки в місії, датчик швидкості, що залип, і QRTL, перевірити формули і потім виконати перехід на залізі
> - **Обладнання та ПЗ:** SITL ArduPlane 4.7.2 (модель quadplane, прискорення 4×), скрипт pymavlink; для заліза — QuadPlane після `ap-quadplane`, лог із `QTUN.Trn`
> - **Вихідні дані:** типові параметри SITL: `AIRSPEED_MIN` 13, `AIRSPEED_CRUISE` 25, `Q_ASSIST_SPEED` 18, `Q_TRANSITION_MS` 5000, `Q_TRANS_DECEL` 2; місія кроку 4
> - **Кроки:** 1–6 — SITL (прямий перехід, Q-assist, зворотний перехід, посадка в місії, відмова датчика швидкості, RTL); перехід на залізо: 1–2 — земля без пропів, 3 — поле (перший перехід), 4 — розбір логу
> - **Очікуваний результат:** поріг, час і дистанція переходу; пояснення циклу Q-assist; набір висоти і шлях гальмування; розрахунок airbrake; час і дія `Q_TRANS_FAIL`; дистанція QRTL
> - **Критерії зарахування:** 18.3 м/с, 9.2 с, 159 ± 10 м; правило `Q_ASSIST_SPEED` < `AIRSPEED_MIN`; 19.5 ± 1 м і 91 ± 5 м; 130.6 проти 130 м; 8 с і QLAND; 158.8 м; на залізі — `Trn = 2` не пізніше за `Q_TRANS_FAIL`, `Q_TRANSITION_MS` ± 0.2 с, швидкість не нижча за `AIRSPEED_MIN`, `QTUN.Ast` = 0 на крейсері, зворотний перехід із запасом не менше ніж 20 м під стелею; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** «перехід триває 5 с» — забуто фазу AIRSPEED_WAIT (4.2 с); airbrake 92 м — забуто добавку 2V; «QLOITER гальмує з `Q_TRANS_DECEL`» — з тумблера гальмування задають `Q_BACKTRANS_MS` і `Q_A_ANGLE_MAX`
> - **Безпека:** SITL — ризиків немає; на залізі лише після впевненого зависання за `ap-quadplane`, пропелери лише на польотному кроці; перед ним `Q_TRANS_FAIL` ≈ 2 × очікуваного часу, `Q_TRANS_FAIL_ACT` 0 або 1, `Q_RTL_MODE` = 1; перший перехід від 60 м, проти вітру, газ > 50 % у FBWA, коридор не менше ніж 200 м, нікого ближче ніж 30 м; немає «Transition airspeed reached» за `Q_TRANS_FAIL` або крен більший за 30° — QHOVER

Усі виводи нижче — реальні прогони SITL ArduPlane 4.7.2 (`./waf plane`, `arduplane --model quadplane --defaults Tools/autotest/default_params/quadplane.parm`, прискорення 4×). Скрипт на pymavlink перемикав режими і давав RC override; час — із `time_boot_ms`, тобто час симулятора. Колонки: режим, повітряна швидкість `asp`, шляхова `gs`, висота `alt`, газ маршового `thr` у %, середній ШІМ підйомних моторів (виходи 5–8) `vtol_pwm`, тангаж. Типові параметри SITL: `AIRSPEED_MIN` 13, `AIRSPEED_CRUISE` 25, `Q_ASSIST_SPEED` 18, `Q_TRANSITION_MS` 5000, `Q_TRANS_DECEL` 2. Ключовий фрагмент сценарію кроків 1–3:

```python
    RC[2] = 2000
    mode("FBWA")
    t_start = S["t"]
    wait_until(lambda: False, 25, sample_every=1.0)
    print("         FBWA forward transition window: %.1f s" % (S["t"] - t_start))
    RC[2] = 1000
    mode("CRUISE")
    wait_until(lambda: False, 40, sample_every=1.0)
```

**Як повторити.** Увесь скрипт лежить у репозиторії курсу, `examples/ap-vtol-modes/vtol_lab.py`; блок вище — шматок його сценарію `transitions` (кроки 1–3). Потрібен pymavlink (`python3 -m pip install pymavlink`; якщо pip відповідає `externally-managed-environment`, спочатку зроби віртуальне оточення, як у `tools-overview`) і твій checkout ArduPilot із зібраним ArduPlane SITL: `./waf configure --board sitl && ./waf plane` у його корені, як в `ap-sitl`. У теці, де лежить `examples/`: `mkdir run-vtol && cd run-vtol`, потім `python3 ../examples/ap-vtol-modes/vtol_lab.py ~/ardupilot transitions`. Запускай `vtol_lab.py` лише із SITL: ніколи не давай йому адресу реального польотного контролера, бо він армить і злітає. Останнє слово вибирає крок:
- `transitions` (кроки 1–3)
- `mission` (крок 4)
- `arspd-fail` і `arspd-control` (крок 5, основний і контрольний прогін)
- `rtl` (крок 6)
Кожен прогін сам піднімає SITL, триває 1–3 хвилини й друкує рядки на кшталт тих, що нижче; час і останні цифри від прогону до прогону різні, пороги й перевірки за формулами — ні. `~/ardupilot` — шлях до твого checkout. Ті самі події можна побачити й вручну: з кореня своєї копії ArduPilot запусти `Tools/autotest/sim_vehicle.py -v ArduPlane -f quadplane --speedup 4 --console --map` (він за потреби збере ArduPlane і завантажить `quadplane.parm`). У консолі MAVProxy, коли повідомлення GPS і EKF скажуть, що апарат готовий, `mode qloiter`, `arm throttle` і `rc 3 1800` дають набір висоти, а `rc 3 1500` тримає її близько 60 м. Потім `rc 3 2000` і `mode fbwa` починають перехід кроку 1, а `rc 3 1000` з `mode cruise` дають крок 2. Консоль друкує повідомлення `Transition …` у міру їх появи. Для кроку 5 — `param set SIM_ARSPD_FAIL 3` і `param set Q_TRANS_FAIL 8` (потім поверни `SIM_ARSPD_FAIL` у 0); для кроку 6 — `param set Q_RTL_MODE 1`, потім `mode rtl` далеко від дому. Після польоту `mavlogdump.py --types QTUN,CTUN logs/<найновіший>.BIN` друкує записи `QTUN.Trn` і повітряної швидкості.

### Крок 1. Перехід уперед у FBWA
Зависання в QLOITER на 62 м, газ стіка в максимум, режим FBWA:

```text
  69.73  >>>> set mode FBWA
  69.73  MODE FBWA
  69.73  MSG  Transition started airspeed 0.7   [asp 0.7 gs 0.0 alt 62.5]
  70.73  ---- FBWA       asp   0.6  gs   2.2  alt   62.5  thr  89  vtol_pwm   1705  pitch  -0.1
  71.73  ---- FBWA       asp   6.3  gs   8.2  alt   62.6  thr 100  vtol_pwm   1652  pitch  -0.2
  72.73  ---- FBWA       asp  11.8  gs  13.6  alt   62.8  thr 100  vtol_pwm   1517  pitch  -0.4
  73.83  ---- FBWA       asp  17.1  gs  18.5  alt   62.9  thr 100  vtol_pwm   1248  pitch  -0.7
  73.93  MSG  Transition airspeed reached 18.3   [asp 17.9 gs 19.3 alt 62.9]
  74.73  ---- FBWA       asp  20.5  gs  21.7  alt   63.0  thr 100  vtol_pwm   1172  pitch  -0.6
  76.73  ---- FBWA       asp  25.4  gs  26.1  alt   64.7  thr 100  vtol_pwm   1172  pitch   0.2
  78.83  ---- FBWA       asp  27.9  gs  28.5  alt   67.6  thr 100  vtol_pwm   1172  pitch   0.2
  78.93  MSG  Transition done   [asp 28.1 gs 28.6 alt 67.9]
  79.83  ---- FBWA       asp  28.6  gs  29.2  alt   69.0  thr 100  vtol_pwm   1000  pitch  -0.6
```

Читай так. Поріг — 18.3 м/с, а не `AIRSPEED_MIN` 13: при 13…18 м/с працював Q-assist за швидкістю, і вийти з AIRSPEED_WAIT було не можна. Від «started» до «reached» 4.2 с; середнє прискорення від початку руху (70.23, 0.4 м/с) до 18.5 м/с за 3.6 с — близько 5 м/с². Таймер — рівно 5.0 с (`Q_TRANSITION_MS`). Підйомні мотори падають з 1705 до 1172 ще у фазі розгону (крило починає нести) і в 1000 — після «done»; до порога вони вже близько мінімуму, тому лінійне скидання газу за таймер на ШІМ майже не видно. Інтегрування `gs` за вибірками дає 35 м до порога і 159 м до «done». Висота за перехід виросла на 5 м. Оцінка знизу для планування майданчика: d ≥ V_пор² / (2·a) + V_пор · T, де V_пор = max(`AIRSPEED_MIN`, `Q_ASSIST_SPEED`), T = `Q_TRANSITION_MS`: 18² / (2 · 5) + 18 · 5 = 32.4 + 90 = 122 м. У SITL вийшло 159 м, бо на таймері апарат далі розганявся до 28 м/с, — формула дає нижню межу.

### Крок 2. Q-assist у CRUISE з газом у нуль
З 30 м/с — CRUISE, газ стіка в мінімум (задана швидкість = `AIRSPEED_MIN` 13):

```text
 111.83  ---- CRUISE     asp  18.5  gs  18.6  alt   95.1  thr  24  vtol_pwm   1000  pitch  -0.6
 112.43  MSG  Transition started airspeed 17.9   [asp 18.0 gs 18.1 alt 95.1]
 112.83  ---- CRUISE     asp  17.8  gs  18.1  alt   95.1  thr  45  vtol_pwm   1166  pitch  -2.1
 113.13  MSG  Transition airspeed reached 18.0   [asp 17.9 gs 18.4 alt 94.9]
 118.13  MSG  Transition done   [asp 18.6 gs 18.9 alt 98.7]
 119.83  MSG  Transition started airspeed 17.9   [asp 18.0 gs 18.0 alt 99.7]
 121.13  MSG  Transition airspeed reached 18.0   [asp 17.9 gs 18.5 alt 99.9]
 126.13  MSG  Transition done   [asp 18.9 gs 19.3 alt 102.9]
 128.23  MSG  Transition started airspeed 18.0   [asp 18.1 gs 18.0 alt 103.2]
 129.43  MSG  Transition airspeed reached 18.1   [asp 18.0 gs 18.6 alt 102.3]
 134.43  MSG  Transition done   [asp 19.2 gs 19.6 alt 104.4]
 136.83  MSG  Transition started airspeed 17.9   [asp 18.1 gs 18.0 alt 104.0]
```

Допомога вмикається миттєво при 17.9 м/с (у швидкісного тригера немає затримки), підйомні мотори розганяють апарат вище 18, знову 5 с таймера — і через 1.7–2.4 с усе спочатку: чотири цикли за 25 с. CRUISE чесно тримає задані 13 м/с, Q-assist чесно не дає опуститися нижче 18. Висновок: `Q_ASSIST_SPEED` має бути нижчим за `AIRSPEED_MIN` (у SITL так задано навмисно, на своєму апараті — помилка).

### Крок 3. Зворотний перехід тумблером у QLOITER
З 27.7 м/с у CRUISE — QLOITER:

```text
 149.93  MODE QLOITER
 150.43  ---- QLOITER    asp  27.8  gs  28.1  alt   87.8  thr   0  vtol_pwm   1160  pitch   1.7
 151.53  ---- QLOITER    asp  24.1  gs  22.3  alt   91.6  thr   0  vtol_pwm   1156  pitch  12.7
 152.43  ---- QLOITER    asp  19.3  gs  16.8  alt   96.9  thr   0  vtol_pwm   1161  pitch  21.6
 153.53  ---- QLOITER    asp  13.2  gs  10.6  alt  103.4  thr   0  vtol_pwm   1167  pitch  29.5
 154.93  ---- QLOITER    asp   6.8  gs   6.1  alt  107.3  thr   1  vtol_pwm   1175  pitch  24.5
 156.03  ---- QLOITER    asp   2.7  gs   2.0  alt  105.3  thr  66  vtol_pwm   1779  pitch  18.3
         QLOITER: groundspeed < 1 m/s after 6.3 s
```

Тангаж росте приблизно на 9° за секунду до 29.7° — це обвідна `Q_BACKTRANS_MS` 3000 мс до min(`Q_A_ANGLE_MAX` 30°, `PTCH_LIM_MAX_DEG` 30° з `quadplane.parm`); із заводським `PTCH_LIM_MAX_DEG` 20° межа перших 3 с була б 20°. Гальмування дає крило на великому куті атаки, тому підйомні мотори майже на холостому ходу (1160) до 6 м/с, а висота росте з 87.8 до 107.3 м — на 19.5 м. Шлях — 91 м за 6.1 с (до 2 м/с), тобто в середньому близько 4.2 м/с², удвічі різкіше за `Q_TRANS_DECEL`: тумблером ти не отримуєш планового гальмування місії.

### Крок 4. Місія: етапи посадки і перевірка формули
Місія `NAV_VTOL_TAKEOFF` 40 м → дві точки на 60 м за 800 м від дому → `NAV_VTOL_LAND` удома:

```text
  44.43  MSG  Transition started airspeed 0.4   [asp 0.1 gs 0.0 alt 40.2]
  48.93  MSG  Transition airspeed reached 18.3   [asp 18.0 gs 19.0 alt 42.4]
  53.93  MSG  Transition done   [asp 23.5 gs 23.9 alt 45.0]
  90.43  MSG  Mission: 4 VTOLLand   [asp 25.0 gs 25.3 alt 59.9]
  90.43  MSG  VTOL approach d=859.7   [asp 25.0 gs 25.3 alt 59.9]
 130.03  MSG  VTOL airbrake v=19.2 d=130 sd=130 h=60.2   [asp 18.9 gs 19.2 alt 60.2]
 131.63  MSG  VTOL position1 v=18.0 d=99.8 h=60.3 dc=19.1   [asp 18.0 gs 18.0 alt 60.3]
 139.03  MSG  VTOL position2 started v=6.5 d=9.5 h=60.6   [asp 6.9 gs 6.6 alt 60.6]
 144.33  MSG  Land descend started   [asp 0.2 gs 1.1 alt 60.3]
 183.33  MSG  Land final started   [asp 0.7 gs 0.1 alt 6.0]
 201.13  MSG  Land complete   [asp 0.3 gs 0.0 alt 0.2]
 202.03  landed 0.1 m from home
```

Перевір числа сам: швидкість заходу 19 м/с = (25 + 13) / 2; airbrake з 19.2²/(2·2) + 2·19.2 = 130.6 м — у лозі 130; POSITION1 через 1.6 с, коли повітряна швидкість упала до 18.0 = max(13 − 2, 18); POSITION2 на 9.5 м і 6.5 м/с (умови < 10 м і < 9 м/с); від 60.3 до 6.0 м за 39 с ≈ 1.4 м/с (`Q_WP_SPD_DN` 1.5 з уповільненням біля межі); фінал 6.0 м → торкання за 11.5 с ≈ 0.5 м/с (`Q_LAND_FINAL_SPD`).

### Крок 5. Датчик швидкості застиг на 3 м/с
`SIM_ARSPD_FAIL = 3` (датчик показує 2.6 м/с), `Q_TRANS_FAIL = 8`, із QLOITER на 60 м — FBWA з повним газом:

```text
  64.83  MSG  Transition started airspeed 2.6   [asp 2.6 gs 0.0 alt 60.1]
  68.83  ---- FBWA       asp   2.6  gs  18.1  alt   62.0  thr 100  vtol_pwm   1310  pitch  -0.7
  70.83  ---- FBWA       asp   2.6  gs  24.3  alt   62.7  thr 100  vtol_pwm   1158  pitch  -0.1
  72.83  MODE QLAND
  72.83  MSG  Transition failed, exceeded time limit   [asp 2.6 gs 27.6 alt 65.2]
  76.83  ---- QLAND      asp   2.6  gs   8.9  alt   83.6  thr   0  vtol_pwm   1166  pitch  29.6
  79.43  ---- QLAND      asp   2.6  gs   0.7  alt   81.4  thr  55  vtol_pwm   1711  pitch  14.2
 149.33  MSG  Land complete   [asp 2.6 gs 0.0 alt 0.1]
```

Рівно через 8.0 с після «started» — QLAND. За цей час апарат пролетів 128 м і розігнався до 27.6 м/с по землі, а під час гальмування QLAND піднявся з 65 до 85.8 м. Без `Q_TRANS_FAIL` перший рядок «failed» не з'явився б ніколи. Контрольний прогін з `ARSPD_WIND_MAX = 10` і `Q_TRANS_FAIL = 0`:

```text
  64.73  MSG  Transition started airspeed 2.6   [asp 2.6 gs 0.0 alt 60.2]
  67.83  MSG  Airspeed 1 warning 10.7m/s air to gnd speed diff   [asp 2.6 gs 14.5 alt 61.9]
  74.03  MSG  Airspeed sensor 1 failure. Disabling   [asp 2.6 gs 28.8 alt 67.1]
  94.83  ---- FBWA       asp   2.6  gs  30.7  alt  101.7  thr 100  vtol_pwm   1154  pitch  -0.0
  ARSPD_USE now 0.0
```

Датчик вимкнено, але «Transition airspeed reached» так і не надійшло за 30 с: підйомні мотори працювали весь відрізок. У лозі цього прогону (`.BIN`): `CTUN.As` після «Disabling» — 10.8 м/с і на 94 с 12.3 м/с, `DCM.VWN` = 18.4 м/с, `XKF2.VWN` = 0 — синтетичну швидкість DCM занижено вітром, «вивченим» за хибним датчиком.

### Крок 6. RTL з `Q_RTL_MODE = 1`
Місія відвела апарат на 700+ м, режим RTL на 25 м/с:

```text
  75.23  MODE RTL
 103.83  MODE QRTL
 103.83  MSG  VTOL airbrake v=25.2 d=158 sd=158 h=32.0   [asp 24.9 gs 25.2 alt 32.1]
 104.83  MSG  VTOL position1 v=23.9 d=135.5 h=31.7 dc=19.1   [asp 24.3 gs 24.0 alt 31.6]
 113.43  MSG  VTOL position2 started v=6.8 d=9.9 h=34.7   [asp 7.1 gs 7.0 alt 34.7]
 149.63  MSG  Land complete   [asp 0.7 gs 0.0 alt 0.2]
 150.03  landed 0.0 m from home
```

Перемикання RTL → QRTL на 158 м = 25.2² / 4 = 158.8 м (дистанція зупинки більша за радіус 60 м). Порівняй із кроком 4: на 25 м/с airbrake почався б із 158.8 + 50.4 = 209 м, але QRTL входить в airbrake одразу, бо ближче ніж 1.5 × d_зуп(`AIRSPEED_CRUISE`) = 234 м захід не будується.

### Перехід на реальне залізо
Порядок на реальному апараті — після bring-up і впевненого зависання за `ap-quadplane`, пропелери лише на кроці польоту, майданчик і люди за `f-safety`:

1. На землі, без пропів, заармлений у QSTABILIZE: перемкни FBWA — у лозі з'явиться «Transition started», підйомні мотори далі працюють. MANUAL — у 4+1 вони зупиняються.
2. Перевір параметри до польоту: `Q_ASSIST_SPEED` = `AIRSPEED_MIN` − 3 м/с (не нижче V_s), `Q_TRANS_FAIL` ≈ 2 × очікуваний час до порога (правило курсу) і більше за найдовший епізод Q-assist, `Q_TRANS_FAIL_ACT` = 0 або 1, `ARSPD_WIND_MAX` задано, `Q_RTL_MODE` = 1 і `RTL_AUTOLAND` = 0.
3. Перший перехід — на висоті ≥ 60 м, проти вітру, газ > 50 % у FBWA; план повернення — QHOVER. Вільний прямий коридор не менше ніж 200 м проти вітру, нікого ближче ніж 30 м від нього. QHOVER — якщо «Transition airspeed reached» не з'явилося за `Q_TRANS_FAIL` або крен більший за 30°.
4. Після польоту в лозі: `QTUN.Trn` 0 → 1 → 2, час 0 → 1 і 1 → 2, `ARSP.Airspeed` проти `GPS.Spd` на всьому переході, `QTUN.Ast` поза переходом — нулі.

Критерії для заліза: перехід завершився (`Trn = 2`) не пізніше за `Q_TRANS_FAIL`; час таймера збігся з `Q_TRANSITION_MS` ±0.2 с; після «Transition done» швидкість не опускалася нижче `AIRSPEED_MIN`; на крейсері `QTUN.Ast` = 0; зворотний перехід у QHOVER розпочато із запасом висоти не менше ніж 20 м до стелі.

Самоперевірка: лабораторну виконано, коли (SITL) за кроком 1 визначено поріг 18.3 м/с і причину «не 13», час 4.2 + 5.0 = 9.2 с і шлях 159 ± 10 м; за кроком 2 пояснено цикл і сформульовано правило `Q_ASSIST_SPEED` < `AIRSPEED_MIN`; за кроком 3 виписано набір висоти 19.5 ± 1 м і шлях гальмування 91 ± 5 м; за кроком 4 формула airbrake дала 130.6 м проти 130 у лозі і поріг POSITION1 18 м/с; за кроком 5 названо час 8 с і дію QLAND за `Q_TRANS_FAIL_ACT` = 0; за кроком 6 — 158.8 м. Для заліза — критерії з підрозділу вище.

**Еталон для самоперевірки.** Правильний розбір: перехід у SITL закінчується на max(`AIRSPEED_MIN`, `Q_ASSIST_SPEED`) = 18 м/с; `Q_TRANSITION_MS` — час після порога, а не таймаут; airbrake — V²/(2·`Q_TRANS_DECEL`) + 2V. Типові неправильні результати:
1. «перехід триває 5 с» — забуто фазу AIRSPEED_WAIT (4.2 с), повний час 9.2 с
2. дистанція airbrake 92 м — забуто запас 2V = 38.4 м
3. «QLOITER гальмує за `Q_TRANS_DECEL`» — тумблером гальмування задають `Q_BACKTRANS_MS` і `Q_A_ANGLE_MAX`, а `Q_TRANS_DECEL` — планове в місії та QRTL.

## diagnostics
- **Симптом:** після ввімкнення FBWA підйомні мотори не гаснуть, «Transition airspeed reached» не з'являється
  - Можлива причина: швидкість не досягає max(`AIRSPEED_MIN`, `Q_ASSIST_SPEED`); датчик швидкості застиг або немає ні датчика, ні GPS (немає оцінки швидкості).
  - Що видно в лозі: `QTUN.Trn = 0` увесь час; `ARSP.Airspeed` не росте при зростанні `GPS.Spd`.
  - Що зробити: QHOVER; перевірити трубку і `ARSPD_USE`; задати `Q_TRANS_FAIL` і `ARSPD_WIND_MAX`.
- **Симптом:** крен або «некерований» поворот на самому початку переходу (4+1)
  - Можлива причина: на AIRSPEED_WAIT працюють обидва контури — перевернутий елерон або кермо висоти проявляється лише зараз; маршовий мотор із моментом; набір висоти підйомними моторами.
  - Що зробити: перевірити напрямки керм у FBWA на столі (`ap-setup-plane`); біт 0 `Q_OPTIONS` (Level Transition); перехід із розгоном газом > 50 %.
- **Симптом:** просідання і клювок одразу після «Transition done»
  - Можлива причина: `AIRSPEED_MIN` нижче за 1.2 V_s, або датчик завищує швидкість (трубка в потоці від підйомних гвинтів), або `Q_TRANSITION_MS` надто малий.
  - Що зробити: перерахувати V_s (`aero-wing`), перенести трубку, звірити `ARSP.Airspeed` із `GPS.Spd` на зустрічних галсах; `Q_TRANSITION_MS` збільшити до 5000–8000.
- **Симптом:** на крейсері кожні кілька секунд «Transition started airspeed …»
  - Можлива причина: `Q_ASSIST_SPEED` вище за швидкість, яку режим тримає (CRUISE/FBWB на малому газі тримають `AIRSPEED_MIN`).
  - Що видно в лозі: `QTUN.Ast` із бітом 2 (швидкість).
  - Що зробити: `Q_ASSIST_SPEED` = `AIRSPEED_MIN` − 3 м/с, не нижче V_s.
- **Симптом:** «Angle assist r=… p=…» у звичайному віражі
  - Можлива причина: `ROLL_LIMIT_DEG` менший за реально використовуваний крен (наприклад, в AUTOTUNE), і похибка кута більша за `Q_ASSIST_ANGLE`.
  - Що зробити: узгодити `ROLL_LIMIT_DEG` з віражами; за потреби підняти `Q_ASSIST_ANGLE` або `Q_ASSIST_DELAY`.
- **Симптом:** при перемиканні в QHOVER на крейсері апарат різко задирає ніс і набирає 15–20 м
  - Можлива причина: штатне гальмування крилом: тангаж до `Q_A_ANGLE_MAX` за `Q_BACKTRANS_MS`.
  - Що зробити: переходити на меншій швидкості та із запасом висоти; для плавності — збільшити `Q_BACKTRANS_MS`.
  - Наслідки: вихід за стелю зони або у хмарність.
- **Симптом:** VTOL-посадка в місії проскакує точку («VTOL Overshoot»)
  - Можлива причина: реальне гальмування слабше за `Q_TRANS_DECEL`, попутний вітер або радіус спіралі менший за дистанцію зупинки.
  - Що зробити: зменшити `Q_TRANS_DECEL` (наприклад, 2 → 1.5); `Q_FW_LND_APR_RAD` ≥ V²/(2·`Q_TRANS_DECEL`) (правило курсу); захід проти вітру.
- **Симптом:** арм заборонено «VTOL land too short, min X m»
  - Можлива причина: точка посадки надто близько до попередньої `NAV_WAYPOINT`.
  - Що зробити: відсунути попередню точку далі ніж 0.75·V²/(2·`Q_TRANS_DECEL`) або задати `TECS_LAND_ARSPD` меншим за крейсерську.
- **Симптом:** RTL кружляє над домом і не сідає
  - Можлива причина: `Q_RTL_MODE = 0` і немає `RTL_AUTOLAND` із посадковою послідовністю.
  - Що зробити: `Q_RTL_MODE = 1` (або 2 для заходу проти вітру).

## checklist
- `Q_ASSIST_SPEED` = `AIRSPEED_MIN` − 3 м/с (без датчика — − 5), не нижче V_s і не вище за `AIRSPEED_MIN`
- `Q_TRANS_FAIL` задано (≈ 2 × час до порога — правило курсу — і більше за найдовший епізод Q-assist), `Q_TRANS_FAIL_ACT` обрано, `ARSPD_WIND_MAX` не 0
- Розумію, що `Q_TRANSITION_MS` відлічується після порога швидкості
- `Q_RTL_MODE` = 1 або 2, `RTL_AUTOLAND` = 0
- Біти `Q_OPTIONS` для RC-failsafe в Q-режимах обрано свідомо (типово QLAND)
- `NAV_VTOL_LAND` далі ніж 0.75·d_зуп від попередньої точки; радіус спіралі ≥ d_зуп (правило курсу)
- Зворотний перехід тумблером — лише із запасом висоти 20 м зверху

## references
- ArduPilot 4.7.2 — ArduPlane/quadplane.cpp: SLT_Transition::update(), vtol_position_controller(), stopping_distance_m(), параметри Q_* | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/ArduPlane/quadplane.cpp | primary | A
- ArduPilot 4.7.2 — ArduPlane/VTOL_Assist.cpp: should_assist() | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/ArduPlane/VTOL_Assist.cpp | primary | A
- ArduPilot 4.7.2 — ArduPlane/commands_logic.cpp: verify_landing_vtol_approach() | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/ArduPlane/commands_logic.cpp | primary | A
- ArduPilot 4.7.2 — ArduPlane/mode_rtl.cpp, mode_qrtl.cpp: Q_RTL_MODE, QRTL | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/ArduPlane/mode_qrtl.cpp | primary | A
- ArduPilot 4.7.2 — ArduPlane/events.cpp, ekf_check.cpp: failsafe у Q-режимах | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/ArduPlane/events.cpp | primary | A
- ArduPilot 4.7.2 — ArduPlane/tailsitter.cpp: transition_fw_complete() | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/ArduPlane/tailsitter.cpp | primary | A
- Flying QuadPlane — ArduPilot Plane docs (поріг «AIRSPEED_MIN, or Q_ASSIST_SPEED if that is higher») | https://ardupilot.org/plane/docs/quadplane-flying.html | primary | A
- MAVLink common.xml — MAV_CMD_NAV_VTOL_TAKEOFF (84), MAV_CMD_NAV_VTOL_LAND (85), MAV_CMD_DO_VTOL_TRANSITION (3000) | https://mavlink.io/en/messages/common.html | primary | A

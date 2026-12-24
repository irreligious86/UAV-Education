---
id: ap-vtol-modes
title: "Режимы и переходы VTOL в ArduPilot"
level: L3
readingTime: 60 мин
firmware: ArduPlane 4.7 (сверено с 4.7.3; лабораторная снята на SITL 4.7.2)
status: published
added: 2026-11-23
tags:
  - QuadPlane
  - VTOL
  - режимы
  - переход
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
У QuadPlane два набора режимов: Q-режимы, где аппарат — коптер, и самолётные, где он самолёт, которому подъёмные моторы помогают на малой скорости. Всё опасное происходит на границе — в переходах, в помощи Q-assist и на этапах VTOL-посадки, и почти всё это прошивка делает сама, по порогам, которые ты задал. Модуль разбирает по исходнику ArduPlane 4.7.2 каждый Q-режим и его коптерного двойника, что делают подъёмные моторы в каждом самолётном режиме, переход вперёд по состояниям `AIRSPEED_WAIT → TIMER → DONE`, обратный переход и торможение, все триггеры Q-assist, команды миссии `NAV_VTOL_TAKEOFF`, `NAV_VTOL_LAND`, `DO_VTOL_TRANSITION` и этапы посадки от самолётного захода до касания, QRTL против RTL и VTOL-failsafe. Практика — реальные прогоны SITL QuadPlane 4.7.2: переход вперёд за 9.2 с и 159 м, циклический Q-assist в CRUISE, обратный переход в QLOITER с набором 19 м, миссия с этапом airbrake, отказ датчика скорости посреди перехода и RTL с переходом в QRTL.

## theory
### Две группы режимов и граница между ними
Кто ведёт аппарат в каждом режиме — разобрано в `ap-vtol-anatomy`; здесь важно одно следствие. Переключение тумблера режимов на QuadPlane — это не смена «характера», как на коптере, а выбор, **какая половина отвечает за подъёмную силу**. В Q-режиме её дают подъёмные моторы при любой скорости. В самолётном — крыло, а подъёмные моторы включаются только тогда, когда крылу не хватает скорости (переход) или что-то пошло не так (Q-assist). В MANUAL, ACRO и TRAINING подъёмные моторы 4+1 выключены всегда — в этих режимах страховки нет.

Номера режимов ArduPlane 4.7.2 (`mode.h`), которые нужны для `FLTMODE1…6` и в логе `MODE`:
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

### Q-режимы и их коптерные двойники
| Q-режим | Двойник в ArduCopter | Газ стиком | Позиция | Арм в режиме | Особенности |
|---|---|---|---|---|---|
| QSTABILIZE (17) | STABILIZE | прямой газ моторов, кривая `Q_THROTTLE_EXPO` (0.2) | нет | да | углы стика ограничены `Q_A_ANGLE_MAX` и самолётными `ROLL_LIMIT_DEG`, `PTCH_LIM_*_DEG`; режим взлёта при плохом GPS |
| QHOVER (18) | ALT_HOLD | вертикальная скорость: вверх `Q_PILOT_SPD_UP` (2.5 м/с), вниз `Q_PILOT_SPD_DN` (0 — как вверх), ускорение `Q_PILOT_ACCEL_Z` (2.5 м/с²) | нет | да | после арма моторы ждут газа выше 10 % (`throttle_wait`); при наклоне (крен и тангаж вместе) больше удвоенного `Q_A_ANGLE_MAX` отдаёт управление самолётному контуру для выхода |
| QLOITER (19) | LOITER | как QHOVER | да, `Q_LOIT_*`, `Q_P_NE_*` | да | на ветру при `Q_FWD_THR_USE` маршевый мотор помогает держать точку, нос не опускается ниже `Q_FWD_PIT_LIM` (3°) |
| QLAND (20) | LAND | нет (кроме бита 15 `Q_OPTIONS`) | да | нет | снижение `Q_WP_SPD_DN` (1.5 м/с) до высоты `Q_LAND_FINAL_ALT` + 6 м, затем плавно до `Q_LAND_FINAL_SPD` (0.5 м/с) ниже `Q_LAND_FINAL_ALT` (6 м) |
| QRTL (21) | RTL | нет | да | нет | `Q_RTL_ALT` (15 м), `Q_RTL_ALT_MIN` (10 м); вдали от дома летит как самолёт и садится вертикально |
| QAUTOTUNE (22) | AUTOTUNE | как QHOVER | по библиотеке AutoTune коптера (**не проверено** для Plane) | да | тюнит `Q_A_RAT_*`, `Q_A_ANG_*`, оси `Q_AUTOTUNE_AXES`; есть не во всех сборках |
| QACRO (23) | ACRO | прямой газ | нет | да | `Q_ACRO_RLL_RATE` 360, `Q_ACRO_PIT_RATE` 180, `Q_ACRO_YAW_RATE` 90 °/с |
| LOITER_ALT_QLAND (25) | — | нет | да | — | самолётный LOITER со снижением до `Q_RTL_ALT`, затем QLAND; действие 6 failsafe АКБ |

Арм в QLAND и QRTL запрещён (`_pre_arm_checks` возвращает false). Бит 18 `Q_OPTIONS` разрешает арм только в Q-режимах (и в AUTO, если текущая команда — `NAV_VTOL_TAKEOFF`): защита от взлёта в FBWA с полным газом маршевого мотора. Во всех Q-режимах рули работают вместе с моторами: в QACRO — через самолётный контур угловой скорости ACRO (`mode_acro.run()`), в остальных — через `stabilize_roll()`/`stabilize_pitch()`.

### Самолётные режимы на VTOL: что делают подъёмные моторы
| Режим | Подъёмные моторы | Когда включаются | Ловушка |
|---|---|---|---|
| MANUAL, ACRO, TRAINING | 4+1: выключены; tilt-rotor: наклоняемые моторы вперёд, работают маршевыми | никогда | нет ни перехода, ни помощи; из висения в MANUAL — падение |
| FBWA, STABILIZE, AUTOTUNE | переход и Q-assist | скорость ниже порога, крен вне пределов, низкая высота | переход в FBWA у земли с газом ниже половины — разгона нет, висишь на подъёмных моторах |
| FBWB, CRUISE | переход и Q-assist | то же | стик газа задаёт воздушную скорость: в ноль — `AIRSPEED_MIN`; если `Q_ASSIST_SPEED` выше, помощь включается циклически (шаг 2 практики) |
| AUTO | по командам миссии | `NAV_VTOL_*` — VTOL целиком; точки — самолёт с переходом | `NAV_TAKEOFF` и `NAV_LAND` на QuadPlane выполняются как VTOL, если не заданы биты 1 и 2 `Q_OPTIONS` |
| RTL | переход и Q-assist; у дома — QRTL по `Q_RTL_MODE` | см. раздел о QRTL | при `Q_RTL_MODE = 0` у дома самолёт кружит, а не садится |
| LOITER, CIRCLE, TAKEOFF, GUIDED | переход и Q-assist | то же | `Q_GUIDED_MODE = 1` — по прибытии в точку GUIDED зависает в VTOL |

Помощь в самолётных режимах вообще возможна, только если включение подъёмных моторов безопасно: автоматический газ не подавлен, или газ стика больше нуля, или аппарат летит (`VTOL_Assist::should_assist()`). На земле с газом в ноль они не запустятся сами.

### Переход вперёд шаг за шагом
Переход вперёд начинается, когда ты (или миссия) переключаешься из Q-режима в самолётный режим, кроме MANUAL, ACRO и TRAINING. Логика — `SLT_Transition::update()` в `quadplane.cpp`, три состояния, они же пишутся в лог как `QTUN.Trn`:

1. **AIRSPEED_WAIT (Trn = 0).** Сообщение «Transition started airspeed X». Подъёмные моторы держат высоту как в висении (`hold_hover`), маршевый мотор разгоняет аппарат. TECS на это время переключён на синтетическую скорость, интеграторы крена и тангажа крыла сбрасываются каждый цикл — они ещё ничего не решают. Бит 0 `Q_OPTIONS` (Level Transition) запрещает набор высоты подъёмными моторами 4+1 и держит крылья в `LEVEL_ROLL_LIMIT`. У tilt-rotor моторы в этой фазе наклоняются не дальше `Q_TILT_MAX` (45°) со скоростью `Q_TILT_RATE_DN` (по умолчанию 0 — тогда берётся `Q_TILT_RATE_UP`, 40 °/с).
2. **Переход в TIMER.** Условие (дословно из кода): `have_airspeed && aspeed > AIRSPEED_MIN && !assisted_flight`. Последнее слагаемое важно: пока скорость ниже `Q_ASSIST_SPEED`, Q-assist считает, что помощь нужна, и выйти из AIRSPEED_WAIT нельзя. Значит, **переход заканчивается на большем из `AIRSPEED_MIN` и `Q_ASSIST_SPEED`** — документация пишет то же: «AIRSPEED_MIN, or Q_ASSIST_SPEED if that is higher». Сообщение «Transition airspeed reached X».
3. **TIMER (Trn = 1).** Газ подъёмных моторов уменьшается линейно от последнего значения до 0 (не ниже 1 %) за `Q_TRANSITION_MS` (5000 мс, ограничено 500…30000), доля смешивания газа коптера — с 0.5 до 0. Tilt-rotor в это время доворачивает моторы вперёд полностью. Конец — когда прошло `Q_TRANSITION_MS` **и** наклон достигнут: «Transition done», `Trn = 2`, подъёмные моторы выключаются (`SHUT_DOWN`).

`Q_TRANSITION_MS` — это не таймаут и не «время без датчика скорости»: описание параметра в 4.7.2 — «Transition time in milliseconds after minimum airspeed is reached». Таймаут перехода — отдельный `Q_TRANS_FAIL` (с, по умолчанию 0 — без предела): если AIRSPEED_WAIT длится дольше, «Transition failed, exceeded time limit», и режим меняется по `Q_TRANS_FAIL_ACT`: 0 — QLAND (по умолчанию), 1 — QRTL, −1 — только предупреждение. Бит 19 `Q_OPTIONS` вместо этого завершает переход принудительно — но только у tilt-rotor и только при путевой скорости больше половины `AIRSPEED_MIN`.

**Откуда скорость.** `have_airspeed` даёт `AP_AHRS::airspeed_EAS()`: при `ARSPD_USE = 1` и исправном датчике — датчик (если `AHRS_WIND_MAX` > 0, его показания ограничены коридором «путевая скорость ± `AHRS_WIND_MAX`»); без датчика — синтетическая скорость «путевая скорость минус ветер». Ветер для неё EKF3 даёт, только пока аппарат «летит вперёд»: на переходе и при Q-assist ArduPlane снимает этот флаг (`Plane::update_fly_forward()`), EKF3 перестаёт оценивать ветер (без `EK3_DRAG_*`), и AHRS берёт оценку DCM по GPS. Без GPS и без датчика оценки нет вовсе, и переход **никогда** не выйдет из AIRSPEED_WAIT: подъёмные моторы будут держать аппарат, пока не кончится батарея или не сработает `Q_TRANS_FAIL`. Бит 12 `Q_OPTIONS` запрещает помощь по скорости, когда скорость синтетическая.

{{lesson:ap-ahrs-choice|На переходе EKF3 должен доверять датчику скорости и своей оценке ветра — разберись, когда он их отвергает и что тогда видит Q_ASSIST_SPEED.}}

**Tailsitter** заканчивает переход вперёд не по скорости, а по углу: тангаж больше `Q_TAILSIT_ANGLE` (45°), или крен больше max(45°, `ROLL_LIMIT_DEG` + 5°) — «Transition FW done, roll error», или по таймауту 1.5 × (угол + начальный тангаж) / `Q_TAILSIT_RAT_FW` — «Transition FW done, timeout» (`tailsitter.cpp`). Умолчание `Q_TAILSIT_RAT_FW` в таблице параметров — 50 °/с, но если ты его не задавал, при включении tailsitter прошивка один раз записывает `Q_TAILSIT_ANGLE` / (`Q_TRANSITION_MS` / 2000) — при умолчаниях 45 / 2.5 = 18 °/с; проверь фактическое значение в списке параметров.

**Реальные числа SITL 4.7.2** (модель `quadplane`, шаг 1 практики): FBWA с полным газом на высоте 62 м; скорость 18.3 м/с через 4.2 с, «Transition done» ещё через 5.0 с, всего 9.2 с и 159 м по земле; скорость к концу — 28 м/с. Разгон до порога — около 35 м.

{{diagram:chart-vtol-forward-transition|SITL 4.7.2: порог окончания разгона — не AIRSPEED_MIN 13 м/с, а Q_ASSIST_SPEED 18 м/с (4.2 с); подъёмные моторы сбрасывают газ ещё на разгоне, когда крыло начинает нести, а после порога таймер Q_TRANSITION_MS = 5 с доводит их до выключения — всего 9.2 с и 159 м.}}

### Обратный переход и торможение
**Из самолётного режима в Q-режим тумблером.** Подъёмные моторы включаются сразу, маршевый газ уходит в ноль, и коптерный контур начинает тормозить наклоном носа вверх. Насколько резко — решают `Q_A_ANGLE_MAX` (30°) и `Q_BACKTRANS_MS` (3000 мс): у самолётов с отдельными подъёмными моторами (SLT) и tilt-rotor предел тангажа в режимах с управлением позицией растёт от последнего самолётного тангажа (не ниже 0) до min(`Q_A_ANGLE_MAX`, `PTCH_LIM_MAX_DEG`) за это время (`SLT_Transition::set_VTOL_roll_pitch_limit()`). Заводское `PTCH_LIM_MAX_DEG` — 20°, в `quadplane.parm` SITL — 30°. В SITL из CRUISE 28 м/с в QLOITER: тангаж за 3.6 с вырос до 29.5° (максимум 29.7°), аппарат остановился за 6.1 с и 91 м — и **набрал 19 м высоты**: крыло на скорости продолжает нести, а нос поднят. Отсюда правило: обратный переход тумблером — только с запасом высоты сверху (потолок зоны, облачность) и не на скорости выше крейсерской.

**В миссии и в QRTL — плановое торможение.** Здесь прошивка заранее считает дистанцию остановки (`QuadPlane::stopping_distance_m()`):

d_ост = V² / (2 · `Q_TRANS_DECEL`), `Q_TRANS_DECEL` = 2 м/с² по умолчанию (0.2…5).

Этап airbrake начинается, когда до точки остаётся d_ост + 2·V (двухсекундный запас на раскрутку моторов). Пример SITL: V = 19.2 м/с → 19.2² / 4 + 2 · 19.2 = 92.2 + 38.4 = 130.6 м; в логе — «VTOL airbrake v=19.2 d=130 sd=130». Тот же `Q_TRANS_DECEL` задаёт целевую скорость сближения на следующем этапе: V_цель = √(2 · `Q_TRANS_DECEL` · d).

Arming-проверка «VTOL land too short, min X m»: если `NAV_VTOL_LAND` (или `NAV_LAND`) стоит сразу после `NAV_WAYPOINT` ближе, чем 0.75 · V² / (2 · `Q_TRANS_DECEL`), где V — `TECS_LAND_ARSPD` или, если он не задан, `AIRSPEED_CRUISE`. Для SITL (25 м/с, 2 м/с²) это 117 м.

У tailsitter обратный переход тоже по углу: `Q_TAILSIT_ANG_VT` (0 — брать `Q_TAILSIT_ANGLE`) и скорость `Q_TAILSIT_RAT_VT` (50 °/с).

### Q-assist: когда подъёмные моторы вмешиваются сами
Q-assist (`VTOL_Assist::should_assist()`) включает подъёмные моторы в самолётном режиме без смены режима — в этом главное отличие от quad-chute PX4 (`px4-setup-vtol`). Триггеров три плюс принудительный:

| Триггер | Параметр (по умолчанию) | Условие в коде | Задержка | Сообщение |
|---|---|---|---|---|
| скорость | `Q_ASSIST_SPEED` (0 — арм запрещён; −1 — только переходы) | скорость есть и ниже порога | **нет**, сразу | только «Transition started airspeed X» (его печатает любой триггер) |
| высота | `Q_ASSIST_ALT` (0 — выкл.), м над землёй (дальномер, если в битовой маске `RNGFND_LANDING` стоит бит 0 All или бит 2 Assist; рельеф при `TERRAIN_FOLLOW = 1`; иначе над домом) | ниже порога | `Q_ASSIST_DELAY` (0.5 с) | «Alt assist X m» |
| угол | `Q_ASSIST_ANGLE` (30°) | крен или тангаж вышли за самолётные пределы больше чем на 5° **и** ошибка угла больше `Q_ASSIST_ANGLE` | `Q_ASSIST_DELAY` | «Angle assist r=.. p=..» |
| принудительно | тумблер `RCx_OPTION = 82` вверху или бит 7 `Q_OPTIONS` | всегда | — | «QAssist: Force enabled» |

Всё это отключается, если `Q_ASSIST_SPEED ≤ 0` (кроме принудительного), аппарат не заармлен, тумблер 82 внизу («QAssist: Disabled»), на этапе выравнивания самолётной посадки и у tailsitter с рулями без векторной тяги (`Tailsitter::is_control_surface_tailsitter()`). Снимается помощь по высоте и углу через 2 × `Q_ASSIST_DELAY` после того, как условие ушло. `Q_ASSIST_OPTIONS`: бит 0 запрещает принудительный возврат к самолётному контуру при крене или тангаже больше 2 × `Q_A_ANGLE_MAX`, бит 1 запрещает вывод из штопора (рулём направления и нейтральным рулём высоты при работающих подъёмных моторах, `output_spin_recovery()`).

{{diagram:vtol-qassist-tree|Q-assist проверяет по очереди: выключен ли он, нужен ли и безопасен ли запуск моторов, затем скорость (сразу), высоту и угол (с задержкой Q_ASSIST_DELAY); любая ветка «да» включает подъёмные моторы без смены режима.}}

**Как выбрать `Q_ASSIST_SPEED`.** Документация: на 3 м/с ниже минимальной скорости, на которой ты летаешь, без датчика скорости — на 5 м/с ниже. Минимальная скорость полёта — это `AIRSPEED_MIN` (≥ 1.2 V_s, `aero-wing`). Значит, разумная пара: `AIRSPEED_MIN` = 1.2…1.3 V_s, `Q_ASSIST_SPEED` = `AIRSPEED_MIN` − 3 м/с, но не ниже V_s. Если это противоречит (малое V_s, например 9 м/с → `AIRSPEED_MIN` 11, `Q_ASSIST_SPEED` 8 < V_s), бери `Q_ASSIST_SPEED` ≈ V_s и поднимай `AIRSPEED_MIN`. Выше `AIRSPEED_MIN` ставить нельзя: FBWB и CRUISE на нулевом газе держат именно `AIRSPEED_MIN`, и помощь будет включаться и выключаться бесконечно, тратя батарею (шаг 2 практики).

### VTOL в миссии
| Команда | ID | Что делает | Важные поля и биты |
|---|---|---|---|
| `NAV_VTOL_TAKEOFF` | 84 | вертикальный взлёт до высоты точки | бит 3 `Q_OPTIONS`: высота в системе координат команды, а не над текущим местом; `Q_TKOFF_FAIL_SCL` — QLAND, если взлёт затянулся; `Q_TKOFF_ARSP_LIM` — QLAND при сильном ветре |
| `NAV_TAKEOFF` | 22 | на QuadPlane — как `NAV_VTOL_TAKEOFF` | бит 1 `Q_OPTIONS` — разрешить самолётный взлёт |
| `NAV_WAYPOINT` | 16 | самолётный полёт; если до этого было висение — переход вперёд | — |
| `DO_VTOL_TRANSITION` | 3000 | param1 = 3 (MC) — дальше точки как коптер; 4 (FW) — как самолёт | работает только в AUTO: «VTOL transition only in AUTO» |
| `NAV_VTOL_LAND` | 85 | VTOL-посадка в точке | param1 = 1 — самолётная спираль перед заходом; бит 4 `Q_OPTIONS` — спираль всегда |
| `NAV_LAND` | 21 | на QuadPlane — как `NAV_VTOL_LAND` | бит 2 `Q_OPTIONS` — разрешить самолётную посадку |

**Этапы VTOL-посадки** — состояние `poscontrol` в `quadplane.cpp`, пишется в лог `QPOS.State` и сообщениями:

1. **APPROACH** («VTOL approach d=…»): самолётная навигация L1 и TECS к точке посадки; целевая скорость плавно снижается с `AIRSPEED_CRUISE` (больше 60 с до точки торможения) до скорости захода (меньше 20 с) — `TECS_LAND_ARSPD` или, если он не задан (−1), (`AIRSPEED_CRUISE` + `AIRSPEED_MIN`) / 2; в SITL (25 + 13) / 2 = 19 м/с (`QuadPlane::get_land_airspeed_ms()`).
2. **AIRBRAKE** («VTOL airbrake v d sd»): с дистанции d_ост + 2V подъёмные моторы раскручиваются как воздушный тормоз, нос не опускается ниже горизонта; минимум 1 с. Tailsitter этот этап пропускает.
3. **POSITION1** («VTOL position1 …»): коптерный контур позиции тормозит к точке по профилю √(2·`Q_TRANS_DECEL`·d). Вход из AIRBRAKE — когда скорость ниже max(`AIRSPEED_MIN` − 2, `Q_ASSIST_SPEED`), или сближение идёт не туда, слишком быстро или медленно, или ошибка угла больше 10°. «VTOL Overshoot» — точку проскочили, аппарат возвращается.
4. **POSITION2** («VTOL position2 started»): ближе 10 м и медленнее 9 м/с — точное наведение.
5. **LAND_DESCEND** («Land descend started»): снижение 1.5 м/с.
6. **LAND_FINAL** («Land final started»): ниже `Q_LAND_FINAL_ALT` (6 м) — 0.5 м/с, затем «Land complete».

Бит 16 `Q_OPTIONS` отключает APPROACH и AIRBRAKE (сразу POSITION1); `Q_APPROACH_DIST` — если до точки ближе этой дистанции, APPROACH и AIRBRAKE пропускаются, сразу POSITION1; если в момент начала посадки до точки меньше 1.5 × d_ост(`AIRSPEED_CRUISE`), заход тоже пропускается — сразу airbrake. Бит 17 разрешает пилоту сдвигать точку стиками на снижении.

**Спираль** (param1 = 1) добавляет перед этим этапы `VTOLApproach` из `commands_logic.cpp`: LOITER_TO_ALT — круг радиусом `Q_FW_LND_APR_RAD` (0 — `WP_LOITER_RAD`) вокруг точки до её высоты → выбор курса захода против ветра («Selected an approach path of …») → ENSURE_RADIUS → WAIT_FOR_BREAKOUT (выход с круга) → APPROACH_LINE («Starting VTOL land approach path») → обычная VTOL-посадка. Переход к посадке — когда пройдена точка d_ост до цели по линии захода. Если радиус круга меньше d_ост, аппарат выходит на линию уже ближе дистанции остановки и проскакивает точку — в SITL с `WP_LOITER_RAD` 60 м и 25 м/с: «VTOL airbrake v=25.6 d=62 sd=164», затем «VTOL Overshoot» и 34 с возврата. Отсюда правило курса (вывод этого модуля из кода и прогона, в документации ArduPilot не сформулировано): `Q_FW_LND_APR_RAD` ≥ V² / (2·`Q_TRANS_DECEL`) на скорости, с которой аппарат кружит перед заходом (в прогоне — крейсерские 25 м/с).

{{diagram:vtol-landing-stages|VTOL-посадка в миссии — цепочка самолётных и коптерных этапов: L1 и TECS до дистанции остановки, airbrake подъёмными моторами, затем позиционный контур коптера; числа — из прогона SITL 4.7.2 при 19.2 м/с и Q_TRANS_DECEL = 2.}}

### QRTL против RTL
`Q_RTL_MODE` (по умолчанию 0):

| Значение | Что делает RTL | Когда выбирать |
|---|---|---|
| 0 | самолётный RTL: круг над домом на `RTL_ALTITUDE`, без посадки | только с `RTL_AUTOLAND` и посадочной последовательностью в миссии |
| 1 | самолётом к дому, затем QRTL, когда до дома меньше max(`RTL_RADIUS` или `WP_LOITER_RAD`, d_ост) | основной вариант для VTOL |
| 2 | самолётом к дому, круг радиусом `Q_FW_LND_APR_RAD` со снижением до `Q_RTL_ALT`, заход против ветра, затем QRTL | посадка в ветер на ограниченной площадке |
| 3 | любой RTL сразу становится QRTL | короткие полёты рядом с домом |

QRTL сам по себе: если подъёмные моторы уже работают, аппарат сначала поднимается в висении по «конусу» до max(`Q_RTL_ALT` · d / max(R, d), `Q_RTL_ALT_MIN`), где R = 1.5 × max(`WP_LOITER_RAD`, `RTL_RADIUS`), а `Q_RTL_ALT_MIN` прошивка ограничивает диапазоном от `Q_LAND_FINAL_ALT` до `Q_RTL_ALT` (дальше R — до полного `Q_RTL_ALT`); если до дома меньше R, он возвращается в висении на текущей высоте (не выше `Q_RTL_ALT`). Пример: `WP_LOITER_RAD` 60 м → радиус 90 м; в 50 м от дома цель max(15 · 50 / 90, 10) = max(8.3, 10) = 10 м. Дальше — летит самолётом с этапами посадки из предыдущего раздела. RTL идёт к ближайшей точке сбора (rally), если она есть. Арм запрещён, если `Q_RTL_MODE` ≠ 0 и одновременно `RTL_AUTOLAND` ≠ 0.

В SITL `Q_RTL_MODE = 1`, RTL с ~700 м на 25 м/с: «MODE QRTL» и сразу «VTOL airbrake v=25.2 d=158 sd=158» — переключение случилось на дистанции остановки 25.2² / 4 = 158.8 м, потому что она больше радиуса 60 м; касание через 40 с, «Land complete» через 46 с, 0.0 м от дома.

### VTOL-failsafe
| Событие | Режим в момент события | Что делает ArduPlane 4.7.2 |
|---|---|---|
| потеря RC (короткий и длинный) | QSTABILIZE, QHOVER, QLOITER, QACRO, QAUTOTUNE | QLAND; бит 5 `Q_OPTIONS` — QRTL; бит 20 — RTL (перекрывает бит 5) |
| потеря RC | QLAND, QRTL, LOITER_ALT_QLAND | без смены |
| потеря RC, длинный | AUTO на `NAV_VTOL_TAKEOFF` | QLAND |
| потеря RC | AUTO на этапе посадки (в том числе VTOL) | без смены (`failsafe_in_landing_sequence()`) |
| потеря RC | FBWA, FBWB, CRUISE (в том числе посреди перехода) | по таблицам `FS_SHORT_ACTN`/`FS_LONG_ACTN` из `ap-setup-plane`: CIRCLE, затем RTL; подъёмные моторы помогают по Q-assist |
| АКБ | любой | `BATT_FS_*_ACT`: 4 — QLAND, 6 — LOITER_ALT_QLAND (из Q-режима — сразу QLAND); эти два действия переключают режим сразу, в том числе посреди AUTO-посадки — аппарат сядет на месте; проверку «уже садимся» делают только действия 1 RTL, 2 Land и 7 AUTOLAND или RTL |
| EKF | Q-режим с позицией, AUTO в VTOL | AUTO в VTOL → QLAND; пилотский Q-режим с позицией → QHOVER; самолётные режимы — без смены |
| затянувшийся переход | AIRSPEED_WAIT дольше `Q_TRANS_FAIL` — в том числе непрерывный Q-assist в крейсере | `Q_TRANS_FAIL_ACT`: 0 QLAND, 1 QRTL, −1 предупреждение |
| потеря тяги подъёмных моторов | VTOL | «Potential VTOL Thrust Loss», миксер перестаёт рассчитывать на отказавший мотор; `Q_THRST_LOSS_OPT` = 0 — детектор работает везде, бит 0 — выключен, бит 1 — только в Q-режимах |

**Отказ датчика скорости посреди перехода.** Опасный случай — датчик врёт правдоподобно: показывает 2–3 м/с при реальных 25 (забитая трубка). Переход не выходит из AIRSPEED_WAIT, подъёмные моторы продолжают работать на скорости, где они уже не нужны, Q-assist по скорости считает, что аппарат на грани сваливания. В SITL (`SIM_ARSPD_FAIL = 3`, `Q_TRANS_FAIL = 8`): за 8 с путевая скорость выросла до 27.6 м/с, «Transition failed, exceeded time limit», QLAND — с торможением, набором 20 м и посадкой. При `Q_TRANS_FAIL = 0` (по умолчанию) таймаута нет вовсе — аппарат так и летит, «помогаемый» подъёмными моторами, пока не сядет батарея. Защита датчика `ARSPD_OPTIONS` бит 0 (отключить датчик, если он неправдоподобен) смотрит на расхождение со скоростью GPS больше `ARSPD_WIND_MAX` (по умолчанию 0 — выключено, `ap-setup-plane`) и на согласие с EKF3 (бит 3, `ARSPD_WIND_GATE` = 5); в прогоне с умолчаниями за 8 с она не сработала. Второй прогон с `ARSPD_WIND_MAX = 10` и `Q_TRANS_FAIL = 0`: «Airspeed 1 warning 10.7m/s air to gnd speed diff» через 3.1 с, «Airspeed sensor 1 failure. Disabling» через 9.3 с (`ARSPD_USE` стал 0) — но переход не завершился и за следующие 20 с полёта на 30 м/с, подъёмные моторы так и работали. Почему синтетическая скорость не подхватила переход, видно в логе этого прогона: на переходе EKF3 ветер не оценивает (`XKF2.VWN = VWE = 0`, см. «Откуда скорость»), AHRS берёт оценку DCM, а DCM успел «выучить» по ложному датчику ветер 18.4 м/с (`DCM.VWN`) — и синтетическая скорость после отключения датчика стала 10.8…12.3 м/с (`CTUN.As`, `DCM.SAs`) при путевой 30 м/с, ниже и `AIRSPEED_MIN` 13, и `Q_ASSIST_SPEED` 18.

Отсюда правило курса (вывод из кода и прогонов, в документации ArduPilot числа нет): `Q_TRANS_FAIL` ставь всегда — примерно вдвое больше времени перехода до порога скорости из лога (в SITL 4.2 с → 8–10 с, диапазон параметра 0…20 с). Но таймер считает **любое** непрерывное пребывание в AIRSPEED_WAIT, а Q-assist в крейсере тоже переводит переход в AIRSPEED_WAIT: прогон SITL с `Q_ASSIST_ALT = 120` на высоте 77 м в FBWA на 30 м/с и `Q_TRANS_FAIL = 5` — «Alt assist 76.6m», «Transition started airspeed 30.1» и ровно через 5.0 с «Transition failed, exceeded time limit» и QLAND посреди крейсера. Поэтому `Q_TRANS_FAIL` должен быть больше и самого длинного ожидаемого эпизода помощи (низкий проход с `Q_ASSIST_ALT`), а с постоянной принудительной помощью (бит 7 `Q_OPTIONS` или тумблер 82 вверху) он по коду сработает в каждом полёте (**не проверено** в SITL). `ARSPD_WIND_MAX` задавай ради предупреждения и отключения датчика, но не рассчитывай, что оно спасёт переход.

Если же датчик показывает слишком **много** (трубка в потоке от подъёмных винтов), переход закончится раньше времени, подъёмные моторы погаснут на скорости ниже сваливания, и Q-assist (если `Q_ASSIST_SPEED` настроен по тому же датчику) не включится. Это сценарий «клевок сразу после Transition done» — место трубки по `ap-plane-tuning`.

### Какой режим в какой фазе полёта
| Фаза | Режим | Почему | Чего не делать |
|---|---|---|---|
| первый взлёт, тюнинг висения | QSTABILIZE, затем QHOVER | нет зависимости от GPS и EKF-позиции | QLOITER до проверки компаса |
| обычный ручной взлёт | QHOVER или QLOITER | высота держится сама | FBWA с земли — висеть на переходе у земли |
| автоматический взлёт | AUTO с `NAV_VTOL_TAKEOFF` | `Q_TKOFF_FAIL_SCL`, `Q_TKOFF_ARSP_LIM` защищают | `NAV_TAKEOFF` с битом 1 без самолётного шасси |
| переход вперёд руками | FBWA, газ > 50 %, на высоте ≥ 60 м (`ap-quadplane`) | рули и газ под контролем пилота | FBWB/CRUISE с газом в ноль; MANUAL — нет страховки |
| крейсер | FBWA, CRUISE, AUTO | крыло, подъёмные моторы стоят | держать `Q_ASSIST_SPEED` выше крейсерской минимальной |
| возврат | RTL с `Q_RTL_MODE` = 1 или 2 | самолётом быстро, сядет сам | `Q_RTL_MODE = 0` без `RTL_AUTOLAND` — вечный круг |
| посадка руками | QHOVER или QLOITER с высоты ≥ 30 м, затем QLAND | обратный переход с запасом высоты | Q-режим на большой скорости у потолка зоны — наберёт 15–20 м |
| посадка автоматически | AUTO с `NAV_VTOL_LAND` или QRTL | этапы airbrake и POSITION1 рассчитаны по `Q_TRANS_DECEL` | `NAV_VTOL_LAND` ближе 0.75·d_ост после точки |
| что-то пошло не так в крейсере | QHOVER (если не уверен в EKF) или QLOITER | коптер держит при любой скорости | MANUAL ради «прямого управления» |

### Место в системе

- **Получает:** границу «кто управляет в каком режиме» и адрес симптома (`ap-vtol-anatomy`); V_s и `AIRSPEED_MIN` (`aero-wing`, `ap-setup-plane`); таблицы RC-failsafe крыла (`ap-setup-plane`); миссию и её команды (`ap-missions`).
- **Отдаёт:** пороги перехода, `Q_ASSIST_*`, `Q_TRANS_FAIL`, `Q_RTL_MODE` и опорные числа первого перехода из SITL — в bring-up и первый полёт (`ap-quadplane`); `QTUN.Trn`, `QTUN.Ast`, `QPOS.State` — в разбор логов (`ap-logs`).
- **Если ошибиться здесь:** `Q_ASSIST_SPEED` выше `AIRSPEED_MIN` → в CRUISE на малом газе подъёмные моторы включаются циклически → батарея садится раньше расчёта и срабатывает её failsafe (`ap-safety-fs`). `Q_TRANS_FAIL = 0` при забитой трубке → переход не завершается, подъёмные моторы тянут весь полёт (`ap-quadplane`).

## practice
> **Паспорт лабораторной**
> - **Цель:** разобрать прогоны SITL QuadPlane: прямой переход, Q-assist в CRUISE, обратный переход, этапы посадки в миссии, залипший датчик скорости и QRTL, проверить формулы и затем выполнить переход на железе
> - **Оборудование и ПО:** SITL ArduPlane 4.7.2 (модель quadplane, ускорение 4×), скрипт pymavlink; для железа — QuadPlane после `ap-quadplane`, лог с `QTUN.Trn`
> - **Исходные данные:** параметры SITL по умолчанию: `AIRSPEED_MIN` 13, `AIRSPEED_CRUISE` 25, `Q_ASSIST_SPEED` 18, `Q_TRANSITION_MS` 5000, `Q_TRANS_DECEL` 2; миссия шага 4
> - **Шаги:** 1–6 — SITL (прямой переход, Q-assist, обратный переход, посадка в миссии, отказ датчика скорости, RTL); переход на железо: 1–2 — земля без пропов, 3 — поле (первый переход), 4 — разбор лога
> - **Ожидаемый результат:** порог, время и дистанция перехода; объяснение цикла Q-assist; набор высоты и путь торможения; расчёт airbrake; время и действие `Q_TRANS_FAIL`; дистанция QRTL
> - **Критерии зачёта:** 18.3 м/с, 9.2 с, 159 ± 10 м; правило `Q_ASSIST_SPEED` < `AIRSPEED_MIN`; 19.5 ± 1 м и 91 ± 5 м; 130.6 против 130 м; 8 с и QLAND; 158.8 м; на железе — `Trn = 2` не позже `Q_TRANS_FAIL`, `Q_TRANSITION_MS` ± 0.2 с, скорость не ниже `AIRSPEED_MIN`, `QTUN.Ast` = 0 в крейсере, обратный переход с запасом не меньше 20 м под потолком; полностью — в «Самопроверке» в конце
> - **Типичные ошибки:** «переход длится 5 с» — забыта фаза AIRSPEED_WAIT (4.2 с); airbrake 92 м — забыта добавка 2V; «QLOITER тормозит с `Q_TRANS_DECEL`» — с тумблера торможение задают `Q_BACKTRANS_MS` и `Q_A_ANGLE_MAX`
> - **Безопасность:** SITL — рисков нет; на железе только после уверенного висения по `ap-quadplane`, пропеллеры только на полётном шаге; перед ним `Q_TRANS_FAIL` ≈ 2 × ожидаемого времени, `Q_TRANS_FAIL_ACT` 0 или 1, `Q_RTL_MODE` = 1; первый переход от 60 м, против ветра, газ > 50 % в FBWA, коридор не меньше 200 м, никого ближе 30 м; нет «Transition airspeed reached» за `Q_TRANS_FAIL` или крен больше 30° — QHOVER

Все выводы ниже — реальные прогоны SITL ArduPlane 4.7.2 (`./waf plane`, `arduplane --model quadplane --defaults Tools/autotest/default_params/quadplane.parm`, ускорение 4×). Скрипт на pymavlink переключал режимы и давал RC override; время — из `time_boot_ms`, то есть время симулятора. Колонки: режим, воздушная скорость `asp`, путевая `gs`, высота `alt`, газ маршевого `thr` в %, средний ШИМ подъёмных моторов (выходы 5–8) `vtol_pwm`, тангаж. Параметры по умолчанию SITL: `AIRSPEED_MIN` 13, `AIRSPEED_CRUISE` 25, `Q_ASSIST_SPEED` 18, `Q_TRANSITION_MS` 5000, `Q_TRANS_DECEL` 2. Ключевой фрагмент сценария шагов 1–3:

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

**Как повторить.** Весь скрипт лежит в репозитории курса, `examples/ap-vtol-modes/vtol_lab.py`; блок выше — кусок его сценария `transitions` (шаги 1–3). Нужен pymavlink (`python3 -m pip install pymavlink`; если pip отвечает `externally-managed-environment`, сначала сделай виртуальное окружение, как в `tools-overview`) и твой checkout ArduPilot с собранным ArduPlane SITL: `./waf configure --board sitl && ./waf plane` в его корне, как в `ap-sitl`. В папке, где лежит `examples/`: `mkdir run-vtol && cd run-vtol`, затем `python3 ../examples/ap-vtol-modes/vtol_lab.py ~/ardupilot transitions`. Запускай `vtol_lab.py` только с SITL: никогда не давай ему адрес реального полётного контроллера, потому что он армит и взлетает. Последнее слово выбирает шаг:
- `transitions` (шаги 1–3)
- `mission` (шаг 4)
- `arspd-fail` и `arspd-control` (шаг 5, основной и контрольный прогон)
- `rtl` (шаг 6)
Каждый прогон сам поднимает SITL, идёт 1–3 минуты и печатает строки вроде тех, что ниже; время и последние цифры от прогона к прогону разные, пороги и проверки по формулам — нет. `~/ardupilot` — путь к твоему checkout. Те же события можно увидеть и руками: из корня своей копии ArduPilot запусти `Tools/autotest/sim_vehicle.py -v ArduPlane -f quadplane --speedup 4 --console --map` (он при необходимости соберёт ArduPlane и загрузит `quadplane.parm`). В консоли MAVProxy, когда сообщения GPS и EKF скажут, что аппарат готов, `mode qloiter`, `arm throttle` и `rc 3 1800` дают набор высоты, а `rc 3 1500` держит её около 60 м. Потом `rc 3 2000` и `mode fbwa` начинают переход шага 1, а `rc 3 1000` с `mode cruise` дают шаг 2. Консоль печатает сообщения `Transition …` по мере их появления. Для шага 5 — `param set SIM_ARSPD_FAIL 3` и `param set Q_TRANS_FAIL 8` (потом верни `SIM_ARSPD_FAIL` в 0); для шага 6 — `param set Q_RTL_MODE 1`, затем `mode rtl` далеко от дома. После полёта `mavlogdump.py --types QTUN,CTUN logs/<самый новый>.BIN` печатает записи `QTUN.Trn` и воздушной скорости.

### Шаг 1. Переход вперёд в FBWA
Висение в QLOITER на 62 м, газ стика в максимум, режим FBWA:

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

Читай так. Порог — 18.3 м/с, а не `AIRSPEED_MIN` 13: при 13…18 м/с работал Q-assist по скорости, и выйти из AIRSPEED_WAIT было нельзя. От «started» до «reached» 4.2 с; среднее ускорение от начала движения (70.23, 0.4 м/с) до 18.5 м/с за 3.6 с — около 5 м/с². Таймер — ровно 5.0 с (`Q_TRANSITION_MS`). Подъёмные моторы падают с 1705 до 1172 ещё в фазе разгона (крыло начинает нести) и в 1000 — после «done»; к порогу они уже около минимума, поэтому линейный сброс газа за таймер на ШИМ почти не виден. Интегрирование `gs` по выборкам даёт 35 м до порога и 159 м до «done». Высота за переход выросла на 5 м. Оценка снизу для планирования площадки: d ≥ V_пор² / (2·a) + V_пор · T, где V_пор = max(`AIRSPEED_MIN`, `Q_ASSIST_SPEED`), T = `Q_TRANSITION_MS`: 18² / (2 · 5) + 18 · 5 = 32.4 + 90 = 122 м. В SITL вышло 159 м, потому что на таймере аппарат продолжал разгоняться до 28 м/с, — формула даёт нижнюю границу.

### Шаг 2. Q-assist в CRUISE с газом в ноль
С 30 м/с — CRUISE, газ стика в минимум (заданная скорость = `AIRSPEED_MIN` 13):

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

Помощь включается мгновенно при 17.9 м/с (у скоростного триггера нет задержки), подъёмные моторы разгоняют аппарат выше 18, снова 5 с таймера — и через 1.7–2.4 с всё сначала: четыре цикла за 25 с. CRUISE честно держит заданные 13 м/с, Q-assist честно не даёт опуститься ниже 18. Вывод: `Q_ASSIST_SPEED` должен быть ниже `AIRSPEED_MIN` (в SITL так задано намеренно, на своём аппарате — ошибка).

### Шаг 3. Обратный переход тумблером в QLOITER
С 27.7 м/с в CRUISE — QLOITER:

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

Тангаж растёт примерно на 9° в секунду до 29.7° — это огибающая `Q_BACKTRANS_MS` 3000 мс до min(`Q_A_ANGLE_MAX` 30°, `PTCH_LIM_MAX_DEG` 30° из `quadplane.parm`); с заводским `PTCH_LIM_MAX_DEG` 20° предел первых 3 с был бы 20°. Торможение даёт крыло на большом угле атаки, поэтому подъёмные моторы почти на холостом (1160) до 6 м/с, а высота растёт с 87.8 до 107.3 м — на 19.5 м. Путь — 91 м за 6.1 с (до 2 м/с), то есть в среднем около 4.2 м/с², вдвое резче `Q_TRANS_DECEL`: тумблером ты не получаешь планового торможения миссии.

### Шаг 4. Миссия: этапы посадки и проверка формулы
Миссия `NAV_VTOL_TAKEOFF` 40 м → две точки на 60 м в 800 м от дома → `NAV_VTOL_LAND` дома:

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

Проверь числа сам: скорость захода 19 м/с = (25 + 13) / 2; airbrake с 19.2²/(2·2) + 2·19.2 = 130.6 м — в логе 130; POSITION1 через 1.6 с, когда воздушная скорость упала до 18.0 = max(13 − 2, 18); POSITION2 на 9.5 м и 6.5 м/с (условия < 10 м и < 9 м/с); от 60.3 до 6.0 м за 39 с ≈ 1.4 м/с (`Q_WP_SPD_DN` 1.5 с замедлением у границы); финал 6.0 м → касание за 11.5 с ≈ 0.5 м/с (`Q_LAND_FINAL_SPD`).

### Шаг 5. Датчик скорости застыл на 3 м/с
`SIM_ARSPD_FAIL = 3` (датчик показывает 2.6 м/с), `Q_TRANS_FAIL = 8`, из QLOITER на 60 м — FBWA с полным газом:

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

Ровно через 8.0 с после «started» — QLAND. За это время аппарат пролетел 128 м и разогнался до 27.6 м/с по земле, а при торможении QLAND поднялся с 65 до 85.8 м. Без `Q_TRANS_FAIL` первая строка «failed» не появилась бы никогда. Контрольный прогон с `ARSPD_WIND_MAX = 10` и `Q_TRANS_FAIL = 0`:

```text
  64.73  MSG  Transition started airspeed 2.6   [asp 2.6 gs 0.0 alt 60.2]
  67.83  MSG  Airspeed 1 warning 10.7m/s air to gnd speed diff   [asp 2.6 gs 14.5 alt 61.9]
  74.03  MSG  Airspeed sensor 1 failure. Disabling   [asp 2.6 gs 28.8 alt 67.1]
  94.83  ---- FBWA       asp   2.6  gs  30.7  alt  101.7  thr 100  vtol_pwm   1154  pitch  -0.0
  ARSPD_USE now 0.0
```

Датчик отключён, но «Transition airspeed reached» так и не пришло за 30 с: подъёмные моторы работали весь отрезок. В логе этого прогона (`.BIN`): `CTUN.As` после «Disabling» — 10.8 м/с и к 94 с 12.3 м/с, `DCM.VWN` = 18.4 м/с, `XKF2.VWN` = 0 — синтетическая скорость DCM занижена ветром, «выученным» по ложному датчику.

### Шаг 6. RTL с `Q_RTL_MODE = 1`
Миссия увела аппарат на 700+ м, режим RTL на 25 м/с:

```text
  75.23  MODE RTL
 103.83  MODE QRTL
 103.83  MSG  VTOL airbrake v=25.2 d=158 sd=158 h=32.0   [asp 24.9 gs 25.2 alt 32.1]
 104.83  MSG  VTOL position1 v=23.9 d=135.5 h=31.7 dc=19.1   [asp 24.3 gs 24.0 alt 31.6]
 113.43  MSG  VTOL position2 started v=6.8 d=9.9 h=34.7   [asp 7.1 gs 7.0 alt 34.7]
 149.63  MSG  Land complete   [asp 0.7 gs 0.0 alt 0.2]
 150.03  landed 0.0 m from home
```

Переключение RTL → QRTL на 158 м = 25.2² / 4 = 158.8 м (дистанция остановки больше радиуса 60 м). Сравни с шагом 4: на 25 м/с airbrake начался бы с 158.8 + 50.4 = 209 м, но QRTL входит в airbrake сразу, потому что ближе 1.5 × d_ост(`AIRSPEED_CRUISE`) = 234 м заход не строится.

### Переход на реальное железо
Порядок на реальном аппарате — после bring-up и уверенного висения по `ap-quadplane`, пропеллеры только на шаге полёта, площадка и люди по `f-safety`:

1. На земле, без пропов, заармлен в QSTABILIZE: переключи FBWA — в логе появится «Transition started», подъёмные моторы продолжают работать. MANUAL — у 4+1 они останавливаются.
2. Проверь параметры до полёта: `Q_ASSIST_SPEED` = `AIRSPEED_MIN` − 3 м/с (не ниже V_s), `Q_TRANS_FAIL` ≈ 2 × ожидаемое время до порога (правило курса) и больше самого длинного эпизода Q-assist, `Q_TRANS_FAIL_ACT` = 0 или 1, `ARSPD_WIND_MAX` задан, `Q_RTL_MODE` = 1 и `RTL_AUTOLAND` = 0.
3. Первый переход — на высоте ≥ 60 м, против ветра, газ > 50 % в FBWA; план возврата — QHOVER. Свободный прямой коридор не меньше 200 м против ветра, никого ближе 30 м от него. QHOVER — если «Transition airspeed reached» не появилось за `Q_TRANS_FAIL` или крен больше 30°.
4. После полёта в логе: `QTUN.Trn` 0 → 1 → 2, время 0 → 1 и 1 → 2, `ARSP.Airspeed` против `GPS.Spd` на всём переходе, `QTUN.Ast` вне перехода — нули.

Критерии для железа: переход завершился (`Trn = 2`) не позже `Q_TRANS_FAIL`; время таймера совпало с `Q_TRANSITION_MS` ±0.2 с; после «Transition done» скорость не опускалась ниже `AIRSPEED_MIN`; в крейсере `QTUN.Ast` = 0; обратный переход в QHOVER начат с запасом высоты не меньше 20 м до потолка.

Самопроверка: лабораторная выполнена, когда (SITL) по шагу 1 определены порог 18.3 м/с и причина «не 13», время 4.2 + 5.0 = 9.2 с и путь 159 ± 10 м; по шагу 2 объяснён цикл и сформулировано правило `Q_ASSIST_SPEED` < `AIRSPEED_MIN`; по шагу 3 выписаны набор высоты 19.5 ± 1 м и путь торможения 91 ± 5 м; по шагу 4 формула airbrake дала 130.6 м против 130 в логе и порог POSITION1 18 м/с; по шагу 5 названы время 8 с и действие QLAND по `Q_TRANS_FAIL_ACT` = 0; по шагу 6 — 158.8 м. Для железа — критерии из подраздела выше.

**Эталон для самопроверки.** Верный разбор: переход в SITL заканчивается на max(`AIRSPEED_MIN`, `Q_ASSIST_SPEED`) = 18 м/с; `Q_TRANSITION_MS` — время после порога, а не таймаут; airbrake — V²/(2·`Q_TRANS_DECEL`) + 2V. Типичные неверные результаты:
1. «переход длится 5 с» — забыта фаза AIRSPEED_WAIT (4.2 с), полное время 9.2 с
2. дистанция airbrake 92 м — забыт запас 2V = 38.4 м
3. «QLOITER тормозит по `Q_TRANS_DECEL`» — тумблером торможение задают `Q_BACKTRANS_MS` и `Q_A_ANGLE_MAX`, а `Q_TRANS_DECEL` — плановое в миссии и QRTL.

## diagnostics
- **Симптом:** после включения FBWA подъёмные моторы не гаснут, «Transition airspeed reached» не появляется
  - Возможная причина: скорость не достигает max(`AIRSPEED_MIN`, `Q_ASSIST_SPEED`); датчик скорости застыл или нет ни датчика, ни GPS (нет оценки скорости).
  - Что видно в логе: `QTUN.Trn = 0` всё время; `ARSP.Airspeed` не растёт при растущем `GPS.Spd`.
  - Что сделать: QHOVER; проверить трубку и `ARSPD_USE`; задать `Q_TRANS_FAIL` и `ARSPD_WIND_MAX`.
- **Симптом:** крен или «неуправляемый» поворот в самом начале перехода (4+1)
  - Возможная причина: на AIRSPEED_WAIT работают оба контура — перевёрнутый элерон или руль высоты проявляется только сейчас; маршевый мотор с моментом; набор высоты подъёмными моторами.
  - Что сделать: проверить направления рулей в FBWA на столе (`ap-setup-plane`); бит 0 `Q_OPTIONS` (Level Transition); переход с разгоном газом > 50 %.
- **Симптом:** проседание и клевок сразу после «Transition done»
  - Возможная причина: `AIRSPEED_MIN` ниже 1.2 V_s, или датчик завышает скорость (трубка в потоке от подъёмных винтов), или `Q_TRANSITION_MS` слишком мал.
  - Что сделать: пересчитать V_s (`aero-wing`), перенести трубку, сверить `ARSP.Airspeed` с `GPS.Spd` на встречных галсах; `Q_TRANSITION_MS` увеличить до 5000–8000.
- **Симптом:** в крейсере каждые несколько секунд «Transition started airspeed …»
  - Возможная причина: `Q_ASSIST_SPEED` выше скорости, которую режим держит (CRUISE/FBWB на малом газе держат `AIRSPEED_MIN`).
  - Что видно в логе: `QTUN.Ast` с битом 2 (скорость).
  - Что сделать: `Q_ASSIST_SPEED` = `AIRSPEED_MIN` − 3 м/с, не ниже V_s.
- **Симптом:** «Angle assist r=… p=…» в обычном вираже
  - Возможная причина: `ROLL_LIMIT_DEG` меньше реально используемого крена (например, в AUTOTUNE), и ошибка угла больше `Q_ASSIST_ANGLE`.
  - Что сделать: согласовать `ROLL_LIMIT_DEG` с виражами; при необходимости поднять `Q_ASSIST_ANGLE` или `Q_ASSIST_DELAY`.
- **Симптом:** при переключении в QHOVER на крейсере аппарат резко задирает нос и набирает 15–20 м
  - Возможная причина: штатное торможение крылом: тангаж до `Q_A_ANGLE_MAX` за `Q_BACKTRANS_MS`.
  - Что сделать: переходить на меньшей скорости и с запасом высоты; для плавности — увеличить `Q_BACKTRANS_MS`.
  - Последствия: выход за потолок зоны или в облачность.
- **Симптом:** VTOL-посадка в миссии проскакивает точку («VTOL Overshoot»)
  - Возможная причина: реальное торможение слабее `Q_TRANS_DECEL`, попутный ветер или радиус спирали меньше дистанции остановки.
  - Что сделать: уменьшить `Q_TRANS_DECEL` (например, 2 → 1.5); `Q_FW_LND_APR_RAD` ≥ V²/(2·`Q_TRANS_DECEL`) (правило курса); заход против ветра.
- **Симптом:** арм запрещён «VTOL land too short, min X m»
  - Возможная причина: точка посадки слишком близко к предыдущей `NAV_WAYPOINT`.
  - Что сделать: отодвинуть предыдущую точку дальше 0.75·V²/(2·`Q_TRANS_DECEL`) или задать `TECS_LAND_ARSPD` меньше крейсерской.
- **Симптом:** RTL кружит над домом и не садится
  - Возможная причина: `Q_RTL_MODE = 0` и нет `RTL_AUTOLAND` с посадочной последовательностью.
  - Что сделать: `Q_RTL_MODE = 1` (или 2 для захода против ветра).

## checklist
- `Q_ASSIST_SPEED` = `AIRSPEED_MIN` − 3 м/с (без датчика — − 5), не ниже V_s и не выше `AIRSPEED_MIN`
- `Q_TRANS_FAIL` задан (≈ 2 × время до порога — правило курса — и больше самого длинного эпизода Q-assist), `Q_TRANS_FAIL_ACT` выбран, `ARSPD_WIND_MAX` не 0
- Понимаю, что `Q_TRANSITION_MS` отсчитывается после порога скорости
- `Q_RTL_MODE` = 1 или 2, `RTL_AUTOLAND` = 0
- Биты `Q_OPTIONS` для RC-failsafe в Q-режимах выбраны осознанно (по умолчанию QLAND)
- `NAV_VTOL_LAND` дальше 0.75·d_ост от предыдущей точки; радиус спирали ≥ d_ост (правило курса)
- Обратный переход тумблером — только с запасом высоты 20 м сверху

## references
- ArduPilot 4.7.2 — ArduPlane/quadplane.cpp: SLT_Transition::update(), vtol_position_controller(), stopping_distance_m(), параметры Q_* | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/ArduPlane/quadplane.cpp | primary | A
- ArduPilot 4.7.2 — ArduPlane/VTOL_Assist.cpp: should_assist() | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/ArduPlane/VTOL_Assist.cpp | primary | A
- ArduPilot 4.7.2 — ArduPlane/commands_logic.cpp: verify_landing_vtol_approach() | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/ArduPlane/commands_logic.cpp | primary | A
- ArduPilot 4.7.2 — ArduPlane/mode_rtl.cpp, mode_qrtl.cpp: Q_RTL_MODE, QRTL | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/ArduPlane/mode_qrtl.cpp | primary | A
- ArduPilot 4.7.2 — ArduPlane/events.cpp, ekf_check.cpp: failsafe в Q-режимах | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/ArduPlane/events.cpp | primary | A
- ArduPilot 4.7.2 — ArduPlane/tailsitter.cpp: transition_fw_complete() | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/ArduPlane/tailsitter.cpp | primary | A
- Flying QuadPlane — ArduPilot Plane docs (порог «AIRSPEED_MIN, or Q_ASSIST_SPEED if that is higher») | https://ardupilot.org/plane/docs/quadplane-flying.html | primary | A
- MAVLink common.xml — MAV_CMD_NAV_VTOL_TAKEOFF (84), MAV_CMD_NAV_VTOL_LAND (85), MAV_CMD_DO_VTOL_TRANSITION (3000) | https://mavlink.io/en/messages/common.html | primary | A

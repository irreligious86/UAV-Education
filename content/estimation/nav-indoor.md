---
id: nav-indoor
title: "Без GNSS: оптический поток, UWB, motion capture и внешняя навигация в EKF"
level: L3
readingTime: 50 мин
firmware: ArduCopter 4.7 (сверено с 4.7.3; лабораторная снята на 4.6.3) · PX4 1.18 (параметры сверены с v1.18.0)
status: published
added: 2026-11-14
tags:
  - ExternalNav
  - оптический поток
  - UWB
  - motion capture
  - EK3_SRC
  - VISO_DELAY_MS
related:
  - est-alt-sources
  - ap-ekf
  - est-kalman
  - nav-resilience
  - ros2-ardupilot
  - ap-sitl
next:
  - per-visual-nav
source: i18n/en/content/estimation/nav-indoor.md
source_hash: 204bca171596
---

## summary
В помещении, под мостом и в ангаре GNSS нет, а Loiter, Guided и Auto всё так же требуют позицию. Модуль сводит в одну картину четыре способа дать её EKF без спутников — оптический поток с дальномером, UWB-маяки, motion capture и внешнюю позу по MAVLink — и разбирает ловушки первого запуска: системы координат, задержку и `VISO_DELAY_MS`, сбросы, арминг без GPS и origin. Лабораторная: ArduCopter 4.6.3 в SITL без GPS летает по `VISION_POSITION_ESTIMATE` из истины с шумом и лагом; развёртка задержки показывает, где EKF начинает отбраковывать данные и что ломается раньше; отдельно — скачок источника с `reset_counter` и без, перепутанные оси, арминг без origin. Затем перенос на железо: поток с дальномером в комнате, UWB и mocap с критериями приёмки.

## theory
### Что именно заменяем
GNSS даёт EKF позицию, скорость, иногда высоту и курс. Без него инерциалка уходит на метры за секунды, поэтому каждую величину надо взять у кого-то ещё. Ворота инноваций и «задержанный горизонт» разобраны в est-kalman, здоровье EKF по `XKF4` — в ap-ekf, отпечатки отказа GNSS — в nav-resilience; здесь только то, что специфично для полёта без спутников.

| Источник | Что даёт EKF | Точность / дальность | Курс | Где ломается |
|---|---|---|---|---|
| Оптический поток + дальномер | скорость XY (позиции нет — дрейф) | 1–3 % пути; высота до дальности дальномера | компас или ничего | гладкий пол, темнота, вода, высота |
| Маяки: UWB (Pozyx, Nooploop), ультразвук (Marvelmind) | позиция XY(Z) по дальностям до ≤ 4 якорей | 10–30 см в прямой видимости | нужен компас | отражения, металл, якоря в одной плоскости → плохой Z |
| Motion capture (OptiTrack, Vicon, Nokov) | позиция и ориентация твёрдого тела | 0.1–1 мм, 100–360 Гц | из mocap | выход из объёма, блики, сеть |
| VIO / SLAM на борту | позиция, скорость, ориентация | 0.5–2 % пути | из VIO | бедная текстура, сбросы (per-visual-nav) |

{{diagram:nav-indoor-sources|Четыре пути в EKF3 сходятся в одном месте — наборе EK3_SRC1_*: у каждого источника свой драйвер, своя задержка и свои значения POSXY / VELXY / YAW; перепутать строку — получить «Need Position Estimate».}}

### EK3_SRC: кто за что отвечает
Значения (`AP_NavEKF_Source.cpp`, одинаковы в 4.6.3 и 4.7.3):
- `EK3_SRC1_POSXY` — 0 None, 3 GPS, 4 Beacon, 6 ExternalNav
- `EK3_SRC1_VELXY` — те же плюс 5 OpticalFlow и 7 WheelEncoder
- `EK3_SRC1_POSZ` — 0, 1 Baro, 2 RangeFinder, 3 GPS, 4 Beacon, 6 ExternalNav
- `EK3_SRC1_VELZ` — 0, 3, 4, 6
- `EK3_SRC1_YAW` — 0, 1 Compass, 2 GPS, 3 GPS с откатом на компас, 6 ExternalNav, 8 GSF
`EK3_SRC_OPTIONS`: бит 0 FuseAllVelocities (в 4.7 по умолчанию снят, `EK3_SRC_OPTIONS = 0`; в 4.6 был включён, значение 1), бит 1 AlignExtNavPosWhenUsingOptFlow, бит 3 UsePerCoreEKFSources (с 4.7: каждому ядру EKF свой набор источников). Три набора и тумблер `RCx_OPTION = 90` — в est-alt-sources.

| Сценарий | POSXY | VELXY | POSZ | VELZ | YAW |
|---|---|---|---|---|---|
| Поток + дальномер | 0 | 5 | 1 (или 2 низко над ровным полом) | 0 | 1 |
| UWB | 4 | 0 | 4 или 1 | 0 | 1 |
| Mocap / VIO через `VISO_*` | 6 | 6, если шлёшь скорость; иначе 0 | 6 | 6 или 0 | 6 |
| Mocap как псевдо-GPS (`GPS_INPUT`) | 3 | 3 | 3 | 3 | 2 |

Компас в помещении врёт от арматуры на десятки градусов: с mocap курс берут из него же (`EK3_SRC1_YAW = 6`, `COMPASS_USE = 0`), с потоком и UWB компас остаётся слабым местом.

### Оптический поток как источник скорости
Датчик выдаёт угловую скорость картинки (рад/с); скорость над полом `v = (flow − ω_gyro) · h` (est-alt-sources), поэтому без дальномера потока нет. Параметры: `FLOW_TYPE` (1 PX4Flow, 2 Pixart, 4 CXOF, 5 MAVLink, 6 DroneCAN, 7 MSP, 8 UPFLOW, 10 SITL), `FLOW_ORIENT_YAW` (сантиградусы), `FLOW_POS_X/Y/Z`, масштаб `FLOW_FXSCALER` / `FLOW_FYSCALER` в тысячных: поток умножается на `1 + FXSCALER/1000`, диапазон ±800. В EKF:
- `EK3_FLOW_USE` (1 — навигация, 2 — только оценка рельефа)
- `EK3_FLOW_DELAY` (10 мс по умолчанию, 0–250)
- `EK3_FLOW_M_NSE` (0.25 рад/с)
- `EK3_FLOW_I_GATE` (300 = 3σ)
- `EK3_FLOW_MAX` (2.5 рад/с; до 4.7 — `EK3_MAX_FLOW`)

Два следствия. EKF ограничивает путевую скорость: `ekfGndSpdLimit = (EK3_FLOW_MAX − 1) · h` — 1.5 м/с на высоте 1 м. И позиции поток не даёт (`POSXY = 0`): EKF интегрирует скорость, точка удержания ползёт, а Loiter не поднимется выше `RNGFND1_MAX` (метры; до 4.7 — `RNGFND1_MAX_CM`, сантиметры).

### Внешняя позиция: три двери в один EKF
- **`VISO_TYPE = 1` (MAVLink).** Принимаются `VISION_POSITION_ESTIMATE`, `GLOBAL_VISION_POSITION_ESTIMATE`, `VICON_POSITION_ESTIMATE`, `ATT_POS_MOCAP` (позиция + ориентация), `VISION_SPEED_ESTIMATE` и `ODOMETRY` (поза + скорость; только `frame_id = MAV_FRAME_LOCAL_FRD` и `child_frame_id = MAV_FRAME_BODY_FRD`, иначе сообщение молча выбрасывается). `VISO_TYPE = 2` — T265, 3 — VOXL. Шум: ковариация из сообщения, но не меньше `VISO_POS_M_NSE` (0.2 м), `VISO_YAW_M_NSE` (0.2 рад), `VISO_VEL_M_NSE` (0.1 м/с); `NaN` в `covariance[0]` — «бери из параметров». EKF принимает позу не чаще раза в 20 мс (`extNavIntervalMin_ms`), слать быстрее 50 Гц бессмысленно.
- **`GPS_INPUT` (`GPS1_TYPE = 14`).** Мост превращает позу в lat/lon/alt и скорости; EKF думает, что это GPS (`EK3_SRC1_* = 3`). Курс — поле `yaw` в сантиградусах, 0 значит «курса нет», север кодируется как 36000. Задержка — `GPS1_DELAY_MS`. Так сделан официальный пример с Vicon; работает и на платах с 1 МБ флеша, но `reset_counter` и ориентации нет.
- **AP_DDS (ROS 2).** Топик `/ap/tf` (`tf2_msgs/TFMessage`), берётся только трансформ `odom → base_link`; конверсия в коде `x, −y, −z` — то есть ось X твоего `odom` обязана смотреть на «север» EKF. Джиттер-коррекции нет (в коде TODO), ошибка 0, сбросов нет. Подключение AP_DDS — в ros2-ardupilot. Через MAVROS: `/mavros/vision_pose/pose` (ENU) → `VISION_POSITION_ESTIMATE` (NED), конверсию делает плагин.

### Ловушка 1: системы координат
ArduPilot ждёт позицию в NED относительно origin и ориентацию «нос–право–низ» (FRD). ROS и почти все mocap отдают ENU / FLU, OptiTrack по умолчанию — Y вверх. Переход ENU → NED:
- `N = y`
- `E = x`
- `D = −z`
- `yaw_NED = π/2 − yaw_ENU`
Ошибка в осях не видна на земле: в точке (0, 0, 0) любые оси совпадают, pre-arm проходит (шаг 5). Проверка до пропов одна: пронести аппарат руками на 1 м вперёд по «северу» зала, на 1 м вправо и поднять на 0.5 м — в `LOCAL_POSITION_NED` должны получиться `x +1`, `y +1`, `z −0.5`, а поворот по часовой сверху — рост yaw.

### Ловушка 2: время и задержка
EKF сливает измерение с состоянием того момента, когда оно снято. Время измерения он считает так: `t = t_приёма(после джиттер-коррекции) − VISO_DELAY_MS − полшага фильтра`. Поле `usec` сообщения используется **только чтобы убрать джиттер** (`JitterCorrection`: самый быстрый пакет считается пришедшим с нулевой задержкой). Постоянную задержку камера → трекинг → сеть → UART полётник из меток не узнает даже при идеально синхронных часах — её целиком пишут в `VISO_DELAY_MS` (по умолчанию 10 мс). Предел жёсткий: при инициализации EKF берёт `min(VISO_DELAY_MS, 250)` и под него выделяет буфер IMU (горизонт слияния), поэтому 250 мс — максимум. Сам параметр вычитается из времени каждого пакета сразу, без перезагрузки, но метка не может уйти глубже горизонта, выделенного при загрузке (`MAX(timeStamp_ms, imuDataDelayed.time_ms)`), — поэтому после увеличения `VISO_DELAY_MS` перезагружайся. Нескомпенсированный остаток Δτ даёт отставание оценки `e ≈ v · Δτ` и, что хуже, фазовый лаг в контуре позиции.

### Ловушка 3: сбросы и скачки
SLAM после замыкания петли или mocap после перекалибровки сдвигают позу скачком. Для EKF это глитч: измерения вне ворот отбрасываются (`XKF4.SP > 1`), а когда ворота откроются, аппарат полетит «исправлять» ошибку. Правильно — увеличить `reset_counter` в том же сообщении: EKF мгновенно переставит позицию (`posReset`), а контроллер позиции сдвинет цель вместе с ней. В `GPS_INPUT`, `VICON_POSITION_ESTIMATE`, `ATT_POS_MOCAP` и `/ap/tf` счётчика нет. Ворота: `(ΔN² + ΔE²) < (EK3_POS_I_GATE/100)² · (var_N + var_E)`, `var = P + VISO_POS_M_NSE²`; при 500 и σ = 0.2 м это около 1.5 м.

### Ловушка 4: арминг и origin
Без GPS у EKF нет начала координат в lat/lon, а без него нет «дома»: pre-arm отвечает `AHRS: waiting for home`. Origin задаёт GCS или скрипт сообщением `SET_GPS_GLOBAL_ORIGIN` (lat/lon в 1e-7°, высота в мм) — один раз: повторная попытка даёт `EKF3: origin already set`, сменить можно только перезагрузкой. Координаты нужны правдоподобные (от них берётся магнитное склонение), но не точные. Маяки origin берут сами из `BCN_LATITUDE/LONGITUDE/ALT`. `AHRS_OPTIONS` бит 3 сохраняет origin (в `AHRS_ORIGIN_LAT/LON/ALT`), бит 4 восстанавливает его при загрузке без GPS — оба бита появились в 4.7. Остальной pre-arm: `VisOdom: not healthy`, если поза не приходила 300 мс; `Need Position Estimate` — EKF ещё не взял источник. Пропускать проверки через `ARMING_SKIPCHK` (до 4.7 — `ARMING_CHECK`) не нужно: в лабораторной арм в Loiter проходит с `ARMING_CHECK = 1` и `GPS1_TYPE = 0`.

### UWB-маяки
`BCN_TYPE`: 1 Pozyx, 2 Marvelmind (ультразвук, тот же драйвер), 3 Nooploop (10 — SITL), подключение по UART с `SERIALx_PROTOCOL = 13`. Якорей не больше четырёх (`AP_BEACON_MAX_BEACONS = 4`) — это одна комната или зал, не склад. Якоря ставят прямоугольником, origin — якорь с младшим ID (Pozyx) или якорь 0 (Nooploop); `BCN_ORIENT_YAW` — компасный курс от origin на второй якорь. В EKF: `EK3_BCN_M_NSE` (1 м), `EK3_BCN_I_GTE` (500), `EK3_BCN_DELAY` (50 мс; для Nooploop документация ставит 20). Компас обязателен: EKF начинает использовать маяки только после выравнивания курса. Якоря на одной высоте не наблюдают Z — тогда `EK3_SRC1_POSZ = 1`. С 4.7 драйвер маяков входит в стандартную сборку только у плат с памятью программ больше 2 МБ (`AP_BEACON_ENABLED`): у обычных плат с 2 МБ флеша его нет — нужна своя сборка (custom build server).

### Mocap через ROS 2
Цепочка: камеры → ПО трекинга (Motive, Tracker) → сеть (NatNet / VRPN) → ROS 2-узел, публикующий `PoseStamped` твёрдого тела → MAVROS `vision_pose` или AP_DDS `/ap/tf` → полётник. На каждом звене своя задержка (оценки автора, кроме камеры): камера и трекинг 5–10 мс (у OptiTrack PrimeX 22 по паспорту 2.8 мс на камеру, плюс реконструкция в ПО), Wi-Fi 5–50 мс с выбросами, UART 921600 — около 1.4 мс на пакет (`VISION_POSITION_ESTIMATE` MAVLink 2 ≈ 130 байт × 10 бит). Wi-Fi-выброс в 300 мс для EKF означает «источник нездоров»; мост обязан прекращать публикацию, когда mocap потерял тело, а не повторять последнюю позу (per-visual-nav, отказ источника). Центр твёрдого тела ставят в IMU или задают `VISO_POS_X/Y/Z`.

{{fw:px4}}

### PX4 коротко
EKF2 (1.18): `EKF2_EV_CTRL` — битовая маска (0 — горизонтальная позиция, 1 — вертикальная, 2 — скорость, 3 — yaw; по умолчанию 0 — выключено, нужные биты ставят сами; в 1.15 умолчание было 15), `EKF2_HGT_REF` (0 баро, 1 GPS, 2 дальномер, 3 vision), `EKF2_EV_DELAY` (0 мс по умолчанию, максимум 300) при общем `EKF2_DELAY_MAX` 200 мс, `EKF2_GPS_CTRL = 0` выключает GNSS. Поток: `EKF2_OF_CTRL = 1` (умолчание с 1.16; в 1.15 — 0), `EKF2_OF_DELAY` 20 мс, дальномер обязателен. Принимаются `VISION_POSITION_ESTIMATE` и `ODOMETRY` (`frame_id` позы `MAV_FRAME_LOCAL_NED` или `LOCAL_FRD`; `LOCAL_ENU`/`LOCAL_FLU` приёмник пересчитывает сам, но ковариацию не поворачивает) на 30–50 Гц; `VICON_POSITION_ESTIMATE` и `GLOBAL_VISION_POSITION_ESTIMATE` не поддерживаются.

Поток с дальномером на PX4 — цепочка из трёх звеньев, и каждое по умолчанию выключено, кроме EKF2 (v1.18.0; драйверы стартуют из `rc.sensors` и `rcS` только по своему параметру, все с перезагрузкой):

| Звено | Параметр | Умолчание | Что поставить |
|---|---|---|---|
| Драйвер потока (I²C/SPI) | `SENS_EN_PMW3901`, `SENS_EN_PAA3905`, `SENS_EN_PAW3902`, `SENS_EN_PX4FLOW` | 0 | 1 для своего датчика |
| Драйвер потока (UART, ThoneFlow) | `SENS_TFLOW_CFG` | 0 | порт датчика |
| Поток по CAN или MAVLink | `UAVCAN_SUB_FLOW` (CAN); MAVLink `OPTICAL_FLOW_RAD` — без отдельного включения | 0 | 1 для CAN-модуля (`el-dronecan`) |
| Дальномер (I²C) | `SENS_EN_VL53L1X`, `SENS_EN_SF1XX` (номер модели 1…7; в 1.18 — 1…9, добавлены GRF250 и GRF500), `SENS_EN_LL40LS` (1 — PWM, 2 — I²C) | 0 | 1 / модель / интерфейс |
| Дальномер (UART) | `SENS_TFMINI_CFG`, `SENS_SF0X_CFG` и другие `SENS_*_CFG` | 0 | порт; список драйверов — `px4-hardware-peripherals` |
| Установка потока | `SENS_FLOW_ROT` (0 — ось X датчика вперёд, шаг 45°), `EKF2_OF_POS_X/Y/Z` | 0 | поворот и смещение линзы от центра масс |
| Масштаб потока | `SENS_FLOW_SCALE` (с 1.16; 0.5…1.5) | 1.0 | поправка, если пройденное по потоку расстояние систематически не совпадает с рулеткой |
| Пределы датчика | `SENS_FLOW_MINHGT` / `SENS_FLOW_MAXHGT`, `SENS_FLOW_MAXR` | 0.08 м / 100 м, 8 рад/с | по паспорту: при навигации по потоку уставка высоты не поднимется выше `MAXHGT`, выше `MAXR` поток не сливается |
| Фьюжн в EKF2 | `EKF2_OF_CTRL`; `EKF2_RNG_CTRL` | 1 (с 1.16, до этого 0); 1 (условный режим) | на 1.15 — поставить 1 руками; на 1.16+ поток сливается, как только он есть |

Параметра `SENS_EN_*` нет в QGC — драйвера нет в сборке платы: например, в default-сборках fmu-v5, fmu-v6c и fmu-v6x v1.18.0 нет ни одного драйвера потока (в v1.17.0 у fmu-v6c и fmu-v5 они были), тогда — поток по CAN, MAVLink или своя сборка. Правило:
- вход — датчик и шина
- решение — строка таблицы
- проверка после перезагрузки — `listener vehicle_optical_flow` и `listener distance_sensor` дают свежие сообщения, а в `listener estimator_status_flags` стоит `cs_opt_flow: True`
На 1.16+ есть обратная сторона умолчания `EKF2_OF_CTRL` = 1: поток, подключённый «на пробу» к аппарату с GPS, тоже начнёт сливаться — не нужен, ставь 0. Масштаб `SENS_FLOW_SCALE` правят последним: сначала `SENS_FLOW_ROT` и высота по дальномеру — ошибка поворота выглядит как ошибка масштаба по одной оси.

{{/fw}}

### Место в системе

- **Получает:** скорость по потоку и высоту дальномера (`est-alt-sources`); позу от VIO или SLAM (`per-visual-nav`); позу motion capture через ROS 2 (`ros2-ardupilot`); ворота инноваций и задержанный горизонт (`est-kalman`).
- **Отдаёт:** позицию, скорость и курс в набор `EK3_SRC1_*` — на них работают Loiter, Guided и Auto без GNSS (`ap-ekf`); устойчивую позицию — управлению с companion (`ap-companion`).
- **Если ошибиться здесь:** поза подана в ENU вместо NED → на земле pre-arm проходит, а в полёте аппарат уходит от цели; ловится проносом руками до установки пропов. Скачок SLAM без `reset_counter` → `XKF4.SP` больше 1, измерения отброшены, затем рывок «исправлять» ошибку (`ap-ekf`, `per-visual-nav`). Занижен `VISO_DELAY_MS` → оценка отстаёт, в контуре позиции фазовый лаг (`est-kalman`).

## practice
> **Паспорт лабораторной**
> - **Цель:** запустить ArduCopter SITL на внешней навигации без GPS и показать, как origin, задержка источника, скачок позы и перепутанные оси ломают удержание, а на железе — настроить поток с дальномером, UWB или mocap
> - **Оборудование и ПО:** ArduCopter Copter-4.6.3 SITL (ap-sitl), `examples/sitl-nav-labs/extnav_feed.py` и `analyze.py` (pymavlink, `MAVLINK20=1`); для железа — поток с дальномером (пример — Matek 3901-L0X), UWB или mocap, сетчатая клетка или привязь
> - **Исходные данные:** нет; параметры поверх `copter.parm` и команды запуска — в тексте и README папки `examples/sitl-nav-labs/` (там же `indoor.parm`)
> - **Шаги:** 1–5 — SITL: арм без origin, базовый полёт, развёртка задержки, скачок источника, перепутанные оси; затем железо: А — поток в комнате (пункты 1–3 без пропов, 4 — полёт), Б — UWB или mocap
> - **Ожидаемый результат:** отказ и успешный арм; ошибка `XKF1` к истине и `XKF4.SP`; таблица развёртки Δτ, p95, max инновации и `SP`; два лога скачка 2 м; на железе — `OF.flowX` / `OF.bodyX` до и после `FLOW_FXSCALER`, проход руками, Loiter 60 с
> - **Критерии зачёта:** базовый полёт p95 ≤ 0.05 м и `XKF4.SP < 0.2`; развёртка минимум из пяти точек, при Δτ = 200 мс p95 около 0.5 м; на железе проход 3 м с ошибкой ≤ 0.3 м и Loiter с уходом ≤ 0.5 м, возврат в ±0.5 м после квадрата 2 × 2 м; UWB или mocap — критерии раздела B; полностью — в «Самопроверке» в конце
> - **Типичные ошибки:** `PreArm: AHRS: waiting for home` — не задан origin; расходящаяся спираль при `XKF4.SP` 5–7 и молчащем failsafe — перепутаны оси ENU и NED; раскачка при нормальном `SP` — задержка больше `VISO_DELAY_MS`; рывок посреди висения — скачок без `reset_counter`
> - **Безопасность:** калибровки и проход руками — пропы сняты; первый подлёт в AltHold, 30 с на 0.5–1.5 м, затем Loiter на 1 м; UWB или mocap — на привязи или в сетке, mocap Stabilize → AltHold → Loiter → Guided; сетчатая клетка, все снаружи, или никого ближе 15 м (7″+ — 30 м); палец на AltHold (mocap — Stabilize); уход > 1 м, качание или `EKF variance` — AltHold, посадка

Стенд: ArduCopter из тега Copter-4.6.3 (сборка — ap-sitl), запуск напрямую, свой экземпляр `-I 1` (MAVLink на TCP 5770): `arducopter -w -S -I 1 --model + --speedup 1 --home -35.363261,149.165230,584,353 --defaults defaults.parm`. Параметры поверх `copter.parm`:

Параметры и выводы ниже сняты на Copter-4.6.3; в 4.7.3 `ARMING_CHECK 1` называется `ARMING_SKIPCHK 0`, а GPS симулятора в 4.6.3 выключает `SIM_GPS_DISABLE 1` (имя `SIM_GPS1_ENABLE` — из 4.7; в прогоне на 4.6.3 строка `SIM_GPS1_ENABLE 0` проигнорирована как неизвестная, GPS выключен драйвером: `GPS1_TYPE 0`).

```text
SIM_GPS1_ENABLE 0      GPS1_TYPE 0          AHRS_EKF_TYPE 3
VISO_TYPE 1            VISO_DELAY_MS 50     VISO_POS_M_NSE 0.2   VISO_YAW_M_NSE 0.2
EK3_SRC1_POSXY 6       EK3_SRC1_VELXY 0     EK3_SRC1_POSZ 6      EK3_SRC1_VELZ 0    EK3_SRC1_YAW 6
COMPASS_USE 0          COMPASS_USE2 0       COMPASS_USE3 0
ARMING_CHECK 1         FS_EKF_ACTION 1
```

Скрипт `examples/sitl-nav-labs/extnav_feed.py` (pymavlink, 185 строк; там же `indoor.parm`, `analyze.py`, `timeline.py`, `truth_at.py` и команды запуска в README) играет роль mocap-моста: читает `SIM_STATE` на 50 Гц (поля `lat_int/lon_int`: float-поля теряют около метра), переводит в NED от первой точки, добавляет гауссов шум 2 см, держит выборку в очереди `--lag` мс по часам полётника и шлёт `VISION_POSITION_ESTIMATE` на 30 Гц с `covariance[0] = NaN`. Дальше автомат: `SET_GPS_GLOBAL_ORIGIN` → 25 с ожидания → Loiter, арм → Guided, взлёт на 2 м → висение 15 с → квадрат 4 × 4 м на 1.5 м/с → Loiter 10 с → Land. Нужен `MAVLINK20=1`: `covariance` и `reset_counter` — поля-расширения MAVLink 2. `analyze.py` читает `.BIN` через `pymavlink.DFReader` и сравнивает `XKF1.PN/PE` с истиной `SIM.Lat/Lng`.

**Как запустить пять шагов.** Нужны ArduCopter SITL, собранный с тега `Copter-4.6.3` как в `ap-sitl`, pymavlink (`python3 -m pip install pymavlink`) и папка `examples/sitl-nav-labs` из репозитория курса; команды запускай из этой папки. Если pip отвечает `externally-managed-environment` (Ubuntu 24.04, Raspberry Pi OS Bookworm), сначала сделай в этой папке виртуальное окружение, как в `tools-overview`: `python3 -m venv .venv`, затем `source .venv/bin/activate`, и поставь снова. `run_lab.sh` запускает тот же `arducopter` с `copter.parm` плюс `indoor.parm` (экземпляром 3, TCP 5790, и передаёт этот порт скрипту), гоняет `extnav_feed.py` и останавливает SITL, когда скрипт закончил; `MAVLINK20=1` скрипт ставит сам. Запускай `extnav_feed.py` только с SITL: никогда не давай ему адрес реального полётного контроллера, потому что он армит и взлетает. По прогону на шаг, как в README папки:

```bash
export ARDUPILOT=~/ardupilot          # checkout at Copter-4.6.3 with build/sitl/bin/arducopter
export HOME_LOC=-35.363261,149.165230,584,353 LAB_TIMEOUT=400
./run_lab.sh in_noorigin indoor.parm "" extnav_feed.py --no-origin               # step 1
./run_lab.sh in_50_50 indoor.parm "VISO_DELAY_MS 50" extnav_feed.py --lag 50     # step 2
./run_lab.sh in_150_50 indoor.parm "VISO_DELAY_MS 50" extnav_feed.py --lag 150   # step 3, one table row
./run_lab.sh in_jump indoor.parm "" extnav_feed.py --jump 2                      # step 4
./run_lab.sh in_jump_reset indoor.parm "" extnav_feed.py --jump 2 --jump-reset   # step 4, with the reset
./run_lab.sh in_swap indoor.parm "" extnav_feed.py --swap-xy                     # step 5
python3 analyze.py sitl-run/in_50_50/logs/00000001.BIN
unset HOME_LOC LAB_TIMEOUT            # when done: the ros2-nav oa runs expect heading 0
```

Прогон идёт 1–2 минуты реального времени (`--speedup 1`). Строки со временем в квадратных скобках, например `[   29.9s] …`, печатает `extnav_feed.py`, время — это время полётника с загрузки; они же сохраняются в `sitl-run/<имя>/feed.log`. Итоговые строки под ними (`XKF1 vs truth…`, `XKF3…`, `XKF4…`, `VISP…`) берутся из лога через `analyze.py`, последнюю команду выше. Для таблицы шага 3 дай каждому прогону своё имя и выставь `--lag` и `VISO_DELAY_MS` по паре из строки таблицы. Посекундные таблицы шагов 4 и 5 — это `python3 timeline.py <log.BIN> <t0> <t1>` за секунды вокруг события, а строки с правдой шага 5 — `python3 truth_at.py <log.BIN> 48 100`. Числа от прогона к прогону гуляют на несколько процентов.

### Шаг 1. Арминг без GPS и без origin
Запуск с `--no-origin`:

```text
[    5.6s] EKF3 IMU0 is using external nav data
[   29.9s] -> mode LOITER, arming (ARMING_CHECK=1, no GPS)
[   29.9s] COMMAND_ACK arm: result 4
[   29.9s] Arm: AHRS: waiting for home
[   30.4s] PreArm: AHRS: waiting for home
```

EKF уже использует внешнюю навигацию, но без привязки к lat/lon нет «дома». На железе этот отказ ты увидишь первым.

### Шаг 2. Базовый полёт: задержка 50 мс, `VISO_DELAY_MS = 50`
```text
[    4.9s] -> SET_GPS_GLOBAL_ORIGIN sent
[    4.9s] EKF3 IMU0 origin set
[    5.6s] EKF3 IMU0 yaw aligned
[    5.6s] EKF3 IMU0 is using external nav data
[    5.6s] EKF3 IMU0 initial pos NED = -0.0,-0.0,0.0 (m)
[   29.9s] COMMAND_ACK arm: result 0
[   29.9s] -> ARMED, GUIDED takeoff 2.0 m
[   40.0s] -> hover 15.0 s   truth +0.00 -0.03 -1.98  est -0.01 -0.02 -1.98
[   55.0s] -> square 4.0 m at 1.5 m/s
[   69.0s] -> square done, LOITER 10 s
[   83.4s] SIM Hit ground at 0.499274 m/s
XKF1 vs truth in flight: horiz mean 0.013 p95 0.029 max 0.044 m | vert mean 0.030 max 0.052 m (n=556)
XKF3 |IPN,IPE| in flight: mean 0.021 max 0.081 m; |IPD| max 0.060 m
XKF4 in flight: SP mean 0.01 max 0.05; samples with SP>1: 0/556; SH max 0.06; TS!=0: 556
VISP: 1402 msgs, ignored 0; last PErr 0.20000000298023224 AErr 0.20000000298023224
```

Курс выровнялся по внешнему yaw без компаса, арм в Loiter прошёл со всеми проверками. Ошибка оценки 1.3 см при шуме источника 2 см — фильтр усредняет. `VISP.PErr = 0.2` (float32) подтверждает, что вместо `NaN` взят `VISO_POS_M_NSE`.

### Шаг 3. Развёртка задержки
Семь запусков: транспортная задержка `--lag` против `VISO_DELAY_MS` (метки времени в сообщении при этом идеальные — время съёмки по часам полётника):

| Задержка / `VISO_DELAY_MS`, мс | Δτ, мс | Ошибка XKF1: среднее / p95 / max, м | max модуля инновации, м | `XKF4.SP` max | Квадрат, с | Итог |
|---|---|---|---|---|---|---|
| 50 / 50 | 0 | 0.013 / 0.029 / 0.044 | 0.08 | 0.05 | 14.0 | норма |
| 250 / 250 | 0 | 0.027 / 0.053 / 0.089 | 0.07 | 0.05 | 14.0 | норма |
| 150 / 50 | 100 | 0.066 / 0.242 / 0.280 | 0.13 | 0.08 | 14.0 | заметно в логе |
| 250 / 50 | 200 | 0.158 / 0.514 / 0.644 | 0.28 | 0.19 | 18.8 | перелёты углов |
| 300 / 50 | 250 | 0.263 / 0.785 / 0.915 | 0.40 | 0.28 | 20.9 | колебания, висит на 1.71 м вместо 2 |
| 600 / 250 | 350 | 0.667 / 3.113 / 3.865 | 1.25 | 0.85 | 26.5 | раскачка до 3.9 м, висит на 1.31 м |
| 600 / 50 | 550 | 5.125 / 31.0 / 46.4 | 40.8 | 5.69 | — | падение |

{{diagram:chart-nav-indoor-lag|Ошибка растёт быстрее модели v·Δτ: при 200 мс нескомпенсированной задержки p95 уже 0.51 м вместо 0.30 м, потому что к отставанию оценки добавляется раскачка контура позиции. Компенсированные 250 мс (250 / 250) неотличимы от 50 мс.}}

Три вывода. **Компенсированная задержка почти бесплатна:** 250 / 250 летает как 50 / 50. **Метки времени не спасают:** в запусках 150–300 / 50 поле `usec` было точным, а ошибка росла — работает только `VISO_DELAY_MS`. **EKF задержку не отбраковывает:** до Δτ = 350 мс `SP` меньше 1, ни одного отказа слияния — ворота 5σ шириной около 1.5 м пропускают отставание в десятки сантиметров, а разваливается управление. Отбраковка началась только на 550 мс:

```text
[   40.5s] -> hover 15.0 s   truth +0.01 -0.01 -0.56  est -0.04 -0.04 -1.56
[   71.4s] EKF3 lane switch 1
[   78.2s] SIM Hit ground at 1.426608 m/s
[   80.3s] EKF variance
[   80.3s] EKF Failsafe: changed to LAND Mode
XKF4 in flight: SP mean 0.87 max 5.69; samples with SP>1: 139/719; SH max 2.67; TS!=0: 719
```

Уже на висении оценка высоты (−1.56 м) разошлась с истиной (−0.56 м): `POSZ = 6` тоже живёт с этой задержкой. Failsafe сработал через 2 с **после** удара о землю. Рабочий способ настройки на железе — тот же, что в таблице: рывки по крену и тангажу в Loiter, в логе `XKF3.IPN/IPE`; `VISO_DELAY_MS` меняешь шагом 20 мс (с перезагрузкой) до минимума инноваций.

### Шаг 4. Скачок источника: без `reset_counter` и с ним
На 5-й секунде висения мост начинает слать позу, сдвинутую на +2 м по северу (`--jump 2`). Лог раз в секунду (`timeline.py`), без сброса:

```text
    t   VISP.PX  XKF1.PN  XKF1.PE  XKF3.IPN  XKF3.IPE  XKF4.SP
  44.2    -0.04    -0.00    -0.01     -0.01     -0.02     0.02
  45.2     2.02    -0.01    -0.02     -2.00      0.03     1.36
  46.3     2.00    -0.01    -0.01     -1.99      0.03     1.12
  47.3     1.86     1.70    -0.05      0.08     -0.01     0.11
  48.4    -0.29     0.55    -0.05      0.38     -0.03     0.27
  49.4    -1.23    -0.85    -0.05      0.22      0.00     0.14
```

`SP = 1.36` при инновации 2.00 м — ворота были 2.00 / 1.36 = 1.47 м, как и даёт формула при σ_P ≈ 0.06 м и σ_R = 0.2 м. Измерения отбрасывались 1.7 с (17 выборок `SP > 1`), пока без коррекции не выросла P; затем EKF принял «новую» позицию, контроллер увидел ошибку 2 м и бросил аппарат на юг: истина −2.64 м через 3.5 с после скачка (перелёт на 0.6 м), и через 9 с аппарат всё ещё в 0.6 м от цели. С `--jump-reset` (`reset_counter = 1` в том же пакете):

```text
  44.2    -0.01    -0.01     0.00      0.00     -0.02     0.01
  45.2     2.01     2.04     0.01      0.04     -0.02     0.01
  46.3     2.03     2.01     0.02     -0.02      0.00     0.03
```

Оценка переставлена за один шаг, `SP` не шелохнулся, истинная позиция осталась в ±0.07 м: цель Loiter сдвинулась вместе с оценкой.

### Шаг 5. Перепутанные оси
`--swap-xy`: мост шлёт (восток, север) вместо (север, восток) — классика ENU → NED. На земле всё нули, арм проходит. Дальше:

```text
    t   VISP.PX  XKF1.PN  XKF1.PE  XKF3.IPN  XKF3.IPE  XKF4.SP
  38.4    -0.25    -0.13     0.10      0.06     -0.06     0.06
  40.4    -1.51    -0.76     0.73      0.50     -0.46     0.52
  42.5    -8.23    -1.11     1.08      6.70     -6.62     5.52
  46.7   -29.64    -0.99     0.93     27.91    -27.80     5.34
  48.8   -45.64   -44.68    44.37      0.05     -0.10     0.06
  61.6  -177.88  -226.35   202.92    -47.55     43.41     6.10
  61.8                                                       EKF3 lane switch 1
```

Истина по `SIM` в те же моменты (`truth_at.py`):

```text
t= 48.0  truth N +39.46 E -39.64   XKF1 PN -39.91 PE +39.67
t=100.0  truth N +435.44 E -480.68   XKF1 PN -481.69 PE +436.38
```

Оценка — зеркало истины относительно диагонали, и любое смещение превращается в положительную обратную связь: аппарат «исправляет» ошибку, улетая от цели. EKF отбраковывает измерения (`SP` 5–7), но через 7 с без позиции (`posRetryTimeNoVel_ms`) сбрасывается на источник — и цикл повторяется. За 70 с — 650 м от точки взлёта, **EKF failsafe не сработал ни разу**, в сообщениях только `lane switch`. Вывод для железа: фильтр не защитит от неправильных осей, защищает только проверка руками до взлёта.

Поток в SITL (`FLOW_TYPE = 10`, `RNGFND1_TYPE = 100`) — шаг 3 модуля est-alt-sources; сравни дрейф `XKF1` с этим стендом.

### Переход на реальное железо
**А. Поток + дальномер в комнате (от 3 × 3 м, текстурный пол, свет).** Пример: Matek 3901-L0X по MSP — `SERIALx_PROTOCOL = 32`, `FLOW_TYPE = 7`, `RNGFND1_TYPE = 32`, `RNGFND1_ORIENT = 25`; его дальномер работает до 2 м, под высоту больше — отдельный лидар.
1. **Пропы сняты.** `LOG_DISARMED = 1`. В GCS `opt_m_x`, `opt_m_y`, `opt_qua` не нули; дальномер на полу показывает `RNGFND1_GNDCLR` ± 0.1 м (до 4.7 — `RNGFND1_GNDCLEAR`, см), в руках на 1 м — 1.0 ± 0.05 м.
2. **Калибровка масштаба, пропы сняты.** Аппарат на уровне глаз, крен ±15° за секунду туда и обратно, 5–10 раз; то же по тангажу. В логе `OF.flowX` против `OF.bodyX` и `IMU.GyrX`: формы совпадают, масштаб выравнивается `FLOW_FXSCALER = (body/flow − 1) · 1000`. Знак обратный или корреляции нет — `FLOW_ORIENT_YAW` или датчик смотрит не вниз.
3. **Проход руками, пропы сняты.** `EK3_SRC1_VELXY = 5`, `POSXY = 0`, `POSZ = 1`, `YAW = 1`, origin задан с GCS. Пронеси аппарат на высоте 1 м по прямой 3 м и обратно: на карте он должен уйти на 3 ± 0.3 м в ту же сторону и вернуться в ±0.3 м.
4. **Пропы ставятся только здесь.** Первый подлёт — AltHold, `EK3_SRC1_VELXY = 0`: 30 с на 0.5–1.5 м, в логе `XKF5.rng` следует за высотой, `OF.bodyX/Y` повторяют гироскоп. Затем `VELXY = 5`, взлёт в Loiter на 1 м, палец на тумблере AltHold; свободное место вокруг (сетчатая клетка, все снаружи сетки, или никого ближе 15 м (для 7″ и крупнее — 30 м)): аппарат на плохом потоке набирает максимальный наклон без предупреждения. Прерывание: уход больше 1 м, качание, любое `EKF variance`.

Приёмка:
- Loiter 60 с на 1 м без стиков, уход не больше 0.5 м
- `XKF5.FIX/FIY` без систематического сдвига
- после квадрата 2 × 2 м возврат в ±0.5 м

**Б. UWB или mocap — что считать готовым.**
- UWB (4 якоря, тег на UART): на земле через минуту позиция прыгает в `BCN_LATITUDE/LONGITUDE` и стоит в пределах ±0.3 м; `BCN.D0…D3` совпадают с рулеткой до 0.2 м в четырёх точках площадки; проход руками по периметру повторяет форму на карте; `XKF4.SP < 0.5`. Полёт: на привязи или в сетке, все снаружи, AltHold → Loiter на 1–1.5 м, палец на тумблере AltHold, удержание ±0.5 м. Прерывание: AltHold и посадка при сносе больше 1 м, раскачке или любом `EKF variance`.
- Mocap: поза приходит на полётник ≥ 30 Гц без пропусков длиннее 100 мс (`VISP` в логе, `LOG_DISARMED = 1`); проверка осей руками из ловушки 1 пройдена; `VISO_DELAY_MS` подобран, `|XKF3.IPN/IPE| < 0.1 м` на рывках; закрытие маркеров рукой на 2 с даёт `VisOdom: not healthy`, а не замёрзшую позу; перекалибровка объёма увеличивает `reset_counter`. Первый полёт — на привязи или в сетке, Stabilize → AltHold → Loiter → Guided, тумблер Stabilize под пальцем. Приёмка: висение 60 с в ±5 см от точки по данным mocap.

Самопроверка: лабораторная выполнена, когда (SITL): воспроизведён отказ `AHRS: waiting for home` и арм в Loiter после `SET_GPS_GLOBAL_ORIGIN` без пропуска проверок (`ARMING_SKIPCHK = 0`; в прогоне на 4.6.3 — `ARMING_CHECK = 1`); базовый полёт дал ошибку `XKF1` к истине p95 ≤ 0.05 м и `XKF4.SP < 0.2`; собрана таблица развёртки минимум из пяти точек с Δτ, p95, max инновации и `SP`, и её строки ложатся рядом с таблицей шага 3 (компенсированные 250 / 250 неотличимы от 50 / 50, при Δτ = 200 мс p95 около 0.5 м), назван Δτ, на котором появляется `SP > 1` (в прогоне модуля — только 550 мс), и записано, почему управление ломается раньше, — сверь с выводом шага 3: ворота 5σ шириной около 1.5 м пропускают отставание в десятки сантиметров; получены оба лога скачка 2 м: без `reset_counter` — отбраковка (`SP > 1` около 1.7 с) и рывок аппарата, с `reset_counter` — оценка переставлена за один шаг, `SP` около нуля. (Железо, если есть): таблица `OF.flowX` / `OF.bodyX` до и после `FLOW_FXSCALER`; лог прохода руками 3 м с ошибкой ≤ 0.3 м; Loiter 60 с по потоку с уходом ≤ 0.5 м; для UWB или mocap — выполнены критерии раздела Б.

## diagnostics
- **Симптом:** `PreArm: AHRS: waiting for home` при работающем источнике
  - Возможная причина: не задан origin — без GPS его некому поставить.
  - Что сделать: `SET_GPS_GLOBAL_ORIGIN` с GCS («Set EKF origin here») или из моста сразу после старта потока; `AHRS_OPTIONS` биты 3 и 4 (с 4.7).
- **Симптом:** `PreArm: Need Position Estimate` или `VisOdom: not healthy`
  - Возможная причина: поза не доходит (не тот порт или sysid, пауза больше 300 мс); `ODOMETRY` с `frame_id` не `MAV_FRAME_LOCAL_FRD`; `VISO_TYPE = 0`; `EK3_SRC1_POSXY` не 6.
  - Что видно в логе: сообщений `VISP` нет или в них `Ign = 1`.
  - Что сделать: `LOG_DISARMED = 1`, найти `VISP`; проверить `SERIALx_PROTOCOL = 2` (в MAVLink 1 нет `covariance` и `reset_counter`) и frame в сообщении.
- **Симптом:** сразу после взлёта аппарат уходит по расходящейся спирали, `XKF4.SP` 5–7, failsafe молчит
  - Возможная причина: перепутаны оси или знак (ENU вместо NED, yaw с другим нулём).
  - Что видно в логе: `VISP.PX/PY` растут в сторону, перпендикулярную или противоположную `XKF1.PN/PE`; сбросы EKF на источник каждые 7 с.
  - Последствия: в SITL 650 м за 70 с; в зале — стена через секунду.
  - Что сделать: Stabilize и посадка; проверка осей руками без пропов.
- **Симптом:** в Loiter аппарат раскачивается, перелетает точки, просаживает высоту; `SP` при этом в норме
  - Возможная причина: задержка источника больше `VISO_DELAY_MS` (или `GPS1_DELAY_MS` для `GPS_INPUT`, `EK3_FLOW_DELAY` для потока).
  - Что видно в логе: `XKF3.IPN/IPE` растут на манёвре и падают на висении, по форме повторяют скорость.
  - Что сделать: измерить полную задержку, записать в `VISO_DELAY_MS`, перезагрузить; больше 250 мс — чинить конвейер (провод вместо Wi-Fi), а не параметр.
- **Симптом:** рывок на 1–3 м посреди висения, затем затухающие колебания
  - Возможная причина: источник скачком сменил позу (loop closure, перекалибровка, потеря и новый захват тела) без `reset_counter`.
  - Что видно в логе: `VISP.PX/PY` ступенькой, `XKF4.SP > 1` на 1–2 с, `VISP.Rst` не изменился.
  - Что сделать: мост увеличивает `reset_counter`; для `GPS_INPUT` и `/ap/tf` — не допускать скачков или перейти на `VISION_POSITION_ESTIMATE`.
- **Симптом:** по потоку Loiter медленно ползёт, по кругу или в одну сторону
  - Возможная причина: это свойство — позиции нет, интегрируется скорость; сильнее при неверном `FLOW_FXSCALER`, `FLOW_ORIENT_YAW`, ошибке дальномера. Срыв на высоте или скорости — дальномер вне диапазона (`RFND.Stat` не 4) или скорость выше `(EK3_FLOW_MAX − 1) · h`.
  - Что сделать: калибровка масштаба; лидар с запасом по дальности; принять дрейф 1–3 % пути или добавить источник позиции.
- **Симптом:** UWB-позиция прыгает на 0.5–2 м у стен, высота гуляет
  - Возможная причина: отражения, якорь без прямой видимости; якоря в одной плоскости.
  - Что сделать: якоря выше голов и на разной высоте; `EK3_SRC1_POSZ = 1`; площадку внутрь прямоугольника якорей.

## checklist
- Таблица `EK3_SRC1_*` под свой источник; курс — не компас, если есть альтернатива
- Оси проверены руками: вперёд, вправо, вверх, поворот
- Полная задержка измерена и записана в `VISO_DELAY_MS` (≤ 250 мс), перезагрузка
- Origin задаётся автоматически при старте моста
- Мост перестаёт слать при потере трекинга и увеличивает `reset_counter` при скачке
- `LOG_DISARMED = 1` на стенде; `VISP`, `XKF3`, `XKF4.SP` просмотрены до пропов
- Тумблер режима без позиции (AltHold / Stabilize) под пальцем

## references
- ArduPilot source — EKF source selection, значения EK3_SRCx (`libraries/AP_NavEKF/AP_NavEKF_Source.cpp`, Copter-4.6.3) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.6.3/libraries/AP_NavEKF/AP_NavEKF_Source.cpp | primary | A
- ArduPilot source — приём VISION_POSITION_ESTIMATE / ODOMETRY, origin, коррекция времени (`libraries/GCS_MAVLink/GCS_Common.cpp`) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.6.3/libraries/GCS_MAVLink/GCS_Common.cpp | primary | A
- ArduPilot source — время измерения ExternalNav и предел задержки 250 мс (`AP_NavEKF3_Measurements.cpp`, `AP_NavEKF3_core.cpp`) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.6.3/libraries/AP_NavEKF3/AP_NavEKF3_Measurements.cpp | primary | A
- ArduPilot source — внешняя одометрия через DDS, `/ap/tf` (`libraries/AP_DDS/AP_DDS_External_Odom.cpp`) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.6.3/libraries/AP_DDS/AP_DDS_External_Odom.cpp | primary | A
- ArduPilot Copter — EKF Source Selection and Switching (наборы, тумблер, EK3_SRC_OPTIONS) | https://ardupilot.org/copter/docs/common-ekf-sources.html | primary | A
- ArduPilot Copter — Non-GPS Navigation (список систем, origin, AHRS_OPTIONS) | https://ardupilot.org/copter/docs/common-non-gps-navigation-landing-page.html | primary | A
- ArduPilot Copter — Optical Flow Sensor Testing and Setup (калибровка, первые полёты) | https://ardupilot.org/copter/docs/common-optical-flow-sensor-setup.html | primary | A
- ArduPilot Copter — Vicon Positioning System (GPS_INPUT, GPS1_TYPE 14) | https://ardupilot.org/copter/docs/common-vicon-for-nongps-navigation.html | primary | A
- ArduPilot Copter — Pozyx / Nooploop Beacons (BCN_*, раскладка якорей) | https://ardupilot.org/copter/docs/common-nooploop.html | primary | A
- PX4 source — параметры EKF2 v1.18.0 (`src/modules/ekf2/module.yaml`, `params_external_vision.yaml`, `params_optical_flow.yaml`) | https://github.com/PX4/PX4-Autopilot/tree/v1.18.0/src/modules/ekf2 | primary | A
- PX4 Guide — Using Vision or Motion Capture Systems for Position Estimation | https://docs.px4.io/v1.18/en/ros/external_position_estimation.html | primary | A
- MAVLink common.xml — VISION_POSITION_ESTIMATE (102), SET_GPS_GLOBAL_ORIGIN (48), reset_counter | https://github.com/mavlink/mavlink/blob/master/message_definitions/v1.0/common.xml | primary | A

## notes
Числа лабораторной — ArduCopter 4.6.3 SITL без ветра; на железе вибрации расширяют P, и пороги по Δτ сдвигаются. Имена параметров в тексте — для 4.7.3; в 4.6 `ARMING_SKIPCHK` назывался `ARMING_CHECK` (смысл обратный), `RNGFND1_MAX` — `RNGFND1_MAX_CM` (см), `EK3_FLOW_MAX` — `EK3_MAX_FLOW`; значения `EK3_SRCx` и `VISO_*` те же. Точности UWB и mocap в таблице — типичные значения производителей, не измерения автора.

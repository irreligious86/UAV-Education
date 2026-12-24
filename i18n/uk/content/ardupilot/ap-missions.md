---
id: ap-missions
title: "Місії та планування"
level: L2
readingTime: 35 хв
firmware: ArduPilot 4.7 (звірено з 4.7.3; лабораторну знято на SITL 4.7.2)
status: published
added: 2026-11-07
tags:
  - місії
  - AUTO
  - waypoints
related:
  - ap-sitl
  - ap-ekf
next:
  - ap-ekf
source: i18n/en/content/ardupilot/ap-missions.md
source_hash: 6b74234e7a0a
---

## summary
Місія в ArduPilot — список команд, який FC виконує сам у режимі AUTO: злетіти, пройти точки, зняти кадр, повернутися. Модуль пояснює, з чого складається місія, чим навігаційні команди відрізняються від DO- і CONDITION-команд, як рахується висота, де дім і що відбувається при втраті зв'язку посеред маршруту. Практика — на SITL, за схемою «маршрут окремо, сценарій окремо».

## theory
### Три типи команд
- **NAV** — куди летіти. `NAV_TAKEOFF` (22), `NAV_WAYPOINT` (16), `NAV_LOITER_TIME` (19), `NAV_RETURN_TO_LAUNCH` (20), `NAV_LAND` (21). Місія йде від однієї NAV-команди до наступної.
- **DO** — що зробити дорогою, не змінюючи маршруту: `DO_CHANGE_SPEED` (178), `DO_SET_SERVO` (183), `DO_SET_CAM_TRIGG_DIST` (206), `DO_JUMP` (177) для циклів.
- **CONDITION** — почекати умови перед наступною DO-командою: `CONDITION_DELAY` (112), `CONDITION_DISTANCE`.

Числа в дужках — коди MAV_CMD: так команди виглядають у файлі місії і в MAVLink.

### Як виконується список
Місія зберігається в FC як пронумерований список, `seq` 0 — завжди дім: при завантаженні апарат підставляє туди свою домашню точку, а поки дім не встановлено, віддає нулі (у вивантаженні кроку 4 рядок 0 — `0.0000000 0.0000000`). Реальні команди починаються з `seq` 1, кількість команд разом із домом — параметр лише для читання `MIS_TOTAL`.

Виконавець (`libraries/AP_Mission/AP_Mission.cpp`, `advance_current_nav_cmd`) тримає одну поточну NAV-команду й одну поточну DO-команду. Коли NAV завершено (проміжна точка без затримки — коли ціль траєкторії дійшла до точки; точка із зупинкою — коли апарат усередині `WP_RADIUS_M`; зліт — коли набрано висоту), він іде списком уперед: зустрінуту DO-команду запускає, а наступну NAV робить поточною. Тому DO-команда, що стоїть **після** NAV №N, спрацьовує в момент приходу в точку N, тобто діє на ділянку до наступної точки. У прогоні кроку 4 це видно за рядками `Mission: 2 ChangeSpeed` і `Mission: 3 WP` в одну й ту саму секунду — одразу після завершення зльоту. CONDITION-команда тримає наступні DO-команди, поки її умову не виконано, але не зупиняє політ до поточної точки.

### DO_JUMP і DO_CHANGE_SPEED
`DO_JUMP` (177): `param1` — номер команди, куди стрибнути (`seq`), `param2` — скільки разів повторити, −1 — нескінченно. Повтор 1 означає, що ділянка між ціллю і стрибком пролітається **двічі**: перший раз за порядком, другий — після стрибка. У прогоні: точки 3→4, `Mission: 5 Jump 1/1`, знову 3→4, потім стрибок пропускається і місія йде до команди 6. Лічильники стрибків скидаються при новому запуску місії, а скінченний лічильник обнуляється і після завершення свого циклу — повернеш місію до початку циклу, і він відпрацює знову (біт 3 `MIS_OPTIONS` DontZeroCounter це вимикає, але для Copter у списку опцій його не вказано); кількість `DO_JUMP`, що відстежуються в одній місії, — до 100 на платах із пам'яттю класу ≥ 500 КБ і 15 на решті (`AP_Mission.h:29–33`). Ціль може бути й DO-командою — вона виконається, і політ піде до наступної за нею NAV; ціль 0 або ≥ `MIS_TOTAL` завершує місію. `DO_JUMP` з −1 і без виходу — нескінченний обліт до розряду батареї; вийти з такого циклу можна лише зміною режиму — пілотом або GCS — чи спрацюванням failsafe (батарея, RC, GCS) або геозони.

`DO_CHANGE_SPEED` (178): `param1` — тип швидкості (0 — повітряна, 1 — шляхова, 2 — набір, 3 — зниження), `param2` — швидкість у м/с, `param3` — газ у відсотках (−1 — не змінювати; Copter його ігнорує). У Copter типи 0 і 1 обидва змінюють горизонтальну швидкість `WP_SPD`, 2 і 3 — `WP_SPD_UP` і `WP_SPD_DN` (`ArduCopter/mode_auto.cpp:1991`); значення ≤ 0 ігнорується. Нова швидкість діє до кінця місії або до наступної `DO_CHANGE_SPEED`, параметр `WP_SPD` при цьому не змінюється.

### Час ділянки
Генератор траєкторії розганяє апарат із прискоренням не більше `WP_ACC` (2.5 м/с²) до швидкості ділянки v і гальмує перед точкою, а прискорення змінюється не швидше за ривок `WP_JERK` (1 м/с³, `AC_WPNav.cpp:37`). Для ділянки d із зупинками на початку і в кінці, якщо d помітно довша за v²/a:

t ≈ d / v + v / a + a / J,

де J = `WP_JERK`. Без останнього доданка виходить трапеція швидкості — навчальна модель без обмеження ривка (її рахує задача модуля).

Для 100 м із зупинками: при 5 м/с ≈ 20 + 2 + 2.5 = 24.5 с, при 10 м/с ≈ 10 + 4 + 2.5 = 16.5 с. Незалежний прогін у SITL 4.7.2 із зупинкою в кожній точці (точки із затримкою 3 с) дав 24.1–24.6 с і 16.8–16.9 с руху. У кроці 4 проміжні точки проходяться **без зупинки**, тому формулу він не перевіряє: ділянки там коротші — 20.6–21.6 с на 5 м/с (≈ d/v плюс поворот), 14.0–14.8 с на 10 м/с, перша ділянка після зльоту — 23.2 с. Це орієнтир курсу для бюджету часу: до суми ділянок додавай зліт, посадку, вітер і 10–20 % запасу.

### Кінець місії
Якщо остання команда — звичайна точка, а не `NAV_RETURN_TO_LAUNCH` або `NAV_LAND`, Copter після закінчення списку **лишається в AUTO** і висить на місці (`ModeAuto::exit_mission`: `loiter_start()`), а якщо позиція погана — переходить у LAND; якщо апарат уже на землі — дизармиться. У прогоні через 20 с після останньої точки: режим AUTO, 20.0 м, заармлений, швидкість 0.01 м/с. Апарат, що висить в AUTO, витрачає батарею, поки не спрацює батарейний failsafe, тому правило (орієнтир курсу): остання команда місії — `NAV_RETURN_TO_LAUNCH` або `NAV_LAND`. `MIS_OPTIONS` біт 2 (ContinueAfterLand) дозволяє продовжити місію після `NAV_LAND` посеред списку — для доставки з посадкою.

### Завантаження і вивантаження — діалог
Завантаження йде за протоколом MAVLink Mission: клієнт шле `MISSION_COUNT`, далі **апарат** запитує кожну команду за номером (ArduPilot 4.7, як і раніше, шле старий `MISSION_REQUEST(seq)`; специфікація та інші автопілоти — `MISSION_REQUEST_INT`, тому приймай обидва), клієнт відповідає `MISSION_ITEM_INT`, наприкінці апарат шле `MISSION_ACK` (0 — `MAV_MISSION_ACCEPTED`). Вивантаження — дзеркально: клієнт шле `MISSION_REQUEST_LIST`, отримує `MISSION_COUNT`, сам запитує кожну команду і наприкінці відповідає `MISSION_ACK`. Координати в `MISSION_ITEM_INT` — цілі градуси × 10⁷, висота — float у метрах; frame 3/6 — відносно дому. Спостереження з прогону: у перші секунди після старту SITL завантаження може отримати відмову, тому скрипт кроку 4 чекає 10 с за годинником прошивки.

{{diagram:mavlink-mission-seq|Завантаження місії веде апарат: він сам запитує кожну команду за номером, а втрачену відповідь запитує повторно.}}

### Довідник: команди і параметри місії (Copter 4.7.2)
| Команда / параметр | Код / типово | Параметри або зміст | Пастка |
|---|---|---|---|
| `NAV_WAYPOINT` | 16 | p1 — затримка в точці, с; lat/lon/alt | без затримки точка проходиться без зупинки |
| `NAV_TAKEOFF` | 22 | alt — висота зльоту | на землі в AUTO потрібен газ або `AUTO_OPTIONS` біт 1 |
| `NAV_LAND` | 21 | lat/lon = 0 — на місці | без `MIS_OPTIONS` біт 2 місія на ній закінчується |
| `NAV_RETURN_TO_LAUNCH` | 20 | — | висота за правилами RTL, включно з конусом |
| `DO_JUMP` | 177 | p1 — ціль `seq`, p2 — повтори, −1 — нескінченно | повтор N = N + 1 прохід |
| `DO_CHANGE_SPEED` | 178 | p1 — тип 0…3, p2 — м/с, p3 — газ % або −1 (Copter ігнорує) | діє до кінця місії |
| `CONDITION_DELAY` | 112 | p1 — с | тримає DO, не політ |
| `MIS_TOTAL` | лише читання | кількість команд із домом | |
| `MIS_RESTART` | 0 | 0 — продовжити, 1 — з початку при вході в AUTO | |
| `MIS_OPTIONS` | 0 | Copter: біт 0 — стирати місію при перезавантаженні, біт 2 — продовжувати після посадки | |
| `WP_SPD`, м/с | 10 | горизонтальна швидкість (до 4.7 — `WPNAV_SPEED`, см/с) | `DO_CHANGE_SPEED` її перекриває |
| `WP_ACC`, м/с² | 2.5 | прискорення (до 4.7 — `WPNAV_ACCEL`, см/с²) | входить у t ≈ d/v + v/a + a/J |
| `WP_JERK`, м/с³ | 1 | ривок — швидкість зміни прискорення | додає ≈ a/J до ділянки із зупинками |
| `WP_RADIUS_M`, м | 2 | радіус «досягнуто» для точки із зупинкою; для прольотних — радіус зрізання кута (до 4.7 — `WPNAV_RADIUS`, см) | проміжні точки без затримки радіусом не перевіряються |
| `AUTO_OPTIONS` | 0 | біт 0 — арм в AUTO, біт 1 — зліт без підйому газу | для скриптів і SITL |

### Висота
У кожної точки є система відліку (frame). Для місій майже завжди беруть висоту **відносно дому** (`MAV_FRAME_GLOBAL_RELATIVE_ALT`, код 3): «100 м» означає 100 м над точкою арму. Абсолютна висота над рівнем моря (`MAV_FRAME_GLOBAL`, 0) потрібна рідко і легко призводить до помилки в сотні метрів. Висота над рельєфом (terrain) потребує даних про місцевість.

### Дім
Домашня точка для Copter — місце, де апарат заармився. RTL повертає туди, а не туди, де стоїть пілот. Якщо стартував із даху машини і переїхав — дім залишився на старому місці. У GCS дім можна перевстановити до зльоту.

### Запуск і відновлення
Місія Copter зазвичай починається з `NAV_TAKEOFF`. Перехід в AUTO на землі із заармленим апаратом запускає зліт після підйому газу пілотом (або одразу, якщо в `AUTO_OPTIONS` увімкнено біт 1 «Allow Takeoff Without Raising Throttle»); у SITL — `rc 3 1500`. Типово при повторному вході в AUTO місія продовжується з поточної команди; параметр `MIS_RESTART` змушує починати з першої.

### Failsafe в місії
Втрата радіозв'язку під час AUTO поводиться за `FS_THR_ENABLE` (RTL, Land, SmartRTL…), а продовження місії вмикається бітом 0 `FS_OPTIONS`. Для автономних польотів поза межами видимості це рішення ухвалюють до зльоту, а не за фактом. Втрата GCS — окремий параметр `FS_GCS_ENABLE`. Батарейний failsafe (`BATT_FS_LOW_ACT`, `BATT_FS_CRT_ACT`) перебиває місію.

{{lesson:ap-safety-fs|Яку дію failsafe обрати для автономної місії і як перевірити її в SITL до вильоту.}}

### Файл місії
GCS зберігають місію в текстовий файл формату `QGC WPL 110`: по рядку на команду — номер, прапорець поточної, frame, код команди, чотири параметри, широта, довгота, висота, прапорець автопродовження. Такий файл зручно зберігати в git поруч із параметрами.

### Команди, які варто знати напам'ять
- NAV: `NAV_WAYPOINT` (p1 — затримка в точці, с), `NAV_TAKEOFF` (alt), `NAV_LAND`, `NAV_RETURN_TO_LAUNCH`, `NAV_LOITER_TIME/TURNS/UNLIM`, `NAV_SPLINE_WAYPOINT` (сплайн), `NAV_DELAY`
- DO: `DO_SET_SERVO`, `DO_SET_RELAY`, `DO_DIGICAM_CONTROL`, `DO_SET_CAM_TRIGG_DIST` (зйомка через кожні N м — основа фотограмметрії), `DO_CHANGE_SPEED`, `DO_SET_ROI` (націлити гімбал/ніс), `DO_JUMP` (цикл, з лічильником), `DO_LAND_START` (точка входу посадкової послідовності для failsafe), `DO_SET_HOME`
- CONDITION: `CONDITION_DELAY`, `CONDITION_DISTANCE`, `CONDITION_YAW`
Параметри виконання:
- `WP_SPD` (м/с горизонталь, типово 10), `WP_SPD_UP/DN` (2.5 і 1.5 м/с), `WP_RADIUS_M` (радіус захоплення, 2 м), `WP_ACC` (2.5 м/с²) (до 4.7 — `WPNAV_SPEED`, `WPNAV_SPEED_UP/DN`, `WPNAV_RADIUS`, `WPNAV_ACCEL` у см/с, см і см/с²)
- `WP_YAW_BEHAVIOR` (ніс за курсом/ні)
- `MIS_RESTART` (0 — продовжити з останньої команди при вході в Auto, 1 — з початку)
- `MIS_OPTIONS` (біт 0 — стирати місію при перезавантаженні; біт 1 — враховувати відстань до посадки у failsafe АКБ (лише Plane); біт 2 — продовжувати після посадки)
- `RTL_*` для кінця місії

### Висоти: три системи й одна помилка
Відносна (над домом, `MAV_FRAME_GLOBAL_RELATIVE_ALT`, типово), абсолютна (над рівнем моря — помилка при іншому місці зльоту), terrain (над рельєфом за даними SRTM з GCS або далекоміра, `TERRAIN_ENABLE`, frame «Terrain» у точок і `WP_RFND_USE`/`RTL_ALT_TYPE`). Класична аварія: місія з абсолютними висотами, складена для іншого майданчика на 300 м вище — апарат намагається піти під землю або в небо. Правило (орієнтир курсу): відносні висоти, перевірка в GCS профілем висот над рельєфом.

{{diagram:mission-jump-order|Порядок виконання місії кроку 4: DO-команди спрацьовують на межі ділянок, DO_JUMP з повтором 1 дає другий прохід A–B, а без RTL у кінці апарат висить в AUTO.}}

### Розібраний приклад: зйомка ділянки 300×200 м
Mission Planner → Survey (Grid):
- камера (сенсор, фокус), висота 80 м, перекриття 75/65% → план сам рахує відстань між галсами і `DO_SET_CAM_TRIGG_DIST`
- швидкість 8 м/с (за витримкою камери: розмиття ≤ 1 px → v·t_exp ≤ GSD)
- `NAV_TAKEOFF` 80, галси, `DO_SET_CAM_TRIGG_DIST 0` у кінці, `NAV_RETURN_TO_LAUNCH`
Перевірка: профіль висот, час місії проти ємності АКБ (`BATT_LOW_MAH` із запасом на RTL + запас ємності на повернення), геозона навколо ділянки. Прогін у SITL з тим самим файлом місії — обов'язковий.

{{diagram:mission-alt-frames|Вибір системи висот у місії: Relative для рівної ділянки, Terrain при перепадах рельєфу, Absolute коли задано висоту над рівнем моря.}}

### Місце в системі

- **Отримує:** позицію і точку дому від EKF — AUTO потребує здорової оцінки (`ap-ekf`); дії при втраті зв'язку і розряді АКБ (`ap-safety-fs`); дані рельєфу для висот terrain (`nav-terrain`).
- **Віддає:** точки й обмеження `WP_SPD`, `WP_ACC` — генератору траєкторії (`ctl-guidance`); `DO_SET_CAM_TRIGG_DIST` — зйомці (`per-mapping`); файл місії — прогону в `ap-sitl`.
- **Якщо помилитися тут:** абсолютні висоти в місії, складеній для іншого майданчика → апарат іде під землю або в небо; ловиться профілем висот і прогоном в `ap-sitl`. Час місії більший за ємність АКБ → батарейний failsafe перебиває місію посеред маршруту (`ap-safety-fs`); звідки береться просідання — `f-power`.

## practice
> **Паспорт лабораторної**
> - **Мета:** побудувати місію в SITL через наземну станцію і з коду, прогнати три сценарії на одному маршруті та перевірити в SITL `DO_JUMP`, `DO_CHANGE_SPEED` і кінець списку
> - **Обладнання та ПЗ:** SITL (ArduCopter 4.7.2), Mission Planner або QGC, Python із pymavlink, `check_lab_log.py <лог.bin> --lab mission`
> - **Вихідні дані:** маршрут `ROUTE` як дані; план кроку 4 — квадрат 100 × 100 м на 20 м, швидкості 5 і 10 м/с, без RTL у кінці
> - **Кроки:** 1 — SITL через наземну станцію, 2 — SITL з коду (завантаження місії), 3 — SITL (три сценарії на одному маршруті), 4 — SITL (перехід, швидкість, кінець списку)
> - **Очікуваний результат:** файл `.waypoints`; результат завантаження; три сценарії без координат у коді; вивантажений файл місії, порядок `Reached`, час і швидкість на ділянках
> - **Критерії зарахування:** `Reached` 3, 4, 3, 4, 7, 8; 5.0 ± 0.2 і 10 ± 0.3 м/с; ділянки 20–23 с і 13.5–15.5 с; через 20 с після точки 8 — AUTO на 20 ± 0.5 м; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** завантаження висить — пункти відправлено пачкою, без відповіді на запити; відповідь 13 — `seq` не збігається з позицією; ділянку пройдено тричі — `param2` дорівнює 2; 10 м/с на першій ділянці — `DO_CHANGE_SPEED` стоїть після точки A
> - **Безпека:** робота в SITL — ризиків немає; сценарій із відмовою мотора — лише в SITL (гекса або X8), на реальному апараті — лише октокоптер за `ap-heavy`: від 20 м, без вантажу, нікого ближче 30 м, спостерігач

### Крок 1. Місія в SITL через GCS
1. Запусти SITL у терміналі, в папці `ardupilot` (копія, зібрана за `ap-sitl`): `sim_vehicle.py -v ArduCopter --console --map`. `--console` і `--map` відкривають вікна MAVProxy і потребують робочого столу з графікою; без них MAVProxy працює лише в терміналі, команди ті самі. MAVProxy — наземна станція, яку `sim_vehicle.py` запускає сам; він пересилає телеметрію на UDP-порт 14550 цього комп'ютера.
2. Підключи GCS до цього порту: QGC на тому самому комп'ютері підключається сам, у Mission Planner обери UDP і порт 14550, потім Connect. Якщо GCS на іншому комп'ютері, запускай SITL з `--out <IP_комп'ютера_з_GCS>:14550`.
3. У Mission Planner (Plan) або QGC (Plan) постав TAKEOFF 20 м, три точки, RTL.
4. Запиши місію в апарат і збережи її у файл. Mission Planner зберігає `.waypoints` (формат `QGC WPL 110`), QGC типово — свій формат `.plan`.
5. Арм і AUTO — у консолі MAVProxy (у вікні термінала, де запущено SITL):
```
arm throttle
mode AUTO
rc 3 1500
```
`rc 3 1500` піднімає газ до середини: на землі AUTO починає зліт лише після цього (теорія, «Запуск і відновлення»). У консолі підуть `Mission: 1 Takeoff`, `Mission: 2 WP`, `Reached command #2`.
6. Посеред маршруту введи `mode LOITER`: апарат зависне. Потім `mode AUTO`: місія продовжиться з тієї самої точки, на якій її перервали (`MIS_RESTART` = 0). У прогоні 4.7.2 це виглядало так: `Mission: 3 WP` → LOITER → AUTO → знову `Mission: 3 WP`, `Reached command #3`.

### Крок 2. Та сама місія з коду
Маршрут — дані, сценарій — команди. Приклад завантаження маршруту через pymavlink:

```python
from pymavlink import mavutil

ROUTE = [  # (lat, lon, alt_m) — data only, no commands here
    (-35.3630, 149.1652, 30),
    (-35.3625, 149.1660, 30),
    (-35.3632, 149.1668, 30),
]

m = mavutil.mavlink_connection("tcp:127.0.0.1:5762")
m.wait_heartbeat()
FRAME = mavutil.mavlink.MAV_FRAME_GLOBAL_RELATIVE_ALT_INT  # 6

def item(seq, cmd, lat=0, lon=0, alt=0, p1=0):
    return m.mav.mission_item_int_encode(
        m.target_system, m.target_component, seq, FRAME, cmd,
        0, 1, p1, 0, 0, 0, int(lat * 1e7), int(lon * 1e7), alt)

items = [item(0, mavutil.mavlink.MAV_CMD_NAV_WAYPOINT), item(1, mavutil.mavlink.MAV_CMD_NAV_TAKEOFF, alt=20)]  # seq 0 = home
items += [item(i + 2, mavutil.mavlink.MAV_CMD_NAV_WAYPOINT, *wp) for i, wp in enumerate(ROUTE)]  # seq 2, 3, 4: після дому (0) і TAKEOFF (1)
items.append(item(len(items), mavutil.mavlink.MAV_CMD_NAV_RETURN_TO_LAUNCH))

m.waypoint_clear_all_send()
m.waypoint_count_send(len(items))
for _ in items:
    req = m.recv_match(type=["MISSION_REQUEST", "MISSION_REQUEST_INT"], blocking=True)
    m.mav.send(items[req.seq])
ack = m.recv_match(type="MISSION_ACK", blocking=True)
print("mission upload:", ack.type)  # 0 = MAV_MISSION_ACCEPTED
```

**Як запустити.** Збережи блок як `upload_mission.py`; потрібен pymavlink (`python3 -m pip install pymavlink`). Якщо pip відповідає `externally-managed-environment` (Ubuntu 24.04, Raspberry Pi OS Bookworm), спочатку зроби віртуальне оточення, як у `tools-overview`: `python3 -m venv .venv`, потім `source .venv/bin/activate`, і постав знову. Залиш SITL із кроку 1 запущеним і запусти скрипт в іншому терміналі: `python3 upload_mission.py`. Він підключається до `tcp:127.0.0.1:5762`, другого послідовного порту SITL, бо перший (5760) уже тримає MAVProxy. Вдалий запуск закінчується рядком `mission upload: 0`; будь-яке інше число — код відмови з `MAV_MISSION_RESULT`. Скрипт лише завантажує місію і нікуди не летить: прочитай її назад у наземній станції (Read у Mission Planner, кнопка завантаження з апарата в QGC), щоб побачити три точки, потім армуй і ввімкни AUTO, як у кроці 1.

Завантаження місії — діалог: апарат сам запитує кожну точку за номером, тому відправляти їх «пачкою» не можна.

### Крок 3. Сценарії поверх маршруту
Напиши три сценарії, які приймають маршрут як параметр: «пролетіти», «пролетіти і зробити фото на кожній точці» (`DO_DIGICAM_CONTROL`), «пролетіти з відмовою мотора на другій точці» (тумблер із модуля про Lua). Один маршрут — три сценарії без правки координат. Сценарій із відмовою мотора — лише в SITL (рама гекса або X8); на реальному апараті — лише на октокоптері, за кроком 3 `ap-heavy`:
- від 20 м
- без вантажу
- нікого ближче 30 м
- зі спостерігачем

### Крок 4. DO_JUMP, DO_CHANGE_SPEED і кінець списку — прогін у SITL
Цей крок виконано на ArduCopter 4.7.2 SITL (рама `+`, `--speedup 10`, pymavlink 2.4.50) без MAVProxy і без GCS. Маршрут — квадрат 100 × 100 м на 20 м, словник `ROUTE` (дані); план — список команд (сценарій): зліт, швидкість 5 м/с, точки A і B, `DO_JUMP` на A з повтором 1, швидкість 10 м/с, точки C і D. RTL у кінці **немає** навмисно — щоб побачити, що Copter робить, коли список закінчився. Скрипт завантажує місію, вивантажує її назад у файл `QGC WPL 110`, летить і друкує час кожної ділянки та максимальну швидкість на ній. Запуск: `mkdir run && cd run && python3 ../mission_lab.py ~/ardupilot`, близько 1 хв реального часу.

```python
"""Mission lab: upload, download to a QGC WPL 110 file and fly a mission with DO_CHANGE_SPEED and DO_JUMP
in ArduCopter 4.7.2 SITL; no RTL at the end, to see what the copter does when the list runs out.
Usage: python3 mission_lab.py ~/ardupilot   (run from an empty folder)"""
import math, subprocess, sys, time
from pymavlink import mavutil

AP, C = sys.argv[1], mavutil.mavlink
sitl = subprocess.Popen([AP + "/build/sitl/bin/arducopter", "--model", "+", "--speedup", "10", "-w",
                         "--defaults", AP + "/Tools/autotest/default_params/copter.parm",
                         "--home", "-35.363261,149.165230,584,353"], stdout=open("sitl.out", "w"), stderr=subprocess.STDOUT)
time.sleep(1)
m = mavutil.mavlink_connection("tcp:127.0.0.1:5760"); m.wait_heartbeat()
m.mav.command_long_send(1, 1, C.MAV_CMD_SET_MESSAGE_INTERVAL, 0, 33, 200000, 0, 0, 0, 0, 0)  # GLOBAL_POSITION_INT 5 Hz
LAT0, LON0, K = -35.363261, 149.165230, 111319.5   # home and metres per degree (latitude)
ROUTE = {"A": (100, 0), "B": (100, 100), "C": (0, 100), "D": (0, 0)}   # data: north_m, east_m


def nav(cmd, n=0, e=0, alt=20.0, p=(0, 0, 0, 0)):
    lat, lon = LAT0 + n / K, LON0 + e / (K * math.cos(math.radians(LAT0)))
    return [cmd, *p, int(lat * 1e7), int(lon * 1e7), alt]


def do(cmd, *p):
    return [cmd, *p, *[0] * (4 - len(p)), 0, 0, 0]


plan = [nav(C.MAV_CMD_NAV_WAYPOINT, alt=0),           # 0: home, the vehicle overwrites it
        nav(C.MAV_CMD_NAV_TAKEOFF),                    # 1
        do(C.MAV_CMD_DO_CHANGE_SPEED, 1, 5, -1),       # 2: ground speed 5 m/s, throttle unchanged
        nav(C.MAV_CMD_NAV_WAYPOINT, *ROUTE["A"]),      # 3
        nav(C.MAV_CMD_NAV_WAYPOINT, *ROUTE["B"]),      # 4
        do(C.MAV_CMD_DO_JUMP, 3, 1),                   # 5: back to 3, repeat once
        do(C.MAV_CMD_DO_CHANGE_SPEED, 1, 10, -1),      # 6: 10 m/s
        nav(C.MAV_CMD_NAV_WAYPOINT, *ROUTE["C"]),      # 7
        nav(C.MAV_CMD_NAV_WAYPOINT, *ROUTE["D"])]      # 8: last item, no RTL after it
F = C.MAV_FRAME_GLOBAL_RELATIVE_ALT_INT
while m.recv_match(type="GLOBAL_POSITION_INT", blocking=True).time_boot_ms < 10000:
    pass                                                  # right after boot the upload is refused (ACK 4 = MAV_MISSION_NO_SPACE)
m.mav.mission_count_send(1, 1, len(plan))                 # upload: the vehicle pulls each item by seq
while (r := m.recv_match(type=["MISSION_REQUEST_INT", "MISSION_REQUEST", "MISSION_ACK"], blocking=True)).get_type() != "MISSION_ACK":
    c, p1, p2, p3, p4, x, y, z = plan[r.seq]
    m.mav.mission_item_int_send(1, 1, r.seq, F, c, 0, 1, p1, p2, p3, p4, x, y, z)
print(f"upload: MISSION_ACK type {r.type} (0 = MAV_MISSION_ACCEPTED)")
m.mav.mission_request_list_send(1, 1)                     # download: we pull each item by seq
n = m.recv_match(type="MISSION_COUNT", blocking=True).count
with open("mission.waypoints", "w") as f:
    f.write("QGC WPL 110\n")
    for s in range(n):
        m.mav.mission_request_int_send(1, 1, s)
        i = m.recv_match(type="MISSION_ITEM_INT", blocking=True)
        f.write(f"{i.seq}\t{int(s == 0)}\t{i.frame}\t{i.command}\t{i.param1:g}\t{i.param2:g}\t{i.param3:g}\t{i.param4:g}"
                f"\t{i.x / 1e7:.7f}\t{i.y / 1e7:.7f}\t{i.z:g}\t{i.autocontinue}\n")
m.mav.mission_ack_send(1, 1, 0)
print(open("mission.waypoints").read(), end="")
m.set_mode("GUIDED")
while not m.motors_armed():
    m.arducopter_arm(); m.recv_match(type="HEARTBEAT", blocking=True); m.recv_match(type="HEARTBEAT", blocking=True)
m.set_mode("AUTO")
m.mav.command_long_send(1, 1, C.MAV_CMD_MISSION_START, 0, 0, 0, 0, 0, 0, 0, 0)  # throttle stays low in this SITL
t0, last, v, t = None, None, [], 0.0
while True:
    r = m.recv_match(type=["STATUSTEXT", "GLOBAL_POSITION_INT"], blocking=True)
    if r.get_type() == "GLOBAL_POSITION_INT":
        t = r.time_boot_ms / 1000; t0 = t0 or t
        v.append(math.hypot(r.vx, r.vy) / 100)
    elif r.text.startswith(("Mission:", "Reached")):
        t0 = t0 or t
        leg = f"  leg {t - last:5.1f} s, top speed {max(v):4.1f} m/s" if r.text.startswith("Reached") and last else ""
        print(f"[{t - t0:6.1f} s] {r.text}{leg}")
        if r.text.startswith("Reached"):
            last, v = t, []
        elif last is None and "WP" in r.text:
            last, v = t, []
        if r.text == "Reached command #8":
            break
end = t
while (r := m.recv_match(type="GLOBAL_POSITION_INT", blocking=True)).time_boot_ms / 1000 < end + 20:
    pass
hb = m.recv_match(type="HEARTBEAT", blocking=True)
print(f"+20 s after the last item: mode {mavutil.mode_string_v10(hb)}, armed {bool(hb.base_mode & 128)}, "
      f"alt {r.relative_alt / 1000:.1f} m, speed {math.hypot(r.vx, r.vy) / 100:.2f} m/s")
sitl.terminate()
```

**Де це запускається.** Збережи блок як `mission_lab.py` у будь-якій теці й запускай з нової порожньої теки `run` усередині неї: `mkdir run && cd run && python3 ../mission_lab.py ~/ardupilot`, бо скрипт пише `sitl.out` і `mission.waypoints` у поточну теку. `~/ardupilot` — тека з сирцями ArduPilot, де ти зібрав SITL в `ap-sitl` (`./waf configure --board sitl && ./waf copter` дає `build/sitl/bin/arducopter`); якщо вона в тебе в іншому місці, дай свій шлях. Скрипт сам піднімає SITL на порту 5760, тож спочатку закрий `sim_vehicle.py` із кроку 1. Він друкує результат завантаження, скачаний файл місії, рядок на кожну подію місії з часом відрізка й максимальною швидкістю і стан через 20 с після останнього пункту; звір свій вивід із прогоном нижче. Запускай `mission_lab.py` лише із SITL: ніколи не спрямовуй його на реальний польотний контролер, бо він армить і злітає.

Вивід прогону (2026-11-26):

```text
upload: MISSION_ACK type 0 (0 = MAV_MISSION_ACCEPTED)
QGC WPL 110
0	1	0	16	0	0	0	0	0.0000000	0.0000000	0	1
1	0	3	22	0	0	0	0	-35.3632610	149.1652300	20	1
2	0	0	178	1	5	-1	0	0.0000000	0.0000000	0	1
3	0	3	16	0	0	0	0	-35.3623626	149.1652300	20	1
4	0	3	16	0	0	0	0	-35.3623626	149.1663315	20	1
5	0	0	177	3	1	0	0	0.0000000	0.0000000	0	1
6	0	0	178	1	10	-1	0	0.0000000	0.0000000	0	1
7	0	3	16	0	0	0	0	-35.3632610	149.1663315	20	1
8	0	3	16	0	0	0	0	-35.3632610	149.1652300	20	1
[   0.0 s] Mission: 1 Takeoff
[  11.4 s] Mission: 2 ChangeSpeed
[  11.4 s] Mission: 3 WP
[  34.6 s] Reached command #3  leg  23.2 s, top speed  5.0 m/s
[  34.6 s] Mission: 4 WP
[  55.2 s] Reached command #4  leg  20.6 s, top speed  5.0 m/s
[  55.2 s] Mission: 5 Jump 1/1
[  55.2 s] Mission: 3 WP
[  76.8 s] Reached command #3  leg  21.6 s, top speed  5.0 m/s
[  76.8 s] Mission: 4 WP
[  98.0 s] Reached command #4  leg  21.2 s, top speed  5.0 m/s
[  98.0 s] Mission: 6 ChangeSpeed
[  98.0 s] Mission: 7 WP
[ 112.0 s] Reached command #7  leg  14.0 s, top speed  9.9 m/s
[ 112.0 s] Mission: 8 WP
[ 126.8 s] Reached command #8  leg  14.8 s, top speed  9.9 m/s
+20 s after the last item: mode AUTO, armed True, alt 20.0 m, speed 0.01 m/s
```

Що читати у виводі. `MISSION_ACK type 0` — завантаження прийнято. Вивантажений файл збігається з планом: `seq` 2 — `178 1 5 -1` (шляхова швидкість 5 м/с, газ не змінювати), `seq` 5 — `177 3 1` (стрибок на 3, повтор 1), координати точок — дім плюс 100 м (−35.3623626 = −35.3632610 + 100 / 111319.5; сама ArduPilot рахує за сферичною константою 111318.845 м на градус, різниця в сьомому знаку). Рядок 0 — нулі: дім ще не встановлено в момент завантаження. Порядок проходження 3, 4, `Jump 1/1`, 3, 4, 6, 7, 8 — один повтор дав два проходи A–B. Швидкість на ділянках після `DO_CHANGE_SPEED 5` — 5.0 м/с, після `DO_CHANGE_SPEED 10` — 9.9 м/с, хоча `WP_SPD` = 10 увесь час. Ділянки без зупинки тривають близько d/v плюс поворот; формула з теорії — для ділянки із зупинками. Останній рядок — апарат висить в AUTO на 20 м: без `NAV_RETURN_TO_LAUNCH` місія «закінчилася», а політ — ні.

**Автоперевірка логу:** `check_lab_log.py <лог.bin> --lab mission` — AUTO ввімкнено, ≥ 3 навігаційних команд, повідомлення «Reached», RTL/LAND у кінці, супутники ≥ 6, немає помилок EKF/GPS.

**Еталон для самоперевірки.** Крок 2: скрипт друкує `mission upload: 0` — це `MAV_MISSION_ACCEPTED`; якщо він завис на завантаженні, точки пішли «пачкою», без очікування запитів: апарат сам запитує кожну за номером; якщо друкує 13 (`MAV_MISSION_INVALID_SEQUENCE`) — поле `seq` пункту не збігається з його позицією у списку: точки маршруту починаються з seq 2, після дому і TAKEOFF. Крок 3: усі три сценарії отримують один і той самий `ROUTE` як параметр, і в коді сценаріїв немає жодної координати — зміна маршруту не потребує правки сценарію. Автоперевірка на лозі кожного прогону проходить за всіма пунктами: AUTO ввімкнено, не менше трьох навігаційних команд, є «Reached», у кінці RTL/LAND. Крок 4: типові неправильні результати —
1. після стрибка точки 3–4 пролітаються тричі: у `param2` стоїть 2 (повтор N дає N + 1 прохід)
2. швидкість на першій ділянці 10 м/с замість 5 — `DO_CHANGE_SPEED` поставлено після точки A, а не перед нею, і діє лише з наступної ділянки
3. апарат «завис» після точки D — це не збій, а кінець списку без RTL
4. завантаження отримало відмову — скрипт відправив `MISSION_COUNT` у перші секунди після старту SITL.

Самоперевірка: лабораторну виконано, коли у кроці 2 скрипт друкує `mission upload: 0`; у кроці 3 три сценарії використовують один `ROUTE` без координат у коді; у кроці 4 в тебе `MISSION_ACK type 0`, вивантажений файл збігається з таблицею плану рядок за рядком (коди 16, 22, 178, 16, 16, 177, 178, 16, 16), порядок `Reached` — 3, 4, 3, 4, 7, 8, швидкість на ділянках 3–4 — 5.0 ± 0.2 м/с, на ділянках 7–8 — 10 ± 0.3 м/с, час 100-метрових ділянок на 5 м/с — 20–23 с, на 10 м/с — 13.5–15.5 с, а через 20 с після точки 8 режим AUTO, апарат заармлений на 20 ± 0.5 м; якщо додати в кінець `NAV_RETURN_TO_LAUNCH` і прогнати знову, апарат сідає біля дому і дизармиться.

## diagnostics
- **Симптом:** AUTO не запускається, апарат стоїть
  - Можлива причина: місію не завантажено, немає `NAV_TAKEOFF` першою командою або апарат не заармлений.
  - Що зробити: прочитати місію з апарата, перевірити першу команду і повідомлення GCS.
- **Симптом:** апарат летить на 100 м вище очікуваного
  - Можлива причина: абсолютна висота замість відносної.
  - Що зробити: перевірити frame кожної точки у файлі місії.
- **Симптом:** RTL повертає не туди, де пілот
  - Можлива причина: дім — місце арму.
  - Що зробити: перевстановлювати дім перед зльотом після переїзду.
- **Симптом:** завантаження місії зависає
  - Можлива причина: відправлення точок без очікування запитів або неправильний `seq`.
  - Що зробити: відповідати на `MISSION_REQUEST(_INT)` за номером, перевірити `MISSION_ACK`.
- **Симптом:** в Auto апарат пішов у землю/набір після зміни майданчика
  - Можлива причина: абсолютні висоти в місії.
  - Що зробити: відносні/terrain; перевіряти профіль висот у GCS.
- **Симптом:** після останньої точки апарат висить на місці в AUTO
  - Можлива причина: у кінці місії немає `NAV_RETURN_TO_LAUNCH`/`NAV_LAND`; Copter у кінці списку переходить в утримання всередині AUTO.
  - Що зробити: останньою командою ставити RTL або LAND; зараз — перемкнути в RTL.
  - Наслідки: зависання до батарейного failsafe.
- **Симптом:** цикл за `DO_JUMP` пролітається на один раз більше або менше, ніж чекав
  - Можлива причина: `param2` — кількість повторів, а не проходів; повтор N = N + 1 прохід; −1 — нескінченно.
  - Що зробити: рахувати проходи за `Mission: N Jump k/N` у повідомленнях GCS.
- **Симптом:** `DO_CHANGE_SPEED` «не діє» на потрібній ділянці
  - Можлива причина: DO-команда спрацьовує при завершенні попередньої NAV, тобто впливає на ділянку **після** точки, за якою стоїть.
  - Що зробити: ставити її перед NAV-точкою ділянки, де потрібна нова швидкість; перевірити за швидкістю в лозі.
- **Симптом:** після посадки в місії апарат не дизармиться або продовжує
  - Можлива причина: `MIS_OPTIONS` біт 2 (ContinueAfterLand), `LAND_*`.
  - Що зробити: виставити усвідомлено; перевірити в SITL.

## references
- Planning a Mission with Waypoints and Events — ArduPilot Copter | https://ardupilot.org/copter/docs/common-planning-a-mission-with-waypoints-and-events.html | primary | A
- Copter Mission Command List — ArduPilot | https://ardupilot.org/copter/docs/mission-command-list.html | primary | A
- MAVLink Mission Protocol | https://mavlink.io/en/services/mission.html | primary | A
- MAVLink common message set (common.xml) | https://github.com/mavlink/mavlink/blob/master/message_definitions/v1.0/common.xml | primary | A
- AP_Mission.cpp (MIS_* parameters, DO_JUMP, command execution), Copter-4.7.2 | https://raw.githubusercontent.com/ArduPilot/ardupilot/Copter-4.7.2/libraries/AP_Mission/AP_Mission.cpp | primary | A
- mode_auto.cpp (DO_CHANGE_SPEED, end of mission), Copter-4.7.2 | https://raw.githubusercontent.com/ArduPilot/ardupilot/Copter-4.7.2/ArduCopter/mode_auto.cpp | primary | A

## checklist
- Знаю різницю NAV, DO і CONDITION команд
- Усі точки місії у відносній висоті
- Розумію, де дім і як його перевстановити
- Failsafe радіо/GCS/батареї налаштовано до автономного польоту
- Місія завантажується з коду як діалог запит–відповідь
- Маршрут зберігається окремо від сценарію
- Остання команда місії — RTL або LAND
- Кількість проходів циклу `DO_JUMP` і місце `DO_CHANGE_SPEED` перевірено в SITL

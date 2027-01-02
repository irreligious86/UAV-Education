---
id: per-vision-pipeline
title: "Машинний зір на борту від і до: калібрування → детекція → трекінг → геоприв'язка → команда"
level: L3
readingTime: 55 хв
firmware: ArduCopter 4.7 (звірено з 4.7.3; лабораторну знято на 4.6.3) · PX4 1.18 (параметри звірено з v1.18.0)
status: published
added: 2026-11-14
tags:
  - машинний зір
  - конвеєр
  - затримка
  - геоприв'язка
  - GUIDED
  - інтерлоки
related:
  - per-camera
  - per-geometry
  - per-cv
  - per-tracking
  - per-edge-ml
  - per-landing
next:
  - per-tracking
source: i18n/en/content/companion/per-vision-pipeline.md
source_hash: 835429684ace
---

## summary
Модулі сприйняття розбирають ланки по одній: кадр (per-camera), геометрію (per-geometry), детектор (per-cv), контур стеження (per-tracking), профілювання (per-edge-ml). Тут їх зібрано в конвеєр «світло на сенсорі → команда автопілоту», де кожна стадія має бюджет затримки й описану відмову. Після модуля ти вмієш виміряти glass-to-command за стадіями, оцінити детектор і трекер за зрізами, перевести детекцію в точку на землі з чесною міткою часу й замкнути це на автопілот так, щоб утрата цілі, завислий процес або хибна ціль закінчувалися зависанням, а не відльотом. Лабораторна: конвеєр на синтетичному польоті (40 с, 1200 кадрів) з логом затримок і координат цілі, потім replay в ArduCopter SITL з GUIDED-стеженням, режимом FOLLOW і перевіркою таймаутів та геозони.

## theory
### Конвеєр і бюджет
Мітка часу експозиції йде з кадром через усі стадії: за нею вибирають орієнтацію і рахують вік даних.

| Стадія | Що робить | Типова затримка | Відмова → що має побачити наступна стадія |
|---|---|---|---|
| Сенсор | експозиція + readout | 10–30 мс | пересвіт, змаз → детекцій немає |
| Захоплення | V4L2/CSI → пам'ять | 1–10 мс; USB MJPEG +10–20 | кадр не прийшов → вік зростає, watchdog |
| Undistort | точка або весь кадр | ≈ 0.02 / 1–5 мс | неправильне калібрування → систематична похибка на краях |
| Детектор | bbox + впевненість | HSV 1–5 мс; YOLO-n на CPU 25–300 мс (x86 і 320 px у лабораторній — Pi 5 і 640 px в Ultralytics), із прискорювачем у рази менше (per-edge-ml) | пропуск або хибна ціль |
| Трекер | асоціація, ID, прогноз | < 1 мс | перемикання ID → ціль «стрибає» |
| Геоприв'язка | піксель → промінь → земля | < 1 мс | промінь вище горизонту → `None`, а не точка |
| Команда | швидкість/ціль, інтерлоки | < 1 мс | NaN, викид → відкинути |
| Лінк + FC | MAVLink, цикл автопілота | 3–20 мс | обрив → таймаут автопілота |

Сума — glass-to-command `T_d`. Саме вона, а не FPS, обмежує підсилення контуру: `K_p,max ≈ π/(2·T_d)` без урахування динаміки апарата (виведення — per-tracking). Бюджет розподіляють від задачі (per-edge-ml).

{{diagram:vision-pipeline-budget|Бюджет із лабораторної: на 2 ядрах x86 увесь конвеєр із HSV-детектором займає 3.3 мс (p95), 36 мс glass-to-command набирають сенсор і лінк; з YOLO11n на CPU — 65 мс, і головною статтею стає інференс.}}

### Захоплення: V4L2, CSI, GStreamer
Інтерфейси — per-camera. Для конвеєра важливі три речі. **Свіжий кадр, а не черга:** `appsink drop=true max-buffers=1` у GStreamer або `CAP_PROP_BUFFERSIZE = 1` в OpenCV, інакше обробляється кадр секундної давності. **Сирий формат:** `v4l2src device=/dev/video0 ! video/x-raw,width=640,height=480,framerate=30/1 ! videoconvert ! appsink drop=true max-buffers=1`; на Pi з CSI джерело — `libcamerasrc`, на Jetson — `nvarguscamerasrc` (comp-jetson-nano). **Мітка часу:** мітка буфера V4L2 зазвичай іде за `CLOCK_MONOTONIC` (прапорець `V4L2_BUF_FLAG_TIMESTAMP_MONOTONIC`) і в більшості драйверів ставиться за прийманням останнього пікселя кадру (`TSTAMP_SRC_EOF`); небагато які ставлять початок експозиції (`TSTAMP_SRC_SOE`). Середини експозиції не буває ні там, ні там — перевір прапорці буфера своєї камери. Різниця майже стала, її вимірюють один раз і віднімають. `time.time()` після `cap.read()` — мітка обробки, а не кадру.

### Undistort: кадр чи точка
Повний `cv2.remap` на 640×480 зайняв у лабораторній 0.9 мс (p50), на одноплатнику буде в рази більше — виміряй; `cv2.undistortPoints` для однієї точки — близько 0.02 мс. Детектору bbox спотворення зазвичай не заважає, геометрії потрібна лише виправлена точка; повний undistort виправданий для ліній і маркерів біля краю кадру. Побічний ефект (у лабораторній — числом): remap розтягує об'єкти біля країв, і ворота за розміром пропускають чуже.

### Детектор під задачу
| Задача | Детектор | Що отримуєш |
|---|---|---|
| Своя мітка, посадка | ArUco/AprilTag (per-landing) | поза й ID, хибних майже немає; потрібні контраст і ≥ 20 px на маркер |
| Яскравий об'єкт відомого кольору й розміру | HSV + контури + ворота за площею з AGL | < 1 мс; сліпне в тіні й на змазі, зате мовчить, а не бреше |
| Люди, машини, довільні класи | YOLO-n, донавчена на своїх кадрах (per-cv) | стійка до світла й змазу; 25–300 мс на CPU, видає впевнені хибні цілі |

Ціль діаметром `D` на висоті `h` займає `s = D·f/h` пікселів; нижче 8–10 px нейромережа працює ненадійно, а ворота за площею втрачають сенс. Обирають за зрізами (світло, змаз, перекриття, фон), а не за середнім mAP: пропуск коштує секунду зависання, хибна ціль — політ не туди.

### Трекер і сталість ID
- **SORT:** фільтр Калмана зі сталою швидкістю на кожен об'єкт + угорський алгоритм за IoU; сотні Гц, але ID губиться під час пропусків детектора.
- **ByteTrack:** друга асоціація для детекцій із низькою впевненістю — ціль у тіні залишається в треку, а фон відсіюється.
- **KCF, CSRT** (OpenCV): трекери одного об'єкта за шаблоном між запусками повільного детектора. KCF швидкий, але не стежить за масштабом; CSRT точніший і повільніший. Обидва мовчки «відпливають» на фон — детектор перевіряє їх кожні 5–10 кадрів.

Автопілоту потрібен один об'єкт з ID, що переживає пропуски. Чотири правила: підтвердження треку (у лабораторній 3 кадри), життя без детекцій `max_age` (15 кадрів = 0.5 с), ворота асоціації (30 px), захоплення цілі — тримати обраний ID, а після втрати брати новий трек лише в радіусі від останньої позиції (краще в метрах на землі: пікселі залежать від висоти й крену).

### Геоприв'язка і час
Ланцюжок «піксель → промінь → `R_bc` → `R_nb(roll, pitch, yaw)` → перетин із землею на `h`» — per-geometry (`camgeo.pixel_to_ground`). Тут — звідки взяти орієнтацію й висоту **на момент експозиції**:
- `ATTITUDE` (50 Гц через `MAV_CMD_SET_MESSAGE_INTERVAL`) і `GLOBAL_POSITION_INT` (10 Гц) несуть `time_boot_ms` — годинник автопілота. Кадр несе годинник компаньйона.
- Зміщення годинників дає `TIMESYNC` (#111): companion надсилає `ts1` = свої наносекунди, `tc1 = 0`; автопілот повертає той самий `ts1` і свій `tc1`. `offset = tc1 − (ts1 + RTT/2)`, беруть медіану за 10+ обмінами. У SITL через TCP: RTT 4.8 мс, розкид зміщення 2.5 мс.
- Орієнтацію інтерполюють між сусідніми `ATTITUDE` на мітку кадру; «останнє, що прийшло» за 50 Гц — до 20 мс віку плюс лінк.
- Похибка від зсуву часу біля надиру: `δ ≈ h·tan(ω·Δt)`. 15 м, 27 °/с, 100 мс — 0.71 м за ціни пікселя 3.75 см.
- `GLOBAL_POSITION_INT.relative_alt` — висота над точкою зльоту, а не над землею під ціллю. На схилі потрібен далекомір (`DISTANCE_SENSOR`, з поправкою на нахил) або карта висот.

### Що надсилати автопілоту
| Інтерфейс | Коли | ArduPilot 4.7 | PX4 1.18 |
|---|---|---|---|
| `LANDING_TARGET` | точна посадка, Precision Loiter | `PLND_ENABLED = 1`, `PLND_TYPE = 1`; frame `MAV_FRAME_BODY_FRD` або `MAV_FRAME_LOCAL_FRD` і для кутів `angle_x/angle_y`, і для `position_valid = 1`, у другому випадку ще `distance > 0`; `PLND_LAG` (0.02–0.25 с) = твоя glass-to-command | з `position_valid = 1` — лише `MAV_FRAME_LOCAL_NED` і `x, y, z`; з `position_valid = 0` кути йдуть як `irlock_report`; `PLD_BTOUT`, `PLD_SRCH_ALT` |
| `SET_POSITION_TARGET_LOCAL_NED`, швидкості | стеження своїм регулятором | GUIDED, `type_mask = 3527`; без оновлень `GUID_TIMEOUT` (3 с) → швидкість 0 | Offboard, потік ≥ 2 Гц; `COM_OF_LOSS_T`, дія `COM_OBL_RC_ACT` |
| Координати цілі | стеження регулятором автопілота | режим FOLLOW: `GLOBAL_POSITION_INT` або `FOLLOW_TARGET` від `FOLL_SYSID`; `FOLL_POS_P`, `FOLL_DIST_MAX`; таймаут — `FOLL_TIMEOUT`, 3 с (параметр з'явився в 4.7, у 4.6 ті самі 3 с зашиті в коді) | Follow Me: `FOLLOW_TARGET`; `FLW_TGT_HT`, `FLW_TGT_DST` |

`LANDING_TARGET.time_usec` — момент експозиції за годинником компаньйона: ArduPilot переводить його у свій годинник (`correct_offboard_timestamp_usec_to_ms`), PX4 — через свій timesync. Подробиці `PLND_*` і фаз посадки — per-landing.

### Інтерлоки у три шари
1. **Companion:** ліміт швидкості `v_max`; watchdog — немає підтвердженої цілі 0.5 с → явна нульова швидкість; таймаут 3 с → запит LOITER (лише коли пілот із пультом тримає газ посередині; без пілота — BRAKE або нульова швидкість у GUIDED, див. нижче) і защіпка: повернення до стеження лише за командою оператора; відкидання NaN і стрибків.
2. **Автопілот:** `GUID_TIMEOUT`; геозона `FENCE_ENABLE`, `FENCE_TYPE`, `FENCE_RADIUS`, `FENCE_ALT_MAX`, `FENCE_ACTION`; `AVOID_ENABLE` (типово 3) зупиняє GUIDED-швидкість за `FENCE_MARGIN` (2 м) до межі геозони (`AVOID_MARGIN` — запас до перешкод за далекомірами, а не до геозони). У PX4 — `GF_ACTION`, `GF_MAX_HOR_DIST`, `MPC_XY_VEL_MAX`.
3. **Пілот:** перемикач режиму обриває контур; companion після зміни режиму перестає надсилати команди.

Два факти з лабораторної. ArduCopter **не обмежує** GUIDED-швидкість параметром `WP_SPD` (до 4.7 — `WPNAV_SPEED`, см/с): у прогоні на 4.6.3 за `WPNAV_SPEED = 300` (3 м/с) команда 6 м/с виконується як 6.1 м/с, у вихідному коді 4.7.3 шлях швидкісної цілі той самий — ліміт мусить стояти в компаньйоні. І LOITER тримає висоту лише за газу посередині: без пілота з пультом таймаут має вести в BRAKE або залишатися нульовою швидкістю в GUIDED.

### Місце в системі

- **Отримує:** кадр із міткою експозиції (`per-camera`); калібрування й геометрію (`per-geometry`); детектор і трекер (`per-cv`); `ATTITUDE` і `TIMESYNC` від автопілота (`mav-services`).
- **Віддає:** `LANDING_TARGET` точній посадці (`per-landing`); швидкісні уставки GUIDED або координати цілі для FOLLOW (`per-tracking`); виміряну glass-to-command — у `PLND_LAG` і межу K_p.
- **Якщо помилитися тут:** мітка `time.time()` після читання кадру замість мітки буфера → орієнтацію беруть не на той момент, точка на землі «пливе» під час маневрів (`per-geometry`). Ціль утрачено, а watchdog немає → companion надсилає останню швидкість, `GUID_TIMEOUT` не спрацьовує, апарат летить до геозони (`ap-safety-fs`).

## practice
> **Паспорт лабораторної**
> - **Мета:** зібрати конвеєр «кадр → детектор → трекер → точка на землі → команда», виміряти затримку за стадіями, оцінити його за зрізами й зсувом часу та перевірити в SITL стеження, таймаути й інтерлоки автопілота
> - **Обладнання та ПЗ:** `opencv-python`, `numpy`, `pymavlink` (для YOLO — `ultralytics`), Python 3.13, OpenCV 5.0, ArduCopter 4.6.3 SITL (`-I 4`); для заліза — companion із камерою, штатив, друкований круг Ø 20 см, прив'язь
> - **Вихідні дані:** немає; політ малює `gen_video.py` (640×480, 30 кадрів/с, ціль R = 0.4 м по колу 6 м) з `telemetry.csv` і `truth.csv`; код — у `examples/vision-pipeline/`
> - **Кроки:** 1–4 — записані синтетичні дані (відео, `pipeline.py` за стадіями, `score.py` за зрізами, зсув `--att-offset-ms`); 5–6 — SITL (`sitl_follow.py`, інтерлоки); перехід на залізо: 1 — калібрування, 2 — стенд без пропів, 3 — прив'язь або зависання на 3 м
> - **Очікуваний результат:** таблиця p50/p95/max за стадіями й бюджет glass-to-command; P/R за чотирма зрізами; похибка на землі за зсувів 0 / 50 / 100 мс; вивід `sitl_follow.py` з переходами режимів; на залізі — стендова таблиця й три проходи
> - **Критерії зарахування:** після виправлення nominal ≥ 0.95 / 0.95 і p95 на землі < 0.3 м; TRACK → HOLD через 0.5 с, LOITER через 3 с; на стенді похибка ≤ 5 см на 1.5 м, зсув часу в межах ±10 мс; три проходи по 60 с без переривань, відставання ≤ 1 м, HOLD за ≤ 1 с; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** точка «пливе» в такт крену — орієнтацію не інтерпольовано на мітку кадру; після перекриття летить до каменя — повторне захоплення за пікселями, undistort усього кадру; запитано 6 м/с за `WP_SPD = 3` — летить 6 м/с, потрібен ліміт `v_max` у компаньйоні
> - **Безпека:** стенд — без пропелерів; поле — лише після проходу `sitl_follow.py`, з `follow_field.py`; пілот злітає в Loiter, потім GUIDED тумблером режимів; прив'язь 5 м або зависання на 3 м, нікого ближче за 15 м (7″+ та X8 — 30 м); `v_max` = 1 м/с, `FENCE_RADIUS = 30`, `FENCE_ALT_MAX = 10`, АКБ ≥ 50 %; ціль на жердині або RC-машинці; переривання (Loiter, посадка) — коливання зростають, швидкість вища за 1.5 м/с, натяглася прив'язь, зникла телеметрія

Код — `examples/vision-pipeline/` (`gen_video.py`, `pipeline.py`, `score.py`, `sitl_follow.py`, `make_dataset.py`), геометрія — з `examples/perception/camgeo.py`. Залежності: `opencv-python`, `numpy`, `pymavlink`; для гілки YOLO — `ultralytics`. Числа — з 2 ядер Xeon 2.1 ГГц, Python 3.13, OpenCV 5.0; SITL — ArduCopter 4.6.3 (збирання — ap-sitl), екземпляр `-I 4`.

**Як запустити.** Працюй з `examples/vision-pipeline/` репозиторію курсу; `pipeline.py` сам знаходить `camgeo.py` у сусідній теці `examples/perception/`. Один раз постав: `python3 -m pip install opencv-python numpy pymavlink pytest`. Якщо pip відповідає `externally-managed-environment` (Ubuntu 24.04, Raspberry Pi OS Bookworm), спочатку зроби в цій теці віртуальне оточення, як у `tools-overview`: `python3 -m venv .venv`, потім `source .venv/bin/activate`, і постав знову. `data` у командах — тека, яку створює `gen_video.py` і читають інші скрипти, тож іди по черзі: спочатку `gen_video.py`, потім `pipeline.py`, потім `score.py`. Рядок, що починається з `$`, — команда, яку ти набираєш, без `$`. Для кроку 5 потрібні два термінали. У першому запусти SITL з нової порожньої теки з повними шляхами: `mkdir sitl4 && cd sitl4 && ~/ardupilot/build/sitl/bin/arducopter -w -S --model + -I 4 --speedup 1 --home -35.363261,149.165230,584,353 --defaults ~/ardupilot/Tools/autotest/default_params/copter.parm` (екземпляр 4 слухає TCP 5800). У другому, з `examples/vision-pipeline`, запусти `python3 sitl_follow.py tcp:127.0.0.1:5800 data/targets.csv`. У теці `sample-output/` лежать прогони, які цитує урок, — для порівняння зі своїми, а `python3 -m pytest -q tests` (7 тестів, SITL не потрібен) перевіряє код інтерлоків кроку 6.

### Крок 1. Дані
`gen_video.py` малює політ без датасету: надирна камера 640×480, 30 кадрів/с, f = 400 px, дисторсія k1 = −0.10, k2 = 0.02, висота 15 ± 0.5 м, крен ±8° на 0.5 Гц і тангаж ±5° на 0.35 Гц (до 27 °/с). Ціль — помаранчевий диск R = 0.4 м (Ø 21 px), іде по колу 6 м зі швидкістю 0.6 м/с. Завади: помаранчевий камінь R = 0.3 м, тіні, провал експозиції до 0.25 на 20–24 с, змаз на 28–30 с, перекриття на 33–35 с. Поруч пишуться `telemetry.csv` (`ATTITUDE` 50 Гц, `GLOBAL_POSITION_INT` 10 Гц, кожне зі своїм `time_boot_ms`) і `truth.csv` для оцінювання.

```text
$ python3 gen_video.py data
wrote 1200 frames, K: fx=400.0, k1=-0.1, k2=0.02, AGL≈15.0 m, HFOV=77.3°
```

### Крок 2. Конвеєр і затримка за стадіями
`pipeline.py` на кожен кадр: читання → undistort → HSV-детектор (маска, контури, ворота за площею 0.8–1.3 від очікуваного радіуса й за заповненням круга ≥ 0.6) → трекер (Калман + найближчий сусід, захоплення ID) → геоприв'язка з інтерполяцією телеметрії на мітку кадру → команда `v = 0.8·(n, e)`, обмежена 2 м/с, зі станами TRACK / HOLD / LOITER. Кожну стадію обгорнуто в `time.perf_counter()`, рядок на кадр іде в `targets.csv`.

```text
$ python3 pipeline.py data --undistort frame
1200 frames @ 30 fps, detector=hsv, undistort=full frame, select=lock, att offset +0 ms
stage      p50 ms   p95 ms   max ms
cap          0.25     0.79     4.27
und          0.91     1.31     4.04
det          0.73     1.01     4.94
trk          0.04     0.08     1.19
geo          0.07     0.12     0.93
cmd          0.00     0.00     0.04
total        2.05     3.11     7.22
```

Записуй p95 і max, а не середнє: max 7.2 мс за p50 2.1 — планувальник ОС, на борту хвіст довший. `cap` тут — декодування mp4, а не камера; експозиція й лінк входять у бюджет типовими значеннями до стендового вимірювання.

### Крок 3. Оцінювання за зрізами
`score.py` порівнює `targets.csv` з `truth.csv`: кадр правильний, якщо ціль видно й точка на землі в межах 1 м. Чотири прогони (`--undistort frame|point`, `--select maxhits`, `--detector yolo`):

| Конфігурація | nominal P / R | темний P / R | змаз P / R | перекриття, хибних кадрів | детектор p50, мс |
|---|---|---|---|---|---|
| HSV, undistort кадру | 0.91 / 0.91 | 1.00 / 0.03 | 1.00 / 0.05 | 37 | 0.73 |
| HSV, undistort точки | 1.00 / 0.99 | 1.00 / 0.03 | 1.00 / 0.05 | 3 | 0.83 |
| те саме, вибір треку «max hits» | 1.00 / 0.99 | 1.00 / 0.03 | 1.00 / 0.05 | 16 | 0.82 |
| YOLO11n, донавчена | 0.98 / 0.98 | 1.00 / 1.00 | 1.00 / 1.00 | 36 | 25.2 |

```text
$ python3 pipeline.py data --undistort point > /dev/null && python3 score.py data
slice                 TP    FP    FN  precision  recall
nominal              952     0     8       1.00    0.99
dark (gain 0.25)       3     0   117       1.00    0.03
motion blur            3     0    57       1.00    0.05
occluded               0     3     0       0.00    0.00
geo error on TP frames: mean 0.13 m, p95 0.20 m, max 0.43 m
track IDs used on TP frames: [1, 13, 18, 22]  (ID switches = 3)
interlock states: {'HOLD': 210, 'TRACK': 961, 'LOITER': 29}
```

Що читати в таблиці. **Undistort кадру знизив nominal до 0.91:** камінь має займати 201 px² за нижньої межі воріт 229 px², але після remap він проходить ворота в 564 кадрах із 1200 (без remap — у 119). Після перекриття на 33-й секунді трекер узяв камінь за 93 px від останньої позиції цілі (радіус повторного захоплення 100 px) і до кінця запису видавав його координати: 77 хибних кадрів і 79 пропусків. Середнє за записом це ховає, зріз — ні. **HSV у темряві й на змазі сліпне** (recall 0.03–0.05), але хибних точок не дає: watchdog переводить контур у HOLD, це безпечна відмова. **«Max hits» замість захоплення** дає 16 хибних кадрів у перекритті проти 3: нерухомий камінь накопичує влучання. **YOLO** проходить тінь і змаз, але під час перекриття 36 кадрів (1.2 с) віддає координати, коли цілі не видно, і коштує 25 мс. Застереження: мережу донавчено на 240 кадрах цього самого польоту (192/48, 8 епох, `imgsz 320`, mAP50 0.994) — це вимірювання затримки, а не узагальнення; чесне оцінювання потребує іншого польоту (per-cv). Три зміни ID — по одній на кожну втрату, довшу за `max_age`.

### Крок 4. Час
Той самий прогін, але орієнтацію беруть зі зсувом (`--att-offset-ms`), ніби мітка кадру була неправильною:

```text
$ for o in 0 50 100; do python3 pipeline.py data --undistort point --att-offset-ms $o > /dev/null; python3 score.py data | grep geo; done
geo error on TP frames: mean 0.13 m, p95 0.20 m, max 0.43 m
geo error on TP frames: mean 0.34 m, p95 0.50 m, max 0.76 m
geo error on TP frames: mean 0.58 m, p95 0.85 m, max 0.99 m
```

{{diagram:chart-vision-timesync|Зсув 100 мс між кадром і ATTITUDE дає 0.58 м середньої похибки й 0.85 м p95 на висоті 15 м — у 4.5 раза більше, ніж уся решта ланцюжка (0.13 м). Виміряний p95 лягає на оцінку h·tan(ω·Δt).}}

Залишок 0.13 м за нульового зсуву — піксель (3.75 см), висота на 10 Гц і лінійна інтерполяція.

### Крок 5. Replay у SITL: стеження й таймаути
```text
$ arducopter -w -S --model + -I 4 --speedup 1 --home -35.363261,149.165230,584,353 --defaults copter.parm
$ python3 sitl_follow.py tcp:127.0.0.1:5800 data/targets.csv
heartbeat from sysid 1, firmware: 4.6.3
== 0. TIMESYNC
   RTT median 4.81 ms, FC clock - companion clock = -2213530.2 ms (spread 2.52 ms)
…
== 3. GUIDED velocity follow (replay of targets.csv at 30 fps, commands at 10 Hz)
   t=  0.0s None->TRACK  v_fc=(+0.0,+0.0) m/s  alt=14.6 m  mode=GUIDED
   t= 20.6s TRACK->HOLD  v_fc=(-0.8,+0.2) m/s  alt=14.9 m  mode=GUIDED
   t= 23.2s HOLD->LOITER  v_fc=(-0.0,-0.0) m/s  alt=14.9 m  mode=LOITER
   t= 24.3s target is back, operator re-enables follow:   mode GUIDED
   t= 24.3s LOITER->TRACK  v_fc=(+0.0,-0.0) m/s  alt=14.9 m  mode=GUIDED
   t= 28.7s TRACK->HOLD  v_fc=(-0.7,-0.5) m/s  alt=14.9 m  mode=GUIDED
   t= 30.1s HOLD->TRACK  v_fc=(-0.0,-0.0) m/s  alt=14.9 m  mode=GUIDED
   t= 33.6s TRACK->HOLD  v_fc=(-0.6,-0.5) m/s  alt=14.9 m  mode=GUIDED
   t= 35.1s HOLD->TRACK  v_fc=(-0.0,-0.0) m/s  alt=14.9 m  mode=GUIDED
   sent 289 velocity setpoints; interlock states: TRACK=248, HOLD=41, LOITER=8
   |v| before first HOLD 0.97 m/s, 1.5-2.5 s after 0.03 m/s
== 4. FOLLOW mode: pipeline publishes the target as sysid 200 GLOBAL_POSITION_INT
   horizontal distance to target: start 18.8 m, t=10 s 13.9 m, mean over the last 5 s 1.5 m; |v| max 2.6 m/s, alt 14.9-15.0 m
   target stream stops (dark slice: the pipeline has nothing to publish)
   …
   +3 s: pos=(-4.2,+5.3) m v=(-0.4,-0.1) m/s mode=FOLLOW
   +4 s: pos=(-4.4,+5.3) m v=(-0.0,+0.0) m/s mode=FOLLOW
```

Вивід скорочено (пропуски позначено «…»). Скрипт виставляє `FENCE_ENABLE = 1`, `FENCE_TYPE = 3`, `FENCE_RADIUS = 60`, `FENCE_ALT_MAX = 30`, `FENCE_ACTION = 1`, `GUID_TIMEOUT = 3`, `FOLL_ENABLE = 1`, `FOLL_SYSID = 200`, `FOLL_POS_P = 0.3`, `FOLL_OFS_Z = -15`, злітає на 15 м і читає `targets.csv` у реальному часі. Це replay без зворотного зв'язку: перевіряється шлях команди й інтерлоки, а не якість стеження. Провал експозиції (20–24 с): через 0.5 с після останньої детекції йде нульова швидкість (0.97 → 0.03 м/с), через 3 с — LOITER із защіпкою; змаз і перекриття (по 2 с) вкладаються в HOLD. У FOLLOW конвеєр публікує координати цілі від імені sysid 200 із частотою 10 Гц: апарат скорочує 18.8 м до 1.5 м, а коли потік переривається, через 3 с зупиняється сам — це `AP_FOLLOW_TIMEOUT_MS`. «Пілота» в SITL зображує `RC_CHANNELS_OVERRIDE` з газом 1500: без нього LOITER після таймауту знижується.

### Крок 6. Інтерлоки автопілота
```text
== 5. speed limit and GUID_TIMEOUT: companion goes silent in GUIDED
   …
   6.0 m/s north commanded, +4 s: pos=(+17.3,+5.3) m v=(+6.1,+0.0) m/s mode=GUIDED
   1.5 m/s north commanded for 3 s: pos=(+30.1,+5.3) m v=(+1.4,-0.0) m/s mode=GUIDED; now silent
   …
   +3 s silence: pos=(+34.5,+5.3) m v=(+1.5,+0.0) m/s mode=GUIDED
   +4 s silence: pos=(+35.3,+5.3) m v=(+0.2,-0.0) m/s mode=GUIDED
   +5 s silence: pos=(+35.4,+5.3) m v=(+0.0,-0.0) m/s mode=GUIDED
== 6. geofence: companion keeps commanding 3 m/s north, FENCE_RADIUS = 60 m
   after 40 s: pos=(+58.0,+0.3) m v=(+0.0,-0.0) m/s mode=GUIDED
   fence shrinks to 30 m while the vehicle is outside it (the same as flying through a fence without avoidance)
   FC: Circle fence breached
   3 s later, still sending 3 m/s north: pos=(+54.4,+0.2) m v=(-2.6,-0.0) m/s mode=RTL
```

Три висновки. `WPNAV_SPEED = 300` (прогін на 4.6.3; у 4.7 — `WP_SPD = 3`) швидкості GUIDED не обмежив: 6.1 м/с. Companion, що замовк, коштує `GUID_TIMEOUT` секунд польоту з останньою швидкістю — у логу 5.3 м за 1.5 м/с (30.1 → 35.4 м), за 6 м/с це 18 м, тому власний watchdog на 0.5 с обов'язковий. Геозона для GUIDED-швидкості працює як стіна: апарат зупинився на 58.0 м за радіуса 60 (`FENCE_MARGIN` 2 м) і залишився в GUIDED; перетнута межа дає «Circle fence breached» і RTL, команди компаньйона після цього ігноруються.

### Перехід на реальне залізо
1. **Калібрування й мітка часу.** Шахова дошка, 20+ кадрів, RMS перепроєкції < 1 px (per-geometry); `K` і `dist` — у `pipeline.py`. Затримку камери виміряй світлодіодом (per-camera) — це поправка мітки кадру.
2. **Стенд, пропелери зняті.** Companion і камера на рамі, рама на штативі, камера донизу на 1.5 м над підлогою (рулеткою), на підлозі друкований помаранчевий круг Ø 20 см і лінійка. Автопілот від USB, `ATTITUDE` на 50 Гц. Запиши 60 с відео з мітками кадрів і `telemetry.csv`, прожени `pipeline.py`. Перевірки: ціль у п'яти точках (центр і чотири по 0.5 м) — похибка ≤ 5 см; раму хитають рукою ±10° на 1 Гц — точка залишається в межах 8 см, а підбір `--att-offset-ms` з мінімальною похибкою дає залишковий зсув часу (має бути в межах ±10 мс); ціль накрито — нульова команда через 0.5 с, запит LOITER через 3 с видно в наземній станції; зсув цілі на північ дає `vn > 0`, на схід — `ve > 0`. Приймання: p95 і glass-to-command записано, і вони вкладаються в бюджет, `PLND_LAG` або `K_p` виставлено за виміряною затримкою, знаки правильні.
3. **Прив'язь або низьке зависання — перший крок із пропелерами.** Лише після пройденого прогону `sitl_follow.py` у SITL. Відкритий майданчик, нікого ближче за 15 м (для 7″ і більших та для X8 — 30 м), крім пілота, спостерігача й водія машинки, які стоять разом за пілотом; прив'язь 5 м до вантажу або зависання на 3 м. У полі запускається `follow_field.py` (та сама тека), а не `sitl_follow.py`, який у SITL армить, злітає, пише `FENCE_RADIUS = 60` і `FENCE_ALT_MAX = 30`, вище 5 м перехоплює стіки, летить у FOLLOW і врізається в геозону на 3 м/с. `follow_field.py` читає цілі з файлу, який дописує живий конвеєр, ніколи не армить, не злітає, не перемикає в GUIDED, не пише параметрів і не перехоплює стіків, використовує `KP = 0.3` і не більше 1 м/с за кожною віссю, відмовляється будь-що надсилати, якщо апарат не заармлено в GUIDED на 2–6 м з `FENCE_RADIUS` ≤ 30 м, `FENCE_ALT_MAX` ≤ 10 м і `GUID_TIMEOUT` ≤ 3 с, а після таймауту один раз запитує LOITER і завершується (перевірено в `tests/test_follow_core.py`); пілот армить і злітає в Loiter вручну й лише потім перемикає в GUIDED тумблером режимів, не з наземної станції (прошивка реагує на тумблер лише за зміни положення: якщо GUIDED увімкнула станція, тумблер так і стоїть на Loiter, і «Loiter із пульта» нічого не дасть); `GUID_TIMEOUT` перевірено в параметрах (3 с, як у SITL; 0.5–1 с із розбору помилок — лише після цього кроку); `v_max` = 1 м/с, `K_p` = 0.3, `FENCE_RADIUS = 30`, `FENCE_ALT_MAX = 10`, батарея ≥ 50 %. Пілот тримає газ посередині й палець на перемикачі Loiter, спостерігач стежить за прив'яззю. Ціль — на жердині 3 м або на радіокерованій машинці, не в руках; до 1 м/с. Переривання (Loiter із пульта, потім посадка): коливання наростають два періоди поспіль; апарат зміщується більше ніж на 1 м за нерухомої цілі; після накриття цілі швидкість не нуль через 1 с; горизонтальна швидкість вища за 1.5 м/с; висота змінилася на 1 м; прив'язь натяглася; зникла телеметрія; companion тротлить. Приймання: три проходи по 60 с без спрацьовування критеріїв, відставання від цілі ≤ 1 м, накриття цілі → HOLD ≤ 1 с і Loiter на 3-й секунді, логи компаньйона й автопілота зведено за `TIMESYNC`.

Самоперевірка: лабораторну виконано, коли (SITL): є таблиця p50/p95/max за стадіями й бюджет glass-to-command зі своїми числами; оцінювання за чотирма зрізами для двох конфігурацій undistort, провал nominal пояснено через ворота за розміром і повторне захоплення, після виправлення nominal ≥ 0.95 / 0.95 і похибка на землі p95 < 0.3 м; прогнано зсуви 0 / 50 / 100 мс і зростання похибки зіставлено з `h·tan(ω·Δt)`; у виводі `sitl_follow.py` видно TRACK → HOLD через 0.5 с, LOITER через 3 с, зупинку за `GUID_TIMEOUT` і за таймаутом FOLLOW, зупинку біля геозони й RTL у разі її порушення, а також швидкість вищу за `WP_SPD`. (Залізо): RMS калібрування < 1 px; стендова таблиця — похибка ≤ 5 см на 1.5 м, залишковий зсув часу в межах ±10 мс, знаки команд; три прив'язні проходи без критеріїв переривання.

## diagnostics
- **Симптом:** точка на землі «пливе» на 0.5–1 м у такт крену, хоча ціль нерухома
  - Можлива причина: орієнтацію беруть з останнього `ATTITUDE`, а не інтерполюють на мітку експозиції; мітка кадру — час після `cap.read()`.
  - Що видно в логу: похибка корелює з кутовою швидкістю, а не з кутом.
  - Що зробити: мітка буфера камери + `TIMESYNC`, інтерполяція; залишковий зсув підібрати на стенді хитанням рами.
- **Симптом:** після перекриття або тіні апарат упевнено летить до каменя, тіні, чужої машини
  - Можлива причина: повторне захоплення за пікселями без перевірки на землі; ворота за розміром надто широкі або кадр розтягнуто повним undistort.
  - Що зробити: оцінювання за зрізом «після втрати»; undistort лише точки; радіус повторного захоплення в метрах навколо прогнозу; після таймауту — защіпка до команди оператора.
- **Симптом:** команда запізнюється на секунду й більше, контур розгойдується
  - Можлива причина: черга кадрів у драйвері або GStreamer; інференс повільніший за камеру.
  - Що зробити: `drop=true max-buffers=1`; детекція раз на 2–3 кадри з трекером між ними; перерахувати `K_p` за виміряною `T_d`.
- **Симптом:** companion завис, апарат ще три секунди летить з останньою швидкістю
  - Можлива причина: це штатна поведінка `GUID_TIMEOUT`; watchdog був у тому самому процесі, що й завис.
  - Наслідки: 18 м шляху за 6 м/с.
  - Що зробити: `GUID_TIMEOUT` 0.5–1 с; watchdog окремим процесом або systemd; геозону ввімкнено.
- **Симптом:** запитано 6 м/с — летить 6 м/с за `WP_SPD = 3`
  - Можлива причина: `WP_SPD` не обмежує швидкостей `SET_POSITION_TARGET_LOCAL_NED` (виміряно на ArduCopter 4.6.3, код 4.7.3 той самий).
  - Що зробити: ліміт `v_max` у компаньйоні, перевірка в SITL до польоту.
- **Симптом:** після таймауту апарат у LOITER знижується
  - Можлива причина: стік газу внизу або пульта немає.
  - Що зробити: пілот тримає газ посередині; без пілота — BRAKE або нульова швидкість у GUIDED.
- **Симптом:** «Plnd: Frame not supported» або PX4 пише «Landing target: coordinate frame … unsupported»
  - Можлива причина: ArduPilot приймає лише `MAV_FRAME_BODY_FRD` і `MAV_FRAME_LOCAL_FRD` (і з кутами, і з `position_valid = 1`), PX4 з `position_valid = 1` — лише `MAV_FRAME_LOCAL_NED`.
  - Що зробити: frame під стек; для ArduPilot простіше кути `angle_x/angle_y` і `distance`.
- **Симптом:** FOLLOW увімкнувся, апарат стоїть на місці
  - Можлива причина: ціль далі за `FOLL_DIST_MAX`; `FOLL_SYSID` не збігається з відправником; повідомлення рідше ніж раз на 3 с.
  - Що зробити: перевірити sysid і частоту потоку; `FOLL_POS_P` типово 0.1 дає повільне зближення.

## checklist
- Мітка експозиції йде через увесь конвеєр; годинники зведено `TIMESYNC`
- p50/p95/max за стадіями виміряно, glass-to-command складено й порівняно з бюджетом задачі
- Детектор і трекер оцінено за зрізами: світло, змаз, перекриття, «після втрати»
- Геоприв'язка: інтерполяція `ATTITUDE`, джерело AGL названо, похибку від зсуву часу пораховано
- Інтерлоки у трьох шарах: `v_max`, watchdog 0.5 с, таймаут 3 с із защіпкою; `GUID_TIMEOUT`, геозона; пілот
- У SITL перевірено мовчання компаньйона, втрату цілі, геозону й ліміт швидкості

## references
- ArduPilot Dev — Copter Commands in Guided Mode (type_mask 3527, зупинка через 3 с) | https://ardupilot.org/dev/docs/copter-commands-in-guided-mode.html | primary | A
- ArduPilot source — GUIDED velocity control and timeout (`ArduCopter/mode_guided.cpp`, Copter-4.7.3) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.3/ArduCopter/mode_guided.cpp | primary | A
- ArduPilot source — AP_Follow: messages, FOLL_* parameters, 3 s timeout | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.3/libraries/AP_Follow/AP_Follow.cpp | primary | A
- ArduPilot source — LANDING_TARGET handling in the MAVLink backend (`AC_PrecLand_MAVLink.cpp`, `AC_PrecLand_Companion.cpp` before 4.7) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.3/libraries/AC_PrecLand/AC_PrecLand_MAVLink.cpp | primary | A
- ArduPilot source — fence avoidance for velocity commands (AVOID_ENABLE, FENCE_MARGIN) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.3/libraries/AC_Avoidance/AC_Avoid.cpp | primary | A
- ArduPilot Copter — Precision Landing and Loiter (PLND_*) | https://ardupilot.org/copter/docs/precision-landing-and-loiter.html | primary | A
- ArduPilot Copter — Follow Mode | https://ardupilot.org/copter/docs/follow-mode.html | primary | A
- MAVLink — Common message set (LANDING_TARGET, SET_POSITION_TARGET_LOCAL_NED, FOLLOW_TARGET, TIMESYNC) | https://mavlink.io/en/messages/common.html | primary | A
- MAVLink — Time Synchronization Protocol | https://mavlink.io/en/services/timesync.html | primary | A
- PX4 — Offboard Mode (2 Гц proof of life, COM_OF_LOSS_T, COM_OBL_RC_ACT; v1.18.0 docs source) | https://github.com/PX4/PX4-Autopilot/blob/v1.18.0/docs/en/flight_modes/offboard.md | primary | A
- PX4 — Precision Landing (LANDING_TARGET у MAV_FRAME_LOCAL_NED, PLD_*; v1.18.0 docs source) | https://github.com/PX4/PX4-Autopilot/blob/v1.18.0/docs/en/advanced_features/precland.md | primary | A
- PX4 source — `mavlink_receiver.cpp`, handle_message_landing_target (v1.18.0) | https://github.com/PX4/PX4-Autopilot/blob/v1.18.0/src/modules/mavlink/mavlink_receiver.cpp | primary | A
- Linux kernel — V4L2 buffer: timestamp, TIMESTAMP_MONOTONIC, TSTAMP_SRC_EOF/SOE | https://docs.kernel.org/userspace-api/media/v4l/buffer.html | primary | A
- OpenCV — Camera calibration With OpenCV | https://docs.opencv.org/4.x/d4/d94/tutorial_camera_calibration.html | primary | B
- Bewley et al. — Simple Online and Realtime Tracking (SORT), 2016 | https://arxiv.org/abs/1602.00763 | primary | B
- Zhang et al. — ByteTrack: Multi-Object Tracking by Associating Every Detection Box, 2021 | https://arxiv.org/abs/2110.06864 | primary | B

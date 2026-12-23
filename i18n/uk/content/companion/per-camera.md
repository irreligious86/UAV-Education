---
id: per-camera
title: "Камери й відеопотік на companion"
level: L3
readingTime: 60 хв
firmware: ArduPilot · PX4 · OpenCV 5.0
status: published
added: 2026-11-08
tags:
  - камера
  - GStreamer
  - RTSP
  - OpenCV
  - затримка
  - GSD
  - калібрування
  - rolling shutter
related:
  - comp-raspberry
  - per-geometry
  - per-cv
  - link-vtx
next:
  - per-cv
source: i18n/en/content/companion/per-camera.md
source_hash: c70f8112109a
---

## summary
Бортовий зір починається з кадру, який дійшов до програми вчасно. Модуль — про шлях камера → пам'ять → алгоритм → GCS: CSI проти USB, формати (MJPEG/YUV/H.264), захоплення в Python із мінімальною затримкою (libcamera/V4L2 через OpenCV або GStreamer), вимірювання реальної затримки й FPS і передавання потоку в QGroundControl через RTSP/UDP за допомогою GStreamer з апаратним кодуванням. Друга половина — оптика в числах: фокус у пікселях, кут огляду, GSD і пікселі на цілі, змаз від швидкості й від обертання, перекіс rolling shutter і що перевіряти в калібруванні, крім RMS. Лабораторна: розрахунок оптики й справжнє калібрування OpenCV на синтетичній дошці (без камери), потім кадри в OpenCV із вимірюванням FPS, RTSP-потік у QGC, виміряна затримка.

## theory
### Камери й інтерфейси
- **CSI** (Raspberry Pi Camera v2/v3, HQ; Jetson IMX219/IMX477): прямий інтерфейс до ISP, мінімальна затримка (1–2 кадри), висока частота (120 fps за низької роздільності), короткий шлейф (до ~30 см без підсилювача — на дроні це обмеження). Керування через libcamera (Pi) / Argus (Jetson).
- **USB (UVC)**: будь-яка вебкамера; затримка вища (буфери, USB-контролер), часто лише MJPEG на високих fps (декодування коштує CPU), зате кабель до 3–5 м і заміна камери без драйверів. Global shutter USB-камери (наприклад, на OV9281) — для швидкого руху й VIO.
- **IP-камери/HDMI-захоплення**: для важких платформ; затримка 100+ мс — для телеметрії операторові, не для контуру керування.
- **Затвор**: rolling (рядки в різний час — «желе» за вібрацій і швидкого обертання; ламає VIO) проти global (увесь кадр одночасно). Для навігації — global.
- **Формати**: YUV420 — сирий, дешевий для алгоритмів; MJPEG — стиснений, кожен кадр незалежний, декодувати на CPU; H.264/H.265 — для передавання, кодувати апаратно (Pi 4: H.264 до 1080p30; Jetson: NVENC).

{{diagram:camera-choice-tree|Вибір камери починається з питання, чи йде кадр у контур: картинці для оператора вистачає IP-камери зі 100+ мс, навігації потрібен global shutter, а CSI проти USB вирішує довжина кабелю — близько 30 см проти 3–5 м.}}

### Захоплення з мінімальною затримкою
Принципи: (1) не копіювати зайвий раз, (2) коротка черга буферів (1–2 кадри), (3) брати **останній** кадр, а не перший із черги, (4) роздільність — за задачею (детекторові вистачає 640×480), (5) фіксована експозиція/підсилення — інакше автоекспозиція дає ривки.

OpenCV + V4L2 (USB):
```python
import cv2, time
cap = cv2.VideoCapture(0, cv2.CAP_V4L2)
cap.set(cv2.CAP_PROP_FOURCC, cv2.VideoWriter_fourcc(*"MJPG"))
cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640); cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
cap.set(cv2.CAP_PROP_FPS, 60); cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
t0 = time.perf_counter(); n = 0
while True:
    ok, frame = cap.read()                 # with BUFFERSIZE=1 this is the latest frame
    if not ok: break
    n += 1
    if n % 60 == 0: print(f"{n / (time.perf_counter() - t0):.1f} fps")
```
Pi CSI: `picamera2` (`Picamera2().configure(create_video_configuration(main={"size": (640, 480), "format": "RGB888"}, buffer_count=2))`, `capture_array()`); Jetson: GStreamer-пайплайн `nvarguscamerasrc ! nvvidconv ! video/x-raw,format=BGRx ! videoconvert ! video/x-raw,format=BGR ! appsink drop=true max-buffers=1` через `cv2.VideoCapture(pipeline, cv2.CAP_GSTREAMER)`.

### Виміряти затримку
«Glass-to-glass»: на екрані телефона секундомір із мілісекундами (або блимальний LED з таймером), камера дивиться на нього, програма показує кадр поруч — фото обох: різниця = затримка захоплення+обробки+виведення. Для передавання в GCS — те саме з екраном GCS. Зазвичай: CSI + OpenCV локально 30–60 мс; USB MJPEG 60–120 мс; RTSP H.264 до QGC через Wi-Fi 150–300 мс (буферизація плеєра — головний внесок; у QGC і GStreamer-приймачі зменшувати `latency`).

FPS — рахувати за часом між кадрами, а не за заявленим; пропуски кадрів — за різницею номерів кадрів/timestamp.

### Потік у GCS
GStreamer на борту (Pi 4, апаратний H.264 через `v4l2h264enc`; Jetson — `nvv4l2h264enc`):
```bash
# UDP/RTP to the GCS (QGC: Video Source = UDP h.264, port 5600)
gst-launch-1.0 libcamerasrc ! video/x-raw,width=1280,height=720,framerate=30/1,format=NV12,interlace-mode=progressive \
  ! v4l2h264enc extra-controls="controls,repeat_sequence_header=1,video_bitrate=2000000" ! 'video/x-h264,level=(string)4' \
  ! h264parse ! rtph264pay config-interval=1 pt=96 ! udpsink host=192.168.1.10 port=5600 sync=false
```
На Pi 5 (апаратного кодера немає) замість `v4l2h264enc` і caps `video/x-h264,level=(string)4` після нього — `x264enc tune=zerolatency speed-preset=ultrafast bitrate=2000`. RTSP-сервер (QGC: RTSP URL): `gst-rtsp-server` (`test-launch` з examples) або `mediamtx` з тим самим пайплайном; RTSP зручний для кількох клієнтів і перепідключень, UDP — мінімальна затримка. Бітрейт — за бюджетом лінку (2–4 Мбіт/с для 720p30 на Wi-Fi/4G; для далеких лінків 0.5–1 Мбіт/с з 480p). Ключові кадри частіше (`iframe period` 1 с) — швидше відновлення після втрат.

### Камера й автопілот
Час кадру має зіставлятися з даними польоту: timestamp кадру (монотонний годинник) + MAVLink `SYSTEM_TIME`/`TIMESYNC` для синхронізації з FC; зміщення й орієнтація камери відносно IMU (`CAM_*`/extrinsics) — для будь-якої геометрії (VIO, стеження). Companion живиться від свого BEC (модуль про периферію), камера й шлейф — далеко від силових дротів.

{{diagram:glass-to-glass|З чого складається затримка відеопотоку від світла на сенсорі до екрана (типові частки; вимірюй свій ланцюжок).}}

### Сенсор і об'єктив: фокус, кут огляду, піксель
Камеру для задачі вибирають за трьома числами. Перше — **розмір пікселя p** (крок сенсора, мкм). Друге — **фокусна відстань f** об'єктива (мм). Третє — **роздільність режиму** W×H, на якій реально працює алгоритм. З них випливає все інше:
- ширина активної області сенсора w = W_повн·p;
- горизонтальний кут огляду HFOV = 2·atan(w / 2f);
- фокусна відстань у пікселях f_px = f / p_режиму, де p_режиму — ефективний піксель вибраного режиму. За біннінгу 2×2 він подвоюється, за кропу не змінюється, але тоді звужується кут.

Чому важливий саме f_px. Це коефіцієнт, який переводить кути в пікселі. Через нього рахуються і GSD, і змаз, і перекіс rolling shutter, і та сама величина стоїть у матриці K калібрування (`per-geometry`).

| Камера (Raspberry Pi, паспорт; затвор — за сенсором) | Сенсор | Піксель | Активна область | f | HFOV паспорт / формула | Затвор |
|---|---|---|---|---|---|---|
| Camera Module 2 | IMX219 (з листопада 2026 — IMX355) | 1.12 мкм | 3.68 × 2.76 мм | 3.04 мм | 62.2° / 62.4° | rolling |
| Camera Module 3 | IMX708, 4608×2592 | 1.4 мкм | 6.45 × 3.63 мм | 4.74 мм | 66° / 68.5° | rolling |
| Camera Module 3 Wide | IMX708 | 1.4 мкм | 6.45 × 3.63 мм | 2.75 мм | 102° / 99.1° | rolling |
| HQ Camera | IMX477 | 1.55 мкм | 6.287 × 4.712 мм | об'єктив C/CS | за об'єктивом | rolling |
| Global Shutter Camera | IMX296, 1456×1088 | 3.45 мкм | 6.3 мм по діагоналі | об'єктив C/CS | із 6 мм: 45.4° (формула) | global |

У CM3 і CM3 Wide паспорт і формула відрізняються на 2.5–3° у різні боки (у CM3 формула більша за паспорт, у Wide — менша), у CM2 — на 0.2°. Імовірні причини (висновок, у паспорті не пояснено): дисторсія об'єктива — у ширококутника бочка розширює реальний кут — і округлене «номінальне» f. Тому f_px для геометрії беруть із калібрування, а не з паспорта. Паспорт годиться для вибору камери, калібрування — для розрахунків. Для CM3 у режимі 2304×1296 (біннінг 2×2, ефективний піксель 2.8 мкм; список режимів показує `rpicam-hello --list-cameras`) з паспортного f виходить f_px = 4.74 мм / 2.8 мкм = 1693 px, а з паспортного HFOV 66° — (2304/2)/tan 33° = 1774 px. Різниця майже 5 %, і лише калібрування скаже, яке число правильне для твого екземпляра.

### GSD, слід кадру й пікселі на об'єкті
Для камери, спрямованої вниз (надир), з висоти h над рівною землею:
- **GSD** (ground sample distance, метрів на піксель) = h·p_режиму / f;
- **слід кадру** = W·GSD × H·GSD;
- **пікселів на об'єкті** = розмір об'єкта / GSD.

CM3, 2304×1296, f = 4.74 мм: на 30 м GSD = 1.77 см/px, слід 41 × 23 м; на 50 м — 2.95 см/px, 68 × 38 м; на 100 м — 5.91 см/px, 136 × 77 м. Об'єкт завширшки 0.5 м займає на 30, 50 і 100 м відповідно 28, 17 і 8 px, а з ширококутною CM3 Wide (2.75 мм) — 16, 10 і 5 px. Детекторові потрібно щонайменше 20–30 px за меншою стороною об'єкта (орієнтир курсу). Отже, пошук півметрових цілей із CM3 вкладається у висоту до 30–40 м. Широкий кут дає більший слід, але цілі в ньому «тануть»: вибір об'єктива — це компроміс між площею огляду й пікселями на цілі, і вирішується він вимогою, а не смаком (`eng-method-101`). За нахиленої камери GSD зростає до верху кадру. Поперек напрямку погляду GSD ≈ R·p/f, де R — дальність уздовж променя; уздовж напрямку погляду піксель на землі довший ще в 1/cos θ раза (θ — кут променя від вертикалі): GSD_уздовж ≈ h·p/(f·cos²θ). За θ = 45° це ще ×1.41 до поперечного.

### Експозиція і змаз руху
За час експозиції t зображення зміщується, і точка розмазується на смугу:
- від поступального руху зі швидкістю v: змаз_px = v·t / GSD;
- від обертання з кутовою швидкістю ω поперек оптичної осі (крен і тангаж для камери в надир, рискання для камери вперед): змаз_px = ω·t·f_px.

CM3 на 50 м (GSD 2.95 см/px, f_px 1693), 10 м/с і поворот 90°/с:

| Експозиція | Змаз від 10 м/с | Змаз від 90°/с |
|---|---|---|
| 1/2000 с | 0.17 px | 1.33 px |
| 1/1000 с | 0.34 px | 2.66 px |
| 1/500 с | 0.68 px | 5.32 px |
| 1/250 с | 1.35 px | 10.6 px |
| 1/60 с | 5.64 px | 44.3 px |

Висновок, який дивує новачків: на висоті **змазує обертання, а не політ**. Поступальний змаз іде нижче 0.5 px уже за 1/677 с, а обертання 90°/с дає 1.3 px навіть за 1/2000 с. Тому для зору важливіші плавні маневри й демпфування, ніж швидкість. Для трекінгу ознак (VIO, оптичний потік) тримай змаз ≤ 0.5–1 px (орієнтир курсу); детектор великих об'єктів терпить кілька пікселів.

{{diagram:camera-motion-blur|Змаз зростає лінійно з експозицією, але обертання 90°/с змазує у вісім разів сильніше, ніж політ 10 м/с на висоті 50 м: за 1/500 с це 5.3 px проти 0.7 px.}}

Коротка експозиція не безплатна. За того самого світла скоротити t удвічі — означає підняти підсилення вдвічі. Шум фотонів (shot noise) визначається кількістю зібраних електронів N, SNR = √N, тому половина світла — це SNR у √2 раза нижчий (−3 дБ). У сутінках короткою витримкою з пристойним шумом не обійтися, і тоді рятують великий піксель (у GS Camera 3.45 мкм проти 1.4 мкм у CM3 — площа в 6 разів більша; проти 2.8 мкм у біннінгу 2×2 — в 1.5 раза) або світлосильний об'єктив. Автоекспозицію на борту обмежують згори за часом (наприклад, не довше 2 мс) і окремо за підсиленням: інакше AE під час нахилу до землі подовжує витримку і змаз «дихає» від кадру до кадру.

### Rolling і global shutter у числах
Сенсор із rolling shutter читає рядки по черзі. Час зчитування кадру t_r не перевищує періоду кадру: за 60 кадр/с t_r ≤ 16.7 мс (точне значення беруть із документації сенсора чи драйвера). Верх і низ кадру знято з різницею t_r, і під час руху кадр перекошується:
- під час повороту поперек оптичної осі (крен і тангаж для камери в надир, рискання для камери вперед) перекіс до ω·t_r·f_px: 90°/с, f_px 1693 → до 89 px за 30 кадр/с і до 44 px за 60 кадр/с;
- від поступального руху на висоті до v·t_r/GSD: 10 м/с на 50 м → до 11.3 px за 30 кадр/с.

Для детектора перекіс у десятки пікселів — спотворення форми. Для VIO і геометрії це систематична похибка, яку фільтр сприйме як рух, тому навігаційні камери роблять global shutter (IMX296 у таблиці вище, OV9281 у USB-камер). Вібрація з періодом, порівнянним із t_r, перетворює перекіс на «желе»: прямі вигинаються хвилею. Лікується це механікою, а не софтом (`per-fpv-footage`, `f-frame-mech`).

### Дисторсія і калібрування: що перевіряти в результаті
Модель дисторсії Brown–Conrady, процедуру `cv2.calibrateCamera` і використання K у ланцюжку «піксель → земля» розібрано в `per-geometry`. Тут — перевірка, яку роблять одразу після калібрування. Лабораторна (крок 2) проганяє її на синтетиці, де істина відома: f = 900 px, k₁ = −0.28.
- **Малий RMS перепроєкції — ще не означає, що калібрування правильне.** 25 майже фронтальних кадрів (нахил дошки до 3°) дали RMS 0.42 px, а f_x = 919.6 ± 79.0 px: похибка 2 % за невизначеності 9 %. Фокус і відстань до дошки на фронтальних кадрах нерозрізненні. `cv2.calibrateCameraExtended` повертає стандартні відхилення параметрів (`stdDeviationsIntrinsics`), і дивитися треба на них: σ(f_x) має бути меншою за 1 % від f_x (орієнтир курсу).
- **Нахил дошки до 40°** дав f_x = 899.4 ± 0.8 px і k₁ = −0.2793 за RMS 0.30 px.
- **Край кадру — екстраполяція.** Навіть добре калібрування в куті кадру (1270, 710) помиляється на 4.5 px: дошка туди не доходила. Без моделі дисторсії похибка в тій самій точці — 160 px. Кадри, де дошка заходить у кути, цінніші за десяток кадрів у центрі.
- **Калібрування прив'язане до режиму.** f_px у режимі 2304×1296 удвічі менший, ніж у 4608×2592; кроп зсуває головну точку. Автофокус (у CM3 він є) змінює f, тому на борту фокус фіксують (`LensPosition` у picamera2, працює лише за `AfMode` = Manual: `set_controls({"AfMode": controls.AfModeEnum.Manual, "LensPosition": x})`) і калібрують за цієї позиції.

{{lesson:per-geometry|Як калібрування використовують: піксель → промінь → точка на землі, бюджет похибок ланцюжка й синтетична перевірка «туди й назад».}}

### Довідкова таблиця: формули й інструменти

| Величина | Формула / інструмент | Приклад модуля |
|---|---|---|
| Кут огляду | HFOV = 2·atan(W·p / 2f) | CM3: 2·atan(6.45/9.48) = 68.5° |
| Фокус у пікселях | f_px = f / p_режиму = (W/2)/tan(HFOV/2) | 4.74 мм / 2.8 мкм = 1693 px |
| GSD (надир) | h·p_режиму / f | 50 м → 2.95 см/px |
| Пікселів на об'єкті | розмір / GSD | 0.5 м на 50 м → 17 px |
| Змаз від швидкості | v·t / GSD | 10 м/с, 1/500 с → 0.68 px |
| Змаз від обертання | ω·t·f_px | 90°/с, 1/500 с → 5.3 px |
| Перекіс rolling shutter | ω·t_r·f_px, t_r ≤ 1/fps | 90°/с, 30 кадр/с → 89 px |
| Шум у разі скорочення витримки | SNR ∝ √(світло) | t/2 → SNR/√2 (−3 дБ) |
| Калібрування | `cv2.findChessboardCorners`, `cornerSubPix`, `calibrateCameraExtended` | OpenCV 5.0.0 (PyPI `opencv-python-headless`, актуальна 5.1.0.95) |
| Режими й фокус Pi | `rpicam-hello --list-cameras`; picamera2 `LensPosition` | Raspberry Pi OS Bookworm і новіші |

### Місце в системі

- **Отримує:** живлення й обчислювач companion (`comp-raspberry`, `comp-jetson-nano`); час автопілота через `SYSTEM_TIME`/`TIMESYNC` (`mav-services`); бітрейт за бюджетом лінку (`rf-link-budget`).
- **Віддає:** свіжий кадр із міткою часу — детекторові (`per-cv`); зміщення й орієнтацію камери відносно IMU — геометрії (`per-geometry`); потік H.264 у QGC.
- **Якщо помилитися тут:** програма бере перший кадр із черги, а не останній → детектор працює за застарілою картинкою, контур стеження розгойдується (`per-tracking`). Rolling shutter за вібрацій і швидкого обертання → «желе», VIO губить ознаки (`per-visual-nav`); джерело вібрацій шукають у `f-frame-mech`.

## practice
> **Паспорт лабораторної**
> - **Мета:** порахувати оптику камери під задачу, відкалібрувати камеру й перевірити калібрування за σ параметрів, виміряти FPS і затримку glass-to-glass і налаштувати потік у QGC і через RTSP
> - **Обладнання та ПЗ:** Python 3.13, NumPy 2.5, OpenCV 5.0.0 (`pip install opencv-python-headless==5.0.0.93`); для кроків 3–6 — камера (USB або CSI), companion, GStreamer, QGC, VLC, mediamtx або gst-rtsp-server
> - **Вихідні дані:** паспортні дані камер Raspberry Pi; синтетична дошка 9×6 із клітинкою 25 мм та істиною f = 900 px, k₁ = −0.28; для своєї камери — роздрукована дошка 9×6
> - **Кроки:** 1–2 — розрахунок без камери (оптика, калібрування на синтетичній дошці); калібрування своєї камери — стіл; 3–6 — стіл із камерою й companion (захоплення, затримка, потік у QGC, RTSP)
> - **Очікуваний результат:** GSD, змаз, перекіс і пікселі на цілі для своєї камери; три прогони калібрування із σ параметрів; власне калібрування; FPS і пропуски кадрів; медіана й p95 затримки; бітрейт та інтервал ключових кадрів
> - **Критерії зарахування:** GSD 2.95 см/px на 50 м, змаз 0.68 і 5.32 px за 1/500 с; прогін A — f_x 899 ± 1 px, прогін B — σ(f_x) порядку 80 px; своя камера — RMS < 0.5–1 px, σ(f_x) < 1 %; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** GSD удвічі менший за правильний (1.48 замість 2.95 см/px) — взято піксель 1.4 мкм замість біннінгу 2×2; «RMS 0.4 px», а f_x бреше на 2 % — усі кадри фронтальні, σ(f_x) не перевірено; затримка зростає з часом — черга буферів, потрібен BUFFERSIZE 1
> - **Безпека:** калібрувати камеру до встановлення на дрон або зі знятими пропелерами, АКБ не підключено; розрахункова частина — без заліза

Кроки 1–2 не потребують камери: розрахунок оптики й справжнє калібрування OpenCV на шаховій дошці, намальованій кодом. Їх запущено в пісочниці курсу (Python 3.13, NumPy 2.5, OpenCV 5.0.0: `pip install opencv-python-headless==5.0.0.93`), вивід вставлено без правок. Крокові 2 потрібен OpenCV 5.x: у `cv2.undistortPoints(..., criteria=...)` у 4.x немає такого аргументу (TypeError «unexpected keyword argument 'criteria'»; у 4.x — `cv2.undistortPointsIter(pix, K_true, D_true, None, None, criteria)`); новіша 5.x може відрізнятися в останніх знаках (5.1.0.95: σ(f_x) 78.5 замість 79.0 у прогоні B). Крокам 3–6 потрібні камера й companion.

### Крок 1. Оптика в числах
Скрипт рахує за паспортними даними Raspberry Pi кут огляду, f_px, GSD і слід кадру, змаз і перекіс rolling shutter, пікселі на об'єкті 0.5 м. Підстав свою камеру (ширину сенсора, роздільність режиму, піксель, f), висоту й швидкість своєї задачі.

```python
"""per-camera: sensor/lens arithmetic with the module's worked numbers."""
import math
cams = {  # name: (sensor width mm, W px full, pixel um, focal mm)   -- RPi camera docs, hardware table
    "CM3 (IMX708) 4.74 mm": (6.45, 4608, 1.4, 4.74),
    "CM3 Wide 2.75 mm": (6.45, 4608, 1.4, 2.75),
    "GS (IMX296) + 6 mm": (1456 * 3.45e-3, 1456, 3.45, 6.0),
}
for name, (sw, wpx, pu, f) in cams.items():
    hfov = 2 * math.degrees(math.atan(sw / 2 / f))
    print(f"{name}: sensor {sw:.2f} mm, HFOV {hfov:.1f} deg, f_px(full {wpx}) {f / (pu * 1e-3):.0f}")
# CM3 in the 2304x1296 mode (2x2 binning, full field of view): effective pixel 2.8 um
W, Hh, p, f = 2304, 1296, 2.8e-6, 4.74e-3
fpx = f / p
print(f"\nCM3 2304x1296: f_px = {fpx:.0f} px; check via HFOV 66 deg (docs): {(W/2)/math.tan(math.radians(33)):.0f} px")
for h in (30, 50, 100):
    gsd = h * p / f
    print(f"  h={h:3d} m: GSD {gsd*100:.2f} cm/px, footprint {W*gsd:.0f} x {Hh*gsd:.0f} m")
h = 50; gsd = h * p / f
print(f"\nmotion blur at h=50 m, v=10 m/s (GSD {gsd*100:.2f} cm/px):")
for t in (1/2000, 1/1000, 1/500, 1/250, 1/60):
    print(f"  t=1/{1/t:.0f} s: translation {10*t/gsd:.2f} px, rotation 90 deg/s: {math.radians(90)*t*fpx:.2f} px")
t_max = 0.5 * gsd / 10
print(f"  t_exp for <=0.5 px at 10 m/s: {t_max*1e3:.2f} ms = 1/{1/t_max:.0f} s")
for fps in (30, 60):
    tr = 1 / fps
    print(f"rolling shutter, readout <= 1/{fps} s: roll/pitch 90 deg/s -> skew top-to-bottom up to {math.radians(90)*tr*fpx:.0f} px; "
          f"10 m/s at 50 m -> {10*tr/gsd:.1f} px")
# object 0.5 m wide: pixels on target
for h in (30, 50, 100):
    print(f"0.5 m object at {h} m: {0.5/(h*p/f):.0f} px  (wide lens 2.75 mm: {0.5/(h*p/2.75e-3):.0f} px)")
```

**Як запустити і як читати.** Збережи блок як `optics.py` і запусти `python3 optics.py` (у Windows `py optics.py`); йому вистачає стандартної бібліотеки. Перші три рядки — камери з таблиці: ширина матриці, горизонтальний кут огляду і фокус у пікселях за повної роздільності. Далі для CM3 у 2304×1296: розмір пікселя на землі (GSD) і площа кадру на трьох висотах, змаз у пікселях за кількох витримок, перекіс rolling shutter і скільки пікселів отримує об'єкт 0,5 м. Щоб перевірити свою камеру, зміни числа в `cams` і в рядку `W, Hh, p, f = ...`.

```text
CM3 (IMX708) 4.74 mm: sensor 6.45 mm, HFOV 68.5 deg, f_px(full 4608) 3386
CM3 Wide 2.75 mm: sensor 6.45 mm, HFOV 99.1 deg, f_px(full 4608) 1964
GS (IMX296) + 6 mm: sensor 5.02 mm, HFOV 45.4 deg, f_px(full 1456) 1739

CM3 2304x1296: f_px = 1693 px; check via HFOV 66 deg (docs): 1774 px
  h= 30 m: GSD 1.77 cm/px, footprint 41 x 23 m
  h= 50 m: GSD 2.95 cm/px, footprint 68 x 38 m
  h=100 m: GSD 5.91 cm/px, footprint 136 x 77 m

motion blur at h=50 m, v=10 m/s (GSD 2.95 cm/px):
  t=1/2000 s: translation 0.17 px, rotation 90 deg/s: 1.33 px
  t=1/1000 s: translation 0.34 px, rotation 90 deg/s: 2.66 px
  t=1/500 s: translation 0.68 px, rotation 90 deg/s: 5.32 px
  t=1/250 s: translation 1.35 px, rotation 90 deg/s: 10.64 px
  t=1/60 s: translation 5.64 px, rotation 90 deg/s: 44.32 px
  t_exp for <=0.5 px at 10 m/s: 1.48 ms = 1/677 s
rolling shutter, readout <= 1/30 s: roll/pitch 90 deg/s -> skew top-to-bottom up to 89 px; 10 m/s at 50 m -> 11.3 px
rolling shutter, readout <= 1/60 s: roll/pitch 90 deg/s -> skew top-to-bottom up to 44 px; 10 m/s at 50 m -> 5.6 px
0.5 m object at 30 m: 28 px  (wide lens 2.75 mm: 16 px)
0.5 m object at 50 m: 17 px  (wide lens 2.75 mm: 10 px)
0.5 m object at 100 m: 8 px  (wide lens 2.75 mm: 5 px)
```

Звір із теорією: GSD 2.95 см/px на 50 м, змаз 0.68 / 5.32 px за 1/500 с, перекіс 89 px за 30 кадр/с. Потім розв'яжи задачу вибору: треба шукати об'єкт 0.5 м, детекторові потрібно ≥ 20 px. CM3 на 50 м дає 17 px — мало. Варіанти: висота ≤ 42 м (0.5 / 20 = 2.5 см/px → h = 0.025·4.74/0.0028 = 42 м) або повна роздільність 4608×2592 (34 px на 50 м, але вчетверо більше пікселів на інференс). Ширококутна CM3 Wide на тій самій висоті дає 10 px і не підходить зовсім.

### Крок 2. Калібрування на синтетичній дошці
Камера з відомою істиною: 1280×720, f = 900 px, головна точка (652, 355), бочкоподібна дисторсія k₁ = −0.28, k₂ = 0.09. Кожен кадр малюється оберненим відображенням. Для кожного пікселя знімається дисторсія, будується промінь, шукається його перетин із площиною дошки 9×6 (клітинка 25 мм) і береться колір клітинки. Потім трохи розмиття й шум σ = 2. Далі справжній конвеєр: `findChessboardCorners` → `cornerSubPix` → `calibrateCameraExtended` (k₃ зафіксовано). Три прогони калібрування — (A) 25 кадрів із нахилом дошки до 40°; (B) 25 майже фронтальних кадрів, до 3°; (C) як A, але з горизонтальним змазом 7 px — і перевірка без моделі дисторсії. Час прогону — близько 20 с.

```python
"""per-camera lab: real OpenCV calibration on checkerboard images rendered in code.

Truth: 1280x720 camera, f = 900 px, c = (652, 355), k1 = -0.28, k2 = 0.09 (barrel, wide lens).
Board 9x6 inner corners, 25 mm squares. Each view: random pose -> exact projection with distortion
-> image rendered by inverse mapping (every output pixel -> undistort -> ray -> board plane).
"""
import sys
import numpy as np, cv2
cv2.setNumThreads(1)                             # deterministic results (course rule: reproducible numbers)

W, H = 1280, 720
K_true = np.array([[900.0, 0, 652.0], [0, 900.0, 355.0], [0, 0, 1]])
D_true = np.array([-0.28, 0.09, 0.0, 0.0, 0.0])
COLS, ROWS, SQ = 9, 6, 0.025                     # inner corners, square size m
obj = np.zeros((ROWS * COLS, 3), np.float32)
obj[:, :2] = np.mgrid[0:COLS, 0:ROWS].T.reshape(-1, 2) * SQ

# undistorted normalized coords of every output pixel (fixed for the camera)
uu, vv = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32))
pix = np.stack([uu.ravel(), vv.ravel()], 1).reshape(-1, 1, 2)
norm = cv2.undistortPoints(pix, K_true, D_true, criteria=(cv2.TERM_CRITERIA_COUNT | cv2.TERM_CRITERIA_EPS, 40, 1e-9)).reshape(-1, 2)
rays = np.hstack([norm, np.ones((norm.shape[0], 1))])

def render(rvec, tvec, blur_px=0.0, noise=2.0, rng=None):
    R, _ = cv2.Rodrigues(rvec)
    n = R[:, 2]; d = n @ tvec.ravel()                      # board plane in camera frame: n.X = d
    s = d / (rays @ n)                                     # ray scale to hit the plane
    P = rays * s[:, None] - tvec.ravel()
    B = P @ R                                              # board coordinates
    i = np.floor(B[:, 0] / SQ + 1); j = np.floor(B[:, 1] / SQ + 1)
    inside = (B[:, 0] > -SQ) & (B[:, 0] < COLS * SQ) & (B[:, 1] > -SQ) & (B[:, 1] < ROWS * SQ) & (s > 0)
    img = np.full(W * H, 128.0)
    img[inside] = np.where(((i + j) % 2 == 0)[inside], 30.0, 225.0)
    img = img.reshape(H, W)
    img = cv2.GaussianBlur(img, (0, 0), 0.7)
    if blur_px > 0:                                        # horizontal motion blur
        k = np.zeros((1, int(blur_px) | 1)); k[:] = 1.0 / k.size
        img = cv2.filter2D(img, -1, k)
    img += rng.normal(0, noise, img.shape)
    return np.clip(img, 0, 255).astype(np.uint8)

def views(rng, n, tilt_deg, spread=1.0):
    out = []
    while len(out) < n:
        rvec = np.deg2rad(rng.uniform(-tilt_deg, tilt_deg, 3)) * np.array([1, 1, 0.3])
        z = rng.uniform(0.35, 0.7)
        cx, cy = (COLS - 1) * SQ / 2, (ROWS - 1) * SQ / 2
        R, _ = cv2.Rodrigues(rvec)
        target = np.array([rng.uniform(-0.45, 0.45) * spread * z, rng.uniform(-0.25, 0.25) * spread * z, z])
        tvec = (target - R @ np.array([cx, cy, 0])).reshape(3, 1)
        pts, _ = cv2.projectPoints(obj, rvec, tvec, K_true, D_true)
        p = pts.reshape(-1, 2)
        if p[:, 0].min() < 20 or p[:, 0].max() > W - 20 or p[:, 1].min() < 20 or p[:, 1].max() > H - 20:
            continue
        out.append((rvec, tvec))
    return out

def calibrate(name, n, tilt, seed, blur=0.0, spread=1.0):
    rng = np.random.default_rng(seed)
    objp, imgp, cov = [], [], np.zeros((H // 40, W // 40), bool)
    for rvec, tvec in views(rng, n, tilt, spread):
        img = render(rvec, tvec, blur, rng=rng)
        ok, c = cv2.findChessboardCorners(img, (COLS, ROWS), cv2.CALIB_CB_ADAPTIVE_THRESH | cv2.CALIB_CB_NORMALIZE_IMAGE)
        if not ok:
            continue
        c = cv2.cornerSubPix(img, c, (5, 5), (-1, -1), (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_MAX_ITER, 50, 1e-3))
        objp.append(obj); imgp.append(c)
        for u, v in c.reshape(-1, 2):
            cov[int(v) // 40, int(u) // 40] = True
    flags = cv2.CALIB_FIX_K3
    rms, K, D, rv, tv, sdi, sde, per = cv2.calibrateCameraExtended(objp, imgp, (W, H), None, None, flags=flags)
    sd = sdi.ravel()
    print(f"[{name}] views used {len(objp)}/{n}, coverage {cov.mean()*100:.0f}% of 40px cells")
    print(f"  RMS reprojection {rms:.3f} px")
    print(f"  fx {K[0,0]:.1f} (+-{sd[0]:.1f})  fy {K[1,1]:.1f}  cx {K[0,2]:.1f} (+-{sd[2]:.1f})  cy {K[1,2]:.1f}   truth 900/900/652/355")
    print(f"  k1 {D.ravel()[0]:+.4f} k2 {D.ravel()[1]:+.4f}   truth -0.2800 +0.0900")
    # what the error does at the frame corner: undistort the true corner pixel with both models
    corner = np.array([[[1270.0, 710.0]]])
    a = cv2.undistortPoints(corner, K_true, D_true, P=K_true).ravel()
    b = cv2.undistortPoints(corner, K, D, P=K_true).ravel()
    print(f"  corner pixel (1270,710) after undistort: error {np.hypot(*(a-b)):.2f} px vs truth")
    return K, D

if __name__ == "__main__":
    calibrate("A: 25 views, tilt up to 40 deg", 25, 40, 1)
    calibrate("B: 25 views, nearly frontal (tilt 3 deg)", 25, 3, 2)
    calibrate("C: 25 views, tilt 40, 7 px motion blur", 25, 40, 3, blur=7)
    # ignoring distortion entirely: how far is a corner-of-frame point?
    corner = np.array([[[1270.0, 710.0]]])
    a = cv2.undistortPoints(corner, K_true, D_true, P=K_true).ravel()
    print(f"no distortion model: corner pixel (1270,710) really maps to ({a[0]:.1f},{a[1]:.1f}) -> error {np.hypot(1270-a[0],710-a[1]):.1f} px")
```

**Як запустити і як читати.** Збережи блок як `calib_lab.py`, один раз постав дві бібліотеки (`python3 -m pip install numpy opencv-python-headless==5.0.0.93`; якщо pip відповідає `externally-managed-environment` (Ubuntu 24.04, Raspberry Pi OS Bookworm), спочатку зроби в цій теці віртуальне оточення, як у `tools-overview`: `python3 -m venv .venv`, потім `source .venv/bin/activate`) і запусти `python3 calib_lab.py`. Камера не потрібна: скрипт сам малює види дошки, калібрує три набори (A, B, C) і порівнює кожен результат із відомою істиною. У кожній групі: на скількох видах OpenCV знайшов дошку і яку частину кадру вони покривають; RMS похибки репроєкції в пікселях; фокуси fx, fy і головна точка cx, cy, з σ у дужках та істиною в кінці; дисторсія k1, k2; і наскільки кутовий піксель після виправлення дисторсії відрізняється від істини. Останній рядок показує той самий піксель зовсім без моделі дисторсії.

```text
[A: 25 views, tilt up to 40 deg] views used 25/25, coverage 55% of 40px cells
  RMS reprojection 0.297 px
  fx 899.4 (+-0.8)  fy 900.2  cx 653.2 (+-1.4)  cy 352.7   truth 900/900/652/355
  k1 -0.2793 k2 +0.0874   truth -0.2800 +0.0900
  corner pixel (1270,710) after undistort: error 4.51 px vs truth
[B: 25 views, nearly frontal (tilt 3 deg)] views used 25/25, coverage 63% of 40px cells
  RMS reprojection 0.415 px
  fx 919.6 (+-79.0)  fy 919.5  cx 649.6 (+-2.4)  cy 353.0   truth 900/900/652/355
  k1 -0.2976 k2 +0.1057   truth -0.2800 +0.0900
  corner pixel (1270,710) after undistort: error 17.29 px vs truth
[C: 25 views, tilt 40, 7 px motion blur] views used 25/25, coverage 55% of 40px cells
  RMS reprojection 0.318 px
  fx 899.6 (+-1.2)  fy 899.4  cx 654.0 (+-1.7)  cy 356.4   truth 900/900/652/355
  k1 -0.2808 k2 +0.0929   truth -0.2800 +0.0900
  corner pixel (1270,710) after undistort: error 5.51 px vs truth
no distortion model: corner pixel (1270,710) really maps to (1409.0,789.9) -> error 160.3 px
```

Що читати. У прогоні A все сходиться з істиною в межах σ: f_x 899.4 ± 0.8, k₁ −0.2793. У прогоні B RMS майже той самий (0.42 px), а f_x відхилився на 20 px із σ = 79 px. За одним RMS «погане» калібрування не відрізнити, треба дивитися на σ параметрів. Багатопотоковий OpenCV змінював σ у B від запуску до запуску на десяті частки пікселя. Тому в скрипті стоїть `cv2.setNumThreads(1)`: вивід збігається до останньої цифри за кожного запуску (правило відтворюваності з `eng-method-101`). Прогін C показує, що симетричний змаз 7 px на синтетиці майже не шкодить: кут клітинки зміщується симетрично. На реальній камері змаз приходить разом із rolling shutter і змінює форму дошки, тому кадри зі змазом відкидають. Останній рядок — ціна забутої дисторсії: 160 px у куті кадру.

### Перехід на реальне залізо: калібрування своєї камери
Роздрукуй дошку 9×6 із клітинкою 25 мм і перевір лінійкою, що клітинка саме 25.0 мм: принтер масштабує, і похибка розміру клітинки йде в масштаб t, а не в K. Наклей на жорстку пласку основу. Камеру переведи в робочий режим (та сама роздільність і біннінг, що в польоті), автофокус вимкни й зафіксуй (`LensPosition`), експозицію зроби короткою й фіксованою. Зніми 25–40 різких кадрів: нахил до 40°, дошка в кожному куті кадру, різні відстані. Запусти той самий конвеєр із `calibrateCameraExtended`. Приймання (орієнтир курсу): RMS < 0.5 px (до 1 px допустимо), σ(f_x) < 1 % від f_x, f_x ≈ f_y у межах 1–2 %, f_x у межах ~5 % від паспортної оцінки (для CM3 у 2304×1296 — між 1693 і 1774 px), головна точка в межах ~5 % від центру. Якщо σ(f_x) велика — додай нахилених кадрів. Якщо RMS великий — викинь змазані кадри й перевір площинність дошки. Камера на дроні: калібруй до встановлення або зі знятими пропелерами, АКБ не підключено.

### Крок 3. Захоплення
USB або CSI: код вище, 640×480, фіксована експозиція; 30 с — середній FPS, пропуски кадрів. Порівняти BUFFERSIZE 1 і 4.

**Що запускати.** «Код вище» — блок OpenCV + V4L2 у розділі «Захоплення з мінімальною затримкою». Збережи його на платі з камерою як `capture.py`, постав OpenCV (`python3 -m pip install opencv-python`, у віртуальному оточенні, як у кроці 2; на Raspberry Pi OS підійде і `sudo apt install python3-opencv`) і запусти `python3 capture.py`. Він друкує середню частоту кадрів кожні 60 кадрів, доки не зупиниш його Ctrl+C. Для BUFFERSIZE 4 зміни число в рядку `CAP_PROP_BUFFERSIZE` і запусти знову. CSI-камеру на Pi чи Jetson відкривай так, як показує рядок під цим блоком.

### Крок 4. Затримка glass-to-glass
Секундомір на телефоні → фото «екран vs вікно OpenCV» ×5 → середнє. Потім із вимкненим виведенням через `cv2.imshow` (лише захоплення + timestamp на кадрі) — оцінити внесок виведення.

Точніше й без фото — блимальний екран. Камера дивиться на вікно, яке програма перемикає між чорним і білим; затримка = момент, коли камера побачила зміну, мінус момент перемикання (той самий годинник, тому синхронізація не потрібна):
```python
import cv2, numpy as np, time
cap = cv2.VideoCapture(0); cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
cv2.namedWindow("flash", cv2.WINDOW_NORMAL)
lat = []
for k in range(20):
    white = k % 2 == 0
    cv2.imshow("flash", np.full((400, 400), 255 if white else 0, np.uint8)); cv2.waitKey(1)
    t_switch = time.perf_counter()
    while True:
        ok, f = cap.read()
        if ok and (f.mean() > 128) == white:          # the camera now sees the new colour
            lat.append((time.perf_counter() - t_switch) * 1000); break
    time.sleep(0.3)
print(f"latency median {np.median(lat):.0f} ms, p95 {np.percentile(lat, 95):.0f} ms")
```
Камеру спрямувати так, щоб вікно займало майже весь кадр; у результат входить і затримка самого монітора (5–20 мс) — для порівняння варіантів (USB проти CSI, MJPEG проти YUYV, BUFFERSIZE 1 проти 4) це не заважає.

**Як запустити тест із блимаючим екраном.** Збережи блок як `flash_latency.py` на комп'ютері з екраном і камерою, спрямованою на нього (тут потрібен повний `opencv-python`, не `-headless`, бо він відкриває вікно) і запусти `python3 flash_latency.py`. Він перемикає вікно 20 разів і друкує один рядок: медіану і 95-й процентиль затримки в мілісекундах. Запускай його по разу на кожен варіант, який порівнюєш.

### Крок 5. Потік у QGC
GStreamer UDP H.264 на QGC; затримка glass-to-glass до екрана GCS; бітрейт проти якості/затримки (2 Мбіт vs 8 Мбіт).

Порядок величин для налаштування: 1280×720 за 30 кадр/с і 2 Мбіт/с — у середньому ~8 КБ на кадр; ключовий кадр (I-frame) у 5–10 разів більший, і на слабкому каналі саме він приходить із запізненням або губиться. Звідси налаштування для низької затримки: короткий інтервал ключових кадрів (0.5–1 с), `config-interval=1` в `rtph264pay` (параметри потоку повторюються — приймач, який підключився пізніше, одразу починає декодувати), без B-кадрів.

### Крок 6. RTSP
mediamtx або gst-rtsp-server; підключитися з QGC і VLC одночасно. Порівняй FPS, затримку (медіана й p95 блимальним екраном) для двох варіантів захоплення, RTSP у QGC, бітрейт та інтервал ключових кадрів.

Самоперевірка: лабораторну виконано, коли для розрахункової частини (кроки 1–2, без камери) скрипт кроку 1 на даних прикладу видає GSD 2.95 см/px на 50 м, змаз 0.68 і 5.32 px за 1/500 с, перекіс 89 px за 30 кадр/с, а для своєї камери пораховано GSD, пікселі на цілі й витримку, за якої поступальний змаз ≤ 0.5 px; калібрування кроку 2 дає в прогоні A f_x 899 ± 1 px, k₁ −0.279 ± 0.002, RMS близько 0.3 px, у прогоні B — σ(f_x) порядку 80 px за RMS близько 0.4 px, без моделі дисторсії — 160 px у куті; калібрування своєї камери проходить приймання з «Переходу на реальне залізо» (RMS < 0.5–1 px, σ(f_x) < 1 %, f_x у межах 5 % від паспорта). Для потокової частини (кроки 3–6, з камерою): FPS пораховано за часом між кадрами, а не взято із заявленого; медіану затримки зіставлено з типовими значеннями з теорії (CSI + OpenCV локально 30–60 мс, USB MJPEG 60–120 мс, RTSP H.264 до QGC через Wi-Fi 150–300 мс) з урахуванням 5–20 мс монітора — якщо вийшло в рази більше, дивись `BUFFERSIZE` і буферизацію плеєра (`latency`); бітрейт звірено з розрахунком (~8 КБ на кадр за 2 Мбіт/с і 30 кадр/с), інтервал ключових кадрів 0.5–1 с.

**Еталон для самоперевірки.** Правильна оптика CM3 у 2304×1296: f_px ≈ 1693 px за паспортним f (1774 px за паспортним HFOV, правду скаже калібрування), GSD = h·2.8 мкм / 4.74 мм. Типові помилки: (1) GSD удвічі менший за правильний (1.48 замість 2.95 см/px на 50 м) — взято піксель 1.4 мкм повного режиму, хоча алгоритм працює в біннінгу 2×2: ціль здається вдвічі більшою, ніж її побачить детектор; (2) «змаз малий, отже, можна 1/250 с» — пораховано лише поступальний змаз, а обертання 90°/с дає 10.6 px; (3) калібрування «відмінне, RMS 0.4 px», а f_x бреше на 2 % — усі кадри фронтальні, σ(f_x) не перевірено; (4) GSD рахують за паспортним HFOV, а K для геометрії — за калібруванням, і числа в одному звіті відрізняються на 5 %: у розрахунках використовуй одне — каліброване — значення.

## diagnostics
- **Симптом:** затримка зростає з часом
  - Можлива причина: алгоритм повільніший за FPS — черга буферів накопичується.
  - Що зробити: BUFFERSIZE 1, брати останній кадр, знизити роздільність/FPS, пропускати кадри.
- **Симптом:** «желе»/вигини під час руху
  - Можлива причина: rolling shutter + вібрації.
  - Що зробити: демпфування камери, global shutter, коротша експозиція.
- **Симптом:** у QGC потік смикається
  - Можлива причина: бітрейт вищий за пропускну здатність, втрати пакетів без ключових кадрів.
  - Що зробити: бітрейт нижче, iframe частіше, перевірити Wi-Fi/бюджет.
- **Симптом:** CSI-камера не визначається
  - Можлива причина: шлейф/роз'єм, довжина, не ввімкнено overlay.
  - Що зробити: `rpicam-hello --list-cameras` (до Raspberry Pi OS Bookworm — `libcamera-hello`), шлейф коротший, конфіг `dtoverlay`.
- **Симптом:** детектор упевнено бачить цілі на 20 м і губить їх на 50 м
  - Можлива причина: на висоті замало пікселів на цілі (0.5 м на 50 м із CM3 у 2304×1296 — 17 px).
  - Що зробити: порахувати пікселі на цілі за GSD (крок 1); знизити висоту, підняти роздільність режиму або взяти об'єктив із більшим f.
- **Симптом:** кадри різкі на прямій, змазані на розворотах
  - Можлива причина: змаз від обертання ω·t·f_px — за 1/500 с і 90°/с це 5.3 px.
  - Що зробити: обмежити витримку згори (AE з межею), плавніше розвертатися, обмежити кутову швидкість у режимі зйомки.
- **Симптом:** калібрування з малим RMS, а точки на землі брешуть на відсотки дальності
  - Можлива причина: фронтальні кадри — f_x погано визначений (σ велика), або калібрування в іншому режимі/фокусі.
  - Що зробити: `calibrateCameraExtended`, перевірити σ(f_x) < 1 %; калібрувати в робочому режимі із зафіксованим `LensPosition`.
- **Симптом:** f_x із калібрування на 5 % відрізняється від розрахунку за паспортним HFOV
  - Можлива причина: імовірно, паспортний кут округлено або він враховує дисторсію (у CM3: 1693 px за f проти 1774 px за HFOV).
  - Що зробити: це нормально; якщо σ(f_x) мала, вір калібруванню.
- **Симптом:** автоекспозиція «блимає» під час нахилів
  - Можлива причина: AE реагує на небо/землю.
  - Що зробити: фіксована експозиція/підсилення або обмеження діапазону.

## references
- Raspberry Pi — Camera software (libcamera, picamera2) | https://www.raspberrypi.com/documentation/accessories/camera-software.html | primary | A
- GStreamer — Documentation | https://gstreamer.freedesktop.org/documentation/ | secondary | B
- Raspberry Pi — Camera hardware (таблиця: сенсор, піксель, f, HFOV) | https://www.raspberrypi.com/documentation/accessories/camera.html | primary | A
- Raspberry Pi — Camera Module 3 (IMX708, 4608×2592, 1.4 мкм) | https://www.raspberrypi.com/documentation/accessories/camera-module-3.html | primary | A
- OpenCV — Camera calibration tutorial (Python) | https://github.com/opencv/opencv/blob/5.x/doc/py_tutorials/py_calib3d/py_calibration/py_calibration.markdown | primary | A
- OpenCV 5.0 — calib (calibrateCameraExtended, stdDeviationsIntrinsics) | https://docs.opencv.org/5.0/main_modules/calib.html | primary | A
- QGroundControl — Video settings (UDP/RTSP sources) | https://docs.qgroundcontrol.com/Stable_V5.1/en/qgc-user-guide/settings_view/video.html | primary | A

## checklist
- Знаю різницю CSI/USB, rolling/global shutter і форматів
- Захоплення з чергою 1 кадр і фіксованою експозицією
- FPS і затримку glass-to-glass виміряно
- Потік H.264 у QGC через UDP і RTSP працює
- Розумію, де накопичується затримка в ланцюжку і як її зменшити
- Рахую HFOV, f_px, GSD і пікселі на цілі за паспортом камери й режимом
- Вибираю витримку за змазом від швидкості й від обертання
- Оцінюю перекіс rolling shutter і знаю, коли потрібен global shutter
- Калібрую камеру й перевіряю σ параметрів, а не лише RMS

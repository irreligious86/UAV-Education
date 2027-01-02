---
id: comp-jetson-nano
title: "Jetson Nano як компаньйон: що він може, чого немає і як вичавити максимум"
level: L2
readingTime: 50 хв
firmware: ArduPilot 4.7 (звірено з 4.7.3; лабораторну знято на 4.6.3) · PX4 1.18 (параметри звірено з v1.18.0) · JetPack 4.6.6 / 6.2
status: published
added: 2026-11-14
tags:
  - Jetson Nano
  - Jetson Orin Nano
  - TensorRT
  - GStreamer
  - tegrastats
  - companion
related:
  - comp-intro
  - comp-raspberry
  - px4-companion-jetson
  - per-camera
  - per-edge-ml
  - ap-companion
  - mav-routing
next:
  - per-edge-ml
source: i18n/en/content/companion/comp-jetson-nano.md
source_hash: bfcf0a0265e2
---

## summary
«Jetson Nano» у магазині — це дві різні плати: оригінальний Nano 2019 року (Maxwell, 4 ГБ, JetPack 4, знятий з підтримки) і Jetson Orin Nano (Ampere, 8 ГБ, JetPack 6, режим Super). Модуль чесно розбирає обидві: що кожна рахує і чого не рахує, скільки реально споживає і чому 5 В — головна пастка, як гріється і тротлить, які камери й відеоконвеєр брати, чим відрізняється стек інференсу, як підключити UART до польотного контролера і підняти все як сервіс. Jetson у курсі немає, тому всі цифри щодо заліза — з документації NVIDIA та опублікованих бенчмарків із посиланнями, а не з наших вимірювань. Лабораторна без заліза: парсер рядка `tegrastats` і міст «здоров'я companion → MAVLink», який у SITL пише температуру й навантаження в лог польотного контролера як `NAMED_VALUE_FLOAT`. Потім — порядок перенесення на справжню плату.

## theory
### Дві плати під одним ім'ям
Межа відповідальності та сама, що в модулі «Companion: навіщо і де межа»: польотний контролер летить і повертається сам, Jetson лише дивиться і радить.

| | Jetson Nano (2019) | Jetson Orin Nano 8 ГБ (Super) |
|---|---|---|
| CPU | 4 × Cortex-A57, 1.43 ГГц | 6 × Cortex-A78AE, 1.7 ГГц |
| GPU | Maxwell, 128 ядер, 472 GFLOPS, без тензорних ядер | Ampere, 1024 ядра, 32 тензорних, 67 TOPS (INT8, sparse) |
| Пам'ять | 4 ГБ LPDDR4, спільна для CPU і GPU | 8 ГБ LPDDR5, спільна |
| Режими потужності | 10 Вт (MAXN), 5 Вт | 15 Вт, 25 Вт, MAXN_SUPER (без Super-конфігурації: 15 і 7 Вт) |
| Апаратний кодер | є: 4Kp30 або 4 × 1080p30, H.264/H.265 | **немає NVENC**: 1080p30 програмно, ≈ 2 ядра CPU |
| Система | JetPack 4.6.6, L4T 32.7.6, Ubuntu 18.04, ядро 4.9 | JetPack 6.2, L4T 36.4.3, Ubuntu 22.04 (версія курсу; з 2026 р. Orin підтримує і JetPack 7.2.x, Jetson Linux 39.2, Ubuntu 24.04) |
| CUDA / TensorRT | 10.2 / 8.2.1 | 12.6 / 10.3 (JetPack 7.2.1: 13.2 / 10.16) |
| Живлення devkit | 5 В: micro-USB 2 А або гніздо 4 А | гніздо 9–20 В (у комплекті 19 В) |
| Модуль | 69.6 × 45 мм, SO-DIMM 260 | той самий форм-фактор |
| Статус | модуль випускається до січня 2027; devkit знято | модуль до січня 2032 |

Що означає «знятий з підтримки» на практиці. JetPack 4.6.6 (22 листопада 2024) — останній у серії: критичних оновлень більше не буде, JetPack 5/6 для Nano не існує. Ubuntu 18.04 — це Python 3.6, а сучасний `ultralytics` вимагає новішого Python, тому на Nano його запускають у готовому контейнері `ultralytics/ultralytics:latest-jetson-jetpack4`. Для TensorRT 8.x Q-engineering експортує ONNX з `opset=11`; DeepStream — 6.0.1, не новіший. Підсумок: Nano годиться, якщо він уже лежить у шухляді й задача — один невеликий детектор; купувати його під новий проєкт немає сенсу. Про Orin на PX4 — окремий модуль «PX4 + Jetson Orin».

### Режими потужності: nvpmodel і jetson_clocks
`nvpmodel` задає стелю: скільки ядер увімкнено і максимальні частоти CPU/GPU. `sudo nvpmodel -q` — поточний режим, `sudo nvpmodel -m <ID>` — перемкнути.

| Плата | Режим | ID | Ядер CPU | CPU max, МГц | GPU max, МГц |
|---|---|---|---|---|---|
| Nano | MAXN (10 Вт) | 0 | 4 | 1479 | 921.6 |
| Nano | 5 Вт | 1 | 2 | 918 | 640 |
| Orin Nano 8 ГБ Super | 15 Вт | 0 | 6 | 1497.6 | 612 |
| Orin Nano 8 ГБ Super | 25 Вт (типовий) | 1 | 6 | 1344 | 918 |
| Orin Nano 8 ГБ Super | MAXN_SUPER | 2 | 6 | 1728 | 1020 |

«10 Вт» у Nano — бюджет лише шин CPU і GPU, а не всієї плати. `jetson_clocks` притискає частоти CPU, GPU і пам'яті до максимуму поточного режиму: затримка стабільніша, споживання вище; вентилятор він, починаючи з релізу 32.4, сам не вмикає (`jetson_clocks --fan`). На Orin зміна режиму, яка змінює маску TPC GPU, потребує перезавантаження — `nvpmodel` сам його запропонує. У режимі 5 Вт Nano втрачає два ядра і третину частоти GPU — детектор, mavlink-router і кодер починають ділити два ядра.

### Живлення: скільки споживає насправді та пастки 5 В
Реальні рядки `tegrastats` з форуму NVIDIA (Jetson Nano, поле `POM_5V_IN` — вхід 5 В, мВт): з увімкненою CSI-камерою без навантаження — 2.9 Вт; під TensorRT — пік 7.7 Вт за середніх 4.5 Вт. Плата devkit додає 0.5–1.25 Вт, USB-периферія — свої вати. Бюджет для BEC: 10 Вт модуль + 1.25 Вт плата + камера і USB Wi-Fi/LTE ≈ 15 Вт → 3 А; BEC беремо на 5 А. Orin Nano у простої — близько 4 Вт (відповідь співробітника NVIDIA на форумі; в автора теми devkit у типовому режимі 25 Вт брав 6.1 Вт), стеля — вибраний режим.

Пастки Nano:
- Модулю потрібно **4.75–5.25 В** на вході, і devkit чекає саме 5 В: «5.3 В» з регульованого BEC чи просідання до 4.6 В — обидва варіанти за межами.
- micro-USB розрахований на 2 А. Гніздо 5.5 × 2.1 мм — на 4 А, але працює лише з перемичкою **J48**; без неї плата живиться від micro-USB.
- Піни 2 і 4 гребінки J41 приймають по 2.5 А (разом 5 А) — зручно для борту, але це прямий вхід 5 В.
- Спад на дроті: U = U_BEC − I·(2·L·r + R_роз'єму). Метровий micro-USB 28 AWG (0.213 Ом/м, роз'єм прийнято 0.10 Ом): R = 0.53 Ом — при 1.54 А (7.7 Вт) на платі 4.19 В, поріг 4.75 В пройдено вже на 0.48 А. Короткий 0.3 м 24 AWG: 4.77 В при 1.54 А і 4.55 В при 3 А. Гніздо, 0.3 м 20 AWG (роз'єм 0.03 Ом): 4.85 В при 3 А.

{{diagram:chart-jetson-brownout|При 5.0 В на BEC метровий micro-USB опускає вхід Jetson Nano нижче 4.75 В уже на 0.5 А; коротка пара 20 AWG у гніздо тримає 4.8 В до 4 А.}}

Orin Nano devkit приймає 9–20 В: 4S (до 16.8 В) формально в діапазоні, 3S під навантаженням просідає до 9–10 В і нижче — став стабілізовані 12 В. Живлення будь-якої плати — від окремого BEC зі спільною землею з польотним контролером, як у модулі «Raspberry Pi + ArduPilot».

Ціна в польоті. Квадрокоптер 2.0 кг висить на 300 Вт, батарея 4S 5 А·год, корисні 80 % = 59.2 Вт·год → 11.84 хв. Додаємо лише 10 Вт: 59.2 / 310 → 11.46 хв (−3.2 %). Додаємо ще й 200 г (плата devkit 77 г + модуль із радіатором 61 г + BEC, камера, кріплення; потужність зависання ∝ m^1.5 → 346 Вт): 9.97 хв (−15.8 %). Маса коштує вп'ятеро дорожче за вати — тому на борт ставлять модуль на компактній несучій платі, а не devkit.

### Тепло і тротлінг
| Плата | Програмний тротлінг | Апаратний тротлінг | Вимкнення |
|---|---|---|---|
| Nano, CPU | 97.0 °C | 100.5 °C | 102.0 °C (програмне), 102.5 °C (апаратне) |
| Nano, GPU | 97.5 °C | 101.0 °C | 102.5 / 103.0 °C |
| Orin Nano, CPU/GPU/SoC | 99.0 °C | 103.0 °C | 104.5 / 105.0 °C |

На Nano вентилятор вмикається при 51 °C (середньозважена зона CPU+GPU). Тротлінг не пише помилок: падає частота GPU в полі `GR3D_FREQ`, зростає час інференсу, контур стеження отримує застарілі координати (модуль «ML на борту»). Перегрів до 102 °C — це вимкнення companion у повітрі. Звідси правило: температура і частота GPU йдуть у телеметрію і в лог польотного контролера, попередження — із запасом (у лабораторній 85 °C).

### Несучі плати і маса
Devkit Nano: модуль 15 г, модуль із радіатором 61 г (відповідь співробітника NVIDIA на форумі), плата 77 г — перерахунок користувача форуму за elinux (138 − 61); разом 138 г без дротів, не зі специфікації. Orin Nano devkit за Carrier Board Specification: несуча плата 100 × 79 мм, devkit у зборі 103 × 90.5 × 34.8 мм і 175 г; однаково зваж свій. У списку companion-плат ArduPilot є несучі під модулі Jetson: ARK Jetson PAB Carrier, Holybro Pixhawk Jetson Baseboard, Aerium Lumen. Роз'єм у Nano і Orin Nano однаковий, але сумісність конкретної плати з конкретним модулем перевіряй за її документацією.

### Камери і відео
- **CSI**: IMX219 (Raspberry Pi Camera v2, 8 Мп) працює на Nano з коробки; IMX477 (HQ, 12.3 Мп) — з JetPack 4.6 через Jetson-IO (`sudo /opt/nvidia/jetson-io/jetson-io.py`). На Orin Nano роз'єми 22-контактні: для 15-контактного шлейфа потрібен перехідний кабель.
- **USB**: `v4l2src`; MJPEG доводиться декодувати, це зайві десятки мілісекунд (модуль «Камери й відеопотік на companion»).
- **Захоплення**: `nvarguscamerasrc` віддає кадри в пам'яті GPU (`memory:NVMM`), без копіювання в CPU.
- **Кодування на Nano** — апаратне, `nvv4l2h264enc` (старий `omxh264enc` з gst-omx оголошено застарілим). Для малої затримки: постійний бітрейт, без B-кадрів, частий ключовий кадр, SPS/PPS перед кожним IDR:

```bash
gst-launch-1.0 nvarguscamerasrc sensor-id=0 \
  ! 'video/x-raw(memory:NVMM),width=1280,height=720,framerate=60/1,format=NV12' \
  ! nvv4l2h264enc bitrate=4000000 control-rate=1 iframeinterval=30 insert-sps-pps=true \
      maxperf-enable=true preset-level=1 \
  ! h264parse ! rtph264pay config-interval=1 pt=96 ! udpsink host=192.168.1.10 port=5600 sync=false
```

- **На Orin Nano** кодера немає: замість `nvv4l2h264enc` ставлять `nvvidconv ! 'video/x-raw,format=I420' ! x264enc tune=zerolatency speed-preset=ultrafast bitrate=4000`. У документації NVIDIA (libx264 через libav, а не цей конвеєр GStreamer: 10 Мбіт/с CBR, роздільну здатність не вказано) `ultrafast` на потоці з камери 30 к/с дає 30.66 к/с при 38 % навантаження на ядро (усі шість ядер) — ці ядра вже не дістануться постобробці детектора.

Конвеєри на платі не запускалися (Jetson немає): властивості кодера звірено з посібником Accelerated GStreamer, властивість `sensor-id` (вона ж `sensor_id`) — за прикладами JetsonHacks CSI-Camera; ім'я сенсора і режими перевір за `gst-inspect-1.0 nvarguscamerasrc` і виводом камери.

### Стек інференсу і бенчмарки
Шлях один: PyTorch → ONNX → **TensorRT engine**, зібраний на тій самій платі (engine прив'язаний до GPU і версії TensorRT — з ноутбука і з Orin на Nano він не переноситься). В `ultralytics` — `model.export(format="engine", quantize=16)` для FP16 і `quantize=8, data=...` для INT8 з калібруванням на своїх кадрах; старі прапорці `half=True` і `int8=True` ще приймаються. У тесті Q-engineering INT8 швидкості не додав, а mAP погіршив (у Maxwell немає тензорних ядер); на Orin Nano Super INT8 скорочує час кадру на 17–39 % відносно FP16, але mAP у YOLO26n падає з 0.480 до 0.449. DeepStream — готовий конвеєр «декодер → TensorRT → трекер → кодер» на GStreamer: 6.0.1 для JetPack 4.6.x, 7.1 для JetPack 6.1.

| Плата | Модель | Формат | мс/кадр | к/с | Джерело |
|---|---|---|---|---|---|
| Raspberry Pi 5 | YOLO26n | PyTorch, CPU | 299.09 | 3.3 | Ultralytics, 8.4.108 |
| Raspberry Pi 5 | YOLO26n | NCNN, CPU | 67.03 | 14.9 | Ultralytics |
| Raspberry Pi 5 | YOLO26s | NCNN, CPU | 172.88 | 5.8 | Ultralytics |
| Jetson Nano | YOLOv8n | TensorRT FP16 | — | 19 | Q-engineering, C++ |
| Jetson Nano | YOLOv8s | TensorRT FP16 | — | 9.25 | Q-engineering |
| Jetson Nano | YOLOv8m і більші | TensorRT FP16 | — | немає даних | Q-engineering |
| Orin Nano Super | YOLO26n | PyTorch, GPU | 15.60 | 64 | Ultralytics, 8.4.33 |
| Orin Nano Super | YOLO26n | TensorRT FP16 | 4.57 | 219 | Ultralytics |
| Orin Nano Super | YOLO26n | TensorRT INT8 | 3.80 | 263 | Ultralytics |
| Orin Nano Super | YOLO26s | TensorRT FP16 | 7.17 | 139 | Ultralytics |

Читати таблицю обережно: це чужі вимірювання, ми нічого з цього не запускали. Рядки Ultralytics — лише час інференсу без захоплення, попередньої обробки і NMS, вхід 640 px; Orin Nano Super у них на JetPack 6.1. Рядки Q-engineering — к/с їхнього C++-демо, FP16, лише інференс (у README: захоплення кадрів, постобробка і малювання не враховуються); розмір входу не вказано. Моделі різних поколінь (YOLOv8 і YOLO26), режим `nvpmodel` у жодному джерелі не вказано — порівнювати рядки можна лише за порядком величини. Висновок однаково стійкий: Nano з TensorRT дає на nano-моделі 19 к/с — на рівні Pi 5 лише на CPU (14.9 к/с); Orin Nano швидший на порядок. Власний бенчмарк NVIDIA 2019 року для Nano (TensorRT FP16): SSD MobileNet-V2 300 × 300 — 39 к/с, Tiny YOLO v3 416 × 416 — 25 к/с.

### Що Nano тягне одночасно
Пам'ять спільна: у форумному рядку під TensorRT зайнято 3100 з 3957 МБ і ще 535 МБ у swap — з робочим столом. Перша дія — headless: `sudo systemctl set-default multi-user.target` (за посібником Ultralytics для Jetson це до ~865 МБ).

- **Реалістично** (оцінка за таблицею і пам'яттю, не вимірювання): один детектор n/s у FP16 на 10–20 к/с + захоплення CSI + апаратний H.264 720p–1080p + mavlink-router + скрипт на pymavlink.
- **Не тягне** (теж оцінка): два детектори або детектор плюс VIO/SLAM; моделі m і більші в реальному часі (s уже 9 к/с); ROS 2 з візуалізацією на борту; усе, чому потрібен свіжий Python, PyTorch або Isaac ROS без контейнера.

На Orin Nano межа інша — немає кодера (відео на землю їсть CPU) і 8 ГБ на все.

### UART, MAVLink, ROS 2
- Гребінка J41 Nano: пін 8 — TX, пін 10 — RX, пін 6 — GND; пристрій `/dev/ttyTHS1`. Рівні **3.3 В, 5 В плата не витримує**; дріт 5 В з TELEM-порту не підключати.
- На цьому UART типово висить консоль: `sudo systemctl stop nvgetty && sudo systemctl disable nvgetty`, користувача — у групу `dialout`.
- ArduPilot: `SERIAL2_PROTOCOL = 2` (MAVLink 2), `SERIAL2_BAUD = 921` (у SITL типово 57). PX4: `MAV_1_CONFIG = TELEM 2`, `MAV_1_MODE = Onboard`, `SER_TEL2_BAUD = 921600`.
- Один UART — кілька споживачів: `mavlink-routerd -e 192.168.1.10:14550 /dev/ttyTHS1:921600`, локальні скрипти — до TCP 5760 (модуль «Маршрутизація і транспорт MAVLink»); на стенді вистачить `mavproxy.py --master=/dev/ttyTHS1 --baudrate 921600`. Керування з коду — модуль «Companion + ArduPilot».
- ROS 2: для Ubuntu 18.04 немає бінарних пакетів актуальних дистрибутивів; робочий шлях на Nano — контейнери `dustynv/ros:humble-ros-base-l4t-r32.7.1` (jetson-containers, потрібен JetPack 4.6.1+). На Orin Nano з JetPack 6 Humble встановлюється з apt (на JetPack 7.x з Ubuntu 24.04 з apt встановлюється Jazzy).

### Диск, headless, автозапуск, вимкнення
- Nano devkit завантажується з microSD (щонайменше 32 ГБ UHS-1), слота під NVMe немає (M.2 лише Key E, під Wi-Fi); з JetPack 4.5 ядро і кореневу ФС можна завантажувати з USB-накопичувача (release notes JetPack 4.5), але вставлена microSD має пріоритет — у нас не перевірено. В Orin Nano devkit два слоти M.2 Key M під NVMe — логи й відео пиши туди.
- Перше налаштування без монітора: живлення в гніздо, micro-USB у ноутбук, `sudo screen /dev/ttyACM0 115200`.
- Автозапуск — `systemd`-юніт із `Type=notify`, `WatchdogSec` і `Restart=always` (крок 4), як на Raspberry Pi.
- Вимкнення: до зняття батареї — `sudo shutdown -h now`; обрив живлення під час запису псує файлову систему. У MAVLink для цього є `MAV_CMD_PREFLIGHT_REBOOT_SHUTDOWN` з `param2 = 2` (вимкнути бортовий комп'ютер) — у лабораторному скрипті не реалізовано.

### Що вибрати
{{diagram:jetson-sizing-tree|Вибір від задачі: MAVLink і логіка — Pi 5; один невеликий детектор на вже купленому Nano; детектор із трекером — Orin Nano; SLAM і кілька мереж — Orin NX і вище.}}

Pi 5 — 5 В 5 А, свіжа система, детектор на CPU до ~15 к/с, апаратного H.264-кодера теж немає. Nano виграє в нього лише кодером і CSI-конвеєром на GPU. Orin Nano — коли потрібно понад 20 к/с, трекер або модель s/m. Наступника, Jetson Orin Nano 2, NVIDIA анонсувала 25.08.2026 (78 TOPS, 8 ГБ, 8-ядерний CPU; модуль і devkit очікуються в першій половині 2027 р.) — у модулі він не розглядається.

### Місце в системі

- **Отримує:** живлення від окремого BEC зі спільною землею (`el-power-design`); MAVLink з TELEM-порту на 921600 (`mav-routing`); кадри CSI- або USB-камери (`per-camera`).
- **Віддає:** уставки й результати зору автопілоту (`ap-companion`); відео H.264 на землю; температуру і навантаження в лог польотного контролера як `NAMED_VALUE_FLOAT`; свої вати й грами — у бюджет апарата (`des-sizing`).
- **Якщо помилитися тут:** довгий тонкий дріт 5 В → під навантаженням вхід Nano нижче 4.75 В, companion зникає в повітрі; з боку автопілота це таймаут уставок GUIDED (`ap-companion`). Перегрів → тротлінг без помилок, інференс повільніший, контур стеження отримує застарілі координати (`per-tracking`); ловиться профілюванням у `per-edge-ml`.

## practice
> **Паспорт лабораторної**
> - **Мета:** розібрати рядки `tegrastats`, передати здоров'я Jetson у польотний контролер як компонент 191 через `NAMED_VALUE_FLOAT`, побачити його в DataFlash поруч з `ATT` і поставити міст під systemd зі сторожовим таймером
> - **Обладнання і ПЗ:** основний шлях — без Jetson: SITL ArduCopter 4.6.3 (`-I 5`), pymavlink 2.4.50, Python; для заліза — Jetson Nano (JetPack 4.6.x) або Orin Nano (JetPack 6.2), польотний контролер, мультиметр, лабораторний блок або бортовий BEC
> - **Вихідні дані:** `tegrastats_sample.txt` (рядки 1–2 — реальні, 3 — синтетика з тротлінгом); `cc_health.py` і `sitl_tools.py` — у тексті другого й третього кроків
> - **Кроки:** 1–3 — SITL і розбір зразка (формат, парсер, міст у SITL, `gcs_out.txt`, DataFlash); 4 — юніт `cc-health.service`; перехід на залізо: пункти 1–5 — стіл без пропелерів, 6 — зависання на прив'язі або в сітці
> - **Очікуваний результат:** значення парсера за трьома рядками з ручним перерахунком `ram_pct` і `cpu_pct`; `NVAL` з `SCom = 191` у DataFlash і пояснена кількість `NVAL`; бюджет живлення; на залізі — таблиця режимів `nvpmodel`
> - **Критерії зарахування:** парсер дає значення зразка (1698 / 3965 = 42.8 %, середнє 85.8 %); 34 = 6 циклів × 6 полів − 2; залізо: ≥ 4.75 В у піку, максимум температури щонайменше на 10 °C нижчий за тротлінг, к/с на двадцятій хвилині не нижче 90 %, UART-петля 100/100, `NVAL` з `SCom = 191` раз на 1 с без пропусків довших за 3 с; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** Nano перезавантажується під час старту інференсу — живлення через micro-USB або тонкий дріт, менше 4.75 В; к/с падає через 5–10 хвилин — програмний тротлінг; `NVAL` у лозі немає — `LOG_DISARMED = 0` або чужий sysid
> - **Безпека:** пропелери зняті до останнього пункту; 5 В з TELEM не підключати; з пропелерами — лише 5 хвилин зависання на прив'язі або в сітці на 1–2 м, нікого ближче 15 м (7″ і більші та X8 — 30 м) або всі поза сіткою; посадка в разі розгойдування, знесення, `CC hot` або посадкового резерву АКБ

Основний шлях — без Jetson: справжні рядки `tegrastats`, SITL ArduCopter 4.6.3 (`-I 5`), pymavlink 2.4.50. Усе нижче запускалося, вивід справжній.

### Крок 1. Зразок tegrastats
`tegrastats_sample.txt`: рядки 1–2 — реальні з форуму NVIDIA (камера без навантаження; TensorRT), рядок 3 — **синтетика**: другий рядок, вручну доведений до програмного тротлінгу (97.5 °C, частоти зрізані). Вимірюванням він не є.

```
RAM 1698/3965MB (lfb 99x4MB) CPU [16%@921,10%@921,10%@921,11%@921] EMC_FREQ 0% GR3D_FREQ 0% PLL@32.5C CPU@36C PMIC@100C GPU@33.5C AO@42.5C thermal@34.75C POM_5V_IN 2915/2915 POM_5V_GPU 40/40 POM_5V_CPU 319/319
RAM 3100/3957MB (lfb 18x1MB) SWAP 535/4096MB (cached 22MB) IRAM 0/252kB(lfb 252kB) CPU [79%@1428,100%@1428,81%@1428,83%@1428] EMC_FREQ 22%@1600 GR3D_FREQ 99%@844 APE 25 PLL@44.5C CPU@48.5C PMIC@100C GPU@43.5C AO@51C thermal@46C POM_5V_IN 7700/4490 POM_5V_GPU 2408/523 POM_5V_CPU 1224/613
RAM 3100/3957MB (lfb 18x1MB) SWAP 535/4096MB (cached 22MB) CPU [95%@918,100%@918,97%@918,98%@918] EMC_FREQ 22%@1600 GR3D_FREQ 99%@537 PLL@93.5C CPU@97.5C PMIC@100C GPU@98C AO@99C thermal@97.75C POM_5V_IN 5200/4900 POM_5V_GPU 1600/900 POM_5V_CPU 700/650
```

Формат: `CPU [навантаження%@МГц]` за ядрами (`off` — ядро вимкнено), `GR3D_FREQ` — навантаження і частота GPU, `X@YC` — температури зон, `POM_5V_IN a/b` — миттєва і середня потужність у мВт.

**Куди покласти.** Зроби теку `lab` і збережи три рядки в ній у `tegrastats_sample.txt`, кожен зразок одним рядком, точно як показано. Усі скрипти цієї лабораторної кладуться в ту саму теку.

### Крок 2. Парсер
`cc_health.py`, перша половина:

```python
#!/usr/bin/env python3
"""Companion health: tegrastats -> dict -> MAVLink HEARTBEAT + NAMED_VALUE_FLOAT + STATUSTEXT.
Jetson:  cc_health.py --link /dev/ttyTHS1 --baud 921600
No Jetson: cc_health.py --link tcp:127.0.0.1:5813 --replay tegrastats_sample.txt   (or --parse FILE)"""
import argparse, os, re, socket, subprocess, time

RE_RAM = re.compile(r"RAM (\d+)/(\d+)MB")
RE_CPU = re.compile(r"CPU \[([^\]]*)\]")
RE_CORE = re.compile(r"(\d+)%@(\d+)|off")
RE_GR3D = re.compile(r"GR3D_FREQ (\d+)%(?:@(\d+))?")
RE_TEMP = re.compile(r"([A-Za-z0-9_]+)@([\d.]+)C")
RE_PWR = re.compile(r"((?:POM_5V|VDD)_[A-Z_0-9]+) (\d+)(?:mW)?/(\d+)")


def parse_tegrastats(line):
    """One tegrastats line -> flat dict; a field missing on this board is simply absent."""
    d = {}
    if m := RE_RAM.search(line):
        d["ram_pct"] = round(100.0 * int(m[1]) / int(m[2]), 1)
    if m := RE_CPU.search(line):
        cores = [(int(a), int(b)) for a, b in RE_CORE.findall(m[1]) if a]      # 'off' cores skipped
        d["cpu_pct"] = round(sum(c[0] for c in cores) / max(1, len(cores)), 1)
        d["cpu_mhz"] = max((c[1] for c in cores), default=0)
        d["cores"] = len(cores)
    if m := RE_GR3D.search(line):
        d["gpu_pct"] = int(m[1])
        if m[2]:
            d["gpu_mhz"] = int(m[2])
    temps = {k: float(v) for k, v in RE_TEMP.findall(line)}
    temps.pop("PMIC", None)                    # PMIC@100C on Nano is a constant, not a reading
    hot = [temps[k] for k in ("CPU", "GPU", "cpu", "gpu", "tj") if k in temps]  # Nano: CPU@ GPU@; Orin: cpu@ gpu@ tj@
    d["t_max"] = max(hot or temps.values(), default=float("nan"))
    pwr = {k: int(a) for k, a, _ in RE_PWR.findall(line)}
    if (mw := pwr.get("POM_5V_IN") or pwr.get("VDD_IN")):                       # Nano / Orin total input, mW
        d["p_in_w"] = mw / 1000.0
    return d


def lines_replay(path, period, loop=True):
    while True:
        for line in open(path):
            if line.strip() and not line.startswith("#"):
                yield line.rstrip()
                time.sleep(period)
        if not loop:
            return


def lines_tegrastats(period):
    p = subprocess.Popen(["tegrastats", "--interval", str(int(period * 1000))], stdout=subprocess.PIPE, text=True)
    yield from (line.rstrip() for line in p.stdout)
```

**Як зібрати скрипт.** `cc_health.py` надруковано двома половинами: збережи блок вище, а за ним перший блок кроку 3 поспіль в один файл `cc_health.py` у теці `lab` (`main()`, який читає опції, — у другій половині). З `--parse` скрипт лише читає файл і друкує по словнику на зразок, тому pymavlink йому поки не потрібен. Ключі: зайнята RAM у %, середнє завантаження CPU у %, частота CPU у МГц, кількість увімкнених ядер, завантаження GPU у % і, якщо вона є в рядку, частота GPU у МГц, найгарячіша температурна зона в °C і вхідна потужність у Вт.

`python3 cc_health.py --parse tegrastats_sample.txt`:

```
{'ram_pct': 42.8, 'cpu_pct': 11.8, 'cpu_mhz': 921, 'cores': 4, 'gpu_pct': 0, 't_max': 36.0, 'p_in_w': 2.915}
{'ram_pct': 78.3, 'cpu_pct': 85.8, 'cpu_mhz': 1428, 'cores': 4, 'gpu_pct': 99, 'gpu_mhz': 844, 't_max': 48.5, 'p_in_w': 7.7}
{'ram_pct': 78.3, 'cpu_pct': 97.5, 'cpu_mhz': 918, 'cores': 4, 'gpu_pct': 99, 'gpu_mhz': 537, 't_max': 98.0, 'p_in_w': 5.2}
```

Перевір вручну: 1698 / 3965 = 42.8 %; середнє (79 + 100 + 81 + 83) / 4 = 85.8 %; `PMIC@100C` відкинуто — на Nano це константа, без цього рядка `t_max` завжди був би 100 °C. У першому рядку в `GR3D_FREQ` немає частоти — поле `gpu_mhz` просто відсутнє, і міст його не надсилає. Ознака тротлінгу в третьому рядку — не температура сама по собі, а 537 МГц при 99 % навантаження GPU проти 844 МГц у другому. Формат Orin (зони `cpu@`, `gpu@`, `tj@` малими літерами, `VDD_IN 5171mW/5171mW`) у виразах враховано, але перевірено лише на рядку, складеному за повідомленнями форуму, а не на платі.

### Крок 3. Міст у MAVLink і SITL
Друга половина `cc_health.py`. Міст представляється окремим компонентом тієї самої системи: sysid польотного контролера, compid 191 (`MAV_COMP_ID_ONBOARD_COMPUTER`), свій `HEARTBEAT` раз на секунду. Ім'я в `NAMED_VALUE_FLOAT` — не довше 10 символів.

```python
def sd_notify(msg):
    """READY=1 / WATCHDOG=1 for systemd Type=notify; no-op when started by hand."""
    if addr := os.environ.get("NOTIFY_SOCKET"):
        with socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM) as s:
            s.connect("\0" + addr[1:] if addr[0] == "@" else addr)
            s.sendall(msg.encode())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--link", default="tcp:127.0.0.1:5813")
    ap.add_argument("--baud", type=int, default=921600)
    ap.add_argument("--replay")
    ap.add_argument("--parse")
    ap.add_argument("--period", type=float, default=1.0)
    ap.add_argument("--t-warn", type=float, default=85.0)
    ap.add_argument("--count", type=int, default=0)
    a = ap.parse_args()
    if a.parse:
        for line in lines_replay(a.parse, 0, loop=False):
            print(parse_tegrastats(line))
        return

    from pymavlink import mavutil
    mav = mavutil.mavlink
    m = mavutil.mavlink_connection(a.link, baud=a.baud, source_system=1,           # the vehicle's sysid,
                                   source_component=mav.MAV_COMP_ID_ONBOARD_COMPUTER)  # compid 191
    hb = m.wait_heartbeat(timeout=30)
    print(f"FC heartbeat: sysid={hb.get_srcSystem()} compid={hb.get_srcComponent()} autopilot={hb.autopilot}")
    sd_notify("READY=1")
    t0, n, warned = time.monotonic(), 0, False
    for line in lines_replay(a.replay, a.period) if a.replay else lines_tegrastats(a.period):
        d = parse_tegrastats(line)
        ms = int((time.monotonic() - t0) * 1000)
        m.mav.heartbeat_send(mav.MAV_TYPE_ONBOARD_CONTROLLER, mav.MAV_AUTOPILOT_INVALID, 0, 0, mav.MAV_STATE_ACTIVE)
        for name, key in (("CC_TEMP", "t_max"), ("CC_CPU", "cpu_pct"), ("CC_GPU", "gpu_pct"),
                          ("CC_RAM", "ram_pct"), ("CC_PWR_W", "p_in_w"), ("CC_GPU_MHZ", "gpu_mhz")):
            if key in d and d[key] == d[key]:                                      # skip absent and NaN
                m.mav.named_value_float_send(ms, name.encode(), float(d[key]))     # name: at most 10 chars
        hot = d["t_max"] >= a.t_warn
        if hot and not warned:                                                     # once per overheat episode
            m.mav.statustext_send(mav.MAV_SEVERITY_WARNING, f"CC hot {d['t_max']:.1f}C gpu {d.get('gpu_mhz', 0)}MHz".encode())
        warned = hot
        sd_notify("WATCHDOG=1")
        n += 1
        print(f"[{n}] T={d['t_max']}C cpu={d.get('cpu_pct')}% gpu={d.get('gpu_pct')}%@{d.get('gpu_mhz')} "
              f"ram={d.get('ram_pct')}% P={d.get('p_in_w')}W")
        if a.count and n >= a.count:
            break


if __name__ == "__main__":
    main()
```

SITL: SERIAL0 (TCP 5810) — «наземна станція», SERIAL2 (TCP 5813) — «TELEM2», куди на борту приходить UART Jetson; `SERIAL2_PROTOCOL` у SITL уже 2. Допоміжний `sitl_tools.py`: `logon` ставить `LOG_DISARMED = 1` (лог без армінгу), `gcs` рахує на порту наземної станції повідомлення від compid 191, `nval` читає DataFlash.

```python
"""SITL helpers: sitl_tools.py logon | gcs SECONDS | nval LOGFILE"""
import sys, time
from pymavlink import mavutil

if sys.argv[1] == "nval":                       # NVAL rows and companion STATUSTEXT from the DataFlash log
    log, n = mavutil.mavlink_connection(sys.argv[2]), 0
    while (msg := log.recv_match(type=["NVAL", "MSG"])) is not None:
        if msg.get_type() == "MSG":
            if "CC hot" in msg.Message:
                print(f"MSG  TimeUS={msg.TimeUS} {msg.Message}")
            continue
        n += 1
        if n <= 6 or msg.Name == "CC_GPU_MHZ":
            print(f"NVAL TimeUS={msg.TimeUS} TimeBootMS={msg.TimeBootMS} Name={msg.Name:<10} "
                  f"Value={msg.Value:.2f} SSys={msg.SSys} SCom={msg.SCom}")
    print("NVAL rows:", n)
    sys.exit()

m = mavutil.mavlink_connection("tcp:127.0.0.1:5810", source_system=255)      # SERIAL0 of SITL -I 5
m.wait_heartbeat()
m.mav.heartbeat_send(mavutil.mavlink.MAV_TYPE_GCS, mavutil.mavlink.MAV_AUTOPILOT_INVALID, 0, 0, 0)
if sys.argv[1] == "logon":                      # log while disarmed
    m.mav.param_set_send(1, 1, b"LOG_DISARMED", 1, mavutil.mavlink.MAV_PARAM_TYPE_INT8)
    while (p := m.recv_match(type="PARAM_VALUE", blocking=True, timeout=5)) and p.param_id != "LOG_DISARMED":
        pass
    print(p.param_id, p.param_value)
else:                                           # gcs: count what arrives from the companion, compid 191
    t_end, seen = time.time() + float(sys.argv[2]), {}
    while time.time() < t_end:
        msg = m.recv_match(blocking=True, timeout=0.5)
        if msg is None or msg.get_srcComponent() != 191:
            continue
        t = msg.get_type()
        seen[t] = seen.get(t, 0) + 1
        if t == "NAMED_VALUE_FLOAT" and seen[t] <= 3:
            print(f"{t}: name={msg.name} value={msg.value:.2f} time_boot_ms={msg.time_boot_ms}")
        if t == "STATUSTEXT":
            print(f"{t}: severity={msg.severity} text={msg.text}")
    print("from compid 191:", seen)
```

```bash
mkdir sitl5 && cd sitl5
/tmp/ardupilot/build/sitl/bin/arducopter -w -S -I 5 --model + --speedup 1 \
  --home -35.363261,149.165230,584,353 --defaults /tmp/ardupilot/Tools/autotest/default_params/copter.parm &
cd ../lab
python3 sitl_tools.py logon                    # -> LOG_DISARMED 1.0
python3 sitl_tools.py gcs 10 > gcs_out.txt &
python3 cc_health.py --link tcp:127.0.0.1:5813 --replay tegrastats_sample.txt --count 6
python3 sitl_tools.py nval ../sitl5/logs/00000001.BIN      # after stopping SITL
```

**Що потрібно і як запустити.** ArduCopter SITL, зібраний як в `ap-sitl`; команди вважають, що вихідний код лежить у `/tmp/ardupilot`, тож підстав свій шлях. Збережи другий блок як `sitl_tools.py` у `lab` і один раз постав pymavlink (`python3 -m pip install pymavlink`, у віртуальному оточенні, якщо pip відповідає `externally-managed-environment`). `-I 5` запускає SITL як екземпляр 5, а це зсуває всі його порти на 50: SERIAL0 на 5810, SERIAL2 на 5813. Виконуй рядки по черзі, починаючи з теки, у якій лежить `lab` (перший рядок створює поруч із нею `sitl5`): SITL стартує всередині `sitl5` у фоні (`&`), тому його логи лягають туди, `cd ../lab` повертає до скриптів, `logon` вмикає запис логу, `gcs 10` 10 с слухає порт наземки у фоні й пише `gcs_out.txt`, а міст надсилає шість циклів із файлу зразків. Потім зупини SITL (наприклад, `kill %1` у тому самому терміналі) і запусти `nval` по його логу. У виводі мосту `autopilot=3` означає, що відповів ArduPilot, а кожен рядок `[n]` — один надісланий зразок:
- найвища температура
- CPU
- завантаження GPU@частота (`None`, якщо частоти в зразку немає)
- RAM
- вхідна потужність

Вивід мосту:

```
FC heartbeat: sysid=1 compid=1 autopilot=3
[1] T=36.0C cpu=11.8% gpu=0%@None ram=42.8% P=2.915W
[2] T=48.5C cpu=85.8% gpu=99%@844 ram=78.3% P=7.7W
[3] T=98.0C cpu=97.5% gpu=99%@537 ram=78.3% P=5.2W
[4] T=36.0C cpu=11.8% gpu=0%@None ram=42.8% P=2.915W
[5] T=48.5C cpu=85.8% gpu=99%@844 ram=78.3% P=7.7W
[6] T=98.0C cpu=97.5% gpu=99%@537 ram=78.3% P=5.2W
```

Бік наземної станції (`gcs_out.txt`):

```
NAMED_VALUE_FLOAT: name=CC_TEMP value=36.00 time_boot_ms=0
NAMED_VALUE_FLOAT: name=CC_CPU value=11.80 time_boot_ms=0
NAMED_VALUE_FLOAT: name=CC_GPU value=0.00 time_boot_ms=0
STATUSTEXT: severity=4 text=CC hot 98.0C gpu 537MHz
STATUSTEXT: severity=4 text=CC hot 98.0C gpu 537MHz
from compid 191: {'HEARTBEAT': 6, 'NAMED_VALUE_FLOAT': 34, 'STATUSTEXT': 2}
```

34 = 6 циклів × 6 полів − 2 (у рядках без частоти GPU поле `CC_GPU_MHZ` не надсилалося). Польотний контролер переслав повідомлення companion на SERIAL0 сам — це штатна маршрутизація ArduPilot. І головне — DataFlash (`sitl_tools.py nval`, повідомлення `NVAL` і `MSG`):

```
NVAL TimeUS=5229574 TimeBootMS=0 Name=CC_TEMP    Value=36.00 SSys=1 SCom=191
NVAL TimeUS=5229574 TimeBootMS=0 Name=CC_CPU     Value=11.80 SSys=1 SCom=191
NVAL TimeUS=5229574 TimeBootMS=0 Name=CC_GPU     Value=0.00 SSys=1 SCom=191
NVAL TimeUS=5229574 TimeBootMS=0 Name=CC_RAM     Value=42.80 SSys=1 SCom=191
NVAL TimeUS=5229574 TimeBootMS=0 Name=CC_PWR_W   Value=2.91 SSys=1 SCom=191
NVAL TimeUS=6234172 TimeBootMS=1000 Name=CC_TEMP    Value=48.50 SSys=1 SCom=191
NVAL TimeUS=6234172 TimeBootMS=1000 Name=CC_GPU_MHZ Value=844.00 SSys=1 SCom=191
NVAL TimeUS=7234605 TimeBootMS=2001 Name=CC_GPU_MHZ Value=537.00 SSys=1 SCom=191
MSG  TimeUS=7234605 SRC=1/191:CC hot 98.0C gpu 537MHz
NVAL TimeUS=9237137 TimeBootMS=4002 Name=CC_GPU_MHZ Value=844.00 SSys=1 SCom=191
NVAL TimeUS=10236737 TimeBootMS=5002 Name=CC_GPU_MHZ Value=537.00 SSys=1 SCom=191
MSG  TimeUS=10236737 SRC=1/191:CC hot 98.0C gpu 537MHz
NVAL rows: 34
```

Що це дає: температура і частота GPU companion лежать в одному лозі з `ATT` і `CTUN` на спільній осі `TimeUS` — після польоту видно, чи збігся зрив стеження з тротлінгом. `TimeBootMS` — час скрипта, а не польотного контролера; для прив'язки бери `TimeUS`. У PX4 те саме повідомлення потрапляє в uORB-топік `debug_key_value`; в ULog він пишеться за ввімкненого біта 5 (Debug) у `SDLOG_PROFILE`, а до наземної станції доходить за `MAV_1_FORWARD = 1` (на PX4 SITL не перевірялося).

### Крок 4. Юніт зі сторожовим таймером
Скрипту потрібні pymavlink і Python 3.8 або новіший, а в Nano свій Python — 3.6. Спершу створи на платі віртуальне оточення. Nano: `sudo apt install python3.8 python3.8-venv`, `python3.8 -m venv ~/uav`. Orin Nano: `sudo apt install python3-venv`, `python3 -m venv ~/uav`. Потім на обох: `~/uav/bin/pip install -U pip`, `~/uav/bin/pip install --only-binary :all: pymavlink`. З `--only-binary :all:` pip бере готові пакети для цього Python, а не збирає найновіші з вихідного коду.

`/etc/systemd/system/cc-health.service` (синтаксис перевірено `systemd-analyze verify`; на платі не запускався):

```ini
[Unit]
Description=Companion health to MAVLink (tegrastats)
After=mavlink-router.service
Wants=mavlink-router.service

[Service]
Type=notify
NotifyAccess=main
ExecStart=/home/pilot/uav/bin/python3 /opt/uav/cc_health.py --link tcp:127.0.0.1:5760
WatchdogSec=10
Restart=always
RestartSec=2
User=pilot

[Install]
WantedBy=multi-user.target
```

**Що це за файл і як ним користуватися.** Юніт systemd, як в агента в `px4-companion-jetson`: він запускає міст під час завантаження і перезапускає його. `Type=notify` з `WatchdogSec=10` означає, що systemd чекає від скрипта `READY=1` і перезапускає його, якщо `WATCHDOG=1` не приходить 10 с. Створи теку і скопіюй туди скрипт (`sudo mkdir -p /opt/uav`, потім `sudo cp cc_health.py /opt/uav/`; це шлях з `ExecStart`), створи юніт командою `sudo nano /etc/systemd/system/cc-health.service`, потім виконай `sudo systemctl daemon-reload` і `sudo systemctl enable --now cc-health`; `journalctl -u cc-health -f` показує його вивід. TCP 5760 в `ExecStart` — порт `mavlink-router`, тож цей сервіс треба налаштувати раніше. `/home/pilot/uav/bin/python3` в `ExecStart` — це Python того оточення, а `User=pilot` запускає міст від цього користувача, а не від root: в обох рядках замість `pilot` підстав своє ім'я користувача. У посібнику NVIDIA не сказано, чи всі поля `tegrastats` друкує без root, і на платі ми цього не перевіряли: порівняй один рядок `tegrastats` з одним рядком `sudo tegrastats`. Поле, якого немає, скрипт просто не надсилає.

`READY=1` іде після першого heartbeat польотного контролера, `WATCHDOG=1` — на кожному рядку `tegrastats`: зависне `tegrastats` або порт — через 10 с systemd перезапустить сервіс. Запиши у свої нотатки таблицю трьох рядків із кроку 2 і кількість `NVAL` зі свого логу.

### Перехід на реальне залізо
Пропелери зняті до останнього пункту; польотний контролер на столі, живлення Jetson — від лабораторного блока або того BEC, що піде на борт.

1. **Прошивка.** Nano: образ JetPack 4.6.x на microSD ≥ 32 ГБ, перше налаштування через micro-USB (`/dev/ttyACM0`), живлення в гніздо з перемичкою J48. Orin Nano: JetPack 6.2 (версія курсу) за посібником devkit, потім `sudo nvpmodel -q`. Одразу — `sudo systemctl set-default multi-user.target`, запиши вільну пам'ять до і після (`free -m`).
2. **Живлення і тепло за режимами.** Для кожного режиму `nvpmodel` (Nano: 0 і 1; Orin: 0, 1, 2): `sudo nvpmodel -m N`, `tegrastats --interval 1000 --logfile mode_N.log`, 20 хвилин детектора (контейнер Ultralytics, `yolo predict` на відеофайлі з engine FP16) у тому корпусі, у якому плата полетить. Мультиметром — напруга на пінах 2/6 гребінки під навантаженням. У таблицю: к/с на першій і на двадцятій хвилині, середня й пікова потужність на вході, максимум температури, мінімум частоти GPU, мінімум напруги.
3. **UART-петля.** Польотний контролер не підключено, перемичка між пінами 8 і 10, `nvgetty` вимкнено: рядок, надісланий на `/dev/ttyTHS1` на 921600 бод, має повернутися (скрипт петлі — у модулі «PX4 + Jetson Orin», крок 2).
4. **MAVLink до польотного контролера.** TX→RX, RX→TX, GND; 5 В з TELEM не підключати. `SERIAL2_PROTOCOL = 2`, `SERIAL2_BAUD = 921`, перезавантаження польотного контролера. `~/uav/bin/python3 cc_health.py --link /dev/ttyTHS1 --baud 921600 --count 60` (оточення з кроку 4) — уже зі справжнім `tegrastats`; потім mavlink-router і юніт із кроку 4.
5. **Відмови.** Заморозь сервіс (`sudo kill -STOP <PID>`) — через 10 с перезапуск. Висмикни живлення Jetson: польотний контролер продовжує працювати, наземна станція бачить зникнення heartbeat компонента 191. Десять холодних стартів поспіль — сервіс піднімається сам.
6. **З пропелерами** — лише зависання на прив'язі або в сітці на 1–2 м, 5 хвилин, із детектором під навантаженням, нікого ближче 15 м (для 7″ і більших та для X8 — 30 м) або всі поза сіткою. Переривання: посадка, якщо апарат розгойдується або його зносить, з'явився STATUSTEXT `CC hot` або батарея дійшла до резерву на посадку. Після — `NVAL` у лозі.

Критерії заліза:
- напруга на платі ≥ 4.75 В у піку (Nano)
- максимум температури за 20 хвилин щонайменше на 10 °C нижчий за програмний тротлінг (≤ 87 °C Nano, ≤ 89 °C Orin Nano)
- к/с на двадцятій хвилині не нижче 90 % від першої
- частота GPU за навантаження ≥ 90 % на двадцятій хвилині не нижча, ніж на першій
- UART-петля 100 зі 100 рядків
- `NVAL` з `SCom = 191` у лозі польотного контролера йдуть із частотою 1 Гц без пропусків довших за 3 с

Самоперевірка: лабораторну виконано, коли: (SITL) парсер дає на трьох рядках зразка ті самі значення, що вище, і ти можеш перерахувати `ram_pct` і `cpu_pct` вручну; міст у SITL дає `NVAL` з `SCom = 191` у DataFlash, `HEARTBEAT` компонента 191 і `STATUSTEXT` на боці наземної станції, кількість `NVAL` пояснено; пораховано бюджет живлення своєї збірки і напругу на платі за формулою для свого дроту; (залізо, якщо плата є) заповнено таблицю режимів `nvpmodel` і виконано критерії заліза вище.

## diagnostics
- **Симптом:** Nano вимикається або перезавантажується під час старту інференсу, у простої працює
  - Можлива причина: живлення через micro-USB або довгий тонкий дріт; на вході менше 4.75 В під струмом 1.5–3 А.
  - Що зробити: гніздо або піни 2/4 з перемичкою J48 за призначенням, пара 20 AWG до 30 см, BEC 5.0–5.25 В на 5 А; виміряти напругу на гребінці під навантаженням.
  - Що видно в лозі: `NVAL CC_PWR_W` обривається на піку, heartbeat компонента 191 зникає.
- **Симптом:** гніздо живлення підключено, плата не стартує
  - Можлива причина: немає перемички J48 — вхід перемкнено на micro-USB.
  - Що зробити: поставити перемичку; перевірити полярність штекера (плюс у центрі).
- **Симптом:** к/с детектора падає через 5–10 хвилин, помилок немає
  - Можлива причина: програмний тротлінг близько 97 °C (Nano) або 99 °C (Orin Nano), закритий корпус, вентилятор не ввімкнено.
  - Що зробити: радіатор з обдувом, `jetson_clocks --fan` на стенді, нижчий режим `nvpmodel`, менша модель або роздільна здатність.
  - Що видно в лозі: `CC_GPU_MHZ` падає за `CC_GPU` близько 99 %, `CC_TEMP` біля порога.
- **Симптом:** `Killed` під час збирання engine або під час запуску другого процесу з моделлю
  - Можлива причина: закінчилися 4 ГБ спільної пам'яті, робочий стіл займає сотні мегабайт.
  - Що зробити: headless-режим, swap на час збирання engine, одна модель, розмір n/s.
- **Симптом:** на `/dev/ttyTHS1` сміття або «Permission denied»
  - Можлива причина: консоль `nvgetty` тримає порт; користувач не в `dialout`; швидкість не збігається з `SERIAL2_BAUD`.
  - Що зробити: вимкнути `nvgetty`, додати групу, звірити швидкість; перевірити петлею 8–10.
- **Симптом:** heartbeat польотного контролера є, а `NVAL` у лозі немає
  - Можлива причина: лог не пишеться без армінгу (`LOG_DISARMED = 0`); міст надсилає з чужим sysid; на порту не MAVLink 2.
  - Що зробити: `LOG_DISARMED = 1` на час стенда, `source_system` дорівнює sysid апарата, `SERIAL2_PROTOCOL = 2`.
- **Симптом:** `nvv4l2h264enc` не знаходиться або не відкриває пристрій на Orin Nano
  - Можлива причина: в Orin Nano немає NVENC.
  - Що зробити: `x264enc tune=zerolatency speed-preset=ultrafast` і врахувати близько двох ядер CPU в бюджеті.
- **Симптом:** `pip install ultralytics` на Nano не встановлюється або тягне несумісний PyTorch
  - Можлива причина: Ubuntu 18.04 з Python 3.6 і CUDA 10.2 — коліс під них немає.
  - Що зробити: контейнер `ultralytics/ultralytics:latest-jetson-jetpack4`; engine збирати на самій платі.
- **Симптом:** engine, зібраний на іншому Jetson або ПК, не завантажується
  - Можлива причина: engine прив'язаний до GPU і версії TensorRT.
  - Що зробити: переносити ONNX, збирати engine на цільовій платі.
- **Симптом:** сервіс перезапускається кожні 10 с
  - Можлива причина: `tegrastats` не запущено або не знайдено — немає рядків, немає `WATCHDOG=1`.
  - Що зробити: `journalctl -u cc-health`, запустити скрипт вручну, перевірити шлях до `tegrastats`.
  - Наслідки: діри в `NVAL` кожні 10 с — за ними це видно і після польоту.
- **Симптом:** після жорсткого вимкнення плата не завантажується
  - Можлива причина: пошкоджено файлову систему microSD.
  - Що зробити: вимикати командою до зняття батареї, логи — на окремий розділ або накопичувач, журнал systemd у RAM (модуль «Raspberry Pi + ArduPilot»).

## checklist
- Зрозуміло, яка плата в руках: Nano (JetPack 4.6.x, EOL) чи Orin Nano (JetPack 6.x у курсі; з 2026 р. і 7.2.x)
- Живлення: окремий BEC, 4.75–5.25 В на вході Nano під піковим струмом, перемичка J48 за призначенням
- Режим `nvpmodel` вибрано і записано; headless-завантаження ввімкнено
- 20 хвилин під детектором у польотному корпусі: без тротлінгу, запас ≥ 10 °C
- Камеру й відеоконвеєр перевірено; на Orin Nano враховано програмний кодер
- Engine зібрано на цільовій платі, FP16; INT8 — лише після перевірки mAP на своїх даних
- UART: `nvgetty` вимкнено, 3.3 В, петля проходить, `SERIAL2_PROTOCOL = 2`, швидкості збігаються
- Міст здоров'я працює як сервіс зі сторожовим таймером, `NVAL` є в лозі польотного контролера
- Відмова і вимкнення Jetson на стенді не впливають на польотний контролер

## references
- Jetson Nano Developer Kit User Guide (живлення J25/J28/J48/J41, 4.75 В, IMX219) | https://developer.download.nvidia.com/embedded/L4T/r32-3-1_Release_v1.0/Jetson_Nano_Developer_Kit_User_Guide.pdf | primary | A
- Jetson Nano Data Sheet DS-09366-001 v1.1 (копія в дистриб'ютора) | https://openzeka.com/en/wp-content/uploads/2022/08/JetsonNano_DataSheet_DS09366001v1.1-1.pdf | primary | A
- Jetson Linux 32.7.6 Developer Guide — Power Management for Jetson Nano (nvpmodel, jetson_clocks, теплові пороги) | https://docs.nvidia.com/jetson/archives/l4t-archived/l4t-3276/Tegra%20Linux%20Driver%20Package%20Development%20Guide/power_management_nano.html | primary | A
- Jetson Linux 32.7.6 Developer Guide — tegrastats Utility | https://docs.nvidia.com/jetson/archives/l4t-archived/l4t-3276/Tegra%20Linux%20Driver%20Package%20Development%20Guide/AppendixTegraStats.html | primary | A
- Jetson Linux 36.4.3 Developer Guide — Orin Nano: режими nvpmodel, теплові пороги | https://docs.nvidia.com/jetson/archives/r36.4.3/DeveloperGuide/SD/PlatformPowerAndPerformance/JetsonOrinNanoSeriesJetsonOrinNxSeriesAndJetsonAgxOrinSeries.html | primary | A
- Jetson Linux Developer Guide — Software Encode in Orin Nano | https://docs.nvidia.com/jetson/archives/r36.5.2/DeveloperGuide/SD/Multimedia/SoftwareEncodeInOrinNano.html | primary | A
- Jetson Linux Developer Guide — Accelerated GStreamer | https://docs.nvidia.com/jetson/l4t/Tegra%20Linux%20Driver%20Package%20Development%20Guide/accelerated_gstreamer.html | primary | A
- Jetson Product Lifecycle | https://www.developer.nvidia.com/embedded/lifecycle | primary | A
- Announcing End of Life for NVIDIA JetPack 4 with the release of JetPack 4.6.6 | https://forums.developer.nvidia.com/t/announcing-end-of-life-for-nvidia-jetpack-4-with-the-release-of-jetpack-4-6-6/314409 | primary | A
- JetPack 4.6.6 (версії компонентів) | https://developer.nvidia.com/jetpack-sdk-466 | primary | A
- JetPack 4.6 Release Notes (IMX477 через Jetson-IO) | https://docs.nvidia.com/jetson/archives/jetpack-archived/jetpack-46/release-notes/index.html | primary | A
- JetPack 6.2 Release Notes (Super mode) | https://docs.nvidia.com/jetson/jetpack/6.2/release-notes/index.html | primary | A
- NVIDIA Jetson Orin — технічні характеристики | https://www.nvidia.com/en-us/autonomous-machines/embedded-systems/jetson-orin/ | primary | A
- Jetson Orin Nano Developer Kit Carrier Board Specification (копія) | https://uelectronics.com/wp-content/uploads/2023/05/Jetson-Orin-Nano-DevKit-Carrier-Board-Specification.pdf | primary | B
- Jetson Orin Nano Developer Kit User Guide — Hardware Layout | https://docs.nvidia.com/jetson/orin-nano-devkit/user-guide/latest/hardware_layout.html | primary | A
- Getting Started with Jetson Nano Developer Kit (microSD, headless) | https://developer.nvidia.com/embedded/learn/get-started-jetson-nano-devkit | primary | A
- Jetson Nano Brings AI Computing to Everyone (бенчмарки NVIDIA, кодер) | https://developer.nvidia.com/blog/jetson-nano-ai-computing/ | primary | B
- ArduPilot 4.7.3 — GCS_Common.cpp, handle_named_value → NVAL | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.3/libraries/GCS_MAVLink/GCS_Common.cpp | primary | A
- PX4 1.18 — mavlink_receiver.cpp, NAMED_VALUE_FLOAT → debug_key_value | https://github.com/PX4/PX4-Autopilot/blob/v1.18.0/src/modules/mavlink/mavlink_receiver.cpp | primary | A
- MAVLink common.xml (NAMED_VALUE_FLOAT, MAV_COMP_ID_ONBOARD_COMPUTER, MAV_CMD_PREFLIGHT_REBOOT_SHUTDOWN) | https://github.com/mavlink/mavlink/blob/master/message_definitions/v1.0/common.xml | primary | A
- ArduPilot Dev — Companion Computers | https://ardupilot.org/dev/docs/companion-computers.html | primary | A
- mavlink-router — вихідний код і README | https://github.com/mavlink-router/mavlink-router | primary | A
- Raspberry Pi — H.264 encoding performance on Raspberry Pi 5 | https://pip-assets.raspberrypi.com/categories/685-app-notes-guides-whitepapers/documents/RP-010033-WP-1-H.264%20encoding%20performance%20on%20Raspberry%20Pi%205_series%20computers.pdf | primary | A
- Power supply considerations for Jetson Nano Developer Kit (форум NVIDIA) | https://forums.developer.nvidia.com/t/power-supply-considerations-for-jetson-nano-developer-kit/71637 | primary | B
- Ultralytics — NVIDIA Jetson guide (бенчмарки YOLO26, контейнери, пам'ять) | https://docs.ultralytics.com/guides/nvidia-jetson/ | secondary | B
- Ultralytics — Raspberry Pi guide (бенчмарки YOLO26 на Pi 5) | https://docs.ultralytics.com/guides/raspberry-pi/ | secondary | B
- Ultralytics — TensorRT export (quantize, калібрування INT8) | https://github.com/ultralytics/ultralytics/blob/main/docs/en/integrations/tensorrt.md | secondary | B
- Q-engineering — YoloV8 TensorRT Jetson (Orin) Nano, таблиця FPS | https://github.com/Qengineering/YoloV8-TensorRT-Jetson_Nano | secondary | B
- jetson-containers — образи ROS 2 для L4T r32.7.1 | https://github.com/dusty-nv/jetson-containers/blob/master/packages/physicalAI/ros/README.md | secondary | B
- JetsonHacks — Jetson Nano UART (ttyTHS1, nvgetty) | https://jetsonhacks.com/2019/10/10/jetson-nano-uart/ | secondary | B
- NVIDIA forum — Power consumption monitoring (рядки tegrastats зразка) | https://forums.developer.nvidia.com/t/power-consumption-monitoring/73608 | secondary | B
- JetPack 4.5 Release Notes (завантаження з USB/NVMe для Nano, пріоритет microSD) | https://docs.nvidia.com/jetson/archives/jetpack-archived/jetpack-45/release-notes/index.html | primary | A
- JetsonHacks — CSI-Camera (nvarguscamerasrc sensor-id) | https://github.com/JetsonHacksNano/CSI-Camera | secondary | B
- NVIDIA forum — Weight of boards (маса модуля і devkit) | https://forums.developer.nvidia.com/t/weight-of-boards/175292 | secondary | C
- NVIDIA forum — Jetson Orin Nano 8GB: lowest operating power consumption (простій близько 4 Вт) | https://forums.developer.nvidia.com/t/jetson-orin-nano-8gb-lowest-theoretical-operating-power-consumption/348662 | secondary | C

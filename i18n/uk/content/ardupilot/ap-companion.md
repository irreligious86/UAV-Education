---
id: ap-companion
title: "Companion + ArduPilot: керування з коду"
level: L3
readingTime: 50 хв
firmware: ArduPilot 4.7 (звірено з 4.7.3; лабораторна — Copter SITL 4.7.2 + MAVProxy 1.8.75 + pymavlink 2.4.50)
status: published
added: 2026-11-07
tags:
  - GUIDED
  - offboard
  - pymavlink
  - SERIAL
  - маршрутизація
related:
  - comp-raspberry
  - ap-missions
  - mav-routing
  - mav-sdk
next:
  - bf-custom
source: i18n/en/content/ardupilot/ap-companion.md
source_hash: ba9ca3eba24c
---

## summary
Режим GUIDED — двері, через які бортовий комп'ютер керує апаратом: «лети в точку», «тримай швидкість», «дивися туди». Модуль показує, як із Python на companion задавати цілі за позицією і швидкістю, як ArduPilot захищає себе від companion, що мовчить або збожеволів, і як побудувати цикл керування так, щоб його можна було безпечно налагоджувати в SITL. Перед цим — провід: який порт FC віддати companion, які `SERIALn_*` поставити, які параметри 4.7.2 перейменовано (`SRn_*` → `MAVn_*`, `SYSID_THISMAV` → `MAV_SYSID`), чому ArduCopter 4.7 типово не шле companion жодної телеметрії і хто з учасників мережі вважається наземною станцією для failsafe. Лабораторну прогнано на ArduCopter 4.7.2 SITL через MAVProxy-роутер: аудит параметрів, GUIDED-арм і зліт із перевіркою COMMAND_ACK, потік цілей за швидкістю, замір зупинки після мовчання companion (спад через 3.2–3.3 с, стоп < 0.2 м/с через 4.3 с) і перехоплення керування пілотом. Підсумок — каркас для capstone треку: своя логіка на борту.

## theory
### Канал companion ↔ FC: порт, протокол, швидкість
Companion підключають до вільного телеметрійного UART польотного контролера (зазвичай TELEM2 = `SERIAL2`; USB FC лишають для налаштування). На боці FC три налаштування порту: протокол `SERIALn_PROTOCOL = 2` (MAVLink2; значення 1 — MAVLink1, 45 — DDS XRCE для ROS 2), швидкість `SERIALn_BAUD` і апаратне керування потоком `BRD_SERn_RTSCTS`. Швидкість задається кодом, а не числом бод: 57 = 57600, 115 = 115200, 460 = 460800, 921 = 921600, 1500 = 1.5 Мбод (`AP_SerialManager.cpp`, `@Values` у `SERIAL1_BAUD`). Типові значення 4.7.2 для `SERIAL1` і `SERIAL2` — MAVLink2 на 57 (`AP_SerialManager.cpp:47–64`, підтверджено аудитом параметрів у SITL). Для companion 57600 мало, і це видно з арифметики.

UART 8N1 передає 10 біт на байт, отже 921600 бод — це 92 160 байт/с, а 57600 бод — 5 760 байт/с. Кадр MAVLink2 додає до корисного навантаження 12 байт (10 байт заголовка і 2 байти CRC; підпис — іще 13). LOCAL_POSITION_NED і ATTITUDE несуть по 28 байт навантаження, на проводі — до 40 байт кожне. Companion, якому для контуру стеження потрібні поза й орієнтація по 50 Гц, забирає 2 × 50 × 40 = 4000 байт/с: це 69 % каналу 57600 і 4.3 % каналу 921600. На 57600 до цього додадуться потік GCS через роутер, параметри й місії — канал переповниться, повідомлення почнуть губитися, і відмова виглядатиме як «випадкові таймаути» в коді. Орієнтир курсу: 921 для companion на короткому проводі (до ~30 см), навантаження каналу не вище 50 %, при 1500 — лише з `BRD_SERn_RTSCTS = 1` і перевіркою втрат.

Керування потоком:
- `BRD_SER1_RTSCTS` — 0 вимкнено, 1 увімкнено, 2 автовизначення, 3 — вивід RTS як дозвіл драйвера RS-485
- у `BRD_SER1_RTSCTS`…`BRD_SER3_RTSCTS` типове значення 2, автовизначення (`AP_BoardConfig.cpp`)
- параметра немає, якщо в порту на цій платі немає ліній RTS/CTS (`HAL_HAVE_RTSCTS_SERIALn`)
Якщо лінії RTS/CTS не розведено до companion, став 0 явно, щоб не залежати від автовизначення. Рівні UART — 3.3 В у FC і в Raspberry Pi; земля спільна, провід TX FC → RX companion і навпаки.

У 4.7 два біти `SERIALn_OPTIONS` переїхали в `MAVn_OPTIONS`: «не пересилати MAVLink у цей порт і з нього» (був біт 10, став біт 1) та «ігнорувати запити частот потоків» (був біт 12, став біт 2); біт 0 `MAVn_OPTIONS` — приймати непідписані MAVLink2 (`GCS_MAVLink_Parameters.cpp`, `@Bitmask` у `_OPTIONS`). Конвертація при оновленні робиться один раз (прихований `MAVn_OPTIONSCNV`).

{{lesson:comp-raspberry|UART Raspberry Pi, конфігурація mavlink-router, бюджет живлення і systemd-сторож — бік companion того самого проводу.}}

### Канали MAVn і потоки телеметрії в 4.7
Параметри каналу MAVLink у 4.7 зібрано в групу `MAV`: `MAV1_*`, `MAV2_*` … по одному блоку на канал. Номер каналу — це не номер `SERIALn`: канал 1 — консоль (`SERIAL0`, USB), а далі канали роздаються портам із протоколом MAVLink за порядком їхніх номерів (висновок із коду: консоль — `GCS::setup_console`, `GCS_Common.cpp:2808–2819`; решта — `GCS::setup_uarts`, `GCS_Common.cpp:2844–2853`). Якщо MAVLink стоїть на `SERIAL0`, `SERIAL1` і `SERIAL2`, то companion на `SERIAL2` — це `MAV3_*`; якщо `SERIAL1` перемкнути на GPS, той самий провід стане `MAV2_*`.

У кожному блоці — частоти груп потоків `_RAW_SENS`, `_EXT_STAT`, `_RC_CHAN`, `_RAW_CTRL`, `_POSITION`, `_EXTRA1`, `_EXTRA2`, `_EXTRA3`, `_PARAMS`, `_ADSB` (до 4.7 — `SR0_*` … `SR6_*`, нумерація з нуля). Для Copter усі типові значення — 0 (блок `APM_BUILD_COPTER_OR_HELI` у `GCS_MAVLink_Parameters.cpp`), у Plane — здебільшого 1 Гц (PARAMS 10, ADSB 5), у Sub — 2…10 Гц для основних груп (RAW_CTRL, PARAMS, ADSB — 0). Аудит SITL 4.7.2 це підтверджує: `MAV1_EXT_STAT = 0`, `MAV2_POSITION = 0`, а `SR0_EXT_STAT` і `SYSID_THISMAV` відповідають «немає такого параметра». Практичний висновок: companion, який мовчки слухає порт ArduCopter 4.7, не отримає ні позиції, ні режиму понад HEARTBEAT. Варіанти:
- (а) запитати потрібні повідомлення `MAV_CMD_SET_MESSAGE_INTERVAL` (511) після підключення — запит діє на канал, яким прийшов, і до перезавантаження
- (б) прописати `MAVn_*` для свого каналу (потребують перезавантаження)
- (в) отримувати потік через роутер, якому його вже запитала наземна станція — але тоді частоти визначає GCS, а не твій контур.

### Хто є хто: sysid, compid і GCS failsafe
Companion — частина апарата: той самий sysid, що в автопілота (`MAV_SYSID`, до 4.7 — `SYSID_THISMAV`, типове значення 1), і свій compid — за угодою 191 (`MAV_COMP_ID_ONBOARD_COMPUTER`). ArduPilot приймає пакети від своїх компонентів завжди (`GCS_Common.cpp:7181`, «accept packets from our own components (e.g. mavlink-connected companion computers)»); від решти sysid — теж, поки не ввімкнено біт 0 `MAV_OPTIONS` (приймати лише від `MAV_GCS_SYSID…_HI`); з ним companion на sysid апарата лишається допущеним. Наземна станція для ArduPilot — той, чий sysid потрапляє в діапазон `MAV_GCS_SYSID`…`MAV_GCS_SYSID_HI` (до 4.7 — `SYSID_MYGCS`, типове значення 255). Від цього залежать три речі:

- HEARTBEAT companion **не** оновлює таймер GCS failsafe: його скидають лише пакети від sysid наземної станції — HEARTBEAT, а також RC_CHANNELS_OVERRIDE і MANUAL_CONTROL (`GCS_Common.cpp:4342, 4224, 7456`). Companion не може «тримати живим» GCS failsafe і не повинен — інакше відмова радіоканалу станції лишиться непоміченою.
- `MANUAL_CONTROL` і `RC_CHANNELS_OVERRIDE` приймаються лише від sysid станції (`GCS_Common.cpp:4179, 7439`). Companion, який хоче «кермувати стіками», видає себе за станцію — погана ідея; для керування є GUIDED.
- `FS_GCS_ENABLE` (типове значення 0 — вимкнено; 1 — RTL, 5 — LAND тощо) з таймаутом `FS_GCS_TIMEOUT` (типове значення 5 с, діапазон 2–120 с) стежить за станцією, а не за companion. Окремого «companion failsafe» в ArduCopter немає: від companion, що мовчить, захищають `GUID_TIMEOUT` (лише для цілей швидкості, прискорення й кутів) і пілот.

### Маршрутизатор на companion
Один UART FC, а споживачів кілька: твій сервіс, наземна станція через Wi-Fi або 4G, запис tlog. Порт `/dev/serial0` відкриває лише маршрутизатор (mavlink-router, MAVProxy, mavp2p), решта підключаються до нього через UDP. У лабораторній роль маршрутизатора грає MAVProxy 1.8.75: `mavproxy.py --master=tcp:127.0.0.1:5840 --out=udp:127.0.0.1:14650 --out=udp:127.0.0.1:14651 --streamrate=-1 --daemon` — один вхід від SITL, два UDP-виходи (companion і «станція»). Без `--streamrate=-1` MAVProxy запитує свої потоки 4 Гц і цим скидає частоти, які companion задав `SET_MESSAGE_INTERVAL` (перевірено: 4.0–4.2 Гц замість 10 Гц; з ключем — 10.0–10.2 Гц). На борту стандарт — mavlink-router як systemd-сервіс (конфігурація в модулі comp-raspberry; у цій лабораторній не запускався — в оточенні не встановлений). Маршрутизатор пересилає пакети за тими самими правилами sysid/compid, що й ArduPilot, тому скрипт без власного HEARTBEAT може не отримати адресовані йому відповіді. І ще одна причина тримати роутер: TCP-порт SITL (і один `/dev/serial0`) приймає одного клієнта, другий скрипт отримає тишу.

{{lesson:mav-routing|Правила пересилання за sysid/compid, mavlink-router проти MAVProxy, UDP проти TCP і замір втрат під netem.}}

### GUIDED і його таймаути
У GUIDED апарат чекає цілей від зовнішнього джерела. Цілі бувають:

- **позиція** — `SET_POSITION_TARGET_GLOBAL_INT` (86) з координатами або `SET_POSITION_TARGET_LOCAL_NED` (84) у метрах відносно дому/апарата;
- **швидкість** — ті самі повідомлення з бітовою маскою `type_mask`, яка каже «ігноруй позицію, використовуй швидкість»;
- **орієнтація/тяга** — `SET_ATTITUDE_TARGET` для просунутих випадків.

Що буде, якщо companion замовкне, залежить від типу останньої цілі (`ArduCopter/mode_guided.cpp`, 4.7.2; `get_timeout_ms()` = `GUID_TIMEOUT` × 1000, не менше ніж 100 мс, і використовується «лише для швидкості, прискорення, кутів і кутових швидкостей» — коментар у коді):

- **позиція** (`pos_control_run`) — таймауту немає: апарат долітає до останньої точки й зависає там скільки завгодно; за таймаутом лише припиняється обертання за yaw rate;
- **швидкість, прискорення, швидкість + прискорення** (`velaccel_control_run`, `accel_control_run`) — через `GUID_TIMEOUT` уставки обнуляються: апарат гальмує й зависає;
- **позиція + швидкість + прискорення** (`posvelaccel_control_run`) — швидкість і прискорення обнуляються, позиція тримається;
- **кути й тяга** (`SET_ATTITUDE_TARGET`, `angle_control_run`) — через `GUID_TIMEOUT` кути нахилу → горизонт із попереднім курсом, вертикальна швидкість → 0.

`GUID_TIMEOUT` = 3.0 с типово, діапазон 0.1–5 с (`ArduCopter/Parameters.cpp`, `guided_timeout`). Замір у SITL (практика, крок 3, телеметрія 10 Гц): при цілі 2 м/с, що йшла 5 Гц, швидкість тримається 1.98–1.99 м/с до 3.21 с після останньої цілі, перший спад видно на 3.31 с, нижче 0.2 м/с — на 4.32 с. Це захист, на який треба спиратися, а не обходити; і це аргумент давати з companion цілі швидкості, а не позиції, там, де відмова companion має зупиняти апарат.

{{diagram:guided-silence-tree|Таймаут є лише в цілей швидкості, прискорення й кутів: після цілі за позицією companion, що замовк, лишає апарат летіти в точку й зависати там.}}

### Система координат
`LOCAL_NED`: X — північ, Y — схід, Z — **вниз**. Підйом на 10 м — це Z = −10. Половина помилок offboard-коду — знак осі Z. Для цілей відносно носа апарата є `MAV_FRAME_BODY_OFFSET_NED`.

### Що перевіряє FC
Геозона (`FENCE_*`), обмеження швидкості й прискорення (`WP_*`, до 4.7 — `WPNAV_*`), батарейний failsafe, здоров'я EKF. Companion може просити що завгодно — виконання все одно в рамках параметрів FC. Звідси правило налагодження: якщо апарат «не слухається», спочатку `STATUSTEXT`, потім параметри обмежень, і лише потім свій код.

### Цикл керування
Добрий цикл companion:

1. Читати стан (позиція, швидкість, режим, арм) із телеметрії із заданою частотою.
2. Обчислювати рішення.
3. Відправляти ціль **регулярно** (наприклад, 5–10 Гц для швидкості), навіть якщо вона не змінилася.
4. Перевіряти, що режим досі GUIDED: пілот тумблером може забрати керування будь-якої миті, і код зобов'язаний це поважати.

### Код companion як скінченний автомат
Скрипт «відправив команду, поспав 10 секунд, відправив наступну» працює в SITL і ламається в полі: команду не прийнято, пілот перемкнув режим, GPS зник. Надійна форма — автомат станів, де кожен перехід перевіряє умову й має таймаут:

| Стан | Що робить | Перехід далі | Якщо не вийшло |
|---|---|---|---|
| WAIT_READY | чекає GPS fix і EKF OK за телеметрією | готовність | чекати, нічого не слати |
| ARM_TAKEOFF | GUIDED, арм, `MAV_CMD_NAV_TAKEOFF`, чекає ACK і висоту ≥ 90 % цілі | висоту досягнуто | за 20 с немає висоти → LAND |
| TASK | шле цілі з частотою 5–10 Гц, перевіряє режим кожну ітерацію | завдання виконано | режим не GUIDED → PILOT |
| RETURN | `RTL` за командою зміни режиму | дизарм | — |
| PILOT | **мовчить**, лише читає телеметрію | пілот повернув GUIDED і підтвердив | — |

Каркас:
```python
import time
from pymavlink import mavutil

class Mission:
    def __init__(self, m):
        self.m, self.state, self.t0 = m, "WAIT_READY", time.time()
        self.alt, self.mode, self.armed = 0.0, "", False

    def go(self, state):
        print(f"{self.state} -> {state}"); self.state, self.t0 = state, time.time()

    def read(self):
        while (msg := self.m.recv_match(blocking=False)) is not None:
            t = msg.get_type()
            if t == "GLOBAL_POSITION_INT": self.alt = msg.relative_alt / 1000
            elif t == "HEARTBEAT" and msg.type != mavutil.mavlink.MAV_TYPE_GCS:
                self.mode = mavutil.mode_string_v10(msg)
                self.armed = bool(msg.base_mode & mavutil.mavlink.MAV_MODE_FLAG_SAFETY_ARMED)

    def step(self):
        self.read()
        if self.state in ("TASK", "ARM_TAKEOFF") and self.mode not in ("GUIDED", ""):
            return self.go("PILOT")                       # the pilot always wins
        if self.state == "ARM_TAKEOFF" and time.time() - self.t0 > 20 and self.alt < 9:
            self.m.set_mode(self.m.mode_mapping()["LAND"]); return self.go("PILOT")
        # ... the remaining transitions follow the table
```
Такий код легко тестувати: підміни `m` фейковим з'єднанням (як у `examples/mavlink/tests`) і перевір кожен рядок таблиці, включно з «пілот забрав керування посеред TASK».

### Безпека під час розробки
- Усе спочатку в SITL. Той самий код, той самий порт, лише адреса інша.
- Пілот із пультом і тумблером на LOITER/RTL — завжди, навіть коли «точно працює».
- Геозону ввімкнено й перевірено.
- Перші реальні тести — лише цілі за позицією на малій висоті; швидкість — потім.

### Живлення, завантаження і сторож companion
Companion живлять від окремого BEC 5 В із запасом за струмом (Raspberry Pi 4/5 під навантаженням — більше ампера, Jetson — кілька ампер), а не від телеметрійного порту FC: просідання при старті камери або модема перезавантажить комп'ютер посеред польоту, і для автопілота це буде просто тиша на каналі. Земля у FC і companion спільна (через сигнальний провід UART і силову шину), інакше UART ловить завади.

Друга гонка — час завантаження. FC готовий за секунди, Linux-комп'ютер — за десятки секунд, а сервіс із маршрутизатором іще пізніше. Звідси правила коду:
- чекати HEARTBEAT автопілота з таймаутом і повторювати, а не падати
- запитувати потоки (`SET_MESSAGE_INTERVAL`) після кожного перепідключення, бо вони живуть до перезавантаження FC
- ніколи не армити «за стартом сервісу» — лише за явною командою і перевіреним станом (автомат `WAIT_READY`)

Третє — зависання процесу. Процес живий, але не шле цілей (deadlock, вичерпано пам'ять, тротлінг за температурою). Ззовні це виглядає так само, як смерть, і ловиться двома шарами: на companion — systemd `WatchdogSec` із перезапуском сервісу і, за бажання, апаратний сторож SoC; на FC — те, що вже є: `GUID_TIMEOUT` для цілей швидкості й пілот. Якщо потрібна реакція FC саме на зникнення companion (наприклад, LAND після 5 с без його HEARTBEAT), це пишеться Lua-скриптом: у 4.7.2 у скриптів є приймання MAVLink (`mavlink:init`, `mavlink:register_rx_msgid`, `mavlink:receive_chan` — `libraries/AP_Scripting/docs/docs.lua:4006–4017`). Це висновок із документації API, готового скрипта-сторожа у складі 4.7.2 немає — перевіряй свій у SITL так само, як тест таймауту нижче.

### Приклад: швидкість у GUIDED (pymavlink)
```python
from pymavlink import mavutil
m = mavutil.mavlink_connection("tcp:127.0.0.1:5762"); m.wait_heartbeat()
m.set_mode(m.mode_mapping()["GUIDED"]); m.arducopter_arm(); m.motors_armed_wait()
m.mav.command_long_send(m.target_system, m.target_component, mavutil.mavlink.MAV_CMD_NAV_TAKEOFF, 0, 0,0,0,0,0,0, 10)
import time; time.sleep(10)
for _ in range(50):                          # 10 s at 5 Hz: forward 1 m/s in body frame
    m.mav.set_position_target_local_ned_send(
        0, m.target_system, m.target_component, mavutil.mavlink.MAV_FRAME_BODY_OFFSET_NED,
        0b0000111111000111,                    # use velocity only (bits: ignore pos x/y/z, acc, yaw, yaw_rate)
        0,0,0,  1.0,0.0,0.0,  0,0,0,  0,0)
    time.sleep(0.2)
# stop sending -> after GUID_TIMEOUT (3 s default) the copter stops and hovers
```

Запускай цей приклад лише із SITL: ніколи не давай йому адресу реального польотного контролера, бо він армить і злітає.
Повний стартовий проєкт (квадрат, тест failsafe, CI) — `examples/sitl-pymavlink` у репозиторії курсу. `GUID_TIMEOUT` = 3.0 с типово (діапазон 0.1–5); `GUID_OPTIONS` біти: 0 — дозволити арм із пульта в GUIDED, 2 — ігнорувати yaw пілота, 6 — навігація по точках для позиційних цілей, 7 — флюгерування.

### Розібраний приклад: «апарат не рухається за командою швидкості»
Перевірки по порядку:
1. режим GUIDED (`HEARTBEAT.custom_mode`)
2. `type_mask` — чи не замасковано швидкість
3. частота відправлення ≥ 2 Гц (таймаут 3 с)
4. `WP_SPD` (до 4.7 — `WPNAV_SPEED`)/`PSC_*` не обмежують до нуля
5. геозона не тримає біля межі
6. `STATUSTEXT` — «Mode change to Guided failed: requires position», «PreArm: Need Position Estimate» тощо.
Орієнтир курсу: найчастіше винні (1) або (2).

{{diagram:guided-timeout|Ціль за швидкістю в GUIDED діє GUID_TIMEOUT (3 с типово): companion зобов'язаний повторювати її частіше, інакше апарат зупиниться й зависне.}}

### Довідник параметрів (ArduCopter 4.7.2)
| Параметр | Типове значення | Діапазон / значення | Старе ім'я (до 4.7) | Навіщо companion |
|---|---|---|---|---|
| `SERIALn_PROTOCOL` | 2 (MAVLink2) на SERIAL1/2 | 1 MAVLink1, 2 MAVLink2, 45 DDS XRCE, −1 немає | — | протокол порту companion |
| `SERIALn_BAUD` | 57 (57600) на SERIAL1/2 | 57, 115, 230, 460, 921, 1500, 2000 | — | 921 для companion |
| `BRD_SERn_RTSCTS` | SER2: 2 (авто) | 0 вимк, 1 увімк, 2 авто, 3 RS-485 | — | 1, якщо RTS/CTS розведено, інакше 0 |
| `MAVn_EXT_STAT`, `MAVn_POSITION`, `MAVn_EXTRA1…3` | Copter: 0 Гц | 0–50 Гц, перезавантаження | `SRn_*` (n з нуля) | статичні потоки каналу |
| `MAVn_OPTIONS` | 0 | біт 0 непідписані, 1 не пересилати, 2 ігнорувати частоти | біти 10, 12 у `SERIALn_OPTIONS` | ізоляція каналу |
| `MAV_SYSID` | 1 | 1–255 | `SYSID_THISMAV` | sysid companion = цьому |
| `MAV_GCS_SYSID`, `MAV_GCS_SYSID_HI` | 255, 0 | 1–255, 0–255 | `SYSID_MYGCS` | хто вважається станцією |
| `GUID_TIMEOUT` | 3.0 с | 0.1–5 с | — | таймаут цілей швидкості, прискорення, кутів |
| `GUID_OPTIONS` | 0 | біти 0, 2–7 | — | арм із пульта, yaw, навігація по точках |
| `FS_GCS_ENABLE` | 0 | 0 вимк, 1 RTL, 3 SmartRTL/RTL, 4 SmartRTL/LAND, 5 LAND, 6 DO_LAND_START/RTL, 7 BRAKE/LAND | — | failsafe станції, не companion |
| `FS_GCS_TIMEOUT` | 5 с | 2–120 с | — | поріг failsafe станції |

### Місце в системі

- **Отримує:** провід і живлення companion (`comp-raspberry`), потік через маршрутизатор (`mav-routing`); стан апарата (позиція, режим, арм) із телеметрії MAVLink, яку на ArduCopter 4.7 треба запитати самому (`comp-mavlink`); здорову оцінку позиції, без якої GUIDED не працює (`ap-ekf`); рамки, у яких FC виконує будь-яке прохання, — геозону і failsafe (`ap-safety-fs`).
- **Віддає:** цілі за позицією і швидкістю — регулятору позиції автопілота; той самий GUIDED з `GUID_TIMEOUT` — основа контуру стеження (`per-tracking`) і вузла ROS 2 (`ros2-ardupilot`); код для прогону в `ap-sitl`.
- **Якщо помилитися тут:** переплутав знак Z у `LOCAL_NED` → замість набору висоти ціль іде вниз; розбір осей — у `math-linalg-rot`. Цілі за швидкістю приходять рідше за `GUID_TIMEOUT` → апарат зупиняється й зависає посеред завдання, що виглядає як відмова автопілота; ловиться прогоном в `ap-sitl`. Порт на 57600 при потоках 50 Гц → втрати пакетів і «випадкові» таймаути в бібліотеці (`mav-sdk`).

## practice
> **Паспорт лабораторної**
> - **Мета:** зібрати стенд SITL → роутер → компаньйон, перевірити параметри, керувати GUIDED цілями за швидкістю, виміряти зупинку за `GUID_TIMEOUT` і перехоплення пілотом, перевірити автомат станів тестами
> - **Обладнання та ПЗ:** ArduCopter 4.7.2 SITL (`-I 8`), MAVProxy 1.8.75 з `--streamrate=-1`, Python з pymavlink; для заліза — компаньйон на TELEM2 зі своїм BEC 5 В, пульт із LOITER/RTL
> - **Вихідні дані:** `copter.parm`; скрипт кроку 2; стартер `examples/sitl-pymavlink`; польовий скрипт `examples/ap-companion/companion_field.py`
> - **Кроки:** 1–3 — SITL (стенд, скрипт компаньйона, розбір виводу), 4 — тести на підробленому з'єднанні, 5 — каркас у SITL; перехід на залізо: 1–2 — стіл без пропів, 3 — поле
> - **Очікуваний результат:** таблиця з 15 параметрів; `guided_timeout_trace.csv`; лічильник цілей після зміни режиму; розширення — ціль за позицією і геозона
> - **Критерії зарахування:** `GUID_TIMEOUT = 3.0`, `SYSID_THISMAV` — None; усі ACK = 0; швидкість не нижча за 1.9 м/с до 3.0 с і нижча за 0.2 м/с не пізніше ніж 5.0 с; після LOITER — 0 цілей; обидва тести проходять; на залізі — 10 Гц ± 1 Гц, гальмування через `GUID_TIMEOUT` ± 0.5 с, після LOITER пілота цілей немає; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** ~4 Гц замість 10 Гц — MAVProxy запущено без `--streamrate=-1`; апарат смикається й зависає — пауза між цілями більша за `GUID_TIMEOUT` (3 с), тримати від 2 Гц; відхід за висотою не туди — знак Z (висота 10 м — z = −10)
> - **Безпека:** SITL — ризиків немає; на столі пропелери знято (при армі мотори на холостому ходу), ACK ≠ 0 — читати PreArm, не обходити; у полі — пілот, у якого LOITER, GUIDED і RTL стоять на перемикачі режимів, геозона 50 м і 20 м, нікого ближче 15 м (для 7″+ та для X8 — 30 м); пілот злітає в Loiter на 10 м і вмикає GUIDED, потім лише `examples/ap-companion/companion_field.py` (5–15 м); рух не туди — пілот переводить перемикач із GUIDED у LOITER

### Крок 1. Стенд: SITL → маршрутизатор → companion
ArduCopter 4.7.2 SITL (екземпляр `-I 8`, тому TCP-порт SERIAL0 = 5760 + 80 = 5840, параметри `copter.parm`), MAVProxy 1.8.75 як маршрутизатор із двома UDP-виходами і скрипт companion на першому з них. Другий вихід зображає наземну станцію: з нього в кроці 3 «пілот» перемкне режим. Ключ `--streamrate=-1` обов'язковий: без нього MAVProxy сам запитує на своєму вході потоки 4 Гц (REQUEST_DATA_STREAM), а кожен такий запит скидає інтервали повідомлень групи (`initialise_message_intervals_for_stream`, `GCS_Param.cpp` / `GCS_Common.cpp`) — і 10 Гц, запитані companion через `SET_MESSAGE_INTERVAL`, перетворюються на 4 Гц. Так проганялося:

```bash
./run_sitl.sh 8 > sitl8.log 2>&1 &      # arducopter -S --model + -I 8 -w --defaults copter.parm --home -35.363261,149.165230,584,353
sleep 2
mavproxy.py --master=tcp:127.0.0.1:5840 --out=udp:127.0.0.1:14650 --out=udp:127.0.0.1:14651 \
  --streamrate=-1 --daemon --non-interactive --state-basedir=./mp8 > mavproxy8.log 2>&1 &
sleep 4
python3 -u companion_lab.py udpin:127.0.0.1:14650
```

**Куди це вводити.** У термінал на комп'ютері з Linux, де стоїть ArduPilot SITL, у папці, де ти тримаєш файли цієї лабораторної; реальний апарат не підключено. `run_sitl.sh` цієї лабораторної слугує маленьким стартовим скриптом автора, і в репозиторії його немає: коментар у тому самому рядку показує команду, яку він запускає, де `arducopter` означає програму `build/sitl/bin/arducopter` з `ap-sitl`, а `copter.parm` означає `Tools/autotest/default_params/copter.parm` у вихідному коді ArduPilot, тож цю команду можна ввести замість нього. Для `mavproxy.py` і скрипта потрібні MAVProxy і pymavlink: `python3 -m pip install MAVProxy pymavlink`; якщо pip відповідає `externally-managed-environment` (Ubuntu 24.04, Raspberry Pi OS Bookworm), спершу створи віртуальне оточення, як у `tools-overview`. `companion_lab.py` означає скрипт із кроку 2, збережений під цим іменем у тій самій папці. Перший рядок запускає симулятор у фоні й пише його повідомлення в `sitl8.log`, `mavproxy.py` підключається до нього по TCP-порту 5840 і повторює трафік на UDP-порти 14650 і 14651, а останній рядок запускає скрипт компаньйона на першому з них. Рядки `sleep` дають кожній програмі час на запуск.

### Крок 2. Скрипт companion: аудит, GUIDED, потік, тиша, перехоплення
Скрипт представляється компонентом 191 свого апарата (sysid 1), читає параметри за іменем (неіснуюче ім'я повертає None — так видно перейменування 4.7), запитує LOCAL_POSITION_NED на 10 Гц (потоки Copter 4.7 типово 0), переводить у GUIDED, армить і злітає з перевіркою COMMAND_ACK, шле 2 м/с на північ 5 Гц 8 с, замовкає і пише швидкість за часом, потім перевіряє, що після зміни режиму станцією не йде жодної цілі.

```python
"""ap-companion lab: ArduCopter 4.7.2 SITL -> MAVProxy (router) -> companion (this script, compid 191).
Param audit, GUIDED arm/takeoff with COMMAND_ACK, velocity stream at 5 Hz, then silence:
measure time from the last setpoint to the stop (GUID_TIMEOUT)."""
import math, sys, time
from pymavlink import mavutil

URL = sys.argv[1] if len(sys.argv) > 1 else "udpin:127.0.0.1:14650"
m = mavutil.mavlink_connection(URL, source_system=1, source_component=191)  # MAV_COMP_ID_ONBOARD_COMPUTER
hb = m.wait_heartbeat(timeout=20)
print(f"FC heartbeat: sysid={m.target_system} compid={m.target_component} autopilot={hb.autopilot} type={hb.type}")
L = mavutil.mavlink

def param(name, timeout=3):
    m.mav.param_request_read_send(m.target_system, m.target_component, name.encode(), -1)
    t = time.time() + timeout
    while time.time() < t:
        p = m.recv_match(type="PARAM_VALUE", blocking=True, timeout=0.5)
        if p and p.param_id == name:
            return p.param_value
    return None

print("--- param audit (4.7.2 names; None = no such parameter)")
for n in ["SERIAL1_PROTOCOL", "SERIAL1_BAUD", "SERIAL2_PROTOCOL", "SERIAL2_BAUD", "MAV1_EXT_STAT", "MAV2_POSITION",
          "MAV_SYSID", "MAV_GCS_SYSID", "SYSID_THISMAV", "SR0_EXT_STAT", "GUID_TIMEOUT", "GUID_OPTIONS",
          "FS_GCS_ENABLE", "FS_GCS_TIMEOUT", "DDS_ENABLE"]:
    v = param(n)
    print(f"{n:17s} = {v if v is None else round(v, 3)}")

def cmd(command, *p, timeout=3):
    m.mav.command_long_send(m.target_system, m.target_component, command, 0, *(list(p) + [0] * (7 - len(p))))
    a = m.recv_match(type="COMMAND_ACK", blocking=True, timeout=timeout,
                     condition=f"COMMAND_ACK.command=={command}")
    return None if a is None else a.result

state = {"mode": "", "armed": False, "alt": 0.0, "v": 0.0}
def pump(dt=0.0):
    end = time.time() + dt
    while True:
        msg = m.recv_match(blocking=dt > 0, timeout=max(0.01, end - time.time()))
        if msg is not None:
            t = msg.get_type()
            if t == "HEARTBEAT" and msg.get_srcComponent() == 1:
                state["mode"] = mavutil.mode_string_v10(msg)
                state["armed"] = bool(msg.base_mode & L.MAV_MODE_FLAG_SAFETY_ARMED)
            elif t == "LOCAL_POSITION_NED":
                state["alt"], state["v"] = -msg.z, math.hypot(msg.vx, msg.vy)
        if time.time() >= end and msg is None:
            return

# 4.7: MAVn_* stream rates are 0 by default -> ask for the message we control by, 10 Hz
print("SET_MESSAGE_INTERVAL LOCAL_POSITION_NED 10 Hz ACK =", cmd(L.MAV_CMD_SET_MESSAGE_INTERVAL, 32, 100000))
print("--- wait for EKF / GPS (pre-arm)")
t0 = time.time()
while time.time() - t0 < 90:
    m.set_mode(m.mode_mapping()["GUIDED"]); pump(1.0)
    if state["mode"] == "GUIDED":
        r = cmd(L.MAV_CMD_COMPONENT_ARM_DISARM, 1)
        if r == 0:
            break
print(f"GUIDED + arm ACK=0 after {time.time()-t0:.1f} s, mode={state['mode']}")
print("takeoff ACK =", cmd(L.MAV_CMD_NAV_TAKEOFF, 0, 0, 0, 0, 0, 0, 10))
t0 = time.time()
while state["alt"] < 9.5 and time.time() - t0 < 30:
    pump(0.2)
print(f"alt {state['alt']:.1f} m after {time.time()-t0:.1f} s")

VEL_ONLY = 0b0000_1111_1100_0111
print("--- 2 m/s north at 5 Hz for 8 s, then silence")
t0 = time.time(); last = 0
while time.time() - t0 < 8:
    if state["mode"] != "GUIDED":
        print("pilot took over"); break
    m.mav.set_position_target_local_ned_send(0, m.target_system, m.target_component, L.MAV_FRAME_LOCAL_NED,
                                             VEL_ONLY, 0, 0, 0, 2.0, 0, 0, 0, 0, 0, 0, 0)
    last = time.time(); pump(0.2)
print(f"speed at last setpoint: {state['v']:.2f} m/s")
t_dec = t_stop = None; trace = []
while time.time() - last < 10:
    pump(0.1); dt = time.time() - last; trace.append((round(dt, 2), round(state["v"], 2)))
    if t_dec is None and state["v"] < 1.8: t_dec = dt
    if t_stop is None and state["v"] < 0.2: t_stop = dt
    if t_stop and dt > t_stop + 1: break
open("guided_timeout_trace.csv", "w").write("t_s,v_ms\n" + "".join(f"{a},{b}\n" for a, b in trace))
print("t after last setpoint, s : " + " ".join(f"{a:4.1f}" for a, _ in trace[4::5]))
print("ground speed, m/s        : " + " ".join(f"{b:4.2f}" for _, b in trace[4::5]))
print(f"speed < 1.8 m/s after {t_dec:.1f} s; < 0.2 m/s after {t_stop:.1f} s from the last setpoint; mode={state['mode']}")
print("--- pilot takeover: GCS (sysid 255, port 14651) switches to LOITER 3 s into a new velocity stream")
import threading
def gcs():
    g = mavutil.mavlink_connection("udpin:127.0.0.1:14651", source_system=255, source_component=190)
    g.wait_heartbeat(timeout=10); time.sleep(3.0)
    g.set_mode(g.mode_mapping()["LOITER"]); gcs.t = time.time()
threading.Thread(target=gcs, daemon=True).start()
t0 = time.time(); sent_after = 0; gcs.t = None; seen = None
while time.time() - t0 < 10:
    pump(0.2)
    if state["mode"] != "GUIDED":
        seen = seen or time.time()
        if time.time() - seen > 2: break
        continue                                   # PILOT state: read only, send nothing
    m.mav.set_position_target_local_ned_send(0, m.target_system, m.target_component, L.MAV_FRAME_LOCAL_NED,
                                             VEL_ONLY, 0, 0, 0, 0, 2.0, 0, 0, 0, 0, 0, 0)
    if gcs.t: sent_after += 1
print(f"mode {state['mode']} seen {seen - gcs.t:.2f} s after the GCS command; setpoints sent after it: {sent_after}")
m.set_mode(m.mode_mapping()["GUIDED"]); pump(1.0)
print("LAND ACK =", cmd(L.MAV_CMD_NAV_LAND, 0, 0, 0, 0, 0, 0, 0))
t0 = time.time()
while state["armed"] and time.time() - t0 < 60:
    pump(0.5)
print(f"disarmed after landing: {not state['armed']} ({time.time()-t0:.0f} s)")
```

**Як запустити і як читати.** Збережи блок як `companion_lab.py` поруч із файлами кроку 1: його запускає останній рядок кроку 1, тож окремо запускати його не треба. Йому потрібні pymavlink і вже запущені симулятор із роутером із кроку 1. Запускай його лише із SITL: ніколи не давай йому адресу реального польотного контролера, бо він армить і злітає; для поля в уроці є окремий скрипт, `examples/ap-companion/companion_field.py`. По порядку скрипт чекає heartbeat польотного контролера, читає 15 параметрів за іменем, просить повідомлення про положення з частотою 10 Гц, перемикається в GUIDED і армить, щойно проходять перевірки pre-arm, злітає на 10 м, шле швидкість 2 м/с п'ять разів на секунду протягом 8 с і потім замовкає, поки записує швидкість, відкриває друге з'єднання, яке грає роль наземної станції й перемикає в LOITER, і наприкінці сідає. Ще він пише файл `guided_timeout_trace.csv` зі швидкістю після останньої команди. Крок 3 показує вивід і читає його блок за блоком.

### Крок 3. Вивід прогону і як його читати
```text
FC heartbeat: sysid=1 compid=0 autopilot=3 type=2
--- param audit (4.7.2 names; None = no such parameter)
SERIAL1_PROTOCOL  = 2.0
SERIAL1_BAUD      = 57.0
SERIAL2_PROTOCOL  = 2.0
SERIAL2_BAUD      = 57.0
MAV1_EXT_STAT     = 0.0
MAV2_POSITION     = 0.0
MAV_SYSID         = 1.0
MAV_GCS_SYSID     = 255.0
SYSID_THISMAV     = None
SR0_EXT_STAT      = None
GUID_TIMEOUT      = 3.0
GUID_OPTIONS      = 0.0
FS_GCS_ENABLE     = 0.0
FS_GCS_TIMEOUT    = 5.0
DDS_ENABLE        = None
SET_MESSAGE_INTERVAL LOCAL_POSITION_NED 10 Hz ACK = 0
--- wait for EKF / GPS (pre-arm)
GUIDED + arm ACK=0 after 28.1 s, mode=GUIDED
takeoff ACK = 0
alt 9.5 m after 8.8 s
--- 2 m/s north at 5 Hz for 8 s, then silence
speed at last setpoint: 1.99 m/s
t after last setpoint, s :  0.7  1.2  1.7  2.2  2.7  3.2  3.7  4.2  4.7  5.2
ground speed, m/s        : 1.99 1.99 1.99 1.98 1.98 1.98 1.33 0.27 0.04 0.02
speed < 1.8 m/s after 3.5 s; < 0.2 m/s after 4.3 s from the last setpoint; mode=GUIDED
--- pilot takeover: GCS (sysid 255, port 14651) switches to LOITER 3 s into a new velocity stream
mode LOITER seen 0.08 s after the GCS command; setpoints sent after it: 0
LAND ACK = 0
disarmed after landing: True (13 s)
```

Читаємо по блоках. Аудит: порти `SERIAL1`/`SERIAL2` — MAVLink2 на 57600, потоки каналу нульові, старих імен `SYSID_THISMAV` і `SR0_EXT_STAT` не існує, `GUID_TIMEOUT` = 3.0 с, failsafe станції вимкнено, `DDS_ENABLE` немає — ця збірка SITL без AP_DDS (модуль ros2-ardupilot). `compid=0` у першому рядку — pymavlink узяв широкомовну адресу компонента; команди з нею ArduPilot приймає, що підтверджують ACK = 0. Арм пройшов через 28.1 с — стільки SITL чекає EKF і GPS; до цього перехід у GUIDED (йому потрібна позиція від EKF) або арм відхиляються, і цикл повторює спробу раз на секунду. Тиша: при 1.99 м/с на момент останньої цілі швидкість тримається до 3.2 с, на 3.7 с уже 1.33 м/с, нижче 0.2 м/с — через 4.3 с. Телеметрія йшла 10 Гц (у CSV значення змінюються кожні 0.1 с: 3.21 с — ще 1.98, 3.31 с — 1.96, 3.41 с — 1.89), тому початок гальмування визначено з точністю ±0.1 с: 3.2–3.3 с, тобто `GUID_TIMEOUT` плюс затримка телеметрії і крок опитування скрипта (0.1 с). У першому прогоні без `--streamrate=-1` телеметрія йшла 4 Гц, і та сама межа розмивалася до 3.0–3.4 с. Перехоплення: станція перемкнула LOITER, скрипт побачив новий режим у HEARTBEAT через 0.08 с і не відправив після цього жодної цілі.

{{diagram:chart-ap-guided-silence-stop|Швидкість тримається всі 3 с GUID_TIMEOUT після останньої цілі й падає до нуля приблизно за секунду гальмування: зупинка < 0.2 м/с — через 4.3 с.}}

### Крок 4. Автомат на фейковому з'єднанні
Дописати переходи з таблиці й тест: фейк віддає HEARTBEAT із режимом LOITER посеред TASK — автомат має перейти в PILOT і не відправити більше жодної цілі. Другий тест: висота не зростає 20 с після зльоту — автомат командує LAND. Обидва тести — у CI, як у стартері `examples/sitl-pymavlink`.

### Крок 5. Capstone-каркас
Збери з модулів треку: Raspberry Pi з маршрутизатором → сервіс на Python → GUIDED-логіка (наприклад, «облетіти точку інтересу по колу й повернутися»), ESP32 з індикацією стану. Критерій готовності: сценарій працює в SITL, задокументовано протокол і поведінку при відмові companion, реальний політ — лише з геозоною і пілотом.

### Перехід на реальне залізо
Провід: TELEM2 FC ↔ UART companion (TX→RX, RX→TX, GND), `SERIAL2_PROTOCOL = 2`, `SERIAL2_BAUD = 921`, `BRD_SER2_RTSCTS = 0` (або 1 з розведеними RTS/CTS); перезавантаження FC. Companion — від свого BEC 5 В. Порядок із критеріями та умовами переривання:

1. **Стіл, пропелери знято, FC і companion від батареї.** Запустити скрипт до блоку «wait for EKF» (арм закоментовано). Приймання: аудит друкує ті самі значення, що ти виставив; `MAV3_*` (або твій номер каналу) — нулі, якщо не прописував; запит `SET_MESSAGE_INTERVAL` дає ACK = 0 і LOCAL_POSITION_NED іде 10 Гц ± 1 Гц (порахувати за 10 с); якщо вийшло ~4 Гц — маршрутизатор (MAVProxy без `--streamrate=-1` або наземна станція) перезапитав потоки і скинув інтервал. Переривання: втрати пакетів на каналі > 1 % за лічильником seq — знизити швидкість або вкоротити провід.
2. **Стіл, пропелери знято, арм.** GUIDED і арм із перевіркою ACK, без зльоту: в ArduCopter без пропелерів мотори розкрутяться до холостих — так і має бути. Приймання: ACK = 0, режим GUIDED у HEARTBEAT. Переривання: будь-який ACK ≠ 0 — читати `STATUSTEXT` «PreArm: …», не обходити.
3. **Поле, пропелери, пілот із пультом, на перемикачі режимів положення LOITER, GUIDED і RTL, геозона (радіус 50 м, висота 20 м, дія RTL); нікого ближче 15 м (для 7″ і більших та для X8 — 30 м).** На апараті запускається `examples/ap-companion/companion_field.py`, а не скрипт кроку 2 (той перемикає в GUIDED, армить, злітає, запускає потік наземної станції і в кінці сам садить апарат). Польовий скрипт ніколи не змінює режим, не армить, не злітає і не садить, і відмовляється щось слати, якщо апарат не заармлений у GUIDED на 5–15 м з увімкненою геозоною (радіус ≤ 50 м, висота ≤ 20 м) і `GUID_TIMEOUT` ≤ 3 с (перевірено в `examples/ap-companion/tests`). Пілот армить і злітає в Loiter на 10 м вручну й перемикає в GUIDED перемикачем режимів, а не з наземної станції, і лише потім запускається скрипт (прошивка реагує на перемикач лише при зміні положення: якщо GUIDED увімкнено з наземної станції, перемикач усе ще стоїть на LOITER, і «перемкнути в LOITER» нічого не робить): ціль за швидкістю 1 м/с на північ 3 с, тиша; коли апарат зупинився, пілот перемикає в LOITER. Приймання: гальмування починається через `GUID_TIMEOUT` ± 0.5 с за логом DataFlash (ціль — повідомлення `GUIP`, відпрацювання — `PSCN`/`PSCE`), апарат зависає; після перемикання пілотом у LOITER companion не шле цілей (tlog маршрутизатора). Переривання: при будь-якому русі не в той бік (знак осі, система відліку) пілот переводить перемикач режимів із GUIDED у LOITER — розбір на землі.

### Що має вийти і що записати
- **Аудит.** Таблиця з 15 параметрів збігається з виводом кроку 3 (у SITL) або з тим, що ти виставив (на залізі); старі імена 4.6 відповідають None.
- **Швидкість і таймаут.** Цілі `VEL_ONLY` шлються 5 Гц. Після тиші швидкість тримається ~3 с (`GUID_TIMEOUT`) і падає до < 0.2 м/с приблизно за секунду гальмування: у прогоні 3.2–3.3 с до початку спаду і 4.3 с до зупинки. Збережи CSV `guided_timeout_trace.csv`.
- **Зміна режиму пілотом.** Станція перемикає LOITER посеред потоку: скрипт бачить режим за `HEARTBEAT.custom_mode` за частки секунди (у прогоні 0.08 с) і не відправляє більше жодної цілі — лічильник `setpoints sent after it` = 0.
- **Позиція (розширення).** Ціль `SET_POSITION_TARGET_LOCAL_NED` з маскою `0b0000_1111_1111_1000` (лише x, y, z) на (20, 0, −10): апарат летить у точку 20 м на північ на висоті 10 м і зависає там без потоку цілей — у позиційної цілі немає таймауту. Запиши час прильоту й похибку позиції за `LOCAL_POSITION_NED`.
- **Геозона (розширення).** `FENCE_ENABLE = 1`, тип — висота і коло, радіус 50 м, дія RTL. Ціль за позицією за межами кола відкидається; з ціллю за швидкістю апарат зупиняється приблизно за `FENCE_MARGIN` (2 м) до межі (`AVOID_ENABLE` = 3 типово) і лишається в GUIDED. RTL буває лише за справжнього порушення межі: його можна побачити в SITL з `AVOID_ENABLE` = 2. Збережи лог — це доказ, що захист працює і без твого коду.

Самоперевірка: лабораторну виконано, коли (SITL) аудит показує `SERIAL1/2_PROTOCOL = 2`, `SERIAL1/2_BAUD = 57`, `MAV1_EXT_STAT = 0`, `MAV_SYSID = 1`, `MAV_GCS_SYSID = 255`, `GUID_TIMEOUT = 3.0`, а `SYSID_THISMAV`, `SR0_EXT_STAT` — None; `SET_MESSAGE_INTERVAL`, арм, зліт і посадка дають ACK = 0; після останньої цілі 2 м/с швидкість не нижча за 1.9 м/с до 3.0 с і нижча за 0.2 м/с не пізніше ніж 5.0 с; LOCAL_POSITION_NED у CSV змінюється з кроком 0.1 с (10 Гц); після перемикання LOITER станцією скрипт відправив 0 цілей; обидва тести автомата на фейковому з'єднанні (крок 4) проходять. Розширення зараховуй собі окремо: позиційна ціль — приліт у точку (20, 0, −10) з похибкою < 1 м і зависання без потоку; геозона — ціль за колом 50 м відкинуто або вона закінчилася RTL. На залізі — три критерії приймання з попереднього підрозділу.

**Еталон для самоперевірки.** Правильний результат збігається з виводом кроку 3: спад швидкості через 3.2–3.3 с, стоп через ~4.3 с, після зміни режиму пілотом companion мовчить. Типові неправильні:
1. LOCAL_POSITION_NED приходить ~4 Гц замість 10 Гц — MAVProxy запущено без `--streamrate=-1`, і він своїми REQUEST_DATA_STREAM скинув інтервал
2. скрипт висить на «wait for EKF» більше ніж 90 с, а в SITL усе готово — не отримано жодного HEARTBEAT із режимом: потоки й маршрутизатор не налаштовано або скрипт слухає не той UDP-порт
3. апарат смикається й зависає, поки скрипт іще працює, — пауза між цілями перевищила `GUID_TIMEOUT` (3 с): тримай частоту не нижче 2 Гц
4. після тиші апарат не зупиняється, а долітає кудись і зависає — остання ціль була позиційною, у неї таймауту немає
5. апарат іде не туди за висотою — переплутано знак Z (у LOCAL_NED вісь Z вниз, висота 10 м — це z = −10) або в `type_mask` замасковано не те поле.

## diagnostics
- **Симптом:** апарат не реагує на цілі
  - Можлива причина: не GUIDED, не заармлений, `type_mask` ігнорує потрібні поля.
  - Що зробити: перевірити режим і арм у heartbeat, маску, `STATUSTEXT`.
- **Симптом:** летить угору замість униз (або навпаки)
  - Можлива причина: знак Z у NED.
  - Що зробити: Z вниз додатний; підйом — від'ємне Z.
- **Симптом:** за кілька секунд зависає, хоча команда була
  - Можлива причина: ціль за швидкістю відправлено один раз, спрацював таймаут.
  - Що зробити: слати регулярно (5–10 Гц).
- **Симптом:** зупиняється на межі, не долітаючи до цілі
  - Можлива причина: геозона або обмеження `WP_*`.
  - Що зробити: перевірити `FENCE_*` і повідомлення FC — це захист, а не баг.
- **Симптом:** скрипт companion отримує лише HEARTBEAT, позиції й режиму немає
  - Можлива причина: ArduCopter 4.7 — потоки `MAVn_*` типово 0; скрипт слухає порт напряму, без станції, яка запитала б потоки.
  - Що зробити: `MAV_CMD_SET_MESSAGE_INTERVAL` на потрібні повідомлення після кожного підключення або прописати `MAVn_*` свого каналу (з перезавантаженням).
  - Що видно в логу: у tlog маршрутизатора від sysid 1 лише HEARTBEAT раз на секунду.
- **Симптом:** після оновлення на 4.7 «зникли» параметри `SR2_*`, `SYSID_THISMAV`, `SYSID_MYGCS`
  - Можлива причина: перейменування в 4.7: `MAVn_*` (номер каналу MAVLink, а не SERIAL), `MAV_SYSID`, `MAV_GCS_SYSID`.
  - Що зробити: шукати нові імена; номер каналу рахувати за порядком MAVLink-портів (консоль — MAV1).
- **Симптом:** випадкові таймаути команд і місій, втрачені пакети при 50 Гц телеметрії
  - Можлива причина: порт companion на 57600 (типове значення SERIAL1/2), навантаження каналу вище 50 %.
  - Що зробити: `SERIALn_BAUD = 921`, порахувати навантаження (байти кадру × частота), при 1500 — RTS/CTS.
- **Симптом:** companion замовк посеред польоту, апарат продовжив летіти до точки
  - Можлива причина: остання ціль — позиція, у неї немає `GUID_TIMEOUT`; часто причина тиші — просідання живлення companion.
  - Що зробити: у режимах, де відмова companion має зупиняти апарат, давати цілі швидкості; окремий BEC; за потреби — Lua-сторож за HEARTBEAT companion.
- **Симптом:** GCS failsafe не спрацьовує, хоча наземна станція зникла, або спрацьовує при живому companion
  - Можлива причина: плутанина sysid: failsafe стежить лише за sysid із `MAV_GCS_SYSID`…`_HI`, heartbeat companion (sysid 1) його не скидає; станція з нестандартним sysid поза діапазоном.
  - Що зробити: перевірити sysid станції і `MAV_GCS_SYSID`; companion лишити на sysid апарата, compid 191.

## references
- Copter Commands in Guided Mode — ArduPilot Dev | https://ardupilot.org/dev/docs/copter-commands-in-guided-mode.html | primary | A
- MAVLink SET_POSITION_TARGET_LOCAL_NED (common.xml) | https://mavlink.io/en/messages/common.html#SET_POSITION_TARGET_LOCAL_NED | primary | A
- Guided Mode — ArduPilot Copter | https://ardupilot.org/copter/docs/ac2_guidedmode.html | primary | A
- ArduPilot Copter-4.7.2 — mode_guided.cpp (timeouts per target type) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/ArduCopter/mode_guided.cpp | primary | A
- ArduPilot Copter-4.7.2 — AP_SerialManager.cpp (SERIALn_PROTOCOL/BAUD, defaults) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/libraries/AP_SerialManager/AP_SerialManager.cpp | primary | A
- ArduPilot Copter-4.7.2 — GCS_MAVLink_Parameters.cpp (MAVn_* streams, options) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/libraries/GCS_MAVLink/GCS_MAVLink_Parameters.cpp | primary | A
- ArduPilot Copter-4.7.2 — GCS_Common.cpp (own-sysid acceptance, GCS heartbeat) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/libraries/GCS_MAVLink/GCS_Common.cpp | primary | A
- MAVProxy | https://ardupilot.org/mavproxy/ | primary | A

## checklist
- Усі цілі спочатку в SITL
- Знак Z у NED перевірено
- Цілі за швидкістю шлються регулярно, таймаут перевірено навмисно
- Код поважає зміну режиму пілотом
- Геозону ввімкнено, пілот із тумблером на LOITER/RTL
- Поведінку при відмові companion задокументовано
- Порт companion: MAVLink2, 921, RTS/CTS за фактом розведення; номер каналу `MAVn` пораховано
- Потоки запитано самим companion (`SET_MESSAGE_INTERVAL`), не сподіваюся на станцію
- Companion на sysid апарата, compid 191; GCS failsafe налаштовано на станцію
- Companion живиться від свого BEC, сервіс під сторожем, очікування FC з таймаутом

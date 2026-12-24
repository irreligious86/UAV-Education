---
id: comp-raspberry
title: "Raspberry Pi + ArduPilot"
level: L3
readingTime: 30 хв
firmware: ArduPilot 4.7 (звірено з 4.7.3)
status: published
added: 2026-11-07
image:
  src: comp-raspberry.webp
  kind: render
  alt: "Одноплатний комп'ютер на чорній платі: процесор у центрі, ряд контактів по краю, роз'єми USB і мережі"
  caption: "Компаньйон-комп'ютер: Linux на борту поруч із польотним контролером"
  license: CC BY-NC-SA 4.0
  license_url: https://creativecommons.org/licenses/by-nc-sa/4.0
  source_url: https://github.com/irreligious86/UAV-Education/blob/main/tools/img/genai/comp-raspberry.json
tags:
  - Raspberry Pi
  - MAVLink
  - Linux
related:
  - comp-mavlink
  - ap-companion
next:
  - ap-companion
source: i18n/en/content/companion/comp-raspberry.md
source_hash: 99bb4ff7c59e
---

## summary
Raspberry Pi на борту — класичний перший companion: Linux, Python, камера, Wi-Fi. Модуль веде від дроту до робочого сервісу: підключення до телеметрійного порту ArduPilot, налаштування UART на Pi, перевірка MAVProxy, маршрутизація MAVLink одразу кільком споживачам, бюджет живлення і контроль тротлінгу, захист SD-карти від вимкнення живлення і власний скрипт як системний сервіс зі сторожовим таймером.

## theory
### Підключення
Телеметрійний порт FC (наприклад TELEM2 = `SERIAL2`) ↔ UART Pi: TX → RX, RX → TX, спільний GND. Рівні 3.3 В з обох боків. На FC:

- `SERIAL2_PROTOCOL = 2` — MAVLink 2;
- `SERIAL2_BAUD = 921` — 921600 бод; для коротких дротів і великого потоку телеметрії це норма, для довгих — 57 (57600).

Живлення Pi — від окремого BEC 5 В із запасом за струмом (Pi 4/5 під навантаженням — понад ампер), не з порту телеметрії FC.

### UART на Raspberry Pi
Типово UART зайнятий консоллю Linux. У `raspi-config` → Interface Options → Serial Port: консоль через serial — **ні**, апаратний порт — **так**. Після перезавантаження порт доступний як `/dev/serial0` — так на Pi 3/4. **На Pi 5** `/dev/serial0` вказує на налагоджувальний роз'єм (`/dev/ttyAMA10`), а UART на GPIO 14/15 вмикається рядком `dtoverlay=uart0-pi5` (так у документації Raspberry Pi; трапляється й `dtparam=uart0=on`) у `/boot/firmware/config.txt` і називається `/dev/ttyAMA0` — у прикладах нижче підстав його. На Pi 3/4 основний UART типово віддано Bluetooth, а на GPIO лишається mini-UART, швидкість якого «плаває» разом із частотою ядра: для стабільних 921600 — `enable_uart=1` і `dtoverlay=disable-bt` у `config.txt`.

### Маршрутизація
Один UART, а споживачів кілька: GCS через Wi-Fi, твій скрипт, запис tlog. Рішення — маршрутизатор MAVLink: `mavlink-router` або `mavp2p` читає порт і роздає по UDP/TCP усім підключеним. Скрипти тоді підключаються до локального UDP-порту, а не до `/dev/serial0` напряму, і не заважають один одному.

{{diagram:mavlink-routing|mavlink-router роздає один UART-потік FC кільком споживачам: GCS, твоїм скриптам і логеру.}}

### Живлення: бюджет, а не «якийсь BEC»
Raspberry Pi 5 розраховано на 5.1 В / 5 А (27 Вт): у простої він бере близько 3 Вт, під повним навантаженням CPU — 7–8 Вт, зверху камера, USB-модем або Wi-Fi-адаптер. Приклад бюджету:

| Споживач | Потужність | Струм при 5 В |
|---|---|---|
| Pi 5 під навантаженням | 8 Вт | 1.6 А |
| Камера CSI | 1.5 Вт | 0.3 А |
| USB Wi-Fi / LTE-модем | 2.5 Вт | 0.5 А |
| **Разом** | **12 Вт** | **2.4 А** |

BEC беруть із запасом щонайменше в півтора-два рази (5 А), дріт — короткий і товстий: 30 см пари 22 AWG (≈ 53 мОм/м на жилу, туди й назад ≈ 32 мОм) на 2.4 А втрачають ≈ 0.08 В. Пікові кидки (запуск камери, передавання модема) просаджують напругу сильніше за середнє — тому на роз'ємі Pi має бути не менше ~4.9 В під навантаженням.

### Перегрів і просідання видно в цифрах
`vcgencmd get_throttled` повертає бітову маску: біт 0 — просідання живлення зараз, 1 — частоту обмежено, 2 — тротлінг, 3 — м'яка температурна межа; біти 16–19 — те саме «було від моменту завантаження». `0x0` — усе добре, `0x50000` — було просідання живлення і тротлінг; `0x50005` — це відбувається просто зараз. Температура — `vcgencmd measure_temp`; без радіатора й обдуву Pi 5 під навантаженням іде в тротлінг за хвилини, у корпусі дрона без потоку повітря — тим паче. Алгоритм зору, який «раптом став повільнішим у польоті», — майже завжди тут.

{{diagram:rpi-throttled-bits|Маска get_throttled за бітами: старша тетрада повторює молодшу як «було від завантаження», тому 0x50000 — було, а 0x50005 — відбувається зараз.}}

### Вимкнення живлення без зламаної SD-карти
На дроні живлення зникає без `shutdown` — після аварії, під час заміни батареї. Запис у момент вимкнення псує файлову систему SD-карти. Два робочі підходи:
- **Overlay File System** (`raspi-config` → Performance Options → Overlay File System): корінь лише для читання, зміни живуть у RAM і зникають після перезавантаження. Система невбивна, але логи й записи треба писати на окремий розділ або USB-накопичувач. З налаштуванням, яке пише `raspi-config`, під overlay потрапляє і диск із `fstab`, і файли на ньому зникають так само; як обмежити overlay коренем, показує крок 3 у `comp-resilient-linux`.
- **Запис по-дорослому**: логи на окремий розділ або USB SSD, `f.flush()` + `os.fsync()` для важливого, журнал systemd у RAM (`Storage=volatile` у `/etc/systemd/journald.conf`), щоб він не зношував карту.

### Сервіс замість «запустив руками» — зі сторожовим таймером
Скрипт, запущений із термінала через SSH, помирає разом із сесією. На борту все має стартувати саме: `systemd`-юніт із `Restart=always`, логи — у `journalctl`. Якщо скрипт може не впасти, а зависнути (сокет, камера, нескінченний цикл), потрібен ще й сторожовий таймер: `Type=notify` і `WatchdogSec=` — systemd перезапускає сервіс, якщо той перестав повідомляти «я живий». Без повідомлень від скрипта `WatchdogSec` просто вбиває його кожні N секунд — у цю пастку потрапляють майже всі. Робочий варіант — у практиці, крок 3.

### Час і логи
Pi без RTC і без мережі стартує зі «старим» часом (збереженим під час попереднього вимкнення через fake-hwclock, на голій системі — з 1970 року): точного часу після завантаження немає, абсолютні мітки до синхронізації безглузді. Практично: скрипт під час старту записує пару (`SYSTEM_TIME.time_unix_usec` з MAVLink — час GPS від польотного контролера, і свій `time.monotonic()`) і далі використовує монотонні мітки (лічильник на кшталт `TimeUS` плюс записаний момент синхронізації); під час розбору логи companion зіставляються з DataFlash польотного контролера за цією парою. На Pi 5 є роз'єм батарейки RTC — з нею час переживає вимкнення живлення без мережі.

### Місце в системі

- **Отримує:** MAVLink з телеметрійного порту FC на 921600 (`comp-mavlink`); 5 В від окремого BEC із запасом за струмом (`el-power-design`); час GPS через `SYSTEM_TIME`.
- **Віддає:** один потік FC кільком клієнтам через mavlink-router (`mav-routing`); уставки своїх скриптів автопілоту (`ap-companion`); логи з монотонними мітками для зіставлення з DataFlash (`ap-logs`).
- **Якщо помилитися тут:** на Pi 3/4 залишився mini-UART → швидкість плаває разом із частотою ядра, стабільних 921600 немає, наземна станція бачить втрати пакетів (`mav-routing`). Просідання живлення або перегрів → тротлінг, алгоритм зору «раптом став повільнішим», затримка контуру зростає (`per-edge-ml`).

## practice
> **Паспорт лабораторної**
> - **Мета:** підняти на Raspberry Pi зв'язок із FC через `mavlink-router`, власний systemd-сервіс зі сторожовим таймером, перевірити живлення і температуру під навантаженням і відпрацювати відмову живлення Pi
> - **Обладнання і ПЗ:** Raspberry Pi з UART `/dev/serial0` на 921600, FC на столі, BEC, Python venv `~/uav` (pymavlink, MAVProxy), `mavlink-router`, systemd, `stress-ng`, `vcgencmd`; радіатор або обдув
> - **Вихідні дані:** немає; конфігурація `/etc/mavlink-router/main.conf`, скрипт `/opt/uav/telemetry_logger.py` і юніт `uav-telemetry.service` — у тексті кроків 2–3
> - **Кроки:** 1–3 — стіл (порт, маршрутизатор, сервіс зі сторожовим таймером); 4 — стіл під навантаженням (живлення і температура); 5 — стіл без пропелерів (10 вимкнень живлення Pi поспіль)
> - **Очікуваний результат:** heartbeat через маршрутизатор у кількох клієнтів; `Watchdog timeout` у журналі й перезапуск; бюджет живлення; таблиця температури і `get_throttled` раз на 10 с; підсумок 10 вимкнень
> - **Критерії зарахування:** GCS на 14550 і скрипт на 14551 або 5760 одночасно; `Watchdog timeout` через 10 с після `kill -STOP`; на роз'ємі Pi не менше ~4.9 В; `0x0` у `get_throttled`; 10 вимкнень без ручного втручання; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** сервіс перезапускається без помилок у лозі — `WatchdogSec` задано, а скрипт не надсилає `WATCHDOG=1`; другий скрипт не відкриває порт — `/dev/serial0` зайнятий першим; алгоритм на борту повільніший — тротлінг через температуру або просідання живлення
> - **Безпека:** `arm throttle` на столі — лише без пропелерів; Pi на BEC від польотної батареї — пропелери зняті на весь тест; `TcpServerPort=5760` відкритий для всієї Wi-Fi: пароль на Wi-Fi, `TcpServerPort=0` під час роботи лише через 14551, перед польотом перевірити `ss -tn`

### Крок 1. Порт і перевірка
```
sudo raspi-config        # Interface Options -> Serial Port: login shell NO, hardware YES
sudo reboot
python3 -m venv ~/uav && . ~/uav/bin/activate && pip install pymavlink MAVProxy
mavproxy.py --master=/dev/serial0 --baudrate 921600
```

**Куди це вводити.** У термінал на самому Raspberry Pi: з клавіатурою і монітором або з ноутбука по SSH. Набирай рядки по одному; текст після `#` — коментар. `raspi-config` відкриває меню: в Interface Options → Serial Port відповідай No на питання про login shell і Yes на питання про апаратний порт, це звільняє UART для польотного контролера. `sudo reboot` перезавантажує Pi, тому сеанс SSH обривається, і ти підключаєшся знову. Третій рядок створює віртуальне оточення в `~/uav`, перемикає на нього цей термінал і ставить туди pymavlink та MAVProxy; у кожному новому терміналі спочатку знову набери `. ~/uav/bin/activate`. Останній рядок запускає MAVProxy на UART зі швидкістю 921600 бод, і телеметрійний порт польотного контролера має бути налаштований на ту саму швидкість. Ctrl+C зупиняє MAVProxy.

Починаючи з Bookworm, `pip` поза віртуальним оточенням пакети не встановлює (`externally-managed-environment`), тому — venv `~/uav`. Побачив heartbeat і параметри — зв'язок є. Команду `arm throttle` на столі давати лише без пропелерів.

### Крок 2. Маршрутизатор
Приклад конфігурації `mavlink-router` (`/etc/mavlink-router/main.conf`):

```
[General]
TcpServerPort=5760
ReportStats=false

[UartEndpoint fc]
Device=/dev/serial0
Baud=921600

[UdpEndpoint gcs]
Mode=Normal
Address=192.168.4.20
Port=14550

[UdpEndpoint local]
Mode=Server
Address=127.0.0.1
Port=14551
```

**Що це за блок.** Файл налаштувань, а не команди. `mavlink-router` збирають із вихідного коду за інструкцією в його репозиторії (див. посилання наприкінці уроку), і крок встановлення заодно кладе на місце юніт `mavlink-router.service`; сервіс читає цей файл під час запуску. Створи для нього теку і сам файл командами `sudo mkdir -p /etc/mavlink-router` і `sudo nano /etc/mavlink-router/main.conf`, встав блок і збережи. `[UartEndpoint fc]` — це порт польотного контролера. `[UdpEndpoint gcs]` надсилає потік на ноутбук із GCS: замість 192.168.4.20 постав адресу цього ноутбука у своїй мережі. `[UdpEndpoint local]` — порт для скриптів на самому Pi. Потім набери `sudo systemctl enable --now mavlink-router`, а після кожної правки файлу `sudo systemctl restart mavlink-router`. Спочатку закрий MAVProxy з кроку 1: тримати `/dev/serial0` може лише одна програма.

GCS на ноутбуці отримує потік на 14550, локальні скрипти підключаються до `udpout:127.0.0.1:14551` або `tcp:127.0.0.1:5760`. `TcpServerPort=5760` слухає на всіх мережевих інтерфейсах Pi, а не лише на 127.0.0.1: будь-який пристрій у тій самій Wi-Fi може підключитися як друга GCS і командувати апаратом. Захисти Wi-Fi паролем, постав `TcpServerPort=0`, якщо локальні скрипти використовують лише 14551, і перед кожним польотом перевір `ss -tn`, що підключено лише очікуваних клієнтів.

### Крок 3. Власний сервіс зі сторожовим таймером
`/opt/uav/telemetry_logger.py` — пише позицію і батарею в CSV і раз на цикл повідомляє systemd, що живий:

```python
import csv, os, socket, time
from pymavlink import mavutil

def sd_notify(msg: str) -> bool:
    """Send a state line to systemd (READY=1, WATCHDOG=1, STATUS=...). No-op outside systemd."""
    addr = os.environ.get("NOTIFY_SOCKET")
    if not addr:
        return False
    if addr[0] == "@":                      # abstract socket namespace
        addr = "\0" + addr[1:]
    with socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM) as s:
        s.connect(addr)
        s.sendall(msg.encode())
    return True

m = mavutil.mavlink_connection("tcp:127.0.0.1:5760")
m.wait_heartbeat()
sd_notify("READY=1")
os.makedirs("/var/log/uav", exist_ok=True)
with open("/var/log/uav/telemetry.csv", "a", newline="") as f:
    w = csv.writer(f)
    while True:
        msg = m.recv_match(type=["GLOBAL_POSITION_INT", "BATTERY_STATUS"], blocking=True, timeout=1)
        if msg is not None:
            w.writerow([time.monotonic(), msg.get_type(), msg.to_dict()])
            f.flush()
        sd_notify("WATCHDOG=1")             # the loop is alive even when no message came
```

**Що це за блок.** Програма, яку запускатиме сервіс із цього кроку; руками ти її не запускаєш. Створи теку і файл командами `sudo mkdir -p /opt/uav` і `sudo nano /opt/uav/telemetry_logger.py`, встав блок і збережи. Скрипт використовує pymavlink з оточення `~/uav` з кроку 1. Він підключається до роутера по TCP-порту 5760, чекає перший heartbeat і повідомляє systemd `READY=1`. Потім у циклі він чекає до 1 с повідомлення про позицію або батарею, дописує його рядком у `/var/log/uav/telemetry.csv` і надсилає `WATCHDOG=1`, тобто «я живий». Якщо цикл зависне, ці повідомлення припиняться, і systemd це помітить. ArduCopter надсилає позицію і батарею лише після того, як їх хтось запитав, а GCS запитує їх під час підключення. Якщо без GCS файл лишається порожнім, постав на польотному контролері `MAV3_POSITION` і `MAV3_EXTRA3` рівними 2 (Гц; звідки беруться номери, пояснює `comp-mavlink`).

`/etc/systemd/system/uav-telemetry.service`:

```ini
[Unit]
Description=UAV telemetry logger
After=mavlink-router.service
Requires=mavlink-router.service

[Service]
Type=notify
NotifyAccess=main
ExecStart=/home/pilot/uav/bin/python3 /opt/uav/telemetry_logger.py
WatchdogSec=10
Restart=always
RestartSec=2
User=pilot
LogsDirectory=uav

[Install]
WantedBy=multi-user.target
```

**Що це за блок.** Юніт-файл: опис, з якого systemd дізнається, як запускати скрипт і що робити, коли він зупинився. Створи його командою `sudo nano /etc/systemd/system/uav-telemetry.service`. `After=` і `Requires=` запускають сервіс лише разом із роутером. `Type=notify` змушує systemd чекати `READY=1` від скрипта, `WatchdogSec=10` перезапускає його, якщо `WATCHDOG=1` не надходив 10 с, а `Restart=always` з `RestartSec=2` повертає його через 2 с після будь-якого виходу. `ExecStart=` — це Python із віртуального оточення і слідом шлях до скрипта. Перед збереженням постав своє ім'я користувача на Pi замість `pilot` в обох місцях: у `User=` і в шляху `ExecStart=`.

```
sudo systemctl daemon-reload
sudo systemctl enable --now uav-telemetry
journalctl -u uav-telemetry -f
```

**Куди це вводити.** У термінал на Pi, по одному рядку. `daemon-reload` змушує systemd прочитати новий юніт-файл, `enable --now` запускає сервіс одразу і під час кожного завантаження, а `journalctl -u uav-telemetry -f` показує його журнал у міру зростання; Ctrl+C закриває журнал, а сервіс працює далі. Після цього `systemctl status uav-telemetry` має показувати `active (running)`. До `enable --now` польотний контролер має бути ввімкнений і під'єднаний: скрипт повідомляє про готовність лише після першого heartbeat, тому без нього команда ніби зависає, а потім завершується помилкою.

`pilot` — умовне ім'я: з 2022 року в Raspberry Pi OS немає типового користувача `pi`, підстав у `User=` і в шлях `ExecStart=` користувача, створеного в Raspberry Pi Imager. `LogsDirectory=uav` — systemd сам створює `/var/log/uav` і власником робить цього користувача; без цього скрипт без прав root не зможе створити каталог у `/var/log`, і сервіс піде в цикл перезапусків. Перевірка сторожового таймера: `sudo kill -STOP $(systemctl show -p MainPID --value uav-telemetry)` заморожує процес — через 10 с у журналі буде `Watchdog timeout`, і systemd перезапустить сервіс.

### Крок 4. Живлення і температура під навантаженням
Навантажити CPU (`stress-ng --cpu 4 --timeout 300s` або власний алгоритм зору) і раз на 10 с записувати `vcgencmd measure_temp` і `vcgencmd get_throttled`. Записати: через скільки секунд почався тротлінг (якщо почався), чи було просідання живлення. Повторити з радіатором або обдувом та з іншим BEC. Якщо Pi живиться від BEC апарата на польотній батареї — пропелери зняті на весь тест.

**Як це зробити.** `stress-ng` — програма, яка навмисно навантажує процесор. Встанови її один раз командою `sudo apt install stress-ng`; `--cpu 4` навантажує чотири ядра, а `--timeout 300s` зупиняє її через п'ять хвилин. Вона займає свій термінал, тому відкрий друге вікно SSH і набери там `watch -n 10 'vcgencmd measure_temp; vcgencmd get_throttled'`: це повторює обидві команди кожні 10 секунд, а Ctrl+C закінчує. Записуй кожну пару чисел у таблицю разом із часом. `throttled=0x0` означає, що все гаразд; що означають інші значення, сказано в теорії вище.

### Крок 5. Відпрацювати відмову
Висмикни живлення Pi на стенді (FC на столі без пропелерів): FC продовжує працювати, GCS втрачає потік, після ввімкнення Pi сервіс піднімається сам. Повторити 10 разів поспіль: система завантажується щоразу? З Overlay File System — повторити ще раз і переконатися, що логи пишуться туди, де переживають перезавантаження. Це і є межа відповідальності зі вступного модуля.

Самоперевірка: лабораторну виконано, коли MAVLink іде через маршрутизатор кільком клієнтам одночасно (GCS на 14550 і локальний скрипт на 14551 або 5760), після `kill -STOP` у журналі через 10 с з'являється `Watchdog timeout` і сервіс піднімається сам, бюджет живлення пораховано за зразком таблиці з теорії (BEC із запасом щонайменше в півтора-два рази, на роз'ємі Pi не менше ~4.9 В під навантаженням), під навантаженням раз на 10 с записано температуру і `get_throttled` (`0x0` — усе добре; `0x50000` — були просідання живлення і тротлінг: міняй BEC, дріт або охолодження і повторюй прогін), 10 вимкнень живлення пережито без ручного втручання — сервіс щоразу стартує сам.

## diagnostics
- **Симптом:** MAVProxy не бачить heartbeat
  - Можлива причина: консоль Linux тримає порт, не та швидкість, переплутано TX/RX.
  - Що зробити: `raspi-config`, порівняти `SERIAL2_BAUD`, перевірити дроти.
- **Симптом:** сміття в даних на 921600
  - Можлива причина: довгі дроти, завади, поганий GND.
  - Що зробити: укоротити, екранувати або знизити до 57600.
- **Симптом:** другий скрипт не може відкрити порт
  - Можлива причина: `/dev/serial0` зайнятий першим.
  - Що зробити: маршрутизатор MAVLink, клієнти по UDP/TCP.
- **Симптом:** Pi перезавантажується на газу
  - Можлива причина: слабке живлення.
  - Що зробити: BEC із запасом, конденсатор, окрема лінія від силової шини.
- **Симптом:** сміття або немає даних на `/dev/serial0`
  - Можлива причина: консоль на UART, mini-UART із плаваючою швидкістю, Bluetooth на тому самому порту.
  - Що зробити: `raspi-config` (консоль вимк., UART увімк.), `disable-bt`, 921600 лише на повному UART.
- **Симптом:** сервіс перезапускається кожні кілька секунд без помилок у лозі
  - Можлива причина: `WatchdogSec` задано, а скрипт не надсилає `WATCHDOG=1` (або юніт не `Type=notify`).
  - Що зробити: `sd_notify` у головному циклі або прибрати `WatchdogSec`.
- **Симптом:** алгоритм на борту повільніший, ніж на столі
  - Можлива причина: тротлінг через температуру або просідання живлення.
  - Що зробити: `vcgencmd get_throttled`, радіатор і обдув, BEC із запасом.
- **Симптом:** після жорсткого вимкнення Pi не завантажується
  - Можлива причина: пошкоджено файлову систему SD-карти.
  - Що зробити: Overlay File System або логи на окремий носій, `Storage=volatile` для журналу.
- **Симптом:** скрипт працює через SSH і «помирає» після від'єднання
  - Можлива причина: це не сервіс.
  - Що зробити: systemd-юніт з Restart=always.

## references
- Communicating with Raspberry Pi via MAVLink — ArduPilot Dev | https://ardupilot.org/dev/docs/raspberry-pi-via-mavlink.html | primary | A
- Raspberry Pi — Configuration (UART, vcgencmd, power supply) | https://www.raspberrypi.com/documentation/computers/config_txt.html | primary | A
- systemd.service — Type=notify, WatchdogSec | https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html | primary | A
- mavlink-router — source code (GitHub) | https://github.com/mavlink-router/mavlink-router | primary | A
- mavp2p — source code (GitHub) | https://github.com/bluenviron/mavp2p | primary | A
- MAVProxy — Documentation | https://ardupilot.org/mavproxy/ | primary | A

## checklist
- Консоль Linux знято з UART, порт `/dev/serial0` доступний
- `SERIAL2_PROTOCOL`/`SERIAL2_BAUD` збігаються з налаштуванням Pi
- Pi живиться від окремого BEC
- Маршрутизатор роздає MAVLink кільком клієнтам
- Скрипт запущено як `systemd`-сервіс з автоперезапуском і сторожовим таймером
- Бюджет живлення пораховано, тротлінг перевірено під навантаженням
- Файлова система переживає вимкнення живлення
- Відмова Pi на стенді не впливає на FC

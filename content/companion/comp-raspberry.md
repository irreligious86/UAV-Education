---
id: comp-raspberry
title: "Raspberry Pi + ArduPilot"
level: L3
readingTime: 30 мин
firmware: ArduPilot 4.7 (сверено с 4.7.3)
status: published
added: 2026-11-07
image:
  src: comp-raspberry.webp
  kind: render
  alt: "Одноплатный компьютер на чёрной плате: процессор в центре, ряд контактов по краю, разъёмы USB и сети"
  caption: "Компаньон-компьютер: Linux на борту рядом с полётным контроллером"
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
Raspberry Pi на борту — классический первый companion: Linux, Python, камера, Wi-Fi. Модуль проводит от провода до рабочего сервиса: подключение к телеметрийному порту ArduPilot, настройка UART на Pi, проверка MAVProxy, маршрутизация MAVLink сразу нескольким потребителям, бюджет питания и контроль троттлинга, защита SD-карты от отключения питания и свой скрипт как системный сервис со сторожевым таймером.

## theory
### Подключение
Телеметрийный порт FC (например TELEM2 = `SERIAL2`) ↔ UART Pi: TX → RX, RX → TX, общий GND. Уровни 3.3 В с обеих сторон. На FC:

- `SERIAL2_PROTOCOL = 2` — MAVLink 2;
- `SERIAL2_BAUD = 921` — 921600 бод; для коротких проводов и большого потока телеметрии это норма, для длинных — 57 (57600).

Питание Pi — от отдельного BEC 5 В с запасом по току (Pi 4/5 под нагрузкой — больше ампера), не с порта телеметрии FC.

### UART на Raspberry Pi
По умолчанию UART занят консолью Linux. В `raspi-config` → Interface Options → Serial Port: консоль по serial — **нет**, аппаратный порт — **да**. После перезагрузки порт доступен как `/dev/serial0` — так на Pi 3/4. **На Pi 5** `/dev/serial0` указывает на отладочный разъём (`/dev/ttyAMA10`), а UART на GPIO 14/15 включается строкой `dtoverlay=uart0-pi5` (так в документации Raspberry Pi; встречается и `dtparam=uart0=on`) в `/boot/firmware/config.txt` и называется `/dev/ttyAMA0` — в примерах ниже подставь его. На Pi 3/4 основной UART по умолчанию отдан Bluetooth, а на GPIO остаётся mini-UART, скорость которого «плавает» вместе с частотой ядра: для стабильных 921600 — `enable_uart=1` и `dtoverlay=disable-bt` в `config.txt`.

### Маршрутизация
Один UART, а потребителей несколько: GCS по Wi-Fi, твой скрипт, запись tlog. Решение — маршрутизатор MAVLink: `mavlink-router` или `mavp2p` читает порт и раздаёт по UDP/TCP всем подключённым. Скрипты тогда подключаются к локальному UDP-порту, а не к `/dev/serial0` напрямую, и не мешают друг другу.

{{diagram:mavlink-routing|mavlink-router раздаёт один UART-поток FC нескольким потребителям: GCS, твоим скриптам и логгеру.}}

### Питание: бюджет, а не «какой-нибудь BEC»
Raspberry Pi 5 рассчитан на 5.1 В / 5 А (27 Вт): в простое он берёт около 3 Вт, под полной нагрузкой CPU — 7–8 Вт, сверху камера, USB-модем или Wi-Fi-адаптер. Пример бюджета:

| Потребитель | Мощность | Ток при 5 В |
|---|---|---|
| Pi 5 под нагрузкой | 8 Вт | 1.6 А |
| Камера CSI | 1.5 Вт | 0.3 А |
| USB Wi-Fi / LTE-модем | 2.5 Вт | 0.5 А |
| **Итого** | **12 Вт** | **2.4 А** |

BEC берут с запасом минимум в полтора-два раза (5 А), провод — короткий и толстый: 30 см пары 22 AWG (≈ 53 мОм/м на жилу, туда и обратно ≈ 32 мОм) на 2.4 А теряют ≈ 0.08 В. Пиковые броски (запуск камеры, передача модема) просаживают напряжение сильнее среднего — поэтому у разъёма Pi должно быть не меньше ~4.9 В под нагрузкой.

### Перегрев и просадка видны в цифрах
`vcgencmd get_throttled` возвращает битовую маску: бит 0 — просадка питания сейчас, 1 — частота ограничена, 2 — троттлинг, 3 — мягкий температурный предел; биты 16–19 — то же «было с момента загрузки». `0x0` — всё хорошо, `0x50000` — была просадка питания и троттлинг; `0x50005` — это происходит прямо сейчас. Температура — `vcgencmd measure_temp`; без радиатора и обдува Pi 5 под нагрузкой уходит в троттлинг за минуты, в корпусе дрона без потока воздуха — тем более. Алгоритм зрения, который «вдруг стал медленнее в полёте», — почти всегда здесь.

{{diagram:rpi-throttled-bits|Маска get_throttled по битам: старшая тетрада повторяет младшую как «было с загрузки», поэтому 0x50000 — было, а 0x50005 — происходит сейчас.}}

### Отключение питания без сломанной SD-карты
На дроне питание пропадает без `shutdown` — после краша, при смене батареи. Запись в момент отключения портит файловую систему SD-карты. Два рабочих подхода:
- **Overlay File System** (`raspi-config` → Performance Options → Overlay File System): корень только для чтения, изменения живут в RAM и исчезают после перезагрузки. Система неубиваема, но логи и записи надо писать на отдельный раздел или USB-накопитель. С настройкой, которую пишет `raspi-config`, под overlay попадает и диск из `fstab`, и файлы на нём пропадают так же; как ограничить overlay корнем, показывает шаг 3 в `comp-resilient-linux`.
- **Запись по-взрослому**: логи на отдельный раздел или USB SSD, `f.flush()` + `os.fsync()` для важного, журнал systemd в RAM (`Storage=volatile` в `/etc/systemd/journald.conf`), чтобы он не трепал карту.

### Сервис вместо «запустил руками» — со сторожевым таймером
Скрипт, запущенный из терминала по SSH, умирает вместе с сессией. На борту всё должно стартовать само: `systemd`-юнит с `Restart=always`, логи — в `journalctl`. Если скрипт может не упасть, а зависнуть (сокет, камера, бесконечный цикл), нужен ещё и сторожевой таймер: `Type=notify` и `WatchdogSec=` — systemd перезапускает сервис, если тот перестал сообщать «я жив». Без сообщений от скрипта `WatchdogSec` просто убивает его каждые N секунд — эту ловушку проходят почти все. Рабочий вариант — в практике, шаг 3.

### Время и логи
Pi без RTC и без сети стартует со «старым» временем (сохранённым при прошлом выключении через fake-hwclock, на голой системе — с 1970 года): точного времени после загрузки нет, абсолютные метки до синхронизации бессмысленны. Практично: скрипт при старте пишет пару (`SYSTEM_TIME.time_unix_usec` из MAVLink — время GPS от полётника, и свой `time.monotonic()`) и дальше использует монотонные метки (`TimeUS`-подобный счётчик плюс записанный момент синхронизации); при разборе логи companion сопоставляются с DataFlash полётника по этой паре. На Pi 5 есть разъём батарейки RTC — с ней время переживает отключение питания без сети.

### Место в системе

- **Получает:** MAVLink с телеметрийного порта FC на 921600 (`comp-mavlink`); 5 В от отдельного BEC с запасом по току (`el-power-design`); время GPS через `SYSTEM_TIME`.
- **Отдаёт:** один поток FC нескольким клиентам через mavlink-router (`mav-routing`); уставки своих скриптов автопилоту (`ap-companion`); логи с монотонными метками для сопоставления с DataFlash (`ap-logs`).
- **Если ошибиться здесь:** на Pi 3/4 остался mini-UART → скорость плавает вместе с частотой ядра, стабильных 921600 нет, наземка видит потери пакетов (`mav-routing`). Просадка питания или перегрев → троттлинг, алгоритм зрения «вдруг стал медленнее», задержка контура растёт (`per-edge-ml`).

## practice
> **Паспорт лабораторной**
> - **Цель:** поднять на Raspberry Pi связь с FC через `mavlink-router`, свой systemd-сервис со сторожевым таймером, проверить питание и температуру под нагрузкой и отработать отказ питания Pi
> - **Оборудование и ПО:** Raspberry Pi с UART `/dev/serial0` на 921600, FC на столе, BEC, Python venv `~/uav` (pymavlink, MAVProxy), `mavlink-router`, systemd, `stress-ng`, `vcgencmd`; радиатор или обдув
> - **Исходные данные:** нет; конфигурация `/etc/mavlink-router/main.conf`, скрипт `/opt/uav/telemetry_logger.py` и юнит `uav-telemetry.service` — в тексте шагов 2–3
> - **Шаги:** 1–3 — стол (порт, маршрутизатор, сервис со сторожевым таймером); 4 — стол под нагрузкой (питание и температура); 5 — стол без пропов (10 отключений питания Pi подряд)
> - **Ожидаемый результат:** heartbeat через маршрутизатор у нескольких клиентов; `Watchdog timeout` в журнале и перезапуск; бюджет питания; таблица температуры и `get_throttled` раз в 10 с; итог 10 отключений
> - **Критерии зачёта:** GCS на 14550 и скрипт на 14551 или 5760 одновременно; `Watchdog timeout` через 10 с после `kill -STOP`; у разъёма Pi не меньше ~4.9 В; `0x0` в `get_throttled`; 10 отключений без ручного вмешательства; полностью — в «Самопроверке» в конце
> - **Типичные ошибки:** сервис перезапускается без ошибок в логе — `WatchdogSec` задан, а скрипт не шлёт `WATCHDOG=1`; второй скрипт не открывает порт — `/dev/serial0` занят первым; алгоритм на борту медленнее — троттлинг по температуре или просадке питания
> - **Безопасность:** `arm throttle` на столе — только без пропов; Pi на BEC от полётной батареи — пропеллеры сняты на весь тест; `TcpServerPort=5760` открыт всей Wi-Fi: пароль на Wi-Fi, `TcpServerPort=0` при работе только через 14551, перед полётом проверить `ss -tn`

### Шаг 1. Порт и проверка
```
sudo raspi-config        # Interface Options -> Serial Port: login shell NO, hardware YES
sudo reboot
python3 -m venv ~/uav && . ~/uav/bin/activate && pip install pymavlink MAVProxy
mavproxy.py --master=/dev/serial0 --baudrate 921600
```

**Куда это вводить.** В терминал на самом Raspberry Pi: с клавиатурой и монитором или с ноутбука по SSH. Набирай строки по одной; текст после `#` — комментарий. `raspi-config` открывает меню: в Interface Options → Serial Port ответь No на вопрос про login shell и Yes на вопрос про аппаратный порт, это освобождает UART для полётного контроллера. `sudo reboot` перезагружает Pi, поэтому сеанс SSH обрывается, и ты подключаешься снова. Третья строка создаёт виртуальное окружение в `~/uav`, переключает на него этот терминал и ставит туда pymavlink и MAVProxy; в каждом новом терминале сначала снова набери `. ~/uav/bin/activate`. Последняя строка запускает MAVProxy на UART со скоростью 921600 бод, и телеметрийный порт полётного контроллера должен быть настроен на ту же скорость. Ctrl+C останавливает MAVProxy.

С Bookworm `pip` вне виртуального окружения пакеты не ставит (`externally-managed-environment`), поэтому — venv `~/uav`. Увидел heartbeat и параметры — связь есть. Команду `arm throttle` на столе давать только без пропов.

### Шаг 2. Маршрутизатор
Пример конфигурации `mavlink-router` (`/etc/mavlink-router/main.conf`):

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

**Что это за блок.** Файл настроек, а не команды. `mavlink-router` собирают из исходников по инструкции в его репозитории (см. ссылки в конце урока), и шаг установки заодно кладёт на место юнит `mavlink-router.service`; сервис читает этот файл при запуске. Создай для него папку и сам файл командами `sudo mkdir -p /etc/mavlink-router` и `sudo nano /etc/mavlink-router/main.conf`, вставь блок и сохрани. `[UartEndpoint fc]` — это порт полётного контроллера. `[UdpEndpoint gcs]` отправляет поток на ноутбук с GCS: вместо 192.168.4.20 поставь адрес этого ноутбука в своей сети. `[UdpEndpoint local]` — порт для скриптов на самом Pi. Потом набери `sudo systemctl enable --now mavlink-router`, а после каждой правки файла `sudo systemctl restart mavlink-router`. Сначала закрой MAVProxy из шага 1: держать `/dev/serial0` может только одна программа.

GCS на ноутбуке получает поток на 14550, локальные скрипты подключаются к `udpout:127.0.0.1:14551` или `tcp:127.0.0.1:5760`. `TcpServerPort=5760` слушает на всех сетевых интерфейсах Pi, а не только на 127.0.0.1: любое устройство в той же Wi-Fi может подключиться как вторая GCS и командовать аппаратом. Защити Wi-Fi паролем, поставь `TcpServerPort=0`, если локальные скрипты используют только 14551, и перед каждым полётом проверь `ss -tn`, что подключены только ожидаемые клиенты.

### Шаг 3. Свой сервис со сторожевым таймером
`/opt/uav/telemetry_logger.py` — пишет позицию и батарею в CSV и раз в цикл сообщает systemd, что жив:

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

**Что это за блок.** Программа, которую будет запускать сервис из этого шага; руками ты её не запускаешь. Создай папку и файл командами `sudo mkdir -p /opt/uav` и `sudo nano /opt/uav/telemetry_logger.py`, вставь блок и сохрани. Скрипт использует pymavlink из окружения `~/uav` из шага 1. Он подключается к роутеру по TCP-порту 5760, ждёт первый heartbeat и сообщает systemd `READY=1`. Потом в цикле он ждёт до 1 с сообщение о позиции или батарее, дописывает его строкой в `/var/log/uav/telemetry.csv` и отправляет `WATCHDOG=1`, то есть «я жив». Если цикл зависнет, эти сообщения прекратятся, и systemd это заметит. ArduCopter отправляет позицию и батарею только после того, как их кто-то запросил, а GCS запрашивает их при подключении. Если без GCS файл остаётся пустым, поставь на полётнике `MAV3_POSITION` и `MAV3_EXTRA3` равными 2 (Гц; откуда берутся номера, объясняет `comp-mavlink`).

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

**Что это за блок.** Юнит-файл: описание, из которого systemd узнаёт, как запускать скрипт и что делать, когда он остановился. Создай его командой `sudo nano /etc/systemd/system/uav-telemetry.service`. `After=` и `Requires=` запускают сервис только вместе с роутером. `Type=notify` заставляет systemd ждать `READY=1` от скрипта, `WatchdogSec=10` перезапускает его, если `WATCHDOG=1` не приходил 10 с, а `Restart=always` с `RestartSec=2` возвращает его через 2 с после любого выхода. `ExecStart=` — это Python из виртуального окружения и следом путь к скрипту. Перед сохранением поставь своё имя пользователя на Pi вместо `pilot` в обоих местах: в `User=` и в пути `ExecStart=`.

```
sudo systemctl daemon-reload
sudo systemctl enable --now uav-telemetry
journalctl -u uav-telemetry -f
```

**Куда это вводить.** В терминал на Pi, по одной строке. `daemon-reload` заставляет systemd прочитать новый юнит-файл, `enable --now` запускает сервис сразу и при каждой загрузке, а `journalctl -u uav-telemetry -f` показывает его журнал по мере роста; Ctrl+C закрывает журнал, а сервис продолжает работать. После этого `systemctl status uav-telemetry` должен показывать `active (running)`. До `enable --now` полётный контроллер должен быть включён и подключён: скрипт сообщает о готовности только после первого heartbeat, поэтому без него команда как будто зависает, а потом завершается ошибкой.

`pilot` — условное имя: с 2022 года в Raspberry Pi OS нет пользователя `pi` по умолчанию, подставь в `User=` и в путь `ExecStart=` пользователя, созданного в Raspberry Pi Imager. `LogsDirectory=uav` — systemd сам создаёт `/var/log/uav` с владельцем этого пользователя; без этого скрипт без прав root не сможет создать каталог в `/var/log`, и сервис уйдёт в цикл перезапусков. Проверка сторожевого таймера: `sudo kill -STOP $(systemctl show -p MainPID --value uav-telemetry)` замораживает процесс — через 10 с в журнале будет `Watchdog timeout`, и systemd перезапустит сервис.

### Шаг 4. Питание и температура под нагрузкой
Нагрузить CPU (`stress-ng --cpu 4 --timeout 300s` или свой алгоритм зрения) и раз в 10 с записывать `vcgencmd measure_temp` и `vcgencmd get_throttled`. Записать: через сколько секунд начался троттлинг (если начался), была ли просадка питания. Повторить с радиатором или обдувом и с другим BEC. Если Pi питается от BEC аппарата на полётной батарее — пропеллеры сняты на весь тест.

**Как это сделать.** `stress-ng` — программа, которая нарочно нагружает процессор. Установи её один раз командой `sudo apt install stress-ng`; `--cpu 4` нагружает четыре ядра, а `--timeout 300s` останавливает её через пять минут. Она занимает свой терминал, поэтому открой второе окно SSH и набери там `watch -n 10 'vcgencmd measure_temp; vcgencmd get_throttled'`: это повторяет обе команды каждые 10 секунд, а Ctrl+C заканчивает. Записывай каждую пару чисел в таблицу вместе со временем. `throttled=0x0` значит, что всё в порядке; что значат другие значения, сказано в теории выше.

### Шаг 5. Отработать отказ
Выдерни питание Pi на стенде (FC на столе без пропов): FC продолжает работать, GCS теряет поток, после включения Pi сервис поднимается сам. Повторить 10 раз подряд: система загружается каждый раз? С Overlay File System — повторить ещё раз и убедиться, что логи пишутся туда, где переживают перезагрузку. Это и есть граница ответственности из вводного модуля.

Самопроверка: лабораторная выполнена, когда MAVLink идёт через маршрутизатор нескольким клиентам одновременно (GCS на 14550 и локальный скрипт на 14551 или 5760), после `kill -STOP` в журнале через 10 с появляется `Watchdog timeout` и сервис поднимается сам, бюджет питания посчитан по образцу таблицы из теории (BEC с запасом минимум в полтора-два раза, у разъёма Pi не меньше ~4.9 В под нагрузкой), под нагрузкой раз в 10 с записаны температура и `get_throttled` (`0x0` — всё хорошо; `0x50000` — были просадка питания и троттлинг: меняй BEC, провод или охлаждение и повторяй прогон), 10 отключений питания пережиты без ручного вмешательства — сервис каждый раз стартует сам.

## diagnostics
- **Симптом:** MAVProxy не видит heartbeat
  - Возможная причина: консоль Linux держит порт, не та скорость, перепутаны TX/RX.
  - Что сделать: `raspi-config`, сравнить `SERIAL2_BAUD`, проверить провода.
- **Симптом:** мусор в данных на 921600
  - Возможная причина: длинные провода, помехи, плохой GND.
  - Что сделать: укоротить, экранировать или снизить до 57600.
- **Симптом:** второй скрипт не может открыть порт
  - Возможная причина: `/dev/serial0` занят первым.
  - Что сделать: маршрутизатор MAVLink, клиенты по UDP/TCP.
- **Симптом:** Pi перезагружается на газу
  - Возможная причина: слабое питание.
  - Что сделать: BEC с запасом, конденсатор, отдельная линия от силовой шины.
- **Симптом:** мусор или нет данных на `/dev/serial0`
  - Возможная причина: консоль на UART, mini-UART с плавающей скоростью, Bluetooth на том же порту.
  - Что сделать: `raspi-config` (консоль выкл, UART вкл), `disable-bt`, 921600 только на полном UART.
- **Симптом:** сервис перезапускается каждые несколько секунд без ошибок в логе
  - Возможная причина: `WatchdogSec` задан, а скрипт не шлёт `WATCHDOG=1` (или юнит не `Type=notify`).
  - Что сделать: `sd_notify` в главном цикле или убрать `WatchdogSec`.
- **Симптом:** алгоритм на борту медленнее, чем на столе
  - Возможная причина: троттлинг по температуре или просадке питания.
  - Что сделать: `vcgencmd get_throttled`, радиатор и обдув, BEC с запасом.
- **Симптом:** после жёсткого отключения Pi не загружается
  - Возможная причина: повреждена файловая система SD-карты.
  - Что сделать: Overlay File System или логи на отдельный носитель, `Storage=volatile` для журнала.
- **Симптом:** скрипт работает по SSH и «умирает» после отключения
  - Возможная причина: не сервис.
  - Что сделать: systemd-юнит с Restart=always.

## references
- Communicating with Raspberry Pi via MAVLink — ArduPilot Dev | https://ardupilot.org/dev/docs/raspberry-pi-via-mavlink.html | primary | A
- Raspberry Pi — Configuration (UART, vcgencmd, power supply) | https://www.raspberrypi.com/documentation/computers/config_txt.html | primary | A
- systemd.service — Type=notify, WatchdogSec | https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html | primary | A
- mavlink-router — source code (GitHub) | https://github.com/mavlink-router/mavlink-router | primary | A
- mavp2p — source code (GitHub) | https://github.com/bluenviron/mavp2p | primary | A
- MAVProxy — Documentation | https://ardupilot.org/mavproxy/ | primary | A

## checklist
- Консоль Linux снята с UART, порт `/dev/serial0` доступен
- `SERIAL2_PROTOCOL`/`SERIAL2_BAUD` совпадают с настройкой Pi
- Pi питается от отдельного BEC
- Маршрутизатор раздаёт MAVLink нескольким клиентам
- Скрипт запущен как `systemd`-сервис с автоперезапуском и сторожевым таймером
- Бюджет питания посчитан, троттлинг проверен под нагрузкой
- Файловая система переживает отключение питания
- Отказ Pi в стенде не влияет на FC

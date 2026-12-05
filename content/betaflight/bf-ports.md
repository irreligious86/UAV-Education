---
id: bf-ports
title: "Порты и приёмник: настройка UART и подключение RC-линка"
level: L1
readingTime: "30 мин"
firmware: Betaflight 2025.12 (сверено с 2025.12.5)
status: published
added: 2026-03-23
tags:
  - ports
  - UART
  - receiver
  - Serial RX
  - wiring
references:
  - title: "Ports Tab — Betaflight Documentation"
    url: "https://www.betaflight.com/docs/wiki/app/ports-tab"
    tier: primary
    stack: betaflight
  - title: "Serial (UART) configuration — Betaflight Documentation"
    url: "https://betaflight.com/docs/wiki/guides/current/Serial"
    tier: primary
    stack: betaflight
  - title: "Betaflight Setup Guide — receiver and ports"
    url: "https://betaflight.com/docs/wiki/getting-started/setup-guide"
    tier: primary
    stack: betaflight
  - title: "ExpressLRS — Configuring the flight controller"
    url: "https://www.expresslrs.org/quick-start/receivers/configuring-fc/"
    tier: primary
    stack: betaflight
  - title: "Connecting EZ ID to Betaflight for GPS Passthrough — Flite Test"
    url: "https://www.flitetest.com/articles/connecting-ez-id-to-betaflight-for-gps-passthrough"
    tier: secondary
    stack: betaflight
related:
  - bf-intro
  - bf-modes-osd
next:
  - bf-modes-osd
---

## summary

**UART** — основа подключения приёмника, GPS, телеметрии, VTX и др. к полётному контроллеру в Betaflight. От вкладки **Ports** зависит, дойдёт ли управление до прошивки.

**В статье:**

- как читать **распиновку** и не занять порт под USB;
- **распайка** под SBUS, CRSF/ELRS, FPort, IBUS, Spektrum;
- **Serial Rx** во вкладке **Ports** + выбор протокола во вкладке **Receiver**;
- типичные сбои (**MSP**, лимиты, F4/SBUS).

## theory

### Что такое UART и зачем настройка портов

**UART** — последовательный интерфейс: пара **TX** (передача) и **RX** (приём). Во вкладке **Ports** каждому физическому UART назначают роль: **Serial Rx**, **GPS**, телеметрия, **MSP** и т.д.

**Правило:** на одном UART в один момент — **одна основная роль** для потока данных. Совмещение, например, **Serial Rx** и **Telemetry Output** на одном порту без понимания протокола часто даёт конфликт и «ломает» сохранение настроек.

### Типы приёмников и распайка

Протокол задаёт и проводку, и пункт **Serial Receiver Provider** в конфигураторе.

- **SBUS** (FrSky, Futaba, часть DJI) — в BF: **SBUS**. Сигнал с приёмника → **RX** выбранного UART (не на TX).
- **CRSF** (TBS Crossfire, **ExpressLRS**) — в BF: **CRSF**. Для serial-приёмника ELRS переход с 3.x на 4.x в портах ничего не меняет (тот же CRSF, 420000 бод); встроенный SPI-приёмник ELRS порта не занимает, но под 2025.12 остаётся на ELRS 3 и с модулем на 4.x не связывается (link-elrs). **RX приёмника → TX FC**, **TX приёмника → RX FC** (классическое перекрёстное соединение для полного дуплекса).
- **FPort** (FrSky) — **FrSky FPort**; один провод, инверсия/пин зависят от платы и версии — сверяйтесь с мануалом FC.
- **IBUS** (FlySky, Turnigy) — **IBUS**, сигнал → **RX**.
- **Spektrum DSM** — **SPEKTRUM1024** / **SPEKTRUM2048**, сигнальный провод по документации приёмника.

**F4 и SBUS:** на части плат **нет** аппаратного инвертора под инвертированный SBUS — используйте выделенный пин **SBUS** на FC или другой протокол — для новой сборки **CRSF** (ELRS): он не инвертирован и полнодуплексный (`link-protocols`, «новые сборки — CRSF»); FPort — только если приёмник FrSky уже есть, и у него та же зависимость инверсии от платы; иначе понадобится внешний инвертор.

### Betaflight 4.4+ и Cloud Build

С **4.4.0** при сборке через **Cloud Build** в прошивку попадают только выбранные **протоколы приёмника**. По умолчанию в Firmware Flasher отмечен только **CRSF**; **SBUS** и **GHST** тоже нужно выбрать вручную. **IBUS**, **Spektrum** и др. нужно **явно отметить** при сборке — иначе приёмник «молчит» при любой распайке. Отдельный случай — приёмник ELRS, распаянный на плате по SPI (вуп-AIO): UART ему не нужен, а его код живёт в прошивке Betaflight. В 2025.12 это ELRS 3 (`ELRS_OTA_VERSION_ID 3`), поэтому с передатчиком на ELRS 4 такая плата не свяжется; поддержка ELRS 4 для SPI-приёмников появляется только в 2026.6. Выходы: передатчик на 3.x для этой модели или отдельный приёмник на UART (link-elrs).

### Ограничения MSP

**MSP** нужен конфигуратору и части устройств. Ограничение: одновременно **не более трёх** UART с включённым **MSP**; с четвёртым конфигурация портов считается невалидной и при загрузке **вся** сбрасывается к умолчаниям. Проверку делает `isSerialConfigValid()` в `io/serial.c` (одинаково в 4.5 и 2025.12.5): в счёт трёх входит и USB VCP, на котором MSP обязателен; делить порт MSP может только с телеметрией, Blackbox или VTX (MSP + Displayport), а любая другая пара функций на одном порту — кроме нескольких пар с Serial RX (например, SBUS-приёмник на RX-линии и телеметрия FrSky Hub, LTM или MAVLink на TX-линии) — тоже делает конфигурацию невалидной. Невалиден и порт с одним битом VTX_MSP без MSP: эта функция допускается только в паре (`bitCount == 1` в той же функции).

{{diagram:bf-serial-valid-tree|Проверка портов при загрузке: больше трёх портов с MSP или недопустимая пара функций на одном порту — и вся конфигурация портов сбрасывается к умолчаниям.}}

**Совет:** соединение с ПК по **USB** обычно занимает отдельный канал; не переназначайте его под приёмник, не понимая схемы платы.

### Команда `serial`: что хранится на самом деле
Вкладка Ports — обёртка над `serial <id> <маска функций> <msp baud> <gps baud> <telemetry baud> <blackbox baud>`: идентификатор порта (в 2025.12 — имя: `UART1`, `UART3`, `VCP`, `SOFT1`…; `diff` пишет имена, например `serial UART3 64 …`. В 4.5 — номер: 0 = UART1, 1 = UART2, … 20 = VCP/USB, 30+ = SoftSerial; номера 2025.12 тоже принимает), битовая маска функций (MSP = 1, GPS = 2, … Serial RX = 64, Blackbox = 128, ESC Sensor, SmartAudio, Tramp, MSP DisplayPort — свои биты; точные значения — перечисление `serialPortFunction_e` в `src/main/io/serial.h`), и скорости. Поэтому `diff all` содержит строки вроде `serial UART3 64 115200 57600 0 115200` (в 4.5 — `serial 2 64 115200 57600 0 115200`) — UART3 = Serial RX. Читать их полезно при переносе конфигов между платами: номера UART у разных плат разные.

Биты маски функций (`serialPortFunction_e`, `src/main/io/serial.h`; одинаковы в 4.5 и 2025.12, кроме добавленного в 2025.12 бита 262144 — GIMBAL, последовательный подвес); маска порта — сумма битов его функций:

| Бит | Функция (подпись во вкладке Ports) | Бит | Функция (подпись во вкладке Ports) |
|---|---|---|---|
| 1 | MSP | 1024 | ESC Sensor (ESC) |
| 2 | GPS | 2048 | SmartAudio (VTX (TBS SmartAudio)) |
| 4 | телеметрия FrSky Hub (FrSky) | 4096 | телеметрия IBUS (iBUS) |
| 8 | телеметрия HoTT (HoTT) | 8192 | IRC Tramp (VTX (IRC Tramp)) |
| 16 | телеметрия LTM (LTM) | 16384 | RunCam Device Protocol (Camera (RunCam Protocol)) |
| 32 | телеметрия SmartPort (SmartPort) | 32768 | лидар TF (Benewake LIDAR) |
| 64 | Serial RX (Serial Rx) | 65536 | FrSky OSD (OSD (FrSky Protocol)) |
| 128 | Blackbox (Blackbox logging) | 131072 | VTX_MSP (VTX (MSP + Displayport)) |
| 512 | телеметрия MAVLink (MAVLink) | | |

Примеры (в записи 2025.12; в 4.5 вместо имён номера 1, 0 и 2): `serial UART2 64 …` — приёмник; `serial UART1 131073 115200 …` — HD-система (DJI/Walksnail/HDZero): 131073 = MSP (1) + VTX_MSP (131072), один бит 131072 без MSP не даёт OSD (bf-hd-osd-video); `serial UART3 2048 …` — SmartAudio. Бит 256 не занят. CRSF-телеметрия отдельного бита не имеет: она идёт по порту Serial RX при `feature TELEMETRY`.

### Параметры приёмника, которые лежат не на вкладке Ports
- `serialrx_inverted` (по умолчанию OFF) меняет полярность **относительно стандарта протокола**: для SBUS (по стандарту инвертированного) ON = обычный неинвертированный сигнал, для CRSF/FPort ON = инвертированный (`rx/sbus.c`, `rx/fport.c`, `rx/crsf.c`). На F7, H7 и G4 инверсию делает сам UART, на F4 — только аппаратный инвертор платы (ресурс `INVERTER`), если он есть на этом UART; без него SBUS на F4 — на пад с пометкой SBUS.
- `serialrx_halfduplex` — приём и передача по одному проводу TX-пада (FPort, SRXL2). Умолчание зависит от сборки (`pg/rx.c`): ON, если в прошивке есть FPort или SRXL2, но не весь набор CRSF, GHST, IBUS, SBUS, Spektrum, XBUS; иначе OFF. После Cloud Build проверь `get serialrx_halfduplex`.
- `crsf_use_negotiated_baud` (по умолчанию OFF): CRSF стартует на 420000 бод (`CRSF_BAUDRATE`); при ON FC принимает от приёмника команду смены скорости (CRSF v3) и стартует на последней согласованной скорости из persistent-области (`getCrsfCachedBaudrate()` в `telemetry/crsf.c`; если там ничего нет — снова 420000). Для ELRS — OFF: приёмник ELRS 4.1.0 команду смены скорости не посылает (подкоманды 0x70 нет ни в `src/include/crsf_protocol.h`, ни в `src/lib/CrsfProtocol`), скорость его UART задаёт опция прошивки приёмника `uart_baud` (`rx_main.cpp`). ON — только с приёмником, который такую команду присылает.

### Настройка с телефона
Со стороны FC это обычный MSP на UART: свободный порт с функцией MSP (бит 1, 115200), не больше трёх MSP-портов. Со стороны приложения — по документации Betaflight App (2025.12.1+): веб-версия подключается по Bluetooth к платам со встроенным BLE (поддерживаемым приложением SpeedyBee и некоторым другим), нативное приложение для Android — по USB OTG и по Wi-Fi через приёмник ELRS (TCP). Внешний мост UART ↔ Bluetooth/Wi-Fi (HC-05, ESP32) работает только с тем приложением, которое умеет к нему подключиться. Сохранять конфиг с телефона так же: в конце `diff all` в файл.

### Функции по портам: совместимость
| Функция | Провода | Может делить порт с | Замечания |
|---|---|---|---|
| Serial RX (CRSF) | TX+RX | ни с чем | полный дуплекс, телеметрия в том же порту |
| Serial RX (SBUS) | RX | — | инвертор на F4 |
| GPS | TX+RX | — | 57600 (умолчание; на 115200 по документации бывают потери кадров, `bf-gps-setup`), UBX; `gps_auto_config` |
| MSP (конфигуратор/компьютер) | TX+RX | — | ≤ 3 портов с MSP |
| MSP DisplayPort (HD OSD) | TX+RX | — | 115200, VTX-настройки через тот же порт |
| ESC Sensor (телеметрия ESC) | RX | — | один общий провод от всех ESC |
| VTX SmartAudio / Tramp | TX | — | один провод; SA 4800 бод |
| Telemetry (SmartPort/MAVLink/LTM) | TX (или TX+RX) | — | для пульта/наземки |
| Blackbox (внешний логгер OpenLog) | TX | — | редко |
| SoftSerial | любые 2 ноги | — | до 19200 (прошивка ограничивает), MSP и Serial RX на нём запрещены |
Нет ресурсов на всё? `resource serial_tx 11 A09`/`resource serial_rx 11 A10` — softserial на свободных падах (LED, PPM), с оговоркой по CPU.

### Разобранный пример: распределить 5 устройств по 4 UART на F405
Устройства: ELRS (CRSF), GPS, цифровой VTX (DisplayPort), ESC-телеметрия, SmartAudio-VTX — нет: цифровой и аналоговый VTX одновременно не бывает; пусть аналоговый VTX со SmartAudio + камера с RunCam-протоколом. UART1 — CRSF (не SBUS-порт нужен), UART2 — GPS, UART3 — SmartAudio (TX-пин), UART4 — ESC Sensor (RX-пин), RunCam Device — на SoftSerial 11 по LED-паду. Правило: сначала полнодуплексные (CRSF, GPS, DisplayPort), потом однопроводные, потом softserial для некритичного.

{{diagram:bf-uart-plan|Разобранный пример: пять устройств на четырёх UART F405 — сначала полнодуплексные, потом однопроводные, потом softserial.}}

### Место в системе

- **Получает:** физические UART платы и их распиновку (`f-fc-sensors`); протокол и полярность сигнала приёмника (`link-protocols`); набор протоколов, включённых в сборку (`bf-custom`).
- **Отдаёт:** RC-кадры — прошивке (`bf-rates-rc`); порты для GPS (`bf-gps-setup`), HD OSD и VTX (`bf-hd-osd-video`); строки `serial` — в `diff all` (`bf-cli`).
- **Если ошибиться здесь:** MSP включён на четвёртом UART → при загрузке вся конфигурация портов сбрасывается к умолчаниям, приёмник пропадает, арм запрещён флагом `RXLOSS` (`bf-arming-safety`). SBUS подан на UART платы F4 без инвертора → вместо кадров мусор, каналов нет; электрика сигнала разобрана в `link-protocols`.

## practice

### Шаг 1. Идентификация UART на FC

1. Найдите **распиновку** (шёлк на плате или сайт производителя).
2. UART подписаны как **UART1…** или **RX1/TX1** и соответствуют строкам во вкладке **Ports**.

**Совет:** **USB** на STM32-платах — отдельный виртуальный порт (строка USB VCP в Ports), а не UART1; исключение — редкие платы с внешним USB-UART мостом — этот порт не выбирайте под приёмник без чтения схемы.

### Шаг 2. Физическое подключение приёмника

1. **Обесточить** FC перед пайкой/вставкой в разъём.
2. Для приёмника взять **свободный** UART (часто удобно оставить канал USB как есть и занять **UART2/UART3**).
3. Распаять по таблице выше (**SBUS → RX**, **CRSF → перекрёстно** и т.д.).
4. Проверить **пайку**, отсутствие **КЗ** между соседними пинами.

### Шаг 3. Вкладка Ports

1. Подключить FC по **USB**, открыть **Betaflight App** (для 4.5 — Configurator 10.10).
2. **Ports** — найти строку **UART**, куда идёт приёмник.
3. **Не отключать MSP** на том UART, который одновременно нужен для связи с ПК (см. мануал платы).
4. Включить только **Serial Rx** на выбранном UART; **остальные функции** на том же UART — выключить (**MSP**, лишняя телеметрия и т.д., если они конфликтуют с вашей схемой).
5. **Save and Reboot**.

**Упражнение без железа: маски `serial`.** Часть А. Запишите маску функций для каждого порта из разобранного примера (F405, пять устройств): UART1 — приёмник CRSF, UART2 — GPS, UART3 — SmartAudio, UART4 — ESC Sensor, SoftSerial — RunCam Device Protocol, USB VCP — MSP. Отдельно — маску порта HD-системы (MSP + VTX) и порта внешнего логгера Blackbox.

Часть Б. Расшифруйте маски в таблице, посчитайте порты с MSP и найдите все нарушения (учебный пример, собран вручную; скорости опущены). Затем запишите исправленные маски, зная, что физически подключено: к UART1 — Bluetooth-мост для настройки с телефона, к UART2 — приёмник ELRS, к UART3 — GPS, к UART4 — провод телеметрии ESC, UART5 пуст, к UART6 — HD-система с OSD; аналогового VTX на аппарате нет.

| Строка `diff` | Маска |
|---|---|
| `serial VCP …` | 1 |
| `serial UART1 …` | 1 |
| `serial UART2 …` | 64 |
| `serial UART3 …` | 2050 |
| `serial UART4 …` | 1025 |
| `serial UART5 …` | 1 |
| `serial UART6 …` | 131072 |

### Шаг 4. Протокол приёмника (вкладка Receiver)

1. После перезагрузки — вкладка **Receiver**.
2. **Receiver Mode:** **Serial (via UART)** (как в подсказке конфигуратора).
3. **Serial Receiver Provider** — строго под железо:

   - TBS Crossfire / **ELRS** → **CRSF**
   - FrSky **SBUS** → **SBUS**
   - FrSky **FPort** → **FrSky FPort**
   - FlySky / Turnigy → **IBUS**
   - Spektrum → **SPEKTRUM1024** / **SPEKTRUM2048**

4. **Save and Reboot**.

### Шаг 5. Проверка Receiver

1. Приёмник **связан** с пультом (индикация по инструкции).
2. Вкладка **Receiver** — движение стиков и тумблеров **двигает ползунки** каналов.
3. Диапазон типично **~1000–2000**, центр **~1500**.

### Шаг 6. Дополнительно

- Ползунки «не те» каналы — **Channel Map** (**AETR**, **TAER** …) на **Receiver**.
- Края диапазона кривые — **endpoints** на пульте или `rxrange` в **CLI**.
- **Телеметрия на пульт** (CRSF/ELRS): обычно идёт тем же UART, что управление; при необходимости проверьте опции **Telemetry** в **Configuration** для вашей связки.

Самопроверка: лабораторная выполнена, когда:
- часть А: UART1 = 64, UART2 = 2, UART3 = 2048, UART4 = 1024, SoftSerial = 16384, VCP = 1; HD-система = 131073; логгер Blackbox = 128;
- часть Б, расшифровка: 2050 = 2 + 2048 (GPS + SmartAudio), 1025 = 1 + 1024 (MSP + ESC Sensor), 131072 — один бит VTX без MSP;
- часть Б, счёт: портов с MSP четыре (VCP, UART1, UART4, UART5) при пределе три;
- найдены ровно четыре нарушения, и записано, чем кончится загрузка с такой конфигурацией (эталон ниже);
- исправленные маски: VCP = 1, UART1 = 1, UART2 = 64, UART3 = 2, UART4 = 1024, UART5 = 0, UART6 = 131073; портов с MSP стало три (VCP, UART1, UART6);
- на железе (если оно есть): после шагов 3–5 `diff all` содержит по одной строке `serial` на занятый порт, и каждая маска расшифровывается в ту функцию, которая реально припаяна.

**Эталон для самопроверки.** Четыре нарушения: (1) четыре порта с MSP вместо максимум трёх; (2) UART3 — две функции разных устройств на одном порту (GPS и SmartAudio); (3) UART4 — MSP вместе с ESC Sensor, а MSP делит порт только с телеметрией, Blackbox или VTX; (4) UART6 — бит 131072 без MSP: OSD не будет. Итог: конфигурация портов невалидна и при загрузке вся сбрасывается к умолчаниям — приёмник пропадает, арм запрещён флагом `RXLOSS`. Частые неверные ответы: «портов с MSP три, предел не превышен» — не посчитан VCP; маска HD-системы записана как 131072 — забыт бит MSP (1); 2050 прочитана как одна функция — маска порта всегда раскладывается на степени двойки из таблицы, и каждое слагаемое — отдельная функция; в части А для CRSF добавлен бит телеметрии — у CRSF его нет, телеметрия идёт по порту Serial RX при `feature TELEMETRY`.

## diagnostics

- **Симптом:** После сохранения портов и перезагрузки настройки «откатились».
  - Возможная причина: конфликт функций на одном UART (**Serial Rx** + лишний **MSP** и т.п.) или лимит **MSP** на трёх портах.
  - Что сделать: во вкладке **Ports** оставить на UART приёмника только нужное; убедиться, что не больше трёх портов с **MSP**; сохранить и перезагрузить.

- **Симптом:** В **Receiver** ползунки не двигаются, приёмник в линке.
  - Возможная причина: **Serial Rx** не на том UART; неверный **Provider**; прошивка без нужного протокола (**Cloud Build**).
  - Что сделать: проверить **Ports** и **Configuration**; для BF **4.4+** пересобрать прошивку с нужным протоколом приёмника.

- **Симптом:** CRSF/ELRS работает, на пульте нет телеметрии.
  - Возможная причина: выключена телеметрия в настройках связки или не **CRSF** как провайдер.
  - Что сделать: **Serial Receiver Provider = CRSF**; включить телеметрию по мануалу ELRS/пульта.

- **Симптом:** SBUS на F4 не заводится.
  - Возможная причина: нет инвертора, сигнал идёт не на пин **SBUS** / не тот UART.
  - Что сделать: пин **SBUS** на плате, смена протокола на CRSF (или FPort для приёмника FrSky), внешний инвертор.

- **Симптом:** Ползунки двигаются, но не укладываются в 1000–2000.
  - Возможная причина: **endpoints** на пульте; не настроен `rxrange`.
  - Что сделать: выставить ход на пульте; при необходимости **`rxrange`** в CLI.

- **Симптом:** После настроек GPS passthrough «пропадают» MSP-настройки.
  - Возможная причина: превышен лимит **трёх** портов с **MSP**.
  - Что сделать: отключить **MSP** там, где не нужен; оставить не более трёх UART с MSP.
- **Симптом:** после сохранения Ports конфигуратор «отваливается»
  - Возможная причина: отключён MSP на порту USB/VCP или включён MSP на 4-м порту.
  - Что сделать: подключение через другой порт/DFU, `serial VCP 1 115200 …` (в 4.5 — `serial 20 1 115200 …`) для VCP.
- **Симптом:** ESC Sensor не даёт телеметрию
  - Возможная причина: провод на TX вместо RX, ESC без телеметрии, не включён `esc_sensor`.
  - Что сделать: RX-пин, прошивка ESC, `feature ESC_SENSOR` в CLI (или bidirectional DShot как альтернатива для RPM).

## references

- Ports Tab — Betaflight Documentation | https://www.betaflight.com/docs/wiki/app/ports-tab | primary | A
- Serial (UART) configuration — Betaflight Documentation | https://betaflight.com/docs/wiki/guides/current/Serial | primary | A
- Betaflight Setup Guide — receiver and ports | https://betaflight.com/docs/wiki/getting-started/setup-guide | primary | A
- ExpressLRS — Configuring the flight controller | https://www.expresslrs.org/quick-start/receivers/configuring-fc/ | primary | A
- Connecting EZ ID to Betaflight for GPS Passthrough — Flite Test | https://www.flitetest.com/articles/connecting-ez-id-to-betaflight-for-gps-passthrough | secondary | B

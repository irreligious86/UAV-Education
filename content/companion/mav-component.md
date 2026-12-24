---
id: mav-component
title: "Свой компонент MAVLink: датчик, параметры, сообщения"
level: L3
readingTime: 45 мин
firmware: ArduPilot 4.7 (сверено с 4.7.3) · PX4 1.18 (сверено с v1.18.0) · MAVLink 2
status: published
added: 2026-11-08
tags:
  - MAVLink
  - компонент
  - DISTANCE_SENSOR
  - ESP32
  - параметры
related:
  - mav-routing
  - comp-esp32
  - est-alt-sources
next:
  - mav-sdk
source: i18n/en/content/companion/mav-component.md
source_hash: f0323ea652e3
---

## summary
До сих пор companion был клиентом: читал телеметрию и слал команды. Здесь он становится **участником системы** — компонентом со своим compid, heartbeat, параметрами и сообщениями, которые автопилот использует как данные датчика. Это путь, которым к ArduPilot и PX4 подключаются дальномеры, датчики препятствий, внешняя навигация, гимбалы и полезная нагрузка. Модуль разбирает обязанности компонента (heartbeat, ответы на запросы, параметры), сообщения датчиков (`DISTANCE_SENSOR`, `OBSTACLE_DISTANCE`, `ODOMETRY`/`VISION_POSITION_ESTIMATE`), отладочные (`NAMED_VALUE_*`, `DEBUG_VECT`), и две реализации: Python на companion и C на ESP32. Лабораторная: виртуальный дальномер, который ArduPilot SITL принимает как `RNGFND1`, затем тот же компонент на ESP32.

## theory
### Что делает компонент «правильным»
1. **Heartbeat** 1 Гц со своим `MAV_TYPE` (для датчика — `MAV_TYPE_GENERIC` или специфичный), `MAV_AUTOPILOT_INVALID` (не автопилот!), sysid своей системы (того же аппарата), уникальным compid. Без heartbeat маршрутизация до компонента не работает (модуль mav-routing).
2. **Отвечает на адресованные ему запросы**: `COMMAND_LONG` с его compid → `COMMAND_ACK` (даже UNSUPPORTED — лучше, чем тишина, на которой клиент будет висеть до таймаута); `MAV_CMD_REQUEST_MESSAGE` для `COMPONENT_INFORMATION`/`AUTOPILOT_VERSION`-подобного описания — по возможности.
3. **Свои параметры** — если они нужны, по протоколу параметров: отвечает на `PARAM_REQUEST_LIST`/`PARAM_REQUEST_READ`/`PARAM_SET` от GCS, адресованные его compid; хранит значения в энергонезависимой памяти. QGC и Mission Planner покажут их в отдельной группе компонента.
4. **Не дублирует чужие сообщения** и не шлёт команды автопилоту, которые конфликтуют с оператором.
5. **Деградирует честно**: при потере измерений перестаёт слать сообщение (или ставит признак недостоверности), а не продолжает выдавать последнее значение. Автопилот обнаружит таймаут и отключит источник.

### Датчик расстояния: DISTANCE_SENSOR (132)
Поля: `time_boot_ms`, `min_distance`/`max_distance`/`current_distance` в **сантиметрах**, `type` (`MAV_DISTANCE_SENSOR_LASER`, `_ULTRASOUND`, `_RADAR`…), `id`, `orientation` (`MAV_SENSOR_ROTATION_PITCH_270` = вниз, `_NONE` = вперёд…), `covariance` (255 — неизвестна), а в extension-полях — `horizontal_fov`, `vertical_fov`, `quaternion`, `signal_quality` (0 — неизвестно, 1 — сигнал недостоверен … 100 — отлично).

ArduPilot: `RNGFND1_TYPE = 10` (MAVLink), `RNGFND1_ORIENT = 25` (вниз), `RNGFND1_MIN`/`RNGFND1_MAX` (метры; до 4.7 — `RNGFND1_MIN_CM`/`RNGFND1_MAX_CM`, сантиметры). Значения вне диапазона [min, max] автопилот считает «вне дальности», а не измерением. Частота — 10–50 Гц; таймаут MAVLink-дальномера в ArduPilot — 500 мс: если пакеты приходят реже ~2 Гц или с пропусками дольше 0.5 с, датчик считается отвалившимся. Дальномер вниз используется для высоты над землёй (`RFND` в логе, EKF источник POSZ = дальномер, посадка, террейн-фоллоуинг); датчики по другим ориентациям — для обхода препятствий (`PRX` proximity, `PRX1_TYPE = 2` MAVLink).

{{diagram:mav-rangefinder-timeout|Таймаут 0.5 с работает только на честный компонент: замолчавший датчик отключается через 0.5 с, повторяющий последнее значение не отключается никогда, а пауза больше 0.5 с даёт «мигание».}}

### Препятствия и внешняя навигация
- `OBSTACLE_DISTANCE` (330): массив из 72 расстояний по секторам (`increment` градусов на сектор, `angle_offset`), для 2D-лидаров и стереокамер → proximity в ArduPilot (`PRX1_TYPE = 2`), collision prevention в PX4.
- `VISION_POSITION_ESTIMATE` (102), `VISION_SPEED_ESTIMATE` (103), `ODOMETRY` (331): поза/скорость от VIO или motion capture → EKF ArduPilot как ExternalNav (`EK3_SRC1_POSXY = 6`), PX4 — как vision (`EKF2_EV_CTRL`). Здесь важно время (`usec` метки, TIMESYNC) и системы координат (FRD/NED против FLU/ENU — модуль math-linalg-rot).

### Отладочные сообщения
Чтобы вывести своё значение в GCS и в лог без своего диалекта:
- `NAMED_VALUE_FLOAT` (251) — имя до 10 символов и float
- `NAMED_VALUE_INT` (252)
- `DEBUG_VECT` (250) — имя и три float
Mission Planner показывает их в Quick tab/графиках, ArduPilot пишет полученные `NAMED_VALUE_FLOAT` в лог (`NVAL`), PX4 — в ulog топиками debug. Для постоянной интеграции — свой диалект (модуль mav-protocol) или `TUNNEL` (385).

### Реализация на Python
`examples/mavlink/virtual_rangefinder.py` — компонент целиком:
- свой compid (`MAV_COMP_ID_PERIPHERAL`)
- heartbeat
- чтение `GLOBAL_POSITION_INT` для имитации измерения
- публикация `DISTANCE_SENSOR` на заданной частоте
- ограничение диапазона
Структура (опрос, отправка с фиксированной частотой, heartbeat отдельно) одинакова для любого датчика: замените `measurement_cm()` на чтение реального лидара по UART/I2C — и это рабочий драйвер.

### Реализация на ESP32 (C)
На микроконтроллере используют сгенерированную C-библиотеку (header-only `c_library_v2` или свою из mavgen):

```c
#include <common/mavlink.h>

static void send_distance(uart_port_t uart, uint16_t dist_cm) {
    mavlink_message_t msg;
    uint8_t buf[MAVLINK_MAX_PACKET_LEN];
    mavlink_msg_distance_sensor_pack(1, MAV_COMP_ID_PERIPHERAL, &msg,
        esp_timer_get_time() / 1000, 20, 4000, dist_cm,
        MAV_DISTANCE_SENSOR_LASER, 0, MAV_SENSOR_ROTATION_PITCH_270, 255,
        0, 0, NULL, 0);                                   /* fovs, quaternion, signal_quality: extensions */
    uint16_t len = mavlink_msg_to_send_buffer(buf, &msg);
    uart_write_bytes(uart, (const char *)buf, len);
}
```

Приём — побайтно через `mavlink_parse_char(chan, byte, &msg, &status)` в задаче, читающей UART. Отдельная задача FreeRTOS шлёт heartbeat раз в секунду; отправка из нескольких задач — под мьютексом, иначе кадры перемешаются в UART. Подробности по ESP-IDF и UART — модуль comp-esp32.

### Тестирование компонента
Компонент тестируется на трёх уровнях:
1. юнит — функция измерения/упаковки (`test_component.py`, ограничение диапазона)
2. интеграция с фейковым аппаратом — сообщение дошло с правильными compid и ориентацией
3. SITL — автопилот действительно использует данные (`RFND.Dist` в логе совпадает с тем, что слали, `RNGFND1` в статусе healthy).
Только третий уровень доказывает, что параметры автопилота и сообщение согласованы.

{{diagram:mav-component-seq|Минимум «правильного» компонента: HEARTBEAT со своим compid, данные датчика, параметры по запросу и ответ на каждую команду.}}

### Место в системе

- **Получает:** измерение своего датчика по UART или I2C (`emb-protocols`); маршрут до себя — только после собственного heartbeat (`mav-routing`); параметры приёма в автопилоте (`RNGFND1_TYPE`, `PRX1_TYPE`).
- **Отдаёт:** `DISTANCE_SENSOR` — высоту над землёй для EKF и посадки (`est-alt-sources`); `OBSTACLE_DISTANCE` — обходу препятствий (`per-depth-avoid`); `ODOMETRY` — внешней навигации (`per-visual-nav`).
- **Если ошибиться здесь:** при потере измерений компонент шлёт последнее значение → автопилот не видит таймаута и держит высоту по мёртвому дальномеру; источники высоты — `est-alt-sources`. Перепутаны сантиметры с метрами или ориентация → значения вне [min, max] считаются «вне дальности», и `RFND.Dist` в логе не совпадает с отправленным (`est-alt-sources`).

## practice
> **Паспорт лабораторной**
> - **Цель:** сделать свой MAVLink-компонент — виртуальный дальномер с параметром, — подключить его к ArduPilot SITL и перенести на ESP32 с реальным датчиком
> - **Оборудование и ПО:** Python и pytest, ArduPilot SITL, Mission Planner и QGC; ESP32, USB-UART адаптер, дальномер VL53L1X по I2C или TFmini по UART; реальный FC — по желанию
> - **Исходные данные:** `examples/mavlink` с `tests/test_component.py` и `virtual_rangefinder.py`; параметры `RNGFND1_TYPE = 10`, `RNGFND1_ORIENT = 25`, `RNGFND1_MAX = 40`
> - **Шаги:** 1 — тесты без SITL; 2–3 — SITL (дальномер в автопилоте, параметр `RF_OFFSET_CM`); 4 — стол (ESP32 с синусом, затем реальный дальномер; на реальном FC — без пропов)
> - **Ожидаемый результат:** зелёные тесты; `rangefinder1` и `RFND` в логе SITL; параметр компонента в QGC; `RFND` с данными ESP32, сверенный с показаниями датчика
> - **Критерии зачёта:** на 10 м `rangefinder1` показывает ~10 м минус «рельеф»; после остановки скрипта через несколько сотен миллисекунд дальномер нездоров; изменение `RF_OFFSET_CM` сразу меняет `DISTANCE_SENSOR`; синус виден в `RFND`; полностью — в «Самопроверке» в конце
> - **Типичные ошибки:** SITL не видит дальномер — не перезагружен после `RNGFND1_TYPE` или ориентация не совпадает с `RNGFND1_ORIENT`; «мигает» healthy/unhealthy — отправка реже 10 Гц или нестабильна; QGC не показывает параметры — нет heartbeat или ответы с compid автопилота
> - **Безопасность:** на реальном FC — на столе, пропеллеры сняты; синтетический дальномер с синусом никогда не летает: перед полётом `RNGFND1_TYPE = 0` или настоящий датчик, сверенный с рулеткой

### Шаг 1. Тесты компонента
```bash
cd examples/mavlink
python -m pytest -q tests/test_component.py
```
**Что нужно.** `examples/mavlink` — папка репозитория курса (`git clone https://github.com/irreligious86/UAV-Education.git`). Один раз поставьте pymavlink и pytest (`python3 -m pip install pymavlink pytest`, в виртуальном окружении, если pip отвечает `externally-managed-environment`, как в `tools-overview`) и набирайте `python3` там, где в блоке `python`. `2 passed` значит, что прошли оба теста файла.

Прочитайте, что проверяют тесты: compid отправителя, ориентация, диапазон значений.

### Шаг 2. ArduPilot SITL принимает дальномер
Запустите SITL (модуль ap-sitl), задайте `RNGFND1_TYPE = 10`, `RNGFND1_ORIENT = 25`, `RNGFND1_MAX = 40` (на 4.6 и раньше — `RNGFND1_MAX_CM = 4000`), перезагрузите. Запустите `virtual_rangefinder.py --master udpin:0.0.0.0:14551` (скрипт слушает отдельный выход SITL/роутера `--out=udp:127.0.0.1:14551` и отвечает на адрес, с которого пришёл поток; с `sim_vehicle.py` добавьте `--out=udp:127.0.0.1:14551` в его командную строку или наберите `output add 127.0.0.1:14551` в консоли MAVProxy у запущенного SITL). Взлетите на 10 м: в Mission Planner `rangefinder1` показывает ~10 м минус «рельеф», в логе — `RFND`. Остановите скрипт — через несколько сотен миллисекунд автопилот должен перестать считать дальномер здоровым.

### Шаг 3. Параметр компонента
Добавьте компоненту параметр `RF_OFFSET_CM` (смещение установки): ответы на `PARAM_REQUEST_LIST`/`READ`/`SET` для своего compid, хранение в JSON-файле. Проверьте, что QGC видит его в группе компонента и что изменение из QGC сразу меняет `DISTANCE_SENSOR`. Учтите: по определению MAVLink `MAV_COMP_ID_PERIPHERAL` (158) — для устройств без протокола параметров; когда у компонента появились параметры, дайте ему другой свободный compid (например, `MAV_COMP_ID_USER1`… или `MAV_COMP_ID_ONBOARD_COMPUTER2` (192) на companion).

### Шаг 4. ESP32
Перенесите компонент на ESP32: UART к TELEM-порту SITL через USB-UART адаптер (или к реальному FC), heartbeat + `DISTANCE_SENSOR` с синусом вместо датчика; затем подключите реальный дальномер (VL53L1X по I2C или TFmini по UART). Сверьте `RFND` в логе с показаниями. На реальном FC — на столе, пропеллеры сняты. Синтетический дальномер с синусом никогда не летает: перед любым полётом поставьте `RNGFND1_TYPE = 0` или подключите настоящий датчик и сверьте его показания с рулеткой.

Самопроверка: лабораторная выполнена, когда проходят тесты `tests/test_component.py`, SITL использует виртуальный дальномер (на 10 м `rangefinder1` показывает ~10 м минус «рельеф», в логе есть `RFND`, а после остановки скрипта автопилот через несколько сотен миллисекунд перестаёт считать дальномер здоровым), параметр `RF_OFFSET_CM` виден в QGC в группе компонента и его изменение сразу меняет `DISTANCE_SENSOR`, и есть ESP32-версия хотя бы с синтетическими данными — синус виден в `RFND`.

## diagnostics
- **Симптом:** SITL не видит дальномер, хотя пакеты идут
  - Возможная причина: не перезагружен после `RNGFND1_TYPE`; ориентация не совпадает с `RNGFND1_ORIENT`; значения вне min/max.
  - Что сделать: перезагрузка; ORIENT 25 ↔ PITCH_270; проверить единицы (см против м).
- **Симптом:** дальномер «мигает» healthy/unhealthy
  - Возможная причина: частота отправки низкая или нестабильная (сон в цикле приёма).
  - Что сделать: отправка по таймеру ≥ 10 Гц, приём неблокирующий.
- **Симптом:** QGC не показывает параметры компонента
  - Возможная причина: нет heartbeat от компонента или ответы идут с compid автопилота.
  - Что сделать: heartbeat; отвечать со своим compid и учитывать target_component в запросе.
- **Симптом:** на ESP32 периодически приходят «битые» кадры
  - Возможная причина: две задачи пишут в UART одновременно.
  - Что сделать: одна задача-отправитель с очередью или мьютекс на UART.

## references
- MAVLink — DISTANCE_SENSOR, OBSTACLE_DISTANCE, ODOMETRY (common.xml) | https://mavlink.io/en/messages/common.html | primary | A
- ArduPilot — Rangefinder parameters (RNGFND1_TYPE 10: MAVLink) | https://ardupilot.org/copter/docs/common-rangefinder-landingpage.html | primary | A
- ArduPilot — AP_RangeFinder (source) | https://github.com/ArduPilot/ardupilot/tree/master/libraries/AP_RangeFinder | primary | A
- MAVLink — c_library_v2 (generated C headers) | https://github.com/mavlink/c_library_v2 | primary | A
- PX4 — Distance sensors and MAVLink | https://docs.px4.io/v1.18/en/sensor/rangefinders.html | primary | A

## checklist
- Знаю обязанности компонента: heartbeat, ответы, свои параметры, честная деградация
- Заполняю DISTANCE_SENSOR правильно (единицы, ориентация, диапазон)
- Настраиваю ArduPilot на MAVLink-дальномер и проверяю по логу
- Использую NAMED_VALUE_* для быстрой отладки
- Реализую компонент на Python и на ESP32 (mavlink_parse_char, мьютекс)
- Тестирую на трёх уровнях: юнит, фейковый аппарат, SITL

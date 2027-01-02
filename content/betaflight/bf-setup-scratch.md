---
id: bf-setup-scratch
title: "Betaflight с нуля: от пустой платы до первого висения"
level: L2
readingTime: 55 мин
firmware: Betaflight 2025.12 (сверено с 2025.12.5); SITL-лабораторная снята на 4.5.x (ветка 4.5-maintenance, 7dcc851; version.h 4.5.6, последний выпуск 4.5.5)
status: published
added: 2026-11-10
image:
  src: bf-setup-scratch.webp
  kind: render
  alt: "Первое включение на столе: 5-дюймовый квадрокоптер без пропеллеров — голые валы моторов, пропеллеры отложены в сторону; аккумулятор подключён через смоук-стоппер с лампой; к полётному контроллеру идёт кабель USB"
  caption: "Первое включение: пропеллеры сняты, питание через смоук-стоппер, кабель к конфигуратору"
  license: CC BY-NC-SA 4.0
  license_url: https://creativecommons.org/licenses/by-nc-sa/4.0
  source_url: https://github.com/irreligious86/UAV-Education/blob/main/tools/img/render3d/scenes/bf-setup-scratch.js
tags:
  - Betaflight
  - настройка
  - SITL
  - калибровка
  - failsafe
  - первый полёт
related:
  - bf-intro
  - bf-ports
  - link-elrs
  - link-protocols
  - f-motors-esc
  - bf-modes-osd
  - bf-failsafe
  - link-vtx
  - bf-filters
  - bf-pid
  - bf-blackbox
  - bf-cli
next:
  - bf-filters
  - bf-blackbox
source: i18n/en/content/betaflight/bf-setup-scratch.md
source_hash: 4afb655bb84b
---

## summary
Один 5″ квадрокоптер (Betaflight 2025.12, приёмник ELRS, ESC с DShot, аналоговый или цифровой VTX) проходит путь от пустой платы до записанного висения. Порядок — 17 шагов настройки курса. Шаги, которые уже разобраны в других модулях, здесь даны одной строкой: что нажать в этой прошивке и куда идти за подробностями. Подробно расписано то, чего в курсе раньше не было: калибровка `vbat_scale`, `ibata_scale` и `ibata_offset` по мультиметру и мА·ч зарядного (формулы проверены по исходникам 4.5 и 2025.12 — они одинаковы), порядок и направление моторов (`motor_output_reordering`, `resource`, DShot-команды через `dshotprog` и диалог Motor direction), калибровка PWM-ESC, предполётная проверка и первое висение с критериями прерывания, основы GPS Rescue. Основной путь — Betaflight SITL, собранный из исходников. Лабораторная: конфиг и тест failsafe в SITL, затем тот же конфиг на реальном аппарате, калибровка АКБ, `diff all` и лог 60-секундного висения.

## theory
### Карта шагов: что, где и чем
{{diagram:bf-setup-flow|17 шагов идут строго по порядку: конфигурация, режимы, failsafe и бэкап проверяются в SITL; приёмник, моторы, ESC и АКБ — только на столе без пропов; пропы ставятся на шаге 15.}}

| # | Шаг | Где | Betaflight 2025.12: вкладка / CLI | Подробно |
|---|---|---|---|---|
| 1 | Прошивка, бэкап старого конфига | SITL, USB | Firmware Flasher, `diff all` | bf-intro |
| 2 | Ориентация, миксер | SITL, USB | Setup, `mixer QUADX`, `align_board_*` | bf-intro |
| 3 | Порты UART | SITL (только CLI), USB | Ports, `serial` | bf-ports |
| 4 | Приёмник, bind | стол | Receiver, `serialrx_provider = CRSF` | link-elrs |
| 5 | Каналы, концы, центры | стол | Receiver, `map`, `min_check`, `max_check` | здесь, link-protocols |
| 6 | Протокол моторов | стол | Motors, `motor_pwm_protocol` | f-motors-esc |
| 7 | Порядок и направление | стол, без пропов | Motors, `motor_output_reordering`, `dshotprog` | здесь, bf-cli |
| 8 | Калибровка ESC (только PWM) | стол, без пропов | Motors, мастер-ползунок | здесь |
| 9 | Акселерометр | SITL, стол | Setup → Calibrate Accelerometer | bf-intro |
| 10 | Напряжение и ток | стол + полёт | Power & Battery, `vbat_scale`, `ibata_scale`, `ibata_offset` | здесь |
| 11 | Режимы, арм, блокировки | SITL | Modes, `aux`, `status` | bf-modes-osd |
| 12 | Failsafe: настроить и проверить | SITL + стол | Failsafe, `failsafe_*` | bf-failsafe |
| 13 | OSD и видео | стол | OSD, Video Transmitter | bf-modes-osd, link-vtx |
| 14 | GPS и GPS Rescue (если есть GPS) | стол + поле | `gps_rescue_*`, `ap_hover_throttle` | здесь, bf-failsafe |
| 15 | Предполётка и первое висение | поле | — | здесь |
| 16 | Первая настройка | поле | фильтры, PID, ползунки | bf-filters, bf-pid |
| 17 | Лог, `diff all`, восстановление | SITL + поле | Blackbox, CLI | bf-blackbox, bf-cli |

### Что умеет Betaflight SITL, а что нет
Раздел и лабораторная ниже проверены на SITL 4.5.x (ветка `4.5-maintenance`, коммит `7dcc851`: в `version.h` стоит 4.5.6, но такого выпуска нет; последний выпуск 4.5.5, код `src/` совпадает с ним, кроме номера версии в `version.h`); для 2025.12 лабораторная будет перезапущена, известные отличия названы по ходу. SITL — та же прошивка, собранная обычным gcc под Linux (`make TARGET=SITL`). Датчики виртуальные (`GYRO=VIRTUAL, ACC=VIRTUAL, BARO=VIRTUAL`), UART заменены TCP-портами `127.0.0.1:576x`: UART1 = 5761, UART2 = 5762. Конфиг хранится в `eeprom.bin` в текущей папке, а `save` и `exit` завершают процесс — его нужно запустить заново. С симулятором SITL общается по UDP: принимает состояние аппарата (FDM) на порт 9003 и RC-каналы на 9004, отдаёт моторы на 9002 (Gazebo) и 9001 (RealFlight). Без симулятора аппарат не летит, но CLI, режимы, блокировки арма, failsafe и `diff all` работают как на плате.

Чего в SITL 4.5 нет: это видно в `src/main/target/SITL/target.h` (в 2025.12 файл лежит в `src/platform/SIMULATOR/target/SITL/`), где отключены нужные `USE_*`, и в ответах CLI:
- **DShot.** Протокол по умолчанию `DISABLED`, поэтому висит флаг `MOTOR_PROTO`. В SITL ставят `PWM`, DShot-настроек (`dshot_bidir` и `dshot_idle_value` — имя 4.5; в 2025.12 это `motor_idle`) в CLI SITL 4.5 нет.
- **Последовательный приёмник, ADC, OSD, VTX, GPS, Blackbox, `resource`.** На `get gps_provider` и `get blackbox_device` CLI отвечает `INVALID NAME`, на `resource` — `UNKNOWN COMMAND`. В SITL 2025.12 виртуальные GPS (`gps_provider = VIRTUAL`) и Blackbox (`blackbox_device = VIRTUAL`) включены в `target.h`.
- **Потеря связи.** Как только пришёл первый UDP-пакет RC, `rxRCFrameStatus()` в `sitl.c` всегда возвращает «кадр получен». Если остановить поток RC, флага `RXLOSS` не будет. Failsafe в SITL проверяют режимом FAILSAFE на тумблере.

### Датчики напряжения и тока: формулы из исходника
`src/main/sensors/voltage.c` (формула не изменилась в 2025.12) переводит отсчёт АЦП в напряжение (единица 0.01 В):

`V = ((ADC · vbat_scale · Vref_мВ / 10 + 0xFFF · 5) / (0xFFF · vbat_divider)) / vbat_multiplier`

Напряжение **прямо пропорционально** `vbat_scale` (по умолчанию 110 при `vbat_divider` 10 и `vbat_multiplier` 1: V = U_пин · vbat_scale / (vbat_divider · vbat_multiplier) = U_пин · 110/10 = 11 · U_пин — резисторный делитель 10 кОм : 1 кОм; то есть `vbat_scale` = коэффициент делителя × 10, а не × 100, как в INAV). Отсюда **new = old × V_мультиметр / V_FC**. Шаг в одну единицу — 0.9 %, на полной 6S-банке это ≈ 36 мВ на элемент. Критерий лабораторной (ошибка меньше 50 мВ на банку) достижим без дробных значений.

`src/main/sensors/current.c`: `centiAmps = (mV · 10000 / ibata_scale + ibata_offset) / 10`, то есть ток в мА равен `10000 · mV / ibata_scale + ibata_offset`. `ibata_scale` задан в мВ на 10 А (400 = 40 мВ/А, датчик ACS758), `ibata_offset` — в мА. Документация betaflight.com даёт те же единицы. Ток **обратно пропорционален** scale, поэтому **new = old × мА·ч_FC / мА·ч_зарядки**. Поправка смещения: **new_offset = old_offset + (I_амперметр − I_FC) × 1000**. Отрицательный `ibata_scale` (диапазон −16000…16000) нужен, если датчик стоит «задом наперёд» и показывает отрицательный ток.

мА·ч Betaflight интегрирует с момента подачи питания, а не с арма (`updateCurrentmAhDrawnState()` работает всегда). Включай аппарат от полностью заряженной банки и отключай сразу после посадки: тогда зарядное считает ровно то же, что и FC.

{{diagram:chart-bf-mah-calibration|Показание мА·ч обратно пропорционально ibata_scale: полёт, который при 400 дал 905 мА·ч против 1032 по зарядному, при 351 читается как 1031 — внутри полосы ±5 %.}}

### Моторы: порядок, направление, протокол
В миксере `QUADX` (`flight/mixer_init.c`) моторы идут так: 1 — задний правый, 2 — передний правый, 3 — задний левый, 4 — передний левый. При `yaw_motors_reversed = OFF` (props in) вращение такое: 1 — CW, 2 — CCW, 3 — CCW, 4 — CW, если смотреть сверху. `ON` (props out) меняет все четыре направления. Ошибку исправляют по-разному:
- **Порядок.** Самый простой способ — диалог Reorder motors на вкладке Motors. Он пишет массив `motor_output_reordering` (команда MSP `MSP2_SET_MOTOR_OUTPUT_REORDERING`). В драйвере мотор миксера `i` выводится на пад `resource MOTOR` с номером `motor_output_reordering[i] + 1`. По умолчанию массив `0,1,2,3,4,5,6,7`. Второй способ — переназначить пины командой `resource MOTOR n <pin>`: это уже ремаппинг таймеров и DMA, он разобран в bf-cli.
- **Направление.** Параметра `motor_direction` **нет** (ни в 4.5, ни в 2025.12): направление хранится в ESC. DShot-ESC (BLHeli_S, Bluejay, BLHeli_32, AM32) принимают команды `DSHOT_CMD_SPIN_DIRECTION_1` (7), `_2` (8) и `DSHOT_CMD_SAVE_SETTINGS` (12). Диалог Motor direction в Betaflight App шлёт именно 7 или 8, затем 12 (`MSP2_SEND_DSHOT_COMMAND`). Из CLI то же делает `dshotprog <индекс> <команды>`, где индекс с 0, а 255 — все моторы. FC сам повторяет команды направления и сохранения 10 раз, как требует спецификация DShot. Какое из направлений 1/2 окажется «нормальным», зависит от того, как распаяны фазы, поэтому после команды всегда проверяй глазами. Без DShot направление меняют в конфигураторе ESC или перекидкой двух фазных проводов.
- **Протокол.** DShot калибровать не нужно: газ передаётся числом 48…2047. Холостой ход — `motor_idle` = 550 (5.5 %; до 2025.12 — `dshot_idle_value`), то есть 48 + 0.055 · 1999 ≈ 158. PWM, OneShot и Multishot передают газ длительностью импульса, поэтому ESC надо один раз научить границам 1000 и 2000 мкс (`min_command` = 1000, `max_throttle` = 2000; холостой ход в 2025.12 задаёт тот же `motor_idle`, а в 4.5 для PWM был отдельный `min_throttle` = 1070, в 2025.12 он удалён).

### Газ висения: зачем знать заранее
Тяга примерно пропорциональна квадрату оборотов, а обороты — газу. Поэтому газ висения ≈ √(m / T_max). Для 5″ массой 650 г с моторами по 1600 г тяги (T/W ≈ 9.8) это √(650/6400) ≈ 0.32, то есть около 30 %. Квадрат — верхняя оценка: реальная кривая тяги лежит между прямой и квадратом, и по кривой ArduPilot 0.65 для того же T/W выходит около 21 % (таблица и полосы по классам — `f-physics`, «Газ висения»). Реальные 5″ на 6S висят на 20–35 %. Это число нужно трижды: как критерий прерывания первого висения (газ выше 60 % — что-то не так), как `ap_hover_throttle` (газ висения автопилота: GPS Rescue, ALTHOLD, POS HOLD; до 2025.12 — `gps_rescue_throttle_hover`) и как газ AUTO-LAND в failsafe (bf-failsafe).

### Место в системе

- **Получает:** готовые части из остальных модулей: порты (`bf-ports`), приёмник (`link-elrs`), режимы (`bf-modes-osd`), failsafe (`bf-failsafe`); показания мультиметра и мА·ч зарядного для калибровки датчиков.
- **Отдаёт:** откалиброванные напряжение и ток — предупреждениям OSD (`bf-modes-osd`); верный порядок и направление моторов — первому арму (`bf-arming-safety`); газ висения — для газа AUTO-LAND и `ap_hover_throttle` (`bf-failsafe`); лог висения и `diff all` (`bf-blackbox`).
- **Если ошибиться здесь:** перепутан порядок или направление моторов → переворот на отрыве, срабатывает RUNAWAY; таблица симптомов — в `bf-arming-safety`. `ibata_scale` не откалиброван → мА·ч в OSD врут, предупреждение по ёмкости приходит не вовремя (`bf-modes-osd`).

## practice
> **Паспорт лабораторной**
> - **Цель:** пройти настройку Betaflight с нуля в SITL (режимы, арм, failsafe, бэкап и восстановление), посчитать калибровку АКБ, затем повторить её на своём аппарате до первого висения
> - **Оборудование и ПО:** SITL Betaflight 4.5.5 или 2025.12.5, Betaflight App 2025.12 через websockify, Python; свой аппарат Quad X, пульт с ELRS, мультиметр, амперметр, зарядник, Blackbox
> - **Исходные данные:** пример 6S 1300 мАч: мультиметр 24.42 В при 24.04 В на FC, ток покоя 0.42 А при 0.19 А, 905 мАч в OSD против 1032 мАч от зарядника; `vbat_scale` 110, `ibata_scale` 400
> - **Шаги:** 1–7 — SITL и расчёт на Python; железо: 1–12 — стол без пропов (прошивка, порты, каналы, моторы, калибровки, режимы, failsafe, OSD, GPS Rescue), 13 — первое висение в поле, 14 — первая настройка и бэкап
> - **Ожидаемый результат:** `diff all` из SITL в репозитории; лог скрипта арма и failsafe; таблица каналов; ошибка напряжения в двух точках; Stage 2 failsafe на записи; лог висения 60 с и газ висения в журнале
> - **Критерии зачёта:** арм с моторами 0.07, блок `THROTTLE`, `FAILSAFE`/`BOXFAILSAFE`, затем `ARMSWITCH`; калибровка 112, 230 мА, 351; ошибка меньше 0.05 В на банку; мА·ч в пределах 5 %; газ висения 12–60 %; полностью — в «Самопроверке» в конце
> - **Типичные ошибки:** флаг `ANGLE` в SITL — скрипт не подаёт FDM; failsafe не дизармит сразу — нет `failsafe_switch_mode = STAGE2`; аппарат переворачивается на взлёте — порядок или направление моторов
> - **Безопасность:** пропы сняты до пункта 13, первое питание через «дымоуловитель»; калибровка ESC — только со всеми снятыми пропами; первое висение — трава, никого ближе 15 м (7″ и крупнее и X8 — 30 м), пилот в 5 м позади, 1–1.5 м 60 с; дизарм при крене или вращении на отрыве; посадка при осцилляциях, газе выше 60 % или ниже 12 %, горячем моторе; GPS Rescue — после пункта 13, с тумблера на 30–50 м

### Шаг 1. Собрать SITL, подключить Betaflight App, сохранить исходный конфиг
Шаг 1 из 17. Команды и вывод сняты на ветке 4.5-maintenance (коммит 7dcc851). Ветка движется, поэтому клонируй тег `-b 4.5.5`: в нём тот же код `src/`, кроме номера версии, и SITL назовёт себя 4.5.5. Для 2025.12 бери `-b 2025.12.5`, размер ELF будет другим. Сборка на gcc 13.3 заняла около минуты:

```bash
git clone --depth 1 -b 4.5.5 https://github.com/betaflight/betaflight.git && cd betaflight
make arm_sdk_install        # Makefile проверяет arm-none-eabi-gcc даже для SITL
make TARGET=SITL            # -> obj/main/betaflight_SITL.elf
mkdir -p ~/bfsitl && cd ~/bfsitl && ~/betaflight/obj/main/betaflight_SITL.elf
```

**Куда это вводить.** В терминал Linux (Ubuntu или Ubuntu под WSL в Windows), по одной строке. Для сборки нужны `git`, `make`, `gcc` и `curl`: `sudo apt install git build-essential curl`. Начни в домашней папке (`cd ~`), потому что строка 4 ищет симулятор там; терминал WSL часто открывается в папке Windows. Строка 1 скачивает исходный код Betaflight в новую папку `betaflight` и переходит в неё. Строка 2 скачивает в эту папку компилятор ARM; это большая загрузка, она занимает несколько минут. Строка 3 собирает симулятор: тот же код Betaflight, скомпилированный как обычная программа для твоего компьютера, без платы и без моторов. Строка 4 создаёт рабочую папку `~/bfsitl` и запускает в ней симулятор; свои настройки он хранит там в файле `eeprom.bin`, как плата хранит их во флеш-памяти. Эта последняя команда не возвращает управление: симулятор работает в этом терминале, пока не нажмёшь Ctrl+C. Оставь его работать и открой второй терминал для следующих команд.

Без ARM-тулчейна `make` останавливается с `arm-none-eabi-gcc not in the PATH`. Для SITL этот компилятор не используется, поэтому хватает фиктивного скрипта `arm-none-eabi-gcc` в PATH, который печатает `10.3.1`. Я собирал так:

```text
   text	   data	    bss	    dec	    hex	filename
 291764	  16456	  73832	 382052	  5d464	./obj/main/betaflight_SITL.elf
```

**Что это за блок.** Последние строки, которые `make` печатает после успешной сборки, а не то, что нужно вводить. Это таблица размеров собранного файла: `text`, `data` и `bss` — размеры кода и двух видов данных в байтах, `dec` — их сумма, `hex` — та же сумма в шестнадцатеричном виде. У тебя числа будут другими при другом компиляторе или другом теге. Если сборка не удалась, `make` заканчивается строкой с `Error` и такой таблицы не печатает.

Официальный путь подключения — Betaflight App 2025.12 (веб-версия) через websockify. Включи в Options «Enable manual connection mode» и в поле порта впиши `ws://127.0.0.1:6761`:

```bash
pip3 install --user websockify
python3 -m websockify 127.0.0.1:6761 127.0.0.1:5761
```

**Куда это вводить.** Во второй терминал, пока симулятор из первого блока продолжает работать. Betaflight App работает в браузере, а страница в браузере не может открыть обычный TCP-порт симулятора 5761. `websockify` — небольшая программа-ретранслятор: она принимает WebSocket-соединение браузера на порту 6761 и передаёт байты дальше на порт 5761. Строка 1 устанавливает её один раз; если pip отвечает `externally-managed-environment`, сначала сделай и активируй виртуальное окружение, как в `tools-overview`, и выполни в нём строку 1 без `--user` (внутри виртуального окружения pip отвергает эту опцию). Строка 2 запускает ретранслятор, и она тоже не возвращает управление: оставь его работать, нажми Connect в приложении, а когда закончишь, останови ретранслятор через Ctrl+C.

Мост я проверил MSP-запросами через websocket: `MSP_API_VERSION` вернул 1.46 (это 4.5; SITL из ветки называет себя 4.5.6), `MSP_FC_VARIANT` — `BTFL`. CLI доступен и без приложения: отправь `#` в TCP 5761. Первым делом выполни `diff all` и сохрани результат. На реальной плате это бэкап старого конфига перед прошивкой.

### Шаг 2. Quad X, ориентация, порты
Шаги 2–3. В SITL `mixer` отвечает `Mixer: QUADX`, `align_board_yaw = 0`. Порты в SITL настраиваются только командой `serial` (функция 64 = Serial RX), но последовательного приёмника в сборке нет. Поэтому распределение UART для ELRS, GPS и VTX отрабатывай по таблице из bf-ports, а проверяй уже на плате.

### Шаг 3. Акселерометр
Шаг 9. Калибровка выполняется и в SITL, если подать в порт 9003 FDM-пакеты неподвижного аппарата (удельная сила в NED (0, 0, −g), кватернион w = 1) и отправить `MSP_ACC_CALIBRATION` (205). Я подал небольшой наклон (0.3; −0.2 м/с²), после калибровки `get acc_calibration` показал `-6,5,0,1`. Первые три числа — смещения, четвёртое (`calibrationCompleted` = 1) — признак выполненной калибровки. На плате то же делает кнопка Calibrate Accelerometer на ровном столе.

### Шаг 4. Расчёт калибровки АКБ
Шаг 10, расчётная часть. Измерения делаются на железе, но формулы проверяешь до этого. Пример: 6S 1300 мА·ч. Мультиметр на XT60 показал 24.42 В, FC — 24.04 В. На столе (моторы стоят, VTX 25 мВт) амперметр показал 0.42 А, FC — 0.19 А. После полёта с уже исправленным offset в OSD было 905 мА·ч, зарядное залило 1032 мА·ч.

Формулы скрипта не изменились в 2025.12 (`sensors/voltage.c`, `sensors/current.c`).

```python
# Betaflight 4.5 battery-sensor calibration (formulas from sensors/voltage.c and sensors/current.c)
# V ~ vbat_scale (linear)      ->  new = old * V_meter / V_fc
# I = 10000*mV/ibata_scale + ibata_offset [mA]   ->  slope ~ 1/scale  ->  new = old * mAh_fc / mAh_charger
def vbat(old, v_meter, v_fc, cells):
    new = round(old * v_meter / v_fc)
    v_after = v_fc * new / old
    return new, v_after, abs(v_after - v_meter) / cells

def ibat_offset(old_offset_ma, i_meter_a, i_fc_a):
    return round(old_offset_ma + (i_meter_a - i_fc_a) * 1000)

def ibat_scale(old, mah_fc, mah_charger):
    new = round(old * mah_fc / mah_charger)
    return new, mah_fc * old / new

new, v_after, err = vbat(110, 24.42, 24.04, 6)
print(f"vbat_scale: 110 -> {new}; FC would show {v_after:.2f} V; error {err*1000:.0f} mV/cell")
print(f"one vbat_scale step = {100/new:.2f} % = {24.42/new/6*1000:.0f} mV/cell on a full 6S")
print(f"ibata_offset: 0 -> {ibat_offset(0, 0.42, 0.19)} mA")
new_i, mah_after = ibat_scale(400, 905, 1032)
print(f"ibata_scale: 400 -> {new_i}; same flight would read {mah_after:.0f} mAh "
      f"({(mah_after/1032-1)*100:+.1f} % vs charger)")
```

**Как запустить и как читать.** Эта небольшая программа на Python только считает: ей не нужны ни симулятор, ни плата, только Python 3. Сохрани блок как `battery_cal.py` в любой папке (в текстовом редакторе вроде VS Code или Notepad++, не в Word) и запусти `python3 battery_cal.py` в терминале, открытом в этой папке (в Windows `py battery_cal.py`). Она печатает четыре строки из блока ниже. Строка 1 — новый `vbat_scale` и напряжение, которое FC показал бы с ним. Строка 2 — насколько один шаг `vbat_scale` меняет показание; поэтому небольшая ошибка остаётся. Строка 3 — новый `ibata_offset`. Строка 4 — новый `ibata_scale` и то, что тот же полёт показал бы с ним. Для своего аппарата подставь свои числа вместо чисел примера в строках под тремя функциями (`24.42` и `1032` стоят там по два раза) и запусти программу снова; результаты ты вводишь на столе, в пункте 8 ниже (напряжение и ток).

```text
vbat_scale: 110 -> 112; FC would show 24.48 V; error 10 mV/cell
one vbat_scale step = 0.89 % = 36 mV/cell on a full 6S
ibata_offset: 0 -> 230 mA
ibata_scale: 400 -> 351; same flight would read 1031 mAh (-0.1 % vs charger)
```

Строго говоря, offset тоже входит в мА·ч: 0.23 А за 6 минут от включения до отключения — это 23 мА·ч. Точная формула 400 × (905 − 23) / (1032 − 23) даёт 350 вместо 351, разница 0.3 %. Ток в полёте в десятки раз больше тока покоя, поэтому сначала выставляют offset, потом scale, а контрольный полёт проверяет обе поправки.

### Шаг 5. Режимы и арм
Шаг 11. Настройка с чистого `eeprom.bin` одним пакетом CLI:
- ARM на AUX1 (1700–2100)
- ANGLE на AUX2
- режим FAILSAFE (id 27) на AUX3
- протокол PWM (DShot в SITL нет)
Реальный вывод, строки `Allowed …` убраны:

```text
# status
GYRO=VIRTUAL, ACC=VIRTUAL, BARO=VIRTUAL
Arming disable flags: RXLOSS ANGLE BOOTGRACE CLI MOTOR_PROTO
# mixer
Mixer: QUADX
# set motor_pwm_protocol = PWM
motor_pwm_protocol set to PWM
# aux 0 0 0 1700 2100 0 0
# aux 1 1 1 1300 2100 0 0
# aux 2 27 2 1700 2100 0 0
# set failsafe_switch_mode = STAGE2
failsafe_switch_mode set to STAGE2
# set craft_name = SCRATCH5
# save
Rebooting
SITL exit code after save: 0
```

**Что это за блок.** Запись одного сеанса CLI, который тебе нужно повторить. Строка, которая начинается с `# `, — команда: `#` — это приглашение CLI, а вводишь ты только то, что после него. Строки без него — ответы симулятора; `status` печатает больше строк, чем две оставленные здесь. Вводи команды во вкладке CLI в Betaflight App, по одной в строке. `status` и `mixer` только печатают, остальные меняют настройки. Строка `aux` читается так: номер слота, id режима (0 — ARM, 1 — ANGLE, 27 — FAILSAFE), канал AUX, считая с 0, начало и конец диапазона в мкс и ещё два поля, оставленные равными 0. `save` записывает настройки в `eeprom.bin` и перезагружает; в SITL перезагрузка завершает программу, поэтому запусти симулятор снова строкой 4 первого блока шага 1 и опять нажми Connect. Последняя строка, `SITL exit code after save`, — не вывод CLI: её добавил скрипт, который записывал этот сеанс.

Пять флагов блокировки — пять причин, по которым аппарат не армится:
- нет RC
- неизвестен горизонт
- не прошло время загрузки
- открыт CLI
- не выбран протокол моторов
Каждый следующий шаг снимает свой флаг.

### Шаг 6. Арм и failsafe по тумблеру
Шаг 12. Скрипт запускает SITL и делает три вещи: шлёт RC-пакеты (`double` timestamp + 16 × `uint16`) на UDP 9004, подаёт FDM неподвижного аппарата на 9003 и читает выходы моторов с 9002. Флаги арма он берёт из `MSP_STATUS_EX` (150) через TCP 5761:

Скрипт и вывод сняты на 4.5-maintenance; в 2025.12 последний флаг называется `ARM_SWITCH` и стоит на бите 28, на битах 25–27 — `FLIP_SWITCH`, `ALT_HOLD_SW`, `POS_HOLD_SW`, поэтому таблицу `NAMES` для 2025.12 нужно дополнить.

```python
# Betaflight SITL: arming + failsafe check over MSP (TCP 5761) with RC over UDP 9004
import socket, struct, subprocess, threading, time, sys
NAMES=("NOGYRO FAILSAFE RXLOSS NOT_DISARMED BOXFAILSAFE RUNAWAY CRASH THROTTLE ANGLE BOOTGRACE NOPREARM LOAD "
       "CALIB CLI CMS BST MSP PARALYZE GPS RESCUE_SW DSHOT_TELEM REBOOT_REQD DSHOT_BBANG NO_ACC_CAL "
       "MOTOR_PROTO ARMSWITCH").split()   # fc/runtime_config.c, armingDisableFlagNames[]
sitl=subprocess.Popen([sys.argv[1]],cwd=sys.argv[2],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(2)
rc=[1500,1500,1000,1500]+[1000]*12   # AETR + AUX1..12, throttle low, arm switch low
sending=True; t0=time.time()
def rc_thread():
    u=socket.socket(socket.AF_INET,socket.SOCK_DGRAM)
    while True:
        if sending: u.sendto(struct.pack('<d16H',time.time()-t0,*rc),('127.0.0.1',9004))
        time.sleep(0.02)
threading.Thread(target=rc_thread,daemon=True).start()
def fdm_thread():  # stationary, level airframe on the ground: NED specific force (0,0,-g), quaternion w=1
    u=socket.socket(socket.AF_INET,socket.SOCK_DGRAM)
    while True:
        u.sendto(struct.pack('<d3d3d4d3d3dd',time.time()-t0,0,0,0,0,0,-9.80665,1,0,0,0,0,0,0,0,0,0,101325),('127.0.0.1',9003))
        time.sleep(0.002)
threading.Thread(target=fdm_thread,daemon=True).start()
motors=[0,0,0,0]
def pwm_thread():  # SITL sends motor outputs (0..1) to the simulator port 9002
    u=socket.socket(socket.AF_INET,socket.SOCK_DGRAM); u.bind(('127.0.0.1',9002))
    while True:
        d=u.recv(64); motors[:]=struct.unpack('<4f',d[:16])
threading.Thread(target=pwm_thread,daemon=True).start()
m=socket.create_connection(('127.0.0.1',5761)); m.settimeout(1)
def msp(cmd):
    m.sendall(b'$M<'+bytes([0,cmd,cmd])); buf=b''
    while True:
        buf+=m.recv(4096)
        while True:
            i=buf.find(b'$M>')
            if i<0 or len(buf)<i+6 or len(buf)<i+6+buf[i+3]: break
            n=buf[i+3]; c=buf[i+4]; payload=buf[i+5:i+5+n]; buf=buf[i+6+n:]
            if c==cmd: return payload
def status():
    p=msp(150); fm=struct.unpack_from('<I',p,6)[0]; bc=p[15]; o=16+bc
    flags=struct.unpack_from('<I',p,o+1)[0]
    return fm&1, [NAMES[b] for b in range(26) if flags>>b&1]
def show(tag): a,f=status(); print(f"t={time.time()-t0:5.1f}s {tag:34s} armed={a} motors={[round(x,3) for x in motors]} disable={f}")
time.sleep(1); show("boot: RC + FDM, arm switch low")
time.sleep(3); show("after gyro calibration")
rc[2]=1300; rc[4]=1800; time.sleep(0.5); show("arm attempt, throttle 1300")
rc[4]=1000; rc[2]=1000; time.sleep(0.3); rc[4]=1800; time.sleep(0.5); show("arm, throttle 1000 (idle)")
rc[2]=1400; time.sleep(0.5); show("throttle 1400")
rc[6]=1800; time.sleep(0.1); show("FAILSAFE switch on, 0.1 s")
time.sleep(1.0); show("FAILSAFE switch on, 1.1 s")
rc[6]=1000; rc[2]=1000; time.sleep(0.5); show("switch off, arm switch still high")
rc[4]=1000; time.sleep(0.5); show("arm switch low")
rc[4]=1800; time.sleep(0.5); show("re-arm")
sitl.terminate()
```

**Как запустить и как читать.** Эта программа на Python играет для симулятора роль пульта пилота и самого аппарата: она сама запускает SITL, подаёт ему положения стиков и тумблеров и печатает, что делает симулированный полётный контроллер. Она общается только с этим симулятором на твоём компьютере (адрес `127.0.0.1`), так что ничего настоящего раскрутиться не может; та же проверка на железе — пункт 10 ниже, со снятыми пропами. Сохрани блок как `arm_check.py` в любой папке (в текстовом редакторе вроде VS Code или Notepad++, не в Word); нужен только Python 3. Сначала нажми Disconnect в приложении и останови свой симулятор через Ctrl+C в его терминале: программа запускает собственную копию, а две копии не могут делить одни и те же порты. Потом запусти `python3 arm_check.py ~/betaflight/obj/main/betaflight_SITL.elf ~/bfsitl`: первый аргумент — симулятор, собранный в шаге 1, второй — папка с `eeprom.bin`, сохранённым в шаге 5. Она работает около 10 секунд и печатает 10 строк из блока ниже. В каждой строке: время от старта, что программа только что сделала, `armed` (1 значит заармлен: моторам разрешено крутиться), четыре выхода моторов по шкале от 0 до 1 и `disable` — список причин, которые в этот момент запрещают арминг.

```text
t=  1.0s boot: RC + FDM, arm switch low     armed=0 motors=[0.0, 0.0, 0.0, 0.0] disable=['BOOTGRACE']
t=  4.0s after gyro calibration             armed=0 motors=[0.0, 0.0, 0.0, 0.0] disable=[]
t=  4.5s arm attempt, throttle 1300         armed=0 motors=[0.0, 0.0, 0.0, 0.0] disable=['THROTTLE', 'ARMSWITCH']
t=  5.4s arm, throttle 1000 (idle)          armed=1 motors=[0.07, 0.07, 0.07, 0.07] disable=[]
t=  5.9s throttle 1400                      armed=1 motors=[0.412, 0.412, 0.412, 0.412] disable=[]
t=  6.0s FAILSAFE switch on, 0.1 s          armed=0 motors=[0.0, 0.0, 0.0, 0.0] disable=['FAILSAFE', 'RXLOSS', 'BOXFAILSAFE', 'ARMSWITCH']
t=  7.0s FAILSAFE switch on, 1.1 s          armed=0 motors=[0.0, 0.0, 0.0, 0.0] disable=['FAILSAFE', 'RXLOSS', 'BOXFAILSAFE', 'ARMSWITCH']
t=  7.5s switch off, arm switch still high  armed=0 motors=[0.0, 0.0, 0.0, 0.0] disable=['ARMSWITCH']
t=  8.1s arm switch low                     armed=0 motors=[0.0, 0.0, 0.0, 0.0] disable=[]
t=  8.6s re-arm                             armed=1 motors=[0.07, 0.07, 0.07, 0.07] disable=[]
```

Что видно в выводе:
- Без FDM висит флаг `ANGLE`: горизонт не оценён. С FDM он пропадает, `BOOTGRACE` уходит через 3–4 с. На железе тот же флаг ставит наклон: `isUpright()` в `flight/imu.c` требует оценённый горизонт **и** наклон меньше `small_angle` (25° по умолчанию, 0–180). Флаг не ставится, пока включён FLIP OVER AFTER CRASH.
- Газ 1300 при арме даёт `THROTTLE`: армить можно только при газе ниже `min_check` (1050).
- Холостой ход 0.07 — это `min_throttle` 1070 в шкале 1000–2000 (SITL 4.5 с протоколом PWM; в 2025.12 `min_throttle` нет, холостой ход задаёт `motor_idle`). При газе 1400 выход 0.412 = 0.07 + 0.93 × (1400 − 1050) / (2000 − 1050).
- С `failsafe_switch_mode = STAGE2` тумблер сразу запускает Stage 2. Процедура по умолчанию `DROP`, поэтому через 0.1 с арм снят. Флаг `ARMSWITCH` (в 2025.12 — `ARM_SWITCH`) не даёт переармиться, пока тумблер арма не опущен. Это защита от случайного рестарта моторов после восстановления связи.

### Шаг 7. Первая настройка и бэкап
Шаги 16–17. Фильтры и PID по умолчанию годятся для первого висения. Без физической модели SITL их не проверит, они настраиваются по логу (bf-filters, bf-pid). `diff all` из SITL содержит только то, что ты изменил:

```text
# name: SCRATCH5
feature -GPS
feature -TELEMETRY
aux 0 0 0 1700 2100 0 0
aux 1 1 1 1300 2100 0 0
aux 2 27 2 1700 2100 0 0
set motor_pwm_protocol = PWM
set failsafe_switch_mode = STAGE2
set craft_name = SCRATCH5
```

**Что это за блок.** То, что симулятор отвечает на `diff all`, введённую в CLI: по одной команде CLI в строке, только для настроек, которые отличаются от умолчаний. Программа из шага 6 остановила свою копию симулятора, поэтому сначала снова запусти свою, как в шаге 1, и переподключи приложение. Твой вывод длиннее: в нём есть ещё строки-комментарии, которые начинаются с `#`, и служебные строки вроде `batch start`. Три строки `aux` и три строки `set` — те, что введены в шаге 5; строка `feature -ИМЯ` выключает функцию. Скопируй весь текст из окна CLI в обычный текстовый файл, например `sitl-scratch.txt`, и закоммить его в свой репозиторий: этого требует карточка лабораторной.

Проверка восстановления: удали `eeprom.bin`, вставь diff в CLI нового SITL (`batch start`, `defaults nosave`, команды, `save`) и снова сделай `diff all`. У меня строки `set`/`aux`/`feature` совпали полностью. Именно так ты восстановишь аппарат после перепрошивки.

### Переход на реальное железо
Пропы сняты до пункта 13. Первое включение после пайки — через smoke stopper. Перед подключением АКБ мультиметр между + и − должен показывать не меньше сотен Ом.

**1. Прошивка (шаг 1).** `diff all` старой прошивки — в файл. В Betaflight App: target платы, Cloud Build с опциями под этот аппарат (CRSF, DShot, OSD SD или HD, GPS, магнитометр если есть, протокол VTX), Full chip erase (bf-intro; там же чек-лист перехода с 4.5).

**2. Ориентация и порты (шаги 2–3).** На вкладке Setup наклони аппарат: модель должна повторять движение. Если плата повёрнута, выставь `align_board_yaw`. На Ports:
- UART приёмника → Serial Rx
- GPS (если есть) → GPS
- VTX → Peripherals: SmartAudio или Tramp для аналога, MSP + `osd_displayport_device = MSP` для HD (bf-ports, link-vtx)

**3. Приёмник и каналы (шаги 4–5).** Receiver: Serial, `serialrx_provider = CRSF`. Bind ELRS — binding phrase, мажорные версии ELRS на TX и RX совпадают (4.x с 4.x; 3.x и 4.x между собой не связываются). Встроенный SPI-приёмник под Betaflight 2025.12 — это ELRS 3: для модуля на 4.x нужен отдельный приёмник на UART (link-elrs). Пульт: `map AETR1234`. CRSF в Betaflight даёт 988–2012 мкс (`rx/crsf.c`: 172 → 988, 1811 → 2012). Заполни таблицу каналов:

| Проверка | Норма |
|---|---|
| Крен вправо / тангаж вперёд / газ вверх / рыскание вправо | соответствующий канал растёт |
| Центр крена, тангажа, рыскания | 1500 ± 5 |
| Газ внизу | ниже `min_check` = 1050 (иначе флаг `THROTTLE`) |
| Газ вверху | выше `max_check` = 1900 |
| Тумблеры AUX | каждое положение не ближе 50 мкс к границе диапазона режима |

**4. Протокол (шаг 6).** `motor_pwm_protocol = DSHOT600` или `DSHOT300` (выбор по частоте PID — f-motors-esc). Для Bluejay, BLHeli_32 и AM32: `dshot_bidir = ON`, `motor_poles = 14` — это основа RPM-фильтра. В Motors проверь, что у всех четырёх моторов нет ошибок телеметрии.

**5. Порядок и направление (шаг 7).** Подключи АКБ, вкладка Motors → «I understand the risks». По очереди подними каждый ползунок до ~1100 и отметь, какой мотор крутится и в какую сторону (полоска скотча на колоколе). Разъём АКБ держи под рукой: если зависло приложение или USB, моторы остаются на последнем значении ползунка (таймаута в прошивке нет), и остановит их только отключение АКБ. Пример: ползунок 1 крутит передний правый, ползунок 2 — задний правый, 3 и 4 на месте. Значит, пад M2 подключён к заднему правому, а M1 — к переднему правому: `set motor_output_reordering = 1,0,2,3,4,5,6,7` или диалог Reorder motors. Если мотор 3 крутится CW вместо CCW: диалог Motor direction или в CLI `dshotprog 2 8 12`. Если стало хуже — `dshotprog 2 7 12`. Повтори проверку всех четырёх и сохрани (`save`).

**6. Калибровка ESC (шаг 8, только PWM/OneShot/Multishot).** АКБ отключена, тест моторов включён, мастер-ползунок на 2000. Ещё раз проверь, что все пропы сняты: если калибровка не пройдёт, моторы закрутятся на полном газу. Подключи АКБ. После сигнала «максимум» опусти ползунок на 1000, дождись подтверждения и отключи АКБ. Проверка: все моторы трогаются с одного значения ползунка (разница ≤ 10 мкс). DShot-ESC не калибруют.

**7. Акселерометр (шаг 9).** Calibrate Accelerometer на ровном столе. Флаг `ANGLE` исчезает в `status`, когда аппарат стоит ровно.

**8. Напряжение и ток (шаг 10).** Power & Battery: `battery_meter = ADC`, `current_meter = ADC`, `bat_capacity = 1300`. Напряжение — мультиметр на XT60, FC — строка `Voltage:` в `status`. Посчитай `vbat_scale` по шагу 4 и повтори проверку на банке в storage (≈ 3.85 В на элемент): ошибка меньше 50 мВ на банку в обеих точках. Ток покоя — амперметр последовательно с АКБ (диапазон 10 А) → `ibata_offset`. Затем полёт с расходом 50–70 % ёмкости (650–900 мА·ч), отключить АКБ сразу после посадки, зарядить с балансировкой до конца → `ibata_scale` по мА·ч. Контрольный полёт: расхождение с зарядным меньше 5 %. Число банок прошивка угадывает при подключении АКБ: `V / vbat_max_cell_voltage + 1` с отбрасыванием дробной части (`sensors/battery.c`, не больше 8). При 4.30 В/банку по умолчанию это ломается на HV-LiPo (4S по 4.35 В = 17.4 В → «5S») и на сильно разряженной 6S (21.0 В → «5S»); тогда `force_battery_cell_count = 6` (0 — авто). `vbat_detect_cell_voltage` = 300 (3.00 В) — ниже аккумулятор считается неподключённым; `vbat_full_cell_voltage` = 410 — ниже до первого арма OSD показывает `BATT < FULL`. Для Li-Ion полезны `use_cbat_alerts = ON` и `cbat_alert_percent` (по умолчанию 10): предупреждение по израсходованной ёмкости `bat_capacity`, а не по напряжению, которое у Li-Ion под нагрузкой проседает раньше времени. `vbat_cutoff_percent` (по умолчанию 100 = выкл.): при критическом напряжении газ за 10 с плавно ограничивается до этого процента (`batteryUpdateLVC()`, `fc/rc.c`); 100 оставляет газ полностью пилоту.

**9. Режимы (шаг 11).** Вставь `aux` из SITL, на вкладке Modes проверь, что тумблеры подсвечивают ARM, ANGLE и FAILSAFE. Для 5″ полезны BEEPER и FLIP OVER AFTER CRASH (bf-modes-osd).

**10. Failsafe на столе (шаг 12).** Пропы сняты, АКБ подключена. Заармь и выключи TX-модуль в меню пульта. Сначала держится Stage 1 (`failsafe_delay` = 15, 1.5 с), затем Stage 2: при `DROP` арм снимается, в OSD — `FAILSAFE`. Повтори тест тумблером. Запиши Stage 2 на видео OSD или в Blackbox (bf-failsafe).

**11. OSD и видео (шаг 13).** Минимум элементов: среднее напряжение на банку, мА·ч, LQ/RSSI, режим, таймер, предупреждения. VTX на столе — 25 мВт и только с антенной (link-vtx).

**12. GPS Rescue, если стоит GPS (шаг 14).** `gps_provider = UBLOX`, 5 Гц и выше. Умолчания конфигурации модуля (`pg/gps.c`): `gps_auto_config = ON` (FC сам настраивает u-blox при каждом старте; при OFF все настройки ниже не отправляются), `gps_update_rate_hz` = 10, `gps_ublox_flight_model = AIRBORNE_4G`, `gps_ublox_use_galileo = OFF`, `gps_sbas_mode = NONE` (AUTO, EGNOS, WAAS, MSAS, GAGAN, NONE), `gps_set_home_point_once = OFF`. Для M8/M10: `gps_ublox_use_galileo = ON` (больше спутников — быстрее fix), `gps_sbas_mode = AUTO` или своя региональная система (в Европе — `EGNOS`). При NONE прошивка выключает SBAS в модуле. Подробно — bf-gps-setup. Значения по умолчанию в 2025.12 (`pg/gps_rescue_multirotor.c`, `pg/autopilot_multirotor.c`; те же числа, что в 4.5): `gps_rescue_min_sats` = 8 (документация советует 10), `gps_rescue_min_start_dist` = 15 м, `gps_rescue_alt_mode = MAX_ALT`, `gps_rescue_initial_climb` = 10 м, `gps_rescue_return_alt` = 30 м, `gps_rescue_ground_speed` = 750 см/с, `ap_hover_throttle` = 1275 (до 2025.12 — `gps_rescue_throttle_hover`), `gps_rescue_sanity_checks = RESCUE_SANITY_FS_ONLY`, `gps_rescue_allow_arming_without_fix = OFF`. Без подтверждённой точки дома не армить: при реальном failsafe аппарат упадёт. `failsafe_procedure = GPS-RESCUE` включай только после пункта 13, когда `ap_hover_throttle` взят из лога. Первые тесты — тумблером с `failsafe_switch_mode = STAGE1` над травой, на 30–50 м, и только после теста на столе (пункт 10): этапы, условия площадки и когда прерывать — в `f-safety` («Проверка failsafe: четыре этапа»). Сначала поставь газу в Stage 1 Hold (`rxfail 3 h`): по умолчанию тумблер сбрасывает газ в ноль на весь `failsafe_delay`, это до 11 м падения за 1.5 с (`bf-failsafe`, шаг 4). Отпущенный тумблер прекращает возврат сразу; после настоящей потери связи нужны восстановленный сигнал и стик, отклонённый хотя бы на 30 %, а до этого тумблеры режимов и арма не действуют.

**13. Предполётка и первое висение (шаг 15) — пропы ставятся здесь.** Перед вылетом:
- пропы стоят по схеме props in и затянуты;
- АКБ на ремне, антенны далеко от пропов;
- `status` без флагов, кроме `ARM_SWITCH` (в 4.5 — `ARMSWITCH`);
- в OSD напряжение 4.15–4.20 В на банку;
- Blackbox стёрт, режим ANGLE.

Площадка: трава, 10 × 10 м свободно, никого ближе 15 м (7″ и крупнее и X8 — 30 м), пилот в 5 м позади аппарата. Первый раз лети в прямой видимости, без очков. Арм → плавно газ до отрыва → висение на 1–1.5 м 60 с → посадка → дизарм. **Немедленный дизарм**, если при отрыве аппарат кренится или крутится на месте: это порядок или направление моторов, а не PID. Сажай и разбирайся, если:
- слышно или видно осцилляции;
- газ висения выше 60 % или ниже 12 %;
- в ANGLE без стиков аппарат сносит больше 1 м за 5 с в штиль (подтримь акселерометр);
- под нагрузкой напряжение ниже 3.5 В на банку;
- LQ упал или пропало видео;
- после 60 с мотор горячий: палец не держится 5 с.

Запиши газ висения: `rcCommand[3]` в Blackbox Explorer, медиана за 60 с. Это значение идёт в `ap_hover_throttle` (диапазон 1100–1700; в 4.5 — `gps_rescue_throttle_hover`).

**14. Первая настройка и бэкап (шаги 16–17).** Спектр гироскопа из лога висения → фильтры и RPM-фильтр (bf-filters, bf-rpm-filter). Затем ползунки PID (bf-pid). После каждого изменения — `diff all` с датой и версией в файле и в git.

Самопроверка: лабораторная выполнена, когда:
- **SITL**: собран Betaflight SITL (лабораторная снята на 4.5-maintenance). В твоём репозитории лежит `diff all` с `aux` для ARM, ANGLE и FAILSAFE и `failsafe_switch_mode`; его строки `set`/`aux`/`feature` совпадают с шагом 7. Лог скрипта показывает ту же последовательность, что в шаге 6: арм (`armed=1`, моторы 0.07), блокировку `THROTTLE`, срабатывание `FAILSAFE`/`BOXFAILSAFE` и блокировку `ARMSWITCH` (в 2025.12 — `ARM_SWITCH`) после failsafe. Восстановление diff в чистый SITL проверено: повторный `diff all` совпал с исходным. Расчёт `vbat_scale`, `ibata_offset` и `ibata_scale` выполнен по формулам из исходника и на данных примера даёт 112, 230 мА и 351.
- **Железо**: таблица каналов заполнена, порядок и направление моторов соответствуют `QUADX`, для PWM-ESC выполнена калибровка. Ошибка напряжения меньше 0.05 В на банку в двух точках, мА·ч FC в пределах 5 % от зарядного. Stage 2 failsafe записан. Сохранены Blackbox 60-секундного висения и `diff all` с реального аппарата; газ висения (медиана `rcCommand[3]`) записан в журнал аппарата и лежит между 12 и 60 %.

**Эталон для самопроверки.** SITL-часть верна, если строки лога совпадают с шагом 6 по смыслу:
- попытка арма с газом 1300 — `armed=0` и `['THROTTLE', 'ARMSWITCH']`
- газ 1400 в арме — выход 0.412
- тумблер FAILSAFE — `armed=0` уже через 0.1 с
- после него арм возможен только через опущенный тумблер
Остался флаг `ANGLE` и арма нет вообще — скрипт не подаёт FDM, горизонт не оценён. Failsafe не снял арм сразу — в конфиге не `failsafe_switch_mode = STAGE2`. В расчёте АКБ `ibata_scale` 350 вместо 351 — не ошибка: это точная формула с учётом offset (разница 0.3 %). На железе газ висения типичного 5″ на 6S — 20–35 %; значение вне 12–60 % означает проблему с винтомоторной группой или весом, а не с настройкой.

## diagnostics
- **Симптом:** `make TARGET=SITL` останавливается с `arm-none-eabi-gcc not in the PATH`
  - Возможная причина: `mk/tools.mk` проверяет ARM-тулчейн для любого target.
  - Что сделать: `make arm_sdk_install` или фиктивный скрипт `arm-none-eabi-gcc` в PATH, печатающий требуемую версию (10.3.1).
- **Симптом:** Betaflight App или CLI видят не Betaflight, а INAV (`MSP_FC_VARIANT` = `INAV`)
  - Возможная причина: на той же машине запущен INAV SITL, он занимает те же TCP 5760–5761.
  - Что сделать: закрыть его или запустить Betaflight SITL в отдельном сетевом пространстве (`unshare -n`, поднять `lo`).
- **Симптом:** в SITL арм не проходит с флагом `ANGLE`
  - Возможная причина: нет FDM-данных, горизонт не оценён (`isUpright()` требует `attitudeIsEstablished`).
  - Что сделать: подавать FDM неподвижного аппарата на UDP 9003 или подключить симулятор.
- **Симптом:** RC-поток остановлен, а `RXLOSS` не появляется
  - Возможная причина: в SITL статус кадра всегда «получен» после первого пакета.
  - Что сделать: проверять failsafe режимом FAILSAFE на тумблере, потерю связи — только на железе.
- **Симптом:** при первом отрыве аппарат переворачивается или крутится на месте
  - Возможная причина: моторы не в порядке `QUADX`, неверное направление или `yaw_motors_reversed` не совпадает с пропами.
  - Что сделать: снять пропы, тест на вкладке Motors, `motor_output_reordering`, `dshotprog`/Motor direction.
  - Последствия: сломанные пропы, рама, иногда ESC; на столе это ловится за 5 минут.
- **Симптом:** после `dshotprog` направление не изменилось
  - Возможная причина: протокол не DShot, аппарат заармлен или не отправлена команда 12.
  - Что сделать: DShot, дизарм, `dshotprog <i> 8 12`, переподключить АКБ и проверить.
- **Симптом:** напряжение в OSD отличается от мультиметра на 0.3–1 В
  - Возможная причина: `vbat_scale` от другой платы или исправлен не в ту сторону.
  - Что сделать: new = old × V_мультиметр / V_FC; при увеличении scale показание растёт.
- **Симптом:** мА·ч в OSD на 10–30 % меньше, чем заливает зарядное
  - Возможная причина: `ibata_scale` завышен (ток обратно пропорционален scale).
  - Что сделать: new = old × мА·ч_FC / мА·ч_зарядки, контрольный полёт.
- **Симптом:** PWM-ESC: один мотор стартует позже остальных
  - Возможная причина: ESC не откалиброваны по 1000/2000 мкс.
  - Что сделать: калибровка мастер-ползунком без пропов; перейти на DShot, если ESC поддерживает.
- **Симптом:** после реального failsafe GPS Rescue снимает арм и аппарат падает
  - Возможная причина: не было точки дома, мало спутников или `ap_hover_throttle` (до 2025.12 — `gps_rescue_throttle_hover`) слишком мал.
  - Что сделать: армить только с домом, газ висения из лога, тесты тумблером с `STAGE1` на малой дистанции.

## checklist
- SITL собран, исходный `diff all` сохранён
- Quad X, ориентация, порты и каналы проверены, таблица каналов заполнена
- Протокол DShot, порядок и направление моторов проверены без пропов; PWM-ESC откалиброваны
- `vbat_scale`, `ibata_offset`, `ibata_scale` рассчитаны и проверены мультиметром и зарядным
- ARM, ANGLE, FAILSAFE на тумблерах; failsafe проверен в SITL и на столе
- OSD показывает напряжение на банку, мА·ч, LQ; GPS Rescue настроен, если есть GPS
- Первое висение 60 с с Blackbox, газ висения записан
- `diff all` с реального аппарата и лог сохранены, восстановление проверено

## references
- Betaflight voltage.c (формула vbat_scale), ветка 4.5-maintenance | https://github.com/betaflight/betaflight/blob/4.5-maintenance/src/main/sensors/voltage.c | primary | A
- Betaflight current.c (формула ibata_scale, ibata_offset) | https://github.com/betaflight/betaflight/blob/4.5-maintenance/src/main/sensors/current.c | primary | A
- Betaflight dshot_command.h (команды DShot 7, 8, 12, 20, 21) | https://github.com/betaflight/betaflight/blob/4.5-maintenance/src/main/drivers/dshot_command.h | primary | A
- Betaflight SITL README | https://github.com/betaflight/betaflight/blob/4.5-maintenance/src/main/target/SITL/README.md | primary | A
- Betaflight SITL (сборка, websockify, Betaflight App) | https://betaflight.com/docs/development/SITL | primary | A
- Betaflight Power & Battery tab | https://betaflight.com/docs/wiki/app/power-tab | primary | A
- Betaflight Battery (единицы amperage_meter_scale, offset) | https://betaflight.com/docs/wiki/guides/current/Battery | primary | A
- Betaflight Motors tab | https://betaflight.com/docs/wiki/app/motors-tab | primary | A
- Betaflight GPS Rescue (4.4 and later) | https://betaflight.com/docs/wiki/guides/current/GPS-Rescue | primary | A
- Betaflight Configurator: диалог Motor direction (команды 7/8 + 12) | https://github.com/betaflight/betaflight-configurator/blob/master/src/composables/motors/escDshotDirection/EscDshotDirectionMotorDriver.ts | primary | A

## notes
GPS Rescue: исходник (`pg/gps_rescue.c` в 4.5, `pg/gps_rescue_multirotor.c` в 2025.12.5) задаёт `minStartDistM = 15` (диапазон 10–30); текущая страница документации значения по умолчанию не называет, так что руководство с другим числом устарело. Верь исходнику своей прошивки: `get gps_rescue_min_start_dist`.

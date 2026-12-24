---
id: bf-led-buzzer
title: "Светодиоды, пищалка и маячки: LED_STRIP, `led` / `color` / `mode_color`, beeper, DShot beacon"
level: L2
readingTime: 50 мин
firmware: Betaflight 2025.12 (сверено с 2025.12.5); лабораторные сняты на исходниках 4.5 (тег 4.5.3 и ветка 4.5-maintenance с номером 4.5.6 — не выпуск) и 2025.12
status: published
added: 2026-11-14
tags:
  - Betaflight
  - LED_STRIP
  - WS2812
  - beeper
  - DShot beacon
  - rxfail
  - CLI
  - поиск аппарата
related:
  - bf-cli
  - bf-modes-osd
  - bf-adjustments
  - bf-failsafe
  - el-power-design
  - f-esc-firmware
next:
  - bf-hd-osd-video
source: i18n/en/content/betaflight/bf-led-buzzer.md
source_hash: 03081cbe565f
---

## summary
Лента WS2812/SK6812, пищалка и DShot beacon («пищат моторы») показывают состояние аппарата и помогают найти его в траве. Модуль разбирает их по исходнику Betaflight 2025.12 (отличия 4.5 названы на месте): питание, ток и уровень сигнала ленты, `resource LED_STRIP` и почему светодиод на таймере мотора ломает DShot, синтаксис `led`, палитру `color` с инвертированной насыщенностью, `mode_color`, профили RACE/BEACON/STATUS; все условия `beeper` с приоритетами и звуком, точный код RX_LOST / RX_LOST_LANDING и роль флага WAS_EVER_ARMED, `rxfail` для тумблера BEEPER, `beacon` и порядок поиска упавшего аппарата. Лабораторные: Python-порт парсера и цветовой математики прошивки (сетка 16×16, бюджет тока, маски бипера, таймлайн маяка) и второй скрипт — таблица условий из исходника, `rxfail`, «кто пищит после краша» в четырёх сценариях; затем стол без пропов: мультиметр до питания, ток ленты, проверка RX_LOST, rxfail и маяка.

## theory
### Железо ленты
WS2812 (WS2811, SK6812) — светодиод со встроенным драйвером, три провода: **5 В, GND, DIN**. Пад LED на плате → `DIN` первого, `DOUT` → `DIN` следующего; номер = порядок по проводу с нуля. Две ленты параллельно от одного `DIN` показывают одно и то же.

- **Ток (ориентир курса).** До 60 мА на светодиод при полном белом (≈ 20 мА на канал при значении 255), 20 мА в среднем — грубое правило Adafruit. Документация Betaflight: NeoPixel Jewel 7 в белом ≈ 350 мА. Оценка: I ≈ N · 3 · 20 мА · V / 255, где V = 255 · `ledstrip_brightness` / 100 (целочисленно, как в прошивке); в Python — `n*3*20*(255*b//100)/255`. 16 белых на 100 % — 960 мА, 32 — 1.92 А, почти 10 Вт.
- **Проверка BEC (ориентир курса).** Запас = I_BEC − I_прочих − I_ленты, и он должен быть не меньше 20 % от (I_BEC − I_прочих). Пример: BEC 2 А, приёмник, камера и GPS 0.9 А, 16 белых 0.96 А → запас +140 мА при требуемых 220 мА → лента на отдельный BEC. Мигание failsafe 4 Гц со скважностью 50 % даёт в среднем половину, но пик — полный ток.
- **Почему не от 5 В платы.** BEC полётника (1–3 А, смотри спецификацию) уже кормит приёмник, камеру, GPS. Длинная лента на белом просаживает шину — страдают приёмник и сам FC. Документация советует отдельный BEC (или половину ленты от другого BEC) с **общей землёй**.
- **Уровень.** DIN считает «1» от 0.7·VDD: при 5 В это 3.5 В, а пин MCU даёт 3.3 В. Решения: буфер 74AHCT125/74HCT245 от 5 В (Adafruit) или питание ленты ниже 4.7 В через диод в плюсе (3.3 / 0.7 = 4.71 В — рецепт документации Betaflight).
- **Обвязка (Adafruit).** Резистор 300–500 Ом в линии данных у первого светодиода, не у FC; конденсатор 500–1000 мкФ ≥ 6.3 В на питании ленты; на живой цепи — земля первой, данные последними.

### Сборка, ресурс, таймер
Cloud Build: опция `LED_STRIP`, `LED_STRIP_64` — 64 светодиода вместо 32 (на F411 сборка не пройдёт). Без опции `config.c` снимает `feature LED_STRIP` при каждой загрузке. Пин: `resource LED_STRIP 1 <пин>`, обычно уже задан конфигом платы.

Драйвер (`light_ws2811strip_hal.c`, на F4 — `light_ws2811strip_stdperiph.c`) забирает **таймер** пина и **поток DMA**, затем переписывает предделитель и период всего таймера под 800 кГц: бит 1.25 мкс, «1» ≈ 2/3 периода, «0» ≈ 1/3. Нет DMA или канал занят — инициализация молча возвращает false: лента тёмная, моторы целы.

Опасно, когда LED на **том же таймере, что и мотор**. У таймера одна база (PSC/ARR) на 4 канала, а DShot через DMA ставит свою: DSHOT600 = 12 МГц × 20 тиков (`pwm_output_dshot.c`). Лента инициализируется **после** моторов (`fc/init.c`) и перебивает предделитель, а DShot на каждом кадре переписывает период (ARR) под себя. Ломаются оба: мотор получает посылку не той скорости (ESC не стартует или пищит «нет сигнала»), лента — мусор. С `dshot_bitbang` (AUTO: на F4 — при bidirectional DShot, на остальных MCU — всегда, кроме PROSHOT) нужен таймер-метроном TIM1 или TIM8. `bbFindPacerTimer()` ищет его уже после ленты и обходит занятые. Если LED взял последний подходящий (на F411 есть только TIM1), моторам ставится `motorWriteNull`, и они не крутятся.

Проверка: `resource`, `timer show` (рядом в одном `TIMn:` строки `LED_STRIP` и `MOTOR 4` — конфликт), `dma show` (`DMA2 Stream 7: LED_STRIP`). Перенос — `timer <пин> list`, затем `resource`/`timer`/`dma pin`, `save` (подробно в `bf-cli`).

### Строка `led`
`led <i> <x>,<y>:<направления>:<функции>:<цвет>`, i = 0…31. По `parseLedStripConfig()`:
- **x, y** 0…15 — `atoi` и маска 4 бита: 17 молча станет 1. 0,0 — северо-запад, нос сверху.
- **Направления** `N E S W U D`. Функция `F` берёт цвет **первого бита в порядке N,E,S,W,U,D**: «SE» = цвет E (DARK_VIOLET), а не S (RED).
- **Базовая функция** — одна: `C` цвет, `F` режим/ориентация, `A` арм, `L` заряд, `S` RSSI, `G` GPS, `R` кольцо тяги; в 2025.12 добавлены `P` шкала GPS, `E` шкала батареи, `U` высота (в 4.5 их нет). Каждая базовая буква перезаписывает прежнюю.
- **Оверлеи** — любые: `T` по AUX, `Y` радуга, `O` сканер Ларсона, `B` мигание, `V` цвет по частоте VTX, `I` поворотники по стикам, `W` предупреждения. Блок функций ≤ 10 символов, иначе ошибка.
- **Цвет** — индекс палитры 0…15; 16 и больше молча станут 0.

Ловушка: строка, упакованная в ноль (`0,0::C:0`), **заканчивает ленту** — `updateLedCount()` считает до первой нулевой записи. Ноль в середине отрежет хвост.

Поведение функций в STATUS:
- `L`/`S`: оттенок = max(−30 + 1.5·процент, 0): красный ≤ 20 %, жёлтый 60 %, зелёный 100 %. Заряд считается по мАч при `bat_capacity` > 0, иначе по напряжению между `vbat_min_cell_voltage` и `vbat_max_cell_voltage` — датчик тока не обязателен.
- `A`: дизарм — зелёный, арм — синий.
- `W`: цикл 1.6 с из окон по 0.4 с: арм запрещён (зелёный), батарея не OK (красный, если задан датчик напряжения), failsafe (жёлтый/синий), переворот после краша (пурпурный). Цвета жёсткие. «Не OK» включает NOT_PRESENT: на USB без АКБ W мигает красным — норма.
- `B`: две вспышки по 100 мс каждые 1.5 с; `R`: в арме бегущий огонь, быстрее с газом.

### Палитра и `mode_color`
`color <i> <h>,<s>,<v>`: i 0…15, H 0…359, S и V 0…255. Насыщенность **инвертирована** (`hsvToRgb24()`: `sat = 255 − s`): S = 0 — чистый цвет, 255 — белый. Поэтому WHITE = `0,255,255`, RED = `0,0,255`. Число за пределом — ошибка, и цвет обнуляется в чёрный. По умолчанию: 0 BLACK, 1 WHITE, 2 RED, 3 ORANGE, 4 YELLOW, 5 LIME_GREEN, 6 GREEN, 7 MINT_GREEN, 8 CYAN, 9 LIGHT_BLUE, 10 BLUE, 11 DARK_VIOLET, 12 MAGENTA, 13 DEEP_PINK, 14–15 чёрные.

`mode_color <режим> <функция> <цвет>`: режимы 0–5 (ORIENTATION, HEADFREE, HORIZON, ANGLE, MAG, BARO) × направления 0–5 — цвета для `F` (приоритет HEADFREE, MAG, HORIZON, ANGLE, иначе ORIENTATION; BARO не используется). По умолчанию ORIENTATION:
- N WHITE
- E DARK_VIOLET
- S RED
- W DEEP_PINK
- U BLUE
- D ORANGE
`mode_color 6 <0…7> <цвет>` — особые: дизарм, арм, анимация, фон, фон мигания, GPS без спутников / без фикса / фикс. `mode_color 7 0 <канал>` — канал оверлея `T` (по умолчанию 3, газ).

### Профили и яркость
- **STATUS** (по умолчанию) — всё, что выше.
- **RACE** — вся лента в `ledstrip_race_color`; BLACK = цвет по частоте VTX.
- **BEACON** — мигание `ledstrip_beacon_color`, период `ledstrip_beacon_period_ms` 500, горит `ledstrip_beacon_percent` 50 % → **2 вспышки/с** (документация пишет «раз в секунду» — код с ней расходится).

В RACE и BEACON при активном failsafe (stage 2, держится после failsafe-дизарма до возврата связи) или режиме BEEPER лента мигает цветом `ledstrip_visual_beeper_color` с периодом `BEACON_FAILSAFE_PERIOD_US = 250` и скважностью 50 % (`applySimpleProfile()`). Имя и комментарий «2Hz» врут: значение идёт в `millis() %`, это 250 мс — **4 вспышки/с**. `ledstrip_visual_beeper = ON` действует только в RACE/BEACON; в STATUS W-светодиоды мигают с пищалкой всегда, когда нет предупреждений.

`ledstrip_brightness` 5…100 умножает V (`v·brightness/100`) — ток падает пропорционально. Режим LEDLOW (id 15) гасит ленту.

Профиль с пульта: `adjrange` с функцией 30 (LED_PROFILE), выбор из 3: < 1300 мкс RACE, 1300–1699 BEACON, ≥ 1700 STATUS. Бипа нет, в EEPROM не пишется. На OSD элемент Adjustment range показывает метку «LED PROFILE»; яркость с пульта — функция 31 LED_DIMMER (выбор, 100 позиций, метка «LED DIMMER»). Обе метки и функция 31 появились в 2025.12. В 4.5 метки **нет**: `adjustmentLabels[]` кончается на «OSD PROFILE», и элемент читает указатель за концом массива — текст непредсказуем.

### Пищалка: железо и CLI
Активная пищалка пищит от постоянного тока; пин MCU её не тянет, на плате стоит транзисторный ключ (пады обычно BZ+ — питание, BZ− — ключ). Пассивной нужен `beeper_frequency` — ШИМ 50 % на таймере пина; 0 — активная.

`beeper_inversion` проверяй по коду, не по имени: `systemBeep()` пишет в пин `inverted ? on : !on`. ON — «пищать» = высокий уровень (база NPN-ключа), OFF — низкий. `beeper_od` = ON — открытый сток. Умолчание от платы (`pg/beeper_dev.c`): с `BEEPER_INVERTED` в конфиге — ON/OFF, без него — OFF/ON. Текущие значения всех трёх — `get beeper`.

Маска выключенных условий хранится в `beeper_off_flags`, но это не `set`-переменная — её меняет команда `beeper` (или Configurator по MSP, `MSP_SET_BEEPER_CONFIG`). По умолчанию 0: включено всё.
- `beeper` — строка `Disabled:` со списком выключенных (или `none`).
- `beeper list` — `Available:`, все имена текущей версии.
- `beeper -ИМЯ` выключает, `beeper ИМЯ` включает, `beeper -ALL` / `beeper ALL` — все сразу; в `diff` выключенное выглядит как `beeper -RX_LOST`.
- Имя сравнивается **по префиксу без регистра**, берётся первое совпадение в таблице: `beeper -RX` выключит RX_LOST.

Режимы на тумблерах (`aux`, id по `msp_box.c`):
- **13 BEEPER** — пока активен, `beeperUpdate()` каждые 10 мс просит RX_SET, и пищалка звучит непрерывно 0.1 с / 0.1 с
- **52 BEEPER MUTE** — `beeper()` сразу глушит всё, включая RX_LOST, а с ним и маяк RX_LOST; маяк RX_SET в 2025.12 (тумблер BEEPER при живой связи) MUTE не глушит
- **37 GPS BEEP SATELLITE COUNT** — число спутников (при фиче GPS)
- **15 LEDLOW** — гасит ленту

### Условия, приоритеты, звук
Бит маски = `1 << (номер в beeperMode_e − 1)` (`BEEPER_GET_FLAG`), а не номер строки таблицы. Приоритет — второе поле `beeperTable[]`, 0 — высший. Звук — из массивов `beep_*` (единица 10 мс): «+500 −500» — 500 мс звук, 500 мс пауза; повтора внутри последовательности нет, повторяет вызывающий код. Таблица — вывод скрипта шага 6 по исходникам 4.5.3 и 2025.12.5.

| Условие | Бит 4.5 / 2025.12 | Приор. | Звук, мс | Когда звучит |
|---|---|---|---|---|
| GYRO_CALIBRATED | 0 | 0 | 3 × (+200 −100) | после калибровки гиро при старте; калибровка компаса успешна |
| RX_LOST | 1 | 1 | +500 −500 | потеря связи; условие по версиям — в подразделе ниже |
| RX_LOST_LANDING | 2 | 2 | SOS | в арме в фазе AUTO-LAND или GPS Rescue failsafe |
| DISARMING | 3 | 3 | +150 −50 +150 −50 | дизарм |
| ARMING | 4 | 4 | +300 −50 +50 −50 | арм без фичи GPS |
| ARMING_GPS_FIX | 5 | 5 | +50 −50 +150 −50 +50 −50 +150 −300 | арм с GPS, спутников ≥ `gps_rescue_min_sats` |
| ARMING_GPS_NO_FIX | 23 / 22 | 6 | 3 × (+300 −50) | арм с GPS, спутников меньше |
| BAT_CRIT_LOW | 6 | 7 | +500 −20 | батарея CRITICAL (при `use_vbat_alerts`) |
| BAT_LOW | 7 | 8 | +250 −500 | батарея WARNING (при `use_vbat_alerts`; с `use_consumption_alerts` — и по мАч) |
| GPS_STATUS | 8 | 9 (звучит как MULTI_BEEPS, 14) | n × (+50 −100), последняя пауза 500 | режим 37: число спутников при фиксе, > 4; бит GPS_STATUS только разрешает старт, звук гейтит бит MULTI_BEEPS |
| RX_SET | 9 | 10 | +100 −100 | режим BEEPER (13); ещё — подтверждение HEADADJ |
| ACC_CALIBRATION / _FAIL | 10 / 11 | 11 / 12 | 2 × (+50 −50) / +200 −150 +350 −50 | калибровка акселерометра, старт и сбой калибровки компаса |
| READY_BEEP | 12 | 13 | мелодия, 7 нот | один раз в дизарме, когда GPS готов |
| MULTI_BEEPS | 13 | 14 | собирается на ходу | подтверждения (save, профили, подстройки) и коды запрета арма |
| DISARM_REPEAT | 14 | 15 | −1000 +100 | стик дизарма удерживается |
| ARMED | 15 | 16 | −2450 +100 −50 | в арме с MOTOR_STOP без airmode, газ внизу |
| SYSTEM_INIT | 16 | 17 | 10 × 25 мс при загрузке | загрузка (`fc/init.c`, мимо очереди) |
| ON_USB | 17 | 18 | — | особое: если **выключено** и батареи нет — молчит всё |
| BLACKBOX_ERASE | 18 | 19 | 2 × (+50 −50) | стирание флеша окончено |
| CRASHFLIP (в 4.5 — CRASH_FLIP) | 19 | 20 | +200 −150 +350 −50 | активен переворот после краша |
| CAM_CONNECTION_OPEN / CLOSE | 20 / 21 | 21 / 22 | короткие трели | эмуляция кнопок RunCam |
| RC_SMOOTHING_INIT_FAIL (только 4.5) | 22 | 23 | 3 × (+100 −100) +500 −250 | в арме фильтры RC smoothing не готовы; в 2025.12 удалено |

Как `beeper()` выбирает звук (4.5 и 2025.12 одинаково): запрос с номером приоритета ≥ текущего (0 — высший) игнорируется — тот же режим не перезапускается, BAT_LOW (8) не прервёт RX_LOST (1), а RX_LOST прервёт что угодно, кроме калибровки гиро. Важная деталь: бит в `beeper_off_flags` только не даёт включить звук (`BEEP_ON`), а последовательность идёт — и **занимает очередь**. Выключенный `beeper -RX_LOST` молчит, но BAT_LOW и RX_SET всё равно не прорвутся, а DShot-маяк по RX_LOST (управляется `beacon`, не `beeper`) продолжит работать.

Из-за переименования CRASH_FLIP → CRASHFLIP и удаления RC_SMOOTHING_INIT_FAIL строки `beeper -CRASH_FLIP` и `beeper -RC_SMOOTHING_INIT_FAIL` из `diff` 4.5 в 2025.12 дадут ошибку, а маска с битом 23 в 2025.12 ничего не значит: ARMING_GPS_NO_FIX переехал на бит 22.

### RX_LOST, RX_LOST_LANDING и WAS_EVER_ARMED
Оба условия ставит `failsafeUpdateState()` (`flight/failsafe.c`), которую планировщик зовёт каждые 10 мс. Условие RX_LOST в двух версиях:

```c
// 4.5.3, flight/failsafe.c:251
if (!receivingRxData && (armed || ARMING_FLAG(WAS_EVER_ARMED))) { beeperMode = BEEPER_RX_LOST; }
// 2025.12.5, flight/failsafe.c:252
if (!receivingRxData && !usbCableIsInserted()) { beeperMode = BEEPER_RX_LOST; }
```

Что стоит за словами:
- **`receivingRxData`** — это `rxLinkState == FAILSAFE_RXLINK_UP`. Через 100 мс (4.5) / 150 мс (2025.12, `RXLOSS_TRIGGER_INTERVAL`) без пакетов появляется только RXLOSS в OSD; `receivingRxData` становится false через `failsafe_delay` (по умолчанию 15 = 1.5 с, не меньше 100 мс) от последнего хорошего пакета, и RX_LOST начинается тогда же, когда у армленого аппарата Stage 2. Вернулась связь — RX_LOST идёт ещё `failsafe_recovery_delay`, пока `rxLinkState` не станет UP. При загрузке состояние уже DOWN, но функция не работает первые 5 с (`FAILSAFE_POWER_ON_DELAY_US`): включил аппарат без пульта — RX_LOST не раньше 5 с.
- **`WAS_EVER_ARMED`** взводит `disarm()` (`fc/core.c:440`; в 2025.12 — `core.c:498`, `crashFlipModeActive`) — при дизарме, а не при арме, и **не** после дизарма из переворота после краша (`!flipOverAfterCrashActive`). Флаг живёт в RAM: перезагрузка FC его сбрасывает. Поэтому в 4.5 «выключил пульт на столе — тишина» (не было арма), а аппарат, у которого FC перезагрузился от удара или отскока разъёма, после падения **молчит**.
- **`usbCableIsInserted()`** (`drivers/usb_io.c`) — это пин USB detect **или** установленное VCP-соединение с компьютером. С компьютером RX_LOST молчит на любой плате; от USB-зарядки (без обмена с хостом) — только если у платы есть пин USB detect, иначе звучит. Для теста отключи USB и перезапусти FC от батареи (оценка курса, не проверено на железе: на F4 без контроля VBUS состояние VCP может сброситься не сразу после выдёргивания кабеля). Дальше в модуле «условие RX_LOST» — ссылка на этот подраздел.

RX_LOST_LANDING (SOS) ставится только в фазах `FAILSAFE_LANDING` (AUTO-LAND) и `FAILSAFE_GPS_RESCUE` и только `if (armed)` (`failsafe.c:354`, `:378`). При DROP фаза сразу `FAILSAFE_LANDED` → дизарм → дальше RX_LOST. После дизарма в конце AUTO-LAND RX_LOST (приоритет 1) сразу перебивает SOS (2).

{{lesson:bf-failsafe|Стадии failsafe, `failsafe_delay` и процедуры DROP / AUTO-LAND / GPS Rescue, которые здесь задают момент и вид сигнала.}}

### `rxfail` и тумблер BEEPER
`rxfail <канал> <a|h|s> [мкс]` задаёт, что FC подставит в канал, когда тот невалиден (`rx/rx.c`, `getRxfailValue()`). Канал — индекс 0…17 после `map`: 0–3 крен, тангаж, рыскание, газ; **AUXn = 3 + n** (AUX4 = 7, AUX7 = 10). Режимы из `rxFailsafeModesTable[]` (`cli/cli.c`):
- `a` (auto) — только каналы 0–3: стики в `mid_rc`, газ в `rx_min_usec` (в 3D — середина). Для AUX — `###ERROR IN rxfail: PARSING FAILED###`.
- `h` (hold) — последнее хорошее значение; при failsafe с тумблера — текущее. Умолчание всех AUX.
- `s <мкс>` (set) — фиксированное значение, для любого канала. Хранится шагом 25 мкс от 750: значение = 750 + 25·⌊(v − 750)/25⌋ после ограничения 750–2250. `s 1990` станет 1975, `s 2500` молча станет 2250 (ошибка «value out of range» недостижима). Без числа — `INVALID ARGUMENT COUNT`, число после `h` — `PARSING FAILED`, канал 18 и выше — `CHANNEL NOT BETWEEN 0 AND 17`.
- `rxfail` без аргументов печатает все 18 строк, `rxfail 10` — одну.

Когда это срабатывает: 300 мс (`MAX_INVALID_PULSE_TIME_MS`) от последнего хорошего пакета держится последнее значение, затем все каналы получают значения `rxfail`. Это работает **и в дизарме** — состояние failsafe тут ни при чём, — и сразу после загрузки без пульта (через 300 мс). В Stage 2 стики FC заменяет сам (центр и `failsafe_throttle`), AUX по-прежнему идут по `rxfail`.

Пример — раскладка `bf-modes-osd`, BEEPER на AUX7 в диапазоне 1700–2100: `rxfail 10 s 2000`, `save`. Через ~0.3 с после потери связи режим BEEPER включается сам: RX_SET +100 −100, лента в RACE/BEACON мигает 4 Гц, в 4.5 при `beacon RX_SET` пищат и моторы. Чего ждать по версиям (сценарии шага 6):
- **Обычный краш** (был арм, батарея на месте): через `failsafe_delay` приходит RX_LOST — приоритет 1 против 10 у RX_SET, дальше слышен ритм RX_LOST. До его прихода (0.3 с … `failsafe_delay`) звучит RX_SET, потом rxfail меняет только ленту.
- **FC перезагрузился от удара** (WAS_EVER_ARMED сброшен): 4.5 без rxfail молчит, с rxfail пищит с 0.3 с, маяк моторов — с 1.24 с (времена модели шага 6, от загрузки). 2025.12 и так даёт RX_LOST с 5 с; rxfail добавляет звук сразу и мигание ленты. Маяк RX_SET в 2025.12 работает только при живой связи (`failsafeIsReceivingRxData()`), поэтому моторы здесь пищат только по RX_LOST.

Предосторожности: других режимов на этом канале в этом диапазоне быть не должно — `s 2000` включит при потере связи и FLIP OVER AFTER CRASH, и PREARM, если они там висят (проверь `aux`). Без пульта плата на столе пищит 0.1/0.1 с — значит, настройка работает. Тест без выключения пульта: тумблер FAILSAFE (STAGE1) применяет `s` сразу, а каналы в `h` пропускает текущими.

### DShot beacon и маяк ESC
ESC пищит обмотками мотора по DShot-команде BEACON1…5 (`beeper_dshot_beacon_tone`, по умолчанию 1); нужен протокол DShot. Условия — только RX_LOST и RX_SET, и **по умолчанию оба выключены** (`DEFAULT_DSHOT_BEACON_OFF_FLAGS = DSHOT_BEACON_ALLOWED_MODES`; в сборках RACE_PRO RX_SET включён): включай `beacon RX_LOST`. Синтаксис `beacon` тот же, что у `beeper`.

`beeperUpdate()` шлёт команду только при `!areMotorsRunning()` (не в арме, не при тесте моторов), не раньше 1.2 с после дизарма (`DSHOT_BEACON_GUARD_DELAY_US`), не во время попытки арма и не чаще раза в 450 мс (`DSHOT_BEACON_MODE_INTERVAL_US`). В 2025.12 маяк RX_LOST идёт, пока звучит последовательность RX_LOST и нет USB, а RX_SET — пока активен режим BEEPER и связь жива; на деле раз в ~0.45 с. В 4.5 интервалов было два — 450 мс (RX_SET) и 950 мс (RX_LOST), проверка шла только в моменты переключения пищалки (на деле ~0.5 и ~1.0 с), условий про USB и связь не было, а маяк шёл по **текущей** последовательности: при `beacon RX_SET` без `beacon RX_LOST` RX_LOST вытесняет RX_SET, и моторы молчат. В арме маяк прошивка не пустит. ESC пищит до ~250 мс (комментарий в коде), и обмотки под током около половины времени (оценка курса: ~250 мс из 450–520 мс; в 2025.12 так же и при RX_LOST): моторы и ESC греются, батарея садится — минутами на столе не держи.

Собственный маяк Bluejay (beacon delay, по умолчанию 10 мин без газа) работает от потока DShot-кадров с нулевым газом, а дизармленный FC шлёт их и без пульта — поэтому он тоже звучит после потери связи, но только при живом FC и батарее.

{{lesson:f-esc-firmware|Маяк ESC против DShot beacon: beacon delay и beacon strength Bluejay, поведение AM32 и что нужно каждому источнику писка.}}

### Найти упавший аппарат
| Источник | Питание | Должно быть живо | Когда звучит | Батарея отлетела |
|---|---|---|---|---|
| Пищалка FC: RX_LOST | силовая АКБ через BEC FC | FC | через `failsafe_delay` после потери связи при выполненном условии RX_LOST (см. выше) | молчит |
| Пищалка FC: тумблер BEEPER или `rxfail … s` | то же | FC; для тумблера — связь | тумблер — сразу; rxfail — через 0.3 с после потери связи | молчит |
| DShot beacon | силовая АКБ (ESC) | FC, ESC, DShot | как RX_LOST / RX_SET, ≥ 1.2 с после дизарма; интервалы — в «DShot beacon и маяк ESC» | молчит |
| Маяк ESC (Bluejay) | силовая АКБ | ESC и поток DShot от FC | через beacon delay без газа (10 мин по умолчанию), от пульта не зависит | молчит |
| Лента RACE/BEACON, 4 Гц | 5 В от АКБ | FC | failsafe активен (потеря в воздухе) или режим BEEPER | гаснет |
| Автономная пищалка со своей ячейкой | своя | ничего | пропало питание от аппарата | **пищит** |

{{diagram:bf-buzzer-find-tree|Что пищит после падения (2025.12): без батареи — только автономная пищалка; с батареей и связью — тумблер BEEPER; без связи — RX_LOST и маяк моторов, если FC не видит USB; маяк Bluejay от USB не зависит.}}

Порядок поиска:
1. Не выключай пульт сразу. Запомни последний кадр и направление; VTX во время failsafe не снижает мощность (`bf-failsafe`) — картинка в очках помогает идти на сигнал.
2. Связь ещё есть — тумблер BEEPER: пищалка 0.1/0.1 с, лента 4 Гц, моторы при `beacon RX_SET`.
3. Связи нет или аппарат далеко — выключи пульт. Через `failsafe_delay` пойдёт RX_LOST 0.5/0.5 с (условие — в подразделе RX_LOST), моторы — при `beacon RX_LOST`; на случай перезагрузки FC страхует `rxfail` на канале BEEPER.
4. Иди по звуку, останавливаясь. Предупреждения о батарее за RX_LOST не слышны (приоритет 8 против 1), а пищалка, маяк и лента садят АКБ — ищи сразу.
5. Тишина при целом аппарате — отлетевшая батарея или мёртвый FC: выручит только автономная пищалка.

### Справочная таблица
| Переменная / команда | Умолчание | Диапазон | Смысл | 2025.12 против 4.5 |
|---|---|---|---|---|
| `feature LED_STRIP` | вкл. на ненастроенной плате | — | задача ленты, 60 Гц | так же |
| `resource LED_STRIP 1 <пин>` | конфиг платы | пин с таймером и DMA | выход данных | так же |
| `led <i> x,y:dir:fn:col` | все 0 | i 0–31 (63 с LED_STRIP_64) | раскладка; ноль = конец | + функции `P`, `E`, `U` |
| `color <i> h,s,v` | палитра выше | 0–15; 359/255/255 | S инвертирована | так же |
| `mode_color <m> <f> <c>` | см. выше | m 0–7 | режимы, особые, AUX | так же |
| `ledstrip_profile` | STATUS | RACE/BEACON/STATUS | профиль | так же; + функция 31 LED_DIMMER и метки OSD |
| `ledstrip_race_color` | ORANGE | 14 имён | BLACK = по VTX | так же |
| `ledstrip_beacon_color` | WHITE | 14 имён | цвет BEACON | так же |
| `ledstrip_beacon_period_ms` | 500 | 50–10000 | период BEACON | так же |
| `ledstrip_beacon_percent` | 50 | 0–100 | доля «горит» | так же |
| `ledstrip_beacon_armed_only` | OFF | OFF/ON | BEACON только в арме | так же |
| `ledstrip_visual_beeper` | OFF | OFF/ON | лента с пищалкой (RACE/BEACON) | так же |
| `ledstrip_visual_beeper_color` | WHITE | 14 имён | и цвет мигания failsafe / BEEPER | так же |
| `ledstrip_brightness` | 100 | 5–100 | V × процент | так же |
| `ledstrip_grb_rgb` | GRB | GRB/RGB/GRBW | GRBW: SK6812 RGBW, W = min(R,G,B) | так же |
| `ledstrip_rainbow_delta` / `_freq` | 0 / 120 | 0–359 / 1–2000 | оверлей `Y` | так же |
| `beeper [-]ИМЯ`, `beeper list` | всё включено (`beeper_off_flags` = 0) | 24 условия + ALL | пищалка | 23 условия: CRASHFLIP, без RC_SMOOTHING_INIT_FAIL; бит ARMING_GPS_NO_FIX 23 → 22 |
| `beacon [-]ИМЯ` | оба выключены | RX_LOST, RX_SET | DShot beacon | один интервал 450 мс; RX_LOST — без USB, RX_SET — при живой связи |
| `beeper_dshot_beacon_tone` | 1 | 1–5 | тон BEACONn | так же |
| `beeper_inversion`, `beeper_od` | от платы | OFF/ON | активный уровень, открытый сток | так же |
| `beeper_frequency` | 0 | 0–16000 | 0 — активная, иначе ШИМ, Гц | так же |
| `rxfail <ch> a\|h\|s [мкс]` | 0–3 `a`, AUX `h` | ch 0–17; 750–2250, шаг 25 | значение канала при потере связи | так же |
| условие RX_LOST | — | — | нет RC-данных дольше `failsafe_delay` | 4.5: в арме или после арма; 2025.12: без USB |
| режимы `aux` | — | 13 BEEPER, 15 LEDLOW, 37 GPS BEEP SAT. COUNT, 52 BEEPER MUTE | тумблеры | так же |

### Место в системе

- **Получает:** таймер и поток DMA пина `LED_STRIP` (`bf-cli`); 5 В от отдельного BEC с общей землёй (`el-power-design`); состояния арма, батареи и потери связи — `rxLinkState` и фазы failsafe (`bf-failsafe`, `bf-arming-safety`); функции 30 и 31 подстроек для профиля и яркости (`bf-adjustments`).
- **Отдаёт:** коды запрета арма звуком; RX_LOST, DShot beacon и мигание ленты для поиска упавшего аппарата; цвет ленты по состоянию — пилоту и наблюдателю.
- **Если ошибиться здесь:** LED на одном таймере с мотором → лента перебивает предделитель, DShot идёт не той скорости, ESC не стартует; выглядит как неисправный регулятор, а ищется через `timer show` (`bf-cli`, `bf-servos-pwm`). Длинная лента на белом от 5 В полётника → шина проседает, страдают приёмник и сам FC (`el-power-design`). `rxfail … s` на канале, где висит ещё один режим, включит его при каждой потере связи (`bf-modes-osd`).

## practice
> **Паспорт лабораторной**
> - **Цель:** на портах логики прошивки разобрать строки `led`, цвета, бюджет тока, маски бипера и таймлайн RX_LOST и маяка, собрать конфиг ленты и бипера и проверить его на столе
> - **Оборудование и ПО:** Python 3, скрипты `examples/bf-led-buzzer/led_lab.py` и `lab2.py`, исходники 4.5.5 и 2025.12.5; свой аппарат с лентой и бипером, мультиметр, амперметр, отдельный BEC при нехватке
> - **Исходные данные:** строки `led` раскладки из теории; пример BEC 2 A и 0.9 A прочих нагрузок; модель «20 мА на канал при 255»; `failsafe_delay` = 15
> - **Шаги:** 1–6 — расчёт на Python (`led`, сетка, ток, маски, таймлайн, `rxfail`); 7 — конфиг; железо: 1–7 — стол без пропов (прозвонка, таймеры, ток, бипер, маяк, `rxfail`, профили); полёт — по желанию, ночью
> - **Ожидаемый результат:** вывод скриптов в заметках; ток худшего случая и запас BEC для своей раскладки; `timer show` / `dma show`; замеры тока при 100 и 30 %; записанные сигналы RX_LOST, маяка, BEEPER MUTE и `rxfail`
> - **Критерии зачёта:** `strip length = 10`, `total 380 mA`, `beeper_off_flags = 0x00020013`; маска `0x00020082`; 5 В под нагрузкой не ниже 4.75 В; маяк не раньше 1.2 с после дизарма; полностью — в «Самопроверке» в конце
> - **Типичные ошибки:** «SE» даёт фиолетовый — `F` берёт первый бит направления; `0,0::C:0` обрезает ленту; `beeper -RX` отключил нужный сигнал; LED на таймере мотора — ESC пищит «нет сигнала»; просадка 5 В — перезагрузка на белом
> - **Безопасность:** пропы сняты, АКБ через ограничитель тока; прозвонка до питания; прерывание — запах, горячая лента или BEC, перезагрузка FC, 5 В ниже 4.75 В, дёрнулся мотор или горячие моторы после маяка, включился другой режим при тесте rxfail; полёт — ночью, яркость 30 %, только где разрешено, площадка знакома днём, никого ближе 30 м, с наблюдателем, посадка при любом предупреждении

SITL Betaflight здесь собрать нельзя, а ленты и пищалки в SITL и нет. Основной путь — два скрипта на Python из репозитория курса: `examples/bf-led-buzzer/led_lab.py` (шаги 1–5) и `examples/bf-led-buzzer/lab2.py` (шаг 6); рядом лежит их общий модуль `bfsrc.py`. Таблиц прошивки в скриптах нет: они читают таблицы из исходника Betaflight, который ты скачаешь, и повторяют над ними логику прошивки. Ток — модель «20 мА на канал при 255», на железе её проверяют амперметром.

**Как повторить.** Нужен только Python 3, ставить ничего не надо. Исходники двух версий (собирать их не нужно): `git clone --depth 1 --branch 4.5.5 https://github.com/betaflight/betaflight.git ~/src/betaflight-4.5` (около 170 МБ) и `git clone --depth 1 --branch 2025.12.5 https://github.com/betaflight/betaflight.git ~/src/betaflight-2025.12` (около 250 МБ). Из папки, где лежит `examples/`, запусти две команды ниже. Первая печатает пять разделов, `== Step 1` … `== Step 5`, по одному на шаг, и с `--svg grid.svg` рисует раскладку с цветами в файл `grid.svg` (открой его в браузере). Вторая печатает пять разделов шага 6. Каждый блок вывода ниже — кусок этого вывода, а после блока сказано, как его читать.

Вывод шагов 1–5 снят на исходнике ветки `4.5-maintenance` (коммит `7dcc851`). В её `version.h` уже стоит 4.5.6, но такого выпуска нет: последний выпуск ветки 4.5.5. Код `src/` совпадает с ним, кроме номера версии в `version.h`; кроме него отличаются только сборочные файлы. Дальше в модуле это дерево названо «4.5-maintenance». Второй аргумент скрипта — дерево 2025.12 — нужен только для строки сравнения в шаге 4. Разбор `led`, палитра и маски в 2025.12 считаются так же; отличаются таблица условий пищалки, три новые базовые функции ленты (`P`, `E`, `U`) и тайминг маяка и условие RX_LOST в шаге 5 (разбор — в теории). Шаг 6 снят на 4.5.3 и 2025.12.5: скрипт читает `io/beeper.h`, `io/beeper.c`, `cli/cli.c`, `rx/rx.h`, а логику `flight/failsafe.c` и `rx/rx.c` портирует вручную; beeper.c/.h, failsafe.c, rx.c/.h в 4.5.3 и 4.5.5 одинаковы (cli.c отличается, но не в коде `rxfail`). Для повтора бери выпуск 4.5.5: на нём, на 4.5.3 и на 4.5-maintenance вывод обоих скриптов одинаковый.

```
python3 -I examples/bf-led-buzzer/led_lab.py ~/src/betaflight-4.5/src/main ~/src/betaflight-2025.12/src/main --svg grid.svg
python3 -I examples/bf-led-buzzer/lab2.py ~/src/betaflight-4.5/src/main ~/src/betaflight-2025.12/src/main
```

### Шаг 1. Разбор строк `led`
Ядро — порт `parseLedStripConfig()`:

```python
    x, y = int(out[0] or 0) & 0xF, int(out[1] or 0) & 0xF   # atoi, then CALCULATE_LED_XY masks 4 bits
    d = sum(1 << i for i, c in enumerate(DIRS) if c in out[2])
    fn, ov = 0, 0
    for ch in out[3]:
        if ch in FUNCS:
            fn = FUNCS.index(ch)          # every base letter overwrites: the last one wins
        if ch in OVLS:
            ov |= 1 << OVLS.index(ch)
    col = int(out[4] or 0)
    col = 0 if col >= 16 else col
    packed = ((x << 4) | y) | (fn << 8) | (ov << 12) | (col << 22) | (d << 26)
```

```text
led 3 14,1:EN:FW:0     -> 0x0C0401E1  prints 'led 3 14,1:NE:FW:0'
led 4 14,14:SE:FW:0    -> 0x180401EE  prints 'led 4 14,14:ES:FW:0'
led 10 0,0::C:0         -> 0x00000000  prints 'led 10 0,0::C:0'
strip length = 10 (updateLedCount stops at the first all-zero entry; led 10 0,0::C:0 is that terminator)
  1,1:NW:FCW:0           -> '1,1:NW:CW:0'  packed 0x24040011
  17,1::C:2              -> '1,1::C:2'  packed 0x00800011
  3,3::C:16              -> '3,3::C:0'  packed 0x00000033
  1,1:NW:FWIOBYTVACL:0   -> PARSE ERROR (cliShowParseError)
```

`led` печатает направления в порядке NESWUD, базовую функцию первой — так выглядит `diff`. «FCW» молча стал «CW», x = 17 — единицей, цвет 16 — нулём; ошибку дал только блок из 11 символов.

### Шаг 2. Сетка и цвета
Раскладка: 0–3 на передних лучах (NW/NE), 4–7 на задних, 8–9 в центре с `L`. Цвета в STATUS при дизарме и 100 % заряда:

```text
  led 3: fn F dirs NE hsv (0, 255, 255) -> rgb (255, 255, 255)   60.0 mA
  led 4: fn F dirs ES hsv (270, 0, 255) -> rgb (127, 0, 255)   30.0 mA
  led 6: fn F dirs SW hsv (0, 0, 255) -> rgb (255, 0, 0)   20.0 mA
  led 8: fn L dirs    hsv (120, 0, 255) -> rgb (0, 255, 0)   20.0 mA
  total 380 mA (model, 20 mA per channel at 255)
  L function at battery  20 %: hue   0 -> rgb (255, 0, 0)
  L function at battery  60 %: hue  60 -> rgb (255, 255, 0)
quadrants (updateDimensions): north y<=7, south y>=8, west x<=7, east x>=8
```

{{diagram:bf-led-grid-layout|Раскладка лабораторной так, как её покажет прошивка: «SE» на задних правых даёт фиолетовый, а не красный — F берёт первый бит направления в порядке N,E,S,W; исправление — направление `S`.}}

Задние правые фиолетовые — ловушка порядка направлений. Исправление: `led 4 14,14:S:FW:0`, `led 5 13,13:S:FW:0`.

### Шаг 3. Бюджет тока
```text
  10 LEDs all WHITE, brightness 100 % -> rgb (255, 255, 255) ->    600 mA (3.00 W at 5 V)
  32 LEDs all WHITE, brightness 100 % -> rgb (255, 255, 255) ->   1920 mA (9.60 W at 5 V)
  32 LEDs all WHITE, brightness  30 % -> rgb (76, 76, 76) ->    572 mA (2.86 W at 5 V)
  GRBW (SK6812 RGBW) white at 100 %: R,G,B + W=min(r,g,b) all on -> 80 mA per LED in the model
  budget: BEC 2.0 A - other 5 V loads 0.9 A - strip 1920 mA = -820 mA for 32 LEDs at 100 % -> separate 5 V BEC
```

BEC 2 А и 0.9 А прочих нагрузок — пример, подставь свои. Считай худший случай — белый на 100 %: BEACON, визуальный бипер и failsafe дают белый в поле.

{{diagram:chart-bf-led-current|Ток ленты растёт линейно с ledstrip_brightness: 32 белых светодиода на 100 % (1.92 А) не помещаются в запас BEC 1.1 А, на 30 % — помещаются (572 мА).}}

### Шаг 4. Маски бипера
Бит = `1 << (enum − 1)` по `beeperMode_e`, а не по таблице:

```text
    'beeper -GYRO' -> Disabled GYRO_CALIBRATED
    'beeper -ON_USB' -> Disabled ON_USB
    'beeper -RX' -> Disabled RX_LOST
    'beeper -ARM' -> Disabled ARMING
  beeper_off_flags = 0x00020013 -> off: ['GYRO_CALIBRATED', 'RX_LOST', 'ARMING', 'ON_USB']
    'beacon RX_LOST' -> Enabled RX_LOST
  dshotBeaconOffFlags = 0x00000200 -> beacon fires on: ['RX_LOST']
  decode 0x00800000: ['ARMING_GPS_NO_FIX']
  2025.12: removed ['CRASH_FLIP', 'RC_SMOOTHING_INIT_FAIL'], added ['CRASHFLIP']; ARMING_GPS_NO_FIX bit 23 -> 22
```

Первые две команды (`-GYRO`, `-ON_USB`) — как в типичном `diff` гоночного аппарата. `beeper -RX`, набранное «для краткости», выключило самый нужный сигнал. Маски между 4.5 и 2025.12 не переносимы — переноси именами (и помни, что имя CRASH_FLIP в 2025.12 пишется CRASHFLIP).

### Шаг 5. Таймлайн RX_LOST и маяка
Модель `beeperUpdate()` на 100 Гц, `beacon RX_LOST` включён; «TX off» — момент, когда прошивка признала потерю сигнала:

```text
  A) never armed since power-up, TX off at 0 s: buzzer starts 0 times, DShot beacons 0
  B) armed 0 s, disarmed 1.0 s, TX off 1.5 s: buzzer on at [1.5, 2.51, 3.52, 4.53, 5.54] s
     DShot beacon at [2.5, 3.51, 4.52, 5.53] s (guard 1200 ms after disarm, interval > 950 ms)
  C) armed and TX off at 1.5 s (stays armed in this model): buzzer 5 starts, DShot beacons 0 (motors running)
  D) BEEPER switch on at 0 s, disarmed: buzzer on at [0.0, 0.21, 0.42, 0.63, 0.84, 1.05, 1.26, 1.47] ... s
     DShot beacon at [0.0, 0.52, 1.04, 1.57, 2.09, 2.62] ... s (beacon RX_SET on, interval > 450 ms)
```

A — «выключил пульт на столе, а он молчит»: не было арма. B — первый маяк не раньше 2.2 с (дизарм + 1.2), затем раз в ~1 с. C — в арме маяка нет. D — тумблер BEEPER: маяк каждые ~0.52 с.

### Шаг 6. Условия, `rxfail` и «кто пищит после краша»
Скрипт берёт таблицы пищалки из обоих деревьев и портирует `cliRxFailsafe()`, `beeper()`, `beeperUpdate()` (обе версии), условие RX_LOST и 300 мс удержания канала. Тики 10 мс, `failsafe_delay` = 15, оба `beacon` включены. Раздел 1 вывода — таблица условий в теории, раздел 5 — пример BEC из «Железа ленты» (16 белых, +140 мА при нужных 220). Запуск — вторая команда в начале практики. Разделы 2–4:

```text
== 2. beeper_off_flags
  beeper -RX_LOST, -BAT_LOW, -ON_USB -> 4.5 0x00020082, 2025.12 0x00020082
  decode 0x00800000: 4.5 ['ARMING_GPS_NO_FIX']  2025.12 []
  decode 0x00400000: 4.5 ['RC_SMOOTHING_INIT_FAIL']  2025.12 ['ARMING_GPS_NO_FIX']

== 3. rxfail (index 0..3 = roll, pitch, yaw, throttle; AUXn = 3 + n)
  rxfail 10           -> rxfail 10 h
  rxfail 10 a         -> ###ERROR IN rxfail: PARSING FAILED###
  rxfail 10 s         -> ###ERROR IN rxfail: INVALID ARGUMENT COUNT###
  rxfail 10 s 2000    -> rxfail 10 s 2000
  rxfail 7 s 1990     -> rxfail 7 s 1975
  rxfail 7 s 2500     -> rxfail 7 s 2250
  rxfail 3 a          -> rxfail 3 a
  rxfail 10 h 2000    -> ###ERROR IN rxfail: PARSING FAILED###
  rxfail 18 h         -> ###ERROR IN rxfail: CHANNEL NOT BETWEEN 0 AND 17###

== 4. who beeps after link loss (12 s, 10 ms ticks, failsafe_delay 15, beacon RX_LOST and RX_SET on)
  A crash, disarm 0 s, TX off 2 s, battery, no USB
    4.5      buzzer: first 3.5 s, sequences RX_LOST x9; DShot beacons 9, first 3.5 s (RX_LOST); strip 4 Hz (RACE/BEACON) from -
    2025.12  buzzer: first 3.5 s, sequences RX_LOST x9; DShot beacons 19, first 3.5 s (RX_LOST); strip 4 Hz (RACE/BEACON) from -
  B FC rebooted on impact: boot 0 s, no link, never armed
    4.5      buzzer: first -, sequences - x0; DShot beacons 0, first -; strip 4 Hz (RACE/BEACON) from -
    2025.12  buzzer: first 5.01 s, sequences RX_LOST x7; DShot beacons 16, first 5.01 s (RX_LOST); strip 4 Hz (RACE/BEACON) from -
  C = B + rxfail <BEEPER ch> s 2000
    4.5      buzzer: first 0.3 s, sequences RX_SET x56; DShot beacons 21, first 1.24 s (RX_SET); strip 4 Hz (RACE/BEACON) from 0.3 s
    2025.12  buzzer: first 0.3 s, sequences RX_LOST+RX_SET x30; DShot beacons 16, first 5.01 s (RX_LOST); strip 4 Hz (RACE/BEACON) from 0.3 s
  D bench: USB in, never armed, TX off 2 s
    4.5      buzzer: first -, sequences - x0; DShot beacons 0, first -; strip 4 Hz (RACE/BEACON) from -
    2025.12  buzzer: first -, sequences - x0; DShot beacons 0, first -; strip 4 Hz (RACE/BEACON) from -
```

Как читать. A: RX_LOST начинается в 3.5 с: последний пакет пришёл в 1.99 с, а прошивка ждёт больше `failsafe_delay` = 1.5 с (а не 100 мс), маяков в 4.5 — 9 за 8.5 с, в 2025.12 — 19 (интервалы из теории). B: перезагрузка FC стёрла WAS_EVER_ARMED — 4.5 молчит; 2025.12 начинает с 5 с, когда включается мониторинг failsafe. C: `rxfail … s 2000` на канале BEEPER — звук и лента с 0.3 с в обеих версиях; маяк RX_SET в 4.5 с 1.24 с (защита 1.2 с от загрузки), в 2025.12 моторы ждут RX_LOST — маяку RX_SET нужна живая связь. D: на USB никто не пищит. Раздел 3: AUX не принимает `a`, значение квантуется вниз шагом 25 и обрезается на 2250.

### Шаг 7. Конфиг
```
feature LED_STRIP
led 4 14,14:S:FW:0
led 5 13,13:S:FW:0
led 10 0,0::C:0
set ledstrip_brightness = 30
beacon RX_LOST
aux 4 13 6 1700 2100 0 0
rxfail 10 s 2000
adjrange 5 0 4 900 2100 30 4 0 0
save
```

Раскладка та же, что в теории и в `bf-modes-osd`. Остальные `led` — из шага 2. `aux 4 13 6 …` — BEEPER на AUX7 вверху, тот же индекс правила 4, что в `bf-modes-osd` (канал `aux` считается от AUX1 = 0: 6 = AUX7); `rxfail 10 s 2000` — тот же AUX7 (AUXn = 3 + n: 3 + 7 = 10): при потере связи BEEPER включится сам. `adjrange … 30 …` — профиль ленты трёхпозиционным AUX5 (в раскладке `bf-modes-osd` свободен). Пока слот активен, движение AUX5 перебивает `set ledstrip_profile`. Строка `aux 4` повторяет правило BEEPER из `bf-modes-osd` и ничего в той раскладке не перезаписывает; слот `adjrange 5` там тоже свободен (OSD-профиль — слот 3). В своей раскладке индексы `aux`/`adjrange` бери свободные; на AUX7 не должно быть других режимов в 1700–2100.

### Переход на реальное железо
**Пропы сняты, АКБ через ограничитель тока.**
1. До питания, мультиметром: 5 В↔GND ленты — не КЗ; GND ленты↔GND FC и DIN↔пад LED — звонятся; DIN↔5 В — нет.
2. `resource`, `timer show`, `dma show`: LED_STRIP не делит таймер с MOTOR. Каждый мотор крутится во вкладке Motors.
3. Амперметр в плюс ленты (предел 10 А). Все `led` временно `C:1` (белый): ток на `ledstrip_brightness` 100 и 30, напряжение на ленте под нагрузкой. Ток покоя — с лентой, погашенной режимом LEDLOW.
4. Тумблер BEEPER — RX_SET и, с `beacon RX_SET`, моторы ~2 раза в секунду. BEEPER MUTE — пищалка молчит; в 2025.12 моторы по `beacon RX_SET` продолжают пищать (MUTE их не глушит).
5. Армь без пропов, дизарм, отсоедини USB и перезапусти FC от батареи (в 4.5 после перезапуска снова армь и дизармь), выключи пульт: через `failsafe_delay` пищалка 0.5/0.5 с, моторы — не раньше 1.2 с после дизарма, с интервалом из теории; лента в RACE/BEACON не меняется (failsafe в дизарме не активен). Через 2 мин потрогай моторы и ESC.
6. С `rxfail 10 s 2000`: пульт включён, тумблер BEEPER выключен, включи тумблер FAILSAFE — пищалка 0.1/0.1 с сразу, лента в RACE/BEACON мигает 4 Гц. Затем сними и подай питание при выключенном пульте: 0.1/0.1 с сразу после стартовых сигналов (калибровка гиро с приоритетом 0 на время её перебивает); в 4.5 с `beacon RX_SET` — и моторы. В 2025.12 без USB через ~5 с ритм сменится на RX_LOST 0.5/0.5 — это норма (приоритет 1 против 10).
7. Селектор профиля — три профиля по очереди, на OSD метка «LED PROFILE» (в 4.5 метки нет).

**Прерывание:** запах, горячая лента или BEC, перезагрузка FC на белом, 5 В под нагрузкой ниже 4.75 В (ориентир курса), мотор дёрнулся от маяка, горячие моторы после маяка, при тесте rxfail включился другой режим. Снять питание; разнести таймеры или питание ленты; исправить `aux`.

**Полёт** (по желанию, ночью, яркость 30 %; только где ночные полёты разрешены, `f-regulations`, на площадке, знакомой при свете, никого ближе 30 м, с наблюдателем; при любом предупреждении — посадка): 2 мин висения; просадка напряжения в OSD не больше, чем без ленты, + 0.1 В (ориентир курса).

Самопроверка: лабораторная выполнена, когда:
- (расчёт) первый скрипт запущен на исходнике (запиши версию), вывод шагов 1–5 сохранён в заметках и совпадает с выводом в модуле (на 4.5.5 или 4.5-maintenance: `strip length = 10`, `total 380 mA`, `beeper_off_flags = 0x00020013`), и ты своими словами записал, почему «SE» дал фиолетовый и почему `0,0::C:0` обрезает ленту (сверь с эталоном ниже);
- (расчёт) второй скрипт выдал те же строки разделов 2–4, что в шаге 6: маска `0x00020082`, `rxfail 7 s 1990 -> rxfail 7 s 1975`, сценарий B для 4.5 без звука, сценарий C с первым звуком на 0.3 с;
- (расчёт) для своей раскладки посчитан худший ток (белый на 100 %: 60 мА на светодиод в модели, 10 штук — 600 мА, 32 — 1920 мА) и запас BEC; запас меньше 20 % от (I_BEC − I_прочих) — отдельный BEC;
- (железо) в заметках лежат `timer show` / `dma show`, где LED_STRIP не делит таймер с MOTOR, и замеры тока на 100 и 30 % рядом с числами модели; 5 В под нагрузкой не ниже 4.75 В (ориентир курса);
- (железо) ты сам услышал и записал: RX_LOST через `failsafe_delay` после выключения пульта, маяк не раньше 1.2 с после дизарма, BEEPER MUTE глушит пищалку, `rxfail` на канале BEEPER даёт звук без пульта сразу после загрузки.

**Эталон для самопроверки.** «SE» фиолетовый, потому что функция `F` берёт первый бит направления в порядке N, E, S, W: у «SE» это E, а не S; исправление — направление `S`. `led 10 0,0::C:0` упаковывается в `0x00000000`, а `updateLedCount` останавливается на первой нулевой записи — всё после неё в ленту не входит. Если ток 32 белых на 30 % у тебя вышел 576 мА вместо 572 — яркость применена к току, а не к значению канала (76 из 255). Если в таймлайне B маяк стоит раньше 2.2 с — не учтена защита 1200 мс после дизарма; если в сценарии A пищалка звучит — модель не проверяет условие RX_LOST 4.5. Во втором скрипте: RX_LOST в сценарии A на 2.1 с вместо 3.5 — потеря связи взята как 100 мс, а не `failsafe_delay`; маяк RX_SET в сценарии C для 2025.12 — пропущено условие живой связи; `rxfail 7 s 1990` = 1990 — забыто квантование шагом 25 вниз.

## diagnostics
- **Симптом:** лента не горит
  - Возможная причина: в прошивке нет LED_STRIP (фича слетает после перезагрузки), первая строка `led` нулевая, у пина нет DMA/таймера, включён LEDLOW.
  - Что сделать: `feature`, `led`, `resource`, `timer show`, `dma show`, вкладка Modes; пересобрать с опцией.
- **Симптом:** после подключения ленты ESC пищит «нет сигнала», мотор не крутится
  - Возможная причина: LED на таймере мотора или занял TIM1/TIM8, нужный bitbang.
  - Что сделать: `timer show`; перенести LED на другой пад или сменить `dshot_bitbang_timer`; проверить моторы без пропов.
- **Симптом:** мерцание, случайные цвета, горит только первый
  - Возможная причина: 3.3 В против 0.7·5 В, длинный провод данных, нет общей земли.
  - Что сделать: общая земля, резистор у ленты, буфер 74AHCT125 или диод в плюсе ленты.
- **Симптом:** зелёный горит красным; со второго светодиода «каша»
  - Возможная причина: `ledstrip_grb_rgb` (RGB/GRB) или лента RGBW.
  - Что сделать: один светодиод `C:6`; красный — сменить порядок; «каша» — GRBW.
- **Симптом:** горит только часть ленты
  - Возможная причина: нулевая `led` в середине или больше 32 без `LED_STRIP_64`.
  - Что сделать: найти `0,0::C:0` в `led`.
- **Симптом:** FC перезагружается или пропадает видео на белом
  - Возможная причина: просадка 5 В BEC.
  - Что сделать: замер под нагрузкой; отдельный BEC с общей землёй; яркость 30.
- **Симптом:** выключил пульт — аппарат молчит
  - Возможная причина: прошло меньше `failsafe_delay` или меньше 5 с после включения; не выполнено условие RX_LOST (подраздел «RX_LOST…»: USB, нет арма в 4.5); `beeper -RX` или `-RX_LOST`; BEEPER MUTE; `-ON_USB` на USB-питании.
  - Что сделать: подождать 2 с, `beeper`, Modes; отключить USB и перезапустить FC от батареи, тест после арма без пропов.
- **Симптом:** после удара аппарат лежит целый, батарея на месте, но молчит (4.5)
  - Возможная причина: FC перезагрузился от удара или отскока разъёма — WAS_EVER_ARMED сброшен, RX_LOST в 4.5 не звучит.
  - Что сделать: `rxfail <3 + n> s 2000` на канале BEEPER (AUXn) или переход на 2025.12; на поиске — включить пульт и тумблер BEEPER.
- **Симптом:** плата без пульта сразу пищит короткими 0.1/0.1 с
  - Возможная причина: `rxfail … s` на канале BEEPER — так и задумано; или тумблер BEEPER в `h` застрял включённым.
  - Что сделать: включить пульт; если мешает на столе — тумблер BEEPER MUTE, а не удаление rxfail.
- **Симптом:** `rxfail 10 a` → `###ERROR IN rxfail: PARSING FAILED###`
  - Возможная причина: режим `a` есть только у каналов 0–3.
  - Что сделать: для AUX — `h` или `s <мкс>`.
- **Симптом:** моторы не пищат при потере сигнала
  - Возможная причина: `beacon` по умолчанию выключен; не DShot; < 1.2 с после дизарма; FC видит USB (2025.12, см. условие RX_LOST); в 4.5 включён только `beacon RX_SET`, а звучит RX_LOST; в 2025.12 маяк RX_SET от rxfail не работает без связи.
  - Что сделать: `beacon RX_LOST`, `get motor_pwm_protocol`, тест от батареи.
- **Симптом:** пищалка пищит постоянно с включения
  - Возможная причина: неверный `beeper_inversion` / `beeper_od`.
  - Что сделать: переключить, `save`, сверить с конфигом платы (`get beeper`).

## checklist
- Худший ток (белый, 100 %, все светодиоды) посчитан, запас BEC ≥ 20 %, питание выбрано по нему
- Общая земля, резистор у первого светодиода, конденсатор на питании ленты
- `timer show` / `dma show`: LED_STRIP не делит таймер с MOTOR, моторы проверены
- Нет нулевой `led` в середине; светодиодов ≤ 32
- Направления у `F` выбраны с учётом порядка N,E,S,W
- `beeper` без сокращённых имён, RX_LOST включён, `beacon RX_LOST` включён
- На канале BEEPER — `rxfail <3 + n> s 2000`, других режимов в этом диапазоне нет
- BEEPER MUTE не на «забываемом» тумблере; RX_LOST проверен после арма без пропов
- На аппаратах над травой и лесом — автономная пищалка

## references
- ledstrip.c — Betaflight 4.5-maintenance | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/io/ledstrip.c | primary | A
- light_ws2811strip.c — Betaflight 4.5-maintenance | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/drivers/light_ws2811strip.c | primary | A
- light_ws2811strip_hal.c (timer/DMA init) — Betaflight 4.5-maintenance | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/drivers/stm32/light_ws2811strip_hal.c | primary | A
- beeper.c — Betaflight 2025.12.5 | https://raw.githubusercontent.com/betaflight/betaflight/2025.12.5/src/main/io/beeper.c | primary | A
- beeper.h — Betaflight 2025.12.5 | https://raw.githubusercontent.com/betaflight/betaflight/2025.12.5/src/main/io/beeper.h | primary | A
- failsafe.c — условие RX_LOST, Betaflight 2025.12.5 | https://raw.githubusercontent.com/betaflight/betaflight/2025.12.5/src/main/flight/failsafe.c | primary | A
- failsafe.c — условие RX_LOST с WAS_EVER_ARMED, 4.5-maintenance | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/flight/failsafe.c | primary | A
- rx.c — rxfail, getRxfailValue, удержание 300 мс, 4.5-maintenance | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/rx/rx.c | primary | A
- core.c — disarm() и WAS_EVER_ARMED, 4.5-maintenance | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/fc/core.c | primary | A
- beeper.c — Betaflight 4.5-maintenance | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/io/beeper.c | primary | A
- beeper.h — conditions and DShot beacon constants, 4.5-maintenance | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/io/beeper.h | primary | A
- cli.c — led, color, mode_color, beeper, beacon, rxfail, timer, dma | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/cli/cli.c | primary | A
- dshot_bitbang.c — pacer timer selection, 4.5-maintenance | https://raw.githubusercontent.com/betaflight/betaflight/4.5-maintenance/src/main/drivers/stm32/dshot_bitbang.c | primary | A
- LED Strip — Betaflight docs | https://betaflight.com/docs/wiki/guides/current/LED-Strip-Functionality | primary | B
- Adafruit NeoPixel Überguide — powering and best practices | https://learn.adafruit.com/adafruit-neopixel-uberguide/power.md | secondary | B

## notes
Страница LED Strip на betaflight.com местами расходится с кодом (проверено на 4.5-maintenance): BEACON мигает 2 раза в секунду, а не 1; `L` идёт от красного (≤ 20 %) к зелёному, а не от DEEP_PINK, и работает без датчика тока; «до трёх функций» — на деле одна базовая и любые оверлеи в пределах 10 символов. Базовые функции `P` (GPS-полоса), `E` (полоса заряда), `U` (высота) есть только с 2025.12. 60 мА на светодиод — ориентир Adafruit; у твоей ленты ток другой, поэтому замер в шаге 3 железа обязателен. Сценарии шага 6 — модель: момент первого звука у реального FC сдвигается на период задачи приёмника (до 100 мс) и на фазу планировщика.

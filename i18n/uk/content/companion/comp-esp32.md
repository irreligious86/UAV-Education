---
id: comp-esp32
title: "ESP32 і периферія"
level: L2
readingTime: 30 хв
firmware: ESP32 / EdgeTX
status: published
added: 2026-11-07
tags:
  - ESP32
  - EdgeTX
  - UART
related:
  - comp-mavlink
  - link-protocols
next:
  - comp-raspberry
source: i18n/en/content/companion/comp-esp32.md
source_hash: 56def0b667ef
---

## summary
ESP32 — ідеальний «маленький companion»: UART, Wi-Fi, BLE, дисплей, копійчана ціна і запуск за частку секунди. Модуль розбирає три типові ролі: периферія на борту (датчики, індикація), MAVLink-міст Wi-Fi ↔ FC і компаньйон пульта. Останній — на прикладі проєкту для RadioMaster TX16S: ESP32-S3 з екраном, який у польоті показує телеметрію, а на землі піднімає точку доступу для налаштувань із телефона. Розібрано пастки: lifecycle Lua-віджета EdgeTX, рівні UART, бюджет живлення і вимкнення радіо, яке можна перевірити.

## theory
### Три ролі ESP32
1. **Бортова периферія.** Опитування датчиків по I2C, адресні світлодіоди, серви, реле. Зв'язок із FC по UART через MAVLink або простий текстовий протокол.
2. **MAVLink-міст.** ESP32 приймає MAVLink по UART від FC і роздає через Wi-Fi (UDP) телефону чи ноутбуку. Так працюють багато готових Wi-Fi-телеметрій; власна версія — це кілька десятків рядків.
3. **Компаньйон пульта.** ESP32 підключено до AUX-порту пульта на EdgeTX, Lua-скрипт на пульті надсилає йому стан (режим, арм, телеметрію), а ESP32 показує це на своєму дисплеї й дає інтерфейс налаштувань.

### UART: рівні та дроти
ESP32 працює на 3.3 В. Польотні контролери й пульти на EdgeTX теж мають 3.3 В на UART, але перевір мультиметром, перш ніж з'єднувати. Дроти навхрест, спільний GND обов'язковий. Швидкість із пультом — та, що задана в налаштуваннях порту, зазвичай 115200.

### EdgeTX: порт AUX і Lua
У налаштуваннях апаратури (Hardware) у портів AUX1/AUX2 є режим «Lua»: тоді скрипти отримують доступ до функцій `serialWrite(str)`, `serialRead([num])` і `setSerialBaudrate(baudrate)`. `serialRead` без аргументу читає до першого переведення рядка, тому рядковий протокол «один рядок — одне повідомлення» лягає на нього природно.

### Пастка: lifecycle віджета
У віджета EdgeTX дві функції: `refresh()` викликається, коли віджет видно на екрані, `background()` — коли його приховано. Якщо покласти надсилання heartbeat лише в `refresh()`, компаньйон втратить зв'язок, щойно пілот перемкне екран. Рішення: спільна функція `tick()`, яку викликають обидві.

### Типово — безпечно
Дизайн-рішення проєкту: невизначений стан = режим FLIGHT, Wi-Fi вимкнено. Точка доступу піднімається лише тоді, коли ESP32 отримав від пульта явне «disarmed». Будь-який запис налаштувань проходить у два кроки: STAGE (підготувати) → APPLY (застосувати з автоматичним бекапом), а захист від запису в польоті продубльовано на обох сторонах — і в Lua, і в прошивці ESP32.

Вимкнення радіо має бути таким, яке можна перевірити: `WiFi.mode(WIFI_OFF)` плюс `esp_wifi_stop()`, а не припущення «ми його не вмикали».

### Живлення
ESP32-S3 з активним Wi-Fi споживає піки в сотні міліампер. Від батареї пульта чи BEC це відчутно; у режимі FLIGHT з вимкненим радіо — у рази менше. Бюджет рахують за режимами, а не за середнім.

### Мінімальний MAVLink-міст на ESP32 (ідея коду)
UART2 (`Serial2.begin(921600, SERIAL_8N1, RX_PIN, TX_PIN)`) ↔ WiFi UDP: усе, що прийшло з FC, — в UDP на адресу останнього клієнта (або broadcast 14550); усе, що прийшло по UDP, — в UART. Буфери 1 КБ, без парсингу MAVLink (міст прозорий); задача на другому ядрі FreeRTOS (модуль «Embedded»): ядро 0 — стек Wi-Fi, ядро 1 — копіювання UART із пріоритетом вищим за `loop()`. Затримка такого мосту — одиниці мс; втрати — за перевантаження Wi-Fi (2.4 ГГц ділить ефір з ELRS 2.4 — на борту міст через Wi-Fi доречний лише для наземного налаштування, у польоті вимикати).

### Датчик на борту через MAVLink
ESP32 як компонент системи: надсилає `HEARTBEAT` (свій component_id: `MAV_COMP_ID_PERIPHERAL` (158) або з діапазону USER1–USER75 (25–99)), дані — `NAMED_VALUE_FLOAT` (видно в GCS і, в ArduPilot, у лозі `NVAL`; `NAMED_VALUE_INT` GCS покаже, але ArduPilot його не логує), або `DISTANCE_SENSOR` (132) для власного далекоміра — ArduPilot прийме його як `RNGFND1_TYPE = 10` (MAVLink) і використає в EKF/посадці. Бібліотека: `mavlink` C-headers з генератора (`common.xml`; бібліотека лише із заголовків, у flash потрапляють тільки використані повідомлення — одиниці КБ на HEARTBEAT, кілька повідомлень даних і парсер), або мінімальний ручний збирач кадру з CRC (модуль «Протоколи MAVLink»).

### Розібраний приклад: компаньйон пульта (проєкт TX16S)
Протокол рядків: пульт → ESP32 `S,<mode>,<armed>,<vbat>,<rssi>\n` кожні 500 мс; ESP32 → пульт `A,<cmd>,<arg>\n`. Стани ESP32: FLIGHT (радіо вимк.; типово і за таймауту рядків > 2 с) → GROUND (пульт надіслав `armed=0` ≥ 3 с поспіль: Wi-Fi AP, веб-налаштування) → FLIGHT за будь-якого `armed=1`. Налаштування: STAGE (JSON у RAM) → APPLY (запис NVS з копією попередньої версії) лише в GROUND; Lua на пульті блокує `APPLY`, якщо телеметрія показує арм. Тест: емулятор рядків із ПК через USB-UART, сценарії переходів і таймаутів, потім реальний пульт без апарата.

{{diagram:esp32-tx-companion-states|Стани компаньйона пульта: типово і за тиші довшої за 2 с — FLIGHT з вимкненим радіо; GROUND і налаштування — лише після 3 с поспіль armed=0.}}

{{diagram:esp32-roles|Три ролі ESP32 у курсі: міст UART ↔ Wi-Fi/BLE, власний компонент MAVLink і компаньйон пульта на порту AUX.}}

### ESP32 як польотний контролер: що є і чого чекати
Питання «чи можна ESP32 замість польотного контролера» вирішується не ціною плати, а тим, чи є твій чип у списку цілей **тієї версії прошивки, на якій ти літаєш**. Стан на 22.11.2026, перевірено за вихідним кодом цільових версій курсу:

| Прошивка | ESP32 у цільовій версії | Що це означає |
|---|---|---|
| ArduPilot 4.7.3 | є HAL `AP_HAL_ESP32`, 10 описів плат (`esp32buzz`, `esp32s3devkit`, `esp32s3m5stampfly` та ін.) | лише збирання з вихідного коду під Linux; у README порту DShot, GPIO і телеметрія ESC — у списку «ще не зроблено»; у StampFly `SCHED_LOOP_RATE 150` з коментарем «flash won't go faster» за типових 400 Гц у Copter, колекторні мотори, лог через MAVLink |
| Betaflight 2025.12.5 | немає: платформи STM32, AT32, APM32, PICO | у 2026.6 (поза цільовою версією курсу) з'явилася платформа `src/platform/ESP32` з цілями ESP32S3 і ESP32WROOM (плюс заготовки ESP32C5, ESP32P4; вихідний код тегу 2026.6.2): DShot є (`dshot_esp32.c`), bidirectional DShot і bit-bang вимкнено (`#undef USE_DSHOT_TELEMETRY`, `USE_DSHOT_BITBANG` у `target.h`), blackbox типово в UART; за release notes статус **experimental** |
| INAV 9.1.0 | немає жодної цілі | — |
| PX4 1.18.0 | `boards/espressif/esp32`, версія 0.1 | у конфігу збирання немає ні EKF2, ні регуляторів орієнтації: це заготовка, а не польотний контролер |
| ESP-FC (окремий проєкт, MIT, останній тег v0.2.1; списки за README гілки master) | ESP32 і ESP32-S3 рекомендовано, S2, C3, RP2040, RP2350 — експериментально | сумісний із Betaflight Configurator; до 4 кГц циклу з SPI-гіроскопом; ACRO, ANGLE, AIRMODE, лише Quad X; утримання висоти і GPS немає; автор пише, що це не Betaflight і частина вкладок Configurator не працює |
| ExpressLRS 4.1.0 | приймачі на ESP32, ESP32-C3, ESP32-S3 | виходи приймача дають PWM 50–400 Гц і DShot300 прямо на ESC і серви, але без стабілізації: для простого літака, не для коптера |

Чому ESP32 упирається в стелю: код виконується із зовнішньої SPI-флеш через кеш — звідси 150 Гц в ArduPilot на StampFly. Радіо Wi-Fi на тому самому кристалі ділить 2.4 ГГц з ELRS (розділ про міст вище). Більшість STM32-контролерів виконують код із вбудованої флеш (плати H750/H730 «ExST» — ще й із зовнішньої QSPI-флеш), а DShot для STM32 є в усіх чотирьох прошивках курсу.

**Правило вибору.**

1. Мета — розібратися в коді регулятора, кімнатний колекторний вуп, стенд → ESP32 підходить: ESP-FC або ArduPilot на StampFly.
2. GPS-навігація, маса понад 250 г, політ поза прямою видимістю, корисне навантаження → STM32: F405 для Betaflight і INAV, H7 для ArduPilot і PX4 (`ap-intro`, розділ «Яку плату брати»).
3. Перевірка: відкрий у вихідному коді своєї версії список цілей (`src/platform` у Betaflight, `libraries/AP_HAL_*/hwdef` в ArduPilot) і знайди там свою плату. Не знайшов — плата не входить у реліз, і для задач із пункту 2 вона не годиться. На ArduPilot звір фактичну частоту основного циклу `PM.LR` у лозі з `SCHED_LOOP_RATE` і подивись `PM.NLon` (кількість затягнутих циклів): якщо `LR` помітно нижча за задану частоту, а `NLon` зростає — процесор не встигає.

### Місце в системі

- **Отримує:** MAVLink від FC по UART 3.3 В (`comp-mavlink`); рядки стану (режим, арм, батарея, RSSI) від Lua-скрипта пульта через порт AUX; живлення від BEC або батареї пульта.
- **Віддає:** той самий потік через Wi-Fi UDP телефону чи ноутбуку; `DISTANCE_SENSOR` і `NAMED_VALUE_FLOAT` як компонент системи (`mav-component`); телеметрію на свій дисплей.
- **Якщо помилитися тут:** Wi-Fi-міст залишено ввімкненим у польоті → він ділить 2.4 ГГц з ELRS, страждає лінк керування; LQ і RSSI читають у `link-elrs`. Heartbeat лише в `refresh()` віджета → пілот змінив екран, компаньйон втратив пульт і за таймаутом перейшов у FLIGHT: налаштування недоступні, хоча апарат на землі.

## practice
> **Паспорт лабораторної**
> - **Мета:** зв'язати пульт EdgeTX і ESP32 рядковим протоколом S-рядків і показати, що ESP32 піднімає Wi-Fi лише на землі, а за втрати рядків переходить у FLIGHT
> - **Обладнання і ПЗ:** пульт EdgeTX (Hardware → AUX1 → режим Lua, 115200), USB-UART і `picocom -b 115200 /dev/ttyUSB0`, ESP32 (PlatformIO, Arduino), BEC/LDO із запасом за струмом
> - **Вихідні дані:** немає; каркас прошивки й віджет `companion.lua` — у тексті кроків 2–3, формат рядка — `S,<mode>,<armed>,<vbat>,<rssi>`
> - **Кроки:** 1 — стіл: ехо через USB-UART, потім ESP32; 2–3 — прошивка ESP32 і віджет зі спільним `tick()`; 4 — структура репозиторію і `docs/protocol.md`; переходи — на столі та емулятором на ПК
> - **Очікуваний результат:** чисте ехо; потік S-рядків у налагоджувальному виводі ESP32; часи переходів FLIGHT/GROUND за мітками `millis()`; `docs/protocol.md` з форматом, полями, частотою і реакцією на помилки
> - **Критерії зарахування:** ехо 200+ символів без втрат; S-рядки кожні 500 мс ± 50 мс за будь-якого екрана пульта; дизарм → GROUND через 3 с, кабель висмикнуто → FLIGHT через 2 с, рядок-сміття стану не змінює
> - **Типові помилки:** зв'язок губиться під час зміни екрана — надсилання лише в `refresh()`, потрібен спільний `tick()`; рядки обрізані — `serialRead` викликається рідше, ніж приходять дані; ESP32 перезавантажується під час увімкнення Wi-Fi — просідання живлення (піки 300–500 мА)
> - **Безпека:** тумблер арму перемикати, лише коли жоден апарат, прив'язаний до пульта, не заживлений, або зі знятими пропелерами — той самий тумблер армить апарат; ESP32 не живити від піна пульта без перевірки струму

### Крок 1. Ехо між пультом і ESP32
1. На пульті: Hardware → AUX1 → режим Lua, 115200.
2. Скрипт `/SCRIPTS/TOOLS/echo.lua` на пульті надсилає рядок і друкує відповідь.
3. На ПК замість ESP32 — USB-UART і термінал (`picocom -b 115200 /dev/ttyUSB0`). Критерій: рядок 200+ символів ходить туди й назад без втрат.
4. Лише після цього — ESP32.

**Проводка і термінал.** Адаптер USB-UART підключається до порту AUX1 пульта: TX адаптера до RX порту, RX адаптера до TX порту, земля до землі; пін живлення адаптера лишається непідключеним. На ПК один раз постав термінал (`sudo apt install picocom`) і знайди адаптер через `ls /dev/ttyUSB*` (він може з'явитися і як `/dev/ttyACM0`). Якщо picocom відповідає `Permission denied`, додай себе до групи `dialout` (`sudo usermod -aG dialout $USER`, потім вийди із системи й зайди знову). Ctrl+A, потім Ctrl+X закриває picocom.

**Тест ехо.** `echo.lua` лежить у репозиторії курсу, `examples/tx16s-companion/lua/echo.lua`: скопіюй його на SD-картку пульта як `/SCRIPTS/TOOLS/echo.lua`. На ПК закрий picocom і змусь адаптер надсилати назад усе, що він приймає: `stty -F /dev/ttyUSB0 115200 raw -echo`, потім `cat /dev/ttyUSB0 > /dev/ttyUSB0` (Ctrl+C зупиняє). На пульті відкрий список інструментів (SYS, Tools на більшості пультів), запусти `Serial echo` і натисни ENTER. Скрипт надсилає один рядок із 210 цифр і переведення рядка й порівнює те, що повернулося:
- `OK` і під ним `211 of 211 back` — залік
- `MISMATCH` і `got N, diff at K` — символи загубилися або спотворилися, K — перший хибний (дивись проводку, землю і швидкість)
- `NO REPLY in 2 s` — не повернулося нічого (переплутані TX і RX, AUX1 не в режимі Lua або не запущено петлю)
EXIT виходить з інструмента. Потім перевір той напрямок, яким лабораторна справді користується, — від пульта до ESP32: постав на пульт віджет із кроку 3, і picocom показуватиме один рядок `S,…` кожні півсекунди, наприклад `S,,0,0.00,0` (друге поле — назва режиму польоту твоєї моделі, вона може бути порожньою; без апарата телеметрії немає, тож батарея і RSSI дорівнюють 0).

### Крок 2. Каркас прошивки ESP32 (PlatformIO, Arduino)
```cpp
#include <Arduino.h>
#include <WiFi.h>
#include <esp_wifi.h>

enum class Mode { FLIGHT, GROUND };
Mode mode = Mode::FLIGHT;            // undefined state == FLIGHT
unsigned long lastLine = 0;          // last valid S-line from the radio
unsigned long disarmedSince = 0;     // 0 = not continuously disarmed
const unsigned long LINE_TIMEOUT_MS = 2000;
const unsigned long GROUND_AFTER_MS = 3000;

void radioOff() {
  WiFi.mode(WIFI_OFF);
  esp_wifi_stop();                   // verifiable off, not assumed off
}

void enterGround() {
  WiFi.mode(WIFI_AP);
  WiFi.softAP("tx16s-companion", "change-me");
  mode = Mode::GROUND;
}

void enterFlight() {
  radioOff();
  mode = Mode::FLIGHT;
}

void setup() {
  Serial.begin(115200);              // USB debug
  Serial1.begin(115200, SERIAL_8N1, 18, 17);  // RX, TX pins to the radio AUX port
  radioOff();
}

void loop() {
  unsigned long now = millis();
  if (Serial1.available()) {
    String line = Serial1.readStringUntil('\n');   // one line == one message
    // S,<mode>,<armed>,<vbat>,<rssi>  — the protocol above; armed is the third field
    if (line.startsWith("S,")) {
      int a = line.indexOf(',', 2);                 // end of <mode>
      if (a > 0 && a + 1 < (int)line.length()) {
        lastLine = now;
        bool armed = line.charAt(a + 1) == '1';
        if (armed) {
          disarmedSince = 0;
          if (mode == Mode::GROUND) enterFlight();  // any armed=1 -> FLIGHT at once
        } else {
          if (disarmedSince == 0) disarmedSince = now;
          if (mode == Mode::FLIGHT && now - disarmedSince >= GROUND_AFTER_MS) enterGround();
        }
      }
    }
  }
  if (now - lastLine > LINE_TIMEOUT_MS) {
    disarmedSince = 0;                // a gap breaks "continuously disarmed"
    if (mode == Mode::GROUND) enterFlight();   // lost the radio: fail safe
  }
}
```

**Куди покласти і як прошити.** Цей блок — уся програма ESP32. Зроби проєкт PlatformIO для своєї плати з фреймворком Arduino (у VS Code: PlatformIO → New Project, або `pio project init --board <твоя плата> --project-option "framework=arduino"`), поклади блок у `src/main.cpp` замість того, що там є, і заміни піни 18 і 17 у `Serial1.begin` на вільні піни твоєї плати. `pio run -t upload` збирає і прошиває; `pio device monitor -b 115200` показує налагоджувальний порт. У такому вигляді каркас нічого не друкує, і монітор лишається порожнім. Щоб побачити потік і часи переходів, яких вимагає розділ із результатами, додай `Serial.printf("%lu %s\n", now, line.c_str());` одразу після рядка з `readStringUntil`, а `Serial.printf("%lu GROUND\n", millis());` і `Serial.printf("%lu FLIGHT\n", millis());` — у кінець `enterGround()` і `enterFlight()`. На платі ESP32-S3, де USB іде прямо в чип (без окремої мікросхеми USB-UART), `Serial` іде в USB лише з `build_flags = -DARDUINO_USB_CDC_ON_BOOT=1` у `platformio.ini`. Заміни `change-me` на свій пароль щонайменше з 8 символів, інакше `softAP` його не прийме.

### Крок 3. Віджет EdgeTX зі спільним tick()
```lua
-- companion.lua (widget): send the S-line every 500 ms whether visible or not
-- protocol: S,<mode>,<armed>,<vbat>,<rssi>\n  (see docs/protocol.md)
local lastSend = 0

local function tick()
  local now = getTime()                       -- 10 ms units
  if now - lastSend >= 50 then
    local _, fmName = getFlightMode()
    local armed = getValue("sa") > 0          -- example: arm switch on SA
    local vbat = getValue("RxBt") or 0        -- CRSF telemetry; 0 when the sensor is missing
    local rssi = getValue("1RSS") or 0
    serialWrite(string.format("S,%s,%d,%.2f,%d\n", fmName or "?", armed and 1 or 0, vbat, rssi))
    lastSend = now
  end
end

local function create(zone, options) return { zone = zone } end
local function update(widget, options) end
local function background(widget) tick() end
local function refresh(widget, event, touch)
  tick()
  lcd.drawText(widget.zone.x, widget.zone.y, "companion link", SMLSIZE)
end

return { name = "Companion", create = create, update = update, refresh = refresh, background = background }
```

**Куди покласти на пульті.** Віджети працюють лише на пультах із кольоровим екраном. EdgeTX шукає кожен віджет у його власній теці на SD-картці, у файлі `main.lua`, а назва теки — не довша за 8 символів: збережи цей блок як `/WIDGETS/COMPAN/main.lua` (`companion.lua` у першому рядку — лише його назва в курсі). Копіюй через кардридер або підключивши пульт по USB як накопичувач. Потім додай віджет на один з екранів моделі: вибери зону в налаштуванні екрана і `Companion`. AUX1 має стояти в режимі Lua на 115200, як у кроці 1, інакше `serialWrite` нічого не надсилає. Арм тут — тумблер SA: `getValue("sa")` дає −1024 або 1024 у крайніх положеннях (0 у середньому в трипозиційного), тож `> 0` — одне з крайніх. Без живленого апарата перемкни SA і дивись у picocom: третє поле має стати 1 у твоєму положенні арму; якщо армиш іншим тумблером, підстав його назву замість `"sa"`.

Джерело істини для «arm» — тумблер плюс heartbeat, а не стан із телеметрії CRSF: його може не бути або він може запізнюватися.

### Крок 4. Структура репозиторію
`firmware/` (PlatformIO), `lua/` (скрипти пульта), `web/` (сторінка налаштувань, віддається з ESP32), `docs/` (протокол повідомлень). Протокол — окремий документ: кожен рядок, його поля і хто має право його надсилати.

### Що має вийти і що записати
- **Ехо-тест.** 200+ символів ідуть і повертаються без втрат і спотворень. Якщо губляться, майже завжди винні швидкість порту або земля. Спершу досягни чистого ехо з USB-UART, лише потім підключай ESP32 — інакше незрозуміло, чия помилка.
- **Потік S-рядків.** У налагоджувальному виводі ESP32 (USB-порт, `Serial`) рядки `S,…` приходять кожні 500 мс ± 50 мс, і видимість віджета на екрані пульта на це не впливає: `tick()` викликається і з `refresh()`, і з `background()`.
- **Переходи.** Запиши час кожного переходу за налагоджувальними мітками `millis()`. Дизарм — через 3 с GROUND і точка доступу Wi-Fi. Арм — одразу FLIGHT, Wi-Fi вимкнено. Кабель від пульта висмикнуто в GROUND — через 2 с FLIGHT. Рядок-сміття не змінює стан. Тумблер арму перемикай, лише коли жоден апарат, прив'язаний до цього пульта, не заживлений, або зі знятими пропелерами: той самий тумблер армить апарат.
- **Перевірка на ПК без пульта.** Ті самі сценарії перевіряються емулятором: скрипт на ПК надсилає S-рядки в USB-UART з потрібним темпом і обривом. Це швидше й повторюваніше, ніж клацати тумблером.

### docs/protocol.md
Кожен рядок протоколу — окремий розділ: формат (`S,<mode>,<armed>,<vbat>,<rssi>`), поля та одиниці, хто надсилає і як часто, що робить отримувач у разі помилки формату і за відсутності рядків. Протокол, якого немає в документі, перетворюється на «як у коді» і ламається за першої правки.

Самоперевірка: лабораторну виконано, коли ехо-тест з USB-UART проходить на 200+ символах, віджет надсилає S-рядки з `refresh()` і `background()`, ESP32 переходить у FLIGHT за таймаутом рядків, і часи за мітками `millis()` збігаються із заданими (S-рядки кожні 500 мс ± 50 мс; дизарм → GROUND через 3 с; кабель висмикнуто → FLIGHT через 2 с; рядок-сміття стану не змінює), а в `docs/protocol.md` для кожного рядка протоколу записано формат, поля з одиницями, хто надсилає і як часто, реакцію отримувача на помилку формату і на відсутність рядків.

## diagnostics
- **Симптом:** компаньйон втрачає зв'язок під час зміни екрана пульта
  - Можлива причина: надсилання лише в `refresh()`.
  - Що зробити: спільний `tick()` у `refresh()` і `background()`.
- **Симптом:** рядки приходять обрізаними
  - Можлива причина: `serialRead` викликається рідше, ніж приходять дані, буфер переповнюється.
  - Що зробити: читати в кожному `tick()`, скоротити повідомлення, знизити частоту.
- **Симптом:** точка доступу піднялася в польоті
  - Можлива причина: захист лише на одній стороні.
  - Що зробити: перевірка арму і в Lua, і в прошивці; таймаут heartbeat → FLIGHT.
- **Симптом:** ESP32 перезавантажується під час увімкнення Wi-Fi
  - Можлива причина: просідання живлення (піки 300–500 мА).
  - Що зробити: конденсатор 470 мкФ на 3.3 В, BEC/LDO із запасом, не живити від піна пульта без перевірки струму.
- **Симптом:** Lua на пульті не бачить відповідей ESP32
  - Можлива причина: порт AUX не в режимі Lua, швидкість, TX/RX.
  - Що зробити: Hardware → AUX = Lua, `setSerialBaudrate`, аналізатор на лінії.

## references
- EdgeTX Lua API Reference | https://luadoc.edgetx.org/ | primary | A
- EdgeTX Lua serial API source (api_general.cpp, GitHub) | https://github.com/EdgeTX/edgetx/blob/main/radio/src/lua/api_general.cpp | primary | A
- ESP32 Arduino core — Wi-Fi API (GitHub) | https://github.com/espressif/arduino-esp32 | primary | A
- PlatformIO — Documentation | https://docs.platformio.org/ | primary | A
- ArduPilot Copter-4.7.3 — AP_HAL_ESP32 README і hwdef esp32s3m5stampfly | https://github.com/ArduPilot/ardupilot/tree/Copter-4.7.3/libraries/AP_HAL_ESP32 | primary | A
- Betaflight 2026.6 Release Notes (ESP32 experimental; відкрито 2026-11-22) | https://betaflight.com/docs/wiki/release/Betaflight-2026-6-Release-Notes | primary | A
- PX4 v1.18.0 — boards/espressif/esp32 | https://github.com/PX4/PX4-Autopilot/tree/v1.18.0/boards/espressif/esp32 | primary | A
- ExpressLRS 4.1.0 — src/targets і include/common.h (режими виходів PWM/DShot) | https://github.com/ExpressLRS/ExpressLRS/blob/4.1.0/src/include/common.h | primary | A
- ESP-FC — README (MCU, функції, обмеження; відкрито 2026-11-22) | https://github.com/rtlopez/esp-fc | primary | B

## checklist
- Рівні UART перевірено мультиметром, GND спільний
- Ехо-тест з USB-UART пройдено на 200+ символах
- Heartbeat надсилається з `refresh()` і `background()`
- Невизначений стан = FLIGHT, Wi-Fi вимкнено так, що це можна перевірити
- Захист від запису в польоті на обох сторонах
- Бюджет живлення пораховано за режимами

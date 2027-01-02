---
id: ap-lua
title: "Lua: сценарії та fault injection"
level: L3
readingTime: 35 хв
firmware: ArduPilot 4.7 (звірено з 4.7.3; лабораторну знято на SITL 4.7.2)
status: published
added: 2026-11-07
tags:
  - Lua
  - fault injection
  - SITL
related:
  - ap-sitl
  - ap-heavy
next:
  - ap-heavy
source: i18n/en/content/ardupilot/ap-lua.md
source_hash: 46c1d5a8f6c2
---

## summary
ArduPilot уміє виконувати Lua-скрипти прямо на FC: додавати режими, читати датчики, реагувати на тумблери. У навчальному проєкті головне застосування — fault injection: навмисно ламати мотор або сенсор у SITL і дивитися, як дрон і ти даєте цьому раду. Модуль пояснює, як працює скриптинг, як прив'язати скрипт до тумблера пульта і як побудувати набір «хаос-скриптів», кожен на своєму тумблері.

## theory
### Як влаштовано скриптинг
- Вмикається параметром `SCR_ENABLE = 1` і перезавантаженням.
- Скрипти (`.lua`) лежать в `APM/scripts` на SD-карті; у SITL — у папці `scripts` там, звідки запущено симулятор.
- Кожен скрипт працює у своїй «пісочниці» і з низьким пріоритетом: польотний код важливіший, точного розкладу скрипту ніхто не обіцяє.
- Пам'ять для скриптів задає `SCR_HEAP_SIZE`. Мало — у 4.7 прошивка сама розширює heap шматками по 20 КБ і пише `Required SCR_HEAP_SIZE over N`; це повідомлення зберігається як помилка скриптингу і блокує арм (`Scripting: Required SCR_HEAP_SIZE over N`) — підніми `SCR_HEAP_SIZE` до N із запасом. Якщо розширення неможливе або вимкнене бітом 6 `SCR_DEBUG_OPTS`, скрипти падають з `out of memory`. Багато — може не ініціалізуватися EKF.
- Якщо один скрипт упав із помилкою (зокрема з нестачею пам'яті всередині свого виклику), знімається лише він. Усі скрипти стоять, лише якщо впала сама Lua-машина (`Lua: Engine Error …`, потім `Scripting: stopped`) — до перезапуску скриптингу.
- Скриптинг збирається лише для плат із флешем більше 1 МБ (`AP_Scripting_config.h`): на F405/F411 з 1 МБ його немає, F427/F429 з 2 МБ (Pixhawk 1, Cube Black), F7 і H7 — з ним.

### Патерн update()
Скрипт — це функція `update()`, яка робить роботу і повертає себе та затримку в мілісекундах до наступного виклику. Жодних нескінченних циклів: планувальник сам викликає функцію знову.

Як це влаштовано всередині (`libraries/AP_Scripting/lua_scripts.cpp`, Copter-4.7.2). Усі скрипти живуть в одному потоці й одній Lua-машині зі спільною пам'яттю `SCR_HEAP_SIZE`. Планувальник тримає список скриптів, упорядкований за часом наступного запуску, бере найближчий і викликає його функцію в захищеному режимі. Після повернення він перевіряє, що повернулися рівно два значення — функція і число, і ставить наступний запуск на `час початку виклику + затримка` (рядок `next_run_ms = start_time_ms + …`). Звідси три наслідки:

- затримка — це **мінімум**, а не період: у прогоні практики скрипт із `return update, 100` викликався в середньому раз на ≈ 113 мс (112.8 мс у виводі кроку 6; SITL, прискорення 5×). Для логіки «раз на 0.1 с» це нормально; для вимірювань за часом бери `millis()`, а не лічильник викликів;
- один виклик обмежено `SCR_VM_I_COUNT` інструкціями віртуальної машини (типово 10000); перевищив — повідомлення `<ім'я>.lua exceeded time limit`, скрипт знімається. Важку роботу діли на порції між викликами;
- якщо виклик повернув одне або більше двох значень чи не ті типи, скрипт теж знімається — з повідомленням `did not return a delay` / `returned bad result count`, і це блокує арм; `return` без значень — штатне завершення одноразового скрипта: він знімається мовчки, без повідомлення і без блокування арму.

### Помилка у скрипті: що саме ламається
Помилка виконання (звернення до `nil`, неправильний тип аргументу) **не** валить прошивку і не зупиняє інші скрипти, але знімає цей скрипт до перезавантаження. Наслідки видно у прогоні кроку 6: у GCS іде `Lua: ./scripts/bad.lua:2: attempt to index a nil value (local 't')` — перший раз із важливістю CRITICAL, далі повтор раз на 10 с із важливістю DEBUG, не більше 10 разів (сам текст лишається для перевірки арму). Арм блокується одразу після помилки; рядок `PreArm: Scripting: …` GCS отримує раз на 30 с — це період звіту pre-arm, тому у прогоні він прийшов на 30.3 с. Спроба арму отримує `COMMAND_ACK` з результатом 4 (FAILED) і текстом `Arm: Scripting: …`. Це зроблено навмисно: скрипт, що впав, міг бути захистом, і летіти без нього не можна. Перевірку можна вимкнути бітом 4 `SCR_DEBUG_OPTS`, але для скрипта-захисту це означає летіти без захисту і не знати про це.

Скрипти читаються лише при старті. Новий або виправлений файл підхоплюється після перезавантаження, за командою `MAV_CMD_SCRIPTING` (42701) з `param1 = 3` (`SCRIPTING_CMD_STOP_AND_RESTART`), тумблером `RCx_OPTION = 316` (Stop-Restart Scripting) або перемиканням `SCR_ENABLE` 0 → 1 — це перезапуск усієї Lua-машини без перезавантаження FC. Прошивка не перевіряє, чи заармлений апарат, тому правило курсу — перезапускати скрипти лише на землі: на час перезапуску всі скриптові захисти вимкнено (орієнтир курсу).

{{diagram:lua-script-lifecycle|Скрипт переплановується, поки update() повертає функцію і затримку; будь-яка помилка знімає його до перезавантаження і блокує арм через PreArm: Scripting.}}

### Свої параметри і свої лог-повідомлення
Скрипт може завести власні параметри, які видно в GCS і які зберігаються, як звичайні: `param:add_table(key, "FLT_", 2)` резервує таблицю з префіксом (ключ — свій номер таблиці, у кожного скрипта різний), `param:add_param(key, 1, "DELAY", 5)` створює `FLT_DELAY` з типовим значенням 5. Значення, змінене через `param set FLT_DELAY 7`, зберігається у сховищі й переживає перезапуск, якщо скрипт заводить таблицю з тим самим ключем і префіксом; прогін кроку 6 цього не перевіряє (там `FLT_*` не змінювалися), перевір сам: зміни, перезапусти SITL без `-w`, прочитай (висновок із документації та коду). Префікс обирай унікальним — два скрипти з одним префіксом не вживуться. `logger:write("FLT", "Alt,Mask", "fi", "m-", "0-", alt, mask)` пише в `.BIN` своє повідомлення `FLT` (ім'я до 4 символів, формат як в `AP_Logger`: `f` — float, `i` — int32) — його потім видно поруч із `RCOU` і `CTUN` в аналізаторі логів.

### Довідник: параметри SCR_* (ArduPilot 4.7.2)
Джерело — `libraries/AP_Scripting/AP_Scripting.cpp:65–200`, тег Copter-4.7.2.

| Параметр | Типово | Що робить | Коли чіпати |
|---|---|---|---|
| `SCR_ENABLE` | 0 | 1 — Lua; потрібне перезавантаження | завжди першим |
| `SCR_HEAP_SIZE`, байт | 204800 на SITL/Linux і платах класу пам'яті ≥ 1000 КБ (H7); 102400 при ≥ 500 КБ; 44032 інакше | пам'ять усіх скриптів | `Required SCR_HEAP_SIZE over N` — поставити N із запасом 20–50 КБ (орієнтир курсу) |
| `SCR_VM_I_COUNT` | 10000 | ліміт інструкцій на один виклик | `exceeded time limit` — спершу дробити роботу, потім піднімати |
| `SCR_DEBUG_OPTS` | 0 | біти: 0 — повідомляти «No scripts to run», коли всі скрипти зупинено, 1 — повідомлення про пам'ять і час, 2 — не логувати скрипти, 3 — логувати пам'ять і час, 4 — вимкнути pre-arm перевірку, 5 — зберегти CRC скриптів у `SCR_LD_CHECKSUM`/`SCR_RUN_CHECKSUM`, 6 — не розширювати heap при нестачі | налагодження; біт 4 — лише усвідомлено |
| `SCR_DIR_DISABLE` | 0 | біти: 0 — не вантажити з ROMFS, 1 — не вантажити з `APM/scripts` | скрипти, вшиті в прошивку, без SD |
| `SCR_USER1…6` | 0 | вільні числа для скриптів | швидкі налаштування без своєї таблиці |
| `SCR_LD_CHECKSUM`, `SCR_RUN_CHECKSUM` | −1 (вимк.) | очікувана CRC завантажених / запущених скриптів, інакше pre-arm | апарат в експлуатації: ніхто не підклав чужий скрипт |
| `SCR_THD_PRIORITY` | 0 (Normal) | пріоритет потоку скриптингу | скрипти для драйверів (UART, CAN) |
| `RCx_OPTION` | 300…315, 316 | Scripting1…Scripting16 (у 4.6 — 300…307); 316 — Stop-Restart Scripting | тумблер для скрипта; аварійний перезапуск скриптингу |

### Прив'язка до тумблера
Параметр `RCx_OPTION` призначає каналу пульта функцію. Значення 300–315 — Scripting1…Scripting16 (у 4.6 — лише 300–307): зарезервовані для скриптів. Скрипт знаходить свій канал через `rc:find_channel_for_option(300)` і читає положення тумблера через `get_aux_switch_pos()` (0 — низ, 1 — середина, 2 — верх).

### Applets і examples
У репозиторії ArduPilot є готові скрипти: `libraries/AP_Scripting/applets` (готові до використання, у кожного є `.md`-опис) і `libraries/AP_Scripting/examples` (навчальні приклади). Починати варто з applet `motor_failure_test.lua`: він зупиняє мотори, задані бітовою маскою `MOT_STOP_BITMASK`, коли тумблер Scripting1 угорі. Октокоптер має летіти з одним мотором, що відмовив.

### Що вміє API (за `docs/docs.lua` в AP_Scripting)
Читання стану: `ahrs:get_position()`, `ahrs:get_velocity_NED()`, `ahrs:get_yaw()`, `gps:num_sats()`, `battery:voltage()`, `rangefinder:distance_orient()` (у метрах; `distance_cm_orient` застарів), `esc_telem:get_rpm()`, `vehicle:get_mode()`, `arming:is_armed()`; дія: `vehicle:set_mode()`, `vehicle:set_target_velocity_NED()`, `vehicle:set_target_location()`, `mission:set_current_cmd()`, `SRV_Channels:set_output_pwm()`, `relay:on()`, `param:set()`/`param:add_param()` (свої параметри з префіксом), `gcs:send_text()`, `logger:write()` (свої лог-повідомлення!), `notify:play_tune()`, `rc:get_aux_cached()` (тумблер `RCx_OPTION = 300..315` Scripting1..16; у 4.6 — 300..307), `serial:find_serial()` (свій протокол на UART), `CAN:get_device()` (DroneCAN), `periph` на AP_Periph. Таймери — повернення `update, 100` (мс до наступного виклику). Параметри скриптингу:
- `SCR_ENABLE`
- `SCR_HEAP_SIZE` (пам'ять; типове значення за класом пам'яті плати — 43, 100 або 200 КБ: на F427/F429 скрипти працюють, але heap малий; із запасом — F7/H7)
- `SCR_VM_I_COUNT` (ліміт інструкцій на виклик — захист від зависання)
- `SCR_DEBUG_OPTS`

### Applets як підручник
`libraries/AP_Scripting/applets/` — готові, з `.md`-описом: `motor_failure_test.lua` (зупиняє мотори за бітмаскою `MOT_STOP_BITMASK` тумблером Scripting1 — тест відмови мотора: у SITL на будь-якій рамі, на реальному апараті — лише октокоптер, плоский або X8, за `ap-heavy`; гекса в кроці 6 знижується до землі), `VTOL-quicktune.lua` (QuikTune для мультикоптерів і VTOL), `rover-quicktune.lua`, `copter-deadreckon-home.lua` (повернення за численням при втраті GPS), `arming-checks.lua` (свої передармові перевірки), `ahrs-source-extnav-optflow.lua` (перемикання джерел EKF за якістю), `BattEstimate.lua`, `MissionSelector.lua`, `net_webserver.lua`, `crsf-calibrate.lua` (з'явився в 4.7, у 4.6.3 його немає), `SmartAudio.lua`. Три applet'и для поля — усі на тумблері, усі є і в 4.6.3, і в 4.7.2:

| Applet | Тумблер | Що робить | Коли брати |
|---|---|---|---|
| `leds_on_a_switch.lua` | `RCx_OPTION = 300` (Scripting1) | пише `NTF_LED_BRIGHT`: низ — 0 (вимк.), середина — 1, верх — 3 (максимум) | уночі або на зйомці світлодіоди треба гасити в польоті (`ap-notify`) |
| `revert_param.lua` | `PREV_RC_FUNC` (типово 300), увімкнення `PREV_ENABLE = 1` | тумблер угору повертає значення, які були при завантаженні, для `ATC_RAT_*`, `ATC_ANG_*_P`, `ATC_RATE_*_MAX`, `INS_HNTCH_*`, `INS_GYRO_FILTER` (у QuadPlane — `Q_A_*`; у крила — `RLL_RATE_*`, `PTCH_RATE_*`, `*2SRV_TCONST`, TECS); при старті пише `Stored N parameters`, при відкаті — `Reverted N parameters`. `revert_param.md` обіцяє і `PSC_D_*`/`PSC_NE_*`, але код 4.7.2 шукає старі імена (`PSC_ACCZ_*`, `PSC_VELXY_*`), яких у 4.7 немає, тому контур положення не відкочується — перевір за числом у `Stored N` | ручне підлаштування в польоті з GCS: тумблер — відкат, якщо почалося розгойдування. **Крутилку `TUNE` він не скасовує:** скрипт пише старі значення один раз за клацання, а активна крутилка за третину секунди знову ставить своє. З крутилкою переривання — крутилку в середину (`ap-aux-tune`) |
| `Param_Controller.lua` | `RCx_OPTION = 302` (Scripting3) | вантажить файл `params.param` із `scripts/1`, `scripts/2` або `scripts/3` за положенням тумблера (низ, середина, верх); зміни не зберігаються після перезавантаження | кілька наборів параметрів (з вантажем і без) на одному апараті |

Правило: два applet'и на одній функції `RCx_OPTION` (обидва типово на 300) ділять тумблер — перепризнач одному з них функцію (`PREV_RC_FUNC = 301` і `RCx_OPTION = 301` на іншому каналі). Перевірка після встановлення: перезавантаження, оновити список параметрів (з'явилися `PREV_*`), клацання тумблера дає повідомлення або зміну параметра. Читати їх — найкращий спосіб вивчити API і стиль (захисні перевірки, `pcall`-подібні обгортки, параметри через `param:add_table`).

### Розібраний приклад: захист за температурою ESC
```lua
-- esc_temp_guard.lua: warn at 80 C, switch to LAND once per arming at 100 C (any ESC), check every 500 ms
local WARN, CRIT = 80, 100
local MODE_LAND = 9
local warned, acted = false, false
function update()
  if not arming:is_armed() then acted = false end   -- ready for the next flight
  for i = 0, 7 do
    local t = esc_telem:get_temperature(i)          -- nil if no telemetry; value in centi-degrees
    if t then
      t = t // 100
      if t >= CRIT and arming:is_armed() and not acted then
        acted = true                                -- once: after this the pilot's switch has the last word
        gcs:send_text(2, string.format("ESC %d %dC: LAND", i + 1, t))
        vehicle:set_mode(MODE_LAND)
      elseif t >= WARN and not warned then
        gcs:send_text(4, string.format("ESC %d temp %dC", i + 1, t)); warned = true
      end
    end
  end
  return update, 500
end
return update()
```
Перевірка в SITL: `SIM_ESC_TELEM = 1`, підмінити поріг на 30 °C, переконатися у спрацюванні; потім — на стенді. Скрипт спрацьовує один раз за арм: якщо LAND веде на воду або до людей, переведи перемикач режимів в інше положення і веди сам. Перемикач діє на зміну положення, тому, якщо він уже стоїть на LOITER, — в AltHold або туди й назад. У SITL перевір і це: після `ESC 1 32C: LAND` набери `mode loiter` і переконайся, що режим лишився. Запис у FMEA як захід із посиланням на тест (модуль «Відмовостійкість»).

### Коли скрипт, а коли ні
Правило вибору (орієнтир курсу). Lua підходить для логіки, якій вистачає реакції за сотні мілісекунд: захисти за температурою, напругою, геометрією, перемикання наборів параметрів, свої повідомлення в лог, fault injection у SITL. Не підходить для всього, що має працювати в кожному циклі регулятора: період виклику не гарантовано (у прогоні — ≈ 113 мс замість 100), а скрипт, що впав, знімається цілком. Якщо захист записано у FMEA як захід, у нього має бути тест поза польотом (крок 5) і перевірка, що після завантаження він справді працює — повідомлення при старті й перевірка арму. Якщо логіці потрібна камера, карта або важкі обчислення — це робота компаньйон-комп'ютера через MAVLink (`ap-companion`), а не скрипта.

{{diagram:lua-runtime|Як виконується скрипт: файл з APM/scripts/ у Lua VM, update() повертає себе і період; виклик захищено (pcall), тому помилка не валить прошивку, але сам скрипт знімається; дії йдуть через прив'язки API.}}

### Місце в системі

- **Отримує:** положення тумблера через `RCx_OPTION = 300…315`; стан апарата через API — `ahrs`, `battery`, `esc_telem` (телеметрія ESC — `f-motors-esc`); ресурси плати: флеш більше 1 МБ і пам'ять `SCR_HEAP_SIZE` (`ap-intro`).
- **Віддає:** fault injection — зупинку моторів для перевірки X8 (`ap-heavy`) і сценаріїв в `ap-sitl`; свої захисти на кшталт температури ESC — як захід у FMEA (`ap-safety-fs`); QuikTune — кроку 5 тюнінгу (`ap-tuning`).
- **Якщо помилитися тут:** завищив `SCR_HEAP_SIZE` → може не ініціалізуватися EKF → апарат не армиться, і причину шукають у навігації (`ap-ekf`). Занизив → скрипт падає, і захист, записаний у FMEA як захід, у момент відмови не працює (`ap-safety-fs`).

## practice
> **Паспорт лабораторної**
> - **Мета:** увімкнути скрипти в SITL, написати скрипт-індикатор на тумблері, запустити відмову мотора і «хаос»-скрипти, перевірити захист тестами і ввести відмову за таймером із розбором впливу помилки скрипта на арм
> - **Обладнання та ПЗ:** SITL (ArduCopter 4.7.2, рами `octa-quad` і `hexa`), Lua, Python із pymavlink, `lupa` і pytest; аплет `motor_failure_test.lua`
> - **Вихідні дані:** `examples/lua-protection` (`guard.lua` і тести); скрипти кроків 2 і 6 (`fault_inject.lua`); шар `lua.parm`
> - **Кроки:** 1–4 — SITL (скрипти, індикатор, відмова мотора, набір «хаосу»), 5 — тести pytest, потім приймання в SITL, 6 — SITL (відмова за таймером, два прогони)
> - **Очікуваний результат:** рядки `Scripting2 -> …`; `MOT_STOP_BITMASK`, що з'явився; третій захист зі своїм тестом; вивід кроку 6: відмова арму, висота вимкнення, період виклику, PWM
> - **Критерії зарахування:** по рядку на кожне перемикання; pytest проходить до і після правки; прогін 1 — результат 4, прогін 2 — вимкнення на 13–16 м, мотор 1 — 1950 мкс, мотор 2 — нижче 1400 мкс; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** `switch_report: no channel with RCx_OPTION=301` — тумблер не призначено або SITL не перезапущено; арм знову відхилено — `bad.lua` залишився в `scripts/`; `FLT_DELAY` повернувся до 5 — другий прогін запущено з `-w`
> - **Безпека:** скрипти `SIM_*` — лише SITL; аплет на залізі — лише октокоптер за `ap-heavy`, не квадрокоптер; захист — лише після приймання в SITL, свій `POLY`, `GRD_POLY_M` менше відстані до краю полігона, LOITER на 10 м із перемикачем режимів у руці, нікого ближче 15 м (для 7″+ та для X8 — 30 м); переривання — перемикач режимів в AltHold (на LOITER він уже стоїть), посадка, потім `SCR_ENABLE = 0`

### Крок 1. Увімкнути скриптинг у SITL
```
param set SCR_ENABLE 1
reboot
```

**Куди це вводити.** У консоль MAVProxy у SITL: вікно, де `sim_vehicle.py -v ArduCopter` чекає команд з іменем режиму в запрошенні, наприклад `STABILIZE>` (запуск SITL розібрано в `ap-sitl`). `param set` змінює параметр симульованого апарата, а `reboot` перезапускає його, щоб запустився рушій скриптів. Після перезапуску `param show SCR_ENABLE` має надрукувати 1.

### Крок 2. Скрипт-індикатор на тумблері
Мінімальний скрипт: повідомляє в GCS про зміну положення тумблера Scripting2 і про стан арму.

```lua
-- switch_report.lua: report Scripting2 switch position and arming state to the GCS
local SWITCH_OPTION = 301  -- RCx_OPTION = 301 (Scripting2)
local switch = rc:find_channel_for_option(SWITCH_OPTION)
local last_pos = -1

function update()
  if not switch then
    gcs:send_text(4, "switch_report: no channel with RCx_OPTION=301")
    return update, 5000
  end
  local pos = switch:get_aux_switch_pos()
  if pos ~= last_pos then
    local armed = arming:is_armed() and "ARMED" or "disarmed"
    gcs:send_text(6, string.format("Scripting2 -> %d (%s)", pos, armed))
    last_pos = pos
  end
  return update, 200
end

return update, 1000
```

Поклади файл у `scripts/`, признач тумблер (`param set RC9_OPTION 301`), перезапусти SITL і поклацай тумблером.

**Куди класти файл і як клацнути тумблером.** SITL шукає скрипти в теці `scripts` усередині теки, з якої ти запустив `sim_vehicle.py` (у прогоні кроку 6 прошивка називає їх `./scripts/…`); створи цю теку, якщо її немає, і збережи блок як `scripts/switch_report.lua`. Справжнього тумблера в SITL немає, тому рухай канал 9 вручну в консолі MAVProxy: `rc 9 1000`, `rc 9 1500` і `rc 9 2000` дають положення 0, 1 і 2. Кожна зміна друкує в консолі рядок на кшталт `Scripting2 -> 2 (disarmed)`. Якщо замість цього кожні 5 с повторюється `switch_report: no channel with RCx_OPTION=301`, дивись еталонну відповідь наприкінці.

### Крок 3. Відмова мотора за тумблером
1. Скопіюй applet `motor_failure_test.lua` у `scripts/`.
2. Признач тумблер на Scripting1: `RCx_OPTION = 300`.
3. Після перезавантаження з'явиться `MOT_STOP_BITMASK`. Постав 1 — вимикатиметься мотор 1.
4. У SITL з рамою `octa-quad`: зліт, LOITER, тумблер угору. Дивися, як дрон компенсує відмову. Кроки 3–4 — лише SITL. На реальному апараті аплет допустимий лише на октокоптері (OctaQuad/X8), за кроком 3 `ap-heavy` (гекса у кроці 6 цього модуля висоту не втримує і через 24 с після відмови торкається землі): від 20 м, без вантажу, нікого ближче 30 м, зі спостерігачем; на квадрокоптері — ніколи.

### Крок 4. Набір хаос-скриптів
Ідея навчального набору: кожна «відмова» — окремий скрипт на своєму тумблері, щоб вмикати їх незалежно:

- індикатор арму (світлодіод або повідомлення);
- ручна відмова мотора (applet);
- випадкові відмови сенсорів через параметри симулятора `SIM_*`;
- випадкова відмова 1–3 моторів.

Імена параметрів `SIM_*` змінюються між версіями — дивися актуальні у своїй збірці командою `param show SIM_GPS*` у MAVProxy. Такі скрипти — лише для SITL: на реальному апараті `SIM_*` параметрів немає.

### Крок 5. Захист із тестами до SITL
Стартер проєкту №11 `examples/lua-protection`: `guard.lua` — захист за вібраціями (LAND), утримання всередині полігона із запасом (RTL) і обгортка `pcall`, яка після трьох помилок поспіль у повітрі відводить апарат у RTL. Тести запускають **цей самий** Lua-файл через `lupa` проти заглушки прив'язок (`millis`, `ahrs`, `vehicle`, `param`, `gcs`, `logger`) — помилки логіки ловляться за частки секунди, а SITL лишається приймальним тестом. Запусти `python -m pytest -q examples/lua-protection/tests`, потім додай третій захист (наприклад, просідання напруги під навантаженням) разом із тестом. Перш ніж захист полетить на реальному апараті:
- приймання в SITL пройдено
- у `POLY` вписано полігон свого майданчика (у `guard.lua` стоїть полігон SITL біля CMAC, −35.36°, 149.16°: на будь-якому іншому майданчику апарат поза ним, і захист перемкне в RTL одразу після арму, щойно з'явиться позиція), а `GRD_POLY_M` менше відстані від точки зльоту до краю полігона
- перший політ у LOITER на 10 м із тумблером режимів під рукою, нікого ближче 15 м (для 7″ і більших та для X8 — 30 м)
Переривання: за будь-якої несподіваної зміни режиму — перемикач режимів в AltHold і посадка. Не «перемкнути в LOITER»: перемикач там уже стоїть, а прошивка реагує лише на зміну положення. Захист спрацьовує один раз за арм, тому вдруге режим не забере. На землі — `SCR_ENABLE = 0`, поки причину не знайдено.

### Крок 6. Fault injection за таймером — прогін у SITL
Цей крок виконано на ArduCopter 4.7.2 SITL (рама `hexa`, `--speedup 5`, pymavlink 2.4.50) без MAVProxy. Скрипт `fault_inject.lua` заводить свої параметри `FLT_DELAY` (с) і `FLT_MASK` (бітова маска моторів), раз на 50 викликів повідомляє середній період виклику, а через `FLT_DELAY` секунд після підйому вище 8 м записує `SIM_ENGINE_MUL = 0` і `SIM_ENGINE_FAIL = FLT_MASK` — мотори з маски перестають давати тягу — і пише в лог своє повідомлення `FLT`. Скрипт лише для SITL: на реальному апараті параметрів `SIM_*` немає, `param:set` поверне false.

```lua
-- fault_inject.lua (SITL only): N s after climbing above 8 m, cut thrust of the motors in FLT_MASK
local PARAM_KEY = 110
assert(param:add_table(PARAM_KEY, "FLT_", 2), "add_table failed")
assert(param:add_param(PARAM_KEY, 1, "DELAY", 5), "add DELAY failed")   -- s after passing 8 m
assert(param:add_param(PARAM_KEY, 2, "MASK", 1), "add MASK failed")     -- bitmask, 1 = motor 1
local t_above, fired = nil, false
local calls, t_last, dt_sum = 0, millis(), 0

function update()
  local now = millis()
  calls = calls + 1
  dt_sum = dt_sum + (now - t_last):tofloat()
  t_last = now
  if calls % 50 == 0 then
    gcs:send_text(6, string.format("FLT: 50 calls, mean period %.1f ms", dt_sum / 50))
    dt_sum = 0
  end
  local d = ahrs:get_relative_position_D_home()       -- metres, positive down
  if not fired and d and arming:is_armed() and -d > 8 then
    t_above = t_above or now
    if (now - t_above):tofloat() > param:get("FLT_DELAY") * 1000 then
      local mask = math.floor(param:get("FLT_MASK"))
      param:set("SIM_ENGINE_MUL", 0)
      param:set("SIM_ENGINE_FAIL", mask)
      gcs:send_text(2, string.format("FLT: motors mask %d cut at %.1f m", mask, -d))
      logger:write("FLT", "Alt,Mask", "fi", "m-", "0-", -d, mask)
      fired = true
    end
  end
  return update, 100
end

gcs:send_text(6, "FLT: loaded")
return update, 100
```

Обв'язка на Python робить два запуски. Перший — з додатковим `scripts/bad.lua`, який на третьому виклику звертається до `nil`: так видно, що помилка одного скрипта робить з армом. Другий — без нього і без `-w`, як після звичайного перезавантаження апарата (`SCR_ENABLE` приходить із `lua.parm` в обох запусках); зліт на 15 м, очікування відмови, 25 с спостереження. Запуск: `mkdir -p run/scripts && cp fault_inject.lua run/scripts/ && cd run && python3 ../lua_lab.py ~/ardupilot`.

```python
"""Lua lab: fault_inject.lua on a SITL hexa; run 1 adds a broken script to see what it does to arming.
Usage: python3 lua_lab.py ~/ardupilot   (run from a folder that holds scripts/fault_inject.lua)"""
import os, subprocess, sys, time
from pymavlink import mavutil

AP, DP = sys.argv[1], sys.argv[1] + "/Tools/autotest/default_params/"
open("lua.parm", "w").write("SCR_ENABLE 1\n")
open("scripts/bad.lua", "w").write(          # runtime error on the 3rd call
    "local n = 0\nfunction update() n = n + 1; if n == 3 then local t = nil; return t.x end\n"
    "  return update, 1000 end\nreturn update, 1000\n")


def start(wipe):
    sitl = subprocess.Popen([AP + "/build/sitl/bin/arducopter", "--model", "hexa", "--speedup", "5", *wipe,
                             "--defaults", DP + "copter.parm," + DP + "copter-hexa.parm,lua.parm",
                             "--home", "-35.363261,149.165230,584,353"],
                            stdout=open("sitl.out", "a"), stderr=subprocess.STDOUT)
    time.sleep(1)
    m = mavutil.mavlink_connection("tcp:127.0.0.1:5760"); m.wait_heartbeat()
    for msg_id in (33, 36):  # GLOBAL_POSITION_INT, SERVO_OUTPUT_RAW at 5 Hz
        m.mav.command_long_send(1, 1, mavutil.mavlink.MAV_CMD_SET_MESSAGE_INTERVAL, 0, msg_id, 200000, 0, 0, 0, 0, 0)
    return sitl, m


def wait(m, sec, until=None):  # print STATUSTEXT for sec simulated seconds or until a text appears
    t_end = None
    while True:
        r = m.recv_match(type=["STATUSTEXT", "GLOBAL_POSITION_INT", "SERVO_OUTPUT_RAW"], blocking=True)
        if r.get_type() == "GLOBAL_POSITION_INT":
            wait.t, wait.alt = r.time_boot_ms / 1000, r.relative_alt / 1000
            t_end = t_end or wait.t + sec
            if wait.t > t_end:
                return
        elif r.get_type() == "SERVO_OUTPUT_RAW":
            wait.pwm = [getattr(r, f"servo{i}_raw") for i in range(1, 7)]
        elif "50 calls" not in r.text or "50 calls" not in wait.seen:
            print(f"[{wait.t:6.1f} s] {r.text}")
            wait.seen += r.text
            if until and until in r.text:
                return


wait.t, wait.seen = 0, ""
print("--- run 1: fault_inject.lua + bad.lua")
sitl, m = start(["-w"])
wait(m, 45)
m.set_mode("GUIDED"); m.arducopter_arm()
ack = m.recv_match(type="COMMAND_ACK", condition="COMMAND_ACK.command==400", blocking=True)
print(f"arm: COMMAND_ACK result {ack.result} (0 = accepted, 4 = failed)")
wait(m, 2); sitl.terminate(); sitl.wait()
os.remove("scripts/bad.lua")
print("--- run 2: bad.lua removed, same eeprom.bin (no -w)")
sitl, m = start([])
wait(m, 45)
m.set_mode("GUIDED")
while not m.motors_armed():
    m.arducopter_arm(); m.recv_match(type="HEARTBEAT", blocking=True); m.recv_match(type="HEARTBEAT", blocking=True)
m.mav.command_long_send(1, 1, mavutil.mavlink.MAV_CMD_NAV_TAKEOFF, 0, 0, 0, 0, 0, 0, 0, 15)
wait(m, 300, until="cut at")
print(f"PWM at the cut: {wait.pwm}")
t_cut, low = wait.t, 99
while wait.t < t_cut + 25:
    wait(m, 0.2); low = min(low, wait.alt)
print(f"25 s after the cut: lowest alt {low:.1f} m, PWM {wait.pwm}")
sitl.terminate()
```

**Що потрібно обв'язці.** Дерево сирців ArduPilot із Copter, зібраним для SITL (`./waf configure --board sitl && ./waf copter` у дереві, як у `ap-sitl`), щоб існував `build/sitl/bin/arducopter`, і pymavlink (`python3 -m pip install pymavlink`, у віртуальному середовищі, якщо pip відповідає `externally-managed-environment`, як у `tools-overview`). Збережи цей блок як `lua_lab.py`, а скрипт вище — як `fault_inject.lua` у тій самій теці, потім виконай команду, наведену перед блоком, підставивши шлях до свого дерева замість `~/ardupilot`: вона створює теку `run` зі `scripts/` усередині й запускає обв'язку там. Обв'язка сама запускає SITL, без MAVProxy, говорить із ним через TCP-порт 5760 і пише в `run` файли `lua.parm`, `scripts/bad.lua`, `eeprom.bin` і `sitl.out`. Вона друкує повідомлення прошивки в міру надходження, потім свої рядки з результатом армування, PWM у момент відмови й мінімальною висотою. Запускай `lua_lab.py` лише із SITL: ніколи не давай йому адресу реального польотного контролера, бо він армить і злітає.

Вивід прогону (2026-11-26; час у квадратних дужках — за годинником прошивки, після перезапуску відлік починається заново, тому перші рядки другого запуску ще несуть час першого):

```text
--- run 1: fault_inject.lua + bad.lua
[   0.0 s] Barometer 1 calibration complete
[   0.0 s] Barometer 2 calibration complete
[   0.0 s] ArduPilot Ready
[   0.0 s] AHRS: DCM active
[   0.0 s] FLT: loaded
[   2.5 s] RC7: SaveWaypoint LOW
[   4.3 s] EKF3 IMU0 initialised
[   4.3 s] EKF3 IMU1 initialised
[   4.3 s] AHRS: EKF3 active
[   5.3 s] Lua: ./scripts/bad.lua:2: attempt to index a nil v
[   5.3 s] alue (local 't')
[   5.7 s] EKF3 IMU0 tilt alignment complete
[   5.7 s] EKF3 IMU1 tilt alignment complete
[   5.7 s] EKF3 IMU0 MAG0 initial yaw alignment complete
[   5.7 s] EKF3 IMU1 MAG0 initial yaw alignment complete
[   7.9 s] FLT: 50 calls, mean period 112.8 ms
[   9.7 s] GPS 1: probing for u-blox at 230400 baud
[   9.7 s] GPS 1: detected u-blox
[  15.5 s] Lua: ./scripts/bad.lua:2: attempt to index a nil v
[  15.5 s] alue (local 't')
[  19.9 s] EKF3 IMU0 origin set
[  19.9 s] Field Elevation Set: 584m
[  20.1 s] EKF3 IMU1 origin set
[  25.5 s] Lua: ./scripts/bad.lua:2: attempt to index a nil v
[  25.5 s] alue (local 't')
[  30.3 s] PreArm: Scripting: ./scripts/bad.lua:2: attempt to
[  30.3 s]  index a
[  35.5 s] Lua: ./scripts/bad.lua:2: attempt to index a nil v
[  35.5 s] alue (local 't')
[  41.5 s] EKF3 IMU0 is using GPS
[  41.5 s] EKF3 IMU1 is using GPS
[  45.5 s] Lua: ./scripts/bad.lua:2: attempt to index a nil v
[  45.5 s] alue (local 't')
arm: COMMAND_ACK result 4 (0 = accepted, 4 = failed)
[  47.7 s] Arm: Scripting: ./scripts/bad.lua:2: attempt to in
[  47.7 s] dex a
--- run 2: bad.lua removed, same eeprom.bin (no -w)
[  50.1 s] Barometer 1 calibration complete
[  50.1 s] Barometer 2 calibration complete
[  50.1 s] ArduPilot Ready
[  50.1 s] AHRS: DCM active
[  50.1 s] FLT: loaded
[   2.6 s] RC7: SaveWaypoint LOW
[   4.2 s] EKF3 IMU0 initialised
[   4.2 s] EKF3 IMU1 initialised
[   4.2 s] AHRS: EKF3 active
[   5.6 s] EKF3 IMU1 tilt alignment complete
[   5.6 s] EKF3 IMU0 tilt alignment complete
[   5.8 s] EKF3 IMU1 MAG0 initial yaw alignment complete
[   5.8 s] EKF3 IMU0 MAG0 initial yaw alignment complete
[   9.6 s] GPS 1: probing for u-blox at 230400 baud
[   9.6 s] GPS 1: detected u-blox
[  19.8 s] EKF3 IMU1 origin set
[  19.8 s] Field Elevation Set: 584m
[  20.0 s] EKF3 IMU0 origin set
[  41.4 s] EKF3 IMU0 is using GPS
[  41.4 s] EKF3 IMU1 is using GPS
[  53.2 s] EKF3 IMU0 MAG0 in-flight yaw alignment complete
[  53.2 s] EKF3 IMU1 MAG0 in-flight yaw alignment complete
[  60.4 s] FLT: motors mask 1 cut at 14.9 m
PWM at the cut: [1594, 1594, 1594, 1594, 1594, 1595]
[  63.6 s] Potential Thrust Loss (1)
[  84.6 s] SIM Hit ground at 1.578218 m/s
25 s after the cut: lowest alt -0.0 m, PWM [1950, 1207, 1862, 1915, 1913, 1864]
```

Що читати у виводі. Перший запуск: `fault_inject.lua` завантажився (`FLT: loaded`) і працює, `bad.lua` упав на третьому виклику (5.3 с), помилка повторюється раз на 10 с, арм заблоковано (рядок `PreArm: Scripting` прийшов із черговим звітом на 30.3 с), спробу арму відхилено з результатом 4. Другий запуск: помилок немає, арм пройшов; на 14.9 м скрипт вимкнув мотор 1, ШІМ усіх шести моторів у цей момент 1594–1595 мкс. Через 3 с прошивка повідомила `Potential Thrust Loss (1)`. У знімку ШІМ мотор 1 упирається в 1950 мкс (команда є, тяги немає), решта чотири — 1862–1915 мкс, а протилежний йому мотор 2 (рама Hexa Plus: `copter-hexa.parm` задає лише `FRAME_CLASS 2`, `FRAME_TYPE` 0 з `copter.parm`; мотор 1 — ніс, 2 — хвіст) — 1207 мкс: регулятор гасить тангаж і рискання. Знімок зроблено через 25 с після відмови, уже після торкання землі; щоб побачити картину в польоті, знімай ШІМ через 2–5 с після відмови. Висоту ця модель гекси не втримала і через 24 с після відмови торкнулася землі на 1.6 м/с — м'яка посадка, а не падіння. Висновок для проєкту: шестимоторник у цій моделі переживає відмову мотора як кероване зниження, а не як зависання; для «долетимо на відмові» потрібен запас тяги або восьмимоторник (`ap-heavy`).

Самоперевірка: лабораторну виконано, коли у кроці 2 кожне клацання тумблера дає рівно один рядок `Scripting2 -> …`; у кроці 3 з'явився `MOT_STOP_BITMASK`; крок 5 проходить `pytest` до і після твоєї правки; у кроці 6 перший запуск відхиляє арм із результатом 4 і текстом `Scripting: ./scripts/bad.lua:2`, другий армиться, повідомляє `FLT: motors mask 1 cut at` на висоті 13–16 м (зліт на 15 м; через 5 с після проходу 8 м апарат уже на 15 м), середній період виклику лежить у межах 100–120 мс, а у знімку ШІМ після відмови мотор 1 стоїть на 1950 мкс, хоча б один зі справних — вище 1850 мкс, а мотор 2 — нижче 1400 мкс.

**Еталон для самоперевірки.** Крок 2: при кожному клацанні тумблера в повідомленнях GCS з'являється рядок `Scripting2 -> <положення> (ARMED або disarmed)`; якщо замість нього раз на 5 с іде `switch_report: no channel with RCx_OPTION=301` — тумблер не призначено (`RC9_OPTION 301`) або SITL не перезапущено. Крок 3: після перезавантаження з'явився параметр `MOT_STOP_BITMASK`; немає його — applet не лежить у `scripts/` або `SCR_ENABLE` не дорівнює 1. Крок 5: `python -m pytest -q examples/lua-protection/tests` проходить до твоїх правок і після них, а в третього захисту є власний тест, який падає, якщо його логіку прибрати. Крок 6: типові неправильні результати —
1. `FLT_DELAY` не з'явився: у `scripts/` немає файла або `SCR_ENABLE` не 1 у момент старту (параметр подіяв би лише після перезапуску)
2. відмова не настає: апарат не піднявся вище 8 м або не заармлений — скрипт чекає обидві умови
3. у другому запуску арм знову відхилено — `bad.lua` залишився в `scripts/`
4. `FLT_DELAY` скинувся до 5 після твоєї правки — другий запуск зроблено з `-w`, який стер `eeprom.bin`.

## diagnostics
- **Симптом:** скрипт не запускається, у GCS тиша
  - Можлива причина: `SCR_ENABLE` не ввімкнено або не було перезавантаження, файл не в тій папці.
  - Що зробити: перевірити параметр і шлях `scripts/` відносно папки запуску SITL.
- **Симптом:** pre-arm помилка про пам'ять скриптів
  - Можлива причина: мало `SCR_HEAP_SIZE` для завантажених скриптів.
  - Що зробити: підняти `SCR_HEAP_SIZE` або прибрати зайві скрипти.
- **Симптом:** усі скрипти перестали працювати посеред польоту
  - Можлива причина: упала Lua-машина (`Lua: Engine Error …`, потім `Scripting: stopped`) або скриптинг перезапущено; помилка одного скрипта знімає лише його.
  - Що зробити: читати повідомлення в GCS, виправити скрипт, перезапустити скриптинг (перезавантаження, `MAV_CMD_SCRIPTING`, `RCx_OPTION = 316`, `SCR_ENABLE` 0 → 1).
- **Симптом:** `find_channel_for_option` повертає nil
  - Можлива причина: жодному каналу не призначено потрібний `RCx_OPTION`.
  - Що зробити: призначити опцію на канал із тумблером.
- **Симптом:** арм відхилено з `PreArm: Scripting: ./scripts/<ім'я>.lua:<рядок>: …`
  - Можлива причина: скрипт упав із помилкою виконання і знятий; прошивка не дає летіти без нього.
  - Що зробити: виправити рядок із повідомлення, перезавантажити або `MAV_CMD_SCRIPTING` з `param1 = 3`; біт 4 `SCR_DEBUG_OPTS` не чіпати, якщо скрипт — захист.
  - Що видно в лозі: повідомлення `Lua: …` повторюється в GCS раз на 10 с (важливість DEBUG, до 10 разів).
- **Симптом:** `add_table failed` при старті скрипта
  - Можлива причина: ключ таблиці або префікс уже зайнятий іншим скриптом, або префікс довший за допустимий. Ключ лишається прив'язаним до свого першого префікса в пам'яті параметрів, навіть якщо той скрипт видалено.
  - Що зробити: дати скрипту свій ключ `param:add_table` і унікальний префікс; перевірити `param show <префікс>*`. У `guard.lua` ключ 72, у `fault_inject.lua` — 110.
- **Симптом:** скрипт «гальмує»: `return update, 100`, а реакція помітно рідша
  - Можлива причина: затримка — мінімум, а не період; багато скриптів або важкий виклик розтягують чергу.
  - Що зробити: міряти реальний період через `millis()` (у прогоні ≈ 113 мс на 100 мс); критичне за часом не робити в Lua.
- **Симптом:** скрипт не запускається, «Lua: … out of memory»
  - Можлива причина: `SCR_HEAP_SIZE` малий, плата без запасу RAM.
  - Що зробити: збільшити heap (H7 — 200–300 КБ, орієнтир курсу), перевірити, чи не вимкнено розширення бітом 6 `SCR_DEBUG_OPTS`, спростити скрипт.
- **Симптом:** «<ім'я>.lua exceeded time limit»
  - Можлива причина: важкий цикл в одному виклику update.
  - Що зробити: розбити роботу між викликами, `SCR_VM_I_COUNT` піднімати обережно.

## references
- Lua Scripts — ArduPilot | https://ardupilot.org/copter/docs/common-lua-scripts.html | primary | A
- Script Setup and Use Examples — ArduPilot | https://ardupilot.org/copter/docs/common-scripting-step-by-step.html | primary | A
- AP_Scripting applets (GitHub) | https://github.com/ArduPilot/ardupilot/tree/master/libraries/AP_Scripting/applets | primary | A
- Lua bindings reference — docs/docs.lua, Copter-4.7.2 | https://raw.githubusercontent.com/ArduPilot/ardupilot/Copter-4.7.2/libraries/AP_Scripting/docs/docs.lua | primary | A
- SCR_* parameters — AP_Scripting.cpp, Copter-4.7.2 | https://raw.githubusercontent.com/ArduPilot/ardupilot/Copter-4.7.2/libraries/AP_Scripting/AP_Scripting.cpp | primary | A
- Script scheduler and error handling — lua_scripts.cpp, Copter-4.7.2 | https://raw.githubusercontent.com/ArduPilot/ardupilot/Copter-4.7.2/libraries/AP_Scripting/lua_scripts.cpp | primary | A

## checklist
- Скриптинг увімкнено в SITL, тестовий скрипт відповідає на тумблер
- Applet відмови мотора налаштовано й перевірено на octa-quad
- Кожен хаос-скрипт на своєму тумблері
- Розумію, чому на F405 (1 МБ флеша) скриптингу немає
- Скрипти з `SIM_*` не потрапляють на реальний апарат
- Знаю, чому скрипт, що впав, блокує арм і як його перезапустити
- Свої параметри скрипта заведено через `param:add_table` з унікальним префіксом

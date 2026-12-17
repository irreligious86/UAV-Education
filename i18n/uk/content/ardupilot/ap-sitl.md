---
id: ap-sitl
title: "SITL: дрон без дрона"
level: L2
readingTime: 35 хв
firmware: ArduPilot 4.7 (звірено з 4.7.3; лабораторну знято на SITL 4.7.2)
status: published
added: 2026-11-07
tags:
  - SITL
  - pymavlink
  - симуляція
related:
  - ap-intro
  - ap-lua
next:
  - ap-missions
source: i18n/en/content/ardupilot/ap-sitl.md
source_hash: 4baeb4b59610
---

## summary
SITL (Software In The Loop) — справжня прошивка ArduPilot, запущена на комп'ютері замість польотного контролера, із симулятором фізики замість реального світу. Тут можна безкоштовно розбити сотню октокоптерів: переплутати параметри, вимкнути GPS у польоті, впустити мотор. Модуль показує, як підняти SITL, підключити наземну станцію, керувати дроном скриптом на Python і організувати проєкт так, щоб маршрути і сценарії жили окремо.

## theory
### Як влаштований SITL
Прошивка збирається під Linux і обмінюється із симулятором фізики «показами датчиків» і «командами моторам». Усе інше — справжнє: ті самі параметри, режими, EKF, failsafe, логи. Тому все, що ти налагодив у SITL, переноситься на залізо майже без змін. Майже — бо в симуляції ідеальні вібрації, ідеальний зв'язок і чесний GPS, якщо ти не зіпсуєш їх сам.

Технічно SITL — один процес: бінарник `build/sitl/bin/arducopter` (збирається `./waf configure --board sitl && ./waf copter`) містить і прошивку, і вбудовану модель апарата, обрану ключем `--model`. Модель і прошивка крокують за спільним годинником (lockstep): модель рахує фізику з частотою `SIM_RATE_HZ` (типово 1200 Гц на SITL, `libraries/SITL/SITL.cpp:47`), прошивка — свій основний цикл із частотою `SCHED_LOOP_RATE` (400 Гц у Copter) за тим самим симульованим годинником: приблизно три кроки фізики на цикл прошивки. Прошивка читає «датчики» моделі, віддає ШІМ моторам, модель перетворює ШІМ на тягу. Звідси головна властивість: час у SITL — **симульований**. Його можна прискорити, і тоді хвилина польоту минає за 6 секунд, але тільки якщо комп'ютер встигає рахувати.

### Запуск: sim_vehicle.py або бінарник напряму
`sim_vehicle.py` — обгортка на Python: збирає прошивку, підбирає файли параметрів для рами, запускає бінарник і MAVProxy. Для рами `-f octa-quad` вона передає бінарнику `--defaults copter.parm,copter-octaquad.parm` (таблиця рам — `Tools/autotest/pysim/vehicleinfo.py`), для `-f hexa` — `copter.parm,copter-hexa.parm`, для `+`/`quad` — лише `copter.parm`. Типова стартова точка — аеродром CMAC у Канберрі: `SIM_OPOS_LAT/LNG/ALT` = −35.363261, 149.165230, 584 м — те саме, що рядок `CMAC` у `Tools/autotest/locations.txt` (`-35.363261,149.165230,584,353`: широта, довгота, висота над рівнем моря в метрах, курс у градусах). Інша точка — `-L <ім'я>` з того самого файла або `--home lat,lon,alt,hdg` у бінарника.

Для автотестів і CI бінарник зручніше запускати напряму, без MAVProxy: менше процесів, повний контроль над прапорцями, а скрипт на pymavlink сам стає наземкою. Команда, якою користується практика цього модуля:

```
build/sitl/bin/arducopter --model + --speedup 10 -w \
  --defaults Tools/autotest/default_params/copter.parm,lab.parm \
  --home -35.363261,149.165230,584,353
```

### Шари параметрів: хто кого перебиває
Параметр у SITL отримує значення з чотирьох шарів, і майже всі «дивацтва» симулятора — це забутий шар.

1. Типове значення в коді прошивки (`AP_GROUPINFO`).
2. Файли `--defaults` зліва направо: кожен наступний перебиває попередній. `sim_vehicle.py --add-param-file my.parm` дописує файл у кінець цього списку.
3. Збережені значення в `eeprom.bin` у робочій теці: усе, що ти змінював через `param set`, лежить там і **перебиває** defaults під час наступного запуску.
4. `param set` у поточному сеансі — одразу пишеться в шар 3.

Ключ `-w` (`--wipe`) стирає `eeprom.bin` під час старту, і тоді працюють лише шари 1–2. Висновок із цього порядку: якщо редагуєш `lab.parm`, а значення не змінюється, в `eeprom.bin` лежить старе — запускай із `-w` або видаляй файл. І навпаки: щоб зберегти налаштування між запусками (як у лабораторній з Lua нижче), запускай без `-w` з тієї самої теки.

{{diagram:sitl-param-layers|Шари параметрів SITL: файл defaults задає типові значення, але eeprom.bin їх перебиває; -w стирає eeprom.bin, інакше зміна .parm може не подіяти.}}

### Порти і кілька апаратів
Послідовні порти прошивки в SITL перетворено на TCP-сокети (`libraries/AP_HAL_SITL/SITL_State.h:33`): SERIAL0 — `tcp:0:wait`, порт 5760, і прошивка **чекає** клієнта на ньому перед стартом; SERIAL1 — 5762, SERIAL2 — 5763; SERIAL3 і SERIAL4 зайняті симульованими GPS1/GPS2; SERIAL5…SERIAL8 — 5765…5768. Ключ `-I N` (`--instance`) зсуває базовий порт на 10·N (`SITL_cmdline.cpp:438`): другий апарат із `-I 1` слухає 5770, 5772, 5773. Так піднімають рій із 2–3 апаратів на одній машині (`sim_vehicle.py -n 3` робить це сам). MAVProxy тримає 5760 і роздає потік далі по UDP (`--out=udp:IP:14550`); без MAVProxy до 5760 підключається твій скрипт.

### Час і прискорення
`--speedup N` записує параметр `SIM_SPEEDUP` (типово 1). У прогоні практики на `--speedup 10` за 10.1 с реального часу минула 101 с симульованого — рівно 10×. Правило для скриптів: усі інтервали і таймаути рахуй за часом прошивки (`time_boot_ms` у `SYSTEM_TIME`, `GLOBAL_POSITION_INT`), а не за `time.time()` комп'ютера. Сценарій «почекай 20 с» на `time.sleep(20)` при прискоренні 10× чекає 200 с симульованих. Якщо комп'ютер не встигає, реальне прискорення буде меншим за задане — тому його й варто вимірювати, як у кроці 5.

### sim_vehicle.py і MAVProxy
Скрипт `sim_vehicle.py` збирає прошивку, запускає її та консольну наземну станцію MAVProxy. Ключові прапорці:

- `-v ArduCopter` або `-v ArduPlane` — тип апарата;
- `-f octa-quad`, `-f quad`, `-f quadplane` — модель рами в симуляторі (`-f quad` і запуск без `-f` — це Quad Plus, `FRAME_TYPE = 0`; Quad X — `-f X`);
- `--console --map` — вікна консолі та карти;
- `-w` — скинути параметри до типових (корисно, коли експерименти зайшли не туди).

Наземну станцію (QGroundControl, Mission Planner) підключають до виходу MAVProxy через UDP — зазвичай вона знаходить його сама.

### Сценарій проти маршруту
Головне архітектурне рішення в навчальному проєкті (орієнтир курсу): маршрут і сценарій живуть окремо.

- **Маршрут** — лише послідовність точок в одному форматі. Перша точка — старт, остання — фініш.
- **Сценарій** — лише команди: зліт, «пролети маршрут X», посадка, відмова мотора на третій точці. Координат у сценарії немає.

Так один маршрут проганяється різними сценаріями, а один сценарій — різними маршрутами. Це та сама ідея, що й розділення даних і логіки в будь-якому нормальному коді.

### Що вміє SITL, крім «політати»
- **Моделі рам** (`-f`): quad, hexa, octa, octa-quad (X8), y6, tri, heli, plane, quadplane, quadplane-tilttri/quadplane-tilt (тілтротори), rover, motorboat, sailboat (Rover), vectored (Sub) — у кожної своя фізика в `libraries/SITL/SIM_*.cpp`; типові параметри для моделі — `Tools/autotest/default_params/*.parm`.
- **Відмови та середовище** через `SIM_*`: вітер (`SIM_WIND_SPD/DIR/TURB`), відмова мотора (`SIM_ENGINE_FAIL` + `SIM_ENGINE_MUL`), GPS (вимкнення, шум, глітч, затримка), компас (зміщення), баро (дрейф/глітч), вібрації (`SIM_VIB_*`), втрата RC (`SIM_RC_FAIL`), напруга АКБ (`SIM_BATT_VOLTAGE`), далекомір і оптичний потік (`RNGFND1_TYPE = 100`, `FLOW_TYPE = 10`). Це основа модулів «Відмовостійкість» і «Стійкість навігації».
- **Прискорення часу** `--speedup 10` для довгих місій; `--add-param-file` для своїх параметрів; `--out=udp:IP:14550` для зовнішньої GCS; `--no-mavproxy` для скриптів.
- **Зовнішні фізичні рушії**: Gazebo (`-f gazebo-iris`), RealFlight, X-Plane, JSBSim (крило), Webots — коли потрібна аеродинаміка/візуалізація; для логіки failsafe і місій вбудованої фізики достатньо.
- **Lua і companion**: скрипти (`SCR_ENABLE = 1`, тека `scripts/` поруч із запуском) і MAVLink-клієнти (`tcp:127.0.0.1:5760`, наступні — 5762/5763) працюють як на залізі.

{{lesson:ap-lua|Fault injection скриптом: відмова мотора за таймером або тумблером через ті самі SIM_ENGINE_FAIL/SIM_ENGINE_MUL.}}

### Довідник: ключі запуску і параметри SIM_* (ArduCopter 4.7.2)
Імена і типові значення звірено з вихідним кодом тега Copter-4.7.2: ключі — `libraries/AP_HAL_SITL/SITL_cmdline.cpp:327–386` і `Tools/autotest/sim_vehicle.py`, параметри — `libraries/SITL/SITL.cpp`, `libraries/SITL/SIM_GPS.cpp`. У MAVProxy повний список своєї збірки — `param show SIM_*`.

| Ключ / параметр | Типово | Що робить | Як використовувати |
|---|---|---|---|
| `--model` (бінарник), `-f` (sim_vehicle) | — | модель рами: `+`, `X`, `hexa`, `octa-quad`, `quadplane`… | `-f` ще й підбирає файли `--defaults` |
| `--defaults a.parm,b.parm` | — | типові значення, правий файл перебиває лівий | свій `lab.parm` у кінці списку |
| `-w` / `--wipe` | вимк. | стерти `eeprom.bin` під час старту | зміна `.parm` не подіяла — запусти з `-w` |
| `--speedup N` (бінарник: `-s N`; sim_vehicle.py: `-S N`) | 1 | пише `SIM_SPEEDUP` | 10 для довгих місій; вимірюй реальне |
| `--home lat,lon,alt,hdg`, `-L ім'я` | CMAC | точка старту | свій майданчик для місій |
| `-I N` / `--instance` | 0 | базовий порт + 10·N | кілька апаратів |
| `SIM_WIND_SPD`, м/с | 0 | швидкість вітру | 5–10 м/с для перевірки утримання |
| `SIM_WIND_DIR`, ° | 180 | звідки дме вітер | 0 — з півночі |
| `SIM_WIND_TURB`, м/с | 0 | турбулентність | 2–3 м/с поверх вітру |
| `SIM_ENGINE_FAIL` | 0 | бітова маска моторів: біт 0 — мотор 1 | 1 → мотор 1, 4 → мотор 3 |
| `SIM_ENGINE_MUL` | 0 | множник тяги моторів із маски, 0…1 | 0 — повна відмова, 0.5 — половина тяги |
| `SIM_RC_FAIL` | 0 | 0 — норма, 1 — немає імпульсів RC, 2 — усі канали в нейтралі, газ 950 мкс | перевірка `FS_THR_ENABLE` |
| `SIM_GPS1_ENABLE` | 1 (див. нижче) | 0 — GPS1 зникає | втрата GPS у польоті |
| `SIM_GPS1_NUMSATS` | 10 | кількість супутників | 5 — нижче порога арму |
| `SIM_GPS1_GLTCH_X/Y/Z` | 0 | стрибок позиції GPS | перевірка реакції EKF на глітч |
| `SIM_GPS1_LAG_MS`, мс | 100 | затримка GPS | |
| `SIM_BATT_VOLTAGE`, В | 12.6 | напруга моделі АКБ | перевірка `BATT_FS_*` |
| `SIM_VIB_FREQ_X/Y/Z`, Гц | 0 | синусоїдальна вібрація IMU | перевірка фільтрів на формі, не на числах |
| `SIM_ESC_TELEM` | 1 | телеметрія ESC у моделі | для Lua `esc_telem:*` |
| `SIM_RATE_HZ`, Гц | 1200 | частота кроку фізики | не чіпати без причини |

Примітка: у таблиці параметрів `SIM_GPS1_ENABLE` типово 0, але симулятор GPS сам ставить 1 для першого приймача, якщо параметр не задано явно (`libraries/SITL/SIM_GPS.cpp:177`); у виводі кроку 5 він читається як 1.

### Пастка, яку показує SITL: конус RTL
Copter не завжди набирає `RTL_ALT_M` перед поверненням. Код `ArduCopter/mode_rtl.cpp:546–555` рахує висоту повернення так (`RTL_CLIMB_MIN_M = 0`, типово):

h_ret = min( max(`RTL_ALT_M`, h), max(d · `RTL_CONE_SLOPE`, h) ),

де h — поточна висота, d — горизонтальна відстань до дому, `RTL_CONE_SLOPE` = 3 типово (менше 0.5 — конус вимкнено). Прямо над домом d = 0, і h_ret = h: апарат на 10 м не підніметься до 20 м — повисить над домом `RTL_LOIT_TIME` (5000 мс типово) і сяде з поточної висоти. За 40.7 м від дому конус дає 122 м, обмежує `RTL_ALT_M` = 20 — і апарат набирає 20 м. Обидва випадки прогнано в кроці 5. До Copter 4.7 параметр називався `RTL_ALT` і задавався в сантиметрах.

### Логи SITL та їх читання
Логи пишуться в `logs/` робочої теки (`.BIN`), читаються тими самими інструментами, що й реальні (`mavexplorer.py`, Mission Planner, `pymavlink` — модуль «Python для даних»). Це і є сенс SITL: відпрацьовувати **метод** аналізу до реальних польотів.

### Розібраний приклад: перевірка місії з відмовою
`sim_vehicle.py -v ArduCopter -f hexa --console --map --speedup 5`; завантажити місію (`wp load mission.txt`), `mode auto`, `arm throttle`; на третій точці `param set SIM_ENGINE_FAIL 4` (мотор 3, бітова маска), спостерігати `RCOU`, висоту, рискання; повернути `0`; далі `param set SIM_RC_FAIL 1` у Loiter — перевірити `FS_THR_ENABLE`. Результат — у журнал тестів (модуль «Відмовостійкість»): сценарій, очікування, факт, лог. Сценарій можна записати як скрипт pymavlink — заготовка в `examples/sitl-pymavlink` репозиторію курсу.

### Де SITL бреше
Немає вібрацій і шуму моторів, поки їх не ввімкнути через `SIM_VIB_*` — і навіть тоді це синусоїда заданої частоти, а не спектр твоєї рами (фільтри за SITL не налаштувати), ідеальна механіка, ESC без затримок, GPS із заданим шумом, немає завад на компас, крім змодельованих. Параметри тюнінгу PID із SITL **не переносяться** на реальний апарат; переносяться логіка, місії, скрипти, failsafe і навички аналізу.

### Що доводить SITL, а що потребує стенда, справжніх датчиків або польоту
Прогін у SITL доводить, що прошивка ухвалює правильні рішення на тих входах, які їй дали: той самий код, що на польотному контролері, отримує дані від моделі фізики і від того, що задано в параметрах `SIM_*`. Усе, що залежить від справжнього заліза, справжнього повітря або справжнього середовища, доводиться підтверджувати заново, крок за кроком. Схожі обмеження у SITL PX4, INAV і Betaflight (часто жорсткіші: менше способів внести відмову) і в SITL із Gazebo: краща модель фізики зсуває частину рядків уліво, але ніколи до кінця. На цю таблицю посилається кожна лабораторна курсу, яка йде в SITL.

| Що перевіряєш | SITL доводить | Чого SITL показати не може | Де це підтверджується |
|---|---|---|---|
| Місії, режими, логіка failsafe, Lua-скрипти, MAVLink-клієнти | ланцюжок рішень і його таймінг за годинником прошивки: який режим, після якого тригера, через скільки | чи доходить справжній тригер до польотного контролера (налаштування failsafe приймача, калібрування монітора батареї, втрата зв'язку так, як про неї насправді повідомляє радіо) | стенд без гвинтів: вимкнути передавач, знизити напругу батареї, дивитися зміну режиму; потім поетапна льотна перевірка (`f-safety`) |
| Виходи і проводка | функції виходів (`SERVOn_FUNCTION`, мікшер) так, як їх налаштовано | порядок і напрямок моторів, протокол і діапазон ESC, переплутаний сигнальний провід, хід і напрямок сервоприводів | стенд без гвинтів: тест моторів, тест сервоприводів, звірка зі схемою рами |
| Датчики (компас, GPS, баро, далекомір, оптичний потік) | поведінку при шумі, збоях і відмовах, які ти вніс сам (шум, збої і глушіння GPS, відмова датчика, наведення від струму моторів на компас із заданим тобою коефіцієнтом, `SIM_MAG_MOT`) | справжню величину наведення від струму моторів на твій компас, справжні перевідбиття і глушіння, обдув баро гвинтами, справжню текстуру поверхні для потоку | справжні датчики на апараті: калібрування компаса за струмом моторів, логи з моторами, що працюють, зависання із записом |
| Вібрації і фільтри | синусоїда (`SIM_VIB_FREQ_*`), шум за обертами моторів із гармоніками (`SIM_VIB_MOT_*`) і шум гіроскопа та акселерометра (`SIM_GYR*_RND`, `SIM_ACC*_RND`): вистачає, щоб перевірити, що гармонічний notch іде за обертами, але не щоб його налаштувати | спектр вібрацій рами, шум моторів, резонанси; фільтри в SITL не налаштувати | льотні логи (FFT гіроскопа, `VIBE`), `bf-filters`, `ap-tuning` |
| Налаштування контурів (PID, rates) | що структура контурів і параметри завантажуються і працюють | інерцію, відгук моторів і ESC, ККД гвинтів, аеродинаміку; PID із SITL не переносяться | контрольований політ із записом логів, налаштування за справжніми логами |
| Затримки (зв'язок, відео, компаньйон-комп'ютер, ланцюжок керування) | таймінг на комп'ютері симуляції, маршрутизацію MAVLink | затримку і втрати радіоканалу, навантаження процесора компаньйона, буферизацію послідовного порту, затримку відео | стенд зі справжнім радіо і залізом компаньйона, потім льотні логи |
| ЕМС (відеопередавач, шум ESC, силова проводка) | лише задане тобою наведення від струму моторів на компас (`SIM_MAG_MOT`) | VTX поруч із GPS, комутаційний шум ESC на компасі та приймачі, земляні петлі | стенд, де все заживлено і мотори крутяться, потім політ із перевіркою логів |
| Живлення (просідання, brownout, запас BEC, час польоту) | реакцію failsafe на напругу, яку ти подав, або на просту модель кривої розряду і просідання I·R (`SIM_BATT_CAP_AH`) | справжнє просідання під навантаженням, вимкнення BEC, нагрів роз'ємів, ємність, яку ти реально отримуєш | тяговий стенд або стенд під навантаженням, потім льотні логи (`BAT`, `POWR`) |
| Температура (дрейф IMU, холодна батарея, нагрів ESC) | дрейф IMU і баро з температурою, який ти задав (`SIM_IMUT*`, `SIM_TEMP_*`), — вистачає, щоб перевірити температурне калібрування | справжній дрейф твоїх датчиків із температурою, знижену напругу холодної збірки, нагрів ESC і моторів | прогрів на землі із записом логів, польоти у справжніх умовах |

Звідси правило: SITL відповідає на питання «чи робить логіка те, що я задумав?»; стенд — «чи робить залізо те, що командує логіка?»; і лише контрольований політ — «чи поводиться апарат як задумано у справжньому повітрі?». Failsafe, який спрацював у SITL, вважається перевіреним лише після стенда і поетапної льотної перевірки.

{{diagram:sitl-arch|SITL: той самий код ArduCopter отримує сенсори від моделі фізики; MAVProxy роздає MAVLink на GCS і скрипти, логи пишуться як у польоті.}}

### Місце в системі

- **Отримує:** ту саму прошивку, параметри і файл місії (`ap-missions`); Lua-скрипти (`ap-lua`) і MAVLink-клієнти companion (`ap-companion`); за потреби — зовнішню фізику і камери (`tools-gazebo`).
- **Віддає:** перевірену логіку failsafe і журнал тестів (`ap-safety-fs`); логи `.BIN` для відпрацювання методу аналізу (`ap-logs`, `data-python`); автотест для CI (`eng-ci-configs`).
- **Якщо помилитися тут:** переніс PID і фільтри з SITL на реальний апарат → у симуляції немає вібрацій і шуму моторів, значення не підходять; тюнінг роблять за реальними логами (`ap-tuning`). Не зіпсував GPS і зв'язок сам → failsafe «пройшов» на ідеальних датчиках, а в полі деградація виглядає інакше (`nav-resilience`).

## practice
> **Паспорт лабораторної**
> - **Мета:** встановити SITL, виконати зліт і RTL з консолі та скриптом pymavlink, перевірити шари параметрів, прискорення, вітер і втрату пульта та написати сценарій, що читає маршрут із файла
> - **Обладнання та ПЗ:** Ubuntu, вихідний код ArduPilot на тезі `Copter-4.7.2` (або `git checkout Copter-4.7.3`), MAVProxy, Python із pymavlink; лише SITL
> - **Вихідні дані:** шар `lab.parm` поверх `copter.parm` (`RTL_ALT_M` = 20); маршрути в `routes/` у форматі `north_m,east_m,alt_m`, приклад `routes/square_20m.csv`
> - **Кроки:** 1–5 — SITL (встановлення, перший запуск, скрипт pymavlink, структура проєкту, шари параметрів, прискорення, вітер і `SIM_RC_FAIL = 1`); лабораторна — сценарій «зліт → коло → посадка» на двох маршрутах у SITL
> - **Очікуваний результат:** висоти і час набору 10 м для RTL над домом і за 40 м від нього; час набору за годинником прошивки; вивід кроку 5; час проходження двох маршрутів
> - **Критерії зарахування:** прискорення 10× ± 1; нахил у вітер 8 м/с — 5–8°; випадок A ≤ 10.5 м, B — 20 ± 0.5 м, RTL через 1–1.5 с; скрипт — 9.5 м за 5–9 с; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** скрипт висить на `recv_match` — викинуто запит `MAV_CMD_SET_MESSAGE_INTERVAL`; `PreArm` — EKF ще не використовує GPS, чекати 10–20 с; випадок B набрав 15 м — старий `eeprom.bin` без `-w` або `lab.parm` не останній у `--defaults`
> - **Безпека:** робота без заліза (SITL) — ризиків немає

### Крок 1. Встановлення (Ubuntu)
```
git clone --recurse-submodules https://github.com/ArduPilot/ardupilot.git
cd ardupilot
Tools/environment_install/install-prereqs-ubuntu.sh -y
. ~/.profile
```

Клон типово стоїть на гілці `master` — це розробка наступного випуску, імена параметрів у ній можуть уже відрізнятися від курсу. Щоб симулятор збігався з модулями, перемкнися на стабільний тег: `git checkout Copter-4.7.3`, потім `git submodule update --init --recursive`. Виводи нижче знято на `Copter-4.7.2`; у 4.7.3 для цих кроків нічого не змінюється (відмінності випусків — в `ap-intro`).

### Крок 2. Перший запуск
```
sim_vehicle.py -v ArduCopter -f octa-quad --console --map -w
```

У консолі MAVProxy:

```
mode guided
arm throttle
takeoff 10
```

Дрон злетить на 10 м. `mode rtl` поверне його додому.

### Крок 3. Керування скриптом (pymavlink)
SITL відкриває додаткові TCP-порти для зовнішніх клієнтів. Приклад зльоту скриптом:

```python
from pymavlink import mavutil

master = mavutil.mavlink_connection("tcp:127.0.0.1:5762")
master.wait_heartbeat()
print("connected to system", master.target_system)

# Copter streams on SERIAL1 are off by default (MAV2_* = 0): ask for GLOBAL_POSITION_INT at 5 Hz
master.mav.command_long_send(
    master.target_system, master.target_component,
    mavutil.mavlink.MAV_CMD_SET_MESSAGE_INTERVAL, 0,
    mavutil.mavlink.MAVLINK_MSG_ID_GLOBAL_POSITION_INT, 200000, 0, 0, 0, 0, 0)

master.set_mode(master.mode_mapping()["GUIDED"])
while not master.motors_armed():      # PreArm refuses until the EKF uses GPS: retry
    master.arducopter_arm()
    master.recv_match(type="HEARTBEAT", blocking=True)
    master.recv_match(type="HEARTBEAT", blocking=True)

master.mav.command_long_send(
    master.target_system, master.target_component,
    mavutil.mavlink.MAV_CMD_NAV_TAKEOFF,
    0, 0, 0, 0, 0, 0, 0, 10,  # param7 = altitude, m
)

t0 = None
while True:
    msg = master.recv_match(type="GLOBAL_POSITION_INT", blocking=True)
    t0 = t0 or msg.time_boot_ms
    alt = msg.relative_alt / 1000
    if alt > 9.5:
        print(f"alt {alt:.1f} m after {(msg.time_boot_ms - t0) / 1000:.1f} s (sim time)")
        break
```

Вивід при запуску поруч із MAVProxy на 5760 (SITL 4.7.2, `--speedup 10`):

```text
connected to system 1
alt 9.5 m after 6.6 s (sim time)
```

### Крок 4. Структура проєкту
```
ardupilot-lab/
  sitl/
    lib/          # shared code: connection, waiting for modes, helpers
    routes/       # data only: lists of waypoints, one format everywhere
    scenarios/    # commands only: takeoff, fly route X, inject failure, land
    run_sitl.sh   # start SITL + GCS with the right frame
```

### Крок 5. Шари параметрів, прискорення, вітер і втрата RC — одним скриптом
Цей крок прогнано на ArduCopter 4.7.2 (бінарник зібрано з тега `Copter-4.7.2`, pymavlink 2.4.50) без MAVProxy: скрипт сам запускає SITL, підключається до SERIAL0 (5760) і робить п'ять перевірок. Шар `lab.parm` ставить `RTL_ALT_M 20` поверх `copter.parm`; прискорення вимірюється за `time_boot_ms`; вітер 8 м/с з півночі вмикається на льоту; RTL перевіряється двічі — прямо над домом і за 40 м від нього, другий раз через імітацію втрати пульта `SIM_RC_FAIL = 1`. Запуск: `mkdir run && cd run && python3 ../sitl_lab.py ~/ardupilot`, прогін триває близько 1.5 хв реального часу.

```python
"""SITL lab: layered defaults, speedup, wind and RC-loss injection (ArduCopter 4.7.2, no MAVProxy).
Usage: python3 sitl_lab.py ~/ardupilot   (run from an empty folder; logs/ and eeprom.bin appear here)"""
import math, subprocess, sys, time
from pymavlink import mavutil

AP = sys.argv[1]
open("lab.parm", "w").write("RTL_ALT_M 20\n")          # applied after copter.parm, so it wins
sitl = subprocess.Popen([AP + "/build/sitl/bin/arducopter", "--model", "+", "--speedup", "10", "-w",
                         "--defaults", AP + "/Tools/autotest/default_params/copter.parm,lab.parm",
                         "--home", "-35.363261,149.165230,584,353"], stdout=open("sitl.out", "w"), stderr=subprocess.STDOUT)
time.sleep(1)
m = mavutil.mavlink_connection("tcp:127.0.0.1:5760")   # SERIAL0 waits for this client
m.wait_heartbeat()
for name in ("GLOBAL_POSITION_INT", "ATTITUDE", "LOCAL_POSITION_NED"):   # 10 Hz each
    m.mav.command_long_send(1, 1, mavutil.mavlink.MAV_CMD_SET_MESSAGE_INTERVAL, 0,
                            getattr(mavutil.mavlink, "MAVLINK_MSG_ID_" + name), 100000, 0, 0, 0, 0, 0)


def param(name, value=None):
    if value is None:
        m.mav.param_request_read_send(1, 1, name.encode(), -1)
    else:
        m.param_set_send(name, value)
    while (r := m.recv_match(type="PARAM_VALUE", blocking=True)).param_id != name:
        pass
    return r.param_value


def sim_t():  # simulated seconds since boot, from a fresh message
    while m.recv_match(blocking=False):
        pass
    return m.recv_match(type="GLOBAL_POSITION_INT", blocking=True).time_boot_ms / 1000


def fly_until(test):  # read messages until test(msg) is true, return that message
    while not test(r := m.recv_match(blocking=True)):
        pass
    return r


def takeoff(alt):
    m.set_mode("GUIDED")
    while not m.motors_armed():      # PreArm refuses until the EKF uses GPS
        m.arducopter_arm()
        m.recv_match(type="HEARTBEAT", blocking=True); m.recv_match(type="HEARTBEAT", blocking=True)
    m.mav.command_long_send(1, 1, mavutil.mavlink.MAV_CMD_NAV_TAKEOFF, 0, 0, 0, 0, 0, 0, 0, alt)
    fly_until(lambda r: r.get_type() == "GLOBAL_POSITION_INT" and r.relative_alt > (alt - 0.5) * 1000)


def mean_tilt(sec):
    t_end, tilt = sim_t() + sec, []
    while (r := m.recv_match(type=["ATTITUDE", "GLOBAL_POSITION_INT"], blocking=True)).time_boot_ms / 1000 < t_end:
        if r.get_type() == "ATTITUDE":
            tilt.append(math.degrees(math.hypot(r.roll, r.pitch)))
    return sum(tilt) / len(tilt)


def rtl_max_alt():  # watch RTL until disarm, return the highest altitude
    top = 0
    while (r := m.recv_match(type=["GLOBAL_POSITION_INT", "HEARTBEAT"], blocking=True)):
        if r.get_type() == "GLOBAL_POSITION_INT":
            top = max(top, r.relative_alt / 1000)
        elif r.get_srcSystem() == 1 and not r.base_mode & 128 and top > 1:
            return top


for n in ("FS_THR_ENABLE", "RC_FS_TIMEOUT", "RTL_ALT_M", "RTL_CONE_SLOPE", "SIM_WIND_DIR", "SIM_GPS1_ENABLE"):
    print(f"{n} = {param(n):g}")
t0, w0 = sim_t(), time.time(); time.sleep(10)
print(f"speedup: {(sim_t() - t0) / (time.time() - w0):.1f}x")
takeoff(10)
print(f"airborne at sim t = {sim_t():.0f} s; calm: mean tilt {mean_tilt(10):.1f} deg")
param("SIM_WIND_DIR", 0); param("SIM_WIND_SPD", 8)                  # 8 m/s FROM the north
mean_tilt(5)                                                         # let the controller settle
print(f"wind 8 m/s: mean tilt {mean_tilt(15):.1f} deg")
param("SIM_WIND_SPD", 0)
m.set_mode("RTL")
print(f"A: RTL straight above home -> max alt {rtl_max_alt():.1f} m")
takeoff(10)
m.mav.set_position_target_local_ned_send(0, 1, 1, mavutil.mavlink.MAV_FRAME_LOCAL_NED, 0b110111111000,
                                         40, 0, -10, 0, 0, 0, 0, 0, 0, 0, 0)
pos = fly_until(lambda r: r.get_type() == "LOCAL_POSITION_NED" and abs(r.x - 40) < 1 and abs(r.vx) < 0.3)
t_fail = sim_t(); param("SIM_RC_FAIL", 1)
fly_until(lambda r: r.get_type() == "HEARTBEAT" and r.get_srcSystem() == 1 and r.custom_mode == 6)
print(f"B: {pos.x:.1f} m north, SIM_RC_FAIL=1 -> RTL after {sim_t() - t_fail:.1f} s, max alt {rtl_max_alt():.1f} m")
sitl.terminate()
```

Вивід прогону (2026-11-26):

```text
FS_THR_ENABLE = 1
RC_FS_TIMEOUT = 1
RTL_ALT_M = 20
RTL_CONE_SLOPE = 3
SIM_WIND_DIR = 180
SIM_GPS1_ENABLE = 1
speedup: 10.0x
airborne at sim t = 112 s; calm: mean tilt 0.3 deg
wind 8 m/s: mean tilt 6.5 deg
A: RTL straight above home -> max alt 10.0 m
B: 40.7 m north, SIM_RC_FAIL=1 -> RTL after 1.1 s, max alt 20.0 m
```

Що читати у виводі. `RTL_ALT_M = 20` — шар `lab.parm` перебив типове значення 15 м; `FS_THR_ENABLE = 1` і `RC_FS_TIMEOUT = 1` прийшли з коду і `copter.parm`. Прискорення 10.0× збіглося із заданим — машина встигає. Вітер 8 м/с нахилив апарат у середньому на 6.5° проти 0.3° у штиль: так виглядає утримання позиції проти вітру. Випадок A: RTL прямо над домом піднявся не вище 10.0 м — це конус, а не помилка. Випадок B: через 1.1 с після зникнення RC (таймаут `RC_FS_TIMEOUT` = 1 с) увімкнувся RTL, і апарат піднявся до 20.0 м перед поверненням.

### Що має вийти і що записати
- **Крок 1.** Встановлення триває 10–30 хвилин. Після нього в новому терміналі має знаходитися команда `sim_vehicle.py`. Якщо її немає, отже, не перечитано `~/.profile`.
- **Крок 2.** Перша збірка триває кілька хвилин, наступні запуски — секунди. У консолі видно, як GPS отримує фіксацію і EKF починає використовувати GPS, після цього арм проходить. Арм раніше цього моменту відхиляється повідомленням `PreArm`, і це нормально. `takeoff 10` піднімає апарат на 10 м. Після `mode rtl` прямо над точкою зльоту він **не** набирає `RTL_ALT_M` (до Copter 4.7 — `RTL_ALT`, см; типово 15 м), а сідає з 10 м: конус RTL при d = 0 залишає поточну висоту (див. теорію). Щоб побачити набір висоти, спочатку відлети метрів на 40 (у GUIDED — «Fly To Here» у GCS або командою `SET_POSITION_TARGET_LOCAL_NED`, як у кроці 5), потім `mode rtl` — апарат підніметься до 15 м і лише потім полетить додому. Запиши час набору 10 м і висоту в обох випадках: так перевіряється, що параметри працюють так, як ти їх розумієш.
- **Крок 3.** Порти SITL: 5760 — SERIAL0, його займає MAVProxy; 5762 і 5763 — SERIAL1 і SERIAL2 для своїх клієнтів. Скрипт виходить на 9.5 м і друкує час підйому за годинником прошивки (у прогоні — 6.6 с) — перша метрика сценарію. У Copter потоки на SERIAL1 типово вимкнено (`MAV2_POSITION = 0`; до 4.7 — `SR1_POSITION`), тому скрипт спочатку запитує `GLOBAL_POSITION_INT` через `MAV_CMD_SET_MESSAGE_INTERVAL` — без цього `recv_match` чекає вічно. Арм повторюється в циклі: поки EKF не використовує GPS, PreArm відхиляє його, а `motors_armed_wait()` без повтору зависла б назавжди.
- **Крок 4.** Маршрут — дані, сценарій — код. Приклад маршруту `routes/square_20m.csv`, рядки `north_m,east_m,alt_m` відносно точки зльоту:

```text
20,0,10
20,20,10
0,20,10
0,0,10
```

Сценарій читає файл, перетворює зміщення на цілі GUIDED і чекає приходу в радіус 1 м. Другий маршрут — той самий формат з іншими числами.

### Лабораторна
Напиши сценарій «зліт → коло → посадка» так, щоб координати лежали в `routes/`, а сценарій просто посилався на маршрут. Прожени його на двох різних маршрутах без зміни коду сценарію.

Самоперевірка: лабораторну виконано, коли `run_sitl.sh` піднімає SITL із потрібною рамою і наземка підключається без ручних команд, у кроці 2 `takeoff 10` дав 10 м, `mode rtl` над домом посадив апарат із 10 м без набору, а за 40 м від дому — після набору до `RTL_ALT_M` (15 м типово), час і висоти записано, крок 5 у тебе друкує прискорення 10× ± 1 (якщо менше — машина не встигає, це не помилка скрипта), середній нахил при вітрі 8 м/с у межах 5–8° проти менше 1° у штиль, випадок A — не вище 10.5 м, випадок B — 20 ± 0.5 м і RTL через 1–1.5 с після `SIM_RC_FAIL = 1`, скрипт кроку 3 сам виходить на 9.5 м і друкує час підйому 5–9 с за годинником прошивки (у прогоні 6.6 с), маршрути лежать у `routes/` у форматі `north_m,east_m,alt_m`, а сценарій «зліт → коло → посадка» пройшов два різні маршрути без жодної зміни коду сценарію, приходячи до кожної точки в радіус 1 м, — час проходження кожного записано.

**Еталон для самоперевірки.** Правильний результат: щоб змінити маршрут, змінюється лише ім'я файла з `routes/`. Типові неправильні: (1) скрипт кроку 3 мовчить і висить на `recv_match` — з коду випав запит `MAV_CMD_SET_MESSAGE_INTERVAL`, а в Copter потік `GLOBAL_POSITION_INT` на SERIAL1 типово вимкнено; (2) арм відхилено повідомленням `PreArm` — EKF ще не почав використовувати GPS, почекай 10–20 с після запуску; (3) для другого маршруту довелося правити сценарій — координати залишилися в коді, а не в `routes/`. (4) У кроці 5 випадок B піднявся до 15 м, а не до 20 м — у робочій теці залишився старий `eeprom.bin` без `-w`, або `lab.parm` стоїть у `--defaults` не останнім. (5) Випадок A набрав 20 м — RTL увімкнено не над домом: спочатку дочекайся, поки апарат повернеться в точку зльоту.

## diagnostics
- **Симптом:** `sim_vehicle.py: command not found`
  - Можлива причина: не перечитано профіль після встановлення.
  - Що зробити: `. ~/.profile` або новий термінал.
- **Симптом:** скрипт висить на `wait_heartbeat`
  - Можлива причина: неправильна адреса або порт, SITL не запущено.
  - Що зробити: перевірити, що SITL працює, і номер порту.
- **Симптом:** `arm throttle` відмовляє з `PreArm`
  - Можлива причина: EKF ще не зійшовся після старту.
  - Що зробити: почекати 10–20 с після запуску, читати повідомлення PreArm.
- **Симптом:** після експериментів дрон поводиться дивно
  - Можлива причина: залишилися змінені параметри.
  - Що зробити: перезапуск із `-w` для скидання.
- **Симптом:** sim_vehicle.py не стартує / помилки «waf configure»
  - Можлива причина: не встановлено залежності.
  - Що зробити: `Tools/environment_install/install-prereqs-ubuntu.sh -y`, перелогінитися, `git submodule update --init --recursive`.
- **Симптом:** змінив значення в `.parm`, а в SITL залишилося старе
  - Можлива причина: в `eeprom.bin` робочої теки збережено попереднє значення — воно перебиває `--defaults`.
  - Що зробити: запуск із `-w` або видалити `eeprom.bin`; перевірити, що свій файл стоїть останнім у `--defaults`.
- **Симптом:** бінарник `arducopter` запущено, але нічого не відбувається, лог порожній
  - Можлива причина: SERIAL0 відкрито як `tcp:0:wait` — прошивка чекає клієнта на 5760.
  - Що зробити: підключити MAVProxy або свій скрипт до `tcp:127.0.0.1:5760`.
- **Симптом:** сценарій із `--speedup 10` «чекає» в 10 разів довше, ніж треба, або таймаути спрацьовують раніше
  - Можлива причина: інтервали рахуються за годинником комп'ютера, а не за `time_boot_ms`.
  - Що зробити: усі очікування — за часом прошивки, як `sim_t()` у кроці 5; реальне прискорення вимірювати.
- **Симптом:** RTL не набирає `RTL_ALT_M`, апарат сідає з поточної висоти
  - Можлива причина: апарат поруч із домом, конус `RTL_CONE_SLOPE` = 3 обмежив висоту до d · 3.
  - Що зробити: це штатно; для тесту набору відлети далі `RTL_ALT_M` / 3 або постав `RTL_CONE_SLOPE = 0`.
- **Симптом:** GCS не підключається до SITL
  - Можлива причина: порти зайняті, MAVProxy не прокидає.
  - Що зробити: `--out=udp:127.0.0.1:14550` явно, перевірити `ss -lunp`.

## references
- Setting up SITL on Linux — ArduPilot Dev | https://ardupilot.org/dev/docs/setting-up-sitl-on-linux.html | primary | A
- Setting Up SITL — ArduPilot Dev | https://ardupilot.org/dev/docs/SITL-setup-landingpage.html | primary | A
- pymavlink — source code (GitHub) | https://github.com/ArduPilot/pymavlink | primary | A
- SITL command line options — SITL_cmdline.cpp, Copter-4.7.2 | https://raw.githubusercontent.com/ArduPilot/ardupilot/Copter-4.7.2/libraries/AP_HAL_SITL/SITL_cmdline.cpp | primary | A
- SIM_* parameters — libraries/SITL/SITL.cpp, Copter-4.7.2 | https://raw.githubusercontent.com/ArduPilot/ardupilot/Copter-4.7.2/libraries/SITL/SITL.cpp | primary | A
- sim_vehicle.py, Copter-4.7.2 | https://raw.githubusercontent.com/ArduPilot/ardupilot/Copter-4.7.2/Tools/autotest/sim_vehicle.py | primary | A
- RTL return altitude — mode_rtl.cpp, Copter-4.7.2 | https://raw.githubusercontent.com/ArduPilot/ardupilot/Copter-4.7.2/ArduCopter/mode_rtl.cpp | primary | A

## checklist
- SITL запускається, GCS підключено
- Зліт і RTL виконано з консолі MAVProxy
- Скрипт на pymavlink піднімає дрон
- Маршрути і сценарії рознесено по різних теках
- Знаю, як скинути параметри SITL і який шар перебиває який
- Очікування у скриптах рахую за часом прошивки, прискорення вимірюю

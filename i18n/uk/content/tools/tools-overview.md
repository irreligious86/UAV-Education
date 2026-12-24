---
id: tools-overview
title: "Інструменти: Configurator, GCS, git"
level: L1
readingTime: 40 хв
firmware: Betaflight 2025.12 · INAV 9.1 · ArduPilot 4.7 (звірено з 4.7.3; лабораторну знято на SITL 4.7.2) · PX4 1.18
status: published
added: 2026-11-07
tags:
  - інструменти
  - git
  - GCS
related:
  - f-safety
  - bf-cli-automation
next:
  - bf-intro
source: i18n/en/content/tools/tools-overview.md
source_hash: 45f84a5f320c
---

## summary
Учора дрон літав, сьогодні ні, і ти не пам'ятаєш, що змінював. Щоб так не було, потрібні п'ять видів програм і одна звичка. Програми: конфігуратор під прошивку, наземна станція, аналізатор логів, термінал і система контролю версій. Звичка заощаджує найбільше нервів: конфіги й логи живуть у теках із датами і в git. Після уроку ти обереш інструмент під задачу, перевіриш, що його версія підходить до прошивки, і побачиш правку конфіга одним рядком `git diff`. У лабораторній ти пройдеш один цикл двічі: на симуляторі без дрона і на конфігу власного апарата.

## theory
### П'ять слів, без яких далі ніяк
Далі уроки кажуть «відкрий термінал», «постав через `pip`», «активуй venv», «закоміть» і не зупиняються на пояснення. Тут кожне з цих слів пояснено один раз, простою мовою.

**Термінал** — вікно, в якому комп'ютером керують текстом, а не мишею: ти друкуєш рядок, натискаєш Enter, і відповідь друкується нижче, теж текстом. Один такий рядок — **команда**: ім'я програми і те, що ти від неї хочеш. Це як замовлення біля стійки: кажеш, що потрібно, у встановленій формі й отримуєш результат. У курсі термінал — це Linux-термінал або WSL у Windows (що це, сказано в «Термінал і Python» нижче). Коли урок каже виконати щось «у терміналі», набирай це там, по одному рядку.

**Тека** (її ще називають папкою, каталогом або директорією) зберігає файли й інші теки, як шухляда, в якій лежать папери й менші коробки. **Шлях** — адреса файлу або теки: імена тек, які проходиш дорогою, через скісну риску. `~/lab-repo` читається так: тека lab-repo у твоїй домашній теці; тильда на початку шляху й означає домашню теку. Термінал завжди «стоїть» в якійсь одній теці, і команда працює з файлами цієї теки, якщо не дати їй шлях. `cd ~/ardupilot` переводить термінал в іншу теку.

**Python** — мова програмування і водночас програма, яка виконує написані цією мовою файли. Такий файл називають скриптом, його ім'я закінчується на .py, як у `tools_lab.py` з лабораторної цього уроку. Сам Python про дрони нічого не знає: читати лог або говорити з польотним контролером уміють бібліотеки (їх ще називають пакетами), готовий код, який написали інші люди. **pip** — програма, яка завантажує бібліотеку і встановлює її, як магазин застосунків у телефоні: `pip install` та ім'я бібліотеки.

**Віртуальне оточення** (коротко venv) — окрема тека, в якій лежать бібліотеки одного проєкту. Те, що ти ставиш усередині, не зачіпає ні решту комп'ютера, ні інші твої проєкти, тому два проєкти можуть тримати різні версії однієї бібліотеки. Це окрема скринька з інструментом під кожну роботу замість однієї спільної. Оточення створюють один раз, а потім активують у кожному новому вікні термінала перед роботою: відтоді `pip` і Python у цьому вікні працюють із цією текою. Самі команди — у «Порядку встановлення» нижче.

**git** — програма, яка зберігає історію теки. Ти кажеш їй «запам'ятай файли такими, як зараз», і вона зберігає знімок із твоїм підписом. Один такий знімок — **коміт**, а тека разом з історією — репозиторій. Це як сфотографувати стіл перед тим, як щось розбирати: хоч би що ти потім змінив, видно, як було. git уміє порядково порівняти два знімки (`git diff`) і повернути старий. У цьому курсі файли в такій теці — налаштування твого дрона.

Як отримати файли курсу. Готові програми лабораторних лежать у файлах курсу: це кнопка «Файли лаби» уроку або `git clone` курсу. Розпакуй архів у теку курсу: усередині лежить `examples/…`, тому команди уроку працюють як написано. Запускай їх із теки курсу, тієї, де лежить `examples/`. У цьому уроці таких файлів немає: скрипт лабораторної ти скопіюєш просто зі сторінки.

### Конфігуратори прошивок
- **Betaflight App** — налаштування Betaflight: порти, приймач, режими, PID, OSD, CLI, прошивка. З 2025.12 працює в браузері (Chrome, Edge, Opera) за адресою `https://app.betaflight.com`, і звідти ж ставиться як застосунок; для 4.5 є окрема програма під Windows/macOS/Linux — Configurator 10.10 (`bf-intro`).
- **INAV Configurator** — те саме для INAV, із планувальником місій.
- **Mission Planner** (Windows) і **QGroundControl** (кросплатформний) — наземні станції для ArduPilot і PX4: параметри, калібрування, місії, телеметрія, логи. Для ArduPilot на Linux зручний і консольний **MAVProxy**.

### Прошивка та ESC
- **Betaflight App → Firmware Flasher** з Cloud Build.
- **ESC Configurator** (веб) або **Bluejay/AM32 Configurator** для прошивання ESC через passthrough.
- **ExpressLRS Configurator** — прошивання приймачів і модулів ELRS.
- Іноді потрібен **Zadig** (Windows) для драйвера DFU під час прошивання.

### Логи
- **Blackbox Explorer** (Betaflight) і **PIDscope** (відкрите продовження PIDtoolbox на GNU Octave; сам PIDtoolbox з 2024 року платний) — логи Betaflight.
- **Mission Planner / MAVExplorer / UAV Log Viewer** — DataFlash ArduPilot.
- **Flight Review** (веб) і **PlotJuggler** — логи PX4 `.ulg`; PlotJuggler відкриває і `.ulg`, і CSV, і ROS 2 bag.
- **Python** з `orangebox` (Betaflight), `pymavlink.DFReader` (ArduPilot) і `pyulog` (PX4) — коли потрібні власні метрики.

### Термінал і Python
Тобі потрібен Linux-термінал. У Linux він уже є, у Windows його дає WSL (Windows Subsystem for Linux: Linux усередині Windows). У терміналі знадобляться:
- `picocom`/`minicom` для UART: програми-термінали для послідовного порту (це і є UART), яким комп'ютер говорить із польотним контролером; `picocom` ставиться в «Порядку встановлення» нижче
- `pyserial` для скриптів до CLI, командного рядка прошивки: бібліотека Python, з якою скрипт сам відкриває цей порт і набирає команди (`bf-cli-automation`)
- `pymavlink` для MAVLink: бібліотека Python для протоколу, яким ArduPilot і PX4 говорять із наземною станцією; на ній написано скрипт лабораторної цього уроку
- `scipy`/`matplotlib` для спектрів: бібліотеки Python для розрахунків і графіків за логами (`data-python`)
Заводь віртуальне оточення на кожен проєкт (`python -m venv`), щоб версії бібліотек не заважали одна одній. Навіщо це на практиці: `pymavlink`, `MAVProxy` і `mavsdk` виходять кілька разів на рік, а скрипт розбору логів, написаний під одну версію, за рік може впасти на іншій.

Тому поруч із кодом лежить `requirements.txt` з точними версіями: `pip freeze > requirements.txt` після того, як усе запрацювало, і `pip install -r requirements.txt` у новому venv на іншій машині. Той самий принцип, що й з конфігом дрона: зафіксований стан, до якого можна повернутися.

Системний Python Ubuntu 23.04 і новіших (тобто кожної LTS починаючи з 24.04) взагалі не дає ставити пакети через `pip` поза venv (помилка «externally-managed-environment», PEP 668) — це не поломка, а підказка створити оточення.

Порт і права. У Linux польотний контролер з'являється як `/dev/ttyACM0` (USB VCP) або `/dev/ttyUSB0` (через USB-UART), і доступ до нього має лише група `dialout`: без `usermod -aG dialout` і повторного входу конфігуратор і `picocom` отримують «Permission denied». У Windows порт — `COMn`, а для DFU-режиму потрібен драйвер WinUSB (Zadig) — без нього Betaflight App бачить плату в DFU, але прошити не може. Один порт — один власник: відкритий у `picocom` порт конфігуратор не відкриє, і навпаки; це найчастіша причина «конфігуратор не бачить плату» після драйвера й кабелю.

Як прочитати версії у себе. Прошивка Betaflight і INAV — команда `version` у CLI (перший рядок `diff all` теж містить версію й плату); ArduPilot — повідомлення під час підключення в GCS або параметр-мітка в лозі (`VER` у DataFlash); PX4 — `ver all` у консолі. Конфігуратор пише свою версію в заголовку вікна, Python-пакети — `pip list` або `importlib.metadata.version()` (так робить скрипт лабораторної). Ці чотири рядки (прошивка, конфігуратор або GCS, Python-стек, дата) — перше, що записують у журнал апарата перед зміною налаштувань.

### Git для конфігів
Конфігурація дрона — це код. `diff all` Betaflight і `.param` ArduPilot — текстові файли, їх можна зберігати в git, порівнювати й відкочувати. Структура:

```
drones/
  viking-a/
    configs/   2026-11-03_viking-a_F405_diff.txt
    logs/      2026-11-03_daylight_profiles/
    notes/     session_notes.md, SUMMARY_2026-11-03.md
  viking-b/
```

Ім'я файлу починається з дати `РРРР-ММ-ДД` — сортування за ім'ям дає хронологію. Перед будь-якою зміною — файл «до», після — файл «після», різницю видно в `git diff`.

{{diagram:config-change-flow|Правило «до/після»: файл до зміни, коміт, одна зміна — і git diff має показати рівно один рядок; зайві рядки розбирають до польоту.}}

### SITL
SITL (Software In The Loop) — справжня прошивка, запущена на комп'ютері замість польотного контролера, із симулятором фізики замість реального світу. Помилка там нічого не коштує: розбити можна хоч сотню апаратів. Свій SITL є в ArduPilot і в PX4 (у PX4 він працює із зовнішнім симулятором Gazebo Harmonic або з вбудованим SIH без графіки). Будь-який сценарій, скрипт і параметр спершу перевіряй на симуляторі.

### Робоче місце інженера: мінімальний набір
| Задача | Інструмент | Чому саме він |
|---|---|---|
| Налаштування Betaflight/INAV | Betaflight App (у браузері або встановлений із нього) / INAV Configurator (програма на комп'ютері) | повний доступ до CLI, прошивання, DFU |
| ArduPilot/PX4 | Mission Planner (Windows; найповніший для ArduPilot: Full Parameter List, MAVFtp, log review), QGroundControl (кросплатформний; для PX4 — основний) | параметри, калібрування, місії, логи |
| Консоль MAVLink | MAVProxy (`pip install MAVProxy`), `mavproxy.py --master=/dev/ttyACM0 --console --map` | скриптована GCS, `param`, `module load log` |
| Логи Betaflight | Blackbox Explorer, PIDscope (GNU Octave), `blackbox_decode` → CSV → Python | спектри, step response, власні метрики |
| Логи ArduPilot | Mission Planner Log Review, MAVExplorer (`mavexplorer.py log.bin`, графіки за виразами `ATT.Roll-ATT.DesRoll`), UAV Log Viewer (веб), `pymavlink` | швидкий огляд / власні метрики |
| ESC | ESC Configurator (веб, Chrome), Bluejay/AM32 configurator; passthrough через FC | прошивання й налаштування ESC |
| Радіо | ExpressLRS Configurator, EdgeTX Companion + Buddy | прошивання модулів, моделі пульта |
| Залізо | мультиметр, ватметр XT60, smoke stopper, програматор ST-Link (відновлення FC), логічний аналізатор 24 МГц, осцилограф (з часом) | модулі «Вимірювання» |
| Термінал | Linux / WSL2: `picocom -b 115200 /dev/ttyACM0`, `pyserial`, `venv` | скрипти до CLI, MAVLink |
| Симуляція | ArduPilot SITL (`sim_vehicle.py`), PX4 SITL (`make px4_sitl gz_x500`), Betaflight SITL (`make TARGET=SITL`) | будь-який сценарій — спершу тут |
| Версіонування | git + GitHub; `.gitattributes` з LFS для `.bin/.BFL` | конфіги й скрипти, модуль «CI» |

### Чому версія інструмента — не дрібниця
Інструмент і прошивка розмовляють за протоколом, і кожен протокол має свій спосіб ламатися за розбіжності версій. Знати механізм корисніше, ніж пам'ятати версії: він підказує, що перевірити першим.

- **MSP (Betaflight, INAV).** Конфігуратор запитує в польотного контролера версію API і вирішує, що вміє показати. У Betaflight App є нижня межа: прошивку, старішу за MSP API 1.44, він не налаштовує, а пропонує оновитися й пускає лише в CLI (висновок із коду `serial_backend.js` 2026.6.2). В INAV межа жорсткіша — вікно за мажорною версією прошивки: Configurator 9.1.1 працює з 9.x, а з 8.x або 10.x пише, що версія не підтримується, і відкриває лише CLI (`serial_backend.js`). Звідси правило: спершу оновити конфігуратор під прошивку, потім підключатися.
- **MAVLink (ArduPilot, PX4).** Протокол зворотно сумісний: GCS будь-якої версії бачить heartbeat і параметри. Ламаються не повідомлення, а імена параметрів. В ArduPilot 4.7 частину параметрів перейменовано з переходом на метри (`RTL_ALT` у сантиметрах став `RTL_ALT_M` у метрах; `ARMING_CHECK` — маску ввімкнених перевірок — замінено на `ARMING_SKIPCHK` — маску тих, що пропускаються: значення не переносять, а перераховують). Запис старого імені не дає помилки: прошивка просто не відповідає, і `.param`-файл зі старими іменами «завантажується» частково. Це видно в лабораторній: `RTL_ALT` — «немає відповіді», `RTL_ALT_M` — підтверджено.
- **Збирачі прошивки (ExpressLRS Configurator, Betaflight Cloud Build).** Інструмент збирає ту версію, яку ти обрав; розбіжність проявляється вже в роботі — приймач 3.x не зв'яжеться з передавачем 4.x (`link-elrs`).
- **Файли моделей пульта.** EdgeTX зберігає моделі в YAML; Companion має бути тієї самої версії, що й прошивка пульта, інакше модель, збережена новою версією, на старій читається не повністю (орієнтир курсу: тримати Companion і пульт на одній версії).

Практичне правило курсу: версії прошивки, конфігуратора й GCS записують у журнал апарата поруч із кожним `diff all` або `.param`, а порівнюють лише дифи однієї версії прошивки.

### Задача → інструмент
| Задача | Betaflight | INAV | ArduPilot | PX4 |
|---|---|---|---|---|
| Налаштувати з нуля | Betaflight App (`bf-setup-scratch`) | INAV Configurator (`inav-setup-scratch`) | Mission Planner або QGC (`ap-setup-scratch`) | QGroundControl (`px4-setup-scratch`) |
| Зберегти конфіг як текст | `diff all` у CLI (`bf-cli`) | `diff all` у CLI | `.param` з GCS або MAVProxy `param save` | `.params` з QGC, `param save` у консолі |
| Розібрати лог | Blackbox Explorer, PIDscope (`bf-blackbox`) | Blackbox Explorer (форк INAV) | Mission Planner, MAVExplorer, UAV Log Viewer, WebTools (`ap-logs`) | Flight Review, PlotJuggler |
| Власні метрики за логом | `orangebox` | `orangebox` | `pymavlink.DFReader` (`data-python`) | `pyulog` (`data-python`) |
| Симуляція | Betaflight SITL | INAV SITL | ArduPilot SITL (`ap-sitl`) | PX4 SITL + Gazebo (`tools-gazebo`) |
| Керувати з програми | MSP через `pyserial` (`bf-cli-automation`) | MSP | `pymavlink`, MAVSDK, MAVProxy | MAVSDK, uXRCE-DDS (ROS 2) |
| Прошити ESC | ESC Configurator, Bluejay/AM32 (`f-esc-firmware`) | те саме | те саме або DShot/BLHeli passthrough | те саме |

Як обирати, якщо інструментів кілька. Першим — той, що його веде проєкт прошивки (Betaflight App, INAV Configurator, QGC для PX4): він першим підтримує нові параметри. Mission Planner для ArduPilot повніший за QGC за екранами налаштування (Full Parameter List, MAVFtp, розбір логів), але лише під Windows; у Linux його функції закривають QGC плюс MAVProxy. Нові відкриті GCS для ArduPilot (наприклад, ArduDeck і ADOS Mission Control, які обговорюють на форумі ArduPilot discuss.ardupilot.org) на листопад 2026 ще розвиваються, тому налаштування курсу на них не будуємо. Betaflight App і ESC Configurator працюють у браузері на основі Chromium, прошивання теж; якщо у Windows браузер не бачить плату в DFU, постав драйвер WinUSB через Zadig (див. вище про порт і права).

{{diagram:tools-firmware-tree|Спершу прошивка, потім інструмент: у кожної прошивки свій конфігуратор і свій формат логів, а збіг версій конфігуратора й прошивки перевіряють до підключення.}}

{{lesson:ap-sitl|SITL ArduPilot з нуля: запуск, MAVProxy, підставлення відмов — середовище для будь-якої перевірки до апарата.}}

{{lesson:data-python|Розбір логів DataFlash і ULog у Python: метрики, спектри й перехідні процеси власними скриптами.}}

### Порядок встановлення (Linux / WSL2)
Ці п'ять рядків набирай у терміналі Linux або WSL2, по одному, згори донизу. Що робить кожен рядок, за номерами:
1. Ставить системні програми: git, модуль Python для віртуальних оточень, `picocom` та інструменти для збирання програм із вихідного коду. Слово sudo на початку означає «з правами адміністратора»: термінал запитає твій пароль.
2. Створює віртуальне оточення в теці uav усередині домашньої теки й одразу активує його. Знак && між командами означає: наступну виконати, лише якщо попередня пройшла без помилки. У кожному новому вікні термінала активуй оточення знову другою половиною цього рядка.
3. Через `pip` завантажує бібліотеки Python і ставить їх у це оточення: для MAVLink, для таблиць і розрахунків, для графіків і для послідовного порту.
4. Додає тебе до групи `dialout`, яка має доступ до порту польотного контролера (див. «Порт і права» вище). Запрацює після виходу із системи й нового входу.
5. Три команди поспіль: завантажує вихідний код ArduPilot у теку ardupilot, переходить у неї і запускає скрипт самого ArduPilot, який ставить усе потрібне для його збирання і для симулятора (той самий крок розібрано в `ap-sitl`).

```bash
sudo apt install git python3-venv picocom build-essential
python3 -m venv ~/uav && . ~/uav/bin/activate
pip install pymavlink MAVProxy pandas numpy scipy matplotlib pyserial
sudo usermod -aG dialout $USER     # access to /dev/ttyACM*/ttyUSB*; re-login
git clone --depth 1 https://github.com/ArduPilot/ardupilot && cd ardupilot && Tools/environment_install/install-prereqs-ubuntu.sh -y
```
Справжня перевірка встановлення — крок 3 лабораторної: там скрипт друкує версії всього стека і проходить повний цикл на симуляторі.

{{lesson:ap-sitl|Перевірка нижче спирається на урок про SITL: що таке `sim_vehicle.py` і MAVProxy та які порти відкриває SITL, розібрано там.}}

Перевірка: за запущеного `sim_vehicle.py -v ArduCopter` другий `mavproxy.py --master=udp:127.0.0.1:14550` отримує його UDP-вихід (tcp:5760 SITL уже зайнятий MAVProxy, що його запустив sim_vehicle.py, і приймає одного клієнта; щоб підключитися до нього самому, запусти `sim_vehicle.py -v ArduCopter --no-mavproxy` і `--master=tcp:127.0.0.1:5760`).

У WSL2 USB-пристрої прокидаються через `usbipd` (Windows 11) — або використовуй Windows-застосунки для USB, а Linux — для скриптів і логів.

### Куди що логується (щоб потім знайти)
- Betaflight: flash на FC → вивантаження через конфігуратор (Blackbox tab) у `.BFL`
- ArduPilot: SD-картка `/APM/LOGS/*.BIN` або MAVFtp з Mission Planner
- телеметрійні логи GCS (`.tlog`) — окремо, містять усе, що йшло через MAVLink
- PX4: `.ulg` на SD, перегляд через Flight Review (веб) або `pyulog`
Іменування: `РРРР-ММ-ДД_апарат_мета.ext` у теці апарата.

{{diagram:toolbox-map|Мінімальний набір інструментів інженера за задачами.}}

### Версії на листопад 2026
Версії звірено за тегами релізів на GitHub 25–26 листопада 2026 року і за PyPI 25 листопада 2026 року (pyulog 1.4.0 від 26.11.2026 і MAVSDK-Python 4.3.0 від 27.11.2026 вийшли одразу після; у таблиці — версії на момент звірки). Курс спирається на прошивки ArduPilot 4.7.3 (Copter і Plane, тег від 14.11.2026; відмінності від 4.7.2 — в `ap-intro`), PX4 1.18.0 (тег від 23.11.2026; відмінності від 1.17.0 — в `px4-intro`), Betaflight 2025.12.5, INAV 9.1.0, ExpressLRS 4.1.0; уже вийшов новіший Betaflight 2026.6.2 (17.09.2026) — його відмінності в курсі розібрано лише там, де через них спотикаються (нотатки «у 2026.6 …» в `bf-intro`).

| Інструмент | Версія (дата тегу) | Для чого | Сумісність, що перевірено |
|---|---|---|---|
| Betaflight App (колишній Configurator) | 2026.6.2 (17.09.2026) | Betaflight: налаштування, CLI, прошивання, Blackbox | приймає прошивку з MSP API ≥ 1.44 (`API_VERSION_ACCEPTED` у `data_storage.js`); 4.5 віддає 1.46, 2025.12 — 1.47 (`msp_protocol.h`); зі старою прошивкою відкриває лише CLI |
| Blackbox Explorer | 2025.12.1 (14.02.2026) | логи Betaflight `.BFL` | читає логи 4.x і 2025.12 |
| INAV Configurator | 9.1.1 (12.07.2026) | INAV: налаштування, місії | приймає прошивку від 9.0.0 до < 10.0.0 (`data_storage.js`): мажорна версія має збігатися |
| Mission Planner | 1.3.83 (тег 10.09.2025; у master на 25.11.2026 та сама 1.3.83) | ArduPilot, Windows | оновлює описи параметрів із мережі; параметр зі старим ім'ям у 4.7 просто не знайде |
| QGroundControl | 5.1.5 (30.09.2026) | PX4 і ArduPilot, Windows/macOS/Linux/Android | основна GCS для PX4 |
| MAVProxy / pymavlink | 1.8.75 / 2.4.50 (PyPI, 24.09.2026) | консольна GCS, MAVLink з Python, MAVExplorer | `pip install` у venv |
| pyulog | 1.3.0 (PyPI, 20.10.2026) | логи PX4 з Python | — |
| MAVSDK-Python | 4.2.1 (PyPI, 17.11.2026) | керування апаратом з Python | розбір — `mav-sdk` |
| orangebox | 0.5.0 (PyPI, 16.05.2026) | логи Betaflight з Python | ставити окремою останньою командою: `pip install orangebox` друкує ERROR про точку входу `bb2csv` і виходить із кодом 1, бібліотека водночас ставиться і `from orangebox import Parser` працює; в одній команді з іншими пакетами ця помилка обриває встановлення решти (перевірено) |
| PlotJuggler | 4.2.0 (25.11.2026) | графіки `.ulg`, CSV, ROS 2 bag | — |
| ExpressLRS Configurator | 1.8.5 (14.11.2026) | збирання й прошивання ELRS | обидві сторони лінку — однієї мажорної версії ELRS (`link-elrs`) |
| EdgeTX / Companion | 2.12.5 (17.10.2026) | прошивка пульта, моделі | Companion тієї самої версії, що й пульт |
| ArduPilot SITL | Copter 4.7.3 (курс; лабораторну нижче знято на 4.7.2) | симуляція ArduPilot | `sim_vehicle.py` або бінарник `arducopter` |
| PX4 SITL | 1.18.0 (курс; збирання `px4_sitl_default` і запуск `sihsim_quadx` перевірено на v1.18.0), Gazebo Harmonic | симуляція PX4 | `Tools/setup/ubuntu.sh` ставить `gz-harmonic` на Ubuntu 22.04 і 24.04 |

Дати — це дати коміту під тегом; «стабільна» в кожного проєкту своя: Mission Planner оновлюється всередині 1.3.83, а в Betaflight App і Betaflight-прошивки номери версій збігаються з роком і місяцем випуску.

### Місце в системі

- **Отримує:** від апарата — конфіги (`diff all` з `bf-cli`, `.param`) і логи (`.BFL`, `.BIN`, `.ulg`); від задачі — що саме треба зробити: налаштувати, прошити, розібрати лог, змоделювати.
- **Віддає:** інструмент під задачу всім трекам: Python-стек — у `data-python`, симулятор — в `ap-sitl`, структуру тек і git для конфігів — в `eng-ci-configs`.
- **Якщо помилитися тут:** не зберіг файл «до» → після невдалої зміни немає з чим порівняти й нікуди відкотитися → причину шукають за деревом діагностики наосліп (`diag-troubleshooting`). Перевірив скрипт або параметр одразу на апараті, оминувши симулятор → помилка проявляється вже в полі (`ap-sitl`).

## practice
> **Паспорт лабораторної**
> - **Мета:** поставити робочий стек інструментів і вести конфіг апарата як код: зберегти, закомітити, змінити один параметр і побачити рівно цей рядок у `git diff`
> - **Обладнання та ПЗ:** Betaflight App, Mission Planner або QGroundControl; Python 3 у venv (pymavlink, MAVProxy, orangebox тощо), git, термінал послідовного порту, ArduCopter 4.7.2 SITL і `tools_lab.py`
> - **Вихідні дані:** немає; репозиторій `drones/` за структурою з теорії; для власного апарата — його `diff all` або `.param`
> - **Кроки:** 1 — ПК (мінімальне встановлення); 2 — власний апарат через USB (перший коміт); 3 — SITL-прогін `tools_lab.py` (стек, `.param`, git); 4 — два дифи власного апарата з різницею в один параметр
> - **Очікуваний результат:** версії стека; файл `.param` SITL і `git diff`; конфіг власного апарата з датою й платою в імені; `git log --oneline` із двома комітами й описом «навіщо»
> - **Критерії зарахування:** збережено 1370 ± 50 параметрів; `RTL_ALT` дав «no answer», `RTL_ALT_M` — «ack 30»; `git diff` — рівно `-RTL_ALT_M,15` / `+RTL_ALT_M,30`; у власного апарата `git diff` показує рівно один змінений рядок; повністю — в «Самоперевірці» наприкінці
> - **Типові помилки:** у різниці сотні рядків — збережено `dump` замість `diff all`; у SITL-дифі `INS_GYROFFS_*`, `BARO*_GND_PRESS` — базовий файл знято до кінця калібрувань, зачекай 60 с; немає рядка RTL — записано `RTL_ALT` замість `RTL_ALT_M`
> - **Безпека:** SITL і робота з конфігом через USB — фізичних ризиків немає

### Крок 1. Мінімальне встановлення
1. Постав Betaflight App, Mission Planner або QGroundControl: конфігуратор і наземну станцію під свою прошивку.
2. Постав Python 3. В активованому venv (як його створити, сказано в «Порядку встановлення» в теорії) виконай `pip install pyserial pymavlink scipy matplotlib`, потім окремою командою `pip install orangebox`: що вона надрукує і чому окремо, розібрано в кроці 3.
3. Постав git і заведи репозиторій `drones/` за структурою з «Git для конфігів» у теорії. Один раз виконай у цій теці `git init`: команда перетворює теку на репозиторій. Перед першим комітом git ще спитає, хто ти: `git config --global user.name "<ім'я>"` і `git config --global user.email "<пошта>"`.
4. Постав програму-термінал для послідовного порту: `picocom` з «Порядку встановлення».
5. Для ArduPilot підніми SITL за уроком «SITL: дрон без дрона» (`ap-sitl`).

### Крок 2. Перший коміт
1. Підключи дрон через USB і виконай `diff all` у CLI (або збережи `.param`).
2. Збережи результат у файл `drones/<ім'я>/configs/<дата>_<ім'я>_<плата>_diff.txt`.
3. У терміналі, в теці репозиторію, виконай `git add` зі шляхом до цього файлу, потім `git commit -m "<ім'я>: baseline <дата>"`. Перша команда позначає, які файли увійдуть у знімок, друга зберігає знімок із твоїм підписом у лапках (що таке коміт, сказано в «П'ять слів, без яких далі ніяк» на початку теорії).
4. Після будь-якої зміни зберігай новий файл і роби коміт з описом, що й навіщо змінив.

### Крок 3. Лабораторна на SITL (виконано): стек, `.param`, git
Апарат не потрібен: той самий цикл «зберегти → закомітити → змінити одне → порівняти» проганяють на ArduCopter 4.7.2 SITL.

Підготовка: `python3 -m venv ~/uav && . ~/uav/bin/activate && pip install pymavlink MAVProxy pyulog mavsdk pyserial numpy scipy matplotlib`, потім окремою останньою командою `pip install orangebox`. Вона завершиться з ERROR про `bb2csv` і кодом 1, але бібліотека встановиться (`from orangebox import Parser` працює). В одній команді з іншими пакетами ця помилка обриває встановлення решти, і скрипт упаде вже на першому рядку з версіями.

Запуск SITL: `arducopter -S --model + -I 6 -w --defaults Tools/autotest/default_params/copter.parm --home -35.363261,149.165230,584,353`, потім `python3 tools_lab.py tcp:127.0.0.1:5820 ~/lab-repo`.

{{lesson:ap-sitl|Звідки береться програма `arducopter` (встановлення і збирання SITL) і що означають ключі її запуску, розібрано там.}}

Скрипт друкує версії стека, чекає 60 с, зберігає всі параметри в `drones/sitl-copter/configs/2026-11-26_sitl-copter_SITL.param`, комітить, пробує записати `RTL_ALT` (ім'я до 4.7) і `RTL_ALT_M` (ім'я 4.7), через 20 с знову зберігає й показує `git diff`. Ось він повністю; куди його покласти і як запустити, сказано одразу під блоком.

```python
"""tools-overview lab: versions of the Python stack, then config-as-code with ArduCopter SITL:
save .param (Mission Planner format NAME,VALUE) -> git commit -> change one parameter -> save -> git diff."""
import subprocess, sys, time
from importlib.metadata import version
from pathlib import Path
from pymavlink import mavutil
for p in ("pymavlink", "MAVProxy", "pyulog", "mavsdk", "orangebox", "pyserial", "numpy", "scipy", "matplotlib"):
    print(f"{p:11s} {version(p)}")
repo = Path(sys.argv[2]); cfg = repo / "drones/sitl-copter/configs"; cfg.mkdir(parents=True, exist_ok=True)
def git(*a): return subprocess.run(["git", "-C", str(repo), *a], capture_output=True, text=True).stdout.strip()
m = mavutil.mavlink_connection(sys.argv[1]); m.wait_heartbeat()
def fetch():
    m.param_fetch_all(); got = {}; total = None
    while total is None or len(got) < total:
        p = m.recv_match(type="PARAM_VALUE", blocking=True, timeout=10)
        if p is None: break
        got[p.param_id] = p.param_value; total = p.param_count
    return got
def save(name, params):
    (cfg / name).write_text("".join(f"{k},{v:g}\n" for k, v in sorted(params.items())))
    return len(params)
time.sleep(60)     # baseline only after boot calibrations (gyro offsets, baro ground pressure) are done
def setp(name, val):
    m.mav.param_set_send(m.target_system, m.target_component, name.encode(), val, mavutil.mavlink.MAV_PARAM_TYPE_REAL32)
    ack = m.recv_match(type="PARAM_VALUE", blocking=True, timeout=3,
                       condition=f"PARAM_VALUE.param_id=='{name}'")
    print(f"set {name}={val}: " + (f"ack {ack.param_value:g}" if ack else "no answer - no such parameter"))
git("init", "-q"); git("config", "user.email", "me@example.invalid"); git("config", "user.name", "me")
n = save("2026-11-26_sitl-copter_SITL.param", fetch()); print(f"saved {n} params")
git("add", "-A"); git("commit", "-q", "-m", "sitl-copter: baseline 2026-11-26 (ArduCopter 4.7.2 SITL)")
setp("RTL_ALT", 3000)     # the 4.6 name, centimetres
setp("RTL_ALT_M", 30)     # the 4.7 name, metres
time.sleep(20)            # let the vehicle run a while, like a real bench session
save("2026-11-26_sitl-copter_SITL.param", fetch())
git("commit", "-q", "-am", "sitl-copter: RTL_ALT_M 15->30: return above 25 m trees")
print(git("log", "--oneline"))
print(git("diff", "-U0", "HEAD~1", "--", "drones"))
```

**Куди покласти і як запустити.** Збережи блок як `tools_lab.py` у будь-якій теці. Потрібні два термінали. У першому запусти SITL з кореня своєї копії ArduPilot (`cd ~/ardupilot`, щоб знайшовся `Tools/…` з команди); якщо `arducopter` немає в PATH, пиши замість нього `build/sitl/bin/arducopter`. У другому, з активованим venv, запусти `python3 tools_lab.py tcp:127.0.0.1:5820 ~/lab-repo`: екземпляр `-I 6` слухає TCP 5760 + 10 · 6 = 5820, а `~/lab-repo` — нова тека, яку скрипт створює і робить git-репозиторієм, з ім'ям і поштою-заглушкою лише всередині нього. Через дві паузи прогін триває півтори хвилини й довше; після нього `git -C ~/lab-repo log --oneline` показує два коміти.

Вивід прогону в оточенні автора (ArduCopter 4.7.2 SITL, Python 3.13):

```text
pymavlink   2.4.50
MAVProxy    1.8.75
pyulog      1.3.0
mavsdk      4.2.1
orangebox   0.5.0
pyserial    3.5
numpy       2.5.5
scipy       1.18.1
matplotlib  3.11.2
saved 1370 params
set RTL_ALT=3000: no answer - no such parameter
set RTL_ALT_M=30: ack 30
89ad5f7 sitl-copter: RTL_ALT_M 15->30: return above 25 m trees
7487194 sitl-copter: baseline 2026-11-26 (ArduCopter 4.7.2 SITL)
diff --git a/drones/sitl-copter/configs/2026-11-26_sitl-copter_SITL.param b/drones/sitl-copter/configs/2026-11-26_sitl-copter_SITL.param
index 4a5d4f5..2c809a9 100644
--- a/drones/sitl-copter/configs/2026-11-26_sitl-copter_SITL.param
+++ b/drones/sitl-copter/configs/2026-11-26_sitl-copter_SITL.param
@@ -824 +824 @@ RTL_ALT_FINAL_M,0
-RTL_ALT_M,15
+RTL_ALT_M,30
```

Що тут видно. З двох записів підтверджено лише `RTL_ALT_M`; `RTL_ALT` у 4.7.2 не існує, і прошивка просто змовчала — `.param` зі старими іменами завантажився б «успішно», але без цього параметра.

У дифі рівно один рядок, бо базовий файл знято після того, як пройшли калібрування завантаження.

У першому прогоні автора базовий файл було знято одразу після старту, і `git diff` показав 17 параметрів, що змінилися самі: `BARO1_GND_PRESS` і `BARO2_GND_PRESS` (тиск на землі), `INS_GYROFFS_*` і `INS_GYR2OFFS_*` (зміщення гіроскопів), `INS_GYR1_CALTEMP`, ідентифікатори датчиків `INS_*_ID`, `COMPASS_DEC`, `MIS_TOTAL`. Такі параметри в дифі — не твоя правка, а стан апарата; упізнавай їх за ім'ям і не плутай зі зміною налаштування.

### Що має вийти
Після двох комітів `git log --oneline drones/<ім'я>/configs/` показує два рядки зі зрозумілими описами, а `git diff` між файлами — рівно один змінений рядок:

```text
-set rpm_filter_min_hz = 100
+set rpm_filter_min_hz = 50
```

Якщо в різниці більше рядків, ніж ти змінював, отже, у диф потрапили неочікувані зміни: інша версія прошивки (нові чи перейменовані налаштування), чиїсь правки, скидання до типових значень. Це привід розібратися до польоту, а не після. Порівнюй дифи однієї версії прошивки. Після оновлення прошивки роби окремий базовий коміт «baseline після оновлення».

### Типові помилки
- Ім'я файлу без дати або без плати — за місяць не зрозуміти, що це й звідки.
- Зберігати `dump` замість `diff all`: у дампі сотні рядків типових значень, і корисна зміна в ньому губиться.
- Коміт без опису «навіщо». За пів року «змінив фільтр» нічого не скаже, а «rpm_filter_min_hz 100→50: мотори 10" нижче 100 Гц на зависанні» — скаже.

### Крок 4. Два дифи власного апарата
Зроби два дифи з різницею в один параметр і подивися `git diff` між ними. Це твоє перше «код-рев'ю» власного дрона.

Самоперевірка: лабораторну виконано, коли **(SITL)** скрипт надрукував версії стека (pymavlink 2.4.x, MAVProxy 1.8.x — або новіші, тоді запиши свої), збережено 1370 ± 50 параметрів ArduCopter 4.7.x, `RTL_ALT` дав «no answer», `RTL_ALT_M` — «ack 30», а `git diff` — рівно два рядки `-RTL_ALT_M,15` / `+RTL_ALT_M,30`; **(власний апарат)** репозиторій `drones/` створено за структурою, конфіг збережено з датою й платою в імені та закомічено з описом, `git log --oneline drones/<ім'я>/configs/` показує два рядки зі зрозумілими описами, а `git diff` двох конфігів показує рівно один змінений рядок — той, що ти змінював, з поясненням «навіщо» в повідомленні коміту.

**Еталон для самоперевірки.** Правильний результат: один змінений рядок і повідомлення на кшталт «rpm_filter_min_hz 100→50: мотори 10" нижче 100 Гц на зависанні». Типові хибні:
1. у різниці більше рядків, ніж ти змінював, — у диф потрапила інша версія прошивки або скидання до типових значень: розберися до польоту
2. у різниці сотні рядків — збережено `dump` замість `diff all`
3. у SITL-дифі рядки `INS_GYROFFS_*`, `BARO*_GND_PRESS`, `INS_*_ID` — базовий файл знято до завершення калібрувань завантаження, зачекай 60 с і зніми знову
4. у дифі немає рядка RTL — записано `RTL_ALT` замість `RTL_ALT_M`, ім'я з версії до 4.7.

## diagnostics
- **Симптом:** конфігуратор не бачить плату
  - Можлива причина: драйвер (Windows), кабель лише для заряджання, плата в DFU.
  - Що зробити: Zadig для DFU, інший кабель, перевірити COM-порт.
- **Симптом:** не пам'ятаю, що змінював перед тим, як зламалося
  - Можлива причина: немає дифів «до/після».
  - Що зробити: правило «файл до змін — завжди», git.
- **Симптом:** завантажив `.param` в ArduPilot 4.7, помилок немає, а частина налаштувань не застосувалася
  - Можлива причина: у файлі імена параметрів до 4.7 (`RTL_ALT`, `ARMING_CHECK`); запис невідомого імені прошивка мовчки ігнорує.
  - Що зробити: порівняти файл з повним списком параметрів після завантаження (`git diff`), перейменувати за примітками до випуску (`ap-setup-scratch`); `ARMING_CHECK` не перейменовують, а перераховують в `ARMING_SKIPCHK` (маска пропущених перевірок, зміст протилежний).
- **Симптом:** INAV Configurator пише, що версія прошивки не підтримується, і відкриває лише вкладку CLI
  - Можлива причина: мажорні версії не збігаються (Configurator 9.x приймає лише прошивку 9.x).
  - Що зробити: поставити Configurator тієї самої мажорної версії, що й прошивка, або оновити прошивку.
- **Симптом:** `pip install` у системний Python відповідає «externally-managed-environment»
  - Можлива причина: Ubuntu 23.04+ (кожна LTS починаючи з 24.04) забороняє ставити пакети в системний Python (PEP 668).
  - Що зробити: `python3 -m venv` на проєкт; `requirements.txt` з точними версіями.
- **Симптом:** бібліотеки Python конфліктують між проєктами
  - Можлива причина: усе ставиться в системний Python.
  - Що зробити: venv на проєкт.

## references
- Betaflight App — Documentation | https://betaflight.com/docs/wiki/app | primary | A
- Mission Planner — Documentation | https://ardupilot.org/planner/ | primary | A
- QGroundControl — User Guide | https://docs.qgroundcontrol.com/Stable_V5.0/en/ | primary | A
- MAVProxy — Documentation | https://ardupilot.org/mavproxy/ | primary | A
- Pro Git — book | https://git-scm.com/book/en/v2 | primary | A
- Betaflight App 2026.6.2 source — src/js/data_storage.js (API_VERSION_ACCEPTED 1.44, MAX_SUPPORTED 1.48), src/js/serial_backend.js | https://github.com/betaflight/betaflight-configurator/blob/2026.6.2/src/js/data_storage.js | primary | A
- INAV Configurator 9.1.1 source — js/data_storage.js (minfirmwareVersionAccepted 9.0.0, maxFirmwareVersionAccepted 10.0.0) | https://github.com/iNavFlight/inav-configurator/blob/9.1.1/js/data_storage.js | primary | A
- PX4 1.18.0 — Tools/setup/ubuntu.sh (Gazebo Harmonic на Ubuntu 22.04+) | https://github.com/PX4/PX4-Autopilot/blob/v1.18.0/Tools/setup/ubuntu.sh | primary | A
- PyPI — pymavlink, MAVProxy, pyulog, mavsdk, orangebox (версії й дати на 2026-11-25) | https://pypi.org/project/pymavlink/ | primary | A

## checklist
- Встановлено конфігуратор і наземну станцію під мої прошивки
- Python у venv з pyserial/pymavlink, `requirements.txt` з версіями
- Версії прошивки, конфігуратора/GCS і Python-стека записано в журнал апарата
- Конфігуратор тієї самої мажорної версії, що й прошивка (INAV), або у вікні MSP API (Betaflight)
- Репозиторій `drones/` з текою на кожен дрон
- Кожен конфіг — файл із датою в імені, у git
- Перед змінами завжди є файл «до»

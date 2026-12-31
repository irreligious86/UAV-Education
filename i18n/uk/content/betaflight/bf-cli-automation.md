---
id: bf-cli-automation
title: "Автоматизація CLI через serial: граблі"
level: L3
readingTime: 45 хв
firmware: "Betaflight 4.5.3 і 2025.12.5 (вихідний код і SITL обох версій); pyserial 3.5"
status: published
added: 2026-11-07
tags:
  - CLI
  - MSP
  - automation
  - Python
related:
  - bf-cli
  - bf-rpm-filter
  - eng-ci-configs
next: []
source: i18n/en/content/betaflight/bf-cli-automation.md
source_hash: 80a8db528e16
---

## summary
Коли дронів більше ніж один, налаштовувати їх кліками в Configurator — шлях до помилок. CLI Betaflight доступний через звичайний serial-порт, отже, його можна скриптувати, а розпізнати плату можна взагалі без CLI — за протоколом MSP. Після уроку ти зможеш знайти потрібну плату серед кількох підключених, змінити налаштування скриптом і довести, що вони збереглися, а конфіги зберігати під контролем версій. Лабораторна йде без заліза: скрипт на Python працює з прошивкою, запущеною на комп'ютері як звичайна програма, і ловить випадки, коли прошивка мовчки виправила записане тобою значення.

## theory
### Як улаштовано вхід у CLI
Польотний контролер через USB — це віртуальний COM-порт (USB CDC). Швидкість у налаштуваннях порту для USB CDC ролі не відіграє, заведено ставити 115200. Символ `#` переводить контролер у CLI, `exit` виходить із перезавантаженням.

Порт типово слухає MSP (двійковий протокол, яким Configurator розмовляє з платою). Кожен байт, що не є частиною MSP-кадру, прошивка розглядає як «не-MSP дані»: байт `#` ставить запит на вхід у CLI, байт `reboot_character` (типово `R`, код 82, діапазон 48–126) — запит на перезавантаження в завантажувач (механізм — із вихідного коду `msp/msp_serial.c` і `cli/cli.c`; у 4.5.3 і 2025.12.5 він однаковий, якщо не зазначено інше). Запит виконується, лише коли порт мовчав 100 мс, і версії поводяться по-різному. У 4.5.3 будь-який байт, що прийшов до спливу цих 100 мс у наступному проході задачі, скасовує вхід — `#` і одразу за ним команда дають «CLI не відкрився» (`msp_serial.c:519–522`: «abort pending request»). У 2025.12 запит скидає лише `$`, але байти, що прийшли до входу, губляться (`msp_serial.c:535–539`). Порядок для обох: `#`, дочекатися запрошення, потім команди. Поки апарат заармлений, не-MSP байти ігноруються (`fc/tasks.c`: `ARMING_FLAG(ARMED) ? MSP_SKIP_NON_MSP_DATA`): на заармленому дроні `#` нічого не зробить, і це захист, а не баг. Звідси ж граблі: скрипт, що шле в порт довільний текст до входу в CLI, може випадково надіслати `R` і скинути плату в DFU.

Після входу прошивка друкує `Entering CLI Mode, type 'exit' to return, or 'help'` (у 2025.12 — `... to reboot ...`), ставить прапорець заборони арму `CLI` і виводить запрошення — рівно 4 байти `\r\n# `. Кожен прийнятий символ CLI повертає ехом, тому відповідь на команду — це ехо, переведення рядка, вивід і знову `\r\n# `. Рядок, довший за 256 символів (`CLI_IN_BUFFER_SIZE`), мовчки обрізається, усе після `#` в рядку вважається коментарем (тому, якщо плата вже в CLI з минулого сеансу, одиночний `#` починає коментар і з'їдає наступну команду: у перевірці короткого скрипта нижче так зникла команда `version`; безпечний вхід — `#\n`, надісланий одним записом у порт: тоді обидва байти приходять в одному проході, і він працює в обох станах), помилки друкуються у форматі `###ERROR IN <команда>: <текст>###`. У CLI всі байти порту йдуть у CLI: MSP на цьому порту не відповідає (у 4.5.3 — на жодному порту: `fc/tasks.c` виходить до `mspSerialProcess`; у 2025.12 стан CLI зберігається в порту, і інші MSP-порти працюють), Blackbox не пише (`fc/core.c`: `if (!cliMode && blackboxConfig()->device)`), задача телеметрії не працює (`fc/tasks.c`: `if (!cliMode && featureIsEnabled(FEATURE_TELEMETRY))`). Configurator у цей час показує «немає зв'язку» — це нормально.

### MSP: розпізнати плату, не входячи в CLI
У MSP v1 запит виглядає так: `$M<`, байт довжини, байт команди, дані й контрольна сума — XOR довжини, команди й даних; відповідь починається з `$M>`, непідтримувана команда — `$M!`. Для пошуку потрібної плати вистачає п'яти команд, і жодна не потребує CLI, не перезавантажує і не ставить заборони арму:

| Команда (номер) | Відповідь | 4.5.3 (SITL) | 2025.12.5 (SITL) |
|---|---|---|---|
| `MSP_API_VERSION` (1) | протокол, major, minor | 1.46 | 1.47 |
| `MSP_FC_VARIANT` (2) | 4 символи | `BTFL` | `BTFL` |
| `MSP_FC_VERSION` (3) | 3 байти версії (у 2025.12 — ще рядок Pascal) | 4.5.3 | 25.12.5 (рік − 2000, місяць, патч) + `2025.12.5`, разом 13 байтів |
| `MSP_NAME` (10) | `craft_name` | рядок | рядок |
| `MSP_UID` (160) | 3 × uint32, унікальний ID MCU | 12 байтів | 12 байтів |

Граблі в третьому рядку: з переходом на календарні версії `MSP_FC_VERSION` у 2025.12 віддає `25, 12, 5` (`msp.c`: `FC_VERSION_YEAR - FC_CALVER_BASE_YEAR`). Скрипт із перевіркою «major ≥ 4 — отже, нова» сприйме 2025.12 за 25-ту версію, а скрипт із «major == 4» — за невідому прошивку. Версію порівнюй за `MSP_API_VERSION`, за повним рядком із `version` або за рядком, який 2025.12 додає у відповідь `MSP_FC_VERSION` після трьох байтів (`sbufWritePString(FC_VERSION_STRING)`, `msp.c:646`). `MSP_UID` на реальній платі — заводський номер мікроконтролера, він не міняється після перепрошивання й `defaults`; у SITL він фіксований (`000000000100000002000000` в обох версіях), тому в лабораторній розпізнавання йде за іменем.

### Граблі 1: COM-порт не постійний
Якщо до комп'ютера підключено кілька однакових плат, у них один USB VID/PID, і номер COM-порту міняється після кожного перезавантаження. Прив'язуватися до `COM8` не можна. Надійний ідентифікатор — `craft_name` усередині конфігу, і читати його треба через MSP (`MSP_NAME`), а не входом у CLI на кожному порту: вхід у CLI ставить заборону арму до перезавантаження, а на 4.5.3 з CLI не можна вийти без перезавантаження. Звідси правило: в усіх дронів різні `craft_name` ще до початку роботи; для парку з однакових плат зберігай поряд з іменем ще й `MSP_UID` — він ловить клон конфігу, коли два апарати дістали одне ім'я.

### Граблі 2: exit noreboot перезавантажує на 4.5.3
Команда `exit` типово перезавантажує контролер і друкує `leaving CLI mode, unsaved changes lost` — усе, що не збережено `save`, втрачається. У 2025.12 (і в 4.5.5, перевірено за вихідним кодом; за історією змін — з 4.5.4) є `exit noreboot` і `save noreboot`; у 4.5.0–4.5.3 аргументу немає, і `exit` перезавантажує завжди. Гірше того: у 4.5.3 `cliSave` і `cliExit` аргумент просто не читають (`UNUSED(cmdline)`), тому `save noreboot`, надісланий на 4.5.3, збереже й перезавантажить плату без помилки. Скрипт, який має працювати на будь-якій із цих версій, після будь-якого `exit` і `save` мусить заново шукати порт за `craft_name`. Щоб «просто підглянути значення», не виходь із CLI командою — просто закрий порт. І ще одна деталь 2025.12: після `exit noreboot` прапорець заборони арму `CLI` лишається до перезавантаження — у вихідному коді він лише ставиться (`setArmingDisabled(ARMING_DISABLED_CLI)` у `cliEnter`, коментар «arming flag not released if exiting cli with no reboot for safety»).

### Неінтерактивний режим 4.5.5 і 2025.12: STX … ETX
У 4.5.5 і 2025.12 є режим для програм (у 4.5.3 його немає; `msp_serial.c:547` у 4.5.5): байт `0x02` (STX) замість `#` входить у CLI без еха, без запрошення і без заборони арму; прошивка відповідає `0x02`, виконує надіслані рядки й друкує лише їхній вивід (невідома команда — `ERR_CMD_NA: <рядок>`), а байт `0x03` (ETX) або перший байт, що прийшов пізніше ніж через 2 с після входу, завершують сеанс — прошивка відповідає `0x03` і лишається працювати без перезавантаження (`cli.c`, `cliProcess`). Двосекундна межа перевіряється лише з приходом байта: якщо після відповіді нічого не надіслати, порт так і лишається в CLI (MSP на ньому мовчить, Blackbox і телеметрія стоять), тому сеанс завжди закінчують байтом `0x03`. У лабораторній `\x02get failsafe_delay\n\x03` повернув `\x02failsafe_delay = 10\r\nAllowed range: 1 - 200\r\nDefault value: 15\r\n\x03`. Для читання значень на 4.5.5 і 2025.12 це найбезпечніший шлях; у 4.5.3 байт `0x02` — просто сміття для MSP.

### Граблі 3: тихі виправлення
`set` + `save` не гарантує, що значення лишилося таким, яким ти його записав. Betaflight коригує несумісні комбінації функцією `validateAndFixConfig()` (`config/config.c`) — і робить це двічі: усередині `save` перед записом в EEPROM і під час кожного завантаження. Відповідь `x set to 20` означає лише «записано в RAM». Приклади, перевірені за вихідним кодом і в SITL:

- 2025.12: якщо `d_max_<вісь>` менше за `d_<вісь>`, `d_max` обнуляється (`config.c:268`); у 4.5.3 дзеркально — `d_min` більше за `D` обнуляється (`config.c:281`).
- Обидві версії, польотна плата з GPS-збіркою: `failsafe_procedure = GPS-RESCUE` за вимкненої `feature GPS` (або 3D, або літакового міксера) скидається в `DROP` (`config.c:370` у 4.5.3, `:357` у 2025.12; висновок із коду, у SITL не перевірено).
- 4.5.5 і 2025.12: будь-яке значення `failsafe_procedure` поза переліком процедур цієї збірки скидається в `DROP` (`config.c:373` у 4.5.5, `:360–361` у 2025.12); у 4.5.3 і старіших такої перевірки немає (вона з'явилася в 4.5.4), і на справжній платі зі збіркою без GPS це небезпечно: із залишеним `GPS-RESCUE` плата в разі втрати зв'язку в армі зависає (`bf-custom`, «Відновлення конфігу»). Саме це спрацювало в лабораторній: у SITL обох версій GPS-порятунок не зібрано (`target/common_pre.h:72`: GPS-драйвери лише за `!defined(SITL)`), рядок `GPS-RESCUE` приймається таблицею значень, але такої процедури в прошивці немає. 2025.12.5 на `save noreboot` скинув її в `DROP`, 4.5.3 лишив як є.
- Обидві версії: двонапрямлений DShot (`dshot_bidir`) вимикається, якщо протокол моторів не DShot, або bitbang вимкнено і при цьому ввімкнено burst DShot чи мотор висить на N-каналі таймера (`config.c:556` у 4.5.3, `:472` у 2025.12). Спостереження з практики без збереженого логу: на F405-платі після ввімкнення bidir зв'язка «протокол + bidir» після перезавантаження виявилася не тією, яку записували.

Правило: після кожного `save` і перезавантаження — перечитати через `get` кожне змінене значення й порівняти з очікуваним.

{{diagram:bf-cli-silent-fix|validateAndFixConfig працює двічі — у save і під час завантаження, тому підтвердження «set to» нічого не гарантує: перевірка лише читанням get після перезавантаження.}}

### Граблі 4: get шукає за підрядком
`get d_roll` друкує всі параметри, в імені яких є `d_roll`, — у 4.5.3 це `align_board_roll = 0` і лише потім `d_roll = 30` (реальний вивід SITL у лабораторній: `align_boar[d_roll]` збігся). Перевірка `if "d_roll = " in out` у такому виводі випадково спрацює на чужому рядку, а наївний розбір «перший рядок із ` = `» поверне 0 замість 30 — так у першій версії лабораторного скрипта з'явився хибний `FAIL`. Розбирай відповідь регулярним виразом із якорем початку рядка: `^d_roll = (.*)$` у багаторядковому режимі. Заодно `get` друкує рядок профілю (`profile 0`) і `Default value:` для змінених значень — ці рядки теж не значення.

### Граблі 5: пакетний режим
`batch start` … `batch end` — режим вставлення: команди виконуються по одній, але якщо хоча б одна дала помилку, `batch end` друкує `###ERROR IN batch: ERRORS WERE DETECTED - PLEASE REVIEW BEFORE CONTINUING###`, а `save` усередині такого пакета відмовляється: `###ERROR IN save: PLEASE FIX ERRORS THEN 'SAVE'###`. Це захист від наполовину застосованого конфігу, але одноразовий: і `batch end`, і `save`, що відмовив, закривають пакет (`resetCommandBatch()`), тож наступний `save` мовчки збереже все, що встигло застосуватися в RAM. Скрипт має збирати помилки `###ERROR…###` після кожної команди й за будь-якої помилки не слати `save`, а перезавантажити плату без збереження. Нюанс: `defaults nosave` усередині пакета скидає прапорець помилки, але не сам пакет (`cli.c:4296` у 4.5.3, `:4374` у 2025.12). Вивід `diff all` сам починається з `batch start` і `defaults nosave` — вставлення `diff all` спершу скидає все до типових значень.

### Граблі 6: diff не переноситься між версіями
Імена і зміст параметрів міняються між версіями прошивки: перейменовуються `debug_mode`, міняється синтаксис команди `serial`, міняється зміст PID-параметрів D-term. Вставляти `diff all` від 4.5 у 2025.12 (і навпаки) порядково не можна: таблиця відмінностей — у модулі «Вступ до Betaflight», розділ «Перехід 4.5.3 → 2025.12». Переносити налаштування між версіями — лише осмислено, за розділами, з перечитуванням.

Що відбувається насправді — з лабораторної. `diff all` 4.5.3 з `d_roll = 30` і `d_min_roll = 20`, вставлений у 2025.12.5 як є, дав одну помилку `INVALID NAME: d_min_roll = 20`, і пакет не зберігся — це добрий результат. Поганий — «полагодити» перейменуванням: `d_max_roll = 20` за `d_roll = 30` прошивка обнулила під час збереження, а `d_roll = 30`, прийнятий без помилок, у 2025.12 означає базовий D, а не піковий (типові значення: 4.5.3 — D 40 і `d_min` 30; 2025.12 — D 30 і `d_max` 40; `flight/pid.h`). Рядок «без помилок» — не означає «той самий тюн».

{{lesson:bf-intro|Повна таблиця перейменувань і зміни змісту параметрів 4.5.3 → 2025.12 — там.}}

### Чому диф, а не дамп
`diff all` містить лише відмінності від типових значень — його можна читати очима і зберігати в git. `dump` — усе підряд, після оновлення прошивки він тягне старі типові значення як явні.

Формат виводу (`cli.c`, `printConfig`): рядок `# version` і рядок версії з датою збірки, `batch start`, `defaults nosave`, `mcu_id`, `signature` (для `diff all`), `# name: …`, блоки `# feature`, `# master` із `set …`, потім `profile 0…3` і `rateprofile 0…3` зі своїми `set`, повернення до активних профілів і наприкінці `save`. Після `save` рядка `batch end` немає: прошивка знімає прапорець пакета, оскільки збереження вже у виводі (у лабораторному виводі це видно). Пастка для скрипта, що читає вивід: рядки-коментарі `\r\n# version`, `\r\n# master` починаються точнісінько як запрошення. Якщо шматок даних випадково закінчився на `\r\n# `, наївне «читати до запрошення» обірве бекап на середині. Надійна ознака кінця — запрошення в кінці буфера і після нього 0.3 с тиші (орієнтир курсу; на USB і TCP вистачає із запасом).

| Команда | 4.5.3 | 2025.12.5 | Що поверне / зробить |
|---|---|---|---|
| `#` (байт) | вхід у CLI | вхід у CLI | після 100 мс тиші; не на заармленому апараті |
| `0x02` … `0x03` | немає (у 4.5.5 є) | один сеанс без еха й перезавантаження | вивід команд, вікно 2 с; закінчувати `0x03` |
| `get <підрядок>` | є | є | усі збіги за підрядком + діапазон/типове значення |
| `set <ім'я> = <v>` | є | є | `<ім'я> set to <v>` або `###ERROR IN set: INVALID NAME/VALUE###` |
| `batch start` / `batch end` | є | є | за помилки в пакеті `save` відмовляє |
| `diff all` | є | є | `batch start`, `defaults nosave`, …, `save` |
| `save` | зберегти + перезавантаження | зберегти + перезавантаження | `# saving`; перед записом — `validateAndFixConfig` |
| `save noreboot` | аргумент ігнорується: перезавантаження | без перезавантаження | у 4.5.5 теж є |
| `exit` | перезавантаження | перезавантаження | `unsaved changes lost` |
| `exit noreboot` | аргумент ігнорується: перезавантаження | без перезавантаження | заборона арму `CLI` лишається до перезавантаження |

### Мінімальний скрипт вивантаження `diff all` (pyserial)
```python
import serial, time, sys, glob, re

def cli(port, cmds, timeout=3.0):
    """Open CLI, run commands, return full text. Do not send 'exit' (reboots on 4.5.3)."""
    with serial.Serial(port, 115200, timeout=0.2) as s:
        s.write(b"#\n"); time.sleep(0.5); s.read(4096)   # "#\n": safe if the FC is already in CLI
        out = ""
        for c in cmds:
            s.write((c + "\n").encode()); t0 = time.time(); buf = ""
            while time.time() - t0 < timeout:
                chunk = s.read(4096).decode(errors="replace")
                if chunk: buf += chunk; t0 = time.time()
                elif buf.endswith("\r\n# "): break   # prompt AND a quiet read: end of output
            out += buf
        return out

ports = glob.glob("/dev/ttyACM*")                              # Linux; Windows: COM*
for p in ports:
    name = cli(p, ["get craft_name"])
    if re.search(r"^craft_name = viking\r?$", name, re.M):   # anchored: not vikings
        text = cli(p, ["version", "diff all"])
        open("viking/betaflight/diff-all.txt", "w").write(text)
        break
else:
    sys.exit("craft not found")
```
**Що це і як запустити.** Програма знаходить твій дрон серед під'єднаних плат за іменем і зберігає його `diff all` у файл. Збережи блок як `backup.py` у папці, де тримаєш конфіги, постав свій `craft_name` замість `viking` (у рядку пошуку і в шляху), один раз створи папку для файлу (`mkdir -p viking/betaflight`), встанови pyserial (`python3 -m pip install pyserial`) і закрий Betaflight App: він тримає порт. Плата на USB, пропи знято. `python3 backup.py` нічого не друкує, якщо все пройшло: відкрий `viking/betaflight/diff-all.txt` і перевір, що він закінчується рядком `save` (після нього може стояти самотній `#`, запрошення CLI). `craft not found` означає, що плата з таким іменем не відповіла.

Нормалізація перед комітом: прибери рядки з датою/часом із `version` і `# ` ехо — інакше `git diff` шумить (модуль «CI»). Рядки не сортуй: `set`, який стоїть після `profile 1`, належить цьому профілю. Цей короткий варіант входить у CLI на кожному порту заради імені — для разового бекапу терпимо (порт закривається без `exit`, плата лишається в CLI із забороною арму до перепідключення живлення); для парку шукай плату за `MSP_NAME`, як у практиці.

### Що автоматизувати варто, а що ні
Варто:
- бекап `diff all` перед кожним польотним днем
- перевірка інваріантів (failsafe, poles, bidir) за вивантаженням
- масова зміна `craft_name`/VTX-таблиці на парку
- вивантаження логів через `msc`
Не варто: масове «накочування PID» на різні апарати (різна механіка), будь-які зміни без перечитування `get` після `save`.

{{diagram:bf-cli-session|Сесія CLI через serial: чекати запрошення, перечитувати значення після set, після save шукати порт заново.}}

### Місце в системі

- **Отримує:** текстовий CLI через USB і команди `diff all`, `get`, `set`, `save` (`bf-cli`); MSP для розпізнавання плати; таблицю перейменувань між 4.5 і 2025.12 (`bf-intro`); унікальний `craft_name` кожного апарата.
- **Віддає:** `diff all` перед польотним днем — у git і на перевірку інваріантів у CI (`eng-ci-configs`); фактичні значення після перезавантаження для failsafe, кількості полюсів і bidir (`bf-failsafe`, `bf-rpm-filter`).
- **Якщо помилитися тут:** не перечитав `get` після `save` → прошивка тихо обнулила `d_max` або повернула failsafe в `DROP` → на апараті не те, що у твоєму записі; виявиться в польоті як інший тюн (`bf-pid`) або як падіння замість повернення (`bf-failsafe`). Вставив `diff all` від 4.5 у 2025.12 порядково і «полагодив» імена → `d_roll` прийнято, але він означає вже базовий D, а не піковий → тюн інший; таблиця — у `bf-intro`.

## practice
> **Паспорт лабораторної**
> - **Мета:** написати скрипт, який знаходить FC за `MSP_NAME`, пише пакет `set` із `save`, перечитує кожен ключ і порівнює `diff all` двох версій прошивки за ключами
> - **Обладнання та ПЗ:** SITL Betaflight 4.5.3 і 2025.12.5 (TCP-порт 5761), Python і pyserial, скрипт `bf_cli_lab.py`; для заліза — дві плати через USB, `find_craft.py`
> - **Вихідні дані:** теги `4.5.3` і `2025.12.5` репозиторію betaflight/betaflight; словник `CHANGES` (п'ять ключів: `craft_name`, `failsafe_delay`, `failsafe_procedure`, `d_roll`, `d_min_roll`)
> - **Кроки:** 1–4 — SITL (збирання, скрипт, розбір виводу, конфіги як код); перехід на залізо — дві плати через USB на столі без пропів і без АКБ
> - **Очікуваний результат:** вивід скрипта за шістьма етапами; файли `diff all` обох версій; порівняння за ключами; на залізі — обидві плати знайдено за іменем, ключі перечитано
> - **Критерії зарахування:** API 1.46 і `4.5.3`, API 1.47 і `25.12.5`; після `save` код виходу 0 і п'ять ключів `OK`; одна помилка `INVALID NAME: d_min_roll = 20`; рівно два `FAIL`; порівняння — 4 рядки; на залізі плати знайдено за іменем, кожен ключ `CHANGES` перечитано з `OK` або поясненим `FAIL`, `diff all` відрізняється лише рядками `CHANGES`, друга плата — міняється лише `craft_name`; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** відповідь `get` розібрано без якоря — збігся `align_board_roll`; на порту 5761 відповів SITL, що лишився; після зміни номера COM-порту скрипт «загубив» дрон; бекап обірвано — читання «до `# `» спрацювало на коментарі
> - **Безпека:** пропелери зняті на весь час роботи, батарея не потрібна; переривання — плату не знайдено за 10 с після `save` (не повторювати запис, перепідключити USB, почати з бекапу) або рядок `###ERROR` у пакеті (не надсилати `save`)

Головний шлях — без плати: Betaflight 4.5.3 і 2025.12.5 збираються під Linux як SITL (програма, в якій працює справжній код прошивки), і її UART1 доступний як TCP-порт 5761. pyserial відкриває його тією самою функцією, що й USB-порт (`serial.serial_for_url("socket://127.0.0.1:5761")`), тому скрипт відрізняється від «залізного» одним рядком. `save` у SITL викликає `systemReset()`, а вона — `exit(0)` (`target/SITL/sitl.c`): перезавантаження має вигляд завершення процесу, і скрипт перезапускає його в тій самій папці, де лежить `eeprom.bin`, — точнісінько як плата завантажується зі своєї flash.

### Крок 1. Зібрати SITL двох версій
Вихідний код — теги `4.5.3` і `2025.12.5` репозиторію betaflight/betaflight. Makefile вимагає `arm-none-eabi-gcc` навіть для SITL (`mk/tools.mk:266`); офіційний шлях — `make arm_sdk_install`. Для SITL крос-компілятор насправді не використовується, тому досить підставити системний gcc під очікуваними іменами; 2025.12 ще вимагає папку `src/config` (її заповнює `make configs` клоном betaflight/config; для SITL досить порожньої `src/config/configs` — висновок із `mk/config.mk`). Збирання тривало 12 с і 8 с.

```bash
mkdir -p fakesdk/bin && for t in gcc g++ gdb objcopy objdump readelf size; do
  ln -sf /usr/bin/$t fakesdk/bin/arm-none-eabi-$t; done
(cd bf453 && make TARGET=SITL ARM_SDK_DIR=$PWD/../fakesdk -j8)      # -> obj/main/betaflight_SITL.elf
(cd bf2025 && mkdir -p src/config/configs && make SITL ARM_SDK_DIR=$PWD/../fakesdk -j8)
                                                                     # -> obj/betaflight_2025.12.5_SITL
```

**Що потрібно і де запускати.** Linux або WSL з `git`, `make` і `gcc`. Зроби теку, наприклад `bf-lab`, і отримай у неї обидві версії: `git clone --depth 1 --branch 4.5.3 https://github.com/betaflight/betaflight.git bf453` і `git clone --depth 1 --branch 2025.12.5 https://github.com/betaflight/betaflight.git bf2025`. Виконуй блок із `bf-lab`: перші два рядки роблять теку `fakesdk` із посиланнями, які мають імена ARM-компілятора, а ведуть на системні інструменти, потім збирається кожна версія. Результат — прошивка у вигляді звичайної програми Linux, і дві версії кладуть її в різні місця: `bf453/obj/main/betaflight_SITL.elf` і `bf2025/obj/betaflight_2025.12.5_SITL`, як показують коментарі в блоці (2025.12 ще потрібна порожня тека `src/config/configs`, яку блок створює). Кроку 2 потрібні обидва шляхи.

### Крок 2. Лабораторний скрипт
Скрипт робить шість кроків:
1. розпізнавання через MSP
2. пакет `set` і `save` на 4.5.3
3. пошук за `MSP_NAME` після «перезавантаження», перечитування кожного ключа і вивантаження `diff all`
4. вставлення цього `diff all` у 2025.12.5 як є
5. «перенесення» перейменуванням `d_min_roll → d_max_roll`, `save noreboot`, перечитування, неінтерактивний запит STX/ETX
6. порівняння двох `diff all` за ключами
Запуск: `python3 -I bf_cli_lab.py <SITL 4.5.3> <SITL 2025.12.5> work`; порт 5761 має бути вільний — скрипт перевіряє це сам, інакше відповів би чужий SITL (так і сталося під час першого прогону: процес 2025.12, що лишився, відповідав замість свіжого 4.5.3).

```python
"""Betaflight CLI + MSP automation lab on SITL (4.5.3 and 2025.12.5).

The same functions work on a real FC over USB: replace open_port() with
serial.Serial("/dev/ttyACM0", 115200, timeout=0.2) (Windows: "COM8").
Usage: python3 bf_cli_lab.py <sitl-4.5.3> <sitl-2025.12.5> <workdir>
"""
import os, re, socket, subprocess, sys, time
import serial  # pyserial 3.5

PROMPT = b"\r\n# "
ERR = re.compile(r"###ERROR IN (\w+): (.*?)###")


def open_port(url="socket://127.0.0.1:5761", tries=50):
    for _ in range(tries):               # SITL needs ~0.5 s to bind its TCP "UART1"
        try:
            return serial.serial_for_url(url, timeout=0.2)
        except (serial.SerialException, OSError):
            time.sleep(0.1)
    raise RuntimeError("port did not open")


def msp(port, cmd, payload=b""):
    """MSP v1: '$M<' size cmd payload xor; reply '$M>' (or '$M!' = unsupported)."""
    body = bytes([len(payload), cmd]) + payload
    ck = 0
    for b in body:
        ck ^= b
    port.reset_input_buffer()
    port.write(b"$M<" + body + bytes([ck]))
    buf, t_end = b"", time.time() + 1.0
    while time.time() < t_end:
        buf += port.read(256)
        i = buf.find(b"$M")
        if i >= 0 and len(buf) >= i + 6 and len(buf) >= i + 6 + buf[i + 3]:
            n = buf[i + 3]
            if buf[i + 2:i + 3] != b">":
                raise IOError(f"MSP {cmd}: error reply")
            ck = 0
            for b in buf[i + 3:i + 5 + n]:
                ck ^= b
            if ck != buf[i + 5 + n]:
                raise IOError(f"MSP {cmd}: bad checksum")
            return buf[i + 5:i + 5 + n]
    raise TimeoutError(f"MSP {cmd}: no reply")


def identify(port):
    api = msp(port, 1)            # MSP_API_VERSION: protocol, major, minor
    variant = msp(port, 2)        # MSP_FC_VARIANT: 'BTFL'
    ver = msp(port, 3)            # MSP_FC_VERSION: 4.5.3 or 25.12.5 (calver: year-2000)
    name = msp(port, 10)          # MSP_NAME: craft_name
    uid = msp(port, 160)          # MSP_UID: 3 x uint32 MCU unique id
    return {"api": f"{api[1]}.{api[2]}", "variant": variant.decode(),
            "version": ".".join(str(x) for x in ver[:3]),
            "name": name.decode(errors="replace"), "uid": uid.hex()}


def read_prompt(port, timeout=8.0, quiet=0.3):
    """Read until the CLI prompt AND then `quiet` s of silence: comment lines of
    `diff` ('\\r\\n# version') look exactly like the prompt at a chunk boundary."""
    buf, t_end = b"", time.time() + timeout
    while time.time() < t_end:
        chunk = port.read(4096)
        buf += chunk
        if buf.endswith(PROMPT) and not chunk:
            t_quiet = time.time() + quiet
            while time.time() < t_quiet and not (chunk := port.read(4096)):
                pass
            if not chunk:
                return buf.decode(errors="replace")
            buf += chunk
    raise TimeoutError(f"no prompt after {len(buf)} bytes")


def cli_enter(port):
    port.write(b"#")              # non-MSP '#', handled after 100 ms idle; ignored while ARMED
    return read_prompt(port)


def cli(port, cmd, timeout=8.0):
    port.write(cmd.encode() + b"\n")
    out = read_prompt(port, timeout)
    lines = out.replace("\r", "").split("\n")[1:-1]  # drop echo and prompt
    return "\n".join(lines).strip("\n"), ERR.findall(out)


def get(port, key):
    """`get` is a substring search: `get d_roll` also prints align_board_roll."""
    out, _ = cli(port, f"get {key}")
    return re.search(rf"^{re.escape(key)} = (.*)$", out, re.M)[1].strip()


def start_sitl(binary, workdir):
    with socket.socket() as s:            # a leftover SITL would answer instead of ours
        if s.connect_ex(("127.0.0.1", 5761)) == 0:
            sys.exit("port 5761 busy: another SITL is running")
    os.makedirs(workdir, exist_ok=True)
    PROCS.append(subprocess.Popen([binary], cwd=workdir, stdout=subprocess.DEVNULL,
                                  stderr=subprocess.DEVNULL))
    return PROCS[-1]


def wait_reboot(port, proc):
    """On SITL `save` = systemReset() = exit(0); on a real FC the USB device re-enumerates."""
    try:
        while port.read(4096):
            pass
    except (serial.SerialException, OSError):
        pass
    port.close()
    return proc.wait(timeout=5)


def parse_diff(text):
    """`diff all` -> {(context, key): value}; context = master / profile N / rateprofile N."""
    ctx, out = "master", {}
    for line in text.replace("\r", "").split("\n"):
        line = line.strip()
        if m := re.match(r"(profile|rateprofile) (\d)$", line):
            ctx = f"{m[1]} {m[2]}"
        elif m := re.match(r"set (\S+) = (.*)$", line):
            out[(ctx, m[1])] = m[2]
        elif line and not line.startswith("#") and line.split()[0] in (
                "feature", "serial", "aux", "resource", "beacon", "map", "led", "vtxtable"):
            out[(ctx, line)] = "line"
    return out


CHANGES = {"craft_name": "viking", "failsafe_delay": "10",
           "failsafe_procedure": "GPS-RESCUE", "d_roll": "30", "d_min_roll": "20"}

PROCS = []


def run(bin453, bin2025, work):
    w453 = os.path.join(work, "fc453")
    print("== 1. MSP identify (no CLI, no reboot)")
    proc = start_sitl(bin453, w453)
    p = open_port()
    print("  ", identify(p))

    print("== 2. CLI: batch of set, then save")
    cli_enter(p)
    print("  ", cli(p, "batch start")[0])
    for k, v in CHANGES.items():
        print("  ", cli(p, f"set {k} = {v}")[0].splitlines()[0])
    print("  ", cli(p, "batch end")[0])
    p.write(b"save\n")
    print("   save -> FC reboots, SITL exit code", wait_reboot(p, proc))

    print("== 3. after reboot: find by MSP_NAME, re-read every key with get")
    proc = start_sitl(bin453, w453)
    p = open_port()
    print("   MSP_NAME =", identify(p)["name"])
    cli_enter(p)
    print("   raw `get d_roll`:", cli(p, "get d_roll")[0].replace("\n", " | "))
    for k, v in CHANGES.items():
        got = get(p, k)
        print(f"   {'OK  ' if got == v else 'FAIL'} {k:20s} wrote {v:10s} read {got}")
    diff453, _ = cli(p, "diff all", timeout=15)
    open(os.path.join(work, "viking_4.5.3_diff.txt"), "w").write(diff453 + "\n")
    print(f"   diff all: {len(diff453.splitlines())} lines saved")
    p.close(); proc.terminate(); proc.wait()

    print("== 4. paste the 4.5.3 diff into 2025.12.5 as is")
    proc = start_sitl(bin2025, os.path.join(work, "fc2025"))
    p = open_port()
    print("  ", identify(p))
    cli_enter(p)
    errors = []
    for line in diff453.splitlines():
        if line.strip() and not line.startswith("#") and line.strip() != "save":
            errors += cli(p, line)[1]
    for e in errors:
        print("   ERROR", e)
    print("  ", cli(p, "save noreboot")[0].replace("\n", " | "))

    print("== 5. 'port' by renaming d_min_roll -> d_max_roll, save noreboot")
    cli(p, "defaults nosave")
    ported = {("d_max_roll" if k == "d_min_roll" else k): v for k, v in CHANGES.items()}
    for k, v in ported.items():
        cli(p, f"set {k} = {v}")
    print("  ", cli(p, "save noreboot")[0])
    for k, v in ported.items():
        got = get(p, k)
        print(f"   {'OK  ' if got == v else 'FAIL'} {k:20s} wrote {v:10s} read {got}")
    diff2025, _ = cli(p, "diff all", timeout=15)
    open(os.path.join(work, "viking_2025.12.5_diff.txt"), "w").write(diff2025 + "\n")
    p.write(b"exit noreboot\n"); time.sleep(1.0)
    print("  ", p.read(4096).decode().strip().replace("\r\n", " | "),
          "| SITL alive:", proc.poll() is None, "| MSP_NAME:", identify(p)["name"])
    p.write(b"\x02get failsafe_delay\n\x03"); time.sleep(0.5)  # 2025.12: one-shot CLI, STX..ETX
    print("   STX/ETX:", p.read(4096))
    p.close(); proc.terminate(); proc.wait()

    print("== 6. semantic diff 4.5.3 -> 2025.12.5 (by key, not by text line)")
    a, b = parse_diff(diff453), parse_diff(diff2025)
    for key in sorted(set(a) | set(b)):
        if a.get(key) != b.get(key):
            print(f"   {key[0]:10s} {key[1]:20s} {a.get(key, '-'):>10s} -> {b.get(key, '-')}")


if __name__ == "__main__":
    try:
        run(*sys.argv[1:4])
    finally:
        for pr in PROCS:
            if pr.poll() is None:
                pr.terminate()
```

**Як запустити і як читати.** Збережи блок як `bf_cli_lab.py` у `bf-lab`, один раз постав pyserial (`python3 -m pip install pyserial`, у віртуальному оточенні, якщо pip відповідає `externally-managed-environment`, як у `tools-overview`) і запусти `python3 -I bf_cli_lab.py "$PWD/bf453/obj/main/betaflight_SITL.elf" "$PWD/bf2025/obj/betaflight_2025.12.5_SITL" work` з активним віртуальним оточенням (`-I` не бачить пакети, поставлені через `pip install --user`, тож поза оточенням `import serial` впаде). `$PWD` підставляє перед обома програмами повний шлях папки `bf-lab`; з коротким шляхом скрипт зупиниться з `FileNotFoundError`, бо запускає SITL з іншої папки. Сам SITL запускати не треба: скрипт запускає кожну версію, коли потрібно, у `work/fc453` і `work/fc2025`, і зберігає обидва файли `diff all` у `work`. У виводі шість розділів, по одному на крок скрипта; у рядках перечитування `OK` або `FAIL` каже, чи збіглося прочитане значення із записаним, а крок 3 нижче розбирає їх.

```text
== 1. MSP identify (no CLI, no reboot)
   {'api': '1.46', 'variant': 'BTFL', 'version': '4.5.3', 'name': '', 'uid': '000000000100000002000000'}
== 2. CLI: batch of set, then save
   Command batch started
   craft_name set to viking
   failsafe_delay set to 10
   failsafe_procedure set to GPS-RESCUE
   d_roll set to 30
   d_min_roll set to 20
   Command batch ended
   save -> FC reboots, SITL exit code 0
== 3. after reboot: find by MSP_NAME, re-read every key with get
   MSP_NAME = viking
   raw `get d_roll`: align_board_roll = 0 | Allowed range: -180 - 360 |  | d_roll = 30 | profile 0 | Allowed range: 0 - 250 | Default value: 40
   OK   craft_name           wrote viking     read viking
   OK   failsafe_delay       wrote 10         read 10
   OK   failsafe_procedure   wrote GPS-RESCUE read GPS-RESCUE
   OK   d_roll               wrote 30         read 30
   OK   d_min_roll           wrote 20         read 20
   diff all: 51 lines saved
== 4. paste the 4.5.3 diff into 2025.12.5 as is
   {'api': '1.47', 'variant': 'BTFL', 'version': '25.12.5', 'name': '', 'uid': '000000000100000002000000'}
   ERROR ('set', 'INVALID NAME: d_min_roll = 20')
   ###ERROR IN save: ERRORS WERE DETECTED - PLEASE REVIEW BEFORE CONTINUING### | ###ERROR IN save: PLEASE FIX ERRORS THEN 'SAVE'###
== 5. 'port' by renaming d_min_roll -> d_max_roll, save noreboot
   # saving
   OK   craft_name           wrote viking     read viking
   OK   failsafe_delay       wrote 10         read 10
   FAIL failsafe_procedure   wrote GPS-RESCUE read DROP
   OK   d_roll               wrote 30         read 30
   FAIL d_max_roll           wrote 20         read 0
   exit noreboot |  | # leaving CLI mode, no reboot | SITL alive: True | MSP_NAME: viking
   STX/ETX: b'\x02failsafe_delay = 10\r\nAllowed range: 1 - 200\r\nDefault value: 15\r\n\x03'
== 6. semantic diff 4.5.3 -> 2025.12.5 (by key, not by text line)
   master     failsafe_procedure   GPS-RESCUE -> -
   profile 0  d_max_roll                    - -> 0
   profile 0  d_min_roll                   20 -> -
   profile 0  d_roll                       30 -> -
```

### Крок 3. Що доводить кожен рядок виводу
- Розділ виводу 1: розпізнавання пройшло через MSP, плата не входила в CLI. Версія 4.5.3 прийшла як `4.5.3`, 2025.12.5 — як `25.12.5`: перевірка версії за першим байтом зламалася б.
- Розділи виводу 2–3: усі п'ять значень на 4.5.3 пережили `save` і завантаження — `OK`. Рядок `raw get d_roll` показує, чому розбирати відповідь треба з якорем: першим прийшов `align_board_roll = 0`.
- Розділ виводу 4: єдина помилка — `d_min_roll`, і через неї пакет не зберігся взагалі; це правильна поведінка, а не збій.
- Розділ виводу 5: після «перенесення» перейменуванням два `FAIL`: `failsafe_procedure` став `DROP` (GPS-порятунку в SITL немає, значення поза переліком — перевірка 2025.12), `d_max_roll` став 0 (менше за `d_roll`). Жодна команда не надрукувала помилки — це і є тихі виправлення. `exit noreboot` лишив SITL живим, MSP знову відповідає.
- Розділ виводу 6: порядковий `git diff` двох файлів показав би і зміну рядка версії з датою збірки; порівняння за ключами показує чотири справжні зміни змісту, зокрема зникнення `d_roll = 30` з diff 2025.12 — там 30 уже типове значення.

{{diagram:bf-cli-apply-verify|Скрипт правки: бекап, set і save, пошук порту заново після перезавантаження, get за кожним ключем і другий бекап — git diff має показати рівно рядки CHANGES.}}

### Крок 4. Зберігати конфіги як код
1. Папка на кожен дрон, усередині `configs/` і `logs/`.
2. Ім'я файлу: `<дрон>_<плата>_<РРРР-ММ-ДД>_diff.txt` — сортування за іменем = сортування за датою.
3. Перед змінами — бекап, після — новий `diff all` (`viking_after_diff.txt`, тією самою командою, що й бекап); порівнювати їх звичайним `git diff`. Саме `diff all`, а не просто `diff`: простий `diff` зберігає лише поточний PID- і рейт-профіль, решта три пари профілів у бекап не потраплять.
4. Рядок `# Betaflight / … <дата збірки>` перед комітом лиши, але порівнюй файли за ключами (`parse_diff` зі скрипта): дата збірки міняється після кожного перепрошивання і в порядковому diff має вигляд зміни конфігу.

### Перехід на реальне залізо
Пропелери зняті на весь час роботи; батарея не потрібна — USB живить FC, і ESC без силового живлення не крутять мотори. Підключи через USB дві плати, закрий Configurator (він тримає порт і засипає його MSP-трафіком). Порти на реальній машині — `/dev/ttyACM*` або `COM*`; пошук за `MSP_NAME` — той самий `identify()` з лабораторного скрипта, тільки за списком портів `list_ports.comports()`. Перевірено на SITL з одним мертвим і одним живим портом:

```python
"""Find an FC by craft_name over MSP: no CLI, no reboot, no arming lock. Usage: find_craft.py NAME [port ...]"""
import sys
import serial
from serial.tools import list_ports
from bf_cli_lab import identify   # msp() + MSP_API_VERSION/FC_VARIANT/FC_VERSION/NAME/UID from the lab


def find_craft(name, ports=None):
    ports = ports or [p.device for p in list_ports.comports()]   # /dev/ttyACM*, COM*
    for dev in ports:
        try:
            with serial.serial_for_url(dev, baudrate=115200, timeout=0.2) as p:
                info = identify(p)
        except (serial.SerialException, OSError, TimeoutError) as e:
            print(f"  {dev}: no MSP ({type(e).__name__})")
            continue
        print(f"  {dev}: {info['variant']} {info['version']} name={info['name']!r} uid={info['uid']}")
        if info["name"] == name:
            return dev, info
    raise RuntimeError(f"FC {name!r} not found")


if __name__ == "__main__":
    print(find_craft(sys.argv[1], sys.argv[2:] or None))
# python3 find_craft.py viking socket://127.0.0.1:5768 socket://127.0.0.1:5761   (SITL 2025.12.5 running)
#   socket://127.0.0.1:5768: no MSP (SerialException)
#   socket://127.0.0.1:5761: BTFL 25.12.5 name='viking' uid=000000000100000002000000
# ('socket://127.0.0.1:5761', {'api': '1.47', 'variant': 'BTFL', 'version': '25.12.5', 'name': 'viking', 'uid': '000000000100000002000000'})
```

Потім на кожній платі:
1. бекап `diff all`
2. пакет `set` із `CHANGES`
3. `save`
4. пошук порту заново (на Windows номер COM може змінитися; чекай до 10 с у циклі — орієнтир курсу)
5. перечитування кожного ключа
Перервати: плата не знайшлася за 10 с після `save` — не повторювати запис, перепідключити USB і почати з бекапу; будь-який рядок `###ERROR` у пакеті — не слати `save`. Критерії на залізі:
- обидві плати знайдено за іменем без входу в CLI
- після `save` кожен ключ із `CHANGES` перечитано зі статусом `OK` або поясненим `FAIL` (виправлення прошивкою, яке ти можеш назвати за таблицею вище)
- `diff all` до і після різниться рівно рядками з `CHANGES` і нічим більше
- прогін на другій платі йде без правки коду — міняється лише `craft_name` в аргументах

Самоперевірка: лабораторну виконано, коли на SITL:
- обидві версії зібрано і вони відповідають через MSP: 4.5.3 — API 1.46 і версія `4.5.3`, 2025.12.5 — API 1.47 і версія `25.12.5`
- після `save` на 4.5.3 процес завершується з кодом 0, а після перезапуску всі п'ять ключів — `OK`
- вставлення `diff all` 4.5.3 у 2025.12.5 дає рівно одну помилку `INVALID NAME: d_min_roll = 20` і відмову `save`
- після перейменування рівно два `FAIL` — `failsafe_procedure → DROP` і `d_max_roll → 0`
- запит STX/ETX повертає `failsafe_delay = 10`, обрамлений байтами `\x02` і `\x03`
- порівняння за ключами виводить 4 рядки
На залізі — критерії з розділу «Перехід на реальне залізо».

**Еталон для самоперевірки.** Правильний вивід збігається з наведеним вище, крім дати збірки в рядку версії й хешу коміту. Типові хибні:
1. у розділі виводу 3 `FAIL d_roll … read 0` — відповідь `get` розібрано без якоря, збігся рядок `align_board_roll`
2. розділ виводу 1 одразу показує `25.12.5` і `name: viking` — на порту 5761 відповів SITL 2025.12, що лишився з минулого запуску, а свій не зміг зайняти порт
3. скрипт зависає після `exit noreboot` — після виходу з CLI запрошення немає, читати треба за таймаутом, а не до `# `
4. на 4.5.3 немає жодного `FAIL`, а ти чекав виправлення failsafe — у 4.5.3 немає перевірки «значення поза переліком → DROP», а правило «GPS-RESCUE без feature GPS» у SITL не зібрано (GPS у SITL немає); на польотній платі з GPS-збіркою воно спрацює.

## diagnostics
- **Симптом:** скрипт «загубив» дрон після save
  - Можлива причина: після перезавантаження COM-порт дістав інший номер.
  - Що зробити: шукати порт заново за `craft_name` через `MSP_NAME`, а не за номером.
- **Симптом:** записане значення після перезавантаження інше
  - Можлива причина: Betaflight скоригував несумісну комбінацію у `validateAndFixConfig` (`d_max` < D, GPS-RESCUE без GPS, bidir без DShot).
  - Що зробити: перечитати пов'язані параметри, звірити з таблицею виправлень вище і з документацією плати та прошивки.
- **Симптом:** після вставлення diff частина рядків дала помилки `INVALID NAME`
  - Можлива причина: diff від іншої версії прошивки.
  - Що зробити: переносити налаштування за розділами, перевіряючи імена параметрів у `help` поточної версії.
  - Наслідки: якщо пакет було відкрито `batch start`, перший `save` відмовить і нічого не збережеться (у RAM зміни лишаються до перезавантаження; повторний `save` їх збереже); без пакета застосується все, крім помилкових рядків.
- **Симптом:** два дрони відгукуються на один `craft_name`
  - Можлива причина: однакові імена (клон конфігу).
  - Що зробити: одразу перейменувати, `set craft_name = ...` + `save`; зберігати поряд з іменем `MSP_UID`.
- **Симптом:** `save noreboot` перезавантажив плату
  - Можлива причина: прошивка 4.5.3 або старіша: аргумент не читається.
  - Що зробити: визначити версію через MSP до запису і на 4.5.3 завжди чекати перезавантаження.
- **Симптом:** після `exit noreboot` апарат не армиться
  - Можлива причина: 2025.12 лишає прапорець заборони арму `CLI` до перезавантаження.
  - Що видно в лозі: `status` → `Arming disable flags: CLI`.
  - Що зробити: перезавантажити плату перед польотом; для читання значень використовувати MSP або STX/ETX.
- **Симптом:** бекап `diff all` обривається на середині
  - Можлива причина: читання «до `# `» спрацювало на рядку-коментарі `# master` на межі шматка даних; або фіксований таймаут менший за час виводу на великому конфігу F7/H7.
  - Що зробити: кінець виводу — запрошення і 0.3 с тиші; перевіряти, що файл закінчується рядком `save`.

## references
- Betaflight — source code: src/main/cli/cli.c, msp/msp_serial.c, msp/msp.c, config/config.c (теги 4.5.3, 2025.12.5) | https://github.com/betaflight/betaflight | primary | A
- Betaflight CLI — Documentation | https://betaflight.com/docs/wiki/guides/current/Cli | primary | A
- pySerial — Documentation (serial_for_url, socket://) | https://pyserial.readthedocs.io/en/latest/ | primary | A

## checklist
- У кожного дрона унікальний `craft_name`, поряд записано `MSP_UID`
- Скрипт шукає порт за `MSP_NAME`, а не за номером COM і не входом у CLI
- Перед змінами зберігається `diff all` з датою в імені
- Після `save` скрипт заново знаходить порт і перечитує значення `get` з якорем `^ім'я = `
- `save noreboot` на 4.5.3 вважається перезавантаженням
- Помилки `###ERROR` у пакеті зупиняють `save`
- diff між різними версіями прошивки не вставляється порядково

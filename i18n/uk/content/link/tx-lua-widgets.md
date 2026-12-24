---
id: tx-lua-widgets
title: "Lua-віджети EdgeTX: свій екран телеметрії"
level: L2
readingTime: 45 хв
firmware: EdgeTX 2.12 (звірено з 2.12.5) · ExpressLRS 4.1 · Lua 5.3.6
status: published
added: 2026-11-25
tags:
  - EdgeTX
  - Lua
  - telemetry
  - CRSF
  - пульт
related:
  - link-edgetx
  - link-elrs
  - link-protocols
  - link-telemetry-radios
next:
  - ops-field
source: i18n/en/content/link/tx-lua-widgets.md
source_hash: 1c6e53354902
---

## summary
Стандартні віджети кольорового пульта показують по одному числу. Свій Lua-віджет збирає на одному екрані те, що потрібно саме тобі в полі: якість зв'язку з кольором, батарею з перерахунком на банку, режим польотного контролера й останні значення після обриву. Модуль розбирає за вихідним кодом EdgeTX 2.12.5 п'ять типів Lua-скриптів і де кожен лежить на SD-карті, будову віджета (`create`, `update`, `refresh`, `background`, `useLvgl`), коли пульт викликає кожну функцію, опції, малювання на кольоровому екрані, читання сенсорів CRSF/ELRS, швидкодію й налагодження. Лабораторна — віджет LinkBox цілком: код, перевірка синтаксису `luac` і тестовий стенд на настільному Lua 5.3, який підміняє `lcd` і телеметрію підставними функціями (stubs) і проганяє політ з обривом зв'язку. Залізо не потрібне; встановлення на TX16S або TX15 — наприкінці, за бажанням.

## theory
### П'ять типів скриптів і де вони лежать
В EdgeTX Lua — це мова розширень: прошивка дає скрипту функції (`getValue`, `lcd.drawText`, `playFile`…) і викликає його у своєму циклі. Тип скрипта визначається папкою на SD-карті й тим, хто його запускає (шляхи — `radio/src/sdcard.h`, завантаження — `radio/src/lua/interface.cpp` і `widgets.cpp`):

| Тип | Папка | Хто запускає | Пульти | Обмеження (2.12.5) |
|---|---|---|---|---|
| Widget | `/WIDGETS/<ім'я>/main.lua` | екран: віджет ставлять у зону | лише кольорові | ім'я папки до 13 символів; до 50 опцій; ~20 000 інструкцій на виклик |
| Telemetry | `/SCRIPTS/TELEMETRY/<ім'я>.lua` | екран телеметрії моделі (Display) | лише монохромні | ім'я файлу до 6 символів, екранів до 4 |
| Function | `/SCRIPTS/FUNCTIONS/<ім'я>.lua` | Special function `Lua Script` за тумблером | усі | ім'я до 8 символів |
| Mix | `/SCRIPTS/MIXES/<ім'я>.lua` | Model → Mixer Scripts, виходи — джерела міксів | усі, де зібрано з `LUA_MIXER` | ім'я до 6 символів; до 6 входів і 6 виходів |
| Tool | `/SCRIPTS/TOOLS/` (файл або папка з `main.lua`) | вручну з меню Tools / Apps | усі | один за раз, на весь екран |

Пояснення до таблиці. Telemetry-скрипти завантажуються лише у збірках `PCBTARANIS`, тобто на монохромних пультах (`interface.cpp:706–729`); на TX16S їхніх екранів немає взагалі — те саме завдання розв'язують віджети. Довжини імен — з `dataconstants.h`: `LEN_SCRIPT_FILENAME 6` для mix і telemetry, `LEN_FUNCTION_NAME 8` для function (ім'я зберігається в моделі без `.lua`). Опцію збирання `LUA_MIXER` у 2.12.5 типово ввімкнено (`radio/src/CMakeLists.txt:56`) і в усіх цілях залишено `ON`; без неї зникають лише mix-скрипти. Є й шостий, рідкісний тип — `/SCRIPTS/RGBLED` для пультів з RGB-підсвічуванням, його запускає Special function `RGB LED`. Постійних скриптів одночасно може бути дев'ять на кольоровому пульті (mix + function + RGB LED) і сім на монохромному (mix + function + telemetry) — `MAX_SCRIPTS`; наступний дає «Too many Lua scripts». Віджети в цей рахунок не входять: у них своє Lua-середовище. Папка віджета — не довша за 13 символів: буфер шляху `LEN_FILE_PATH_MAX + 6 + 5 + 1` (`widgets.cpp:46–48, 187, 203`), довшу папку пульт мовчки пропускає.

{{diagram:edgetx-lua-script-types|Вибір типу вирішує задача: екран на кольоровому пульті — лише віджет, на монохромному — telemetry-скрипт; дія за тумблером — function, розрахунок каналу — mix.}}

Головне правило вибору: **mix-скрипт не для основних каналів.** Якщо він упав із помилкою, усі рядки міксів із його виходами вимикаються (`mixer.cpp:899–906`), і канал втрачає це джерело просто в польоті. Екран, озвучення й логіка тривог — у віджеті або function-скрипті, керування — у звичайних міксах.

### Анатомія віджета
Віджет — файл `main.lua`, який під час виконання **повертає таблицю**. Під час старту пульт перебирає папки в `/WIDGETS`, виконує кожен `main.lua` і читає ключі таблиці (`widgets.cpp:101–153`):

| Ключ | Обов'язковий | Коли викликається | Аргументи → що повернути |
|---|---|---|---|
| `name` | так | — | рядок у списку віджетів |
| `options` | так (досить `{}`) | читається під час старту | таблиця опцій, див. нижче |
| `create` | так | віджет поставлено в зону або завантажено модель | `(zone, options, path)` → об'єкт віджета (зазвичай таблиця) |
| `update` | ні | змінено опції або розмір зони | `(widget, options)` |
| `refresh` | ні (без неї віджет порожній) | зону видно: кожен цикл меню | `(widget, event, touchState)` |
| `background` | ні | зону **не** видно: кожен цикл меню | `(widget)` |
| `translate` | ні | під час старту | `(name, lang)` → підпис опції мовою пульта |
| `useLvgl` | ні | під час старту | `true` — малювати через `lvgl.*`, див. нижче |

Пастка в реєстрації: фабрика віджета створюється, лише якщо є `name` і `create` (`widgets.cpp:146–148`) **і** таблиця `options` — без неї `parseOptionDefinitions` повертає `NULL` (`lua_widget_factory.cpp:276–280`), і віджета просто немає в списку. Повідомлення про помилку при цьому немає.

Таблиця `zone` у 2.12 відносна: `x = 0`, `y = 0`, `w`, `h` — розмір зони, `xabs`, `yabs` — її положення на екрані (`lua_widget_factory.cpp:81–86`). Малювати треба від `zone.x, zone.y`, а розмір не хардкодити: той самий віджет ставлять і в повноекранну зону, і у вузьку клітинку верхньої панелі. Третій аргумент `create` — шлях до папки віджета (`/WIDGETS/LinkBox/`), зручно для картинок поруч із кодом.

### Опції
Кожна опція — таблиця `{ ім'я, тип, типове значення, мін, макс }`; у деяких типів четверте й п'яте поля означають інше: у `CHOICE` четверте — список рядків, у `FILE` — папка. Значення опцій зберігаються в моделі **за номером**, а не за ім'ям, тому вставлення нової опції в середину списку зсуне збережені значення в усіх, хто вже поставив віджет. Нові опції додавай у кінець.

| Константа | Що вибирає користувач | Поля 3–5 | Типові значення, якщо не задано |
|---|---|---|---|
| `VALUE` | ціле число | типове значення, мін, макс | мін −100, макс 100 |
| `SOURCE` | джерело (стік, сенсор, канал) | типове значення (ім'я або номер) | — |
| `BOOL` | увімк./вимк. | типово 0/1 | 0 |
| `STRING` | рядок | типове значення | до 255 символів (`textedit.h:61`) |
| `COLOR` | колір | типове значення (`WHITE`, `lcd.RGB(…)`) | — |
| `TIMER` | таймер 1–3 | типово 0–2 | 0…`MAX_TIMERS−1` |
| `SWITCH` | тумблер або LS | типове значення, мін, макс | увесь діапазон |
| `TEXT_SIZE`, `ALIGNMENT` | розмір шрифту, вирівнювання | типове значення | — |
| `SLIDER` | повзунок | типове значення, мін, макс | 0…9 |
| `CHOICE` | один пункт списку | типове значення, список рядків | — |
| `FILE` | файл | типове значення, папка для вибору | — |

Опцій не більше 50 (`MAX_WIDGET_OPTIONS`, зайві відкидаються). В OpenTX і ранніх EdgeTX рядкові опції були обмежені 8 символами, у 2.12 — 255; якщо пишеш віджет для старих пультів, тримай рядки короткими.

### Коли викликаються refresh і background
Цикл меню EdgeTX повторюється кожні 50 мс (`tasks.cpp:51`, `MENU_TASK_PERIOD`), тобто приблизно 20 разів на секунду. На кожному кроці `WidgetsContainer::refreshWidgets` вирішує для кожної зони: видно — перемалювати (через перемальовування викликається `refresh`), не видно — викликати `background` (`widgets_container.cpp:86–98`). Звідси три наслідки.

- **`background` не викликається, доки віджет на екрані.** Якщо тривога чи підрахунок мінімуму живе лише в `background`, на видимому екрані він мовчить. Спільну роботу (опитування сенсорів) виносять у функцію і викликають з обох.
- **Малювати можна лише в `refresh`.** Буфер екрана передається Lua лише на час `refresh` (`lua_widget.cpp:525–536`); `lcd.*` у `background` або `create` нічого не роблять.
- **`event` — число лише в повноекранному режимі (0, якщо події немає); `touchState` — лише за дотику в повноекранному режимі й лише на сенсорних пультах** (`lua_widget.cpp:512–522`). У звичайній зоні обидва `nil`, натискання забирає інтерфейс пульта. Константи дотиків (`EVT_TOUCH_*`) визначено лише на пультах із сенсорним екраном (`api_general.cpp:3387–3392`), на решті вони `nil` — порівняння `event == EVT_TOUCH_TAP` у звичайній зоні дає `nil == nil`, тобто істину; тому спершу перевіряють `event`. У повноекранному приходять `EVT_VIRTUAL_ENTER`, `EVT_VIRTUAL_EXIT`, дотики `EVT_TOUCH_FIRST`, `EVT_TOUCH_BREAK`, `EVT_TOUCH_TAP`, `EVT_TOUCH_SLIDE`; `touchState` — таблиця з `x`, `y`, `tapCount`, а під час ковзання ще `slideX`, `slideY`, `swipeLeft`…

**Бюджет часу.** Перед кожним викликом віджета ставиться лічильник: хук спрацьовує кожні 200 інструкцій віртуальної машини Lua, і на 101-му спрацюванні (близько 20 000 інструкцій) викликається `luaL_error("CPU limit")` (`widgets.cpp:37, 51–71`). У налагоджувальних (DEBUG) збірках, зокрема в деяких симуляторах, ліміт лише друкується в налагоджувальний вивід і не зупиняє віджета (`widgets.cpp:54–65`) — не вважай відсутність помилки там доказом. Будь-яка помилка в `create`, `update`, `refresh` або `background` вимикає цей екземпляр віджета: у зоні з'являється текст `ERROR in refresh(): …` дрібним шрифтом кольору попередження (`lua_widget.cpp:455–501`), і його більше не викликають, доки віджет не створять заново (зміна моделі, редагування екрана, перезавантаження).

{{diagram:edgetx-widget-lifecycle|Малює лише refresh, і лише поки зону видно; background працює замість нього, update приходить у разі зміни опцій або зони, а помилка в будь-якій функції чи ліміт інструкцій вимикають екземпляр віджета, доки його не створять заново.}}

### useLvgl: інший спосіб малювати
Інтерфейс кольорових пультів побудовано на графічній бібліотеці LVGL. З EdgeTX 2.11.0 віджет може оголосити `useLvgl = true` і замість малювання пікселів кожен кадр один раз створити об'єкти:
- `lvgl.label`
- `lvgl.rectangle`
- `lvgl.arc`
- `lvgl.image`
- кнопки й поля введення
- або все одразу через `lvgl.build{…}`
Що змінюється за кодом (`lua_widget.cpp:259–264, 294–323`):

- `update` викликається одразу після `create` — там і будують інтерфейс;
- `refresh` викликається з порожнім буфером: `lcd.*` у ньому мовчки нічого не малюють, лишається тільки логіка;
- властивості об'єктів можна задати функціями (`text = function() return … end`), їх пульт перераховує після кожного `refresh`;
- у повноекранному режимі доступні справжні кнопки й поля введення з фокусом і прокручуванням.

Для приладової панелі з чисел, як LinkBox, вистачає `lcd.*`: простіше налагоджувати й переносити на старі версії. LVGL потрібен для інтерактивного повноекранного застосунку з кнопками.

### Малювання на кольоровому екрані
| Функція | Аргументи | Примітки |
|---|---|---|
| `lcd.drawText` | `x, y, text [, flags [, inversColor]]` | `RIGHT`, `CENTER`, `VCENTER`, `INVERS`, `BLINK`, `SHADOWED` |
| `lcd.drawNumber` | `x, y, value [, flags]` | `value` — **ціле**; дріб — через `PREC1` / `PREC2` |
| `lcd.sizeText` | `text [, flags]` → `w, h` | для вирівнювання власноруч |
| `lcd.drawFilledRectangle` | `x, y, w, h [, flags [, opacity]]` | прозорість: 0 — непрозоро, 15 — повністю прозоро |
| `lcd.drawRectangle`, `lcd.drawLine`, `lcd.drawGauge` | — | рамки, лінії, шкали |
| `Bitmap.open` + `lcd.drawBitmap` | `bmp, x, y [, scale %]` | картинку відкривати один раз у `create`, не в `refresh` |
| `lcd.RGB` | `r, g, b` або `0xRRGGBB` | повертає прапорець кольору |

Прапорці складаються побітово (`DBLSIZE | RED`; у Lua 5.3 оператор `|` є, у старих прикладах трапляється `+`). Розміри шрифту: `TINSIZE`, `SMLSIZE`, `STDSIZE` (типово), `MIDSIZE`, `DBLSIZE`, `XLSIZE`, `XXLSIZE`; `BOLD`. Кольори: константи `WHITE`, `BLACK`, `RED`, `GREEN`, `YELLOW`, `ORANGE`, `GREY`… і кольори теми `COLOR_THEME_PRIMARY1`, `COLOR_THEME_WARNING` — з ними віджет не загубиться на світлій темі (`api_colorlcd.cpp:1422–1455`).

Дві пастки чисел. EdgeTX зібрано з `LUA_32BITS` (`luaconf.h:64`): цілі 32-бітні, дроби одинарної точності. `lcd.drawNumber(x, y, 16.4)` і `string.format("%d", 16.4)` падають із «number has no integer representation» — напругу виводь через `string.format("%.1f", v)` або як ціле в десятих із `PREC1`. Шрифт кольорового пульта вибирається під час збирання за мовою інтерфейсу (`gui/colorlcd/lv_conf.h:452–454`). В англійському шрифті `lv_font_en_STD` кирилиці немає (лише латиниця й кілька символів), симулятор Companion завжди використовує його (`lv_conf.h:472–475`); у російську збірку потрапляють лише літери, що трапляються в перекладі, а `XLSIZE` і `XXLSIZE` навіть там без кирилиці (`fonts/lvgl/make_fonts.sh:67–68, 323–335`). Написи на екрані пиши латиницею.

### Читання телеметрії
| Функція | Повертає | Без телеметрії |
|---|---|---|
| `getValue(name або id)` | число, рядок (`FM`), таблицю (`GPS`) | **0** для всіх сенсорів (`api_general.cpp:345`) |
| `getSourceValue(name або id)` | `value, isCurrent, isFresh` | останнє значення й `isCurrent = false`; `nil`, якщо сенсор жодного разу не приходив |
| `getFieldInfo(name)` | `{ id, name, desc, unit }` | `nil`, доки сенсор не виявлено |
| `getRSSI()` | для CRSF — згладжений `RQly` (не більше 99), пороги тривог | 0 |
| `model.getInfo()` | `{ name, filename, labels, … }` | — |

Як EdgeTX вирішує, що зв'язку немає. Для CRSF потік вважається живим, доки `RQly` більший за нуль, і ще 1 с після останнього пакета (`TELEMETRY_TIMEOUT10ms = 100`, `telemetry.h:46`; `crossfire.cpp:302–313`). Щойно потік зник, усі сенсори позначаються застарілими (`telemetry.cpp:405–413`): `getValue` починає віддавати 0, а `getSourceValue` — останнє значення з `isCurrent = false`. На цьому й будується «останнє відоме»: напруга й режим у момент обриву — підказка, де й чому апарат упав.

Ім'я сенсора — до 4 символів (`TELEM_LABEL_LEN 4`), і це ім'я зі списку телеметрії моделі: якщо користувач перейменував `RxBt` на `Batt`, `getValue("RxBt")` поверне 0. Сенсори CRSF/ELRS, які з'являються після `Discover new` (`telemetry/crossfire.cpp:44–80`, імена — `translations/untranslated.h:116–227`):

| Сенсор | Одиниця, точність | Що поверне Lua | Звідки |
|---|---|---|---|
| `1RSS`, `2RSS` | дБм, ціле | −63 | приймач |
| `RQly` | %, ціле | 0–100 | приймач |
| `RSNR` | дБ, ціле | 9 | приймач |
| `ANT` | — | ELRS: 1 або 2 (до номера додається 1); TBS Crossfire: 0 або 1 | приймач |
| `RFMD` | — | номер режиму | приймач |
| `TPWR` | мВт | 0, 10, 25, 50, 100, 250, 500, 1000, 2000 (у Crossfire буває другий `TPWR` у дБм із кадрів LINK_TX) | модуль пульта |
| `TRSS`, `TQly`, `TSNR` | дБм, %, дБ | зворотний канал | модуль пульта |
| `RxBt` | В, 0.1 | 16.4 (дріб); Betaflight надсилає з кроком 0.1 В | польотний контролер |
| `Curr` | А, 0.1 | 12.3 | польотний контролер |
| `Capa`, `Bat%` | мА·год, % | цілі | польотний контролер |
| `FM` | текст | Betaflight: `"ACRO"`, `"ANGL"`, `"!FS!"`; до арму із суфіксом `*` (готовий), `!` (арм заборонено), `?` — наприклад `"ANGL*"` | польотний контролер |
| `GPS` | координати | таблиця `{lat, lon}` | польотний контролер |
| `GSpd`, `Hdg`, `GAlt`, `Sats`, `Alt`, `VSpd` | км/год, °, м, шт., м, м/с | числа | польотний контролер |

Що означає кожен сенсор і які пороги ставлять — у розділі про телеметрію CRSF модуля `link-edgetx`; як часто приходять пакети — у `link-elrs`.

{{lesson:link-edgetx|Таблиця сенсорів CRSF із порогами, логічні перемикачі й голосові тривоги — те, що віджет лише показує, а пульт озвучує.}}

{{lesson:link-elrs|Packet rate і telemetry ratio задають, як часто приходять слоти телеметрії: за 250 Гц і 1:64 — раз на 256 мс; кожен окремий сенсор оновлюється не частіше.}}

### Швидкодія
- **Шукай сенсор за ім'ям один раз.** `getValue("RQly")` щоразу перебирає список сенсорів за рядком; `getFieldInfo` дає числовий `id`, за ним читання швидше (так сказано й в описі API). Але `getFieldInfo` поверне `nil`, доки сенсори не виявлено, тому пошук повторюють раз на секунду, доки не знайдуться.
- **Не створюй таблиць у `refresh`.** Кожна `{}` — робота збирача сміття на пульті із сотнями кілобайтів пам'яті. Об'єкт віджета, списки й картинки створюються в `create`.
- **Числа змінюються рідше, ніж кадри.** За 250 Гц і 1:64 слот телеметрії — раз на 256 мс, `refresh` — раз на 50 мс: із п'яти кадрів чотири малюють ті самі числа, а `RQly` і сенсори польотного контролера оновлюються ще рідше — пакети статистики лінку (LINK) і даних (DATA) ділять ті самі слоти (`link-elrs`).
- **Міряй, а не вгадуй.** Код LinkBox на тестовому стенді витрачає до 393 інструкцій на виклик `refresh` — 2 % ліміту. Стенд рахує лише інструкції `main.lua`: `lcd.*` і `getSourceValue` на пульті — функції на C, хук їх не рахує. Запас потрібен: той самий код на пульті ділить процесор із мікшером та інтерфейсом.

### Налагодження
- **Симулятор EdgeTX Companion.** У вікні симулятора є `Telemetry Simulator` (F4): у списку `Internal Module` вибери `CRSF / ELRS` — з'являться поля `RQly`, `1RSS`, `RSNR`, `TPWR`, `RxBt`, `Curr`, `Capa`, `Bat%`, `FM`, `GPS`; потік телеметрії вмикає прапорець `Simulate` (кнопка `Run` там — запуск GPS-треку). `Debug Output` (F6) показує вивід `print()`. `Reload Lua Scripts` (F7) перечитує лише mix-, function- і telemetry-скрипти; код віджетів читається під час старту, тому після редагування віджета симулятор закривають і відкривають знову (`simulatormainwindow.cpp:149, 306–331`, `widgets.cpp:223–257`, `telemetrysimu.ui`). SD-карту симулятора задають у налаштуваннях Companion — копіюй туди `/WIDGETS`.
- **На пульті** помилку видно просто в зоні: `ERROR in refresh(): /WIDGETS/LinkBox/main.lua:57: attempt to compare nil with number` — файл, рядок, причина. Номер рядка є під час першого запуску після редагування і в симуляторі; коли пульт вантажить скомпільований `.luac`, налагоджувальну інформацію з нього вирізано, і рядок зникає (`interface.cpp:567`) — для налагодження видали `.luac` і перезавантаж. `print()` іде в налагоджувальний вивід (`TRACE`), який у звичайній збірці не видно; на пульті налагоджуй текстом на екрані.
- **На комп'ютері** — `luac5.3 -p main.lua` (перевірка синтаксису) і тестовий стенд із підставними функціями, як у практиці. EdgeTX 2.12 використовує Lua 5.3.6 (`thirdparty/Lua/src/lua.h:19–22`) — та сама версія є в будь-якому дистрибутиві Linux, але в прошивці числа 32-бітні (цілі int32, дроби float, `luaconf.h:64, 76–85`), а на комп'ютері 64-бітні; граничні випадки округлення перевіряй із запасом.
- Пульт сам компілює `.lua` в `.luac` поруч із вихідним файлом (режим `bt` — що новіше, `lua_api.h:36–42`; симулятор використовує режим `T` і віддає перевагу `.lua`). Якщо виправив скрипт на комп'ютері, а пульт працює по-старому, перевір час файлів або видали `.luac` — і пам'ятай, що віджети перечитуються лише під час старту пульта (або після виходу з режиму USB Storage).

### Місце в системі
- **Отримує:** сенсори телеметрії CRSF від приймача й польотного контролера через модуль пульта (`link-elrs`, `link-protocols`), імена й виявлення сенсорів і логіку тривог пульта (`link-edgetx`), частоту оновлення — від packet rate і telemetry ratio ELRS.
- **Віддає:** пілотові — LQ із кольором, напругу на банку, режим польотного контролера й час від моменту обриву; процедурі пошуку апарата, що впав (`ops-field`), — останні значення на екрані.
- **Якщо помилитися тут:** неправильна кількість банок покаже 4.2 В/банку на пакеті, який насправді на 3.5 В/банку, і пілот посадить батарею в нуль (`f-power`); порожній екран через `ERROR in refresh()` пілот помітить лише в полі; mix-скрипт замість віджета в разі падіння вимкне канал керування (`link-edgetx`, Mixer Scripts).

{{lesson:tx-lua-firmware|Готові скрипти під кожну прошивку (Betaflight TX Lua, INAV Lua Telemetry, Yaapu) і рядок польотного режиму в чотирьох діалектах, з лабораторною FMcall.}}

## practice
> **Паспорт лабораторної**
> - **Мета:** зібрати Lua-віджет LinkBox для EdgeTX, перевірити синтаксис, прогнати його на тестовому стенді з 14 кадрів і звірити з екраном телеметрії на пульті
> - **Обладнання та ПЗ:** комп'ютер із Lua 5.3 (на Windows — WSL), `tools/lua/harness.lua`, за бажанням симулятор Companion; для заліза — кольоровий пульт EdgeTX 2.11 або новіший, апарат з ELRS і телеметрією
> - **Вихідні дані:** код `tools/lua/LinkBox/main.lua`; вимоги до віджета (пороги LQ 80 і 50, `RxBt` на банку, `FM`, `1RSS` / `RSNR` / `TPWR`); зона стенда 225 × 122
> - **Кроки:** 1–4 — комп'ютер (сенсори й опції, код, `luac5.3 -p`, тестовий стенд); 5 — симулятор Companion за бажанням; перехід на залізо: 1–6 — стіл, пропелери зняті
> - **Очікуваний результат:** свій `main.lua`; вивід `luac5.3 -p`; лог стенда за 14 кадрами; на залізі — звірка шести значень віджета з екраном телеметрії
> - **Критерії зарахування:** стенд проходить 14 кадрів без помилки Lua: кадр 2 — `4.10V/c 6S`, кадр 9 — `3.23V/c 4S`, кадр 13 — `per cell`; не більше 2000 інструкцій на виклик (в еталона 393); на залізі шість значень збігаються з екраном телеметрії, «зв'язок є → немає → є» як у кадрах 2, 6 і 7, у верхній панелі — компактний вигляд у два рядки; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** `getValue` без `isCurrent` — у кадрі 6 `0`; кількість банок скидається в `update` — у кадрі 9 `3S`; перевірка «≤ 4.5 В» після опції `Cells` — `0.65V/c 6S`; дріб у `drawNumber` — помилка Lua
> - **Безпека:** пропелери зняті, перевірка на столі; спершу бекап усієї SD-карти; на екрані `ERROR in …` або пульт повільно реагує — видалити папку `LinkBox` і повернути бекап

Лабораторна без заліза: зібрати віджет LinkBox, перевірити синтаксис і прогнати його на тестовому стенді. Потрібен комп'ютер із Lua 5.3 (`apt install lua5.3` у Debian/Ubuntu; на Windows — WSL). Вимоги до віджета: LQ великим шрифтом із кольором за порогами (орієнтир курсу: від 80 — зелений, 50–79 — жовтий, нижче 50 — червоний; пороги — опції), `RxBt` із напругою на банку, `FM`, рядок `1RSS` / `RSNR` / `TPWR`, після обриву — останні значення сірим і лічильник секунд, компактний вигляд для маленької зони (велика розмітка — від 180 × 100 пікселів, орієнтир курсу).

### Крок 1. Сенсори й опції
Список сенсорів — константа, опцій — чотири: кількість банок (0 — авто), два пороги LQ і колір тексту. Порядок опцій закріплюється одразу: значення зберігаються за номером.

Для автооцінки береться ⌈V / 4.40⌉: 4.40 В — трохи вище за повну LiHV-банку (4.35 В), запас на похибку вимірювання. З дільником рівно 4.35 повний 6S LiHV (26.1 В) дав би 26.1 / 4.35 = 6.0000…01 і після округлення вгору — 7S. Оцінка правильна, доки напруга на банку вища за 4.40·(n−1)/n: для 4S — 3.30 В, для 6S — 3.67 В, для 8S — 3.85 В. Тому розряджений пакет (а для 8S і вище — уже й той, що зберігається) автооцінка може порахувати неправильно: 21.0 В — це і повний 5S, і порожній 6S. Оцінка фіксується в `sample` за першого значення після кожного під'єднання — навіть якщо віджет у цей момент не на екрані — і не скидається в `update`, який пульт викликає за кожної зміни опцій і розміру зони; скидає її лише нове під'єднання (нова батарея) або зміна опції `Cells`. Для польотів кількість банок задають опцією.

Значення `RxBt` ≤ 4.5 В (поріг — орієнтир курсу) віджет вважає вже перерахованим на банку: так надсилає Betaflight з `report_cell_voltage = ON` (із кроком 0.1 В), або це 1S.

### Крок 2. Повний код
Файл `tools/lua/LinkBox/main.lua` у репозиторії курсу; на пульті — `/WIDGETS/LinkBox/main.lua`.

```lua
-- LinkBox: ELRS/CRSF link and battery widget for EdgeTX colour radios.
-- Checked against the EdgeTX 2.12.5 Lua API (widgets.cpp, lua_widget.cpp, api_general.cpp).
-- Install: /WIDGETS/LinkBox/main.lua on the SD card, then add the widget to a screen zone.
-- Screen strings are ASCII on purpose: the English-build font has no Cyrillic glyphs.

local SENSORS = { "RQly", "RxBt", "FM", "1RSS", "RSNR", "TPWR" }
local LOOKUP_PERIOD = 100   -- 10 ms ticks: retry sensor lookup once per second
local CELL_MAX_V = 4.40     -- just above LiHV full charge (4.35 V): auto cell count only
local PER_CELL_MAX = 4.5    -- RxBt at or below this is already per cell (course choice)

local options = {
  { "Cells",  VALUE, 0, 0, 14 },    -- 0 = auto (latched at the first reading after each connect)
  { "LQwarn", VALUE, 80, 1, 100 },  -- course reference thresholds, not a standard
  { "LQcrit", VALUE, 50, 1, 100 },
  { "Text",   COLOR, WHITE },
}

-- getSourceValue (EdgeTX 2.12) returns value, isCurrent, isFresh and keeps
-- the last value after the link is lost. Fallback for radios without it:
-- getValue returns 0 when telemetry is not streaming.
local function readSource(id)
  if getSourceValue then
    return getSourceValue(id)
  end
  local v = getValue(id)
  if v == 0 then return nil, false end
  return v, true
end

local function resolveIds(w)
  local now = getTime()
  if now - w.lastLookup < LOOKUP_PERIOD then return end
  w.lastLookup = now
  for i = 1, #SENSORS do
    local name = SENSORS[i]
    if not w.ids[name] then
      local info = getFieldInfo(name)   -- nil until the sensor is discovered
      if info then w.ids[name] = info.id end
    end
  end
end

local function sample(w)
  resolveIds(w)
  local up = false
  for i = 1, #SENSORS do
    local name = SENSORS[i]
    local id = w.ids[name]
    if id then
      local v, current = readSource(id)
      if v ~= nil and current then
        if name ~= "RQly" then
          w.last[name] = v
        elseif v > 0 then                 -- RQly 0 = link just dropped: keep last good
          w.last[name] = v
          up = true
        end
      end
    end
  end
  if up then
    if not w.up then w.cells = nil end   -- new connection: maybe a new pack
    local v = w.last.RxBt
    if w.cells == nil and v and v > PER_CELL_MAX then
      w.cells = math.ceil(v / CELL_MAX_V) -- latched here, visible or not
    end
    w.lastGood = getTime()
    local lq = w.last.RQly
    if w.lqMin == nil or lq < w.lqMin then w.lqMin = lq end
  end
  w.up = up
end

local function cellCount(w, v)
  if v <= PER_CELL_MAX then return 1 end -- 1S, or FC already sends the average per cell
  if w.options.Cells > 0 then return w.options.Cells end
  return w.cells or math.ceil(v / CELL_MAX_V)
end

local function lqColor(w, lq)
  if lq >= w.options.LQwarn then return GREEN end
  if lq >= w.options.LQcrit then return YELLOW end
  return RED
end

local function create(zone, opts)
  local w = { zone = zone, options = opts, ids = {}, last = {},
              lastLookup = -LOOKUP_PERIOD, lastGood = nil, up = false,
              cells = nil, lqMin = nil }
  return w
end

local function update(w, opts)
  -- called on every option change and zone resize: keep the latched count
  if opts.Cells ~= w.options.Cells then w.cells = nil end
  w.options = opts
end

local function background(w)
  sample(w)          -- called only while the widget is not on screen
end

local function drawBig(w, x, y, txt)
  local L = w.last
  if not L.RQly and not L.RxBt then
    lcd.drawText(x + 4, y + 2, "NO TLM", SMLSIZE | RED | BLINK)
    return
  end
  local dim = w.up and txt or GREY
  local lq = L.RQly
  if lq then
    lcd.drawText(x + 4, y + 2, "LQ", SMLSIZE | dim)
    lcd.drawNumber(x + 4, y + 14, lq, DBLSIZE | (w.up and lqColor(w, lq) or GREY))
    if w.lqMin then
      lcd.drawText(x + 4, y + 52, string.format("min %d", w.lqMin), SMLSIZE | dim)
    end
  end
  local v = L.RxBt
  if v then
    local n = cellCount(w, v)
    if n == 1 then
      lcd.drawText(x + 90, y + 2, string.format("%.2fV", v), MIDSIZE | dim)
      lcd.drawText(x + 90, y + 30, "per cell", SMLSIZE | dim)
    else
      lcd.drawText(x + 90, y + 2, string.format("%.1fV", v), MIDSIZE | dim)
      lcd.drawText(x + 90, y + 30, string.format("%.2fV/c %dS", v / n, n), SMLSIZE | dim)
    end
  end
  if L.FM then
    lcd.drawText(x + 90, y + 52, tostring(L.FM), SMLSIZE | BOLD | dim)
  end
  local row = y + 74
  lcd.drawText(x + 4, row, string.format("1RSS %s", L["1RSS"] or "--"), SMLSIZE | dim)
  lcd.drawText(x + 4, row + 16, string.format("RSNR %s  TPWR %s", L.RSNR or "--", L.TPWR or "--"), SMLSIZE | dim)
  if not w.up then
    local msg = "NO TLM"
    if w.lastGood then
      msg = string.format("NO LINK %ds", (getTime() - w.lastGood) // 100)
    end
    lcd.drawText(x + w.zone.w - 4, y + 2, msg, SMLSIZE | RIGHT | RED | BLINK)
  end
end

local function drawSmall(w, x, y, txt)
  local L = w.last
  if not L.RQly then
    lcd.drawText(x + 2, y + 2, "NO TLM", SMLSIZE | RED)
    return
  end
  local col = w.up and lqColor(w, L.RQly) or GREY
  lcd.drawText(x + 2, y + 2, string.format("LQ %d", L.RQly), SMLSIZE | col)
  if L.RxBt then
    lcd.drawText(x + 2, y + 18, string.format("%.1fV", L.RxBt), SMLSIZE | (w.up and txt or GREY))
  end
end

local function refresh(w, event, touchState)
  sample(w)
  -- event is nil unless the widget is in full-screen mode;
  -- EVT_TOUCH_TAP is nil on radios without a touch screen
  if event and (event == EVT_VIRTUAL_ENTER or event == EVT_TOUCH_TAP) then
    w.lqMin = nil                         -- reset the flight minimum
  end
  local z = w.zone
  local txt = w.options.Text
  if z.w >= 180 and z.h >= 100 then    -- big layout size: course choice
    drawBig(w, z.x, z.y, txt)
  else
    drawSmall(w, z.x, z.y, txt)
  end
end

return { name = "LinkBox", options = options, create = create,
         update = update, refresh = refresh, background = background }
```

Що в коді зроблено з теорії. Опитування сенсорів (`sample`) викликається і з `refresh`, і з `background` — мінімум LQ, кількість банок і час обриву рахуються, навіть коли відкрито інший екран. Ідентифікатори шукаються раз на секунду, доки не знайдуться. `RQly = 0` не записується як «останнє хороше»: у момент обриву модуль встигає надіслати нуль. LQ виводиться через `drawNumber` (ціле), напруга — через `string.format("%.1f")` (дріб). Мінімум LQ рахується від моменту створення віджета; у повноекранному режимі натискання Enter або дотик його скидає. Перед порівнянням з `EVT_TOUCH_TAP` перевіряється, що `event` не `nil`: на пульті без сенсорного екрана ця константа `nil`, і без перевірки мінімум скидався б кожен кадр.

### Крок 3. Перевірка синтаксису
```
$ luac5.3 -p tools/lua/LinkBox/main.lua && echo "luac5.3 -p: OK"
luac5.3 -p: OK
```
`luac -p` ловить лише синтаксис: незакритий `end`, зайву кому. Помилки на кшталт порівняння `nil` із числом проявляться лише під час виконання — для цього наступний крок.

### Крок 4. Тестовий стенд
Файл `tools/lua/harness.lua` у репозиторії курсу підміняє глобальні функції EdgeTX підставними: `lcd.drawText` і `lcd.drawNumber` друкують координати, прапорці й текст, а `drawNumber`, як справжній `luaL_checkinteger`, перевіряє, що в значення немає дробової частини; `getFieldInfo` повертає `nil`, доки сенсор «не виявлено»; `getSourceValue` віддає значення й прапорець `isCurrent`; `getTime` — керований годинник у тиках по 10 мс. Стенд завантажує `main.lua` через `loadfile`, перевіряє таблицю віджета, викликає `create` із зоною 225 × 122 і проганяє 14 кадрів: сенсорів немає → зв'язок із 6S → LQ 62 → LQ 38 → віджет приховано, працює лише `background` → обрив → нова батарея 4S → Enter у повноекранному режимі → `update` під навантаженням → заміна батареї → пастка автооцінки → опція `Cells = 6` → напруга на банку від польотного контролера → зона верхньої панелі 70 × 36. Кількість інструкцій рахує `debug.sethook` із лічильником 1 — той самий механізм, яким EdgeTX обмежує віджети; стенд рахує лише інструкції з `main.lua`, бо його підставні функції написано на Lua, а на пульті це функції на C, яких хук не рахує.

```
$ lua5.3 tools/lua/harness.lua tools/lua/LinkBox/main.lua
widget 'LinkBox': 4 options, keys create/update/refresh/background = true/true/true/true
t=  0.0 s  1. sensors not discovered yet  [147 VM instructions]
  text   (  4,  2) SML|BLINK|RED NO TLM
t=  1.5 s  2. link up, 6S pack at 24.6 V  [393 VM instructions]
  text   (  4,  2) SML|WHITE LQ
  number (  4, 14) DBL|GREEN 100
  text   (  4, 52) SML|WHITE min 100
  text   ( 90,  2) MID|WHITE 24.6V
  text   ( 90, 30) SML|WHITE 4.10V/c 6S
  text   ( 90, 52) SML|BOLD|WHITE ACRO
  text   (  4, 74) SML|WHITE 1RSS -63
  text   (  4, 90) SML|WHITE RSNR 9  TPWR 250
t=  4.0 s  3. LQ 62 (between LQcrit 50 and LQwarn 80)  [346 VM instructions]
  …
  number (  4, 14) DBL|YELLOW 62
  …
t=  4.5 s  4. LQ 38 (below LQcrit)  [309 VM instructions]
  …
  number (  4, 14) DBL|RED 38
  …
t=  4.6 s  5. widget hidden: background() samples, 0 draw calls  [154 VM instructions]
t=  9.7 s  6. link lost 5 s ago: last good values (from background), grey  [322 VM instructions]
  text   (  4,  2) SML|GREY LQ
  number (  4, 14) DBL|GREY 41
  text   (  4, 52) SML|GREY min 38
  text   ( 90,  2) MID|GREY 21.9V
  text   ( 90, 30) SML|GREY 3.65V/c 6S
  text   ( 90, 52) SML|BOLD|GREY ANGL
  text   (  4, 74) SML|GREY 1RSS -104
  text   (  4, 90) SML|GREY RSNR -4  TPWR 1000
  text   (221,  2) SML|RIGHT|BLINK|RED NO LINK 5s
t= 15.0 s  7. reconnect with a fresh 4S pack (cell count re-detected)  [352 VM instructions]
  …
  text   (  4, 52) SML|WHITE min 38
  text   ( 90,  2) MID|WHITE 16.4V
  text   ( 90, 30) SML|WHITE 4.10V/c 4S
  text   ( 90, 52) SML|BOLD|WHITE ACRO*
  …
t= 15.1 s  8. full screen, ENTER pressed: LQ minimum reset  [296 VM instructions]
  …
  number (  4, 14) DBL|GREEN 100
  text   ( 90,  2) MID|WHITE 16.4V
  …
t= 15.2 s  9. update() (zone or option change) under load keeps the latched 4S  [304 VM instructions]
  …
  text   ( 90,  2) MID|WHITE 12.9V
  text   ( 90, 30) SML|WHITE 3.23V/c 4S
  …
t= 15.3 s  10. pack swapped: link lost  [285 VM instructions]
  …
  text   (221,  2) SML|RIGHT|BLINK|RED NO LINK 0s
t= 16.0 s  11. auto count trap: 6S at 3.50 V/cell reads as 5S  [336 VM instructions]
  …
  text   ( 90,  2) MID|WHITE 21.0V
  text   ( 90, 30) SML|WHITE 4.20V/c 5S
  …
t= 16.1 s  12. Cells option = 6: correct per-cell value  [298 VM instructions]
  …
  text   ( 90, 30) SML|WHITE 3.50V/c 6S
  …
t= 16.2 s  13. FC sends average per cell, 0.1 V steps (report_cell_voltage = ON)  [281 VM instructions]
  …
  text   ( 90,  2) MID|WHITE 3.90V
  text   ( 90, 30) SML|WHITE per cell
  …
t= 16.2 s  14. topbar-size zone 70x36
  text   (  2,  2) SML|GREEN LQ 100
  text   (  2, 18) SML|WHITE 3.9V
max main.lua VM instructions per refresh: 393 of the ~20000 widget budget (2.0 %)
```

Вивід скорочено: «…» — пропущені рядки тих самих кадрів; повний лог отримаєш, запустивши стенд у себе. Стенд окупився двічі. У першій версії перевірка «≤ 4.5 В — це вже на банку» стояла після опції `Cells`, і в кадрі 13 віджет ділив 3.9 В на 6 і показував `0.65V/c 6S`. А кількість банок скидалася в `update`: у кадрі 9 після зміни зони вона перерахувалася б за просілими 12.9 В — ⌈12.9 / 4.40⌉ = 3, тобто `4.30V/c 3S` на пакеті, який насправді на 3.23 В/банку. На пульті це виглядало б як «батарея повна» наприкінці польоту; тут — один рядок логу й виправлення двох функцій.

### Крок 5. Симулятор Companion (за бажанням)
Скопіюй папку `LinkBox` у `/WIDGETS` на SD-карті симулятора й відкрий симулятор для кольорового пульта (TX16S). У `Telemetry Simulator` (F4) вибери `Internal Module` = `CRSF / ELRS`, задай `RQly = 100`, `RxBt = 24.6`, `FM = ACRO`, увімкни прапорець `Simulate`, виконай `Discover new` і постав LinkBox у зону. Зніми `Simulate` — за секунду цифри стануть сірими й піде лічильник `NO LINK`. Після редагування коду закрий і знову відкрий симулятор: F7 (`Reload Lua Scripts`) віджетів не перечитує.

### Перехід на реальне залізо
Пульт: кольоровий EdgeTX 2.11 або новіший (TX16S, TX16S MK3, TX15, Jumper T15/T16/T18 і подібні); апарат з ELRS і ввімкненою телеметрією в польотному контролері (`link-protocols`). Пропелери зняті: перевірка йде на столі.

1. **Бекап.** Пульт у режимі `USB Storage (SD)`, скопіюй усю SD-карту на комп'ютер. Критерій скасування: якщо копія не прочиталася цілком, далі не йти.
2. Скопіюй `LinkBox` у `/WIDGETS/` і перезавантаж пульт (або вийди з режиму USB Storage — віджети перечитуються при цьому). На головному екрані — налаштування екрана, вибери зону не меншу за 180 × 100 пікселів (наприклад, розкладка з однією великою зоною), віджет `LinkBox`. В опціях постав `Cells` = кількості банок своєї батареї.
3. Увімкни апарат, `Telemetry → Discover new`. Не пізніше ніж за секунду після появи сенсорів віджет показує LQ, напругу й режим.
4. Звір з екраном телеметрії: `RQly`, `RxBt`, `FM`, `1RSS`, `RSNR`, `TPWR` збігаються з числами віджета; напруга на банку = `RxBt` / `Cells` з точністю 0.01 В.
5. Відійди з апаратом або накрий антену приймача рукою: колір LQ змінюється на жовтий нижче 80 і червоний нижче 50. Від'єднай батарею апарата: через 1 с цифри сірі, `NO LINK` рахує секунди. Увімкни знову — цифри повернули колір, `min` показує найгірший LQ.
6. Критерії скасування: на екрані `ERROR in …` або пульт став повільно реагувати на кнопки — видали папку `LinkBox` із SD-карти й поверни бекап; віджет не впливає на канали, але перевірку повторюють на комп'ютері.

Критерії приймання на залізі:
- шість значень збігаються з екраном телеметрії
- перехід «зв'язок є → немає → є» відпрацьовує як у кадрах 2, 6 і 7 стенда
- у зоні верхньої панелі — компактний вигляд у два рядки

Самоперевірка: лабораторну виконано, коли:
- (1) `luac5.3 -p` для твого `main.lua` друкує `OK`;
- (2) тестовий стенд проходить усі 14 кадрів без помилки Lua, і числа збігаються з еталоном: кадр 2 — `100`, зелений, `24.6V`, `4.10V/c 6S`; кадр 3 — `62` жовтий; кадр 4 — `38` червоний; кадр 6 — усі значення сірі, `41` і `21.9V` з `background`, `NO LINK 5s`; кадр 7 — `4.10V/c 4S`, `min 38`, `ACRO*`; кадр 9 — `3.23V/c 4S`; кадр 11 — `5S`; кадр 12 — `3.50V/c 6S`; кадр 13 — `3.90V`, `per cell`;
- (3) максимум інструкцій `main.lua` на виклик не більше 2000 (10 % ліміту, орієнтир курсу) — в еталона 393;
- (4) для шляху на залізі — виконано критерії приймання з розділу «Перехід на реальне залізо».

Пункти 1–3 — шлях на комп'ютері, пункт 4 — лише за наявності пульта й апарата.

**Еталон для самоперевірки.** Правильний віджет дає вивід із кроку 4 (повністю — під час запуску стенда); координати можуть відрізнятися, якщо ти змінював розмітку, але кольори, тексти й порядок кадрів — ні. Чотири типові помилки. Кадр 6 показує `0` замість `41` і `21.9V` — читання через `getValue` без перевірки `isCurrent`: після обриву він віддає нуль; якщо там `38` і `22.1V`, опитування не викликається з `background`. Кадр 9 показує `3S` — кількість банок скидається в `update`. Кадр 13 показує `0.65V/c 6S` — перевірка «≤ 4.5 В» стоїть після опції `Cells`. Стенд падає з «number has no integer representation» — у `drawNumber` або `%d` потрапила напруга-дріб.

## diagnostics
- **Симптом:** віджета немає в списку, помилки теж немає.
  Можлива причина: файл лежить не як `/WIDGETS/<ім'я>/main.lua`; ім'я папки довше за 13 символів; у таблиці немає `name`, `create` або `options`; файл не повертає таблиці (`return` наприкінці забуто).
  Що зробити: перевірити шлях і останній рядок файлу; додати `options = {}`; перезавантажити пульт — список віджетів читається під час старту.
- **Симптом:** у зоні `ERROR in refresh(): …: attempt to compare nil with number`.
  Можлива причина: сенсор ще не виявлено або перейменовано, `getValue` / `getSourceValue` повернув `nil` або 0, а код порівнює без перевірки.
  Що зробити: перевіряти значення на `nil` перед порівнянням; брати ім'я сенсора зі списку телеметрії моделі; після редагування — перезапуск симулятора або пульта (на пульті вистачає й виходу з режиму USB Storage); F7 у симуляторі віджетів не перечитує.
- **Симптом:** `ERROR in refresh(): … number has no integer representation`.
  Можлива причина: `lcd.drawNumber` або `string.format("%d")` отримав дріб (`RxBt`, `Curr`, `VSpd` — з точністю 0.1–0.01).
  Що зробити: `string.format("%.1f", v)` або `lcd.drawNumber(x, y, math.floor(v * 10 + 0.5), PREC1)`.
- **Симптом:** `ERROR in refresh(): CPU limit`.
  Можлива причина: більше ~20 000 інструкцій за виклик — цикл по всіх сенсорах із пошуком за ім'ям кожен кадр, побудова рядків у циклі, великі таблиці.
  Що зробити: кешувати `id`, виносити підготовку в `create` і `update`, виміряти інструкції на стенді з `debug.sethook`. У DEBUG-збірці симулятора ліміт не спрацьовує — перевіряй на стенді або на пульті.
- **Симптом:** після обриву зв'язку віджет показує нулі замість останніх значень.
  Можлива причина: читання через `getValue` — без потоку телеметрії він повертає 0.
  Що зробити: `getSourceValue` і прапорець `isCurrent`; для старих прошивок — не перезаписувати збереженого значення нулем.
- **Симптом:** напруга на банку завищена на 0.7–0.8 В (наприклад, `4.20V/c 5S` на 6S) або занижена (`7S` на повному 6S LiHV із дільником 4.35).
  Можлива причина: автооцінка кількості банок за розрядженим пакетом (нижче 4.40·(n−1)/n В на банку) або дільник рівно на межі повного заряду; або оцінка перераховується в `update` за просілою напругою.
  Що зробити: задати `Cells` явно; дільник 4.40; фіксувати оцінку під час під'єднання, а не в `update`.
- **Симптом:** напруга на банку близько 0.6–0.7 В (наприклад, 3.9 / 6 = `0.65V/c`).
  Можлива причина: у Betaflight увімкнено `report_cell_voltage`, `RxBt` уже на банку, а віджет ділить його ще раз.
  Що зробити: перевірка «≤ 4.5 В — уже на банку» раніше за ділення, як у LinkBox, або вимкнути `report_cell_voltage`.
- **Симптом:** тривога чи мінімум LQ рахуються, лише коли відкрито екран із віджетом (або навпаки).
  Можлива причина: логіка лише в `refresh` або лише в `background`; вони не викликаються одночасно.
  Що зробити: спільна функція опитування, що викликається з обох.
- **Симптом:** після налаштування опцій у новій версії віджета пороги «переїхали» в чужі поля.
  Можлива причина: нову опцію вставлено в середину списку; значення зберігаються за номером.
  Що зробити: нові опції — лише в кінець; після зміни порядку — заново виставити опції в кожній моделі.
- **Симптом:** виправив скрипт на комп'ютері, а пульт чи симулятор працює по-старому.
  Можлива причина: на пульті — поруч лежить новіший `main.luac`, пульт завантажив його; у симуляторі (режим `T`, `.lua` у пріоритеті) — віджет просто не перезапущено.
  Що зробити: на пульті — видалити `.luac` або скопіювати `.lua` з поточним часом і перезавантажити; симулятор закрити й відкрити заново (F7 віджетів не перечитує).

## checklist
- Перед будь-яким редагуванням на пульті — копія всієї SD-карти.
- Віджет лежить у `/WIDGETS/<ім'я>/main.lua` (ім'я папки до 13 символів), таблиця містить `name`, `options`, `create`.
- Після редагування віджета — перезапуск пульта або симулятора.
- Малювання — лише в `refresh`; опитування й логіка — у спільній функції, що викликається з `refresh` і `background`.
- Сенсори шукаються через `getFieldInfo` і кешуються за `id`; пошук повторюється, доки їх не виявлено.
- Останні значення — через `getSourceValue` і `isCurrent`, не через `getValue`.
- Дроби — через `string.format("%.1f")` або `PREC1`, не через `drawNumber` напряму.
- Кількість банок задано опцією; автооцінка (⌈V / 4.40⌉) фіксується під час під'єднання і правильна лише для зарядженого пакета.
- Нові опції додаються в кінець списку.
- Написи на екрані — латиницею.
- `luac5.3 -p` і тестовий стенд проходять; інструкцій `main.lua` на виклик менше 10 % ліміту (орієнтир курсу).
- На пульті значення віджета збігаються з екраном телеметрії, обрив зв'язку відпрацьовує.

## references
- EdgeTX, вихідний код, тег v2.12.5: radio/src/lua (widgets.cpp, lua_widget.cpp, lua_widget_factory.cpp, interface.cpp, api_general.cpp, api_colorlcd.cpp, api_colorlcd_lvgl.cpp) | https://github.com/EdgeTX/edgetx/tree/v2.12.5/radio/src/lua | primary | A
- EdgeTX v2.12.5: telemetry/crossfire.cpp і translations/untranslated.h — сенсори CRSF | https://github.com/EdgeTX/edgetx/blob/v2.12.5/radio/src/telemetry/crossfire.cpp | primary | A
- EdgeTX v2.12.5: dataconstants.h і sdcard.h — довжини імен і папки SD-карти | https://github.com/EdgeTX/edgetx/blob/v2.12.5/radio/src/dataconstants.h | primary | A
- EdgeTX Lua Reference Guide (репозиторій документації Lua API) | https://github.com/EdgeTX/lua-reference-guide | primary | A
- Lua 5.3 Reference Manual | https://www.lua.org/manual/5.3/ | primary | A
- EdgeTX Companion: симулятор, Telemetry Simulator і Debug Output (companion/src/simulation) | https://github.com/EdgeTX/edgetx/tree/v2.12.5/companion/src/simulation | primary | A

## notes
Звірено з вихідним кодом EdgeTX v2.12.5 (коміт 0ebe2e9): типи скриптів, ключі таблиці віджета, аргументи `create` і `refresh`, умова виклику `background`, ліміт інструкцій, типи й кількість опцій, функції `lcd.*` і константи, поведінка `getValue` / `getSourceValue` / `getRSSI` у разі втрати телеметрії, імена й одиниці сенсорів CRSF, вікна симулятора Companion. Код LinkBox перевірено `luac5.3 -p` і тестовим стендом на Lua 5.3.6 (та сама версія, що в прошивці, але з 64-бітними числами замість 32-бітних); на пульті автор його не запускав — розмітку в пікселях підібрано під зону 225 × 122, і вона може потребувати підганяння шрифтів. Не перевірено: з якої версії EdgeTX є `getSourceValue` (у 2.12.5 є; для старих прошивок у коді залишено запасний шлях через `getValue`). Кирилиці в шрифті `lv_font_en_STD` немає — перевірено за діапазонами символів у самому файлі шрифту.

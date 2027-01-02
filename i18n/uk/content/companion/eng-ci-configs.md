---
id: eng-ci-configs
title: "CI і версіонування конфігів та коду"
level: L3
readingTime: 50 хв
firmware: "Betaflight 4.5.3 / 2025.12.5 · ArduPilot 4.7 (звірено з 4.7.3; лабораторна — на лозі SITL 4.7.2) · GitHub Actions: actions/checkout v7.0.1, actions/setup-python v7.1.0 · yamllint 1.38.0, check-jsonschema 0.39.0"
status: published
added: 2026-11-08
tags:
  - git
  - CI
  - diff all
  - SITL
  - рев'ю
related:
  - bf-cli-automation
  - ap-sitl
  - tools-overview
  - eng-method-101
next:
  - eng-systems
source: i18n/en/content/companion/eng-ci-configs.md
source_hash: d07b217260f4
---

## summary
Конфігурація дрона — це код: від неї залежить, чи полетить він. Отже, до неї застосовне все, що інженери давно роблять із кодом: історія змін із поясненням, рев'ю перед застосуванням, автоматична перевірка, релізи й відкат. Модуль налаштовує це для одного апарата чи парку: `diff all` Betaflight і `.param` ArduPilot у git з осмисленими комітами, маніфест парку під JSON Schema, скрипт інваріантів, який знає про перейменування параметрів між версіями і про «тихі» виправлення прошивки, GitHub Actions з версіями дій, закріпленими за SHA коміту, SITL-автотест failsafe, який завантажує саме конфіг парку, pull request як форма рев'ю, теги релізів і відкат. Лабораторна запускається локально тими самими командами, що й CI, на справжніх вивантаженнях: `diff all` із SITL Betaflight 4.5.3 і 1015 параметрів із логу ArduCopter 4.7.2 SITL; CI має почервоніти на зламаному failsafe і позеленіти після виправлення.

## theory
### Що зберігати
```
fleet/                     # repository root: CI runs every path below from here
  fleet.yaml               # manifest: site, craft list, firmware versions, config paths
  schema/fleet.schema.json # JSON Schema for fleet.yaml
  viking/
    README.md              # що за апарат, залізо, версія прошивки
    betaflight/diff-all.txt  # diff all після кожної зміни
  arduhex/
    ardupilot/params.param   # повний список параметрів (Mission Planner / mavproxy param save)
    notes/CHANGELOG.md     # що і навіщо змінювалося, з датою
  tools/
    export_bf.py           # знімає diff all через MSP/CLI
    check_configs.py       # перевірки інваріантів
    sitl_fs_test.py        # автотест failsafe у SITL
  .yamllint
  .github/workflows/config-ci.yml
```
Правила: один коміт — одна зміна з причиною («D roll 38→42: bounce-back 18%→9%, лог 2026-11-08-03»); без причини — не коміт. Бінарні логи — не в репозиторій (Git LFS або релізи).

Маніфест `fleet.yaml` — єдине місце, де записано, який апарат на якій прошивці літає і який файл — його конфіг. Скрипт перевірки бере звідти версію прошивки й висоту перешкод майданчика, а не вгадує їх; тому маніфест сам перевіряється схемою, і одрук у ньому ламає CI раніше, ніж дійде до перевірки конфігів.

### Зняти конфіг автоматично
Betaflight: через USB у режимі CLI (не MSP: вхід у CLI символом `#`) — `diff all` з Python (`pyserial`: `#` → чекати `# ` → `diff all` → читати до запрошення `\r\n# ` і 0.3 с тиші після нього) або через експорт у `betaflight-configurator`. Плату при цьому шукають за `MSP_NAME`, а кінець виводу визначають за запрошенням і паузою — подробиці й граблі в модулі про автоматизацію CLI. ArduPilot: у MAVProxy `param fetch`, дочекатися кінця вивантаження (команда асинхронна, лічильник отриманих параметрів у консолі має дійти до загальної кількості), потім `param save params.param`; або pymavlink `param_fetch_all` з перевіркою, що отримано рівно `param_count` параметрів, → відсортований текстовий файл. `param save` одразу після `param fetch` може записати неповний список — той самий випадок «200 рядків» нижче. Сортування й нормалізація (прибрати коментарі `#` з датою) — інакше diff шумить.

{{lesson:bf-cli-automation|Як надійно зняти diff all скриптом, не втративши кінця виводу й не перезавантаживши плату зайвий раз, — там.}}

Що вважати повним експортом. У лабораторній параметри ArduCopter узято з повідомлень `PARM` логу SITL 4.7.2: 1370 рядків, після вилучення 355 параметрів симулятора `SIM_*` лишилося 1015. Якщо файл раптом містить 200 рядків, це не «конфіг став простішим», а обірване вивантаження, і скрипт перевірки має це ловити (правило «не менше 300 параметрів» — орієнтир курсу для Copter). Для Betaflight ознака цілого файлу — останній рядок `save` у `diff all`.

### Інваріанти: перевірка конфігів
Скрипт, який читає конфіг і падає на порушенні правил, відомих із курсу:
- Betaflight: `failsafe_procedure` задано, `failsafe_delay` у розумних межах, `motor_poles` = 14 для 2207, `dshot_bidir = ON` при rpm_filter, `vbat_min_cell_voltage` ≥ 330, немає `set debug_mode` у польотному профілі.
- ArduPilot: `FS_THR_ENABLE ≠ 0`, `BATT_FS_LOW_ACT ≠ 0`, `FENCE_ENABLE = 1` для польотів за правилами, `RTL_ALT_M` (метри; до 4.7 — `RTL_ALT`, сантиметри) ≥ висота перешкод майданчика (у README), `ARMING_SKIPCHK = 0` (до 4.7 — `ARMING_CHECK = 1`), `INS_HNTCH_ENABLE = 1`, якщо notch потрібен, `BRD_SAFETY_DEFLT` згідно з політикою.
Реалізація — JSON Schema/простий Python з таблицею правил; вивід — список порушень із посиланням на модуль курсу.

Правило цінне, лише якщо воно знає версію прошивки. Обидві версії перейменувань вище перевірено за вихідним кодом ArduCopter 4.7.2 (у 4.7.3 без змін): `RTL_ALT_M` оголошено в `ArduCopter/mode_rtl.cpp` з таблицею перенесення «RTL_ALT moved to RTL_ALT_M» (типове значення 15 м, `config.h`), `ARMING_SKIPCHK` — у `libraries/AP_Arming/AP_Arming.cpp` (типове значення 0, «немає пропущених перевірок»). Скрипт тримає обидва імені: якщо у файлі є `RTL_ALT_M`, бере його в метрах, інакше `RTL_ALT` ділить на 100. Для Betaflight те саме на іншому рівні: рядок версії на початку `diff all` (`# Betaflight / <плата> (<id>) 4.5.3 …`) порівнюється з версією у `fleet.yaml`, і якщо вони різні, перевірка одразу падає — правила 4.5 до файлу 2025.12 застосовувати безглуздо. Для 2025.12 окреме правило ловить `d_min_<вісь>`, якого більше немає (тепер `d_max_<вісь>` з протилежним змістом).

Другий клас правил — ті, що передбачають «тихі» виправлення прошивки. Betaflight під час збереження сам змінює несумісні комбінації (`validateAndFixConfig()` у `config/config.c`): `failsafe_procedure = GPS-RESCUE` при `feature -GPS` на польотній платі з GPS-збіркою стане `DROP` (`config.c:370` у 4.5.3, `:357` у 2025.12.5; висновок із коду), `d_max`, менший за `d_`, у 2025.12 обнулиться. Такий файл «пройде» вставлення без жодної помилки, але апарат літатиме не з тим, що записано в git. Правило в CI має сказати про це до завантаження: «firmware resets it to DROP on save». У лабораторній воно спрацювало на справжньому `diff all` 4.5.3.

Пороги в правилах бувають двох сортів, і у виводі їх треба розрізняти. Жорсткі — з документації й коду: `FS_THR_ENABLE = 0` вимикає реакцію на втрату RC, це не обговорюється. Орієнтири курсу — `failsafe_delay` ≤ 20 (2.0 с; одиниця — 0.1 с, типове значення 15, `flight/failsafe.c`), «не менше 300 параметрів», RTL не нижче за перешкоди майданчика з маніфесту. Орієнтир записують у правило з коментарем, звідки він узявся, і змінюють свідомо, окремим комітом.

### Схеми й лінтери
Схема JSON (JSON Schema, draft 2020-12) описує, яким має бути маніфест: обов'язкові поля, `stack` лише `betaflight` або `ardupilot`, версія у вигляді `X.Y.Z`, ім'я — до 16 символів `[a-z0-9_-]` (як `craft_name`). Перевіряє її `check-jsonschema` 0.39.0: `check-jsonschema --schemafile schema/fleet.schema.json fleet.yaml`. У того самого інструмента є вбудовані схеми популярних форматів, і одна з них — схема workflow GitHub Actions: `check-jsonschema --builtin-schema vendor.github-workflows .github/workflows/*.yml` ловить одрук у ключі `runs-on` чи `steps` локально, до пушу.

`yamllint` 1.38.0 перевіряє стиль YAML (відступи, довжину рядків, дублі ключів). Його правило `truthy` типово свариться на ключ `on:` у кожному workflow: у YAML 1.1, який читає PyYAML, `on` — це булеве `true`, і `yaml.safe_load` справді повертає ключ `True` замість `"on"` (перевірено: `['name', True, 'permissions', 'jobs']`). GitHub читає цей ключ правильно, тому в `.yamllint` ставлять `truthy: {check-keys: false}`, а у своїх YAML-файлах значення пишуть лише як `true`/`false`. З типовими налаштуваннями той самий workflow дав 5 зауважень (немає `---`, `on` як truthy, три рядки довші за 80) — їх виправляють у конфігу лінтера один раз, а не глушать на місці.

Python: `ruff` (станом на листопад 2026 — 0.17.6) замість зв'язки `flake8` + `black`; Lua (ArduPilot): `luacheck` з конфігом ArduPilot (`Tools/scripts/run_luacheck.sh` у репозиторії ArduPilot — той самий підхід). Усе — у CI на кожен PR.

### GitHub Actions: закріпити версії
Workflow — теж код, який виконується з правами на твій репозиторій, тому версії в ньому закріплюють так само суворо, як прошивку. Тег вигляду `@v7` — рухоме посилання: власник дії може перевісити його на інший коміт (так працюють «плаваючі» мажорні теги). Нерухоме лише посилання на повний SHA коміту, поруч у коментарі — версія, зрозуміла людині. Версії перевірено `git ls-remote` за репозиторіями дій на 25.11.2026: `actions/checkout` v7.0.1 = `3d3c42e5aac5ba805825da76410c181273ba90b1` (коміт від 17.07.2026; тег `v7` вказує туди ж), `actions/setup-python` v7.1.0 = `6d4fd22b20465ccc0f7354476588e8df7c9ca0e0` (21.10.2026); обидва в `action.yml` оголошують `using: node24`. Решта закріплюється так само: образ раннера `ubuntu-24.04` замість `ubuntu-latest`, версії пакетів у `pip install` з `==`, `permissions: contents: read` (job лише читає), `timeout-minutes`, щоб SITL, що завис, не з'їдав хвилин.

| Що | Версія / значення | Як перевірено | Навіщо закріплювати |
|---|---|---|---|
| `actions/checkout` | v7.0.1, SHA `3d3c42e5…3ba90b1` | `git ls-remote`, `action.yml`: node24 | тег можна перевісити, SHA — ні |
| `actions/setup-python` | v7.1.0, SHA `6d4fd22b…c9ca0e0` | `git ls-remote`, `action.yml`: node24 | те саме |
| `runs-on` | `ubuntu-24.04` | мітка образу GitHub | `ubuntu-latest` колись змінить Python і пакети |
| `yamllint` | 1.38.0 | `pip index versions`, локальний прогін | правила стилю змінюються між версіями |
| `check-jsonschema` | 0.39.0 (на `jsonschema` 4.26.0) | `pip index versions`, локальний прогін | вбудовані схеми оновлюються разом із ним |
| PyYAML | 6.0.4 | залежність yamllint; `yaml.safe_load` у скрипті | YAML 1.1: `on` → `True` |
| `ArduCopter` SITL | 4.7.2, `--defaults copter.parm,<aircraft>.param`, `-w` | прогін автотесту нижче | без `-w` в EEPROM лишаються старі значення |
| `RTL_ALT_M` / `RTL_ALT` | 4.7 / до 4.7 (см) | `mode_rtl.cpp` | правило має знати обидва імені |
| `ARMING_SKIPCHK` / `ARMING_CHECK` | 4.7 / до 4.7 | `AP_Arming.cpp` | те саме |

{{diagram:ci-config-check-chain|Job config-ci — чотири перевірки поспіль через &&: схема ловить одрук у маніфесті, скрипт інваріантів — зламаний failsafe і diff не тієї версії; будь-яка червона перевірка зупиняє злиття.}}

### SITL-автотест
ArduPilot у CI (Ubuntu runner):
1. зібрати SITL (`./waf configure --board sitl && ./waf copter`) або взяти готовий образ
2. запустити `sim_vehicle.py` без GUI з `--add-param-file params.param`
3. скрипт pymavlink: армінг у Guided, зліт на 10 м, `SIM_RC_FAIL = 1` → чекати режиму RTL/LAND протягом 5 с → `assert`
4. далі окремим прогоном (з `SIM_RC_FAIL = 0`) — місія з 4 точок → `assert` досягнення
Час — 2–4 хвилини (орієнтир курсу; один прогін `sitl_fs_test.py` у лабораторній — близько хвилини). `Tools/autotest` від ArduPilot — приклад того, як це зроблено в розробників (`autotest.py test.Copter.ThrottleFailsafe`).

Головна пастка автотесту — він може перевіряти не твій конфіг. Тест, який сам виставляє `FS_THR_ENABLE = 1` перед перевіркою (так зроблено навчальний `examples/sitl-pymavlink/test_failsafe.py` у репозиторії курсу — щоб задокументувати очікування), пройде з будь-яким `.param` у репозиторії. Тест парку має лише завантажити конфіг апарата й нічого в ньому не виправляти: `arducopter -w --defaults copter.parm,arduhex/ardupilot/params.param` (ключ `-w` стирає емульовану EEPROM, і значення беруться з файлів типових значень; без нього в SITL лишаться параметри минулого запуску). Перевірка того, що тест уміє падати, — mutation test: підмінити `FS_THR_ENABLE` на 0 і переконатися, що результат червоний. У лабораторній обидва прогони зроблено на ArduCopter 4.7.2 SITL: з виправленим конфігом — `PASS: mode RTL 1.0 s after RC loss`, з мутантом — `FAIL: mode still GUIDED 5 s after RC loss`, по хвилині на прогін.

{{diagram:ci-sitl-failsafe-seq|SITL-автотест покроково: після SIM_RC_FAIL = 1 режим зобов'язаний змінитися на RTL або LAND за 5 с, інакше assert падає і PR не зливається.}}

Betaflight: SITL-збірка перевіряє компіляцію і CLI; для PID-логіки — юніт-тести `make test`. Для конфігів — скрипт інваріантів. Збирання SITL Betaflight і прогін `diff all` через неї — у модулі про автоматизацію CLI: так можна перевірити в CI, що `diff all` вставляється в потрібну версію без помилок `INVALID NAME`.

### Рев'ю
PR = зміна + причина + доказ (лог до/після, спектр, число). Чек-лист self-review (рецензент тут — ти сам): причина зрозуміла? ризик (failsafe, мотори, ліміти)? перевірено в SITL/на стенді? відкат описано? Порядок для однієї людини: PR з описом, CI зелений, мерж через день (орієнтир курсу: ефект «ранок вечора мудріший») — і перед мержем перевірити свій же PR за цими чотирма запитаннями.

### Релізи і відкат
Тег `viking-v12` на коміт, з яким літали; `CHANGELOG.md` за версіями; реліз у GitHub із доданими `diff all`/`.param` і логом контрольного польоту. Відкат — `git checkout viking-v11 -- viking/` і завантаження конфігу. Прошивка — її версія і збірковий ключ (Betaflight: `version` і BUILD KEY зі `status`; ArduPilot: повідомлення `AUTOPILOT_VERSION` або `version` у MAVProxy) у README релізу.

{{diagram:config-ci|Зміна конфігу як зміна коду: зняти, закомітити, перевірити інваріанти й SITL, відрецензувати, випустити з можливістю відкату.}}

### Місце в системі

- **Отримує:** `diff all` Betaflight (`bf-cli-automation`) і `.param` ArduPilot; правила-інваріанти з модулів про failsafe (`bf-failsafe`, `ap-safety-fs`); таблиці перейменувань між версіями (`bf-intro`); SITL для автотесту (`ap-sitl`); функції аналізу логів контрольних польотів (`data-python`).
- **Віддає:** тег конфігурації, з якою літали, — у журнал тестів і пакет документації (`eng-systems`); історію змін із причиною і логом; перевірений відкат; червоний CI до того, як зламаний конфіг потрапить на апарат.
- **Якщо помилитися тут:** конфіг після оновлення прошивки завантажено без перевірки інваріантів → параметр перейменовано, failsafe мовчки не працює; це виявиться під час утрати RC у полі (`ap-safety-fs`). Автотест сам виставив `FS_THR_ENABLE` → зелений CI зі зламаним конфігом. Коміт без причини й логу → за місяць незрозуміло, навіщо змінювали D, і налаштування починають заново (`bf-pid`).

## practice
> **Паспорт лабораторної**
> - **Мета:** завести конфіги парку в git з маніфестом, схемою та інваріантами, прогнати CI локально на п'яти випадках, довести SITL-тестом failsafe на `.param` апарата і звірити апарат із тегом
> - **Обладнання та ПЗ:** Python 3.13, `pip install yamllint==1.38.0 check-jsonschema==0.39.0`, git і GitHub Actions, ArduPilot SITL; для заліза — апарати на Betaflight і ArduPilot, пульт
> - **Вихідні дані:** `viking/betaflight/diff-all.txt` — `diff all` із SITL Betaflight 4.5.3; `arduhex/ardupilot/params.param` — 1015 параметрів ArduCopter 4.7.2; маніфест, схема і скрипти — у тексті кроків
> - **Кроки:** 1–4 — локально (репозиторій, експорт, `check_configs.py` і workflow, `bash run_ci_lab.sh` на випадках A–E); 5 — SITL (`sitl_fs_test.py` на виправленому конфігу й мутанті, PR); перехід на залізо — стіл без пропелерів, потім поле
> - **Очікуваний результат:** вивід п'яти випадків із кількістю помилок та exit code; пара `PASS: mode RTL` / `FAIL: mode still GUIDED`; PR зі зміною, причиною і доказом; порожня різниця «апарат − тег»
> - **Критерії зарахування:** A — `1 ERROR(S)` у `viking` і `5 ERROR(S)` у `arduhex`, exit code 1; B — `OK`, exit code 0; C — одна помилка `FS_THR_ENABLE`; D — дві у `viking`; E — дві помилки схеми; на залізі — різниця «апарат − тег» порожня для обох стеків, тег на коміті із зеленим CI, польовий failsafe дає режим, перевірений у SITL; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** мутант теж дає PASS — тест сам виставляє `FS_THR_ENABLE` або SITL запущено без `-w`; немає помилки `RTL_ALT_M` у `arduhex` — поріг 15 м замість 25 м з маніфесту; `yamllint` свариться на `on:` — немає `check-keys: false` у `.yamllint`
> - **Безпека:** пропелери зняті на столі; поле: 5 м, нікого ближче за 15 м (7″ і більші та X8 — 30 м), спостерігач, спершу RTL з тумблера; режим не змінився за 2 × `RC_FS_TIMEOUT` — увімкнути пульт, стік газу в середину, змінити режим (перевести тумблер), сідати вручну; DROP у польоті не перевіряють; файл ≠ тег — не літати

Головний шлях — локальний прогін тих самих команд, що у workflow, на справжніх файлах: `viking/betaflight/diff-all.txt` — `diff all` із SITL Betaflight 4.5.3 (лабораторна модуля про автоматизацію CLI: `failsafe_delay = 10`, `failsafe_procedure = GPS-RESCUE`, `d_roll = 30`, `d_min_roll = 20`, `feature -GPS`); `arduhex/ardupilot/params.param` — 1015 параметрів ArduCopter 4.7.2 з логу SITL (лабораторна модуля «Python для аналізу польотних даних», там `FS_THR_ENABLE = 0` заради RC override; зразок у `examples/eng-ci-configs/fleet/` — той самий сценарій, проганий як гексакоптер X: `--model hexax`, `FRAME_CLASS = 2`, `FRAME_TYPE = 1`). Оточення: Python 3.13, `pip install yamllint==1.38.0 check-jsonschema==0.39.0` (PyYAML 6.0.4 приходить залежністю).

### Крок 1. Репозиторій
Структура вище; перший коміт — поточні конфіги з README (залізо, версії). `.gitattributes` для LFS на `.bin/.BFL`. Маніфест, схема й налаштування лінтера:

```text
# --- fleet.yaml ---
# Fleet manifest: one entry per aircraft; CI validates it against schema/fleet.schema.json
site:
  name: field-north
  obstacle_m: 25            # tallest obstacle around the field, m (RTL must clear it)
craft:
  - name: viking
    stack: betaflight
    firmware: "4.5.3"
    config: viking/betaflight/diff-all.txt
  - name: arduhex
    stack: ardupilot
    firmware: "4.7.2"
    config: arduhex/ardupilot/params.param

# --- schema/fleet.schema.json ---
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "required": ["site", "craft"],
  "additionalProperties": false,
  "properties": {
    "site": {
      "type": "object",
      "required": ["name", "obstacle_m"],
      "properties": {
        "name": {"type": "string"},
        "obstacle_m": {"type": "number", "minimum": 0, "maximum": 300}
      }
    },
    "craft": {
      "type": "array",
      "minItems": 1,
      "items": {
        "type": "object",
        "required": ["name", "stack", "firmware", "config"],
        "additionalProperties": false,
        "properties": {
          "name": {"type": "string", "pattern": "^[a-z0-9_-]{1,16}$"},
          "stack": {"enum": ["betaflight", "ardupilot"]},
          "firmware": {"type": "string", "pattern": "^[0-9]+\\.[0-9]+\\.[0-9]+$"},
          "config": {"type": "string"}
        }
      }
    }
  }
}

# --- .yamllint ---
extends: default
rules:
  line-length: {max: 120}
  truthy: {allowed-values: ["true", "false"], check-keys: false}
  comments: {min-spaces-from-content: 1}
  document-start: disable
```

**Що це за блок.** Це три файли в одному блоці, кожен починається з рядка `# --- name ---`. Розділи їх і збережи кожен під його іменем у своїй теці `fleet/`, репозиторії з кроку 1: `fleet.yaml` у корені, `schema/fleet.schema.json` і `.yamllint`; самі рядки `# --- … ---` у файли не входять, їх не копіюй. Порожній рядок перед кожним із них теж не копіюй: `fleet.yaml` має закінчуватися одразу після свого останнього рядка, бо `yamllint` вважає порожній рядок у кінці файлу помилкою (`too many blank lines`). Два файли апаратів, на які посилається маніфест, вже лежать у репозиторії курсу, в `examples/eng-ci-configs/fleet/`: скопіюй звідти `viking/betaflight/diff-all.txt` і `arduhex/ardupilot/params.param` за тими самими шляхами всередині своєї `fleet/`. Якщо ти робив названі вище попередні лабораторні, можеш покласти туди свої файли.

### Крок 2. Експорт скриптом
`export_bf.py` або `param save` за командою; коміт «snapshot before tuning». Для лабораторної експорт уже зроблено: файли вище взято з двох SITL-прогонів без ручних правок (у `.param` вилучено лише рядки `SIM_*`).

### Крок 3. Інваріанти + CI
`check_configs.py` з 5+ правилами; `.github/workflows/config-ci.yml`: ті самі чотири перевірки, що ти ганяєш локально. Зламати правило навмисно → CI червоний → виправити.

```python
"""Check every config listed in fleet.yaml against invariants. Exit 1 on any ERROR.
Betaflight: `diff all` text (4.5.x / 2025.12.x). ArduPilot: .param ("NAME,VALUE" or "NAME VALUE").
"""
import os, re, sys
import yaml  # PyYAML 6.0.4

BF_RENAMED_2025 = {f"d_min_{a}": f"d_max_{a}" for a in ("roll", "pitch", "yaw")}  # meaning flipped too


def load_bf(path):
    text = open(path, encoding="utf-8").read()
    ver = re.search(r"^# Betaflight / \S+ \(\S+\) (\S+)", text, re.M)
    ctx, vals = "master", {}
    for line in text.splitlines():
        if m := re.match(r"(profile|rateprofile) (\d)\s*$", line):
            ctx = f"{m[1]} {m[2]}"
        elif m := re.match(r"set (\S+) = (.*?)\s*$", line):
            vals[(ctx, m[1])] = m[2]
    features = set(re.findall(r"^feature (-?\w+)", text, re.M))
    return (ver[1] if ver else None), vals, features


def check_bf(craft, errs):
    ver, vals, feats = load_bf(craft["config"])
    if ver != craft["firmware"]:
        errs.append(f"firmware in file {ver} != fleet.yaml {craft['firmware']} (bf-cli-automation)")
    major = int(craft["firmware"].split(".")[0])
    master = {k: v for (c, k), v in vals.items() if c == "master"}
    if major >= 2025:
        for (c, k) in vals:
            if k in BF_RENAMED_2025:
                errs.append(f"{c}: {k} does not exist in 2025.12, now {BF_RENAMED_2025[k]} "
                            "with the opposite meaning (bf-intro)")
    if master.get("failsafe_procedure") == "GPS-RESCUE" and "-GPS" in feats:
        errs.append("failsafe_procedure = GPS-RESCUE without feature GPS: firmware resets it "
                    "to DROP on save (config.c validateAndFixConfig) (bf-failsafe)")
    if int(master.get("failsafe_delay", 15)) > 20:
        errs.append(f"failsafe_delay = {master['failsafe_delay']} x0.1 s > 2.0 s (bf-failsafe)")
    for (c, k), v in vals.items():
        if major >= 2025 and (m := re.match(r"d_max_(roll|pitch|yaw)$", k)):
            d = vals.get((c, f"d_{m[1]}"))
            if d is not None and 0 < int(v) < int(d):
                errs.append(f"{c}: {k} = {v} < d_{m[1]} = {d}: zeroed on save (bf-pid)")


def load_ap(path):
    params = {}
    for line in open(path, encoding="utf-8"):
        if m := re.match(r"\s*([A-Z][A-Z0-9_]*)[,\s]+(-?[\d.]+(?:[eE][-+]?\d+)?)\s*(#.*)?$", line):
            params[m[1]] = float(m[2])
    return params


def check_ap(craft, site, errs):
    p = load_ap(craft["config"])
    if len(p) < 300:
        errs.append(f"only {len(p)} parameters: partial export? (eng-ci-configs)")
    rtl_m = p["RTL_ALT_M"] if "RTL_ALT_M" in p else p.get("RTL_ALT", -100) / 100  # cm before 4.7
    skip = p.get("ARMING_SKIPCHK", 0 if p.get("ARMING_CHECK", 1) == 1 else 1)   # 4.7 rename
    rules = [("FS_THR_ENABLE", p.get("FS_THR_ENABLE", 0) != 0, "RC failsafe must act (ap-safety-fs)"),
             ("BATT_FS_LOW_ACT", p.get("BATT_FS_LOW_ACT", 0) != 0, "low battery must act (ap-safety-fs)"),
             ("FENCE_ENABLE", p.get("FENCE_ENABLE", 0) == 1, "geofence on for field flights (ap-safety-fs)"),
             ("RTL_ALT_M", rtl_m >= site["obstacle_m"],
              f"RTL altitude {rtl_m:g} m must clear obstacles {site['obstacle_m']} m (ap-safety-fs)"),
             ("ARMING_SKIPCHK", skip == 0, "no arming checks skipped (ap-safety-fs)"),
             ("INS_HNTCH_ENABLE", p.get("INS_HNTCH_ENABLE", 0) == 1, "harmonic notch configured (ap-tuning)")]
    errs += [f"{name}: {why}" for name, ok, why in rules if not ok]


if __name__ == "__main__":
    fleet = yaml.safe_load(open(sys.argv[1], encoding="utf-8"))
    os.chdir(os.path.dirname(os.path.abspath(sys.argv[1])))
    bad = 0
    for craft in fleet["craft"]:
        errs = []
        if not os.path.isfile(craft["config"]):
            errs.append(f"config file {craft['config']} missing")
        elif craft["stack"] == "betaflight":
            check_bf(craft, errs)
        else:
            check_ap(craft, fleet["site"], errs)
        print(f"{craft['name']:8s} {craft['stack']:10s} {craft['firmware']:9s} "
              f"{'OK' if not errs else str(len(errs)) + ' ERROR(S)'}")
        for e in errs:
            print("   ERROR", e)
        bad += len(errs)
    sys.exit(1 if bad else 0)
```

**Куди це покласти.** Збережи блок як `fleet/tools/check_configs.py` — за цим шляхом його викликають workflow і скрипт кроку 4. Крім Python 3 йому потрібен PyYAML, який встановлюється разом із `yamllint` з картки лабораторної (`pip install yamllint==1.38.0 check-jsonschema==0.39.0`). Встановлюй їх в одне віртуальне середовище, як у `tools-overview`, і туди ж додай pymavlink для кроку 5: скрипти нижче викликають `python3 -I`, а він не бачить пакети, встановлені через `pip install --user`. Запускай його зсередини `fleet/` як `python3 tools/check_configs.py fleet.yaml`: він друкує рядок на кожен апарат з `OK` або кількістю помилок, потім по рядку `ERROR` на кожне порушене правило й виходить із кодом 1, якщо є хоч одна помилка, — саме це робить CI червоним.

```yaml
# .github/workflows/config-ci.yml
name: config-ci
on:
  pull_request:
  push:
    branches: [main]
permissions:
  contents: read
jobs:
  validate:
    runs-on: ubuntu-24.04
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1  # v7.0.1
      - uses: actions/setup-python@6d4fd22b20465ccc0f7354476588e8df7c9ca0e0  # v7.1.0
        with:
          python-version: "3.13"
      - run: pip install yamllint==1.38.0 check-jsonschema==0.39.0
      - name: YAML style
        run: yamllint --strict .
      - name: Fleet manifest schema
        run: check-jsonschema --schemafile schema/fleet.schema.json fleet.yaml
      - name: Workflow schema
        run: check-jsonschema --builtin-schema vendor.github-workflows .github/workflows/*.yml
      - name: Config invariants
        run: python3 tools/check_configs.py fleet.yaml
```

**Куди це покласти.** Збережи блок як `fleet/.github/workflows/config-ci.yml`. На твоєму комп'ютері він нічого не робить: коли `fleet/` стане репозиторієм на GitHub, GitHub Actions запускатиме його на кожен pull request і на кожен push у `main` на чистій машині з Ubuntu й показуватиме в PR зелену галочку або червоний хрестик. Чотири іменовані кроки — ті самі перевірки, які ти запускаєш вручну в кроці 4; довгі шістнадцяткові рядки після `@` закріплюють точні версії двох actions.

Правила, чиї параметри перейменовано між версіями (`RTL_ALT` → `RTL_ALT_M` у 4.7), тримай з обома іменами або перевіряй версію прошивки з README апарата. Для Betaflight — той самий підхід за рядками `set name = value` з `diff all`.

### Крок 4. Прогнати CI локально: п'ять випадків
Скрипт нижче виконує ланцюжок перевірок із workflow (через `&&`, як у job) п'ять разів:
- (A) знімок, як вивантажено
- (B) виправлення — RC- і батарейний failsafe, геозона, RTL 30 м, notch, failsafe Betaflight `DROP`
- (C) mutation test — `FS_THR_ENABLE` назад у 0
- (D) у маніфесті прошивку viking підняли до 2025.12.5, а `diff all` залишили від 4.5.3
- (E) одрук у маніфесті
Запуск: `bash run_ci_lab.sh <копія fleet/>` — копія, бо скрипт змінює файли через `sed`.

```bash
#!/bin/bash
# Local run of the config-ci job, step by step (same commands as .github/workflows/config-ci.yml).
cd "$1" || exit 2
ci() { yamllint --strict . && check-jsonschema --schemafile schema/fleet.schema.json fleet.yaml \
       && check-jsonschema --builtin-schema vendor.github-workflows .github/workflows/*.yml \
       && python3 -I tools/check_configs.py fleet.yaml; echo "CI exit code: $?"; }
p=arduhex/ardupilot/params.param; d=viking/betaflight/diff-all.txt
echo "== A. snapshot as exported"; ci
echo "== B. fix: RC/battery failsafe, fence, RTL 30 m, notch; BF failsafe DROP"
sed -i -e 's/^FS_THR_ENABLE,0$/FS_THR_ENABLE,1/' -e 's/^BATT_FS_LOW_ACT,0$/BATT_FS_LOW_ACT,2/' \
       -e 's/^FENCE_ENABLE,0$/FENCE_ENABLE,1/' -e 's/^RTL_ALT_M,15$/RTL_ALT_M,30/' \
       -e 's/^INS_HNTCH_ENABLE,0$/INS_HNTCH_ENABLE,1/' $p
sed -i 's/^set failsafe_procedure = GPS-RESCUE$/set failsafe_procedure = DROP/' $d; ci
echo "== C. mutation test: FS_THR_ENABLE back to 0"
sed -i 's/^FS_THR_ENABLE,1$/FS_THR_ENABLE,0/' $p; ci
sed -i 's/^FS_THR_ENABLE,0$/FS_THR_ENABLE,1/' $p
echo "== D. firmware bumped in fleet.yaml, diff left from 4.5.3"
sed -i 's/firmware: "4.5.3"/firmware: "2025.12.5"/' fleet.yaml; ci
echo "== E. typo in the manifest: stack: inav, firmware: 4.7"
sed -i -e 's/stack: ardupilot/stack: inav/' -e 's/firmware: "4.7.2"/firmware: "4.7"/' fleet.yaml; ci
```

**Як запустити.** Збережи блок як `run_ci_lab.sh` поруч із `fleet/`, а не всередині, зроби копію командою `cp -r fleet fleet-lab` і набери `bash run_ci_lab.sh fleet-lab` у терміналі Linux або WSL (у macOS `sed -i` працює інакше). Потрібні ті самі пакети, що й для `check_configs.py` вище, і обидва файли апаратів на місці. Скрипт п'ять разів проганяє чотири перевірки workflow: A на файлах як є, потім від B до E після правок копії через `sed`, і після кожного прогону друкує `CI exit code:` із кодом; 0 означає, що CI був би зеленим, будь-який інший — червоним. Порівняй свій вивід із блоком нижче порядково.

```text
== A. snapshot as exported
ok -- validation done
ok -- validation done
viking   betaflight 4.5.3     1 ERROR(S)
   ERROR failsafe_procedure = GPS-RESCUE without feature GPS: firmware resets it to DROP on save (config.c validateAndFixConfig) (bf-failsafe)
arduhex  ardupilot  4.7.2     5 ERROR(S)
   ERROR FS_THR_ENABLE: RC failsafe must act (ap-safety-fs)
   ERROR BATT_FS_LOW_ACT: low battery must act (ap-safety-fs)
   ERROR FENCE_ENABLE: geofence on for field flights (ap-safety-fs)
   ERROR RTL_ALT_M: RTL altitude 15 m must clear obstacles 25 m (ap-safety-fs)
   ERROR INS_HNTCH_ENABLE: harmonic notch configured (ap-tuning)
CI exit code: 1
== B. fix: RC/battery failsafe, fence, RTL 30 m, notch; BF failsafe DROP
ok -- validation done
ok -- validation done
viking   betaflight 4.5.3     OK
arduhex  ardupilot  4.7.2     OK
CI exit code: 0
== C. mutation test: FS_THR_ENABLE back to 0
ok -- validation done
ok -- validation done
viking   betaflight 4.5.3     OK
arduhex  ardupilot  4.7.2     1 ERROR(S)
   ERROR FS_THR_ENABLE: RC failsafe must act (ap-safety-fs)
CI exit code: 1
== D. firmware bumped in fleet.yaml, diff left from 4.5.3
ok -- validation done
ok -- validation done
viking   betaflight 2025.12.5 2 ERROR(S)
   ERROR firmware in file 4.5.3 != fleet.yaml 2025.12.5 (bf-cli-automation)
   ERROR profile 0: d_min_roll does not exist in 2025.12, now d_max_roll with the opposite meaning (bf-intro)
arduhex  ardupilot  4.7.2     OK
CI exit code: 1
== E. typo in the manifest: stack: inav, firmware: 4.7
Schema validation errors were encountered.
  fleet.yaml::$.craft[1].stack: 'inav' is not one of ['betaflight', 'ardupilot']
  fleet.yaml::$.craft[1].firmware: '4.7' does not match '^[0-9]+\\.[0-9]+\\.[0-9]+$'
CI exit code: 1
```

Що доводить вивід. У випадку A спіймано всі шість порушень, що є у файлах: п'ять у `arduhex` і тихе виправлення failsafe у `viking`; exit code 1 — PR з таким знімком не зіллється. B — зелений, і це єдиний зелений: отже, правила не «завжди червоні». C — рівно одна помилка на рівно одну мутацію. D — перевірка версії спрацювала раніше за правила: файл 4.5.3 під прошивку 2025.12.5 дає і розбіжність версії, і застаріле ім'я `d_min_roll`. E — схема зупинила job до перевірки конфігів, із зазначенням шляху `$.craft[1].stack`.

### Крок 5. SITL-тест failsafe на конфігу парку
`sitl_fs_test.py` — тест, який не чіпає `FS_THR_ENABLE`, а завантажує `.param` апарата через `--defaults`. Запуск на виправленому конфігу і на мутанті:

```python
"""RC-failsafe test of the FLEET config in ArduCopter SITL: loads copter.parm + the aircraft's .param,
never sets FS_THR_ENABLE itself. Exit 0 = RTL/LAND within 5 s of SIM_RC_FAIL=1, else 1.
Usage: python3 -I sitl_fs_test.py <arducopter> <copter.parm> <aircraft.param> <workdir>
"""
import os, subprocess, sys, time
from pymavlink import mavutil

ardu, parm, fleet, work = sys.argv[1:5]
os.makedirs(work, exist_ok=True)
I = 23                                                 # TCP 5990
sitl = subprocess.Popen([ardu, "-S", "--model", "hexax", "--speedup", "1", "-I", str(I), "-w",
                         "--defaults", f"{parm},{os.path.abspath(fleet)}", "--home", "50.45,30.52,100,0"],
                        cwd=work, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
code = 1
try:
    time.sleep(2)
    m = mavutil.mavlink_connection(f"tcp:127.0.0.1:{5760 + 10 * I}")
    m.wait_heartbeat(timeout=30)
    m.mav.request_data_stream_send(m.target_system, m.target_component,
                                   mavutil.mavlink.MAV_DATA_STREAM_ALL, 10, 1)
    m.param_fetch_one("FS_THR_ENABLE")
    p = m.recv_match(type="PARAM_VALUE", blocking=True, timeout=5)
    print("FS_THR_ENABLE in SITL =", p.param_value)
    t_end = time.time() + 180
    while time.time() < t_end:                         # wait for GPS-based EKF
        msg = m.recv_match(type="STATUSTEXT", blocking=True, timeout=1)
        if msg and "using GPS" in msg.text:
            break
    m.set_mode("GUIDED")
    for _ in range(60):
        m.arducopter_arm(); time.sleep(1)
        m.recv_match(type="HEARTBEAT", blocking=True, timeout=2)
        if m.motors_armed():
            break
    m.mav.command_long_send(m.target_system, m.target_component,
                            mavutil.mavlink.MAV_CMD_NAV_TAKEOFF, 0, 0, 0, 0, 0, 0, 0, 10)
    time.sleep(12)
    m.mav.param_set_send(m.target_system, m.target_component, b"SIM_RC_FAIL", 1,
                         mavutil.mavlink.MAV_PARAM_TYPE_REAL32)  # simulated RC loss
    t0 = time.time(); seen = None
    while time.time() - t0 < 5:
        hb = m.recv_match(type="HEARTBEAT", blocking=True, timeout=1)
        seen = mavutil.mode_string_v10(hb) if hb else seen
        if seen in ("RTL", "LAND", "SMART_RTL"):
            print(f"PASS: mode {seen} {time.time() - t0:.1f} s after RC loss"); code = 0
            break
    else:
        print(f"FAIL: mode still {seen} 5 s after RC loss")
finally:
    sitl.terminate(); sitl.wait()
sys.exit(code)
# python3 -I sitl_fs_test.py arducopter copter.parm run/arduhex/ardupilot/params.param fs_ok   (after case B)
# FS_THR_ENABLE in SITL = 1.0
# PASS: mode RTL 1.0 s after RC loss          exit=0, 60 s
# python3 -I sitl_fs_test.py arducopter copter.parm mut.param fs_mut                     (FS_THR_ENABLE,0)
# FS_THR_ENABLE in SITL = 0.0
# FAIL: mode still GUIDED 5 s after RC loss   exit=1, 64 s
```

**Як запустити.** Потрібні збірка ArduCopter для SITL (`./waf configure --board sitl && ./waf copter` у дереві ArduPilot, як в `ap-sitl`) і pymavlink (`python3 -m pip install pymavlink` у тому самому віртуальному середовищі). Збережи блок як `sitl_fs_test.py` і передай йому чотири шляхи, як показують рядки-коментарі в його кінці: бінарник `arducopter` (`build/sitl/bin/arducopter` у дереві), `copter.parm` (у `Tools/autotest/default_params/` дерева), `.param` апарата й нову робочу теку. Він запускає SITL із цими значеннями за замовчуванням, чекає GPS, армується в GUIDED, злітає на 10 м, вимикає симульований пульт (`SIM_RC_FAIL`) і 5 с стежить за режимом. `PASS: mode RTL` з кодом виходу 0 — це виправлений конфіг; `FAIL: mode still GUIDED` з кодом 1 — мутант, копія `mut.param` з рядком `FS_THR_ENABLE,0`. Кожен прогін триває близько хвилини. Запускай `sitl_fs_test.py` лише із SITL: ніколи не давай йому адресу реального польотного контролера, бо він армить і злітає.

Порівняти з навчальною заготовкою з репозиторію курсу: [examples/sitl-pymavlink](https://github.com/irreligious86/UAV-Education/tree/main/examples/sitl-pymavlink) (`test_failsafe.py` + `ci.yml`). Заготовка сама ставить `FS_THR_ENABLE = 1` і закріплена на `actions/checkout@v4` за тегом — для парку візьми підхід із `sitl_fs_test.py` і SHA з таблиці теорії. Один PR зі зміною параметра, описом, CI і мержем.

### Перехід на реальне залізо
CI перевіряє файли, а не апарат, тому останній крок — звірити, що на апараті те саме, що в git. Пропелери зняті. Betaflight: після завантаження конфігу зняти `diff all` тією самою командою, що й для репозиторію, і порівняти з файлом із тегу за ключами (`parse_diff` з модуля про автоматизацію CLI) — різниця має бути порожньою; якщо прошивка щось виправила під час `save`, різниця це покаже. ArduPilot: `param fetch` + `param save` і `diff` з файлом із тегу; далі етапи перевірки failsafe з `f-safety` («Перевірка failsafe: чотири етапи») як в `ap-safety-fs`: на столі, пропелери зняті, заармити в STABILIZE з газом на нулі, вимкнути пульт → дизарм приблизно через 1 с; потім на 5 м, нікого ближче за 15 м (для 7″ і більших та для X8 — 30 м), зі спостерігачем, спершу RTL з тумблера (`RCx_OPTION = 4`), і лише потім вимкнення пульта; очікуваний режим — RTL або LAND за час `RC_FS_TIMEOUT`. Переривання: якщо за 2 × `RC_FS_TIMEOUT` (2 с) режим не змінився на RTL або LAND — увімкнути пульт, змінити режим і сідати вручну. Для апарата на Betaflight (failsafe DROP) перевірка закінчується на столі: DROP у польоті ніколи не перевіряють. Перервати: будь-яка відмінність файлу на апараті від тегу — не літати, доки її не пояснено. Критерії на залізі: різниця «апарат − тег» порожня для обох стеків; тег релізу вказує на коміт із зеленим CI; польовий failsafe-тест дає той режим, який перевіряв SITL.

Самоперевірка: лабораторну виконано, коли (локально) випадок A друкує `1 ERROR(S)` у `viking` і `5 ERROR(S)` у `arduhex` з exit code 1; випадок B — `OK` в обох і exit code 0; C — рівно одна помилка `FS_THR_ENABLE` і exit code 1; D — дві помилки у `viking` (версія і `d_min_roll`); E — дві помилки схеми зі шляхами `$.craft[1].stack` і `$.craft[1].firmware`; (SITL) виправлений конфіг дає `PASS: mode RTL`, мутант із `FS_THR_ENABLE = 0` — `FAIL: mode still GUIDED`; у PR є зміна, причина й доказ, і перед мержем ти сам перевірив його за чек-листом self-review з теорії: на кожне з чотирьох запитань (причина, ризик, перевірка, відкат) в описі PR є письмова відповідь.

**Еталон для самоперевірки.** Правильний результат — вивід кроку 4 рядок у рядок (кількість помилок і exit code) і пара PASS/FAIL кроку 5; час RTL після втрати RC — близько 1 с. Типові хибні:
1. мутант теж дає PASS — тест виставляє `FS_THR_ENABLE` сам або SITL запущено без `-w`, і він узяв параметри з EEPROM минулого прогону
2. у випадку A у `arduhex` немає помилки `RTL_ALT_M` — у правилі стоїть поріг 15 м замість висоти перешкод 25 м з маніфесту, або скрипт шукає `RTL_ALT` і ділить 15 на 100
3. `yamllint` червоний на workflow з `truthy` — немає `check-keys: false` у `.yamllint`
4. випадок E проходить схему — у схемі немає `additionalProperties: false` або `enum` у `stack`.

## diagnostics
- **Симптом:** diff all щоразу відрізняється повністю
  - Можлива причина: порядок/коментарі/дата у вивантаженні.
  - Що зробити: нормалізація й сортування перед комітом; порівняння за ключами, а не за рядками.
- **Симптом:** SITL у CI не стартує/таймаут
  - Можлива причина: збирання довге, немає `--no-mavproxy`/headless, порти.
  - Що зробити: кеш збирання або готовий образ, headless-запуск, очікування heartbeat із таймаутом; `timeout-minutes` у job.
- **Симптом:** тест проходить, хоча failsafe зламаний
  - Можлива причина: assert перевіряє не те (режим не читається), тест не чекає, або тест сам виставляє параметр, який перевіряє.
  - Що зробити: перевірити, що тест падає на зламаному конфігу (mutation test); тест лише завантажує `.param` (`--defaults … -w`).
- **Симптом:** не пам'ятаю, з яким конфігом літав того разу
  - Можлива причина: немає тегів/релізів.
  - Що зробити: тег на кожен польотний конфіг, лог до релізу.
- **Симптом:** CI «раптом» почервонів без змін у репозиторії
  - Можлива причина: плаваючі версії — `ubuntu-latest`, `@v7`, `pip install` без `==`.
  - Що зробити: закріпити образ, дії — за SHA, пакети — за версією; оновлювати їх окремим PR.
- **Симптом:** `yamllint` свариться на `on:` у workflow
  - Можлива причина: правило `truthy` перевіряє ключі; у YAML 1.1 `on` — булеве.
  - Що зробити: `truthy: {check-keys: false}` у `.yamllint`.
- **Симптом:** правило RTL проходить на старому конфігу з RTL 15 м
  - Можлива причина: конфіг до 4.7 — параметр `RTL_ALT` у сантиметрах, а правило читає лише `RTL_ALT_M`.
  - Що зробити: правило з обома іменами й переведенням одиниць; версія прошивки — з маніфесту.

## references
- GitHub Docs — GitHub Actions workflows | https://docs.github.com/en/actions/writing-workflows | primary | A
- actions/checkout (теги, action.yml) | https://github.com/actions/checkout | primary | A
- actions/setup-python (теги, action.yml) | https://github.com/actions/setup-python | primary | A
- check-jsonschema — documentation | https://check-jsonschema.readthedocs.io/ | primary | A
- yamllint — documentation (rules: truthy) | https://yamllint.readthedocs.io/ | primary | A
- ArduPilot — Autotest framework (Tools/autotest) | https://ardupilot.org/dev/docs/the-ardupilot-autotest-framework.html | primary | A
- ArduPilot — source code Copter-4.7.3 (ArduCopter/mode_rtl.cpp, libraries/AP_Arming/AP_Arming.cpp; the lab ran on 4.7.2) | https://github.com/ArduPilot/ardupilot/tree/Copter-4.7.3 | primary | A
- Betaflight — Command Line Interface (CLI) | https://betaflight.com/docs/wiki/guides/current/Cli | primary | A

## checklist
- Конфіги в git з комітами «що і навіщо», маніфест парку під схемою
- Експорт конфігів скриптом, нормалізований, перевірений на повноту
- Інваріанти перевіряються в CI і знають перейменування між версіями
- Дії закріплено за SHA, образ і пакети — за версією
- SITL-тест failsafe завантажує конфіг парку й падає на зламаному конфігу
- Релізи тегами, відкат відпрацьовано

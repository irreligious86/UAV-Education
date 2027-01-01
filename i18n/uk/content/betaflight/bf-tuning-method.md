---
id: bf-tuning-method
title: "Метод A/B: тюнінг як експеримент"
level: L2
readingTime: 45 хв
firmware: Betaflight 4.5 (звірено з вихідним кодом 4.5.3); відмінності 2025.12 позначено
status: published
added: 2026-11-25
tags:
  - Betaflight
  - тюнінг
  - Blackbox
  - A/B
  - статистика
related:
  - bf-pid
  - bf-blackbox
  - bf-motor-balance
  - bf-adjustments
  - bf-filters
  - data-python
  - math-prob-est
next:
  - bf-adjustments
source: i18n/en/content/betaflight/bf-tuning-method.md
source_hash: 71cd3b5c20cd
---

## summary
«З новим D стало м'якше» — гіпотеза, а не результат. Після цього уроку ти зможеш чесно порівняти два налаштування: спланувати експеримент (одна зміна, одна програма польоту, порядок ABBA), відлітати його і дати вирішити числам із логу, а не відчуттям. Лабораторна — невелика програма на Python, для основного шляху дрон не потрібен: на вигаданих польотах із відомим ефектом одна пара польотів нічого не вирішує, п'ять пар у порядку ABBA ефект знаходять, а стільки ж польотів блоками його втрачають.

## theory
### Чому один політ нічого не доводить
Метрика пропвошу за двома польотами того самого налаштування відрізняється на 5–15 % (орієнтир курсу): інший порив, інша банка, пілот раніше підхопив газ. Розкид від польоту до польоту у відсотках від середнього називають **коефіцієнтом варіації** (CV); у моделі лабораторної CV ≈ 8 %.

Усі польоти з одним налаштуванням — це **плече**: плече A і плече B. Один політ A проти одного польоту B не дає оцінити розкид усередині плеча, і різницю в 13 % не відрізнити від шуму. У лабораторній одна пара польотів показує −32 % за перерегулюванням і −33 % за запасом моторів, хоча B їх не змінює взагалі.

Відчуття — джерело гіпотез, а не рішення. Пілот, який знає, що ввімкнув «новий кращий» профіль, летить і оцінює інакше (плацебо). У кейсі `bf-pid` (по одному польоту на профіль) лог підтримав «чіткіше» у SHARP і показав ціну +45 % шуму на моторах, яку руками не відчуєш; за мірками цього модуля це гіпотеза для A/B на 4–5 польотах на плече.

Змішувальні чинники (confounders) змінюються разом із налаштуванням і самі зсувають метрику. Приклад: на більш розрядженій банці пропвош зростає, і якщо B завжди дістається така банка, B виглядає гіршим із причини, яка з налаштуванням не пов'язана. Основні чинники і як тримати кожен:

| Чинник | Як спотворює | Як тримати |
|---|---|---|
| АКБ: заряд, просідання | на порожній банці зростають затримка і пропвош | одна партія, однаковий заряд і посадкова напруга; ABBA; `vbat_sag_compensation` однаковий |
| Нагрів моторів і ESC | метрики дрейфують до кінця сесії | однакова пауза між польотами, ABBA |
| Вітер | пропвош і похибка стеження | до 5 м/с (`bf-pid`), запис у журнал, ABBA |
| Пропи | зазубрина або інша партія змінюють вібрації | одні пропи на сесію; змінив — сесія заново |
| Пілот | різна різкість маневрів | одна програма, один пілот, сліпий вибір |
| Апарат | в «однакових» дронів різні ЦМ і мотори | A і B на одному апараті (`bf-motor-balance`) |

{{lesson:bf-motor-balance|Перекіс моторів і зміщений ЦМ зсувають усі метрики сильніше, ніж крок слайдера: спершу механіка, потім A/B.}}

### Дизайн експерименту
1. **Гіпотеза** з цільовою метрикою і порогом — до польотів. Приклад: «B (`d_roll`/`d_pitch` 40/46 → 46/52 у 4.5) знизить пропвош не менше ніж на 10 %, не піднявши шум на зависанні більше ніж на 10 %». Заздалегідь записаний поріг не дає потім вибрати метрику, яка «вийшла».
2. **Одна зміна.** A — контроль без правок, B відрізняється одним параметром або слайдером.
3. **Програма польоту** одна для всіх польотів (нижче), кожен маневр годує свою метрику.
4. **Порядок.** ABA: середнє двох A гасить лінійний дрейф. ABBA ABBA…: плечі отримують майже однаковий дрейф. ABAB теж працює, але у B завжди на політ більше дрейфу. Блоки AAAAA BBBBB — найгірший варіант: увесь дрейф сесії лягає на різницю.
5. **A/A-тест.** A проти A тією самою програмою показує власний шум метрики. Якщо він порівнянний з очікуваним ефектом, потрібно більше польотів або більший крок.
6. **Сліпий вибір.** Профіль на землі ставить помічник, пілот не знає, що летить, і записує оцінку 1–5 до розбору логу.

{{diagram:bf-ab-order|Кількість польотів однакова, вирішує порядок: у блоках AAAAA BBBBB дрейф вітру додав B зайві +15 % пропвошу і з'їв ефект −15 %, у порядку ABBA дрейф розділився майже порівну (+13.2 % і +13.8 %).}}

Програма польоту (близько 30 с, повторюється в кожному польоті; пороги розмітки — орієнтири курсу, ними користується скрипт лабораторної):

| Маневр | Як | Метрика | Як скрипт знаходить ділянку |
|---|---|---|---|
| Зависання | 5 с на 1.5–2 м, стіки в центрі | шум гіроскопа | \|setpoint\| < 20 °/с по всіх осях, газ 1300–1600, ≥ 2 с |
| Кидки по крену | 5 ривків на повний стік по 0.25 с, пауза 0.75 с, знак чергується | похибка стеження, перерегулювання | \|setpoint[0]\| > 200 °/с довше ніж 50 мс |
| Панч | газ 100 % на 1–1.5 с | запас моторів | `rcCommand[3]` > 1900 довше ніж 0.3 с |
| Спуски | 3 рази: газ у нуль на 1–1.5 с, підхоплення на 70 % | пропвош | `rcCommand[3]` < 1150 довше ніж 0.5 с |

Перші й останні 3 с логу відкидаються (зліт і посадка), як у `bf-pid`.

### Як перемикати A і B у Betaflight 4.5
Найкращі умови в A і B в одному польоті: одна банка, один вітер. Що вміє прошивка (перевірено за вихідним кодом):

- **Штатного способу перемкнути PID-профіль у польоті немає.** Тому порівняння PID-профілів — це окремі польоти, а профіль ти вибираєш на землі: стіками (газ униз + рискання вліво + крен вліво / тангаж від себе / крен вправо → профілі 1/2/3 у нумерації App, тобто `profile 0`/`1`/`2`, `fc/rc_controls.c`), через OSD-меню, у Betaflight App або командою `profile N` (N = 0–3; четвертий профіль — лише CLI, OSD або App). Самі коефіцієнти по MSP у польоті записати можна (`MSP_SET_PID`, `MSP_SET_PID_ADVANCED`, `MSP_SET_SIMPLIFIED_TUNING`, наприклад Lua-скриптом пульта): лише в RAM, без події в Blackbox — для A/B це не метод. Звідки це відомо: функції немає в `fc/rc_adjustments.h`, режиму — у `fc/rc_modes.h` (4.5.3 і 2025.12); `MSP_SELECT_SETTING` при армі PID-профіль мовчки ігнорує (`msp/msp.c`), стік-команди і вхід в OSD-меню стіками працюють лише без арму. У 4.5.3 є ще діра: OSD-меню, відкрите через CRSF-телеметрію, не перевіряє арм і дає змінити профіль у повітрі (у 2025.12 закрито) — це небезпечно і методом не є.
- **Профіль рейтів — тумблером:** у польоті він перемикається, але це лише рейти, експо і крива газу, PID там немає. Рядок для 3-позиційного AUX4 — `adjrange 0 0 3 900 2100 12 3 0 0`: функція 12 RATE_PROFILE, режим вибору, 3 позиції (6 при `rate_6pos_switch = ON`, але профілів рейтів 4, позиції 5–6 нічого не роблять).
- **Один PID-коефіцієнт — абсолютним слотом.** Це спосіб отримати A і B в одному польоті: двопозиційний тумблер дає рівно два значення коефіцієнта. Якщо у крокової функції задано `center`, значення береться прямо з каналу: `center + (rc − 1500) · scale / 500`; канал у прошивці — дробове число, і дріб відкидається лише в готової суми (`processContinuosAdjustments`).

Два рядки нижче вводяться у вкладці CLI в Betaflight App. Вони замінюють твої правила в слотах 0 і 1: спочатку `diff all`, а якщо слоти зайняті, візьми вільні. Числа першого рядка по порядку: слот 0; друге число завжди 0; канал діапазону 3 (AUX4); діапазон від 900 до 2100; функція 20; канал підлаштування 3 (той самий AUX4, він задає значення); `center` 43 і `scale` 3 з формули вище. Імена цих полів у тому самому порядку стоять у рядку `adjrange` довідкової таблиці нижче.

```
# AUX4 (індекс 3), 2-позиційний тумблер: униз = A, угору = B (Betaflight 4.5)
adjrange 0 0 3 900 2100 20 3 43 3      # ROLL_D:  1000 -> 40, 2000 -> 46
adjrange 1 0 3 900 2100 17 3 49 3      # PITCH_D: 1000 -> 46, 2000 -> 52
```

20 і 17 — номери CLI функцій ROLL_D і PITCH_D (номер CLI — позиція в `defaultAdjustmentConfigs[]` плюс 1, `bf-adjustments`). Комбінована 8 PITCH_ROLL_D поставила б обом осям одне значення, а типові значення різні (40 і 46). Діапазон 900–2100 — «завжди активний», і значення задає положення тумблера вже під час увімкнення.

Значення залежить від крайніх положень каналу. Звичайні кінцеві точки 988 і 2012 мкс дають 43 − 3.07 = 39.93 → **39**, а не 40, і 43 + 3.07 = 46.07 → 46. Нижнє положення дає 40 всюди між 1000 і 1166 мкс, верхнє дає 46 від 2000 мкс і вище. Тому підніми нижню кінцеву точку цього каналу приблизно до 1080 мкс (в EdgeTX — нижня межа виходу, −82 %), а верхню залиш 2012. Слоту тангажа ті самі кінцеві точки дають 46 і 52.

Після експерименту прибери слоти і впиши вибране значення через `set`.

Кожна зміна, яку робить слот, пишеться в лог подією; як знайти за нею межу між A і B, показано в кроці 4 практики.

Чинний D у 4.5 показує `debug_mode = D_MIN`: `debug[2]` — крен, `debug[3]` — тангаж, обидва ×10 (`flight/pid.c`).

У 2025.12 режим називається `D_MAX`, і поля інші: `debug[2]` — чинний D ×10 лише по осі `gyro_filter_debug_axis`, `debug[3]` — множник ×100. `d_roll` там база (30), верх — `d_max_roll` (40), і слот рухає базу: центр 43 підняв би базу до 40/46 ≥ `d_max`, і динамічний D вимкнувся б (він працює, лише поки `d_max` > D, `flight/pid_init.c`). Для 2025.12 центр рахуй від бази: `adjrange 0 0 3 900 2100 20 3 33 3` (30/36) і `adjrange 1 0 3 900 2100 17 3 37 3` (34/40); верх `d_max_*` слотом не змінюється (`bf-adjustments`).

Номера й імені профілю в заголовку логу немає, профіль упізнається за значеннями: `rollPID:45,80,40`, `d_min:…` (`grep -a rollPID LOG00001.BFL`). Перед зльотом перевіряй профіль за OSD (`osd_pid_profile_name_pos`, ім'я — `profile_name`, до 8 символів).

### Метрики: точні означення
П'ять метрик відчуттів (motor noise, propwash RMS, bounce-back, entry lag, peak tracking) означено в `bf-pid`. Тут шість величин для A/B, кожна зводиться до одного числа на політ:

| Метрика | Означення | Ділянка | Краще |
|---|---|---|---|
| шум гіроскопа | RMS `gyroADC[0]` і `gyroADC[1]` після смугового фільтра 100–250 Гц, °/с | зависання | менше |
| похибка стеження (tracking error) | RMS(`setpoint[0]` − `gyroADC[0]`), °/с | кидок + 150 мс після | менше |
| перерегулювання | (max gyro / max setpoint − 1) · 100 % у напрямку кидка | кидок + 150 мс | менше (до нуля) |
| пропвош | RMS гіроскопа крену й тангажу у смузі 20–70 Гц, °/с | від 0.3 с після скидання газу до 0.6 с після підхоплення | менше |
| запас моторів (headroom) | 100 % − 99-й перцентиль найбільш навантаженого мотора, % ходу за заголовком `motorOutput` | панч | більше |
| температура моторів | вручну: ІЧ-термометр або палець у перші 30 с після посадки | після польоту | не вища, ніж в A |

Значення польоту — медіана за маневрами: один кривий кидок не псує число. Смуга шуму лежить вище смуги керування і пропвошу, тому лог потрібен не рідше 1 кГц (`blackbox_sample_rate` 1/8 при циклі PID 8 кГц; типове значення 1/4 дає 2 кГц).

{{lesson:bf-pid|П'ять метрик відчуттів, орієнтири «добре/терпимо/проблема» для 5" і кейс із чотирма профілями — там.}}

### Мінімальна статистика
Потрібна відповідь на одне запитання: різниця між A і B більша, ніж звичайний розкид між двома однаковими польотами? Для цього рахуємо саму різницю, типовий розкид, їхнє відношення і ще одне число, p, з перестановочного тесту. Одиниця повторення — політ (або ділянка при перемиканні тумблером), а не маневр: маневри одного польоту ділять батарею і вітер.

Ідея тесту: якщо B нічого не змінює, мітки «A» і «B» випадкові. Тоді, роздавши мітки польотам інакше, ти досить часто отримаєш різницю, не меншу за справжню; якщо таке буває рідко, випадковістю її не пояснити.

{{lesson:math-prob-est|Середнє, стандартне відхилення і те, чому середнє за N вимірюваннями точніше за одне вимірювання, розібрано там; тут це застосовано до польотів.}}

Позначення: n_A і n_B — кількість польотів у плечі A і в плечі B; x̄_A і x̄_B — середні значення метрики за цими польотами; s_A і s_B — стандартні відхилення, тобто розкид значень усередині плеча.

- **Ефект** — на скільки середнє B відрізняється від середнього A: Δ = x̄_B − x̄_A, у відсотках від x̄_A.
- **Об'єднаний розкид** — типовий розкид від польоту до польоту, один на обидва плеча: s_p = √[((n_A − 1)s_A² + (n_B − 1)s_B²) / (n_A + n_B − 2)]. При одному польоті на плече s не визначено.
- **Стандартна похибка різниці** — розкид самої різниці середніх від серії до серії: SE = s_p · √(1/n_A + 1/n_B). Відношення |Δ|/SE показує, у скільки разів ефект більший за цю похибку.
- **Перестановочний тест.** Перебери всі розбиття n_A + n_B чисел на дві групи: p — частка розбиттів, де |різниця середніх| не менша за спостережену. Нормальність не потрібна, але є межа: мінімальне p = 2 / C(2n, n) при n польотах на плече.

| n на плече | розбиттів C(2n, n) | мінімальне p |
|---|---|---|
| 1 | 2 | 1.000 |
| 2 | 6 | 0.333 |
| 3 | 20 | 0.100 |
| 4 | 70 | 0.029 |
| 5 | 252 | 0.0079 |
| 6 | 924 | 0.0022 |

При трьох польотах на плече p < 0.05 недосяжне навіть при ідеальному розділенні, при чотирьох усі B мають виявитися кращими за всі A.

**Орієнтир курсу:** ефект реальний, якщо |Δ|/SE > 2 і перестановочний тест дав p < 0.05. При n = 5 саме правило «2 SE» відповідає рівню близько 0.08, тож вирішальним зазвичай стає p < 0.05.

Приклад на числах лабораторної (серія ABBA, 5 + 5 польотів, пропвош): середнє A — 21.68 °/с, середнє B — 17.23 °/с, ефект −20.5 %. Об'єднаний розкид s_p = 1.88, а |Δ|/SE = 3.73: різниця у 3.73 раза більша за свою стандартну похибку, поріг 2 пройдено. p = 0.016 менше за 0.05: при випадкових мітках така різниця випадає рідко. Обидві умови виконано, B прийнято.

- **План:** n ≈ 16 · (CV/Δ)², CV — розкид від польоту до польоту, Δ — очікуваний ефект, обидва в частках середнього. Це близько 80 % шансу зловити ефект правилом «2 SE» (16 ≈ 2 · (2 + 0.84)²), але не менше ніж 4. CV 8 %, Δ 15 % → 4.6 → 5 польотів. CV 12 %, Δ 10 % → 23.04 → 24: такий ефект за сесію не зловити, бери більший крок.

{{diagram:chart-bf-ab-power|При розкиді 8 % ефект −15 % знаходиться в 67 % серій при 4 польотах на плече і в 92 % при 5; при 1–3 польотах — ніколи, а порівняння A з A дає хибну тривогу приблизно в 5 % серій.}}

«Не доведено» не означає «ефекту немає»: шум +6 % у лабораторній на п'яти парах не видно, за формулою для нього потрібно близько 30 польотів на плече (16 · (0.08/0.06)² = 28.4). Такі побічні ефекти страхує поріг: мотори не гарячіші, ніж в A.

### Довідкова таблиця (Betaflight 4.5)

| Команда / параметр | Типово | Діапазон | Роль в A/B |
|---|---|---|---|
| `profile N` | 0 | 0–3 | вибрати PID-профіль, лише на землі |
| `rateprofile N` | 0 | 0–3 | вибрати профіль рейтів |
| `diff all` | — | — | бекап усіх профілів; `diff` — лише поточні PID-профіль і профіль рейтів |
| `adjrange i 0 ch start end fn adjch center scale` | порожньо | i 0–29 | 12 RATE_PROFILE, 17 PITCH_D, 20 ROLL_D, 8 PITCH_ROLL_D |
| `profile_name`, `osd_pid_profile_name_pos` | порожньо, приховано | до 8 символів | бачити в OSD, що летить |
| `d_roll` / `d_pitch` | 40 / 46 | 0–250 (слот підлаштування — 0–200) | у 4.5 верх D (2025.12: база 30/34, верх `d_max_*`) |
| `d_min_roll` / `d_min_pitch` | 30 / 34 | 0–250 | база D у 4.5 |
| `blackbox_sample_rate` | 1/4 | 1/1 … 1/16 | ≥ 1 кГц |
| `blackbox_high_resolution` | OFF | OFF, ON | ON → gyro, setpoint, rcCommand ×10 |
| `debug_mode` | NONE | таблиця | D_MIN (2025.12: D_MAX) — чинний D |
| `vbat_sag_compensation` | 0 | 0–150 % | однаковий в A і B; лише з ADC-датчиком напруги |
| `auto_profile_cell_count` | 0 | −1…8 | ≠ 0 сам змінює PID-профіль: на час A/B — 0 |

Профіль у профіль копіюють Betaflight App (`MSP_COPY_PROFILE`, 183) і OSD-меню (COPY PROF); CLI-команди немає ні в 4.5, ні у 2025.12. Бекап — `diff all`, не `diff`: той зберігає лише поточні PID-профіль і профіль рейтів.

### Кейс: два однакові 7" з різними профілями
Два 7-дюймові квадрокоптери однієї збірки, на першому профіль A, на другому B, за логами у B пропвош на 12 % менший. Висновок «B кращий» не випливає: апарат і профіль змінюються разом. Масштаб показав кейс `bf-pid`: один профіль SHARP дав на двох таких дронах bounce-back 2.9 % і 8.5 % — за розбором `bf-pid`, через різну різкість пілотування; різниця «дрон/сесія» виявилася більшою за різницю профілів (6.0 і 8.5 % на одному дроні).

Правильний дизайн — перехресний (crossover): кожен апарат літає обидва профілі у своїй сесії ABBA, ефект рахується всередині апарата (Δ₁, Δ₂). Збіглися за знаком і пройшли |Δ|/SE > 2 — ефект переноситься. Δ₁ ≈ −15 %, а Δ₂ ≈ 0 — шукай причину в другому апараті (баланс моторів, ЦМ, пропи), перш ніж копіювати профіль. «A на одному, B на іншому» годиться лише для пошуку гіпотез.

### Місце в системі
- **Отримує:** лог із `setpoint`, `gyroADC`, `motor`, `rcCommand` і події підлаштувань (`bf-blackbox`); вивірену механіку (`bf-motor-balance`); чистий спектр (`bf-filters`); кандидатів на зміну і метрики відчуттів (`bf-pid`); слоти підлаштувань для перемикання в польоті (`bf-adjustments`).
- **Віддає:** рішення «прийняти B / залишити A / літати ще» з ефектом, розкидом і p — у журнал налаштування і `diff all` у репозиторії (`eng-ci-configs`); оцінку шуму метрики (A/A-тест) — для планування наступних змін (`bf-pid`).
- **Якщо помилитися тут:** профіль «переміг» за однією парою польотів, хоча різниця була шумом. За тиждень він «перестав працювати», і пілот крутить PID далі (`bf-pid`), щоразу приймаючи вітер за ефект. Або профіль скопіювали на другий апарат, а там інший ЦМ, і B гірший за A (`bf-motor-balance`).

## practice
> **Паспорт лабораторної**
> - **Мета:** спланувати A/B-порівняння двох налаштувань, прогнати скрипт на синтетиці з відомою істиною і на своїй сесії 5 + 5 польотів у порядку ABBA прийняти або відхилити зміну за |Δ|/SE і p
> - **Обладнання та ПЗ:** Python 3.8+ (`ab_compare.py`, лише стандартна бібліотека), `blackbox_decode`; свій апарат із двома PID-профілями або слотами `adjrange`, Blackbox ≥ 1 кГц, OSD, АКБ однієї партії
> - **Вихідні дані:** синтетика: B знижує пропвош на 15 % і піднімає шум на 6 %; гіпотеза, метрика, поріг і план n; свої логи з полями `setpoint` і `motor`
> - **Кроки:** 1 — розрахунок межі тесту і плану на папері; 2–3 — скрипт і прогін на синтетиці; 4 — свої логи; залізо: підготовка вдома без пропів, потім сесія ABBA в полі
> - **Очікуваний результат:** мінімальні p і план n; вивід `--demo`; пояснення, чому блоки втратили ефект; журнал сесії по кожному польоту; вердикт скрипта з |Δ|/SE і p
> - **Критерії зарахування:** p при n = 3, 4, 5 — 0.100, 0.0286, 0.0079; план — 5 польотів; ABBA — пропвош −20.5 %, p = 0.016; блоки — p = 0.595; потужність 67.2 % і 92.5 %; на залізі — сесія 5 + 5 ABBA в журналі, усі сегменти знайдено, вердикт із |Δ|/SE і p, температура моторів у B не вища, ніж в A; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** рішення за однією парою — різниця була шумом або вітром; «три польоти, p = 0.10, майже значуще» — це межа тесту; `nan` — маневр не розпізнано; профіль змінився сам — `auto_profile_cell_count` ≠ 0
> - **Безпека:** вдома пропи знято; поле — нікого ближче 30 м, панчі й піке не нижче 15 м, вітер до 5 м/с; переривання — нові осциляції, не той профіль в OSD, мотор не можна тримати 5 с; після удару — сесія заново

Основний шлях не потребує заліза. Скрипт ріже CSV від `blackbox_decode` на маневри за правилами з таблиці програми, рахує метрики і друкує вердикт. Без своїх логів він генерує синтетичні польоти з відомою правдою: B знижує амплітуду пропвошу на 15 % і піднімає шум гіроскопа на 6 %. Потрібен Python 3.8+ (`math.comb`), лише стандартна бібліотека.

### Крок 1. Межа тесту і план
Порахуй руками до польотів. Мінімальне p = 2 / C(2n, n): n = 4 → 2/70 = 0.0286, n = 3 → 2/20 = 0.100. План n ≈ 16 · (CV/Δ)²: CV 8 %, Δ 15 % → 4.55 → 5 польотів; CV 10 %, Δ 20 % → 4.0 → 4. Менше ніж 4 польоти на плече при цьому тесті не мають сенсу за жодного ефекту.

### Крок 2. Скрипт
**Що це за файл.** `ab_compare.py` — невелика програма на Python, вона працює на твоєму комп'ютері, а не на квадрику. Вона робить за тебе всю бухгалтерію експерименту: читає логи польотів із налаштуванням A та з налаштуванням B, знаходить у кожному польоті ті самі маневри, вимірює кожен і каже, чи справді B краще, чи різниця — шум. Щоб користуватися скриптом, розуміти кожен рядок не потрібно; що роблять його частини, сказано в кінці кроку 3.

**Куди покласти і що встановити.** Створи порожню теку, наприклад `ab-test`. Відкрий текстовий редактор (VS Code, Notepad++ або gedit, не Word), встав увесь блок нижче і збережи його в цій теці як `ab_compare.py`. Потрібен Python 3.8 або новіший: `python3 --version` у терміналі показує версію (у Windows команда `py --version`); якщо такої команди немає, встанови Python із python.org. Скрипт використовує лише стандартну бібліотеку, тож через `pip` нічого ставити не треба.

```python
#!/usr/bin/env python3
"""A/B comparison of Betaflight tunes from blackbox_decode CSVs (one value per flight, then statistics).

  python3 ab_compare.py --a A1.csv A2.csv ... --b B1.csv B2.csv ... [--target propwash] [--motor-range 158,2047]
  python3 ab_compare.py --a LOG.01.csv@40-95 --b LOG.01.csv@95-150     # windows (s from log start), in-flight A/B
  python3 ab_compare.py --demo                                         # synthetic flights with a known effect
Standard library only. Metrics per flight (medians over manoeuvres of the scripted program):
  noise     gyro roll+pitch RMS in 100-250 Hz on hover (|setpoint| < 20 deg/s, throttle 1300-1600, >= 2 s)
  track     RMS(setpoint - gyro) roll on each roll manoeuvre (|setpoint| > 200 deg/s for > 50 ms) + 150 ms after
  overshoot (max gyro / max setpoint - 1) * 100 % on the same windows, same sign as the setpoint
  propwash  gyro roll+pitch RMS in 20-70 Hz from 0.3 s into a dive (throttle < 1150 for >= 0.5 s) to 0.6 s after it
  headroom  100 % - 99th percentile of the highest motor output on a punch-out (throttle > 1900 for >= 0.3 s)
The first and last 3 s of every log are ignored (take-off, landing). Thresholds are course guidelines, not firmware values.
"""
import argparse, csv, itertools, math, os, random, re, statistics, sys, tempfile

LOWER_IS_BETTER = {"noise": True, "track": True, "overshoot": True, "propwash": True, "headroom": False}
UNIT = {"noise": "deg/s", "track": "deg/s", "overshoot": "%", "propwash": "deg/s", "headroom": "%"}
TRIM_S = 3.0


# ---------------------------------------------------------------- reading and segmenting
def read_csv(spec, scale=1.0):
    path, _, win = spec.partition("@")
    with open(path, newline="") as f:
        rd = csv.reader(f)
        head = [re.sub(r"\s*\(.*\)$", "", h.strip()) for h in next(rd)]
        need = ["time", "rcCommand[3]", "setpoint[0]", "setpoint[1]", "setpoint[2]", "gyroADC[0]", "gyroADC[1]"]
        need += [f"motor[{i}]" for i in range(4)]
        miss = [n for n in need if n not in head]
        if miss:
            sys.exit(f"{path}: no columns {miss}")
        pos = [head.index(n) for n in need]
        rows = [[float(r[p]) for p in pos] for r in rd if len(r) >= len(head)]
    c = {n: [r[k] for r in rows] for k, n in enumerate(need)}
    for n in need[1:7]:                                   # rcCommand, setpoint, gyro x10 with high resolution
        c[n] = [v / scale for v in c[n]]
    t0 = c["time"][0]
    c["t"] = [(v - t0) / 1e6 for v in c["time"]]
    lo, hi = (0.0, 1e9)
    if win:
        lo, hi = (float(x) for x in win.split("-"))
    keep = [i for i, t in enumerate(c["t"]) if max(lo, TRIM_S) <= t <= min(hi, c["t"][-1] - TRIM_S)]
    c["keep"] = set(keep)
    c["fs"] = (len(c["t"]) - 1) / (c["t"][-1] - c["t"][0])
    return c


def runs(c, cond, min_s):
    """Index ranges [i0, i1) where cond(i) holds for at least min_s seconds, inside the kept part."""
    out, start = [], None
    for i in range(len(c["t"]) + 1):
        ok = i < len(c["t"]) and i in c["keep"] and cond(i)
        if ok and start is None:
            start = i
        elif not ok and start is not None:
            if c["t"][i - 1] - c["t"][start] >= min_s:
                out.append((start, i))
            start = None
    return out


def bandpass(x, fs, f1, f2):
    """RBJ band-pass biquad (0 dB at the centre sqrt(f1*f2)), run forward and backward: no phase shift."""
    f0 = math.sqrt(f1 * f2)
    q = f0 / (f2 - f1)
    w = 2 * math.pi * f0 / fs
    al = math.sin(w) / (2 * q)
    b0, b2, a0, a1, a2 = al, -al, 1 + al, -2 * math.cos(w), 1 - al

    def run(s):
        y, x1, x2, y1, y2 = [], 0.0, 0.0, 0.0, 0.0
        for v in s:
            o = (b0 * v + b2 * x2 - a1 * y1 - a2 * y2) / a0
            x2, x1, y2, y1 = x1, v, y1, o
            y.append(o)
        return y
    return run(run(x)[::-1])[::-1]


def rms(xs):
    return math.sqrt(sum(v * v for v in xs) / len(xs)) if xs else float("nan")


def flight_metrics(c, lo, hi):
    fs, n = c["fs"], len(c["t"])
    thr, sp, g = c["rcCommand[3]"], c["setpoint[0]"], c["gyroADC[0]"]
    m = {}
    hover = runs(c, lambda i: max(abs(c[f"setpoint[{a}]"][i]) for a in range(3)) < 20 and 1300 <= thr[i] <= 1600, 2.0)
    hp = [bandpass(c[f"gyroADC[{a}]"], fs, 100, 250) for a in (0, 1)]
    m["noise"] = statistics.median([rms(hp[0][a:b] + hp[1][a:b]) for a, b in hover]) if hover else float("nan")
    man = runs(c, lambda i: abs(sp[i]) > 200, 0.05)
    tr, ov = [], []
    for a, b in man:
        b2 = min(n, b + int(0.15 * fs))
        tr.append(rms([sp[i] - g[i] for i in range(a, b2)]))
        s = 1 if sp[a] > 0 else -1
        ov.append((max(s * g[i] for i in range(a, b2)) / max(s * sp[i] for i in range(a, b)) - 1) * 100)
    m["track"] = statistics.median(tr) if tr else float("nan")
    m["overshoot"] = statistics.median(ov) if ov else float("nan")
    dives = runs(c, lambda i: thr[i] < 1150, 0.5)
    bp = [bandpass(c[f"gyroADC[{a}]"], fs, 20, 70) for a in (0, 1)]
    pw = []
    for a, b in dives:
        a2, b2 = a + int(0.3 * fs), min(n, b + int(0.6 * fs))
        pw.append(rms(bp[0][a2:b2] + bp[1][a2:b2]))
    m["propwash"] = statistics.median(pw) if pw else float("nan")
    punch = runs(c, lambda i: thr[i] > 1900, 0.3)
    hr = []
    for a, b in punch:
        top = sorted(max((c[f"motor[{k}]"][i] - lo) / (hi - lo) * 100 for k in range(4)) for i in range(a, b))
        hr.append(100 - top[int(0.99 * (len(top) - 1))])
    m["headroom"] = statistics.median(hr) if hr else float("nan")
    m["_count"] = (len(hover), len(man), len(dives), len(punch))
    return m


# ---------------------------------------------------------------- statistics
def perm_p(a, b, limit=20000, seed=7):
    """Two-sided permutation test on the difference of means: share of relabellings at least as extreme."""
    pool, na = a + b, len(a)
    obs = abs(statistics.fmean(b) - statistics.fmean(a))
    if math.comb(len(pool), na) <= limit:
        splits = itertools.combinations(range(len(pool)), na)
    else:
        rnd = random.Random(seed)
        splits = (rnd.sample(range(len(pool)), na) for _ in range(limit))
    hit = tot = 0
    for idx in splits:
        s = set(idx)
        xa = [pool[i] for i in s]
        xb = [pool[i] for i in range(len(pool)) if i not in s]
        hit += abs(statistics.fmean(xb) - statistics.fmean(xa)) >= obs - 1e-12
        tot += 1
    return hit / tot


def compare(a, b):
    ma, mb = statistics.fmean(a), statistics.fmean(b)
    d = mb - ma
    if len(a) < 2 or len(b) < 2:
        return dict(ma=ma, mb=mb, d=d, rel=d / ma * 100, sp=float("nan"), se=float("nan"), z=float("nan"), p=perm_p(a, b))
    sp = math.sqrt(((len(a) - 1) * statistics.variance(a) + (len(b) - 1) * statistics.variance(b)) / (len(a) + len(b) - 2))
    se = sp * math.sqrt(1 / len(a) + 1 / len(b))
    return dict(ma=ma, mb=mb, d=d, rel=d / ma * 100, sp=sp, se=se, z=abs(d) / se if se else float("inf"), p=perm_p(a, b))


def verdict(r, lower_better):
    if math.isnan(r["se"]):
        return "no spread estimate (1 flight per arm)"
    if r["z"] <= 2 or r["p"] >= 0.05:
        return "within noise"
    better = (r["d"] < 0) == lower_better
    return "B better" if better else "B WORSE"


def report(title, A, B, target):
    print(f"== {title}: {len(A)} flight(s) A, {len(B)} flight(s) B, target metric '{target}'")
    print(f"  {'metric':9s} {'A mean':>8s} {'B mean':>8s} {'B-A':>7s} {'s_p':>6s} {'|d|/SE':>6s} {'p':>6s}  verdict")
    res = {}
    for k in LOWER_IS_BETTER:
        a, b = [f[k] for f in A], [f[k] for f in B]
        r = compare(a, b)
        res[k] = (r, verdict(r, LOWER_IS_BETTER[k]))
        print(f"  {k:9s} {r['ma']:8.2f} {r['mb']:8.2f} {r['rel']:+6.1f}% {r['sp']:6.2f} {r['z']:6.2f} {r['p']:6.3f}  {res[k][1]}")
    worse = [k for k, (r, v) in res.items() if v == "B WORSE"]
    if res[target][1] == "B better" and not worse:
        print(f"  DECISION: accept B ({target} {res[target][0]['rel']:+.1f} %, no side metric worse beyond noise)")
    elif res[target][1] == "B better":
        print(f"  DECISION: trade-off, B improves {target} but worsens {', '.join(worse)}: decide by the task")
    else:
        print(f"  DECISION: keep A, effect on {target} not shown; fly more pairs or drop the change")
    return res


# ---------------------------------------------------------------- synthetic flights
def lognorm(rnd, cv):
    return math.exp(rnd.gauss(0, cv))


def make_flight(path, arm, seed, slot=0, drift=0.0, fs=1000, dur=26.0, lo=158, hi=2047):
    """Scripted program: take-off, hover 2-6 s, five roll steps +-500 deg/s at 6.5-10.5 s, punch-out 12.3-13.5 s,
    three zero-throttle dives at 14, 17, 20 s (1.2 s cut, 0.8 s recovery at 1700), hover, landing.
    Arm B: propwash amplitude x0.85, gyro noise x1.06. drift: +share of propwash per flight slot (wind rising)."""
    rnd = random.Random(seed)
    pw_amp = 40.0 * (0.85 if arm == "B" else 1.0) * lognorm(rnd, 0.05) * (1 + drift * slot)
    noise = 3.0 * (1.06 if arm == "B" else 1.0) * lognorm(rnd, 0.08)
    zeta, wn = 0.55 * lognorm(rnd, 0.05), 2 * math.pi * 16 * lognorm(rnd, 0.04)
    dive_amp = [lognorm(rnd, 0.08) for _ in range(3)]
    dive_f = [rnd.uniform(30, 45) for _ in range(3)]
    punch_top = 93.0 * lognorm(rnd, 0.01)
    x = v = 0.0
    with open(path, "w", newline="") as f:
        wr = csv.writer(f)
        wr.writerow(["loopIteration", "time (us)", "rcCommand[3]"] + [f"setpoint[{a}]" for a in range(4)]
                    + [f"gyroADC[{a}]" for a in range(3)] + [f"motor[{i}]" for i in range(4)])
        for n in range(int(dur * fs)):
            t = n / fs
            thr, sp, env, fpw, kd = 1450.0, 0.0, 0.0, 35.0, 0
            if t < 2:
                thr = 1000 + 225 * t
            elif 6.5 <= t < 11.5 and (t - 6.5) % 1.0 < 0.25:
                sp = 500.0 if int(t - 6.5) % 2 == 0 else -500.0
            elif 12.3 <= t < 13.5:
                thr = 2000.0
            elif 14 <= t < 22:
                kd = int((t - 14) // 3)
                u = (t - 14) - 3 * kd
                thr = 1000.0 if u < 1.2 else (1700.0 if u < 2.0 else 1450.0)
                env = 0 if u < 0.4 else (min(1, (u - 0.4) / 0.8) if u < 1.5 else math.exp(-(u - 1.5) / 0.2))
                fpw = dive_f[kd]
            elif t >= 24.5:
                thr = 1450 - 300 * (t - 24.5)
            acc = wn * wn * (sp - x) - 2 * zeta * wn * v              # second-order rate response
            v += acc / fs
            x += v / fs
            burst = pw_amp * dive_amp[kd] * env
            g0 = x + burst * math.sin(2 * math.pi * fpw * t) + rnd.gauss(0, noise)
            g1 = burst * math.sin(2 * math.pi * fpw * 1.07 * t + 1.3) + rnd.gauss(0, noise)
            base = punch_top if thr > 1900 else 8 + 0.085 * (thr - 1000)
            mot = []
            for s in (-1, -1, 1, 1):                                # roll signs of mixerQuadX
                p = base + s * 0.015 * (sp - g0) + rnd.gauss(0, 1.0)
                mot.append(int(round(lo + max(0.0, min(100.0, p)) / 100 * (hi - lo))))
            wr.writerow([n, int(t * 1e6), int(thr), round(sp), 0, 0, int(thr)] + [round(g0), round(g1), 0] + mot)


def demo():
    d = tempfile.mkdtemp(prefix="bfab_")
    gen = lambda name, arm, seed, slot=0, drift=0.0: (make_flight(os.path.join(d, name), arm, seed, slot, drift),
                                                     os.path.join(d, name))[1]
    met = lambda p: flight_metrics(read_csv(p), 158, 2047)
    print("Synthetic truth: B = propwash x0.85 (-15 %), gyro noise x1.06; flight-to-flight scatter as in real sessions")
    order = "ABBAABBAAB"
    sess = [(arm, met(gen(f"S1_{k:02d}{arm}.csv", arm, 100 + k, k, 0.03))) for k, arm in enumerate(order)]
    c = sess[0][1]["_count"]
    print(f"segments found in flight 1: hover {c[0]}, roll manoeuvres {c[1]}, dives {c[2]}, punch-outs {c[3]}")
    print("session 1, order " + order + ", wind rising +3 % propwash per flight:")
    print("  propwash per flight: " + "  ".join(f"{a}{k + 1} {m['propwash']:.2f}" for k, (a, m) in enumerate(sess)))
    report("1 flight per arm (A1, B2)", [sess[0][1]], [sess[1][1]], "propwash")
    report("5 flights per arm, ABBA order", [m for a, m in sess if a == "A"], [m for a, m in sess if a == "B"], "propwash")
    blk = [(arm, met(gen(f"S2_{k:02d}{arm}.csv", arm, 200 + k, k, 0.03))) for k, arm in enumerate("AAAAABBBBB")]
    report("5 flights per arm, blocked AAAAA BBBBB, same wind drift", [m for a, m in blk if a == "A"],
           [m for a, m in blk if a == "B"], "propwash")
    print("== power: draws from pools of 30 flights per arm (no drift), 400 draws with replacement per n, target propwash")
    pools = {arm: [met(gen(f"P_{arm}{k:02d}.csv", arm[0], 1000 * (i + 1) + k))["propwash"] for k in range(30)]
             for i, arm in enumerate(("A", "B", "A2"))}
    cv = statistics.stdev(pools["A"]) / statistics.fmean(pools["A"]) * 100
    print(f"  flight-to-flight CV of propwash in pool A: {cv:.1f} %")
    rnd = random.Random(42)
    print("  n/arm  B vs A: detected  median effect  5..95 % of estimates   A vs A2 (no effect): false alarm")
    for n in range(1, 9):
        det = fa = 0
        est = []
        for _ in range(400):
            a, b, a2 = (rnd.choices(pools[k], k=n) for k in ("A", "B", "A2"))
            r = compare(a, b)
            est.append(r["rel"])
            det += verdict(r, True) == "B better"
            fa += verdict(compare(a, a2), True) != "within noise" and n > 1
        est.sort()
        print(f"  {n:5d}  {det / 4:16.1f} % {statistics.median(est):+12.1f} % {est[20]:+9.1f} .. {est[379]:+6.1f} %"
              f" {fa / 4:27.1f} %")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--a", nargs="*", default=[])
    ap.add_argument("--b", nargs="*", default=[])
    ap.add_argument("--target", default="propwash", choices=list(LOWER_IS_BETTER))
    ap.add_argument("--motor-range", default="158,2047", help="log header line motorOutput: low,high")
    ap.add_argument("--hires", action="store_true", help="blackbox_high_resolution = ON: rcCommand, setpoint, gyro x10")
    ap.add_argument("--demo", action="store_true")
    o = ap.parse_args()
    if o.demo or not (o.a and o.b):
        demo()
        sys.exit()
    lo, hi = (float(v) for v in o.motor_range.split(","))
    sc = 10.0 if o.hires else 1.0
    A = [flight_metrics(read_csv(p, sc), lo, hi) for p in o.a]
    B = [flight_metrics(read_csv(p, sc), lo, hi) for p in o.b]
    for name, S, files in (("A", A, o.a), ("B", B, o.b)):
        for m, p in zip(S, files):
            print(f"{name} {os.path.basename(p)}: " + "  ".join(f"{k} {m[k]:.2f}" for k in LOWER_IS_BETTER)
                  + f"  segments h/m/d/p {m['_count']}")
    report("own logs", A, B, o.target)
```

### Крок 3. Прогін на синтетиці
**Як запустити.** Відкрий термінал у теці `ab-test` (`cd ab-test`) і набери команду нижче (у Windows `py` замість `python3`). `--demo` каже скрипту вигадати польоти самому: він генерує сесію з десяти польотів у порядку ABBA, ще десять польотів блоками (AAAAABBBBB) і три набори по 30 польотів (A, B і другий A) для оцінки потужності, усього 110 польотів, і в усіх справжній ефект B відомий заздалегідь (тому прогін триває близько хвилини), і ти бачиш, як метод його знаходить, перш ніж довірити йому свої логи.

`python3 ab_compare.py --demo`

Кожен запуск дає ті самі числа (генератор детермінований: `random.Random(seed)`), тому твій вивід має збігтися з виводом нижче до сотих. Це те, що друкує програма, набирати це не потрібно:

```text
Synthetic truth: B = propwash x0.85 (-15 %), gyro noise x1.06; flight-to-flight scatter as in real sessions
segments found in flight 1: hover 1, roll manoeuvres 5, dives 3, punch-outs 1
session 1, order ABBAABBAAB, wind rising +3 % propwash per flight:
  propwash per flight: A1 18.20  B2 15.80  B3 16.04  A4 20.66  A5 22.48  B6 17.99  B7 18.25  A8 22.58  A9 24.50  B10 18.10
== 1 flight per arm (A1, B2): 1 flight(s) A, 1 flight(s) B, target metric 'propwash'
  metric      A mean   B mean     B-A    s_p |d|/SE      p  verdict
  noise         1.42     1.35   -5.4%    nan    nan  1.000  no spread estimate (1 flight per arm)
  track       108.43   106.74   -1.6%    nan    nan  1.000  no spread estimate (1 flight per arm)
  overshoot    12.00     8.20  -31.7%    nan    nan  1.000  no spread estimate (1 flight per arm)
  propwash     18.20    15.80  -13.2%    nan    nan  1.000  no spread estimate (1 flight per arm)
  headroom      5.29     3.55  -33.0%    nan    nan  1.000  no spread estimate (1 flight per arm)
  DECISION: keep A, effect on propwash not shown; fly more pairs or drop the change
== 5 flights per arm, ABBA order: 5 flight(s) A, 5 flight(s) B, target metric 'propwash'
  metric      A mean   B mean     B-A    s_p |d|/SE      p  verdict
  noise         1.37     1.35   -1.6%   0.12   0.29  0.778  within noise
  track       107.13   105.81   -1.2%   2.48   0.84  0.460  within noise
  overshoot    11.56    10.24  -11.4%   1.87   1.11  0.294  within noise
  propwash     21.68    17.23  -20.5%   1.88   3.73  0.016  B better
  headroom      3.90     4.54  +16.6%   1.17   0.88  0.460  within noise
  DECISION: accept B (propwash -20.5 %, no side metric worse beyond noise)
== 5 flights per arm, blocked AAAAA BBBBB, same wind drift: 5 flight(s) A, 5 flight(s) B, target metric 'propwash'
  metric      A mean   B mean     B-A    s_p |d|/SE      p  verdict
  noise         1.30     1.42   +8.8%   0.09   1.98  0.079  within noise
  track       105.03   105.91   +0.8%   1.54   0.90  0.444  within noise
  overshoot    12.68    11.84   -6.6%   1.49   0.89  0.413  within noise
  propwash     19.04    18.45   -3.1%   1.66   0.56  0.595  within noise
  headroom      4.30     3.78  -12.1%   0.80   1.03  0.333  within noise
  DECISION: keep A, effect on propwash not shown; fly more pairs or drop the change
== power: draws from pools of 30 flights per arm (no drift), 400 draws with replacement per n, target propwash
  flight-to-flight CV of propwash in pool A: 7.9 %
  n/arm  B vs A: detected  median effect  5..95 % of estimates   A vs A2 (no effect): false alarm
      1               0.0 %        -16.7 %     -29.4 ..   -3.4 %                         0.0 %
      2               0.0 %        -16.3 %     -26.5 ..   -7.1 %                         0.0 %
      3               0.0 %        -16.2 %     -24.3 ..   -7.9 %                         0.0 %
      4              67.2 %        -16.2 %     -23.0 ..   -8.9 %                         3.2 %
      5              92.5 %        -16.2 %     -22.3 ..  -10.1 %                         5.0 %
      6              98.8 %        -17.1 %     -22.8 ..  -11.2 %                         5.2 %
      7              99.8 %        -16.6 %     -22.6 ..  -11.4 %                         8.5 %
      8             100.0 %        -16.7 %     -21.0 ..  -11.6 %                         7.8 %
```

**Як це читати.** Перші рядки описують вигадану сесію: що насправді робить B, скільки маневрів кожного виду скрипт знайшов у польоті та пропвош кожного з десяти польотів у порядку вильоту. Кожен рядок, що починається з `==`, відкриває одне порівняння. У його таблиці рядок — одна метрика: `A mean` і `B mean` — середні за польотами кожного налаштування, `B-A` — зміна у відсотках, `s_p` — розкид від польоту до польоту, `|d|/SE` — зміна у стандартних похибках, а `p` — імовірність побачити таку зміну, якщо B нічого не змінює.

Зміна зараховується, лише коли `|d|/SE` більше 2 і `p` менше 0.05. Стовпець `verdict` каже це словами (для запасу моторів краще більше, для решти метрик менше), а рядок `DECISION` — відповідь за цільовою метрикою. Останній блок, `power`, показує, як часто серія з n польотів на налаштування взагалі знаходить справжній ефект і як часто вона дає хибну тривогу, коли обидва налаштування однакові.

Розбір за блоками виводу:

- **Одна пара**: пропвош −13.2 %, схоже на правду, але поруч overshoot −31.7 % і headroom −33.0 %, які B не змінює. Без розкиду всередині плеча ці числа не розрізнити, p = 1.000.
- **ABBA, 5 + 5**: пропвош −20.5 %, |Δ|/SE = 3.73, p = 0.016, B прийнято. Шум +6 %, закладений у B, лишився «в межах шуму», його страхує правило про температуру моторів. −20.5 % при правді −15 % — звичайний розкид серії: при n = 5 90 % оцінок лежать від −22.3 до −10.1 %.
- **Блоки** з тим самим вітром: −3.1 %, p = 0.595, ефект втрачено — дрейф у A +6 %, у B +21 %.
- **Потужність**: при n ≤ 3 виявлень 0 % (межа тесту), при n = 4 — 67 %, при n = 5 — 92.5 %. Хибна тривога A проти A2 близько 5 % (3–8.5 %) — ціна порога p < 0.05. Навіть пули по 30 польотів дають медіану −16…−17 %, а не рівно −15 %.

Підсумок: одна пара польотів нічого не вирішує, п'ять пар у порядку ABBA ефект знаходять, а стільки ж польотів блоками його втрачають.

**Як це влаштовано всередині.** `make_flight` пише CSV зі стовпцями `blackbox_decode` (`time (us)`, `rcCommand[3]`, `setpoint[0..3]`, `gyroADC[0..2]`, `motor[0..3]`), 1 кГц. Відгук гіроскопа — ланка другого порядку (16 Гц, демпфування 0.55), пропвош — синус 30–45 Гц, що наростає після скидання газу і затухає зі сталою 0.2 с, починаючи через 0.3 с після підхоплення. Смуговий фільтр — біквад, прогнаний уперед і назад, без зсуву фази. Розкид: пропвош польоту ×e^N(0, 0.05), кожного спуску ×e^N(0, 0.08), шум ×e^N(0, 0.08); у сесіях вітер додає +3 % пропвошу на кожен наступний політ.

### Крок 4. Свої логи
{{lesson:bf-blackbox|Запис логу, частоту, поля `blackbox_disable_*` і розшифрування в CSV розібрано там: без полів `setpoint` і `motor` скрипту нічого рахувати.}}

**Що робити зі своїми польотами.** Відлітай сесію з наступного розділу, скопіюй файли логів `.BFL` із польотного контролера в теку `ab-test` і переведи кожен у CSV програмою `blackbox_decode` (вона з набору blackbox-tools від Betaflight). Потім дай скрипту CSV-файли налаштування A після `--a`, а налаштування B після `--b`, як у командах нижче.

Він друкує таку саму таблицю, як у кроці 3, і читається вона так само: якщо рядок `DECISION` каже прийняти B, залиш B; якщо пише, що ефект не показано, залиш A або злітай ще пари; якщо пише trade-off, B покращує цільову метрику, але погіршує іншу, і вибираєш ти — за тим, що важливіше для твоїх польотів.

Команди набирай у терміналі в теці `ab-test`, по порядку:

1. Розшифруй лог: `blackbox_decode LOG00001.BFL` дає `LOG00001.01.csv` і `LOG00001.01.event`.
2. Перевір, чи ввімкнено високу роздільну здатність логу: при `grep -a blackbox_high_resolution LOG00001.BFL` = 1 запускай скрипт із `--hires`.
3. Дізнайся діапазон моторів: `grep -a motorOutput LOG00001.BFL` друкує його, передай його скрипту в `--motor-range`.
4. Якщо A і B літали окремими польотами, порівняй їх так: `python3 ab_compare.py --a A1.csv A4.csv A5.csv A8.csv A9.csv --b B2.csv B3.csv B6.csv B7.csv B10.csv`.
5. Якщо A і B перемикалися тумблером в одному польоті, передай ділянки вікнами: `--a LOG.01.csv@40-75 LOG.01.csv@110-145 --b LOG.01.csv@75-110 …`; у кожному вікні — уся програма. Числа у вікні — секунди від початку логу: час події з `.event` мінус перше `time (us)` CSV, поділене на 10⁶.

Рядок `segments h/m/d/p` з нулем означає, що маневр не розпізнано і його метрика буде `nan`. У стовпці `verdict` у метрики з `nan` завжди стоїть «no spread estimate (1 flight per arm)», скільки б польотів ти не дав: такий рядок пропусти, а якщо це цільова метрика — перелітай.

**Як знайти момент перемикання тумблера.** Зміни, які робить слот `adjrange`, пишуться подією `INFLIGHT_ADJUSTMENT` (код 13, `blackbox/blackbox.h`). В абсолютному режимі подія пишеться при кожній зміні значення каналу, навіть якщо D не змінився: тремтливий канал (988 ↔ 989) засипає `.event` повторами, межа A/B — перша подія з новим `value`. `blackbox_decode` кладе події в `LOG00001.01.event` рядками JSON: `{"name":"Inflight adjustment", "time":…, "data":{"adjustmentFunction":"ROLL_D","value":46}}`, час — той самий лічильник у мікросекундах, що `time (us)` у CSV. Так знаходяться межі ділянок A і B.

### Перехід на реальне залізо
**Вдома, пропи знято.** `diff all` у файл із датою; механіка (`bf-motor-balance`) і спектр (`bf-filters`) у порядку; гіпотезу, метрику, поріг і план n записано в журнал. Окремі польоти: B у сусідньому PID-профілі, `profile_name` «A» і «B», ім'я профілю в OSD. Тумблер: два слоти `adjrange` з теорії, кінцеві точки близько 1080 і 2012 у вкладці Receiver, `get d_roll` в обох положеннях (40 і 46), `debug_mode = D_MIN`; у 2025.12 — слоти для цієї версії звідти ж, 30 і 36, `debug_mode = D_MAX`. Лог не рідше 1 кГц, flash очищено.

**Поле.** Відкрите місце, нікого ближче 30 м, панчі й піке починати не нижче 15 м. Вітер до 5 м/с, одна партія АКБ, одні пропи. Порядок ABBA ABBA AB, 5 польотів на плече, однакова пауза (5 хв), посадка на одній напрузі (наприклад, 3.6 В на банку під навантаженням, орієнтир курсу). Перед зльотом — профіль за OSD (якщо ставить помічник, пілот не дивиться). Після кожного польоту — рядок у журналі:

| № | Час | Плече | Профіль / значення | АКБ № і V спокою після | Вітер, м/с | Т моторів, °C | Оцінка пілота 1–5 | Лог | Нотатки |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 10:05 | A | profile 0 «A» | 3, 3.78 | 2–3 | 41 | 3 | LOG00001 | — |
| 2 | 10:12 | B | profile 1 «B» | 4, 3.77 | 3 | 44 | 4 | LOG00002 | порив на 2-му спуску |

**Перерви політ і сідай, якщо:**
- з'явилися осциляції або «дзвін», яких в A не було
- OSD показує не той профіль або не те значення
- мотори після посадки не втримати пальцем 5 с (`bf-pid`) — тоді B відхиляється без статистики
- зачепив щось або змінив проп — сесія заново з A
Після сесії: слоти `adjrange` видалено, прийняте значення вписано через `set`, `diff all` «після» і вердикт скрипта — у журналі.

Самоперевірка: лабораторну виконано, коли:
- **Розрахунок (основний шлях):** мінімальне p для n = 3, 4, 5 дорівнює 0.100, 0.0286, 0.0079 (±0.0001); план для CV 8 %, Δ 15 % — 5 польотів.
- **Розрахунок:** вивід `--demo` збігся з виводом вище: одна пара — p = 1.000 за всіма метриками; ABBA — пропвош −20.5 %, |Δ|/SE = 3.73, p = 0.016, `accept B`; блоки — −3.1 %, p = 0.595, `keep A`; потужність при n = 4 і 5 — 67.2 % і 92.5 %.
- **Розрахунок:** ти своїми словами записав, чому блоки втратили ефект, а ABBA — ні, і звірив з еталоном нижче.
- **Залізо:** сесія 5 + 5 польотів у порядку ABBA із заповненим журналом. Скрипт на твоїх логах знайшов усі сегменти в кожному польоті (h/m/d/p ≥ 1/1/1/1), вердикт записано разом із |Δ|/SE і p, температура моторів у B не вища, ніж в A.

**Еталон для самоперевірки.** У блоках плече B літало пізніше й отримало від вітру на 15 % пропвошу більше, ніж A (+21 % проти +6 %), — майже рівно стільки, скільки ефект (1.21/1.06 = +14.2 %, 0.85 · 1.142 = 0.97). В ABBA дрейф плечей +13.2 % і +13.8 %, ефект лишається.

Типові помилки:
- «На одній парі −13 %, отже працює» — без розкиду це не відрізнити від −33 % за запасом моторів, який B не змінює.
- «Три польоти, p = 0.10, майже значуще» — при n = 3 менше ніж 0.10 не буває, це межа тесту.
- «Шум не зріс, раз within noise» — +6 % закладено в B, п'ять пар їх просто не бачать.

## diagnostics
- **Симптом:** учорашній «найкращий» профіль сьогодні не кращий
  - Можлива причина: рішення прийнято за однією парою польотів, різниця була шумом або вітром.
  - Що зробити: A/A-тест для оцінки шуму метрики, потім 4–5 польотів на плече в порядку ABBA.
- **Симптом:** скрипт пише `nan` за однією метрикою
  - Можлива причина: маневр не потрапив у правило: спуск коротший за 0.5 с, кидки слабші за 200 °/с, панч нижче 1900, зависання коротше за 2 с; або вікно `@t0-t1` його обрізало.
  - Що видно в лозі: у рядку `segments h/m/d/p` нуль на місці маневру.
  - Що зробити: лети за програмою із запасом за тривалістю, перевір вікна; при `blackbox_high_resolution = 1` запускай із `--hires`.
- **Симптом:** тумблер дає `d_roll` 39 або 41 замість 40 (положення A) або 45 замість 46 (положення B)
  - Можлива причина: нижня кінцева точка менша за 1000 мкс (39) або більша за 1166 мкс (41), або верхня менша за 2000 мкс: прошивка відкидає дробову частину суми.
  - Що зробити: кінцеві точки в пульті — близько 1080 мкс і 2005–2012 мкс, перевірка `get d_roll` в обох положеннях.
- **Симптом:** у польоті не вдається перемкнути PID-профіль тумблером
  - Можлива причина: у 4.5 і 2025.12 такої функції немає, у режимі вибору `adjrange` вміє лише профіль рейтів, OSD і LED, HORIZON_STRENGTH і PID_AUDIO (у 2025.12 ще LED_DIMMER).
  - Що зробити: окремі польоти з вибором профілю на землі або абсолютний слот на один коефіцієнт.
- **Симптом:** профіль сам змінюється після заміни АКБ
  - Можлива причина: `auto_profile_cell_count` ≠ 0 в одному з профілів.
  - Що зробити: на час експерименту 0 в усіх профілях, перевірка імені профілю в OSD перед зльотом.
- **Симптом:** ефект на одному апараті є, на другому такому самому немає
  - Можлива причина: апарати відрізняються механікою або пропами сильніше, ніж профілі.
  - Що зробити: перехресний дизайн, ефект усередині кожного апарата; баланс моторів за логом (`bf-motor-balance`).

## checklist
- Механіка і фільтри в порядку до експерименту
- Гіпотезу, цільову метрику, поріг і план n записано до польотів
- B відрізняється від A одним параметром; `diff all` до і після
- Одна програма польоту, одні пропи, одна партія АКБ, вітер до 5 м/с
- Порядок ABA або ABBA, не блоки; не менше ніж 4 польоти на плече
- Профіль або значення перевірено за OSD перед кожним зльотом
- Вердикт: |Δ|/SE > 2 і p < 0.05 за цільовою метрикою, побічні не гірші, мотори не гарячіші
- Слоти `adjrange` після експерименту видалено, прийняте значення вписано через `set`

## references
- Betaflight `fc/rc_adjustments.c`, 4.5.3 (defaultAdjustmentConfigs, режим вибору RATE_PROFILE, абсолютний режим, подія підлаштування) | https://raw.githubusercontent.com/betaflight/betaflight/4.5.3/src/main/fc/rc_adjustments.c | primary | A
- Betaflight `fc/rc_adjustments.h`, 4.5.3 (список функцій, немає функції PID-профілю, 30 слотів) | https://raw.githubusercontent.com/betaflight/betaflight/4.5.3/src/main/fc/rc_adjustments.h | primary | A
- Betaflight `cli/cli.c`, 4.5.3 (adjrange, diff, dump, profile, rateprofile) | https://raw.githubusercontent.com/betaflight/betaflight/4.5.3/src/main/cli/cli.c | primary | A
- Betaflight `cli/settings.c`, 4.5.3 (blackbox_*, debug_mode, vbat_sag_compensation, d_roll, d_min_roll, імена профілів) | https://raw.githubusercontent.com/betaflight/betaflight/4.5.3/src/main/cli/settings.c | primary | A
- Betaflight `blackbox/blackbox.c`, 4.5.3 (поля setpoint, gyroADC, motor; заголовки rollPID, d_min) | https://raw.githubusercontent.com/betaflight/betaflight/4.5.3/src/main/blackbox/blackbox.c | primary | A
- Betaflight `fc/rc_controls.c`, 4.5.3 (вибір PID-профілю стіками на землі) | https://raw.githubusercontent.com/betaflight/betaflight/4.5.3/src/main/fc/rc_controls.c | primary | A
- Betaflight `fc/rc_modes.h`, 4.5.3 (список режимів: режиму PID-профілю немає) | https://raw.githubusercontent.com/betaflight/betaflight/4.5.3/src/main/fc/rc_modes.h | primary | A
- Betaflight `msp/msp.c`, 4.5.3 (MSP_SELECT_SETTING ігнорує PID-профіль при армі; MSP_SET_PID без перевірки арму; MSP_COPY_PROFILE) | https://raw.githubusercontent.com/betaflight/betaflight/4.5.3/src/main/msp/msp.c | primary | A
- Betaflight `fc/rc_adjustments.c`, 2025.12-maintenance (ті самі номери 12, 17, 20; PID-профілю, як і раніше, немає) | https://raw.githubusercontent.com/betaflight/betaflight/2025.12-maintenance/src/main/fc/rc_adjustments.c | primary | A
- blackbox-tools `blackbox_decode.c` (файл .event, JSON події Inflight adjustment) | https://raw.githubusercontent.com/betaflight/blackbox-tools/master/src/blackbox_decode.c | primary | A
- PID Tuning Guide — Betaflight Documentation | https://betaflight.com/docs/wiki/guides/current/PID-Tuning-Guide | primary | B
- SciPy `stats/_resampling.py`, permutation_test (точний перебір розбиттів, двобічне p) | https://raw.githubusercontent.com/scipy/scipy/main/scipy/stats/_resampling.py | secondary | B

## notes
Пороги |Δ|/SE > 2, p < 0.05, 80 %, правила розмітки маневрів, смуги 100–250 і 20–70 Гц, обрізання 3 с, посадкова напруга і пауза — орієнтири курсу, у прошивці їх немає. n ≈ 16 · (CV/Δ)² — нормальне наближення. Числа практики отримано на синтетиці, CV пропвошу близько 8 % — припущення моделі; свій розкид міряється A/A-тестом. Рядки журналу — приклад заповнення, не дані сесії.

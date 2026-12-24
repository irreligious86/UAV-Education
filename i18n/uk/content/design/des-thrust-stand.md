---
id: des-thrust-stand
title: "Тяговий стенд: тензодатчик + HX711, струм, оберти, ККД"
level: L2
readingTime: 40 хв
firmware: ESP32 (Arduino core 2.x / 3.x), без автопілота
status: published
added: 2026-11-10
image:
  src: des-thrust-stand.webp
  kind: render
  alt: "Тяговий стенд: безколекторний мотор із дволопатевим гвинтом на алюмінієвому кронштейні, тензобалка на опорній плиті й плата вимірювача поруч"
  caption: "Мотор на кронштейні тисне на тензодатчик: так тягу перетворюють на число"
  license: CC BY-NC-SA 4.0
  license_url: https://creativecommons.org/licenses/by-nc-sa/4.0
  source_url: https://github.com/irreligious86/UAV-Education/blob/main/tools/img/genai/des-thrust-stand.json
tags:
  - тяговий стенд
  - тензодатчик
  - HX711
  - силова установка
  - вимірювання
related:
  - f-aero-props
  - f-motors-esc
  - el-measure
  - comp-esp32
  - f-safety
next:
  - aero-stability
source: i18n/en/content/design/des-thrust-stand.md
source_hash: 7d57bab075c2
---

## summary
Таблицю тяги виробник знімає на своєму ESC, своєму пропі й за своєї температури; твоя зв'язка може відрізнятися на 5–15 %, і дізнатися це можна лише на стенді. Модуль навчить зібрати стенд на ESP32 (тензодатчик + HX711, INA226 для струму й напруги, оптодатчик для обертів), відкалібрувати його (масштаб, тара, дрейф, повзучість), порахувати невизначеність, криву г/Вт, C_T і коефіцієнт якості FM. Основний шлях — обробка реалістичного набору даних за таблицею T-Motor MN4006 KV380 + 15×5; у розділі про залізо — складання й калібрування справжнього стенда.

## theory
### Що вимірює стенд і навіщо
Мінімум — чотири величини з однією міткою часу:
- тяга T
- напруга U
- струм I
- оберти n
З них: P = U·I, питома тяга T/P (г/Вт) і C_T. Датчик реактивного моменту Q додає потужність на валу P_вал = 2π·n·Q, а з нею ККД приводу й FM пропа.

{{diagram:stand-signal-chain|Стенд — це чотири канали з однією міткою часу. Безпека (ліміт струму, тайм-аут команди) живе в ESP32 і не залежить ні від HX711, ні від ПК.}}

### Тензодатчик і HX711
Балковий тензодатчик — міст Вітстона з чотирьох тензорезисторів. Вихід пропорційний навантаженню й напрузі збудження: U_вих = S·U_exc·F/F_ном, де S — чутливість у мВ/В. У типової дешевої балки (серія TAL220; цифри — з паспорта TAL220F, де 1.0 мВ/В зазначено для ємностей 1–3 кг, балку 5 кг вважаємо такою самою) S = 1.0 ± 0.15 мВ/В, нелінійність і гістерезис ±0.05 % FS, повзучість ±0.1 % FS за 30 хв, температурний зсув нуля ±0.2 % FS на 10 °C. Для балки на 5 кг це ±2.5 г нелінійності, ±5 г повзучості й ±10 г зсуву нуля на 10 °C. Звідси головне правило: тара до і після кожного прогону.

HX711 — 24-бітний АЦП для мосту. Канал A з підсиленням 128 дає повну шкалу ±0.5·AVDD/128 (±20 мВ при 5 В). Швидкість 10 або 80 відліків/с (пін RATE; курс бере 10: кожен відлік усереднюється у 8 разів довше, тому шум нижчий, а на сходинці газу 10 с це однаково 100 відліків, з яких перші секунди після зміни газу відкидаються; 80 — лише для швидких процесів, наприклад розгону мотора після стрибка газу, ціною шуму — орієнтир курсу), формат — додатковий код, насичення на 800000h / 7FFFFFh. Зазвичай міст живиться від того самого AVDD, тому вимірювання ратіометричне й не залежить від точної напруги: S·128·2²³ / 0.5 = 2 147 484 відліки на повну шкалу, тобто близько 430 відліків/г для балки 5 кг. 24 імпульси PD_SCK — дані, 25-й вибирає канал A×128. Пастка в іншому: якщо PD_SCK тримається у високому рівні довше 60 мкс, чип переходить у power-down. Переривання (Wi-Fi, інший ISR) посеред читання псує відлік, тому читання має йти в критичній секції.

### Калібрування: модель похибок
Модель сирого відліку: raw = b + k·m + e_нелін + e_гіст + e_повз(t) + e_дрейф(t) + шум.

- **Тара b** — середнє без навантаження. Її дрейф (мотор і ESC гріють балку) знімають нулем до і після прогону з лінійною інтерполяцією за часом.
- **Масштаб k** — МНК за 5–6 відомими масами: k = Σ(m−m̄)(y−ȳ) / Σ(m−m̄)². Залишки після підгонки дають нелінійність.
- **Гістерезис** — різниця показів за тієї самої маси під час навантаження й розвантаження.
- **Повзучість** — повільне зростання показів під сталим навантаженням: мала для сходинки 10 с, помітна в прогоні на 30 хв.
- **Геометрія.** Калібруй силою вздовж осі пропа в точці прикладання тяги: нитка від осі мотора через блок на підшипнику до гир або стенд, повернутий віссю вгору. «Гиря на балку» в іншому місці дає похибку плеча.

### Струм, напруга, оберти
INA226 вимірює спад напруги на шунті (повна шкала ±81.92 мВ, LSB 2.5 мкВ) і напругу шини (до 36 В, LSB 1.25 мВ). Регістр калібрування CAL = 0.00512 / (Current_LSB·R_шунт). Із шунтом 2 мОм і Current_LSB = 1.25 мА виходить CAL = 2048 і повна шкала 40.96 А, а розсіювання на шунті при 15 А — 0.45 Вт. Похибку струму задає допуск шунта (зазвичай 1 %), а не АЦП. Напругу вимірюй на вході ESC, а не на БЖ.

Оберти беруть оптодатчиком (мітка на дзвоні, RPM = 60·10⁶ / (період_мкс · міток)) або з телеметрії ESC. Bidirectional DShot віддає eRPM, і механічні оберти дорівнюють eRPM / (кількість полюсів / 2). У MN4006 24 полюси, отже, дільник 12.

### Безрозмірні величини
За визначеннями UIUC (Brandt & Selig): C_T = T / (ρ·n²·D⁴), C_P = P_вал / (ρ·n³·D⁵), n — об/с, D — м. Густина повітря ρ = p / (287.05·T_K), при 20 °C і 101.325 кПа це 1.204 кг/м³. Вимірюй її в день прогону: при 35 °C вона на 5 % нижча, і тяга на тих самих обертах теж.

Коефіцієнт якості (figure of merit) — частка ідеальної потужності диска-актуатора в реальній потужності на валу:

**FM = P_ід / P_вал, P_ід = T^1.5 / √(2·ρ·A), A = π·D²/4.**

Через коефіцієнти з n і D: FM = C_T^1.5 / (√(π/2)·C_P). Відому формулу C_T^1.5 / (√2·C_P) з вертолітних підручників можна брати лише з вертолітними C_T і C_P, нормованими на Ω·R. Якщо підставити в неї пропелерні коефіцієнти, отримаєш FM на 11 % нижчий за справжній. Без датчика моменту в тебе є лише P_ел, і P_ід / P_ел = FM·η_приводу — це системний ККД, а не якість пропа.

### Місце в системі

- **Отримує:** мотор, ESC і проп як одну зв'язку (`f-motors-esc`); eRPM за bidirectional DShot (`f-esc-firmware`); прийоми вимірювання струму й напруги (`el-measure`); ESP32 з його перериваннями (`comp-esp32`).
- **Віддає:** виміряні г/Вт, C_T і системний FM — розрахунку апарата (`des-sizing`); реальний максимум тяги своєї зв'язки — перевірці T/W.
- **Якщо помилитися тут:** тару не знято до і після прогону → дрейф нуля від нагрівання йде в тягу, FM неправильний, і розрахунковий час польоту не збігається з логом (`des-sizing`). Дільник eRPM за неправильною кількістю полюсів → оберти й C_T неправильні; та сама помилка в `motor_poles` ставить RPM-фільтр повз шум (`bf-rpm-filter`).

## practice
> **Паспорт лабораторної**
> - **Мета:** обробити лог тензостенда — калібрування, повзучість, дрейф, невизначеність, C_T, г/Вт і FM — і визначити, де втрати: у пропі чи в приводі; за наявності заліза зібрати стенд із прошивкою ESP32 та аварійними шляхами
> - **Обладнання та ПЗ:** Python 3 (`gen_stand_data.py`, `process_stand.py`, `fm_check.py`), ESP32 (PlatformIO, `main.cpp`), g++ для перевірки на ПК; для заліза — балка 5 кг, HX711, INA226, оптодатчик, ESC, запобіжник 20 А, аварійний вимикач живлення ESC, гирі, струбцини
> - **Вихідні дані:** таблиця T-Motor MN4006 KV380 із пропом 15×5 CF на 24 В (сім точок газу 50–100 %); лог «стенда» будує генератор кроку 1
> - **Кроки:** 1–5 — розрахунок: дані, калібрування й дрейф, крива г/Вт і C_T, бюджет невизначеності, FM; 6 — прошивка й перевірка на ПК; потім залізо: пункти 1–4 без пропа, пункт 5 — прогін із пропом на затиснутому стенді, 6 — обробка
> - **Очікуваний результат:** k, дрейф нуля й таблиця точок; бюджет невизначеності однієї точки; висновок щодо C_T і г/Вт; FM за паспортним моментом; із залізом — калібрування, перевірка аварійних шляхів і прогін 7 сходинок
> - **Критерії зарахування:** k, дрейф і таблиця точок збігаються з наведеними; залишок калібрування ≤ 3 г, дрейф нуля ≤ 5 г і врахований, ≥ 5 точок газу, C_T сталий у межах ±5 %, розбіжність г/Вт пояснено з U (k = 2); повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** величезні стрибки або ±8388608 — переривання розтягнуло імпульс PD_SCK; нуль після прогону не збігається — повзучість і зсув нуля, потрібен прогрів 15 хв; порівняння з паспортом за рівного газу, а не за рівної тяги
> - **Безпека:** стенд на двох струбцинах, кільце або сітка навколо диска, площина обертання — заборонена зона, окуляри; перше живлення через «димоуловлювач» або обмеження 2 А, запобіжник 20 А; проп лише в пункті 5, після перевірки, що аварійні шляхи знімають газ за 0.6 с; команди ≥ 5 Гц, верхня сходинка ≤ 10 с, аварійний вимикач ESC у руці; АКБ у вогнетривкому пакеті на підлозі, поза площиною обертання

### Крок 1. Набір даних
Основа — таблиця T-Motor MN4006 KV380 із пропом 15×5 CF на 24 В: сім точок газу 50–100 %, струм, оберти, момент, тяга. Генератор будує за нею лог «стенда» з похибками з теорії:
- шум HX711
- нелінійність
- гістерезис 0.8 г
- повзучість 1.2 г
- дрейф нуля +4 г
- вібрації 0.8 % тяги
- квантування INA226
Екземпляр мотора зроблено «трохи гіршим за паспорт»: оберти на 1.5 % нижчі (C_T той самий) і струм на 5 % вищий (інший ESC). Завдання обробки — це знайти.

```python
#!/usr/bin/env python3
"""Synthetic thrust-stand log: T-Motor MN4006 KV380 + 15x5 CF @ 24 V (store.tmotor.com table)
plus realistic HX711 / INA226 / optical-tach errors. Reproducible: seed 42, stdlib only."""
import csv, math, random

R = random.Random(42)
# throttle %, current A, RPM, thrust g  -- manufacturer table, 15x5 CF, 24 V
TABLE = [(50, 3.1, 3746, 805), (55, 4.1, 4089, 959), (60, 4.8, 4358, 1093), (65, 5.8, 4634, 1236),
         (75, 8.3, 5215, 1561), (85, 10.7, 5627, 1823), (100, 15.0, 6177, 2228)]
K, OFS, FS = 431.7, 84213, 5000.0           # counts/g, zero unbalance (counts), cell capacity g
SPS = 10                                     # HX711 RATE=0

def raw(m_g, extra_g=0.0):                  # cell + HX711: nonlinearity <=0.03 %FS, noise 40 counts
    nl = 4 * 0.0003 * FS * (m_g / FS) * (1 - m_g / FS)
    return round(OFS + K * (m_g + nl + extra_g) + R.gauss(0, 40))

with open("calib.csv", "w", newline="") as f:          # 20 samples per weight, load up then down
    w = csv.writer(f); w.writerow(["dir", "ref_g", "raw"])
    for d, seq in (("up", [0, 100, 200, 500, 1000, 2000]), ("down", [1000, 500, 0])):
        for m in seq:
            for _ in range(20):
                w.writerow([d, m, raw(m, 0.8 if d == "down" and m else 0.0)])

with open("creep.csv", "w", newline="") as f:          # 1000 g left on for 600 s
    w = csv.writer(f); w.writerow(["t_s", "raw"])
    for i in range(600 * SPS):
        t = i / SPS
        w.writerow([t, raw(1000, 1.2 * (1 - math.exp(-t / 300)))])

# the specimen: 1.5 % lower RPM than the datasheet (C_T unchanged) and 5 % more current (other ESC)
with open("run.csv", "w", newline="") as f:
    w = csv.writer(f); w.writerow(["t_s", "thr", "raw", "volt", "amp", "rpm"])
    t, T_END = 0.0, 20 + len(TABLE) * 10 + 20
    def row(thr, thrust, amp, rpm):
        global t
        drift = 4.0 * t / T_END                              # zero drift +4 g (cell warms up)
        vib = R.gauss(0, 0.008 * thrust + 1.5) if thrust else 0.0
        a = amp + R.gauss(0, 0.015) if amp else R.gauss(0, 0.002)
        v = 24.0 - 0.02 * a + R.gauss(0, 0.005)
        r = rpm * (1 + R.gauss(0, 0.003)) if rpm else 0
        w.writerow([f"{t:.1f}", thr, raw(thrust, drift + vib), f"{round(v / 0.00125) * 0.00125:.5f}",
                    f"{round(a / 0.00125) * 0.00125:.5f}", round(r)])
        t += 1 / SPS
    for _ in range(20 * SPS): row(0, 0, 0, 0)                # pre-tare, motor stopped
    for thr, amp, rpm, thrust in TABLE:
        n = rpm * 0.985
        for _ in range(10 * SPS): row(thr, thrust * 0.985 ** 2, amp * 1.05, n)
    for _ in range(20 * SPS): row(0, 0, 0, 0)                # post-tare
print("calib.csv creep.csv run.csv written")
```

**Куди покласти і як запустити.** Зроби теку, наприклад `stand-lab`, збережи туди блок як `gen_stand_data.py` і запусти `python3 gen_stand_data.py` (у Windows `py gen_stand_data.py`). Йому потрібна лише стандартна бібліотека Python. Він пише в цю теку три CSV-файли: `calib.csv` (калібрувальні вантажі, навантаження вгору, потім униз), `creep.csv` (1000 г, залишені на 10 хвилин) і `run.csv` (сходинки газу). `wc -l` лише рахує їхні рядки, разом із заголовком.

```text
$ python3 gen_stand_data.py
calib.csv creep.csv run.csv written
$ wc -l *.csv
   181 calib.csv
  6001 creep.csv
  1101 run.csv
```

### Крок 2. Калібрування, повзучість, дрейф
Один скрипт: блоки 1–3 — калібрування й точки, блок 4 — невизначеність (крок 4).

```python
#!/usr/bin/env python3
"""Thrust-stand processing: calibration, creep, drift, g/W, C_T, uncertainty."""
import csv, math, statistics as st
from collections import defaultdict

rd = lambda fn: list(csv.DictReader(open(fn)))
RHO, D = 1.204, 15 * 0.0254                    # 20 C, 101.325 kPa; 15" prop
DS = {50: (805, 74), 55: (959, 98), 60: (1093, 115), 65: (1236, 139),   # datasheet: g, W
      75: (1561, 199), 85: (1823, 257), 100: (2228, 360)}

# 1. calibration: least squares raw = b + k*m on the loading branch
g = defaultdict(list)
for r in rd("calib.csv"): g[(r["dir"], int(r["ref_g"]))].append(int(r["raw"]))
up = sorted((m, st.mean(v)) for (d, m), v in g.items() if d == "up")
xm, ym = st.mean(m for m, _ in up), st.mean(y for _, y in up)
k = sum((m - xm) * (y - ym) for m, y in up) / sum((m - xm) ** 2 for m, _ in up)
b = ym - k * xm
res = [(y - b - k * m) / k for m, y in up]
hyst = max((st.mean(g[("down", m)]) - st.mean(g[("up", m)])) / k for m in (500, 1000))
noise = st.stdev(g[("up", 0)]) / k
print(f"k = {k:.2f} counts/g, offset = {b:.0f}, max residual = {max(map(abs, res)):.2f} g, "
      f"hysteresis = {hyst:.2f} g, noise = {noise:.2f} g")

# 2. creep: last 60 s vs first 30 s under 1000 g
c = [int(r["raw"]) for r in rd("creep.csv")]
creep = (st.mean(c[-600:]) - st.mean(c[:300])) / k
print(f"creep 1000 g / 10 min = {creep:+.2f} g")

# 3. run: zero before/after, linear drift correction, steady 2..10 s of each step
run = rd("run.csv")
zero = [r for r in run if r["thr"] == "0"]
pre = [r for r in zero if float(r["t_s"]) < 20]; post = [r for r in zero if float(r["t_s"]) >= 20]
z0, z1 = st.mean(int(r["raw"]) for r in pre), st.mean(int(r["raw"]) for r in post)
t0, t1 = st.mean(float(r["t_s"]) for r in pre), st.mean(float(r["t_s"]) for r in post)
print(f"zero drift over run = {(z1 - z0) / k:+.2f} g")
GW = sorted((t, t / p) for t, p in DS.values())      # datasheet g/W vs thrust
def gw_ds(T):                                       # linear interpolation, extrapolate at the ends
    (a, fa), (b, fb) = next(((p, q) for p, q in zip(GW, GW[1:]) if T <= q[0]), GW[-2:])
    return fa + (fb - fa) * (T - a) / (b - a)
steps = defaultdict(list)
for r in run:
    if r["thr"] != "0": steps[int(r["thr"])].append(r)
print("thr   T,g    I,A    P,W   g/W   rpm    C_T    T/T_ds  gW/gW_ds(same T)")
out = []
for thr, rows in sorted(steps.items()):
    rows = rows[20:]                                   # drop 2 s of spool-up
    tm = st.mean(float(r["t_s"]) for r in rows)
    zt = z0 + (z1 - z0) * (tm - t0) / (t1 - t0)
    T = (st.mean(int(r["raw"]) for r in rows) - zt) / k
    sT = st.stdev(int(r["raw"]) for r in rows) / k
    I = st.mean(float(r["amp"]) for r in rows); V = st.mean(float(r["volt"]) for r in rows)
    n = st.mean(float(r["rpm"]) for r in rows) / 60
    ct = T / 1000 * 9.80665 / (RHO * n ** 2 * D ** 4)
    Tds, Pds = DS[thr]
    out.append((thr, T, sT, len(rows), I, V))
    print(f"{thr:3d} {T:7.1f} {I:6.2f} {V*I:6.1f} {T/(V*I):5.2f} {n*60:5.0f} {ct:.4f} "
          f"{T/Tds:6.3f} {T/(V*I)/gw_ds(T):7.3f}")

# 4. uncertainty budget for the 50 % point (standard uncertainties, g)
thr, T, sT, N, I, V = out[0]
u = {"noise+vibration s/sqrt(N/5)": sT / math.sqrt(N / 5),
     "scale factor (weights 0.05 %)": T * 0.0005 / math.sqrt(3),
     "nonlinearity (max residual)": max(map(abs, res)) / math.sqrt(3),
     "drift correction (half)": abs(z1 - z0) / k / 2 / math.sqrt(3),
     "creep": abs(creep) / math.sqrt(3), "hysteresis": abs(hyst) / 2 / math.sqrt(3)}
for name, val in u.items(): print(f"  {name:31s} {val:5.2f} g")
uT = math.sqrt(sum(v * v for v in u.values()))
uI = 0.01 / math.sqrt(3)                               # shunt 1 % tolerance dominates
ugw = math.sqrt((uT / T) ** 2 + uI ** 2)
print(f"T = {T:.0f} g, U(k=2) = {2*uT:.1f} g ({200*uT/T:.2f} %); g/W = {T/(V*I):.2f} +/- {2*ugw*T/(V*I):.2f} (k=2)")
```

**Як запустити.** Збережи блок у ту саму теку як `process_stand.py` і запусти `python3 process_stand.py`; він читає три CSV-файли з кроку 1, і йому теж вистачає стандартної бібліотеки. Він друкує рядки нижче, таблицю кроку 3 і бюджет кроку 4. Тут `k` — коефіцієнт шкали (сирі відліки HX711 на грам), а `offset` — сире показання без навантаження.

```text
$ python3 process_stand.py
k = 432.01 counts/g, offset = 84254, max residual = 0.15 g, hysteresis = 0.81 g, noise = 0.06 g
creep 1000 g / 10 min = +0.97 g
zero drift over run = +3.29 g
```

Розбір. k = 432.01 відліку/г збігається з оцінкою з теорії (≈ 430). Залишок після підгонки 0.15 г: нелінійність на діапазоні 0–2 кг менша за шум вібрацій. Гістерезис 0.81 г і повзучість +0.97 г за 10 хв помітні, але малі. Дрейф нуля +3.29 г за прогін — уже 0.4 % від тяги в першій точці. Без поправки за нулем «після» вся крива поїхала б угору.

### Крок 3. Крива г/Вт і C_T
```text
thr   T,g    I,A    P,W   g/W   rpm    C_T    T/T_ds  gW/gW_ds(same T)
 50   780.7   3.25   77.9 10.03  3689 0.0798  0.970   0.907
 55   931.6   4.30  102.9  9.05  4027 0.0799  0.971   0.907
 60  1058.3   5.04  120.4  8.79  4290 0.0800  0.968   0.918
 65  1198.2   6.09  145.4  8.24  4564 0.0800  0.969   0.910
 75  1515.7   8.72  207.6  7.30  5138 0.0799  0.971   0.914
 85  1768.6  11.23  267.1  6.62  5539 0.0802  0.970   0.913
100  2161.9  15.75  373.1  5.79  6085 0.0812  0.970   0.914
```

**Як читати таблицю.** Один рядок на сходинку газу: `thr` — газ у %, далі тяга в грамах, струм, електрична потужність, грами на ват, оберти і коефіцієнт тяги `C_T`. `T/T_ds` — тяга стенда, поділена на паспортну за того самого газу (0.970 означає на 3 % менше), а останній стовпець описано нижче.

Порівнювати з паспортом треба за рівної тяги, а не за рівного «газу»: відсоток газу залежить від калібрування ESC. Останній стовпець — г/Вт стенда до г/Вт таблиці на тій самій тязі. C_T = 0.080 сталий по точках і збігається з паспортним (0.0798 на 50 %, 0.0813 на 100 % за таблицею): проп і канал тяги в порядку, тяга нижча на 3 % лише тому, що нижчі оберти. Водночас г/Вт стабільно на 8–9 % нижчі за паспорт, і це вже електрична частина: ESC, дроти, напруга. Це не шум, бо невизначеність г/Вт ±1.3 % (крок 4).

{{diagram:chart-stand-gpw|Стенд дає г/Вт на 8–9 % нижче за таблицю T-Motor за тієї самої тяги, а C_T збігається: проп у нормі, втрати в приводі. Різниця в 6–7 разів більша за невизначеність ±1.3 %.}}

Застосування. Квадрокоптеру 3.5 кг потрібно близько 880 г на мотор (3500/4 = 875 г, округлено). За паспортом це струм 3.1 + (880 − 805)/(959 − 805)·1.0 ≈ 3.6 А, тобто 86 Вт і 10.2 г/Вт. За стендом — близько 9.4 г/Вт (інтерполяція між 780.7 і 931.6 г), і час зависання буде на 8 % меншим за паспортний розрахунок.

### Крок 4. Бюджет невизначеності
```text
  noise+vibration s/sqrt(N/5)      2.08 g
  scale factor (weights 0.05 %)    0.23 g
  nonlinearity (max residual)      0.09 g
  drift correction (half)          0.95 g
  creep                            0.56 g
  hysteresis                       0.23 g
T = 781 g, U(k=2) = 4.7 g (0.61 %); g/W = 10.03 +/- 0.13 (k=2)
```

**Як читати.** Кожен рядок — одне джерело похибки для точки 50 %, стандартна невизначеність у грамах. Останній рядок дає тягу з розширеною невизначеністю U при k = 2 (приблизно 95 % охоплення), у грамах і в %, і те саме для г/Вт.

Систематичні внески — рівномірні (ділимо на √3), підсумок — корінь із суми квадратів. Вібраційні відліки корельовані, тому ефективне N уп'ятеро менше (80 → 16). Домінують вібрація й дрейф: поліпшувати треба балансування пропа й прогрів, а не розрядність АЦП. У г/Вт головний внесок — допуск шунта 1 %.

### Крок 5. FM і ККД приводу за паспортним моментом
Датчика моменту на стенді немає, але в таблиці T-Motor є стовпець моменту. За ним можна розділити втрати пропа й приводу:

```python
import math
RHO, D = 1.204, 15 * 0.0254
A = math.pi * D ** 2 / 4
# datasheet 15x5 @ 24 V: throttle, thrust g, power W (electric), rpm, torque N*m
for thr, Tg, Pel, rpm, tau in [(50, 805, 74, 3746, 0.15), (75, 1561, 199, 5215, 0.29), (100, 2228, 360, 6177, 0.40)]:
    T, n = Tg / 1000 * 9.80665, rpm / 60
    Psh = tau * 2 * math.pi * n                      # shaft power
    Pid = T ** 1.5 / math.sqrt(2 * RHO * A)          # ideal induced power (actuator disk)
    CT, CP = T / (RHO * n**2 * D**4), Psh / (RHO * n**3 * D**5)
    print(f"{thr:3d}%  P_shaft={Psh:5.1f} W  eta_drive={Psh/Pel:.2f}  P_ideal={Pid:5.1f} W  "
          f"FM={Pid/Psh:.2f}  FM(CT,CP)={CT**1.5/(math.sqrt(math.pi/2)*CP):.2f}  "
          f"wrong CT^1.5/(sqrt2*CP)={CT**1.5/(math.sqrt(2)*CP):.2f}  FM*eta={Pid/Pel:.2f}")
```

**Як запустити і як читати.** Збережи блок як `fm_check.py` і запусти `python3 fm_check.py`; він не читає CSV-файли, а бере паспортні числа, записані в скрипті. Один рядок на точку газу: потужність на валу за моментом і обертами, `eta_drive` = потужність на валу / електрична потужність, `P_ideal` — ідеальна потужність активного диска, `FM` = P_ideal / P_shaft, той самий FM через коефіцієнти C_T і C_P, неправильна формула для порівняння і `FM*eta` — частка електричної потужності, яка робить корисну роботу.

```text
 50%  P_shaft= 58.8 W  eta_drive=0.80  P_ideal= 42.3 W  FM=0.72  FM(CT,CP)=0.72  wrong CT^1.5/(sqrt2*CP)=0.64  FM*eta=0.57
 75%  P_shaft=158.4 W  eta_drive=0.80  P_ideal=114.3 W  FM=0.72  FM(CT,CP)=0.72  wrong CT^1.5/(sqrt2*CP)=0.64  FM*eta=0.57
100%  P_shaft=258.7 W  eta_drive=0.72  P_ideal=194.9 W  FM=0.75  FM(CT,CP)=0.75  wrong CT^1.5/(sqrt2*CP)=0.67  FM*eta=0.54
```

Виходить, що FM пропа 0.72–0.75 (момент у таблиці наведено двома значущими цифрами, звідси ±3–4 %), а мотор з ESC віддають на вал 72–80 % електричної потужності. На повному газі ККД приводу падає до 0.72: втрати в міді зростають як I². Рядок `wrong` показує, що дає вертолітна формула з пропелерними коефіцієнтами.

### Крок 6. Прошивка стенда (ESP32, PlatformIO)
`platformio.ini`:
- `platform = espressif32`
- `board = esp32dev`
- `framework = arduino`
- `monitor_speed = 115200`
HX711 читається вручну, без бібліотеки, щоб було видно критичну секцію. Безпека перевіряється кожні 100 мс у головному циклі незалежно від HX711 (HX711, що відвалився, її не зупиняє), і ніщо в циклі не повинно блокувати довше кількох мілісекунд.

**Як зібрати і що робить.** Створи проєкт PlatformIO для `esp32dev` (у VS Code: PlatformIO, New Project, плата Espressif ESP32 Dev Module, фреймворк Arduino), перевір, що в `platformio.ini` є чотири налаштування, названі вище, кожне на своєму рядку під `[env:esp32dev]` (майстер пише перші три; `monitor_speed = 115200` додай сам), і встав блок у `src/main.cpp`. Залий прошивку і відкрий монітор порту на 115200. Піни — на початку коду: HX711 DOUT 16 і SCK 17, сигнал ESC 25, тахометр 27, а INA226 — за адресою I²C 0x40 на пінах I²C плати за замовчуванням (на esp32dev GPIO 21 SDA, 22 SCL). Входи ESP32 не розраховані на 5 В: модуль HX711 і модуль INA226 живи від виводу 3.3 В плати (HX711 працює від 2.6 В, а відліки на грам від живлення не залежать: міст вимірюється відносно свого живлення), або, якщо модулю потрібні 5 В: на лінію DOUT HX711 постав дільник чи перетворювач рівнів (вона одностороння), а для INA226 потрібен двонапрямний перетворювач рівнів або підтяжки до 3.3 В, бо лінії I²C передають дані в обидва боки й дільник там не працює. Прошивка друкує CSV-рядок 10 разів на секунду із заголовком `ms,thr,raw,volt,amp,rpm` і приймає команди `arm` (лише за газу 0), `tNN` — газ у % (наприклад `t20`) і `disarm`. Їх має надсилати скрипт на ПК, повторюючи не рідше 5 разів на секунду: через 500 мс без правильної команди прошивка ставить газ 0 і дизармить — це захисна відсічка. Тому команди, набрані руками в моніторі, лише перевіряють, що плата відповідає: CSV-рядки йдуть (вони друкуються, лише поки HX711 під'єднано і він відповідає; гола плата надрукує один заголовок), а на `arm` і `disarm` прошивка нічого не відповідає. Не розраховуй, що мотор лишиться нерухомим: якщо `arm` і `tNN` прийдуть із різницею менше 500 мс (наприклад, вставлені разом), ESC отримає до приблизно 10 % газу приблизно на пів секунди. Перші запуски — без пропелера. На цій перевірці тримай вимкненим і живлення ESC.

```cpp
// Thrust stand: HX711 (thrust) + INA226 (V, I) + optical tach (RPM) + ESC PWM. CSV at 10 Hz.
#include <Arduino.h>
#include <Wire.h>

const int HX_DOUT = 16, HX_SCK = 17, ESC_PIN = 25, TACH_PIN = 27;
const float I_LIMIT = 16.0f;          // A: MN4006 KV380 peak 16 A (180 s); fuse 20 A in series
const uint32_t CMD_TIMEOUT_MS = 500;  // no valid command from the PC -> throttle 0, disarm
const int RAMP_PER_TICK = 2;          // % per 100 ms tick = 20 %/s
const uint8_t INA = 0x40;
const int TACH_PPR = 1;               // reflective marks per revolution

portMUX_TYPE hxMux = portMUX_INITIALIZER_UNLOCKED;
volatile uint32_t tachPeriodUs = 0, tachLastUs = 0;
bool armed = false; int thrCmd = 0, thrOut = 0; uint32_t lastCmdMs = 0;

int32_t hx711Read() {                 // call only when DOUT is low (data ready)
  uint32_t v = 0;
  portENTER_CRITICAL(&hxMux);         // PD_SCK high > 60 us = power-down: no interrupts here
  for (int i = 0; i < 25; i++) {      // 24 data bits + 25th pulse: channel A, gain 128
    digitalWrite(HX_SCK, HIGH); delayMicroseconds(1);
    if (i < 24) v = (v << 1) | digitalRead(HX_DOUT);
    digitalWrite(HX_SCK, LOW);  delayMicroseconds(1);
  }
  portEXIT_CRITICAL(&hxMux);
  if (v & 0x800000) v |= 0xFF000000;  // sign-extend 24-bit two's complement
  return (int32_t)v;
}

void inaWrite(uint8_t reg, uint16_t val) {
  Wire.beginTransmission(INA); Wire.write(reg); Wire.write(val >> 8); Wire.write(val & 0xFF);
  Wire.endTransmission();
}
bool inaRead(uint8_t reg, int16_t &out) {  // false = I2C error: INA226 lost or not answering
  Wire.beginTransmission(INA); Wire.write(reg);
  if (Wire.endTransmission(false) != 0 || Wire.requestFrom(INA, (uint8_t)2) != 2) return false;
  uint8_t hi = Wire.read(), lo = Wire.read();  // MSB first: two separate reads, defined order
  out = (int16_t)((hi << 8) | lo); return true;
}

void IRAM_ATTR tachIsr() { uint32_t now = micros(); tachPeriodUs = now - tachLastUs; tachLastUs = now; }

void escWriteUs(int us) {             // 50 Hz, 16-bit: 1 us = 65536 / 20000 counts
  uint32_t duty = ((uint32_t)us * 65536UL + 10000UL) / 20000UL;
#if ESP_ARDUINO_VERSION_MAJOR >= 3
  ledcWrite(ESC_PIN, duty);
#else
  ledcWrite(0, duty);
#endif
}

void safetyTick(bool inaOk, float amps) {  // called every 100 ms from loop()
  if (millis() - lastCmdMs > CMD_TIMEOUT_MS) { armed = false; thrCmd = 0; }  // PC silent
  if (armed && (!inaOk || fabsf(amps) > I_LIMIT)) {  // fabsf: a reversed shunt reads < 0
    armed = false; thrCmd = 0;        // restart only after a new "arm" and a new "tNN"
    Serial.println(inaOk ? "#TRIP overcurrent" : "#TRIP INA226 lost");
  }
  if (!armed) thrOut = 0;             // disarm cuts immediately, ramp only upwards
  else thrOut += constrain(thrCmd - thrOut, -100, RAMP_PER_TICK);
  escWriteUs(1000 + thrOut * 10);
}

void handleSerial() {                 // "arm", "disarm", "t55" (throttle %), sent >= 5 Hz by the PC
  if (!Serial.available()) return;
  String s = Serial.readStringUntil('\n'); s.trim();  // waits <= 10 ms (setTimeout in setup)
  if (s == "arm") { if (thrOut == 0 && thrCmd == 0) armed = true; }  // arm only at throttle 0
  else if (s == "disarm") { armed = false; thrCmd = 0; }
  else if (s.startsWith("t")) thrCmd = constrain(s.substring(1).toInt(), 0, 100);
  else return;                        // unknown line or noise: does not refresh the timeout
  lastCmdMs = millis();
}

void setup() {
  Serial.begin(115200);
  Serial.setTimeout(10);              // never block the safety loop on a partial line (default 1000 ms)
  pinMode(HX_SCK, OUTPUT); digitalWrite(HX_SCK, LOW);
  pinMode(HX_DOUT, INPUT_PULLUP);     // DOUT wire off -> reads HIGH = "not ready", no garbage reads
  pinMode(TACH_PIN, INPUT_PULLUP); attachInterrupt(TACH_PIN, tachIsr, FALLING);
  Wire.begin();
  inaWrite(0x00, 0x4527);             // AVG 16, VBUSCT = VSHCT = 1.1 ms, continuous
  inaWrite(0x05, 2048);               // CAL = 0.00512 / (1.25 mA * 2 mOhm)
#if ESP_ARDUINO_VERSION_MAJOR >= 3
  ledcAttach(ESC_PIN, 50, 16);
#else
  ledcSetup(0, 50, 16); ledcAttachPin(ESC_PIN, 0);
#endif
  escWriteUs(1000);
  Serial.println("ms,thr,raw,volt,amp,rpm");
}

void loop() {
  handleSerial();
  static uint32_t tSafe = 0; static float volt = 0, amp = 0;
  if (millis() - tSafe >= 100) {      // safety every 100 ms, whether or not the HX711 is alive
    tSafe += 100;
    int16_t rv, ra; bool ok = inaRead(0x02, rv) && inaRead(0x04, ra);
    if (ok) { volt = rv * 0.00125f; amp = ra * 0.00125f; }
    safetyTick(ok, amp);              // I2C error = sensor lost = trip
  }
  if (digitalRead(HX_DOUT) == LOW) {  // HX711 RATE=0: a new sample every 100 ms
    int32_t raw = hx711Read();
    uint32_t per = tachPeriodUs;
    float rpm = (per && micros() - tachLastUs < 500000UL) ? 60e6f / (per * TACH_PPR) : 0;
    Serial.printf("%lu,%d,%ld,%.3f,%.3f,%.0f\n", millis(), thrOut, (long)raw, volt, amp, rpm);
  }
}
```

Без плати логіку перевіряють на ПК: той самий `main.cpp` збирається `g++ -std=c++17` з підміною Arduino API (stubs) і симуляторами HX711 та INA226; у тесті безпеки HX711 весь час «не готовий», ПК шле команди з частотою 5 Гц, імітатор Serial поводиться як `Stream` в Arduino (рядок без `\n` блокує `readStringUntil` на весь тайм-аут), а симулятор INA226 уміє показати перевернутий шунт і зникнути з шини I²C. Вивід (однаковий для core 2 і core 3):

**Як читати.** Це вивід того самого тесту на ПК, а не плати. Перша частина перевіряє, що кожне сире значення HX711 декодується назад точно. Друга проходить випадки безпеки, по рядку на випадок: `armed` (1 або 0), `thrOut` — газ, який справді надіслано, і `ESC` — ширина імпульсу в мкс; рядки, що починаються з `serial>`, — те, що надрукувала сама прошивка.

```text
HX711 decode (DOUT pin mode INPUT_PULLUP):
  sent         0 -> read         0
  sent         1 -> read         1
  sent        -1 -> read        -1
  sent   8388607 -> read   8388607
  sent  -8388608 -> read  -8388608
  sent    421646 -> read    421646
Safety (HX711 not ready the whole time, PC commands at 5 Hz):
  t= 500 ms thrOut=10% ESC=1100 us
  t= 900 ms thrOut=18% ESC=1180 us
  t=1300 ms thrOut=26% ESC=1260 us
  t=1700 ms thrOut=34% ESC=1340 us
  700 ms without commands: armed=0 thrOut=0% ESC=1000 us
  t100 for 1 s without a new arm: armed=0 thrOut=0%
  arm while t100 is pending: armed=0 (refused)
  t0, arm, t100 for 1 s: armed=1 thrOut=20%
  partial line "dis" (no newline), then silence: longest loop() 10 ms, disarmed 589 ms after the last valid command
  re-armed, t100 for 1 s: thrOut=20%
  serial> #TRIP overcurrent
  17 A: armed=0 thrOut=0% ESC=1000 us
  arm after the trip, no new tNN: armed=1 thrOut=0%
  t100 for 1 s: thrOut=20%
  serial> #TRIP overcurrent
  reversed shunt, -17 A: armed=0 thrOut=0% ESC=1000 us
  re-armed, t100 for 1 s: thrOut=20%
  serial> #TRIP INA226 lost
  INA226 off the bus: armed=0 thrOut=0% ESC=1000 us
  serial> #TRIP INA226 lost
  arm + t100 with the INA226 still off: armed=0 thrOut=0%
```

Знак розширюється правильно на межах шкали, рампа тримає 20 %/с, і все це при мертвому HX711: тиша 500 мс скидає газ і дизармить стенд, а знову він запускається лише після `t0`, `arm` і свіжої `tNN`; рядок, обірваний без `\n`, тримає `loop()` не довше 10 мс і не продовжує тайм-аут (із типовим тайм-аутом `Stream` 1000 мс і тайм-аутом, який оновлював будь-який рядок, той самий тест давав блокування циклу на 1000 мс, стенд залишався армленим, а газ ішов у 0 лише через 1.8 с після останньої правильної команди); 17 А, −17 А (перевернутий шунт) і зниклий INA226 — усе це спрацювання захисту.

### Перехід на реальне залізо
Залізо: ESP32 DevKit, балка 5 кг (запас 2.2× до 2228 г; правило (орієнтир курсу): найменша стандартна ємність балки ≥ 2 × максимальної тяги — запас на ривок газу й вібрацію, допустиме перевантаження перевірити за паспортом балки; ємніша балка дає менше відліків на грам — 10 кг замість 5 удвічі менше, близько 215 відліків/г, — тому брати із запасом понад 2× немає сенсу), HX711 з RATE = 0, INA226 із шунтом 2 мОм у мінусі, оптодатчик, ESC із PWM-входом на 6S і не менше 30 А тривалого струму (1.5 × запобіжника 20 А), запобіжник 20 А, аварійний вимикач у колі живлення ESC, розрахований щонайменше на струм запобіжника за напруги живлення, БЖ 24 В з лімітом струму або АКБ 6S у вогнетривкому пакеті на підлозі, поза площиною обертання й поза повітряним потоком. Кінець лопаті 15" на 6177 об/хв рухається зі швидкістю π·0.381·103 ≈ 123 м/с: уламок пропа — це куля.

1. **Механіка, пропа немає.** Стенд на двох струбцинах, потік спрямований від балки й від людей, до стін, підлоги й стелі ≥ 1–2 діаметри пропа (ближче рециркуляція змінює тягу). Навколо диска — кільце або сітка. Площина обертання — заборонена зона, працюєш в окулярах.
2. **Електрика, пропа немає.** Перше ввімкнення через smoke stopper або БЖ з лімітом 2 А. Перевір, що INA226 показує напругу БЖ ±0.05 В за мультиметром, а струм зростає з газом, а не падає (полярність шунта). Перевір напрямок обертання й оберти на 20 % газу за оптодатчиком і за тахометром.
3. **Калібрування, пропа немає.** Прогрій 15 хв. Навантажуй гирями 0–100–200–500–1000–2000 г уздовж осі пропа (блок на підшипнику), потім розвантажуй. По 20 відліків на точку. Порахуй k, залишки й гістерезис скриптом кроку 2. Залиш 1000 г на 10 хв — це повзучість.
4. **Аварійні шляхи, пропа немає.** Живи ESP32 від окремих 5 В (не лише від USB) і зупини скрипт на ПК / висмикни USB: газ має піти в 0 за 0.6 с, стенд — дизармитися. Тимчасово постав `I_LIMIT` = 1 А — має бути `#TRIP`. Від'єднай провід SDA INA226 при армленому стенді — має бути `#TRIP INA226 lost`. Вийми провід DOUT HX711 — безпека має працювати далі. Перевір і аварійний вимикач: на 20 % газу він має зупинити мотор.
5. **Прогін, проп установлено (лише тут).** Став проп лише за вимкненого живлення ESC. Затягни гайку, переконайся в напрямку обертання. Скрипт на ПК шле команду не рідше 5 Гц (прошивка скидає газ через 0.5–0.6 с після останньої команди). Нуль 20 с, потім 7 сходинок по 10 с (50…100 %), знову нуль 20 с. Аварійний вимикач живлення ESC тримаєш у руці. На 100 % екземпляр із прикладу бере 15.75 А — майже ліміт 16 А (паспортний пік — 16 А на 180 с), тому верхню сходинку тримай не довше 10 с. Переривай прогін аварійним вимикачем за будь-якої нової вібрації, звуку чи запаху, якщо ослабла деталь і якщо хтось рушив до площини обертання; сторонні стоять за спиною оператора. Після останньої сходинки вимкни живлення ESC і підходь до пропа, лише коли він зупинився. Запиши температуру й тиск і порахуй ρ (воно йде в `RHO` на початку `process_stand.py`).
6. **Обробка** — тим самим скриптом. Порівняння з таблицею — за рівної тяги.

Критерії для заліза: залишок калібрування ≤ 3 г, дрейф нуля ≤ 5 г і врахований, ≥ 5 точок газу, C_T сталий у межах ±5 %, розбіжність г/Вт із паспортом за рівної тяги пояснено з U (k = 2).

Самоперевірка: лабораторну виконано, коли: (основний шлях) генератор і обробку запущено, і k, дрейф і таблиця точок збігаються з наведеними; бюджет невизначеності пораховано для однієї точки; за C_T і г/Вт зроблено висновок, де втрати — у пропі чи в приводі; FM пораховано з паспортного моменту правильною формулою; (залізо) виконано пункти 1–6, аварійні шляхи перевірено без пропа, критерії для заліза виконано.

## diagnostics
- **Симптом:** рідкісні величезні стрибки тяги (тисячі грамів) або значення близько ±8388608
  - Можлива причина: переривання (Wi-Fi, інший ISR) розтягнуло імпульс PD_SCK довше 60 мкс — HX711 перейшов у power-down або зсунув біти.
  - Що зробити: читання в `portENTER_CRITICAL`, Wi-Fi вимкнути на час прогону, відкидати відліки на межах шкали.
  - Що видно в логу: поодинокі викиди на рівному сигналі.
- **Симптом:** під сталим навантаженням покази повільно зростають, нуль після прогону не збігається з нулем до
  - Можлива причина: повзучість балки й температурний зсув нуля (±0.2 % FS на 10 °C — до ±10 г у балки 5 кг).
  - Що зробити: прогрів 15 хв, нуль до і після, лінійна поправка за часом, короткі сходинки.
- **Симптом:** тяга зі знаком мінус або зростає, коли знімаєш гирю
  - Можлива причина: переплутано A+ і A− або балка стоїть догори ногами; під мотором — перевернутий проп або неправильне обертання.
  - Що зробити: поміняти дроти сигналу або знак k, перевірити проп і напрямок.
- **Симптом:** тяга на 10–20 % вища за паспорт при нормальному струмі
  - Можлива причина: калібрували в іншій точці прикладання сили (похибка плеча), або блок із тертям з'їв частину ваги гир; проп близько до підлоги чи стіни.
  - Що зробити: калібрувати вздовж осі пропа, перевірити гістерезис, відсунути стенд на 1–2 D.
- **Симптом:** C_T збігається з паспортом, а г/Вт нижчі на 5–15 %
  - Можлива причина: втрати в приводі — інший ESC і таймінг, тонкі або довгі дроти, напругу вимірюють на БЖ, а не на ESC.
  - Що зробити: вимірювати U на вході ESC, порівняти з ESC з таблиці, перевірити перерізи.
  - Наслідки: час зависання буде меншим за паспортний розрахунок у тій самій пропорції.
- **Симптом:** оберти вдвічі вищі за очікувані або C_T скаче від точки до точки
  - Можлива причина: оптодатчик ловить дві мітки або відблиски від лопатей, неправильний `TACH_PPR` чи дільник полюсів для eRPM.
  - Що зробити: одна матова мітка, екран від світла, звірка із зовнішнім тахометром.
- **Симптом:** мотор і далі крутиться, коли завис ПК або відвалився датчик
  - Можлива причина: безпеку прив'язано до циклу читання датчика, блокувальне читання (`readStringUntil` з типовим тайм-аутом 1 с) зупиняє цикл, або немає тайм-ауту команди.
  - Що зробити: перевірка безпеки кожні 100 мс незалежно від датчиків, нічого блокувального в циклі (`Serial.setTimeout(10)`), тайм-аут 0.5 с із дизармом, апаратний вимикач живлення ESC.
  - Наслідки: некерований проп 15" — травма.

## checklist
- Стенд на струбцинах, проп за кільцем, до стін ≥ 1–2 D
- Ліміт струму й тайм-аут перевірено без пропа
- Калібрування вздовж осі пропа, k і залишки записано
- Нуль до і після прогону, дрейф ураховано
- г/Вт порівняно з паспортом за рівної тяги, U (k = 2) зазначено

## references
- T-Motor — MN4006 KV380 Antigravity: specifications and test data | https://store.tmotor.com/product/mn4006-kv380-motor-antigravity-type.html | primary | A
- Avia Semiconductor — HX711 24-bit ADC for weigh scales, datasheet | https://cdn.sparkfun.com/datasheets/Sensors/ForceFlex/hx711_english.pdf | primary | A
- Texas Instruments — INA226 current/power monitor, datasheet | https://www.ti.com/lit/ds/symlink/ina226.pdf | primary | A
- HTC Sensor — TAL220F miniature load cell, datasheet | https://cdn.shopify.com/s/files/1/0761/6561/1847/files/TAL220F.pdf | primary | A
- Brandt, Selig — Propeller Performance Data at Low Reynolds Numbers (AIAA 2011-1255) | https://m-selig.ae.illinois.edu/pubs/BrandtSelig-2011-AIAA-2011-1255-LRN-Propellers.pdf | primary | A
- Espressif — Arduino-ESP32 LEDC API | https://docs.espressif.com/projects/arduino-esp32/en/latest/api/ledc.html | primary | A
- bogde/HX711 — Arduino library for HX711 (alternative to manual reading) | https://github.com/bogde/HX711 | primary | B

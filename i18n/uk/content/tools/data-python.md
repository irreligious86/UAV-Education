---
id: data-python
title: "Python для аналізу польотних даних"
level: L2
readingTime: 55 хв
firmware: "Betaflight 4.5.3 / 2025.12.5 · ArduPilot 4.7 (звірено з 4.7.3; лабораторну знято на SITL 4.7.2) · Python 3.13: pandas 3.1.1, numpy 2.5.5, scipy 1.18.1, pymavlink 2.4.50"
status: published
added: 2026-11-08
tags:
  - Python
  - pandas
  - логи
  - спектр
related:
  - tools-overview
  - bf-blackbox
  - ap-logs
next:
  - ctl-signals
source: i18n/en/content/tools/data-python.md
source_hash: f93a7efdc963
---

## summary
Blackbox Explorer і MAVExplorer показують графіки; інженерові потрібні числа, які можна порівняти до/після й записати в журнал налаштування. Після цього уроку ти зможеш прочитати лог Betaflight або ArduPilot у таблицю на Python, знайти частоту, на якій апарат трясе найсильніше, і виміряти, як швидко й точно він іде за стіком: перерегулювання (overshoot), час наростання, затримку. Дрон для лабораторної не потрібен: спершу синтетичний сигнал, потім лог із симулятора, і в обох правильні відповіді відомі заздалегідь, тож кожне своє число ти звіриш з еталоном.

## theory
### Лог як таблиця: що чим читати
Переглядач логів показує, який вигляд мав політ. Щоб сказати, наскільки один політ відрізняється від іншого, лог потрібен у вигляді чисел, з якими можна рахувати. По суті польотний лог — це таблиця: рядок на кожен момент часу, колонка на кожен сигнал (час, гіроскоп, команда стіка, мотори). Betaflight і ArduPilot зберігають її по-різному:

- **Betaflight** пише файл `.BFL`. Окрема програма `blackbox_decode` перетворює його на CSV: таблицю, яку вміє читати Python.
- **ArduPilot** пише файл DataFlash `.bin`. У ньому одразу багато таблиць: кожен тип повідомлення (`ATT`, `RATE`, `IMU`) — своя таблиця зі своєю частотою. Його читає бібліотека pymavlink.

Решту роботи в Python ділять чотири бібліотеки:

- **pandas** тримає таблицю: читає CSV, вибирає рядки й колонки, склеює дві таблиці за часом.
- **numpy** рахує одразу по цілій колонці: різниці між мітками часу, медіану, перцентилі.
- **scipy** рахує спектри: з яких частот складається сигнал гіроскопа.
- **matplotlib** малює графіки.

{{lesson:tools-overview|Термінал, Python і віртуальне оточення на проєкт: навіщо вони потрібні й у якому порядку все ставити.}}

### Стек і встановлення
Набери ці два рядки в терміналі. Перший створює окреме віртуальне оточення й вмикає його, другий ставить у нього чотири бібліотеки та pymavlink.
```bash
python3 -m venv ~/uav-venv && source ~/uav-venv/bin/activate
pip install pandas numpy scipy matplotlib pymavlink
```
`blackbox_decode` — не бібліотека Python, а окрема програма з репозиторію betaflight/blackbox-tools (збирається `make`); вона перетворює `.BFL` на CSV з одним рядком на записаний кадр.

Версії на листопад 2026 (перевірено `pip index versions`; pandas, numpy, scipy і pymavlink ще й встановленням у чистий venv під Python 3.13, matplotlib — лише за індексом):
- pandas 3.1.1
- numpy 2.5.5
- scipy 1.18.1
- matplotlib 3.11.2
- pymavlink 2.4.50
Став усе в окреме віртуальне оточення (virtual environment, venv) і записуй версії в `requirements.txt` (`pip freeze > requirements.txt`): скрипт аналізу — такий самий вимірювальний інструмент, як стенд, і за пів року він має давати ті самі числа на тому самому лозі.

### Читання логів
**Betaflight CSV**: що лежить у колонках.

- `time (us)`: час у мікросекундах.
- `gyroADC[0..2]`: гіроскоп після фільтрів, град/с, три осі; крен — це `gyroADC[0]`.
- `gyroUnfilt`: той самий гіроскоп до фільтрів (`gyroADC` — після).
- `setpoint[0..3]`: ціль за кожною віссю, за якою має йти гіроскоп, і газ у `setpoint[3]`.
- `rcCommand[0..3]`: команди стіків.
- `axisP/I/D/F[...]`: складові P, I, D і F ПІД-регулятора.
- `motor[0..3]`: команди моторам.
- `eRPM[...]`: електричні оберти моторів; колонка є лише за ESC-телеметрії.

`gyroUnfilt` — окреме поле blackbox, воно вмикається вибором полів. У 4.5 нефільтрований гіроскоп можна було писати і в `debug[]` через `debug_mode = GYRO_SCALED`, у 2025.12 цього режиму немає.

Ось як прочитати такий CSV і дістати з нього час, частоту запису й гіроскоп за креном:
```python
import pandas as pd, numpy as np
df = pd.read_csv("log.01.csv", skipinitialspace=True)
df.columns = [c.strip() for c in df.columns]
t = df["time (us)"].to_numpy() / 1e6
fs = 1 / np.median(np.diff(t))          # частота логування, Гц (8000/4000/2000)
gyro_roll = df["gyroADC[0]"].to_numpy()
```
Перевір себе: надрукуй `fs` і `df.columns`. Для циклу 8 кГц із записом 1/4 `fs` вийде близько 2000, і жодне ім'я колонки не почнеться з пробілу.

Коротко про одиниці: час іде в мікросекундах, гіроскоп — у градусах на секунду, поки в прошивці вимкнено `blackbox_high_resolution`; якщо його ввімкнено, гіроскоп і ще кілька колонок (список нижче) у 10 разів більші. За цим правилом стоять дві пастки.

Перша пастка — ім'я колонки. Не передавай `blackbox_decode` ключ `--unit-rotation deg/s`: значення залишаться тими самими (друкуються з двома знаками після крапки), а ім'я колонки стане `gyroADC[0] (deg/s)` — і код з `df["gyroADC[0]"]` впаде з `KeyError`.

Друга пастка — `blackbox_high_resolution = ON` (типово OFF у 4.5.3 і 2025.12.5): прошивка множить на 10 `gyroADC`, `gyroUnfilt`, `rcCommand[0–3]` і `setpoint[0–2]` (`setpoint[3]` — газ ×1000, він не масштабується; `blackbox.c` 4.5.3, рядки 1138–1157), а у вихідному коді `blackbox_decode` це налаштування не враховано. Перевірка — рядок заголовка `H blackbox_high_resolution:1` у самому `.BFL` (це текст, його видно через `grep`); якщо він є, діли ці колонки (крім `setpoint[3]`) на 10 сам.

**Звідки це відомо.** Як `blackbox_decode` називає колонки і в яких вони одиницях — висновок з його вихідного коду (`src/blackbox_decode.c`, коміт 49e18ca). Час типово в мікросекундах, тому колонка називається `time (us)`. Гіроскоп типово виводиться «як записано» (`--unit-rotation raw`), і тоді ім'я колонки — просто `gyroADC[0]`. Betaflight пише в заголовок логу `gyro_scale = 1.0` і кладе в поле `gyroADC` округлені градуси на секунду (`blackbox.c`, рядок `lrintf(gyro.gyroADCf[i] * blackboxHighResolutionScale)`), тож «raw» тут уже і є °/с.

Частота рядків у CSV дорівнює частоті циклу PID, поділеній на `blackbox_sample_rate` (1/1, 1/2, 1/4, 1/8, 1/16; типово 1/4 — `blackbox.c`, `.sample_rate = BLACKBOX_RATE_QUARTER`): за 8 кГц циклу це 2 кГц. Але в аналізі бери `fs` з часових міток, а не з налаштувань. Помилка у `fs` зсуває всі частоти спектра в те саме число разів: на синтетиці в кроці 1 синус 210 Гц за `fs`, заниженої вдвічі, «переїжджає» на 105 Гц.

**ArduPilot .bin**:
```python
from pymavlink import mavutil
m = mavutil.mavlink_connection("flight.bin")
rows = {"ATT": [], "RATE": []}
while (msg := m.recv_match(type=list(rows))) is not None:   # one pass for all types
    rows[msg.get_type()].append(msg.to_dict())
att = pd.DataFrame(rows["ATT"]); att["t"] = att["TimeUS"] / 1e6
```
Що має вийти: таблиця, по рядку на кожне повідомлення `ATT`, із часом у секундах у колонці `t`. У лабораторному лозі в ній 674 рядки.

Кожен тип повідомлення — своя таблиця зі своєю частотою, і частоту задає `LOG_BITMASK`, а не автопілот «загалом». В ArduCopter 4.7.2 (`Copter.cpp`, `loop_rate_logging` і `twentyfive_hz_logging`) `RATE` і `ANG` пишуться з частотою циклу лише за біта 0 (ATTITUDE_FAST); без нього — 10 Гц, якщо ввімкнено біт 1 (ATTITUDE_MED, він є в типовій масці), а без бітів 0 і 1 не пишуться взагалі; `PIDx` додатково потребують біта 12 (PID). `IMU` пишеться на частоті циклу лише за біта 18 (IMU_FAST), а з одним бітом 7 (IMU, теж у типовій масці) — 25 Гц. У лабораторному лозі (`SCHED_LOOP_RATE = 400`, біти 0 і 18 увімкнено) за мітками часу вийшло: `IMU` і `RATE` — 400.2 Гц, `ATT` — 10.0 Гц. Отже, `ATT` не годиться ні для спектра, ні для часу наростання: за 100 мс між його рядками сходинка встигає закінчитися.

Одиниці — з опису формату в самому лозі (`FMTU`) і з вихідного коду: `RATE.RDes/R` — °/с, `IMU.GyrX` — рад/с, `ATT.Roll` — градуси. Якщо IMU кілька, `IMU` іде однією таблицею з колонкою `I` (номер датчика), і її треба відфільтрувати: у двох датчиків однакові мітки часу, половина інтервалів dt дорівнює нулю, і `rate_stats` за медіаною видасть `inf` (за середнім — удвічі більше, 800 Гц). Для спектрів вище половини частоти циклу є пакетний семплер: `INS_LOG_BAT_MASK = 1` (перший IMU) пише пачки по `INS_LOG_BAT_CNT` = 1024 відліки з тією частотою, на якій драйвер віддає відліки (у лабораторній 1000 Гц; повну частоту датчика дає біт 0 `INS_LOG_BAT_OPT`, типово `INS_LOG_BAT_OPT = 0`) — заголовок `ISBH` (номер пачки `N`, `type` 0 — акселерометр, 1 — гіроскоп, множник `mul`, частота `smp_rate`) і 32 повідомлення `ISBD` по 32 відліки на вісь. Значення в рад/с = `ISBD.x / ISBH.mul`; пачки акселерометра й гіроскопа чергуються, а між пачками — розрив, тому Велча рахують за кожною пачкою окремо й усереднюють, або за склеєними пачками з вікном, що дорівнює довжині пачки (або її дільнику), без перекриття — інакше частина вікон лягає на шов. Функція `spectrum` у лабораторній для простоти бере перекриття 50 % по склейці; піки від цього зсунулися не більше ніж на бін (один крок спектра за частотою, про нього в наступному розділі), але для точних вимірювань використовуй схему без перекриття.

Склеїти таблиці різної частоти допомагає `pd.merge_asof`: до кожного рядка `ATT` (10 Гц) добирається найближчий рядок `RATE` (400 Гц) не далі за `tolerance`. На лабораторному лозі всі 674 рядки `ATT` знайшли пару в межах 5 мс; якби `RATE` відфільтрували за режимом, а `ATT` ні, порожніх рядків були б сотні — і це видно одразу, якщо друкувати кількість `NaN` після склеювання. Швидкість читання: лог 16.9 МБ з лабораторної (шість типів повідомлень, один прохід) читається за 1.2 с. Для логів у сотні МБ звужуй `type=[...]` до потрібних повідомлень або один раз вивантажуй CSV через `mavlogdump.py --types RATE --format csv`.

{{lesson:ap-logs|Що вмикає кожен біт LOG_BITMASK і скільки це коштує за обсягом SD — розібрано там.}}

### Спектр: чому Велч, а не одне FFT
Спектр розкладає тремтіння гіроскопа за частотами й показує, на якій частоті трясе найсильніше. Рахує його FFT: розрахунок, який перетворює відрізок запису на набір частот.

{{lesson:ctl-signals|Наступний урок розбирає спектр докладно: що відкладено по осях і як відрізнити пік мотора від резонансу рами.}}

FFT усього логу — шумне й залежить від довжини. Метод Велча ріже сигнал на вікна, що перекриваються, бере FFT кожного й усереднює: оцінка спектральної густини (скільки потужності припадає на кожну частоту) з контрольованою роздільністю (Δf = fs / nperseg).

```python
from scipy.signal import welch
f, pxx = welch(gyro_roll, fs=fs, nperseg=1024, noverlap=512, window="hann")
pxx_db = 10 * np.log10(pxx + 1e-12)
```
За fs = 8000 і nperseg = 1024 роздільність 7.8 Гц; пік мотора на 250 Гц видно як горб завширшки 2–3 біни (**бін** — одна комірка спектра по осі частот, завширшки Δf). Порівнюй логи лише за однакових fs і nperseg. Сегмент для спектра — зависання або рівний політ 10–20 с, без газу до упору (інакше піки розмазуються за частотами).

Вибір `nperseg` — обмін роздільності на шум оцінки. Довге вікно дає вузькі біни, але вікон у записі менше й усереднювати нічого; коротке — гладка крива, але два близькі піки зливаються. На пакетному лозі лабораторної (1000 Гц, 33 пачки гіроскопа) `nperseg = 256` дав Δf = 3.91 Гц і пік 164.1 Гц, `nperseg = 1024` — Δf = 0.98 Гц і пік 166.0 Гц; введена частота 165 Гц, обидві відповіді правильні в межах одного-двох бінів. Орієнтир курсу: Δf не грубіше за 5 Гц для пошуку піків моторів і не менше 8–10 вікон на оцінку.

Друга межа — частота Найквіста fs/2: усе, що вище, не зникає, а відбивається. Складова f за дискретизації fs видна на частоті |f − k·fs| для найближчого цілого k. Лог `IMU` на 400 Гц чесно показав 166.1 Гц, бо 165 < 200. Пік мотора 250 Гц у такому лозі з'явився б на |250 − 400| = 150 Гц — фантом, за яким notch ставлять повз. Тому шум моторів шукають у пакетному семплері на частоті датчика або в `gyroUnfilt` Betaflight на 2 кГц, а не в 400-герцовому `IMU` і тим паче не в 10-герцовому `ATT`.

### Спектрограма
```python
from scipy.signal import spectrogram
f, tt, S = spectrogram(gyro_roll, fs=fs, nperseg=512, noverlap=256)
# imshow(10*log10(S), aspect="auto", origin="lower", extent=[tt[0], tt[-1], f[0], f[-1]])
```
Показує, як піки їдуть з обертами (мотори) або стоять (резонанс) — модуль «Сигнали й спектри».

### Метрики перехідного процесу
За парою setpoint → gyro на одній осі:

- **Похибка** e(t) = setpoint − gyro.
- **Overshoot** — наскільки gyro перескакує setpoint після сходинки, у % від величини сходинки.
- **Час наростання** — від 10 % до 90 % сходинки; характеризує швидкість, не плутай із затримкою.
- **Час встановлення** — через скільки мс gyro залишається в ±5% (або ±2%) від setpoint.
- **Bounce-back** — після різкої зупинки стіка (setpoint → 0) gyro йде в протилежний бік: амплітуда відскоку в % від пікового значення перед зупинкою.
- **Затримка** — лаг між setpoint і gyro за максимумом взаємної кореляції або, простіше, за моментом, коли обидва проходять 50 % сходинки.

{{diagram:step-metrics-anatomy|Що рахують функції: overshoot — перерегулювання над нормованою сходинкою, час встановлення — вхід у ±5 % назавжди, bounce-back — відскок після відпущеного стіка у відсотках від піка (форма відгуку умовна).}}

У цьому уроці йдемо простим шляхом: відбираємо ділянки, де setpoint швидко змінює рівень, і вимірюємо на них. Для довідки: інструменти на кшталт PID Toolbox сходинки вручну не шукають, а будують **step response** деконволюцією, тобто рахують імпульсну характеристику системи setpoint→gyro за вікнами й інтегрують її.

Як знаходити сходинки — за рівнем, а не за похідною. У Betaflight setpoint іде за стіком майже миттєво, і поріг за |d setpoint/dt| працює. В ArduPilot ціль за швидкістю обмежена прискоренням `ATC_ACC_R_MAX` (у 4.7 — °/с², 1100 у лабораторній; до 4.7 — `ATC_ACCEL_R_MAX` у сантиградусах/с²): за номінальний відлік 2.5 мс вона зростає не більше ніж на 1100 × 0.0025 ≈ 2.75 °/с (у лозі максимум близько 4 °/с: інтервал між відліками сягає 3.3 мс), а до 112 °/с — приблизно за 0.1 с. Поріг за похідною на такому лозі не знаходить жодної сходинки — це й сталося з першою версією функції. Надійніше: подія — момент, коли |setpoint| перетнув поріг (60 °/с), початок вікна — остання точка перед ним, де |setpoint| був меншим за 2 % порогу, ціль — медіана setpoint на плато.

```python
def step_metrics(t, sp, gy, thr_dps=60.0, win_s=0.45):
    """Steps of the rate setpoint (|sp| rises from <2 % to >thr): overshoot %, rise 10-90 %,
    settle into +-5 % (ms), lag at 50 %. Detects by level, not by d(sp)/dt."""
    res, hi = [], np.abs(sp) > thr_dps
    for k in np.where(hi[1:] & ~hi[:-1])[0] + 1:
        i = k - np.argmax(np.abs(sp[k::-1]) < 0.02 * thr_dps)      # back to the quiet start
        j = np.searchsorted(t, t[i] + win_s)
        base, target = sp[i], np.median(sp[k:j])
        step = target - base
        r, q = (gy[i:j] - base) / step, (sp[i:j] - base) / step
        tt = (t[i:j] - t[i]) * 1000
        out = np.abs(r - 1) > 0.05
        last_out = np.where(out)[0][-1] if out.any() else -1
        res.append({"t_s": round(t[i], 2), "step_dps": round(step),
                    "overshoot_pct": max(0.0, r.max() - 1) * 100,
                    "rise_ms": tt[np.argmax(r >= 0.9)] - tt[np.argmax(r >= 0.1)],
                    "settle_ms": tt[last_out + 1] if last_out + 1 < len(tt) else np.nan,
                    "lag_ms": tt[np.argmax(r >= 0.5)] - tt[np.argmax(q >= 0.5)]})
    return pd.DataFrame(res)
```

**Bounce-back**:
```python
def bounce_back(t, sp, gy, thr_dps=60.0, win_s=0.3):
    """After |sp| drops from >thr to ~0: reversal of gyro against the old direction, % of peak.
    The window ends where the next manoeuvre starts, or the next stick input counts as bounce."""
    out, hi, quiet = [], np.abs(sp) > thr_dps, np.abs(sp) < 0.1 * thr_dps
    for k in np.where(~hi[1:] & hi[:-1])[0] + 1:
        peak = np.median(sp[max(0, k - 40):k])
        q0 = k + np.argmax(quiet[k:])                       # setpoint back near zero
        nxt = q0 + np.argmax(~quiet[q0:]) if (~quiet[q0:]).any() else len(sp)
        j = min(np.searchsorted(t, t[k] + win_s), nxt)
        out.append(100 * max(0.0, (-np.sign(peak) * gy[k:j]).max()) / abs(peak))
    return np.array(out)
```
Орієнтири курсу для 5" (Betaflight): overshoot 3–10% — добре; bounce-back < 8% — добре, > 15% — проблема: мало D, затримка фільтрів або погана механіка (повна таблиця — у `bf-pid`).

Вікно bounce-back мусить закінчуватися там, де починається наступний маневр. У лабораторній після правої сходинки стік стоїть у центрі 0.3 с, потім іде ліва. З фіксованим вікном 0.3 с перша версія функції нарахувала відскок 15–20 % після кожної правої сходинки й 2 % після лівої — це був не відскок, а початок наступної команди. З обрізанням вікна за наступним відходом setpoint від нуля всі 12 значень лягли в 1.8–2.2 %. Правило одне для всіх метрик: дивися, що потрапило у вікно, перш ніж вірити числу, і записуй медіану за 10–20 подіями, а не найкраще.

Як читати результат на реальному лозі. Сходинка крену ArduCopter у SITL (перша із шести правих у лабораторній): ціль зростає до 112 °/с приблизно за 100 мс, `R` проходить 50 % на 30 мс пізніше за ціль, від 10 до 90 % — за 120 мс, у коридор ±5 % входить на 202 мс і залишається в ньому; перерегулювання немає. У лівих сходинок час встановлення — `NaN`: усталена похибка близько 5 % лежить на самій межі коридору. Це не збій функції, а сигнал обрати коридор свідомо й записати його поруч із числом.

{{diagram:chart-dpy-sitl-roll-step|Реальна сходинка крену з лабораторного логу ArduCopter 4.7.2 SITL: ціль (RDes) обмежена за прискоренням і зростає близько 100 мс, відгук (R) відстає на 30 мс на рівні 50 % і входить у коридор ±5 % через 202 мс без перерегулювання.}}

### Джитер циклу
```python
dt = np.diff(t) * 1e6   # мкс
print(dt.mean(), dt.std(), np.percentile(dt, 99.9))
```
Для 8 кГц середнє 125 мкс, std одиниці мкс; std > 10 — перевантажений процесор, пропуски — обрив запису (орієнтир курсу для Betaflight на F7/H7). Лабораторний лог ArduCopter SITL за 400 Гц: середнє 2500.0 мкс, std 28.7 мкс, 99.9-й перцентиль 3332 мкс, розривів, довших за два періоди, немає. Розрив (`dt` більше за два медіанні періоди) ріже спектр: Велч по шматку з діркою дає хибну енергію на низьких частотах, тому сегменти для спектра обирають між розривами.

{{diagram:log-analysis-pipeline|Конвеєр аналізу логу на Python: CSV → DataFrame → спільна вісь часу → спектри й метрики → звіт.}}

### Якщо в тебе старі скрипти: що змінилося в pandas 3
Головне, що змінилося для старих скриптів, — pandas 3.0. Перше: Copy-on-Write увімкнено завжди. Ланцюжок `df["gyroADC[0]"][маска] = 99` більше нічого не змінює у вихідній таблиці (pandas видає `ChainedAssignmentError` як попередження), правильно — одним кроком через `df.loc[маска, "gyroADC[0]"] = 99`.

Друге: текстові колонки типово отримують тип `str` (StringDtype), а не `object`. Для числових полів логу це непомітно, але код, що перевіряв `dtype == object`, щоб знайти текст, ламається. Обидва ефекти показано в кроці 4 практики на реальному виводі pandas 3.1.1.

### Довідник: функції та пастки
| Що | Де / як | Версія, перевірено | Пастка |
|---|---|---|---|
| `pd.read_csv(path, skipinitialspace=True)` | CSV з `blackbox_decode` | pandas 3.1.1 | роздільник `", "`: без `skipinitialspace` імена колонок починаються з пробілу |
| `df.loc[mask, col] = v` | будь-яке редагування таблиці | pandas ≥ 3.0 | ланцюжок `df[col][mask] = v` не працює (Copy-on-Write) |
| `pd.merge_asof(a, b, on="t", direction="nearest", tolerance=…)` | склеювання повідомлень з різною частотою | pandas 3.1.1 | обидві таблиці відсортовано за `t`; без `tolerance` склеїть і через діру в лозі |
| `mavutil.mavlink_connection("x.bin")` + `recv_match(type=[...])` | читання DataFlash | pymavlink 2.4.50 | читати всі потрібні типи за один прохід, а не по проходу на тип |
| `msg.to_dict()` | повідомлення → рядок таблиці | pymavlink 2.4.50 | поля-масиви `ISBD.x/y/z` приходять як `array('h')` |
| `scipy.signal.welch(x, fs=fs, window="hann", nperseg=…, noverlap=…)` | спектральна густина | scipy 1.18.1 | Δf = fs / nperseg; для двох логів — однакові fs і nperseg |
| `scipy.signal.spectrogram` | спектр у часі | scipy 1.18.1 | вікно коротше — час точніший, частота грубіша |
| `blackbox_decode --unit-rotation deg/s` | одиниці гіроскопа | blackbox-tools, коміт 49e18ca (23.11.2026) | змінює ім'я колонки на `gyroADC[0] (deg/s)` |
| `blackbox_high_resolution` | Betaflight 4.5.3, 2025.12.5 | типово OFF | за ON `gyroADC`, `gyroUnfilt`, `rcCommand[0–3]`, `setpoint[0–2]` ×10 (не `setpoint[3]` — газ ×1000) |
| `LOG_BITMASK` біти 0, 1, 7, 12, 18 | ArduCopter 4.7.2 | `ArduCopter/defines.h`, `Copter.cpp` | без біта 0 `RATE` — 10 Гц за біта 1, без бітів 0 і 1 не пишеться; без біта 18 `IMU` — 25 Гц за біта 7; `PIDx` — лише з бітом 12 |
| `INS_LOG_BAT_MASK`, `INS_LOG_BAT_CNT` | пакетний семплер `ISBH/ISBD` | ArduPilot 4.7.2, типово 0 і 1024 | `ISBD.x / ISBH.mul` = рад/с; акселерометри й гіроскоп чергуються (`ISBH.type` 0/1) |

### Місце в системі

- **Отримує:** логи: CSV з `blackbox_decode` (`bf-blackbox`), DataFlash `.bin` (`ap-logs`), ULog через `pyulog` (`px4-intro`); склад і частоту запису (`blackbox_sample_rate`, `LOG_BITMASK`, `INS_LOG_BAT_MASK`); зміст спектра й спектрограми (`ctl-signals`).
- **Віддає:** числа «до/після» — overshoot, час наростання й встановлення, затримку, bounce-back, спектри — налаштуванню (`bf-pid`, `ap-tuning`); оцінки за спектрами — ідентифікації (`ctl-sysid`); функції, які CI проганяє на логах контрольних польотів (`eng-ci-configs`).
- **Якщо помилитися тут:** порівняв спектри з різними fs і `nperseg` → «покращення» виявилося артефактом → фільтри змінюють даремно (`bf-filters`). Шукав шум моторів у 400-герцовому `IMU` → пік 250 Гц відбився на 150 Гц → notch ставлять повз (`ctl-signals`, `ap-tuning`). Не помітив `blackbox_high_resolution` → усі швидкості в 10 разів більші → «перерегулювання» й рейти у звіті неправильні (`bf-blackbox`).

## practice
> **Паспорт лабораторної**
> - **Мета:** зібрати на Python і pandas 3 інструмент розбору логів — частоти повідомлень, сходинки, bounce-back, спектр — і перевірити його на синтетиці й лозі SITL із заздалегідь відомими відповідями
> - **Обладнання та ПЗ:** Python 3.13 з pandas, numpy, scipy, pymavlink (`make_log.py`, `uavlog.py`), ArduCopter 4.7.2 SITL; для заліза — Betaflight з Blackbox (`blackbox_decode`) або ArduPilot
> - **Вихідні дані:** синтетичний синус 210 Гц; лог SITL, який генерує `make_log.py` (вібрація 165 Гц, дванадцять сходинок за креном в ACRO); для заліза — власний лог зависання й сходинок
> - **Кроки:** 1 — розрахунок на синтетиці; 2 — SITL: генерування логу; 3 — записані дані: читання й метрики; 4 — pandas 3: Copy-on-Write; 5 — власний пакет `uavlog.py`; потім залізо: лог зависання й сходинок на полі
> - **Очікуваний результат:** пік синтетики за правильної й заниженої `fs`; частоти повідомлень; таблиця з 12 сходинок із медіанами; bounce-back; пік пакетного спектра за двох `nperseg`; пакет `uavlog.py` з `requirements.txt`
> - **Критерії зарахування:** пік 210 Гц і 105 Гц; `rate_stats` 400 ± 1 Гц для `IMU` і `RATE`, 10 ± 0.1 Гц для `ATT`; 12 сходинок, наростання 129 ± 10 мс, встановлення 204 ± 15 мс; bounce-back 1.5–2.5 %; пік 165 ± 2 Гц; на залізі `fs` = частота циклу / дільник з точністю 1 %; між двома польотами пік моторів у межах 2 бінів, медіани 10–20 сходинок у межах 10 %; повністю — в «Самоперевірці» наприкінці
> - **Типові помилки:** таблиця сходинок порожня — поріг на похідній setpoint; bounce-back 15–20 % — вікно залізло на наступну сходинку; піки зсунуто в одне число разів — `fs` з налаштувань, а не з міток; швидкості в CSV Betaflight у 10 разів більші — `blackbox_high_resolution`
> - **Безпека:** на залізі пропелери знімають для будь-якої роботи на столі й ставлять лише перед польотом; на полі нікого ближче за 30 м від траєкторії, різкі рухи за креном — на 15 м і вище, ANGLE на тумблері; нова вібрація або звук мотора — посадка

Головний шлях — без заліза: синтетика з відомою відповіддю, потім справжній лог ArduCopter 4.7.2 SITL, який ти генеруєш сам. У лозі заздалегідь відомі дві «відповіді»: вібрація гіроскопа на 165 Гц (`SIM_VIB_FREQ_X/Y/Z = 165`, амплітуда задається `SIM_GYR1_RND = 20` °/с × газ) і дванадцять сходинок за креном в ACRO (стік ±0.4 ходу, пари «вправо 0.5 с — пауза 0.3 с — вліво 0.5 с — пауза 1.5 с»). Усе нижче запущено в Python 3.13 з версіями з таблиці теорії; вивід вставлено без правок.

### Крок 1. Перевірка спектра на синтетиці
Перш ніж вірити спектру свого логу, перевір функцію на сигналі з відомою відповіддю: синус 210 Гц плюс шум має дати пік рівно там. Другий рядок — той самий запис із неправильною `fs`: пік з'їжджає вдвічі.

**Як запустити.** Збережи блок у будь-яку теку, наприклад як `check_spectrum.py`, і запусти в терміналі там `python3 check_spectrum.py` (у Windows `py check_spectrum.py`); бібліотеки з розділу «Стек і встановлення» мають бути вже встановлені. Він друкує два рядки: найсильнішу частоту сигналу за правильної частоти дискретизації і куди з'їжджає цей пік, якщо частоту дискретизації вказано неправильно. Якщо перший рядок не 210 Гц, зламана сама функція спектра, і довіряти їй реальні логи ще рано.

```python
import numpy as np
from scipy.signal import welch

fs = 2000.0                                     # 8 kHz loop, blackbox 1/4
t = np.arange(0, 10, 1 / fs)
x = 5 * np.sin(2 * np.pi * 210 * t) + np.random.default_rng(0).normal(0, 1, t.size)
f, p = welch(x, fs=fs, nperseg=int(fs))        # 1 s windows -> 1 Hz resolution
print(f"peak at {f[np.argmax(p)]:.0f} Hz")      # expect 210
f, p = welch(x, fs=fs / 2, nperseg=int(fs))    # wrong fs: 1000 instead of 2000
print(f"wrong fs: peak at {f[np.argmax(p)]:.0f} Hz")
# output:
# peak at 210 Hz
# wrong fs: peak at 105 Hz
```

### Крок 2. Згенерувати лог у SITL
Скрипт запускає `arducopter` 4.7.2 (зібраний SITL, `build/sitl/bin/arducopter`) з типовими параметрами `Tools/autotest/default_params/copter.parm` і своїми параметрами, злітає в GUIDED на 30 м, переходить в ACRO, робить шість пар сходинок через RC override і сідає в LAND. `FS_THR_ENABLE = 0` тут лише тому, що RC приходить з MAVLink override, а не з пульта; для поля така конфігурація не годиться — це спіймає CI в модулі «CI і версіонування конфігів». Instance 23 (TCP 5990) обрано, щоб не зіткнутися з іншим SITL на машині. Запуск: `python3 -I make_log.py <arducopter> <copter.parm> run`, близько 1.5 хв.

**Звідки береться `arducopter`.** Це польотна програма ArduPilot, зібрана для запуску на твоєму комп'ютері замість польотного контролера (SITL). Збирання розібрано в `ap-sitl`; після нього програма лежить у `build/sitl/bin/arducopter` у теці з сирцями ArduPilot. Збережи скрипт нижче туди ж як `make_log.py` і запусти, як написано в його перших рядках: `python3 -I make_log.py build/sitl/bin/arducopter Tools/autotest/default_params/copter.parm run`. Він сам пролітає весь сценарій і лишає лог `run/logs/00000001.BIN`, який читає крок 3. Запускай `make_log.py` лише із SITL: ніколи не спрямовуй його на реальний польотний контролер, бо він армить і злітає.

{{lesson:ap-sitl|Звідки беруться сирці ArduPilot і як збирається програма SITL: крок 1 практики й розділ «Як влаштований SITL» там.}}

```python
"""Fly ArduCopter 4.7.2 SITL: GUIDED takeoff 30 m, ACRO roll steps, LAND. Leaves logs/00000001.BIN.
Usage: python3 -I make_log.py <arducopter> <copter.parm> <workdir>
"""
import os, subprocess, sys, time
from pymavlink import mavutil

ardu, parm, work = (os.path.abspath(a) for a in sys.argv[1:4])
os.makedirs(work, exist_ok=True)
extra = os.path.join(work, "lab.parm")
open(extra, "w").write("""LOG_BITMASK 267741
LOG_DISARMED 0
INS_LOG_BAT_MASK 1
INS_LOG_BAT_OPT 0
SIM_GYR1_RND 20
SIM_VIB_FREQ_X 165
SIM_VIB_FREQ_Y 165
SIM_VIB_FREQ_Z 165
ACRO_TRAINER 0
FS_THR_ENABLE 0
""")
I = 23                                    # instance 23: TCP 5990, away from other SITLs
sitl = subprocess.Popen([ardu, "-S", "--model", "+", "--speedup", "1", "-I", str(I), "-w",
                         "--defaults", f"{parm},{extra}", "--home", "50.45,30.52,100,0"],
                        cwd=work, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    time.sleep(2)
    m = mavutil.mavlink_connection(f"tcp:127.0.0.1:{5760 + 10 * I}")
    m.wait_heartbeat(timeout=30)

    def rc(roll=1500, thr=1500):
        m.mav.rc_channels_override_send(m.target_system, m.target_component,
                                        roll, 1500, thr, 1500, 0, 0, 0, 0)

    def wait_text(txt, timeout=120):
        t_end = time.time() + timeout
        while time.time() < t_end:
            msg = m.recv_match(type="STATUSTEXT", blocking=True, timeout=1)
            if msg and txt in msg.text:
                return msg.text
        raise TimeoutError(txt)

    m.mav.request_data_stream_send(m.target_system, m.target_component,
                                   mavutil.mavlink.MAV_DATA_STREAM_ALL, 10, 1)
    wait_text("using GPS", 180)           # "EKF3 IMU0 is using GPS"
    m.set_mode("GUIDED")
    for _ in range(60):                   # pre-arm checks may need a few more seconds
        m.arducopter_arm()
        time.sleep(1)
        m.recv_match(type="HEARTBEAT", blocking=True, timeout=2)
        if m.motors_armed():
            break
    m.mav.command_long_send(m.target_system, m.target_component,
                            mavutil.mavlink.MAV_CMD_NAV_TAKEOFF, 0, 0, 0, 0, 0, 0, 0, 30)
    t_end = time.time() + 40
    while time.time() < t_end:
        pos = m.recv_match(type="GLOBAL_POSITION_INT", blocking=True, timeout=1)
        if pos and pos.relative_alt > 29000:
            break
    rc()                                  # sticks centred before ACRO
    time.sleep(1)
    m.set_mode("ACRO")
    time.sleep(2)
    for k in range(6):                    # 6 pairs: +step, short pause, -step back to level
        for pwm, dur in ((1700, 0.5), (1500, 0.3), (1300, 0.5), (1500, 1.5)):
            t_end = time.time() + dur
            while time.time() < t_end:
                rc(roll=pwm)
                time.sleep(0.02)
    m.set_mode("LAND")
    m.motors_disarmed_wait()
    print("landed and disarmed")
finally:
    sitl.terminate()
    sitl.wait()
logs = sorted(os.listdir(os.path.join(work, "logs")))
bins = [f for f in logs if f.endswith(".BIN")]
print("log:", bins[-1], os.path.getsize(os.path.join(work, "logs", bins[-1])), "bytes")
# output:
# landed and disarmed
# log: 00000001.BIN 16875520 bytes
```

Перша версія сценарію тримала крен 55° по 1.5 с між правою й лівою сходинкою — апарат в ACRO з газом «посередині» втрачав висоту й чотири рази вдарився об землю (`SIM Hit ground` у повідомленнях `MSG`). Тому пауза між сходинками в парі коротка, а висота зльоту 30 м: сценарій маневру — частина вимірювання, і його теж перевіряють за логом.

### Крок 3. Прочитати лог і порахувати метрики
`uavlog.py` — модуль із функцій теорії плюс `read_ap`, `rate_stats`, `batch_gyro` і `spectrum`. Збережи його в ту саму теку, що й `make_log.py`, щоб спрацював відносний шлях до логу. Запуск: `python3 -I uavlog.py run/logs/00000001.BIN`. Вікно аналізу сходинок — між входом в ACRO (`MODE.Mode = 1`) і LAND (`Mode = 9`).

```python
"""uavlog.py - read an ArduPilot DataFlash .bin into pandas and compute the module's metrics.
Tested: Python 3.13, pandas 3.1.1, numpy 2.5.5, scipy 1.18.1, pymavlink 2.4.50, ArduCopter 4.7.2 SITL.
Paste step_metrics() and bounce_back() from the theory section into this file unchanged.
"""
import sys
import numpy as np
import pandas as pd
from pymavlink import mavutil
from scipy.signal import welch


def read_ap(path, types):
    """One pass over the log -> {type: DataFrame}, time column t in seconds."""
    rows = {t: [] for t in types}
    log = mavutil.mavlink_connection(path)
    while (msg := log.recv_match(type=types)) is not None:
        rows[msg.get_type()].append(msg.to_dict())
    out = {}
    for t, r in rows.items():
        df = pd.DataFrame(r).drop(columns="mavpackettype", errors="ignore")
        if "TimeUS" in df:
            df["t"] = df["TimeUS"] / 1e6
        out[t] = df
    return out


def rate_stats(t):
    """Logging rate from timestamps, not from settings: median dt, jitter, gaps."""
    dt = np.diff(t) * 1e6
    return {"fs_hz": float(1e6 / np.median(dt)), "dt_mean_us": float(dt.mean()),
            "dt_std_us": float(dt.std()), "dt_p999_us": float(np.percentile(dt, 99.9)),
            "gaps": int((dt > 2 * np.median(dt)).sum())}


def batch_gyro(isbh, isbd, axis="x"):
    """ISBH/ISBD batch sampler -> list of (sample_rate, ndarray rad/s) gyro batches."""
    out = []
    for _, h in isbh[isbh["type"] == 1].iterrows():           # type 1 = gyro, 0 = accel
        d = isbd[isbd["N"] == h["N"]].sort_values("seqno")
        x = np.concatenate([np.asarray(v, float) for v in d[axis]]) / h["mul"]
        if len(x) == h["smp_cnt"]:
            out.append((h["smp_rate"], x))
    return out


def spectrum(x, fs, nperseg):
    f, p = welch(x - x.mean(), fs=fs, nperseg=nperseg, noverlap=nperseg // 2, window="hann")
    return f, 10 * np.log10(p + 1e-12)


# paste def step_metrics(...) and def bounce_back(...) from the theory section here


if __name__ == "__main__":
    d = read_ap(sys.argv[1], ["RATE", "IMU", "ISBH", "ISBD", "MODE", "ATT"])
    print("pandas", pd.__version__, "| numpy", np.__version__, "| rows:",
          {k: len(v) for k, v in d.items()})
    imu = d["IMU"][d["IMU"]["I"] == 0]
    for name, t in (("IMU", imu["t"].to_numpy()), ("RATE", d["RATE"]["t"].to_numpy()),
                    ("ATT", d["ATT"]["t"].to_numpy())):
        print(f"{name:5s}", {k: round(v, 1) for k, v in rate_stats(t).items()})

    acro = d["MODE"].loc[d["MODE"]["Mode"] == 1, "t"].iloc[0]            # 1 = ACRO
    land = d["MODE"].loc[d["MODE"]["Mode"] == 9, "t"].iloc[0]            # 9 = LAND
    r = d["RATE"][(d["RATE"]["t"] > acro) & (d["RATE"]["t"] < land)]
    m = step_metrics(r["t"].to_numpy(), r["RDes"].to_numpy(), r["R"].to_numpy())
    print(m.round(1).to_string(index=False))
    print("median:", m[["overshoot_pct", "rise_ms", "settle_ms", "lag_ms"]].median().round(1).to_dict())
    bb = bounce_back(r["t"].to_numpy(), r["RDes"].to_numpy(), r["R"].to_numpy())
    print("bounce-back %:", bb.round(1), "median", round(float(np.median(bb)), 1))

    att = pd.merge_asof(d["ATT"][["t", "Roll"]], d["RATE"][["t", "RDes", "R"]], on="t",
                        direction="nearest", tolerance=0.005)
    print("merge_asof ATT(10 Hz) + RATE(400 Hz):", len(att), "rows,",
          int(att["R"].isna().sum()), "without a RATE sample within 5 ms")

    batches = batch_gyro(d["ISBH"], d["ISBD"])
    fs_b = batches[0][0]
    x = np.concatenate([b for _, b in batches])
    for nps in (256, 1024):
        f, p = spectrum(x, fs_b, nps)
        k = np.argmax(p[f > 20]) + np.argmax(f > 20)
        print(f"batch gyro X: {len(batches)} batches, fs={fs_b:.0f} Hz, nperseg={nps}: "
              f"df={fs_b / nps:.2f} Hz, peak {f[k]:.1f} Hz, {p[k]:.1f} dB")
    f, p = spectrum(imu["GyrX"].to_numpy(), rate_stats(imu["t"].to_numpy())["fs_hz"], 1024)
    k = np.argmax(p[f > 20]) + np.argmax(f > 20)
    print(f"IMU GyrX at 400 Hz: peak {f[k]:.1f} Hz (165 Hz injected; Nyquist 200 Hz)")
```

```text
pandas 3.1.1 | numpy 2.5.5 | rows: {'RATE': 26994, 'IMU': 53988, 'ISBH': 67, 'ISBD': 2119, 'MODE': 4, 'ATT': 674}
IMU   {'fs_hz': 400.2, 'dt_mean_us': 2500.0, 'dt_std_us': 28.7, 'dt_p999_us': 3332.0, 'gaps': 0}
RATE  {'fs_hz': 400.2, 'dt_mean_us': 2500.0, 'dt_std_us': 28.7, 'dt_p999_us': 3332.0, 'gaps': 0}
ATT   {'fs_hz': 10.0, 'dt_mean_us': 99999.6, 'dt_std_us': 177.3, 'dt_p999_us': 100793.0, 'gaps': 0}
 t_s  step_dps  overshoot_pct  rise_ms  settle_ms  lag_ms
62.1       112            0.0    120.0      202.4    30.0
62.7      -115            0.0    137.4        NaN    35.0
64.9       112            0.0    117.5      203.3    32.5
65.5      -116            0.0    144.9        NaN    35.0
67.7       112            0.0    120.0      207.4    30.0
68.4      -115            0.0    144.9        NaN    35.0
70.5       112            0.0    120.0      204.9    30.0
71.2      -115            0.0    142.4        NaN    35.0
73.4       111            0.0    117.5      202.4    30.0
74.0      -116            0.0    144.9        NaN    35.0
76.2       112            0.0    120.0      207.4    30.0
76.8      -115            0.0    139.9        NaN    35.0
median: {'overshoot_pct': 0.0, 'rise_ms': 128.7, 'settle_ms': 204.1, 'lag_ms': 33.7}
bounce-back %: [2.1 2.2 1.9 2.1 1.8 2.2 1.8 2.2 1.8 2.2 1.9 2.2] median 2.1
merge_asof ATT(10 Hz) + RATE(400 Hz): 674 rows, 0 without a RATE sample within 5 ms
batch gyro X: 33 batches, fs=1000 Hz, nperseg=256: df=3.91 Hz, peak 164.1 Hz, -26.9 dB
batch gyro X: 33 batches, fs=1000 Hz, nperseg=1024: df=0.98 Hz, peak 166.0 Hz, -22.6 dB
IMU GyrX at 400 Hz: peak 166.1 Hz (165 Hz injected; Nyquist 200 Hz)
```

**Як це читати.** Перший рядок — версії бібліотек і скільки рядків кожного повідомлення логу прочитано. Рядки `IMU`, `RATE` і `ATT` — реальна частота запису кожного повідомлення, виміряна за його мітками часу (`fs_hz`), середнє й розкид інтервалу між відліками та кількість пропусків. У таблиці один рядок на сходинку за креном: коли вона була (`t_s`), її величина в °/с, перерегулювання у відсотках, час наростання, встановлення й запізнення в мілісекундах (`NaN` означає, що для цієї сходинки величину виміряти не вдалося); під таблицею — медіани за всіма сходинками. Рядок `merge_asof` каже, скільки рядків `ATT` з'єдналося з відліком `RATE` і скільки не знайшли його в межах 5 мс. `bounce-back %` — відскок кожної сходинки, а рядки `batch gyro` і `IMU GyrX` кажуть, на якій частоті в спектра гіроскопа пік: тут він має бути поруч із закладеними 165 Гц.

Що тут перевіряється. Частоти повідомлень отримано з міток часу, і вони збіглися з тим, що випливає з `LOG_BITMASK`: 400 Гц для `IMU` і `RATE`, 10 Гц для `ATT`. Дванадцять сходинок знайдено всі, по шість у кожен бік; медіану рахують за всіма дванадцятьма, `NaN` у медіану не входять. Спектр пакетного семплера знайшов введені 165 Гц за обох `nperseg`, і різниця положення піка (164.1 і 166.0 Гц) — у межах двох бінів. Bounce-back близько 2 % — м'який контролер SITL без відскоку, а не «ідеальний тюн»: модель у SITL не повторює механіку твого апарата.

### Крок 4. pandas 3: Copy-on-Write і тип str
Старі рецепти з інтернету часто правлять таблицю ланцюжком індексів. У pandas 3 це нічого не змінює — лише попередження `ChainedAssignmentError`.

```python
import io
import pandas as pd

csv = "time (us), gyroADC[0], setpoint[0]\n0, 1, 0\n125, 2, 0\n250, 3, 300\n"
df = pd.read_csv(io.StringIO(csv), skipinitialspace=True)
print(pd.__version__, list(df.columns))
df["gyroADC[0]"][df["setpoint[0]"] > 0] = 99           # chained assignment: no effect in pandas 3
print(df["gyroADC[0]"].tolist())
df.loc[df["setpoint[0]"] > 0, "gyroADC[0]"] = 99       # one-step .loc: works
print(df["gyroADC[0]"].tolist())
# output (python3 -W ignore; without it pandas also prints ChainedAssignmentError):
# 3.1.1 ['time (us)', 'gyroADC[0]', 'setpoint[0]']
# [1, 2, 3]
# [1, 2, 99]
```

### Крок 5. Власний пакет
Склади функції в `uavlog.py` (`read_bf`, `read_ap`, `rate_stats`, `spectrum`, `step_metrics`, `bounce_back`) з docstring і `requirements.txt`. Docstring — опис у потрійних лапках одразу під першим рядком функції, як у `step_metrics` у теорії: що функція рахує і в яких одиницях. `requirements.txt` — список бібліотек із версіями; як його отримати, сказано в розділі «Стек і встановлення». Другий лог проганяється трьома рядками: `read_*`, `spectrum`, `step_metrics`. Якщо для другого логу щось довелося правити вручну, функція ще не готова. Для Betaflight `read_bf` — це `pd.read_csv` з теорії плюс перевірка заголовка `.BFL` на `blackbox_high_resolution` та імені колонки гіроскопа з одиницями й без.

### Перехід на реальне залізо
Betaflight: запиши 20–30 с зависання й серію різких «стік до упору — відпустити» за креном з полем `gyroUnfilt`, `blackbox_sample_rate = 1/2` або 1/4; пропелери знімають для будь-якої роботи на столі, ставлять лише перед польотом на полі; на полі нікого ближче за 30 м від траєкторії, різкі рухи за креном — на 15 м і вище, вихід із ситуації — ANGLE на тумблері. Розшифруй `blackbox_decode LOG00001.BFL` (без `--unit-rotation`, щоб імена колонок збіглися з кодом) і перевір `H blackbox_high_resolution` у заголовку. ArduPilot: на час налаштування `LOG_BITMASK` з бітом 0, для фільтрів — `INS_LOG_BAT_MASK = 1`; після налаштування поверни, інакше лог росте в рази. Перервати сесію: будь-яка вібрація або звук мотора, яких не було до зміни, — посадка й розбір логу до наступного вильоту. Критерії на залізі: `fs` з міток дорівнює частоті циклу, поділеній на дільник запису, з точністю 1 %; між двома зависаннями з одним налаштуванням положення головного піка моторів у спектрі відрізняється не більше ніж на 2 біни; медіани метрик за 10–20 сходинками двох польотів з одним налаштуванням розходяться не більше ніж на 10 % — інакше розкид польоту більший за ефект, який ти зібрався вимірювати.

Самоперевірка: лабораторну виконано, коли (SITL-шлях) синтетика дає пік 210 Гц, а з удвічі заниженою `fs` — 105 Гц; `rate_stats` за твоїм логом дає 400 ± 1 Гц для `IMU` і `RATE` і 10 ± 0.1 Гц для `ATT`; `step_metrics` знаходить 12 сходинок (6 по ~112 °/с і 6 по ~−115 °/с) з медіанами overshoot 0 %, наростання 129 ± 10 мс, встановлення 204 ± 15 мс, затримка 34 ± 5 мс; bounce-back за всіма 12 подіями 1.5–2.5 %; пік пакетного спектра лежить у 165 ± 2 Гц за `nperseg` 256 і 1024, а Δf дорівнює 3.91 і 0.98 Гц; ланцюжок присвоєння в pandas 3 залишає `[1, 2, 3]`, а `.loc` дає `[1, 2, 99]`. На залізі — три критерії з розділу «Перехід на реальне залізо».

**Еталон для самоперевірки.** Правильний результат — таблиця з 12 рядків, як у виводі кроку 3, з відмінностями в останньому знаку (таймінг RC override на іншій машині плаває на 1–2 відліки). Типові хибні:
1. таблиця сходинок порожня — сходинки шукали за порогом на d setpoint/dt, а ціль в ArduPilot зростає лише на 3–4 °/с за відлік
2. bounce-back 15–20 % через раз — вікно залізло на наступну сходинку пари
3. усі піки спектра зсунуто в одне й те саме число разів — `fs` узято з налаштувань, а не з міток часу, або не відфільтровано `IMU.I` — `fs_hz` виходить `inf` (медіана dt = 0)
4. пік «вібрації» на неочікуваній частоті в 400-герцовому лозі — аліасинг складової вище 200 Гц, дивись пакетний семплер.

## diagnostics
- **Симптом:** спектри двох логів неможливо порівняти
  - Можлива причина: різні fs або nperseg, різні режими польоту.
  - Що зробити: однакові параметри, той самий режим (зависання).
- **Симптом:** step_metrics порожній
  - Можлива причина: у лозі немає різких рухів стіків; або поріг стоїть на похідній setpoint, а ціль обмежена за прискоренням (`ATC_ACC_R_MAX` в ArduPilot).
  - Що зробити: шукати події за рівнем |setpoint|, як у теорії; політ із різкими зупинками стіка; поріг підібрати за гістограмою |setpoint|.
- **Симптом:** піки спектра розмазані
  - Можлива причина: оберти змінювалися всередині вікна.
  - Що зробити: рівна ділянка, спектрограма замість Welch.
- **Симптом:** pymavlink читає дуже довго
  - Можлива причина: лог у сотні МБ, читання в Python по повідомленню; або окремий прохід файлом на кожен тип.
  - Що зробити: один прохід з `type=[...]`, `mavlogdump.py --format csv` для разового вивантаження.
- **Симптом:** швидкості в CSV Betaflight у 10 разів більші за очікувані
  - Можлива причина: у лозі `blackbox_high_resolution = ON`, а `blackbox_decode` цього не враховує.
  - Що видно в лозі: рядок `H blackbox_high_resolution:1` у заголовку `.BFL`.
  - Що зробити: ділити `gyroADC`, `gyroUnfilt`, `rcCommand[0–3]`, `setpoint[0–2]` на 10 (`setpoint[3]` — ні).
- **Симптом:** `KeyError: 'gyroADC[0]'` на CSV, який учора читався
  - Можлива причина: розшифровано з `--unit-rotation deg/s`, колонка називається `gyroADC[0] (deg/s)`.
  - Що зробити: шукати колонку за префіксом (`[c for c in df if c.startswith("gyroADC[0]")]`) або розшифровувати завжди однією командою зі скрипта.
- **Симптом:** правка `df[...][...] = …` нічого не змінює, у консолі `ChainedAssignmentError`
  - Можлива причина: pandas 3, Copy-on-Write.
  - Що зробити: одна операція `df.loc[маска, колонка] = значення`.
- **Симптом:** у 400-герцовому `IMU` пік на частоті, якої немає в механіці
  - Можлива причина: аліасинг: складова f > 200 Гц видна на |f − 400|.
  - Що зробити: пакетний семплер (`INS_LOG_BAT_MASK = 1`) на частоті датчика.

## references
- Betaflight blackbox-tools (blackbox_decode), Readme і src/blackbox_decode.c | https://github.com/betaflight/blackbox-tools | primary | A
- Betaflight — source code (src/main/blackbox/blackbox.c, 4.5.3 і 2025.12.5) | https://github.com/betaflight/betaflight | primary | A
- pymavlink — DataFlash log reading (mavutil) | https://github.com/ArduPilot/pymavlink | primary | A
- ArduPilot — source code (ArduCopter/Copter.cpp, defines.h; libraries/AP_InertialSensor/BatchSampler.cpp), 4.7.2 | https://github.com/ArduPilot/ardupilot | primary | A
- SciPy — scipy.signal.welch | https://docs.scipy.org/doc/scipy/reference/generated/scipy.signal.welch.html | primary | A
- pandas — Copy-on-Write і міграція на 3.0 | https://pandas.pydata.org/docs/dev/user_guide/migration.html | primary | A

## checklist
- Лог прочитано в DataFrame, fs визначено за мітками часу
- Спектр Велча побудовано з підписаними піками, Δf записано поруч
- Шум моторів шукаю в записі, частота дискретизації якого більша за подвоєну частоту піка (пакетний семплер / gyroUnfilt)
- Overshoot, наростання, встановлення, затримку й bounce-back пораховано функціями, записано медіану
- Вікно метрики не залазить на наступний маневр
- Функції зібрано в модуль з requirements.txt, і вони працюють на другому лозі
- Розумію, чому Велч, а не одне FFT

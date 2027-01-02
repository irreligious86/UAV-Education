---
id: ctl-allocation
title: "Мікшер і розподіл керування: матриця, насичення, PX4 Control Allocation, нахилені мотори"
level: L3
readingTime: 45 хв
firmware: PX4 1.18 (параметри звірено з v1.18.0; код алокатора — за v1.17.0, у 1.15, 1.16 і v1.18.0 те саме) · ArduCopter 4.7 (звірено з 4.7.3) · Betaflight 2025.12 (звірено з 2025.12.5)
status: published
added: 2026-11-10
tags:
  - мікшер
  - control allocation
  - матриця ефективності
  - airmode
  - відмова мотора
related:
  - px4-control
  - px4-architecture
  - ap-heavy
  - math-linalg-rot
  - ctl-theory
  - f-frame-mech
next:
  - ctl-sysid
source: i18n/en/content/design/ctl-allocation.md
source_hash: 7ffc9ec8c8bd
---

## summary
Регулятор видає три моменти й тягу, а моторів 4, 6 або 8, і стоять вони де завгодно. Перетворення робить мікшер (у PX4 — control allocation). Ти збереш його на Python так само, як PX4: матриця ефективності, псевдообернена, нормування, послідовна десатурація. Потім проженеш незручні випадки: dead cat із ЦВ не по центру, маневр в упорі, гексу без мотора, нахилені мотори, і перенесеш результат у Betaflight (`mmix`), ArduPilot (`FRAME_CLASS` 15 + Lua) і PX4 (`CA_*`, вкладка Actuators). Лабораторна: свій фрейм у Python і PX4 SITL, відмова мотора в SIH, на залізі — тест моторів без пропів і лог зависання.

## theory
### Матриця ефективності B
Кожен мотор i з нормованою командою uᵢ ∈ [0, 1] створює силу й момент. PX4 рахує їх за формулою з `ActuatorEffectivenessRotors.cpp` (однаково в 1.15–1.18):

- тяга: **Fᵢ = CT · aᵢ**, де aᵢ — одинична вісь ротора (`CA_ROTORn_AX/AY/AZ`, типово (0, 0, −1), тобто вгору в осях FRD);
- момент: **Mᵢ = CT · (pᵢ × aᵢ) − CT · KM · aᵢ**, де pᵢ — положення ротора відносно ЦВ у метрах (`CA_ROTORn_PX/PY/PZ`), `KM` — відношення реактивного моменту до тяги: додатне в CCW-ротора, від'ємне в CW (типові значення `CT` = 6.5, `KM` = 0.05).

Стовпці [Mx My Mz Fx Fy Fz]ᵀ утворюють матрицю B розміром 6×N; треба знайти u, за якого B·u дорівнює запитаним моментам і тязі. У коптера з вертикальними моторами рядки Fx і Fy нульові, незалежних осей чотири.

### Псевдообернена і нормування
При N > 4 розв'язків нескінченно багато. PX4 бере псевдообернену M = pinv(B), тобто розв'язок із мінімальною нормою u, і нормує стовпці (`ControlAllocationPseudoInverse.cpp`): крен і тангаж зводить до спільного масштабу, рискання — до максимуму 1, тягу — до середнього по моторах. Так `MC_*RATE_K` означають одне й те саме на будь-якій рамі, але якщо геометрія змінює фізичну ефективність осі, змінюється й підсилення контуру (крок 5).

Betaflight і ArduPilot отримують готові коефіцієнти roll/pitch/yaw/throttle на мотор (ArduPilot зводить їх до ±0.5 у `normalise_rpy_factors`). Знаки різняться — це головна помилка під час перенесення:

| Прошивка | Де матриця | Знак pitch у заднього мотора | Рискання в CW |
|---|---|---|---|
| PX4 | рахується з `CA_ROTORn_*` | від'ємний (ніс угору = +My) | `KM` < 0 |
| ArduPilot | `add_motor_raw(n, roll, pitch, yaw, order)` | від'ємний (як у PX4) | −1 |
| Betaflight | `mmix n THR ROLL PITCH YAW` | **додатний** (`mixerQuadX`) | −1 (документація: 1 = CCW) |

### Насичення: хто поступається першим
Коли команда виходить за [0, 1], хтось поступається:

- **PX4** (`CA_METHOD` = 1 або 2 = Auto, яке для мультиротора вибирає послідовну десатурацію, `ControlAllocationSequentialDesaturation.cpp`). При `MC_AIRMODE` = 0 тягу дозволено лише зменшувати, потім стискаються крен і тангаж, рискання додається останнім і зрізається першим; для нього верхню межу тимчасово піднімають на 15 % (`MINIMUM_YAW_MARGIN`). При `MC_AIRMODE` = 1 тягу можна й підняти заради крену/тангажу, при 2 — ще й заради рискання. `CA_METHOD` = 0 просто обрізає виходи, і осі починають впливати одна на одну.
- **ArduPilot** (`AP_MotorsMatrix::output_armed_stabilizing`). Спершу рискання обмежується тим, що вміщається за «найкращого» газу, але не менше ніж `MOT_YAW_HEADROOM`/1000 (типово 200 → 0.2). Якщо roll+pitch+yaw однаково ширші за діапазон, їх масштабують разом, а газ зсувають; ставляться прапорці `limit.*`. Air-mode в Acro вмикається через `ACRO_OPTIONS` біт 0 або RC-опцію 84.
- **Betaflight** (`mixer.c`, `mixer_type` = LEGACY типово; варіанти 2025.12.5 — LEGACY, LINEAR, DYNAMIC, EZLANDING. LINEAR і DYNAMIC — інший спосіб умістити розмах у 0…1, спільна функція `applyMixerAdjustmentLinear()`, відрізняються формулою зсуву кожного мотора; EZLANDING — обмеження для посадки, `bf-features-tour`. Орієнтир курсу: LEGACY для звичайної збірки; інший тип — лише як експеримент із порівнянням двох логів одного маневру.) Якщо розмах roll+pitch+yaw більший за 1, усі три осі діляться на розмах однаково, після чого газ зсувається так, щоб усе вмістилося. Без airmode при газі нижче за 50 % розмах додатково стискається до 0.5…1. Пріоритет крену над рисканням з'являється раніше, на PID: `pidsum_limit` = 500 проти `pidsum_limit_yaw` = 400.

### Відмова мотора на гексі
На гексі X із чергуванням обертання (PNPNPN) після втрати одного мотора псевдообернена сама заганяє протилежний мотор у 0, і зависання тримають чотири мотори, що залишилися. Кожен тягне W/4 замість W/6 — у 1.5 раза більше. Мотор на нулі впирається в межу, і в частині напрямків запасу за моментом немає (крок 4). Розкладка PPNNPN (приклад `MotorMatrix_fault_tolerant_hex.lua` в ArduPilot) частину відмов переживає із запасом за всіма осями.

Як реагують прошивки:
- **PX4.** `CA_FAILURE_MODE` = 1 прибирає з матриці мотор, що відмовив (у 1.15–1.18 це єдиний режим, крім 0 = Ignore). Про відмову дізнаються від детектора за струмом ESC: в 1.18 — `FD_ACT_EN` (типово **0**, перевірку вимкнено), очікуваний струм `MOTFAIL_C2T` = 35 А при повній тязі, допуск `MOTFAIL_OFF` = 10 А в обидва боки, `MOTFAIL_TIME` = 1 с (`esc_check_params.yaml`, v1.18.0); в 1.15–1.17 — `FD_ACT_EN` = 1, `FD_ACT_MOT_THR` = 0.2, `FD_ACT_MOT_C2T` = 2.0 А/%, `FD_ACT_MOT_TOUT` = 100 мс. Дію задають у `COM_ACT_FAIL_ACT`. У гілці main режими розширено: 1 і 2 на додачу зупиняють або реверсують протилежний мотор гекси.
- **ArduPilot.** Детектор `thrust_loss_check` вмикає thrust boost, якщо апарат 1 с знижується при газі ≥ 90 % (або в упорі за газом) і цільовому нахилі < 15°. У GCS приходить повідомлення «Potential Thrust Loss (N)». Мотор із найбільшим відфільтрованим виходом вважається втраченим і виключається з розрахунку насичення; детектор дисбалансу тяги працює лише при ≥ 6 моторах.
- **Betaflight.** Окремої обробки відмови мотора немає.

### Нахилені мотори
Якщо вісь мотора нахилити по дотичній до кола на кут θ у той самий бік, куди діє його реактивний момент, плече r теж починає працювати на рискання:

**Mz = CT · (r · sinθ + |KM| · cosθ)**, а вертикальна тяга падає як **cosθ**.

При r = 0.246 м і KM = 0.05 нахил 10° дає ×1.84 за рисканням ціною 1.5 % тяги; бічні сили пар взаємно гасяться. Як вибрати θ: за логом визначити, у скільки разів бракує рискання (рискання впирається в насичення на маневрі), розв'язати (r·sinθ + |KM|·cosθ) / |KM| = потрібний множник і взяти найменший такий θ: кожен зайвий градус — це 1 − cosθ тяги на всіх режимах. У тому самому прикладі ×1.5 дає θ ≈ 6° ціною 0.5 % тяги. Перевірка після — той самий маневр у логу без насичення за рисканням і газ зависання, що виріс не більше, ніж за розрахунком. У PX4 нахил — це вісь `CA_ROTORn_AX/AY/AZ`. У матрицях ArduPilot і Betaflight осі ротора немає, а однакове збільшення yaw у всіх моторів з'їсть нормування.

{{diagram:alloc-pipeline|PX4 будує B за CA_ROTORn_*, обчислює обернену один раз під час зміни параметрів, а в кожному циклі лише множить і десатурує; відмова мотора — це видалення стовпця, а не новий регулятор.}}

### Місце в системі

- **Отримує:** три моменти й тягу від rate-регулятора (`px4-control`); положення й осі роторів (`px4-setup-scratch`); напрямки обертання моторів (`f-motors-esc`).
- **Віддає:** нормовану команду кожному мотору й ESC; прапорці насичення — регулятору; поведінку під час відмови мотора — схемі резервування (`el-redundancy`, `ap-heavy`).
- **Якщо помилитися тут:** знак pitch перенесено з PX4 у `mmix` Betaflight як є → вісь працює навпаки; ловиться тестом моторів без пропів (`bf-setup-scratch`). ЦВ не по центру, а матриця симетрична → частина моторів висить біля упору, рискання зрізається першим, і курс «пливе» на маневрах; видно за виходами в `RCOU`, що розійшлися (`ap-logs`).

## practice
> **Паспорт лабораторної**
> - **Мета:** побудувати матрицю змішування свого фрейму як у PX4, розібрати насичення, відмову мотора гекси й нахил моторів і перенести mix у прошивку з перевіркою за логом зависання
> - **Обладнання та ПЗ:** Python 3 + numpy/scipy (`alloc.py`, `demo.py`), PX4 SITL (`sihsim_hex`), Betaflight або ArduPilot (`FRAME_CLASS` = 15, скрипт); для заліза — власний апарат, smoke stopper, тест моторів
> - **Вихідні дані:** немає; геометрія dead cat 7" і гекси `10044_sihsim_hex` — у коді кроків 2 і 4; для свого фрейму — координати моторів відносно ЦВ
> - **Кроки:** 1–5 — розрахунок у Python: алокатор, свій фрейм, насичення, гекса без мотора, нахил моторів; 6 — перенесення в прошивки й PX4 SITL; потім стіл без пропів (тест моторів, знаки) і поле — зависання з логом
> - **Очікуваний результат:** стовпці mix і відношення навантажень свого фрейму; таблиця насичення; лог SIH-гекси з `motor_stop_mask` і `handled_motor_failure_mask`; конфігурація mix у прошивці; відношення виходів моторів у логу зависання
> - **Критерії зарахування:** dead cat: передні мотори навантажені на 15.4 % сильніше; у SIH-логу ненульовий `motor_stop_mask`, виходи порівняно з кроком 4; тест моторів збігся зі схемою; відношення виходів ±5 % від розрахунку, жоден мотор не вище 90 %; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** різкий переворот під час відриву — порядок, напрямок мотора або знак стовпця (у Betaflight pitch з оберненим знаком); перекидання на нульовому газі — airmode вимкнено; рискання осцилює після нахилу моторів — підсилення зросло ×1.84
> - **Безпека:** пропи знято й АКБ через smoke stopper на весь час тесту моторів і знаків; пропи ставлять лише для зависання 30–60 с на 1–2 м, нікого ближче 15 м (7″ і більші та X8 — 30 м); знесення або мотор вище 90 % — посадка

Основний шлях — Python 3 + numpy/scipy (numpy 2.5.3, scipy 1.18.1) і PX4 SITL. PX4 у контейнері автора не збирався (2 ядра, неповне дерево вихідного коду), тому команди SITL взято з документації PX4 1.17 і позначено як цитати. Python-код запускався, вивід вставлено без змін.

### Крок 1. Алокатор як у PX4
**Що це за файл.** Багато разів на секунду польотний контролер вирішує, наскільки сильно накренитися, нахилитися за тангажем, повернутися за рисканням і піднятися, а потім блок під назвою міксер (у PX4 — control allocation) перетворює це на команду кожному мотору. `alloc.py` — цей блок, переписаний короткою програмою на Python: ти запускаєш її на своєму комп'ютері, задаєш геометрію будь-якої рами і бачиш числа, якими користувалася б прошивка, взагалі без апарата. Сам по собі він нічого не друкує; його підключає скрипт кроку 2.

**Куди покласти і що встановити.** Створи теку, наприклад `alloc-lab`, і збережи в неї код нижче як `alloc.py` (у текстовому редакторі на кшталт VS Code або Notepad++, не у Word). Потрібні Python 3 і дві бібліотеки для розрахунків: `python3 -m pip install numpy scipy` (у Windows `py -m pip install numpy scipy`). Якщо pip відповідає `externally-managed-environment` (Ubuntu 24.04, Raspberry Pi OS Bookworm), спочатку зроби в цій теці віртуальне оточення, як у `tools-overview`: `python3 -m venv .venv`, потім `source .venv/bin/activate`, і постав знову.

Файл `alloc.py` — це прямий перенос трьох функцій PX4: `computeEffectivenessMatrix`, `updateControlAllocationMatrixScale` і `ControlAllocationSequentialDesaturation`.

```python
# alloc.py - control allocation as PX4 control_allocator does it (v1.15-1.18)
import numpy as np

def effectiveness(rotors):
    """rotors: list of dict(p=(px,py,pz), a=(ax,ay,az), ct, km) -> B 6xN (Mx,My,Mz,Fx,Fy,Fz)."""
    B = np.zeros((6, len(rotors)))
    for i, r in enumerate(rotors):
        a = np.array(r.get("a", (0, 0, -1)), float); a /= np.linalg.norm(a)
        p = np.array(r["p"], float); ct = r.get("ct", 6.5); km = r["km"]
        B[:3, i] = ct * np.cross(p, a) - ct * km * a   # ActuatorEffectivenessRotors.cpp
        B[3:, i] = ct * a
    return B

def mix_matrix(B):
    """Pseudo-inverse + normalisation (ControlAllocationPseudoInverse.cpp)."""
    M = np.linalg.pinv(B)                                # N x 6
    nz = lambda c: max(np.sum(np.abs(c) > 1e-3), 1)
    rs = np.sqrt(np.sum(M[:, 0]**2) / (nz(M[:, 0]) / 2))
    ps = np.sqrt(np.sum(M[:, 1]**2) / (nz(M[:, 1]) / 2))
    s = np.ones(6); s[0] = s[1] = max(rs, ps); s[2] = M[:, 2].max()
    for ax in (5, 4, 3):                                 # thrust z first, x/y fall back to z
        c = np.abs(M[:, ax]); n = np.sum(c > 1e-7)
        s[ax] = c.sum() / n if n else s[5]
    M = M / s; M[np.abs(M) < 1e-3] = 0
    return M

def desat(u, v, increase_only=False, lo=0.0, hi=1.0):
    """desaturateActuators(): shift u along v to get back into [lo, hi]."""
    def gain(u):
        kmin = kmax = 0.0
        for ui, vi in zip(u, v):
            if abs(vi) < 0.2: continue
            if ui < lo: k = (lo - ui) / vi; kmin = min(kmin, k); kmax = max(kmax, k)
            if ui > hi: k = (hi - ui) / vi; kmin = min(kmin, k); kmax = max(kmax, k)
        return kmin + kmax
    g = gain(u)
    if increase_only and g < 0: return u
    u = u + g * v
    return u + 0.5 * gain(u) * v

def allocate(M, sp, method="seq", airmode=0):
    """sp = [roll, pitch, yaw, Fx, Fy, Fz] (normalised, hover Fz < 0)."""
    if method == "clip":                                 # CA_METHOD = 0
        return np.clip(M @ sp, 0, 1)
    R, P, Y, T = M[:, 0], M[:, 1], M[:, 2], M[:, 5]
    no_yaw = sp.copy(); no_yaw[2] = 0
    u = M @ no_yaw
    if airmode == 2:                                     # MC_AIRMODE = 2
        u = desat(u + Y * sp[2], T); return desat(u, Y)
    if airmode == 1: u = desat(u, T)                     # MC_AIRMODE = 1
    else: u = desat(desat(desat(u, T, True), R), P)      # MC_AIRMODE = 0
    u = u + Y * sp[2]                                    # mixYaw()
    u = desat(u, Y, hi=1.15)                             # MINIMUM_YAW_MARGIN = 0.15
    return desat(u, T, True)
```

### Крок 2. Свій фрейм: dead cat 7"
Передні промені в такої рами ширші й коротші, ЦВ зміщений назад. Блоки кроків 2–5 — це один файл `demo.py`, його запуск: `python3 demo.py`.

**Як пройти кроки 2–5.** Встав блоки коду кроків 2, 3, 4 і 5 один за одним в один файл `demo.py` у тій самій теці, що й `alloc.py`, і запусти там `python3 demo.py` (у Windows `py demo.py`). Кожен блок друкує свою частину виводу, вона показана під ним. Щоб порахувати свою раму, виміряй положення кожного мотора відносно центру ваги в метрах, x уперед і y праворуч, і підстав ці числа в `cat` замість чисел dead cat; знак `km` — напрямок обертання (плюс — проти годинникової стрілки, як у коментарях).

```python
import numpy as np
from scipy.optimize import linprog
from alloc import effectiveness, mix_matrix, allocate
np.set_printoptions(precision=3, suppress=True)

# --- 1. custom frame: "dead cat" 7", CG behind the geometric centre (metres, FRD)
cat = [dict(p=( 0.13,  0.17, 0), km= 0.05),   # 0 front right, CCW
       dict(p=(-0.15, -0.11, 0), km= 0.05),   # 1 rear left,   CCW
       dict(p=( 0.13, -0.17, 0), km=-0.05),   # 2 front left,  CW
       dict(p=(-0.15,  0.11, 0), km=-0.05)]   # 3 rear right,  CW
B = effectiveness(cat); M = mix_matrix(B)
print("mix [roll pitch yaw thrust]:\n", M[:, [0, 1, 2, 5]])
u = M @ [0, 0, 0, 0, 0, -0.5]
print("hover u:", u, "front/rear:", round(u[0] / u[1], 3))
```

```text
mix [roll pitch yaw thrust]:
 [[-0.707  0.707  0.647 -1.071]
 [ 0.707 -0.707  1.    -0.929]
 [ 0.707  0.707 -0.647 -1.071]
 [-0.707 -0.707 -1.    -0.929]]
hover u: [0.536 0.464 0.536 0.464] front/rear: 1.154
```

**Як це читати.** У матриці один рядок на мотор, у порядку списку `cat` (0 передній правий, 1 задній лівий, 2 передній лівий, 3 задній правий), і чотири стовпці: наскільки цей мотор змінюється на команду крену, тангажу, рискання й тяги. Плюс — мотор пришвидшується, мінус — сповільнюється; стовпець тяги від'ємний, бо в PX4 вісь z дивиться вниз і «вгору» — від'ємне число. `hover u` — команда кожного мотора (0 — стоїть, 1 — повний газ) на зависанні з половиною тяги, а `front/rear` — передній мотор, поділений на задній.

Передні мотори на зависанні навантажені на 15.4 % сильніше за задні, і це рівно 0.15/0.13 — відношення плечей до ЦВ. Крен роблять ліва й права пари моторів (у всіх коефіцієнт 0.707), рискання сильніше навантажує задні мотори (1.0 проти 0.647).

### Крок 3. Насичення
```python
def run(name, sp, **kw):
    sp = np.array(sp, float); want = B @ (M @ sp); got = B @ allocate(M, sp, **kw)
    print(f"{name:20s} roll {got[0]/want[0]:.2f}  yaw " +
          (f"{got[2]/want[2]:.2f}" if abs(want[2]) > 1e-6 else " -  ") + f"  thrust {got[5]/want[5]:.2f}")
hard = [0.6, 0, 0.5, 0, 0, -0.6]
print("ideal u:", M @ hard)
run("CA_METHOD=0 clip", hard, method="clip")
run("seq, MC_AIRMODE=0", hard, airmode=0)
low = [0.4, 0, 0, 0, 0, -0.05]
run("low thr, AIRMODE=0", low, airmode=0)
run("low thr, AIRMODE=1", low, airmode=1)
```

```text
ideal u: [ 0.542  1.481  0.744 -0.367]
CA_METHOD=0 clip     roll 0.61  yaw 0.48  thrust 0.95
seq, MC_AIRMODE=0    roll 1.00  yaw 0.15  thrust 0.90
low thr, AIRMODE=0   roll 0.16  yaw  -    thrust 1.00
low thr, AIRMODE=1   roll 1.00  yaw  -    thrust 6.09
```

**Як це читати.** `ideal u` — те, що кожен із чотирьох моторів мав би дати, щоб виконати команду точно. Значення більше 1 або менше 0 неможливе, тому мотори впираються в межу. Кожен рядок далі — один спосіб із цим упоратися, а три його числа кажуть, яку частку запитаного крену, рискання й тяги мотори реально видають: 1.00 — усе, `-` — нічого не запитувалося.

Обрізання дає 61 % крену й паразитний тангаж. Десатурація дає 100 % крену, а рискання падає до 15 %, тяга — до 90 %. При газі 5 % без airmode від крену залишається 16 % — так апарат перекидається на зниженні. З `MC_AIRMODE` = 1 крен повний, але тяга зростає в 6 разів: апарат підстрибує. Тому PX4 вимагає вимикати airmode на час налаштування.

### Крок 4. Гекса без мотора
Геометрію, нумерацію й напрямки обертання взято з `10044_sihsim_hex` (плече 1 м); CT = 1 — нормування розрахунку, у самому airframe залишається типове значення 6.5. Апарат із T/W = 3 висить на 2 одиницях тяги із 6.

```python
ang = [30, 90, 150, -150, -90, -30]
hexa = lambda s: [dict(p=(np.cos(np.radians(a)), np.sin(np.radians(a)), 0), ct=1, km=0.05 * k)
                  for a, k in zip(ang, s)]
PNPNPN, PPNNPN = [1, -1, 1, -1, 1, -1], [-1, -1, 1, -1, 1, 1]
def margins(rot, lost, W=2.0):            # max |torque| per axis while the other two stay 0
    Bh = effectiveness(rot)[[0, 1, 2, 5]]; bnd = [(0, 0) if i == lost else (0, 1) for i in range(6)]
    out = []
    for ax in range(3):
        for sg in (1, -1):
            r = linprog(-sg * Bh[ax], A_eq=np.delete(Bh, ax, 0), b_eq=[0, 0, -W], bounds=bnd)
            out.append(max(sg * Bh[ax] @ r.x, 0) if r.success else 0)
    return np.round(out, 2)               # +R -R +P -P +Y -Y
Bh = effectiveness(hexa(PNPNPN))[[0, 1, 2, 5]]; Bh[:, 0] = 0          # CA_FAILURE_MODE=1
print("PNPNPN, M0 lost, pinv hover u:", np.linalg.pinv(Bh) @ [0, 0, 0, -3.0])
for k in range(6):
    print(f"lost M{k}: PNPNPN {margins(hexa(PNPNPN), k)}  PPNNPN {margins(hexa(PPNNPN), k)}")
```

```text
PNPNPN, M0 lost, pinv hover u: [-0.    0.75  0.75 -0.    0.75  0.75]
lost M0: PNPNPN [1.5  0.   0.   1.73 0.   0.1 ]  PPNNPN [1.   1.   0.58 1.73 0.1  0.03]
lost M1: PNPNPN [1.5  0.   1.73 1.73 0.1  0.  ]  PPNNPN [1.   1.   1.73 1.73 0.1  0.1 ]
lost M2: PNPNPN [1.5  0.   1.73 0.   0.   0.1 ]  PPNNPN [1.   0.   1.73 0.   0.   0.1 ]
lost M3: PNPNPN [0.   1.5  1.73 0.   0.1  0.  ]  PPNNPN [0.   1.   1.73 0.   0.1  0.  ]
lost M4: PNPNPN [0.   1.5  1.73 1.73 0.   0.1 ]  PPNNPN [1.   1.   1.73 1.73 0.1  0.1 ]
lost M5: PNPNPN [0.   1.5  0.   1.73 0.1  0.  ]  PPNNPN [1.   1.   0.58 1.73 0.03 0.1 ]
```

**Як це читати.** Перший рядок — команда кожного з шести моторів (0 — стоїть, 1 — повний газ), коли мотор M0 вимкнено і апарат висить. Кожен рядок `lost Mk` вимикає один мотор і показує для двох схем обертання шість чисел: який момент мотори, що лишилися, ще можуть дати в кожен бік, у порядку +крен, −крен, +тангаж, −тангаж, +рискання, −рискання. 0 означає, що в цей бік апарат повернутися не може взагалі.

У PNPNPN псевдообернена (при T/W = 2, W = 3) ставить протилежний мотор M3 у 0, а чотири інші працюють на 75 %. За будь-якої відмови залишається щонайменше два нулі, завжди в один бік за креном і в один за рисканням. Апарат висить, але порив із «нульового» боку відпрацювати вже нічим. PPNNPN переживає відмови M0, M1, M4 і M5 із запасом за всіма шістьма напрямками, а при відмові M2 або M3 теж залишається з нулями. Висновок для проєкту: гекса сама по собі від відмови мотора не страхує. Потрібні розкладка обертання, перевірена таким розрахунком, і запас тяги: у PNPNPN чотири мотори несуть усю вагу, тобто кожен у 1.5 раза більше за норму.

### Крок 5. Нахил моторів
```python
P, KM = [(0.174, 0.174), (-0.174, -0.174), (0.174, -0.174), (-0.174, 0.174)], [0.05, 0.05, -0.05, -0.05]
def tilted(deg):
    s, c = np.sin(np.radians(deg)), np.cos(np.radians(deg))
    return [dict(p=(x, y, 0), km=k, a=(-y / np.hypot(x, y) * np.sign(k) * s,
                                       x / np.hypot(x, y) * np.sign(k) * s, -c)) for (x, y), k in zip(P, KM)]
B0 = effectiveness(tilted(0))
for d in (0, 5, 10, 15):
    Bt = effectiveness(tilted(d))
    print(f"tilt {d:2d} deg: yaw x{Bt[2,0]/B0[2,0]:.2f}  Fz x{Bt[5,0]/B0[5,0]:.3f}")
print("CA_ROTOR0_AX/AY/AZ @10 deg:", np.round(tilted(10)[0]["a"], 3))
```

```text
tilt  0 deg: yaw x1.00  Fz x1.000
tilt  5 deg: yaw x1.43  Fz x0.996
tilt 10 deg: yaw x1.84  Fz x0.985
tilt 15 deg: yaw x2.24  Fz x0.966
CA_ROTOR0_AX/AY/AZ @10 deg: [-0.123  0.123 -0.985]
```

**Як це читати.** Кожен рядок нахиляє чотири мотори на вказаний кут: `yaw x` — у скільки разів зростає момент рискання, `Fz x` — яка частка вертикальної тяги лишається. Останній рядок — вісь мотора 0 при нахилі 10°, яку треба ввести в PX4.

{{diagram:chart-alloc-tilt|Нахил моторів на 10° по дотичній дає ×1.84 до моменту рискання ціною 1.5 % вертикальної тяги. Через нормування PX4 фізичне підсилення контуру рискання зростає в стільки ж разів, тож налаштування рискання треба перевірити заново.}}

У нормованій матриці PX4 стовпець рискання залишається [1 1 −1 −1], тому момент на одиницю команди зростає з 1.30 до 2.39 (×1.84). Той самий `MC_YAWRATE_K` тепер дає в 1.84 раза жорсткіший контур.

### Крок 6. Перенесення в прошивки й PX4 SITL
PX4: `CA_AIRFRAME` = 0 (Multirotor), `CA_ROTOR_COUNT` = 4, `CA_ROTORn_PX/PY` з кроку 2, `CA_ROTORn_KM` = ±0.05; в Actuators → Geometry звір схему й Direction CCW. Документація (Actuators): «The X, Y, Z positions are in FRD coordinate frame, relative to the centre of gravity». Відмова гекси в SITL (PX4 1.17, цитати з документації SIH і Failure Injection): збирання `make px4_sitl sihsim_hex`, потім `SYS_FAILURE_EN` = 1, `CA_FAILURE_MODE` = 1, зліт, у pxh `failure motor off -i 1`, повернення `failure motor ok -i 1`. За вихідним кодом 1.17 інжекція лише зупиняє мотор (`motor_stop_mask`, у консолі «Stopping motors»). З матриці його прибирає детектор відмови, і тоді в консолі з'являється «Removing motor from allocation». У логу (Flight Review / pyulog) дивись `control_allocator_status.motor_stop_mask`, `handled_motor_failure_mask`, `unallocated_torque`, `actuator_motors.control[0..5]`. Якщо мотор прибрано, очікування за кроком 4 таке: протилежний близько 0, решта близько 75 % при T/W 2.

Betaflight (конфігурація, у контейнері не виконувалася; стовпець pitch узято з оберненим знаком, roll і pitch зведено до ±1):

```text
mixer CUSTOM
mmix reset
mmix 0 0.929 -1.000  1.000 -1.000
mmix 1 1.071 -1.000 -1.000  0.647
mmix 2 0.929  1.000  1.000  1.000
mmix 3 1.071  1.000 -1.000 -0.647
save
```

Порядок моторів як у QUADX: 0 — RR, 1 — FR, 2 — RL, 3 — FL. ArduPilot (`FRAME_CLASS` = 15, `SCR_ENABLE` = 1, скрипт у `APM/scripts/`, у контейнері не виконувався):

```lua
MotorsMatrix:add_motor_raw(0, -0.707,  0.707,  0.647, 1)  -- front right, CCW
MotorsMatrix:add_motor_raw(1,  0.707, -0.707,  1.0,   3)  -- rear left, CCW
MotorsMatrix:add_motor_raw(2,  0.707,  0.707, -0.647, 4)  -- front left, CW
MotorsMatrix:add_motor_raw(3, -0.707, -0.707, -1.0,   2)  -- rear right, CW
MotorsMatrix:set_throttle_factor(0, 1.071)
MotorsMatrix:set_throttle_factor(1, 0.929)
MotorsMatrix:set_throttle_factor(2, 1.071)
MotorsMatrix:set_throttle_factor(3, 0.929)
assert(MotorsMatrix:init(4), "Failed to init MotorsMatrix")
motors:set_frame_string("deadcat 7")
```

`set_throttle_factor` працює лише до `init()` і лише в класі 15. Коефіцієнти тут у частках тяги: лінеаризацію в газ роблять `THR_MDL_FAC` / `MOT_THST_EXPO`.

### Перехід на реальне залізо
1. **Пропи знято**, АКБ через smoke stopper. PX4: Actuators → Enable sliders (або Identify & Assign Motors для PWM); ArduPilot: Motor Test, порядок A-B-C-D = testing order; Betaflight: вкладка Motors. Документація PX4 прямо пише: «Remove the propellers from motors before assigning outputs or any testing».
2. Для кожного мотора: місце на рамі збігається зі схемою, напрямок обертання збігається з `KM` / знаком yaw (стрічка на дзвоні), у disarmed мотор не крутиться, на minimum крутиться впевнено.
3. Знаки без пропів: армити в Stabilize/Acro, нахилити раму рукою вправо — праві мотори мають розкрутитися; повернути за рисканням — має зрости пара, що компенсує поворот. Інакше помилка в знаку стовпця.
4. **Пропи ставлять лише зараз.** Зависання 30–60 с на висоті 1–2 м, у відкритому місці, нікого ближче 15 м (для 7″ і більших та для X8 — 30 м). Критерій переривання: апарат зносить при нейтральних стіках або будь-який мотор вище 90 % → посадка.
5. Лог зависання: PX4 — `actuator_motors`, ArduPilot — `RCOU.C1…C4`, Betaflight — `motor[0..3]`. На dead cat відношення середніх передніх виходів до задніх має збігтися з кроком 2 в межах ±5 %: в `actuator_motors` PX4 це тяга (1.15, `THR_MDL_FAC` застосовується пізніше, у драйвері виходу), у командах ArduPilot і Betaflight — близько √1.15 ≈ 1.07, якщо тяга зростає як квадрат команди. Середні виходи CW-пари й CCW-пари різняться не більше ніж на 5 %, інакше мотор перекошено або `KM` неправильний.

Самоперевірка: лабораторну виконано, коли: (SITL/розрахунок) стовпці mix свого фрейму й відношення навантажень пораховано в Python і пояснено геометрією (спершу відтворено dead cat із кроку 2: передні мотори навантажені на 15.4 % сильніше, і це відношення плечей 0.15/0.13); таблицю насичення з кроку 3 повторено для свого фрейму з висновком, яка вісь поступається першою; у SIH-гексі після `failure motor off -i 1` у логу є ненульовий `motor_stop_mask`, записано, чи спрацювало видалення з матриці (`handled_motor_failure_mask`), а виходи моторів порівняно з прогнозом кроку 4; (залізо) тест моторів без пропів збігся зі схемою за місцем і напрямком усіх моторів, а лог зависання показує відношення виходів у межах ±5 % від розрахунку й жоден мотор не вище 90 %.

## diagnostics
- **Симптом:** під час відриву апарат різко перевертається
  - Можлива причина: неправильний порядок або напрямок мотора чи переплутано знак стовпця (у Betaflight знак pitch протилежний PX4/ArduPilot).
  - Що зробити: зняти пропи, тест моторів по одному, перевірка знаків нахилом рами рукою (крок 3 переходу на залізо).
- **Симптом:** на різких кренових маневрах рискання «відпускає» й апарат доповертає
  - Можлива причина: штатна десатурація — рискання зрізається першим (PX4 `MINIMUM_YAW_MARGIN`, ArduPilot `MOT_YAW_HEADROOM`, Betaflight `pidsum_limit_yaw`).
  - Що зробити: підняти T/W або запас за газом; на ArduPilot підняти `MOT_YAW_HEADROOM`; на PX4 перевірити `control_allocator_status.unallocated_torque[2]`.
  - Що видно в логу: рискання в насиченні на піках крену, `actuator_saturation` ≠ 0.
- **Симптом:** перекидання або «провалювання» при нульовому газі на зниженні
  - Можлива причина: airmode вимкнено, на малому газі крен стискається (у кроці 3 — до 16 %).
  - Що зробити: `MC_AIRMODE` = 1 після налаштування (PX4), `ACRO_OPTIONS` біт 0 (ArduPilot), AIRMODE (Betaflight); у PX4 airmode за рисканням потребує тумблера арму.
- **Симптом:** після заміни рами або нахилу моторів рискання осцилює
  - Можлива причина: нормування PX4 зберігає команду, а фізичне підсилення зросло (×1.84 при 10°).
  - Що зробити: знизити `MC_YAWRATE_K`/P пропорційно зростанню ефективності й заново налаштувати.
- **Симптом:** гекса після відмови мотора крутиться за рисканням і її зносить
  - Можлива причина: PNPNPN без запасу в частині напрямків; `CA_FAILURE_MODE` = 0 або детектор не спрацював (немає телеметрії струму ESC для `FD_ACT_*`).
  - Що зробити: T/W ≥ 3, перевірити розкладку (PPNNPN), увімкнути `CA_FAILURE_MODE` = 1 і перевірити детектор у SITL.
  - Наслідки: без обробки відмови PX4 і далі розподіляє момент на мертвий мотор, і помилка зростає до втрати керування.
- **Симптом:** ArduPilot зі скриптовою матрицею не армиться
  - Можлива причина: `SCR_ENABLE` = 0, скрипт не в `APM/scripts/`, `init()` раніше за `add_motor_raw`, `FRAME_CLASS` ≠ 15.
  - Що зробити: повідомлення скрипта в GCS, порядок викликів, перезавантаження після зміни `FRAME_CLASS`.

## checklist
- Можу записати стовпець B для мотора за положенням, віссю, CT і KM
- Розумію, навіщо PX4 нормує матрицю і як це змінює підсилення після зміни геометрії
- Знаю, хто поступається першим під час насичення в PX4, ArduPilot і Betaflight
- Порахував навантаження моторів свого фрейму на зависанні
- Розумію, чому гекса PNPNPN після відмови не має запасу в частині напрямків
- Переніс матрицю в mmix / Lua / CA_* із правильними знаками
- Перевірив мотори без пропів і звірив лог зависання з розрахунком

## references
- PX4 Guide: Control Allocation (Mixing) | https://docs.px4.io/v1.18/en/concept/control_allocation.html | primary | A
- PX4 Guide: Actuator Configuration and Testing | https://docs.px4.io/v1.18/en/config/actuators.html | primary | A
- PX4 Guide: System Failure Injection | https://docs.px4.io/v1.18/en/debug/failure_injection.html | primary | A
- PX4 source: ActuatorEffectivenessRotors.cpp (v1.17.0) | https://raw.githubusercontent.com/PX4/PX4-Autopilot/v1.17.0/src/modules/control_allocator/VehicleActuatorEffectiveness/ActuatorEffectivenessRotors.cpp | primary | A
- PX4 source: ControlAllocationSequentialDesaturation.cpp (v1.17.0) | https://raw.githubusercontent.com/PX4/PX4-Autopilot/v1.17.0/src/lib/control_allocation/control_allocation/ControlAllocationSequentialDesaturation.cpp | primary | A
- PX4 source: control_allocator module.yaml (CA_* parameters, v1.17.0) | https://raw.githubusercontent.com/PX4/PX4-Autopilot/v1.17.0/src/modules/control_allocator/module.yaml | primary | A
- ArduPilot source: AP_MotorsMatrix.cpp (Copter-4.7.2; у 4.6.3 алгоритм той самий) | https://raw.githubusercontent.com/ArduPilot/ardupilot/Copter-4.7.2/libraries/AP_Motors/AP_MotorsMatrix.cpp | primary | A
- ArduPilot example: MotorMatrix_fault_tolerant_hex.lua | https://raw.githubusercontent.com/ArduPilot/ardupilot/Copter-4.6.3/libraries/AP_Scripting/examples/MotorMatrix_fault_tolerant_hex.lua | primary | A
- Betaflight: Mixer (mmix, mixer_type) | https://betaflight.com/docs/wiki/guides/current/Mixer | primary | A
- Betaflight source: mixer.c (тег 2025.12.5; функції мікшування ті самі, що в 4.5) | https://raw.githubusercontent.com/betaflight/betaflight/2025.12.5/src/main/flight/mixer.c | primary | A

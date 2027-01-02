---
id: ros2-app-arch
title: "Архітектура бортового застосунку на ROS 2: вузли, lifecycle, watchdog"
level: L3
readingTime: 65 хв
firmware: ROS 2 Jazzy · PX4 1.18 · ArduPilot 4.7
status: published
added: 2026-11-08
tags:
  - ROS 2
  - архітектура
  - lifecycle
  - watchdog
  - deployment
  - QoS
  - executor
related:
  - ros2-basics
  - ros2-px4
  - eng-systems
  - comp-raspberry
next:
  - ros2-nav
source: i18n/en/content/ros2/ros2-app-arch.md
source_hash: 940767f3fce0
---

## summary
Один вузол, який робить усе, працює рівно до першої помилки в найненадійнішій частині — зазвичай у сприйнятті. Бортовий застосунок має переживати падіння камери, зависання нейромережі й перезапуск процесу, не втрачаючи керованості апарата. Модуль дає архітектуру, яка це забезпечує: поділ на міст, сприйняття, рішення й захисти; керовані вузли (lifecycle) з явними станами; watchdog свіжості даних з рівнями OK/DEGRADED/FAILSAFE і гістерезисом; параметри й конфігурація; контейнери й автозапуск; налагодження за bag і профілювання. Лабораторна: скелет із чотирьох вузлів, у якому вбивство вузла сприйняття переводить систему в DEGRADED, а втрата позиції — у FAILSAFE, і це перевіряють тести. Без ROS перевіряються QoS-матриця графа за правилом RxO і модель executor: вона показує, чому MultiThreadedExecutor без власних груп колбеків не рятує уставки від завислого інференсу.

## theory
### Чотири ролі
| Роль | Що робить | Чого не робить | Критичність |
|---|---|---|---|
| **Міст** (агент uXRCE-DDS / AP_DDS / MAVROS) | перекладає протокол автопілота в топіки | не ухвалює рішень | критична |
| **Сприйняття** | камера/лідар → цілі, перешкоди, поза | не командує апаратом | некритична (деградація) |
| **Рішення** (місія, автомат станів) | вибирає уставки за цілями й станом | не читає датчики напряму | критична |
| **Захисти** (watchdog, геозона застосунку, батарея) | стежать за свіжістю й межами, мають право вето | не планують | критична |

{{diagram:ros2-graph|Чотири ролі в графі вузлів: міст, сприйняття, рішення, захисти.}}

Правило спрямованості:
- рішення підписане на сприйняття і на захисти
- захисти можуть зупинити рішення
- сприйняття не знає про рішення
Жоден некритичний вузол не має бути на шляху «статус автопілота → уставки».

### Керовані вузли (lifecycle)
Звичайний вузол починає працювати одразу під час запуску. Lifecycle-вузол (`rclpy.lifecycle` / `rclcpp_lifecycle`) проходить явні стани: **unconfigured → inactive → active → finalized**, з переходами `configure`, `activate`, `deactivate`, `cleanup`, `shutdown`, кожен — зі своїм колбеком, який може повернути помилку. Що це дає на борту:
- конфігурацію (відкрити камеру, завантажити модель) відокремлено від роботи — помилку видно до зльоту;
- вузол можна «поставити на паузу» (deactivate) без убивства процесу — наприклад, вимкнути сприйняття під час посадки;
- менеджер (`nav2_lifecycle_manager` або свій) піднімає систему в правильному порядку і знає, хто не піднявся.

{{diagram:ros2-lifecycle|Стани lifecycle-вузла: конфігурацію відокремлено від роботи, пауза — без убивства процесу.}}

Механіка, яку треба знати точно (дизайн-документ managed nodes і реалізація `rcl_lifecycle`, гілка jazzy):
- Крім чотирьох основних є **перехідні** стани: Configuring, Activating, Deactivating, CleaningUp, ShuttingDown і ErrorProcessing. Поки виконується колбек переходу, вузол перебуває в перехідному стані.
- Колбек повертає `TransitionCallbackReturn.SUCCESS`, `FAILURE` або `ERROR`. FAILURE в `on_configure` повертає вузол в Unconfigured, FAILURE в `on_activate` — в Inactive (`default_state_machine.c`, перехід `ON_ACTIVATE_FAILURE`). ERROR і необроблений виняток ведуть в ErrorProcessing. Звідти успішний `on_error` повертає вузол в Unconfigured, неуспішний переводить у Finalized. Практичне правило: «немає файлу моделі» — це FAILURE (можна виправити й повторити), «драйвер камери впав» — ERROR.
- У неактивному стані **мовчать лише lifecycle-видавці** (`create_lifecycle_publisher`; `publish()` обгорнуто перевіркою «чи ввімкнено»). Таймери, підписки й звичайні видавці продовжують працювати. Тому таймер створюють в `on_activate` і видаляють в `on_deactivate`, інакше «пауза» сприйняття й далі навантажує CPU.
- Керувати вузлом можна ззовні: сервіси `/<вузол>/change_state`, `get_state`, `get_available_transitions`, топік `/<вузол>/transition_event`; у CLI — `ros2 lifecycle set /perception configure`, `ros2 lifecycle get /perception`. У launch-файлі це роблять `launch_ros.actions.LifecycleNode` і `LifecycleTransition`. Nav2 має готовий менеджер (`nav2_lifecycle_manager`): параметри `node_names`, `autostart` (типово `false`), `bond_timeout` (4.0 с). Вузол має тримати bond — так робить `nav2_util::LifecycleNode`. Звичайний LifecycleNode з rclpy або rclcpp bond не має, тому для власних вузлів ставлять `bond_timeout: 0.0`, інакше менеджер не підніме систему («unable to be reached … by bond»). Якщо bond рветься, менеджер робить жорстке скидання всієї групи (deactivate → cleanup).

Скелет вузла сприйняття на rclpy (Jazzy). API звірено з вихідним кодом rclpy гілки jazzy; у пісочниці курсу ROS 2 немає, тому код не запускали:

```python
import os
import rclpy
from rclpy.lifecycle import LifecycleNode, LifecycleState, TransitionCallbackReturn
from rclpy.qos import qos_profile_sensor_data
from geometry_msgs.msg import PointStamped

class Perception(LifecycleNode):
    def __init__(self):
        super().__init__("perception")
        self.declare_parameter("model_path", "/opt/models/det.onnx")
        self.pub = None
        self.timer = None

    def on_configure(self, state: LifecycleState) -> TransitionCallbackReturn:
        path = self.get_parameter("model_path").value
        if not os.path.exists(path):
            self.get_logger().error(f"model not found: {path}")
            return TransitionCallbackReturn.FAILURE          # back to Unconfigured, visible before take-off
        self.pub = self.create_lifecycle_publisher(PointStamped, "targets", qos_profile_sensor_data)
        return TransitionCallbackReturn.SUCCESS

    def on_activate(self, state: LifecycleState) -> TransitionCallbackReturn:
        self.timer = self.create_timer(1 / 15, self.step)    # work starts only here
        return super().on_activate(state)                    # enables lifecycle publishers

    def on_deactivate(self, state: LifecycleState) -> TransitionCallbackReturn:
        self.destroy_timer(self.timer)                       # timers do NOT pause by themselves
        self.timer = None
        return super().on_deactivate(state)

    def on_cleanup(self, state: LifecycleState) -> TransitionCallbackReturn:
        self.destroy_lifecycle_publisher(self.pub)
        self.pub = None
        return TransitionCallbackReturn.SUCCESS

    def on_shutdown(self, state: LifecycleState) -> TransitionCallbackReturn:
        if self.timer:                                       # shutdown may come straight from Active
            self.destroy_timer(self.timer)
            self.timer = None
        return TransitionCallbackReturn.SUCCESS

    def step(self):
        msg = PointStamped()
        msg.header.stamp = self.get_clock().now().to_msg()
        self.pub.publish(msg)

def main():
    rclpy.init()
    rclpy.spin(Perception())

if __name__ == "__main__":
    main()
```

### Watchdog свіжості
Кожне вхідне повідомлення має максимальний допустимий вік. Watchdog (`examples/ros2-docker/.../watchdog.py`, без ROS усередині) зберігає час останнього повідомлення для кожного входу й видає один рівень системи:
- **OK** — усе свіже;
- **DEGRADED** — застарів некритичний вхід (цілі від камери): місія триває, функцію (супровід) призупинено;
- **FAILSAFE** — застарів критичний вхід (статус автопілота, поза): рішення перестає командувати й запитує утримання/посадку.

**Гістерезис:** вхід вважається відновленим, лише якщо він свіжий безперервно `recover_s` (наприклад, 1 с) — інакше камера, яка «блимає», вмикатиме й вимикатиме супровід кілька разів на секунду. Watchdog — окремий вузол із власним таймером; він сам не командує автопілотом, а публікує рівень, на який підписане рішення. Останній рубіж — сам автопілот. PX4 через `COM_OF_LOSS_T` виходить з Offboard у режим із `COM_OBL_RC_ACT`. ArduPilot лишається в GUIDED і через `GUID_TIMEOUT` зупиняється й зависає: у лозі це видно з обнулення цільової швидкості, а не з події failsafe. Якщо впаде весь застосунок, апарат не летітиме далі за останньою уставкою.

### Параметри й конфігурація
Усе, що відрізняється між апаратами (зміщення камери, пороги, частоти, імена топіків), — у YAML-параметрах, які передають через launch. Колбек `add_on_set_parameters_callback` перевіряє нові значення (діапазон, тип) і може їх відхилити — так оператор не виставить у полі поріг 10 м замість 1 м. Секрети (ключі VPN, токени хмари) — не в параметрах ROS, а у файлах із правами доступу або в змінних оточення сервісу.

Порядок перевірки в rclpy (Jazzy, `node.py`) такий. `add_pre_set_parameters_callback` може виправити або доповнити список до перевірки. `add_on_set_parameters_callback` відповідає `SetParametersResult(successful=False, reason=...)`, і тоді зміну відхиляють повністю. `add_post_set_parameters_callback` викликається після застосування: там перестворюють те, що залежить від параметра. Діапазон і «лише читання» оголошують ще під час `declare_parameter` через `ParameterDescriptor` (`floating_point_range`, `read_only=True`), тож для простих меж власний колбек не потрібен. YAML для launch — `<ім'я_вузла>: ros__parameters: {...}`, по файлу на апарат: `quad_07.yaml` лежить у git поруч із конфігом автопілота (`eng-ci-configs`).

### Процеси, вузли й компоненти
Межа процесу — це межа відмови. Вузол, який упав із винятком або якого вбив OOM-killer, забирає із собою все, що працює в його процесі. Звідси правило розміщення: **сприйняття — у власному процесі**, окремо від рішення й захистів. Тоді `kill -9` детектора з лабораторної дає DEGRADED, а не тишу на всьому борту.

Зворотний бік — копіювання. Кадр 1280×720 RGB займає 2.76 МБ, і за 30 кадр/с міжпроцесна передача через DDS ганяє близько 83 МБ/с. Для важких потоків у C++ є **композиція**. Вузли оформлюють компонентами (`rclcpp_components`, макрос `RCLCPP_COMPONENTS_REGISTER_NODE`) і вантажать в один контейнер: `component_container` (один потік), `component_container_mt` (MultiThreadedExecutor), `component_container_isolated` (власний executor на кожен компонент). У launch це роблять `ComposableNodeContainer` і `ComposableNode` з `extra_arguments=[{"use_intra_process_comms": True}]`. Усередині процесу повідомлення передається вказівником, без серіалізації. У rclpy механізму компонентів немає (висновок із документації: композицію описано лише для rclcpp), тому Python-вузли — окремі процеси. Типове розкладання: драйвер камери й детектор — один контейнер C++ (спільна відмова допустима, обидва стосуються сприйняття); рішення, watchdog і міст — власні процеси.

### Executors і групи колбеків
Executor вирішує, який готовий колбек і в якому потоці виконувати. Варіанти:
- `SingleThreadedExecutor` (типово в `rclpy.spin`) — один потік: колбеки йдуть суворо по черзі;
- `MultiThreadedExecutor(num_threads)` — пул потоків. У rclpy типово потоків стільки, скільки ядер доступно процесу (`os.sched_getaffinity`; `executors.py`, гілка jazzy);
- подієві: `rclcpp::experimental::executors::EventsExecutor`, у rclpy `rclpy.experimental.EventsExecutor` (експериментальний; з'явився в Kilted і бекпортований у Jazzy з rclpy 7.1.4, квітень 2025; у Humble немає); у Lyrical для rclcpp додано `rclcpp::executors::EventsCBGExecutor` — багатопотоковий, за примітками до випуску на 10–15 % менше CPU, ніж Single/MultiThreaded.

Паралельно чи ні, вирішують **групи колбеків**. `MutuallyExclusiveCallbackGroup` виконує свої колбеки по одному, `ReentrantCallbackGroup` дозволяє запускати їх одночасно, зокрема той самий колбек. Головна пастка: вузол має типову групу, і вона **MutuallyExclusive** (`node.py`: `_default_callback_group = MutuallyExclusiveCallbackGroup()`). Якщо просто замінити executor на MultiThreaded і не рознести колбеки по групах, нічого не зміниться: інференс і таймер уставок лишаться в одній взаємовиключній групі. Модель з лабораторної (крок 3) показує це числами. Однопотоковий executor і MultiThreaded з типовою групою дають однаковий максимальний розрив уставок — 402 мс, і пропущено 19 % тиків таймера. Окрема група для інференсу повертає рівні 50 мс.

{{diagram:ros2-executor-gaps|В одній групі з інференсом таймер уставок 20 Гц чекає: зависання на 400 мс рве потік уставок на 400 мс; інференс у власній групі на другому потоці лишає рівний крок 50 мс.}}

Два застереження для Python. Перше: потоки rclpy — звичайні потоки Python. Чистий Python-код тримає GIL, тому паралельності немає; numpy і onnxruntime відпускають GIL на час обчислень, тоді потоки допомагають. Друге: для важкого сприйняття надійніший окремий процес. Розрив у 402 мс не перевищує `COM_OF_LOSS_T` (PX4 1.17/1.18, типово 1.0 с) і `GUID_TIMEOUT` (3 с), але зависання під час завантаження моделі або збирання сміття понад секунду вже виводить PX4 з Offboard (`ros2-px4`), а ArduPilot через 3 с зупиняє апарат у GUIDED.

### QoS за класами топіків
Сумісність рахують за моделлю «запитано проти запропонованого» (RxO). Зв'язок є, лише якщо за **кожною** політикою підписник запитує не більше, ніж пропонує видавець:
- reliability (BEST_EFFORT < RELIABLE)
- durability (VOLATILE < TRANSIENT_LOCAL)
- deadline (запитаний не коротший за запропонований)
- liveliness (AUTOMATIC < MANUAL_BY_TOPIC)
- lease duration
У разі несумісності винятку немає: у лог пишеться попередження «incompatible QoS», підписник мовчить, а в обох сторін спрацьовують події `requested/offered incompatible QoS`. Основи й діагностику `topic info -v` розібрано в `ros2-basics`; тут — вибір профілю за роллю топіка.

{{lesson:ros2-basics|QoS з нуля: чому підписка RELIABLE на BEST_EFFORT-видавця PX4 мовчить і як це побачити в `ros2 topic info -v`.}}

| Клас топіка | Reliability | Durability | History / depth | Deadline | Приклад і джерело |
|---|---|---|---|---|---|
| Потік датчика (камера, IMU, цілі детектора) | BEST_EFFORT | VOLATILE | KEEP_LAST 1–5 | період × 2 (орієнтир курсу) | `qos_profile_sensor_data`: BEST_EFFORT, VOLATILE, depth 5 (`rmw/qos_profiles.h`) |
| Телеметрія автопілота | як пропонує міст | як пропонує міст | KEEP_LAST 1–5 | — | PX4 `/fmu/out/*`: BEST_EFFORT + TRANSIENT_LOCAL (`uxrce_dds_client/utilities.hpp:79-80`); AP `/ap/pose/filtered`: BEST_EFFORT, VOLATILE, depth 5 |
| Уставки й команди автопілотові | BEST_EFFORT (приймальний бік) | VOLATILE | KEEP_LAST 1 | — | читач PX4 `/fmu/in/*`: BEST_EFFORT, VOLATILE (`utilities.hpp:136-137`); AP `/ap/cmd_vel`: BEST_EFFORT, depth 5 |
| Стан «на запит тих, хто запізнився» (рівень watchdog, режим місії) | RELIABLE | TRANSIENT_LOCAL | KEEP_LAST 1 | — | AP `/ap/status`: RELIABLE + TRANSIENT_LOCAL, depth 1 (`AP_DDS_Topic_Table.h:324-331`) |
| Параметри, сервіси | RELIABLE | VOLATILE | 1000 / 10 | — | `qos_profile_parameters` depth 1000, сервіси — VOLATILE, щоб перезапущений сервер не отримав старих запитів |

Чому так. Стара уставка чи кадр марні: повторна доставка RELIABLE лише додасть затримку під час втрат у Wi-Fi. Рівень системи, навпаки, потрібен навіть підписникові, який запізнився: вузол рішення, перезапущений systemd через 2 с, має одразу дізнатися, що зараз FAILSAFE, а не чекати наступної зміни. Для цього слугує TRANSIENT_LOCAL, і він працює, лише якщо його виставили **обидві** сторони. Deadline — вбудований у DDS детектор свіжості: підписка з `deadline = 0.2 с` отримує подію «requested deadline missed», якщо цілі не надходять 0.2 с. Це добрий вхід для watchdog, але не заміна йому: гістерезису в deadline немає. З правила RxO випливає пастка: видавець із deadline 0.2 с і підписник, який запитав 0.15 с, не з'єднаються взагалі.

### Дистрибутиви ROS 2 на листопад 2026

| Дистрибутив | Випуск | Кінець підтримки | Платформа Tier 1 | Для борту зараз |
|---|---|---|---|---|
| Humble Hawksbill (LTS) | травень 2022 | травень 2027 | Ubuntu 22.04 | лише підтримка старих проєктів |
| Jazzy Jalisco (LTS) | травень 2024 | травень 2029 | Ubuntu 24.04 | основний вибір; на ньому `examples/ros2-docker` курсу |
| Kilted Kaiju | травень 2025 | листопад–грудень 2026 | Ubuntu 24.04 | не починати: підтримка закінчується |
| Lyrical Luth (LTS) | 22 травня 2026 | травень 2031 | Ubuntu 26.04 | нові проєкти, якщо образ companion уже на 26.04 |

Терміни — за сторінкою Distributions документації ROS 2 і REP 2000; Lyrical у REP 2000 поки немає, його платформа — за сторінкою Supported Platforms. Для Kilted вони розходяться: сторінка називає грудень 2026, REP 2000 — листопад 2026. Вузли різних дистрибутивів не зобов'язані з'єднуватися між собою, тому companion, наземна станція з ROS і bag-плеєр мають стояти на одному дистрибутиві.

### Розгортання
- **Контейнер**: образ з ROS 2, залежностями й твоїм пакетом; версія образу = версія бортового ПЗ. `docker compose` з `restart: unless-stopped` і `network_mode: host` (DDS discovery всередині контейнерів із bridge-мережею складніший).
- **Автозапуск**: systemd-сервіс, який запускає `ros2 launch` (або compose) після мережі й після появи послідовного порту (`After=`, `BindsTo=dev-ttyAMA0.device`).
- **Логи**: `ros2 bag record` ключових топіків із розбиттям на файли (`-d/--max-bag-duration` у секундах, `-b/--max-bag-size` у байтах; кільцеве видалення старих файлів `--max-bag-files` з'явилося в rosbag2 Lyrical і потребує одного з двох попередніх прапорців, у Humble, Jazzy і Kilted його немає — місце на диску там чистить власний скрипт або таймер systemd) + journald; після інциденту — вивантаження bag разом з логом автопілота.
- **Час**: chrony/NTP на companion, синхронізація з автопілотом (TIMESYNC/uXRCE) — інакше bag і лог автопілота не зіставляються.

### Налагодження й профілювання
- Відтворення bag у вузли рішення й захистів (модуль ros2-basics) — основний інструмент.
- `ros2 topic hz/bw/delay` — частота, пропускна здатність і затримка відносно `header.stamp`.
- Профілювання: `top`/`htop` за процесами, `py-spy record` для Python-вузлів, `ros2_tracing` (LTTng) для затримок колбеків; на Jetson — `tegrastats` (CPU/GPU/температура).
- Executor: важкі колбеки (нейромережа) — в окремій групі колбеків (`MutuallyExclusiveCallbackGroup`) з `MultiThreadedExecutor`, інакше таймер уставок 20 Гц чекатиме закінчення інференсу.

### Довідкова таблиця API (Jazzy; відмінності інших дистрибутивів позначено)

| Що | rclpy | rclcpp / CLI | Примітка |
|---|---|---|---|
| Lifecycle-вузол | `rclpy.lifecycle.LifecycleNode` (аліас `Node`) | `rclcpp_lifecycle::LifecycleNode` | колбеки `on_configure/activate/deactivate/cleanup/shutdown/error` |
| Результат переходу | `TransitionCallbackReturn.SUCCESS / FAILURE / ERROR` | `CallbackReturn::SUCCESS / FAILURE / ERROR` | FAILURE в activate → Inactive, ERROR → ErrorProcessing |
| Видавець, який мовчить в Inactive | `create_lifecycle_publisher` | `create_publisher` у lifecycle-вузла | таймери й підписки самі на паузу не стають |
| Керування переходами | сервіс `/<вузол>/change_state` | `ros2 lifecycle set/get/list/nodes` | launch: `LifecycleNode`, `LifecycleTransition` |
| Менеджер | — | `nav2_lifecycle_manager` | `autostart` = false, `bond_timeout` = 4.0 с (0.0 для вузлів без bond) |
| Executors | `SingleThreadedExecutor`, `MultiThreadedExecutor(num_threads)` | `rclcpp::executors::*` | rclpy: потоків = кількість доступних ядер |
| Подієвий executor | `rclpy.experimental.EventsExecutor` (Kilted; Jazzy з rclpy 7.1.4) | `rclcpp::experimental::executors::EventsExecutor` (експериментальний); `rclcpp::executors::EventsCBGExecutor` (Lyrical) | у Humble для rclpy немає |
| Групи колбеків | `MutuallyExclusiveCallbackGroup`, `ReentrantCallbackGroup` | ті самі в `rclcpp::CallbackGroupType` | типова група вузла — MutuallyExclusive |
| Композиція | немає | `rclcpp_components`, `component_container(_mt/_isolated)` | `use_intra_process_comms: True` |
| QoS-профілі | `qos_profile_sensor_data`, `QoSProfile(depth=10)` | `rclcpp::SensorDataQoS()`, `rclcpp::QoS(10)` | типово RELIABLE, VOLATILE, KEEP_LAST 10 |
| Перевірка параметрів | `add_pre_set_/add_on_set_/add_post_set_parameters_callback` | ті самі в rclcpp | `ParameterDescriptor(read_only, floating_point_range)` |
| Запис bag | — | `ros2 bag record -d 60 -b 500000000` | `--max-bag-files` лише з Lyrical |

### Місце в системі

- **Отримує:** статус і позу автопілота через міст (`ros2-px4`, `ros2-ardupilot`); цілі від вузла сприйняття (`per-cv`); час, синхронізований з автопілотом.
- **Віддає:** уставки від вузла рішення — мостові й далі автопілотові; рівень OK/DEGRADED/FAILSAFE — рішенню; bag ключових топіків — для розбору разом з логом автопілота (`ros2-basics`). Останній рубіж лишається за автопілотом: таймаути Offboard і GUIDED.
- **Якщо помилитися тут:** інференс в одному executor з таймером уставок → потік 20 Гц рветься → PX4 виходить з Offboard (`ros2-px4`). Немає синхронізації часу companion з автопілотом → bag і лог автопілота не зіставляються, розбір інциденту неможливий (`ap-logs`).

## practice
> **Паспорт лабораторної**
> - **Мета:** зібрати застосунок із чотирьох вузлів з watchdog, перевірити QoS і executor моделями без ROS, відпрацювати відмови сприйняття й моста в SITL і налаштувати автозапуск
> - **Обладнання та ПЗ:** Python 3 і pytest; ROS 2 Jazzy і SITL (`examples/ros2-docker`), systemd або compose; для заліза — companion з автопілотом, `stress-ng`, `tegrastats`, `htop`
> - **Вихідні дані:** `test/test_watchdog.py` і `watchdog.py` в `examples/ros2-docker/ws/src/uav_ros2_labs`; профілі QoS мостів PX4 1.17/1.18 і ArduPilot 4.7.3 у скрипті QoS-матриці
> - **Кроки:** 1–3 — Python без ROS (тести watchdog, QoS-матриця, модель executor), 4–6 — SITL (скелет із чотирьох вузлів, відмови, автозапуск); перехід на залізо — стіл без пропелерів, потім прив'язний політ
> - **Очікуваний результат:** пояснення `test_hysteresis_on_flapping_input`; QoS-матриця власного графа; вивід моделі executor; логи обох відмов у SITL; усі чотири вузли в `ros2 node list` після перезавантаження
> - **Критерії зарахування:** приклад QoS — рівно чотири NO, власний граф — жодного; модель — розрив 402 / 402 / 50 мс, 115 / 115 / 0 пропущених тиків, 45 кадрів; на залізі уставки під навантаженням не нижче 18 Гц; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** за MultiThreadedExecutor уставки рвуться на час інференсу — колбеки в типовій групі (MutuallyExclusive); вузол рішення після перезапуску не бачить FAILSAFE — видавець рівня VOLATILE, потрібен TRANSIENT_LOCAL з обох боків; після перезавантаження не стартує — сервіс раніше за мережу чи порт (`After=`, `BindsTo=`)
> - **Безпека:** пропелери зняті на залізі; стоп, якщо уставки йдуть після FAILSAFE, втрату не помічено або вузла немає; `decision_node` лише в польовому режимі (`OffboardFSM(field_mode=True)`), без запитів арму; політ після чотирьох пунктів і SITL, дію в разі втрати offboard задано: прив'язний або зависання 2–3 м, нікого ближче 15 м (7″+ та X8 — 30 м), геозона, спершу зліт пілота; стрибок уставки, режим без команди, FAILSAFE або похибка висоти > 0.5 м — Position/LOITER: перемикач в інше положення й назад, стік газу в середині

Кроки 1–3 — чистий Python, їх запущено в пісочниці курсу, вивід вставлено без змін. Крокам 4–6 потрібні ROS 2 Jazzy і SITL (`examples/ros2-docker`): у пісочниці, де писався модуль, ROS 2 не встановлено, тому їхній результат описано як очікуваний, а критерії дано для перевірки в себе.

### Крок 1. Тести watchdog
```bash
cd examples/ros2-docker/ws/src/uav_ros2_labs
python -m pytest -q test/test_watchdog.py
```
**Де запускати.** `examples/ros2-docker` — тека репозиторію курсу: отримай її командою `git clone https://github.com/irreligious86/UAV-Education.git` і починай із теки `UAV-Education`. Цьому кроку не потрібен ROS, лише pytest (`python3 -m pip install pytest`, у віртуальному оточенні, якщо pip відповідає `externally-managed-environment`, як у `tools-overview`); файл із тестами сам додає теку пакета в шлях імпорту. Якщо в системі немає команди `python`, набирай `python3`. `5 passed` означає, що пройшли всі п'ять тестів файлу; тест, що впав, друкує своє ім'я і рядок, на якому впав.

Результат у пісочниці (Python 3.13): `5 passed in 0.01s`. Розбери `test_hysteresis_on_flapping_input`. Вхід `targets` зник на 1 с, повернувся на 0.5 с — рівень усе ще DEGRADED; ще 0.6 с — OK. Поясни чому.

### Крок 2. QoS-матриця власного графа без ROS
Перш ніж запускати вузли, перевір, чи з'єднаються вони. Скрипт нижче реалізує правила RxO з документації ROS 2 (reliability, durability, deadline, liveliness, lease duration). Профілі мостів узято з вихідного коду: PX4 1.17/1.18 `uxrce_dds_client/utilities.hpp`, ArduPilot 4.7.3 `AP_DDS_Topic_Table.h`. Додай у `cases` усі топіки свого застосунку з профілями, які ти збираєшся задати.

```python
"""Request-vs-offered QoS check (rules: ROS 2 docs, 'QoS compatibilities'). No ROS needed."""
INF = float("inf")                      # "default" duration = unspecified = infinite
REL = {"best_effort": 0, "reliable": 1}
DUR = {"volatile": 0, "transient_local": 1}
LIV = {"automatic": 0, "manual_by_topic": 1}

def compatible(pub, sub):
    """pub offers, sub requests; returns list of reasons why there is NO connection."""
    why = []
    if REL[pub["rel"]] < REL[sub["rel"]]:
        why.append("reliability: BEST_EFFORT offered, RELIABLE requested")
    if DUR[pub["dur"]] < DUR[sub["dur"]]:
        why.append("durability: VOLATILE offered, TRANSIENT_LOCAL requested")
    if pub.get("deadline", INF) > sub.get("deadline", INF):
        why.append(f"deadline: offered {pub.get('deadline', INF)} s > requested {sub.get('deadline', INF)} s")
    if LIV[pub.get("liv", "automatic")] < LIV[sub.get("liv", "automatic")]:
        why.append("liveliness: AUTOMATIC offered, MANUAL_BY_TOPIC requested")
    if pub.get("lease", INF) > sub.get("lease", INF):
        why.append("lease duration: offered longer than requested")
    return why

DEFAULT = dict(rel="reliable", dur="volatile")            # rmw_qos_profile_default, depth 10
SENSOR = dict(rel="best_effort", dur="volatile")          # rmw_qos_profile_sensor_data, depth 5
cases = [
    # topic, publisher (offered), subscriber (requested)
    ("/fmu/out/vehicle_odometry  PX4 -> default sub", dict(rel="best_effort", dur="transient_local"), DEFAULT),
    ("/fmu/out/vehicle_odometry  PX4 -> sensor_data", dict(rel="best_effort", dur="transient_local"), SENSOR),
    ("/fmu/in/trajectory_setpoint default pub -> PX4", DEFAULT, dict(rel="best_effort", dur="volatile")),
    ("/ap/pose/filtered          AP  -> default sub", dict(rel="best_effort", dur="volatile"), DEFAULT),
    ("/ap/status                 AP  -> latched sub", dict(rel="reliable", dur="transient_local"),
     dict(rel="reliable", dur="transient_local")),
    ("/app/level  watchdog default -> latched sub", DEFAULT, dict(rel="reliable", dur="transient_local")),
    ("/app/targets 10 Hz, deadline 0.2 -> sub deadline 0.15", dict(SENSOR, deadline=0.2), dict(SENSOR, deadline=0.15)),
    ("/app/targets 10 Hz, deadline 0.2 -> sub deadline 0.5", dict(SENSOR, deadline=0.2), dict(SENSOR, deadline=0.5)),
]
for name, p, s in cases:
    why = compatible(p, s)
    print(f"{'OK ' if not why else 'NO '} {name}" + ("" if not why else "\n      " + "; ".join(why)))
```

**Як запустити і як читати.** Збережи блок як `qos_matrix.py` і запусти `python3 qos_matrix.py`; йому вистачає стандартної бібліотеки Python. Кожен випадок починається з `OK` (підписник отримуватиме топік) або `NO`, далі топік і хто публікує якому профілю підписника. Під рядком `NO` рядок із відступом називає налаштування QoS, яке не збіглося: що пропонує видавець і що запитує підписник.

```text
NO  /fmu/out/vehicle_odometry  PX4 -> default sub
      reliability: BEST_EFFORT offered, RELIABLE requested
OK  /fmu/out/vehicle_odometry  PX4 -> sensor_data
OK  /fmu/in/trajectory_setpoint default pub -> PX4
NO  /ap/pose/filtered          AP  -> default sub
      reliability: BEST_EFFORT offered, RELIABLE requested
OK  /ap/status                 AP  -> latched sub
NO  /app/level  watchdog default -> latched sub
      durability: VOLATILE offered, TRANSIENT_LOCAL requested
NO  /app/targets 10 Hz, deadline 0.2 -> sub deadline 0.15
      deadline: offered 0.2 s > requested 0.15 s
OK  /app/targets 10 Hz, deadline 0.2 -> sub deadline 0.5
```

Два рядки NO знайомі з `ros2-basics`: типовий підписник (RELIABLE) на BEST_EFFORT-телеметрію. Третій — архітектурна помилка цього модуля: watchdog публікує рівень типовим профілем (VOLATILE), а вузол рішення запитав TRANSIENT_LOCAL, щоб після перезапуску одразу дізнатися поточний рівень. Зв'язку немає взагалі. Виправлення — TRANSIENT_LOCAL у видавця. Четвертий — deadline: підписник хоче повідомлень частіше, ніж обіцяє видавець. Уставки в PX4 з типовим видавцем (RELIABLE) з'єднуються: RELIABLE пропонує більше, ніж запитує BEST_EFFORT.

### Крок 3. Модель executor: хто кого чекає
Модель — не rclpy, а його правила в 46 рядках: N потоків; як у rclpy (`_wait_for_ready_callbacks`), готові таймери беруться раніше за готові підписки, серед рівних — найстаріший; взаємовиключна група виконує по одному колбеку, прострочений таймер спрацьовує один раз (пропущені періоди не надолужуються), камера має KEEP_LAST 1. Навантаження: таймер уставок 20 Гц (1 мс), watchdog 10 Гц, інференс 15 кадр/с по 60 мс, раз на 3 с — зависання на 400 мс (збирання сміття, довантаження моделі). 30 с модельного часу.

```python
"""Executor model (not rclpy): N worker threads; like rclpy, ready timers are taken before ready
subscriptions, then the oldest first; a MutuallyExclusive
group runs one callback at a time; a node's default group is MutuallyExclusive; an overdue timer fires
once (missed periods are skipped), the camera subscription is KEEP_LAST 1."""
SOURCES = [("setpoint", 0.050, 0.001),        # 20 Hz timer, 1 ms
           ("watchdog", 0.100, 0.0005),       # 10 Hz timer
           ("inference", 1 / 15, 0.060)]      # camera 15 Hz, 60 ms per frame

def simulate(threads, group_of, T=30.0):
    jobs = []
    for name, per, cost in SOURCES:
        for k in range(round(T / per)):
            stall = name == "inference" and k > 0 and k % 45 == 0      # 400 ms stall every 3 s
            jobs.append((k * per, name, 0.400 if stall else cost))
    jobs.sort()
    free, busy, late, starts, skipped = [0.0] * threads, {}, [], [], {"setpoint": 0, "inference": 0}
    while jobs:
        w = min(range(threads), key=free.__getitem__)
        now = free[w]
        for src in ("setpoint", "watchdog", "inference"):
            due = [j for j in jobs if j[1] == src and j[0] <= now]
            for old in due[:-1]:                  # only the newest tick / frame survives
                jobs.remove(old)
                if src in skipped:
                    skipped[src] += 1
        ready = [j for j in jobs if j[0] <= now and busy.get(group_of[j[1]], 0) <= now]
        if not ready:                             # sleep until something can run
            free[w] = min(max(j[0], busy.get(group_of[j[1]], 0)) for j in jobs)
            continue
        ready.sort(key=lambda j: (j[1] == "inference", j[0]))    # timers first, then subscriptions
        t, name, cost = ready[0]
        jobs.remove(ready[0])
        free[w] = busy[group_of[name]] = now + cost
        if name == "setpoint":
            starts.append(now); late.append(now - t)
    gaps = [b - a for a, b in zip(starts, starts[1:])]
    late.sort()
    return max(gaps), late[int(0.99 * len(late))], skipped["setpoint"], skipped["inference"]

for label, n, groups in [
        ("SingleThreadedExecutor, one default group", 1, dict(setpoint="A", watchdog="A", inference="A")),
        ("MultiThreaded(2), one default group", 2, dict(setpoint="A", watchdog="A", inference="A")),
        ("MultiThreaded(2), inference in own ME group", 2, dict(setpoint="A", watchdog="A", inference="B"))]:
    gap, p99, sp, fr = simulate(n, groups)
    print(f"{label:<45s} max gap {gap*1000:3.0f} ms  p99 late {p99*1000:3.0f} ms  "
          f"setpoints skipped {sp:3d}  frames dropped {fr}")
```

**Як запустити і як читати.** Збережи блок як `executor_model.py` і запусти `python3 executor_model.py`; йому теж вистачає стандартної бібліотеки. Один рядок на варіант виконавця:
- найдовший проміжок між двома уставками
- наскільки запізнюються уставки на 99-му процентилі
- скільки тиків уставок пропущено
- скільки кадрів камери викинув колбек інференсу

```text
SingleThreadedExecutor, one default group     max gap 402 ms  p99 late  43 ms  setpoints skipped 115  frames dropped 45
MultiThreaded(2), one default group           max gap 402 ms  p99 late  43 ms  setpoints skipped 115  frames dropped 45
MultiThreaded(2), inference in own ME group   max gap  50 ms  p99 late   0 ms  setpoints skipped   0  frames dropped 45
```

Перші два рядки збігаються: другий потік простоює, бо всі колбеки лежать у типовій групі, а вона MutuallyExclusive. Максимальний розрив уставок 402 мс — зависання 400 мс плюс залишок кроку: одразу після зависання таймер іде раніше за наступний кадр. 115 зі 600 тиків таймера пропущено. Навіть без зависань (заміни `k % 45 == 0` на `False`) колбек 60 мс в одній групі з таймером 50 мс з'їдає 63 тики зі 600: розрив сягає 67 мс, запізнення p99 — 43 мс. Окрема група для інференсу повертає рівний крок 50 мс без пропусків. 45 втрачених кадрів однакові в усіх варіантах: за 30 с дев'ять зависань, кожне пропускає п'ять кадрів, і KEEP_LAST 1 їх викидає — після зависання детектор бере свіжий кадр, а не надолужує чергу. Поекспериментуй сам. За `threads=1` і різних груп розрив знову 402 мс: без другого потоку групи не допомагають. За інференсу 80 мс (повільніше за камеру: 66.7 мс на кадр) втрачається вже 102 кадри, а уставки з окремою групою йдуть із кроком 50 мс.

### Крок 4. Скелет із чотирьох вузлів
Збери пакет `uav_app` з вузлами `bridge_monitor` (підписка на статус/позу автопілота), `perception_stub` (публікує цілі 10 Гц, падає за командою), `watchdog_node` (обгортка `watchdog.py`, публікує рівень і причини), `decision_node` (автомат з ros2-px4, підписаний на рівень). Launch-файл із параметрами з YAML. Профілі QoS — з таблиці теорії й перевірені кроком 2: рівень watchdog RELIABLE + TRANSIENT_LOCAL, цілі — `qos_profile_sensor_data`; `perception_stub` — lifecycle-вузол за скелетом з теорії, колбек інференсу — у власній групі.

### Крок 5. Відмова сприйняття й позиції
У SITL: запусти місію супроводу (`perception_stub` дає ціль), потім `kill -9` процесу сприйняття → рівень DEGRADED, апарат утримує позицію, місія не переривається аварійно; підніми вузол назад → через `recover_s` OK. Потім зупини міст (агента) → FAILSAFE, рішення припиняє уставки; переконайся за логом автопілота, що спрацював його власний таймаут (PX4 — вихід з Offboard; ArduPilot — зупинка в GUIDED, цільова швидкість обнуляється). Додатково: `ros2 lifecycle set /perception_stub deactivate` — цілі перестають публікуватися без убивства процесу, рівень DEGRADED; `activate` — знову OK через `recover_s`.

### Крок 6. Автозапуск
Оформи systemd-юніт (або compose з restart) для companion: старт після мережі, перезапуск у разі падіння, кільцевий запис bag. Перезавантаж машину/контейнер і переконайся, що система піднялася сама: без жодної ручної команди `ros2 node list` показує всі чотири вузли. Автомат з ros2-px4 у типовому режимі (SITL) цього не забезпечує: він виходить з WAIT_READY, щойно позиція валідна, і за секунду запитує арм. Тому `decision_node` використовує його польовий режим (`OffboardFSM(field_mode=True)`): вихід з WAIT_READY лише за явною командою (виклик сервісу або тумблер пілота), коли апарат уже заармлено, і жодних запитів арму чи посадки (перевірено в `test/test_offboard_fsm_field.py`); перевір тестом, що автозапущений `decision_node` лишається в WAIT_READY і не надсилає команди арму під час завантаження й після перезапуску. На апараті автозапуск перевіряють зі знятими пропелерами.

### Перехід на реальне залізо
На companion з підключеним автопілотом, **пропелери зняті**, живлення від АКБ через штатний BEC.
1. Запусти систему через systemd, `ros2 topic hz` на уставках: 20 ± 1 Гц (орієнтир курсу).
2. Навантаж CPU (`stress-ng --cpu 0 --timeout 60s` або реальний інференс на повній роздільності), дивись `ros2 topic hz` і `tegrastats`/`htop`: частота уставок не має падати нижче 18 Гц (орієнтир курсу: 10 % від номіналу). Якщо падає, отже, важкий колбек не винесено у власну групу чи власний процес.
3. `kill -9` вузла сприйняття: рівень DEGRADED за час `max_age` входу цілей, OK — через `recover_s` після перезапуску.
4. Від'єднай кабель моста (UART/Ethernet): FAILSAFE на companion, а в лозі автопілота — його власний таймаут: PX4 через `COM_OF_LOSS_T` (1.0 с) виходить з Offboard, ArduPilot через `GUID_TIMEOUT` (3 с) зупиняється, лишаючись у GUIDED.
Припиняй і розбирайся за будь-якої з ознак: уставки йдуть після FAILSAFE, автопілот не помітив втрати потоку, після перезавантаження піднялися не всі чотири вузли. Лише після проходження всіх чотирьох пунктів і прогону того самого застосунку в SITL — прив'язний політ або зависання на 2–3 м, нікого ближче 15 м (для 7″ і більших та для X8 — 30 м), геозону задано, задано дію в разі втрати offboard (PX4 `COM_OBL_RC_ACT` 0 Position або 4 Land; ArduPilot `GUID_TIMEOUT` 3 с); пілот армить і злітає вручну й тримає перемикач режиму; явна команда старту `decision_node` — лише після зльоту, а уставка на цей політ — утримання поточної точки (без `alt` і квадрата автомата ros2-px4: з ними вузол підніме апарат на 5 м над точкою старту й облетить квадрат 10 м). Переривання: Position/LOITER за будь-якого стрибка уставки, зміни режиму без команди, переходу рівня у FAILSAFE або похибки висоти понад 0.5 м. Offboard/GUIDED увімкнув сам вузол, тому перемикач стоїть там само, де під час зльоту, а обидва автопілоти реагують лише на зміну його положення: клацни в Altitude/ALT_HOLD і назад, стік газу в середині. Спершу перевір це в SITL.

Самоперевірка: лабораторну виконано, коли проходять тести watchdog і твоє пояснення `test_hysteresis_on_flapping_input` збігається з еталоном нижче, скелет із чотирьох вузлів відпрацьовує обидві відмови в SITL (логи збережено): після `kill -9` сприйняття рівень DEGRADED, апарат утримує позицію, а після повернення вузла рівень знову OK через `recover_s`; після зупинки моста — FAILSAFE, рішення припиняє уставки, і в лозі автопілота видно його власний таймаут; після перезавантаження система піднімається без ручних команд; скрипт кроку 2 на власному графі не дає жодного рядка NO, а на прикладі видає рівно чотири NO з причинами reliability, reliability, durability, deadline; модель кроку 3 дає 402 / 402 / 50 мс максимального розриву, 115 / 115 / 0 пропущених тиків і 45 втрачених кадрів, а за `threads=1` і різних груп — знову 402 мс; на залізі частота уставок під навантаженням CPU не нижча за 18 Гц.

**Еталон для самоперевірки.** Після 0.5 с відновлення рівень ще DEGRADED, бо вхід вважається відновленим, лише якщо він свіжий безперервно `recover_s` (наприклад, 1 с), а 0.5 с менше. Типові неправильні:
1. супровід вмикається й вимикається кілька разів на секунду — гістерезису немає або `recover_s` замалий
2. після перезавантаження застосунок не стартує — сервіс запускається раніше, ніж з'явилися мережа чи послідовний порт (`After=`, `BindsTo=`)
3. під час падіння сприйняття місія перервалася аварійно — некритичний вузол опинився на шляху «статус автопілота → уставки».
4. MultiThreadedExecutor поставлено, а уставки все одно рвуться на час інференсу — колбеки лишилися в типовій групі вузла (MutuallyExclusive).
5. Вузол рішення після перезапуску «не бачить» FAILSAFE, доки рівень не зміниться, — видавець рівня VOLATILE, потрібен TRANSIENT_LOCAL з обох боків.

## diagnostics
- **Симптом:** під час зависання нейромережі апарат «підвисає» з уставками
  - Можлива причина: інференс і таймер уставок в одному потоці executor-а.
  - Що зробити: окремі групи колбеків, MultiThreadedExecutor, або сприйняття — окремий процес.
- **Симптом:** супровід вмикається й вимикається кілька разів на секунду
  - Можлива причина: немає гістерезису відновлення входу.
  - Що зробити: recover_s ≥ 0.5–1 с.
- **Симптом:** після перезавантаження companion застосунок не стартує
  - Можлива причина: сервіс стартує раніше, ніж з'явився послідовний порт/мережа.
  - Що зробити: залежності systemd (After/BindsTo), повторні спроби підключення в мості.
- **Симптом:** bag і лог автопілота не зіставляються за часом
  - Можлива причина: годинник companion не синхронізовано.
  - Що зробити: chrony, використовувати мітки часу автопілота в повідомленнях.
- **Симптом:** поставив `MultiThreadedExecutor`, а уставки все одно рвуться на час інференсу
  - Можлива причина: усі колбеки в типовій групі вузла, а вона MutuallyExclusive.
  - Що зробити: інференс — у власну `MutuallyExclusiveCallbackGroup` (параметр `callback_group=` у підписки/таймера), перевірити моделлю кроку 3; для чистого Python — окремий процес (GIL).
- **Симптом:** перезапущений вузол рішення не знає поточного рівня, доки той не зміниться
  - Можлива причина: рівень публікується VOLATILE; або TRANSIENT_LOCAL виставлено лише з одного боку (у підписника — зв'язку немає взагалі).
  - Що зробити: RELIABLE + TRANSIENT_LOCAL, depth 1 у видавця і підписника; перевірити `ros2 topic info -v`.
- **Симптом:** сприйняття в стані Inactive, а CPU й далі навантажений
  - Можлива причина: таймер або підписку створено в конструкторі/`on_configure` — в Inactive мовчать лише lifecycle-видавці.
  - Що зробити: створювати таймер в `on_activate`, видаляти в `on_deactivate`.
- **Симптом:** вузол не переходить в Active, `ros2 lifecycle get` показує unconfigured
  - Можлива причина: `on_configure` повернув FAILURE (немає файлу моделі, камера не відкрилася) — так і задумано.
  - Що зробити: читати лог вузла до зльоту; менеджер з `autostart` має зупинити підйом системи, а не злітати без сприйняття.
- **Симптом:** підписка з deadline мовчить, у лозі «incompatible QoS ... DEADLINE»
  - Можлива причина: підписник запитав deadline коротший, ніж пропонує видавець.
  - Що зробити: deadline підписника ≥ deadline видавця; перевірити парою в скрипті кроку 2.

## references
- ROS 2 — Managed nodes (lifecycle) design | https://design.ros2.org/articles/node_lifecycle.html | primary | A
- ROS 2 Jazzy — Executors and callback groups | https://docs.ros.org/en/jazzy/Concepts/Intermediate/About-Executors.html | primary | A
- ROS 2 Jazzy — Quality of Service settings (RxO compatibility, QoS events) | https://docs.ros.org/en/jazzy/Concepts/Intermediate/About-Quality-of-Service-Settings.html | primary | A
- ROS 2 — Distributions (release and EOL dates) | https://docs.ros.org/en/rolling/Releases.html | primary | A
- REP 2000 — ROS 2 releases and target platforms | https://github.com/ros-infrastructure/rep/blob/master/rep-2000.rst | primary | A
- rclpy (jazzy) — executors.py, callback_groups.py, node.py, lifecycle/ | https://github.com/ros2/rclpy/tree/jazzy/rclpy/rclpy | primary | A
- rcl_lifecycle — default_state_machine.c (переходи FAILURE/ERROR) | https://github.com/ros2/rcl/blob/jazzy/rcl_lifecycle/src/default_state_machine.c | primary | A
- rmw — qos_profiles.h (профілі sensor_data, default, parameters) | https://github.com/ros2/rmw/blob/jazzy/rmw/include/rmw/qos_profiles.h | primary | A
- rosbag2 — ros2bag record verb (прапорці -d, -b, --max-bag-files) | https://github.com/ros2/rosbag2/blob/rolling/ros2bag/ros2bag/verb/record.py | primary | A
- PX4 v1.18 — uxrce_dds_client utilities.hpp (QoS записувачів і читачів) | https://github.com/PX4/PX4-Autopilot/blob/v1.18.0/src/modules/uxrce_dds_client/utilities.hpp | primary | A
- ArduPilot 4.7.3 — AP_DDS_Topic_Table.h (QoS топіків /ap/*) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.3/libraries/AP_DDS/AP_DDS_Topic_Table.h | primary | A
- ros2_tracing | https://github.com/ros2/ros2_tracing | primary | A
- Nav2 — lifecycle manager | https://api.nav2.org/nav2-jazzy/html/md_nav2_lifecycle_manager_README.html | primary | A

## checklist
- Розділяю застосунок на міст, сприйняття, рішення й захисти з правильними залежностями
- Використовую lifecycle-вузли й розумію їхні стани
- Будую watchdog свіжості з рівнями й гістерезисом
- Виношу конфігурацію в параметри з перевіркою значень
- Розгортаю в контейнері з автозапуском і кільцевим записом bag
- Налагоджую за bag і профілюю вузли, розношу важкі колбеки по групах
- Вибираю QoS за класом топіка й перевіряю пари за правилом RxO до запуску
- Розумію, що дає і чого не дає MultiThreadedExecutor без власних груп колбеків
- Вибираю дистрибутив за терміном підтримки (Jazzy до 2029, Lyrical до 2031)

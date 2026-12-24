---
id: emb-basics
title: "Embedded: переривання, таймери, DMA, RTOS"
level: L3
readingTime: 40 хв
firmware: будь-яка прошивка (приклади звірено з Betaflight 2026.6.2 і ArduPilot 4.7.3)
status: published
added: 2026-11-08
tags:
  - embedded
  - FreeRTOS
  - переривання
  - DMA
  - ESP32
related:
  - comp-esp32
  - emb-protocols
  - fw-reading
next:
  - emb-protocols
source: i18n/en/content/companion/emb-basics.md
source_hash: 77439e7a618d
---

## summary
Польотний контролер на STM32 опитує гіроскоп 8000 разів на секунду, рахує PID, надсилає DShot чотирьом ESC, приймає CRSF, пише лог і малює OSD — на одному ядрі. Це можливо лише тому, що залізо виконує роботу без процесора (DMA, таймери), а події приходять перериваннями. Модуль пояснює ці механізми на рівні, потрібному для читання прошивок і написання власних пристроїв: переривання та пріоритети, таймери й захоплення/генерація, DMA, планувальник Betaflight, FreeRTOS в ESP32 і NuttX у PX4, джитер і чому `delay()` в основному циклі — аварія. Лабораторна на ESP32: дві задачі FreeRTOS, черга, апаратний таймер, вимірювання джитера, блокування — показане й усунене.

## theory
### Чим зайнятий процесор польотного контролера
Бюджет на 8 кГц — 125 мкс на цикл. Гіроскоп по SPI на 8+ МГц читає 14 байт за ~15 мкс — якщо чекати в циклі; з DMA — 0 мкс процесорного часу. PID за трьома осями на F4 (168 МГц) — ~10–20 мкс, фільтри — стільки ж, DShot — через таймер+DMA (0 мкс), CRSF — UART із перериванням/DMA. Залишок — для задач нижчого рівня (`src/main/fc/tasks.c`): `TASK_RX` — подієво, за надходженням кадру, із запасним періодом 33 Гц, `TASK_SERIAL` 100 Гц, `TASK_BATTERY_CURRENT` 50 Гц, `TASK_OSD` за `osd_framerate_hz`, `TASK_GPS` 100 Гц (500 Гц, поки в буфері приймання є байти), blackbox — на дільнику від циклу PID. Betaflight — кооперативний планувальник без RTOS (`scheduler.c`): кожна задача має бажаний період, пріоритет і оцінку часу; критичні задачі (gyro/PID) нічого не витісняють — планувальник просто не запускає задачу нижчого рівня, якщо її оцінка часу виконання (`anticipatedExecutionTime`) не вміщається до наступного циклу гіроскопа; решта чекають «дірки».

### Переривання
Переривання — апаратний сигнал, який призупиняє поточний код і викликає обробник (ISR). Джерела:
- готовий байт UART
- завершився DMA
- спрацював таймер
- фронт на ніжці (EXTI — так гіроскоп повідомляє «дані готові», Betaflight `gyro_sync` за EXTI)
Правила ISR: коротко (мікросекунди), без блокувальних викликів і `printf`, без виділення пам'яті; важку роботу — у задачу через прапорець/чергу. **Пріоритети** (NVIC у Cortex-M): переривання з вищим пріоритетом витісняє ISR з нижчим; гіроскоп/DShot — вище, UART-лог — нижче. На ESP32 — `ESP_INTR_FLAG_LEVEL1..3`, ISR в IRAM (`IRAM_ATTR`), на іншому ядрі — через чергу.

### Таймери
Лічильник, який тактується від шини й уміє:
- генерувати переривання за періодом (планувальник, періодичні задачі)
- **PWM** (compare)
- **захоплення** вхідного фронту (input capture — вимірювання ширини імпульсу PWM-приймача)
- запускати DMA за подією (DShot: таймер + DMA записує послідовність тривалостей у регістр compare — так один кадр DShot із 16 біт іде без участі процесора)
Роздільна здатність — такт таймера: при 84 МГц — 12 нс.

### DMA
Контролер прямого доступу до пам'яті копіює дані периферія ↔ пам'ять за подіями без процесора: приймання UART у кільцевий буфер, читання SPI-гіроскопа, вивід DShot, запис на SD. Обмеження: кількість каналів/потоків та їхня прив'язка до периферії (у STM32F4 конфлікти DMA-потоків — реальна причина, чому на деяких платах не можна одночасно DShot на всі мотори і, наприклад, LED-стрічку — target-файли Betaflight описують саме це), когерентність кешу на F7/H7 (буфери в некешованій пам'яті або `SCB_Clean/InvalidateDCache`).

### RTOS: задачі, пріоритети, черги
FreeRTOS (ESP32; PX4 працює на NuttX — іншій RTOS з тими самими поняттями задач, пріоритетів і черг): задачі з пріоритетами і власним стеком; витісняльний планувальник — задача з вищим пріоритетом завжди отримує ядро, коли готова; однакові — за часом (tick типово 100 Гц в ESP-IDF, `CONFIG_FREERTOS_HZ`; в Arduino-ESP32 — 1000 Гц). Примітиви: **черга** (ISR → задача, задача → задача, копіює дані, потокобезпечна), **семафор/нотифікація** (сигнал «подія»), **м'ютекс** (захист спільного ресурсу — шини I2C), **таймер** (програмний, у контексті демона — не для точних періодів). Точний період: `vTaskDelayUntil` (фіксований період від останнього пробудження, а не від кінця роботи) або апаратний таймер + нотифікація.

### Джитер і блокування
Джитер — розкид фактичного періоду. Причини:
- ISR з довгою роботою
- задача з вищим пріоритетом
- кеш-промахи
- `delay()`/очікування в циклі (busy-wait)
- логування через `printf` з критичної задачі
- флеш-операції (на ESP32 запис у flash зупиняє виконання коду з flash на іншому ядрі, якщо він не в IRAM)
Норма для контуру керування: джитер < 5–10% періоду; PX4 і Betaflight вимірюють і логують його (`DEBUG_CYCLETIME`, PX4 `perf`).

**Чому блокування в основному циклі — аварія**: задача керування чекає UART 50 мс → 400 пропущених циклів на 8 кГц → дані гіроскопа застаріли, стрибок D-term, мотори «смикаються»; у гіршому разі watchdog перезавантажує контролер у польоті. Звідси правило: контур керування нічого не чекає — лише читає готові дані.

{{diagram:emb-blocking-timeline|50 мс очікування UART — це 400 невиконаних циклів на 8 кГц; правильний цикл не чекає, байти збирає переривання або DMA в кільцевий буфер.}}

### Watchdog
Апаратний таймер, який перезавантажує МК, якщо його не «годують». Betaflight/ArduPilot/PX4 його використовують: зависання = перезавантаження (краще, ніж вічне «мотори на останньому значенні»); в ArduPilot за нього відповідає біт 0 `BRD_OPTIONS` (на платах ChibiOS типово ввімкнений), подробиці пишуться в повідомлення логу `WDOG`. На ESP32 — task watchdog на idle-задачі: задача без `vTaskDelay` блокує idle → TWDT спрацьовує.

{{diagram:fc-loop-125us|Один цикл 8 кГц: читання гіроскопа через DMA, фільтри, PID і мікшер, кадр DShot через DMA; переривання UART вклинюється, залишок циклу — повільні задачі (порядок величин, не точний профіль).}}

### Місце в системі

- **Отримує:** сигнал «дані готові» від гіроскопа і самі дані по SPI (`f-fc-sensors`, `emb-protocols`); кадри CRSF по UART (`link-protocols`).
- **Віддає:** цикл «гіроскоп → PID → DShot» з малим джитером — моторам через ESC (`f-motors-esc`); залишок часу — OSD, blackbox, телеметрії (`bf-intro`).
- **Якщо помилитися тут:** блокувальне очікування в контурі керування → пропущені цикли, стрибок D-term, мотори смикаються; схоже на погане налаштування, а видно в `tasks` як перевантаження і джитер (`bf-intro`). LED-стрічка на DMA-потоці або таймері мотора → DShot ламається, мотор не стартує; карта таймерів — `bf-led-buzzer`.

## practice
> **Паспорт лабораторної**
> - **Мета:** побудувати на ESP32 дві задачі FreeRTOS із чергою, виміряти джитер періоду 1 мс, зламати його пріоритетом і блокувальним записом, полагодити й знайти планувальник у Betaflight та ArduPilot
> - **Обладнання і ПЗ:** ESP32 (ESP-IDF або Arduino-FreeRTOS), `esp_timer` з диспетчеризацією з ISR, вивід у файл; вихідний код Betaflight і ArduPilot
> - **Вихідні дані:** немає; код задач `sensor_task` і `uart_task` — у тексті першого кроку
> - **Кроки:** 1–3 — плата ESP32 на столі (дві задачі й черга, 10 с виводу, джитер за `dt_us`, поломка busy-wait на пріоритеті 11 і запис у flash у `sensor_task`); 4 — читання прошивки (`src/main/fc/core.c`, `ArduCopter/Copter.cpp`)
> - **Очікуваний результат:** середнє, std, максимум і гістограма `dt_us` до поломки, з поломкою і після ремонту; ланцюжок задач циклу Betaflight і таблиця `scheduler_tasks[]` ArduPilot
> - **Критерії зарахування:** до поломки середнє `dt_us` ≈ 1000, std < 10 мкс, max < 50 мкс; на пріоритеті 11 джитер — мілісекунди (або TWDT); з пріоритетом 3 і записом у flash в окремій задачі числа — як до поломки; повністю — у «Самоперевірці» наприкінці
> - **Типові помилки:** std і max не повернулися — блокувальний виклик лишився в `sensor_task`; перезавантаження з «Task watchdog got triggered» — задача не віддає ядро; збій в ISR — не-ISR-safe виклик (printf, malloc, звичайний xQueueSend) або код не в IRAM
> - **Безпека:** лише плата ESP32 і вихідний код, без моторів і силової батареї — фізичних ризиків немає

### Крок 1. Дві задачі й черга (ESP32, ESP-IDF або Arduino-FreeRTOS)
```c
// sensor task: hardware timer notifies every 1 ms; reads IMU (or fakes it) and pushes a sample
static QueueHandle_t q;
static TaskHandle_t sensorTask;
static void IRAM_ATTR on_timer(void *arg) {           // ISR: just notify
  BaseType_t hp = pdFALSE;
  vTaskNotifyGiveFromISR(sensorTask, &hp);
  if (hp) esp_timer_isr_dispatch_need_yield();   // not portYIELD_FROM_ISR() in an esp_timer ISR callback
}
static void sensor_task(void *arg) {
  int64_t last = esp_timer_get_time();
  for (;;) {
    ulTaskNotifyTake(pdTRUE, portMAX_DELAY);          // wait for timer ISR
    int64_t now = esp_timer_get_time();
    sample_t s = { .t_us = now, .dt_us = (int32_t)(now - last) }; last = now;
    s.gyro = read_gyro();                             // SPI/I2C read, non-blocking driver
    xQueueSend(q, &s, 0);                             // never block the control task
  }
}
static void uart_task(void *arg) {                    // lower priority: formats and prints
  sample_t s;
  for (;;) if (xQueueReceive(q, &s, portMAX_DELAY)) printf("%lld,%ld,%.2f\n", (long long)s.t_us, (long)s.dt_us, s.gyro);
}
// app_main: q = xQueueCreate(64, sizeof(sample_t)); create sensor_task prio 10, uart_task prio 3;
// esp_timer periodic 1000 us -> on_timer with dispatch_method = ESP_TIMER_ISR (needs CONFIG_ESP_TIMER_SUPPORTS_ISR_DISPATCH_METHOD); default ESP_TIMER_TASK runs the callback in the esp_timer task, not an ISR
```
Збирання, запуск, 10 с виводу у файл.

**Як зібрати й запустити.** Блок — не ціла програма: це дві задачі, обробник таймера і, у двох останніх рядках коментаря, те, що має зробити `app_main`. Потрібні ESP-IDF (інсталятор Espressif або розширення ESP-IDF для VS Code) і плата ESP32 на USB; мотори й датчики не потрібні: поки немає IMU, нехай `read_gyro()` повертає константу. У терміналі створи проєкт командою `idf.py create-project jitter_lab`, встав блок у `main/jitter_lab.c` і допиши: підключення заголовків (`freertos/FreeRTOS.h`, `freertos/task.h`, `freertos/queue.h`, `esp_timer.h`, `stdio.h`), структуру `sample_t` з полями `t_us`, `dt_us` і `gyro` та `app_main`, як сказано в коментарі (`xTaskCreate` для обох задач, `esp_timer_create` з `dispatch_method = ESP_TIMER_ISR`, потім `esp_timer_start_periodic(timer, 1000)`). Виконай `idf.py set-target esp32` і `idf.py menuconfig`; там натисни `/`, знайди `ESP_TIMER_SUPPORTS_ISR_DISPATCH_METHOD` з коментаря й увімкни. У тому самому меню підніми швидкість консолі, інакше замір губить дані: рядок займає близько 20 байтів, 1000 рядків за секунду — це близько 20 кБ/с, а 115200 бод переносять близько 11.5 кБ/с (10 біт на байт), тобто лише близько 570 рядків за секунду. На 115200 черга заповнюється, `xQueueSend` з нульовим очікуванням викидає зайві відліки, а `uart_task` ніколи не чекає, тож може спрацювати task watchdog. Встанови Component config → ESP System Settings → Channel for console output → Custom UART, потім UART console baud rate = 921600 (в Arduino-FreeRTOS: `Serial.begin(921600)` і та сама швидкість у моніторі порту). Проший командою `idf.py -p PORT flash monitor` (PORT — це `/dev/ttyUSB0` у Linux, `COM3` або схожий у Windows); монітор сам бере нову швидкість. Щоб зберегти 10 с, натисни Ctrl+T, потім Ctrl+L: монітор пише файл логу в теку проєкту, доки ти не натиснеш ті самі клавіші знову; Ctrl+] закриває монітор. Кожен рядок — це `t_us,dt_us,gyro`: мітка часу в мкс, період від попереднього відліку (близько 1000) і значення гіроскопа. Перед кроком 2 видали з початку файлу повідомлення завантаження. Якщо за 10 с вийшло набагато менше ніж 10 000 рядків, відліки губилися, і консоль усе ще надто повільна.

### Крок 2. Джитер
З `dt_us`:
- середнє (≈1000)
- std
- максимум
- гістограма
Очікувано std < 10 мкс, max < 50.

### Крок 3. Зламати й полагодити
В `uart_task` додати вільний від `vTaskDelay(0)` цикл busy-wait 5 мс (наприклад, `while (esp_timer_get_time() < t0 + 5000) {}`) і підняти її пріоритет до 11 — побачити, як джитер датчика виріс до мілісекунд (або спрацював TWDT). Повернути пріоритет 3 — джитер відновився: витіснення працює. Потім покласти блокувальний запис у flash (NVS) у `sensor_task` — побачити провал; винести його в окрему задачу. Лабораторна: дві задачі через чергу, вимірювання джитера, блокування показане й усунене. Якщо std і max не повернулися — блокувальний виклик лишився в `sensor_task`.

### Крок 4. Прочитати прошивку
У Betaflight `src/main/fc/core.c`: `taskMainPidLoop` → `subTaskPidController` → `subTaskMotorUpdate`; у `scheduler/scheduler.c` — як вибираються задачі. В ArduPilot `ArduCopter/Copter.cpp` — таблиця `scheduler_tasks[]`: `FAST_TASK` (на частоті основного циклу: INS update → `run_rate_controller_main` → `motors_output_main` → AHRS…) і `SCHED_TASK(rc_loop, 250, …)` з частотою, бюджетом часу і пріоритетом.

Самоперевірка: лабораторну виконано, коли до поломки середнє `dt_us` ≈ 1000, std < 10 мкс, max < 50 мкс; з busy-wait на пріоритеті 11 джитер датчика зростає до мілісекунд (або спрацьовує TWDT); після повернення пріоритету 3 і винесення запису у flash в окрему задачу числа повертаються до початкових; у Betaflight знайдено ланцюжок `taskMainPidLoop` → `subTaskPidController` → `subTaskMotorUpdate`, в ArduPilot — таблицю `scheduler_tasks[]`.

## diagnostics
- **Симптом:** джитер періоду стрибає до мс
  - Можлива причина: задача/ISR з вищим пріоритетом виконує довгу роботу; busy-wait; printf у критичній задачі.
  - Що зробити: пріоритети, короткі ISR, вивід в окрему задачу через чергу.
- **Симптом:** ESP32 перезавантажується з «Task watchdog got triggered»
  - Можлива причина: задача не віддає ядро (немає vTaskDelay/блокувального очікування).
  - Що зробити: очікування подій замість опитування; `vTaskDelay(1)` у фонових циклах.
- **Симптом:** дані в буфері DMA «старі» на F7/H7
  - Можлива причина: кеш даних.
  - Що зробити: некешована пам'ять або invalidate після приймання.
- **Симптом:** ISR спричиняє збій
  - Можлива причина: не-ISR-safe виклик (printf, malloc, звичайний xQueueSend) або код не в IRAM на ESP32.
  - Що зробити: FromISR-версії, IRAM_ATTR, мінімум роботи.
- **Симптом:** Betaflight: CPU load > 90%, пропуски задач
  - Можлива причина: F4 з 8 кГц і всіма функціями.
  - Що зробити: 4 кГц, вимкнути зайве, дивитися `tasks` у CLI.

## references
- FreeRTOS — Mastering the FreeRTOS Real Time Kernel (book, GitHub) | https://www.github.com/FreeRTOS/FreeRTOS-Kernel-Book/blob/main/toc.md | primary | A
- ESP-IDF — FreeRTOS (ESP-IDF additions, task watchdog) | https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/system/freertos.html | primary | A
- Betaflight — source: fc/core.c and scheduler | https://github.com/betaflight/betaflight/tree/master/src/main | primary | A

## checklist
- Розумію, як DMA і таймери звільняють процесор
- Знаю правила ISR і пріоритети
- Дві задачі FreeRTOS через чергу працюють, джитер виміряно
- Показав, як блокування ламає період, і усунув це
- Знайшов головний цикл у Betaflight і таблицю задач в ArduPilot

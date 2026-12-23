---
id: comp-own-distro
title: "Власний бортовий дистрибутив: Buildroot, Yocto або зібрана Raspberry Pi OS"
level: L3
readingTime: 45 хв
firmware: Buildroot 2026.11 · Yocto Project Wrynose · rpi-image-gen
status: published
added: 2026-12-20
tags:
  - Linux
  - Buildroot
  - Yocto
  - Raspberry Pi
related:
  - comp-resilient-linux
  - comp-field-updates
  - comp-raspberry
next:
  - ap-companion
source: i18n/en/content/companion/comp-own-distro.md
source_hash: 31b7e1286352
---

## summary
Raspberry Pi OS — система загального призначення: набір пакетів настільного дистрибутива, сотні сервісів, корінь, який змінюють руками по SSH. На компаньйоні, що літає, кожен пакет — це те, що може відмовити, сповільнити завантаження або потребувати виправлення безпеки, а кожна ручна зміна — різниця між двома дронами, яку ніхто не записав. Цей модуль збирає бортову систему з опису: ті самі вихідні коди й конфігурація щоразу дають той самий образ, у якому лише те, що потрібно апарату. Він порівнює три способи зробити це на Raspberry Pi 5 (Buildroot, Yocto Project з meta-raspberrypi і rpi-image-gen поверх пакетів Raspberry Pi OS), а лабораторна збирає мінімальний образ на Buildroot, додає корінь лише для читання і Python і міряє його розмір і час завантаження проти карти з Raspberry Pi OS із `comp-resilient-linux`. Саме цей образ лягає в A/B-слоти з `comp-field-updates`.

## theory
### Навіщо збирати власний образ
Три проблеми карти, зібраної руками, на дроні, і що змінює образ, зібраний з опису:

| Проблема карти, зібраної руками | Зі зібраним образом |
|---|---|
| Ніхто точно не знає, що на ній; два дрони відрізняються | файли конфігурації в git — повний опис |
| Сотні пакетів і сервісів: повільне завантаження, більше того, що відмовить і що треба латати | в образі лише те, що потрібно апарату |
| Зміну набирають по SSH, і вона зникає разом із картою | зміна — це коміт, і наступне збирання її містить |

Ціна — час збирання і новий інструмент, який треба вивчити. Для одного дрона на стенді Raspberry Pi OS годиться; для парку, системи оновлень (`comp-field-updates`) або сертифікації образ має бути відтворюваним.

### Три інструменти для Raspberry Pi 5

| | Buildroot | Yocto Project | rpi-image-gen |
|---|---|---|---|
| Що робить | збирає тулчейн (або бере готовий), ядро і кожен пакет із вихідних кодів в одну кореневу файлову систему | збирає цілий дистрибутив із шарів рецептів за допомогою BitBake | збирає образ із готових пакетів Raspberry Pi OS (Debian) |
| Підтримка Pi 5 | `make raspberrypi5_defconfig` | `MACHINE = "raspberrypi5"` із шару meta-raspberrypi | власні конфігурації інструмента, наприклад `trixie-minbase` |
| Конфігурація | один `.config` (Kconfig, `make menuconfig`), зберігається через `make savedefconfig` | шари, рецепти (`.bb`) і доповнення (`.bbappend`), `local.conf` | конфігурація YAML, шари й хуки |
| Перезбирання після зміни | не відстежує змін конфігурації: мануал перелічує, коли потрібне повне перезбирання | відстежує входи кожної задачі й перевикористовує кеш спільного стану | перезбирає з пакетів, швидко |
| Керування пакетами на борту | немає: одиниця — образ | необов'язкові фіди пакетів | пакети Debian |
| Типове застосування | маленькі системи з однією задачею | продукти з багатьма варіантами, довга підтримка, SDK | продукт на Raspberry Pi, якому потрібні бінарники Raspberry Pi OS |

Мануал Buildroot сам каже, що не намагається визначити, які частини системи треба перезібрати після зміни конфігурації, і що знати, коли потрібне повне перезбирання, — обов'язок користувача: зміна тулчейна або архітектури означає повне перезбирання. BitBake, навпаки, запам'ятовує входи кожної задачі й перевикористовує вже готові результати, тому перше збирання Yocto йде годинами, а наступні — набагато менше.

### Що дає defconfig Buildroot для Pi 5
`configs/raspberrypi5_defconfig` (звірено в Buildroot 2026.11) — добра картина «мінімального»: ціль Cortex-A76 із зовнішнім тулчейном Bootlin AArch64 glibc, ядро Raspberry Pi з defconfig `bcm2712` і деревами пристроїв Pi 5, прошивка Raspberry Pi зі своїми `config.txt` і `cmdline.txt`, коренева файлова система ext4 на 120 МБ і init за замовчуванням, яким у Buildroot є BusyBox init. Результат в `output/images/` — `sdcard.img` із завантажувальним розділом FAT (`boot.vfat`) і коренем (`rootfs.ext4`). Усе інше (Python, systemd, ваші сервіси) додаєте ви.

Два налаштування пов'язують цей модуль із попередніми. `BR2_INIT_SYSTEMD` замінює BusyBox init на systemd, який потрібен для watchdog і залежностей юнітів із `comp-resilient-linux`. `BR2_TARGET_GENERIC_REMOUNT_ROOTFS_RW` за замовчуванням увімкнене: корінь монтується лише для читання під час завантаження і рано перемонтовується на запис; якщо його вимкнути, корінь лишається лише для читання, а запис іде лише на розділ даних.

### Yocto у п'яти словах: шари, рецепти, MACHINE, DISTRO, образ
Збирання Yocto — це стос шарів. `openembedded-core` містить основні рецепти й класи, `meta-yocto` — еталонний дистрибутив Poky, `meta-raspberrypi` — підтримку плати (ядро, прошивку, файли `MACHINE`), а ваш власний шар — ваші сервіси. `MACHINE` обирає плату (тут `raspberrypi5`), `DISTRO` — політику (`poky`), а рецепт образу — що в нього ввійде (`core-image-minimal` — це «a small image just capable of allowing a device to boot»). Усі шари мають бути з однієї серії релізів: для Wrynose в openembedded-core, meta-yocto і meta-raspberrypi є гілка `wrynose`, а ядро вимагає BitBake 2.18 або новіший. Дві речі, які треба знати до першого збирання:

- `INIT_MANAGER = "systemd"` обирає systemd, а `EXTRA_IMAGE_FEATURES += "read-only-rootfs"` у `local.conf` робить корінь лише для читання — ті самі два рішення, що й у Buildroot.
- meta-raspberrypi збирає прошивку Wi-Fi і Bluetooth, лише якщо ви приймаєте її ліцензійний прапорець `synaptics-killswitch` (`LICENSE_FLAGS_ACCEPTED`); нотатка шару про IP-відповідність пояснює ризик. Прийняти ліцензію — рішення того, хто постачає дрон; компаньйону, який говорить по UART і Ethernet, ця прошивка не потрібна.

### rpi-image-gen: Raspberry Pi OS, але за описом
rpi-image-gen від Raspberry Pi збирає образ із тих самих готових пакетів, що й Raspberry Pi OS, описаний шарами YAML, і не компілює з вихідних кодів, тому збирання швидке. Найкраще він працює на Raspberry Pi з 64-бітною Raspberry Pi OS, уміє робити образи з розміткою розділів і генерувати перелік компонентів ПЗ (SBOM) та звіти щодо CVE. Документація Raspberry Pi відсилає до нього по A/B-розмітку оновлень із `comp-field-updates`. Він зберігає пакети Debian та їхні оновлення безпеки; такою маленькою, як Buildroot, систему він не робить.

### Вибір
- **Buildroot:** один компаньйон з однією задачею, маленька команда, образ як єдина одиниця оновлення. Конфігурація вміщується в один файл.
- **Yocto:** кілька варіантів апарата, довга підтримка, SDK для розробників або фреймворк на кшталт RAUC чи Mender з готовими шарами.
- **rpi-image-gen:** вам потрібні бінарники Raspberry Pi OS та їхні оновлення, але зібрані з опису, а не руками.

Що б ви не обрали, правила ті самі: конфігурація в git, перед релізом збирання повторюється з чистого клону, а образ перевіряється на польотному залізі за матрицею живучості з `comp-resilient-linux`.

### Місце в системі

- **Отримує:** корінь лише для читання, юніти systemd і налаштування watchdog із `comp-resilient-linux`; A/B-розмітку розділів і перевірку здоров'я з `comp-field-updates`; бортовий стек із `comp-raspberry`.
- **Віддає:** відтворюваний образ лише з бортовим стеком, готовий лягти в слот оновлення; конфігурацію в git, яка описує кожен дрон парку.
- **Якщо помилитися тут:** змінений тулчейн Buildroot без повного перезбирання змішує старі й нові бінарники; шари з різних серій релізів Yocto разом не збираються; ліцензійний прапорець, прийнятий не дивлячись, відправляє прошивку на умовах, які ніхто не перевірив; образ, перевірений лише в каталозі збирання, відмовляє на польотній карті.

## practice
> **Паспорт лабораторної**
> - **Мета:** зібрати мінімальний образ Raspberry Pi 5 на Buildroot із зафіксованого релізу, додати корінь лише для читання і Python як збережену конфігурацію, завантажити його й порівняти його розмір і час завантаження з Raspberry Pi OS; потім зібрати те саме на Yocto або rpi-image-gen
> - **Обладнання і ПЗ:** ПК з Linux (Debian або Ubuntu) з обов'язковими пакетами Buildroot і десятками ГБ вільного місця, Raspberry Pi 5, запасна SD-карта, екран HDMI або налагоджувальний UART Pi 5 для консолі, секундомір; карта з Raspberry Pi OS і часи завантаження з `comp-resilient-linux`
> - **Вихідні дані:** немає; команди й фрагмент конфігурації — у кроках 1–4
> - **Кроки:** 1 зібрати стоковий образ Pi 5; 2 завантажити й виміряти; 3 корінь лише для читання і Python як збережений defconfig; 4 те саме на Yocto або rpi-image-gen; 5 порівняти й вирішити
> - **Очікуваний результат:** `sdcard.img` із Buildroot 2026.11; таблиця з розміром образу, розміром кореня, кількістю робочих процесів і часом завантаження для образу Buildroot і Raspberry Pi OS; `/proc/mounts` із коренем лише для читання; збережений defconfig у git; зібраний другий образ; записаний вибір для вашого компаньйона
> - **Критерії зарахування:** стоковий образ вантажиться на Pi 5, і його час завантаження виміряно від подачі живлення до запрошення входу; у перезібраному образі є Python і корінь, який `/proc/mounts` показує як `ro`; defconfig перезбирає той самий образ із чистого клону; образ другого інструмента вантажиться; у виборі названо причину в термінах вашого апарата
> - **Типові помилки:** збирання з `master` Buildroot замість релізу; зміна тулчейна і запуск лише `make`; правка `output/target` руками; змішування шарів Yocto з різних серій релізів; прийняття ліцензійного прапорця без читання; запис образу не на той пристрій через `dd`
> - **Безпека:** пропелери і живлення FC у цій лабораторній не потрібні; двічі перевірте ім'я пристрою SD-карти через `lsblk` перед записом образу, бо `dd` або `bmaptool` перезапише все, що їм дали; польотну карту відкладіть і працюйте із запасною

### Крок 1. Стоковий образ Pi 5
Встановіть обов'язкові пакети, які перелічує мануал Buildroot (на Debian або Ubuntu `sudo apt install build-essential bc cpio file rsync unzip wget`; решта зазвичай уже стоїть), потім збирайте з релізу (архів зі сторінки завантаження або репозиторій Git на тегу `2026.11`), а не з `master`:

```
wget https://buildroot.org/downloads/buildroot-2026.11.tar.gz
tar xf buildroot-2026.11.tar.gz && cd buildroot-2026.11
make raspberrypi5_defconfig
time make 2>&1 | tee build.log
ls -lh output/images/sdcard.img output/images/rootfs.ext4
```

Запишіть час збирання й обидва розміри. Перше збирання завантажує всі вихідні коди й тулчейн; другий `make` без змін набагато швидший, бо заново виконуються лише фінальні кроки, які збирають образи.

### Крок 2. Завантажити й виміряти
`lsblk`, знайдіть запасну карту (тут `/dev/sdX`; перевірте, що розмір збігається з картою), потім `sudo dd if=output/images/sdcard.img of=/dev/sdX bs=4M conv=fsync status=progress`. Завантажте Pi 5 з екраном HDMI або налагоджувальним UART (консоль на `ttyAMA10`). Секундоміром засічіть час від подачі живлення до запрошення входу. Увійдіть як `root` (стокова конфігурація не задає пароля: цей образ лише для стенда) і запишіть `df -h /`, `ps | wc -l` і `cat /proc/uptime`. Поставте числа поруч із картою Raspberry Pi OS із `comp-resilient-linux`:
- розмір образу
- зайняте в корені
- кількість процесів
- час до запрошення

### Крок 3. Корінь лише для читання і Python як збережена конфігурація
`make menuconfig`, потім:

- System configuration → зніміть позначку «remount root filesystem read-write during boot» (`BR2_TARGET_GENERIC_REMOUNT_ROOTFS_RW`);
- Target packages → Interpreter languages and scripting → `python3`;
- System configuration → Root password: задайте його, бо цей образ буде в мережі.

`mkdir -p $HOME/uav-br/configs && make savedefconfig BR2_DEFCONFIG=$HOME/uav-br/configs/uav_rpi5_defconfig` записує лише опції, відмінні від значень за замовчуванням; закомітьте цей файл у git. Додавання пакета потребує перезбирання того, що від нього залежить, а правила мануалу кажуть, коли це повне перезбирання; після цієї зміни один раз виконайте `make clean all` для певності й засічіть час. Запишіть новий образ, завантажтеся й перевірте: `grep ' / ' /proc/mounts` показує `ro` в опціях (у BusyBox немає `findmnt`), `python3 --version` відповідає, `touch /x` падає з помилкою лише для читання. Потім доведіть, що конфігурація і є описом: у свіжій копії того самого релізу `make BR2_DEFCONFIG=$HOME/uav-br/configs/uav_rpi5_defconfig defconfig && make` має дати образ, який поводиться так само.

### Крок 4. Те саме другим інструментом
Оберіть один — той, яким скористалися б для свого парку.

**Yocto (Wrynose), перше збирання йде годинами:**

```
mkdir ~/yocto && cd ~/yocto
git clone -b 2.18 https://git.openembedded.org/bitbake
git clone -b wrynose https://git.openembedded.org/openembedded-core
git clone -b wrynose https://git.yoctoproject.org/meta-yocto
git clone -b wrynose https://github.com/agherzan/meta-raspberrypi
. openembedded-core/oe-init-build-env build
bitbake-layers add-layer ../meta-yocto/meta-poky ../meta-raspberrypi
cat >> conf/local.conf <<'EOF'
MACHINE = "raspberrypi5"
DISTRO = "poky"
INIT_MANAGER = "systemd"
EXTRA_IMAGE_FEATURES += "read-only-rootfs"
EOF
time bitbake core-image-minimal
```

До збирання прочитайте `meta-raspberrypi/docs/ipcompliance.md` і вирішіть щодо прапорця `synaptics-killswitch` (теорія). Образ — `.wic.bz2` з `.bmap` у `tmp/deploy/images/raspberrypi5/`; запишіть його через `bmaptool copy <image>.wic.bz2 /dev/sdX` після тієї самої перевірки `lsblk`. Друге `bitbake core-image-minimal` без змін закінчується за частку часу першого збирання: це кеш спільного стану.

**rpi-image-gen, на Raspberry Pi з 64-бітною Raspberry Pi OS:**

```
git clone https://github.com/raspberrypi/rpi-image-gen.git
cd rpi-image-gen
sudo ./install_deps.sh
./rpi-image-gen build -c ./config/trixie-minbase.yaml
```

Образ лежить у `./work/image-deb13-arm64-min/deb13-arm64-min.img`; проєкт зазначає, що в цьому образі паролі входу вимкнено.

Завантажте другий образ і виміряйте його так само, як у кроці 2.

### Крок 5. Порівняти й вирішити
Заповніть одну таблицю для зібраних образів і Raspberry Pi OS: час збирання (першого й повторного), розмір образу, зайняте в корені, процеси після завантаження, від подачі живлення до запрошення, корінь лише для читання так чи ні, як вноситься зміна (файл у git, рецепт, шар YAML, SSH). Потім напишіть три рядки для свого компаньйона: який інструмент, чому в термінах вашого апарата (розмір парку, варіанти, хто супроводжує, система оновлень із `comp-field-updates`) і що ви додасте наступним (ваші сервіси з `comp-raspberry` як пакет Buildroot або рецепт Yocto).

Самоперевірка: лабораторну виконано, коли стоковий образ Buildroot завантажився на Pi 5 і його час завантаження виміряно від подачі живлення; у перезібраному образі є Python і корінь лише для читання, підтверджений `/proc/mounts` і `touch`, що падає; збережений defconfig перезібрав той самий образ зі свіжої копії того самого релізу; образ другого інструмента завантажився й виміряний; а таблицю порівняння і ваш вибір у три рядки записано.

## diagnostics
- **Симптом:** після зміни тулчейна в menuconfig програми на борту падають або не лінкуються
  - Можлива причина: Buildroot не помічає змін конфігурації; старе збирання змішалося з новим тулчейном.
  - Що робити: `make clean all` після зміни тулчейна або архітектури, як кажуть правила мануалу.
- **Симптом:** виправлення, зроблене в `output/target`, зникає
  - Можлива причина: `make clean` видаляє `output/target`, а виправлення ніколи не було частиною конфігурації.
  - Що робити: внести зміну в конфігурацію, rootfs overlay або post-build скрипт і зберегти defconfig.
- **Симптом:** образ збирається на вашому ПК, але не у свіжому клоні
  - Можлива причина: зібрано з `master`, або опція стоїть у `.config`, але не збережена.
  - Що робити: зафіксувати тег релізу, `make savedefconfig`, перезібрати зі збереженого файлу.
- **Симптом:** BitBake зупиняється з помилкою сумісності шарів
  - Можлива причина: шари з різних серій релізів (наприклад, meta-raspberrypi `master` з openembedded-core `wrynose`).
  - Що робити: обрати одну серію в усіх шарах і відповідну гілку BitBake.
- **Симптом:** збирання Yocto відмовляється збирати прошивку Wi-Fi
  - Можлива причина: ліцензійний прапорець `synaptics-killswitch` не прийнято.
  - Що робити: прочитати нотатку шару про IP-відповідність і вирішити: прийняти прапорець або збирати без цієї прошивки.
- **Симптом:** Pi 5 нічого не показує ні на екрані, ні в UART
  - Можлива причина: не та консоль (налагоджувальний UART Pi 5 — `ttyAMA10`) або образ записано не на той пристрій.
  - Що робити: перевірити `cmdline.txt` на завантажувальному розділі, перезаписати карту після `lsblk`.
- **Симптом:** корінь лише для читання ламає сервіс, який пише у `/var` або `/etc`
  - Можлива причина: сервіс очікує записуваний корінь.
  - Що робити: перенести його дані на розділ даних або в tmpfs, як у `comp-resilient-linux`.

## references
- Buildroot — configs/raspberrypi5_defconfig (2026.11) | https://github.com/buildroot/buildroot/blob/2026.11/configs/raspberrypi5_defconfig | primary | A
- Buildroot — board/raspberrypi/readme.txt (build, images, SD card) | https://github.com/buildroot/buildroot/blob/2026.11/board/raspberrypi/readme.txt | primary | A
- Buildroot manual — System requirements; Understanding when a full rebuild is necessary | https://buildroot.org/downloads/manual/manual.html | primary | A
- Buildroot — system/Config.in (BR2_INIT_SYSTEMD, BR2_TARGET_GENERIC_REMOUNT_ROOTFS_RW) | https://github.com/buildroot/buildroot/blob/2026.11/system/Config.in | primary | A
- meta-raspberrypi — README, raspberrypi5 machine, IP compliance (wrynose) | https://github.com/agherzan/meta-raspberrypi/tree/wrynose | primary | A
- openembedded-core — wrynose (layer series, BB_MIN_VERSION, core-image-minimal, init-manager-systemd) | https://git.openembedded.org/openembedded-core/tree/?h=wrynose | primary | A
- Yocto Project — documentation | https://docs.yoctoproject.org/ | primary | A
- rpi-image-gen — README | https://github.com/raspberrypi/rpi-image-gen | primary | A

## checklist
- Образ збирається із зафіксованого релізу, а не з рухомої гілки
- Конфігурація (defconfig, шари і local.conf або YAML) лежить у git
- Чистий клон перезбирає той самий образ
- В образі лише бортовий стек, systemd і корінь лише для читання
- Розмір, процеси і час завантаження виміряно проти Raspberry Pi OS
- Ліцензійні прапорці прочитано й вирішено тим, хто постачає дрон
- Образ перевірено на польотному залізі, перш ніж лягти в слот оновлення

---
id: comp-own-distro
title: "Свой бортовой дистрибутив: Buildroot, Yocto или собранная Raspberry Pi OS"
level: L3
readingTime: 45 мин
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
Raspberry Pi OS — система общего назначения: набор пакетов настольного дистрибутива, сотни сервисов, корень, который меняют руками по SSH. На летающем компаньоне каждый пакет — это то, что может отказать, замедлить загрузку или потребовать исправления безопасности, а каждое ручное изменение — разница между двумя дронами, которую никто не записал. Этот модуль собирает бортовую систему из описания: одни и те же исходники и конфигурация каждый раз дают один и тот же образ, в котором только то, что нужно аппарату. Он сравнивает три способа сделать это на Raspberry Pi 5 (Buildroot, Yocto Project с meta-raspberrypi и rpi-image-gen поверх пакетов Raspberry Pi OS), а лабораторная собирает минимальный образ на Buildroot, добавляет корень только для чтения и Python и меряет его размер и время загрузки против карты с Raspberry Pi OS из `comp-resilient-linux`. Именно этот образ ложится в A/B-слоты из `comp-field-updates`.

## theory
### Зачем собирать свой образ
Три проблемы карты, собранной руками, на дроне, и что меняет образ, собранный из описания:

| Проблема карты, собранной руками | С собранным образом |
|---|---|
| Никто точно не знает, что на ней; два дрона различаются | файлы конфигурации в git — полное описание |
| Сотни пакетов и сервисов: медленная загрузка, больше того, что откажет и что надо латать | в образе только то, что нужно аппарату |
| Изменение набирают по SSH, и оно пропадает вместе с картой | изменение — это коммит, и следующая сборка его содержит |

Цена — время сборки и новый инструмент, который надо выучить. Для одного дрона на стенде Raspberry Pi OS годится; для парка, системы обновлений (`comp-field-updates`) или сертификации образ должен быть воспроизводимым.

### Три инструмента для Raspberry Pi 5

| | Buildroot | Yocto Project | rpi-image-gen |
|---|---|---|---|
| Что делает | собирает тулчейн (или берёт готовый), ядро и каждый пакет из исходников в одну корневую файловую систему | собирает целый дистрибутив из слоёв рецептов с помощью BitBake | собирает образ из готовых пакетов Raspberry Pi OS (Debian) |
| Поддержка Pi 5 | `make raspberrypi5_defconfig` | `MACHINE = "raspberrypi5"` из слоя meta-raspberrypi | собственные конфигурации инструмента, например `trixie-minbase` |
| Конфигурация | один `.config` (Kconfig, `make menuconfig`), сохраняется через `make savedefconfig` | слои, рецепты (`.bb`) и дополнения (`.bbappend`), `local.conf` | конфигурация YAML, слои и хуки |
| Пересборка после изменения | не отслеживает изменения конфигурации: мануал перечисляет, когда нужна полная пересборка | отслеживает входы каждой задачи и переиспользует кэш общего состояния | пересобирает из пакетов, быстро |
| Управление пакетами на борту | нет: единица — образ | необязательные фиды пакетов | пакеты Debian |
| Типичное применение | маленькие системы с одной задачей | продукты с многими вариантами, долгая поддержка, SDK | продукт на Raspberry Pi, которому нужны бинарники Raspberry Pi OS |

Мануал Buildroot сам говорит, что не пытается определить, какие части системы надо пересобрать после изменения конфигурации, и что знать, когда нужна полная пересборка, — обязанность пользователя: смена тулчейна или архитектуры означает полную пересборку. BitBake, наоборот, запоминает входы каждой задачи и переиспользует уже готовые результаты, поэтому первая сборка Yocto идёт часами, а следующие — намного меньше.

### Что даёт defconfig Buildroot для Pi 5
`configs/raspberrypi5_defconfig` (сверено в Buildroot 2026.11) — хорошая картина «минимального»: цель Cortex-A76 с внешним тулчейном Bootlin AArch64 glibc, ядро Raspberry Pi с defconfig `bcm2712` и деревьями устройств Pi 5, прошивка Raspberry Pi со своими `config.txt` и `cmdline.txt`, корневая файловая система ext4 на 120 МБ и init по умолчанию, которым в Buildroot служит BusyBox init. Результат в `output/images/` — `sdcard.img` с загрузочным разделом FAT (`boot.vfat`) и корнем (`rootfs.ext4`). Всё остальное (Python, systemd, ваши сервисы) добавляете вы.

Две настройки связывают этот модуль с предыдущими. `BR2_INIT_SYSTEMD` заменяет BusyBox init на systemd, который нужен для watchdog и зависимостей юнитов из `comp-resilient-linux`. `BR2_TARGET_GENERIC_REMOUNT_ROOTFS_RW` по умолчанию включена: корень монтируется только для чтения при загрузке и рано перемонтируется на запись; если её выключить, корень остаётся только для чтения, а запись идёт только на раздел данных.

### Yocto в пяти словах: слои, рецепты, MACHINE, DISTRO, образ
Сборка Yocto — это стопка слоёв. `openembedded-core` хранит основные рецепты и классы, `meta-yocto` — эталонный дистрибутив Poky, `meta-raspberrypi` — поддержку платы (ядро, прошивку, файлы `MACHINE`), а ваш собственный слой — ваши сервисы. `MACHINE` выбирает плату (здесь `raspberrypi5`), `DISTRO` — политику (`poky`), а рецепт образа — что в него войдёт (`core-image-minimal` — это «a small image just capable of allowing a device to boot»). Все слои должны быть из одной серии релизов: для Wrynose у openembedded-core, meta-yocto и meta-raspberrypi есть ветка `wrynose`, а ядро требует BitBake 2.18 или новее. Две вещи, которые надо знать до первой сборки:

- `INIT_MANAGER = "systemd"` выбирает systemd, а `EXTRA_IMAGE_FEATURES += "read-only-rootfs"` в `local.conf` делает корень только для чтения — те же два решения, что и в Buildroot.
- meta-raspberrypi собирает прошивку Wi-Fi и Bluetooth, только если вы принимаете её лицензионный флаг `synaptics-killswitch` (`LICENSE_FLAGS_ACCEPTED`); заметка слоя об IP-соответствии объясняет риск. Принять лицензию — решение того, кто поставляет дрон; компаньону, который говорит по UART и Ethernet, эта прошивка не нужна.

### rpi-image-gen: Raspberry Pi OS, но по описанию
rpi-image-gen от Raspberry Pi собирает образ из тех же готовых пакетов, что и Raspberry Pi OS, описанный слоями YAML, и не компилирует из исходников, поэтому сборка быстрая. Лучше всего он работает на Raspberry Pi с 64-битной Raspberry Pi OS, умеет делать образы с разметкой разделов и генерировать перечень компонентов ПО (SBOM) и отчёты по CVE. Документация Raspberry Pi отсылает к нему за A/B-разметкой обновлений из `comp-field-updates`. Он сохраняет пакеты Debian и их обновления безопасности; таким маленьким, как Buildroot, систему он не делает.

### Выбор
- **Buildroot:** один компаньон с одной задачей, маленькая команда, образ как единственная единица обновления. Конфигурация помещается в один файл.
- **Yocto:** несколько вариантов аппарата, долгая поддержка, SDK для разработчиков или фреймворк вроде RAUC или Mender с готовыми слоями.
- **rpi-image-gen:** вам нужны бинарники Raspberry Pi OS и их обновления, но собранные из описания, а не руками.

Что бы вы ни выбрали, правила те же: конфигурация в git, перед релизом сборка повторяется с чистого клона, а образ проверяется на полётном железе по матрице живучести из `comp-resilient-linux`.

### Место в системе

- **Получает:** корень только для чтения, юниты systemd и настройку watchdog из `comp-resilient-linux`; A/B-разметку разделов и проверку здоровья из `comp-field-updates`; бортовой стек из `comp-raspberry`.
- **Отдаёт:** воспроизводимый образ только с бортовым стеком, готовый лечь в слот обновления; конфигурацию в git, которая описывает каждый дрон парка.
- **Если ошибиться здесь:** сменённый тулчейн Buildroot без полной пересборки смешивает старые и новые бинарники; слои из разных серий релизов Yocto вместе не собираются; лицензионный флаг, принятый не глядя, отправляет прошивку на условиях, которые никто не проверил; образ, проверенный только в каталоге сборки, отказывает на полётной карте.

## practice
> **Паспорт лабораторной**
> - **Цель:** собрать минимальный образ Raspberry Pi 5 на Buildroot из зафиксированного релиза, добавить корень только для чтения и Python как сохранённую конфигурацию, загрузить его и сравнить его размер и время загрузки с Raspberry Pi OS; затем собрать то же самое на Yocto или rpi-image-gen
> - **Оборудование и ПО:** ПК с Linux (Debian или Ubuntu) с обязательными пакетами Buildroot и десятками ГБ свободного места, Raspberry Pi 5, запасная SD-карта, экран HDMI или отладочный UART Pi 5 для консоли, секундомер; карта с Raspberry Pi OS и времена загрузки из `comp-resilient-linux`
> - **Исходные данные:** нет; команды и фрагмент конфигурации — в шагах 1–4
> - **Шаги:** 1 собрать стоковый образ Pi 5; 2 загрузить и измерить; 3 корень только для чтения и Python как сохранённый defconfig; 4 то же на Yocto или rpi-image-gen; 5 сравнить и решить
> - **Ожидаемый результат:** `sdcard.img` из Buildroot 2026.11; таблица с размером образа, размером корня, числом работающих процессов и временем загрузки для образа Buildroot и Raspberry Pi OS; `/proc/mounts` с корнем только для чтения; сохранённый defconfig в git; собранный второй образ; записанный выбор для вашего компаньона
> - **Критерии зачёта:** стоковый образ грузится на Pi 5, и его время загрузки измерено от подачи питания до приглашения входа; в пересобранном образе есть Python и корень, который `/proc/mounts` показывает как `ro`; defconfig пересобирает тот же образ с чистого клона; образ второго инструмента грузится; в выборе названа причина в терминах вашего аппарата
> - **Типичные ошибки:** сборка из `master` Buildroot вместо релиза; смена тулчейна и запуск только `make`; правка `output/target` руками; смешивание слоёв Yocto из разных серий релизов; принятие лицензионного флага без чтения; запись образа не на то устройство через `dd`
> - **Безопасность:** пропеллеры и питание FC в этой лабораторной не нужны; дважды проверьте имя устройства SD-карты через `lsblk` перед записью образа, потому что `dd` или `bmaptool` перезапишет всё, что им дали; полётную карту отложите и работайте с запасной

### Шаг 1. Стоковый образ Pi 5
Установите обязательные пакеты, которые перечисляет мануал Buildroot (на Debian или Ubuntu `sudo apt install build-essential bc cpio file rsync unzip wget`; остальное обычно уже стоит), затем собирайте из релиза (архив со страницы загрузки или репозиторий Git на теге `2026.11`), а не из `master`:

```
wget https://buildroot.org/downloads/buildroot-2026.11.tar.gz
tar xf buildroot-2026.11.tar.gz && cd buildroot-2026.11
make raspberrypi5_defconfig
time make 2>&1 | tee build.log
ls -lh output/images/sdcard.img output/images/rootfs.ext4
```

Запишите время сборки и оба размера. Первая сборка скачивает все исходники и тулчейн; второй `make` без изменений намного быстрее, потому что заново выполняются только финальные шаги, которые собирают образы.

### Шаг 2. Загрузить и измерить
`lsblk`, найдите запасную карту (здесь `/dev/sdX`; проверьте, что размер совпадает с картой), затем `sudo dd if=output/images/sdcard.img of=/dev/sdX bs=4M conv=fsync status=progress`. Загрузите Pi 5 с экраном HDMI или отладочным UART (консоль на `ttyAMA10`). Секундомером засеките время от подачи питания до приглашения входа. Войдите как `root` (стоковая конфигурация не задаёт пароля: этот образ только для стенда) и запишите `df -h /`, `ps | wc -l` и `cat /proc/uptime`. Поставьте числа рядом с картой Raspberry Pi OS из `comp-resilient-linux`:
- размер образа
- занятое в корне
- число процессов
- время до приглашения

### Шаг 3. Корень только для чтения и Python как сохранённая конфигурация
`make menuconfig`, затем:

- System configuration → снимите галочку «remount root filesystem read-write during boot» (`BR2_TARGET_GENERIC_REMOUNT_ROOTFS_RW`);
- Target packages → Interpreter languages and scripting → `python3`;
- System configuration → Root password: задайте его, потому что этот образ будет в сети.

`mkdir -p $HOME/uav-br/configs && make savedefconfig BR2_DEFCONFIG=$HOME/uav-br/configs/uav_rpi5_defconfig` записывает только опции, отличные от значений по умолчанию; закоммитьте этот файл в git. Добавление пакета требует пересборки того, что от него зависит, а правила мануала говорят, когда это полная пересборка; после этого изменения один раз выполните `make clean all` для уверенности и засеките время. Запишите новый образ, загрузитесь и проверьте: `grep ' / ' /proc/mounts` показывает `ro` в опциях (в BusyBox нет `findmnt`), `python3 --version` отвечает, `touch /x` падает с ошибкой только для чтения. Затем докажите, что конфигурация и есть описание: в свежей копии того же релиза `make BR2_DEFCONFIG=$HOME/uav-br/configs/uav_rpi5_defconfig defconfig && make` должен дать образ, который ведёт себя так же.

### Шаг 4. То же самое вторым инструментом
Выберите один — тот, которым воспользовались бы для своего парка.

**Yocto (Wrynose), первая сборка идёт часами:**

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

До сборки прочитайте `meta-raspberrypi/docs/ipcompliance.md` и решите насчёт флага `synaptics-killswitch` (теория). Образ — `.wic.bz2` с `.bmap` в `tmp/deploy/images/raspberrypi5/`; запишите его через `bmaptool copy <image>.wic.bz2 /dev/sdX` после той же проверки `lsblk`. Второй `bitbake core-image-minimal` без изменений заканчивается за долю времени первой сборки: это кэш общего состояния.

**rpi-image-gen, на Raspberry Pi с 64-битной Raspberry Pi OS:**

```
git clone https://github.com/raspberrypi/rpi-image-gen.git
cd rpi-image-gen
sudo ./install_deps.sh
./rpi-image-gen build -c ./config/trixie-minbase.yaml
```

Образ лежит в `./work/image-deb13-arm64-min/deb13-arm64-min.img`; проект отмечает, что в этом образе пароли входа отключены.

Загрузите второй образ и измерьте его так же, как в шаге 2.

### Шаг 5. Сравнить и решить
Заполните одну таблицу для собранных образов и Raspberry Pi OS: время сборки (первой и повторной), размер образа, занятое в корне, процессы после загрузки, от подачи питания до приглашения, корень только для чтения да или нет, как вносится изменение (файл в git, рецепт, слой YAML, SSH). Затем напишите три строки для своего компаньона: какой инструмент, почему в терминах вашего аппарата (размер парка, варианты, кто сопровождает, система обновлений из `comp-field-updates`) и что вы добавите следующим (ваши сервисы из `comp-raspberry` как пакет Buildroot или рецепт Yocto).

Самопроверка: лабораторная выполнена, когда стоковый образ Buildroot загрузился на Pi 5 и его время загрузки измерено от подачи питания; в пересобранном образе есть Python и корень только для чтения, подтверждённый `/proc/mounts` и падающим `touch`; сохранённый defconfig пересобрал тот же образ из свежей копии того же релиза; образ второго инструмента загрузился и измерен; а таблица сравнения и ваш выбор в три строки записаны.

## diagnostics
- **Симптом:** после смены тулчейна в menuconfig программы на борту падают или не линкуются
  - Возможная причина: Buildroot не замечает изменений конфигурации; старая сборка смешалась с новым тулчейном.
  - Что делать: `make clean all` после смены тулчейна или архитектуры, как говорят правила мануала.
- **Симптом:** исправление, сделанное в `output/target`, пропадает
  - Возможная причина: `make clean` удаляет `output/target`, а исправление никогда не было частью конфигурации.
  - Что делать: внести изменение в конфигурацию, rootfs overlay или post-build скрипт и сохранить defconfig.
- **Симптом:** образ собирается на вашем ПК, но не в свежем клоне
  - Возможная причина: собрано из `master`, или опция стоит в `.config`, но не сохранена.
  - Что делать: зафиксировать тег релиза, `make savedefconfig`, пересобрать из сохранённого файла.
- **Симптом:** BitBake останавливается с ошибкой совместимости слоёв
  - Возможная причина: слои из разных серий релизов (например, meta-raspberrypi `master` с openembedded-core `wrynose`).
  - Что делать: выбрать одну серию во всех слоях и соответствующую ветку BitBake.
- **Симптом:** сборка Yocto отказывается собирать прошивку Wi-Fi
  - Возможная причина: лицензионный флаг `synaptics-killswitch` не принят.
  - Что делать: прочитать заметку слоя об IP-соответствии и решить: принять флаг или собирать без этой прошивки.
- **Симптом:** Pi 5 ничего не показывает ни на экране, ни в UART
  - Возможная причина: не та консоль (отладочный UART Pi 5 — `ttyAMA10`) или образ записан не на то устройство.
  - Что делать: проверить `cmdline.txt` на загрузочном разделе, перезаписать карту после `lsblk`.
- **Симптом:** корень только для чтения ломает сервис, который пишет в `/var` или `/etc`
  - Возможная причина: сервис ожидает записываемый корень.
  - Что делать: перенести его данные на раздел данных или в tmpfs, как в `comp-resilient-linux`.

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
- Образ собирается из зафиксированного релиза, а не из подвижной ветки
- Конфигурация (defconfig, слои и local.conf или YAML) лежит в git
- Чистый клон пересобирает тот же образ
- В образе только бортовой стек, systemd и корень только для чтения
- Размер, процессы и время загрузки измерены против Raspberry Pi OS
- Лицензионные флаги прочитаны и решены тем, кто поставляет дрон
- Образ проверен на полётном железе, прежде чем лечь в слот обновления

# UAV Education

The course site lives at **https://learn.voron-cloud.uk** (Alex's VPS, accounts included); the GitHub Pages copy only forwards visitors there. How to contribute: `CONTRIBUTING.md`. Deployment: `docs/DEPLOY-VPS.md`. Repository layout (sources, generated directories, what builds what): `ARCHITECTURE.md`.

| Что | Где |
|-----|-----|
| **Структура репозитория** | `ARCHITECTURE.md` — исходники, генерируемые каталоги (`index.html`, `m/`, `ref/`, `pages/`, `api/v1/`, `en/`, `uk/` …), что чем собирается |
| **Программа курса** | `data/curriculum.json` — треки, модули, prerequisites, цели |
| **Дизайн** | Ground Control UI — submodule `lib/ground-control-ui`, закреплён на теге; свои стили — `assets/site.css` |
| **Полное ТЗ и директивы** | `archive/plans-2026-12/PROJECT-DIRECTIVES.md` — исторические директивы первого этапа (архив); при расхождении действует `docs/` |
| **Черновики статей (имя файла = id статьи)** | `content/` — см. `content/README.md` |
| **Манифест навигации и статей** | `data/content-manifest.json` |
| **Сборка** | `python scripts/publish.py` — схемы, валидация, сайт, все проверки (шаги — `ARCHITECTURE.md`) |
| **Отдельно** | `scripts/validate_content.py`, `scripts/new_article.py` |
| **Результаты грейдеров** | `docs/LAB-RESULTS.md` — JSON грейдеров (`--json`) импортируется на странице прогресса и отмечает проверенные пункты лабораторных |
| **Внешние ссылки** | `scripts/check_external_links.py` — раз в неделю в `.github/workflows/links.yml`, мёртвые ссылки → issue `broken-links` (не блокирует CI) |
| **Быстрый запуск** | `publish.bat` (Windows) / `publish.sh` (Linux) — проверка + сборка; commit/push вручную |
| **CI** | `.github/workflows/ci.yml` — валидация, сайт пересобран и закоммичен, ссылки, GC закреплён на теге |
| **Глоссарий** | `data/glossary.json` — термин, определение, модуль; страница генерируется |
| **Журнал фейлов** | генерируется из секций «Диагностика» всех модулей |
| **Квизы** | `content/quiz/<id>.json` — 5+ вопросов, `answer` = индекс верного, `explain` обязателен; validator проверяет |
| **Пути по прошивкам** | `data/curriculum.json` → `paths` (этапы и порядок модулей); страницы `path/<id>.html`; независимый прогресс и «Продолжить» для каждого пути |
| **План курса v3** | `docs/COURSE-PLAN.md` — ступени, треки, принципы, фазы; внешние разборы в `docs/reviews/` |
| **План этапа 2** | `docs/COURSE-PLAN-STAGE2.md` — глубина теории, программная практика, инфографика (итерация 1 выполнена) |
| **Проекты** | `data/projects.json` → `projects/` — каталог из 12 программных проектов (карточка, схема, критерии); стартеры в `examples/` |
| **Квизы: правила** | `docs/QUIZZES.md` — формат, вопросы «найди ошибку», правила вариантов ответа (проверяются валидатором) |
| **Задачи** | `docs/TASKS.md` — числовые задачи с автопроверкой (`content/tasks/`), модель оценки |
| **Схемы** | `docs/DIAGRAMS.md` — как добавлять SVG-инфографику в модули (`{{diagram:id|подпись}}`) |
| **Формулы и CLI** | `data/formulas.json` → `pages/formulas.html` |
| **Виджеты** | `assets/widgets/*.js` — `{{widget:name}}` в Markdown (pid-sim, filter-response, elrs-calc, tw-calc, wire-drop, link-latency) |
| **Офлайн (PWA)** | `sw.js` и `manifest.webmanifest` генерируются сборкой; `assets/offline.js` регистрирует; после первого визита курс работает без сети |
| **Стартовые репозитории** | `examples/` — SITL + pymavlink (полёт, тест failsafe, CI), скелет ROS 2 |
| **Оценки** | `assets/grading.js` + `api/v1/grading.json`; ведомость `pages/progress.html` (см. ARCHITECTURE.md) |
| **Поиск** | `pages/search.html` по `api/v1/search.json` (генерируется) |
| **Архитектура** | `ARCHITECTURE.md` — структура репозитория, слои, контракты, сервер |
| **План развития** | `docs/PLAN.md` — единственный действующий план; прежние планы — в `archive/plans-2026-12/` |
| **Страница разработчика (отдельно от сайта)** | `curriculum/curriculum.html` — генерируется `scripts/build_curriculum_page.py`; рост курса — `curriculum/growth.html` |
| **Шаблон новой статьи** | `content/article-template.md` |
| **Архив вспомогательных файлов** | `archive/` — см. `archive/README.md` |
| **Как вносить изменения** | `CONTRIBUTING.md` — исходники и генерируемые файлы, жизненный цикл урока, проверки |

Указатели со старых имён `*.md` и историческая `references.json` лежат в **`archive/`**, чтобы не засорять корень и контекст ИИ.

## Клонирование

Дизайн-система подключена как submodule:

```bash
git clone --recurse-submodules https://github.com/irreligious86/UAV-Education
# уже склонировано без него:
git submodule update --init
```

Обновить Ground Control: `cd lib/ground-control-ui && git fetch --tags && git checkout vX.Y.Z`, затем пересобрать и закоммитить.

## Статусы статей

| status | Что видно на сайте |
|---|---|
| `published` | статья целиком; validator требует реальные источники и отсутствие заглушек |
| `planned` | в карте курса с пометкой «скоро»; страница модуля показывает цели и «в разработке» |
| `draft` | не попадает на сайт |

## License

This project is licensed under the CC BY-NC-SA 4.0 License.

You are free to use and modify the content for non-commercial purposes with proper attribution.

Commercial use is prohibited.

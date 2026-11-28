# AUTO ТЗ (auto-generated from atlas)

_Each section is built from `atlas/blocks/<id>/mission.md` + `tasks.md`. Regenerate via `node scripts/generate_tz_from_atlas.mjs`._

## b.ui-control (wip)

# b.ui-control — mission

Визуальная control plane Симы: один React-канвас, в котором человек видит схему продукта (слои, блоки, связи), статус каждого блока (idea/wip/review/done/broken/drift), запускает действия по блоку (Implement / Review / Done / Rollback / mark-dead) и собирает context-pack для агента.

Главное назначение — заменить чтение кода и переключение между чатами Cursor/Claude/Codex на одну визуальную карту, где видно: что сделано, что сломано, что синхронизировано с миссией продукта, что нет.

## Scope
- 4 layer switcher (Канвас источников / Карта продукта / ТЗ / Реализация) + Галерея.
- Архитектурный канвас (горизонтальные слои, блоки с портами, типизированные связи, drag&drop).
- Inspector блока: mission/kpi/tasks/checks, кнопки lifecycle, экспорт context-pack.
- Подсветка рассинхрона и broken/drift-фильтры.

## Out of scope (для PR1)
- LLM-вызовы из UI (PR3).
- Watcher событий Cursor (PR4).

# b.ui-control — KPI

- **KPI-1 (boot)**: HTML-страница `frontend/Сима - универсальный конструктор.html` открывается в браузере без ошибок в консоли (всё React-дерево рендерится). Сейчас: ✗ (часть JSX не подключена).
- **KPI-2 (multi-layer)**: канвас рисует не менее 5 горизонтальных слоёв из `ARCH_LAYERS`, и блоки распределены по этим слоям по полю `layer`. Сейчас: ✗ (графа без поля `layer`, всё валится в один контейнер).
- **KPI-3 (sync visibility)**: при `syncCheck` блоки со статусом drift/broken визуально подсвечиваются на канвасе с причиной из `syncReport.details`. Сейчас: △ (логика есть в `atlas_sync.js`, но завязана только на наличие файлов).
- **KPI-4 (lifecycle gating)**: кнопка Done на блоке заблокирована, пока не пройдены acceptance + kpi проверки. Сейчас: ✓ (логика `isReadyToDone` в `app_v2.jsx`).
- **KPI-5 (context-pack export)**: для выбранного блока копируется в буфер deterministic JSON со всеми ссылками на mission/kpi/depends/provides. Сейчас: ✓ для UI-кнопки, файл-output генерируется через `scripts/build_context_pack.mjs`.

# b.ui-control — tasks

- [ ] T1: Подключить пропавшие JSX в `frontend/Сима - универсальный конструктор.html` (components.jsx, sidecol.jsx, canvas_tools.jsx, composer.jsx, library_view.jsx) — **PR1**
- [ ] T2: Развести блоки по слоям через поле `layer` из `graph.json` v2 — **PR2**
- [ ] T3: В `arch_canvas.jsx` корректно читать `layer` и рисовать каждый блок в соответствующей полосе — **PR2**
- [ ] T4: Live update схемы при изменениях в `/atlas/` (через WebSocket или polling) — **PR2**
- [ ] T5: Подсветка drift/broken блоков с tooltip-причиной из `syncReport.details` — **PR2**
- [ ] T6: Двойной клик по блоку с `subschema_id` открывает подсхему (рекурсия) — **PR2**
- [ ] T7: Кнопка «Implement» вызывает `composer.jsx` со сгенерированным context-pack для агента — **PR3**

## R-8.08 — рамка агента на «Обзоре» (сделано)
- [x] T8. Секция «🧭 Как агент понял этот блок» на панели «Обзор», выше Implementation Status: «Агент принял блок за», предупреждения об устаревании и неполноте, «Решено без вопроса», траектория или подсказка, как её задать. Данные — `SIMA_API.meta.blockMeaning` (сервер разбирает, канвас только рисует). RU/EN.
- [x] T9. R-8.09: ответ оператора на объявление прямо на «Обзоре» — «✓ Верно — писать код» (подтверждает и запускает реализацию тем же агентом), «✎ Не так» (поле поправки → агент переобъявляет), «подтвердить, не запуская»; для «поправлено», «контракт изменился», «не объявлено», «подтверждено» — своя строка и своё действие. Кнопки запуска скрываются после запуска, панель обновляется раз в 5 с.
- [x] T10. «Отправить агенту» передаёт client (раньше запуск из ?client=… уходил в корневой атлас) и пишет в лог, что сделал шлюз.

## R-8.10 — доделано
- [x] T11. Метка рамки агента на узле графа (⏸ ⟳ ✎ ◐) из построителя данных канваса.
- [x] T12. Кнопка «✎ Задать траекторию» и редактор на «Обзоре».
- [x] T13. Значок «LLM: …» в панели инструментов: кто генерирует текст (подписка через claude CLI, API-ключ, локальная модель или «нет — демо-ответы»), почему и как сменить.
- [x] T14. Живое обновление для `?client=` — хэш считается по атласу клиента.
- [x] T15. Живое обновление больше не закрывает открытый блок и не стирает черновики и уведомления секции смысла.
- [x] T16. Автотест в браузере (`npm run test:ui`); починен `playwright.config.js`.
- [x] T17. R-8.12: разница контракта с момента подтверждения на «Обзоре» (добавлено / изменено / удалено, было / стало) и секция «Формулировка контракта» + строка в Implementation Status.

## R-8.13 — дельта до записи (сделано)
- [x] Окно правки контракта: «Что изменит запись» — счётчики, риски, единицы; кнопка называет удаление.
- [x] Автор текста уходит в строку аудита; хвост «## Layer» сохраняется при ручной правке.
- [x] Черновик в окне переживает живое обновление; журнал активности — клиентский.

## R-8.14 — вид «Карта» (сделано)
- [x] Этажи, комнаты, плитки файлов с подписями; линзы «Состояние» и «Изменения» со следом изменения.
- [x] Закреплённые связи блока, файла и одной связи: стрелки, подписи на концах, метки у края вида для концов за экраном, «что именно?» — каждый импорт, вызов API и запуск.
- [x] Внутри блока: файлы с ролью и смыслом, соседи; файл: анатомия, код, переход по строке импорта.
- [x] Настройки вида, панели и место на карте переживают живое обновление; вход в карту сворачивает боковые панели, выход возвращает.
- [x] Статусные цвета проверены валидатором цветового зрения; вкладка «Файлы» показывает files.md, пока реестр пуст.

## R-8.16 — связи через файлы атласа на карте (сделано)
- [x] Связь блоков показывает чтение и запись чужих файлов атласа (файл, строка, «читает»/«пишет») и вызовы через сервер (маршрут → что использует его код).
- [x] Карточка файла: какие файлы атласа он читает и пишет и чьи они; закреплённый файл тянет стрелки к блокам-владельцам; строка кода с чужим файлом ведёт к его блоку.
- [x] Карточка блока: его данные, которыми пользуются другие; карточка продукта: файлы атласа без владельца.

## R-8.20 — агенты на карте (сделано)
- [x] Фишка агента в комнате блока: кто (C — Claude Code, S — прогон Sima) и что делает (✎ правит, ◎ читает, ⚗ тесты, › команда, … думает, ! ждёт вас, ✓ закончил); плитка файла, над которым он работает, — его цвета, пока он работает — с пульсом.
- [x] Между файлами (тесты, раздумья) агент остаётся у последнего файла, тонким контуром; файл контракта или атласа ставит его в комнату владельца.
- [x] Инспектор: «Агенты сейчас» с местом, правками, неудачами, тестами, коммитом; ждущий разрешения агент — в «Нужно вам»; честная пустота: хук не подключён / ещё не сообщал / никто не работает / сервер не ответил.
- [x] Опрос раз в 2,5 с, только пока карта открыта и вкладка видна; перерисовка — только когда что-то изменилось.

## R-8.22 — Codex на карте (сделано)
- [x] Фишка Codex «Cx»; состояние «остановлен вами» (■) для прерванного хода — Codex и Cursor.
- [x] Пустая карта называет хуки всех трёх агентов и напоминает про одобрение хука Codex в /hooks.

_Sources: [mission](blocks/b.ui-control/mission.md) · [kpi](blocks/b.ui-control/kpi.md) · [acceptance](blocks/b.ui-control/acceptance.md) · [tasks](blocks/b.ui-control/tasks.md)_

## b.core-sync (done)

# b.core-sync — mission

`b.core-sync` — **структурный** Sync Engine: проверяет, что граф контрактов
консистентен (mission/kpi/acceptance/depends_on/provides/files заполнены и
согласованы), что заявленные `tech_stack` не противоречат расширениям файлов
в `files.md`, и сводит все находки в один отчёт `atlas/sync_report.json`.
Это **детерминистический** слой — без LLM, без семантики, без «понимания
значения функций». Прогон — миллисекунды, повторяемость — побитовая.

«Рассинхрон» в полном смысле (код vs миссия, реальные импорты vs контракт,
семантика реализации vs обещание) **разделён архитектурно** между тремя
блоками — попытка сделать всё внутри одного блока вырастает в монолит и
смешивает дешёвые детерминистические проверки с дорогими LLM-вызовами:

- **код-vs-контракт** (реальные `import`/`export` блока vs его
  `depends_on`/`provides`) — **делегирован в `b.code-graph`**. Тот блок
  собирает детерминистическую карту imports/exports в
  `atlas/code_graph.json` и запускает детекторы
  `undeclared_code_dependency` + `provided_capability_not_exported`.
  `b.core-sync` потребляет `code_graph` через `depends_on` и ссылается на
  его результаты в своём агрегированном `sync_report.json`.
- **семантический sync** (LLM судит, реализует ли действительная функция
  то, что обещает миссия) — отдельная задача **T7 (PR3)** ниже. Запускается
  поверх уже зелёного `code_graph`: если структура ломается, тратить токены
  LLM на семантику бессмысленно. До оформления в T7 «соответствует ли
  реализация миссии?» уже выполняется через `scripts/semantic_verify.mjs`
  (`Contract as Arbiter`, R-7.94), который тоже потребляет `code_graph`
  как часть бандла кода — фактически T7 — это перенос вызова под
  контракт-крышу этого блока.

Текущая реализация (`frontend/atlas_sync.js` + `scripts/validate_*`)
закрывает структурный слой полностью; код-vs-контракт делегирован и работает
через `b.code-graph`; семантический слой существует через
`semantic_verify.mjs` и формально оформится в T7. Единственный остающийся
реальный долг — расщепление источника правды: `frontend/atlas_sync.js` пишет
проверки в `localStorage`, а Rule 1 требует фиксации каждого изменения в
`checks.log` на файловой системе. Это **T8** ниже.

## Layer
logic

## Что должен делать в done-версии (роадмап)

1. **Структурный sync (PR2, DONE)** — `validate_block_contracts`,
   `validate_dependency_contracts`, `validate_files_registry`,
   `validate_no_template_placeholders`, `validate_stack_mismatch`. Все
   пишут в `atlas/sync_report.json`.
2. **Код-vs-контракт sync (R-7.99, DELEGATED to `b.code-graph`)** —
   `b.core-sync.depends_on: b.code-graph: code_graph`; нарушения видны на
   канвасе как drift на источнике-блоке, не на нас. См. отдельную задачу
   `b.code-graph` за деталями детектора.
3. **Семантический sync (T7, PR3)** — LLM судит код ↔ миссия поверх
   детерминистической карты. Зависит от `b.llm-gateway: llm_call_structured`.
   Запускается только когда `code_graph` зелёный.
4. **Унификация источника правды `checks.log` (T8, DONE)** — после R-7.99
   `frontend/atlas_sync.js` `logCheck` пишет в **оба** места одновременно:
   немедленно в `localStorage` (для мгновенной UI-реакции и offline-режима)
   и через `POST /atlas/checks/append` в реальный `atlas/blocks/<id>/checks.log`
   на диске. Канонический источник правды — **файл на диске**;
   `localStorage` — write-through кэш, его роль ограничена быстрым рендером
   и устойчивостью к временной потере связи. Расхождение невозможно: каждая
   запись идёт в оба источника одновременно, и при следующем чтении с
   диска localStorage обновляется через `loadAtlas`. Закрывает
   методологическое нарушение Rule 1: канонические checks теперь живут на
   файловой системе там, где их видят CLI-валидаторы и git.

## Out of scope
- Генерация документации (это `b.docs`).
- UI-визуализация sync-отчёта (это `b.ui-control`).
- Карта imports/exports как таковая (это `b.code-graph` — мы только
  потребитель и агрегатор).

# b.core-sync — KPI

- **KPI-1 (contract sync)**: для каждого блока `X` с `depends_on: [{ block_id: Y, capability: C }]` проверяется, что `Y.provides` содержит `C`. Если нет — `drift_reason="missing_capability"`. Сейчас: ✓ (`validate_dependency_contracts.mjs` парсит `dep: cap` формат из `depends_on.md` и сверяет с `provides.md`; findings пишутся в `atlas/sync_report.json` под секцией `dependencyValidation`).
- **KPI-2 (stack sync)**: `validate_stack_mismatch.mjs` обнаруживает кросс-экосистемные несоответствия — если файл в `files.md` имеет расширение из чужой language-экосистемы (напр. `.py` при JS-стеке), блок получает `drift: stack_mismatch`. Проверка **унидиректциональна** (per architecture decision 2026-06-09): обнаруживается несовместимый файл, не подтверждается наличие совместимых — это linter-concern, не sync-concern. Сейчас: ✓ (детектор работает; selftest подтверждает A3).
- **KPI-3 (semantic sync)** [PR3]: LLM сравнивает `mission.md ↔ checks.log + tasks.md` и возвращает `is_consistent: bool, reasons: []`. Цель — `precision >= 0.8` на golden set из 10 блоков. Сейчас: ✗.
- **KPI-4 (false-positive rate)**: при двух прогонах syncCheck без изменений отчёт идентичен (нет случайных drift-flag). Сейчас: ✓ (детерминирован).
- **KPI-5 (latency)**: `runSyncWithChecks` отрабатывает за < 500 ms на 20 блоках. Сейчас: ✓ (≈ 50 ms на 5 блоках).

# b.core-sync — tasks

- [x] T1: Расширить модель блока в `graph.json` полями `layer/type/mvp/subschema_id/files` (схема v2) — **PR2** (все блоки уже несут layer/type/mvp/subschema_id/files; graph.json имеет `"version": 2`)
- [ ] T2: Контракт `depends_on: [{block_id, capability}]` (структурный объект, не строка) — **PR2** (DEFERRED: изменение формата graph.json's depends_on ломает UI-компоненты из b.ui-control; depends_on.md уже имеет structured `dep: cap` формат; graph.json останется string-array для обратной совместимости с canvas)
- [x] T3: Stack-mismatch detector: сопоставлять `tech_stack` блока с расширениями файлов в `files.md` — **PR2**
- [x] T4: Реальная карта imports/exports + детектор `undeclared_code_dependency` — **делегировано в `b.code-graph`** (R-7.99). `b.core-sync` потребляет `code_graph` capability через `depends_on`. Прежний план «LLM-gate через `callLLM` для mission ↔ files» отделён в PR3 ниже как чисто-семантический слой поверх детерминистической базы.
- [x] T5: Сохранение детального `sync_report.json` (не только `details: []`, а с file/line ссылками) — **PR2**
- [x] T6: false-positive guard: при двух запусках без изменений — отчёт идентичен — **PR2** (validate_*.mjs не используют Math.random() или time-based seeding в findings; findings идентичны между запусками; только `checkedAt` timestamps отличаются, что ожидаемо; KPI-4 статус ✓)
- [ ] T7 (PR3): LLM-семантический слой ПОВЕРХ `code_graph` — судит, реализует ли действительная функция то, что обещает миссия. Запускается только на блоках, где детерминистический `code_graph` уже зелёный. Фактически вызов уже реализован в `scripts/semantic_verify.mjs` (R-7.94); T7 — перенос его под контрактную крышу этого блока, добавление в `sync_report.json` агрегации и параметризация по списку блоков.
- [x] T8: Унификация источника правды `checks.log`: `frontend/atlas_sync.js` `logCheck` теперь параллельно с `localStorage` POST'ит в новый эндпоинт `POST /atlas/checks/append` (R-7.99), который дописывает TSV-строку в `atlas/blocks/<id>/checks.log` на диске. Эндпоинт защищён валидацией `block_id` (whitelist `[a-zA-Z0-9._-]+`, 404 на неизвестный блок), санитизирует embedded `\t/\n/\r` в note, fire-and-forget — UI не стоит на запросе. Selftest `tests/checks_append_endpoint.selftest.mjs` 6 групп зелёные. Закрывает методологическое нарушение Rule 1 из вердикта 2026-06-09.

_Sources: [mission](blocks/b.core-sync/mission.md) · [kpi](blocks/b.core-sync/kpi.md) · [acceptance](blocks/b.core-sync/acceptance.md) · [tasks](blocks/b.core-sync/tasks.md)_

## b.db (idea)

# b.db — mission

Atlas storage слой: единый источник правды для графа продукта (`graph.json`), блоков (`blocks/<id>/*.md`), очереди ingestion (`ingestion_queue.jsonl`), журналов transitions/decisions/checks. Цель — предоставить детерминированный API для чтения/записи без дрейфа.

В MVP — это plain markdown + JSON файлы на диске + localStorage-кеш на клиенте через `atlas_sync.js`. В production-варианте — миграция на SQLite или Postgres с тем же файловым API через MCP-сервер (атомарность, версии, multi-tenant).

## Layer
data

## Что должен делать в done-версии
1. Атомарные write-операции (block update = single transaction, не оставляем half-written файлы при сбое).
2. Версионирование блока: каждое изменение mission/kpi/depends/provides пишется в `history/<timestamp>.diff`.
3. Migration runner: если схема `graph.json` меняется (как в PR2 при добавлении `layer/type/mvp`), мигратор обновляет старые блоки.
4. Read-API: `getBlock(id)`, `listBlocks(filter)`, `getDependencies(id)`, `getHistory(id)` — единый интерфейс для UI и MCP.

## Out of scope
- Векторный поиск (это backup-память, не основная).
- Multi-project namespacing (PR в стек после PR4).

# b.db — KPI

- **KPI-1 (atomicity)**: при kill -9 во время `update_block` файлы блока остаются в консистентном состоянии (либо все изменения применены, либо ни одного). Сейчас: ✗ (нет atomic-write через rename).
- **KPI-2 (history)**: каждый `transition_block` и `update_block` создаёт запись в `atlas/transitions.log` с before/after. Сейчас: ✓ (`scripts/log_transition.mjs`).
- **KPI-3 (versioning)**: при `update_block` старая версия mission/kpi сохраняется в `blocks/<id>/history/<timestamp>.md`. Сейчас: ✗ (history-папок нет).
- **KPI-4 (read-API)**: MCP tool `read_block` возвращает все *.md и *.log одной операцией < 50 ms. Сейчас: ✓.
- **KPI-5 (migration)**: при изменении схемы graph.json есть `scripts/migrate_<from>_<to>.mjs` и nightly его прогоняет. Сейчас: ✗ (миграции нет).

# b.db — tasks

- [ ] T1: Atomic write через temp-file + rename для всех `update_block`-операций в MCP — **PR2**
- [ ] T2: Версионирование: каждый update сохраняет старый mission/kpi в `blocks/<id>/history/<timestamp>.md` — **PR2**
- [ ] T3: Migration runner `scripts/migrate_v1_v2.mjs` (добавляет layer/type/mvp в старые блоки) — **PR2**
- [ ] T4: Read-API через MCP: `get_block_history`, `list_blocks_by_layer` — **PR2**
- [ ] T5: Расширить `db_schema.json` валидной JSON Schema для `graph.json` и блоков — **PR2**
- [ ] T6: Multi-project namespace: `/atlas/projects/<name>/blocks/...` — **PR4**

_Sources: [mission](blocks/b.db/mission.md) · [kpi](blocks/b.db/kpi.md) · [acceptance](blocks/b.db/acceptance.md) · [tasks](blocks/b.db/tasks.md)_

## b.agent-orchestrator (review)

# b.agent-orchestrator — mission

Шина между Sima и любым coding-агентом (Cursor, Claude Code, Codex CLI, Antigravity). Главная задача — обеспечить, чтобы все агенты работали по **одному и тому же** context-pack, читали `/atlas/blocks/<id>/` перед написанием кода и пушили обратно реальные события (file edits, shell calls, status transitions), а не шаблонные «sync pass»-логи.

## Layer
ai

## Что реализовано (после PR4)

1. **MCP-сервер** `scripts/mcp_atlas_server.mjs` (21+ tools: read_block / list_dependencies / sync_check / build_context_pack / log_check / mark_file_dead / update_block / generate_validated_bundle / nightly_consolidation / render_wiki_html / ingest_chat_distillate / enqueue_ingestion / apply_ingestion_queue ...). Cursor подключает его через `.cursor/mcp.json`.
2. **`.cursor/hooks.json` по настоящему протоколу Cursor** (R-8.21; пишет `generate_cursor_hooks.mjs`): `{ version: 1, hooks: { event: [{ command, timeout, matcher? }] } }`, только задокументированные ключи. Cursor отдаёт событие JSON на вход, каждая наша команда называет своё событие (`--hook=` / `--cursor=`) и отвечает то, что нужно ему (`scripts/cursor_hook_io.mjs`):
   - `sessionStart` → `inject_context_pack.mjs` (контекст проекта в `additional_context` — единственный способ хука дать чату контекст).
   - `beforeShellExecution` → `guard_against_drift.mjs` (команда против `tech_stack.md` отклоняется ответом `deny` с тем, как её разрешить; иначе хук молчит — решает одобрение пользователя).
   - `afterFileEdit` → `observe_file_edit.mjs` (правка в `checks.log` блока через `files.md` reverse-mapping).
   - `sessionEnd` → `calc_intelligence_health.mjs` (обновляет дашборд в конце чата).
   - `agent_live_hook.mjs --cursor=<событие>` на 10 событиях — чат Cursor на карте кода.
3. **`validate_cursor_hooks.mjs`** — gate в nightly: события и ключи, которые документирует Cursor; наши скрипты в режиме хука для своего события; без failClosed на наших; наши записи совпадают с генератором; `--json` для индикатора в шапке холста.
4. **Integration test** `tests/cursor_hooks_actions.test.mjs` (19 случаев): три скрипта из терминала и так, как их запускает Cursor; ловит каждый способ сломать протокол; генератор сохраняет чужие хуки.
5. **AGENTS.md / CLAUDE.md** генерируются `scripts/generate_agent_contracts.mjs` и одинаковы для всех агентов.
6. **Агенты на карте** (R-8.20–R-8.22): каждый агент сам сообщает, что делает, через свой хук — Claude Code (`.claude/settings.json`), Cursor (`.cursor/hooks.json`), Codex (`.codex/hooks.json`); карта кода показывает, кто на каком файле, кто ждёт человека и чем кончились тесты (`GET /atlas/agents/live`).

## Что осталось до done
- Live-проверка с реальным Cursor в IDE: запустить пример pip-команды, убедиться, что она блокируется в реальном окружении, а чат появляется на карте (сейчас — в тестах, которые запускают команды `.cursor/hooks.json` так, как Cursor; см. `atlas/ops/cursor_live_test.md`).
- Adapter для Claude Code CLI: MCP tool `run_block_implementation(block_id)` → `claude --print --add-dir atlas/blocks/<id>`.
- Real diff-парити между Cursor MCP и Claude CLI context-packs (PR4.5).

## Out of scope
- LLM-извлечение смысла из чата (это `b.llm-gateway`).
- UI-операции по блоку (это `b.ui-control`).

# b.agent-orchestrator — KPI

- **KPI-1 (valid hooks)**: `.cursor/hooks.json` использует только реальные Cursor события и ключи, а каждый хук отвечает по протоколу Cursor (событие — JSON на входе, ответ — то, что нужно событию). Сейчас: ✓ (R-8.21: `validate_cursor_hooks.mjs` проверяет события, ключи, флаги событий и совпадение с генератором).
- **KPI-2 (real observation)**: после каждого `afterFileEdit` в `checks.log` соответствующего блока появляется запись с актуальным `git diff --stat`. Сейчас: △ (R-8.21: хук берёт путь из JSON Cursor, считает `git diff --stat` и помечает наблюдение `via: cursor` — проверено тестами; в живом Cursor ещё нет).
- **KPI-3 (drift guard)**: shell-команда, противоречащая `tech_stack.md`, блокируется хуком и логируется (`checks.log` блока и `atlas/transitions.log`). Сейчас: △ (R-8.21: ответ `deny` с тем, как разрешить, и запись `drift_guard fail` — проверено тестами, которые запускают команды `.cursor/hooks.json` как Cursor; в живом Cursor ещё нет — A5).
- **KPI-4 (parity)**: `validate_agent_parity.mjs` подтверждает, что для любого блока context-pack одинаков для Cursor (через MCP `build_context_pack`) и для Claude Code (через CLI с `--add-dir`). Сейчас: △ (есть `validate_parity_matrix.mjs`, но проверка формальная).
- **KPI-5 (no-chat-leak)**: чат с агентом не попадает в долгую память Atlas; в `decisions.log` блока — только distillate, не сырые сообщения. Сейчас: ✓ (есть, но distillate приходит через regex-grep, не LLM).

# b.agent-orchestrator — tasks

- [x] T1: Заменить выдуманный `afterPromptSent` в `.cursor/hooks.json` на валидные Cursor события — **PR4**; R-8.21: и по настоящему протоколу Cursor — событие JSON на входе, ответ, который нужен событию (`generate_cursor_hooks.mjs`, `validate_cursor_hooks.mjs`)
- [x] T2: Реализовать `scripts/observe_file_edit.mjs`: на `afterFileEdit` пишет в `checks.log` блока с `git diff --stat` — **PR4**; R-8.21: путь из JSON Cursor, git без shell
- [x] T3: `scripts/guard_against_drift.mjs`: на `beforeShellExecution` сверяет команду с `tech_stack.md` — **PR4**; R-8.21: отказ ответом `deny`, иначе молчит. Живая проверка в Cursor — A5
- [ ] T4: Adapter для Claude Code CLI: MCP tool `run_block_implementation(block_id)` — **PR4**
- [ ] T5: `validate_agent_parity.mjs` — нечестная проверка форматов; нужно сравнение реального context-pack diff между агентами — **PR4**
- [ ] T6: Distillate генератор через `b.llm-gateway`: чат → factual notes → блок — **PR3**

## Late-stage (Symphony-inspired) — после PR4.5 / PR-Live стабильны

- [x] T7: **Run-lifecycle FSM** done — `scripts/run_state.mjs` (`startRun / transitionRunState / getRun / listRuns / cancelRun / detectStalledRuns`) с состояниями `PreparingWorkspace → LaunchingAgent → Running → Verifying → Finishing → Succeeded | Failed | Stalled | TimedOut | Canceled`. ALLOWED_TRANSITIONS строго проверяет переходы, terminal states запрещают любые исходящие переходы. Stalled-detection: `last_event_at` > `max_idle_ms` (default 10 min, env `ATLAS_RUN_MAX_IDLE_MS`). State files: `atlas/run_state/<run_id>.json` с history-array. tests/run_state.selftest.mjs 8 групп (start, happy path, invalid transition, terminal lock, cancel + noop, listRuns active filter, detectStalled + fresh untouched, unknown state). Bootstrap exposes `runsByBlock` (last 7 days). ArchInspector RunStatusSection рендерит цветной badge + agent + timing + verifier verdict + Cancel кнопка. MCP tools list_runs/get_run/cancel_run/detect_stalled_runs. atlas_api endpoint /runs/cancel. Wired into nightly + run_block_implementation.mjs. — **PR-7 DONE**
- [x] T8: **Per-block sandboxed workspace** done — `scripts/agent_workspace.mjs` (`createWorkspace / captureDiff / writeDiffProposal / cleanupWorkspace / listWorkspaces`). Workspaces под `~/.atlas_workspaces/<run_id>/` (override `ATLAS_WORKSPACES_ROOT`). SKIP_DIRS пропускает `node_modules / atlas/llm_traces / process_runs / run_state / acceptance_runs / history / eval_history / dist / .git`. Diff capture через unix `diff -urN` + sha256 hash compare; truncate text >4KB. cleanupWorkspace safety: refuses paths outside WORKSPACES_ROOT AND requires `.atlas_workspace.json` marker. tests/agent_workspace.selftest.mjs 7 групп (create + marker; SKIP_DIRS not copied; zero-change; added/modified/removed detection; writeDiffProposal kind=agent_run_diff with changed_files + diff_preview; cleanup safety + happy path; listWorkspaces). MCP tools list_workspaces + cleanup_workspace. — **PR-8 DONE**
- [x] T9: **Workspace + verifier integration** done — `scripts/run_block_implementation.mjs` теперь: startRun → if `ATLAS_USE_WORKSPACE=1` createWorkspace → fsm('LaunchingAgent') → spawn agent с `cwd=workspace.workspace_path` → fsm('Running') → on exit: fsm('Finishing') → captureDiff (workspace mode) → writeDiffProposal kind=agent_run_diff → fsm('Verifying') → spawn verify_block_acceptance с `ATLAS_ROOT=<workspace>/atlas` → fsm('Succeeded'|'Failed') based on verdict → cleanup workspace ONLY if verdict !== fail AND no pending diff_proposal_id (preserve for inspection / Accept). ProposalsPanel renders kind=agent_run_diff blue card with changed_files list (+/− kind-coded), workspace_path, diff_truncated marker, Accept (apply diff) / Reject buttons. — **PR-9 DONE**

## R-8.20 — агенты на карте (сделано)
- [x] T20.1: `scripts/agent_live_hook.mjs` + `.claude/settings.json` — хук Claude Code на 9 событий агента, в фоне (`async`): одна строка события в `atlas/run_state/agents/<сессия>.jsonl` (папку не берёт git). Выключается `SIMA_LIVE_AGENTS=0`.
- [x] T20.2: `scripts/agents_live.mjs` — сборка состояния из журнала (в любом порядке событий), кто остаётся на карте, активные прогоны Sima на своих блоках.
- [x] T20.3: `GET /atlas/agents/live` — агенты и честный ответ, подключён ли хук и сообщал ли он.
- [x] T20.4: Cursor на карте (R-8.21): хуки читают событие из JSON на входе и отвечают по протоколу Cursor (`scripts/cursor_hook_io.mjs`); `agent_live_hook.mjs --cursor=<событие>` на 10 событиях `.cursor/hooks.json` — чат Cursor на карте как агент «Cu», итог тестов по коду выхода; наблюдения правок помечены `via`.
- [x] T20.5: Codex на карте (R-8.22): у Codex всё-таки есть хуки (`.codex/hooks.json`, формат Claude Code) — `agent_live_hook.mjs --codex` на 10 событиях; чтение через shell и правки apply_patch — на файлах, итог тестов — по коду выхода из записи сессии; хуки нужно один раз одобрить в `/hooks`. Файлы сессий читать не понадобилось.

_Sources: [mission](blocks/b.agent-orchestrator/mission.md) · [kpi](blocks/b.agent-orchestrator/kpi.md) · [acceptance](blocks/b.agent-orchestrator/acceptance.md) · [tasks](blocks/b.agent-orchestrator/tasks.md)_

## b.docs (done)

# b.docs — mission

Документ-генератор Атласа: на каждый блок собирает живую страницу wiki из его `mission.md / kpi.md / acceptance.md / depends_on.md / provides.md / files.md / patterns.md`. На каждый проект собирает `auto_tz.md` (агрегированное ТЗ) и `roadmap.md` (приоритизированный список блоков по статусу и зависимостям).

Главное правило — **никакой генерации текста, не основанной на содержимом блоков**. Если у блока mission.md шаблонный или пустой, в wiki это блок попадает с явной пометкой `[требует заполнения]`, а не «Ключевая цель блока…».

Реализация: `scripts/generate_wiki.mjs`, `scripts/generate_tz_from_atlas.mjs`, `scripts/render_wiki_html.mjs`, `scripts/rebuild_atlas_roadmap.mjs`.

## Layer
content

## Что должен делать в done-версии
1. Wiki содержит секции по слоям (front/back/ai/data/...) и навигацию между блоками по `depends_on`.
2. Mermaid-диаграмма графа в `wiki.html` (по `graph.json`).
3. ТЗ автогенерируется только из non-template mission/kpi (контракт `validate_no_template_placeholders`).
4. Roadmap учитывает не только статус блока, но и `depends_on` (топологическая сортировка).
5. Скриншоты блоков (когда `b.ui-control` дойдёт до этой фичи) встраиваются в wiki.

## Out of scope
- Извлечение содержимого блоков из чата (это `b.llm-gateway` + `b.agent-orchestrator`).

# b.docs — KPI

- **KPI-1 (no template leakage)**: ни одна страница wiki не содержит шаблонных фраз («Ключевая цель блока», «Автосоздано», «определить»). Сейчас: ✗ (пока проверка не подключена; PR1 чинит).
- **KPI-2 (graph diagram)**: `wiki.html` содержит Mermaid-диаграмму с блоками и зависимостями. Сейчас: ✗ (`render_wiki_html.mjs` рендерит plain markdown).
- **KPI-3 (layer navigation)**: wiki разбит на разделы по слоям (front/logic/ai/data/...). Сейчас: ✗ (зависит от поля `layer` в graph.json — добавляется в PR2).
- **KPI-4 (roadmap topo-sort)**: при двух блоках A→B (A зависит от B), B всегда раньше A в roadmap, даже если у B статус `done`, а у A `wip`. Сейчас: ✗ (`rebuild_atlas_roadmap.mjs` сортирует только по статусу).
- **KPI-5 (auto_tz coverage)**: auto_tz.md содержит секции для каждого активного блока с заполненной mission, и пропускает блоки в статусе `idea` без mission. Сейчас: △ (генерирует все, без фильтра по template).

# b.docs — tasks

- [ ] T1: Подключить `validate_no_template_placeholders` как gate в `generate_wiki.mjs` (PR1)
- [ ] T2: Mermaid-диаграмма графа в `wiki.html` (по `graph.json`) — **PR2**
- [ ] T3: Wiki-секции по слоям (front/logic/ai/data/...) — **PR2**
- [ ] T4: Roadmap topo-sort по `depends_on` — **PR2**
- [ ] T5: Skip blocks `idea+empty mission` в `auto_tz.md` — **PR1**
- [ ] T6: Cross-link между блоками через ссылки в wiki — **PR2**

_Sources: [mission](blocks/b.docs/mission.md) · [kpi](blocks/b.docs/kpi.md) · [acceptance](blocks/b.docs/acceptance.md) · [tasks](blocks/b.docs/tasks.md)_

## b.llm-gateway (review)

# b.llm-gateway — mission

Единая точка входа для всех LLM-вызовов внутри Атласа. Реализовано в `scripts/llm_gateway.mjs`:

- **Provider-agnostic API**: `callLLM({provider, model, system, prompt, schema, max_tokens, temperature, op, strict})` для anthropic / google / mock.
- **Structured output** через JSON Schema: для Anthropic — через tool-use (`submit_structured_response`), для Gemini — через `responseSchema`.
- **Mock-провайдер** с двумя уровнями lookup: точный hash (provider+model+prompt) и prompt-only hash. При отсутствии fixture — детерминированный пустой объект по schema. Используется в CI, golden-set eval'ах и при отсутствии API-ключей.
- **Trace-логирование**: каждый вызов пишет `atlas/llm_traces/<UTC>__<provider>__<hash>.json` с провайдером, моделью, в/о токенами, оценкой стоимости в USD, schema-валидностью и причинами ошибок. `.gitignore` отсекает шум, оставляя `.gitkeep`.
- **Token budget** (`LLM_MAX_INPUT_TOKENS`) и **per-run cost cap** (`LLM_MAX_USD_PER_RUN`) — оба читаются из `.env`. Превышение → выброс при `strict: true`.
- **Provider fallback**: если запрошенный провайдер недоступен или отвалился (5xx / timeout / auth), gateway без `strict` падает обратно на mock и логирует это в trace (`fallback_to_mock: true`).
- **Sugar-функция** `extractBlockSchema(dialogText)` принимает диалог и возвращает `{ blocks: [{id, title, mission, layer, type, mvp, status, depends_on, provides, tech_stack, confidence}] }` — это и есть «извлечение блоков из чата», которое требует ТЗ.

В PR3 заменён regex `/(?:block|блок)\s+([a-z0-9._-]+)/giu` в `scripts/analyze_conversation_to_atlas.mjs` на вызов `extractBlockSchema()` через этот gateway. Результат: новый блок создаётся в `graph.json` со всеми структурными полями и заметкой о происхождении (LLM extraction, confidence). Для существующих блоков LLM-предложения **не перезаписывают** content — только дописывают `llm_extraction` запись в `checks.log` (это будущий human-in-loop accept/reject в UI).

Golden eval: 5 эталонных диалогов, средняя точность ≥ 0.7 (на mock — 1.0).

## Layer
ai

## Что должен делать в done-версии (после review)
1. Live-test против реального Anthropic / Gemini API (нужен ключ в `.env`).
2. UI confidence/diff flow (composer.jsx) — accept/reject предложенных LLM блоков.
3. Eval на 30+ реальных диалогов вместо 5 синтетических.
4. Persistent eval suite в nightly с историей точности.
5. Подключить gateway во все остальные места, где имеет смысл LLM (sync semantic-check, distillate fact extraction).

## Out of scope
- Embeddings / vector search.
- Streaming.
- Fine-tuning или local-inference (vLLM и т.п.) — оставлено на enterprise mode.

# b.llm-gateway — KPI

- **KPI-1 (structured output)**: `callLLM({ schema })` гарантирует, что ответ — валидный JSON по `schema`; при невалидном ответе — 1 ретрай + понятная ошибка. Сейчас: ✗ (блока нет).
- **KPI-2 (mock parity)**: тестовый прогон с `LLM_PROVIDER=mock` и реальный с `LLM_PROVIDER=anthropic` дают одинаковую форму ответа (одна схема). Сейчас: ✗.
- **KPI-3 (cost cap)**: `LLM_MAX_USD_PER_RUN=0.05` (по умолчанию) — превышение стоп. Сейчас: ✗.
- **KPI-4 (latency)**: p95 < 6 секунд на 4k токенов входа Claude Haiku. Сейчас: n/a.
- **KPI-5 (provider fallback)**: при 429 от primary → автоматический fallback на secondary провайдера, если оба ключа есть. Сейчас: ✗.

# b.llm-gateway — tasks

- [ ] T1: Спроектировать единый интерфейс `callLLM({provider, model, prompt, schema, max_tokens, temperature})`
- [ ] T2: Реализовать adapter для Anthropic (Claude) с structured output через tool-use
- [ ] T3: Реализовать adapter для Google (Gemini) с responseSchema
- [ ] T4: Mock-режим (детерминированные ответы из `tests/llm_mocks/`)
- [ ] T5: Trace-логирование в `atlas/llm_traces/`
- [ ] T6: Cost-guard и fallback между провайдерами
- [ ] T7: CLI `llm_gateway.mjs --self-test` с mock-данными
- [ ] T8: Замена regex в `analyze_conversation_to_atlas.mjs` на `extractBlockSchema`
- [ ] T9: Eval на golden set из 5 диалогов (precision >= 0.7)

_Sources: [mission](blocks/b.llm-gateway/mission.md) · [kpi](blocks/b.llm-gateway/kpi.md) · [acceptance](blocks/b.llm-gateway/acceptance.md) · [tasks](blocks/b.llm-gateway/tasks.md)_

## b.operator-profile-learner (done)

# b.operator-profile-learner — mission

Адаптивный модуль, который наблюдает за тем, **как именно** работает конкретный пользователь Атласа, запоминает его рабочие паттерны / стек / запреты / уроки из неудач, и адаптирует под них:

- что подмешивает в context-pack для агента (`inject_context_pack.mjs`)
- что предлагает при создании нового блока / нового проекта
- что блокирует через `guard_against_drift.mjs` (запрещённые фреймворки)
- что подсвечивает в sync-check как «warning: ты обычно делаешь иначе»
- какие шаблоны (backend / frontend / testing-stack) предлагает по умолчанию

Без этого блока Атлас одинаковый для всех — а должен быть **личным**.

## Layer
ai

## North Star
> При создании нового блока пользователь видит «персональный совет» (стек / агент / шаги работы), основанный на его собственной истории, а не на дефолтных шаблонах. И когда он отклоняется от своих успешных паттернов — Атлас об этом тихо говорит, не диктует.

---

## Что наблюдается (источники данных)

Все источники уже существуют в репо благодаря PR1–PR-Live; этот блок — read-only потребитель + агрегатор:

| Источник | Что вытягивается |
|---|---|
| `atlas/blocks/<id>/checks.log` | время на блок до `done`, частота `broken`, кто двигал статус |
| `atlas/transitions.log` | rollback rate (как часто `done → broken → wip` происходит у конкретных блоков) |
| `atlas/proposals/*.json` | accept-rate / reject-rate / topic-распределение LLM-предложений |
| `atlas/agent_invocations/*.txt` | какому агенту и сколько раз шёл prompt; success-summary в checks.log |
| `atlas/llm_traces/*.json` | какой провайдер, model, fallback_to_mock частота |
| `atlas/process_runs/cursor_observations/*.json` | какие файлы редактируются часто; типичный диаметр коммита |
| `atlas/blocks/<id>/decisions.log` | архитектурные решения и причины |
| `atlas/blocks/<id>/patterns.md` | формализованный «что работало / что не работало» |
| `atlas/projects/<proj>/tech_stack.md` | какой стек выбрал каждый раз |
| `atlas/transitions.log + checks.log` cross-ref | время между «принят план» и «появился первый код» |

## Что сохраняется (output, файлы)

```
atlas/operator_profile/
  profile.json                ← главная карточка пользователя
  patterns/
    work_style.json           ← spec_size_preference, test_each_step, ...
    agents.json               ← claude/openai/gemini статистика
    tech_stack.json           ← frequency × satisfaction по фреймворкам
    environment.json          ← os/node/python/shell
    failures.json             ← повторяющиеся проблемы
  templates/
    backend-mvp.json          ← готовый шаблон для нового MVP-бэка
    backend-prod.json
    frontend-spa.json
    testing-stack.json
  dont_use.json               ← жёсткий список запретов («никогда не предлагай vue»)
  lessons.json                ← уроки из неудач, могут устаревать
  history/<UTC>.json          ← snapshot каждой пере-агрегации (как eval_history)
```

`profile.json` — пример shape:

```json
{
  "operator_id": "default",
  "updated_at": "2026-05-02T...",
  "work_style": {
    "spec_size_preference": "big_first",
    "test_each_step": false,
    "common_failure_modes": ["шаг недотестирован", "framework not scaling"],
    "median_time_idea_to_done_h": 6.5
  },
  "agents_used": {
    "claude": { "count": 142, "success_rate": 0.78, "best_for": ["architecture", "schema"] },
    "openai": { "count":  23, "success_rate": 0.81, "best_for": ["debug", "specific_implementation"] },
    "gemini": { "count":  51, "success_rate": 0.62, "best_for": ["batch_extraction"] }
  },
  "tech_stack_history": {
    "frontend": [{ "name": "react",   "uses": 12, "satisfaction": "high" }],
    "backend":  [{ "name": "fastify", "uses":  4, "satisfaction": "medium" }]
  },
  "dont_use":   ["mongo", "vue", "django"],
  "always_use": [{ "category": "language", "value": "typescript" }],
  "environment": { "os": "windows", "node": "22.x", "shell": "powershell" },
  "scale_preference": "MVP_then_grow",
  "lessons_learned": [
    { "id": "L-001",
      "lesson": "Большое ТЗ + delegate-without-checks → 2 раза получили нерабочий код. Перепроверять каждые 30 мин.",
      "evidence": ["b.payments@2026-04-12", "b.search@2026-04-19"],
      "expires_at": null }
  ]
}
```

---

## Когда работает (триггеры)

| Тип | Когда | Что делает |
|---|---|---|
| **Real-time point-update** | После каждого `accept_proposal` / `reject_proposal` / `agent_invocation` / `transition_block` (done/broken) | мутирует один counter в нужной патч-секции profile.json (10–50ms работа, без LLM) |
| **Nightly aggregation** | В составе `nightly_consolidation.mjs` | пере-агрегирует все источники с нуля, пишет `history/<UTC>.json`, обновляет `profile.json` |
| **On-demand LLM analysis** | По MCP-tool `recompute_operator_profile {analyze_failures: true}` или по кнопке в UI | через `b.llm-gateway` достаёт уроки из `decisions.log + checks.log fail` записей, кладёт в `lessons.json` |
| **Project-start hint** | Когда в `analyze_conversation_to_atlas` появляется новый блок без `tech_stack` | подбирает шаблон из `templates/` и пишет в proposal `suggested_template: backend-mvp` |

**Минимум данных для запуска**: ≥ 5 transitions `done` ИЛИ ≥ 10 `agent_invocations` за всю историю. Иначе модуль просто молчит — никаких advice.

---

## Где применяется (потребители)

| Потребитель | Как использует profile |
|---|---|
| `inject_context_pack.mjs` | Добавляет секцию `## Operator profile (likely preferences)`: «Этот оператор предпочитает ... никогда не использует ... в прошлом был bad case с ...». Агент видит эти подсказки прямо в промпте. |
| `analyze_conversation_to_atlas.mjs` | При создании нового блока в `proposed.tech_stack` подставляет `templates/<scope>.json` если LLM ничего конкретного не предложил. |
| `guard_against_drift.mjs` | Дополняет `forbidden_substrings` из `tech_stack.md` файлами из `dont_use.json` оператора (личные запреты). |
| `validate_*` валидаторы | Раз в nightly выкидывают `warning` если в активном блоке используется фреймворк, помеченный `dont_use`. Не fail, только warn. |
| UI (PR3.5 ProposalsPanel + Inspector) | На карточке предложения показывает badge `соответствует/противоречит профилю` рядом с Accept/Reject. |
| UI (Layer 2 Inspector) | Под mission блока — секция `Подсказки от профиля`: «попробуй заменить fastify на express — у тебя 12 успешных запусков на нём». |
| `run_block_implementation.mjs` | Если у пользователя есть строка `agents_used.claude.best_for: ["architecture"]` и блок касается архитектуры — выбирает claude по умолчанию. |
| MCP-tools | `read_operator_profile`, `recompute_operator_profile`, `set_dont_use`, `set_always_use`, `add_lesson` |

---

## UX-принципы

1. **Тихо, не громко.** Профиль — это **подсказки** в context-pack агента и тёплые badge'и в UI. Не модальные окна, не блокировки (кроме явных `dont_use`).
2. **Ревёрсивно.** Любая запись в profile может быть откатана через UI «забыть этот паттерн» / `revoke_lesson`.
3. **Прозрачно.** Каждое поле в `profile.json` имеет `evidence: [block_id]` — пользователь видит **на основе чего** Атлас сделал вывод.
4. **Не auto-применяется к коду.** Профиль — это *совет*, не *патч*. Чтобы изменить блок, нужен явный Accept (через PR3.5 proposals flow).
5. **Privacy by default.** `atlas/operator_profile/` локально, `.gitignore` опционально для multi-user сценариев. PII не собирается.

---

## Out of scope

- Cross-user / team-wide profile — это позже (`b.team-profile-learner` как наследник).
- Реальные ML-модели на профиле — только counters и rule-based аналитика. Если нужно умнее — через `b.llm-gateway` по запросу, не как hot path.
- Авто-fine-tuning LLM на пользователе — нет, мы остаёмся на context-pack уровне.

---

## Интеграция с уже существующими блоками

- **depends_on**: `b.db` (read: transitions.log, журналы проверок и решений в папках блоков, graph.json), `b.llm-gateway` (для on-demand failure analysis). `b.core-sync` и `b.docs` — не зависимости: журналы проверок лежат в хранилище блоков, а не в Sync Engine; «карточку пользователя» в wiki никто не рисует — профиль читает генератор данных канваса Docs Builder, и это его связь (R-8.19). `b.agent-orchestrator` — не зависимость, а потребитель: подсказки профиля кладёт в контекст агента его код (`inject_context_pack.mjs`), журналы вызовов агентов ученик берёт из папок блоков, то есть из хранилища; приёмка A5 проверяет инъекцию, запуская скрипт оркестратора процессом (R-8.18).
- **provides**: `operator_profile` (для inject_context_pack), `personal_templates` (для analyze_conversation_to_atlas), `personal_dont_use` (для guard_against_drift).

---

## Backlog priority

- **Position**: один из последних milestone-ов. Текущая Sima Atlas (PR1–PR-Live) — это «инфраструктура для одного пользователя без личной памяти». PR-OperatorProfile — это «персонализация поверх инфраструктуры». Делается **после** того, как хоть один пользователь реально пройдёт 10+ блоков done и накопит данных, иначе наблюдать нечего.

- **Estimate**: 4–6 PR-ов по образцу PR3 (LLM gateway) и PR3.5 (proposals flow):
  1. `data collector` — пакет агрегаторов из источников в profile.json (без LLM)
  2. `templates set` — backend/frontend/testing JSON-шаблоны + UI выбор
  3. `dont-use list` — UI и guard-интеграция
  4. `lessons LLM analyser` — periodic LLM-обзор decisions.log + checks.log
  5. `inject_context_pack hook` — добавление секции «Operator profile»
  6. `UI hints` — badge'и в Inspector / ProposalsPanel

# b.operator-profile-learner — KPI

> **Статус замера (R-8.05, аудит самоконтроля).** Файл содержал `Сейчас: ✗`
> по всем пунктам, включая «✗ (блока нет)» — шаблон, не обновлённый после
> того, как блок был реализован и переведён в `done`. Ниже: измеренное
> помечено ✓/✗ со ссылкой на доказательство, неизмеренное — честно
> «не измерено» (не ✗, потому что ✗ означало бы «проверено и не выполнено»).

- **KPI-1 (signal coverage)**: `profile.json` агрегирует ≥ 6 из 10 источников из mission.md (checks.log / transitions.log / proposals / agent_invocations / llm_traces / cursor_observations / decisions.log / patterns.md / tech_stack.md / cross-ref). Сейчас: ✓ — `atlas/operator_profile/profile.json` содержит 8 агрегатов: `work_style`, `agents_used`, `tech_stack_history`, `llm_provider_stats`, `proposals_stats`, `decisions_stats`, `patterns_stats`, `failures` (57) + `invocations_total` (14).
- **KPI-2 (real-time freshness)**: `accept_proposal` / `transition_block done|broken` / `agent_invocation` мутирует profile.json без LLM-вызова за < 100 ms. Сейчас: не измерено (нет детерминистического замера в nightly).
- **KPI-3 (silent under min-data)**: при < 5 transitions `done` И < 10 `agent_invocations` модуль молчит — не подмешивает советы в context-pack, не пишет proposals. Сейчас: не измерено (нет детерминистического замера в nightly).
- **KPI-4 (advice ROI)**: при `accept_rate` proposal с badge `соответствует профилю` ≥ accept_rate без badge на 20% (на горизонте 30 проколов). Сейчас: n/a.
- **KPI-5 (lessons retention)**: после `add_lesson` урок попадает в `inject_context_pack` секцию `## Operator profile` для всех агент-вызовов, пока не `revoke_lesson` или `expires_at` не наступит. Сейчас: не измерено (нет детерминистического замера в nightly).
- **KPI-6 (privacy & reversibility)**: 100% записей в profile имеют `evidence: [block_id]`; любой урок / dont_use / always_use можно отозвать одной MCP-tool — вернёт identical context-pack как до записи. Сейчас: не измерено (нет детерминистического замера в nightly).
- **KPI-7 (low cost)**: nightly aggregation работает без LLM-вызовов (только rule-based counters). Только `recompute_operator_profile {analyze_failures: true}` стоит ≤ $0.05 / запуск через b.llm-gateway. Сейчас: ✓ — в `scripts/aggregate_operator_profile.mjs` нет ни одного вхождения `llm_gateway` / `callLLM`; скрипт зарегистрирован в nightly и выполняется без LLM.

# b.operator-profile-learner — tasks

Разбит на 6 PR-ов по образцу PR3 (LLM gateway) и PR3.5 (proposals flow). Каждый PR — независимо мержабельный.

## PR-1 — Data collector (без LLM)
- [x] T1.1: создать `scripts/aggregate_operator_profile.mjs` — single entry point read-only. **DONE PR-1**.
- [x] T1.2: readers: `readChecksLogs`, `readTransitions`, `readProposals`, `readLlmTraces`, `readDecisionsLogs`, `readPatternsCounts`, `readTechStacks`. (`readCursorObservations` отложен до PR-1.5 — у нас нет реальных данных в `atlas/process_runs/cursor_observations/` сегодня.) **DONE PR-1**.
- [x] T1.3: aggregator: `work_style.median_time_idea_to_done_h` через linear scan + median; `agents_used.<x>.{count, success_rate, blocks_touched}`; `tech_stack_history.<scope>` с satisfaction inferred из rollback_rate per block (high < 0.1, medium < 0.3, low ≥ 0.3); `proposals_stats.{accept_rate, reject_rate}`; `llm_provider_stats.<provider>.{fallback_rate, schema_ok_rate, avg_cost_usd}`. **DONE PR-1**.
- [x] T1.4: writer: пишет `atlas/operator_profile/profile.json` + `patterns/{work_style,agents,tech_stack,environment,failures}.json` + snapshot в `history/<UTC>.json`. **DONE PR-1**.
- [x] T1.5: min-data guard: env `OPERATOR_PROFILE_MIN_DONE` (default 5) И `OPERATOR_PROFILE_MIN_INVOCATIONS` (default 10). При < threshold → `_status: "warming_up"`, агрегаты не пишутся в верхний уровень profile, patterns/*.json получают `{_status: "warming_up"}`, а `_preview` всегда содержит счётчики для UI ("3/5 done, 8/10 invocations"). **DONE PR-1**.
- [x] T1.6: selftest `tests/operator_profile.selftest.mjs` — 7 групп (empty / below threshold / at threshold / work_style median+rollback / agents_used / tech_stack satisfaction / proposals accept-rate). **DONE PR-1**.
- [x] T1.7: интеграция в `nightly_consolidation.mjs` как `operator_profile_selftest` + `aggregate_operator_profile` steps. **DONE PR-1**.
- [x] T1.8: MCP tools `read_operator_profile` + `recompute_operator_profile`. **DONE PR-1**.

PR-1 закрыт. PR-2 (templates set + pickTemplate) уже закрыт ранее. Live переключение `warming_up → live` сработает когда оператор пройдёт 5 done транзишнов или 10 agent_invocations.

## PR-2 — Templates set
- [x] T2.1: написать 4 JSON-шаблона `atlas/operator_profile/templates/{backend-mvp,backend-prod,frontend-spa,testing-stack}.json` с дефолтным стеком. **DONE in PR-Backlog**: starter templates + applicability + must_have_acceptance + anti-patterns + scaffold + estimated_hours.
- [x] T2.2: `pickTemplate(scope, profile)` — `scripts/pick_template.mjs` с экспортами `pickTemplate / scopeFromLayer / flattenTechStack`. Поддерживает adjustments по `tech_stack_history` (winner: uses ≥ 3 + satisfaction === 'high') и по `dont_use`. CLI: `node scripts/pick_template.mjs <backend|frontend|testing> [--json]`. Selftest 8 групп зелёный. **DONE PR-2**.
- [x] T2.3: интеграция в `analyze_conversation_to_atlas.mjs` — для каждого extracted блока без `tech_stack` подмешивает шаблон по `scopeFromLayer(block.layer)`, заполняет `tech_stack` flat-listом и пишет `suggested_template_id` + `suggested_template_scope` + `suggested_template_profile_state` + `suggested_template_adjustments` в proposal JSON. Подтверждено: `simulate_conversation_branches.mjs` на mock LLM привязал backend-mvp к b.core-sync proposal. **DONE PR-2**.
- [x] T2.4: ProposalsPanel — badge `template: backend-mvp` рядом с провайдером/confidence; tooltip показывает profile_state (warming_up / live). **DONE PR-2**.

PR-2 закрыт. Остаются PR-3..PR-6.

## PR-3 — Dont-use list (hard constraints)
- [x] T3.1: `scripts/manage_dont_use.mjs` экспортирует `setDontUse / clearDontUse / listDontUse / setAlwaysUse / clearAlwaysUse / listAlwaysUse / effectiveDontUseValues`. CLI `add / clear / list / always {add,clear,list} / effective`. MCP tools `set_dont_use / clear_dont_use / list_dont_use / set_always_use / clear_always_use / list_always_use`. **DONE PR-3**.
- [x] T3.2: `scripts/guard_against_drift.mjs` читает `atlas/operator_profile/dont_use.json` + `profile.dont_use` и сливает с `forbidden_substrings` из tech_stack.md. На блокировку показывает источник (operator_profile/dont_use.json vs tech_stack.md) и команду `manage_dont_use.mjs clear <value>` для снятия личного запрета. **DONE PR-3**.
- [x] T3.3: `scripts/validate_dont_use_compliance.mjs` — nightly info-only step (exit 0 always). Для каждого блока с `tech_stack ∋ banned` пишет proposal `<UTC>__<block>__dont_use_warning.json` с `hits` + `retry_prompt_hint`. Dedup: skip если pending proposal с тем же набором hits уже есть. **DONE PR-3**.
- [x] T3.4: UI — `ProfileHintsSection` в `frontend/arch_canvas.jsx` (PR-6) уже рендерит секцию запретов с кнопками «🔓 Снять запрет» / «🗑 Забыть урок» / «🗑 Забыть паттерн». В `scripts/atlas_api_server.mjs` добавлены endpoints `/profile/forget`, `/lessons/revoke`, `/dont-use/add` — UI кнопки реально мутируют состояние через MCP-обёрточные вызовы. **DONE PR-3**.

PR-3 закрыт. tests/dont_use_management.selftest.mjs 7 групп зелёный (set/update/clear/missing; alwaysUse round-trip; effectiveDontUseValues sources merge; guard блокирует с цитатой источника + hint; validator пишет dont_use_warning proposal).

## PR-4 — Lessons LLM analyser
- [x] T4.1: `scripts/analyze_lessons_from_history.mjs` — `analyzeLessons({window_days, dry_run})` через `b.llm-gateway.callLLM` со схемой `{lessons: [{lesson, evidence[], expires_at}]}`. **DONE PR-4**.
- [x] T4.2: prompt включает последние N дней failed checks + decisions, требует ≥ 2 evidence per lesson, явно запрещает «выглядит ок», JSON-only output. **DONE PR-4**.
- [x] T4.3: cost cap `LLM_MAX_USD_PER_RUN` (default $0.05) → если превышен возвращает `{cost_capped: true}`; min-data guard (< 2 fail+decision items → warming_up без LLM-вызова); post-LLM фильтр `< 2 evidence` (LLM может срезать правило); dedupe по тексту + 50% evidence overlap. Mock-friendly через `tests/llm_mocks/<hash>.json`. **DONE PR-4**.
- [x] T4.4: nightly step `analyze_lessons_from_history` запускается раз в сутки, append в `atlas/operator_profile/lessons.json` (без перезаписи). **DONE PR-4**.
- [x] T4.5: MCP tools `add_lesson` (требует ≥ 2 evidence) + `revoke_lesson` + `list_lessons` + `analyze_lessons` (trigger). **DONE PR-4**.
- [x] T4.6: smoke `tests/operator_profile_lessons.smoke.mjs` — 6 групп: warming_up no-data; seeded fixture → 2 lessons (1 filtered <2 evidence); dedupe не двоит; addLesson L-001/L-002; revokeLesson by id + missing→false; <2 evidence фильтр. **DONE PR-4**.

## PR-5 — inject_context_pack hook
- [x] T5.1: `scripts/inject_context_pack.mjs` читает `atlas/operator_profile/profile.json` через `fs.readFileSync` (внутри try/catch для graceful degradation). При `_status === "warming_up"` секция не emit'ится. **DONE PR-5**.
- [x] T5.2: рендерит секцию `## Operator profile (likely preferences)` с `work_style.median_time_idea_to_done_h` + `rollback_rate` + top tech_stack по scope (high satisfaction + uses≥2) + top agent + dont_use list (из profile.dont_use + atlas/operator_profile/dont_use.json) + last 3 unexpired lessons с evidence. **DONE PR-5**.
- [x] T5.3: `tests/operator_profile_inject.smoke.mjs` — 4 группы: warming_up без секции; live profile с tech-preferences («оператор предпочитает react / fastify»); lessons surfaced («Большое ТЗ → сбой 2 раза» + evidence cited); --no-profile flag + SIMA_NO_PROFILE=1 silences. **DONE PR-5**.
- [x] T5.4: `--no-profile` flag + `SIMA_NO_PROFILE=1` env override отключают секцию (для воспроизводимости evals). **DONE PR-5**.

## PR-6 — UI hints
- [x] T6.1: `frontend/proposals_panel.jsx` — `complianceWithProfile(proposal)` смотрит `proposed.tech_stack` против `profile.tech_stack_history` (high satisfaction + uses≥2) и `dont_use`. Returns `{kind: match|conflict|neutral, items, reason}` или `null` при warming_up. **DONE PR-6**.
- [x] T6.2: Badge palette: ✓ зелёный (match) / ⛔ красный (conflict) / · серый (neutral); tooltip с reason + items. **DONE PR-6**.
- [x] T6.3: `frontend/arch_canvas.jsx` — компонент `<ProfileHintsSection>` рендерит до 6 хинтов (median time / rollback warn / per-scope tech preferences / dont_use bans / lessons). Click → expand с evidence (block_ids из истории). **DONE PR-6**.
- [x] T6.4: Под expanded хинтом — кнопки «🔓 Снять запрет» (kind=block) / «🗑 Забыть урок» (kind=lesson) / «🗑 Забыть паттерн» (kind=info с tech-history) → POST на MCP-обёрточные endpoints `/lessons/revoke` + `/profile/forget` (TODO в atlas_api_server: backed by revoke_lesson MCP). **DONE PR-6 (UI часть)**; endpoint stubs ждут PR-Hardening.
- [x] T6.5: При `_status === "warming_up"` секция показывает `Профиль ещё учится: N/M done, K/L invocations` из `profile._preview` + `_min_data`. **DONE PR-6**.

PR-3 (dont-use list) формально не закрыт — но `inject_context_pack` уже умеет читать `atlas/operator_profile/dont_use.json` если файл есть, UI badge тоже читает. PR-3 остаётся как «MCP tools `set_dont_use` / `set_always_use` + guard_against_drift integration» — это узкая работа на ~30 строк, сделается по запросу.

_Sources: [mission](blocks/b.operator-profile-learner/mission.md) · [kpi](blocks/b.operator-profile-learner/kpi.md) · [acceptance](blocks/b.operator-profile-learner/acceptance.md) · [tasks](blocks/b.operator-profile-learner/tasks.md)_

## b.acceptance-verifier-loop (review)

# b.acceptance-verifier-loop — mission

«Закрывающий контур» для каждого агент-прогона. Сейчас `run_block_implementation.mjs` отдаёт результат и забывает: `done` ставится «на честном слове» оператора. Этот блок добавляет **обязательную пост-проверку**: после того как агент сказал «готово», LLM-judge (через `b.llm-gateway`) сверяет результат **построчно против `acceptance.md`** блока. Каждый пункт получает `pass / fail / skipped + evidence + reasoning`. Если хоть один `fail` — блок **не может перейти в `done`** через `transition_block`, а получает proposal `acceptance_blocked` с конкретным описанием, что не сошлось.

Без этого блока «верификация» = ручной пересмотр чек-листа человеком. С ним — Атлас сам говорит «ты сказал готово, но A2 (selftest) не прошёл, потому что файла X нет, и A4 (trace write) не прошёл, потому что в `atlas/llm_traces/` нет новых записей за последние 5 минут».

## Layer
testing

## North Star
> После любого `run_block_implementation` блок не может перейти в `done`, пока ВСЕ пункты `acceptance.md` не получили `pass` с зафиксированным evidence. И каждый `fail` сопровождается конкретной обратной связью, которая сразу подходит как prompt для retry-прогона того же агента.

---

## Что наблюдается (источники данных)

| Источник | Что вытягивается |
|---|---|
| `atlas/blocks/<id>/acceptance.md` | список assertion-пунктов A1..AN с описанием и (опц.) машинно-читаемым evidence-spec |
| `run_block_implementation` stdout/exit code | факт «агент закончил» + последние модифицированные файлы |
| `git diff` за окно прогона | какие файлы реально изменились (для evidence-кросс-чека) |
| `atlas/blocks/<id>/checks.log` (новые записи) | `acceptance pass A1` / `acceptance fail A2 ...` |
| `atlas/llm_traces/*` (новые) | были ли LLM-вызовы в окне прогона (для KPI: «А3 требует live API») |
| Output of `tests/<block>.selftest.mjs` (если упомянут в acceptance) | exit code + stderr |
| `atlas/proposals/*` | acceptance_blocked proposal становится Accept-able блокером |

## Что сохраняется (output, файлы)

```
atlas/acceptance_runs/
  <block_id>/<UTC>__<run_id>.json   ← полный отчёт прогона (per-item pass/fail/evidence/reasoning)
  <block_id>/_latest.json            ← последний отчёт (для UI)
atlas/proposals/<UTC>__<block_id>__acceptance_blocked.json  ← если есть fail
atlas/blocks/<block_id>/checks.log   ← append: 'acceptance_verifier <pass|fail> <Aitem> note'
```

`acceptance_runs/<id>/<UTC>__.json` shape:

```json
{
  "block_id": "b.llm-gateway",
  "run_id": "2026-05-03T10:30:00Z__claude",
  "agent": "claude",
  "started_at": "...",
  "finished_at": "...",
  "items": [
    { "id": "A1",
      "assertion": "Selftest tests/llm_gateway.selftest.mjs проходит (4 case)",
      "verdict": "pass",
      "evidence_kind": "exit_code",
      "evidence": "node tests/llm_gateway.selftest.mjs → exit 0; output: 'OK (4 cases)'",
      "reasoning": "Все 4 case прошли; selftest зелёный.",
      "checked_at": "..."
    },
    { "id": "A4",
      "assertion": "Каждый вызов пишет trace в atlas/llm_traces/",
      "verdict": "fail",
      "evidence_kind": "fs_glob",
      "evidence": "ls atlas/llm_traces/*.json --since=5m → 0 new files",
      "reasoning": "Selftest test 3 проверяет trace, но в окне прогона новых traces нет → trace-writer не сработал.",
      "checked_at": "..."
    }
  ],
  "verdict": "fail",
  "blocked_transition": "wip → done",
  "retry_prompt_hint": "А4 не прошёл: trace-writer не пишет в atlas/llm_traces. Проверь функцию writeTrace() в scripts/llm_gateway.mjs — вероятно, fs.writeFileSync вызывается в try-catch с подавлением ошибки."
}
```

---

## Когда работает (триггеры)

| Тип | Когда | Что делает |
|---|---|---|
| **Auto после run_block_implementation** | exit code 0 от агента | сразу запускает `verify_block_acceptance.mjs <block_id>`; пишет `_latest.json` |
| **Pre-transition gate** | `transition_block <id> done` через CLI/MCP/UI | читает `_latest.json`; если `verdict !== "pass"` — блокирует переход с понятной ошибкой |
| **On-demand re-verify** | MCP tool `verify_block_acceptance {block_id}` | прогоняет проверку даже без агент-прогона (для ручной проверки уже-в-done блоков) |
| **Nightly re-verify of done** | в `nightly_consolidation.mjs` | проверяет, что блоки в `done` всё ещё проходят acceptance; если нет — авто-rollback `done → broken` + proposal |
| **Retry-loop hook (опц.)** | при verdict=fail и `auto_retry: true` в env | подмешивает `retry_prompt_hint` в новый run_block_implementation, max 2 retry |

**Что нельзя**: не проверять блоки без `acceptance.md` (это контрактная ошибка валидатора, не verifier'а). Не подменять структурные валидаторы (`validate_block_contracts` и т. д.) — verifier работает поверх них.

---

## Где применяется (потребители)

| Потребитель | Как использует |
|---|---|
| `scripts/run_block_implementation.mjs` | После exit code 0 — спавнит verifier; кладёт `_latest.json` рядом с trace |
| `scripts/log_transition.mjs` | Перед `wip → done` читает `_latest.json`; verdict !== pass → reject с описанием |
| `scripts/nightly_consolidation.mjs` | Step `verify_done_blocks_still_green` |
| UI Inspector | Под mission блока — секция «Acceptance verifier»: список A1..AN с зелёным/красным badge + reasoning по клику |
| ProposalsPanel | `acceptance_blocked` proposal с retry-кнопкой, которая дёргает `/run-block` с `retry_prompt_hint` |
| MCP tools | `verify_block_acceptance`, `read_acceptance_run`, `list_failed_acceptances` |

---

## UX-принципы

1. **Жёсткий gate, мягкий совет.** Verdict=fail **физически блокирует** `→ done` (это hard gate; KPI продукта). Но retry — добровольный (proposal в UI, не auto-апдейт кода без accept).
2. **Каждый fail подходит как prompt.** `retry_prompt_hint` пишется так, чтобы его можно было сразу скормить тому же агенту: конкретный файл, конкретная строка, что должно произойти.
3. **Прозрачность evidence.** Поле `evidence_kind` ∈ `{exit_code, fs_glob, file_diff, log_grep, llm_judge, manual}` — UI показывает разные иконки. `llm_judge` всегда сопровождается `reasoning` (нельзя «потому что я так считаю»).
4. **Не подменяет тесты.** Если пункт acceptance говорит «selftest зелёный» — verifier именно запускает selftest и читает exit code, а не «спрашивает Claude, кажется ли что selftest прошёл бы».
5. **Кэшируемо.** Если в окне после последнего verifier-прогона нет новых коммитов / нет новых traces / нет новых checks.log записей — verifier возвращает закэшированный результат за < 50ms.

---

## Out of scope

- Авто-fix кода блока — verifier только сообщает, не правит. Правка идёт через proposals + agent run.
- Acceptance-генератор (LLM пишет acceptance.md за пользователя) — это отдельный плагин на `b.docs` или `b.llm-gateway`.
- Cross-block acceptance («все блоки в layer:ai green») — это уровнем выше; пусть будет `intelligence_health` или новый `b.suite-verifier`.

---

## Интеграция с уже существующими блоками

- **depends_on**: `b.db` (read graph + acceptance.md), `b.core-sync` (write checks.log), `b.agent-orchestrator` (hook после run_block_implementation), `b.llm-gateway` (LLM-judge для assertion-пунктов, которые без exit-code/fs evidence).
- **provides**: `acceptance_run_report`, `acceptance_gate_decision`, `retry_prompt_hint`.

---

## Backlog priority

- **Position**: после `b.operator-profile-learner` (тот учится на готовых данных, этот — генерирует данные о done/blocked). По важности — **выше** profile-learner'а: это фактически **закрывающий контур качества**, без которого `done` остаётся empty signal.
- **Estimate**: 4–5 PR-ов:
  1. `assertion parser` — структурированный парсинг `acceptance.md` (A1..AN + опц. evidence-spec в YAML-блоке)
  2. `evidence collectors` — exit_code / fs_glob / file_diff / log_grep раннеры (без LLM)
  3. `LLM-judge fallback` — для пунктов без явного evidence-spec, через `b.llm-gateway`
  4. `gate hooks` — интеграция в `log_transition` + `run_block_implementation` + nightly
  5. `UI surface` — Inspector секция + ProposalsPanel acceptance_blocked + retry-кнопка

# b.acceptance-verifier-loop — KPI

- **KPI-1 (no false done)**: ни один блок не уходит в `done` если хоть один пункт `acceptance.md` не получил `pass`. Сейчас (2026-09-22): ✓ — `lifecycle_gate.mjs` отказывает в `→ done` без verdict=pass, покрыто `lifecycle_gate.selftest` (группы 1, 5, 8).
- **KPI-2 (deterministic evidence first)**: ≥ 70% пунктов acceptance в среднем по репо имеют `evidence_kind ∈ {exit_code, fs_glob, file_diff, log_grep}` — без LLM. LLM-judge только как fallback. Сейчас (2026-09-22, R-8.11): ✓ — 89 из 122 = 73.0%. Пять проверок сняты с LLM-судьи на настоящие тесты (b.docs A3/A5, b.db A4, b.operator-profile-learner A7, b.smoke-sandbox A2). Считается доля всех пунктов приёмки по репо; `selftest_run` — вариант `exit_code`. Оставшиеся 33 на судье: 26 в демо-блоках продукта без кода, 7 — в реальных блоках, где нужна живая модель или живой UI.
- **KPI-3 (gate latency)**: для блока с ≤ 8 пунктами acceptance verifier завершается за < 30 секунд (deterministic) или < 60 секунд (с LLM-judge). Сейчас (2026-09-22): ✓ — этот блок, 8 пунктов, 1.1 с на моке.
- **KPI-4 (retry-prompt usefulness)**: ≥ 50% retry-прогонов с `retry_prompt_hint` приводят к verdict=pass на следующей итерации (на горизонте 20 retry). Сейчас: n/a.
- **KPI-5 (no spurious rollbacks)**: nightly re-verify done блоков даёт `done → broken` rollback **только** когда есть реальная регрессия (новые коммиты после последнего pass либо изменение acceptance.md). Сейчас: ✗.
- **KPI-6 (cache hit rate)**: при отсутствии новых коммитов / новых traces / новых checks.log — verifier возвращает кэш за < 50 ms. Hit rate ≥ 80% на nightly. Сейчас (2026-09-22, R-8.11): ✓ — `scripts/verify_cache.mjs`. Замер на двух nightly подряд без изменений между ними: 24 попадания из 27 = 88.9%, попадание p50 25.9 мс, p95 32.5 мс. Все 3 промаха законные (у блоков изменился файл, который читают их проверки). Корректность — `tests/verify_cache.selftest.mjs`: каждая часть ключа по отдельности сбрасывает кэш.
- **KPI-7 (cost cap)**: LLM-judge на один блок ≤ $0.02; полный nightly re-verify всех done блоков ≤ $0.20. Сейчас: ✗.

# b.acceptance-verifier-loop — tasks

5 PR-ов. PR-1..PR-3 — pure-deterministic (без LLM); PR-3 добавляет LLM fallback; PR-4..PR-5 — интеграция.

## PR-1 — Assertion parser
- [x] T1.1: `scripts/parse_acceptance.mjs` — строгий парсер `acceptance.md`. **DONE PR-1**.
- [x] T1.2: формат: `- [ ] **A1.** <text>` или `- [x] **A1 (label).** <text>`; опц. fenced YAML-блок сразу после bullet (перед следующим bullet или section header) с `evidence_kind` + `evidence_spec`. **DONE PR-1**.
- [x] T1.3: extract `id` (A1..AN), `label`, `text`, `checked`, `line`, `evidence_kind` (default = `llm_judge`), `evidence_spec`. Поддерживаемые kinds: `exit_code, fs_glob, file_diff, log_grep, selftest_run, llm_judge`. Section header останавливает parsing после первого bullet (защита от попадания текста из NOT-acceptance секций). **DONE PR-1**.
- [x] T1.4: selftest на 7 реальных блоках репо (b.llm-gateway / b.agent-orchestrator / b.docs / b.core-sync / b.db / b.ui-control / b.operator-profile-learner) — 39 assertions parsed без warnings. Плюс синтетические тесты на варианты bullet'ов / YAML / duplicate id / gap / invalid kind / malformed YAML / empty file. 9 групп всего. **DONE PR-1**.
- [x] T1.5: MCP tool `parse_acceptance {block_id}` возвращает структурированный JSON. CLI `node scripts/parse_acceptance.mjs <id> [--json]`. **DONE PR-1**.

PR-1 закрыт. Следующее — PR-2 (deterministic evidence collectors).

## PR-2 — Deterministic evidence collectors
- [x] T2.1: `scripts/collect_evidence.mjs` — единый диспетчер `collectEvidence({evidence_kind, evidence_spec, cwd, timeout_ms})` + `verifyBlock(blockId)` (parser + collectors → aggregate {pass, fail, skipped, verdict}). Result shape: `{verdict, evidence_kind, evidence, reasoning, raw, duration_ms}`. **DONE PR-2**.
- [x] T2.2: `exit_code` collector — `spawnSync(cmd, {shell:true})`, exit + stdout/stderr capture (truncate at 4KB), опц. `expect_in_stdout` regex, timeout default 30s. **DONE PR-2**.
- [x] T2.3: `fs_glob` collector — использует `fs.globSync` (Node 22+) с fallback на `readdirSync` для простых паттернов; `min_count` (default 1) + `max_age_min` (опц.) — все файлы должны быть свежее. Возвращает count, newest_minutes_ago, sample_paths. **DONE PR-2**.
- [x] T2.4: `file_diff` collector — `git diff --name-only <since_ref>` (default HEAD~1); проверяет `must_touch: [...]` и `must_not_touch: [...]`. Если не git-репо — graceful `verdict: skipped`. **DONE PR-2**.
- [x] T2.5: `log_grep` collector — regex match по строкам файла; опц. `since_time` (ISO) фильтрует по timestamp в начале строки. **DONE PR-2**.
- [x] T2.6: `selftest_run` collector — alias для `exit_code` с явным namespace; в acceptance.md можно отличить «просто запусти команду» от «прогони тестсуит». **DONE PR-2**.
- [x] T2.7: selftest `tests/evidence_collectors.selftest.mjs` — 11 групп: positive+negative для каждого kind + max_age_min fresh/stale + log_grep since_time + missing file + git missing → skipped + llm_judge defer + unknown kind + verifyBlock e2e на синтетическом блоке (4 assertions: exit_code pass / fs_glob pass / llm_judge skipped / exit_code fail → counts {2,1,1}, verdict=fail). **DONE PR-2**.

PR-2 закрыт. MCP tools `collect_evidence` + `verify_block_acceptance` живые. Следующий — PR-3 (LLM-judge для llm_judge kind).

## PR-3 — LLM-judge fallback
- [x] T3.1: `scripts/judge_assertion.mjs` — через `b.llm-gateway.callLLM` со схемой `{verdict: inconclusive|pass|fail, reasoning, evidence_quote}`. Enum-порядок умышленно ставит `inconclusive` первым: deterministic-empty фолбэк (mock без fixture, без API ключа) → safe `inconclusive`, никогда не silent `pass`. **DONE PR-3**.
- [x] T3.2: prompt включает: BLOCK id + ASSERTION id (label) + mission.md excerpt (≤ 800 chars) + recent checks.log (last 50 lines) + (опц.) recent diff filenames. Жёсткие правила: «pass требует concrete evidence, fail требует concrete отрицательное evidence, иначе inconclusive — не угадывать. evidence_quote ≤ 200 chars verbatim». **DONE PR-3**.
- [x] T3.3: cost cap `LLM_MAX_USD_PER_RUN` (default $0.02); если trace.cost_usd > cap → возвращает `{verdict: inconclusive, cost_capped: true, reasoning: 'cost cap exceeded'}`. Mock-режим через `tests/llm_mocks/<hash>.json` — фикстуры записываются по `mockHashForPrompt(prompt)` (тот же механизм, что в llm_extraction.eval). **DONE PR-3**.
- [x] T3.4: smoke `tests/llm_judge.smoke.mjs` — 4 group: (1) no fixture → inconclusive с reasoning о mock-unavailable; (2) seeded fixture verdict=pass → pass + reasoning + evidence_quote; (3) seeded fixture verdict=fail → fail + reasoning; (4) cost_capped:false на mock (cost=0). **DONE PR-3**.

PR-3 закрыт. Wired into `collect_evidence.mjs` → llm_judge case теперь зовёт реальный judge (через verifyBlock контекст). MCP tool `judge_assertion` живой. После добавления API ключа все 47 skipped assertions из verify_all_summary.json автоматически получат реальные verdicts без правок acceptance.md.

## PR-4 — Gate hooks
- [x] T4.1: `scripts/verify_block_acceptance.mjs <block_id>` — оркестратор parse → collect → judge → write `acceptance_runs/<block>/<UTC>.json` + `_latest.json` + append одиночной строки `acceptance_verifier <pass|fail> <counts>` в `checks.log`. Exit code = verdict (0 pass / 1 fail / 2 inconclusive). Поддерживает `ATLAS_ROOT` env для тестов в tmpdir. **DONE PR-4**.
- [x] T4.2: `scripts/log_transition.mjs` gate — перед `→ done` (если from !== done) читает `_latest.json`. Если файла нет ИЛИ verdict !== pass → REJECTED с подробной ошибкой (sample failures + fix command + bypass hint). Override: `--allow-no-verifier` или `ATLAS_ALLOW_NO_VERIFIER=1` (override логируется в transitions.log как `gate=overridden(...)`). Successful pass пишется как `gate=pass(N/M)`. **DONE PR-4**.
- [x] T4.3: `scripts/run_block_implementation.mjs` — после агент-прогона exit 0 авто-спавнит `verify_block_acceptance.mjs <id>` через `spawnSync stdio:inherit`. Печатает summary («✓ acceptance: pass — block is gate-eligible for → done» / «✗ acceptance: fail — log_transition will block → done until fixed» / «· inconclusive»). Skip via `ATLAS_SKIP_VERIFIER=1` (для tight CI loops). В print-only mode (когда CLI агента нет на PATH) — печатается hint без вызова verifier'а (потому что код ещё не написан). **DONE PR-4**.
- [x] T4.4: `scripts/verify_done_blocks_still_green.mjs` — nightly regression check. Для каждого блока с `status === done` ре-прогоняет verifier; verdict !== pass → пишет proposal `<UTC>__<block>__acceptance_regression.json` с `proposed.status: broken` + `retry_prompt_hint` готовый как промпт ретраю. Dedup: не пишет если уже есть pending proposal на тот же блок. **Никогда** не auto-flips done → broken — всегда proposal через human-in-the-loop. **DONE PR-4**.
- [x] T4.5: MCP tools `read_acceptance_run {block_id}` (читает `_latest.json` или возвращает `_status: no_run`) + `list_failed_acceptances` (обходит все блоки, возвращает массив с verdict !== pass + sample_failures). `verify_block_acceptance` уже был добавлен в PR-2. **DONE PR-4**.
- [x] T4.6: e2e smoke `tests/acceptance_verifier.e2e.smoke.mjs` — 5 фаз в tmpdir-based fake atlas/: (1) verifier пишет fail report + _latest.json; (2) log_transition REJECTS wip→done с verdict=fail + transitions.log не получает запись; (3) фикс probe.txt + ре-verifier → pass; (4) log_transition ACCEPTS wip→done с `gate=pass(1/1)` в transitions.log; (5) regression: status→done + удаляем probe + verify_done_blocks_still_green → proposal `acceptance_regression` написан с `retry_prompt_hint`. ATLAS_ROOT env override прокидывается в spawn. **DONE PR-4**.

PR-4 закрыт. Verifier теперь — реальный hard gate против `wip → done`. Остаётся PR-5 (UI surface).

## PR-5 — UI surface
- [x] T5.1: AcceptanceSection в `frontend/arch_canvas.jsx` — секция «Acceptance verifier» в ArchInspector над «Слой». Цветной badge: ✓ зелёный `pass · N/M`, ✗ красный `fail · K/M (X fail)`, · оранжевый `inconclusive`. Список assertions с tick-mark + evidence_kind + текстом. **DONE PR-5**.
- [x] T5.2: Click на красный/skipped пункт → expand с `evidence + reasoning + 📋 Скопировать как prompt для retry` (формирует готовый промпт со ссылкой на assertion + evidence + reasoning + fix command для следующего агент-прогона). **DONE PR-5**.
- [x] T5.3: ProposalsPanel — специализированная карточка для `kind === 'acceptance_regression'`: красный фон, sample_failures с evidence снимками, кнопка «🔁 Прогнать снова с подсказкой» → `POST /run-block {block_id, prompt: retry_prompt_hint}` (использует существующий endpoint), Accept (→ broken) красный, Reject ghost. accept_proposal.mjs расширен: понимает новый shape `proposal.proposed.{status, status_reason}` (только safe fields) для kind=acceptance_regression. **DONE PR-5**.
- [x] T5.4: Под названием секции — relative-time stamp («last run: 30 sec ago / 5 min ago / 2h ago / 3d ago»). **DONE PR-5**.
- [ ] T5.5: Playwright smoke screenshots — общая инфраструктура реализована в b.user-docs-generator PR-3 (`scripts/take_screenshots.mjs`, `tests/playwright/user_docs_screenshots.spec.ts`). Когда Playwright реально установится в проекте, дописать spec под acceptance_runs/ shape: для каждого блока с `verdict !== pass` снимать скриншот Inspector с раскрытым AcceptanceSection. Сейчас остаётся pending до live Playwright wiring.

PR-5 закрыт (T5.1-T5.4). T5.5 unblocked (инфраструктура готова), но fizzle-test ждёт Playwright.

## Stretch (post-PR5)
- [ ] S1: Авто-retry loop (max 2) при `auto_retry: true` — экспериментальный режим, по умолчанию off.
- [ ] S2: Cross-block acceptance suites («все блоки в layer:ai green») — отдельный gate `validate_layer_acceptance.mjs`.
- [ ] S3: Acceptance-генератор от LLM (наполняет пустой acceptance.md проекта) — но как proposal, не auto-write.

## R-8.11 — KPI-2 и KPI-6 (сделано)
- [x] Кэш верификатора (`scripts/verify_cache.mjs`): консервативный ключ, выбранный по замеру того, что меняет сам проход; `pass` кэшируется, «не определено» — только под моком, `fail` — никогда; промах называет причину; `--no-cache` / `ATLAS_VERIFY_CACHE=0`; срок 36 ч.
- [x] `tests/verify_cache.selftest.mjs`: каждая часть ключа сбрасывает кэш сама; мутация (ключ без целей проверок) ловится.
- [x] KPI-2: пять проверок с судьи на тесты, 73.0%.
- [x] R-8.12: журнал недоделок судьи — дописыванием в `tasks.md` (из Spec Kit converge), `scripts/convergence_log.mjs`.

_Sources: [mission](blocks/b.acceptance-verifier-loop/mission.md) · [kpi](blocks/b.acceptance-verifier-loop/kpi.md) · [acceptance](blocks/b.acceptance-verifier-loop/acceptance.md) · [tasks](blocks/b.acceptance-verifier-loop/tasks.md)_

## b.user-docs-generator (wip)

# b.user-docs-generator — mission

Атлас сам пишет UI и backend каждого пользовательского блока — следовательно, **знает** где какая кнопка, какой endpoint, какой happy path. Этот блок берёт это знание и для **каждого user-facing блока** генерирует обучающую страницу для **конечного пользователя продукта**: «чтобы создать задачу, нажми + в правом верхнем углу → откроется форма → введи название → Enter».

Не путать с `b.docs` — тот делает developer-facing wiki по архитектуре блоков (mission/kpi/acceptance Атласа). Этот делает **end-user** документацию: то, что увидит конечный юзер построенного продукта (`demo-todo`, `e-shop`, что угодно), а не разработчик Атласа.

Без этого блока: пользователь Атласа должен сам писать tutorial.md для своего продукта вручную. С ним: tutorial обновляется **автоматически** при каждом изменении UI / API блока — никакой документ-долг, описание всегда соответствует коду.

## Layer
content

## North Star
> Когда `b.todo-ui` блок переходит в `done`, в проекте `demo-todo` появляется `docs/end-user/todo-ui.md` со скриншотом и пошаговой инструкцией, где каждое «нажми X» подтверждено реальным селектором из `frontend/<file>.jsx` и реальным endpoint'ом из `b.todo-api`. Если кнопка переименована — туториал обновляется в следующий nightly.

---

## Что наблюдается (источники данных)

| Источник | Что вытягивается |
|---|---|
| `atlas/blocks/<id>/mission.md` | какую user story закрывает блок |
| `atlas/blocks/<id>/files.md` (alive) | список JSX/HTML/route-файлов блока |
| Содержимое JSX/HTML файлов блока | список кнопок (`<button>`), полей (`<input>`), маршрутов, обработчиков |
| `atlas/blocks/<id>/depends_on.md` | связанные API-блоки → endpoints, которые юзер косвенно дёргает |
| `atlas/process_runs/cursor_observations/*` | какие user-flow реально проходились в IDE (если есть) |
| `frontend/screenshots/*.png` (если PR4.5+ генерится Playwright'ом) | визуал для встраивания |
| `atlas/blocks/<id>/patterns.md` | gotchas / edge cases, которые стоит упомянуть |
| `atlas/projects/<proj>/user_stories/*.md` (если b.user-stories блок есть) | язык целевой аудитории, jobs-to-be-done |

## Что сохраняется (output, файлы)

```
atlas/projects/<proj>/docs/end-user/
  index.md                       ← навигация по фичам
  <block_id>.md                  ← per-block tutorial (заменяет b.todo-ui → docs/end-user/todo-ui.md)
  _screenshots/<block_id>__<flow>.png  ← Playwright-снимки конкретного шага (если доступны)
  _meta/<block_id>.json          ← machine-readable: список кнопок/полей/endpoints, hash источников (для cache)
atlas/projects/<proj>/docs/end-user/AUTOGENERATED.md  ← маркер «не редактируй вручную»
```

`<block_id>.md` shape (генерируется LLM-ом через `b.llm-gateway` со схемой):

```md
# Как пользоваться: <user-friendly title>

> Эта страница автогенерирована Атласом. Не редактируй вручную — изменения перезапишутся.

## Что это делает (1 строка)
<derived from mission.md user story>

## Шаги
1. **Открой** `<route from JSX>` — например, `/tasks`.
2. **Нажми** кнопку `+ Новая задача` (правый верхний угол).
3. **Заполни** поле `Название` — обязательное.
4. **Нажми** `Enter` или кнопку `Сохранить`.

## Что ты увидишь
<screenshot ![](./_screenshots/todo-ui__create.png)>

## Если не получилось
- Кнопка `Сохранить` не активна → проверь, что поле `Название` не пустое.
- Список не обновился → fetch к `<endpoint from b.todo-api/provides>` мог зафейлиться; см. консоль.

## Под капотом (опц., для любопытных)
- Модуль: `b.todo-ui`
- Связанный API: `b.todo-api` → `POST /tasks`
```

---

## Когда работает (триггеры)

| Тип | Когда | Что делает |
|---|---|---|
| **Auto при `done` user-facing блока** | `transition_block <id> done` где `layer ∈ {user, front}` | спавнит generator на этом блоке; пишет `<block_id>.md` |
| **Nightly drift-check** | в `nightly_consolidation.mjs` | проверяет hash источников (JSX + mission); если изменились — regen; если нет — skip |
| **On-demand** | MCP tool `regenerate_user_docs {block_id|project}` | принудительный пересбор |
| **Project bootstrap** | при создании нового проекта через `analyze_conversation_to_atlas` | пишет пустой `docs/end-user/index.md` с TOC из планируемых блоков |

**Не работает на**: блоки с `layer ∈ {data, ext, ai, testing, content}` (там нет user-facing UI). Для них — только если явно указано `user_facing: true` во frontmatter блока.

---

## Где применяется (потребители)

| Потребитель | Как использует |
|---|---|
| Пользователь Атласа (читатель) | открывает `docs/end-user/<block>.md` в репо своего продукта, видит готовый tutorial |
| `b.docs` | в wiki-странице блока добавляет ссылку «End-user docs: docs/end-user/<id>.md» |
| UI Inspector | под mission блока — кнопка «Открыть end-user туториал» |
| `nightly_consolidation` | drift-check; если меняется JSX — пересобирает |
| `analyze_conversation_to_atlas` | при создании нового user-facing блока — добавляет в proposal `expects_user_docs: true` |
| MCP tools | `regenerate_user_docs`, `read_user_docs`, `list_user_docs` |

---

## UX-принципы

1. **Авто-маркер.** Каждый файл начинается с «АВТОГЕНЕРИРОВАНО — не редактируй». Pre-commit hook предотвращает ручные правки (или предлагает либо унаследовать через mission/patterns, либо явно `LOCKED: true` в meta).
2. **Скриншоты опциональны.** Если Playwright не настроен — текст без картинок, но всё ещё валидный markdown.
3. **Язык — пользовательский.** Не «module b.todo-ui implements a TaskCreator component»; а «чтобы создать задачу, нажми +». LLM-prompt явно требует «not technical jargon».
4. **Idempotent.** Регенерация без изменений источников даёт **байт-в-байт** тот же файл (cache на hash).
5. **Локализация.** В meta/<id>.json — поле `lang: "ru"`; LLM-prompt получает язык из `atlas/project.md` или env `ATLAS_USER_DOCS_LANG`.

---

## Out of scope

- Реальный hosting (gh-pages / vercel deploy) — пусть пользователь сам подключит, мы только пишем markdown.
- Видео-туториалы — за рамками.
- A/B test разных формулировок — за рамками.
- Локализация в больше чем 2 языка одновременно — генерим по 1 языку за прогон.

---

## Интеграция с уже существующими блоками

- **depends_on**: `b.db` (read graph + project files), `b.llm-gateway` (генерация текста через structured output). `b.agent-orchestrator` — пока не зависимость: наблюдения Cursor — план, а скриншоты снимает своя спецификация Playwright со статического сервера канваса; связь вернётся, когда код начнёт читать данные оркестратора (R-8.19). `b.docs` — не зависимость, а потребитель (см. таблицу выше): генератор данных канваса читает `atlas/docs/end-user/_meta` и даёт блоку кнопку его документации; «общий wiki-pipeline» в коде так и не появился (R-8.18).
- **provides**: `end_user_docs_set`, `user_docs_meta`, `tutorial_renderer`.

---

## Backlog priority

- **Position**: после `b.acceptance-verifier-loop` и `b.operator-profile-learner`. Не критично для функциональности Атласа, но **сильно повышает ценность** для конечного пользователя продукта (=пользователя Атласа). Потенциально — самый «продаваемый» feature: «при разработке продукт сам пишет себе manual».
- **Estimate**: 3–4 PR-а:
  1. `block introspection` — парсер JSX/HTML → структура (кнопки, поля, маршруты, handlers)
  2. `LLM tutorial writer` — single-shot per block через `b.llm-gateway`, JSON Schema-driven вывод
  3. `screenshot integration` — Playwright snapshot per flow (опц.; работает без него)
  4. `auto-regen + UI` — nightly drift-check + Inspector кнопка + locked-flag protection

# b.user-docs-generator — KPI

> **Статус замера (R-8.05, аудит самоконтроля).** Файл содержал `Сейчас: ✗`
> по всем пунктам — шаблон, не обновлённый после перевода блока в `done`.
> Ниже: измеренное помечено ✓/✗ с доказательством, неизмеренное — честно
> «не измерено». KPI-1 измерен и **не выполнен**: блок в `done`, но своего
> профильного результата не произвёл ни разу.

- **KPI-1 (coverage)**: 100% блоков с `layer ∈ {user, front}` или `user_facing: true` имеют свежий `docs/end-user/<block>.md` (т.е. hash источников совпадает с hash в `_meta/<block>.json`). Сейчас: ✗ (измерено) — `atlas/docs/end-user/` пуста (0 файлов, `_meta/` тоже), при двух user-facing блоках в графе: `b.ui-control` (front, wip) и `b.product-dashboard` (front, idea). Покрытие 0/2.
- **KPI-2 (idempotent)**: regen без изменений источников даёт diff = пустой (байт-в-байт идентичный файл). Сейчас: не измерено (нечего мерить: сгенерированных документов нет).
- **KPI-3 (cost cap)**: одна регенерация одного блока ≤ $0.03 (LLM tokens); полный regen всех user-facing блоков среднего проекта (8 блоков) ≤ $0.25. Сейчас: не измерено (нечего мерить: сгенерированных документов нет).
- **KPI-4 (no jargon)**: 0 случаев технических терминов (`module`, `component`, `endpoint`, `prop`, `state`) в финальном markdown — LLM-prompt + post-validation. Сейчас: не измерено (нечего мерить: сгенерированных документов нет).
- **KPI-5 (drift detection)**: при ручной правке `<block>.md` без `LOCKED: true` — pre-commit hook просит подтвердить либо отменить (warn, не fail). Сейчас: не измерено (нечего мерить: сгенерированных документов нет).
- **KPI-6 (latency)**: один блок ≤ 30 секунд (только LLM, без Playwright); с Playwright ≤ 60 секунд. Сейчас: не измерено (нечего мерить: сгенерированных документов нет).
- **KPI-7 (graceful degradation)**: если Playwright не настроен — текст всё равно валидный, без `[broken image]`. Сейчас: не измерено (нечего мерить: сгенерированных документов нет).

# b.user-docs-generator — tasks

3–4 PR-а. PR-3 (Playwright) опционален и может быть отложен.

## PR-1 — Block introspection
- [x] T1.1: `scripts/introspect_block_ui.mjs <block_id>` — single entry, без LLM. Reads atlas/blocks/<id>/files.md (alive entries with .jsx/.tsx/.js/.ts/.html/.htm extensions), parses each file with brace-aware regex, returns structured output. **DONE PR-1**.
- [x] T1.2: brace-aware token parser handles `<button>`/`<input>`/`<textarea>`/`<form>`/`<Link>`/`<NavLink>`/`<a>`/`<Route>` and `fetch(...)` calls. Brace-counting + string-literal awareness avoids the historical naive-regex break where `=>` in arrow-function `onClick={()=>...}` corrupted attribute extraction. cleanLabel strips JSX expressions and nested tags from inner text. **DONE PR-1**.
- [x] T1.3: output shape `{block_id, files_scanned, buttons: [{label, on_click, file, line}], inputs: [{type, placeholder, name, required, file, line}], textareas: [{placeholder, name, rows, file, line}], forms: [{on_submit, action, method, file, line}], links: [{kind: Link|NavLink|a, target, label, file, line}], routes: [{path, element, file, line}], fetches: [{url, method, file, line}], warnings}`. **DONE PR-1**.
- [x] T1.4: tests/introspect_block_ui.selftest.mjs — 7 groups: empty files.md → warning; synthetic fixture buttons (3 cleaned labels: "Создать задачу", "Очистить всё", "Сохранить"); inputs (placeholder + required + name); textareas (rows + placeholder); form (action + method + onSubmit captured); links (Link/NavLink/a all parsed with labels); routes + fetch (POST detected); real block b.llm-gateway clean labels (no leftover `{`/`}`/`=>`). tests/fixtures/jsx/synthetic_panel.jsx covers every shape including arrow-function onClick. **DONE PR-1**.
- [x] T1.5: MCP tool `introspect_block_ui {block_id}`. CLI `node scripts/introspect_block_ui.mjs <id> [--json]`. Wired into nightly. **DONE PR-1**.

PR-1 закрыт. Foundation для PR-2 (LLM tutorial writer): introspectBlock дает ему чистые UI-tokens, которые он превратит в "нажми X → откроется Y → введи Z" markdown.

## PR-2 — LLM tutorial writer
- [x] T2.1: `scripts/generate_user_docs.mjs <block_id>` оркестратор: read mission.md → introspectBlock → compactIntrospection (trim noisy fields) → buildPrompt → callLLM → validate → render markdown → atomic write. Поддерживает `ATLAS_ROOT` env override + `LLM_MAX_USD_PER_RUN`. **DONE PR-2**.
- [x] T2.2: prompt template включает: BLOCK id + mission excerpt (≤ 600 chars) + JSON-структура UI elements + жёсткие правила («Не используй technical words: module/component/endpoint/state/...», «Cite real UI labels — не выдумывай кнопки»). Lang ru/en через `--lang` или env `ATLAS_USER_DOCS_LANG`. **DONE PR-2**.
- [x] T2.3: JSON Schema `USER_TUTORIAL_SCHEMA` = `{title, oneliner, steps: [{action, target, expected}], troubleshooting: [{problem, fix}], under_the_hood: {block_id, related_apis}}`; required = title+oneliner+steps. **DONE PR-2**.
- [x] T2.4: renderer пишет markdown с `<!-- AUTOGENERATED -->` маркером + 5-line frontmatter (block_id / hash / generated_at / lang) + warning «Не редактируй вручную» + Шаги/Steps секция с нумерацией + Troubleshooting + Под капотом + sources trailer. Meta файл `_meta/<block>.json` хранит hash + cost + provider + locked флаг. **DONE PR-2**.
- [x] T2.5: cost cap `LLM_MAX_USD_PER_RUN` (default $0.03) → exceeded возвращает `status: 'cost_capped'` без записи; mock-режим (определяется по `mockHashForPrompt` в smoke); detectJargon post-LLM сканирует title/oneliner/steps/troubleshooting (не under_the_hood) на 14 forbidden tokens, добавляет warning. **DONE PR-2**.
- [x] T2.6: smoke `tests/user_docs.smoke.mjs` — 5 групп: первая генерация → файл + meta; idempotent re-run → status=unchanged + mtime preserved; meta hash mismatch → status=written; locked: true → status=locked, ручная правка сохраняется; seeded mock fixture с реальными labels (Accept/Reject) → markdown цитирует «Нажми Accept». **DONE PR-2**.

PR-2 закрыт. С реальным API ключом или seeded fixture orchestrator пишет работающий end-user туториал; без ключа — defensive defaults (title="<block> — обзор", пустые steps), идемпотентность работает в обоих режимах.

## PR-3 — Screenshot integration (опц.)
- [x] T3.1: `scripts/take_screenshots.mjs` `detectPlaywright()` ищет `playwright.config.{js,ts,mjs,cjs}` + `node_modules/@playwright/test`. Если нет ни конфига ни модуля → `{available: false, reason}`. Никогда не fail. **DONE PR-3**.
- [x] T3.2: `tests/playwright/user_docs_screenshots.spec.ts` — template-spec, читает manifest `_screenshots/_manifest.json` (writes происходит из `take_screenshots.tryCapture`), для каждого `block_id × route` делает `page.goto(route) → networkidle → page.screenshot()`. Параметрические маршруты (`/tasks/:id`) пропускаются. Filter via `--grep <block_id>` + env `ATLAS_USER_DOCS_BLOCK`. **DONE PR-3**.
- [x] T3.3: `generate_user_docs.mjs` после LLM-записи зовёт `tryCapture(blockId, introspection)`. На `status: captured` подмешивается `## Что ты увидишь / ## Screenshots` секция с `![alt](./_screenshots/<block>__<slug>.png)`. На `skipped` (no routes) — benign, без warning. На `failed` / `skipped (playwright unavailable, with routes)` — warning. Meta хранит `screenshots: {status, reason}` + `screenshot_files` для cleanup. **DONE PR-3**.
- [x] T3.4: `cleanupOrphanScreenshots(activeBlockIds, {dry_run})` обходит `_screenshots/*.png`, удаляет файлы блоков отсутствующих в graph.json (любого проекта). Также pruнит `_manifest.json.entries`. CLI `take_screenshots cleanup`. MCP tool `cleanup_orphan_screenshots`. **DONE PR-3**.

PR-3 закрыт. T5.5 b.acceptance-verifier-loop (Playwright smoke screenshots) теперь имеет ту же инфраструктуру для использования — в их случае поверх `acceptance_runs/` data shape. tests/screenshots_integration.selftest.mjs 7 групп зелёный (detectPlaywright skip; slugifyRoute; expectedScreenshots; tryCapture skip "no routes"; tryCapture skip "playwright unavailable" with routes; cleanupOrphanScreenshots removes orphans + prunes manifest; e2e generate_user_docs no benign warning when route-less).

## PR-4 — Auto-regen + UI + safety
- [x] T4.1: `scripts/regenerate_user_docs_drift.mjs` walks user-facing blocks (layer ∈ {user, front} OR `user_facing: true` в graph; и в основном atlas/graph.json и в projects/<proj>/graph.json), читает `_meta/<block>.json`, сравнивает hash. Three-way: no meta → seed; hash matches → skip; hash drifted + locked=false → regen; hash drifted + locked=true → write `user_docs_locked` proposal (dedup — skip если pending для того же new_hash уже есть). Пишет `atlas/docs/end-user/_drift_summary.json`. **DONE PR-4**.
- [x] T4.2: `scripts/log_transition.mjs` после успешного `→ done` для user-facing блока (детект через graph.json + projects/*/graph.json) спавнит `generate_user_docs.mjs <id>` через `child_process.spawn({detached, stdio: 'ignore'}) + child.unref()` — не блокирует transition. Skip via `ATLAS_SKIP_USER_DOCS=1`. **DONE PR-4**.
- [x] T4.3: `scripts/check_user_docs_locked.mjs` — pre-commit guard, читает `git diff --name-only [--cached] -- atlas/docs/end-user/`, для каждого изменённого `.md` проверяет meta.locked; если false → exit 1 с подробным сообщением и инструкцией fix. Wiring (manual): `.git/hooks/pre-commit: node scripts/check_user_docs_locked.mjs --staged`. CLI `--staged | --json`. **DONE PR-4**.
- [x] T4.4: `frontend/arch_canvas.jsx` `<UserDocsLink blockId={...}>` рисует blue-tinted панель под mission блока со ссылкой `/atlas/docs/end-user/<block>.md` + кнопками 🔁 Regenerate / 🔒 Lock | 🔓 Unlock + relative-time stamp + 🔒 locked badge. Появляется только когда `window.SIMA_BOOTSTRAP.userDocsByBlock[blockId]` существует. **DONE PR-4**.
- [x] T4.5: `frontend/proposals_panel.jsx` распознаёт `kind === 'user_docs_locked'` — рисует amber карточку с hash diff (`old` → `new`) + retry_prompt_hint preview + кнопками 🔓 Unlock + regen / Keep locked (Reject). **DONE PR-4**.
- [x] T4.6: MCP tools `list_user_docs / read_user_docs / lock_user_docs / regenerate_user_docs_drift`. atlas_api endpoints `/user-docs/regenerate`, `/user-docs/lock`, `/user-docs/unlock-and-regen` — UI кнопки реально мутируют state. **DONE PR-4**.
- [x] T4.7: Localization уже работает через `ATLAS_USER_DOCS_LANG` env (PR-2) + `--lang` flag; UserDocsLink показывает текущий lang в meta-line. UI-toggle отложен. **DONE PR-4 (env path)**.

PR-4 закрыт. tests/user_docs_drift.selftest.mjs 5 групп зелёный (bare repo seed; idempotent re-run; hash drift unlocked → refreshed; hash drift locked → proposal + dedup; list/read/lock helpers). b.user-docs-generator закрыт целиком — все 4 PR'а (1 introspection / 2 LLM writer / 3 screenshots / 4 auto-regen+UI).

_Sources: [mission](blocks/b.user-docs-generator/mission.md) · [kpi](blocks/b.user-docs-generator/kpi.md) · [acceptance](blocks/b.user-docs-generator/acceptance.md) · [tasks](blocks/b.user-docs-generator/tasks.md)_

## b.code-graph (review)

# b.code-graph — mission

Sima Atlas сейчас знает граф продукта на уровне **контрактов** (`depends_on.md`,
`provides.md`) и на уровне **файлов** (`files.md`). Между ними дыра: что на самом
деле импортируется внутри файлов одного блока из файлов другого — никто не
проверяет. Контракт говорит «A зависит от B по capability X», код может
импортировать что угодно. Это и есть «рассинхрон», который семантический судья
прямо потребовал у `b.core-sync` как PR4 — детерминистическую карту реальных
связей в коде.

`b.code-graph` — этот недостающий слой. На каждый alive-файл (источник: `files.md`
блоков) собирается deterministic-карта: какие модули он импортирует, какие
символы экспортирует. Файлы группируются по своему владельцу-блоку. Из этого
строится граф блок→блок «по коду»: блок A импортирует символы из блока B
тогда и только тогда, когда у A есть файл, импортирующий из файла B.

Результат сохраняется в `atlas/code_graph.json` — отдельный артефакт-источник
истины для нижних проверок:

- `b.core-sync` сверяет код-граф с контрактным: «файл блока A импортирует
  файл блока B, но `depends_on` у A не содержит B» → drift с `reason:
  undeclared_code_dependency` и ссылкой на конкретный `from-файл:номер-строки`.
- симметрично — «блок declares `provides: X`, но ни в одном из его файлов нет
  экспортируемого символа с именем `X` или соответствующей capability» → drift
  с `reason: provided_capability_not_exported`.

**Карта кода (R-8.14).** Тот же граф, повёрнутый к человеку.
`scripts/atlas_map.mjs` собирает из атласа, `code_graph.json` и git здание
продукта: этажи — слои, комнаты — блоки, плитки — файлы; файл делится на части
(функции, компоненты, маршруты API) по объявлениям верхнего уровня, так что
части покрывают каждую строку. К каждой связи блоков прикладывается то, что по
ней реально проходит: импорт (файл, строка, имена), вызов HTTP-маршрута, запуск
скрипта, страница, которую открывают или на которую подключают чужой скрипт
(R-8.19), — или «только в контракте», когда код её не использует. У каждого файла
— что он делает (files.md или шапка), зачем нужен (кто от него зависит и что
его запускает) и на чём работает. Канвас это только рисует — вид «Карта»
в `b.ui-control`.

**Вызовы во время работы (R-8.15).** Запуск чужого скрипта отдельным
процессом или вызов чужого HTTP-маршрута — не зависимость: `depends_on.md`
задаёт порядок сборки и не может замыкать цикл, а вызов может идти «вверх»
(шлюз статусов в `b.db` запускает проверку приёмки, которая сама импортирует
шлюз). Такие связи записываются в `calls.md` блока; валидатор графа кода
предупреждает о незаписанном вызове и о записи, за которой нет кода.

**Связи через файлы атласа (R-8.16).** Блок может зависеть от другого, ничего
у него не импортируя: он читает или пишет файл атласа, который принадлежит
другому (`graph.json` хранилища, `acceptance_runs` проверки приёмки,
`sync_report.json` ночной проверки). Карта находит файлы атласа, которые
называет код, и отличает чтение от записи. У каждого такого файла есть
владелец: блок, который записал его в свой `files.md`; для файлов в папках
блоков — хранилище блоков; иначе единственный блок, чей код его пишет.
Файл, у которого владельца нет, карта называет, а не угадывает. Вызов
маршрута сервера доходит до того, что использует код маршрута, — так видно,
что стоит за заявленной связью интерфейса с блоком, до которого он
добирается через сервер. Связь через данные записывается в `depends_on.md`,
когда блоку нужны эти данные и цикла нет; иначе — в `calls.md` (R-8.17).
Карта видит одно и то же на любой машине: файлы атласа берутся из git и из
того, что создаёт код, а не из того, что оставили на диске прошлые запуски.

## Layer
data

## Out of scope (что блок НЕ делает)

- Не семантический анализ кода (это `b.core-sync` PR3, через `b.llm-gateway`).
  Код-граф — структурный, на уровне `import`/`export`-инструкций.
- Не понимает значение функций, только их сигнатуры и where-imported-from.
- Не индексирует HTML/CSS — только исполняемые модули.
- Не пытается транзитивно резолвить пакеты из `node_modules` — внешние
  зависимости фиксируются как `external` без раскрытия. Граф — про связи
  ВНУТРИ репозитория.
- Не заменяет `import-graph dead-code detector` (`scripts/import_graph_dead_code.mjs`)
  — наоборот, в перспективе тот может им питаться, перестав пересканировать
  файловую систему с нуля.

## Реализация

- `scripts/build_code_graph.mjs` — CLI и library, пишет `atlas/code_graph.json`.
- `scripts/validate_code_graph_vs_contracts.mjs` — детектор drift'ов,
  результаты в `atlas/sync_report.json` под ключом `codeGraphDrift`.
- Pluggable backend по языку: первая версия = pure-Node ES-module extractor
  (без нативных зависимостей), покрывает 100% нашего стека (.mjs/.js/.jsx).
  Tree-sitter добавится отдельным блоком, когда репозиторий перестанет быть
  моноязычным (Python/Rust/Go).

# b.code-graph — KPI

- **KPI-1 (покрытие)**: `code_graph.json` содержит запись для **каждого** alive-файла
  из `files.md` любого блока с поддерживаемым расширением (`.mjs`, `.js`, `.jsx`).
  Проверка: число записей в `files` равно числу `[alive]`-файлов с этим расширением
  в реальном репозитории.

- **KPI-2 (детерминизм)**: два последовательных запуска `build_code_graph.mjs`
  без изменений на диске дают побайтово идентичный `atlas/code_graph.json`
  (ключи отсортированы, пути нормализованы к POSIX).

- **KPI-3 (бесстрастность к external deps)**: записи `imports` корректно различают
  относительные пути (`from: "../foo.mjs"`) и пакетные (`from: "node:fs"`,
  `from: "react"`); пакеты помечаются `external: true` и не пытаются
  резолвиться к файлу.

- **KPI-4 (детектор undeclared_code_dependency)**: при синтетическом случае
  «блок A импортирует из файла блока B, у A в depends_on нет B» —
  `validate_code_graph_vs_contracts.mjs` возвращает exit 1 с записью drift
  `{ kind: "undeclared_code_dependency", block: "A", imports_from_block: "B",
  file: "...", line: N }`.

- **KPI-5 (детектор provided_capability_not_exported)**: при синтетическом случае
  «провайдит capability `mcp_tools`, ни один файл блока не экспортирует ни функции
  с именем `mcp_tools`, ни массива с таким идентификатором» — валидатор
  возвращает запись drift `{ kind: "provided_capability_not_exported",
  block: "...", capability: "...", scanned_files: [...] }`.

- **KPI-6 (ноль false-positive на текущем дереве)**: на чистом репозитории
  (`HEAD`) `validate_code_graph_vs_contracts.mjs --silent` выходит с кодом 0.
  Если что-то фиксируется как drift — это реальный долг контракта, не баг
  парсера.

- **KPI-7 (бюджет времени)**: полный пересборка `code_graph.json` на нашем
  текущем дереве (~190 alive-файлов) укладывается в < 5 секунд на типичном
  ноутбуке без warm-up'а. Кеша на этом этапе нет — это бюджет «холодного»
  старта.

# b.code-graph — tasks

## PR1 — MVP экстрактор + артефакт

- [ ] T1: `scripts/build_code_graph.mjs` — обходит alive-файлы из всех
  `files.md`, парсит .mjs/.js/.jsx, пишет `atlas/code_graph.json` с тремя
  верхнеуровневыми ключами: `files`, `by_block`, `edges`. Ключи отсортированы,
  пути POSIX-нормализованы (KPI-1, KPI-2).
- [ ] T2: Pure-Node ES-module extractor — статичные `import`, динамический
  `import()`, named/default/re-export, без зависимостей. Внешние пакеты
  помечаются `external: true`, относительные резолвятся к реальным файлам
  (KPI-3).
- [ ] T3: `tests/code_graph_extractor.selftest.mjs` — синтетика на каждый
  шейп импорта/экспорта + детерминизм через sha256 двух подряд прогонов.

## PR2 — валидатор + интеграция в sync_report

- [ ] T4: `scripts/validate_code_graph_vs_contracts.mjs` — два детектора
  (`undeclared_code_dependency`, `provided_capability_not_exported`). На
  чистом дереве exit 0, на drift'е exit 1 с человекочитаемым отчётом.
- [ ] T5: Эмиссия результата в `atlas/sync_report.json` — слияние, не
  замена (ключи `contractValidation` и `stackMismatch` сохраняются).
- [ ] T6: `tests/code_graph_validator.selftest.mjs` — два positive case'а
  на синтетическом мини-атласе и один negative (контракт согласован
  с кодом → нет drift'ов).

## PR3 — связь с b.core-sync и nightly

- [ ] T7: Регистрация `code_graph_build` и `code_graph_validate` как двух
  отдельных шагов в `nightly_consolidation.mjs`.
- [ ] T8: `b.core-sync` обновлён: в `depends_on.md` добавлен `b.code-graph:
  code_graph`; в `tasks.md` T4 (real code sync) помечен как делегируемый
  в этот блок.
- [ ] T9: документация: одна секция в `docs/architecture.md` про
  «два слоя графа — контрактный и кодовый», как они взаимодействуют.

## PR4 (опц., будущее) — tree-sitter backend

- [ ] T10: При появлении не-JS файлов в `files.md` — pluggable backend
  для tree-sitter (Python/Rust/Go). MVP-API одинаков, разные парсеры
  диспатчатся по расширению. Не делать до фактической необходимости.

## PR3 — known flake (R-7.99 follow-up)

- [ ] T11: Investigate `code_graph_extractor.selftest` Group 9 (determinism via sha256) intermittently failing in nightly while passing on isolation. Suspect: subprocess spawn race with concurrent filesystem writes from other nightly validators touching block files. Hypothesis test: serialize G9 differently or run on a frozen tmp copy of atlas/blocks/.

## R-8.14 — карта кода (сделано)
- [x] T12. `scripts/atlas_map.mjs`: блоки, файлы, части файлов, импорты с именами, связи блоков «в коде и в контракте / только в контракте / в коде, не в контракте».
- [x] T13. Связи, которые не импорты: вызовы HTTP-маршрутов сервера и запуск скриптов; «дирижёры» (nightly, MCP) запускают проверки всех блоков и зависимостями не считаются.
- [x] T14. У каждого файла: что делает (files.md или шапка), зачем нужен (кто от него зависит, что его запускает; «Зачем:» в files.md побеждает), стек и что он трогает.
- [x] T15. След изменений из git: какие файлы и контракты задело каждое из последних изменений.
- [x] T16. Маршруты сервера: GET /atlas/map (кэш до изменения атласа, графа кода или HEAD), GET /atlas/map/file — только файлы на карте.

## R-8.15 — вызовы во время работы в контрактах (сделано)
- [x] T17. `calls.md` — второй вид связи в контракте: что блок запускает или вызывает по HTTP; карта считает такую связь записанной и показывает, где она записана.
- [x] T18. Детектор запусков точнее: команда, показанная человеку (сообщение, подсказка `fix:`), и чтение файла через `path.join` — не запуск; запуск теста — проверка, а не связь; связи блока-песочницы для тестов — тестовые.
- [x] T19. Валидатор графа кода: `undeclared_runtime_call`, `stale_runtime_call`, `unknown_call_target` — предупреждения; режим `--runtime-calls` для приёмки (A10).
- [x] T20. 13 настоящих вызовов записаны в `calls.md` пяти блоков; 9 из них в `depends_on.md` замкнули бы циклы.

## R-8.16 — связи через файлы атласа (сделано)
- [x] T21. Карта находит файлы атласа, которые называет код, и отличает чтение от записи (запись через переменную, через ещё одно имя, через функцию пути; имя внутри функции ищется только в ней).
- [x] T22. Владелец файла атласа: `files.md` → хранилище блоков для файлов в папках блоков → единственный пишущий блок; файл без владельца называется, а не угадывается.
- [x] T23. Связи блоков вида «данные» и «через сервер»: вызов маршрута доходит до импортов и файлов, которые использует код маршрута, и подтверждает заявленную связь.
- [x] T24. Маршруты сервера по регулярному выражению и `(req.url …` — части сервера; вызов идёт к самому точному маршруту.
- [x] T25. Валидатор: `undeclared_data_link` (предупреждение) и режим `--data-links` (A11); проверка вызовов (A10) считает только запуски и HTTP.
- [x] T26. Реестр: три отчёта ночной проверки и `nightly_report.md` перенесены к `b.core-sync`, который их пишет; данные агентов, интерфейса, документации и хранилища блоков записаны своим блокам.
- [x] T27. Граф кода: слово `'import'` внутри строки больше не считается пакетом (8 ложных «пакетов» в стеке файлов).

## R-8.17 — связи через данные в контрактах (сделано)
- [x] T28. Словарь файлов атласа не зависит от диска: что знает git, плюс папки, которые код сам создаёт в атласе (`run_state`, `docs`); имя, которое есть и в корне репозитория (`docs/…`), — файл атласа, только если строка говорит «atlas».
- [x] T29. Детектор точнее: после `'atlas'` в `path.join` идёт файл атласа, каждый элемент списка — отдельный файл; создание папки, перенос и удаление — запись; путь в списке исключений («FOREVER_SKIP_DIRS») — не использование.
- [x] T30. Двенадцать связей через данные записаны: четыре в `depends_on.md` (+`graph.json`) — чтение, без которого блок не работает и которое не замыкает цикл; восемь в `calls.md` — запись в чужие данные и чтение, которое замкнуло бы цикл.
- [x] T31. Строку `calls.md` подтверждают и чужие данные, а не только запуск и HTTP; `--data-links` падает на незаписанной связи и на файле без владельца (A11).
- [x] T32. `atlas/projects/` записан за хранилищем блоков — последний файл атласа без владельца.

## R-8.18 — лишние связи убраны, настоящая подтверждена (сделано)
- [x] T33. Ученик профиля → оркестратор: зависимость держал мёртвый динамический импорт в `tests/operator_profile_inject.smoke.mjs`; импорт убран, зависимость и исключение для цикла orchestrator ↔ learner — тоже. Циклов в depends_on больше нет, исключений не осталось.
- [x] T34. Генератор пользовательской документации → Docs Builder: в коде ничего, направление обратное и уже в calls.md Docs Builder; зависимость убрана, миссия генератора поправлена.
- [x] T35. Интерфейс → Sync Engine оказалась настоящей: кнопка «Sync» зовёт `POST /atlas/subagents/run`, маршрут запускает `subagent_schema_syncer.mjs`. Проход «через сервер» теперь видит и процессы, которые запускает маршрут.

## R-8.19 — страницы на карте, ещё три лишние связи убраны (сделано)
- [x] T36. Страница — тоже код блока: карта видит, кто открывает чужую страницу (окно десктопа, стартовая страница статического сервера, ожидание порта) и какие чужие скрипты страница подключает. Страницы берутся из files.md, а не из строки, зашитой в код карты.
- [x] T37. Desktop → интерфейс подтверждена: окно открывает канвас. Найдены две незаписанные связи — канвас подключает выбор проекта десктопа, Docs Builder открывает канвас для обложки README — и записаны в calls.md.
- [x] T38. Убраны зависимости без кода за ними: ученик профиля → Sync Engine (журналы проверок — это хранилище), ученик профиля → Docs Builder (направление обратное и уже записано), генератор пользовательской документации → оркестратор (план, а не код).

## R-8.20 — хуки как точки входа (сделано)
- [x] T39. Карта знает, что скрипты хуков запускает сам агент: .claude/settings*.json (Claude Code) и .cursor/hooks.json (Cursor) — точки входа вида «хук», а не «никто не запускает».

## R-8.22 — хуки Codex (сделано)
- [x] T40. Карта знает хуки Codex: скрипты из .codex/hooks.json (формат Claude Code) — точки входа «хук · Codex · <событие>».

_Sources: [mission](blocks/b.code-graph/mission.md) · [kpi](blocks/b.code-graph/kpi.md) · [acceptance](blocks/b.code-graph/acceptance.md) · [tasks](blocks/b.code-graph/tasks.md)_

## b.desktop (done)

# b.desktop — mission

Сегодня запуск Sima Atlas начинается с терминала: `git clone`, `npm install`,
`npm run dev`, разбор сообщений, переход в браузер. Для операторов, которые
строят продукты, а не админят, это барьер. Канваса — главного когнитивного
интерфейса по канону IX — они никогда не увидят, потому что застрянут на
шаге установки.

`b.desktop` — **установимое десктоп-приложение** Sima Atlas. Двойной клик
по `.dmg` / `.exe` / `.AppImage` открывает то же самое: канвас, контракты,
V-1, экономика — но **без терминала и без Node-преquisites на стороне
пользователя**. Под капотом — тонкая Electron-обёртка вокруг существующего
`atlas_api_server.mjs` + статической `frontend/`. UI не переписывается,
бекенд не переписывается; добавляется только запускной слой.

## Layer
ext

## Что делает приложение в done-версии

1. Запускается двойным кликом на любой из трёх ОС (macOS, Windows, Linux),
   без зависимости от системного Node — Electron приносит свой собственный
   Node runtime через `process.execPath` + `ELECTRON_RUN_AS_NODE=1`.
2. При первом старте создаёт `~/SimaProjects/` и предлагает либо открыть
   demo-проект, либо создать новый. Каждый проект — отдельная папка с
   собственным `atlas/`, как multi-tenant uже работает в браузерной версии.
3. Внутри показывает тот же канвас, что и `npm run dev`, через
   BrowserWindow на `http://127.0.0.1:<dynamic-port>` — порт выбирается из
   диапазона при старте, чтобы избежать коллизий с уже работающим dev-сервером.
4. Нативное меню операционной системы повторяет ключевые CLI-команды:
   File → New Project / Open Project / Recent · Run → V-1 Autonomous Loop /
   Verify All / Generate Bundle · Window → Economics / Cleanup / Change-sets.
5. Auto-update через `electron-updater` поверх GitHub Releases: установленная
   v0.3.0 сама замечает v0.4.0, скачивает в фоне, ставит при следующем
   запуске. Пользователь не возвращается за `git pull`.

## Out of scope

- Сам бекенд (это `b.agent-orchestrator` + `b.core-sync` + остальные logic-блоки).
  Десктоп — обёртка, не реимплементация.
- Веб-версия канваса (`b.ui-control`) — она работает дальше параллельно;
  десктоп просто переиспользует её через embedded webview.
- Облачная синхронизация проектов между машинами одного оператора — это
  отдельная задача (T-1 в роадмапе, требует multi-operator слоя).
- Mobile (iOS / Android) — Electron этого не делает, нужно нативное
  приложение или Tauri 2.0 mobile.

## Реализация (что доставлено в MVP — R-7.99)

- `extensions/desktop/main.mjs` — main process Electron'а: спавнит
  `atlas_api_server.mjs` + статический сервер через `utilityProcess` (Node
  внутри Electron'а), затем открывает BrowserWindow на собранную UI.
- `extensions/desktop/preload.mjs` — узкий `contextBridge`: пробрасывает в
  renderer только три IPC-канала (open-project-picker, show-economics-window,
  trigger-v1-loop), всё остальное недоступно по умолчанию.
- `extensions/desktop/package.json` — отдельный package.json (свои deps:
  electron, electron-builder), не засоряет корневой; `electron-builder`
  настроен под три target'а.
- Корневой `package.json` получил два npm-скрипта: `desktop:dev` (запустить
  Electron поверх текущего dev-сервера) и `desktop:pack` (собрать инсталляторы).
- `.github/workflows/desktop-build.yml` — CI собирает unsigned-инсталляторы
  для трёх ОС при push'е git-тега `v*.*.*`; они автоматически прикрепляются
  к GitHub Release.
- Селфтест валидирует структуру каталога и `package.json`-форму (без запуска
  Electron'а — в CI часто нет дисплея для headless-старта).

## Зачем ext, а не front

Кановский слой `front` — фронтенд продукта (frontend/atlas_design/*.jsx).
Эта работа — **внешний интегратор**: Electron + electron-builder — third-party
runtime, который оборачивает наш фронт, не модифицируя его. Это упаковка,
а не функциональность. Поэтому layer = ext, type = module.

# b.desktop — KPI

- **KPI-1 (time-to-canvas без терминала)**: от двойного клика на скачанный
  инсталлятор до видимого канваса с открытым demo-проектом — **≤ 30 секунд**
  на типичном ноутбуке. Считается только если терминал ни разу не открыт.

- **KPI-2 (никаких системных preрequisites)**: инсталлятор работает на
  чистой ОС без установленного Node / npm / git. Electron приносит
  собственный Node runtime через `process.execPath` + `ELECTRON_RUN_AS_NODE=1`.
  Сторонние бинари (claude / cursor-agent / codex CLI) — опциональны, их
  отсутствие показывается в Help → Diagnostics, не блокирует запуск.

- **KPI-3 (3 ОС, общая кодобаза)**: одна и та же `main.mjs` собирается под
  macOS (`.dmg` + Apple Silicon + Intel), Windows (`.exe` installer +
  portable), Linux (`.AppImage` + `.deb`). Различия — только в иконках и
  notarization-конфиге, не в логике.

- **KPI-4 (нативное меню вместо CLI для 5 операций)**: операции `New Project`,
  `Open Project`, `Verify All`, `Run V-1 Loop`, `Generate Bundle` доступны
  из menu/хоткея и работают без переключения в терминал. Каждая логирует
  свой checks.log той же командой, что и CLI-вариант, чтобы аудит-трэйл
  был единым.

- **KPI-5 (auto-update без user интервенции)**: установленная версия
  замечает новый GitHub Release в течение 5 минут после старта, скачивает
  его в фоне, ставит при следующем перезапуске. Использует `electron-updater`,
  unsigned-build за рамки KPI (для signed нужны сертификаты Apple/Microsoft
  — это операторская задача, не разработческая).

- **KPI-6 (пакет не превышает 200 MB)**: распакованный installer на каждой
  ОС укладывается в 200 MB. Electron-runtime ~80 MB; наш JS-код + frontend
  + scripts < 30 MB; запас на assets и electron-builder overhead. Если
  выходим за 200 — выкидываем то, что не критично для MVP.

- **KPI-7 (graceful degradation)**: если внутренний API-сервер падает
  (порт занят, скрипт упал, etc.) — окно показывает понятный экран ошибки
  с кнопкой Restart, не уходит в белый экран и не крашится.

- **KPI-8 (selftest без display'я)**: CI на ubuntu-latest без X-сервера
  должен пройти `tests/desktop_structure.selftest.mjs` — он валидирует
  структуру каталога и `package.json`, не запуская Electron. Реальный smoke
  с запуском окна — отдельная manual-проверка, не nightly.

# b.desktop — tasks

## PR1 — Electron-скелет, рабочий локально (R-7.99)

- [ ] T1: `extensions/desktop/main.mjs` — main-процесс: запускает
  `atlas_api_server.mjs` через `utilityProcess.fork`, открывает
  `BrowserWindow` на `http://127.0.0.1:<dynamic-port>` после готовности
  сервера.
- [ ] T2: `extensions/desktop/preload.mjs` — `contextBridge.exposeInMainWorld`
  трёх IPC-каналов (open-project-picker, show-economics, trigger-v1).
  `nodeIntegration: false`, `contextIsolation: true`.
- [ ] T3: `extensions/desktop/package.json` — own deps (electron,
  electron-builder), скрипт `start` = electron .
- [ ] T4: Корневой `package.json` — добавить `desktop:dev` (cd extensions/desktop
  && npm install && npm start) и `desktop:pack` (electron-builder).
- [ ] T5: `extensions/desktop/README.md` — что это, как поставить, как
  собрать инсталлятор локально, ссылка на блок-контракт.

## PR2 — Селфтест + nightly

- [ ] T6: `tests/desktop_structure.selftest.mjs` — структурная проверка
  (без запуска Electron). Валидирует наличие 4 обязательных файлов, форму
  `package.json`, наличие `contextBridge` в preload, отсутствие
  `nodeIntegration: true`.
- [ ] T7: Регистрация селфтеста в `scripts/nightly_consolidation.mjs`.

## PR3 — CI сборка трёх ОС

- [ ] T8: `.github/workflows/desktop-build.yml` — на `push` тега `v*.*.*`
  собирает матрица macos / windows / ubuntu, прикрепляет артефакты к
  GitHub Release. Unsigned (signing — задача оператора).
- [ ] T9: README.md репо — секция «Install as desktop app» со ссылками на
  релизные артефакты.

## PR4 — нативное меню + auto-update (R-7.99, DONE)

- [x] T10: `Menu.setApplicationMenu` с File / Run / View / Help (+ App
  submenu на macOS), хоткеи `⌘+Shift+V/G/R` для Verify All / Generate
  Bundle / V-1 Loop. Каждое menu-действие запускает соответствующий скрипт
  через `utilityProcess.fork` и POST'ит результат в `/atlas/checks/append`
  на `b.desktop` — десктоп-сессии оседают в том же checks.log, что и
  CLI-сессии. (Селфтест g8: 5 ассерций, все зелёные.)
- [x] T11: `electron-updater` поверх GitHub Releases — lazy-import (dev
  tree работает без зависимости), активен только в `app.isPackaged`, на
  старте через 5 минут запрашивает GitHub Releases; при наличии
  обновления — нативный диалог «Version X.Y.Z available, will install on
  next restart». Меню → Help → «Check for Updates…» дёргает руками.
  Управляется через `SIMA_DESKTOP_DISABLE_AUTOUPDATE=1` для CI. (Селфтест
  g9: 4 ассерции, все зелёные. g10: electron-updater в `dependencies`,
  не devDep — runtime-нужен в packaged-tree.)
- [x] T12: Project picker UI — `frontend/atlas_design/project_picker.jsx` —
  модал со списком проектов под `~/SimaProjects/<name>/atlas/` + bundled-
  атлас репо. Кнопка `+ create & open` создаёт новый проект (валидация
  имени: `^[a-zA-Z0-9._-]{1,40}$`, защита от path traversal), seed-минимум
  (graph.json с layers + architecture_decisions.md), сразу переключает
  ATLAS_ROOT и перезагружает окно. Меню File → Open Project (⌘O) дёргает
  модал через `webContents.send('sima:open-project-picker')`; preload
  пробрасывает subscribe/unsubscribe пару — React effects корректно
  чистят слушатели. Селфтест-группы 11+12+13 проверяют IPC-поверхность,
  preload-bridge, наличие компонента и его подключение в index.html.
  Открытие свежесозданного проекта — за один клик: create flow ставит
  modal на open сразу после create.

## PR5 (future) — подпись и нотаризация

- [ ] T13: macOS — `electron-builder` notarize step (требует Apple
  Developer ID, $99/год). Без него — пользователи кликают «Open Anyway».
- [ ] T14: Windows — code-signing cert ($200-400/год). Без него — SmartScreen
  предупреждение.
- [ ] T15: Документация по разовой настройке сертификатов для оператора
  репо. Не блокирует MVP-релиз.

_Sources: [mission](blocks/b.desktop/mission.md) · [kpi](blocks/b.desktop/kpi.md) · [acceptance](blocks/b.desktop/acceptance.md) · [tasks](blocks/b.desktop/tasks.md)_

## b.diff-review (done)

# b.diff-review — mission

В пайплайне V-1 у блока есть три арбитра. Детерминистический верификатор
отвечает «прошёл ли acceptance». Cascade + green-guard отвечают «не сломал
ли соседей». Семантический судья (`b.acceptance-verifier-loop` →
`semantic_verify.mjs`) отвечает «соответствует ли реализация **миссии** по
смыслу». Но **никто не смотрит на сам diff** глазами «нет ли в этом
конкретном изменении бага, дыры в безопасности, регрессии, патологического
regex или type-error, который сломает прод».

`b.diff-review` — этот недостающий четвёртый арбитр. Он не судит миссию и не
гоняет acceptance. Он берёт **только diff** (то, что агент реально изменил)
и независимым LLM-ревью ищет **BLOCKING-проблемы** — то, что сломает
production или провалит code review:

- correctness-баг (логика неверна на граничном случае);
- runtime / environment несовместимость (вызов API, которого нет в нашей
  версии Node / зависимости);
- дыра в безопасности (инъекция, path traversal, утечка секрета, отсутствие
  валидации ввода);
- регрессия (удалена или сломана работавшая ветка);
- патологический regex / O(n²) на горячем пути;
- type-error / неверная сигнатура.

Результат — tri-state вердикт (`pass` / `fail` / `inconclusive`) плюс список
конкретных находок с файлом и причиной. Это четвёртый гейт V-1: hard BLOCKING
(`fail`) не даёт promote'ить блок, ровно как семантический mission-fail.
`inconclusive` (нет API-ключа / mock) **не блокирует** — graceful degradation,
но surface'ится.

## Layer
ai

## Чем это НЕ является

- Не семантический судья миссии — тот читает alive-файлы целиком и судит
  смысл; этот читает **только diff** и судит изменение. Разные слои, оба
  нужны.
- Не детерминистический верификатор — тот гоняет acceptance-evidence; этот
  читает текст изменения. Разные вопросы.
- Не «Simplify»-стадия (рефактор-после-имплементации) — это в напряжении с
  каноном Принцип II (контрсила упрощению), сознательно НЕ делаем.
- Не линтер / не type-checker — те детерминистичны и уже есть как
  acceptance-evidence; этот ловит то, что не ловит статика (логические
  баги, semantic-security, regression-of-intent).

## Реализация

- `scripts/review_diff.mjs` — CLI и library. Источники diff'а:
  `--since <ref>` (working-tree против git-ref, дефолт для in-place V-1),
  `--workspace <path>` (через `captureDiff` из `agent_workspace.mjs`),
  `--block <id>` (последний diff-proposal блока), или stdin. LLM-judge
  через `b.llm-gateway: llm_call_structured`. Результат в
  `atlas/blocks/<id>/diff_review.json`.
- Вшит в `scripts/agent_loop_daemon.mjs` как четвёртый гейт после
  verifier-pass, рядом с семантическим. Hard BLOCKING блокирует promote.
- Без живого LLM деградирует в `inconclusive`, никогда в ложный `pass`.

## Out of scope

- Авто-фикс найденных проблем (это работа следующей итерации агента, по
  Ralph — diff-review только судит и пишет вердикт на диск).
- Ревью diff'ов вне atlas-репо (внешние продукты — это будущий
  codebase-harness, отдельная задача).
- Стилевые придирки / форматирование — только BLOCKING + важные nits,
  не bikeshedding.

# b.diff-review — KPI

- **KPI-1 (tri-state честность)**: при отсутствии `ANTHROPIC_API_KEY` /
  `GOOGLE_API_KEY` / `OPENAI_API_KEY` / claude_cli и в mock-режиме
  `review_diff.mjs` возвращает `verdict: inconclusive`, **никогда** `pass`.
  Schema enum упорядочен `[inconclusive, pass, fail]` — fallback безопасен.

- **KPI-2 (только diff, не весь файл)**: ревьюер получает на вход
  unified-diff текст, не полные файлы. Находки ссылаются на файлы из diff'а;
  ни одна находка не должна быть про код, отсутствующий в diff'е.

- **KPI-3 (структурированные находки)**: каждая BLOCKING-находка несёт
  `{ category, file, severity, why }`, где `category` ∈ {correctness,
  runtime_env, security, regression, perf_regex, type_error, other},
  `severity` ∈ {blocking, warning}.

- **KPI-4 (blocking → fail, warning → pass)**: вердикт `fail` тогда и только
  тогда, когда есть ≥1 находка с `severity: blocking`. Только warnings →
  `pass` (с surface'ом warnings). Пустой diff → `inconclusive`
  («нечего ревьюить»).

- **KPI-5 (gate в V-1)**: `agent_loop_daemon.mjs` запускает diff-review
  после verifier-pass; hard `fail` блокирует promote, `inconclusive` —
  нет. Поведение симметрично семантическому гейту.

- **KPI-6 (бюджет diff'а)**: при diff'е больше ~24K символов ревьюер
  получает diff с пометкой об усечении (по числу строк), но всегда видит
  список изменённых файлов целиком — чтобы не объявить файл «не тронут»,
  если его кусок вырезан бюджетом.

- **KPI-7 (детерминистическая деградация)**: при пустом diff'е, при
  отсутствии git, при невалидном `--since` ref — выход `inconclusive` с
  понятной причиной, без краха.

# b.diff-review — tasks

## PR1 — ядро + selftest

- [ ] T1: `scripts/review_diff.mjs` — CLI + `export async function reviewDiff({ diff_text, block_id, context })`. Источники diff'а: `--since <ref>`, `--workspace <path>`, `--block <id>`, stdin. LLM-judge через `b.llm-gateway`. Tri-state schema (enum `[inconclusive, pass, fail]`), structured findings, budget-усечение с полным file-inventory. Результат в `atlas/blocks/<id>/diff_review.json`.
- [ ] T2: `tests/review_diff.selftest.mjs` — mock-режим: пустой diff→inconclusive; diff с явным eval/regex → mock возвращает structured; blocking→fail / warning→pass агрегация; budget-усечение сохраняет полный список файлов; library-функция и CLI оба работают.

## PR2 — интеграция в V-1 + nightly

- [ ] T3: Вшить `reviewDiff` в `agent_loop_daemon.mjs` как четвёртый гейт после verifier-pass. Hard `fail` (≥1 blocking) блокирует promote; `inconclusive` не блокирует. Находки в `entry.diff_review_findings`.
- [ ] T4: Регистрация `review_diff.selftest` в `nightly_consolidation.mjs`.
- [ ] T5: `b.acceptance-verifier-loop` или V-1-отчёт показывает diff-review-вердикт рядом с семантическим (визибилити в утреннем отчёте).

## PR3 (future) — расширения

- [ ] T6: Кеш по diff-hash — не пере-ревьюить идентичный diff дважды (экономия токенов в повторных прогонах).
- [ ] T7: Per-category severity-override через operator_profile (например, оператор может понизить `perf_regex` до warning для прототипа).
- [ ] T8: Ревью diff'ов внешних репо (для codebase-harness когда Sima строит продукт в новом репозитории).

_Sources: [mission](blocks/b.diff-review/mission.md) · [kpi](blocks/b.diff-review/kpi.md) · [acceptance](blocks/b.diff-review/acceptance.md) · [tasks](blocks/b.diff-review/tasks.md)_

## b.smoke-sandbox (idea)

# b.smoke-sandbox — mission

Целевой блок для всех e2e/smoke-тестов Атласа. Реальный код продукта на него не ссылается. MCP smoke-сценарии (`scripts/mcp_smoke_e2e.mjs`, future smoke harnesses) пишут сюда mission/tasks/ingestion-queue, чтобы не повреждать содержание реальных блоков (b.ui-control, b.core-sync, b.db, b.agent-orchestrator, b.docs, b.llm-gateway).

Ожидаемый цикл жизни: блок постоянно в статусе `idea`, его tasks/checks log заполняются и затираются smoke-сценариями, что не считается дрейфом — это часть функции блока.

## Layer
testing

## Что должен делать в done-версии
Блок никогда не должен попадать в `done`. Это контейнер для тестов.

## Out of scope
- Любые продуктовые фичи.

# b.smoke-sandbox — KPI

- **KPI-1 (idempotency)**: повторный запуск `mcp_smoke_e2e.mjs` оставляет sandbox в идентичном состоянии (нет накопления мусора в graph.json или других блоках).
- **KPI-2 (isolation)**: ни одно действие smoke-теста не модифицирует другой блок atlas; gate `validate_no_template_placeholders` остаётся зелёным после прогона.
- **KPI-3 (smoke-coverage)**: smoke-тест прокатывает все 21+ MCP-tools хотя бы раз без ошибок.

# b.smoke-sandbox — tasks

- [ ] nightly smoke e2e task

_Sources: [mission](blocks/b.smoke-sandbox/mission.md) · [kpi](blocks/b.smoke-sandbox/kpi.md) · [acceptance](blocks/b.smoke-sandbox/acceptance.md) · [tasks](blocks/b.smoke-sandbox/tasks.md)_

## b.product-auth (idea)

# b.product-auth — mission

Этот блок отвечает за многопользовательскую авторизацию и контроль доступа в системе. Он решает проблему разграничения прав доступа к данным и функциональности для разных пользователей и организаций (multi-tenancy). Это необходимо для обеспечения безопасности данных, соответствия требованиям регуляторов и предоставления гибких возможностей управления доступом. Реализация включает в себя поддержку ролей (RBAC) на уровне наборов данных (dataset), а также единый вход (SSO) через OIDC для упрощения аутентификации и интеграции с другими системами. Без этого блока продукт не может быть безопасно использован несколькими пользователями или организациями.

# b.product-auth — KPI

- < 50ms verify p95
- 0 CVE high
- 99.9% uptime
- < 100ms OIDC login p95
- 99% RBAC accuracy

# b.product-auth — tasks

- [ ] T1: первая задача — заполнить mission.md и acceptance.md.

_Sources: [mission](blocks/b.product-auth/mission.md) · [kpi](blocks/b.product-auth/kpi.md) · [acceptance](blocks/b.product-auth/acceptance.md) · [tasks](blocks/b.product-auth/tasks.md)_

## b.product-ingest (idea)

# b.product-ingest — mission

Принимает события от SDK, валидирует по схеме, гарантирует exactly-once в Warehouse.

# b.product-ingest — KPI

- < 25ms p95 ack
- 50k/s throughput
- 0% дубликатов в Warehouse
- 0% событий, не прошедших валидацию схемы
- Утилизация ресурсов < 70% при пиковой нагрузке

# b.product-ingest — tasks

- [ ] T1: первая задача — заполнить mission.md и acceptance.md.

_Sources: [mission](blocks/b.product-ingest/mission.md) · [kpi](blocks/b.product-ingest/kpi.md) · [acceptance](blocks/b.product-ingest/acceptance.md) · [tasks](blocks/b.product-ingest/tasks.md)_

## b.product-warehouse (idea)

# b.product-warehouse — mission

Хранилище событий `b.product-warehouse` предназначено для хранения и обработки больших объемов данных, поступающих из различных источников в системе. Оно решает задачу эффективного хранения миллиардов строк данных и обеспечения возможности выполнения OLAP-агрегаций для аналитики. Этот блок позволяет быстро получать аналитические срезы данных, необходимые для принятия решений и мониторинга ключевых показателей. Без надежного хранилища событий невозможно эффективно анализировать данные о продукте и принимать обоснованные решения на основе этих данных. Хранилище обеспечивает масштабируемость и производительность, необходимые для работы с большими объемами информации, и является ключевым компонентом для обеспечения аналитических возможностей системы.

# b.product-warehouse — kpi

- Задержка записи данных < 50 мс (p95)
- Доступность хранилища 99.99%
- Успешное выполнение 99.9% заданий резервного копирования
- Среднее время ответа на аналитические запросы < 1 секунды
- Объем хранимых данных соответствует прогнозируемому росту с отклонением не более 5%

# b.product-warehouse — tasks

- [ ] T1: первая задача — заполнить mission.md и acceptance.md.

_Sources: [mission](blocks/b.product-warehouse/mission.md) · [kpi](blocks/b.product-warehouse/kpi.md) · [acceptance](blocks/b.product-warehouse/acceptance.md) · [tasks](blocks/b.product-warehouse/tasks.md)_

## b.product-dashboard (idea)

# b.product-dashboard — mission

Конструктор дашбордов — это основной UI для пользователя, позволяющий ему визуализировать и анализировать данные, извлеченные из различных источников. Он решает проблему сложного доступа к информации, предоставляя интуитивно понятный интерфейс для создания настраиваемых представлений данных. Drag-n-drop функциональность упрощает процесс создания дашбордов, позволяя пользователям быстро добавлять и упорядочивать виджеты. Это позволяет пользователям получать ценные инсайты и принимать обоснованные решения на основе актуальных данных. Без конструктора дашбордов пользователям было бы сложно эффективно использовать данные, собранные системой, что снизило бы ценность продукта в целом. Он также обеспечивает гибкость в настройке отображения данных, позволяя адаптировать дашборды под конкретные потребности и задачи.

# b.product-dashboard — KPI

- < 2s TTI
- < 5min до первого дашборда
- 99% CR для основных сценариев
- < 1% ошибок при создании и редактировании дашбордов
- Среднее время сеанса > 10 минут

# b.product-dashboard — tasks

- [ ] T1: первая задача — заполнить mission.md и acceptance.md.

_Sources: [mission](blocks/b.product-dashboard/mission.md) · [kpi](blocks/b.product-dashboard/kpi.md) · [acceptance](blocks/b.product-dashboard/acceptance.md) · [tasks](blocks/b.product-dashboard/tasks.md)_

## b.product-billing (idea)

# b.product-billing — mission

Этот блок отвечает за управление подписками пользователей, включая установку лимитов на использование ресурсов (например, количество событий или рабочих мест), а также за обработку возвратов средств. Он необходим для монетизации продукта и обеспечения справедливого использования ресурсов. Без этого блока невозможно контролировать доступ к функциям продукта на основе платных подписок, что может привести к финансовым потерям и неэффективному распределению ресурсов. Он решает проблему неконтролируемого доступа к ресурсам и обеспечивает гибкость в настройке тарифных планов.

# b.product-billing — kpi

- 0 потерянных webhook
- Задержка обработки платежей < 1 секунда
- Успешность выставления счетов 99.99%
- Время разрешения проблем с биллингом < 4 часов
- ARPU (Average Revenue Per User) > $X

# b.product-billing — tasks

- [ ] T1: первая задача — заполнить mission.md и acceptance.md.

_Sources: [mission](blocks/b.product-billing/mission.md) · [kpi](blocks/b.product-billing/kpi.md) · [acceptance](blocks/b.product-billing/acceptance.md) · [tasks](blocks/b.product-billing/tasks.md)_

## b.block-1 (archived)

# b.block-1 — mission

Модуль b.block-1 выполняет ключевую логическую функцию в системе, отвечая за [укажите конкретную задачу модуля]. Он решает проблему [опишите проблему, которую решает модуль], обеспечивая [опишите, что модуль предоставляет или делает]. Без этого модуля, [объясните последствия отсутствия модуля]. Его цель - [опишите главную цель модуля]. Он взаимодействует с [перечислите другие модули или компоненты] для [опишите, как модуль взаимодействует с другими частями системы]. Этот модуль необходим для [укажите, для чего необходим модуль].

# b.block-1 — kpi

- KPI-1: Среднее время обработки запроса (latency) должно быть менее 200 мс.
- KPI-2: Процент ошибок при обработке запросов не должен превышать 1%.
- KPI-3: Количество обработанных запросов в секунду (throughput) должно быть не менее 500.
- KPI-4: Успешное выполнение бизнес-задачи (например, создание нового пользователя) должно происходить в 99% случаев.
- KPI-5: Время восстановления после сбоя (MTTR) должно быть менее 5 минут.

# b.block-1 — tasks

- [ ] T1: первая задача — заполнить mission.md и acceptance.md.

_Sources: [mission](blocks/b.block-1/mission.md) · [kpi](blocks/b.block-1/kpi.md) · [acceptance](blocks/b.block-1/acceptance.md) · [tasks](blocks/b.block-1/tasks.md)_

## b.block-2 (archived)

# b.block-2 — mission

Описание модуля Новый модуль. Заполни через детальную панель или через Claude.

## Layer
это тестовый модуль  для проверки системы

# b.block-2 — KPI

- KPI-1: добавь конкретную метрику успеха модуля.

# b.block-2 — tasks

- [ ] T1: первая задача — заполнить mission.md и acceptance.md.

_Sources: [mission](blocks/b.block-2/mission.md) · [kpi](blocks/b.block-2/kpi.md) · [acceptance](blocks/b.block-2/acceptance.md) · [tasks](blocks/b.block-2/tasks.md)_

## b.clarify (review)

# b.clarify — mission

В Sima Atlas четыре арбитра, и все четыре стоят **справа** от контракта,
принимая его за аксиому:

| арбитр | вопрос |
|---|---|
| детерминистический верификатор | прошла ли приёмка? |
| cascade + green-guard | не сломали ли соседей? |
| семантический судья | соответствует ли реализация миссии? |
| diff-review | нет ли бага в самом изменении? |

Ни один не спрашивает того, что на самом деле волнует оператора:
**сказано ли в контракте то, что человек имел в виду.**

Аудит R-8.05 показал дыру предметно: в `atlas_synthesis_api.mjs` девять
функций, и ни одна не возвращает вопрос — все генерируют за человека.
Механизм `ambiguities` в `sima_fill_from_chat.mjs` ловит только технические
сбои извлечения («LLM вернул пусто»), а не смысловую неоднозначность.
В шаблонах контрактов нет маркеров неопределённости. Итог:

```
замысел человека → [ПУСТО] → контракт → [4 арбитра] → реализация
```

`b.clarify` — недостающая левая половина. Исходная посылка оператора:
**ИИ всегда понимает пользователя не так, как тот хотел, — ровно как один
человек понимает другого чуть иначе.** Расхождение неустранимо; устранима
только его невидимость. Модель, заполнившая пробел правдоподобной догадкой,
с канваса неотличима от модели, которая поняла правильно.

Блок делает две вещи и сознательно не делает третью.

**1. Задаёт вопросы, а не пишет контракт.** Читает контракт блока и его
соседей и возвращает вопросы в формате, рассчитанном на человека, который
физически не может уследить за всем:

- настоящий вопросительный оборот, заканчивающийся «?», на который можно
  ответить, прочитав одну строку; ярлык вроде «Матрица приёмки (A3)» —
  невалиден и отбраковывается кодом, а не просьбой в промпте;
- `why_it_matters` — ставка в одном предложении, чтобы отвлечение себя
  оправдывало;
- 2–5 именованных вариантов, у каждого **последствие**, а не пересказ
  названия: человек выбирает исход, а не ярлык;
- рекомендация модели с обоснованием, чтобы «да» был достаточным ответом.

**2. Делает догадки видимыми.** Возвращает `facts_verified` (что уже прочитано
в репозитории — об этом спрашивать нельзя, лишний вопрос тратит внимание) и
`assumptions` (что решено самостоятельно, потому что пробел мелкий).
Записанное допущение — это видимый долг; незаписанное — будущий сюрприз,
потому что снаружи выглядит как знание.

**3. НЕ правит контракт.** Право записи остаётся у человека. Арбитр, который
сам себе задал вопрос и сам себе ответил, не синхронизирует смыслы.

## Порог «спрашивать против предположить»

Спрашивать, только если неоднозначность материально меняет **scope**,
наблюдаемое **поведение**, **совместимость** с соседями или **критерии
приёмки**. Всё мельче — решить самому и записать в `assumptions`.

## Вторая сторона: от человека к модели (R-8.08)

Вопросы закрывают только одно направление: модель показывает человеку, чего
она не поняла. Обратное — человек передаёт модели то, что в условия не
укладывается, — было пустым. Два механизма, оба взяты из того, как оператор
сам передаёт контекст людям:

**Траектория.** Контракт описывал только настоящее: миссию, KPI, приёмку.
Когда приёмке удовлетворяют несколько реализаций, все они зелёные, и выбор
между ними агент делал наугад — там, где этого никто не заметит. Будущее
нельзя записать условиями («я ещё не знаю всех условий»), но можно записать
направлением, и направления достаточно, чтобы выбрать между зелёными
вариантами. Секция «Во что это вырастет» в `mission.md` подаётся агенту как
правило выбора, а не как задача на сейчас. Нет траектории — агент обязан
записать свой выбор как допущение, а не сделать его молча.

**Объявленное понимание.** До первой строки кода агент пишет
`understanding.md`: чем он считает блок (рабочая аналогия — «стандартный
CRUD-ресурс», «фоновая задача с ретраями»), что в scope, что сознательно вне
его, какой вариант выбран, что допущено без вопроса. Это самый дешёвый
детектор расхождения: неверная рамка видна одной строкой до работы, а код,
построенный на ней, честно пройдёт приёмку.

Траекторию пишет оператор. Агент её не выдумывает: куда движется блок —
знание человека, а сочинённая моделью траектория была бы ровно той
правдоподобной догадкой, против которой блок создан.

**Пауза между объявлением и кодом (R-8.09).** Объявление ничего не стоит,
если человек читает его после кода. Поэтому прогон агента двухфазный:
сначала агент только пишет `understanding.md` и останавливается; код он
пишет лишь после «верно» оператора. «Не так» с поправкой возвращает агента
к объявлению, и поправка попадает в его следующий промпт. Подтверждение
привязано к тексту объявления и к версии контракта: изменился любой из
них — рамку надо подтвердить заново. Каждое «верно» и «не так»
записывается — это и есть корпус «где модель понимает оператора не так».
Объявление пишется на языке, на котором оператор написал миссию.

## Во что это вырастет

Сейчас блок работает с одним контрактом за раз и ничего не помнит между
прогонами, кроме двух файлов: `clarifications.md` (что модель не поняла и как
человек поправил) и `understanding.md` (чем агент счёл блок до кода). Со
временем эти файлы по всем блокам становятся корпусом того, **где именно эта
модель систематически понимает этого оператора не так.** Не общие правила
«как понимать людей», а конкретная калибровка пары «оператор — модель».

Из корпуса вырастает предупреждение заранее: повторяющийся рассинхрон
перестаёт задаваться вопросом каждый раз и становится правилом, которое
подставляется до того, как модель ошибётся. Число вопросов на блок падает —
это KPI-5.

Следствие для реализации сейчас: всё, что пишется в эти два файла, должно
оставаться машиночитаемым и привязанным к блоку и дате. Отсюда строка
«Q → A» с датой сессии и фиксированный набор заголовков в `understanding.md`.
Не превращать эти файлы в свободную прозу, даже если так читать приятнее.

## Layer
ai

## Чем это НЕ является

- Не семантический судья: тот читает реализацию и судит соответствие миссии.
  Этот читает контракт и ищет расхождение с замыслом. Разные стороны контракта.
- Не генератор контракта: `fillField`/`expandField` пишут за человека — здесь
  сознательно обратное.
- Не диалоговый агент: один прогон возвращает срез, а не ведёт беседу.
- Не гейт на рамку агента: отсутствующий или устаревший `understanding.md`
  попадает в отчёт, а не валит статус. Гейт без доказанной проблемы — та же
  практика, пережившая свою причину; условие повышения записано в
  `validate_meaning.mjs`.

# b.clarify — KPI

- **KPI-1 (честная деградация)**: доля прогонов без живого провайдера, давших
  `clear`, равна нулю. Сейчас: ✓ — вердикт форсится в `inconclusive` при
  `isMock`, покрыто группой 2 selftest'а.
- **KPI-2 (вопрос отвечаем с одной строки)**: 100% возвращённых вопросов
  заканчиваются «?» и имеют ≥2 варианта. Сейчас: ✓ — `normalizeQuestions`
  отбраковывает остальное кодом, покрыто группами 4–5.
- **KPI-3 (догадки видимы)**: каждый прогон возвращает `assumptions` отдельно
  от `questions`. Сейчас: ✓ — обязательное поле схемы.
- **KPI-4 (маркер не переживает done)**: блоков в статусе `done` с открытым
  `[NEEDS CLARIFICATION]` — ноль. Сейчас: ✓ — гейт в
  `validate_clarifications.mjs`, покрыт группой 10.
- **KPI-5 (стоимость непонимания падает)**: среднее число вопросов на блок
  снижается от прогона к прогону по мере накопления `clarifications.md`.
  Сейчас: не измерено — нужен ряд наблюдений, метрика появится после первых
  живых сессий.
- **KPI-6 (вопросы попадают в цель)**: доля вопросов, на которые оператор
  ответил не «не важно». Сейчас: не измерено — требует накопленного лога
  ответов.
- **KPI-7 (рамка объявлена до кода)**: доля прогонов реализации, которым
  предшествовало подтверждённое объявление. С R-8.09 это 100% по построению
  для всех прогонов, кроме явного `--frame-review=skip`; каждый обход пишется
  в checks.log (`frame_gate skipped`), так что число обходов считается.
- **KPI-8 (рамка ловит расхождение)**: число случаев, когда оператор поправил
  «Treating this as» до того, как код был написан. Источник с R-8.09 —
  события `corrected` в `frame_reviews.jsonl`; `validate_meaning.mjs`
  печатает сумму по атласу каждую ночь. Сейчас: 0 — ещё ни одного живого
  ответа.
  Ноль после месяца живых прогонов — повод не гордиться, а проверить, читает
  ли кто-нибудь эти файлы.
- **KPI-9 (черновик модели расходится с замыслом)**: доля записанных
  черновиков модели («✨ Заполнить», «✏ Переписать», «✨ Развернуть»), которые
  оператор правил до записи. Источник с R-8.13 — строки аудита `by=sima-… edited`
  в checks.log блоков (A15 проверяет подсчёт); `validate_meaning.mjs` печатает
  сумму по атласу каждую ночь. Сейчас: 0 записей с автором — все 36 записей
  сделаны до R-8.13. Высокая доля — не провал модели, а замер того, насколько
  часто она понимает не так; падение доли со временем — цель.

# b.clarify — tasks

## PR1 — протокол вопроса (сделано)
- [x] T1. `clarify_block.mjs`: схема с tri-state `[inconclusive, clear, questions]`, inconclusive первым.
- [x] T2. Порог «спрашивать против предположить» по четырём осям в системном промпте.
- [x] T3. `normalizeQuestions` отбраковывает ярлык-вместо-вопроса и вопрос без выбора кодом, а не просьбой.
- [x] T4. Сортировка вопросов по цене поздней находки (scope → security → behaviour → acceptance).
- [x] T5. `facts_verified` и `assumptions` как обязательные поля схемы.
- [x] T6. Форсирование `inconclusive` при mock-провайдере.

## PR2 — маркеры неопределённости (сделано)
- [x] T7. `findMarkers` / `blockMarkers` — парсинг маркеров неопределённости по файлам контракта. Синтаксис маркера намеренно не приводится здесь дословно: детектор не отличает объявление от цитаты, и пример в собственном контракте блока сработал бы как настоящий открытый вопрос (поймано первым же прогоном валидатора — см. narrative).
- [x] T8. `validate_clarifications.mjs` — done-гейт, review-warning, idea/wip-info.
- [x] T9. `resolveMarker` — замена маркера ответом без остатка противоречивого текста.
- [x] T10. `appendAnswers` — append-only Q→A лог с датой сессии.
- [x] T11. Регистрация валидатора и selftest'а в nightly.

## PR2.5 — направление «человек → модель» (R-8.08, сделано)
- [x] T18. `block_meaning.mjs`: чтение секции траектории из mission.md (русские и английские заголовки), вырезание её из миссии, чтобы промпт не нёс текст дважды.
- [x] T19. Промпт исполняющего агента: секция траектории как правило выбора между зелёными вариантами, а не как задача на сейчас; при отсутствии — требование записать выбор в допущения.
- [x] T20. Step 0 в промпте агента: `understanding.md` с фиксированными заголовками до первой строки кода.
- [x] T21. `clarify_block.mjs`: обязательное поле `operative_frame` — модель называет рамку, в которой читает блок; на mock — `null`, а не выдуманная рамка.
- [x] T22. `validate_meaning.mjs` — отчёт с условиями повышения до гейта и снятия; регистрация в nightly.
- [x] T23. Траектория для самого b.clarify. Для остальных блоков — нет: куда движется блок, знает оператор, а выдуманная агентом траектория была бы ровно тем, против чего блок создан.

## PR2.6 — пауза между объявлением и кодом (R-8.09, сделано)
- [x] T26. `frameGate`: состояние выводится из журнала `frame_reviews.jsonl` и файлов на каждый вызов — none / awaiting / confirmed / corrected / stale. Подтверждение привязано к тексту объявления и отпечатку контракта; галочки в acceptance.md отпечаток не меняют.
- [x] T27. `run_block_implementation.mjs` двухфазный по умолчанию: фаза объявления (только understanding.md, проверка, что агент ничего больше не тронул), ожидание (агент не запускается), фаза реализации (рамка как данность, переписывать нельзя). `--frame-review=skip` — старый однофазный режим, пишется в checks.log.
- [x] T28. Поправка оператора попадает в промпт следующего объявления дословно, вместе с рамкой, которую она поправляет.
- [x] T29. Объявление на языке миссии (`operatorLanguage`, `ATLAS_OPERATOR_LANG`).
- [x] T30. Демон: блок, ждущий человека, — `awaiting-frame`, без верификатора, без продвижения, не провал; `--frame-review skip` для полностью автономной ночи.
- [x] T31. Панель «Обзор»: «✓ Верно — писать код», «✎ Не так» с полем поправки, «подтвердить, не запуская»; состояния шлюза словами; обновление раз в 5 с.
- [x] T32. `/runs/start` не запускает агента, пока рамка ждёт ответа, и говорит об этом; кнопка «Отправить агенту» передаёт client.

## PR2.7 — из OpenSpec и Spec Kit (R-8.12, сделано)
- [x] T34. Снимки контракта при объявлении и ответе оператора (по хэшу содержимого) и разница по единицам смысла: A1…, KPI-1…, разделы миссии.
- [x] T35. Разница на «Обзоре», когда рамка устарела, и в промпте переобъявления.
- [x] T36. `contract_lint.mjs`: проверка формулировок без LLM; отчёт в nightly; секция «Формулировка контракта» и строка в Implementation Status.

## PR2.8 — главное из OpenSpec: дельта до применения (R-8.13, сделано)
- [x] T37. `contract_draft_review.mjs`: разбор черновика контрактного файла до записи — разница по единицам смысла и риски (удалено требование, изменилось число или порог, «переписать» добавило требование, черновик не про этот продукт). Без LLM, запись не блокирует.
- [x] T38. Окно правки контракта показывает «Что изменит запись» до кнопки; кнопка называет удаление («💾 Записать — удаляет N»). Разбирается ровно тот текст, который будет записан.
- [x] T39. Автор записанного текста — в строке аудита (`by=manual`, `by=sima-rewrite provider=… model=… edited`); KPI-9 считается из этих строк каждую ночь.
- [x] T40. Ручная правка миссии больше не теряет раздел «## Layer» и всё ниже него (раньше молча удаляла при каждом сохранении).

## PR3 — канвас (не начато)
- [ ] T12. Подсветка блока с открытыми маркерами на графе.
- [ ] T13. Панель вопросов: вариант + последствие, ответ одним кликом.
- [x] T14. Вторая полоса здоровья блока — «качество формулировки» отдельно от «состояния приёмки» (R-8.12: строка «Формулировка контракта» + секция на «Обзоре»).
- [ ] T15. Отображение `assumptions` как видимого долга на карточке блока.
- [x] T24. Рамка агента на панели «Обзор» блока — оператор видит «Treating this as», допущения, устаревание и траекторию, не открывая файл. Данные разбирает сервер той же функцией, что и ночной отчёт; канвас только рисует.
- [x] T25. Метка на самом узле графа (R-8.10): ⏸ ждёт вашего ответа, ⟳ контракт изменился, ✎ поправлено и не переобъявлено, ◐ объявление неполное. «Не объявлено» и «подтверждено» метки не дают — иначе она стояла бы на каждом блоке. Данные — из построителя данных канваса через frameGate.
- [x] T33. Кнопка «✎ Задать траекторию» на «Обзоре» (R-8.10): секция «## Во что это вырастет» пишется в mission.md через единственного писателя файлов блока (снимок истории, etag, строка аудита); пустой текст убирает секцию. Изменение миссии честно переводит подтверждённую рамку в «устарело».

## PR4 — измерение (не начато)
- [ ] T16. KPI-5: ряд «вопросов на блок» по времени из `clarifications.md`.
- [ ] T17. KPI-6: доля вопросов, получивших содержательный ответ.

_Sources: [mission](blocks/b.clarify/mission.md) · [kpi](blocks/b.clarify/kpi.md) · [acceptance](blocks/b.clarify/acceptance.md) · [tasks](blocks/b.clarify/tasks.md)_


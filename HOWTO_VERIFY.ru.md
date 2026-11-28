# Sima Atlas — как проверить, что всё работает

Этот файл — единая точка входа для проверки PR1–PR4 на свежем клоне.

> **Windows / PowerShell users**: команды macOS/Linux (`open`, `head`, `tail`, `cat *.json | head`, `SIMA_BLOCK_ID=… node …`) в PowerShell не работают. Соответствия — в секции 13 ниже.

## ⚠ Если падает на LLM — диагностика одной командой

```bash
node scripts/llm_check.mjs
```

Покажет: какие ключи в env, какой провайдер выбран, делает ping и сообщает причину сбоя (401 = плохой ключ, 400 = плохой Google ключ, 429 = квота).
Exit 0 — live-провайдер ответил. Exit 2 — fallback на mock (значит ключи не работают).

## 0. Подготовка

```bash
git clone https://github.com/neskuchny/sima_atlas.git
cd sima_atlas
git checkout claude/visual-component-system-N2W07
node --version   # должно быть >= 18 (нужен встроенный fetch)
```

Для PR3 live-режима LLM (опционально):

```bash
cat > .env <<EOF
ANTHROPIC_API_KEY=sk-ant-...
# или
GOOGLE_API_KEY=...
LLM_DEFAULT_PROVIDER=anthropic   # или google
LLM_MAX_USD_PER_RUN=0.05
EOF
```

Без `.env` всё работает через mock-провайдер с детерминированными фикстурами в `tests/llm_mocks/`.

---

## 1. Один shot — гонка всего pipeline

```bash
node scripts/nightly_consolidation.mjs
```

Ожидается финальная строка `Summary: PASS (23/23)`. Полный отчёт — в `atlas/nightly_report.md`.

23 проверки: ingestion queue, контракты блоков, нет шаблонов, реестр файлов, контракты зависимостей, ассерты приёмки, atlas selftest, layered bootstrap, llm gateway selftest, llm extraction eval, simulate conversation branches, validate cursor hooks, cursor hooks actions, sync context packs, agent parity, parity matrix, generate wiki/tz/roadmap, mcp smoke e2e, intelligence health.

---

## 2. Проверить визуальную схему (ТЗ: «многослойная карта продукта»)

```bash
# Регенерируем bootstrap из atlas/graph.json
node scripts/generate_atlas_bootstrap_js.mjs
# Затем открываем UI в браузере
open "frontend/Сима - универсальный конструктор.html"  # macOS
# или
xdg-open "frontend/Сима - универсальный конструктор.html"  # Linux
```

Что должно быть видно:
- В табах сверху — проект **Sima Atlas** (а не только мок-проекты sima/book/idea).
- На layer-2 (Архитектура) канвас рисует **6 горизонтальных полос** (front / logic / ai / data / content / testing).
- В каждой полосе свой блок: b.ui-control (front), b.core-sync (logic), b.agent-orchestrator + b.llm-gateway (ai), b.db (data), b.docs (content), b.smoke-sandbox (testing).
- Inspector справа показывает реальные mission/kpi/acceptance.
- Кнопки lifecycle (Implement / Review / Done / Rollback / Broken / Mark dead) активны.

Headless-проверка (без браузера):

```bash
node tests/atlas_bootstrap.smoke.mjs
# atlas_bootstrap smoke: OK (layers=6, blocks=7, links=7)
```

---

## 3. Проверить wiki + roadmap (ТЗ: «авто-документация продукта»)

```bash
node scripts/generate_wiki.mjs
node scripts/render_wiki_html.mjs
node scripts/rebuild_atlas_roadmap.mjs

# Открываем wiki — должен содержать Mermaid-диаграмму графа
open atlas/wiki.html

cat atlas/roadmap.md  # топосорт по depends_on (Level 0 → Level N)
cat atlas/WIKI.md     # секции по слоям + детальные блоки
```

---

## 4. Проверить sync-валидаторы (ТЗ: «проверка, что синхронизировано»)

```bash
node scripts/validate_block_contracts.mjs           # все блоки имеют mission/kpi/acceptance/tasks/checks
node scripts/validate_no_template_placeholders.mjs  # нет «Ключевая цель блока…», «Автосоздано…» (PR1)
node scripts/validate_files_registry.mjs            # все [alive] файлы в files.md существуют (PR2)
node scripts/validate_dependency_contracts.mjs      # depends_on/provides консистентны
node scripts/validate_acceptance_assertions.mjs     # для review/done есть acceptance trace
node scripts/validate_cursor_hooks.mjs              # PR4: hooks.json — валидный Cursor format
```

Каждая команда должна заканчиваться `OK` и exit 0.

---

## 5. Проверить LLM extraction (ТЗ: «авто-блоки из диалога»)

```bash
# Self-test gateway: схема, fallback, trace-write
node tests/llm_gateway.selftest.mjs
# llm_gateway.selftest: OK (4 cases)

# Golden eval на 5 эталонных диалогах
node tests/llm_extraction.eval.mjs
# llm_extraction.eval: OK — avg 1.00 on 5 cases (target 0.70)

# Smoke на conversation_branches: создаёт новый блок и защищает существующий
node scripts/simulate_conversation_branches.mjs
# 6 PASS-строк + simulate_conversation_branches: OK (state restored)

# Ручной тест: подать произвольный диалог
echo '{"text":"Делаем блок b.search на слое logic — полнотекстовый поиск через Postgres FTS, зависит от b.db"}' > /tmp/dialog.json
node scripts/analyze_conversation_to_atlas.mjs /tmp/dialog.json
# semantic_ingestion: applied 1 blocks (new=1, updated=0, provider=mock)

# Посмотреть trace LLM-вызова
ls atlas/llm_traces/
cat atlas/llm_traces/*.json | head -30
```

Если есть `ANTHROPIC_API_KEY` в `.env` — gateway автоматически уйдёт на Claude и trace покажет `provider: anthropic`.

---

## 6. Проверить Cursor hooks actions (ТЗ: «реальное наблюдение за работой агентов»)

```bash
# 19 случаев: три hook-actions (observe / guard / inject) из терминала и так, как их запускает Cursor, валидатор, генератор
node tests/cursor_hooks_actions.test.mjs
# cursor_hooks_actions.test: OK (19 cases)
```

Ручные проверки:

```bash
# 6.1. observe_file_edit маппит файл → блок
node scripts/observe_file_edit.mjs "frontend/app_v2.jsx"
# observe_file_edit: frontend/app_v2.jsx → b.ui-control
tail -1 atlas/blocks/b.ui-control/checks.log
# 2026-... cursor_edit pass frontend/app_v2.jsx :: ...

# 6.2. guard блокирует pip install
node scripts/guard_against_drift.mjs "pip install neo4j"
# ✗ guard_against_drift: drift_blocked: ...
echo "exit=$?"   # ожидаем 1

# 6.3. guard пропускает npm install
node scripts/guard_against_drift.mjs "npm install react"
# guard_against_drift: OK — "npm install react"
echo "exit=$?"   # ожидаем 0

# 6.4. guard блокирует yarn add vue (substring rule)
node scripts/guard_against_drift.mjs "yarn add vue"
# ✗ guard_against_drift: drift_blocked: ...
echo "exit=$?"   # 1

# 6.5. inject_context_pack для конкретного блока
SIMA_BLOCK_ID=b.docs node scripts/inject_context_pack.mjs | head -30
# Markdown: project, rules, tech_stack, block.mission, kpi, acceptance, depends_on, provides, files

# 6.6. inject_context_pack автодетект блока из промпта
node scripts/inject_context_pack.mjs "продолжи b.core-sync, добавь stack-mismatch detector" | head -5
# <!-- block: b.core-sync -->

# 6.7. так, как их запускает Cursor (R-8.21): событие — JSON на входе, ответ — JSON или ничего
echo '{"hook_event_name":"beforeShellExecution","command":"pip install neo4j"}' | node scripts/guard_against_drift.mjs --hook=beforeShellExecution
# {"permission":"deny","user_message":"Sima: «pip install neo4j» contradicts …","agent_message":"…"}
echo '{"hook_event_name":"beforeShellExecution","command":"npm install react"}' | node scripts/guard_against_drift.mjs --hook=beforeShellExecution
# (ничего — возражений нет; решает собственное одобрение пользователя)
echo '{"hook_event_name":"sessionStart","session_id":"x"}' | node scripts/inject_context_pack.mjs --hook=sessionStart | head -c 120
# {"additional_context":"<!-- ATLAS CONTEXT — …
```

---

## 7. Проверить MCP-сервер (ТЗ: «один контекст для всех агентов»)

```bash
# Smoke MCP через stdio
node scripts/mcp_smoke_e2e.mjs
# mcp_smoke_e2e: OK

# Список tools (через JSON-RPC stdin/stdout)
echo '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}' | node scripts/mcp_atlas_server.mjs | head -1 | python3 -m json.tool | head -30
```

В Cursor подключить через `.cursor/mcp.json` — это уже сделано:

```bash
cat .cursor/mcp.json
# { "mcpServers": { "sima-atlas": { "command": "node", "args": ["scripts/mcp_atlas_server.mjs"], "cwd": "." } } }
```

После перезапуска Cursor в нём появятся tools: `read_block`, `list_dependencies`, `update_block`, `sync_check`, `build_context_pack`, `ingest_chat_distillate`, `enqueue_ingestion`, и т.д.

---

## 8. Проверить .cursor/hooks.json (ТЗ: «agents видят продукт одинаково»)

```bash
node scripts/validate_cursor_hooks.mjs
# cursor hooks validation: OK (10 events, 14 commands)

cat .cursor/hooks.json
```

Должен быть формат `{ version: 1, hooks: { event: [{command, timeout, matcher?}] } }` только с задокументированными событиями и ключами; каждая наша команда называет своё событие (`--hook=` / `--cursor=`) и совпадает с тем, что пишет `scripts/generate_cursor_hooks.mjs` (R-8.21).

---

## 9. Сводка статусов блоков

```bash
node -e "
const g = JSON.parse(require('fs').readFileSync('atlas/graph.json','utf8'));
for (const b of g.blocks) {
  console.log(b.status.padEnd(7), b.layer.padEnd(8), b.id.padEnd(24), '—', b.title);
}
"
```

Ожидается:
```
review  ai       b.agent-orchestrator     — Agent Orchestrator
wip     logic    b.core-sync              — Sync Engine
idea    data     b.db                     — Atlas Database
wip     content  b.docs                   — Docs Builder
review  ai       b.llm-gateway            — LLM Gateway
idea    testing  b.smoke-sandbox          — Smoke Sandbox (test target)
wip     front    b.ui-control             — UI Control Plane
```

(Любой блок в `done` без честного acceptance evidence — это баг, см. `validate_acceptance_assertions.mjs`.)

---

## 10. Тропы дальнейшей работы

| Хочу | Команда |
|---|---|
| Создать новый блок из CLI | `node scripts/manage_block.mjs create b.foo "Foo"` |
| Сменить статус блока | `node scripts/advance_block_state.mjs b.foo wip` |
| Собрать context-pack для блока (для отдачи в Claude/Cursor) | `node scripts/build_context_pack.mjs b.foo` (output → `atlas/context_packs/b.foo.json`) |
| Извлечь блоки из диалога | `node scripts/analyze_conversation_to_atlas.mjs <path/to/dialog.json>` |
| Ночная пересборка всего | `node scripts/nightly_consolidation.mjs` |
| Открыть актуальную wiki | open `atlas/wiki.html` |

---

## 11. Что должно НЕ работать (правильно блокироваться)

```bash
# Шаблонная mission в любом блоке → fail
echo "# b.test — mission

Ключевая цель блока и его значение для устранения рассинхрона." > /tmp/sample.md
# (mock — реально это произошло бы на любой попытке записи через MCP)
node scripts/validate_no_template_placeholders.mjs
# Ловит «Ключевая цель блока» → exit 1

# Удалённый alive-файл в files.md
git mv "frontend/app_v2.jsx" "frontend/_app_v2.jsx.bak"
node scripts/validate_files_registry.mjs
# Files registry validation FAILED:
#  ✗ b.ui-control: alive file missing → frontend/app_v2.jsx
git mv "frontend/_app_v2.jsx.bak" "frontend/app_v2.jsx"   # восстановить

# Запрещённая команда → блокируется guard'ом
node scripts/guard_against_drift.mjs "pip install neo4j"
# ✗ guard_against_drift: drift_blocked
```

---

## 13. Windows / PowerShell соответствия

| Linux / macOS | Windows PowerShell |
|---|---|
| `open file.html` | `start file.html` или `Invoke-Item file.html` |
| `xdg-open file.html` | `start file.html` |
| `cat file` | `Get-Content file` |
| `head -30 file` | `Get-Content file -TotalCount 30` |
| `tail -1 file` | `Get-Content file -Tail 1` |
| `cat *.json | head` | `Get-ChildItem *.json | Select-Object -First 1 | Get-Content` |
| `SIMA_BLOCK_ID=b.docs node script.mjs` | `$env:SIMA_BLOCK_ID="b.docs"; node script.mjs` |
| `LLM_DEFAULT_PROVIDER=google node …` | `$env:LLM_DEFAULT_PROVIDER="google"; node …` |
| `echo '{"text":"…"}' > /tmp/d.json` | **избегайте** — `echo >` в PowerShell пишет UTF-16 BOM. Используйте `--text` вместо файла (см. ниже) |

### Открыть UI на Windows

```powershell
# Из корня репо запустить простой http-сервер:
python -m http.server 8080

# Затем в браузере открыть:
#   http://localhost:8080/                              ← редирект на UI
#   http://localhost:8080/Sima%20%28Remix%29/index.html ← напрямую
#   http://localhost:8080/atlas/wiki.html               ← Mermaid wiki
```

В корне репо лежит `index.html`-редирект, в `frontend/index.html` — ASCII-алиас оригинального файла с кириллическим именем (Python http.server плохо отдаёт URL-encoded UTF-8 пути).

### Передать диалог analyze без temp-файла

`echo > /tmp/d.json` в PowerShell записывает **UTF-16 BOM** — JSON.parse сходит с ума на первом байте. Поэтому скрипт принимает inline:

```powershell
node scripts/analyze_conversation_to_atlas.mjs --text "Делаем блок b.search на logic — Postgres FTS, зависит от b.db"

# Или через stdin:
'{"text":"…"}' | node scripts/analyze_conversation_to_atlas.mjs --stdin
```

### Включить live-LLM на Windows

Создать `.env` в корне репо (UTF-8 без BOM, любая редакторша справится):

```env
ANTHROPIC_API_KEY=sk-ant-...
GOOGLE_API_KEY=AIza...
LLM_DEFAULT_PROVIDER=anthropic
LLM_MAX_USD_PER_RUN=0.05
```

⚠ **Важно**: после значения **не пиши inline-комменты с `#`**. Например, **так нельзя**:

```env
LLM_DEFAULT_PROVIDER=google   # или anthropic
```

В PR4.2 парсер уже умеет такие строки чинить (обрезает всё после `#` если значение не в кавычках), но более ранние версии превращали значение в `'google   # или anthropic'` и игнорировали pin. Если сомневаешься — запусти `node scripts/llm_check.mjs` и убедись, что в выводе `LLM_DEFAULT_PROVIDER : "google"` без хвоста.

Если хочешь использовать **только** Google и не давать gateway лезть в Anthropic — поставь `LLM_DEFAULT_PROVIDER=google` (gateway не будет cascade'ить на anthropic, даже если ANTHROPIC_API_KEY тоже задан).

Проверить:
```powershell
node scripts/llm_check.mjs
```

Если exit code = 2 — gateway упал на mock. Внимательно прочитай attempts: 401 → плохой Anthropic ключ, 400 «API key not valid» → плохой Google ключ.

---

## 14. Reset / откат

Если по ходу проверки что-то изменилось (smoke добавил блок и т.п.):

```bash
git status
git checkout -- atlas/ "frontend/atlas_bootstrap.js"
git clean -fd atlas/llm_traces/ atlas/process_runs/
```

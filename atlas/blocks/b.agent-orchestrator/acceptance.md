# b.agent-orchestrator — acceptance

Acceptance gate для перехода `review → done`. Каждый пункт привязан к конкретному scenario flow и подтверждается через nightly или ручной live-test.

- [x] **A1 (hooks logic).** `.cursor/hooks.json` валиден и следует протоколу Cursor (`validate_cursor_hooks.mjs` OK): только события и ключи, которые Cursor документирует; каждый наш скрипт запускается в режиме хука для своего события (`--hook=` / `--cursor=`), ни на одном нашем нет failClosed; наши записи — ровно то, что пишет `generate_cursor_hooks.mjs` (R-8.21: 10 событий, 14 команд). UI sync ↔ MCP идёт через единый формат.
```yaml
evidence_kind: exit_code
evidence_spec:
  cmd: node scripts/validate_cursor_hooks.mjs
  expect_in_stdout: "OK"
```
- [x] **A2 (afterFileEdit flow).** При правке `frontend/atlas_design/panels.jsx` `observe_file_edit.mjs` находит owner-блок через `files.md` reverse-mapping и пишет `cursor_edit pass` в `b.ui-control/checks.log` — и с пути из командной строки, и с абсолютного пути, который Cursor присылает в JSON на вход (R-8.21: наблюдение помечено `via: cursor`). Зависимость на `files.md` атласа подтверждена `cursor_hooks_actions.test`.
```yaml
evidence_kind: selftest_run
evidence_spec:
  cmd: node tests/cursor_hooks_actions.test.mjs
  expect_in_stdout: "OK"
```
- [x] **A3 (drift guard scenario).** Команда `pip install neo4j` отклоняется — из терминала exit 1, как хук Cursor ответ `{"permission":"deny"}` с тем, как её разрешить, и выход 0 (Cursor не считает exit 1 отказом), — и пишет `drift_guard fail` в `b.agent-orchestrator/checks.log` + `atlas/transitions.log`. `npm install react` пропускается: хук молчит, и решает собственное одобрение пользователя — хук никогда не разрешает команду за человека. Test 4–7 и 10–12 в `cursor_hooks_actions.test`.
```yaml
evidence_kind: selftest_run
evidence_spec:
  cmd: node tests/cursor_hooks_actions.test.mjs
  expect_in_stdout: "19 cases"
```
- [x] **A4 (inject_context_pack flow).** `inject_context_pack.mjs` собирает project + rules + tech_stack + block-mission/kpi/acceptance/depends/files на запрос с `SIMA_BLOCK_ID` или с автодетектом блока из текста промпта. Как хук Cursor (R-8.21) — на `sessionStart` отдаёт контекст проекта в `additional_context`: это единственный способ хука дать чату контекст (`beforeSubmitPrompt` отвечает только `{"continue":true}`). UI sync ↔ context-pack стабилен. Test 8–9 и 14–15 в `cursor_hooks_actions.test`.
```yaml
evidence_kind: selftest_run
evidence_spec:
  cmd: node tests/cursor_hooks_actions.test.mjs
  expect_in_stdout: "OK"
```
- [ ] **A5 (live Cursor flow).** В реальной IDE открыт репо, hook `beforeShellExecution` блокирует `pip install` без необходимости запуска CLI вручную. Live-проверка после первого визуального теста (PR4.5). Headless эквивалент запускает команды `.cursor/hooks.json` так, как их запускает Cursor (через shell из корня проекта, событие — JSON на входе), и сводит их ответы, как Cursor (любой `deny` побеждает): validate_cursor_hooks → beforeShellExecution → afterFileEdit → sessionStart → cursor_hooks_actions.test. До R-8.21 он подавал скриптам придуманные переменные окружения, которых настоящий Cursor не выставляет.
```yaml
evidence_kind: selftest_run
evidence_spec:
  cmd: node tests/cursor_live.headless.smoke.mjs
  expect_in_stdout: "OK"
```
- [ ] **A6 (Claude Code adapter).** MCP tool `run_block_implementation(block_id)` запускает `claude --print --add-dir atlas/blocks/<id>` и возвращает summary, привязанное к этому блоку (PR4.5).
- [ ] **A7 (parity scenario).** `validate_agent_parity.mjs` сравнивает реальный context-pack JSON Cursor (через MCP) с context-pack Claude (через CLI flag) — diff должен быть пустой. Сейчас валидатор есть, но diff формальный (PR4.5).
```yaml
evidence_kind: exit_code
evidence_spec:
  cmd: node scripts/validate_agent_parity.mjs
  expect_in_stdout: "OK"
```

- [x] **A8 (frame gate, R-8.09).** Прогон двухфазный: без подтверждённой рамки агент только объявляет понимание и останавливается; пока объявление ждёт человека, агент не запускается вовсе (ни из CLI, ни из `/runs/start`); код пишется только в подтверждённой рамке; поправка оператора доходит до агента дословно; автономный цикл не продвигает и не «проваливает» блок после прогона, который только объявил. Проверяется настоящими прогонами на одноразовом клиенте.
```yaml
evidence_kind: selftest_run
evidence_spec:
  cmd: node tests/frame_gate_flow.selftest.mjs
  expect_in_stdout: "OK"
```

- [x] **A9 (loop budget, R-8.10).** Бюджет автономного цикла считает только то, что потратил этот цикл (трассы с момента его старта), а не суточный итог всего репозитория: чужая работа не может остановить цикл «по бюджету» до первого блока.
```yaml
evidence_kind: selftest_run
evidence_spec:
  cmd: node tests/agent_loop_budget.selftest.mjs
  expect_in_stdout: "OK"
```

- [x] **A10 (agents on the map, R-8.20, R-8.21, R-8.22).** Агент сам сообщает карте, что он делает, и не мешает работе: хуки Claude Code, Cursor и Codex пишут строку на событие (вид работы и файл в репозитории — без текста запроса, команды, содержимого файлов и вывода команд) и выходят с 0 при любом входе; состояние собирается правильно в любом порядке событий; ждущий разрешения агент виден как «ждёт вас», пока инструмент не выполнится. Cursor (R-8.21): каждое событие получает ответ, который нужен Cursor, — «allow» только на чтение файла, на команду никогда; итог теста — только по коду выхода; целый чат через команды настоящего `.cursor/hooks.json` появляется на карте как Cursor; большое событие (длинный вывод тестов) не теряется. Codex (R-8.22): хук не печатает ничего; простая команда чтения файла репозитория — «читает этот файл», apply_patch — правка файлов из его заголовков; итог теста — только по коду выхода из записи сессии, по id вызова; «ждёт вас» на запросе разрешения, «остановлен вами» на прерывании; целая сессия через команды настоящего `.codex/hooks.json` появляется на карте как Codex.
```yaml
evidence_kind: selftest_run
evidence_spec:
  cmd: node tests/agents_live.selftest.mjs
  expect_in_stdout: "OK [(]9 groups[)]"
```

## Что считается NOT acceptance
- Существование файлов `.cursor/hooks.json` или MCP-сервера.
- Факт того, что MCP-сервер запускается.

## Зависимости
- `b.agent-orchestrator` depends_on: b.db, b.core-sync, b.llm-gateway.
- Этот блок sync с `b.ui-control` через единый context-pack JSON.

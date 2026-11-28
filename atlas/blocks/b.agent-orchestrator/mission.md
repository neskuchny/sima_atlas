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

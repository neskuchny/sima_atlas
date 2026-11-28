# b.agent-orchestrator — files

- scripts/mcp_atlas_server.mjs [alive] (21+ tools over JSON-RPC stdio)
- scripts/atlas_api_server.mjs [alive] (HTTP facade for orchestration; R-8.08: GET /atlas/blocks/<id>/meaning — blockMeaningSummary from b.clarify, served verbatim to the canvas; R-8.09: POST /atlas/frame-review — the operator's «right»/«wrong» from the canvas, optionally starting the next phase; R-8.10: GET /llm/provider (cached 60 s), POST /atlas/blocks/trajectory, /atlas/state?client=)
- scripts/generate_cursor_hooks.mjs [alive] (PR4: emits valid Cursor format with real action scripts; R-8.21: documented keys only, every command names its event (--hook= / --cursor=), the hooks you added yourself are kept)
- scripts/validate_cursor_hooks.mjs [alive] (PR4: gate; fails if hooks.json has wrong shape or missing scripts; R-8.21: documented events and keys, our scripts in hook mode for their own event, no failClosed on ours, ours exactly as the generator writes them; --json for the canvas topbar)
- scripts/observe_file_edit.mjs [alive] (PR4: afterFileEdit action — files.md → block reverse-map; R-8.21: the path from Cursor's JSON on stdin, the observation marked via cursor / env / cli, git without a shell)
- scripts/guard_against_drift.mjs [alive] (PR4: beforeShellExecution action — tech_stack.md guard; R-8.21: as a Cursor hook refuses in JSON «deny» with how to allow it, says nothing otherwise)
- scripts/inject_context_pack.mjs [alive] (PR4: block-scoped context; R-8.21: as a Cursor hook on sessionStart — the project's context as additional_context)
- tests/cursor_hooks_actions.test.mjs [alive] (PR4: the three actions from a terminal; R-8.21: 19 cases — also as Cursor runs them, the validator and the generator)
- scripts/run_block_implementation.mjs [alive] (PR4.5: build prompt + invoke claude/codex/cursor CLI; R-8.09: two-phase by default through the frame gate — declare → operator confirms → implement; --phase=, --frame-review=skip)
- scripts/atlas_runs_api.mjs [alive] (async run start for the canvas + run/acceptance read helpers; R-8.09: does not spawn while the frame awaits the operator. Was unowned until R-8.09)
- tests/agent_loop_budget.selftest.mjs [alive] (R-8.10: the loop's budget counts only traces written since the loop started — token_economics --since)
- tests/frame_gate_flow.selftest.mjs [alive] (R-8.09: 3 groups — the real two-phase run through every gate state + startRunAsync, the canvas routes vs the library, the autonomous loop on an unconfirmed frame)
- scripts/agent_loop_daemon.mjs [alive] (V-1 autonomous loop; R-8.09: blocks awaiting the operator's frame answer are reported as awaiting-frame — not verified, promoted or counted as failures. Was unowned until R-8.09)
- tests/agent_parity_real.smoke.mjs [alive] (PR4.5: real MCP pack ≡ Claude --add-dir disk parity)
- scripts/generate_agent_contracts.mjs [alive] (writes AGENTS.md / CLAUDE.md)
- scripts/build_context_pack.mjs [alive]
- scripts/sync_context_packs.mjs [alive] (R-8.14: пересобирает context pack каждого блока — то, что агент читает перед работой: по одному запуску build_context_pack.mjs на блок)
- scripts/finalize_cursor_iteration.mjs [alive] (R-8.14: закрывает итерацию работы агента: раскладывает транскрипт по памяти блока, если он дан, затем прогоняет процесс блока, nightly, вики и ТЗ и пишет отчёт)
- scripts/run_block_process.mjs [alive] (R-8.14: процесс блока по имени: собирает context pack и, если в имени есть sync или audit, запускает сверку контрактов и аудит готовности; отчёт пишет в atlas/process_runs/)
- scripts/pipeline_step.mjs [alive] (R-8.14: один шаг конвейера для блока: переводит статус через advance_block_state.mjs, затем гоняет сверку, проверки контрактов, зависимостей и приёмки и пересобирает дорожную карту. Сейчас его никто не вызывает)
- scripts/auto_sync_iteration.mjs [alive] (regex-only flow; will be replaced after PR3 wiring)
- scripts/analyze_conversation_to_atlas.mjs [alive] (PR3: replaced regex with extractBlockSchema via b.llm-gateway)
- scripts/simulate_conversation_branches.mjs [alive] (PR3: rewritten as smoke for the LLM extraction + safe-upsert flow)
- .cursor/hooks.json [alive] (R-8.21: written by generate_cursor_hooks.mjs — 10 Cursor events, 14 commands: context at sessionStart, the drift guard, the edit log, intelligence_health at sessionEnd, the chat on the map)
- .cursor/mcp.json [alive]
- AGENTS.md [alive]
- CLAUDE.md [alive]
- scripts/run_state.mjs [alive] (PR-7 Symphony-inspired FSM; runs are tracked in atlas/run_state/<run_id>.json)
- tests/run_state.selftest.mjs [alive] (PR-7; 8 test groups)
- scripts/agent_workspace.mjs [alive] (PR-8 sandboxed workspaces under ~/.atlas_workspaces/)
- tests/agent_workspace.selftest.mjs [alive] (PR-8; 7 test groups)

## R-8.10 — previously unowned

These files had no owner in any files.md, so the code-graph check never saw their imports.
- scripts/atlas_synthesis_api.mjs [alive] (LLM «fill / suggest / decompose» helpers served by the HTTP facade)
- scripts/architecture_decisions_api.mjs [alive] (project-level architecture decisions injected into agent prompts)
- scripts/sima_fill_from_chat.mjs [alive] (conversation → block proposals (uses the synthesis helpers, so it lives here, not with ingestion in b.db: b.db → orchestrator would be a cycle))
- scripts/sima_watch_chats.mjs [alive] (scanner for fresh chat transcripts → sima_fill_from_chat)
- scripts/chat_sources/_shared.mjs [alive]
- scripts/chat_sources/claude.mjs [alive]
- scripts/chat_sources/codex.mjs [alive]
- scripts/chat_sources/cursor.mjs [alive]
- scripts/distill_run_log.mjs [alive] (post-run: atomic decisions → decisions.log)
- scripts/reflect_after_run.mjs [alive] (post-run: short lesson → patterns.md)
- scripts/summarize_block_code.mjs [alive] (post-run: code_summary.md)
- scripts/cleanup_block_memory.mjs [alive] (post-run: keeps decisions.log / patterns.md bounded)
- scripts/scan_run_for_drift.mjs [alive] (post-run: content drift against dont_use / always_use)
- scripts/screenshot_block.mjs [alive] (block screenshots for the /atlas/blocks/<id>/screenshot route of the HTTP facade)
- scripts/run_playwright_guarded.mjs [alive] (Playwright launcher used by screenshot_block)
- tests/atlas_synthesis_api.selftest.mjs [alive]
- tests/atlas_runs_api.selftest.mjs [alive]
- tests/cleanup_block_memory.selftest.mjs [alive]
- tests/codex_source.selftest.mjs [alive]
- tests/cursor_source.selftest.mjs [alive]
- tests/sima_watch_chats.selftest.mjs [alive]
- tests/chat_fill_accept.selftest.mjs [alive]
- tests/cursor_live.headless.smoke.mjs [alive] ((A5 evidence); R-8.21: runs the commands of .cursor/hooks.json the way Cursor does — through a shell, from the project root, the event as JSON on stdin — and merges their answers)
- atlas/blocks/b.agent-orchestrator/calls.md [alive] (R-8.15: что блок вызывает во время работы — запускает процессом или по HTTP; не порядок сборки, поэтому может идти «вверх»)

## R-8.16 — данные агентов и сервера

- atlas/activity_log.jsonl [alive] (лента действий — дописывает сервер)
- atlas/architecture_decisions.md [alive] (архитектурные решения, только дописываются — architecture_decisions_api.mjs)
- atlas/architecture_reviews/ [alive] (разборы архитектуры — пишет сервер)
- atlas/autonomous_runs/.gitkeep [alive] (папка автономных прогонов — пишет agent_loop_daemon.mjs)
- atlas/run_logs/.gitkeep [alive] (папка журналов прогонов — atlas_runs_api.mjs)
- atlas/process_runs/ [alive] (записи процессов по блокам)
- atlas/context_packs/ [alive] (пакеты контекста для агента — build_context_pack.mjs)
- atlas/schema_templates/ [alive] (шаблоны схем — отдаёт сервер)
- atlas/ingestion_scratch/ [alive] (черновики разбора чатов — auto_sync_iteration.mjs)

## R-8.20 — агенты на карте

- scripts/agents_live.mjs [alive] (что делает каждый агент прямо сейчас: строка события из хука Claude Code, Cursor (R-8.21) или Codex (R-8.22), сборка состояния из журнала сессии, чтение журналов и активных прогонов Sima. Зачем: чтобы карта показывала, кто над каким файлом работает, со слов самих агентов)
- scripts/agent_live_hook.mjs [alive] (хук Claude Code, Cursor и Codex: дописывает строку события в atlas/run_state/agents/<сессия>.jsonl (Cursor — cursor__<чат>.jsonl, Codex — codex__<сессия>.jsonl); всегда выходит с 0; для Cursor сначала отвечает то, что нужно событию, и никогда не разрешает команду за человека. Зачем: чтобы агент сам сообщал карте, что он делает, не мешая ему)
- tests/agents_live.selftest.mjs [alive] (9 групп: команды, событие → строка, сборка состояния в любом порядке, кто остаётся на карте, чтение источников, хук в копии репозитория, настройки, Cursor — целый чат через команды .cursor/hooks.json, Codex — целая сессия через команды .codex/hooks.json)
- .claude/settings.json [alive] (хуки Claude Code этого репозитория: agent_live_hook.mjs на 9 событий агента, в фоне)

## R-8.21 — Cursor по настоящему протоколу и на карте

- scripts/cursor_hook_io.mjs [alive] (протокол хуков Cursor в одном месте: какие события есть, что значит каждый ответ, флаги --hook= / --cursor=, ответы «пропустить» и «отказать». Зачем: чтобы ни один наш хук не заблокировал Cursor невалидным ответом и не разрешил команду за человека)

## R-8.22 — Codex на карте

- .codex/hooks.json [alive] (хуки Codex этого репозитория: agent_live_hook.mjs --codex на 10 событиях, в фоне, кроме SessionEnd и Interrupt; Codex запускает их после одобрения в /hooks. Зачем: чтобы сессия Codex была на карте, как Claude Code и Cursor)

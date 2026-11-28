# Hooks Generator (Cursor)

Скрипт: `scripts/generate_cursor_hooks.mjs`

## Назначение
Пишет `.cursor/hooks.json` — хуки, которые Cursor запускает в этом репозитории,
в формате Cursor (https://cursor.com/docs/agent/hooks): `{ version: 1, hooks:
{ <событие>: [{ command, timeout, matcher? }] } }`, только задокументированные
ключи. Cursor отдаёт хуку событие одним JSON на вход; каждая наша команда
называет своё событие (`--hook=<событие>` / `--cursor=<событие>`) и отвечает
то, что нужно этому событию (`scripts/cursor_hook_io.mjs`).

## Команда
```bash
node scripts/generate_cursor_hooks.mjs
node scripts/validate_cursor_hooks.mjs   # OK (10 events, 14 commands)
```

## Что генерируется (R-8.21)
- `sessionStart` — `inject_context_pack.mjs`: контекст атласа (проект, правила,
  стек, профиль оператора) в `additional_context` — так чат начинается с него.
- `beforeShellExecution` — `guard_against_drift.mjs`: команда против
  `tech_stack.md` или списка `dont_use` отклоняется ответом `deny` с тем, как её
  разрешить; на любую другую хук молчит — решает собственное одобрение
  пользователя («allow» на команду наши хуки не отвечают никогда).
- `afterFileEdit` — `observe_file_edit.mjs`: правка в `checks.log` блока-владельца.
- `sessionEnd` — `calc_intelligence_health.mjs --quiet`: дашборд свежий после чата.
- `agent_live_hook.mjs --cursor=<событие>` на 10 событиях (`sessionStart`,
  `beforeSubmitPrompt`, `beforeReadFile`, `afterFileEdit`, `beforeShellExecution`,
  `postToolUse` и `postToolUseFailure` для Shell, `preCompact`, `stop`,
  `sessionEnd`) — чат Cursor на карте кода; итог теста — по коду выхода.

## Ваши хуки
Записи, которые запускают что-то другое, — хуки, добавленные вами, —
генератор оставляет как есть и заменяет только свои. `hooks.json`, который не
читается как JSON, он не трогает и ничего не пишет.

## Проверка
`validate_cursor_hooks.mjs` (в nightly) падает, если событие или ключ не из
документации Cursor, если наш скрипт запущен без флага своего события (без
него он ответил бы текстом, а разрешающее событие с ответом не-JSON Cursor
блокирует), если на нашем хуке стоит `failClosed` или если наши записи не
совпадают с тем, что пишет генератор. `--json` отдаёт тот же итог холсту.

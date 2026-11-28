# b.code-graph — acceptance

Acceptance gate для перехода `idea → wip → review → done`. Каждая ассерция
имеет детерминистический evidence_kind — судья-LLM здесь не нужен,
структурные проверки самодостаточны.

- [ ] **A1.** `node scripts/build_code_graph.mjs` собирает `atlas/code_graph.json`;
  файл валидный JSON со строго отсортированными ключами на верхнем уровне.
```yaml
evidence_kind: exit_code
evidence_spec:
  cmd: node scripts/build_code_graph.mjs && node -e "JSON.parse(require('fs').readFileSync('atlas/code_graph.json','utf8'))"
  expect_in_stdout: "build_code_graph: wrote"
```

- [ ] **A2.** Selftest парсера ES-модулей зелёный: статичные `import`,
  динамический `import()`, named/default/re-export — все распознаются;
  внешние пакеты помечаются `external: true`.
```yaml
evidence_kind: selftest_run
evidence_spec:
  cmd: node tests/code_graph_extractor.selftest.mjs
  expect_in_stdout: "OK"
```

- [ ] **A3.** Selftest валидатора зелёный: на синтетическом мини-атласе
  показывает `undeclared_code_dependency` и `provided_capability_not_exported`,
  незаписанные вызовы во время работы (R-8.15) и связи через файлы атласа
  (R-8.16), и НЕ показывает drift'ов когда контракт совпадает с кодом.
```yaml
evidence_kind: selftest_run
evidence_spec:
  cmd: node tests/code_graph_validator.selftest.mjs
  expect_in_stdout: "OK"
```

- [ ] **A4.** `atlas/code_graph.json` содержит ключ `by_block` со всеми
  не-archived блоками графа, у каждого — массив `files` (возможно пустой,
  если у блока нет alive-файлов c поддерживаемым расширением).
```yaml
evidence_kind: log_grep
evidence_spec:
  file: atlas/code_graph.json
  pattern: "\"by_block\""
```

- [ ] **A5.** На чистом репозитории (HEAD) `validate_code_graph_vs_contracts.mjs`
  выходит с кодом 0 — нет ложных drift'ов из-за бага парсера.
```yaml
evidence_kind: exit_code
evidence_spec:
  cmd: node scripts/validate_code_graph_vs_contracts.mjs
  expect_in_stdout: "OK"
```

- [ ] **A6.** Результаты валидатора попадают в `atlas/sync_report.json` под
  ключом `codeGraphDrift` (не заменяя существующие ключи `contractValidation` и
  `stackMismatch`).
```yaml
evidence_kind: log_grep
evidence_spec:
  file: atlas/sync_report.json
  pattern: "\"codeGraphDrift\""
```

- [ ] **A7.** Детерминизм: два запуска `build_code_graph.mjs` подряд без
  изменений в дереве дают идентичный байтовый вывод (проверяется через
  sha256 артефакта в selftest парсера).
```yaml
evidence_kind: selftest_run
evidence_spec:
  cmd: node tests/code_graph_extractor.selftest.mjs
  expect_in_stdout: "deterministic"
```

- [x] **A8.** Карта кода говорит правду о коде: части файла покрывают каждую строку ровно раз; связи-не-импорты (вызовы API, запуск скриптов, страница, которую открывают или на которую подключают чужой скрипт, чтение и запись чужих файлов атласа, вызов через сервер) находятся без комментариев и спецификаторов модулей; у каждого файла есть роль и «зачем»; связь блоков показывает, что по ней проходит, или что её нет в коде; файл вне карты не отдаётся.
```yaml
evidence_kind: exit_code
evidence_spec:
  cmd: node tests/atlas_map.selftest.mjs
  expect_in_stdout: "OK [(]10 groups[)]"
```

- [x] **A9.** Карта строится на настоящем атласе из графа кода, и каждая связь блоков в ней классифицирована.
```yaml
evidence_kind: exit_code
evidence_spec:
  cmd: node scripts/atlas_map.mjs --summary
  expect_in_stdout: "\"code_graph\": true"
```

- [x] **A10.** Каждый вызов во время работы между блоками записан в контракте: всё, что один блок запускает отдельным процессом или вызывает по HTTP у другого, стоит в его `calls.md`, а каждая строка `calls.md` подтверждена кодом — запуском, вызовом или чужими данными, которые код трогает.
```yaml
evidence_kind: exit_code
evidence_spec:
  cmd: node scripts/validate_code_graph_vs_contracts.mjs --runtime-calls
  expect_in_stdout: "runtime calls: 0 undeclared, 0 stale, 0 unknown"
```

- [ ] **A11.** Каждая связь через файлы атласа записана в контракте, и у каждого файла атласа, который называет код, есть владелец: блок, который читает данные другого и без них не работает, называет его в `depends_on.md`; блок, который пишет в чужие данные во время работы или читает их там, где зависимость замкнула бы цикл, — в `calls.md`.
```yaml
evidence_kind: exit_code
evidence_spec:
  cmd: node scripts/validate_code_graph_vs_contracts.mjs --data-links
  expect_in_stdout: "data links: 0 undeclared, 0 atlas files without an owner"
```

## inconclusive_if

- репозиторий не является git-репозиторием (например, при первом git clone
  без `.git`) — валидатор не сможет нормализовать пути относительно корня.
```yaml
evidence_kind: exit_code
evidence_spec:
  cmd: test -d .git
```

## Не считается acceptance

- Семантический анализ значения функций — это домен `b.core-sync` PR3 + `b.llm-gateway`.
- Поддержка не-JS языков (Python, Rust, Go) — отдельный backend, отдельный блок.

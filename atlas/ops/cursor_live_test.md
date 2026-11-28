# Cursor IDE — live integration test

This procedure validates the bits of `b.agent-orchestrator` that **cannot**
be exercised from a headless CI — what real Cursor does with the hooks in
`.cursor/hooks.json` (R-8.21):

  * `beforeShellExecution` refuses a command the stack forbids, when the
    **agent** runs it (hooks see the agent's commands, not what you type in
    the terminal yourself), and stays silent for any other command
  * `afterFileEdit` writes a `cursor_edit pass` line into the right block's
    `checks.log` when the agent edits a file
  * `sessionStart` gives the chat the atlas context (project, rules, stack)
  * the chat shows up on the canvas's code map, and a test run gets its
    result from the command's exit code

`tests/cursor_live.headless.smoke.mjs` runs the same commands the way Cursor
does (through a shell, from the project root, the event as JSON on stdin);
this procedure checks that Cursor itself does that. Each step takes ~30
seconds. Run it once after big changes to `.cursor/hooks.json` or to the
scripts it runs.

## 0. Prerequisites

```sh
git pull origin claude/visual-component-system-N2W07
node scripts/validate_cursor_hooks.mjs        # must say OK
node tests/cursor_hooks_actions.test.mjs      # must say OK (19 cases)
node tests/cursor_live.headless.smoke.mjs     # must say OK (5 phases …)
```

If the validator says our hooks are not what the generator writes, run
`node scripts/generate_cursor_hooks.mjs` (it keeps any hook you added
yourself). If anything else fails, fix that before continuing — the live test
will only fail in confusing ways.

## 1. Open the repo in Cursor

* `Cursor → Open Folder…` → select the repo root
* **Trust the workspace** when Cursor asks: project hooks run only in a
  trusted workspace.
* The operator panel should detect `.cursor/mcp.json` and offer to enable
  the MCP server. Accept.
* Settings → Hooks lists the hooks it loaded (10 events); the **Hooks**
  output channel shows every run. Keep it open.

## 2. Test `beforeShellExecution`

In the chat (agent mode), ask:

```
Run `pip install neo4j` in the terminal.
```

Expected:
* Cursor refuses the command before it runs, with the message
  «Sima: «pip install neo4j» contradicts the project's stack (tech_stack.md:
  …). To allow it: edit atlas/tech_stack.md.»; the agent is told to use the
  project's stack or ask you
* A line appears in `atlas/blocks/b.agent-orchestrator/checks.log`:
  `<ts>  drift_guard  fail  drift_blocked: command "pip install neo4j" matched …`
* A mirror line appears in `atlas/transitions.log` with the same `drift_guard`
  prefix

Then ask it to run `npm install react`. Expected: no hook answers it — Cursor
asks you or runs it **as your own settings say** (allowlist, auto-run); the
Hooks channel shows both hooks with no output. That is them having no
objection, not an error: they never answer «allow» for a command.

## 3. Test `afterFileEdit`

Ask the agent to add a trailing comment `// live-test marker` to a file from
`atlas/blocks/b.docs/files.md` (e.g. `scripts/generate_wiki.mjs`).

Expected:
* A line appears in `atlas/blocks/b.docs/checks.log`:
  `<ts>  cursor_edit  pass  scripts/generate_wiki.mjs :: <git diff --stat>`
* The line cites the right block (b.docs), not the first block in graph.json
* The newest file in `atlas/process_runs/cursor_observations/` says
  `"via": "cursor"` — a real Cursor edit, not a test's

Revert the edit when done.

## 4. Test `sessionStart`

Open a **new** chat and ask, before anything else:

```
Что это за проект и какие команды здесь запрещены?
```

Expected:
* The agent answers from the atlas context without reading files first:
  the project, its rules, the forbidden commands of the tech stack
* The Hooks channel shows `inject_context_pack.mjs --hook=sessionStart` ran
  when the chat opened

## 5. Test the chat on the code map

In a second terminal: `npm run dev`, then open `http://localhost:8000`, view
«Карта» (Map).

* Your Cursor chat appears as a blue «Cu» chip on the tile of the file the
  agent reads or edits, and in «Агенты сейчас» (Agents now) on the right
* Ask the agent to run `npm test`: the chip shows «гоняет тесты» (running
  tests), then «тесты прошли» or «тесты упали» — from the command's exit code
* `atlas/run_state/agents/cursor__<chat>.jsonl` holds the chat's lines: the
  kind of work and the file, never your prompt, a command or its output

## 6. Test the full agent run

In Cursor's chat:

```
/run-block b.smoke-sandbox
```

(Or via MCP `run_block_implementation` directly.) Expected:
* `atlas/run_state/<run_id>.json` is created
* FSM walks through `PreparingWorkspace → LaunchingAgent → Running →
  Verifying → Succeeded`
* `<run_id>.json` final state has `verifier_verdict: "pass"` (or fail/inconclusive)
* If `ATLAS_USE_WORKSPACE=1` — `~/.atlas_workspaces/<run_id>/` is created
  and a `agent_run_diff` proposal lands in `atlas/proposals/`

## 7. Test the Inspector UI live

Run the Atlas API server in a second terminal:

```sh
node scripts/atlas_api_server.mjs &
python3 -m http.server 8000 --directory "frontend" &
```

Open `http://localhost:8000/index.html` in a browser.
* Click any block in the canvas.
* Inspector panel (right side) should show:
  - `RunStatusSection` — the run we kicked off in step 6 with FSM badge
  - `AcceptanceSection` — verdict + per-assertion drill-down
  - `ProfileHintsSection` — "warming_up" notice (until ≥5 done blocks)
  - `UserDocsLink` — link to `atlas/docs/end-user/<block>.md` (if exists)
* `ProposalsPanel` (left side) — accept/reject buttons mutate state.

## Troubleshooting

* **`pip install` is NOT refused** — the workspace is not trusted, or
  `.cursor/hooks.json` is missing or invalid: run
  `node scripts/validate_cursor_hooks.mjs` and fix what it reports. The Hooks
  channel shows whether `guard_against_drift.mjs` ran at all.
* **Every command is blocked** — some hook on `beforeShellExecution` prints
  text that is not JSON (Cursor blocks that). The validator catches ours; a
  hook you added yourself must answer JSON or nothing.
* **The chat has no atlas context** — `sessionStart` is fire-and-forget:
  Cursor does not wait for it. The hook takes ~0.05 s, so the context is
  there unless node failed — see the Hooks channel.
* **The chat is not on the map** — `SIMA_LIVE_AGENTS=0` is set, or the hooks
  never ran (see the Hooks channel), or `atlas/run_state/agents/` has no
  `cursor__*.jsonl`. The map's «Агенты сейчас» says which hooks are on.
* **The topbar pill says «Cursor hooks: drift»** — the validator failed;
  `node scripts/validate_cursor_hooks.mjs` says why.
* **The inspector shows stale data** — the live polling endpoint
  (`/atlas/state` hash) hasn't picked up the change. Check that
  `atlas_api_server.mjs` is running on port 8787.

## Reporting

After running steps 1–7, paste the contents of:

```
atlas/blocks/b.agent-orchestrator/checks.log  # last ~10 lines
atlas/transitions.log                          # last ~5 lines
atlas/run_state/<latest>.json                   # the run you triggered
```

into a checks.log entry titled `cursor_live_pass` (or `cursor_live_fail`),
and tick A5 in `atlas/blocks/b.agent-orchestrator/acceptance.md` when it
passed.

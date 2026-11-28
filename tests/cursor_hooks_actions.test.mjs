#!/usr/bin/env node
// PR4 → R-8.21: integration tests for the scripts wired into .cursor/hooks.json.
//
// From a terminal (cases 1–9, as before R-8.21):
//   1–3  observe_file_edit.mjs: a known file → a cursor_edit line in its
//        block's checks.log; an unowned path → a warn line; no path → no-op
//   4–7  guard_against_drift.mjs: «pip install neo4j» refused (exit 1) and
//        logged; «npm install react» and an empty command pass; «yarn add vue»
//        refused (substring rule)
//   8–9  inject_context_pack.mjs: the block's pack from SIMA_BLOCK_ID or from
//        a block named in the prompt
// As Cursor runs them (R-8.21: the event as JSON on stdin, the event named
// by --hook= / --cursor=; https://cursor.com/docs/agent/hooks):
//   10–12 the guard on beforeShellExecution: a command it allows gets NO
//        answer (the user's own approval decides — a hook never grants a
//        command); a forbidden one gets {"permission":"deny"} with how to
//        allow it, documented fields only, exit 0 (exit 1 refuses nothing in
//        Cursor) — and a credential in the command reaches neither the logs
//        git keeps nor the refusal; unreadable input gets no answer either
//   13   observe_file_edit on afterFileEdit: the absolute path from stdin,
//        nothing printed, the observation marked via «cursor»; a file outside
//        the repository is logged nowhere
//   14–15 inject_context_pack: sessionStart answers {"additional_context"}
//        with the project's part only; beforeSubmitPrompt answers
//        {"continue":true} and nothing else
//   16   agent_live_hook: «allow» for a file read (reads have no approval of
//        their own), nothing for a shell command or stop
//   17–18 validate_cursor_hooks: the repo's file passes; each way to break
//        Cursor's protocol is caught, in a scratch repo; --json answers the
//        canvas with valid:false and exit 0
//   19   generate_cursor_hooks keeps the entries that are not ours and
//        replaces ours
//
// Idempotent: the logs it touches are snapshotted and restored, new
// observation files removed.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildHooks } from '../scripts/generate_cursor_hooks.mjs';

const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), '..');
const ATLAS = path.join(ROOT, 'atlas');
const BLOCKS = path.join(ATLAS, 'blocks');
const OBS_DIR = path.join(ATLAS, 'process_runs', 'cursor_observations');

const failures = [];
let cases = 0;
function eq(name, cond, hint = '') { if (!cond) failures.push(`${name}${hint ? ' :: ' + hint : ''}`); }

function runNode(script, argv = [], env = {}) {
  return spawnSync('node', [script, ...argv], {
    cwd: ROOT,
    env: { ...process.env, ...env },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}
// As Cursor does: the event on stdin, the command from hooks.json
function runHook(script, flag, event, { env = {}, cwd = ROOT, raw = null } = {}) {
  return spawnSync('node', [script, flag], {
    cwd,
    env: { ...process.env, ...env },
    input: raw ?? JSON.stringify({ conversation_id: 'test-conv', generation_id: 'g1', cursor_version: '9.9.9', workspace_roots: [ROOT], ...event }),
    encoding: 'utf8',
    timeout: 20_000,
  });
}
/** The one JSON object a hook printed, or null. */
function answerOf(stdout) {
  const lines = String(stdout || '').split('\n').filter((l) => l.trim());
  if (lines.length !== 1) return null;
  try { return JSON.parse(lines[0]); } catch { return null; }
}

// ─── Snapshots ────────────────────────────────────────────────────────────
const SNAP_FILES = [
  path.join(BLOCKS, 'b.ui-control', 'checks.log'),
  path.join(BLOCKS, 'b.agent-orchestrator', 'checks.log'),
  path.join(BLOCKS, 'b.docs', 'checks.log'),
  path.join(ATLAS, 'transitions.log'),
];
const snap = new Map();
for (const p of SNAP_FILES) snap.set(p, fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null);
const obsBefore = fs.existsSync(OBS_DIR) ? new Set(fs.readdirSync(OBS_DIR)) : new Set();
const tmps = [];

try {
  // ─── Test 1: observe_file_edit on a known b.ui-control file ───────────
  // R-7.89 (Phase II) — fixture was frontend/app_v2.jsx, one of the 27 stale
  // [alive] entries cleaned from b.ui-control/files.md in PR #43. R-8.10 —
  // frontend/atlas_sync.js was listed by two blocks and now belongs to
  // b.core-sync; this points at a file only b.ui-control owns.
  cases += 1;
  {
    const r = runNode('scripts/observe_file_edit.mjs', ['frontend/atlas_design/panels.jsx']);
    eq('observe.known: exit 0', r.status === 0, `stderr=${r.stderr}`);
    const log = fs.readFileSync(path.join(BLOCKS, 'b.ui-control', 'checks.log'), 'utf8');
    eq('observe.known: cursor_edit line appended to b.ui-control', /cursor_edit\tpass\t.*atlas_design\/panels\.jsx/.test(log));
    eq('observe.known: observation file written',
       fs.existsSync(OBS_DIR) && fs.readdirSync(OBS_DIR).length > obsBefore.size);
  }

  // ─── Test 2: observe_file_edit on an unowned path ─────────────────────
  cases += 1;
  {
    const r = runNode('scripts/observe_file_edit.mjs', ['random/path/that_no_block_owns.tmp']);
    eq('observe.unowned: exit 0', r.status === 0);
    const log = fs.readFileSync(path.join(BLOCKS, 'b.agent-orchestrator', 'checks.log'), 'utf8');
    eq('observe.unowned: warn line added to b.agent-orchestrator',
       /cursor_edit\twarn\tunowned file: random\/path/.test(log));
  }

  // ─── Test 3: observe_file_edit with no path ───────────────────────────
  cases += 1;
  {
    const r = runNode('scripts/observe_file_edit.mjs', []);
    eq('observe.empty: exit 0', r.status === 0);
    const before = fs.readFileSync(path.join(BLOCKS, 'b.agent-orchestrator', 'checks.log'), 'utf8');
    const out = runNode('scripts/observe_file_edit.mjs', ['../elsewhere/notes.md']);
    eq('observe.outside: a path outside the repository is skipped, not warned about', out.status === 0 && /outside the repository/.test(out.stdout) && fs.readFileSync(path.join(BLOCKS, 'b.agent-orchestrator', 'checks.log'), 'utf8') === before, out.stdout);
  }

  // ─── Test 4: guard_against_drift rejects pip install ──────────────────
  cases += 1;
  {
    const r = runNode('scripts/guard_against_drift.mjs', ['pip', 'install', 'neo4j']);
    eq('guard.pip: exit 1', r.status === 1);
    eq('guard.pip: stderr mentions drift_blocked', /drift_blocked/.test(r.stderr));
    const orchLog = fs.readFileSync(path.join(BLOCKS, 'b.agent-orchestrator', 'checks.log'), 'utf8');
    eq('guard.pip: drift_guard fail logged in orchestrator', /drift_guard\tfail/.test(orchLog));
    const transitions = fs.readFileSync(path.join(ATLAS, 'transitions.log'), 'utf8');
    eq('guard.pip: drift_guard fail logged in transitions', /drift_guard\tfail/.test(transitions));
  }

  // ─── Test 5: guard_against_drift approves npm install react ───────────
  cases += 1;
  {
    const r = runNode('scripts/guard_against_drift.mjs', ['npm', 'install', 'react']);
    eq('guard.npm: exit 0', r.status === 0, `stderr=${r.stderr}`);
  }

  // ─── Test 6: guard rejects yarn add vue (substring rule) ──────────────
  cases += 1;
  {
    const r = runNode('scripts/guard_against_drift.mjs', ['yarn', 'add', 'vue']);
    eq('guard.vue: exit 1', r.status === 1);
  }

  // ─── Test 7: guard with empty command ─────────────────────────────────
  cases += 1;
  {
    const r = runNode('scripts/guard_against_drift.mjs', []);
    eq('guard.empty: exit 0', r.status === 0);
  }

  // ─── Test 8: inject_context_pack via SIMA_BLOCK_ID ────────────────────
  cases += 1;
  {
    const r = runNode('scripts/inject_context_pack.mjs', [], { SIMA_BLOCK_ID: 'b.docs', CURSOR_BLOCK_ID: '' });
    eq('inject.docs: exit 0', r.status === 0, `stderr=${r.stderr}`);
    eq('inject.docs: contains ATLAS CONTEXT PACK header', /ATLAS CONTEXT PACK/.test(r.stdout));
    eq('inject.docs: contains b.docs marker', /<!-- block: b\.docs -->/.test(r.stdout));
    eq('inject.docs: contains mission section', /## Block: b\.docs[\s\S]+### mission/.test(r.stdout));
    eq('inject.docs: contains tech stack', /## Tech stack/.test(r.stdout));
  }

  // ─── Test 9: inject_context_pack detects block from prompt ────────────
  cases += 1;
  {
    const r = runNode('scripts/inject_context_pack.mjs', ['продолжи', 'b.core-sync', 'добавь', 'тест'], { SIMA_BLOCK_ID: '', CURSOR_BLOCK_ID: '' });
    eq('inject.detect: exit 0', r.status === 0, `stderr=${r.stderr}`);
    eq('inject.detect: detected b.core-sync from prompt', /<!-- block: b\.core-sync -->/.test(r.stdout));
  }

  // ═══ R-8.21 — as Cursor runs them ═══════════════════════════════════════
  const orchLog = () => fs.readFileSync(path.join(BLOCKS, 'b.agent-orchestrator', 'checks.log'), 'utf8');

  // ─── Test 10: the guard has no answer for a command it allows ─────────
  cases += 1;
  {
    const before = orchLog();
    const r = runHook('scripts/guard_against_drift.mjs', '--hook=beforeShellExecution', { hook_event_name: 'beforeShellExecution', command: 'npm install react', cwd: ROOT, sandbox: false });
    eq('hook.guard.allowed: exit 0', r.status === 0, `status=${r.status} stderr=${r.stderr}`);
    eq('hook.guard.allowed: no answer at all — the user\'s own approval decides', r.stdout === '', JSON.stringify(r.stdout));
    eq('hook.guard.allowed: nothing logged', orchLog() === before);
  }

  // ─── Test 11: the guard refuses a forbidden command in JSON ───────────
  cases += 1;
  {
    const r = runHook('scripts/guard_against_drift.mjs', '--hook=beforeShellExecution', { hook_event_name: 'beforeShellExecution', command: 'pip install neo4j', cwd: ROOT, sandbox: false });
    const a = answerOf(r.stdout);
    eq('hook.guard.denied: exit 0 (exit 1 refuses nothing in Cursor)', r.status === 0, `status=${r.status}`);
    eq('hook.guard.denied: one JSON line, permission deny', a && a.permission === 'deny', JSON.stringify(r.stdout));
    eq('hook.guard.denied: documented fields only', a && Object.keys(a).sort().join() === 'agent_message,permission,user_message', a && Object.keys(a).join());
    eq('hook.guard.denied: the person is told how to allow it', a && /pip install neo4j/.test(a.user_message) && /To allow it: edit atlas\/tech_stack\.md/.test(a.user_message), a && a.user_message);
    eq('hook.guard.denied: the agent is told to use the stack or ask', a && /ask the operator/.test(a.agent_message));
    eq('hook.guard.denied: logged as drift_guard fail', /drift_guard\tfail\tdrift_blocked: command "pip install neo4j"/.test(orchLog()));
    const leak = runHook('scripts/guard_against_drift.mjs', '--hook=beforeShellExecution', { hook_event_name: 'beforeShellExecution', command: 'pip install --index-url https://bob:s3cr3t-pw@pypi.example/simple --token=abc123 neo4j', cwd: ROOT, sandbox: false });
    const la = answerOf(leak.stdout);
    const tr = fs.readFileSync(path.join(ATLAS, 'transitions.log'), 'utf8');
    eq('hook.guard.denied: a credential in the command reaches neither the logs git keeps nor the refusal', la && la.permission === 'deny' && !/s3cr3t|abc123/.test(orchLog()) && !/s3cr3t|abc123/.test(tr) && !/s3cr3t|abc123/.test(leak.stdout) && /https:\/\/\*\*\*@pypi\.example\/simple --token=\*\*\* neo4j/.test(orchLog()), orchLog().trim().split('\n').slice(-1)[0]);
  }

  // ─── Test 12: unreadable input — still no answer, still exit 0 ────────
  cases += 1;
  {
    const r = runHook('scripts/guard_against_drift.mjs', '--hook=beforeShellExecution', {}, { raw: 'this is not json' });
    eq('hook.guard.garbage: exit 0, no answer', r.status === 0 && r.stdout === '', `${r.status} ${JSON.stringify(r.stdout)}`);
  }

  // ─── Test 13: observe_file_edit takes Cursor's absolute path ──────────
  cases += 1;
  {
    const seen = new Set(fs.existsSync(OBS_DIR) ? fs.readdirSync(OBS_DIR) : []);
    const abs = path.join(ROOT, 'frontend', 'atlas_design', 'panels.jsx');
    const r = runHook('scripts/observe_file_edit.mjs', '--hook=afterFileEdit', { hook_event_name: 'afterFileEdit', file_path: abs, edits: [{ old_string: 'a', new_string: 'b' }] });
    eq('hook.observe: exit 0, prints nothing', r.status === 0 && r.stdout === '', `${r.status} ${JSON.stringify(r.stdout)} ${r.stderr}`);
    const log = fs.readFileSync(path.join(BLOCKS, 'b.ui-control', 'checks.log'), 'utf8');
    eq('hook.observe: cursor_edit line for the repo-relative file', /cursor_edit\tpass\tfrontend\/atlas_design\/panels\.jsx/.test(log));
    const fresh = (fs.existsSync(OBS_DIR) ? fs.readdirSync(OBS_DIR) : []).filter((f) => !seen.has(f));
    const obs = fresh.map((f) => { try { return JSON.parse(fs.readFileSync(path.join(OBS_DIR, f), 'utf8')); } catch { return null; } }).filter(Boolean);
    eq('hook.observe: the observation says it came from Cursor', obs.length === 1 && obs[0].via === 'cursor' && obs[0].file === 'frontend/atlas_design/panels.jsx' && obs[0].owners.includes('b.ui-control'), JSON.stringify(obs));
    const before = orchLog();
    const seen2 = new Set(fs.existsSync(OBS_DIR) ? fs.readdirSync(OBS_DIR) : []);
    const out = runHook('scripts/observe_file_edit.mjs', '--hook=afterFileEdit', { hook_event_name: 'afterFileEdit', file_path: '/home/someone/private-notes.md', edits: [] });
    eq('hook.observe: a file outside the repository is logged nowhere (its path would land in a log git keeps)', out.status === 0 && out.stdout === '' && orchLog() === before && (fs.existsSync(OBS_DIR) ? fs.readdirSync(OBS_DIR) : []).every((f) => seen2.has(f)), `${out.status} ${JSON.stringify(out.stdout)}`);
  }

  // ─── Test 14: sessionStart — the chat's opening context ───────────────
  cases += 1;
  {
    const r = runHook('scripts/inject_context_pack.mjs', '--hook=sessionStart', { hook_event_name: 'sessionStart', session_id: 'test-conv', composer_mode: 'agent', is_background_agent: false });
    const a = answerOf(r.stdout);
    eq('hook.inject.sessionStart: exit 0, one JSON line', r.status === 0 && a !== null, `${r.status} ${String(r.stdout).slice(0, 200)} ${r.stderr}`);
    eq('hook.inject.sessionStart: only additional_context', a && Object.keys(a).join() === 'additional_context' && typeof a.additional_context === 'string');
    eq('hook.inject.sessionStart: the project, its rules and its stack', a && /## Project/.test(a.additional_context) && /## Rules/.test(a.additional_context) && /## Tech stack/.test(a.additional_context));
    eq('hook.inject.sessionStart: no block guessed before the first prompt', a && !/<!-- block:/.test(a.additional_context));
  }

  // ─── Test 15: beforeSubmitPrompt — «go on», nothing else ──────────────
  cases += 1;
  {
    const r = runHook('scripts/inject_context_pack.mjs', '--hook=beforeSubmitPrompt', { hook_event_name: 'beforeSubmitPrompt', prompt: 'продолжи b.docs', attachments: [] });
    eq('hook.inject.prompt: {"continue":true} and nothing else', r.status === 0 && r.stdout === '{"continue":true}\n', JSON.stringify(r.stdout));
  }

  // ─── Test 16: the live-agents hook never grants a command ─────────────
  cases += 1;
  {
    const off = { SIMA_LIVE_AGENTS: '0' }; // the answer only: nothing written to this repo's agents folder
    const read = runHook('scripts/agent_live_hook.mjs', '--cursor=beforeReadFile', { hook_event_name: 'beforeReadFile', file_path: path.join(ROOT, 'README.md'), content: 'x', attachments: [] }, { env: off });
    const shell = runHook('scripts/agent_live_hook.mjs', '--cursor=beforeShellExecution', { hook_event_name: 'beforeShellExecution', command: 'npm test', cwd: ROOT }, { env: off });
    const stop = runHook('scripts/agent_live_hook.mjs', '--cursor=stop', { hook_event_name: 'stop', status: 'completed', loop_count: 0 }, { env: off });
    const garbled = runHook('scripts/agent_live_hook.mjs', '--cursor=beforeReadFile', {}, { env: off, raw: '{"cut' });
    eq('hook.live: a file read → {"permission":"allow"} (reads have no approval of their own)', read.status === 0 && read.stdout === '{"permission":"allow"}\n', JSON.stringify(read.stdout));
    eq('hook.live: a shell command → no answer', shell.status === 0 && shell.stdout === '', JSON.stringify(shell.stdout));
    eq('hook.live: stop → no answer (no followup_message)', stop.status === 0 && stop.stdout === '', JSON.stringify(stop.stdout));
    eq('hook.live: a read with cut input still gets its answer', garbled.status === 0 && garbled.stdout === '{"permission":"allow"}\n', JSON.stringify(garbled.stdout));
  }

  // ─── Test 17: the repo's hooks.json passes the validator ──────────────
  cases += 1;
  {
    const r = runNode('scripts/validate_cursor_hooks.mjs');
    eq('validate.repo: OK', r.status === 0 && /cursor hooks validation: OK/.test(r.stdout), `${r.stdout}${r.stderr}`);
    const j = runNode('scripts/validate_cursor_hooks.mjs', ['--json']);
    let s = null; try { s = JSON.parse(j.stdout); } catch { /* checked below */ }
    eq('validate.repo: --json says valid, exit 0', j.status === 0 && s && s.valid === true && s.errors.length === 0 && s.commands > 0, j.stdout);
  }

  // ─── Test 18: each way to break the protocol is caught ────────────────
  cases += 1;
  {
    const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'sima-cursor-hooks-'));
    tmps.push(repo);
    fs.mkdirSync(path.join(repo, 'scripts'));
    fs.mkdirSync(path.join(repo, '.cursor'));
    for (const f of ['agent_live_hook.mjs', 'agents_live.mjs', 'cursor_hook_io.mjs', 'guard_against_drift.mjs', 'inject_context_pack.mjs', 'observe_file_edit.mjs', 'calc_intelligence_health.mjs']) {
      fs.copyFileSync(path.join(ROOT, 'scripts', f), path.join(repo, 'scripts', f));
    }
    const good = buildHooks(null).file;
    const validate = (file, json = false) => {
      fs.writeFileSync(path.join(repo, '.cursor', 'hooks.json'), JSON.stringify(file, null, 2));
      return spawnSync('node', [path.join(ROOT, 'scripts', 'validate_cursor_hooks.mjs'), ...(json ? ['--json'] : [])], { cwd: repo, encoding: 'utf8', timeout: 20_000 });
    };
    const broken = (label, mutate, pattern) => {
      const f = structuredClone(good);
      mutate(f);
      const r = validate(f);
      eq(`validate.${label}: caught`, r.status === 1 && pattern.test(r.stderr), `status=${r.status} ${r.stderr}${r.stdout}`);
    };
    const r0 = validate(good);
    eq('validate.scratch: the generated file passes', r0.status === 0, r0.stderr);
    broken('top-level note', (f) => { f._atlas = { blocks: [] }; }, /"_atlas": not a key Cursor documents/);
    broken('entry note', (f) => { f.hooks.stop[0].purpose = 'why'; }, /hooks\.stop\[0\]: "purpose" is not a key Cursor documents/);
    broken('invented event', (f) => { f.hooks.afterPromptSent = [{ command: 'node scripts/inject_context_pack.mjs --hook=afterPromptSent' }]; }, /hooks\.afterPromptSent: not an event Cursor documents/);
    broken('no flag on a permission event', (f) => { f.hooks.beforeShellExecution[0].command = 'node scripts/guard_against_drift.mjs'; }, /runs scripts\/guard_against_drift\.mjs without --hook=beforeShellExecution .*Cursor blocks a permission event whose answer is not JSON/);
    broken('the flag names another event', (f) => { f.hooks.beforeShellExecution[1].command = 'node scripts/agent_live_hook.mjs --cursor=stop'; }, /names the event stop but runs on beforeShellExecution/);
    broken('failClosed on ours', (f) => { f.hooks.beforeShellExecution[1].failClosed = true; }, /failClosed on a hook of ours/);
    broken('a missing script', (f) => { f.hooks.stop.push({ command: 'node scripts/nope.mjs --hook=stop' }); }, /missing file → scripts\/nope\.mjs/);
    broken('a timeout that is not seconds', (f) => { f.hooks.stop[0].timeout = '10'; }, /timeout must be a positive number of seconds/);
    broken('a matcher that is not a regex', (f) => { f.hooks.postToolUse[0].matcher = '(Shell'; }, /matcher is not a regex/);
    broken('ours not regenerated', (f) => { f.hooks.preCompact = []; }, /not what scripts\/generate_cursor_hooks\.mjs writes .*missing: preCompact/);
    const foreign = structuredClone(good);
    foreign.hooks.beforeShellExecution.push({ command: './my-own-check.sh' });
    const rf = validate(foreign);
    eq('validate.foreign: someone else\'s command on a permission event is a warning, not an error', rf.status === 0 && /not one of ours, on a permission event/.test(rf.stderr), `${rf.status} ${rf.stderr}`);
    const bad = structuredClone(good);
    bad._generatedAt = 'now';
    const rj = validate(bad, true);
    let sj = null; try { sj = JSON.parse(rj.stdout); } catch { /* checked below */ }
    eq('validate.json: the canvas gets valid:false, exit 0', rj.status === 0 && sj && sj.valid === false && sj.errors.some((e) => /_generatedAt/.test(e)), rj.stdout);
  }

  // ─── Test 19: the generator keeps hooks that are not ours ─────────────
  cases += 1;
  {
    const { file, kept } = buildHooks({
      version: 1,
      _generatedAt: 'old',
      hooks: {
        beforeShellExecution: [{ command: 'node scripts/guard_against_drift.mjs', purpose: 'old' }, { command: './my-own-check.sh', timeout: 5 }],
        afterTabFileEdit: [{ command: 'echo tab' }],
      },
    });
    const shell = file.hooks.beforeShellExecution.map((h) => h.command);
    eq('generate.keep: someone else\'s entries stay, as they were', shell.includes('./my-own-check.sh') && file.hooks.beforeShellExecution.find((h) => h.command === './my-own-check.sh').timeout === 5 && file.hooks.afterTabFileEdit?.[0]?.command === 'echo tab' && kept.length === 2, JSON.stringify(file.hooks.beforeShellExecution));
    eq('generate.keep: ours are replaced, the old ones gone', shell.includes('node scripts/guard_against_drift.mjs --hook=beforeShellExecution') && !shell.includes('node scripts/guard_against_drift.mjs'), JSON.stringify(shell));
    eq('generate.keep: documented keys only', Object.keys(file).join() === 'version,hooks' && Object.values(file.hooks).flat().filter((h) => !h.command.startsWith('./') && !h.command.startsWith('echo')).every((h) => Object.keys(h).every((k) => ['command', 'timeout', 'matcher'].includes(k))));
  }
} finally {
  // ─── Restore: revert any state we mutated ──────────────────────────────
  for (const [p, content] of snap) {
    if (content === null) {
      if (fs.existsSync(p)) fs.unlinkSync(p);
    } else {
      fs.writeFileSync(p, content);
    }
  }
  if (fs.existsSync(OBS_DIR)) {
    for (const f of fs.readdirSync(OBS_DIR)) {
      if (!obsBefore.has(f)) fs.unlinkSync(path.join(OBS_DIR, f));
    }
  }
  for (const d of tmps) fs.rmSync(d, { recursive: true, force: true });
}

if (failures.length) {
  console.error('cursor_hooks_actions.test: FAIL');
  failures.forEach((f) => console.error(' ✗', f));
  process.exit(1);
}
console.log(`cursor_hooks_actions.test: OK (${cases} cases)`);

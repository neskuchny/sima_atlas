#!/usr/bin/env node
// Headless Cursor live test — runs the commands of .cursor/hooks.json the way
// Cursor runs them: each through a shell, from the project root, with the
// event as JSON on stdin (https://cursor.com/docs/agent/hooks). Cursor itself
// cannot run in CI; what it does with the answers is applied here: all hooks
// of an event run, and their answers merge — any «deny» wins.
//
// 5 phases mirroring atlas/ops/cursor_live_test.md:
//   1. validate_cursor_hooks.mjs OK
//   2. beforeShellExecution: `pip install neo4j` is refused («deny», with how
//      to allow it, drift_guard logged); `npm install react` gets no answer
//      at all — nobody grants or refuses it, the user's own approval decides
//   3. afterFileEdit: an edit to a JSX file of b.ui-control writes a
//      cursor_edit pass line into its checks.log, marked as a Cursor edit
//   4. sessionStart: the chat starts with the atlas context (project, rules,
//      tech stack) as additional_context
//   5. tests/cursor_hooks_actions.test.mjs (the detailed suite) stays green
//
// The live-agents hook runs with SIMA_LIVE_AGENTS=0: it answers, and this
// repository's map is not touched (tests/agents_live.selftest.mjs follows a
// whole chat in a scratch copy). The logs the simulation writes are restored
// and its observation files removed.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), '..');
const OBS_DIR = path.join(ROOT, 'atlas', 'process_runs', 'cursor_observations');

const failures = [];
function check(name, cond, detail = '') { if (!cond) failures.push(`${name}${detail ? ' — ' + detail : ''}`); }

function run(cmd, args, opts = {}) {
  return spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', ...opts });
}

// One event through every hook .cursor/hooks.json has for it, as Cursor does
function fire(event, payload) {
  const hooks = JSON.parse(fs.readFileSync(path.join(ROOT, '.cursor', 'hooks.json'), 'utf8')).hooks[event] || [];
  const input = JSON.stringify({ conversation_id: `smoke-${process.pid}`, generation_id: 'g1', cursor_version: 'headless', workspace_roots: [ROOT], hook_event_name: event, ...payload });
  const outs = hooks.map((h) => {
    const r = spawnSync('sh', ['-c', h.command], { cwd: ROOT, input, encoding: 'utf8', env: { ...process.env, SIMA_LIVE_AGENTS: '0' }, timeout: (h.timeout || 30) * 1000 });
    let answer = null;
    const text = String(r.stdout || '').trim();
    if (text) { try { answer = JSON.parse(text); } catch { answer = { invalid: text.slice(0, 200) }; } }
    return { command: h.command, status: r.status, answer, stderr: r.stderr };
  });
  const perms = outs.map((o) => o.answer && o.answer.permission).filter(Boolean);
  const permission = perms.includes('deny') ? 'deny' : perms.includes('ask') ? 'ask' : perms.includes('allow') ? 'allow' : null;
  return { outs, permission, invalid: outs.filter((o) => o.answer && o.answer.invalid), failed: outs.filter((o) => o.status !== 0) };
}

// Snapshot files we may mutate so we can restore at the end
const filesToBackup = [
  'atlas/transitions.log',
  'atlas/blocks/b.agent-orchestrator/checks.log',
  'atlas/blocks/b.ui-control/checks.log',
  'atlas/blocks/b.docs/checks.log',
];
const backup = new Map();
for (const f of filesToBackup) {
  const abs = path.join(ROOT, f);
  if (fs.existsSync(abs)) backup.set(abs, fs.readFileSync(abs, 'utf8'));
}
const obsBefore = new Set(fs.existsSync(OBS_DIR) ? fs.readdirSync(OBS_DIR) : []);

try {
  // ─── Phase 1: hooks.json validation
  {
    const r = run('node', ['scripts/validate_cursor_hooks.mjs']);
    check('phase1:validate_cursor_hooks OK', r.status === 0, `stderr=${r.stderr}`);
    check('phase1:reports OK', /OK/.test(r.stdout || ''));
  }

  // ─── Phase 2: beforeShellExecution
  {
    const blocked = fire('beforeShellExecution', { command: 'pip install neo4j', cwd: ROOT, sandbox: false });
    const deny = blocked.outs.find((o) => o.answer && o.answer.permission === 'deny');
    check('phase2:pip refused — the merged answer is deny', blocked.permission === 'deny', JSON.stringify(blocked.outs));
    check('phase2:the person is told how to allow it', deny && /To allow it/.test(deny.answer.user_message || ''), deny && deny.answer.user_message);
    check('phase2:every answer is JSON, every hook exits 0', blocked.invalid.length === 0 && blocked.failed.length === 0, JSON.stringify(blocked.invalid.concat(blocked.failed)));
    check('phase2:transitions.log got drift_guard line',
      /drift_guard\s+fail/.test(fs.readFileSync(path.join(ROOT, 'atlas', 'transitions.log'), 'utf8')));

    const allowed = fire('beforeShellExecution', { command: 'npm install react', cwd: ROOT, sandbox: false });
    check('phase2:npm install react — no hook grants or refuses it', allowed.permission === null && allowed.outs.every((o) => o.answer === null), JSON.stringify(allowed.outs));
    check('phase2:…and every hook exits 0', allowed.failed.length === 0, JSON.stringify(allowed.failed));
  }

  // ─── Phase 3: afterFileEdit — the absolute path Cursor gives
  {
    // R-7.89 (Phase II) — was frontend/app_v2.jsx, cleaned from
    // b.ui-control/files.md in PR #43. R-8.10 — was frontend/atlas_sync.js,
    // which was listed by two blocks; it belongs to b.core-sync now, so this
    // points at a file only b.ui-control owns.
    const r = fire('afterFileEdit', { file_path: path.join(ROOT, 'frontend', 'atlas_design', 'panels.jsx'), edits: [{ old_string: 'a', new_string: 'b' }] });
    const checks = fs.readFileSync(path.join(ROOT, 'atlas', 'blocks', 'b.ui-control', 'checks.log'), 'utf8');
    // R-8.10 — the line for THIS file; any old cursor_edit line used to pass.
    check('phase3:b.ui-control got the cursor_edit line for this edit',
      r.failed.length === 0 && /cursor_edit\tpass\tfrontend\/atlas_design\/panels\.jsx/.test(checks),
      `failed=${JSON.stringify(r.failed)}, last line: ${checks.trim().split(/\r?\n/).slice(-1)[0]}`);
    check('phase3:no hook answers an edit', r.outs.every((o) => o.answer === null), JSON.stringify(r.outs));
    const fresh = (fs.existsSync(OBS_DIR) ? fs.readdirSync(OBS_DIR) : []).filter((f) => !obsBefore.has(f));
    const via = fresh.map((f) => { try { return JSON.parse(fs.readFileSync(path.join(OBS_DIR, f), 'utf8')).via; } catch { return null; } });
    check('phase3:the observation is marked as a Cursor edit', via.includes('cursor'), JSON.stringify(via));
  }

  // ─── Phase 4: sessionStart → the atlas context
  {
    const r = fire('sessionStart', { session_id: `smoke-${process.pid}`, composer_mode: 'agent', is_background_agent: false });
    const ctx = r.outs.map((o) => o.answer && o.answer.additional_context).find(Boolean) || '';
    check('phase4:every hook exits 0, every answer is JSON', r.failed.length === 0 && r.invalid.length === 0, JSON.stringify(r.failed.concat(r.invalid)));
    check('phase4:additional_context carries the project, its rules and its stack',
      /## Project/.test(ctx) && /## Rules/.test(ctx) && /## Tech stack/.test(ctx), ctx.slice(0, 200));
  }

  // ─── Phase 5: the detailed action test
  {
    const r = run('node', ['tests/cursor_hooks_actions.test.mjs']);
    check('phase5:detailed action test OK', r.status === 0,
      `stderr=${r.stderr}`);
  }
} finally {
  // Restore snapshots — the headless smoke must not leak state.
  for (const [abs, content] of backup) fs.writeFileSync(abs, content);
  if (fs.existsSync(OBS_DIR)) for (const f of fs.readdirSync(OBS_DIR)) if (!obsBefore.has(f)) fs.unlinkSync(path.join(OBS_DIR, f));
}

if (failures.length) {
  console.error('cursor_live.headless.smoke: FAIL');
  failures.forEach((f) => console.error(' ✗', f));
  process.exit(1);
}
console.log('cursor_live.headless.smoke: OK (5 phases — hooks valid, drift guard refuses and stays silent otherwise, file-edit logged, context at session start, detailed suite green)');

#!/usr/bin/env node
// R-8.20 (b.agent-orchestrator) — agents on the map tell the truth about the
// agents, and the hook that feeds them can never get in an agent's way:
//   g1  what a command is: a test, a commit, a push — not a quoted «npm test»
//   g2  one hook event → one line: the tool, the kind of work, the
//       repo-relative file; never the prompt, the command or file content
//   g3  a session's lines → what the agent does now, in any arrival order;
//       a permission prompt waits for you until the tool runs; a subagent
//       does not move its parent
//   g4  who stays on the map: working agents vanish after silence, finished
//       ones a little later, a waiting one stays longest, an ended one at once
//   g5  reading the sources: session logs (a cut first line is skipped),
//       Sima's active runs on their block, day-old logs ignored
//   g6  the hook itself, in a scratch copy of the repo: one line per event,
//       nothing on stdout, exit 0 on garbage, off with SIMA_LIVE_AGENTS=0,
//       silent outside a Sima atlas, day-old logs swept when a session starts
//   g7  .claude/settings.json registers it for every event it reads, in the
//       background

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  commandFlags, toolKind, eventFromHook, reduceSession, visible, readLiveAgents, parseLines, LIMITS, sessionLogPath,
} from '../scripts/agents_live.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
const check = (name, cond, detail = '') => { if (!cond) failures.push(`${name}${detail ? ' — ' + detail : ''}`); };
const tmps = [];
const tmpdir = (p) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), p)); tmps.push(d); return d; };

try {
  // ── g1: what a command is ─────────────────────────────────────────────
  const F = (c) => Object.keys(commandFlags(c)).sort().join();
  check('g1: npm test, a selftest, playwright are tests', F('npm test') === 'test' && F('node tests/agents_live.selftest.mjs') === 'test' && F('cd x && npm run test:ui') === 'test' && F('node /opt/x/playwright/cli.js test a.spec.ts') === 'test', [F('npm test'), F('node tests/agents_live.selftest.mjs'), F('cd x && npm run test:ui')].join('|'));
  check('g1: a quoted or heredoc «npm test» is not a test run', F('echo "npm test"') === '' && F('echo "built; npm test next"') === '' && F("git commit -m 'run npm test'") === 'commit' && F("cat <<'EOF'\nnpm test\nEOF") === '', [F('echo "npm test"'), F("git commit -m 'run npm test'")].join('|'));
  check('g1: commit and push, also after cd and -C', F('git add -A && git commit -q -F -') === 'commit' && F('git -C repo push -u origin b') === 'push');
  check('g1: the kind of work by tool', toolKind('Read') === 'read' && toolKind('Grep') === 'read' && toolKind('Edit') === 'edit' && toolKind('Write') === 'edit' && toolKind('Bash', { command: 'npm test' }) === 'test' && toolKind('Bash', { command: 'ls' }) === 'command' && toolKind('WebFetch') === 'web' && toolKind('Agent') === null);

  // ── g2: one hook event → one line ─────────────────────────────────────
  const repo = '/repo';
  check('g2: not a hook payload → nothing', eventFromHook(null, { repoRoot: repo }) === null && eventFromHook({ hook_event_name: 'Stop' }, { repoRoot: repo }) === null);
  const ed = eventFromHook({ session_id: 's', hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_input: { file_path: '/repo/scripts/a.mjs', old_string: 'SECRET-OLD', new_string: 'SECRET-NEW' } }, { repoRoot: repo, now: 5 });
  check('g2: a tool event: tool, kind, repo-relative file — not the content', ed.t === 5 && ed.e === 'PreToolUse' && ed.tool === 'Edit' && ed.kind === 'edit' && ed.file === 'scripts/a.mjs' && !JSON.stringify(ed).includes('SECRET'), JSON.stringify(ed));
  const out = eventFromHook({ session_id: 's', hook_event_name: 'PreToolUse', tool_name: 'Read', tool_input: { file_path: '/etc/passwd' } }, { repoRoot: repo });
  check('g2: a file outside the repository is not recorded', out.kind === 'read' && !('file' in out), JSON.stringify(out));
  const sh = eventFromHook({ session_id: 's', hook_event_name: 'PostToolUseFailure', tool_name: 'Bash', tool_input: { command: 'TOKEN=abc npm test -- --grep secret' }, error: 'Exit code 1' }, { repoRoot: repo });
  check('g2: a command: test flag, never the command text', sh.kind === 'test' && sh.test === true && !JSON.stringify(sh).includes('abc') && !JSON.stringify(sh).includes('grep'), JSON.stringify(sh));
  const pr = eventFromHook({ session_id: 's', hook_event_name: 'UserPromptSubmit', prompt: 'my private plan' }, { repoRoot: repo });
  check('g2: the prompt is never recorded', pr.e === 'UserPromptSubmit' && !JSON.stringify(pr).includes('private'));
  const nt = eventFromHook({ session_id: 's', hook_event_name: 'Notification', notification_type: 'permission_prompt', message: 'Claude needs your permission to use Bash(rm -rf x)' }, { repoRoot: repo });
  check('g2: a notification: its type, not its message', nt.nt === 'permission_prompt' && !JSON.stringify(nt).includes('rm -rf'));
  const sub = eventFromHook({ session_id: 's', hook_event_name: 'PreToolUse', agent_id: 'sub-1', tool_name: 'Read', tool_input: { file_path: '/repo/x.md' } }, { repoRoot: repo });
  check('g2: a subagent\'s event is marked', sub.sub === 'sub-1');

  // ── g3: lines → what the agent does now ───────────────────────────────
  const L = (t, e, extra = {}) => ({ t, e, ...extra });
  const lines = [
    L(1, 'SessionStart', { src: 'startup' }), L(2, 'UserPromptSubmit'),
    L(3, 'PreToolUse', { tool: 'Read', kind: 'read', file: 'a.mjs' }),
    L(4, 'PreToolUse', { tool: 'Edit', kind: 'edit', file: 'b.mjs' }), L(5, 'PostToolUse', { tool: 'Edit', kind: 'edit', file: 'b.mjs' }),
    L(6, 'PreToolUse', { tool: 'Read', kind: 'read', file: 'c.mjs', sub: 'sub-1' }),
    L(7, 'PreToolUse', { tool: 'Bash', kind: 'test', test: true }), L(8, 'PostToolUseFailure', { tool: 'Bash', kind: 'test', test: true }),
  ];
  const s1 = reduceSession(lines);
  check('g3: the latest activity, its tool, no file for a command', s1.state === 'testing' && s1.since === 7 && s1.tool === 'Bash' && s1.file === null, JSON.stringify({ state: s1.state, since: s1.since, file: s1.file }));
  check('g3: the task counts edits and failures; the test failed', s1.task.edits === 1 && s1.task.fails === 1 && s1.test.ok === false && s1.test.t === 8);
  check('g3: files it read and edited, by the agent itself', s1.files.get('a.mjs').read === 1 && s1.files.get('b.mjs').edit === 1 && !s1.files.has('c.mjs'));
  check('g3: a subagent is counted, and does not move its parent', s1.subagents.size === 1);
  const shuffled = [lines[7], lines[2], lines[5], lines[0], lines[6], lines[3], lines[1], lines[4]];
  const s2 = reduceSession(shuffled);
  check('g3: arrival order does not matter (background hooks)', s2.state === s1.state && s2.since === s1.since && s2.task.edits === 1 && s2.task.fails === 1);
  const s3 = reduceSession([...lines, L(9, 'PreToolUse', { tool: 'Bash', kind: 'command' }), L(10, 'Notification', { nt: 'permission_prompt' })]);
  check('g3: a permission prompt: waiting for you', s3.state === 'waiting' && s3.since === 10);
  const s4 = reduceSession([...lines, L(9, 'PreToolUse', { tool: 'Bash', kind: 'command' }), L(10, 'Notification', { nt: 'permission_prompt' }), L(11, 'PostToolUse', { tool: 'Bash', kind: 'command' })]);
  check('g3: …until the tool runs', s4.state === 'command' && s4.since === 11);
  const s5 = reduceSession([...lines, L(12, 'Stop')]);
  check('g3: a finished turn is «done»; a new prompt starts a new task', s5.state === 'done' && reduceSession([...lines, L(12, 'Stop'), L(13, 'UserPromptSubmit')]).task.edits === 0);
  check('g3: an idle prompt after «done» turns it idle; compaction is its own state', reduceSession([...lines, L(12, 'Stop'), L(13, 'Notification', { nt: 'idle_prompt' })]).state === 'idle' && reduceSession([...lines, L(12, 'PreCompact')]).state === 'compacting');
  check('g3: commit and push are remembered', (() => { const s = reduceSession([L(1, 'PostToolUse', { tool: 'Bash', kind: 'command', commit: true }), L(2, 'PostToolUse', { tool: 'Bash', kind: 'command', push: true })]); return s.commitT === 1 && s.pushT === 2; })());

  // ── g4: who stays on the map ──────────────────────────────────────────
  const at = (state, updated, extra = {}) => ({ state, updated, ended: false, ...extra });
  const now = 10_000_000;
  check('g4: a working agent stays until staleMs of silence', visible(at('editing', now - LIMITS.staleMs + 1000), now) && !visible(at('editing', now - LIMITS.staleMs - 1000), now));
  check('g4: a finished one for doneMs', visible(at('done', now - LIMITS.doneMs + 1000), now) && !visible(at('done', now - LIMITS.doneMs - 1000), now));
  check('g4: a waiting one stays longest; an ended one goes at once', visible(at('waiting', now - LIMITS.staleMs * 2), now) && !visible(at('editing', now, { ended: true }), now));

  // ── g5: reading the sources ───────────────────────────────────────────
  const a5 = tmpdir('sima-live-');
  const atlas5 = path.join(a5, 'atlas');
  fs.mkdirSync(path.join(atlas5, 'run_state', 'agents'), { recursive: true });
  const t0 = Date.now();
  const log = (lines5) => lines5.map((x) => JSON.stringify(x)).join('\n') + '\n';
  fs.writeFileSync(sessionLogPath(atlas5, 'sess-A'), log([L(t0 - 5000, 'UserPromptSubmit'), L(t0 - 4000, 'PreToolUse', { tool: 'Edit', kind: 'edit', file: 'scripts/x.mjs' })]));
  fs.writeFileSync(sessionLogPath(atlas5, 'sess-old'), log([L(t0 - 2 * LIMITS.sweepMs, 'PreToolUse', { tool: 'Edit', kind: 'edit', file: 'old.mjs' })]));
  const old = (Date.now() - 2 * LIMITS.sweepMs) / 1000;
  fs.utimesSync(sessionLogPath(atlas5, 'sess-old'), old, old);
  fs.writeFileSync(sessionLogPath(atlas5, 'sess-ended'), log([L(t0 - 3000, 'PreToolUse', { tool: 'Read', kind: 'read', file: 'y.mjs' }), L(t0 - 2000, 'SessionEnd')]));
  fs.writeFileSync(path.join(atlas5, 'run_state', 'b.x__1.json'), JSON.stringify({ run_id: 'b.x__1', block_id: 'b.x', agent: 'claude', current_state: 'Running', started_at: new Date(t0 - 60000).toISOString(), last_event_at: new Date(t0 - 1000).toISOString() }));
  fs.writeFileSync(path.join(atlas5, 'run_state', 'b.y__1.json'), JSON.stringify({ run_id: 'b.y__1', block_id: 'b.y', agent: 'claude', current_state: 'Succeeded', last_event_at: new Date(t0 - 1000).toISOString() }));
  fs.writeFileSync(path.join(atlas5, 'run_state', 'chat_watch_status.json'), '{}');
  const live = readLiveAgents({ atlasRoot: atlas5, now: t0 });
  const A = live.agents.find((x) => x.id === 'claude:sess-A');
  check('g5: a Claude Code session: what, where, since', A && A.state === 'editing' && A.file === 'scripts/x.mjs' && A.since === t0 - 4000 && A.recent[0].file === 'scripts/x.mjs' && A.label === 'Claude Code', JSON.stringify(A));
  check('g5: a day-old log and an ended session are not on the map', !live.agents.some((x) => x.id === 'claude:sess-old' || x.id === 'claude:sess-ended'), live.agents.map((x) => x.id).join());
  const R = live.agents.find((x) => x.source === 'run');
  check('g5: Sima\'s active run on its block, a finished run not', R && R.block === 'b.x' && R.state === 'working' && R.run.phase === 'Running' && !live.agents.some((x) => x.block === 'b.y'), JSON.stringify(R));
  check('g5: the hook has been seen here', live.hookSeen === true && readLiveAgents({ atlasRoot: path.join(a5, 'nope') }).hookSeen === false);
  check('g5: a line cut by a concurrent write is skipped', parseLines('{"t":1,"e":"Stop"}\n{"t":2,"e":"Pre').length === 1);
  const tiny = readLiveAgents({ atlasRoot: atlas5, now: t0, limits: { ...LIMITS, tailBytes: 120 } }); // the last line whole, the one before it cut
  check('g5: reading only the tail of a long log still finds the latest state', tiny.agents.find((x) => x.id === 'claude:sess-A')?.state === 'editing', JSON.stringify(tiny.agents.map((x) => [x.id, x.state])));

  // ── g6: the hook itself, in a scratch copy of the repo ────────────────
  const r6 = tmpdir('sima-hook-');
  fs.mkdirSync(path.join(r6, 'scripts'));
  for (const f of ['agent_live_hook.mjs', 'agents_live.mjs']) fs.copyFileSync(path.join(ROOT, 'scripts', f), path.join(r6, 'scripts', f));
  const hook = (input, env = {}) => spawnSync(process.execPath, [path.join(r6, 'scripts', 'agent_live_hook.mjs')], { input, encoding: 'utf8', env: { ...process.env, ...env }, timeout: 10_000 });
  const ev6 = (name, extra = {}) => JSON.stringify({ session_id: 'abc/../x', hook_event_name: name, cwd: r6, ...extra });
  let h = hook(ev6('PreToolUse', { tool_name: 'Edit', tool_input: { file_path: path.join(r6, 'scripts', 'agents_live.mjs') } }));
  check('g6: outside a Sima atlas the hook does nothing', h.status === 0 && h.stdout === '' && !fs.existsSync(path.join(r6, 'atlas')));
  fs.mkdirSync(path.join(r6, 'atlas'));
  fs.writeFileSync(path.join(r6, 'atlas', 'graph.json'), '{"blocks":[]}');
  h = hook(ev6('PreToolUse', { tool_name: 'Edit', tool_input: { file_path: path.join(r6, 'scripts', 'agents_live.mjs') } }));
  const logFile = sessionLogPath(path.join(r6, 'atlas'), 'abc/../x');
  check('g6: one event → one line, nothing on stdout, exit 0; a session id cannot leave the folder', h.status === 0 && h.stdout === '' && path.dirname(logFile) === path.join(r6, 'atlas', 'run_state', 'agents') && parseLines(fs.readFileSync(logFile, 'utf8')).map((x) => `${x.e}:${x.kind}:${x.file}`).join() === 'PreToolUse:edit:scripts/agents_live.mjs', `${h.status} ${JSON.stringify(h.stdout)} ${fs.existsSync(logFile) && fs.readFileSync(logFile, 'utf8')}`);
  h = hook('this is not json');
  check('g6: garbage on stdin: exit 0, silent', h.status === 0 && h.stdout === '' && h.stderr === '');
  h = hook(ev6('Stop'), { SIMA_LIVE_AGENTS: '0' });
  check('g6: SIMA_LIVE_AGENTS=0 turns it off', h.status === 0 && parseLines(fs.readFileSync(logFile, 'utf8')).length === 1);
  const stale = sessionLogPath(path.join(r6, 'atlas'), 'stale-session');
  fs.writeFileSync(stale, '{"t":1,"e":"Stop"}\n');
  const st6 = (Date.now() - 2 * LIMITS.sweepMs) / 1000;
  fs.utimesSync(stale, st6, st6);
  h = hook(ev6('SessionStart', { source: 'startup' }));
  check('g6: a new session sweeps the folder\'s day-old logs — and keeps the live ones', h.status === 0 && !fs.existsSync(stale) && parseLines(fs.readFileSync(logFile, 'utf8')).length === 2);

  // ── g7: the settings ──────────────────────────────────────────────────
  const settings = JSON.parse(fs.readFileSync(path.join(ROOT, '.claude', 'settings.json'), 'utf8'));
  const wanted = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'Notification', 'PreCompact', 'Stop', 'SessionEnd'];
  const cmds = wanted.map((e) => (settings.hooks?.[e] || []).flatMap((m) => m.hooks || []).find((x) => /scripts\/agent_live_hook\.mjs/.test(x.command || '')));
  check('g7: registered for every event the reducer reads', cmds.every(Boolean), wanted.filter((e, i) => !cmds[i]).join());
  check('g7: in the background, as a command, through the project folder', cmds.every((c) => c && c.type === 'command' && c.async === true && /"\$CLAUDE_PROJECT_DIR"/.test(c.command)));
  check('g7: the script it names exists', fs.existsSync(path.join(ROOT, 'scripts', 'agent_live_hook.mjs')));
} finally {
  for (const d of tmps) fs.rmSync(d, { recursive: true, force: true });
}

if (failures.length) {
  console.error('agents_live.selftest: FAIL');
  failures.forEach((f) => console.error(' ✗', f));
  process.exit(1);
}
console.log('agents_live.selftest: OK (7 groups)');

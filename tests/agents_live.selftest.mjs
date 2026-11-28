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
//       silent outside a Sima atlas, day-old logs swept when a new session
//       starts logging, a big event (a long test output) still logged
//   g7  .claude/settings.json registers it for every event it reads, in the
//       background
//   g8  Cursor (R-8.21): its events become the same lines; a command's result
//       comes from its exit code, and no exit code means no result; never the
//       prompt, the command, a file's content or a command's output; a whole
//       chat through the commands of the real .cursor/hooks.json lands on the
//       map as Cursor, each event getting the answer Cursor needs («allow»
//       only for a read — never for a command); a doubled event in a Cursor
//       log counts once; Cursor running Claude Code's hooks is still Cursor;
//       a huge read is answered and not logged
//   g9  Codex (R-8.22): a plain shell read of a repository file is a read of
//       that file, an apply_patch an edit of the files in its headers; a
//       test's result only from the session record's exit code, by the call's
//       id (also when the command ran on in the background) — never from the
//       output's text; «waiting for you» on a permission request; «stopped»
//       when you interrupt; a whole session through the commands of the real
//       .codex/hooks.json lands on the map as Codex, printing nothing

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  commandFlags, toolKind, eventFromHook, reduceSession, visible, readLiveAgents, parseLines, LIMITS, sessionLogPath,
  eventsFromCursor, cursorLogPath,
  eventsFromCodex, codexLogPath, patchFiles, shellReadTarget, exitCodeFromRollout, waitForRolloutExitCode,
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
  for (const f of ['agent_live_hook.mjs', 'agents_live.mjs', 'cursor_hook_io.mjs']) fs.copyFileSync(path.join(ROOT, 'scripts', f), path.join(r6, 'scripts', f));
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
  h = hook(ev6('SessionStart', { source: 'resume' }));
  check('g6: an event of a session already logged sweeps nothing', h.status === 0 && fs.existsSync(stale) && parseLines(fs.readFileSync(logFile, 'utf8')).length === 2);
  h = hook(JSON.stringify({ session_id: 'fresh', hook_event_name: 'UserPromptSubmit', cwd: r6 }));
  check('g6: a new session\'s first event sweeps the folder\'s day-old logs — and keeps the live ones', h.status === 0 && !fs.existsSync(stale) && fs.existsSync(logFile) && fs.existsSync(sessionLogPath(path.join(r6, 'atlas'), 'fresh')));
  h = hook(ev6('PostToolUse', { tool_name: 'Bash', tool_input: { command: 'npm test' }, tool_response: { stdout: 'y'.repeat(300_000), exitCode: 0 } }));
  check('g6: a big event (a test run\'s long output) is still logged — the input is read as a stream, not with one read that fails on a non-blocking pipe', h.status === 0 && parseLines(fs.readFileSync(logFile, 'utf8')).some((x) => x.e === 'PostToolUse' && x.test === true && !JSON.stringify(x).includes('yyy')));

  // ── g7: the settings ──────────────────────────────────────────────────
  const settings = JSON.parse(fs.readFileSync(path.join(ROOT, '.claude', 'settings.json'), 'utf8'));
  const wanted = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'Notification', 'PreCompact', 'Stop', 'SessionEnd'];
  const cmds = wanted.map((e) => (settings.hooks?.[e] || []).flatMap((m) => m.hooks || []).find((x) => /scripts\/agent_live_hook\.mjs/.test(x.command || '')));
  check('g7: registered for every event the reducer reads', cmds.every(Boolean), wanted.filter((e, i) => !cmds[i]).join());
  check('g7: in the background, as a command, through the project folder', cmds.every((c) => c && c.type === 'command' && c.async === true && /"\$CLAUDE_PROJECT_DIR"/.test(c.command)));
  check('g7: the script it names exists', fs.existsSync(path.join(ROOT, 'scripts', 'agent_live_hook.mjs')));

  // ── g8: Cursor (R-8.21) ───────────────────────────────────────────────
  const C = (ev) => eventsFromCursor({ conversation_id: 'c1', cursor_version: '2.1.36', ...ev }, { repoRoot: repo, now: 7 });
  const sig = (xs) => xs.map((x) => [x.e, x.tool, x.kind, x.file, x.test, x.commit, x.push].filter((v) => v !== undefined).join(':')).join(' ');
  check('g8: Cursor\'s events become the same lines as Claude Code\'s',
    sig(C({ hook_event_name: 'sessionStart', composer_mode: 'agent' })) === 'SessionStart'
    && sig(C({ hook_event_name: 'beforeSubmitPrompt', prompt: 'x' })) === 'UserPromptSubmit'
    && sig(C({ hook_event_name: 'beforeReadFile', file_path: '/repo/a.mjs', content: 'x' })) === 'PreToolUse:Read:read:a.mjs'
    && sig(C({ hook_event_name: 'afterFileEdit', file_path: '/repo/b.mjs', edits: [] })) === 'PreToolUse:Edit:edit:b.mjs PostToolUse:Edit:edit:b.mjs'
    && sig(C({ hook_event_name: 'beforeShellExecution', command: 'npm test' })) === 'PreToolUse:Shell:test:true'
    && sig(C({ hook_event_name: 'preCompact' })) === 'PreCompact' && sig(C({ hook_event_name: 'stop' })) === 'Stop' && sig(C({ hook_event_name: 'sessionEnd' })) === 'SessionEnd'
    && C({ hook_event_name: 'afterAgentThought' }).length === 0 && eventsFromCursor(null).length === 0,
    sig(C({ hook_event_name: 'beforeShellExecution', command: 'npm test' })));
  const ran = (code, cmd = 'npm test') => C({ hook_event_name: 'postToolUse', tool_name: 'Shell', tool_input: { command: cmd, working_directory: '/repo' }, tool_output: JSON.stringify({ exitCode: code, stdout: 'SECRET-OUT' }), duration: 10 });
  check('g8: a command\'s result from its exit code: 0 passed, anything else failed; commit and push too', sig(ran(0)) === 'PostToolUse:Shell:test:true' && sig(ran(1)) === 'PostToolUseFailure:Shell:test:true' && sig(ran(0, 'git commit -m x && git push')) === 'PostToolUse:Shell:command:true:true', [sig(ran(0)), sig(ran(1)), sig(ran(0, 'git commit -m x && git push'))].join(' | '));
  check('g8: no exit code — no result; not a shell command — nothing', C({ hook_event_name: 'postToolUse', tool_name: 'Shell', tool_input: { command: 'npm test' }, tool_output: 'not json' }).length === 0 && C({ hook_event_name: 'postToolUse', tool_name: 'Shell', tool_input: { command: 'npm test' }, tool_output: '{"exitCode":"0"}' }).length === 0 && C({ hook_event_name: 'postToolUse', tool_name: 'Read', tool_input: {}, tool_output: '{"exitCode":0}' }).length === 0);
  const failed = (extra) => C({ hook_event_name: 'postToolUseFailure', tool_name: 'Shell', tool_input: { command: 'npm test' }, error_message: 'x', ...extra });
  check('g8: an error or a timeout failed; a denied or cancelled command has no result', sig(failed({ failure_type: 'timeout' })) === 'PostToolUseFailure:Shell:test:true' && failed({ failure_type: 'permission_denied' }).length === 0 && failed({ failure_type: 'error', is_interrupt: true }).length === 0);
  const said = JSON.stringify([C({ hook_event_name: 'beforeSubmitPrompt', prompt: 'my private plan' }), C({ hook_event_name: 'beforeReadFile', file_path: '/repo/a.mjs', content: 'SECRET-CONTENT' }), C({ hook_event_name: 'afterFileEdit', file_path: '/repo/b.mjs', edits: [{ old_string: 'SECRET-OLD', new_string: 'SECRET-NEW' }] }), C({ hook_event_name: 'beforeShellExecution', command: 'TOKEN=abc npm test -- --grep x' }), ran(0)]);
  check('g8: never the prompt, the command, a file\'s content or a command\'s output', !/private|SECRET|abc|grep/.test(said), said);
  check('g8: a file outside the repository is not recorded', !('file' in C({ hook_event_name: 'beforeReadFile', file_path: '/etc/passwd' })[0]));

  const cursorHooks = JSON.parse(fs.readFileSync(path.join(ROOT, '.cursor', 'hooks.json'), 'utf8')).hooks;
  const liveCmd = (event) => (cursorHooks[event] || []).map((h) => h.command).find((c) => /scripts\/agent_live_hook\.mjs/.test(c));
  const followed = ['sessionStart', 'beforeSubmitPrompt', 'beforeReadFile', 'afterFileEdit', 'beforeShellExecution', 'postToolUse', 'postToolUseFailure', 'preCompact', 'stop', 'sessionEnd'];
  check('g8: .cursor/hooks.json runs the hook on every event the map follows', followed.every((e) => liveCmd(e) === `node scripts/agent_live_hook.mjs --cursor=${e}`), followed.filter((e) => !liveCmd(e)).join());
  const atlas6 = path.join(r6, 'atlas');
  // as Cursor runs a command: from the project root, the event as JSON on stdin
  const cursorRun = (event, payload, env = {}) => spawnSync(process.execPath, liveCmd(event).split(/\s+/).slice(1), {
    cwd: r6, encoding: 'utf8', env: { ...process.env, ...env }, timeout: 10_000,
    input: JSON.stringify({ conversation_id: 'conv-1', generation_id: 'g', cursor_version: '2.1.36', workspace_roots: [r6], hook_event_name: event, ...payload }),
  });
  const edited = path.join(r6, 'scripts', 'agents_live.mjs');
  const chat = [
    ['sessionStart', { session_id: 'conv-1', composer_mode: 'agent', is_background_agent: false }, ''],
    ['beforeSubmitPrompt', { prompt: 'fix it', attachments: [] }, '{"continue":true}\n'],
    ['beforeReadFile', { file_path: edited, content: '…', attachments: [] }, '{"permission":"allow"}\n'],
    ['afterFileEdit', { file_path: edited, edits: [{ old_string: 'a', new_string: 'b' }] }, ''],
    ['beforeShellExecution', { command: 'npm test', cwd: r6, sandbox: false }, ''],
    ['postToolUse', { tool_name: 'Shell', tool_input: { command: 'npm test', working_directory: r6 }, tool_output: '{"exitCode":0,"stdout":"ok"}', duration: 900 }, ''],
    ['stop', { status: 'completed', loop_count: 0 }, ''],
  ];
  const wrong = chat.map(([e, p, want]) => { const h = cursorRun(e, p); return h.status === 0 && h.stdout === want ? null : `${e}: ${h.status} ${JSON.stringify(h.stdout)} ${h.stderr}`; }).filter(Boolean);
  check('g8: each event gets the answer Cursor needs — «allow» only for a read, nothing for a command', wrong.length === 0, wrong.join(' | '));
  const c8 = readLiveAgents({ atlasRoot: atlas6 });
  const cur = c8.agents.find((x) => x.id === 'cursor:conv-1');
  check('g8: the chat is on the map as Cursor: done, its test passed, its edit and its file', cur && cur.agent === 'cursor' && cur.label === 'Cursor' && cur.state === 'done' && cur.test?.ok === true && cur.edits === 1 && cur.recent.some((f) => f.file === 'scripts/agents_live.mjs' && f.read === 1 && f.edit === 1) && c8.cursorSeen === true && fs.existsSync(cursorLogPath(atlas6, 'conv-1')), JSON.stringify(cur));
  cursorRun('beforeSubmitPrompt', { prompt: 'again' });
  cursorRun('beforeShellExecution', { command: 'npm test' });
  cursorRun('postToolUse', { tool_name: 'Shell', tool_input: { command: 'npm test' }, tool_output: '{"exitCode":1,"stdout":"1 failed"}' });
  const cur2 = readLiveAgents({ atlasRoot: atlas6 }).agents.find((x) => x.id === 'cursor:conv-1');
  check('g8: a test that exits 1 failed', cur2 && cur2.test?.ok === false && cur2.state === 'testing' && cur2.fails === 1, JSON.stringify(cur2));
  const doubled = [L(1, 'UserPromptSubmit'), L(2, 'PostToolUse', { tool: 'Edit', kind: 'edit', file: 'b.mjs' }), L(40, 'PostToolUse', { tool: 'Edit', kind: 'edit', file: 'b.mjs' })];
  check('g8: in a Cursor log the same line twice within a moment is one event; a Claude Code log is never thinned', reduceSession(doubled, { dedupe: true }).task.edits === 1 && reduceSession(doubled).task.edits === 2 && reduceSession([...doubled, L(3000, 'PostToolUse', { tool: 'Edit', kind: 'edit', file: 'b.mjs' })], { dedupe: true }).task.edits === 2);
  const a8 = path.join(tmpdir('sima-live8-'), 'atlas');
  fs.mkdirSync(path.join(a8, 'run_state', 'agents'), { recursive: true });
  const t8 = Date.now();
  const twice = log(doubled.map((x) => ({ ...x, t: t8 - 5000 + x.t })));
  fs.writeFileSync(cursorLogPath(a8, 'dup'), twice);
  fs.writeFileSync(sessionLogPath(a8, 'dup'), twice);
  const r8 = readLiveAgents({ atlasRoot: a8, now: t8 });
  check('g8: …and the reader thins only Cursor\'s logs', r8.agents.find((x) => x.id === 'cursor:dup')?.edits === 1 && r8.agents.find((x) => x.id === 'claude:dup')?.edits === 2, JSON.stringify(r8.agents.map((x) => [x.id, x.edits])));
  const viaClaude = spawnSync(process.execPath, [path.join(r6, 'scripts', 'agent_live_hook.mjs')], { encoding: 'utf8', timeout: 10_000, input: JSON.stringify({ conversation_id: 'conv-2', cursor_version: '2.1.36', hook_event_name: 'PreToolUse', tool_name: 'Read', tool_input: { file_path: edited } }) });
  const l2 = fs.existsSync(cursorLogPath(atlas6, 'conv-2')) ? parseLines(fs.readFileSync(cursorLogPath(atlas6, 'conv-2'), 'utf8')) : [];
  check('g8: Cursor running Claude Code\'s hooks: filed under Cursor by its conversation, no answer printed', viaClaude.status === 0 && viaClaude.stdout === '' && l2.length === 1 && l2[0].e === 'PreToolUse' && l2[0].file === 'scripts/agents_live.mjs' && !fs.existsSync(sessionLogPath(atlas6, 'conv-2')), JSON.stringify(l2));
  const off8 = cursorRun('beforeReadFile', { conversation_id: 'conv-off', file_path: edited, content: '' }, { SIMA_LIVE_AGENTS: '0' });
  check('g8: off (SIMA_LIVE_AGENTS=0): the answer is still given, nothing is logged', off8.status === 0 && off8.stdout === '{"permission":"allow"}\n' && !fs.existsSync(cursorLogPath(atlas6, 'conv-off')));
  const big = spawnSync(process.execPath, [path.join(r6, 'scripts', 'agent_live_hook.mjs'), '--cursor=beforeReadFile'], { encoding: 'utf8', timeout: 30_000, input: JSON.stringify({ conversation_id: 'conv-big', hook_event_name: 'beforeReadFile', file_path: edited, content: 'x'.repeat(16 * 1024 * 1024 + 1) }) });
  check('g8: a huge read is still answered, and not logged', big.status === 0 && big.stdout === '{"permission":"allow"}\n' && !fs.existsSync(cursorLogPath(atlas6, 'conv-big')), `${big.status} ${JSON.stringify(big.stdout)}`);
  check('g8: a chat you stopped is «stopped», not «finished»', sig(C({ hook_event_name: 'stop', status: 'aborted' })) === 'Interrupt' && reduceSession([L(1, 'UserPromptSubmit'), L(2, 'Interrupt')]).state === 'stopped' && visible({ state: 'stopped', updated: 1000, ended: false }, 1000 + LIMITS.doneMs - 1) && !visible({ state: 'stopped', updated: 1000, ended: false }, 1000 + LIMITS.doneMs + 1));

  // ── g9: Codex (R-8.22) ────────────────────────────────────────────────
  const X = (ev, opts = {}) => eventsFromCodex({ session_id: 'cx1', turn_id: 't1', model: 'm', permission_mode: 'default', transcript_path: null, cwd: r6, ...ev }, { repoRoot: r6, now: 9, ...opts });
  const bash = (command, extra = {}) => ({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command }, tool_use_id: 'c1', ...extra });
  const one = (xs) => sig(xs);
  check('g9: a plain read of a repository file is reading that file — through sed -n, cat, nl, rg with a path', one(X(bash("sed -n '1,200p' scripts/agents_live.mjs"))) === 'PreToolUse:Bash:read:scripts/agents_live.mjs' && one(X(bash('cat scripts/agents_live.mjs'))) === 'PreToolUse:Bash:read:scripts/agents_live.mjs' && one(X(bash("nl -ba scripts/agents_live.mjs | sed -n '1,80p'"))) === 'PreToolUse:Bash:read:scripts/agents_live.mjs' && one(X(bash('rg -n "eventsFromCodex" scripts/agents_live.mjs'))) === 'PreToolUse:Bash:read:scripts/agents_live.mjs', [one(X(bash("sed -n '1,200p' scripts/agents_live.mjs"))), one(X(bash("nl -ba scripts/agents_live.mjs | sed -n '1,80p'")))].join(' | '));
  check('g9: …a search without a file, or a file outside the repository, is reading with no file', one(X(bash('rg -n "TODO"'))) === 'PreToolUse:Bash:read' && one(X(bash('cat /etc/hostname'))) === 'PreToolUse:Bash:read' && shellReadTarget('cat nope.txt', r6, r6)?.file === undefined);
  check('g9: …what writes, edits in place or is not one plain command is a command', one(X(bash('cat a > scripts/agents_live.mjs'))) === 'PreToolUse:Bash:command' && one(X(bash("sed -i 's/a/b/' scripts/agents_live.mjs"))) === 'PreToolUse:Bash:command' && one(X(bash("sed -n -i '1d' scripts/agents_live.mjs"))) === 'PreToolUse:Bash:command' && one(X(bash('cd scripts && cat agents_live.mjs'))) === 'PreToolUse:Bash:command' && one(X(bash('cat "$F"'))) === 'PreToolUse:Bash:command' && one(X(bash('npm test'))) === 'PreToolUse:Bash:test:true');
  const patch = '*** Begin Patch\n*** Update File: scripts/agents_live.mjs\n@@\n-SECRET-OLD\n+SECRET-NEW\n*** Add File: notes/new.md\n+SECRET-ADDED\n*** Delete File: /etc/passwd\n*** End Patch\n';
  check('g9: an apply_patch is an edit of the repository files in its headers (one outside is dropped)', JSON.stringify(patchFiles(patch)) === '["scripts/agents_live.mjs","notes/new.md","/etc/passwd"]' && one(X({ hook_event_name: 'PostToolUse', tool_name: 'apply_patch', tool_input: { command: patch }, tool_response: 'Success. Updated the following files:', tool_use_id: 'c2' })) === 'PostToolUse:Edit:edit:scripts/agents_live.mjs PostToolUse:Edit:edit:notes/new.md');
  check('g9: …and a patch run through the shell is an edit too', one(X(bash(`apply_patch <<'EOF'\n${patch}EOF`))) === 'PreToolUse:Edit:edit:scripts/agents_live.mjs PreToolUse:Edit:edit:notes/new.md');
  const post = (exitCode, command = 'npm test') => X({ hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command }, tool_response: 'all tests passed', tool_use_id: 'c3' }, { exitCode });
  check('g9: a test passed only with exit code 0, failed with another; without one — no result, no commit, no push', one(post(0)) === 'PostToolUse:Bash:test:true' && one(post(1)) === 'PostToolUseFailure:Bash:test:true' && one(post(null)) === 'PostToolUse:Bash:test' && one(post(null, 'git commit -m x && git push')) === 'PostToolUse:Bash:command' && one(post(0, 'git commit -m x && git push')) === 'PostToolUse:Bash:command:true:true', [one(post(null)), one(post(null, 'git commit -m x && git push'))].join(' | '));
  check('g9: a permission request is «waiting for you»; an interrupt «stopped»; a subagent counted and not moving its parent', one(X({ hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'rm -rf build' } })) === 'Notification' && X({ hook_event_name: 'PermissionRequest' })[0].nt === 'permission_prompt' && one(X({ hook_event_name: 'Interrupt' })) === 'Interrupt' && X({ hook_event_name: 'SubagentStart', agent_id: 'sa1', agent_type: 'explorer' })[0].sub === 'sa1' && X({ ...bash('cat scripts/agents_live.mjs'), agent_id: 'sa1' })[0].sub === 'sa1');
  const saidCx = JSON.stringify([X({ hook_event_name: 'UserPromptSubmit', prompt: 'my private plan' }), X(bash('TOKEN=abc npm test -- --grep x')), X({ hook_event_name: 'PostToolUse', tool_name: 'apply_patch', tool_input: { command: patch }, tool_response: 'SECRET-OUT' }), post(0), X({ hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'rm -rf SECRET-DIR' } })]);
  check('g9: never the prompt, the command, the patch or a command\'s output', !/private|SECRET|abc|grep|rm -rf/.test(saidCx), saidCx);
  check('g9: not a Codex event → nothing', eventsFromCodex(null).length === 0 && eventsFromCodex({ hook_event_name: 'Stop' }).length === 0 && X({ hook_event_name: 'PreModelRequest' }).length === 0);

  const R_ = (p) => JSON.stringify({ timestamp: '2026-11-28T00:00:00Z', type: 'response_item', payload: p });
  const fco = (id, output) => R_({ type: 'function_call_output', call_id: id, output });
  const rollout = [
    JSON.stringify({ timestamp: 't', type: 'session_meta', payload: { id: 'cx1' } }),
    R_({ type: 'function_call', name: 'exec_command', arguments: '{"cmd":"npm test"}', call_id: 'call_ok' }),
    fco('call_ok', 'Chunk ID: a1\nWall time: 1.2000 seconds\nProcess exited with code 0\nOriginal token count: 9\nOutput:\nall passed\n'),
    fco('call_bad', 'Wall time: 0.4000 seconds\nProcess exited with code 2\nOutput:\nboom\n'),
    fco('call_bg', 'Chunk ID: b1\nWall time: 10.0000 seconds\nProcess running with session ID 7\nOutput:\nProcess exited with code 0\n'),
    R_({ type: 'function_call', name: 'write_stdin', arguments: '{"session_id":7,"chars":""}', call_id: 'call_poll' }),
    fco('call_poll', 'Chunk ID: b2\nWall time: 5.0000 seconds\nProcess exited with code 1\nOutput:\n1 failed\n'),
    fco('call_fake', 'npm test\nProcess exited with code 0\nall good'),
    fco('call_old', JSON.stringify({ output: 'ok', metadata: { exit_code: 0, duration_seconds: 0.1 } })),
    JSON.stringify({ timestamp: 't', type: 'event_msg', payload: { type: 'exec_command_end', call_id: 'call_ev', exit_code: 3 } }),
    '{"timestamp":"t","type":"response_item","payload":{"type":"function_call_output","call_id":"cut',
  ].join('\n');
  check('g9: the exit code from the session record, by the call\'s id — its own output, or the poll that saw a background command end', exitCodeFromRollout(rollout, 'call_ok') === 0 && exitCodeFromRollout(rollout, 'call_bad') === 2 && exitCodeFromRollout(rollout, 'call_bg') === 1 && exitCodeFromRollout(rollout, 'call_old') === 0 && exitCodeFromRollout(rollout, 'call_ev') === 3, [exitCodeFromRollout(rollout, 'call_ok'), exitCodeFromRollout(rollout, 'call_bg')].join());
  check('g9: …never from the output\'s own text, another call, or a record that does not say', exitCodeFromRollout(rollout, 'call_fake') === null && exitCodeFromRollout(rollout, 'call_none') === null && exitCodeFromRollout(rollout, null) === null && exitCodeFromRollout('', 'call_ok') === null);
  const tr9 = path.join(r6, 'rollout-2026-11-28T00-00-00-cx1.jsonl');
  fs.writeFileSync(tr9, `${rollout.split('\n').slice(0, 2).join('\n')}\n`);
  setTimeout(() => fs.appendFileSync(tr9, `${fco('call_late', 'Wall time: 0.1000 seconds\nProcess exited with code 0\nOutput:\nok\n')}\n`), 250);
  const late = await waitForRolloutExitCode(tr9, 'call_late', { waitMs: 3000, stepMs: 50 });
  const never = await waitForRolloutExitCode(tr9, 'call_never', { waitMs: 200, stepMs: 50 });
  check('g9: the record is written in the background: the hook waits for the line, and gives up without a result', late === 0 && never === null && (await waitForRolloutExitCode(path.join(r6, 'nope.txt'), 'call_ok')) === null, `${late} ${never}`);

  // a whole session through the commands of the real .codex/hooks.json, as Codex runs them: through a shell, in the tool's folder
  const codexHooks = JSON.parse(fs.readFileSync(path.join(ROOT, '.codex', 'hooks.json'), 'utf8'));
  const cxCmd = (event) => (codexHooks.hooks?.[event] || []).flatMap((g) => g.hooks || []).map((h) => h.command).find((c) => /scripts\/agent_live_hook\.mjs/.test(c || ''));
  const cxEvents = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PermissionRequest', 'PostToolUse', 'PreCompact', 'SubagentStart', 'Stop', 'Interrupt', 'SessionEnd'];
  check('g9: .codex/hooks.json runs the hook on every event the map follows, from the repository root, as --codex', cxEvents.every((e) => cxCmd(e) && /git rev-parse --show-toplevel/.test(cxCmd(e)) && / --codex$/.test(cxCmd(e))), cxEvents.filter((e) => !cxCmd(e)).join());
  const HANDLER_KEYS = new Set(['type', 'command', 'commandWindows', 'timeout', 'async', 'statusMessage', 'onFailure', 'additionalContextLimit']);
  const CODEX_EVENTS = new Set(['PreModelRequest', 'PostModelRequest', 'PreToolUse', 'PermissionRequest', 'PostToolUse', 'PreCompact', 'PostCompact', 'SessionStart', 'SessionEnd', 'UserPromptSubmit', 'SubagentStart', 'SubagentStop', 'Stop', 'Interrupt']);
  const handlers = Object.entries(codexHooks.hooks || {}).flatMap(([e, gs]) => gs.flatMap((g) => (g.hooks || []).map((h) => [e, h])));
  check('g9: …only what Codex reads: description and hooks on top (any other key breaks the whole file), its own event names, known handler keys', Object.keys(codexHooks).every((k) => k === 'description' || k === 'hooks') && Object.keys(codexHooks.hooks).every((e) => CODEX_EVENTS.has(e)) && handlers.every(([, h]) => h.type === 'command' && Object.keys(h).every((k) => HANDLER_KEYS.has(k))));
  check('g9: …in the background, except SessionEnd and Interrupt, which Codex always waits for (3 s at most)', handlers.every(([e, h]) => (e === 'SessionEnd' || e === 'Interrupt' ? !h.async && h.timeout <= 3 : h.async === true)));
  const r9 = r6;
  spawnSync('git', ['init', '-q'], { cwd: r9 });
  fs.mkdirSync(path.join(r9, 'scripts', 'deep'), { recursive: true });
  const cxRun = (event, payload, { cwd = r9, env = {} } = {}) => spawnSync('/bin/sh', ['-c', cxCmd(event)], {
    cwd, encoding: 'utf8', env: { ...process.env, ...env }, timeout: 15_000,
    input: JSON.stringify({ session_id: 'cx-sess', turn_id: 'turn-1', model: 'gpt', permission_mode: 'default', transcript_path: null, cwd: r9, hook_event_name: event, ...payload }),
  });
  const trSess = path.join(r9, 'rollout-2026-11-28T00-00-00-cx-sess.jsonl');
  fs.writeFileSync(trSess, `${fco('call_test', 'Chunk ID: z\nWall time: 2.0000 seconds\nProcess exited with code 0\nOutput:\n12 passed\n')}\n`);
  const session = [
    ['SessionStart', { source: 'startup' }],
    ['UserPromptSubmit', { prompt: 'fix the reader' }],
    ['PreToolUse', { tool_name: 'Bash', tool_input: { command: "sed -n '1,120p' scripts/agents_live.mjs" }, tool_use_id: 'call_read' }, { cwd: path.join(r9, 'scripts', 'deep') }],
    ['PostToolUse', { tool_name: 'Bash', tool_input: { command: "sed -n '1,120p' scripts/agents_live.mjs" }, tool_response: '// R-8.20 …', tool_use_id: 'call_read' }],
    ['PreToolUse', { tool_name: 'apply_patch', tool_input: { command: patch }, tool_use_id: 'call_patch' }],
    ['PostToolUse', { tool_name: 'apply_patch', tool_input: { command: patch }, tool_response: 'Success.', tool_use_id: 'call_patch' }],
    ['PreToolUse', { tool_name: 'Bash', tool_input: { command: 'npm test' }, tool_use_id: 'call_test' }],
  ];
  const noisy = session.map(([e, p, o]) => { const h = cxRun(e, p, o); return h.status === 0 && h.stdout === '' ? null : `${e}: ${h.status} ${JSON.stringify(h.stdout)} ${h.stderr}`; }).filter(Boolean);
  check('g9: every event: exit 0 and not a word on stdout (Codex adds a hook\'s text to the conversation) — also from a subfolder', noisy.length === 0, noisy.join(' | '));
  cxRun('PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'npm test' } });
  const w9 = readLiveAgents({ atlasRoot: atlas6 }).agents.find((x) => x.id === 'codex:cx-sess');
  check('g9: a permission request: the session waits for you', w9 && w9.state === 'waiting', JSON.stringify(w9 && w9.state));
  cxRun('PostToolUse', { tool_name: 'Bash', tool_input: { command: 'npm test' }, tool_response: '12 passed', tool_use_id: 'call_test', transcript_path: trSess });
  cxRun('Stop', { stop_hook_active: false, last_assistant_message: 'done' });
  const c9 = readLiveAgents({ atlasRoot: atlas6 });
  const cx = c9.agents.find((x) => x.id === 'codex:cx-sess');
  check('g9: the session is on the map as Codex: done, its test passed by the record, its read and its edit of the file', cx && cx.agent === 'codex' && cx.label === 'Codex' && cx.state === 'done' && cx.test?.ok === true && cx.edits === 2 && cx.recent.some((f) => f.file === 'scripts/agents_live.mjs' && f.read === 1 && f.edit === 1) && c9.codexSeen === true && fs.existsSync(codexLogPath(atlas6, 'cx-sess')), JSON.stringify(cx));
  cxRun('UserPromptSubmit', { prompt: 'again' });
  cxRun('PreToolUse', { tool_name: 'Bash', tool_input: { command: 'npm test' }, tool_use_id: 'call_test2' });
  cxRun('PostToolUse', { tool_name: 'Bash', tool_input: { command: 'npm test' }, tool_response: '12 passed', tool_use_id: 'call_test2', transcript_path: null });
  cxRun('Interrupt', {});
  const cx2 = readLiveAgents({ atlasRoot: atlas6 }).agents.find((x) => x.id === 'codex:cx-sess');
  check('g9: no record of the exit code — no result (the last one stays); you stopped it — «stopped»', cx2 && cx2.state === 'stopped' && cx2.test?.ok === true && cx2.test.t === cx.test.t, JSON.stringify(cx2 && [cx2.state, cx2.test]));
  cxRun('SessionEnd', { reason: 'other' });
  check('g9: an ended session leaves the map', !readLiveAgents({ atlasRoot: atlas6 }).agents.some((x) => x.id === 'codex:cx-sess'));
} finally {
  for (const d of tmps) fs.rmSync(d, { recursive: true, force: true });
}

if (failures.length) {
  console.error('agents_live.selftest: FAIL');
  failures.forEach((f) => console.error(' ✗', f));
  process.exit(1);
}
console.log('agents_live.selftest: OK (9 groups)');

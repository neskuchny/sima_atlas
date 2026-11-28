// R-8.20 (b.agent-orchestrator) — agents on the map: what each coding agent
// is doing right now, from what the agents report themselves. Nothing is
// guessed from timing or from the terminal.
//
// Two local sources:
//   * Claude Code — the hooks in .claude/settings.json run
//     agent_live_hook.mjs on every event, and it appends ONE line to
//     atlas/run_state/agents/<session>.jsonl: the event, the tool, the kind of
//     work (reading, editing, testing, a command, the web), the repo-relative
//     file, and whether a command was a test, a commit or a push. Never the
//     prompt, the command or a file's content.
//   * Sima's own runs — atlas/run_state/<run>.json (run_state.mjs): the block
//     a run works on and its phase.
//
// The hooks run in the background and their order is not guaranteed, so the
// hook only appends; the state is reduced here, from events sorted by time.
// This module imports nothing but node built-ins: the hook loads it on every
// tool call and must start fast.

import fs from 'node:fs';
import path from 'node:path';

export const agentsDir = (atlasRoot) => path.join(atlasRoot, 'run_state', 'agents');
export const sessionLogPath = (atlasRoot, sessionId) =>
  path.join(agentsDir(atlasRoot), `${String(sessionId || 'unknown').replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 80)}.jsonl`);

// ── one hook event → one line ──────────────────────────────────────────────
const READ = new Set(['Read', 'Grep', 'Glob', 'LS', 'NotebookRead']);
const EDIT = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);
const WEB = new Set(['WebSearch', 'WebFetch']);
// A command counts where a command starts: the line's start or after ; & | (
// — not inside quoted text or a heredoc («echo "npm test"» is not a test run).
const AT = String.raw`(?:^|[;&|(]\s*)(?:\w+=\S+\s+)*`;
const TEST = new RegExp(AT + String.raw`(?:(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?test(?::[\w:-]+)?\b|(?:npx|bunx)\s+(?:vitest|jest|playwright\s+test)\b|node\s+(?:--?\S+\s+)*\S*(?:tests?/|selftest|smoke|\.test\.|\.spec\.|playwright\S*\s+test)\S*|vitest\b|jest\b|pytest\b|playwright\s+test\b|cargo\s+test\b|go\s+test\b)`, 'm');
const COMMIT = new RegExp(AT + String.raw`git\s+(?:-C\s+\S+\s+)?commit\b`, 'm');
const PUSH = new RegExp(AT + String.raw`git\s+(?:-C\s+\S+\s+)?push\b`, 'm');
const bare = (cmd) => String(cmd || '')
  .replace(/<<-?\s*['"]?(\w+)['"]?[^\n]*\n[\s\S]*?\n\s*\1\b/g, ' ') // heredoc bodies
  .replace(/'[^']*'|"(?:\\.|[^"\\])*"/g, "''"); // quoted text
export function commandFlags(cmd) {
  const c = bare(cmd);
  const out = {};
  if (TEST.test(c)) out.test = true;
  if (COMMIT.test(c)) out.commit = true;
  if (PUSH.test(c)) out.push = true;
  return out;
}
export function toolKind(tool, input = {}) {
  if (EDIT.has(tool)) return 'edit';
  if (READ.has(tool)) return 'read';
  if (tool === 'Bash') return commandFlags(input.command).test ? 'test' : 'command';
  if (WEB.has(tool)) return 'web';
  return null; // Agent, TodoWrite, Skill, AskUserQuestion …: the activity stays
}
/** The repo-relative path of a tool's file, or null when it is outside the repository. */
export function repoRel(p, repoRoot) {
  if (!p || typeof p !== 'string' || !repoRoot) return null;
  const rel = path.relative(repoRoot, path.resolve(repoRoot, p));
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return rel.split(path.sep).join('/');
}
const cut = (s, n) => String(s ?? '').slice(0, n);
/** One line of the session log from one Claude Code hook payload — or null when it is not one. */
export function eventFromHook(ev, { repoRoot, now = Date.now() } = {}) {
  if (!ev || typeof ev !== 'object' || !ev.hook_event_name || !ev.session_id) return null;
  const e = cut(ev.hook_event_name, 40);
  const out = { t: now, e };
  if (ev.agent_id) out.sub = cut(ev.agent_id, 64); // a subagent's own event
  if (e === 'PreToolUse' || e === 'PostToolUse' || e === 'PostToolUseFailure') {
    const tool = cut(ev.tool_name, 64);
    const input = ev.tool_input && typeof ev.tool_input === 'object' ? ev.tool_input : {};
    out.tool = tool;
    const kind = toolKind(tool, input);
    if (kind) out.kind = kind;
    const file = repoRel(input.file_path || input.notebook_path, repoRoot);
    if (file) out.file = file;
    if (tool === 'Bash') Object.assign(out, commandFlags(input.command));
  }
  if (e === 'Notification') out.nt = cut(ev.notification_type, 40) || 'notice';
  if (e === 'SessionStart') out.src = cut(ev.source, 20);
  return out;
}

// ── a session's lines → what the agent is doing ────────────────────────────
const STATE_OF = { read: 'reading', edit: 'editing', test: 'testing', command: 'command', web: 'web' };
export const WORKING = new Set(['thinking', 'reading', 'editing', 'testing', 'command', 'web', 'compacting']);
export function reduceSession(lines) {
  const ev = [...lines].filter((x) => x && Number.isFinite(x.t)).sort((a, b) => a.t - b.t);
  const s = {
    state: 'idle', since: 0, started: null, updated: 0, ended: false,
    file: null, tool: null, task: { started: null, edits: 0, fails: 0 },
    test: null, commitT: null, pushT: null, files: new Map(), subagents: new Set(),
  };
  const set = (st, t) => { if (s.state !== st) { s.state = st; s.since = t; } };
  for (const x of ev) {
    s.updated = Math.max(s.updated, x.t);
    if (x.sub) { s.subagents.add(x.sub); continue; } // a subagent works; the agent's own activity stays
    switch (x.e) {
      case 'SessionStart': if (s.started == null) s.started = x.t; set('idle', x.t); break;
      case 'UserPromptSubmit': s.task = { started: x.t, edits: 0, fails: 0 }; s.file = null; s.tool = null; set('thinking', x.t); break;
      case 'PreToolUse':
        if (x.kind) { set(STATE_OF[x.kind], x.t); s.tool = x.tool; s.file = x.file || null; }
        if (x.file) {
          const f = s.files.get(x.file) || { read: 0, edit: 0, last: 0 };
          f[x.kind === 'edit' ? 'edit' : 'read'] += 1;
          f.last = x.t;
          s.files.set(x.file, f);
        }
        break;
      case 'PostToolUse':
        if (s.state === 'waiting') set(STATE_OF[x.kind] || 'thinking', x.t); // the permission was given
        if (x.kind === 'edit') s.task.edits += 1;
        if (x.test) s.test = { ok: true, t: x.t };
        if (x.commit) s.commitT = x.t;
        if (x.push) s.pushT = x.t;
        break;
      case 'PostToolUseFailure':
        if (s.state === 'waiting') set(STATE_OF[x.kind] || 'thinking', x.t);
        s.task.fails += 1;
        if (x.test) s.test = { ok: false, t: x.t };
        break;
      case 'Notification':
        if (x.nt === 'permission_prompt' || x.nt === 'elicitation_dialog') set('waiting', x.t);
        else if (x.nt === 'idle_prompt' && s.state === 'done') set('idle', x.t);
        break;
      case 'PreCompact': set('compacting', x.t); break;
      case 'Stop': set('done', x.t); break;
      case 'SessionEnd': s.ended = true; break;
      default: break;
    }
  }
  return s;
}

// ── reading the sources ────────────────────────────────────────────────────
export const LIMITS = {
  tailBytes: 64 * 1024, // a session's recent past is enough to know where it is now
  staleMs: 20 * 60 * 1000, // working, but nothing for 20 minutes: the session is gone
  doneMs: 15 * 60 * 1000, // «finished» stays on the map this long
  sweepMs: 24 * 60 * 60 * 1000, // logs older than a day are removed when a session starts
};
function readTail(file, bytes) {
  const fd = fs.openSync(file, 'r');
  try {
    const size = fs.fstatSync(fd).size;
    const start = Math.max(0, size - bytes);
    const buf = Buffer.alloc(size - start);
    fs.readSync(fd, buf, 0, buf.length, start);
    const text = buf.toString('utf8');
    return start > 0 ? text.slice(text.indexOf('\n') + 1) : text; // drop a cut first line
  } finally { fs.closeSync(fd); }
}
export function parseLines(text) {
  const out = [];
  for (const l of String(text || '').split('\n')) {
    if (!l.trim()) continue;
    try { out.push(JSON.parse(l)); } catch { /* a line cut by a concurrent write */ }
  }
  return out;
}
/** Still on the map? Working agents vanish after staleMs of silence, finished and idle ones after doneMs. */
export function visible(s, now, limits = LIMITS) {
  if (s.ended || !s.updated) return false;
  const quiet = now - s.updated;
  if (s.state === 'waiting') return quiet < limits.staleMs * 3; // a question waits for you
  if (WORKING.has(s.state)) return quiet < limits.staleMs;
  return quiet < limits.doneMs;
}
const RUN_ACTIVE = new Set(['PreparingWorkspace', 'LaunchingAgent', 'Running', 'Verifying']);
/**
 * What the agents are doing now: { agents: [...], hookSeen }.
 * An agent: { id, agent, label, source, state, since, updated, file, tool,
 * recent: [{ file, read, edit, last }], edits, fails, test, commitT, pushT,
 * subagents, block?, run? }. Files stay repo-relative; placing them on the
 * map is the canvas's job (it holds the map).
 */
export function readLiveAgents({ atlasRoot, now = Date.now(), limits = LIMITS } = {}) {
  const agents = [];
  const dir = agentsDir(atlasRoot);
  let names = [];
  try { names = fs.readdirSync(dir).filter((n) => n.endsWith('.jsonl')); } catch { /* no hook has run here */ }
  for (const n of names) {
    const file = path.join(dir, n);
    let st;
    try { st = fs.statSync(file); } catch { continue; }
    if (now - st.mtimeMs > limits.sweepMs) continue;
    let s;
    try { s = reduceSession(parseLines(readTail(file, limits.tailBytes))); } catch { continue; }
    if (!visible(s, now, limits)) continue;
    const id = n.replace(/\.jsonl$/, '');
    agents.push({
      id: `claude:${id}`, agent: 'claude-code', label: 'Claude Code', source: 'hook',
      state: s.state, since: s.since, updated: s.updated, file: s.file, tool: s.tool,
      recent: [...s.files].map(([f, v]) => ({ file: f, ...v })).sort((a, b) => b.last - a.last).slice(0, 6),
      edits: s.task.edits, fails: s.task.fails, test: s.test, commitT: s.commitT, pushT: s.pushT,
      subagents: s.subagents.size,
    });
  }
  // Sima's own runs: the block, the phase — no file, the run does not say
  let runs = [];
  try { runs = fs.readdirSync(path.join(atlasRoot, 'run_state')).filter((n) => n.endsWith('.json') && !n.startsWith('chat_watch')); } catch { /* none */ }
  for (const n of runs) {
    let r;
    try { r = JSON.parse(fs.readFileSync(path.join(atlasRoot, 'run_state', n), 'utf8')); } catch { continue; }
    if (!r || !r.block_id || !RUN_ACTIVE.has(r.current_state)) continue;
    const last = Date.parse(r.last_event_at || r.started_at || '') || 0;
    if (!last || now - last > limits.staleMs * 3) continue;
    agents.push({
      id: `run:${r.run_id || n.replace(/\.json$/, '')}`, agent: String(r.agent || 'agent'), label: `Sima · ${r.agent || 'agent'}`, source: 'run',
      state: r.current_state === 'Verifying' ? 'testing' : r.current_state === 'Running' ? 'working' : 'starting',
      since: Date.parse(r.started_at || '') || last, updated: last, file: null, tool: null, recent: [],
      edits: 0, fails: 0, test: null, commitT: null, pushT: null, subagents: 0,
      block: r.block_id, run: { id: r.run_id || null, phase: r.current_state },
    });
  }
  agents.sort((a, b) => b.updated - a.updated);
  return { agents, hookSeen: names.length > 0 };
}

/** Removes session logs nobody wrote to for a day (a session that ended without SessionEnd). */
export function sweepOldLogs(atlasRoot, now = Date.now(), limits = LIMITS) {
  const dir = agentsDir(atlasRoot);
  let names = [];
  try { names = fs.readdirSync(dir); } catch { return 0; }
  let n = 0;
  for (const name of names) {
    if (!name.endsWith('.jsonl')) continue;
    const p = path.join(dir, name);
    try { if (now - fs.statSync(p).mtimeMs > limits.sweepMs) { fs.unlinkSync(p); n += 1; } } catch { /* raced with a hook */ }
  }
  return n;
}

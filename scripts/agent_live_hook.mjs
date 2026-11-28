#!/usr/bin/env node
// R-8.20 (b.agent-orchestrator) — Claude Code hook: tells the code map what
// this agent is doing right now.
//
// Registered in .claude/settings.json for SessionStart, UserPromptSubmit,
// PreToolUse, PostToolUse, PostToolUseFailure, Notification, PreCompact, Stop
// and SessionEnd, with "async": true: Claude Code does not wait for it, and
// nothing it does can change a tool call or a permission.
//
// It reads the event on stdin and appends ONE line to
// atlas/run_state/agents/<session>.jsonl (git ignores the folder): the event,
// the tool, the kind of work, the repo-relative file, and whether a command
// was a test, a commit or a push. Never the prompt, the command or a file's
// content. The state is reduced when the canvas reads it (agents_live.mjs):
// background hooks arrive in any order, so the hook only appends.
//
// A session's first event also removes the folder's logs nobody wrote to for a
// day — its own runtime state, nothing else. Prints nothing, always exits 0.
// SIMA_LIVE_AGENTS=0 turns it off.
//
// R-8.21 — Cursor runs it from .cursor/hooks.json as `--cursor=<event>` and
// files the chat under cursor__<conversation>.jsonl. For Cursor a permission
// event answered with anything but valid JSON is BLOCKED, so the answer comes
// first, before anything is read, and it is what cursor_hook_io.mjs's
// passAnswer says: «allow» for a file read (reads have no approval of their
// own), {"continue":true} for a prompt, and NOTHING for a shell command — an
// observer never grants a command; the user's own approval decides. No output
// counts as a failed hook, and a failed hook lets the action through: whatever
// happens next, the agent goes on. A payload with Cursor's marks that arrives
// through Claude Code's settings (Cursor can run those too) is filed under
// Cursor as well; the reducer counts a doubled event once. An event bigger
// than MAX_INPUT (a huge file a read hands over whole) is not logged.
//
// R-8.22 — Codex runs it from .codex/hooks.json as `--codex`, in the
// background, into codex__<session>.jsonl. It prints nothing: Codex adds a
// hook's text to the conversation on some events. A test, commit or push gets
// its result from the session's own record (transcript_path), where the hook
// waits up to 2 s for the command's exit code and keeps only that number.
//
// The input is read as a stream: an agent's hook gets a non-blocking pipe,
// where a synchronous read of an event past ~64 KB (a test run's output, a
// read file) fails with EAGAIN — before R-8.21 such an event was lost.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  eventFromHook, eventsFromCursor, eventsFromCodex, isCursorPayload, commandFlags, waitForRolloutExitCode,
  sessionLogPath, cursorLogPath, codexLogPath, sweepOldLogs,
} from './agents_live.mjs';
import { hookFlag, passAnswer, CURSOR_EVENTS } from './cursor_hook_io.mjs';

const T0 = Date.now(); // the event's time — before anything is waited for
const CURSOR = hookFlag(process.argv, 'cursor');
const CODEX = process.argv.slice(2).includes('--codex');
const MAX_INPUT = 16 * 1024 * 1024; // beforeReadFile hands over the whole file; past this it is not parsed
if (CURSOR) {
  // the answer first: nothing below can turn into a blocked read or command
  const a = passAnswer(CURSOR);
  if (a) process.stdout.write(`${a}\n`);
}
/** stdin whole, or null past `max` bytes — read to the end either way, so the agent writing it is never cut off. */
async function readInput(max) {
  const chunks = [];
  let n = 0;
  for await (const c of process.stdin) { n += c.length; if (n <= max) chunks.push(c); }
  return n <= max ? Buffer.concat(chunks) : null;
}
try {
  const raw = process.stdin.isTTY ? null : await readInput(MAX_INPUT);
  if (raw && process.env.SIMA_LIVE_AGENTS !== '0') {
    const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    const atlasRoot = path.join(repoRoot, 'atlas');
    if (fs.existsSync(path.join(atlasRoot, 'graph.json'))) {
      const ev = JSON.parse(raw.toString('utf8'));
      let lines = [];
      let file = null;
      if (!ev || typeof ev !== 'object') { /* JSON, but not an event: nothing to log */ } else if (CODEX) {
        let exitCode = null;
        if (ev.hook_event_name === 'PostToolUse' && ev.tool_name === 'Bash') {
          const f = commandFlags(typeof ev.tool_input?.command === 'string' ? ev.tool_input.command : '');
          if (f.test || f.commit || f.push) exitCode = await waitForRolloutExitCode(ev.transcript_path, ev.tool_use_id);
        }
        lines = eventsFromCodex(ev, { repoRoot, now: T0, exitCode });
        if (ev.session_id) file = codexLogPath(atlasRoot, ev.session_id);
      } else if (CURSOR || isCursorPayload(ev)) {
        const id = ev.conversation_id || ev.session_id;
        lines = CURSOR || CURSOR_EVENTS.has(ev.hook_event_name) ? eventsFromCursor(ev, { repoRoot, event: CURSOR, now: T0 }) : [eventFromHook({ ...ev, session_id: id }, { repoRoot, now: T0 })].filter(Boolean);
        if (id) file = cursorLogPath(atlasRoot, id);
      } else {
        const line = eventFromHook(ev, { repoRoot, now: T0 });
        if (line) { lines = [line]; file = sessionLogPath(atlasRoot, ev.session_id); }
      }
      if (file && lines.length) {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        if (!fs.existsSync(file)) sweepOldLogs(atlasRoot); // a new session: tidy the day-old ones
        fs.appendFileSync(file, lines.map((x) => `${JSON.stringify(x)}\n`).join(''));
      }
    }
  }
} catch { /* an observer never fails the session */ }
process.exit(0);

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
// When a session starts it also removes its folder's logs nobody wrote to for
// a day — its own runtime state, nothing else. Prints nothing, always exits 0.
// SIMA_LIVE_AGENTS=0 turns it off.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { eventFromHook, sessionLogPath, sweepOldLogs } from './agents_live.mjs';

try {
  if (process.env.SIMA_LIVE_AGENTS !== '0' && !process.stdin.isTTY) {
    const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    const atlasRoot = path.join(repoRoot, 'atlas');
    if (fs.existsSync(path.join(atlasRoot, 'graph.json'))) {
      const ev = JSON.parse(fs.readFileSync(0, 'utf8'));
      const line = eventFromHook(ev, { repoRoot });
      if (line) {
        const file = sessionLogPath(atlasRoot, ev.session_id);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        if (line.e === 'SessionStart') sweepOldLogs(atlasRoot);
        fs.appendFileSync(file, `${JSON.stringify(line)}\n`);
      }
    }
  }
} catch { /* an observer never fails the session */ }
process.exit(0);

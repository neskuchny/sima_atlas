#!/usr/bin/env node
// PR4 → R-8.21 (b.agent-orchestrator) — writes .cursor/hooks.json, the hooks
// Cursor runs in this repository:
//   * sessionStart — the chat starts with the atlas context (project, rules,
//     stack, the operator's profile) as additional_context (inject_context_pack);
//   * beforeShellExecution — a command the project's stack forbids is refused,
//     with what to do instead and how to allow it (guard_against_drift);
//   * afterFileEdit — the edit is logged in its owner block's checks.log
//     (observe_file_edit);
//   * sessionEnd — intelligence_health is recomputed for the dashboard;
//   * and on every event the code map follows, agent_live_hook puts the chat
//     on the map (atlas/run_state/agents/, ignored by git): reads, edits,
//     commands, and a command's result from postToolUse's exit code.
//
// Format (https://cursor.com/docs/agent/hooks):
//   { "version": 1, "hooks": { "<event>": [{ "command", "timeout"?, "matcher"? }, …] } }
// with documented keys only — what each command is for is written here, not
// in the file. `timeout` is in seconds; `matcher` is a regex on the tool name.
// Cursor hands a command its event as JSON on stdin (not env variables), and
// each of ours names its event with --hook=<event> / --cursor=<event>, so it
// gives the answer that event needs (scripts/cursor_hook_io.mjs).
//
// Entries that run anything else — a hook you added yourself — are kept as
// they are; ours are replaced. A hooks.json that is not JSON is left alone
// and nothing is written. validate_cursor_hooks.mjs checks the file is what
// this writes.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** A command that runs one of our hook scripts. */
export const OUR_SCRIPT = /(?:^|[\s"'/])scripts\/(?:agent_live_hook|inject_context_pack|observe_file_edit|guard_against_drift|calc_intelligence_health)\.mjs\b/;
const live = (event, extra = {}) => ({ command: `node scripts/agent_live_hook.mjs --cursor=${event}`, timeout: 10, ...extra });

/** Our hooks, event by event, in the order Cursor runs them. */
export const HOOKS = {
  sessionStart: [{ command: 'node scripts/inject_context_pack.mjs --hook=sessionStart', timeout: 10 }, live('sessionStart')],
  beforeSubmitPrompt: [live('beforeSubmitPrompt')],
  beforeReadFile: [live('beforeReadFile')],
  afterFileEdit: [{ command: 'node scripts/observe_file_edit.mjs --hook=afterFileEdit', timeout: 10 }, live('afterFileEdit')],
  beforeShellExecution: [{ command: 'node scripts/guard_against_drift.mjs --hook=beforeShellExecution', timeout: 10 }, live('beforeShellExecution')],
  postToolUse: [live('postToolUse', { matcher: 'Shell' })],
  postToolUseFailure: [live('postToolUseFailure', { matcher: 'Shell' })],
  preCompact: [live('preCompact')],
  stop: [live('stop')],
  sessionEnd: [{ command: 'node scripts/calc_intelligence_health.mjs --quiet', timeout: 30 }, live('sessionEnd')],
};

/** The file to write, given the one there is now (or null): ours, then the entries that are not ours. */
export function buildHooks(existing) {
  const out = { version: 1, hooks: {} };
  for (const [event, list] of Object.entries(HOOKS)) out.hooks[event] = list.map((x) => ({ ...x }));
  const kept = [];
  const prev = existing && existing.hooks && typeof existing.hooks === 'object' && !Array.isArray(existing.hooks) ? existing.hooks : {};
  for (const [event, list] of Object.entries(prev)) {
    for (const h of Array.isArray(list) ? list : []) {
      if (!h || typeof h !== 'object' || OUR_SCRIPT.test(String(h.command || ''))) continue;
      (out.hooks[event] ||= []).push(h);
      kept.push(`${event}: ${h.command}`);
    }
  }
  return { file: out, kept };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const outPath = path.join(process.cwd(), '.cursor', 'hooks.json');
  let existing = null;
  if (fs.existsSync(outPath)) {
    try { existing = JSON.parse(fs.readFileSync(outPath, 'utf8')); } catch (e) {
      console.error(`✗ ${outPath} is not JSON (${e.message}) — fix or move it; nothing written.`);
      process.exit(1);
    }
  }
  const { file, kept } = buildHooks(existing);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `${JSON.stringify(file, null, 2)}\n`, 'utf8');
  console.log(`Generated ${outPath}`);
  console.log(`  events: ${Object.keys(file.hooks).join(', ')}`);
  if (kept.length) console.log(`  kept ${kept.length} entr${kept.length === 1 ? 'y' : 'ies'} of your own:\n${kept.map((k) => `    ${k}`).join('\n')}`);
}

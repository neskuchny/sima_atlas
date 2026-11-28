// R-8.21 (b.agent-orchestrator) — Cursor's hook protocol, in one place.
//
// Cursor runs a hook command from the project root and hands it the event as
// ONE JSON object on stdin: `hook_event_name`, `conversation_id` (stable for
// the whole chat), `workspace_roots`, …, and per event `file_path` (absolute),
// `command`, `tool_output` … — not environment variables. What it reads back
// on stdout (https://cursor.com/docs/agent/hooks, read for R-8.21):
//   * a permission event (beforeShellExecution, beforeMCPExecution,
//     beforeReadFile, beforeTabFileRead, preToolUse, subagentStart): invalid
//     JSON, or JSON that does not match the event's schema, BLOCKS the action.
//     No output at all, a crash, a timeout or an exit code other than 2 count
//     as the hook failing, and a failing hook lets the action through (unless
//     its entry sets failClosed). Exit 2 blocks, like «deny»;
//   * beforeSubmitPrompt answers {"continue": true|false};
//   * sessionStart may answer {"additional_context": "…"} — the only way a
//     hook gives the chat context;
//   * stop may answer {"followup_message"}, which starts a new turn — ours never do.
//
// What our hooks answer:
//   * a refusal is {"permission":"deny", user_message, agent_message}: «deny»
//     is the one answer every Cursor version honours;
//   * never «allow» where the user has an approval of their own — a shell
//     command, an MCP tool, any tool. Whether a hook's «allow» skips the user's
//     allowlist is not documented, and users see it differently between
//     versions (forum.cursor.com/t/144244: Cursor 2.1.36 still asked the user;
//     «flaky» later). So a hook there that does not refuse prints nothing, and
//     the user's own approval decides, as if the hook were not there;
//   * a file read has no approval of its own, so beforeReadFile answers
//     {"permission":"allow"} — the documented «proceed», which also spares a
//     «hook failed» line in Cursor's log on every read;
//   * documented fields only: a field the event's schema does not know may
//     block the action.
//
// Our scripts run in hook mode only when the command says so — `--hook=<event>`
// (or `--cursor=<event>` for the live-agents hook) — so a person or a test
// running them from a terminal keeps the old behaviour, and a hook knows which
// answer to give even when its input cannot be read.

export const PERMISSION_EVENTS = new Set(['beforeShellExecution', 'beforeMCPExecution', 'beforeReadFile', 'beforeTabFileRead', 'preToolUse', 'subagentStart']);
/** The events Cursor documents (https://cursor.com/docs/agent/hooks). */
export const CURSOR_EVENTS = new Set([
  'sessionStart', 'sessionEnd', 'preToolUse', 'postToolUse', 'postToolUseFailure', 'subagentStart', 'subagentStop',
  'beforeShellExecution', 'afterShellExecution', 'beforeMCPExecution', 'afterMCPExecution', 'beforeReadFile', 'afterFileEdit',
  'beforeSubmitPrompt', 'preCompact', 'stop', 'afterAgentResponse', 'afterAgentThought', 'beforeTabFileRead', 'afterTabFileEdit', 'workspaceOpen',
]);
/** The keys a hooks.json entry may have (https://cursor.com/docs/agent/hooks). */
export const ENTRY_KEYS = new Set(['command', 'type', 'timeout', 'loop_limit', 'failClosed', 'matcher']);

/** `--hook=<event>` / `--cursor=<event>` on the command line, or ''. */
export function hookFlag(argv = process.argv, name = 'hook') {
  const a = argv.slice(2).find((x) => x.startsWith(`--${name}=`));
  return a ? a.slice(name.length + 3) : '';
}

/**
 * The event Cursor wrote on stdin, or null. Waits for the end of input at
 * most `waitMs` — a hook always gets its input at once, so the wait only
 * matters when the script is run by hand with the flag.
 */
export function readHookInput({ stdin = process.stdin, waitMs = 2000 } = {}) {
  if (stdin.isTTY) return Promise.resolve(null);
  return new Promise((resolve) => {
    let raw = '';
    let over = false;
    const finish = () => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      try { stdin.pause(); } catch { /* already closed */ }
      let ev = null;
      try { const j = JSON.parse(raw); if (j && typeof j === 'object' && !Array.isArray(j)) ev = j; } catch { /* not JSON */ }
      resolve(ev);
    };
    const timer = setTimeout(finish, waitMs);
    stdin.setEncoding('utf8');
    stdin.on('data', (c) => { raw += c; });
    stdin.on('end', finish);
    stdin.on('error', finish);
  });
}

/**
 * What a hook that does not refuse prints: a JSON line, or '' — no decision,
 * the user's own approval decides (see the header).
 */
export function passAnswer(event) {
  if (event === 'beforeReadFile' || event === 'beforeTabFileRead') return '{"permission":"allow"}';
  if (event === 'beforeSubmitPrompt') return '{"continue":true}';
  return '';
}

/** Refuse a permission event, with a reason for the person and one for the agent. */
export function denyAnswer(userMessage, agentMessage = userMessage) {
  return JSON.stringify({ permission: 'deny', user_message: userMessage, agent_message: agentMessage });
}

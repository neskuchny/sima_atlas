#!/usr/bin/env node
// PR4: beforeShellExecution hook action.
//
// R-8.21 — as a Cursor hook (`--hook=beforeShellExecution`) it reads the
// command from the event JSON on stdin. A forbidden command is refused in
// JSON, exit 0: {"permission":"deny","user_message","agent_message"} — what
// to do instead, and how to allow it. Any other command gets NO answer: the
// guard has no objection, and the user's own approval decides (a hook's
// «allow» might skip it — see cursor_hook_io.mjs). Before R-8.21 it read
// invented env variables and answered in plain text — and Cursor blocks a
// permission event whose answer is not JSON, so every command was blocked —
// while «exit 1 to refuse» refused nothing (Cursor lets any non-zero exit but
// 2 through).
//
// From a terminal it reads the proposed command from env (CURSOR_COMMAND /
// CURSOR_BEFORE_SHELL_EXECUTION_COMMAND / CURSOR_HOOK_COMMAND) or argv
// (joined). Either way it matches the command against:
//   * `forbidden` regex block in atlas/tech_stack.md
//   * `forbidden_substrings` block in atlas/tech_stack.md
//   * the operator's dont_use list (operator_profile/)
//
// A forbidden command: the refusal (a hook) or exit 1 (a terminal), AND a
// `drift_blocked` line in b.agent-orchestrator/checks.log AND in
// atlas/transitions.log, so the visual UI sees rejected drift attempts. Both
// logs are kept by git, so the command is written without its credentials
// (a URL's user:token@, TOKEN=… / --token … values) and cut at 200 chars.
//
// An allowed one — no log spam (we don't want noise).
//
// CLI usage (for tests):
//   node scripts/guard_against_drift.mjs "pip install neo4j"
//   node scripts/guard_against_drift.mjs "npm install react"

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hookFlag, readHookInput, passAnswer, denyAnswer } from './cursor_hook_io.mjs';

// R-8.21 — a Cursor hook: the event is on stdin; the answer is JSON, or nothing at all
const HOOK = hookFlag();
const hookEvent = HOOK ? await readHookInput() : null;
const answer = (line) => { if (line) process.stdout.write(`${line}\n`); process.exit(0); };

const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), '..');
const ATLAS = path.join(ROOT, 'atlas');
const BLOCKS = path.join(ATLAS, 'blocks');

function readSafe(p) { return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : ''; }

function getCommand() {
  if (HOOK) return String(hookEvent?.command || '').trim();
  const candidates = [
    process.env.CURSOR_COMMAND,
    process.env.CURSOR_BEFORE_SHELL_EXECUTION_COMMAND,
    process.env.CURSOR_HOOK_COMMAND,
  ];
  for (const c of candidates) if (c && c.trim()) return c.trim();
  if (process.argv.length > 2) return process.argv.slice(2).join(' ').trim();
  return '';
}

function parseFencedSection(md, fenceTag) {
  const re = new RegExp('```' + fenceTag + '\\s*([\\s\\S]*?)```');
  const m = md.match(re);
  if (!m) return [];
  return m[1]
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
}

// R-8.21 — the command as the logs and the refusal show it: no credentials
const SECRET_NAME = String.raw`[A-Za-z0-9_]*(?:TOKEN|KEY|SECRET|PASS(?:WORD)?|PASSWD|AUTH|CREDENTIALS?)[A-Za-z0-9_]*`;
function redact(c) {
  return String(c)
    .replace(/(\/\/)[^\s/@]+@/g, '$1***@') // https://user:token@host
    .replace(new RegExp(String.raw`\b(${SECRET_NAME})=("[^"]*"|'[^']*'|\S+)`, 'gi'), '$1=***')
    .replace(/(--?(?:token|password|passwd|api[-_]?key|secret|auth)(?:=|\s+))("[^"]*"|'[^']*'|\S+)/gi, '$1***')
    .slice(0, 200);
}

function matchesForbidden(cmd, regexes, substrings) {
  for (const r of regexes) {
    let re;
    try { re = new RegExp(r, 'i'); } catch { continue; }
    if (re.test(cmd)) return { kind: 'regex', pattern: r };
  }
  const lc = cmd.toLowerCase();
  for (const s of substrings) {
    if (lc.includes(s.toLowerCase())) return { kind: 'substring', pattern: s };
  }
  return null;
}

const cmd = getCommand();
if (!cmd) {
  // No command supplied — neither Cursor nor CLI passed one. Approve by default.
  if (HOOK) answer(passAnswer(HOOK));
  process.stdout.write('guard_against_drift: no command supplied; approving\n');
  process.exit(0);
}

const techStack = readSafe(path.join(ATLAS, 'tech_stack.md'));
const forbiddenRegexes = parseFencedSection(techStack, 'forbidden');
const forbiddenSubstrings = parseFencedSection(techStack, 'forbidden_substrings');

// PR-3 (b.operator-profile-learner): merge personal dont_use bans from
// atlas/operator_profile/dont_use.json into forbidden_substrings.
// guard_against_drift treats a personal "never use mongo" the same way it
// treats project-level "never use vue": exit 1 with a clear reason that
// cites the source so the operator knows whether to edit tech_stack.md or
// the profile dont_use list.
const personalDontUse = [];
const dontUsePath = path.join(ATLAS, 'operator_profile', 'dont_use.json');
if (fs.existsSync(dontUsePath)) {
  try {
    const j = JSON.parse(fs.readFileSync(dontUsePath, 'utf8'));
    const arr = Array.isArray(j) ? j : (Array.isArray(j.items) ? j.items : []);
    for (const it of arr) {
      const v = typeof it === 'string' ? it : it && it.value;
      if (v && typeof v === 'string') personalDontUse.push(v);
    }
  } catch {}
}
// Also merge profile.dont_use (LLM-aggregated; lives in profile.json).
const profilePath = path.join(ATLAS, 'operator_profile', 'profile.json');
if (fs.existsSync(profilePath)) {
  try {
    const j = JSON.parse(fs.readFileSync(profilePath, 'utf8'));
    if (Array.isArray(j.dont_use)) for (const v of j.dont_use) if (v) personalDontUse.push(v);
  } catch {}
}
const allSubstrings = forbiddenSubstrings.concat(personalDontUse);

const hit = matchesForbidden(cmd, forbiddenRegexes, allSubstrings);
const isPersonal = hit && hit.kind === 'substring' && personalDontUse.includes(hit.pattern) && !forbiddenSubstrings.includes(hit.pattern);
const ts = new Date().toISOString();

if (hit) {
  const source = isPersonal ? 'operator_profile/dont_use.json' : 'tech_stack.md';
  const shown = redact(cmd);
  const reason = `drift_blocked: command "${shown}" matched ${hit.kind} "${hit.pattern}" in ${source}`;
  const orch = path.join(BLOCKS, 'b.agent-orchestrator', 'checks.log');
  if (fs.existsSync(path.dirname(orch))) {
    fs.appendFileSync(orch, `${ts}\tdrift_guard\tfail\t${reason}\n`, 'utf8');
  }
  const transitions = path.join(ATLAS, 'transitions.log');
  fs.appendFileSync(transitions, `${ts}\tdrift_guard\tfail\t${reason}\n`, 'utf8');
  if (HOOK) {
    const fix = isPersonal ? `lift the ban: node scripts/manage_dont_use.mjs clear ${hit.pattern}` : 'edit atlas/tech_stack.md';
    answer(denyAnswer(
      `Sima: «${shown.slice(0, 120)}» contradicts the project's stack (${source}: ${hit.pattern}). To allow it: ${fix}.`,
      `This command is forbidden by ${source} (matched «${hit.pattern}»). Use the project's stack instead; if it is really needed, ask the operator to allow it (${fix}).`,
    ));
  }
  process.stderr.write(`✗ guard_against_drift: ${reason}\n`);
  if (isPersonal) {
    process.stderr.write(`  Source: personal operator dont_use list.\n`);
    process.stderr.write(`  Lift the ban: node scripts/manage_dont_use.mjs clear ${hit.pattern}\n`);
  } else {
    process.stderr.write(`  Edit atlas/tech_stack.md if you want to allow this command.\n`);
  }
  process.exit(1);
}

if (HOOK) answer(passAnswer(HOOK));
process.stdout.write(`guard_against_drift: OK — "${cmd.slice(0, 80)}${cmd.length > 80 ? '…' : ''}"\n`);
process.exit(0);

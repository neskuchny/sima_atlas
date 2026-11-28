#!/usr/bin/env node
// PR4 → R-8.21 (b.agent-orchestrator) — .cursor/hooks.json is what Cursor
// reads, and every command in it keeps to Cursor's protocol
// (https://cursor.com/docs/agent/hooks; scripts/cursor_hook_io.mjs):
//   * version 1; hooks keyed by an event Cursor documents;
//   * an entry has only documented keys (command, type, timeout, loop_limit,
//     failClosed, matcher), a command, a timeout in seconds, a matcher that
//     is a regex;
//   * the script a `node <script>` command names exists;
//   * a script of ours that speaks the protocol runs in hook mode for the
//     event it is under (--hook=<event> / --cursor=<event>): without the flag
//     it answers a person, in text — and on a permission event Cursor blocks
//     an answer that is not JSON;
//   * no entry of ours sets failClosed: ours print nothing when they have no
//     objection, and failClosed turns that silence into a refusal;
//   * our entries are exactly what generate_cursor_hooks.mjs writes — run it
//     again when they are not;
//   * someone else's command on a permission event is only warned about: it
//     must answer JSON or nothing, since text blocks the action.
// --json prints {valid, events, commands, errors, warnings} and exits 0 — the
// canvas's topbar reads it (GET /atlas/cursor-hooks/status).

import fs from 'node:fs';
import path from 'node:path';
import { CURSOR_EVENTS, PERMISSION_EVENTS, ENTRY_KEYS } from './cursor_hook_io.mjs';
import { HOOKS, OUR_SCRIPT } from './generate_cursor_hooks.mjs';

const root = process.cwd();
const JSON_OUT = process.argv.includes('--json');
const hooksPath = path.join(root, '.cursor', 'hooks.json');
const errors = [];
const warnings = [];

const NODE_SCRIPT = /^\s*node\s+(?:--?[\w-]+(?:=\S+)?\s+)*["']?([^\s"']+\.m?js)\b/;
const FLAG = /\s--(hook|cursor)=([^\s"']+)/;
const protocolCache = new Map();
/** Does the script answer in Cursor's protocol (it imports cursor_hook_io.mjs)? */
function speaksProtocol(rel) {
  if (!protocolCache.has(rel)) {
    let src = '';
    try { src = fs.readFileSync(path.join(root, rel), 'utf8'); } catch { /* checked separately */ }
    protocolCache.set(rel, /from\s+['"]\.\/cursor_hook_io\.mjs['"]/.test(src));
  }
  return protocolCache.get(rel);
}

function validate(json) {
  if (!json || typeof json !== 'object' || Array.isArray(json)) { errors.push('must be a JSON object { version, hooks }'); return; }
  if (json.version !== 1) errors.push(`version must be 1; got ${JSON.stringify(json.version)}`);
  for (const k of Object.keys(json)) if (k !== 'version' && k !== 'hooks') errors.push(`"${k}": not a key Cursor documents (only version and hooks) — notes belong in scripts/generate_cursor_hooks.mjs`);
  if (Array.isArray(json.hooks)) { errors.push('hooks: array form is the deprecated PR1 format; expected an object keyed by event name'); return; }
  if (!json.hooks || typeof json.hooks !== 'object') { errors.push('hooks: must be an object keyed by event name'); return; }

  for (const [event, arr] of Object.entries(json.hooks)) {
    if (!CURSOR_EVENTS.has(event)) { errors.push(`hooks.${event}: not an event Cursor documents (${[...CURSOR_EVENTS].join(', ')})`); continue; }
    if (!Array.isArray(arr)) { errors.push(`hooks.${event}: must be an array of {command} entries`); continue; }
    arr.forEach((entry, i) => {
      const at = `hooks.${event}[${i}]`;
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) { errors.push(`${at}: must be an object with a "command" field`); return; }
      for (const k of Object.keys(entry)) if (!ENTRY_KEYS.has(k)) errors.push(`${at}: "${k}" is not a key Cursor documents (${[...ENTRY_KEYS].join(', ')})`);
      const cmd = entry.command;
      if (typeof cmd !== 'string' || !cmd.trim()) { errors.push(`${at}: missing or empty "command"`); return; }
      if (entry.type !== undefined && entry.type !== 'command') warnings.push(`${at}: type "${entry.type}" — only command hooks are checked here`);
      if (entry.timeout !== undefined && !(typeof entry.timeout === 'number' && Number.isFinite(entry.timeout) && entry.timeout > 0)) errors.push(`${at}: timeout must be a positive number of seconds`);
      if (entry.matcher !== undefined) {
        if (typeof entry.matcher !== 'string') errors.push(`${at}: matcher must be a regex string`);
        else { try { new RegExp(entry.matcher); } catch (e) { errors.push(`${at}: matcher is not a regex (${e.message})`); } }
      }
      const ours = OUR_SCRIPT.test(cmd);
      if (ours && entry.failClosed === true) errors.push(`${at}: failClosed on a hook of ours — it prints nothing when it has no objection, and failClosed turns that silence into a refusal`);
      const m = cmd.match(NODE_SCRIPT);
      const script = m ? m[1] : null;
      const exists = script ? fs.existsSync(path.join(root, script)) : false;
      if (script && !exists) errors.push(`${at}: command refers to missing file → ${script}`);
      if (!script) warnings.push(`${at}: command does not start with "node <script>" — skipping the existence check`);
      const protocol = exists && speaksProtocol(script);
      if (protocol) {
        const f = cmd.match(FLAG);
        if (!f) errors.push(`${at}: runs ${script} without --hook=${event} — it would answer a person, in text${PERMISSION_EVENTS.has(event) ? ', and Cursor blocks a permission event whose answer is not JSON' : ''}`);
        else if (f[2] !== event) errors.push(`${at}: names the event ${f[2]} but runs on ${event} — it would give ${f[2]}'s answer`);
      }
      if (PERMISSION_EVENTS.has(event) && !protocol) {
        if (ours) errors.push(`${at}: ${script || cmd} does not speak Cursor's protocol, on a permission event`);
        else warnings.push(`${at}: not one of ours, on a permission event — it must answer JSON or nothing; text blocks the action`);
      }
    });
  }

  // ours, as generate_cursor_hooks.mjs writes them
  const norm = (e, h) => `${e} ${JSON.stringify({ command: h.command, type: h.type, timeout: h.timeout, matcher: h.matcher, loop_limit: h.loop_limit, failClosed: h.failClosed })}`;
  const want = Object.entries(HOOKS).flatMap(([e, list]) => list.map((h) => norm(e, h)));
  const have = Object.entries(json.hooks).flatMap(([e, list]) => (Array.isArray(list) ? list : []).filter((h) => h && typeof h === 'object' && OUR_SCRIPT.test(String(h.command || ''))).map((h) => norm(e, h)));
  const missing = want.filter((x) => !have.includes(x));
  const extra = have.filter((x) => !want.includes(x));
  if (missing.length || extra.length) {
    errors.push(`our hooks are not what scripts/generate_cursor_hooks.mjs writes — run it again${missing.length ? `; missing: ${missing.slice(0, 3).join(' | ')}${missing.length > 3 ? ` (+${missing.length - 3})` : ''}` : ''}${extra.length ? `; not written by it: ${extra.slice(0, 3).join(' | ')}${extra.length > 3 ? ` (+${extra.length - 3})` : ''}` : ''}`);
  }
}

let json = null;
if (!fs.existsSync(hooksPath)) errors.push(`${hooksPath} missing`);
else {
  try { json = JSON.parse(fs.readFileSync(hooksPath, 'utf8')); } catch (e) { errors.push(`${hooksPath} not valid JSON: ${e.message}`); }
  if (json !== null) validate(json);
}

const hooksObj = json && json.hooks && typeof json.hooks === 'object' && !Array.isArray(json.hooks) ? json.hooks : {};
const eventCount = Object.keys(hooksObj).length;
const cmdCount = Object.values(hooksObj).reduce((n, a) => n + (Array.isArray(a) ? a.length : 0), 0);
if (JSON_OUT) {
  process.stdout.write(`${JSON.stringify({ valid: errors.length === 0, events: eventCount, commands: cmdCount, errors, warnings })}\n`);
  process.exit(0);
}
if (warnings.length) {
  console.warn('cursor hooks warnings:');
  warnings.forEach((w) => console.warn(' ⚠', w));
}
if (errors.length) {
  console.error('cursor hooks validation FAILED:');
  errors.forEach((e) => console.error(' ✗', e));
  process.exit(1);
}
console.log(`cursor hooks validation: OK (${eventCount} events, ${cmdCount} commands)`);

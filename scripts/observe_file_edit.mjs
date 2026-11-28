#!/usr/bin/env node
// PR4: afterFileEdit hook action.
//
// R-8.21 — as a Cursor hook (`--hook=afterFileEdit`) it takes the edited file
// from the event JSON on stdin (`file_path`, absolute) and prints nothing (the
// event expects no answer). Its observation says where it came from: `via`
// is «cursor» for a real Cursor edit, «env» for the old environment variables
// and «cli» for a path given on the command line (the tests) — so the map
// can tell a real edit from a test's. `git diff` runs without a shell: a file
// name with `$(…)` in it is a name, not a command. A file outside the
// repository (Cursor reports every edit the agent makes, wherever it is) is
// none of the atlas's business and is not logged — its absolute path would
// land in a checks.log that git keeps.
//
// When the coding agent edits a file, this script:
//   1. Reads the file path from env (CURSOR_FILE_PATH / CURSOR_AFTER_FILE_EDIT_PATH /
//      CURSOR_HOOK_FILE_PATH) or argv[2] (for CLI tests).
//   2. Walks atlas/blocks/<id>/files.md and finds every block that owns this path
//      (alive entries). Files marked [archived] / [dead] are ignored.
//   3. Computes a small `git diff --stat` snippet (best-effort; no failure if git is absent).
//   4. Appends a `cursor_edit pass <relpath> :: <diff-stat>` line to checks.log
//      of every owning block.
//   5. Writes a JSON event into atlas/process_runs/cursor_observations/<UTC>.json
//      so PR5+ UI can show recent agent activity in real time.
//
// If the path matches no block:
//   * If it sits under a "documented but unowned" path (atlas/, scripts/, …) —
//     log a warning trace into b.agent-orchestrator/checks.log.
//   * Otherwise — silently skip; not every file in the repo belongs to a block yet.
//
// CLI usage (for tests):
//   node scripts/observe_file_edit.mjs <file_path>
//
// Exit code: always 0 on observe — we never want a hook to break the session
// because the registry is incomplete.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { hookFlag, readHookInput } from './cursor_hook_io.mjs';

const HOOK = hookFlag();
const hookEvent = HOOK ? await readHookInput() : null;
// In hook mode the event expects no answer: whatever this script would print goes nowhere
const say = (text) => { if (!HOOK) process.stdout.write(text); };

const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), '..');
const ATLAS = path.join(ROOT, 'atlas');
const BLOCKS = path.join(ATLAS, 'blocks');
const OBS_DIR = path.join(ATLAS, 'process_runs', 'cursor_observations');

function readSafe(p) { return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : ''; }
function ensureDir(p) { if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true }); }

function getEditedPath() {
  if (HOOK) {
    const p = typeof hookEvent?.file_path === 'string' ? hookEvent.file_path.trim() : '';
    return p ? { p, via: 'cursor' } : null;
  }
  for (const c of [process.env.CURSOR_FILE_PATH, process.env.CURSOR_AFTER_FILE_EDIT_PATH, process.env.CURSOR_HOOK_FILE_PATH]) {
    if (c && c.trim()) return { p: c.trim(), via: 'env' };
  }
  const a = process.argv.slice(2).find((x) => !x.startsWith('--'));
  return a && a.trim() ? { p: a.trim(), via: 'cli' } : null;
}

/** The repo-relative path, or null for a file outside the repository. */
function relToRoot(p) {
  if (!p) return null;
  const rel = path.relative(ROOT, path.resolve(ROOT, p));
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return rel.split(path.sep).join('/');
}

function listFilesMd(blockId) {
  const filesMd = readSafe(path.join(BLOCKS, blockId, 'files.md'));
  return filesMd
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.startsWith('- '))
    .map((line) => {
      const m = line.match(/^- (.+?)\s*\[(alive|archived|dead|pending)\]/i);
      if (!m) return null;
      return { path: m[1].trim(), tag: m[2].toLowerCase() };
    })
    .filter(Boolean);
}

function findOwnerBlocks(rel) {
  const owners = [];
  if (!fs.existsSync(BLOCKS)) return owners;
  for (const id of fs.readdirSync(BLOCKS)) {
    const blockDir = path.join(BLOCKS, id);
    if (!fs.statSync(blockDir).isDirectory()) continue;
    const entries = listFilesMd(id);
    for (const e of entries) {
      if (e.tag === 'alive' && e.path === rel) {
        owners.push(id);
        break;
      }
    }
  }
  return owners;
}

function gitDiffStat(rel) {
  try {
    const out = execFileSync('git', ['diff', '--stat', '--', rel], {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 4000,
    }).toString().trim();
    return out.split('\n').slice(0, 1).join(' ').replace(/\s+/g, ' ').slice(0, 160);
  } catch {
    return '(git diff unavailable)';
  }
}

const edited = getEditedPath();
if (!edited) {
  // No path passed — nothing to observe. Don't fail the hook.
  say('observe_file_edit: no path supplied; skipping\n');
  process.exit(0);
}

const rel = relToRoot(edited.p);
if (!rel) {
  say('observe_file_edit: outside the repository; skipping\n');
  process.exit(0);
}
const owners = findOwnerBlocks(rel);
const ts = new Date().toISOString();
const stat = gitDiffStat(rel);

ensureDir(OBS_DIR);
const eventPath = path.join(OBS_DIR, `${ts.replace(/[:.]/g, '-')}__${owners.join('+') || 'unowned'}.json`);
fs.writeFileSync(eventPath, JSON.stringify({ at: ts, file: rel, owners, diff_stat: stat, via: edited.via }, null, 2) + '\n', 'utf8');

if (owners.length) {
  for (const owner of owners) {
    const log = path.join(BLOCKS, owner, 'checks.log');
    fs.appendFileSync(log, `${ts}\tcursor_edit\tpass\t${rel} :: ${stat}\n`, 'utf8');
  }
  say(`observe_file_edit: ${rel} → ${owners.join(', ')}\n`);
  process.exit(0);
}

// Path under repo but not claimed by any block → audit warning to orchestrator.
const orchLog = path.join(BLOCKS, 'b.agent-orchestrator', 'checks.log');
if (fs.existsSync(path.dirname(orchLog))) {
  fs.appendFileSync(orchLog, `${ts}\tcursor_edit\twarn\tunowned file: ${rel} (consider adding to a block files.md)\n`, 'utf8');
}
say(`observe_file_edit: ${rel} unowned (warned)\n`);
process.exit(0);

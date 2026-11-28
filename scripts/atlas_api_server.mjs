#!/usr/bin/env node
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as blocksApi from './atlas_blocks_api.mjs';
import * as artifactsApi from './atlas_artifacts_api.mjs';
import * as runsApi from './atlas_runs_api.mjs';
import * as synthApi from './atlas_synthesis_api.mjs';
import * as subsApi from './atlas_subsystems_api.mjs';
import * as filesApi from './atlas_files_api.mjs';
import { aggregateTokenEconomics } from './token_economics.mjs';
import { blockMeaningSummary, recordFrameReview, setTrajectory } from './block_meaning.mjs';
import { reviewDraft } from './contract_draft_review.mjs';
import { buildCodeMap, readMapFile } from './atlas_map.mjs';
import { readLiveAgents } from './agents_live.mjs';
import { describeProvider } from './llm_gateway.mjs';

const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), '..');
// R-7.99 — honour ATLAS_ROOT for the server's own reads/writes (previously
// only the spawn helpers forwarded it to child processes). Without this,
// tests pointing the server at a synthetic atlas saw the server still
// hitting the real one. Default to repo-local atlas/ when unset.
const ATLAS = process.env.ATLAS_ROOT || path.join(ROOT, 'atlas');

const port = Number(process.env.ATLAS_API_PORT || 8787);

function runNode(args) {
  return execFileSync('node', args, { stdio: 'pipe' }).toString().trim();
}

// PR-Live: cheap content hash over the files that drive the UI. We do NOT walk
// the whole atlas/ tree (that would include llm_traces and runtime checks.log
// noise that triggers spurious reloads). We hash exactly the artefacts the
// bootstrap generator reads.
const codeMapCache = new Map(); // atlas root -> { key, map } (R-8.14)

function computeAtlasStateHash(atlasRoot = ATLAS) {
  const h = crypto.createHash('sha256');
  function add(p) {
    if (!fs.existsSync(p)) return;
    const stat = fs.statSync(p);
    if (stat.isFile()) {
      h.update(p);
      h.update(fs.readFileSync(p));
      return;
    }
    if (stat.isDirectory()) {
      for (const f of fs.readdirSync(p).sort()) add(path.join(p, f));
    }
  }
  // Top-level project files
  for (const f of ['graph.json', 'project.md', 'rules.md', 'tech_stack.md']) add(path.join(atlasRoot, f));
  // All blocks under the atlas
  add(path.join(atlasRoot, 'blocks'));
  // User projects
  add(path.join(atlasRoot, 'projects'));
  // Pending proposals (for the Proposals UI panel)
  if (fs.existsSync(path.join(atlasRoot, 'proposals'))) {
    for (const f of fs.readdirSync(path.join(atlasRoot, 'proposals')).sort()) {
      if (f.endsWith('.json')) add(path.join(atlasRoot, 'proposals', f));
    }
  }
  return h.digest('hex').slice(0, 16);
}

function json(res, code, body) {
  res.writeHead(code, {
    'content-type': 'application/json; charset=utf-8',
    // PR3.5: simple CORS so the UI page (served by python -m http.server)
    // can call accept/reject endpoints from the browser.
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'POST, GET, DELETE, OPTIONS',
    'access-control-allow-headers': 'content-type',
  });
  res.end(JSON.stringify(body));
}

const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'POST, GET, DELETE, OPTIONS',
      'access-control-allow-headers': 'content-type',
    });
    return res.end();
  }
  if (req.method === 'GET' && req.url === '/health') {
    return json(res, 200, { ok: true, service: 'atlas-api' });
  }
  // PR-Live: cheap polling endpoint. UI fetches /atlas/state every few seconds;
  // when `hash` differs from the last value the UI knew, it pulls /atlas/payload
  // (full bootstrap content) and re-renders. Hash-only path keeps the request
  // tiny so polling is essentially free.
  // R-8.10 — `?client=<id>` hashes that client's atlas. Without it a canvas
  // opened on ?client=… polled the ROOT atlas hash, so edits to the client's
  // own files (a new declaration, a status change) never refreshed the view.
  if (req.method === 'GET' && (req.url === '/atlas/state' || req.url.startsWith('/atlas/state?'))) {
    try {
      const clientArg = new URLSearchParams(req.url.split('?')[1] || '').get('client') || '';
      if (clientArg && !/^[a-zA-Z0-9_-][a-zA-Z0-9._-]*$/.test(clientArg)) return json(res, 400, { ok: false, error: 'invalid client' });
      const hash = computeAtlasStateHash(clientArg ? path.join(ROOT, 'atlas', 'clients', clientArg) : ATLAS);
      return json(res, 200, { ok: true, hash, at: new Date().toISOString() });
    } catch (e) {
      return json(res, 500, { ok: false, error: String(e) });
    }
  }
  // /api/artifacts — real artifact storage backed by atlas/artifacts/.
  // GET /api/artifacts?kind=&search=&with_body=1[&id=<id>]
  // DELETE /api/artifacts?id=<id>
  // POST /api/artifacts/<id>/insert  body: { project_id }
  // POST /api/artifacts (create)     body: { kind, title, body?, tags?, ... }
  // POST /api/artifacts/<id>          body: { ...patch }
  if (req.method === 'GET' && req.url.startsWith('/api/artifacts')) {
    try {
      const u = new URL(req.url, `http://localhost:${port}`);
      const id = u.searchParams.get('id') || '';
      const client_id = u.searchParams.get('client') || undefined;
      if (id) {
        const a = artifactsApi.getArtifact(id, { withBody: u.searchParams.get('with_body') === '1', client_id });
        if (!a) return json(res, 200, { ok: false, error: 'not_found' });
        return json(res, 200, { ok: true, artifact: a });
      }
      const list = artifactsApi.listArtifacts({
        kind: u.searchParams.get('kind') || undefined,
        search: u.searchParams.get('search') || undefined,
        client_id,
      });
      return json(res, 200, { ok: true, artifacts: list, total: list.length, client: client_id || null });
    } catch (e) {
      return json(res, 200, { ok: false, error: String(e.message || e) });
    }
  }
  // /runs/list?block_id=&active=1   /runs/get?run_id=
  // /acceptance/get?block_id=
  if (req.method === 'GET' && req.url.startsWith('/runs/list')) {
    try {
      const u = new URL(req.url, `http://localhost:${port}`);
      const runs = runsApi.listRunsByBlock({
        block_id: u.searchParams.get('block_id') || undefined,
        active_only: u.searchParams.get('active') === '1',
        limit: Number(u.searchParams.get('limit') || 20),
        enriched: u.searchParams.get('enriched') === '1',
        client_id: u.searchParams.get('client') || undefined,
      });
      return json(res, 200, { ok: true, runs });
    } catch (e) {
      return json(res, 200, { ok: false, error: String(e.message || e) });
    }
  }
  if (req.method === 'GET' && req.url.startsWith('/runs/get')) {
    try {
      const u = new URL(req.url, `http://localhost:${port}`);
      const run = runsApi.getRun(u.searchParams.get('run_id') || '', { client_id: u.searchParams.get('client') || undefined });
      return json(res, 200, run ? { ok: true, run } : { ok: false, error: 'not_found' });
    } catch (e) {
      return json(res, 200, { ok: false, error: String(e.message || e) });
    }
  }
  if (req.method === 'GET' && req.url.startsWith('/runs/log')) {
    try {
      const u = new URL(req.url, `http://localhost:${port}`);
      return json(res, 200, runsApi.readRunLog({
        run_id: u.searchParams.get('run_id') || '',
        since:  Number(u.searchParams.get('since') || 0),
      }));
    } catch (e) {
      return json(res, 200, { ok: false, error: String(e.message || e) });
    }
  }
  if (req.method === 'GET' && req.url.startsWith('/runs/files')) {
    try {
      const u = new URL(req.url, `http://localhost:${port}`);
      const files = runsApi.listRunFiles({
        run_id: u.searchParams.get('run_id') || '',
        client_id: u.searchParams.get('client') || undefined,
      });
      return json(res, 200, { ok: true, files });
    } catch (e) {
      return json(res, 200, { ok: false, error: String(e.message || e) });
    }
  }

  // /atlas/meta?file=<allowed>     read whitelisted top-level meta files
  // /atlas/user-docs/list          list atlas/docs/end-user/*.md
  // /atlas/user-docs/get?block_id= read a generated user-doc by block id
  // /atlas/blocks/<id>/file?name=  read a file from a block folder
  //                                  (decisions.log / patterns.md / lessons.md / etc.)
  const META_WHITELIST = new Set([
    'project.md', 'rules.md', 'tech_stack.md', 'roadmap.md', 'wiki.html',
    'WIKI.md', 'BACKLOG.md',
    'architecture_decisions.md',  // R-7.85 (S-6) — append-only project decisions
  ]);
  if (req.method === 'GET' && req.url.startsWith('/atlas/meta')) {
    try {
      const u = new URL(req.url, `http://localhost:${port}`);
      const file = u.searchParams.get('file') || '';
      if (!META_WHITELIST.has(file)) return json(res, 200, { ok: false, error: 'forbidden' });
      const p = path.join(ATLAS, file);
      if (!fs.existsSync(p)) return json(res, 200, { ok: false, error: 'not_found' });
      const content = fs.readFileSync(p, 'utf8');
      const mime = file.endsWith('.html') ? 'text/html' : 'text/markdown';
      return json(res, 200, { ok: true, file, content, mime, mtime: fs.statSync(p).mtime.toISOString() });
    } catch (e) {
      return json(res, 200, { ok: false, error: String(e.message || e) });
    }
  }
  // Phase L-3 — persistent activity log. Append-only JSONL file.
  // GET /atlas/activity-log/tail?limit=200 returns last N entries.
  if (req.method === 'GET' && req.url.startsWith('/atlas/activity-log/tail')) {
    try {
      const u = new URL(req.url, `http://localhost:${port}`);
      const limit = Math.max(1, Math.min(500, Number(u.searchParams.get('limit') || 100)));
      // R-8.13 — per client: a client's canvas used to read (and write) the
      // root atlas's log, mixing its activity into this repository's.
      const c = u.searchParams.get('client') || '';
      if (c && !/^[a-zA-Z0-9_-][a-zA-Z0-9._-]*$/.test(c)) return json(res, 400, { ok: false, error: 'invalid client' });
      const p = path.join(c ? path.join(ROOT, 'atlas', 'clients', c) : ATLAS, 'activity_log.jsonl');
      if (!fs.existsSync(p)) return json(res, 200, { ok: true, entries: [] });
      const lines = fs.readFileSync(p, 'utf8').split(/\n/).filter(Boolean);
      const entries = lines.slice(-limit).map((ln) => { try { return JSON.parse(ln); } catch { return null; } }).filter(Boolean);
      return json(res, 200, { ok: true, entries });
    } catch (e) {
      return json(res, 200, { ok: false, error: String(e.message || e) });
    }
  }

  // R-7.87 (S-9) — token economics aggregator.
  // GET /atlas/token-economics?days=30&block=<id>
  // Returns: { ok, totals, top_blocks, top_ops, by_provider, daily }.
  // Used by Overview-tab «Token spend» widget AND a forthcoming global
  // dashboard. Pure read over atlas/llm_traces — no side effects.
  if (req.method === 'GET' && req.url.startsWith('/atlas/token-economics')) {
    try {
      const u = new URL(req.url, `http://localhost:${port}`);
      const days = Math.max(1, Math.min(365, Number(u.searchParams.get('days') || 30)));
      const blockFilter = u.searchParams.get('block') || '';
      const result = aggregateTokenEconomics({ days, blockFilter, root: ROOT });
      return json(res, 200, { ok: true, ...result });
    } catch (e) {
      return json(res, 200, { ok: false, error: String(e.message || e) });
    }
  }

  // R-7.93 — V-1 autonomous run reports (read-only). Latest run + recent list.
  if (req.method === 'GET' && req.url.startsWith('/atlas/autonomous-runs')) {
    try {
      const dir = path.join(ATLAS, 'autonomous_runs');
      if (!fs.existsSync(dir)) return json(res, 200, { ok: true, latest: null, recent: [] });
      const files = fs.readdirSync(dir).filter((f) => f.endsWith('.md') && f !== '.gitkeep')
        .sort().reverse();
      const latest = files[0] ? { name: files[0], content: fs.readFileSync(path.join(dir, files[0]), 'utf8') } : null;
      return json(res, 200, { ok: true, latest, recent: files.slice(0, 10) });
    } catch (e) { return json(res, 200, { ok: false, error: String(e.message || e) }); }
  }

  // R-7.93 — S-7 change-sets (read-only) for the canvas badge / panel.
  if (req.method === 'GET' && req.url.startsWith('/atlas/change-sets')) {
    try {
      const dir = path.join(ATLAS, 'change_sets');
      if (!fs.existsSync(dir)) return json(res, 200, { ok: true, change_sets: [] });
      const sets = fs.readdirSync(dir).filter((f) => f.endsWith('.json'))
        .map((f) => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { return null; } })
        .filter(Boolean)
        .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
      return json(res, 200, { ok: true, change_sets: sets });
    } catch (e) { return json(res, 200, { ok: false, error: String(e.message || e) }); }
  }

  // R-7.93 — S-12 cleanup proposals (read-only) for the UI Cleanup tab.
  if (req.method === 'GET' && req.url.startsWith('/atlas/cleanup-proposals')) {
    try {
      const p = path.join(ATLAS, 'cleanup_proposals.json');
      if (!fs.existsSync(p)) return json(res, 200, { ok: true, proposals: [], summary: {}, generated_at: null });
      const data = JSON.parse(fs.readFileSync(p, 'utf8'));
      return json(res, 200, { ok: true, proposals: data.proposals || [], summary: data.summary || {}, generated_at: data.generated_at || null });
    } catch (e) { return json(res, 200, { ok: false, error: String(e.message || e) }); }
  }

  // Phase O-4 — operator profile (read-only). Frontend «Профиль» tab.
  if (req.method === 'GET' && req.url === '/atlas/operator-profile/get') {
    try {
      const p = path.join(ATLAS, 'operator_profile', 'profile.json');
      if (!fs.existsSync(p)) return json(res, 200, { ok: true, profile: null, hint: 'no profile yet — run aggregate_operator_profile.mjs' });
      const profile = JSON.parse(fs.readFileSync(p, 'utf8'));
      return json(res, 200, { ok: true, profile });
    } catch (e) {
      return json(res, 200, { ok: false, error: String(e.message || e) });
    }
  }

  // R-7.98 (b.operator-profile-learner A6) — profile locks for UI compliance
  // badges: ProposalsPanel matches proposal content against dont_use /
  // always_use and renders «противоречит профилю» / «соответствует профилю».
  if (req.method === 'GET' && req.url === '/atlas/operator-profile/hints') {
    const readEntries = (name) => {
      try {
        const j = JSON.parse(fs.readFileSync(path.join(ATLAS, 'operator_profile', name), 'utf8'));
        return Array.isArray(j.entries) ? j.entries : [];
      } catch { return []; }
    };
    return json(res, 200, { ok: true, dont_use: readEntries('dont_use.json'), always_use: readEntries('always_use.json') });
  }

  // Phase P-3 — block screenshots: GET binary file. URL pattern:
  //   /atlas/blocks/<id>/screenshot-file?name=<filename>
  // name is whitelisted to *.png in the block's screenshots/ dir.
  {
    const m = req.method === 'GET' && req.url.match(/^\/atlas\/blocks\/([a-zA-Z0-9._-]+)\/screenshot-file\?(.*)$/);
    if (m) {
      try {
        const block_id = m[1];
        const u = new URLSearchParams(m[2]);
        const name = (u.get('name') || 'latest.png').replace(/[^a-zA-Z0-9._-]/g, '');
        if (!/^[a-zA-Z0-9._-]+\.png$/.test(name)) return json(res, 200, { ok: false, error: 'forbidden' });
        const p = path.join(ATLAS, 'blocks', block_id, 'screenshots', name);
        if (!fs.existsSync(p)) return json(res, 404, { ok: false, error: 'not_found' });
        const buf = fs.readFileSync(p);
        res.writeHead(200, {
          'content-type': 'image/png',
          'content-length': buf.length,
          'access-control-allow-origin': '*',
          'cache-control': 'no-cache',
        });
        return res.end(buf);
      } catch (e) {
        return json(res, 200, { ok: false, error: String(e.message || e) });
      }
    }
  }
  // Phase P-3 — list block screenshots (filenames only, sorted newest-first).
  {
    const m = req.method === 'GET' && req.url.match(/^\/atlas\/blocks\/([a-zA-Z0-9._-]+)\/screenshots$/);
    if (m) {
      try {
        const dir = path.join(ATLAS, 'blocks', m[1], 'screenshots');
        if (!fs.existsSync(dir)) return json(res, 200, { ok: true, block_id: m[1], files: [] });
        const files = fs.readdirSync(dir)
          .filter((f) => /\.png$/.test(f) && f !== 'latest.png')
          .sort().reverse()
          .map((f) => {
            const stat = fs.statSync(path.join(dir, f));
            return { name: f, bytes: stat.size, mtime: stat.mtime.toISOString() };
          });
        const hasLatest = fs.existsSync(path.join(dir, 'latest.png'));
        return json(res, 200, { ok: true, block_id: m[1], files, has_latest: hasLatest });
      } catch (e) {
        return json(res, 200, { ok: false, error: String(e.message || e) });
      }
    }
  }

  // Phase N-2 — files registry (alive/dead/archived).
  if (req.method === 'GET' && req.url.startsWith('/atlas/files/list')) {
    try {
      const u = new URL(req.url, `http://localhost:${port}`);
      const entries = filesApi.listFiles({
        block_id: u.searchParams.get('block_id') || undefined,
        status: u.searchParams.get('status') || undefined,
      });
      return json(res, 200, { ok: true, files: entries });
    } catch (e) {
      return json(res, 200, { ok: false, error: String(e.message || e) });
    }
  }

  // Phase J-3 — list available client namespaces (folders under
  // atlas/clients/). Always include 'main' (default namespace).
  if (req.method === 'GET' && req.url === '/atlas/clients/list') {
    try {
      const dir = path.join(ATLAS, 'clients');
      const clients = fs.existsSync(dir)
        ? fs.readdirSync(dir).filter((f) => fs.statSync(path.join(dir, f)).isDirectory())
        : [];
      return json(res, 200, { ok: true, clients: ['main', ...clients] });
    } catch (e) {
      return json(res, 200, { ok: false, error: String(e.message || e) });
    }
  }

  // Phase F-5 — schema templates (atlas/schema_templates/<id>.json)
  if (req.method === 'GET' && req.url === '/atlas/schema-templates/list') {
    try {
      const dir = path.join(ATLAS, 'schema_templates');
      if (!fs.existsSync(dir)) return json(res, 200, { ok: true, templates: [] });
      const templates = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => {
        try {
          const t = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
          return { id: t.id || f.replace(/\.json$/, ''), title: t.title || f, description: t.description || '', blocks_count: (t.blocks || []).length };
        } catch { return null; }
      }).filter(Boolean);
      return json(res, 200, { ok: true, templates });
    } catch (e) { return json(res, 200, { ok: false, error: String(e.message || e) }); }
  }
  if (req.method === 'GET' && req.url.startsWith('/atlas/schema-templates/get')) {
    try {
      const u = new URL(req.url, `http://localhost:${port}`);
      const id = u.searchParams.get('id') || '';
      if (!/^[a-zA-Z0-9._-]+$/.test(id)) return json(res, 200, { ok: false, error: 'invalid id' });
      const p = path.join(ATLAS, 'schema_templates', `${id}.json`);
      if (!fs.existsSync(p)) return json(res, 200, { ok: false, error: 'not_found' });
      return json(res, 200, { ok: true, template: JSON.parse(fs.readFileSync(p, 'utf8')) });
    } catch (e) { return json(res, 200, { ok: false, error: String(e.message || e) }); }
  }

  // Phase F — subsystem (drill-into-block) persistence
  if (req.method === 'GET' && req.url === '/atlas/subsystems/list') {
    try {
      return json(res, 200, { ok: true, subsystems: subsApi.listSubsystems() });
    } catch (e) {
      return json(res, 200, { ok: false, error: String(e.message || e) });
    }
  }
  if (req.method === 'GET' && req.url.startsWith('/atlas/subsystems/get')) {
    try {
      const u = new URL(req.url, `http://localhost:${port}`);
      const pid = u.searchParams.get('block_id') || '';
      const r = subsApi.getSubsystem(pid);
      return json(res, 200, r ? { ok: true, subsystem: r } : { ok: false, error: 'not_found' });
    } catch (e) {
      return json(res, 200, { ok: false, error: String(e.message || e) });
    }
  }
  if (req.method === 'DELETE' && req.url.startsWith('/atlas/subsystems/delete')) {
    try {
      const u = new URL(req.url, `http://localhost:${port}`);
      const pid = u.searchParams.get('block_id') || '';
      return json(res, 200, subsApi.deleteSubsystem(pid));
    } catch (e) {
      return json(res, 200, { ok: false, error: String(e.message || e) });
    }
  }

  if (req.method === 'GET' && req.url.startsWith('/atlas/proposals/list')) {
    try {
      // Phase R-4 — honor ?client=X so each client tab sees only its own
      // proposals (root-pile leak was the "160 одинаковых" bug).
      const u = new URL(req.url, 'http://localhost');
      const clientArg = u.searchParams.get('client');
      const args = ['scripts/list_proposals.mjs', '--json'];
      if (clientArg) { args.push('--client', clientArg); }
      const out = execFileSync('node', args, { cwd: ROOT, stdio: 'pipe' }).toString();
      const items = JSON.parse(out);
      return json(res, 200, { ok: true, items });
    } catch (e) {
      return json(res, 200, { ok: false, error: String(e.message || e) });
    }
  }
  if (req.method === 'GET' && req.url === '/atlas/cursor-hooks/status') {
    try {
      const out = execFileSync('node', ['scripts/validate_cursor_hooks.mjs', '--json'], { cwd: ROOT, stdio: 'pipe' }).toString();
      let parsed = {}; try { parsed = JSON.parse(out); } catch {}
      return json(res, 200, { ok: true, status: parsed });
    } catch (e) {
      return json(res, 200, { ok: false, error: String(e.message || e), stderr: (e.stderr || '').toString().slice(0, 500) });
    }
  }
  if (req.method === 'GET' && req.url === '/atlas/user-docs/list') {
    try {
      const dir = path.join(ATLAS, 'docs', 'end-user');
      if (!fs.existsSync(dir)) return json(res, 200, { ok: true, docs: [] });
      const docs = fs.readdirSync(dir)
        .filter((f) => f.endsWith('.md'))
        .map((f) => {
          const block_id = f.replace(/\.md$/, '');
          const stat = fs.statSync(path.join(dir, f));
          return { block_id, mtime: stat.mtime.toISOString(), bytes: stat.size };
        })
        .sort((a, b) => b.mtime.localeCompare(a.mtime));
      return json(res, 200, { ok: true, docs });
    } catch (e) {
      return json(res, 200, { ok: false, error: String(e.message || e) });
    }
  }
  if (req.method === 'GET' && req.url.startsWith('/atlas/user-docs/get')) {
    try {
      const u = new URL(req.url, `http://localhost:${port}`);
      const block_id = u.searchParams.get('block_id') || '';
      if (!/^[a-zA-Z0-9._-]+$/.test(block_id)) return json(res, 200, { ok: false, error: 'invalid block_id' });
      const p = path.join(ATLAS, 'docs', 'end-user', `${block_id}.md`);
      if (!fs.existsSync(p)) return json(res, 200, { ok: false, error: 'not_found' });
      return json(res, 200, { ok: true, block_id, content: fs.readFileSync(p, 'utf8'), mtime: fs.statSync(p).mtime.toISOString() });
    } catch (e) {
      return json(res, 200, { ok: false, error: String(e.message || e) });
    }
  }
  // Read a single file from a block folder. Whitelist of trace files only —
  // never serves arbitrary files even from inside the block dir.
  const BLOCK_FILE_WHITELIST = new Set([
    'mission.md', 'kpi.md', 'acceptance.md', 'tasks.md', 'depends_on.md',
    'provides.md', 'files.md', 'checks.log', 'decisions.log', 'patterns.md',
    'lessons.md', 'user_story.md', 'code_summary.md',
    'narrative.md',  // R-7.86 — Memory tab + Overview Implementation Status (run history)
    'semantic_review.json',  // R-7.94 — Kanon semantic verdict (Overview panel)
  ]);
  {
    const m = req.method === 'GET' && req.url.match(/^\/atlas\/blocks\/([a-zA-Z0-9._-]+)\/file\?(.*)$/);
    if (m) {
      try {
        const block_id = m[1];
        const u = new URLSearchParams(m[2]);
        const name = u.get('name') || '';
        if (!BLOCK_FILE_WHITELIST.has(name)) return json(res, 200, { ok: false, error: 'forbidden' });
        // Phase R-7.14 — read-side multi-tenant. R-6 закрыл write-routes
        // (createBlock/patchBlockFile/etc.), но read GET для файлов блока
        // оставался на ROOT atlas. Из-за этого operator писал в
        // atlas/clients/<id>/blocks/.../mission.md, но при reload
        // ContractSection читал из atlas/blocks/.../mission.md (не
        // существует) → not_found → placeholder → operator видел «всё
        // пропало». Теперь читаем из правильного scope.
        const clientArg = u.get('client') || '';
        const root = clientArg
          ? path.join(ROOT, 'atlas', 'clients', clientArg)
          : ATLAS;
        const p = path.join(root, 'blocks', block_id, name);
        if (!fs.existsSync(p)) return json(res, 200, { ok: false, error: 'not_found' });
        return json(res, 200, { ok: true, block_id, name, content: fs.readFileSync(p, 'utf8'), mtime: fs.statSync(p).mtime.toISOString() });
      } catch (e) {
        return json(res, 200, { ok: false, error: String(e.message || e) });
      }
    }
  }
  // R-8.08 (b.clarify T24) — how the executing agent understood this block
  // (understanding.md), where the block is heading (the trajectory section of
  // mission.md), and whether the declaration is stale. Parsed server-side by
  // the same function the nightly report uses; the canvas only renders.
  {
    const m = req.method === 'GET' && req.url.match(/^\/atlas\/blocks\/([a-zA-Z0-9._-]+)\/meaning(?:\?(.*))?$/);
    if (m) {
      try {
        const SAFE_ID = /^[a-zA-Z0-9_-][a-zA-Z0-9._-]*$/;
        const block_id = m[1];
        const clientArg = new URLSearchParams(m[2] || '').get('client') || '';
        if (!SAFE_ID.test(block_id)) return json(res, 200, { ok: false, error: 'invalid block_id' });
        if (clientArg && !SAFE_ID.test(clientArg)) return json(res, 200, { ok: false, error: 'invalid client' });
        const root = clientArg ? path.join(ROOT, 'atlas', 'clients', clientArg) : ATLAS;
        if (!fs.existsSync(path.join(root, 'blocks', block_id))) return json(res, 200, { ok: false, error: 'not_found' });
        return json(res, 200, { ok: true, ...blockMeaningSummary(block_id, root) });
      } catch (e) {
        return json(res, 200, { ok: false, error: String(e.message || e) });
      }
    }
  }
  // R-8.14 (b.code-graph) — the code map: blocks, files, their parts and
  // every connection with what crosses it. Built from the atlas, the code
  // graph and git; cached until any of them changes (the canvas re-mounts on
  // every refresh, and a rebuild reads every source file).
  if (req.method === 'GET' && (req.url === '/atlas/map' || req.url.startsWith('/atlas/map?') || req.url.startsWith('/atlas/map/file?'))) {
    try {
      const u = new URL(req.url, `http://localhost:${port}`);
      const SAFE_ID = /^[a-zA-Z0-9_-][a-zA-Z0-9._-]*$/;
      const clientArg = u.searchParams.get('client') || '';
      if (clientArg && !SAFE_ID.test(clientArg)) return json(res, 400, { ok: false, error: 'invalid client' });
      const root = clientArg ? path.join(ROOT, 'atlas', 'clients', clientArg) : ATLAS;
      if (!fs.existsSync(path.join(root, 'graph.json'))) return json(res, 404, { ok: false, error: 'not_found' });
      if (u.pathname === '/atlas/map/file') {
        const r = readMapFile({ repoRoot: ROOT, atlasRoot: root, file: u.searchParams.get('path') || '' });
        return json(res, r.ok ? 200 : 404, r);
      }
      const mtime = (p) => { try { return fs.statSync(p).mtimeMs; } catch { return 0; } };
      let head = '';
      try {
        const h = fs.readFileSync(path.join(ROOT, '.git', 'HEAD'), 'utf8').trim();
        head = h.startsWith('ref: ') ? `${h}:${mtime(path.join(ROOT, '.git', h.slice(5)))}` : h;
      } catch { /* no git */ }
      const key = [computeAtlasStateHash(root), mtime(path.join(root, 'code_graph.json')), head].join('|');
      const hit = codeMapCache.get(root);
      if (hit && hit.key === key) return json(res, 200, hit.map);
      const map = buildCodeMap({ repoRoot: ROOT, atlasRoot: root });
      codeMapCache.set(root, { key, map });
      return json(res, 200, map);
    } catch (e) {
      return json(res, 200, { ok: false, error: String(e.message || e) });
    }
  }
  // R-8.20 — agents on the map: what each coding agent is doing right now
  // (Claude Code hooks, Sima's own runs). Polled every few seconds while the
  // map is open; cheap: a directory listing and the tail of each session log.
  // `hook.installed` says whether this repo's .claude settings run the hook —
  // without it an empty map would look like «nobody is working».
  if (req.method === 'GET' && req.url === '/atlas/agents/live') {
    try {
      const { agents, hookSeen, claudeSeen, cursorSeen, codexSeen } = readLiveAgents({ atlasRoot: ATLAS });
      const names = (f) => { try { return fs.readFileSync(path.join(ROOT, f), 'utf8').includes('agent_live_hook.mjs'); } catch { return false; } };
      const claude = names('.claude/settings.json') || names('.claude/settings.local.json');
      const cursor = names('.cursor/hooks.json'); // R-8.21
      const codex = names('.codex/hooks.json'); // R-8.22 — Codex runs a new hook only once you trust it in /hooks
      return json(res, 200, { ok: true, now: Date.now(), agents, hook: { installed: claude || cursor || codex, seen: hookSeen, claude: { installed: claude, seen: claudeSeen }, cursor: { installed: cursor, seen: cursorSeen }, codex: { installed: codex, seen: codexSeen } } });
    } catch (e) {
      return json(res, 200, { ok: false, error: String(e.message || e) });
    }
  }
  // Phase Q-3: latest architecture review (atlas/architecture_reviews/_latest.json)
  // R-8.10 — which LLM answers the canvas's «fill / suggest / review» calls,
  // and why. Cached for a minute: detecting the claude CLI spawns
  // `claude --version`, which must not happen on every poll.
  if (req.method === 'GET' && req.url === '/llm/provider') {
    try {
      const now = Date.now();
      if (!globalThis.__simaProviderCache || now - globalThis.__simaProviderCache.at > 60_000) {
        globalThis.__simaProviderCache = { at: now, value: describeProvider() };
      }
      return json(res, 200, { ok: true, ...globalThis.__simaProviderCache.value, checked_at: new Date(globalThis.__simaProviderCache.at).toISOString() });
    } catch (e) {
      return json(res, 200, { ok: false, error: String(e.message || e) });
    }
  }
  if (req.method === 'GET' && req.url === '/llm/architecture-review/get') {
    try {
      const p = path.join(ATLAS, 'architecture_reviews', '_latest.json');
      if (!fs.existsSync(p)) return json(res, 200, { ok: false, error: 'not_found' });
      return json(res, 200, JSON.parse(fs.readFileSync(p, 'utf8')));
    } catch (e) { return json(res, 200, { ok: false, error: String(e.message || e) }); }
  }

  // Phase N-1: latest persisted LLM-validator verdict (atlas/validations/<id>/_latest.json)
  if (req.method === 'GET' && req.url.startsWith('/llm/validate-block/get')) {
    try {
      const u = new URL(req.url, `http://localhost:${port}`);
      const bid = u.searchParams.get('block_id') || '';
      if (!bid) return json(res, 200, { ok: false, error: 'block_id required' });
      const p = path.join(ATLAS, 'validations', bid, '_latest.json');
      if (!fs.existsSync(p)) return json(res, 200, { ok: false, error: 'not_found' });
      return json(res, 200, JSON.parse(fs.readFileSync(p, 'utf8')));
    } catch (e) {
      return json(res, 200, { ok: false, error: String(e.message || e) });
    }
  }
  if (req.method === 'GET' && req.url.startsWith('/acceptance/get')) {
    try {
      const u = new URL(req.url, `http://localhost:${port}`);
      const r = runsApi.getLatestAcceptance({ block_id: u.searchParams.get('block_id') || '' });
      return json(res, 200, r ? { ok: true, ...r } : { ok: false, error: 'not_found' });
    } catch (e) {
      return json(res, 200, { ok: false, error: String(e.message || e) });
    }
  }
  if (req.method === 'GET' && req.url.startsWith('/acceptance/diff')) {
    try {
      const u = new URL(req.url, `http://localhost:${port}`);
      const r = runsApi.getAcceptanceDiff({ block_id: u.searchParams.get('block_id') || '' });
      return json(res, 200, r ? { ok: true, ...r } : { ok: false, error: 'not_found' });
    } catch (e) {
      return json(res, 200, { ok: false, error: String(e.message || e) });
    }
  }

  if (req.method === 'DELETE' && req.url.startsWith('/api/artifacts')) {
    try {
      const u = new URL(req.url, `http://localhost:${port}`);
      const id = u.searchParams.get('id') || '';
      const client_id = u.searchParams.get('client') || undefined;
      if (!id) return json(res, 200, { ok: false, error: 'id required' });
      return json(res, 200, artifactsApi.deleteArtifact(id, { client_id }));
    } catch (e) {
      return json(res, 200, { ok: false, error: String(e.message || e) });
    }
  }

  // PR — SIMA Atlas Design integration (sima_atlas_design folder).
  // /atlas/design-payload[?client=<id>] returns SIMA_DATA-shaped JSON
  // adapted from atlas/graph.json. Per-client multi-tenancy: ?client=acme
  // reads from atlas/clients/acme/ if it exists, else falls back to the
  // main atlas/. Kept hot — regenerated on each request so edits in the
  // graph show up immediately.
  if (req.method === 'GET' && req.url.startsWith('/atlas/design-payload')) {
    try {
      const u = new URL(req.url, `http://localhost:${port}`);
      const client = u.searchParams.get('client') || '';
      const args = ['scripts/build_sima_design_payload.mjs', '--stdout'];
      if (client) args.push('--client', client);
      const out = execFileSync('node', args, { cwd: ROOT }).toString();
      const data = JSON.parse(out);
      return json(res, 200, { ok: true, data });
    } catch (e) {
      // Phase R-7.17 — design-payload скрипт никогда не должен валить
      // UI в 500. Если внутри скрипта вылезла ошибка (broken
      // operator_profile, corrupted subsystems json, etc.) — отдаём
      // ПУСТОЙ payload с пометкой error в _meta, чтобы UI мог
      // отрендерить пустой canvas и показать диагностику. Stderr пишем
      // в API server лог + payload._meta.error.
      const errMsg = String(e.message || e);
      const stderrTail = (e.stderr || '').toString().slice(-500);
      const stdoutTail = (e.stdout || '').toString().slice(-500);
      console.error(`[design-payload] script crashed: ${errMsg}\n  stderr: ${stderrTail}\n  stdout: ${stdoutTail}`);
      const u = new URL(req.url, `http://localhost:${port}`);
      const clientArg = u.searchParams.get('client') || null;
      return json(res, 200, {
        ok: true,
        data: {
          product: { codename: clientArg || 'sima-atlas', title: clientArg || 'Sima Atlas', subtitle: 'Payload script crashed — empty fallback', goal: '', mission: '', quality: [], conditions: { backend: [], frontend: [], logic: [], checks: [] } },
          modules: [],
          edges: [],
          tasks: {},
          moduleDocs: {},
          submodules: {},
          history: [],
          lessons: [],
          subsystems: {},
          agents: [
            { id: 'claude', title: 'Claude Code', tag: 'claude-code', color: 'warm' },
            { id: 'cursor', title: 'Cursor',       tag: 'cursor',      color: 'blue' },
            { id: 'codex',  title: 'Codex',        tag: 'codex',       color: 'violet' },
            { id: 'sima',   title: 'SIMA Core',    tag: 'sima-core',   color: 'ink' },
          ],
          lanes: [],
          _meta: {
            generated_at: new Date().toISOString(),
            client_id: clientArg,
            error: errMsg,
            stderr_tail: stderrTail,
            stdout_tail: stdoutTail,
          },
        },
      });
    }
  }
  if (req.method === 'GET' && req.url === '/atlas/payload') {
    try {
      // Re-run the bootstrap generator on demand so /atlas/payload always
      // reflects on-disk truth (including newly created blocks / subschemas).
      runNode(['scripts/generate_atlas_bootstrap_js.mjs']);
      const bootstrapPath = path.join(ROOT, 'frontend', 'atlas_bootstrap.js');
      const src = fs.readFileSync(bootstrapPath, 'utf8');
      const m = src.match(/window\.SIMA_BOOTSTRAP\s*=\s*(\{[\s\S]*?\});\s*\n\n\/\/ Inject/);
      if (!m) return json(res, 500, { ok: false, error: 'bootstrap payload not parseable' });
      const payload = JSON.parse(m[1]);
      const hash = computeAtlasStateHash();
      return json(res, 200, { ok: true, hash, payload });
    } catch (e) {
      return json(res, 500, { ok: false, error: String(e) });
    }
  }
  if (req.method !== 'POST') return json(res, 404, { ok: false, error: 'not found' });

  let raw = '';
  req.on('data', d => raw += d);
  req.on('end', async () => {
    let body = {};
    try { body = raw ? JSON.parse(raw) : {}; } catch { return json(res, 400, { ok: false, error: 'invalid json' }); }
    // R-8.13 — one check for every POST: a client id is a directory name
    // under atlas/clients/. «../..» used to reach the client auto-scaffold
    // below and write graph.json / project.md / rules.md / tech_stack.md into
    // the repository root, before any route could refuse it (found by the
    // draft-review selftest).
    for (const k of ['_client', 'client_id']) {
      if (body[k] != null && body[k] !== '' && !/^[a-zA-Z0-9_-][a-zA-Z0-9._-]*$/.test(String(body[k]))) {
        return json(res, 400, { ok: false, error: 'invalid client' });
      }
    }
    try {
      // R-7.99 (b.core-sync T8) — unify the UI's check log with the
      // filesystem one. atlas_sync.js used to write block.checks to
      // localStorage only; that split the source of truth and violated
      // Rule 1 («Любое изменение блока фиксируется в его tasks.md и
      // checks.log»). The frontend now also POSTs here, and the line is
      // appended to atlas/blocks/<id>/checks.log on disk in the same TSV
      // format every other writer uses (ISO timestamp \t kind \t result \t note).
      if (req.url === '/atlas/checks/append') {
        const blockId = String(body.block_id || '').trim();
        const kind = String(body.kind || '').trim();
        const result = String(body.result || '').trim();
        const note = String(body.note || '').trim().replace(/[\r\n\t]+/g, ' ');
        if (!blockId || !/^[a-zA-Z0-9._-]+$/.test(blockId)) return json(res, 400, { ok: false, error: 'block_id required (alphanumeric + . _ -)' });
        if (!kind) return json(res, 400, { ok: false, error: 'kind required' });
        if (!result) return json(res, 400, { ok: false, error: 'result required' });
        const blockDir = path.join(ATLAS, 'blocks', blockId);
        if (!fs.existsSync(blockDir)) return json(res, 404, { ok: false, error: `block not found: ${blockId}` });
        const line = `${new Date().toISOString()}\t${kind}\t${result}\t${note}\n`;
        try { fs.appendFileSync(path.join(blockDir, 'checks.log'), line, 'utf8'); }
        catch (e) { return json(res, 500, { ok: false, error: `append failed: ${e.message}` }); }
        return json(res, 200, { ok: true, block_id: blockId, line: line.trimEnd() });
      }

      if (req.url === '/finalize') {
        const blockId = String(body.block_id || 'b.docs');
        const transcriptPath = String(body.transcript_path || '');
        const out = runNode(['scripts/finalize_cursor_iteration.mjs', blockId, transcriptPath]);
        return json(res, 200, { ok: true, out });
      }
      if (req.url === '/run-process') {
        const blockId = String(body.block_id || 'b.docs');
        const process = String(body.process || 'sync_audit_context');
        const out = runNode(['scripts/run_block_process.mjs', blockId, process]);
        return json(res, 200, { ok: true, out });
      }
      if (req.url === '/generate-docs') {
        const wiki = runNode(['scripts/generate_wiki.mjs']);
        const tz = runNode(['scripts/generate_tz_from_atlas.mjs']);
        return json(res, 200, { ok: true, wiki, tz });
      }
      if (req.url === '/ingest-chat-batches') {
        const transcriptPath = String(body.transcript_path || '');
        const blockId = String(body.block_id || 'b.docs');
        const batch = String(body.batch_size || 6);
        if (!transcriptPath) return json(res, 400, { ok: false, error: 'transcript_path required' });
        const out = runNode(['scripts/ingest_chat_batches.mjs', transcriptPath, blockId, batch]);
        return json(res, 200, { ok: true, out });
      }
      // PR3.5 + Phase R-4: proposals Accept/Reject UI flow, client-aware.
      if (req.url === '/proposals/accept') {
        const pid = String(body.proposal_id || '');
        if (!pid) return json(res, 400, { ok: false, error: 'proposal_id required' });
        const cli = body._client ? ['--client', String(body._client)] : [];
        const out = runNode(['scripts/accept_proposal.mjs', pid, ...cli]);
        runNode(['scripts/list_proposals.mjs', '--write-index', '--json', ...cli]);
        return json(res, 200, { ok: true, out });
      }
      if (req.url === '/proposals/reject') {
        const pid = String(body.proposal_id || '');
        if (!pid) return json(res, 400, { ok: false, error: 'proposal_id required' });
        const reason = String(body.reason || '');
        const cli = body._client ? ['--client', String(body._client)] : [];
        const out = runNode(['scripts/reject_proposal.mjs', pid, reason, ...cli]);
        runNode(['scripts/list_proposals.mjs', '--write-index', '--json', ...cli]);
        return json(res, 200, { ok: true, out });
      }
      if (req.url === '/proposals/refresh') {
        const cli = body._client ? ['--client', String(body._client)] : [];
        const out = runNode(['scripts/list_proposals.mjs', '--write-index', '--json', ...cli]);
        return json(res, 200, { ok: true, out });
      }
      // PR-3 (b.operator-profile-learner): UI-friendly mutation endpoints
      // matching the Inspector ProfileHintsSection buttons.
      if (req.url === '/profile/forget') {
        const kind = String(body.kind || '');
        if (kind === 'dont_use') {
          const items = Array.isArray(body.items) ? body.items : (body.value ? [body.value] : []);
          if (!items.length) return json(res, 400, { ok: false, error: 'items or value required' });
          const cleared = [];
          for (const v of items) {
            try {
              const out = execFileSync('node', ['scripts/manage_dont_use.mjs', 'clear', String(v), '--json'], { cwd: ROOT, stdio: 'pipe' }).toString().trim();
              cleared.push({ value: v, result: out });
            } catch {
              cleared.push({ value: v, result: 'not_found' });
            }
          }
          return json(res, 200, { ok: true, kind, cleared });
        }
        if (kind === 'pattern') {
          // tech_stack_history is derived; "forget" is a UI hint for next
          // recompute. We log it but don't mutate state.
          const note = `forget_pattern: scope=${body.scope} items=${(body.items || []).join(',')}`;
          return json(res, 200, { ok: true, kind, note });
        }
        return json(res, 400, { ok: false, error: 'unknown kind: ' + kind });
      }
      if (req.url === '/lessons/revoke') {
        const lid = String(body.lesson_id || '');
        if (!lid) return json(res, 400, { ok: false, error: 'lesson_id required' });
        try {
          const out = execFileSync('node', ['scripts/analyze_lessons_from_history.mjs', 'revoke', lid], { cwd: ROOT, stdio: 'pipe' }).toString().trim();
          return json(res, 200, { ok: true, out });
        } catch (e) {
          return json(res, 200, { ok: false, error: 'not_found', stderr: (e.stderr || '').toString().slice(0, 500) });
        }
      }
      // PR-4 (b.user-docs-generator): UI buttons for end-user tutorial
      // management (Inspector + ProposalsPanel)
      if (req.url === '/user-docs/regenerate') {
        const bid = String(body.block_id || '');
        if (!bid) return json(res, 400, { ok: false, error: 'block_id required' });
        try {
          const out = execFileSync('node', ['scripts/generate_user_docs.mjs', bid, '--json'], { cwd: ROOT, stdio: 'pipe' }).toString().trim();
          return json(res, 200, { ok: true, out });
        } catch (e) {
          return json(res, 200, { ok: false, error: String(e.message || e), stderr: (e.stderr || '').toString().slice(0, 500) });
        }
      }
      if (req.url === '/user-docs/lock') {
        const bid = String(body.block_id || '');
        const locked = body.locked === false ? false : true;
        if (!bid) return json(res, 400, { ok: false, error: 'block_id required' });
        try {
          const code = `import('./scripts/regenerate_user_docs_drift.mjs').then(m=>console.log(JSON.stringify(m.lockUserDocs({block_id:${JSON.stringify(bid)},locked:${locked}}),null,2)))`;
          const out = execFileSync('node', ['-e', code], { cwd: ROOT, stdio: 'pipe' }).toString().trim();
          return json(res, 200, { ok: true, out });
        } catch (e) {
          return json(res, 200, { ok: false, error: String(e.message || e) });
        }
      }
      if (req.url === '/user-docs/unlock-and-regen') {
        const bid = String(body.block_id || '');
        if (!bid) return json(res, 400, { ok: false, error: 'block_id required' });
        try {
          const code = `import('./scripts/regenerate_user_docs_drift.mjs').then(m=>m.lockUserDocs({block_id:${JSON.stringify(bid)},locked:false}))`;
          execFileSync('node', ['-e', code], { cwd: ROOT, stdio: 'pipe' });
          const out = execFileSync('node', ['scripts/generate_user_docs.mjs', bid, '--json'], { cwd: ROOT, stdio: 'pipe' }).toString().trim();
          return json(res, 200, { ok: true, out });
        } catch (e) {
          return json(res, 200, { ok: false, error: String(e.message || e) });
        }
      }
      // PR-7 (b.agent-orchestrator): UI-friendly run-state mutations.
      if (req.url === '/runs/cancel') {
        const rid = String(body.run_id || '');
        if (!rid) return json(res, 400, { ok: false, error: 'run_id required' });
        const reason = String(body.reason || '');
        const clientId = body.client_id ? String(body.client_id) : (body._client ? String(body._client) : '');
        try {
          // R-7.22: run_state.mjs honors ATLAS_ROOT, so multi-tenant cancels
          // need it set to atlas/clients/<id>/ to find the run_state file.
          const env = { ...process.env };
          if (clientId && /^[a-zA-Z0-9._-]+$/.test(clientId)) {
            env.ATLAS_ROOT = path.join(ROOT, 'atlas', 'clients', clientId);
          }
          const out = execFileSync('node', ['scripts/run_state.mjs', 'cancel', rid, reason], { cwd: ROOT, stdio: 'pipe', env }).toString().trim();
          return json(res, 200, { ok: true, out });
        } catch (e) {
          return json(res, 200, { ok: false, error: String(e.message || e) });
        }
      }
      if (req.url === '/dont-use/add') {
        const value = String(body.value || '');
        const reason = String(body.reason || '');
        if (!value) return json(res, 400, { ok: false, error: 'value required' });
        const args = ['scripts/manage_dont_use.mjs', 'add', value];
        if (reason) args.push(reason);
        args.push('--json');
        const out = execFileSync('node', args, { cwd: ROOT, stdio: 'pipe' }).toString().trim();
        return json(res, 200, { ok: true, out });
      }
      // PR — design UI write API. Routes delegate to atlas_blocks_api.mjs.
      // Errors come back as 200 {ok:false, error} so the UI shows them
      // inline (rather than CORS-mangled 4xx).
      const tryFn = (fn) => {
        try { return json(res, 200, fn()); }
        catch (e) {
          // L1 — surface ETag conflicts as 409 with the live state so
          // the UI can offer reload / discard / force-overwrite.
          if (e && e.code === 'etag_mismatch') {
            return json(res, 409, { ok: false, error: 'etag_mismatch', message: String(e.message || ''), current: e.current || null });
          }
          return json(res, 200, { ok: false, error: String(e.message || e) });
        }
      };
      // Phase R-6 fix: every blocksApi mutator must honour body._client so
      // multi-tenant writes land in atlas/clients/<id>/, not in root.
      // Without this, UI on `?client=my-saas` invisibly wrote to root atlas
      // and got "block already exists" loops because root atlas had stale
      // entries from earlier failed attempts.
      //
      // Phase R-6.1 — auto-scaffold the client dir if it doesn't exist yet.
      // Without this, R-6 traded one bug for another: pointing atlas_root at
      // a non-existent dir made createBlock throw ENOENT on missing
      // graph.json. Now any mutator transparently creates the empty client
      // skeleton if needed (idempotent — safe on every call).
      const clientRoot = body._client
        ? path.join(ROOT, 'atlas', 'clients', String(body._client))
        : undefined;
      if (clientRoot && !fs.existsSync(path.join(clientRoot, 'graph.json'))) {
        try {
          fs.mkdirSync(path.join(clientRoot, 'blocks'), { recursive: true });
          const tsNow = new Date().toISOString();
          fs.writeFileSync(path.join(clientRoot, 'graph.json'), JSON.stringify({ blocks: [], edges: [] }, null, 2) + '\n', 'utf8');
          if (!fs.existsSync(path.join(clientRoot, 'project.md')))
            fs.writeFileSync(path.join(clientRoot, 'project.md'), `# ${body._client}\n\n## Цель\n_(заполни через 📖 Доки)_\n\n## Миссия\n\n## JTBD\n\n## Аудитория\n\n_Создан ${tsNow} автоматически при первой операции._\n`, 'utf8');
          if (!fs.existsSync(path.join(clientRoot, 'rules.md')))
            fs.writeFileSync(path.join(clientRoot, 'rules.md'), `# Rules\n\n_(правила кода для этого проекта — стиль, запреты, conventions)_\n`, 'utf8');
          if (!fs.existsSync(path.join(clientRoot, 'tech_stack.md')))
            fs.writeFileSync(path.join(clientRoot, 'tech_stack.md'), `# Tech stack\n\n## Frontend\n\n## Backend\n\n## Infra\n\n## Запреты\n`, 'utf8');
          console.log(`[atlas] auto-scaffolded client ${body._client} on first write`);
        } catch (e) {
          console.error(`[atlas] auto-scaffold failed for client ${body._client}: ${e.message}`);
        }
      }
      if (req.url === '/atlas/blocks/create') return tryFn(() => blocksApi.createBlock({ atlas_root: clientRoot, body }));
      if (req.url === '/atlas/blocks/patch') {
        const id = String(body.block_id || body.id || '');
        if (!id) return json(res, 400, { ok: false, error: 'block_id required' });
        // L1 — body.if_match_updated_at flows through to patchBlock for
        // optimistic-concurrency checks. Absent → no check (back-compat).
        return tryFn(() => blocksApi.patchBlock({ atlas_root: clientRoot, block_id: id, body }));
      }
      if (req.url === '/atlas/blocks/delete') {
        const id = String(body.block_id || body.id || '');
        if (!id) return json(res, 400, { ok: false, error: 'block_id required' });
        return tryFn(() => blocksApi.deleteBlock({ atlas_root: clientRoot, block_id: id, hard: !!body.hard }));
      }
      if (req.url === '/atlas/edges/add')    return tryFn(() => blocksApi.addEdge({ atlas_root: clientRoot, body }));
      if (req.url === '/atlas/edges/delete') return tryFn(() => blocksApi.deleteEdge({ atlas_root: clientRoot, body }));
      if (req.url === '/atlas/notes/add')    return tryFn(() => blocksApi.addNote({ atlas_root: clientRoot, body }));
      if (req.url === '/atlas/notes/patch') {
        const id = String(body.note_id || body.id || '');
        if (!id) return json(res, 400, { ok: false, error: 'note_id required' });
        return tryFn(() => blocksApi.patchNote({ atlas_root: clientRoot, note_id: id, body }));
      }
      if (req.url === '/atlas/notes/delete') {
        const id = String(body.note_id || body.id || '');
        if (!id) return json(res, 400, { ok: false, error: 'note_id required' });
        return tryFn(() => blocksApi.deleteNote({ atlas_root: clientRoot, note_id: id }));
      }

      // /api/artifacts POST routes (create, patch, insert).
      // client_id is taken from body._client (data_loader's withClient
      // helper attaches it on every mutating call).
      const artClient = body._client ? String(body._client) : undefined;
      if (req.url === '/api/artifacts') {
        return tryFn(() => artifactsApi.createArtifact({ body, client_id: artClient }));
      }
      const artInsertM = req.url.match(/^\/api\/artifacts\/(art-[a-z0-9-]+)\/insert$/i);
      if (artInsertM) {
        return tryFn(() => artifactsApi.insertArtifactToProject(artInsertM[1], { project_id: body.project_id || body.projectId || 'main', client_id: artClient }));
      }
      const artPatchM = req.url.match(/^\/api\/artifacts\/(art-[a-z0-9-]+)$/i);
      if (artPatchM) {
        return tryFn(() => artifactsApi.updateArtifact(artPatchM[1], body, { client_id: artClient }));
      }

      // R-7.85 (S-6) — append a new architecture decision (UI form).
      // Body: { decision, rationale, affects?, reversible?, _client? }
      // Uses architecture_decisions_api.mjs for atomic append. This is
      // append-only — no edit/delete endpoint by design (operator
      // wants the audit trail unbreakable).
      if (req.url === '/atlas/architecture-decisions/add') {
        const { decision, rationale, affects, reversible, _client } = body || {};
        if (!decision || !rationale) {
          return json(res, 200, { ok: false, error: 'decision + rationale required' });
        }
        try {
          const mod = await import('./architecture_decisions_api.mjs');
          const r = mod.addArchitectureDecision({ clientId: _client || null, decision, rationale, affects, reversible });
          return json(res, 200, { ok: true, path: r.path, appended: r.appended });
        } catch (e) { return json(res, 200, { ok: false, error: String(e.message || e) }); }
      }

      // /atlas/meta/save — write a whitelisted top-level meta file.
      if (req.url === '/atlas/meta/save') {
        const META_W = new Set(['project.md', 'rules.md', 'tech_stack.md']);
        const file = String(body.file || '');
        if (!META_W.has(file)) return json(res, 200, { ok: false, error: 'forbidden' });
        const content = String(body.content ?? '');
        if (content.length > 500_000) return json(res, 200, { ok: false, error: 'too large' });
        try {
          const p = path.join(ATLAS, file);
          const tmp = p + '.tmp';
          fs.writeFileSync(tmp, content);
          fs.renameSync(tmp, p);
          return json(res, 200, { ok: true, file, bytes: content.length, mtime: fs.statSync(p).mtime.toISOString() });
        } catch (e) {
          return json(res, 200, { ok: false, error: String(e.message || e) });
        }
      }

      // /atlas/schema-templates/snapshot — capture the CURRENT graph
      // (or current ?client= namespace) as a reusable template.
      // Body: {template_id, title?, description?, client?}
      // Reads atlas/[clients/<c>/]graph.json + per-block mission/kpi/
      // acceptance, derives id_suffix from block.id, drops common prefix
      // when blocks share one (b.lensa-auth + b.lensa-ingest → suffix=auth/ingest).
      if (req.url === '/atlas/schema-templates/snapshot') {
        const tid = String(body.template_id || '').toLowerCase().replace(/[^a-z0-9._-]/g, '-');
        if (!/^[a-z0-9._-]{2,48}$/.test(tid)) return json(res, 200, { ok: false, error: 'template_id required (lowercase, ≤48 chars)' });
        try {
          const clientId = body.client && /^[a-zA-Z0-9._-]+$/.test(body.client) ? String(body.client) : null;
          const root = clientId ? path.join(ATLAS, 'clients', clientId) : ATLAS;
          const graphPath = path.join(root, 'graph.json');
          if (!fs.existsSync(graphPath)) return json(res, 200, { ok: false, error: `graph.json not found in ${clientId ? 'client/' + clientId : 'main'}` });
          const graph = JSON.parse(fs.readFileSync(graphPath, 'utf8'));
          const blocksDir = path.join(root, 'blocks');
          const liveBlocks = (graph.blocks || []).filter((b) => b.status !== 'archived');
          if (!liveBlocks.length) return json(res, 200, { ok: false, error: 'no live blocks to snapshot' });
          // Determine common prefix to strip from b.* ids → cleaner suffixes
          const ids = liveBlocks.map((b) => b.id.replace(/^b\./, ''));
          let common = ids[0] || '';
          for (const id of ids) {
            while (common && !id.startsWith(common + '-')) common = common.slice(0, -1);
            if (!common) break;
          }
          const stripPrefix = common ? `${common}-` : '';
          const suffixOf = (id) => id.replace(/^b\./, '').replace(stripPrefix ? new RegExp('^' + stripPrefix.replace(/[.-]/g, '\\$&')) : /^$/, '');
          // Read per-block mission/kpi/acceptance from disk
          const blocks = liveBlocks.map((b) => {
            const dir = path.join(blocksDir, b.id);
            const safe = (f) => {
              try { return fs.existsSync(path.join(dir, f)) ? fs.readFileSync(path.join(dir, f), 'utf8').replace(/^#[^\n]*\n+/, '').trim() : ''; } catch { return ''; }
            };
            const kpiText = safe('kpi.md');
            const accText = safe('acceptance.md');
            // Parse kpi/acceptance lines: strip leading bullets / checkboxes
            const lines = (s) => s.split(/\n/).map((l) => l.replace(/^\s*[-*]\s*\[[ xX]\]\s*\**[A-Z]?\d*\.?\**\s*/, '').replace(/^\s*[-*]\s*/, '').trim()).filter(Boolean);
            return {
              id_suffix: suffixOf(b.id) || b.id.replace(/^b\./, ''),
              title: b.title || b.id,
              layer: b.layer || 'logic',
              mission: safe('mission.md'),
              kpi: lines(kpiText).slice(0, 8),
              acceptance: lines(accText).slice(0, 8),
            };
          });
          // Build edge list using suffixes
          const idToSuffix = Object.fromEntries(liveBlocks.map((b) => [b.id, suffixOf(b.id) || b.id.replace(/^b\./, '')]));
          const edges = [];
          for (const b of liveBlocks) {
            for (const dep of (b.depends_on || [])) {
              const m = String(dep).match(/^([^:]+)(?::(.+))?$/);
              if (!m) continue;
              const target = idToSuffix[m[1]];
              if (!target) continue;
              edges.push({ from: idToSuffix[b.id], to: target, kind: 'contract', capability: m[2] || undefined });
            }
          }
          const template = {
            id: tid,
            title: String(body.title || tid),
            description: String(body.description || `Snapshot graph from ${clientId || 'main'} taken at ${new Date().toISOString().slice(0, 10)}`),
            default_layer: 'logic',
            blocks,
            edges,
          };
          const tpath = path.join(ATLAS, 'schema_templates', `${tid}.json`);
          fs.mkdirSync(path.dirname(tpath), { recursive: true });
          if (fs.existsSync(tpath) && !body.overwrite) return json(res, 200, { ok: false, error: 'template_id exists; pass overwrite=true to replace' });
          const tmp = tpath + '.tmp';
          fs.writeFileSync(tmp, JSON.stringify(template, null, 2) + '\n', 'utf8');
          fs.renameSync(tmp, tpath);
          return json(res, 200, { ok: true, template_id: tid, file: path.relative(ROOT, tpath), blocks_count: blocks.length, edges_count: edges.length });
        } catch (e) {
          return json(res, 200, { ok: false, error: String(e.message || e) });
        }
      }

      // /atlas/schema-templates/apply — instantiate all blocks + edges
      // from a template at a given prefix. Idempotent: skips blocks that
      // already exist by id, but logs them in the response.
      if (req.url === '/atlas/schema-templates/apply') {
        const tid = String(body.template_id || '');
        const prefix = String(body.prefix || tid);
        if (!tid) return json(res, 400, { ok: false, error: 'template_id required' });
        try {
          const tpath = path.join(ATLAS, 'schema_templates', `${tid}.json`);
          if (!fs.existsSync(tpath)) return json(res, 200, { ok: false, error: 'template not found' });
          const tpl = JSON.parse(fs.readFileSync(tpath, 'utf8'));
          const created = []; const skipped = []; const errors = [];
          // Map suffix → real block id (b.<prefix>-<suffix>)
          const ids = {};
          let cx = 200, cy = 200;
          for (const b of (tpl.blocks || [])) {
            const id = `b.${prefix}-${b.id_suffix}`.replace(/[^a-z0-9._-]/g, '-');
            ids[b.id_suffix] = id;
            try {
              blocksApi.createBlock({ body: { id, title: b.title, layer: b.layer || tpl.default_layer || 'logic', x: cx, y: cy } });
              if (b.mission)         blocksApi.patchBlockFile({ block_id: id, file: 'mission.md',    content: `# ${id} — mission\n\n${b.mission}\n`, source: `template ${tid}` });
              if (b.kpi?.length)     blocksApi.patchBlockFile({ block_id: id, file: 'kpi.md',        content: `# ${id} — KPI\n\n${b.kpi.map((k) => `- ${k}`).join('\n')}\n`, source: `template ${tid}` });
              if (b.acceptance?.length) blocksApi.patchBlockFile({ block_id: id, file: 'acceptance.md', content: `# ${id} — acceptance\n\n${b.acceptance.map((a, i) => `- [ ] **A${i+1}.** ${a}`).join('\n')}\n`, source: `template ${tid}` });
              created.push(id);
            } catch (e) {
              if (/already exists/.test(String(e.message || e))) skipped.push(id);
              else errors.push({ id, error: String(e.message || e) });
            }
            cx += 220; if (cx > 1200) { cx = 200; cy += 200; }
          }
          for (const e of (tpl.edges || [])) {
            const from = ids[e.from], to = ids[e.to];
            if (!from || !to) continue;
            try { blocksApi.addEdge({ body: { from, to, kind: e.kind || 'contract', capability: e.capability } }); }
            catch (err) { errors.push({ from, to, error: String(err.message || err) }); }
          }
          return json(res, 200, { ok: true, template_id: tid, prefix, created, skipped, errors });
        } catch (e) {
          return json(res, 200, { ok: false, error: String(e.message || e) });
        }
      }

      // /atlas/files/mark — set status (alive/dead/archived) for a file.
      if (req.url === '/atlas/files/mark') {
        return tryFn(() => filesApi.markFile({
          path: String(body.path || ''),
          status: String(body.status || ''),
          block_id: body.block_id ? String(body.block_id) : undefined,
          reason: body.reason ? String(body.reason) : undefined,
        }));
      }
      // Phase N-3 — Cursor subagents (schema-syncer / verifier / wiki-builder).
      // Each is a small node script that returns structured JSON. The
      // route exposes them so the design UI's «Подагенты» panel can
      // launch them with one click; same scripts are MCP-callable.
      if (req.url === '/atlas/subagents/run') {
        const name = String(body.name || '');
        const subagents = {
          'schema-syncer': ['scripts/subagent_schema_syncer.mjs', '--json'],
          'verifier':      body.block_id
            ? ['scripts/subagent_verifier.mjs', String(body.block_id), '--json']
            : ['scripts/subagent_verifier.mjs', '--all', '--json'],
          'wiki-builder':  ['scripts/subagent_wiki_builder.mjs', '--json'],
        };
        if (!subagents[name]) return json(res, 200, { ok: false, error: `unknown subagent: ${name}` });
        try {
          const out = execFileSync('node', subagents[name], { cwd: ROOT, stdio: 'pipe' }).toString();
          let parsed = null; try { parsed = JSON.parse(out); } catch {}
          return json(res, 200, { ok: true, subagent: name, result: parsed || { raw: out } });
        } catch (e) {
          // Subagent exited non-zero (drift/broken found). Still return
          // the parsed JSON if any, so UI can render it.
          let parsed = null; try { parsed = JSON.parse((e.stdout || '').toString()); } catch {}
          return json(res, 200, parsed
            ? { ok: false, subagent: name, result: parsed }
            : { ok: false, subagent: name, error: String(e.message || e), stderr: (e.stderr || '').toString().slice(-1500) });
        }
      }

      // /atlas/files/sync-from-block — bulk-import block's files.md
      if (req.url === '/atlas/files/sync-from-block') {
        const bid = String(body.block_id || '');
        if (!bid) return json(res, 400, { ok: false, error: 'block_id required' });
        try {
          const p = path.join(ATLAS, 'blocks', bid, 'files.md');
          const txt = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
          return tryFn(() => filesApi.syncFromBlockFilesMd({ block_id: bid, files_md_text: txt }));
        } catch (e) {
          return json(res, 200, { ok: false, error: String(e.message || e) });
        }
      }

      // /atlas/subsystems/save — persist a drill-into-block subsystem.
      if (req.url === '/atlas/subsystems/save') {
        const pid = String(body.parent_id || body.block_id || '');
        if (!pid) return json(res, 400, { ok: false, error: 'parent_id required' });
        return tryFn(() => subsApi.saveSubsystem(pid, body));
      }

      // /atlas/activity-log/append — append a single JSON entry.
      if (req.url === '/atlas/activity-log/append') {
        try {
          const entry = {
            ts: body.ts || new Date().toISOString(),
            agent: body.agent || 'unknown',
            kind: body.kind || 'note',
            msg: String(body.msg || '').slice(0, 1000),
          };
          const p = path.join(clientRoot || ATLAS, 'activity_log.jsonl'); // R-8.13: per client
          fs.appendFileSync(p, JSON.stringify(entry) + '\n', 'utf8');
          // Cap at ~5000 lines to keep file manageable; rotate when bigger.
          const stat = fs.statSync(p);
          if (stat.size > 1_000_000) {
            const lines = fs.readFileSync(p, 'utf8').split(/\n/).filter(Boolean);
            fs.writeFileSync(p, lines.slice(-3000).join('\n') + '\n', 'utf8');
          }
          return json(res, 200, { ok: true });
        } catch (e) {
          return json(res, 200, { ok: false, error: String(e.message || e) });
        }
      }

      // /atlas/build-context-pack — wraps scripts/build_context_pack.mjs.
      // Returns the path to the freshly written JSON so the UI can deep-link.
      if (req.url === '/atlas/build-context-pack') {
        const bid = String(body.block_id || '');
        if (!bid) return json(res, 400, { ok: false, error: 'block_id required' });
        try {
          const out = execFileSync('node', ['scripts/build_context_pack.mjs', bid], { cwd: ROOT, stdio: 'pipe' }).toString();
          const fp = path.join('atlas', 'context_packs', `${bid}.json`);
          return json(res, 200, { ok: true, file: fp, out: out.trim() });
        } catch (e) {
          return json(res, 200, { ok: false, error: String(e.message || e), stderr: (e.stderr || '').toString().slice(0, 500) });
        }
      }
      // /atlas/sync-check — runs sync_audit_context for a block (or for
      // the whole atlas via b.core-sync). Real replacement for the mock
      // "1 рассинхрон" topbar pill.
      if (req.url === '/atlas/sync-check') {
        const bid = String(body.block_id || 'b.core-sync');
        try {
          const out = execFileSync('node', ['scripts/run_block_process.mjs', bid, 'sync_audit_context'], { cwd: ROOT, stdio: 'pipe' }).toString();
          return json(res, 200, { ok: true, block_id: bid, out: out.slice(-2000) });
        } catch (e) {
          return json(res, 200, { ok: false, error: String(e.message || e), stderr: (e.stderr || '').toString().slice(-2000) });
        }
      }

      // /runs/start — non-blocking variant of /run-block. Spawns the
      // implementation script detached and returns immediately. The UI
      // polls /runs/list?block_id=...&active=1 to track FSM progression.
      if (req.url === '/runs/start') {
        // R-7.22: client_id (or _client, matching the rest of the
        // mutator routes) tells startRunAsync to pass --client=<id>
        // and ATLAS_ROOT=atlas/clients/<id>/ to the spawned child.
        return tryFn(() => runsApi.startRunAsync({
          block_id:  String(body.block_id || ''),
          agent:     body.agent ? String(body.agent) : undefined,
          prompt:    body.prompt ? String(body.prompt) : undefined,
          client_id: body.client_id ? String(body.client_id) : (body._client ? String(body._client) : undefined),
          profile:   body.profile ? String(body.profile) : undefined, // R-7.90 (S-10)
        }));
      }
      // R-8.09 (b.clarify) — the operator's answer to the agent's declared
      // frame: «confirmed» (optionally starting the implementation run right
      // away, with the agent that declared) or «corrected» with what the block
      // actually is (optionally starting the re-declaration). Deliberately an
      // HTTP route for the canvas and NOT an MCP tool: an agent that could
      // confirm its own frame would make the review meaningless.
      if (req.url === '/atlas/frame-review') {
        const SAFE_ID = /^[a-zA-Z0-9_-][a-zA-Z0-9._-]*$/;
        const blockId = String(body.block_id || '');
        const clientArg = String(body.client_id || body._client || '');
        if (!SAFE_ID.test(blockId)) return json(res, 400, { ok: false, error: 'invalid block_id' });
        if (clientArg && !SAFE_ID.test(clientArg)) return json(res, 400, { ok: false, error: 'invalid client' });
        const root = clientArg ? path.join(ROOT, 'atlas', 'clients', clientArg) : ATLAS;
        if (!fs.existsSync(path.join(root, 'blocks', blockId))) return json(res, 404, { ok: false, error: 'not_found' });
        const verdict = String(body.verdict || '');
        let run = null;
        try {
          recordFrameReview({ block_id: blockId, atlas_root: root, verdict, correction: String(body.correction || ''), actor: 'operator (canvas)' });
        } catch (e) {
          return json(res, 200, { ok: false, error: String(e.message || e) });
        }
        const meaning = blockMeaningSummary(blockId, root);
        if (body.start_run) {
          // Same agent that declared, unless the operator picked another.
          const agent = String(body.agent || meaning.gate?.last_declared_agent || '') || undefined;
          try {
            run = runsApi.startRunAsync({ block_id: blockId, agent, client_id: clientArg || undefined });
          } catch (e) {
            run = { ok: false, error: String(e.message || e) };
          }
        }
        return json(res, 200, { ok: true, ...meaning, run });
      }
      // R-8.10 (b.clarify) — write the trajectory section of mission.md from
      // the canvas. Goes through blocksApi.patchBlockFile (history snapshot,
      // etag, audit line) — the one writer of block files — and returns the
      // fresh meaning summary. Changing the mission changes the contract
      // fingerprint, so a confirmed frame becomes stale: intended, the agent
      // should re-declare against the new direction.
      if (req.url === '/atlas/blocks/trajectory') {
        const SAFE_ID = /^[a-zA-Z0-9_-][a-zA-Z0-9._-]*$/;
        const blockId = String(body.block_id || '');
        const clientArg = String(body.client_id || body._client || '');
        if (!SAFE_ID.test(blockId)) return json(res, 400, { ok: false, error: 'invalid block_id' });
        if (clientArg && !SAFE_ID.test(clientArg)) return json(res, 400, { ok: false, error: 'invalid client' });
        const root = clientArg ? path.join(ROOT, 'atlas', 'clients', clientArg) : ATLAS;
        const missionPath = path.join(root, 'blocks', blockId, 'mission.md');
        if (!fs.existsSync(path.join(root, 'blocks', blockId))) return json(res, 404, { ok: false, error: 'not_found' });
        const text = String(body.text || '');
        if (text.length > 4000) return json(res, 200, { ok: false, error: 'a trajectory is limited to 4000 characters' });
        try {
          const current = fs.existsSync(missionPath) ? fs.readFileSync(missionPath, 'utf8') : '';
          blocksApi.patchBlockFile({
            atlas_root: root, block_id: blockId, file: 'mission.md',
            content: setTrajectory(current, text),
            if_match_mtime: body.if_match_mtime || undefined,
            source: 'manual trajectory',
          });
        } catch (e) {
          return json(res, 200, { ok: false, error: String(e.message || e), conflict: e && e.name === 'EtagMismatchError' });
        }
        return json(res, 200, { ok: true, ...blockMeaningSummary(blockId, root) });
      }
      // R-8.13 (b.clarify) — what a draft of a contract file would change,
      // BEFORE it is written: delta by units of meaning and the risky parts
      // (a requirement removed, a threshold changed, facts added by
      // «rewrite», a draft about another product). Read-only; the save stays
      // the operator's, through /atlas/blocks/patch-file.
      if (req.url === '/atlas/blocks/draft-review') {
        const SAFE_ID = /^[a-zA-Z0-9_-][a-zA-Z0-9._-]*$/;
        const blockId = String(body.block_id || '');
        const clientArg = String(body.client_id || body._client || '');
        const file = String(body.file || '');
        if (!SAFE_ID.test(blockId)) return json(res, 400, { ok: false, error: 'invalid block_id' });
        if (clientArg && !SAFE_ID.test(clientArg)) return json(res, 400, { ok: false, error: 'invalid client' });
        if (!/^[a-z][a-z_]*\.md$/.test(file)) return json(res, 400, { ok: false, error: 'invalid file' });
        const root = clientArg ? path.join(ROOT, 'atlas', 'clients', clientArg) : ATLAS;
        const dir = path.join(root, 'blocks', blockId);
        if (!fs.existsSync(dir)) return json(res, 404, { ok: false, error: 'not_found' });
        const draft = String(body.draft || '');
        if (draft.length > 100_000) return json(res, 200, { ok: false, error: 'draft too large' });
        const read = (p) => { try { return fs.readFileSync(p, 'utf8'); } catch { return ''; } };
        const mode = ['fill', 'rewrite', 'expand', 'manual'].includes(body.mode) ? body.mode : 'manual';
        return json(res, 200, {
          ok: true,
          ...reviewDraft({
            file, draft, mode,
            current: read(path.join(dir, file)),
            mission: file === 'mission.md' ? '' : read(path.join(dir, 'mission.md')),
            project: read(path.join(root, 'project.md')),
          }),
        });
      }
      // /llm/advice — bridge to b.llm-gateway. Returns ok:true with
      // advice text on success, ok:false with mock fallback if no
      // provider is configured (callLLM degrades gracefully).
      if (req.url === '/llm/advice') {
        return runsApi.callAdvice({
          block_id:     body.block_id ? String(body.block_id) : undefined,
          prompt:       body.prompt   ? String(body.prompt)   : undefined,
          context:      body.context,
          context_kind: body.context_kind ? String(body.context_kind) : undefined,
        }).then((r) => json(res, 200, r), (e) => json(res, 200, { ok: false, error: String(e.message || e) }));
      }

      // ─── Phase M — Sima synthesis (block / edges / tasks) ──────────
      if (req.url === '/llm/synthesize-block') {
        return synthApi.synthesizeBlock({
          source_text:     String(body.source_text || body.text || ''),
          product_context: body.product_context || null,
          count:           body.count,
          intent:          body.intent ? String(body.intent) : undefined,
        }).then((r) => json(res, 200, r), (e) => json(res, 200, { ok: false, error: String(e.message || e) }));
      }
      if (req.url === '/llm/suggest-edges') {
        return synthApi.suggestEdges({
          focal_block_id: String(body.focal_block_id || body.block_id || ''),
          modules:        Array.isArray(body.modules) ? body.modules : [],
          edges:          Array.isArray(body.edges)   ? body.edges   : [],
        }).then((r) => json(res, 200, r), (e) => json(res, 200, { ok: false, error: String(e.message || e) }));
      }
      if (req.url === '/llm/decompose-tasks') {
        return synthApi.decomposeTasks({
          block_id: String(body.block_id || ''),
          title:    body.title ? String(body.title) : undefined,
          mission:  body.mission ? String(body.mission) : undefined,
          layer:    body.layer ? String(body.layer) : undefined,
        }).then((r) => json(res, 200, r), (e) => json(res, 200, { ok: false, error: String(e.message || e) }));
      }
      if (req.url === '/llm/fill-field') {
        return synthApi.fillField({
          block_id: String(body.block_id || ''),
          field:    String(body.field || ''),
          mission_context: body.mission_context ? String(body.mission_context) : undefined,
          layer:    body.layer ? String(body.layer) : undefined,
          neighbors: body.neighbors || undefined,
          client_id: body._client ? String(body._client) : (body.client_id ? String(body.client_id) : undefined),
        }).then((r) => json(res, 200, r), (e) => json(res, 200, { ok: false, error: String(e.message || e) }));
      }
      // Phase Q-3: architecture review across the whole product.
      // Reads project + rules + tech_stack + every live block's mission +
      // tech_stack + edges → asks the LLM for systemic concerns.
      // Persisted to atlas/architecture_reviews/_latest.json.
      if (req.url === '/llm/architecture-review') {
        try {
          const safeRead = (p, max = 4000) => { try { return fs.existsSync(p) ? fs.readFileSync(p, 'utf8').slice(0, max) : ''; } catch { return ''; } };
          const graphPath = path.join(ATLAS, 'graph.json');
          if (!fs.existsSync(graphPath)) return json(res, 200, { ok: false, error: 'graph.json missing' });
          const graph = JSON.parse(fs.readFileSync(graphPath, 'utf8'));
          const live = (graph.blocks || []).filter((b) => b.status !== 'archived');
          const blocks = live.map((b) => ({
            id: b.id,
            title: b.title || b.id,
            layer: b.layer || 'logic',
            status: b.status || 'idea',
            tech_stack: b.tech_stack || [],
            mission: safeRead(path.join(ATLAS, 'blocks', b.id, 'mission.md'), 1000),
          }));
          const inputs = {
            project_md:    safeRead(path.join(ATLAS, 'project.md'), 3000),
            rules_md:      safeRead(path.join(ATLAS, 'rules.md'), 2000),
            tech_stack_md: safeRead(path.join(ATLAS, 'tech_stack.md'), 1500),
            blocks,
            edges: graph.edges || [],
          };
          return synthApi.reviewArchitecture(inputs).then((r) => {
            try {
              const dir = path.join(ATLAS, 'architecture_reviews');
              fs.mkdirSync(dir, { recursive: true });
              const ts = new Date().toISOString();
              fs.writeFileSync(path.join(dir, '_latest.json'), JSON.stringify({ ...r, checked_at: ts, block_count: blocks.length }, null, 2) + '\n', 'utf8');
              fs.writeFileSync(path.join(dir, `${ts.replace(/[:.]/g, '-')}.json`), JSON.stringify({ ...r, checked_at: ts, block_count: blocks.length }, null, 2) + '\n', 'utf8');
            } catch {}
            return json(res, 200, { ...r, block_count: blocks.length });
          }, (e) => json(res, 200, { ok: false, error: String(e.message || e) }));
        } catch (e) {
          return json(res, 200, { ok: false, error: String(e.message || e) });
        }
      }

      // Phase N-1: LLM-validator «миссия vs реализация».
      // Assembles all block files + global rules + neighbor provides
      // server-side, then asks the LLM whether ACTUAL matches PROMISED.
      if (req.url === '/llm/validate-block') {
        const bid = String(body.block_id || '');
        if (!bid) return json(res, 400, { ok: false, error: 'block_id required' });
        try {
          const blkDir = path.join(ATLAS, 'blocks', bid);
          if (!fs.existsSync(blkDir)) return json(res, 200, { ok: false, error: 'block not found' });
          const safeRead = (p, max = 4000) => {
            try { return fs.existsSync(p) ? fs.readFileSync(p, 'utf8').slice(0, max) : ''; } catch { return ''; }
          };
          const tail = (p, lines = 30) => {
            try {
              if (!fs.existsSync(p)) return '';
              const all = fs.readFileSync(p, 'utf8').split(/\n/);
              return all.slice(-lines).join('\n');
            } catch { return ''; }
          };
          // Read block contract files
          const inputs = {
            block_id: bid,
            mission:       safeRead(path.join(blkDir, 'mission.md')),
            user_story:    safeRead(path.join(blkDir, 'user_story.md'), 2000),
            kpi:           safeRead(path.join(blkDir, 'kpi.md')),
            acceptance:    safeRead(path.join(blkDir, 'acceptance.md')),
            tasks:         safeRead(path.join(blkDir, 'tasks.md')),
            depends_on_md: safeRead(path.join(blkDir, 'depends_on.md'), 1500),
            provides_md:   safeRead(path.join(blkDir, 'provides.md'), 1500),
            decisions:     tail(path.join(blkDir, 'decisions.log'), 40),
            checks_tail:   tail(path.join(blkDir, 'checks.log'), 25),
            files:         safeRead(path.join(blkDir, 'files.md'), 1500),
            code_summary:  safeRead(path.join(blkDir, 'code_summary.md'), 2500),
            project_md:    safeRead(path.join(ATLAS, 'project.md')),
            rules_md:      safeRead(path.join(ATLAS, 'rules.md')),
            tech_stack_md: safeRead(path.join(ATLAS, 'tech_stack.md')),
          };
          // Pull neighbor provides for depends_on context
          try {
            const graph = JSON.parse(fs.readFileSync(path.join(ATLAS, 'graph.json'), 'utf8'));
            const block = (graph.blocks || []).find((b) => b.id === bid);
            const neighborIds = (block?.depends_on || []).map((d) => String(d).split(':')[0].trim());
            inputs.neighbors = neighborIds.slice(0, 8).map((nid) => {
              const n = (graph.blocks || []).find((b) => b.id === nid);
              if (!n) return null;
              return {
                id: nid,
                layer: n.layer || '',
                provides_md: safeRead(path.join(ATLAS, 'blocks', nid, 'provides.md'), 600),
              };
            }).filter(Boolean);
          } catch {}
          return synthApi.validateBlock(inputs)
            .then((r) => {
              // Persist verdict alongside acceptance for history viewing
              try {
                const dir = path.join(ATLAS, 'validations', bid);
                fs.mkdirSync(dir, { recursive: true });
                const ts = new Date().toISOString();
                fs.writeFileSync(path.join(dir, '_latest.json'), JSON.stringify({ ...r, checked_at: ts }, null, 2) + '\n', 'utf8');
                fs.writeFileSync(path.join(dir, `${ts.replace(/[:.]/g, '-')}.json`), JSON.stringify({ ...r, checked_at: ts }, null, 2) + '\n', 'utf8');
              } catch {}
              return json(res, 200, r);
            }, (e) => json(res, 200, { ok: false, error: String(e.message || e) }));
        } catch (e) {
          return json(res, 200, { ok: false, error: String(e.message || e) });
        }
      }
      if (req.url === '/llm/rewrite-field') {
        return synthApi.rewriteField({
          block_id: String(body.block_id || ''),
          field:    String(body.field || ''),
          current_content: body.current_content ? String(body.current_content) : undefined,
          mission_context: body.mission_context ? String(body.mission_context) : undefined,
          client_id: body._client ? String(body._client) : (body.client_id ? String(body.client_id) : undefined),
        }).then((r) => json(res, 200, r), (e) => json(res, 200, { ok: false, error: String(e.message || e) }));
      }
      // R-7.42 — «✨ Развернуть»: добавляет контекст к текущему черновику.
      if (req.url === '/llm/expand-field') {
        return synthApi.expandField({
          block_id: String(body.block_id || ''),
          field:    String(body.field || ''),
          current_content: body.current_content ? String(body.current_content) : undefined,
          mission_context: body.mission_context ? String(body.mission_context) : undefined,
          client_id: body._client ? String(body._client) : (body.client_id ? String(body.client_id) : undefined),
        }).then((r) => json(res, 200, r), (e) => json(res, 200, { ok: false, error: String(e.message || e) }));
      }

      // Phase G — Composer intake helpers.
      // /api/intake/extract — pull structured insights (goals/constraints/
      //                       ideas/risks/terms) from any source text.
      if (req.url === '/api/intake/extract') {
        return synthApi.extractInsights({
          text: String(body.text || ''),
          kind: body.kind ? String(body.kind) : undefined,
        }).then((r) => json(res, 200, r), (e) => json(res, 200, { ok: false, error: String(e.message || e) }));
      }
      // /api/intake/transcribe — graceful stub. The actual whisper call
      // requires a separate provider integration (OpenAI / local whisper.cpp)
      // — wired here as a deliberate no-op with a clear hint so the UI
      // can switch to "paste transcript text" mode.
      if (req.url === '/api/intake/transcribe') {
        return json(res, 200, {
          ok: false,
          error: 'transcription not configured',
          hint: 'Установите WHISPER_API_KEY и реализуйте provider в scripts/atlas_synthesis_api.mjs::transcribe(). Пока что вставьте транскрипт в поле «Текст».',
        });
      }
      // Phase R-2 — Sima orchestrator: fill the schema from a chat
      // transcript in one call. body: {transcript, target_block_ids?,
      // propose_new?, dry_run?, client_id?}
      if (req.url === '/atlas/sima/fill-from-chat') {
        try {
          const { simaFillFromChat } = await import('./sima_fill_from_chat.mjs');
          return simaFillFromChat({
            transcript: String(body.transcript || ''),
            target_block_ids: Array.isArray(body.target_block_ids) ? body.target_block_ids.map(String) : undefined,
            proposeNew: body.propose_new !== false,
            dryRun: !!body.dry_run,
            client_id: body._client || body.client_id || undefined,
          }).then((r) => json(res, 200, r), (e) => json(res, 200, { ok: false, error: String(e.message || e) }));
        } catch (e) {
          return json(res, 200, { ok: false, error: String(e.message || e) });
        }
      }

      // Phase R-3 — trigger the chat watcher one-shot. body: {mode?, min_new_chars?}
      if (req.url === '/atlas/sima/watch-chats') {
        try {
          const { watchOnce } = await import('./sima_watch_chats.mjs');
          return watchOnce({
            mode: body.mode === 'auto' ? 'auto' : 'propose',
            minNewChars: Number.isFinite(body.min_new_chars) ? body.min_new_chars : undefined,
          }).then((r) => json(res, 200, { ok: true, ...r }), (e) => json(res, 200, { ok: false, error: String(e.message || e) }));
        } catch (e) {
          return json(res, 200, { ok: false, error: String(e.message || e) });
        }
      }
      // Phase R-3 — read the most recent watcher status for UI polling.
      if (req.url === '/atlas/sima/watch-chats/status' && req.method === 'GET') {
        try {
          const p = path.join(ROOT, 'atlas', 'run_state', 'chat_watch_status.json');
          if (!fs.existsSync(p)) return json(res, 200, { ok: true, status: null });
          return json(res, 200, { ok: true, status: JSON.parse(fs.readFileSync(p, 'utf8')) });
        } catch (e) {
          return json(res, 200, { ok: false, error: String(e.message || e) });
        }
      }

      // Phase J-3 fix: scaffold an empty client namespace.
      // body: { id }. Creates atlas/clients/<id>/ with empty graph.json
      // + minimal project.md/rules.md/tech_stack.md placeholders + blocks/.
      // Idempotent: returns ok:true with `created: false` if already exists.
      if (req.url === '/atlas/clients/create') {
        try {
          const id = String(body.id || '').trim();
          if (!/^[a-zA-Z0-9._-]{1,32}$/.test(id)) {
            return json(res, 200, { ok: false, error: 'invalid id (a-z, 0-9, ., _, -; ≤32 chars)' });
          }
          if (id === 'main') return json(res, 200, { ok: false, error: '«main» is reserved for the default namespace' });
          const dir = path.join(ATLAS, 'clients', id);
          if (fs.existsSync(dir)) {
            return json(res, 200, { ok: true, id, created: false, hint: 'already exists' });
          }
          fs.mkdirSync(path.join(dir, 'blocks'), { recursive: true });
          const ts = new Date().toISOString();
          fs.writeFileSync(path.join(dir, 'graph.json'), JSON.stringify({ blocks: [], edges: [] }, null, 2) + '\n', 'utf8');
          fs.writeFileSync(path.join(dir, 'project.md'),    `# ${id}\n\n## Цель\n_(заполни через 📖 Доки)_\n\n## Миссия\n\n## JTBD\n\n## Аудитория\n\n_Создан ${ts}_\n`, 'utf8');
          fs.writeFileSync(path.join(dir, 'rules.md'),      `# Rules\n\n_(правила кода для этого проекта — стиль, запреты, conventions)_\n`, 'utf8');
          fs.writeFileSync(path.join(dir, 'tech_stack.md'), `# Tech stack\n\n## Frontend\n\n## Backend\n\n## Infra\n\n## Запреты\n`, 'utf8');
          return json(res, 200, { ok: true, id, created: true });
        } catch (e) {
          return json(res, 200, { ok: false, error: String(e.message || e) });
        }
      }

      // Phase R-7.4 — nuke-option for stuck client state.
      // body: { id, confirm: true }. Wipes graph.json + blocks/ + proposals/
      // + acceptance_runs/ for that client, keeps the dir + project.md /
      // rules.md / tech_stack.md (those carry operator notes that are
      // independent of code). Returns counts of what was deleted.
      if (req.url === '/atlas/clients/reset') {
        try {
          const id = String(body.id || '').trim();
          if (!/^[a-zA-Z0-9._-]{1,32}$/.test(id)) {
            return json(res, 200, { ok: false, error: 'invalid id' });
          }
          if (id === 'main') {
            return json(res, 200, { ok: false, error: '«main» reset is refused — it would wipe the root atlas; use git revert if you really mean it' });
          }
          if (body.confirm !== true) {
            return json(res, 200, { ok: false, error: 'reset requires {"confirm": true} to prevent accidental wipes' });
          }
          const dir = path.join(ATLAS, 'clients', id);
          if (!fs.existsSync(dir)) {
            return json(res, 200, { ok: true, id, reset: false, hint: 'client not found, nothing to reset' });
          }
          const counts = { blocks_dirs: 0, proposals_files: 0, acceptance_runs_dirs: 0 };
          // graph.json → empty
          fs.writeFileSync(path.join(dir, 'graph.json'), JSON.stringify({ blocks: [], edges: [] }, null, 2) + '\n', 'utf8');
          // blocks/ subtree
          const blocksDir = path.join(dir, 'blocks');
          if (fs.existsSync(blocksDir)) {
            for (const entry of fs.readdirSync(blocksDir)) {
              try { fs.rmSync(path.join(blocksDir, entry), { recursive: true, force: true }); counts.blocks_dirs += 1; } catch {}
            }
          } else {
            fs.mkdirSync(blocksDir, { recursive: true });
          }
          // proposals/ subtree
          const proposalsDir = path.join(dir, 'proposals');
          if (fs.existsSync(proposalsDir)) {
            for (const entry of fs.readdirSync(proposalsDir)) {
              try { fs.rmSync(path.join(proposalsDir, entry), { recursive: true, force: true }); counts.proposals_files += 1; } catch {}
            }
          }
          // acceptance_runs/ subtree
          const accDir = path.join(dir, 'acceptance_runs');
          if (fs.existsSync(accDir)) {
            for (const entry of fs.readdirSync(accDir)) {
              try { fs.rmSync(path.join(accDir, entry), { recursive: true, force: true }); counts.acceptance_runs_dirs += 1; } catch {}
            }
          }
          console.log(`[atlas] reset client ${id}: cleared ${counts.blocks_dirs} blocks, ${counts.proposals_files} proposals, ${counts.acceptance_runs_dirs} acceptance_runs`);
          return json(res, 200, { ok: true, id, reset: true, counts });
        } catch (e) {
          return json(res, 200, { ok: false, error: String(e.message || e) });
        }
      }

      // Phase P-3 — capture a screenshot of a block's UI. body:
      //   { block_id, url? (optional override), full? }
      // If url not given, falls back to graph.json block.ui_url. Returns
      // {ok, file, captured_at} or {ok:false, error} (e.g. when
      // playwright is missing or sandbox can't reach the URL).
      const screenshotM = req.url.match(/^\/atlas\/blocks\/([a-zA-Z0-9._-]+)\/screenshot$/);
      if (screenshotM) {
        const bid = screenshotM[1];
        try {
          const { screenshotBlock } = await import('./screenshot_block.mjs');
          return screenshotBlock({
            block_id: bid,
            url: body.url ? String(body.url) : undefined,
            fullPage: !!body.full,
          }).then((r) => json(res, 200, r), (e) => json(res, 200, { ok: false, error: String(e.message || e) }));
        } catch (e) {
          return json(res, 200, { ok: false, error: String(e.message || e) });
        }
      }

      // /atlas/blocks/patch-file — write a block's mission.md/kpi.md/etc.
      // body.if_match_mtime (ISO) → ETag-style guard against clobbering
      // changes made between read and write.
      if (req.url === '/atlas/blocks/patch-file') {
        const id = String(body.block_id || body.id || '');
        if (!id) return json(res, 400, { ok: false, error: 'block_id required' });
        // Phase R-6 — honour _client so per-tenant block edits land in
        // atlas/clients/<id>/blocks/<block>/, not in root.
        const cRoot = body._client
          ? path.join(ROOT, 'atlas', 'clients', String(body._client))
          : undefined;
        return tryFn(() => blocksApi.patchBlockFile({
          atlas_root: cRoot,
          block_id: id,
          file: String(body.file || ''),
          content: String(body.content || ''),
          if_match_mtime: body.if_match_mtime || undefined,
          source: body.source ? String(body.source) : undefined, // R-8.13
        }));
      }

      // PR4.5: run the configured coding agent on a block
      if (req.url === '/run-block') {
        const blockId = String(body.block_id || '');
        if (!blockId) return json(res, 400, { ok: false, error: 'block_id required' });
        const userPrompt = String(body.prompt || '');
        const agentEnv = body.agent ? { ATLAS_AGENT: String(body.agent) } : {};
        const args = ['scripts/run_block_implementation.mjs', blockId];
        if (userPrompt) args.push('--', userPrompt);
        try {
          const out = execFileSync('node', args, { stdio: 'pipe', env: { ...process.env, ...agentEnv } }).toString();
          return json(res, 200, { ok: true, out });
        } catch (e) {
          return json(res, 200, { ok: false, error: String(e.message || e), stderr: (e.stderr || '').toString().slice(0, 2000) });
        }
      }
      return json(res, 404, { ok: false, error: 'unknown endpoint' });
    } catch (e) {
      return json(res, 500, { ok: false, error: String(e) });
    }
  });
});

server.listen(port, () => {
  console.log(`atlas_api_server listening on http://localhost:${port}`);
});

#!/usr/bin/env node
// R-8.14 (b.code-graph) — the code map has to tell the truth about the code,
// or the building the operator walks through is a picture of something else:
//   g1  a file is cut into parts that cover every line exactly once; small
//       private constants fold in; routes, sections, an IIFE wrapper
//   g2  stack: runtime, packages, what a file touches
//   g3  what starts a file: npm scripts, nightly steps, the canvas page, MCP
//   g4  connections that are not imports: HTTP calls and started scripts —
//       comments and module specifiers do not count, line numbers stay true
//   g5  why a file exists: library / test / command / conductor / generated /
//       orphan, and a purpose written in files.md wins over the derived one
//   g6  block links: in code and contract / contract only / code only /
//       tests only; a conductor's starts are not dependencies; runtime calls
//       declared in calls.md (R-8.15), test runs are checks
//   g7  a whole map on a disposable repo, and the file route serves only
//       files on the map
//   g8  the real atlas: every file of a live block is on the map, has a role,
//       a purpose and parts that add up
//   g9  connections through atlas files (R-8.16): which atlas files a file
//       names and whether it writes them (through a name, one more name, a
//       path function), who owns each one (files.md / the block store / the
//       only writer / nobody), regex routes and the most specific route of a
//       call, and a call through the server backing a declared link; the
//       vocabulary comes from git and from what the code makes, not from what
//       runs left on disk (R-8.17)
//   g10 pages (R-8.19): the names code uses for a page, what opens it (a
//       window, a static server, a wait for the port), what it loads, and the
//       links both make between blocks

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import {
  segmentsOf, fileStack, entryPoints, httpCalls, spawnedScripts, generatedBy,
  fileRole, filePurpose, blockLinks, buildCodeMap, readMapFile, wantLine, missionLine,
  routeFromRegex, atlasVocabulary, dataRefs, dataOwners, artefactOwners, trackedAtlas, atlasNamesInCode,
  pageNames, pagesOpened, pageScripts,
} from '../scripts/atlas_map.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
const check = (name, cond, detail = '') => { if (!cond) failures.push(`${name}${detail ? ' — ' + detail : ''}`); };
const covers = (segs, n) => segs.length && segs[0].start === 1 && segs[segs.length - 1].end === n && segs.every((s, i) => i === 0 || s.start === segs[i - 1].end + 1);

// ── g1: parts of a file ────────────────────────────────────────────────────
{
  const src = [
    '#!/usr/bin/env node', '// What this file is for.', "import fs from 'node:fs';", '',
    "const A = 1;", "const B = 2;", '',
    '// ── reading ──────────', '// Reads one thing.', 'export function readOne(p) {', '  return fs.readFileSync(p);', '}', '',
    'function helper() {', '  return 1;', '}', '',
    'export const BIG = {', '  a: 1,', '  b: 2,', '  c: 3,', '};', '',
  ].join('\n');
  const r = segmentsOf(src, 'scripts/x.mjs', new Set(['readOne', 'BIG']));
  check('g1: parts cover every line once', covers(r.segments, r.lines), JSON.stringify(r.segments.map((s) => [s.name, s.start, s.end])));
  check('g1: small private constants fold into the header', r.segments[0].kind === 'head' && !r.segments.some((s) => s.name === 'A' || s.name === 'B'), JSON.stringify(r.segments.map((s) => s.name)));
  const one = r.segments.find((s) => s.name === 'readOne');
  check('g1: an exported function with the comment above it', one && one.kind === 'fn' && one.exported && one.doc === 'Reads one thing.', JSON.stringify(one));
  check('g1: a section comment becomes a divider', r.sections.length === 1 && r.sections[0].title === 'reading', JSON.stringify(r.sections));
  check('g1: the header comment is the file\'s description', r.header === 'What this file is for.', r.header);
  check('g1: a private function is a part, not exported', r.segments.find((s) => s.name === 'helper')?.exported === false);

  const server = [
    "import http from 'node:http';", 'const srv = http.createServer((req, res) => {',
    "  if (req.method === 'GET' && req.url === '/health') { return res.end('ok'); }",
    '  // The map.', "  if (req.url.startsWith('/atlas/map')) { return res.end('{}'); }",
    "  if (req.url === '/atlas/blocks/patch-file') { return res.end('{}'); }", '});',
  ].join('\n');
  const routes = segmentsOf(server, 'scripts/s.mjs').segments.filter((s) => s.kind === 'route');
  check('g1: routes inside one handler are parts, with method and prefix', routes.length === 3
    && routes[0].name === 'GET /health' && routes[0].route.prefix === false
    && routes[1].route.prefix === true && routes[1].doc === 'The map.' && routes[2].name === 'POST /atlas/blocks/patch-file', JSON.stringify(routes));

  const iife = ['(function () {', ...Array.from({ length: 160 }, (_, i) => (i % 40 === 0 ? `  function f${i}() {` : i % 40 === 39 ? '  }' : '    x();')), '})();'].join('\n');
  const inner = segmentsOf(iife, 'frontend/y.js').segments;
  check('g1: a script wrapped in one IIFE is read one level in', inner.filter((s) => s.kind === 'fn').length === 4, JSON.stringify(inner.map((s) => s.name)));

  const jsx = 'function Panel() {\n  return null;\n}\nfunction helper() {}\n';
  check('g1: a capitalised function in .jsx is a component', segmentsOf(jsx, 'frontend/a.jsx').segments[0].kind === 'component');
}

// ── g2: stack ──────────────────────────────────────────────────────────────
{
  const imp = (from) => ({ external: true, from });
  const node = fileStack('scripts/a.mjs', { imports: [imp('node:fs'), imp('node:child_process'), imp('node:path')] });
  check('g2: a Node script: runtime and what it touches', node.runtime === 'Node.js · ES-модуль' && node.abilities.join() === 'файлы,запуск процессов' && !node.packages.length, JSON.stringify(node));
  const el = fileStack('extensions/desktop/main.mjs', { imports: [imp('electron'), imp('electron-updater'), imp('node:http')] });
  check('g2: Electron main with its packages', el.runtime === 'Electron · главный процесс' && el.packages.join() === 'electron,electron-updater' && el.abilities.includes('сеть'), JSON.stringify(el));
  check('g2: a .jsx file is React built in the browser', fileStack('frontend/atlas_design/x.jsx').runtime.startsWith('React'));
  check('g2: a .js file of the frontend runs in the browser', fileStack('frontend/atlas_design/x.js').runtime === 'JavaScript в браузере');
  check('g2: scoped packages keep their scope', fileStack('tests/x.mjs', { imports: [imp('@playwright/test')] }).packages[0] === '@playwright/test');
}

// ── g3: what starts a file ─────────────────────────────────────────────────
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sima-map-'));
try {
  const w = (p, t) => { fs.mkdirSync(path.dirname(path.join(tmp, p)), { recursive: true }); fs.writeFileSync(path.join(tmp, p), t); };
  w('package.json', JSON.stringify({ scripts: { dev: 'node scripts/dev.mjs --x', 'test:ui': 'playwright test tests/playwright/a.spec.ts' } }));
  w('scripts/nightly_consolidation.mjs', "const STEPS = [\n  ['lib_selftest', 'node tests/lib.selftest.mjs'],\n  ['report', 'node scripts/report.mjs --json'],\n];\n");
  w('frontend/atlas_design/index.html', '<script src="panel.jsx?v=1"></script><script src="https://unpkg.com/react@18.3.1/umd/react.js"></script>');
  w('.mcp.json', JSON.stringify({ mcpServers: { atlas: { command: 'node', args: ['scripts/mcp.mjs'] } } }));
  // R-8.20 — hooks: the agent itself starts these on its events
  w('.claude/settings.json', JSON.stringify({ hooks: {
    PreToolUse: [{ hooks: [{ type: 'command', command: 'node "$CLAUDE_PROJECT_DIR"/scripts/hook.mjs', async: true }] }],
    Stop: [{ hooks: [{ type: 'command', command: 'node "$CLAUDE_PROJECT_DIR"/scripts/hook.mjs' }] }],
  } }));
  w('.cursor/hooks.json', JSON.stringify({ version: 1, hooks: { afterFileEdit: [{ command: 'node scripts/edit.mjs' }] } }));
  // R-8.22 — Codex: Claude Code's shape, the script from the repository root
  w('.codex/hooks.json', JSON.stringify({ description: 'x', hooks: { PostToolUse: [{ hooks: [{ type: 'command', command: 'node "$(git rev-parse --show-toplevel 2>/dev/null || pwd)/scripts/live.mjs" --codex', async: true }] }] } }));
  const runs = entryPoints(tmp);
  const k = (p) => (runs.get(p) || []).map((r) => `${r.kind}:${r.name}`).join();
  check('g3: npm scripts', k('scripts/dev.mjs') === 'npm:dev' && k('tests/playwright/a.spec.ts') === 'npm:test:ui', JSON.stringify([...runs]));
  check('g3: nightly steps', k('tests/lib.selftest.mjs') === 'nightly:lib_selftest' && k('scripts/report.mjs') === 'nightly:report');
  check('g3: the canvas page, not the CDN', k('frontend/atlas_design/panel.jsx') === 'page:index.html' && ![...runs.keys()].some((p) => p.includes('react')));
  check('g3: the MCP config', k('scripts/mcp.mjs') === 'mcp:atlas');
  check('g3: hooks of Claude Code, Cursor and Codex start their scripts (R-8.20, R-8.22)', k('scripts/hook.mjs') === 'hook:Claude Code · PreToolUse,hook:Claude Code · Stop' && k('scripts/edit.mjs') === 'hook:Cursor · afterFileEdit' && k('scripts/live.mjs') === 'hook:Codex · PostToolUse', JSON.stringify([...runs]));

  // ── g4: links that are not imports ──────────────────────────────────────
  const rts = segmentsOf("const s = (req) => {\n  if (req.url === '/atlas/state') {}\n  if (req.url.startsWith('/atlas/blocks/')) {}\n  if (req.url === '/runs/start') {}\n};\n", 'scripts/srv.mjs').segments.filter((s) => s.kind === 'route');
  const calls = httpCalls([
    '/*', ' * a long comment that mentions', " * '/runs/start' must not count", ' */',
    "fetch('/atlas/state');", "getJson('/atlas/blocks/' + id + '/meaning');", "// postJson('/runs/start')", "post('/nowhere');",
  ].join('\n'), rts);
  check('g4: API calls found, a commented one ignored, an unknown path ignored', JSON.stringify(calls.map((c) => c.route)) === '["POST /atlas/state","POST /atlas/blocks/"]', JSON.stringify(calls));
  check('g4: line numbers survive a multi-line comment', calls[0]?.line === 5 && calls[1]?.line === 6, JSON.stringify(calls));
  const sp = spawnedScripts([
    "import { a } from '../scripts/lib.mjs';",
    "spawnSync('node', ['scripts/one.mjs']);",
    "run('node scripts/two.mjs --flag');",
    "spawnSync('node', [path.join(ROOT, 'scripts', 'three.mjs')]);",
    "// spawnSync('node', ['scripts/four.mjs'])",
  ].join('\n'));
  check('g4: started scripts — not a module specifier, not a comment', JSON.stringify(sp.map((x) => x.file)) === '["scripts/one.mjs","scripts/two.mjs","scripts/three.mjs"]', JSON.stringify(sp));
  // R-8.15 — a command shown to a person, or a script read as a file, is not a start
  const shown = spawnedScripts([
    "console.error(`  fix:    node scripts/verify.mjs ${id}`);",
    "return { fixHint: `node scripts/verify.mjs ${id}` };",
    "const txt = fs.readFileSync(path.join(root, 'scripts', 'mcp.mjs'), 'utf8');",
    "const RUN = { 'verify-all': { rel: 'scripts/all.mjs', args: [] } };",
    "runScriptInBackground('scripts/wiki.mjs', [], {});",
    "const cascadeArgs = ['scripts/cascade.mjs', block.id];",
  ].join('\n'));
  check('g4: hints and file reads are not starts; launch tables and helpers are', JSON.stringify(shown.map((x) => x.file)) === '["scripts/all.mjs","scripts/wiki.mjs","scripts/cascade.mjs"]', JSON.stringify(shown));
  check('g4: «AUTO-GENERATED by» names the generator', generatedBy('// AUTO-GENERATED by scripts/gen.mjs — do not edit by hand\nwindow.X = 1;') === 'scripts/gen.mjs' && generatedBy('// a file that writes "AUTO-GENERATED" into others\n') === null);

  // ── g5: why a file exists ───────────────────────────────────────────────
  const base = { segments: [], imports: [], importedBy: [], calls: [], calledBy: [], starts: [], startedBy: [], runs: [], shebang: false, generated: null, runner: false };
  const mk = (o) => { const f = { ...base, ...o }; f.role = fileRole(f); f.purpose = filePurpose(f, (p) => (p.startsWith('scripts/') ? 'b.a' : 'b.b')); return f; };
  const lib = mk({ path: 'scripts/lib.mjs', importedBy: [{ file: 'scripts/x.mjs' }, { file: 'tests/y.mjs' }, { file: 'scripts/x.mjs' }] });
  check('g5: a library says who would break without it', lib.role.kind === 'library' && /не работают 2 файла в 2 блоках: x\.mjs, y\.mjs/.test(lib.purpose.text) && lib.purpose.from === 'derived', lib.purpose.text);
  const test = mk({ path: 'tests/lib.selftest.mjs', imports: [{ file: 'scripts/lib.mjs' }], runs: [{ kind: 'nightly', name: 'lib_selftest' }] });
  check('g5: a test names what it guards and what runs it', test.role.kind === 'test' && /lib\.mjs — каждую ночь \(шаг «lib_selftest»\)/.test(test.purpose.text), test.purpose.text);
  const lone = mk({ path: 'tests/lone.selftest.mjs' });
  check('g5: a test nothing runs says so', /не запускает ни nightly, ни команда/.test(lone.purpose.text), lone.purpose.text);
  const started = mk({ path: 'scripts/step.mjs', startedBy: [{ file: 'scripts/loop.mjs' }] });
  check('g5: a script another one starts is a command, with its starter', started.role.kind === 'command' && /её запускает loop\.mjs отдельным процессом/.test(started.purpose.text), started.purpose.text);
  const cond = mk({ path: 'scripts/nightly.mjs', runner: true, starts: Array.from({ length: 20 }, (_, i) => ({ file: `scripts/s${i}.mjs` })), runs: [{ kind: 'npm', name: 'test:nightly' }] });
  check('g5: a conductor is named as one', /Дирижёр: запускает 20 скриптов/.test(cond.purpose.text), cond.purpose.text);
  const gen = mk({ path: 'frontend/bootstrap.js', generated: 'scripts/gen.mjs' });
  check('g5: a generated file is not to be edited by hand', gen.role.kind === 'generated' && /скриптом gen\.mjs/.test(gen.purpose.text), gen.purpose.text);
  const hooked = mk({ path: 'scripts/hook.mjs', runs: ['SessionStart', 'PreToolUse', 'Stop'].map((e) => ({ kind: 'hook', name: `Claude Code · ${e}` })) });
  check('g5: a hook is a command its agent starts (R-8.20)', hooked.role.kind === 'command' && /^Команда: хук Claude Code на 3 события агента/.test(hooked.purpose.text), hooked.purpose.text);
  const orphan = mk({ path: 'scripts/old.mjs' });
  check('g5: nothing uses it — said plainly', orphan.role.kind === 'orphan' && /никто не импортирует и ничто не запускает/.test(orphan.purpose.text));
  const written = mk({ path: 'scripts/lib2.mjs', importedBy: [{ file: 'scripts/x.mjs' }], purposeWritten: 'Чтобы канвас не парсил код сам.' });
  check('g5: a purpose written in files.md wins', written.purpose.from === 'files.md' && written.purpose.text === 'Чтобы канвас не парсил код сам.');

  // ── g6: block links ─────────────────────────────────────────────────────
  const files = [
    { path: 'scripts/a.mjs', block: 'b.a', imports: [{ file: 'scripts/b.mjs', line: 3, names: ['x'] }], calls: [], starts: [] },
    { path: 'scripts/b.mjs', block: 'b.b', imports: [], calls: [], starts: [{ file: 'scripts/c.mjs', line: 9, names: [] }] },
    { path: 'scripts/c.mjs', block: 'b.c', imports: [], calls: [], starts: [] },
    { path: 'tests/t.mjs', block: 'b.c', imports: [], calls: [{ file: 'scripts/a.mjs', line: 2, names: ['GET /x'] }], starts: [] },
    { path: 'scripts/n.mjs', block: 'b.n', runner: true, imports: [], calls: [], starts: [{ file: 'scripts/a.mjs', line: 1, names: [] }] },
  ];
  const blocks = [{ id: 'b.a', depends_on: ['b.b', 'b.d'] }, { id: 'b.b', depends_on: [] }, { id: 'b.c', depends_on: [] }, { id: 'b.d', depends_on: [] }, { id: 'b.n', depends_on: [] }];
  const links = blockLinks(files, blocks);
  const L = (a, b) => links.find((l) => l.from === a && l.to === b);
  check('g6: an import backed by the contract, with file, line and names', L('b.a', 'b.b')?.contract === true && L('b.a', 'b.b').code[0].names[0] === 'x' && L('b.a', 'b.b').code[0].line === 3);
  check('g6: a declared dependency with no code', L('b.a', 'b.d')?.contract === true && L('b.a', 'b.d').code.length === 0);
  check('g6: a started script nobody declared', L('b.b', 'b.c')?.contract === false && L('b.b', 'b.c').code[0].kind === 'start');
  check('g6: a link only tests use is marked', L('b.c', 'b.a')?.tests_only === true && L('b.c', 'b.a').code[0].kind === 'http');
  check('g6: a conductor\'s starts are not block links', !L('b.n', 'b.a'), JSON.stringify(links));
  // R-8.15 — runtime calls are declared in calls.md; starting a test is a check;
  // a test-target block's links are test links
  const files2 = [
    { path: 'scripts/gate.mjs', block: 'b.db', imports: [], calls: [], starts: [{ file: 'scripts/verify.mjs', line: 5, names: [] }, { file: 'tests/t.selftest.mjs', line: 6, names: [] }] },
    { path: 'scripts/verify.mjs', block: 'b.avl', imports: [{ file: 'scripts/gate.mjs', line: 2, names: ['gate'] }], calls: [], starts: [] },
    { path: 'tests/t.selftest.mjs', block: 'b.sbx', imports: [], calls: [], starts: [] },
    { path: 'scripts/smoke.mjs', block: 'b.sbx', imports: [], calls: [], starts: [{ file: 'scripts/verify.mjs', line: 1, names: [] }] },
  ];
  const blocks2 = [
    { id: 'b.db', depends_on: [], calls: [{ to: 'b.avl', text: 'запускает проверку' }] },
    { id: 'b.avl', depends_on: ['b.db'] },
    { id: 'b.sbx', type: 'test', depends_on: [] },
  ];
  const l2 = blockLinks(files2, blocks2);
  const M = (a, b) => l2.find((l) => l.from === a && l.to === b);
  check('g6: an upward runtime call declared in calls.md is in the contract', M('b.db', 'b.avl')?.contract === true && M('b.db', 'b.avl').declared_in.join() === 'calls' && M('b.db', 'b.avl').code[0].kind === 'start', JSON.stringify(M('b.db', 'b.avl')));
  check('g6: …while the import the other way stays a dependency', M('b.avl', 'b.db')?.declared_in.join() === 'depends_on');
  check('g6: starting a test is running a check, not a link', !M('b.db', 'b.sbx'), JSON.stringify(l2.map((l) => `${l.from}->${l.to}`)));
  check('g6: a test-target block\'s links are test links', M('b.sbx', 'b.avl')?.tests_only === true);

  // ── g7: a whole map on a disposable repo ────────────────────────────────
  const atlas = path.join(tmp, 'atlas');
  w('scripts/lib.mjs', '// Does one thing.\nexport function one() { return 1; }\n');
  w('scripts/use.mjs', "#!/usr/bin/env node\nimport { one } from './lib.mjs';\none();\n");
  w('atlas/graph.json', JSON.stringify({ layers: [{ id: 'logic', name: 'Логика', order: 0 }], blocks: [
    { id: 'b.lib', title: 'Lib', layer: 'logic', status: 'done', depends_on: [], tech_stack: ['nodejs'] },
    { id: 'b.use', title: 'Use', layer: 'logic', status: 'wip', depends_on: ['b.lib'] },
    { id: 'b.old', title: 'Old', layer: 'logic', status: 'archived', depends_on: [] },
  ] }));
  w('atlas/blocks/b.lib/files.md', '# f\n\n- scripts/lib.mjs [alive] (R-1.0: даёт one() всем)\n');
  w('atlas/blocks/b.lib/user_story.md', '# s\n\n**Как** оператор, **я хочу** видеть одно, **чтобы** понимать всё.\n');
  w('atlas/blocks/b.lib/mission.md', '# b.lib — mission\n\nБиблиотека, которая отдаёт единицу всем, кому она нужна.\n');
  w('atlas/blocks/b.use/files.md', '# f\n\n- scripts/use.mjs [alive] (вызывает one. Зачем: чтобы проверить, что one живая.)\n');
  w('atlas/code_graph.json', JSON.stringify({ files: {
    'scripts/lib.mjs': { owning_block: 'b.lib', exports: [{ name: 'one', line: 2 }], imports: [] },
    'scripts/use.mjs': { owning_block: 'b.use', exports: [], imports: [{ external: false, from: './lib.mjs', resolved_to: 'scripts/lib.mjs', line: 2, kind: 'static', specifiers: [{ kind: 'named', name: 'one' }] }] },
  } }));
  const map = buildCodeMap({ repoRoot: tmp, atlasRoot: atlas, history: false });
  const lf = map.files.find((f) => f.path === 'scripts/lib.mjs'), uf = map.files.find((f) => f.path === 'scripts/use.mjs');
  check('g7: archived blocks stay off the map', map.blocks.length === 2 && map.archived.join() === 'b.old');
  check('g7: meaning from files.md without the release tag', lf.meaning === 'даёт one() всем' && lf.meaningFrom === 'files.md', lf.meaning);
  check('g7: who uses an exported function', lf.segments.find((s) => s.name === 'one')?.users.join() === 'scripts/use.mjs');
  check('g7: «Зачем:» in files.md is the purpose', uf.purpose.from === 'files.md' && uf.purpose.text === 'чтобы проверить, что one живая' && uf.meaning === 'вызывает one', JSON.stringify([uf.meaning, uf.purpose]));
  const blib = map.blocks.find((b) => b.id === 'b.lib');
  check('g7: the block speaks in its user story and its stack', blib.want === 'видеть одно' && blib.soThat === 'понимать всё' && blib.stack.join() === 'Node.js' && blib.meaning.startsWith('Библиотека'), JSON.stringify(blib));
  check('g7: the link is in the code and in the contract', map.links.length === 1 && map.links[0].contract && map.links[0].code[0].names[0] === 'one');
  check('g7: no git → says so, the change lens is empty', map.source.git === false && map.history.length === 0);
  check('g7: a file on the map is served', readMapFile({ repoRoot: tmp, atlasRoot: atlas, file: 'scripts/lib.mjs' }).text.includes('export function one'));
  for (const bad of ['package.json', '../etc/passwd', 'atlas/graph.json', '/etc/hosts', '']) {
    check(`g7: «${bad}» is not served`, readMapFile({ repoRoot: tmp, atlasRoot: atlas, file: bad }).ok === false);
  }
  check('g7: user story helpers', wantLine('Как X / Когда Y / Я хочу [действие] / Чтобы [цель]').want === '' && missionLine('# m\n\nВводная фраза:\n\n| a |\n\nНастоящее предложение про блок, длиннее тридцати знаков.\n') === 'Настоящее предложение про блок, длиннее тридцати знаков.');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

// ── g8: the real atlas ─────────────────────────────────────────────────────
{
  const map = buildCodeMap({ history: false });
  const cg = JSON.parse(fs.readFileSync(path.join(ROOT, 'atlas', 'code_graph.json'), 'utf8'));
  const live = new Set(map.blocks.map((b) => b.id));
  const expected = Object.entries(cg.files).filter(([, i]) => live.has(i.owning_block)).map(([p]) => p).sort();
  check('g8: every code file of a live block is on the map', JSON.stringify(map.files.map((f) => f.path).sort()) === JSON.stringify(expected), `${map.files.length} vs ${expected.length}`);
  const bad = map.files.filter((f) => !covers(f.segments, f.lines) || !f.role?.label || !f.purpose?.text);
  check('g8: every file: parts add up, a role, a purpose', !bad.length, bad.slice(0, 3).map((f) => f.path).join(', '));
  check('g8: every file says what it does', map.files.every((f) => f.meaning), map.files.filter((f) => !f.meaning).map((f) => f.path).join(', '));
  check('g8: links are classified', map.links.every((l) => l.contract || l.code.length));
}

// ── g9: connections through atlas files (R-8.16) ──────────────────────────
{
  const t9 = fs.mkdtempSync(path.join(os.tmpdir(), 'sima-map-data-'));
  try {
    const w = (p, t) => { fs.mkdirSync(path.dirname(path.join(t9, p)), { recursive: true }); fs.writeFileSync(path.join(t9, p), t); };
    const atlas = path.join(t9, 'atlas');
    // routes: a regex route, a «(req.url» route, a prefix route; a call goes to the most specific one
    check('g9: a regex route reads as a path with :id', routeFromRegex('\\/atlas\\/blocks\\/([^/]+)\\/meaning$') === '/atlas/blocks/:id/meaning' && routeFromRegex('\\/runs\\/(?:a|b)\\/([\\w.-]+)') === '/runs/:id/:id', routeFromRegex('\\/atlas\\/blocks\\/([^/]+)\\/meaning$'));
    const srv = [
      'const handle = async (req, res) => {',
      "  if (req.method === 'GET' && (req.url === '/atlas/map' || req.url.startsWith('/atlas/map?'))) { return map(); }",
      "  if (req.method === 'GET' && req.url.match(/^\\/atlas\\/blocks\\/([^/]+)\\/meaning$/)) { return meaning(); }",
      "  if (req.url.startsWith('/atlas/blocks/')) { return block(); }",
      '};',
    ].join('\n');
    const rts = segmentsOf(srv, 'scripts/srv.mjs').segments.filter((x) => x.kind === 'route');
    check('g9: three kinds of route are parts of the server', rts.map((r) => r.name).join() === 'GET /atlas/map,GET /atlas/blocks/:id/meaning,POST /atlas/blocks/', rts.map((r) => r.name).join());
    const hc = httpCalls(["getJson('/atlas/blocks/' + encodeURIComponent(id) + '/meaning');", "getJson('/atlas/blocks/' + id);", "getJson('/atlas/map');"].join('\n'), rts);
    check('g9: a call goes to the most specific route', hc.map((c) => c.route).join() === 'GET /atlas/blocks/:id/meaning,POST /atlas/blocks/,GET /atlas/map', JSON.stringify(hc));

    // what a file does with atlas files
    w('atlas/graph.json', '{}'); w('atlas/project.md', ''); w('atlas/tech_stack.md', ''); w('atlas/rules.md', ''); w('atlas/decisions.md', '');
    w('atlas/sync_report.json', '{}'); w('atlas/operator_profile/x.json', '{}'); w('atlas/templates/a.md', ''); w('atlas/clients/c1/graph.json', '{}');
    w('atlas/blocks/b.x/mission.md', ''); w('atlas/blocks/b.x/checks.log', ''); w('atlas/blocks/b.x/notes.bin', '');
    w('atlas/roadmap.md', ''); w('atlas/llm_traces/t.json', '{}'); w('atlas/proposals/p.json', '{}'); w('atlas/context_packs/c.json', '{}');
    w('atlas/eval_history/e.json', '{}'); w('atlas/run_logs/r.log', ''); w('atlas/artifacts/a.json', '{}');
    const vocab = atlasVocabulary(atlas);
    check('g9: the vocabulary is the atlas top level and the data files of block folders', vocab.top.has('graph.json') && vocab.top.has('blocks') && !vocab.top.has('clients')
      && vocab.perBlock.has('checks.log') && !vocab.perBlock.has('notes.bin'), JSON.stringify([[...vocab.top], [...vocab.perBlock]]));
    const src = [
      "import fs from 'node:fs';",                                                              // 1
      "const ATLAS = path.join(ROOT, 'atlas');",                                                 // 2
      "const graph = JSON.parse(fs.readFileSync(path.join(ATLAS, 'graph.json'), 'utf8'));",     // 3
      "// fs.writeFileSync(path.join(ATLAS, 'graph.json'), '{}');",                              // 4
      "const prof = path.join(ATLAS, 'operator_profile', 'templates');",                         // 5
      "const NAME = 'checks.log';",                                                              // 6
      'function log(id) {',                                                                       // 7
      "  const p = path.join(ATLAS, 'blocks', id, NAME);",                                       // 8
      "  fs.appendFileSync(p, 'x');",                                                             // 9
      '}',                                                                                        // 10
      'function readProject() {',                                                                 // 11
      "  const p = path.join(ATLAS, 'project.md');",                                             // 12
      '  return fs.readFileSync(p, \'utf8\');',                                                   // 13
      '}',                                                                                        // 14
      'function scratch() {',                                                                     // 15
      "  const p = path.join(os.tmpdir(), 'x');",                                                 // 16
      "  fs.writeFileSync(p, 'y');",                                                              // 17
      '}',                                                                                        // 18
      'function decisionsPath() {',                                                               // 19
      "  return path.join(ATLAS, 'decisions.md');",                                              // 20
      '}',                                                                                        // 21
      "const out = path.join(ATLAS, 'sync_report.json');",                                       // 22
      "fs.writeFileSync(out, '{}');",                                                             // 23
      "writeIfMissing(path.join(ATLAS, 'rules.md'), '');",                                       // 24
      "res.writeHead(200); res.end(fs.readFileSync(path.join(ATLAS, 'tech_stack.md')));",        // 25
      'function add() {',                                                                         // 26
      '  const d = decisionsPath();',                                                             // 27
      "  fs.appendFileSync(d, '- x');",                                                           // 28
      '}',                                                                                        // 29
      "const road = fs.readFileSync(path.join(ROOT, 'atlas', 'roadmap.md'), 'utf8');",           // 30
      "const SWEPT = ['atlas/llm_traces', 'atlas/proposals'];",                                  // 31
      "fs.mkdirSync(path.join(ATLAS, 'context_packs'), { recursive: true });",                   // 32
      'const FOREVER_SKIP_DIRS = [',                                                              // 33
      "  'atlas/eval_history', 'atlas/run_logs',",                                                // 34
      '];',                                                                                       // 35
      "const IGNORE = new Set(['atlas/artifacts']);",                                             // 36
    ].join('\n');
    const segs = segmentsOf(src, 'scripts/data.mjs').segments;
    const refs = dataRefs(src, vocab, segs);
    const R = (key) => refs.filter((r) => r.key === key).map((r) => `${r.line}:${r.mode}`).join();
    check('g9: a read; a commented write is not code', R('graph.json') === '3:read', JSON.stringify(refs));
    check('g9: a later segment of path.join is not an atlas file of its own', R('operator_profile') === '5:read' && !R('templates'), JSON.stringify(refs));
    check('g9: written through a name and one more name, in its own function', R('blocks/*/checks.log') === '6:write' && R('blocks/') === '8:write', JSON.stringify(refs));
    check('g9: another function\'s «p» does not make a read a write', R('project.md') === '12:read', JSON.stringify(refs));
    check('g9: written through a path function', R('decisions.md') === '20:write', JSON.stringify(refs));
    check('g9: «atlas» before a file is the atlas root, not a folder (R-8.17)', R('roadmap.md') === '30:read', JSON.stringify(refs));
    check('g9: every item of a list is a file of its own (R-8.17)', R('llm_traces') === '31:read' && R('proposals') === '31:read', JSON.stringify(refs));
    check('g9: creating a folder is a write (R-8.17)', R('context_packs') === '32:write', JSON.stringify(refs));
    check('g9: a path in a list of what to leave alone is not a use (R-8.17)', !R('eval_history') && !R('run_logs') && !R('artifacts'), JSON.stringify(refs));
    check('g9: written by a variable and by a write helper; writeHead is not a write', R('sync_report.json') === '22:write' && R('rules.md') === '24:write' && R('tech_stack.md') === '25:read', JSON.stringify(refs));

    // owners
    w('atlas/blocks/b.db/files.md', '# f\n\n- atlas/graph.json [alive]\n- atlas/blocks/ [alive] (the store)\n- atlas/blocks/b.db/mission.md [alive]\n- atlas/templates/ [alive]\n');
    const reg = artefactOwners(atlas, ['b.db']);
    check('g9: files.md registers atlas files, a folder, the block store — not a block\'s own contract', [...reg].map(([k, v]) => `${k}=${v}`).join() === 'graph.json=b.db,blocks/=b.db,templates=b.db', JSON.stringify([...reg]));
    const own = dataOwners([
      { block: 'b.a', key: 'graph.json', mode: 'write' },
      { block: 'b.a', key: 'blocks/*/mission.md', mode: 'write' }, { block: 'b.db', key: 'blocks/*/mission.md', mode: 'read' },
      { block: 'b.r', key: 'blocks/*/review.json', mode: 'write' }, { block: 'b.a', key: 'blocks/*/review.json', mode: 'read' },
      { block: 'b.a', key: 'blocks/*/log.md', mode: 'write' }, { block: 'b.b', key: 'blocks/*/log.md', mode: 'write' },
      { block: 'b.a', key: 'shared.json', mode: 'write' }, { block: 'b.b', key: 'shared.json', mode: 'write' },
      { block: 'b.c', key: 'report.md', mode: 'write' }, { block: 'b.a', key: 'report.md', mode: 'read' },
    ], reg);
    const O = (k) => `${own.get(k)?.owner}/${own.get(k)?.from}`;
    check('g9: owner — files.md first, even when others write it', O('graph.json') === 'b.db/files.md');
    check('g9: owner — a block-folder file the store names is the store\'s', O('blocks/*/mission.md') === 'b.db/store');
    check('g9: owner — a block-folder file only one block writes is that block\'s', O('blocks/*/review.json') === 'b.r/writes');
    check('g9: owner — a block-folder file several blocks write is the store\'s', O('blocks/*/log.md') === 'b.db/store');
    check('g9: owner — the only writer; readers are listed', O('report.md') === 'b.c/writes' && own.get('report.md').readers.join() === 'b.a');
    check('g9: no owner — several write it and nobody lists it', O('shared.json') === 'null/' && own.get('shared.json').writers.join() === 'b.a,b.b');

    // links: a file another block owns; «somewhere in the block folders» gives way to the named file; through the server
    const files9 = [
      { path: 'scripts/a.mjs', block: 'b.a', imports: [], calls: [], starts: [], data: [{ key: 'graph.json', line: 3, lines: [3], mode: 'read', owner: 'b.db' }, { key: 'blocks/', line: 8, lines: [8], mode: 'write', owner: 'b.db' }, { key: 'blocks/*/mission.md', line: 9, lines: [9], mode: 'write', owner: 'b.db' }, { key: 'report.md', line: 4, lines: [4], mode: 'read', owner: 'b.a' }] },
      { path: 'frontend/ui.js', block: 'b.ui', imports: [], calls: [], starts: [], data: [], via: [{ line: 7, route: 'GET /atlas/map', server: 'scripts/srv.mjs', to_file: 'scripts/map.mjs', to_block: 'b.cg', names: ['buildMap'] }, { line: 9, route: 'GET /x', server: 'scripts/srv.mjs', to_file: 'scripts/z.mjs', to_block: 'b.zz', names: [] }, { line: 11, route: 'GET /y', server: 'scripts/srv.mjs', to_file: 'scripts/q.mjs', to_block: 'b.qq', names: [] }] },
      { path: 'frontend/ui2.js', block: 'b.ui', imports: [{ file: 'scripts/q.mjs', line: 1, names: ['q'] }], calls: [], starts: [], data: [] },
      { path: 'scripts/q.mjs', block: 'b.qq', imports: [], calls: [], starts: [], data: [] },
    ];
    const links9 = blockLinks(files9, [{ id: 'b.a', depends_on: [] }, { id: 'b.db', depends_on: [] }, { id: 'b.ui', depends_on: ['b.cg'] }, { id: 'b.cg', depends_on: [] }, { id: 'b.zz', depends_on: [] }, { id: 'b.qq', depends_on: [] }]);
    const N = (a, b) => links9.find((l) => l.from === a && l.to === b);
    check('g9: reading another block\'s atlas file is a link, with line and mode', N('b.a', 'b.db')?.contract === false && N('b.a', 'b.db').code.map((c) => `${c.kind}:${c.to_file}:${c.mode}`).join() === 'file:atlas/graph.json:read,file:atlas/blocks/*/mission.md:write', JSON.stringify(N('b.a', 'b.db')));
    check('g9: a file of its own block is not a link', !N('b.a', 'b.a'));
    check('g9: a call through the server backs a declared link', N('b.ui', 'b.cg')?.contract === true && N('b.ui', 'b.cg').code[0].kind === 'via' && N('b.ui', 'b.cg').code[0].route === 'GET /atlas/map');
    check('g9: …but makes no link the contract does not name', !N('b.ui', 'b.zz'), JSON.stringify(links9.map((l) => `${l.from}->${l.to}`)));
    check('g9: …and does not join an undeclared link the code already shows', N('b.ui', 'b.qq')?.code.map((c) => c.kind).join() === 'import', JSON.stringify(N('b.ui', 'b.qq')));

    // a whole map: data with owners, unowned files, the server carrying a call
    w('scripts/srv.mjs', [
      "import { buildMap } from './map.mjs';",
      'const handle = async (req, res) => {',
      "  if (req.method === 'GET' && req.url === '/atlas/map') { return res.end(JSON.stringify(buildMap())); }",
      "  if (req.method === 'GET' && req.url === '/atlas/sync') { return res.end(fs.readFileSync(path.join(ATLAS, 'sync_report.json'))); }",
      "  if (req.url === '/health') { return res.end('ok'); }",
      "  if (req.url === '/atlas/job') { return res.end(execFileSync('node', ['scripts/job.mjs', '--json'])); }",
      '};',
    ].join('\n'));
    w('scripts/job.mjs', "console.log('{}');\n");
    w('scripts/map.mjs', "export function buildMap() { return JSON.parse(fs.readFileSync(path.join(ATLAS, 'graph.json'), 'utf8')); }\n");
    w('scripts/sync.mjs', "fs.writeFileSync(path.join(ATLAS, 'sync_report.json'), '{}');\nfs.appendFileSync(path.join(ATLAS, 'shared.log'), 'a');\n");
    w('scripts/other.mjs', "fs.appendFileSync(path.join(ATLAS, 'shared.log'), 'b');\n");
    w('tests/t.selftest.mjs', "fs.writeFileSync(path.join(ATLAS, 'graph.json'), '{}');\n");
    w('frontend/ui.js', "getJson('/atlas/map');\ngetJson('/atlas/sync');\npostJson('/atlas/job', {});\n");
    w('atlas/shared.log', '');
    w('atlas/graph.json', JSON.stringify({ layers: [{ id: 'l', name: 'L', order: 0 }], blocks: [
      { id: 'b.db', title: 'DB', layer: 'l', status: 'done', depends_on: [] },
      { id: 'b.cg', title: 'CG', layer: 'l', status: 'done', depends_on: ['b.db'] },
      { id: 'b.srv', title: 'Server', layer: 'l', status: 'done', depends_on: ['b.cg'] },
      { id: 'b.sync', title: 'Sync', layer: 'l', status: 'done', depends_on: [] },
      { id: 'b.ui', title: 'UI', layer: 'l', status: 'done', depends_on: ['b.srv', 'b.cg', 'b.sync', 'b.job'] },
      { id: 'b.job', title: 'Job', layer: 'l', status: 'done', depends_on: [] },
    ] }));
    const imp = (from, to, names) => ({ external: false, from, resolved_to: to, line: 1, kind: 'static', specifiers: names.map((n) => ({ kind: 'named', name: n })) });
    w('atlas/code_graph.json', JSON.stringify({ files: {
      'scripts/srv.mjs': { owning_block: 'b.srv', exports: [], imports: [imp('./map.mjs', 'scripts/map.mjs', ['buildMap'])] },
      'scripts/map.mjs': { owning_block: 'b.cg', exports: [{ name: 'buildMap', line: 1 }], imports: [] },
      'scripts/sync.mjs': { owning_block: 'b.sync', exports: [], imports: [] },
      'scripts/other.mjs': { owning_block: 'b.cg', exports: [], imports: [] },
      'tests/t.selftest.mjs': { owning_block: 'b.cg', exports: [], imports: [] },
      'frontend/ui.js': { owning_block: 'b.ui', exports: [], imports: [] },
      'scripts/job.mjs': { owning_block: 'b.job', exports: [], imports: [] },
    } }));
    const m9 = buildCodeMap({ repoRoot: t9, atlasRoot: atlas, history: false });
    const F = (p) => m9.files.find((f) => f.path === p);
    check('g9: map — a file\'s data with its owner', F('scripts/map.mjs').data.map((d) => `${d.key}:${d.mode}:${d.owner}/${d.ownerFrom}`).join() === 'graph.json:read:b.db/files.md', JSON.stringify(F('scripts/map.mjs').data));
    check('g9: map — the only writer owns a file nobody lists', m9.data.find((d) => d.key === 'sync_report.json')?.owner === 'b.sync');
    check('g9: map — two writers and no files.md: no owner, reported', m9.data.find((d) => d.key === 'shared.log')?.owner === null, JSON.stringify(m9.data));
    check('g9: map — tests build their own atlases: their files are not data links', F('tests/t.selftest.mjs').data.length === 0 && !m9.data.find((d) => d.key === 'graph.json').writers.includes('b.cg'));
    const viaCg = m9.links.find((l) => l.from === 'b.ui' && l.to === 'b.cg');
    check('g9: map — the canvas reaches the code graph through the server', viaCg?.code.some((c) => c.kind === 'via' && c.route === 'GET /atlas/map' && c.to_file === 'scripts/map.mjs' && c.names.join() === 'buildMap'), JSON.stringify(viaCg));
    const viaSync = m9.links.find((l) => l.from === 'b.ui' && l.to === 'b.sync');
    check('g9: map — …and a route reading another block\'s file reaches that block', viaSync?.code.some((c) => c.kind === 'via' && c.route === 'GET /atlas/sync' && c.to_file === 'atlas/sync_report.json'), JSON.stringify(viaSync));
    check('g9: map — through-the-server entries do not stay on the files', m9.files.every((f) => !('via' in f)));
    const viaJob = m9.links.find((l) => l.from === 'b.ui' && l.to === 'b.job');
    check('g9: map — …and a route that starts another block\'s script reaches that block (R-8.18)', viaJob?.code.some((c) => c.kind === 'via' && c.route === 'POST /atlas/job' && c.to_file === 'scripts/job.mjs'), JSON.stringify(viaJob));
  } finally {
    fs.rmSync(t9, { recursive: true, force: true });
  }

  // the vocabulary does not depend on what runs left on disk (R-8.17)
  const t10 = fs.mkdtempSync(path.join(os.tmpdir(), 'sima-map-git-'));
  try {
    const w = (p, t) => { fs.mkdirSync(path.dirname(path.join(t10, p)), { recursive: true }); fs.writeFileSync(path.join(t10, p), t); };
    const atlas = path.join(t10, 'atlas');
    w('atlas/graph.json', JSON.stringify({ layers: [{ id: 'l', name: 'L', order: 0 }], blocks: [
      { id: 'b.a', title: 'A', layer: 'l', status: 'wip', depends_on: [] },
      { id: 'b.u', title: 'U', layer: 'l', status: 'wip', depends_on: [] },
    ] }));
    w('atlas/blocks/b.a/mission.md', '# m\n');
    w('atlas/code_graph.json', JSON.stringify({ files: {
      'scripts/a.mjs': { owning_block: 'b.a', exports: [], imports: [] },
      'scripts/u.mjs': { owning_block: 'b.u', exports: [], imports: [] },
    } }));
    w('atlas/stray/left.json', '{}');   // a run left it; nothing makes it; git does not know it
    w('docs/article.md', '');           // the repository's docs, next to the atlas
    w('scripts/a.mjs', [
      "const s = fs.readdirSync(path.join(ATLAS, 'stray'));",
      "fs.mkdirSync(path.join(ATLAS, 'run_state'), { recursive: true });",
      "const g = fs.readFileSync(path.join(ATLAS, 'graph.json'), 'utf8');",
      "const art = fs.readFileSync('docs/article.md', 'utf8');",
      "const ud = fs.readdirSync(path.join(root, 'atlas', 'docs'));",
    ].join('\n'));
    w('scripts/u.mjs', "fs.writeFileSync(path.join(root, 'atlas', 'docs', 'x.md'), '');\n");
    execFileSync('git', ['init', '-q'], { cwd: t10 });
    execFileSync('git', ['add', 'atlas/graph.json', 'atlas/code_graph.json', 'atlas/blocks/b.a/mission.md'], { cwd: t10 });
    const tr = trackedAtlas(t10, atlas);
    check('g9: the tracked atlas is what git knows', tr && [...tr.top].sort().join() === 'blocks,code_graph.json,graph.json' && [...tr.perBlock].join() === 'mission.md', JSON.stringify(tr && [[...tr.top], [...tr.perBlock]]));
    check('g9: names the code joins onto the atlas root', [...atlasNamesInCode("fs.mkdirSync(path.join(ATLAS, 'run_state'));\nconst d = path.join(root, 'atlas', 'docs', 'end-user');\nconst x = 'atlas/llm_traces';\n// path.join(ATLAS, 'nope')\n")].sort().join() === 'docs,llm_traces,run_state');
    const m10 = buildCodeMap({ repoRoot: t10, atlasRoot: atlas, history: false });
    const a = m10.files.find((f) => f.path === 'scripts/a.mjs');
    const keys = a.data.map((d) => `${d.key}:${d.mode}:${d.owner}`).sort().join();
    check('g9: a folder only read, left by a run, is not an atlas file; one the code makes is', keys === 'docs:read:b.u,graph.json:read:null,run_state:write:b.a', keys);
    check('g9: «docs/…» without «atlas» on the line is the repository\'s docs', !a.data.some((d) => d.line === 4), JSON.stringify(a.data));
  } finally {
    fs.rmSync(t10, { recursive: true, force: true });
  }
}

// ── g10: pages (R-8.19) ────────────────────────────────────────────────────
{
  const names = pageNames('frontend/atlas_design/index.html');
  check('g10: a page is named with its folder — never «index.html» alone', [...names].sort().join() === 'atlas_design/,atlas_design/index.html,frontend/atlas_design/,frontend/atlas_design/index.html', [...names].join());
  const byName = new Map([...names].map((n) => [n, 'frontend/atlas_design/index.html']));
  const opened = pagesOpened([
    "if (urlPath === '/') urlPath = '/atlas_design/';",
    'win.loadURL(`http://127.0.0.1:${port}/atlas_design/?client=example&api=${api}`);',
    "await waitForPort(port, '/atlas_design/index.html', 5000);",
    "const css = '/atlas_design/styles.css';",
    "// win.loadURL('/atlas_design/')",
    "const root = path.join(ROOT, 'frontend');",
  ].join('\n'), byName);
  check('g10: what opens a page — a start page, a window, a wait; not a stylesheet, a comment or the folder', opened.map((o) => o.line).join() === '1,2,3', JSON.stringify(opened));
  const sc = pageScripts('<script src="a.jsx?v=1"></script>\n<script src="https://unpkg.com/react.js"></script>\n<script type="text/babel" src="../shared/b.js"></script>\n', 'web/app/index.html');
  check('g10: what a page loads — from its folder, not from a CDN', sc.map((x) => `${x.line}:${x.file}`).join() === '1:web/app/a.jsx,3:web/shared/b.js', JSON.stringify(sc));

  const t11 = fs.mkdtempSync(path.join(os.tmpdir(), 'sima-map-pages-'));
  try {
    const w = (p, t) => { fs.mkdirSync(path.dirname(path.join(t11, p)), { recursive: true }); fs.writeFileSync(path.join(t11, p), t); };
    const atlas = path.join(t11, 'atlas');
    w('web/app/index.html', '<!doctype html>\n<script src="ui.js?v=1"></script>\n<script type="text/babel" src="picker.jsx"></script>\n');
    w('web/app/ui.js', 'window.ui = 1;\n');
    w('web/app/picker.jsx', 'window.picker = 1;\n');
    w('scripts/desk.mjs', "const url = `http://127.0.0.1:${port}/app/?client=demo`;\nwin.loadURL(url);\n");
    w('atlas/graph.json', JSON.stringify({ layers: [{ id: 'l', name: 'L', order: 0 }], blocks: [
      { id: 'b.ui', title: 'UI', layer: 'l', status: 'wip', depends_on: [] },
      { id: 'b.desk', title: 'Desk', layer: 'l', status: 'wip', depends_on: ['b.ui'] },
    ] }));
    w('atlas/blocks/b.ui/files.md', '# f\n\n- web/app/index.html [alive]\n- web/app/ui.js [alive]\n');
    w('atlas/blocks/b.desk/files.md', '# f\n\n- scripts/desk.mjs [alive]\n- web/app/picker.jsx [alive]\n');
    w('atlas/code_graph.json', JSON.stringify({ files: {
      'web/app/ui.js': { owning_block: 'b.ui', exports: [], imports: [] },
      'web/app/picker.jsx': { owning_block: 'b.desk', exports: [], imports: [] },
      'scripts/desk.mjs': { owning_block: 'b.desk', exports: [], imports: [] },
    } }));
    const m = buildCodeMap({ repoRoot: t11, atlasRoot: atlas, history: false });
    const L = (a, b) => m.links.find((l) => l.from === a && l.to === b);
    check('g10: code that opens another block\'s page is a link — and backs the declared one', L('b.desk', 'b.ui')?.contract === true && L('b.desk', 'b.ui').code.map((c) => `${c.kind}:${c.from_file}:${c.line}:${c.to_file}`).join() === 'page:scripts/desk.mjs:1:web/app/index.html', JSON.stringify(L('b.desk', 'b.ui')));
    check('g10: a page loading another block\'s script is a link from the page\'s block', L('b.ui', 'b.desk')?.contract === false && L('b.ui', 'b.desk').code.map((c) => `${c.kind}:${c.from_file}:${c.line}:${c.to_file}`).join() === 'page:web/app/index.html:3:web/app/picker.jsx', JSON.stringify(L('b.ui', 'b.desk')));
    check('g10: the pages the blocks list say what they start', m.files.find((f) => f.path === 'web/app/picker.jsx').runs.map((r) => `${r.kind}:${r.name}`).join() === 'page:index.html');
  } finally {
    fs.rmSync(t11, { recursive: true, force: true });
  }
}

if (failures.length) {
  console.error('atlas_map.selftest: FAIL');
  failures.forEach((f) => console.error(' ✗', f));
  process.exit(1);
}
console.log('atlas_map.selftest: OK (10 groups)');

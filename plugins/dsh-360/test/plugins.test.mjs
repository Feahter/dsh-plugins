/**
 * Unit + host-surface tests for the read-only `plugins` health surface.
 * Builds a throwaway profile with four linked fixture plugins, a fake market
 * index, synthetic session logs and live tool definitions, then asserts
 * discovery, scoring/verdicts, read-only behavior, snapshots, routes and
 * report export.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const DAY = 86_400_000;

function fakeRequest(method, path, body, headers) {
  const request = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]);
  request.method = method;
  request.url = path;
  request.headers = headers || { host: '127.0.0.1:60304' };
  return request;
}

function fakeResponse() {
  return {
    statusCode: 0, headers: {}, body: '', finished: false,
    writeHead(status, headers) { this.statusCode = status; this.headers = headers || {}; },
    end(chunk) { if (chunk !== undefined) this.body += String(chunk); this.finished = true; },
  };
}

function hashOf(text) { return createHash('sha256').update(text).digest('hex'); }

async function writePlugin(base, name, { version, description, license = 'MIT', keywords = [], repository, scripts, dependencies, indexJs, readme = true, extraFiles = {} }) {
  const dir = join(base, name);
  await mkdir(dir, { recursive: true });
  const manifest = {
    name, version, description: description || `${name} fixture plugin`, license, keywords,
    ...(repository ? { repository } : {}),
    ...(scripts ? { scripts } : {}),
    ...(dependencies ? { dependencies } : {}),
    main: 'index.js',
  };
  await writeFile(join(dir, 'package.json'), JSON.stringify(manifest, null, 2), 'utf8');
  if (indexJs !== null) await writeFile(join(dir, 'index.js'), indexJs || 'export function apply() {}\n', 'utf8');
  if (readme) await writeFile(join(dir, 'README.md'), `# ${name}\n\nFixture plugin for tests.\n`, 'utf8');
  for (const [rel, content] of Object.entries(extraFiles)) {
    const target = join(dir, rel);
    await mkdir(join(target, '..'), { recursive: true });
    await writeFile(target, content, 'utf8');
  }
  return dir;
}

test('plugin surface: discovery, scoring, routes, export (read-only)', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh360-plugins-'));
  try {
    const home = join(root, 'home');
    const profileDir = join(home, 'profiles', 'desktop');
    const dataDir = join(home, 'dsh-360');
    const reportDir = join(dataDir, 'reports');
    const packages = join(root, 'packages');
    const now = Date.now();

    // --- fixture packages ------------------------------------------------
    await writePlugin(packages, 'plug-good', {
      version: '1.0.0',
      description: 'GitHub repository browsing and issue triage helper for developers.',
      keywords: ['github', 'git', 'devtools'],
      repository: 'https://example.com/plug-good',
      scripts: { test: 'node --test' },
      indexJs: [
        "function defineTool(name, description, parameters) { return { name, description, parameters }; }",
        "export function apply(ctx) {",
        "  const tool = defineTool('good_tool', 'Browse GitHub repositories and issues.', { type: 'object', properties: { repo: { type: 'string', description: 'owner/name' } } });",
        "  ctx.tools.register(tool);",
        "  ctx.webServer.register({ kind: 'prefix', path: '/api/good', handler: () => {} });",
        "}",
      ].join('\n'),
      extraFiles: { 'test/tool.test.js': '// test placeholder\n' },
    });
    await writePlugin(packages, 'plug-update', {
      version: '1.0.0',
      description: 'OpenAPI schema linter for local API design reviews.',
      keywords: ['openapi', 'schema', 'linter'],
      repository: 'https://example.com/plug-update',
      indexJs: 'export function apply() {}\n',
    });
    const bigBlob = 'export const BLOB = "' + 'x'.repeat(350000) + '";\n';
    await writePlugin(packages, 'plug-heavy', {
      version: '1.0.0',
      description: 'Voice transcription and speech synthesis companion for long dictation sessions.',
      keywords: ['voice', 'speech', 'tts'],
      repository: 'https://example.com/plug-heavy',
      dependencies: { 'onnxruntime-node': '^1.0.0' },
      indexJs: [
        "import { watch } from 'node:fs';",
        "import { spawn } from 'node:child_process';",
        "import { createServer } from 'node:http';",
        "export function apply(ctx) {",
        "  setInterval(() => {}, 1000);",
        "  setInterval(() => {}, 2000);",
        "  setInterval(() => {}, 3000);",
        "  setInterval(() => {}, 4000);",
        "  watch('/tmp/x', () => {});",
        "  spawn('say', ['hello']);",
        "  spawn('say', ['one']);",
        "  spawn('say', ['two']);",
        "  spawn('say', ['three']);",
        "  spawn('say', ['four']);",
        "  createServer(() => {}).listen(0);",
        "  fetch('https://example.com/api');",
        "  eval('1 + 1');",
        "  const token = 'sk-abcdefghijklmnopqrstuvwxyz123456';",
        "  return token;",
        "}",
      ].join('\n'),
      extraFiles: { 'big.js': bigBlob },
    });
    await writePlugin(packages, 'plug-off', {
      version: '1.0.0',
      description: 'Disabled fixture plugin used to check off-state scoring.',
      keywords: ['fixture', 'disabled'],
    });

    // --- profile ---------------------------------------------------------
    await mkdir(profileDir, { recursive: true });
    const profilePkg = {
      name: 'plugins-fixture', private: true,
      dependencies: {
        '@deepseek-ai/dsh-base': '0.4.0',
        'plug-good': `link:${join(packages, 'plug-good')}`,
        'plug-update': `link:${join(packages, 'plug-update')}`,
        'plug-heavy': `link:${join(packages, 'plug-heavy')}`,
        'plug-off': `link:${join(packages, 'plug-off')}`,
      },
      dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', 'plug-good', 'plug-update', 'plug-heavy', 'plug-off'] } },
    };
    const profilePatch = [
      '- id: plug-off',
      '  disabled: true',
      '- id: preset-custom',
      "  name: '@deepseek-ai/dsh-agent-preset'",
      '  config:',
      '    id: custom',
      '    name: Custom',
      '    plugins:',
      '      - id: persona',
      "        name: '@deepseek-ai/dsh-persona'",
      '        config:',
      '          prefix: |-',
      '            You are a fixture preset.',
      '            Follow the rules.',
      '',
    ].join('\n');
    const pkgPath = join(profileDir, 'package.json');
    const patchPath = join(profileDir, 'cordis.patch.yml');
    await writeFile(pkgPath, JSON.stringify(profilePkg, null, 2), 'utf8');
    await writeFile(patchPath, profilePatch, 'utf8');
    const pkgBefore = await readFile(pkgPath, 'utf8');
    const patchBefore = await readFile(patchPath, 'utf8');

    // --- sessions --------------------------------------------------------
    for (let i = 0; i < 3; i += 1) {
      const dir = join(home, 'sessions', 'ws', `sess-${i}`);
      await mkdir(dir, { recursive: true });
      const rows = [
        { type: 'session', cwd: root, agentPreset: 'custom', time: now - (3 - i) * DAY },
        { type: 'agent-preset/selected', data: { agentPreset: 'custom' }, time: now - (3 - i) * DAY + 1000 },
        { type: 'tool/call', data: { name: 'good_tool', arguments: '{}' }, time: now - (3 - i) * DAY + 2000 },
        { type: 'tool/result', data: { message: { isError: false, content: 'ok' } }, time: now - (3 - i) * DAY + 3000 },
      ];
      await writeFile(join(dir, 'session.jsonl'), rows.map((row) => JSON.stringify(row)).join('\n') + '\n', 'utf8');
    }

    // --- market index (two files to test duplicate merge) ----------------
    const index1 = join(root, 'market-a.json');
    const index2 = join(root, 'market-b.json');
    await writeFile(index1, JSON.stringify({ plugins: [
      { name: 'plug-good', description: { zh: 'GitHub 仓库浏览与 Issue 分诊工具' }, metadata: { category: 'devtools', keywords: ['github', 'git'], sortKeys: { downloads: 10, stars: 1 } }, versions: [{ version: '1.0.0', publishTimestamp: 1700000000 }] },
      { name: 'plug-update', description: { zh: 'OpenAPI schema linter for local API design reviews' }, metadata: { category: 'devtools', keywords: ['openapi', 'schema', 'linter'], sortKeys: { downloads: 600, stars: 100 } }, versions: [{ version: '2.0.0', publishTimestamp: 1800000000 }] },
      { name: 'plug-heavy', description: { zh: 'Voice transcription and speech synthesis' }, metadata: { category: 'voice', keywords: ['voice', 'speech', 'tts'], sortKeys: { downloads: 5, stars: 0 } }, versions: [{ version: '1.0.0', publishTimestamp: 1700000000 }] },
    ] }), 'utf8');
    await writeFile(index2, JSON.stringify({ plugins: [
      { name: 'plug-update', description: { zh: 'OpenAPI schema linter for local API design reviews' }, metadata: { category: 'devtools', keywords: ['openapi', 'schema', 'linter'], sortKeys: { downloads: 900, stars: 900 } }, versions: [{ version: '1.5.0', publishTimestamp: 1750000000 }] },
    ] }), 'utf8');

    // --- runtime tools + fake ctx -----------------------------------------
    const runtimeTools = [
      { name: 'good_tool', description: 'Browse GitHub repositories and issues.', parameters: { type: 'object', properties: { repo: { type: 'string', description: 'owner/name' } } }, guidance: 'Use for repository triage.' },
    ];
    let rejection = undefined;
    let hasConnection = true;
    const fakeConnection = { requestRejection() { return rejection; } };
    const ctx = {
      tools: { getAll() { return runtimeTools; } },
      get(name) { if (name === 'connection') return hasConnection ? fakeConnection : undefined; return undefined; },
      logger: { info() {}, warn() {} },
    };

    const { createPluginsSurface, __internals } = await import(new URL('../lib/host-plugins.js', import.meta.url).href + '?t=' + Date.now());
    const { loadMarket } = await import(new URL('../lib/plugins/market.js', import.meta.url).href);
    const { buildPluginsReport } = await import(new URL('../lib/plugins/report.js', import.meta.url).href);
    const { parsePresetPromptChars } = (await import(new URL('../lib/plugins/collect.js', import.meta.url).href)).__internals;

    // --- unit checks ------------------------------------------------------
    const parsedPreset = parsePresetPromptChars(profilePatch);
    assert.equal(parsedPreset.presetRows, 1, 'preset row parsed');
    assert.ok(parsedPreset.presetPromptChars > 20, 'preset prefix chars measured');

    const market = await loadMarket({ indexes: [index1, index2], cacheDir: join(root, 'market-cache'), now, ttlMs: 3600000 });
    assert.equal(market.available, true);
    assert.equal(market.map.get('plug-update').latestVersion, '2.0.0', 'newest semver wins across indexes');
    assert.equal(market.map.get('plug-update').sortKeys.stars, 900, 'adoption merged across indexes');

    const guard = __internals.collectRuntimeTools({ tools: { getAll: () => [{ name: 'run_code', description: 'ptc', parameters: {} }] } }, { staticToolNames: ['good_tool'] });
    assert.equal(guard.available, false, 'single run_code registry is treated as insufficient');
    assert.deepEqual(guard.tools, [], 'insufficient registry falls back to static tools');

    // --- host surface -----------------------------------------------------
    const surface = createPluginsSurface({
      ctx,
      config: { profileDir, marketIndexes: [index1, index2], marketTtlMs: 3600000, windowDays: 30, scanSource: true },
      paths: { home, dataDir, reportDir, statePath: join(dataDir, 'state.plugins.json'), backupDir: join(dataDir, 'backups', 'plugins') },
    });
    assert.equal(surface.id, 'plugins');
    assert.equal(surface.routePrefix, '/api/dsh-360/plugins');

    const portfolio = await surface.scan({ refresh: true });
    assert.equal(portfolio.surface, 'plugins');
    assert.equal(portfolio.totals.plugins, 4, 'four non-core plugins discovered');
    assert.equal(portfolio.totals.enabled, 3);
    assert.equal(portfolio.totals.disabled, 1);
    assert.equal(portfolio.runtimeToolsAvailable, true);
    assert.ok(portfolio.runtimeToolsCount >= 1);
    assert.equal(portfolio.usageAvailable, true);
    assert.equal(portfolio.sessionsScanned, 3);
    assert.equal(portfolio.totals.marketAvailable, true);
    const byName = new Map(portfolio.subjects.map((s) => [s.name, s]));
    assert.deepEqual([...byName.keys()].sort(), ['plug-good', 'plug-heavy', 'plug-off', 'plug-update']);
    assert.ok(!byName.has('@deepseek-ai/dsh-base'), 'core bundles are not scored');

    const good = byName.get('plug-good');
    assert.equal(good.enabled, true);
    assert.equal(good.verdict.code, 'keep');
    assert.equal(good.metrics.toolCount, 1);
    assert.ok(good.metrics.toolNames.includes('good_tool'));
    assert.ok(good.metrics.toolTokens > 0);
    assert.ok(good.usage.calls >= 3, 'tool usage attributed from session logs');
    assert.equal(good.classification.role.id, 'devtools');
    assert.ok(Array.isArray(good.score.dimensions) && good.score.dimensions.length === 6);
    assert.equal(good.score.dimensions.find((d) => d.id === 'resource').applicable, true);

    const update = byName.get('plug-update');
    assert.equal(update.verdict.code, 'update');
    assert.equal(update.market.matched, true);
    assert.equal(update.market.updateAvailable, true);
    assert.equal(update.market.latestVersion, '2.0.0');

    const heavy = byName.get('plug-heavy');
    assert.equal(heavy.verdict.code, 'trim');
    const resDim = heavy.score.dimensions.find((d) => d.id === 'resource');
    assert.equal(resDim.applicable, true);
    assert.ok(resDim.score < resDim.max / 2, 'heavy resource dimension below half');
    const govDim = heavy.score.dimensions.find((d) => d.id === 'governance');
    assert.equal(govDim.items.find((i) => i.id === 'gov.secrets').score, 0, 'secret literal detected');
    assert.ok(heavy.findings.some((f) => f.id === 'plugin.gov.secrets' && f.severity === 'critical'));
    assert.ok(heavy.classification.state.some((state) => state.id === 'critical'));
    assert.ok(heavy.findings.some((f) => f.id === 'plugin.gov.code'));
    assert.ok(heavy.metrics.watchers >= 1);
    assert.ok(heavy.metrics.hostIntervals >= 4);
    assert.ok(heavy.metrics.childProcesses >= 5);
    assert.ok(heavy.metrics.heavyDeps.includes('onnxruntime-node'));
    assert.equal(heavy.metrics.secrets, 1);

    const off = byName.get('plug-off');
    assert.equal(off.enabled, false);
    assert.equal(off.verdict.code, 'remove');
    assert.equal(off.score.dimensions.find((d) => d.id === 'resource').applicable, false);
    assert.ok(off.classification.state.some((state) => state.id === 'disabled'));

    // context tokens: preset prefix + tool schema contribute to the total
    assert.ok(portfolio.totals.residentTokens > 0);
    assert.ok(portfolio.totals.tokenBreakdown.tools > 0);
    assert.equal(typeof portfolio.taxonomy.axes.find((axis) => axis.id === 'role'), 'object');

    // read-only guarantee
    assert.equal(hashOf(await readFile(pkgPath, 'utf8')), hashOf(pkgBefore), 'profile package.json untouched');
    assert.equal(hashOf(await readFile(patchPath, 'utf8')), hashOf(patchBefore), 'profile patch untouched');

    // --- snapshot + report ------------------------------------------------
    const snapshot = await surface.quickPortfolio();
    assert.ok(snapshot, 'quick snapshot written');
    assert.equal(snapshot.surface, 'plugins');
    assert.equal(snapshot.subjects.length, 4);
    assert.equal(snapshot.stale, true, 'snapshot served from disk is marked stale for revalidate');
    assert.equal(snapshot.subjects[0].findings, undefined, 'snapshot is trimmed');
    assert.ok(snapshot.totals && snapshot.taxonomy && snapshot.market);

    const markdown = buildPluginsReport(portfolio);
    assert.match(markdown, /已安装插件体检报告/);
    assert.match(markdown, /plug-good/);
    assert.match(markdown, /plug-heavy/);
    assert.match(markdown, /上下文/);
    assert.match(markdown, /市场/);

    // --- routes -----------------------------------------------------------
    const route = surface.routes[0];
    async function call(method, path, body) {
      const req = fakeRequest(method, path, body);
      const res = fakeResponse();
      await route.handler(req, res);
      let payload = null;
      try { payload = res.body ? JSON.parse(res.body) : null; } catch { payload = res.body; }
      return { status: res.statusCode, headers: res.headers, body: payload };
    }
    let response = await call('GET', '/api/dsh-360/plugins/scan?quick=1');
    assert.equal(response.status, 200);
    assert.equal(response.body.data.surface, 'plugins');
    response = await call('GET', '/api/dsh-360/plugins/scan?view=list');
    assert.equal(response.status, 200);
    assert.equal(response.body.data.subjects.length, 4);
    assert.ok(JSON.stringify(response.body.data).length < JSON.stringify(portfolio).length);
    response = await call('GET', '/api/dsh-360/plugins/plugin?name=plug-update');
    assert.equal(response.status, 200);
    assert.equal(response.body.data.name, 'plug-update');
    response = await call('GET', '/api/dsh-360/plugins/plugin?name=missing-plugin');
    assert.equal(response.status, 404);
    assert.equal(response.body.error.code, 'not-found');
    response = await call('POST', '/api/dsh-360/plugins/export', {});
    assert.equal(response.status, 200);
    assert.ok(response.body.data.path.startsWith(reportDir), 'export lands under dsh-360/reports');
    assert.match(await readFile(response.body.data.path, 'utf8'), /已安装插件体检报告/);
    assert.match(response.body.data.markdown, /plug-off/);

    // auth + method handling
    rejection = 401;
    response = await call('GET', '/api/dsh-360/plugins/scan');
    assert.equal(response.status, 401);
    rejection = undefined;
    hasConnection = false;
    response = await call('GET', '/api/dsh-360/plugins/scan');
    assert.equal(response.status, 503);
    hasConnection = true;
    response = await call('PUT', '/api/dsh-360/plugins/scan', {});
    assert.equal(response.status, 405);
    assert.equal(response.headers.allow, 'GET, HEAD, POST');
    response = await call('GET', '/api/dsh-360/plugins/nope');
    assert.equal(response.status, 404);

    // offline market: no indexes → dimension N/A, scan still succeeds
    const offline = createPluginsSurface({
      ctx,
      config: { profileDir, marketIndexes: [], windowDays: 30, scanSource: false },
      paths: { home, dataDir, reportDir, statePath: join(dataDir, 'state.plugins.offline.json') },
    });
    const offlinePortfolio = await offline.scan({ refresh: true });
    assert.equal(offlinePortfolio.market.available, false);
    assert.equal(offlinePortfolio.totals.plugins, 4);
    assert.equal(offlinePortfolio.subjects.find((s) => s.name === 'plug-update').score.dimensions.find((d) => d.id === 'alternatives').applicable, false);
    assert.equal(offlinePortfolio.subjects.find((s) => s.name === 'plug-update').market.matched, false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('plugin market helpers: superseded + alternatives thresholds', async () => {
  const { findAlternatives, marketInfoFor } = await import(new URL('../lib/plugins/market.js', import.meta.url).href);
  const market = {
    available: true,
    map: new Map(),
    entries: [
      { name: 'old-plugin', latestVersion: '1.0.0', description: 'Old plugin superseded by new-plugin', keywords: [], category: 'devtools', sortKeys: { downloads: 900, stars: 50 }, latestTimestamp: 1, source: 'x' },
      { name: 'new-plugin', latestVersion: '2.0.0', description: 'GitHub issue triage helper for developers', keywords: ['github', 'issue', 'devtools'], category: 'devtools', sortKeys: { downloads: 2000, stars: 80 }, latestTimestamp: 2, source: 'x' },
      { name: 'old-plugin', latestVersion: '1.0.0', description: 'Old plugin superseded by new-plugin', keywords: [], category: 'devtools', sortKeys: { downloads: 900, stars: 50 }, latestTimestamp: 1, source: 'x' },
      { name: 'weak-candidate', latestVersion: '1.0.0', description: 'Unrelated voice companion', keywords: ['voice'], category: 'voice', sortKeys: { downloads: 9000, stars: 90 }, latestTimestamp: 3, source: 'x' },
      { name: 'weak-candidate', latestVersion: '1.0.0', description: 'Unrelated voice companion', keywords: ['voice'], category: 'voice', sortKeys: { downloads: 9000, stars: 90 }, latestTimestamp: 3, source: 'x' },
    ],
  };
  for (const entry of market.entries) market.map.set(entry.name, entry);
  const info = marketInfoFor('old-plugin', '1.0.0', market.map.get('old-plugin'), market.map);
  assert.equal(info.matched, true);
  assert.equal(info.supersededBy, 'new-plugin');
  const target = { name: 'old-plugin', version: '1.0.0', description: 'GitHub issue triage helper for developers', keywords: ['github', 'issue', 'devtools'] };
  const alts = findAlternatives(target, market, { limit: 5 });
  assert.ok(alts.some((alt) => alt.name === 'new-plugin'));
  assert.ok(!alts.some((alt) => alt.name === 'old-plugin'), 'self and superseded excluded');
  for (const alt of alts) assert.ok(alt.similarity >= 0.3);
});
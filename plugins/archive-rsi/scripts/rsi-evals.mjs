#!/usr/bin/env node
/**
 * rsi-evals — 固定验收集 v0.1（系统级）。
 *
 * 与 PDCA 的过程指标不同，这里是一组可重复、可机检的固定检查：
 * 每次运行得到同一套 pass/fail，用来判断 RSI 体系本身是否健康、
 * 是否在改动后退化。结果写到 <root>/evals/latest.json，heartbeat 会调用它。
 *
 * 说明：agent 任务级评测（20–30 个真实任务）尚未实现；本套件只覆盖系统不变量。
 */
import { spawnSync } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(here, '..');
const home = os.homedir();
const root = path.join(home, '.dsh', 'archive-rsi');
const dshHome = path.join(home, '.dsh');
const now = Date.now();
const DAY = 86_400_000;

const checks = [
  {
    id: 'archive-rsi-smoke',
    title: 'archive-rsi smoke tests',
    run: () => {
      const r = spawnSync(process.execPath, ['test/smoke.mjs'], { cwd: pluginRoot, encoding: 'utf8', timeout: 120000 });
      const tail = ((r.stdout || '') + (r.stderr || '')).trim().split(String.fromCharCode(10)).pop() || '';
      return { ok: r.status === 0, detail: tail.slice(0, 160) };
    },
  },
  {
    id: 'agent-rules-check',
    title: 'AGENTS.md rules ↔ lesson links',
    run: () => {
      const r = spawnSync('python3', [path.join(home, 'scripts', 'agent-rules-check.py')], { encoding: 'utf8', timeout: 30000 });
      const lines = ((r.stdout || '') + (r.stderr || '')).trim().split(String.fromCharCode(10));
      return { ok: r.status === 0, detail: (lines[0] || '').slice(0, 160) };
    },
  },
  {
    id: 'heartbeat-fresh',
    title: 'heartbeat.json fresh (<12h) and not error',
    run: async () => {
      try {
        const h = JSON.parse(await fs.readFile(path.join(root, 'heartbeat.json'), 'utf8'));
        // When invoked by heartbeat, compare against the heartbeat that
        // preceded this run (passed via env) so a dead heartbeat is caught
        // instead of being masked by the freshly written file.
        const prevEnv = process.env.RSI_EVALS_PREV_HEARTBEAT_MS;
        const prev = prevEnv !== undefined ? Number(prevEnv) : null;
        const age = prev === null || prev === 0 ? 0 : now - prev;
        const ok = h.status !== 'error' && age >= 0 && age < 12 * 3600 * 1000;
        return { ok, detail: 'status=' + (h.status || '?') + ' prevAgeMin=' + Math.round(age / 60000) };
      } catch (e) { return { ok: false, detail: 'heartbeat.json unreadable' }; }
    },
  },
  {
    id: 'last-run-fresh',
    title: 'last PDCA run within autoRunEveryDays+1 (8d)',
    run: async () => {
      try {
        const h = JSON.parse(await fs.readFile(path.join(root, 'heartbeat.json'), 'utf8'));
        const age = now - ((h.lastRun && h.lastRun.createdAtMs) || 0);
        return { ok: age >= 0 && age < 8 * DAY, detail: 'ageDays=' + (age / DAY).toFixed(1) + ' last=' + (h.lastRun && h.lastRun.id || 'none') };
      } catch (e) { return { ok: false, detail: 'heartbeat.json unreadable' }; }
    },
  },
  {
    id: 'proposal-hygiene',
    title: 'no proposed proposal older than 30d',
    run: async () => {
      const dir = path.join(root, 'proposals');
      const names = (await fs.readdir(dir)).filter((n) => n.endsWith('.json'));
      const stale = [];
      for (const n of names) {
        try {
          const p = JSON.parse(await fs.readFile(path.join(dir, n), 'utf8'));
          if (p.status === 'proposed' && p.createdAt && now - p.createdAt > 30 * DAY) stale.push(p.id || n);
        } catch {}
      }
      return { ok: stale.length === 0, detail: stale.length ? stale.join(',') : 'none >30d' };
    },
  },
  {
    id: 'adoption-artifacts',
    title: 'every adopted proposal has its marker in target',
    run: async () => {
      const dir = path.join(root, 'proposals');
      const names = (await fs.readdir(dir)).filter((n) => n.endsWith('.json'));
      const missing = [];
      for (const n of names) {
        try {
          const p = JSON.parse(await fs.readFile(path.join(dir, n), 'utf8'));
          if (p.status !== 'adopted') continue;
          const target = (p.adoption && p.adoption.path) || p.target;
          let text = '';
          try { text = await fs.readFile(target, 'utf8'); } catch {}
          if (!text.includes('<!-- archive-rsi: ' + p.id + ' -->')) missing.push(p.id);
        } catch {}
      }
      return { ok: missing.length === 0, detail: missing.length ? missing.join(',') : '0 orphans' };
    },
  },
  {
    id: 'lessons-index',
    title: 'lessons.md index rows resolve to lesson files',
    run: async () => {
      const md = await fs.readFile(path.join(root, 'lessons.md'), 'utf8');
      const ids = [...md.matchAll(/^\|\s*(les-[A-Za-z0-9._-]+)\s*\|/gm)].map((m) => m[1]);
      const missing = [];
      for (const id of ids) {
        try { await fs.access(path.join(root, 'lessons', id + '.md')); } catch { missing.push(id); }
      }
      return { ok: ids.length > 0 && missing.length === 0, detail: 'rows=' + ids.length + (missing.length ? ' missing=' + missing.join(',') : '') };
    },
  },
  {
    id: 'launchagent-loaded',
    title: 'com.fuzhuo.dsh-rsi-heartbeat LaunchAgent loaded',
    run: () => {
      const r = spawnSync('launchctl', ['print', 'gui/' + os.userInfo().uid + '/com.fuzhuo.dsh-rsi-heartbeat'], { encoding: 'utf8', timeout: 15000 });
      const m = (r.stdout || '').match(/run interval = (\d+)/);
      return { ok: r.status === 0 && !!m, detail: m ? 'interval=' + m[1] + 's' : 'not loaded' };
    },
  },
  {
    id: 'plugin-decoupled',
    title: 'archive-rsi enabled without model-facing tools',
    run: async () => {
      try {
        const yml = await fs.readFile(path.join(home, '.dsh', 'profiles', 'desktop', 'cordis.patch.yml'), 'utf8');
        const i = yml.indexOf('- id: archive-rsi');
        if (i < 0) return { ok: false, detail: 'archive-rsi block missing' };
        const rest = yml.slice(i + 1);
        const next = rest.indexOf('- id: ');
        const block = next >= 0 ? rest.slice(0, next) : rest;
        const ok = /^\s*disabled:\s*false/m.test(block) && /exposeTools:\s*false/.test(block) && /autoRunEveryDays:\s*0/.test(block);
        return { ok, detail: ok ? 'disabled=false exposeTools=false autoRunEveryDays=0' : 'config not decoupled' };
      } catch (e) { return { ok: false, detail: 'cordis.patch.yml unreadable' }; }
    },
  },
  {
    id: 'error-taxonomy',
    title: 'latest run has no un-refined CODE_RUN_FAILED keys',
    run: async () => {
      const dir = path.join(root, 'runs');
      const files = (await fs.readdir(dir)).filter((n) => n.endsWith('.json')).sort();
      if (!files.length) return { ok: false, detail: 'no runs' };
      const run = JSON.parse(await fs.readFile(path.join(dir, files[files.length - 1]), 'utf8'));
      const tools = (run.check && run.check.metrics && run.check.metrics.tools) || [];
      const bare = [];
      for (const t of tools) {
        for (const k of Object.keys(t.errorCodes || {})) {
          if ((k === 'CODE_RUN_FAILED' || k === 'CodeRunFailedError')) bare.push(t.name + ':' + k);
        }
      }
      return { ok: bare.length === 0, detail: bare.length ? bare.join(',') : 'all refined' };
    },
  },
];

const results = [];
for (const check of checks) {
  const t0 = Date.now();
  let out;
  try { out = await check.run(); } catch (error) { out = { ok: false, detail: String((error && error.message) || error).slice(0, 160) }; }
  results.push({ id: check.id, title: check.title, ok: !!out.ok, detail: String(out.detail || ''), ms: Date.now() - t0 });
}
const failed = results.filter((r) => !r.ok);
const report = { version: 'v0.1', ranAt: new Date().toISOString(), total: results.length, passed: results.length - failed.length, failed: failed.map((r) => r.id), results };
await fs.mkdir(path.join(root, 'evals'), { recursive: true });
await fs.writeFile(path.join(root, 'evals', 'latest.json'), JSON.stringify(report, null, 2) + String.fromCharCode(10));
for (const r of results) console.log((r.ok ? 'PASS ' : 'FAIL ') + r.id + ' — ' + r.detail);
console.log('evals: ' + report.passed + '/' + report.total + ' pass');
process.exitCode = failed.length ? 1 : 0;

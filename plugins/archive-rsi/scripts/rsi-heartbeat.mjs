#!/usr/bin/env node
/**
 * rsi-heartbeat — run the archive-rsi PDCA loop without the Harness UI.
 *
 * Why: the plugin only ran PDCA on app boot when enabled, so it stopped for a
 * month when the plugin was disabled for tool-catalog pruning. This script is
 * the independent heartbeat: it syncs the archive, runs a PDCA pass when due,
 * turns findings into proposals, re-measures adopted proposals, and writes a
 * one-file health record (heartbeat.json) plus a one-line summary.
 *
 * Usage:
 *   node scripts/rsi-heartbeat.mjs            # sync + due run + health
 *   node scripts/rsi-heartbeat.mjs --health   # health only (no sync/run)
 *
 * Scheduling lives outside this script (macOS LaunchAgent, cron, etc.).
 */
import { promises as fs } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ArchiveStore } from '../archive.js';
import {
  DEFAULTS,
  readConfig,
  resolvePaths,
  runOnce,
  actOnRun,
  evaluateAdoptedProposals,
} from '../index.js';

const DAY = 86_400_000;
const DEFAULT_AUTO_TAG_LIMIT = DEFAULTS.autoTagLimit;
const healthOnly = process.argv.includes('--health');
const forceRun = process.argv.includes('--force');
const startedAt = Date.now();
const stamp = (ms) => new Date(ms).toISOString();

function log(...args) {
  console.log(`[${stamp(Date.now())}]`, ...args);
}

const { config } = readConfig({});
const paths = resolvePaths(config);
const root = paths.root;
const store = new ArchiveStore({
  rootDir: root,
  sessionRoots: [paths.sessions],
  editTools: config.editTools,
  checkTools: config.checkTools,
  maxTranscriptBytes: config.maxTranscriptBytes,
  autoTag: config.autoTag,
  autoTagLimit: config.autoTagLimit ?? DEFAULT_AUTO_TAG_LIMIT,
});

const lockPath = path.join(root, 'heartbeat.lock');
const healthPath = path.join(root, 'heartbeat.json');

async function acquireLock() {
  await fs.mkdir(root, { recursive: true });
  try {
    const handle = await fs.open(lockPath, 'wx');
    await handle.writeFile(String(process.pid));
    await handle.close();
    return true;
  } catch (error) {
    if (!error || error.code !== 'EEXIST') throw error;
    try {
      const stat = await fs.stat(lockPath);
      if (Date.now() - stat.mtimeMs > 30 * 60 * 1000) {
        await fs.rm(lockPath, { force: true });
        return acquireLock();
      }
    } catch {
      // lock vanished between open and stat — retry once
      return acquireLock();
    }
    return false;
  }
}

async function releaseLock() {
  await fs.rm(lockPath, { force: true }).catch(() => {});
}

function countsOf(proposals) {
  const counts = { proposed: 0, adopted: 0, rejected: 0, reverted: 0, other: 0 };
  for (const proposal of proposals) {
    const status = proposal && proposal.status;
    if (Object.hasOwn(counts, status)) counts[status] += 1;
    else counts.other += 1;
  }
  return counts;
}

async function writeHealth(health) {
  const tmp = `${healthPath}.tmp-${process.pid}`;
  await fs.mkdir(root, { recursive: true });
  await fs.writeFile(tmp, JSON.stringify(health, null, 2) + '\n');
  await fs.rename(tmp, healthPath);
}

async function buildHealth({ due, ranNow }) {
  const index = await store.index();
  const runs = await store.listRuns({ limit: 10 });
  const lastRun = runs.find((run) => run && run.status !== 'running' && run.status !== 'failed') || runs[0] || null;
  const proposals = await store.listProposals({ limit: 500 });
  const counts = countsOf(proposals);
  const regressed = proposals
    .filter((p) => p && p.status === 'adopted' && p.evaluation && p.evaluation.verdict === 'regressed')
    .map((p) => p.id);
  const staleProposals = proposals
    .filter((p) => p && p.status === 'proposed' && p.createdAt && startedAt - p.createdAt > 30 * DAY)
    .map((p) => p.id);
  // An adopted proposal is only in effect while its marker block is still in
  // the target file. Out-of-band rewrites (AGENTS.md pruning, lessons.md
  // rebuilds) silently drop the artifact; flag that instead of reporting a
  // clean loop.
  const missingAdoptedTargets = [];
  for (const p of proposals.filter((proposal) => proposal && proposal.status === 'adopted')) {
    const target = (p.adoption && p.adoption.path) || p.target;
    let text = '';
    try {
      text = await fs.readFile(target, 'utf8');
    } catch {
      text = '';
    }
    if (!text.includes(`<!-- archive-rsi: ${p.id} -->`)) missingAdoptedTargets.push(p.id);
  }
  const verdicts = (lastRun && lastRun.check && Array.isArray(lastRun.check.verdicts)) ? lastRun.check.verdicts : [];
  const failing = verdicts.filter((v) => v.verdict === 'fail').map((v) => v.metric);
  const warnings = [];
  if (!lastRun) warnings.push('no completed PDCA run');
  if (lastRun && lastRun.status === 'failed') warnings.push('latest PDCA run failed');
  if (lastRun && startedAt - (lastRun.createdAt || 0) > (config.autoRunEveryDays + 1) * DAY) {
    warnings.push(`last run older than ${config.autoRunEveryDays + 1} days`);
  }
  if (regressed.length) warnings.push(`adopted proposals regressed: ${regressed.join(', ')}`);
  if (missingAdoptedTargets.length) {
    warnings.push(`adopted proposal blocks missing from target: ${missingAdoptedTargets.join(', ')}`);
  }
  if (staleProposals.length) warnings.push(`proposals pending > 30d: ${staleProposals.join(', ')}`);
  const entries = Object.values(index.entries || {});
  const active = entries.filter((entry) => entry.status !== 'trash').length;
  return {
    schemaVersion: 1,
    checkedAt: stamp(startedAt),
    checkedAtMs: startedAt,
    status: warnings.length ? 'warn' : 'ok',
    archive: { active, total: entries.length },
    autoRunEveryDays: config.autoRunEveryDays,
    dueNow: due,
    ranNow: ranNow || null,
    lastRun: lastRun
      ? {
          id: lastRun.id,
          createdAt: stamp(lastRun.createdAt || 0),
          createdAtMs: lastRun.createdAt || 0,
          status: lastRun.status || null,
          verdictsPassed: verdicts.filter((v) => v.verdict === 'pass').length,
          verdictsFailed: failing.length,
          failing,
        }
      : null,
    proposals: counts,
    regressed,
    missingAdoptedTargets,
    staleProposals,
    warnings,
  };
}

function oneLine(health) {
  const last = health.lastRun ? `${health.lastRun.createdAt} (${health.lastRun.status})` : 'none';
  const verdict = health.lastRun ? `${health.lastRun.verdictsPassed} pass / ${health.lastRun.verdictsFailed} fail` : '-';
  const p = health.proposals;
  const evals = health.evals ? ` | evals=${health.evals.passed}/${health.evals.total}` : '';
  return `RSI ${health.status.toUpperCase()} | archive=${health.archive.active} | lastRun=${last} | targets=${verdict} | proposals proposed=${p.proposed} adopted=${p.adopted} rejected=${p.rejected} reverted=${p.reverted}${evals} | warnings=${health.warnings.length ? health.warnings.join('; ') : 'none'}`;
}

async function main() {
  await store.init();

  if (healthOnly) {
    const health = await buildHealth({ due: null, ranNow: null });
    console.log(oneLine(health));
    return;
  }

  const locked = await acquireLock();
  if (!locked) {
    log('heartbeat already running (lock present), skipping');
    return;
  }
  try {
    await store.sync({ refresh: false });
    const runsBefore = await store.listRuns({ limit: 10 });
    const lastFinished = runsBefore.find((run) => run && run.status !== 'running' && run.status !== 'failed') || null;
    const due = forceRun || !lastFinished || startedAt - (lastFinished.createdAt || 0) >= config.autoRunEveryDays * DAY;
    let ranNow = null;
    if (due) {
      const run = await runOnce({ store, config, args: {}, execute: true, ensureReady: async () => store });
      ranNow = run.id;
      const result = await actOnRun({ store, run, config });
      await store.journal('run.act', run.id, {
        created: result.created,
        reused: result.reused,
        skipped: result.skipped.length,
        suppressed: result.suppressed.length,
        auto: true,
        by: 'rsi-heartbeat',
      });
      const verdicts = (run.check && run.check.verdicts) || [];
      log(`PDCA run ${run.id}: analyzed=${(run.do && run.do.sessionIds && run.do.sessionIds.length) || 0} ` +
        `verdicts=${verdicts.filter((v) => v.verdict === 'pass').length}/${verdicts.length} ` +
        `proposals created=${result.created} reused=${result.reused} suppressed=${result.suppressed.length}`);
    }
    const evaluation = await evaluateAdoptedProposals(store, { onlyUnevaluated: false });
    if (evaluation.evaluated.length) {
      await store.journal('proposal.evaluate', 'adopted', {
        evaluated: evaluation.evaluated.length,
        adopted: evaluation.adopted,
        verdicts: evaluation.evaluated.map((proposal) => ({
          id: proposal.id,
          metric: proposal.evaluation ? proposal.evaluation.metric : null,
          verdict: proposal.evaluation ? proposal.evaluation.verdict : null,
        })),
        auto: true,
        by: 'rsi-heartbeat',
      });
    }
    let prevCheckedAtMs = 0;
    try {
      const prev = JSON.parse(await fs.readFile(healthPath, 'utf8'));
      prevCheckedAtMs = Number(prev.checkedAtMs) || 0;
    } catch {
      prevCheckedAtMs = 0;
    }
    const health = await buildHealth({ due, ranNow });
    await writeHealth(health);
    await store.journal('heartbeat', 'rsi', {
      status: health.status,
      due,
      ranNow,
      warnings: health.warnings,
      proposals: health.proposals,
    }, 'rsi-heartbeat');
    // Fixed regression suite (v0.1). It runs after health is written so its
    // freshness check can compare against the previous heartbeat; failures
    // become heartbeat warnings instead of silently passing.
    try {
      const evalsScript = path.join(path.dirname(fileURLToPath(import.meta.url)), 'rsi-evals.mjs');
      const ev = spawnSync(process.execPath, [evalsScript], {
        encoding: 'utf8',
        timeout: 180000,
        env: { ...process.env, RSI_EVALS_PREV_HEARTBEAT_MS: String(prevCheckedAtMs) },
      });
      const raw = await fs.readFile(path.join(root, 'evals', 'latest.json'), 'utf8').catch(() => '');
      if (raw) {
        const report = JSON.parse(raw);
        health.evals = { version: report.version, passed: report.passed, total: report.total, failed: report.failed };
        if (report.failed && report.failed.length) {
          health.warnings.push(`fixed evals failed: ${report.failed.join(', ')}`);
          health.status = 'warn';
        }
      }
      if (ev.status !== 0) log(`fixed evals reported failures (exit ${ev.status})`);
    } catch (error) {
      health.warnings.push(`fixed evals could not run: ${(error && error.message) || error}`);
      health.status = 'warn';
    }
    await writeHealth(health);
    log(oneLine(health));
  } finally {
    await releaseLock();
  }
}

main().catch(async (error) => {
  const message = (error && error.stack) || String(error);
  console.error(`[${stamp(Date.now())}] RSI heartbeat FAILED: ${message}`);
  try {
    await writeHealth({
      schemaVersion: 1,
      checkedAt: stamp(Date.now()),
      checkedAtMs: Date.now(),
      status: 'error',
      error: (error && error.message) || String(error),
      warnings: ['heartbeat failed'],
    });
  } catch {
    // best effort only
  }
  process.exitCode = 1;
});

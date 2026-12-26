/**
 * Assemble plugin reports + the portfolio from discovery, session usage, live
 * tool definitions and the market index. No I/O happens here.
 */
import { jaccard, overlapTokens, descriptionOverlap, estimateTokens, round1 } from '../util.js';
import { assignTools, RUBRIC_VERSION } from './collect.js';
import { marketInfoFor, findAlternatives } from './market.js';
import { scorePlugin, buildMetrics } from './score.js';
import { classifyPlugin, pluginTaxonomyCatalog } from './taxonomy.js';

const DAY_MS = 86_400_000;
export { RUBRIC_VERSION };

function toolListFor(plugin, tools) {
  const list = tools && tools.length ? tools : [];
  return list;
}

/** Per-plugin usage attributed from the shared session digest. */
export function usageForPlugin(plugin, tools, digest, windowDays, now) {
  const byTool = digest?.byTool || {};
  const byPreset = digest?.byPreset || {};
  const bySkill = digest?.bySkill || {};
  const toolNames = new Set(tools.map((tool) => tool.name));
  for (const name of plugin.static?.toolNames || []) toolNames.add(name);
  const kinds = [];
  let toolCalls = 0;
  let errors = 0;
  let lastUsedAt = null;
  const seen = new Set();
  for (const name of toolNames) {
    if (seen.has(name)) continue;
    seen.add(name);
    const rec = byTool[name];
    if (!rec) continue;
    toolCalls += rec.count || 0;
    errors += rec.errors || 0;
    if (rec.lastUsedAt && (lastUsedAt === null || rec.lastUsedAt > lastUsedAt)) lastUsedAt = rec.lastUsedAt;
  }
  if (toolNames.size > 0) kinds.push('tool');
  let presetSessions = 0;
  for (const id of plugin.presetIds || []) {
    const rec = byPreset[id];
    if (!rec) continue;
    presetSessions += rec.sessions || 0;
    if (rec.lastUsedAt && (lastUsedAt === null || rec.lastUsedAt > lastUsedAt)) lastUsedAt = rec.lastUsedAt;
  }
  if ((plugin.presetIds || []).length > 0) kinds.push('preset');
  let skillCalls = 0;
  for (const skill of plugin.static?.skills || []) {
    const rec = bySkill[skill.name];
    if (!rec) continue;
    skillCalls += rec.count || 0;
    if (rec.lastUsedAt && (lastUsedAt === null || rec.lastUsedAt > lastUsedAt)) lastUsedAt = rec.lastUsedAt;
  }
  if ((plugin.static?.skills || []).length > 0) kinds.push('skill');
  const calls = toolCalls + presetSessions + skillCalls;
  const observable = kinds.length > 0;
  const sessionsScanned = Number(digest?.sessionsScanned) || 0;
  const spanDays = Number(digest?.spanDays) || 0;
  const sufficient = observable && digest?.available === true && sessionsScanned >= 3 && spanDays >= 2;
  return {
    observable, sufficient, kinds,
    calls, toolCalls, presetSessions, skillCalls, errors, lastUsedAt,
    sessionsScanned, spanDays, windowDays: Number(windowDays) || 30,
    available: digest?.available === true,
  };
}

function keywordsOf(plugin, entry) {
  const out = new Set();
  for (const key of [...(plugin.keywords || []), ...(entry?.keywords || [])]) {
    if (typeof key === 'string' && key.trim()) out.add(key.trim().toLowerCase());
  }
  return out;
}

function textOf(plugin, entry) {
  return [plugin.name, plugin.title, plugin.description, ...(plugin.keywords || []), entry?.title, entry?.description, ...(entry?.keywords || [])]
    .filter(Boolean).join(' ');
}

/** Pairwise overlaps among installed plugins (enabled ones mostly). */
function computeOverlaps(plugins, market) {
  const items = plugins.map((plugin) => ({
    plugin,
    entry: market?.map?.get(plugin.name) || null,
  }));
  const pairs = [];
  for (let i = 0; i < items.length; i += 1) {
    for (let j = i + 1; j < items.length; j += 1) {
      const left = items[i];
      const right = items[j];
      if (!left.plugin.enabled && !right.plugin.enabled) continue;
      if (left.plugin.error || right.plugin.error) continue;
      const leftKeywords = keywordsOf(left.plugin, left.entry);
      const rightKeywords = keywordsOf(right.plugin, right.entry);
      const keywordSim = leftKeywords.size && rightKeywords.size ? jaccard(leftKeywords, rightKeywords) : 0;
      const leftText = textOf(left.plugin, left.entry);
      const rightText = textOf(right.plugin, right.entry);
      const descSim = descriptionOverlap(leftText, rightText);
      const score = Math.round((0.55 * descSim + 0.45 * keywordSim) * 1000) / 1000;
      if (score < 0.35) continue;
      const shared = [];
      const rightTokens = overlapTokens(rightText);
      for (const token of overlapTokens(leftText)) {
        if (rightTokens.has(token)) shared.push(token.replace(/^[qc]:/, ''));
        if (shared.length >= 6) break;
      }
      pairs.push({ a: left.plugin.id, b: right.plugin.id, score, sharedTerms: shared });
    }
  }
  pairs.sort((x, y) => y.score - x.score || x.a.localeCompare(y.a));
  return pairs;
}

function countAxis(list, axisId) {
  const counts = {};
  for (const report of list) {
    const value = report.classification?.[axisId];
    const id = value && typeof value === 'object' ? value.id : value;
    if (id) counts[id] = (counts[id] || 0) + 1;
  }
  return counts;
}

/**
 * @param {{discovery:object, digest:object|null, runtimeTools?:object[], runtimeAvailable?:boolean, market?:object|null, now?:number, windowDays?:number, previous?:object|null}} input
 */
export function analyzePlugins({
  discovery,
  digest = null,
  runtimeTools = [],
  runtimeAvailable = false,
  market = null,
  now = Date.now(),
  windowDays = 30,
  previous = null,
}) {
  const plugins = discovery?.plugins || [];
  const marketAvailable = !!market && market.available !== false;
  const tools = Array.isArray(runtimeTools) ? runtimeTools : [];
  const assigned = assignTools(plugins, tools);
  const overlaps = computeOverlaps(plugins, market);
  const overlapsByPlugin = new Map();
  for (const pair of overlaps) {
    if (!overlapsByPlugin.has(pair.a)) overlapsByPlugin.set(pair.a, []);
    if (!overlapsByPlugin.has(pair.b)) overlapsByPlugin.set(pair.b, []);
    overlapsByPlugin.get(pair.a).push({ id: pair.b, name: pair.b, score: pair.score, sharedTerms: pair.sharedTerms });
    overlapsByPlugin.get(pair.b).push({ id: pair.a, name: pair.a, score: pair.score, sharedTerms: pair.sharedTerms });
  }
  const previousById = new Map();
  for (const subject of previous?.subjects || []) {
    if (subject && subject.id && subject.score && Number.isFinite(subject.score.total)) previousById.set(subject.id, subject.score.total);
  }

  const reports = [];
  for (const plugin of plugins) {
    const pluginTools = toolListFor(plugin, assigned.byPlugin.get(plugin.id) || []);
    const entry = marketAvailable ? market.map.get(plugin.name) || null : null;
    const marketInfo = marketInfoFor(plugin.name, plugin.version, entry, marketAvailable ? market.map : null);
    marketInfo.available = marketAvailable;
    marketInfo.expected = marketAvailable;
    marketInfo.category = entry?.category || null;
    marketInfo.source = entry?.source || null;
    marketInfo.downloads = entry?.sortKeys?.downloads || 0;
    marketInfo.stars = entry?.sortKeys?.stars || 0;
    marketInfo.description = entry?.description || '';
    marketInfo.alternatives = marketAvailable
      ? findAlternatives({ name: plugin.name, title: plugin.title, description: plugin.description, keywords: plugin.keywords, category: entry?.category || null }, market)
      : [];
    const usage = usageForPlugin(plugin, pluginTools, digest, windowDays, now);
    const myOverlaps = overlapsByPlugin.get(plugin.id) || [];
    const scored = scorePlugin({
      plugin, tools: pluginTools, usage, market: marketInfo, alternatives: marketInfo.alternatives,
      overlaps: myOverlaps, usageAvailable: usage.available, now,
    });
    const previousTotal = previousById.has(plugin.id) ? previousById.get(plugin.id) : null;
    const metrics = buildMetrics(plugin, pluginTools, now);
    const report = {
      id: plugin.id,
      name: plugin.name,
      kind: 'plugin',
      title: plugin.title || plugin.name,
      scope: plugin.source,
      source: plugin.source,
      version: plugin.version,
      enabled: plugin.enabled,
      official: !!plugin.official,
      license: plugin.license,
      author: plugin.author,
      keywords: plugin.keywords || [],
      description: plugin.description || '',
      path: plugin.dir,
      dir: plugin.dir,
      mtime: plugin.mtime,
      coverage: plugin.error ? 'partial' : 'full',
      error: plugin.error || null,
      rows: plugin.rows || [],
      presetIds: plugin.presetIds || [],
      metrics,
      usage,
      market: marketInfo,
      overlaps: myOverlaps,
      score: {
        total: scored.total, grade: scored.grade, letter: scored.letter, tier: scored.tier, rank: scored.rank,
        confidence: scored.confidence,
        delta: previousTotal != null ? round1(scored.total - previousTotal) : null,
        dimensions: scored.dimensions,
      },
      verdict: scored.verdict,
      findings: scored.findings,
      suggestions: scored.suggestions,
      summary: scored.summary,
    };
    const hints = { keywords: plugin.keywords || [], category: entry?.category || null };
    report.classification = classifyPlugin(report, hints);
    reports.push(report);
  }

  // -------------------------------------------------------------- overlays
  const list = reports;
  const counts = { enabled: 0, disabled: 0 };
  for (const report of list) counts[report.enabled ? 'enabled' : 'disabled'] += 1;
  const gradeCounts = {};
  const gradeCodes = {};
  let scoreSum = 0;
  let tokenSum = 0;
  let heavyCount = 0;
  let idleCount = 0;
  const breakdown = { tools: 0, guidance: 0, preset: 0, skills: 0 };
  for (const report of list) {
    gradeCounts[report.score.letter] = (gradeCounts[report.score.letter] || 0) + 1;
    gradeCodes[report.score.grade] = (gradeCodes[report.score.grade] || 0) + 1;
    scoreSum += report.score.total;
    if (report.enabled) {
      const m = report.metrics;
      tokenSum += m.contextTokens;
      breakdown.tools += m.toolTokens;
      breakdown.guidance += m.guidanceTokens;
      breakdown.preset += m.presetTokens || 0;
      breakdown.skills += m.skillTokens;
      const ctxDim = report.score.dimensions.find((dim) => dim.id === 'context');
      const resDim = report.score.dimensions.find((dim) => dim.id === 'resource');
      if ((ctxDim.applicable && ctxDim.score < ctxDim.max * 0.5) || (resDim.applicable && resDim.score < resDim.max * 0.5)) heavyCount += 1;
      if (report.usage.sufficient && report.usage.calls === 0) idleCount += 1;
    }
  }
  const avgScore = list.length > 0 ? round1(scoreSum / list.length) : 0;

  const quickWins = [];
  for (const report of list) {
    for (const suggestion of report.suggestions || []) {
      quickWins.push({
        id: report.id,
        name: report.name,
        actionId: suggestion.id,
        title: suggestion.title,
        gain: round1(suggestion.deduction || 1),
      });
    }
  }
  quickWins.sort((a, b) => b.gain - a.gain || a.name.localeCompare(b.name));

  const prev = previous && Number(previous.avgScore) >= 0 && previous.rubricVersion === RUBRIC_VERSION
    ? { generatedAt: previous.generatedAt || null, avgScore: round1(previous.avgScore) }
    : null;
  const deltaAvg = prev ? round1(avgScore - prev.avgScore) : null;

  let trend;
  if (!prev) trend = { generatedAt: now, previousGeneratedAt: null, avgDelta: null, itemsChanged: null };
  else {
    let sum = 0; let counted = 0; let changed = 0;
    for (const report of list) {
      if (report.score.delta == null || !Number.isFinite(Number(report.score.delta))) continue;
      sum += Number(report.score.delta); counted += 1;
      if (Number(report.score.delta) !== 0) changed += 1;
    }
    trend = {
      generatedAt: now,
      previousGeneratedAt: prev.generatedAt,
      avgDelta: counted > 0 ? round1(sum / counted) : deltaAvg,
      itemsChanged: counted > 0 ? changed : 0,
    };
  }

  const issues = {
    secrets: list.filter((report) => report.findings.some((finding) => finding.id === 'plugin.gov.secrets')).map((report) => ({ id: report.id, name: report.name })),
    superseded: list.filter((report) => report.market.supersededBy).map((report) => ({ id: report.id, name: report.name, by: report.market.supersededBy })),
    updates: list.filter((report) => report.market.updateAvailable).map((report) => ({ id: report.id, name: report.name, current: report.version, latest: report.market.latestVersion })),
    errors: list.filter((report) => report.error).map((report) => ({ id: report.id, name: report.name, error: report.error })),
  };

  return {
    surface: 'plugins',
    generatedAt: now,
    rubricVersion: RUBRIC_VERSION,
    windowDays: Number(windowDays) || 30,
    sessionsScanned: Number(digest?.sessionsScanned) || 0,
    usageAvailable: digest?.available === true,
    runtimeToolsAvailable: runtimeAvailable,
    runtimeToolsCount: tools.length,
    unassignedTools: assigned.unassigned.map((tool) => tool.name),
    profileDir: discovery?.profileDir || null,
    roots: discovery?.profileDir ? [discovery.profileDir] : [],
    taxonomy: pluginTaxonomyCatalog(),
    market: {
      available: marketAvailable,
      fetchedAt: market?.fetchedAt || null,
      sources: market?.sources || [],
    },
    totals: {
      plugins: list.length,
      enabled: counts.enabled,
      disabled: counts.disabled,
      avgScore,
      grades: gradeCounts,
      gradeCodes,
      residentTokens: tokenSum,
      tokenBreakdown: breakdown,
      heavy: heavyCount,
      idle: idleCount,
      byRole: countAxis(list, 'role'),
      byKind: countAxis(list, 'kind'),
      byScope: countAxis(list, 'scope'),
      marketAvailable,
    },
    previous: prev,
    deltaAvg,
    trend,
    subjects: list,
    overlaps: overlaps.filter((pair) => pair.score >= 0.4).slice(0, 40),
    quickWins: quickWins.slice(0, 8),
    issues,
  };
}

/** Compact list for agent tools (scan/report text output). */
export function summarizePortfolio(portfolio) {
  if (!portfolio) return null;
  return {
    surface: 'plugins',
    generatedAt: portfolio.generatedAt,
    windowDays: portfolio.windowDays,
    usageAvailable: portfolio.usageAvailable,
    runtimeToolsAvailable: portfolio.runtimeToolsAvailable,
    totals: portfolio.totals,
    market: portfolio.market,
    deltaAvg: portfolio.deltaAvg,
    top: (portfolio.subjects || [])
      .slice()
      .sort((a, b) => a.score.total - b.score.total || a.name.localeCompare(b.name))
      .slice(0, 12)
      .map((report) => ({
        id: report.id, name: report.name, version: report.version, enabled: report.enabled,
        total: report.score.total, grade: report.score.grade, verdict: report.verdict,
        tokens: report.metrics.contextTokens, calls: report.usage.calls,
        update: report.market.updateAvailable || null, supersededBy: report.market.supersededBy,
      })),
  };
}

export const __internals = Object.freeze({ computeOverlaps, countAxis });
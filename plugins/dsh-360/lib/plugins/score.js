/**
 * Plugin-surface scoring: six dimensions (useful 20 / context 25 / resource 20 /
 * alternatives 15 / governance 10 / hygiene 10). Pure: never reads the disk.
 * Dimension N/A rules:
 *   - context / resource: N/A while the plugin is disabled (current cost is zero)
 *   - useful.use.evidence: N/A without an observable surface or enough sessions
 *   - alternatives: N/A when no market index was reachable
 * The total re-normalises over whichever dimensions are applicable.
 */
import { estimateTokens, round1, sharedOverlapTerms } from '../util.js';
import { gradeFor } from '../grade.js';
import { toolTokenCost } from './collect.js';

export const RUBRIC_VERSION = '1.0';
const DAY_MS = 86_400_000;

export const DIMENSIONS = [
  { id: 'useful', label: '实用与使用', max: 20, blurb: '是否启用、能提供什么能力、窗口内有没有被用到、是否已被取代或与已装插件重叠' },
  { id: 'context', label: '上下文占用', max: 25, blurb: 'agent 工具 schema、工具引导/preset 前缀、技能目录描述占用的模型上下文' },
  { id: 'resource', label: '设备资源', max: 20, blurb: '定时器/监听/网络、子进程、依赖、代码体积、常驻服务（静态代理，不是运行时采样）' },
  { id: 'alternatives', label: '市场替代与更新', max: 15, blurb: '市场索引是否收录、是否有更新、是否被取代、是否有更受采用的同类候选' },
  { id: 'governance', label: '边界与治理', max: 10, blurb: '透明度（描述/README/许可证/仓库）、密钥泄漏、eval/子进程等风险信号' },
  { id: 'hygiene', label: '维护卫生', max: 10, blurb: '安装形态、测试、包内备份残留、manifest 完整度' },
];

const SECRET_RE = /sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----/g;

function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }

function item(id, label, score, max, detail, extra = {}) {
  return {
    id,
    label,
    score: Math.round(clamp(score, 0, max) * 10) / 10,
    max,
    applicable: extra.applicable !== false,
    detail,
    ...(extra.evidence ? { evidence: extra.evidence } : {}),
  };
}

function band(value, thresholds) {
  // thresholds: [[maxExclusiveOrInclusive, score], ...] descending cut points
  for (const [limit, score] of thresholds) {
    if (value <= limit) return score;
  }
  return thresholds[thresholds.length - 1][1];
}

/** Build the measured metrics block for one plugin. */
export function buildMetrics(plugin, runtimeTools = [], now = Date.now()) {
  const s = plugin.static || null;
  const toolCosts = runtimeTools.map((tool) => toolTokenCost(tool));
  const toolSchemaTokens = toolCosts.reduce((sum, cost) => sum + cost.schemaTokens, 0);
  const guidanceTokens = toolCosts.reduce((sum, cost) => sum + cost.guidanceTokens, 0);
  const runtimeToolCount = runtimeTools.length;
  const staticToolNames = s?.toolNames || [];
  const estimatedToolCount = staticToolNames.length || Math.min(s?.toolRegistrations || 0, 24);
  const toolCount = runtimeToolCount || estimatedToolCount;
  const toolTokensEstimated = runtimeToolCount === 0 && estimatedToolCount > 0;
  const schemaTokens = runtimeToolCount > 0 ? toolSchemaTokens : estimatedToolCount * 200;
  const presetPromptChars = s?.presetPromptChars || 0;
  const presetTokens = Math.round(estimateTokens('x'.repeat(presetPromptChars)));
  const skills = Array.isArray(s?.skills) ? s.skills : [];
  const skillTokens = skills.reduce((sum, skill) => sum + estimateTokens(skill.description || '') + 12, 0);
  const enabled = plugin.enabled === true;
  const exposureDays = Number.isFinite(plugin.mtime) ? Math.max(0, Math.round((now - plugin.mtime) / DAY_MS)) : null;
  return {
    enabled,
    toolCount,
    toolNames: runtimeTools.length ? runtimeTools.map((tool) => tool.name) : staticToolNames,
    toolTokens: schemaTokens,
    toolTokensEstimated,
    guidanceTokens,
    presetTokens,
    promptTokens: guidanceTokens + presetTokens,
    skillCount: skills.length,
    skillTokens,
    contextTokens: schemaTokens + guidanceTokens + presetTokens + skillTokens,
    hostIntervals: s?.hostIntervals || 0,
    clientIntervals: s?.clientIntervals || 0,
    timeouts: s?.timeouts || 0,
    watchers: s?.watchers || 0,
    childProcesses: s?.childProcesses || 0,
    networkCalls: s?.networkCalls || 0,
    servers: s?.servers || 0,
    routes: s?.routeRegistrations || 0,
    dependencies: s?.dependencies?.length || 0,
    heavyDeps: s?.heavyDeps || [],
    codeBytes: s?.codeBytes || 0,
    clientBytes: s?.clientBytes || 0,
    totalBytes: (s?.codeBytes || 0) + (s?.clientBytes || 0),
    backupFiles: s?.backups || 0,
    evalCalls: s?.evalCalls || 0,
    secrets: s?.secrets || 0,
    promptHints: s?.promptHints || 0,
    presetPromptChars,
    presetRows: s?.presetRows || 0,
    rows: plugin.totalRows || 0,
    hasClient: !!s?.hasClient,
    hasHostCode: (s?.codeBytes || 0) > 0,
    onlyClientCode: !!s?.onlyClientCode,
    hasTests: !!s?.hasTests,
    hasReadme: !!s?.hasReadme,
    truncated: !!s?.truncated,
    exposureDays,
    source: plugin.source,
    installKind: plugin.source === 'local-link' ? 'local-link' : plugin.source === 'official-builtin' ? 'official' : plugin.source === 'profile' ? 'registry' : 'other',
  };
}

function configSecrets(plugin) {
  const text = plugin.static?.configText || '';
  const m = text.match(SECRET_RE);
  return m ? m.length : 0;
}

/**
 * Score one plugin.
 * @param {{plugin:object, tools?:object[], usage?:object, market?:object, alternatives?:object[], overlaps?:object[], usageAvailable?:boolean, now?:number}} input
 */
export function scorePlugin(input) {
  const { plugin, tools = [], usage = {}, market = {}, alternatives = [], overlaps = [], usageAvailable = false, now = Date.now() } = input;
  const m = buildMetrics(plugin, tools, now);
  const enabled = m.enabled;
  const exposureDays = m.exposureDays ?? 0;
  const items = { useful: [], context: [], resource: [], alternatives: [], governance: [], hygiene: [] };
  const findings = [];
  const suggestions = [];

  const overlapMax = overlaps.reduce((max, o) => Math.max(max, Number(o.score) || 0), 0);
  const overlapWith = overlaps.slice().sort((a, b) => (b.score || 0) - (a.score || 0))[0] || null;
  const supersededBy = market.supersededBy || null;
  const topAlternative = alternatives[0] || null;
  const strongAlternative = alternatives.find((alt) => alt.outranksByAdoption && alt.similarity >= 0.45) || null;
  const outrankingAlternative = alternatives.find((alt) => alt.outranksByAdoption && alt.similarity >= 0.4) || null;
  const configSecretCount = configSecrets(plugin);

  // ============================================================ useful (20)
  items.useful.push(item('use.enabled', '启用状态', enabled ? 4 : 0, 4,
    enabled ? '已启用' : (plugin.bundleSelected === false ? '未加入 profile bundles' : 'bundle 已安装但当前行被停用'))) ;
  let capabilityScore;
  let capabilityDetail;
  if (plugin.error) { capabilityScore = 1; capabilityDetail = '包信息不可读，无法确认提供的能力'; }
  else if (m.toolCount > 0) { capabilityScore = 5; capabilityDetail = `注册 ${m.toolCount} 个 agent 工具${m.toolTokensEstimated ? '（静态估算）' : ''}`; }
  else if (plugin.presetIds?.length) { capabilityScore = 5; capabilityDetail = `提供 ${plugin.presetIds.length} 个 agent preset（${plugin.presetIds.join('、')}）`; }
  else if (m.skillCount > 0) { capabilityScore = 4; capabilityDetail = `随包提供 ${m.skillCount} 个技能`; }
  else if (m.hasClient && m.hasHostCode) { capabilityScore = 4; capabilityDetail = '带客户端界面与宿主服务（无 agent 工具）'; }
  else if (m.hasClient) { capabilityScore = 3; capabilityDetail = '仅客户端界面'; }
  else if (m.hasHostCode || m.rows > 0) { capabilityScore = 3; capabilityDetail = `宿主插件（${m.rows} 行 loader 配置）`; }
  else { capabilityScore = 2; capabilityDetail = '仅配置补丁'; }
  items.useful.push(item('use.capability', '能力价值', capabilityScore, 5, capabilityDetail));

  // use.evidence
  let evidenceItem;
  if (!enabled) {
    evidenceItem = item('use.evidence', '使用证据', 0, 7, '未启用，不计使用证据', { applicable: false });
  } else if (!usage.observable) {
    evidenceItem = item('use.evidence', '使用证据', 0, 7, '没有可从会话日志观测的入口（无 agent 工具 / preset / 技能）', { applicable: false });
  } else if (!usageAvailable) {
    evidenceItem = item('use.evidence', '使用证据', 0, 7, '会话日志不可用，无法衡量使用', { applicable: false });
  } else if (!usage.sufficient) {
    evidenceItem = item('use.evidence', '使用证据', 0, 7, `样本不足（窗口内 ${usage.sessionsScanned || 0} 个会话、${usage.spanDays ?? 0} 天），暂不评分`, { applicable: false });
  } else {
    const calls = usage.calls || 0;
    const score = calls >= 5 ? 7 : calls >= 1 ? 6 : (exposureDays > 0 && exposureDays < 14 ? 4 : 1);
    const detail = calls > 0
      ? `窗口内调用 ${calls} 次${usage.errors ? `（报错 ${usage.errors} 次）` : ''}${usage.presetSessions ? `，preset 会话 ${usage.presetSessions} 个` : ''}`
      : `窗口内 0 次调用（已安装/更新约 ${exposureDays} 天）`;
    evidenceItem = item('use.evidence', '使用证据', score, 7, detail);
  }
  items.useful.push(evidenceItem);

  let redundancyScore = 4;
  let redundancyDetail = '未发现与已装插件的高相似重叠';
  if (supersededBy) {
    redundancyScore = 0;
    redundancyDetail = `市场说明已被 ${supersededBy}${market.supersededMinVersion ? ` ≥ ${market.supersededMinVersion}` : ''} 取代`;
  } else if (overlapWith && overlapMax >= 0.75) {
    redundancyScore = 1;
    redundancyDetail = `与 ${overlapWith.name} 描述/关键词高度重叠（${overlapMax.toFixed(2)}）`;
  } else if (overlapWith && overlapMax >= 0.55) {
    redundancyScore = 2;
    redundancyDetail = `与 ${overlapWith.name} 存在功能重叠（${overlapMax.toFixed(2)}）`;
  }
  items.useful.push(item('use.redundancy', '取代与重叠', redundancyScore, 4, redundancyDetail));

  // =========================================================== context (25)
  if (!enabled) {
    const naNote = `未启用，当前不占上下文；启用后预计 ${m.contextTokens} tokens`;
    items.context.push(item('ctx.tools', '工具 schema', 0, 12, naNote, { applicable: false }));
    items.context.push(item('ctx.prompt', '引导与前缀', 0, 8, naNote, { applicable: false }));
    items.context.push(item('ctx.skills', '技能目录', 0, 5, naNote, { applicable: false }));
  } else {
    const toolScore = band(m.toolTokens, [[200, 12], [600, 11], [1200, 9], [2000, 6], [3000, 3], [Infinity, 1]]);
    items.context.push(item('ctx.tools', '工具 schema', toolScore, 12,
      m.toolCount === 0 ? '没有 agent 工具，不占工具 schema'
        : `${m.toolCount} 个工具 ≈ ${m.toolTokens} tokens${m.toolTokensEstimated ? '（按 200 tokens/工具静态估算，运行时工具表不可用）' : '（名称+描述+参数）'}`,
      { evidence: { excerpt: (m.toolNames || []).slice(0, 12).join(', ') } }));
    const promptScore = band(m.promptTokens, [[100, 8], [400, 7], [1000, 5], [2000, 3], [Infinity, 1]]);
    items.context.push(item('ctx.prompt', '引导与前缀', promptScore, 8,
      `工具 guidance ${m.guidanceTokens} tokens + preset 前缀 ${m.presetPromptChars} 字 ≈ ${estimateTokens('x'.repeat(m.presetPromptChars))} tokens，合计 ${m.promptTokens} tokens`));
    const skillScore = m.skillCount === 0 ? 5 : band(m.skillTokens, [[100, 5], [300, 4], [600, 2], [Infinity, 1]]);
    items.context.push(item('ctx.skills', '技能目录', skillScore, 5,
      m.skillCount === 0 ? '没有随包技能' : `${m.skillCount} 个技能描述 ≈ ${m.skillTokens} tokens`));
  }

  // ========================================================== resource (20)
  if (!enabled) {
    const naNote = '未启用，当前不产生设备开销（指标为静态代理）';
    for (const def of [['res.runtime', '定时器与监听', 6], ['res.processes', '子进程', 3], ['res.deps', '依赖', 3], ['res.size', '代码体积', 5], ['res.services', '常驻服务', 3]]) {
      items.resource.push(item(def[0], def[1], 0, def[2], naNote, { applicable: false }));
    }
  } else {
    const loadUnits = m.hostIntervals + m.clientIntervals * 0.5 + m.watchers * 2 + Math.min(m.timeouts, 30) * 0.1 + Math.min(m.networkCalls, 30) * 0.05;
    const runtimeScore = band(loadUnits, [[0, 6], [1, 5], [3, 4], [6, 2.5], [12, 1.5], [Infinity, 0.5]]);
    items.resource.push(item('res.runtime', '定时器与监听', runtimeScore, 6,
      `setInterval ${m.hostIntervals}（宿主）/${m.clientIntervals}（客户端）· fs.watch ${m.watchers} · setTimeout ${m.timeouts} · 网络调用 ${m.networkCalls}`));
    const processScore = band(m.childProcesses, [[0, 3], [2, 2], [5, 1], [Infinity, 0]]);
    items.resource.push(item('res.processes', '子进程', processScore, 3, `child_process/spawn/exec 出现 ${m.childProcesses} 次`));
    let depsScore = 3;
    if (m.heavyDeps.length > 0) depsScore = 0.5;
    else if (m.dependencies === 0) depsScore = 3;
    else if (m.dependencies <= 3) depsScore = 2.5;
    else if (m.dependencies <= 8) depsScore = 1.5;
    else depsScore = 0.5;
    items.resource.push(item('res.deps', '依赖', depsScore, 3,
      m.heavyDeps.length > 0 ? `含重型依赖：${m.heavyDeps.join(', ')}` : `运行时依赖 ${m.dependencies} 个`));
    const sizeScore = band(m.totalBytes, [[100 * 1024, 5], [300 * 1024, 4], [800 * 1024, 3], [2 * 1024 * 1024, 1.5], [Infinity, 0.5]]);
    items.resource.push(item('res.size', '代码体积', sizeScore, 5,
      `宿主 ${Math.round(m.codeBytes / 1024)} KB + 客户端 ${Math.round(m.clientBytes / 1024)} KB`));
    const serviceScore = band(m.servers + m.routes, [[0, 3], [2, 2], [5, 1], [Infinity, 0.5]]);
    items.resource.push(item('res.services', '常驻服务', serviceScore, 3,
      `HTTP server ${m.servers} 处 · 路由注册 ${m.routes} 处`));
  }

  // ====================================================== alternatives (15)
  const marketAvailable = market.available !== false;
  if (!marketAvailable) {
    for (const def of [['alt.matched', '市场收录', 3], ['alt.version', '版本更新', 4], ['alt.superseded', '取代与重叠', 4], ['alt.alternatives', '同类替代', 4]]) {
      items.alternatives.push(item(def[0], def[1], 0, def[2], '市场索引不可用（离线且无缓存）', { applicable: false }));
    }
  } else {
    const matched = !!market.matched;
    items.alternatives.push(item('alt.matched', '市场收录', matched ? 3 : 1, 3,
      matched ? `已收录于 ${market.sourceCount || 1} 个索引${market.category ? `，分类 ${market.category}` : ''}${market.downloads ? `，下载 ${market.downloads}` : ''}${market.stars ? `，星标 ${market.stars}` : ''}` : '市场索引未收录（可能是本地/私有插件）'));
    if (!matched || !plugin.version || !market.latestVersion) {
      items.alternatives.push(item('alt.version', '版本更新', 0, 4,
        matched ? '缺少可比较的版本信息' : '未收录，无法比较版本', { applicable: false }));
    } else if (market.updateAvailable) {
      items.alternatives.push(item('alt.version', '版本更新', 0, 4, `当前 ${plugin.version}，市场最新 ${market.latestVersion}`));
    } else {
      items.alternatives.push(item('alt.version', '版本更新', 4, 4,
        market.ahead ? `当前 ${plugin.version} 领先市场 ${market.latestVersion}` : `已是最新 ${plugin.version}`));
    }
    let supersededScore = 4;
    let supersededDetail = '未发现取代或高重叠关系';
    if (supersededBy) { supersededScore = 0; supersededDetail = `市场标注已被 ${supersededBy} 取代`; }
    else if (overlapWith && overlapMax >= 0.75) { supersededScore = 2; supersededDetail = `与已装 ${overlapWith.name} 高度重叠（${overlapMax.toFixed(2)}）`; }
    items.alternatives.push(item('alt.superseded', '取代与重叠', supersededScore, 4, supersededDetail));
    let altScore = 4;
    let altDetail = '市场未发现更受采用的同类候选';
    if (strongAlternative) { altScore = 1; altDetail = `候选 ${strongAlternative.name} 功能相近（相似度 ${strongAlternative.similarity}）且采用度更高（下载 ${strongAlternative.downloads} / 星标 ${strongAlternative.stars}）`; }
    else if (outrankingAlternative) { altScore = 2; altDetail = `候选 ${outrankingAlternative.name} 采用度更高（下载 ${outrankingAlternative.downloads} / 星标 ${outrankingAlternative.stars}，相似度 ${outrankingAlternative.similarity}），可进一步评估`; }
    else if (alternatives.length > 0) { altScore = 3; altDetail = `发现 ${alternatives.length} 个相似候选（${alternatives.map((alt) => alt.name).join('、')}），采用度未明显更高`; }
    items.alternatives.push(item('alt.alternatives', '同类替代', altScore, 4, altDetail));
  }

  // ======================================================== governance (10)
  const transparencyBits = [
    [String(plugin.description || '').length >= 20, '描述'],
    [m.hasReadme, 'README'],
    [!!plugin.license, '许可证'],
    [!!(plugin.repository || plugin.homepage), '仓库'],
  ];
  const transparencyScore = transparencyBits.filter(([ok]) => ok).length;
  items.governance.push(item('gov.transparency', '透明度', transparencyScore, 4,
    transparencyBits.map(([ok, label]) => `${label}${ok ? '✓' : '✗'}`).join(' · ')));
  const totalSecrets = (m.secrets || 0) + configSecretCount;
  items.governance.push(item('gov.secrets', '密钥泄漏', totalSecrets > 0 ? 0 : 3, 3,
    totalSecrets > 0 ? `代码/配置中发现 ${totalSecrets} 处疑似密钥/私钥字面量` : '未发现疑似密钥或私钥字面量'));
  let codeScore = 3;
  const codeRisks = [];
  if (m.evalCalls > 0) { codeScore -= 2; codeRisks.push(`eval/new Function ${m.evalCalls} 处`); }
  if (m.childProcesses > 8) { codeScore -= 1; codeRisks.push(`子进程调用 ${m.childProcesses} 处`); }
  items.governance.push(item('gov.code', '动态执行风险', Math.max(0, codeScore), 3,
    codeRisks.length ? codeRisks.join(' · ') : '未发现 eval/new Function 等动态执行信号'));

  // =========================================================== hygiene (10)
  const installScore = m.installKind === 'registry' || m.installKind === 'official' ? 4 : 2;
  items.hygiene.push(item('hyg.install', '安装形态', installScore, 4,
    m.installKind === 'registry' ? 'profile 依赖安装（registry 包）'
      : m.installKind === 'official' ? '随 DSH 官方内置'
        : m.installKind === 'local-link' ? 'link:/file: 本地链接安装（更新随本地目录，不走市场分发）' : '来源不明'));
  const hasCode = m.hasHostCode || m.hasClient;
  if (!hasCode) {
    items.hygiene.push(item('hyg.tests', '测试', 0, 2, '纯配置/预设包，没有可测代码', { applicable: false }));
  } else {
    items.hygiene.push(item('hyg.tests', '测试', m.hasTests ? 2 : 0, 2, m.hasTests ? '包含测试目录或 test 脚本' : '未发现测试目录/test 脚本'));
  }
  const backupScore = m.backupFiles === 0 ? 2 : m.backupFiles <= 3 ? 1 : 0;
  items.hygiene.push(item('hyg.clean', '包内卫生', backupScore, 2,
    m.backupFiles === 0 ? '未发现 .bak/.old 备份残留' : `包内残留 ${m.backupFiles} 个 .bak/.old 备份文件`));
  const manifestBits = [!!plugin.version, String(plugin.description || '').trim().length > 0, !!(plugin.license || (plugin.keywords || []).length || plugin.marketInfo)];
  items.hygiene.push(item('hyg.manifest', 'manifest 完整度', manifestBits.filter(Boolean).length * 2 / 3, 2,
    `version ${plugin.version || '无'} · description ${plugin.description ? '有' : '无'} · license/keywords/market ${plugin.license || (plugin.keywords || []).length || plugin.marketInfo ? '有' : '无'}`));

  // ---------------------------------------------------------- dimension roll-up
  const dimensions = DIMENSIONS.map((dim) => {
    const list = items[dim.id];
    const applicable = list.some((entry) => entry.applicable);
    if (!applicable) {
      return { id: dim.id, label: dim.label, score: 0, max: dim.max, applicable: false, detail: list[0]?.detail || '不评分', items: list };
    }
    const scored = list.filter((entry) => entry.applicable);
    const earned = scored.reduce((sum, entry) => sum + entry.score, 0);
    const possible = scored.reduce((sum, entry) => sum + entry.max, 0);
    const scaled = possible > 0 ? (earned / possible) * dim.max : 0;
    return { id: dim.id, label: dim.label, score: round1(scaled), max: dim.max, applicable: true, items: list };
  });

  const applicableDims = dimensions.filter((dim) => dim.applicable);
  const earnedTotal = applicableDims.reduce((sum, dim) => sum + dim.score, 0);
  const possibleTotal = applicableDims.reduce((sum, dim) => sum + dim.max, 0);
  const total = possibleTotal > 0 ? round1((earnedTotal / possibleTotal) * 100) : 0;
  const grade = gradeFor(total);

  // --------------------------------------------------------------- confidence
  let confidence = 0.85;
  if (m.toolTokensEstimated) confidence -= 0.15;
  if (!marketAvailable) confidence -= 0.15;
  if (!usageAvailable) confidence -= 0.1;
  if (plugin.error) confidence -= 0.3;
  confidence = Math.max(0.2, Math.min(0.95, round1(confidence)));

  // ---------------------------------------------------------------- findings
  const texts = {
    'use.enabled': ['插件当前未启用', '若不再使用，从 profile 依赖与 bundles 中移除；若只是临时停用，保留即可。'],
    'use.evidence': ['窗口内没有使用证据', '确认是否真的需要该插件；若仍需保留，可在实际任务中使用它的工具或 preset，下个体检窗口再看。'],
    'use.redundancy': ['与已装插件功能重叠或被取代', '考虑停用/卸载被取代或重叠的插件，只保留一个主力。'],
    'ctx.tools': ['agent 工具定义占用上下文偏多', '评估是否有工具长期不用；插件侧可缩小工具描述/schema，或停用该插件。'],
    'ctx.prompt': ['工具引导或 preset 前缀占用上下文偏多', '精简 guidance/preset 前缀文本，避免把所有规则塞进常驻前缀。'],
    'ctx.skills': ['技能目录描述占用上下文偏多', '精简随包技能的 description。'],
    'res.runtime': ['定时器/监听/网络活动偏多', '检查是否每次启动都常驻轮询；可调大间隔或改为按需触发。'],
    'res.processes': ['子进程调用偏多', '确认子进程只在需要时启动，避免常驻/重复拉起。'],
    'res.deps': ['依赖偏多或含重型依赖', '评估重型依赖（模型/浏览器/图像/数据库引擎）是否必要；可改为按需安装或复用系统能力。'],
    'res.size': ['代码体积偏大', '检查是否包含构建产物或未使用的面板资源。'],
    'res.services': ['常驻服务/路由偏多', '合并路由或改为惰性注册，减少启动开销。'],
    'alt.matched': ['市场索引未收录', '若这是可分发插件，考虑上架市场；私人插件可忽略此项。'],
    'alt.version': ['市场存在更新版本', '优先更新到市场最新版本后再评估。'],
    'alt.superseded': ['已被取代或与已装插件高度重叠', '优先切换到取代者，或停用重叠插件中的较弱一方。'],
    'alt.alternatives': ['市场发现相似候选', '对比候选的功能与装机量，确认是否值得替换；该项只是候选提示，不构成结论。'],
    'gov.transparency': ['描述/README/许可证/仓库信息不全', '补充 description、README、license 与仓库地址，便于审计与协作。'],
    'gov.secrets': ['发现疑似密钥或私钥字面量', '立即移除并轮换密钥；不要把密钥写进代码或 profile patch。'],
    'gov.code': ['存在 eval/Function 或大量子进程调用', '审查这些代码路径是否处理不可信输入。'],
    'hyg.install': ['本地链接安装，未走市场分发', '若已是稳定版本，改为从市场/registry 安装；本地开发可保留。'],
    'hyg.tests': ['未发现测试', '补充至少一条可运行的验证脚本。'],
    'hyg.clean': ['包内残留备份文件', '清理 .bak/.old 文件，保持包目录干净。'],
    'hyg.manifest': ['manifest 信息不完整', '补齐 version / description / license 或 keywords。'],
  };
  const severityFor = (itemId, score, max, entry) => {
    if (itemId === 'gov.secrets' && score === 0) return 'critical';
    if (itemId === 'use.redundancy' && supersededBy) return 'critical';
    if (itemId === 'alt.superseded' && supersededBy) return 'critical';
    if (itemId === 'alt.version' && market.updateAvailable) return 'major';
    if (itemId === 'use.enabled') return 'info';
    if (itemId === 'alt.matched' && !market.matched) return 'info';
    if (itemId === 'hyg.clean' || itemId === 'hyg.manifest' || itemId === 'hyg.install') return entry && score === 0 ? 'minor' : 'info';
    if (itemId === 'use.capability' && plugin.error) return 'critical';
    if (score <= max * 0.5) return 'major';
    return 'minor';
  };
  for (const dim of dimensions) {
    if (!dim.applicable) continue;
    for (const entry of dim.items) {
      if (!entry.applicable || entry.score >= entry.max - 0.05) continue;
      const deduction = entry.max - entry.score;
      if (deduction < 0.5) continue;
      const spec = texts[entry.id] || [entry.label + ' 扣分', '按详情优化。'];
      const isEnabledDeduction = entry.id !== 'use.enabled' && entry.id !== 'alt.matched';
      if (!isEnabledDeduction && deduction < 1) continue;
      const finding = {
        id: 'plugin.' + entry.id,
        dimension: dim.id,
        severity: severityFor(entry.id, entry.score, entry.max, entry),
        title: spec[0],
        detail: `${entry.detail}（${entry.score}/${entry.max} 分）`,
        evidence: entry.evidence || { excerpt: entry.detail },
        suggestion: spec[1],
        actionIds: [],
      };
      findings.push(finding);
      suggestions.push({
        id: 'suggest.' + entry.id,
        kind: 'manual',
        title: spec[0],
        detail: spec[1],
        deduction: round1(deduction),
        findingId: finding.id,
      });
    }
  }
  // extra high-signal findings that do not map 1:1 to an item
  if (strongAlternative && !supersededBy) {
    const detail = `市场候选 ${strongAlternative.name} 与当前插件相似度 ${strongAlternative.similarity}，下载 ${strongAlternative.downloads} / 星标 ${strongAlternative.stars}，明显高于当前插件。`;
    findings.push({
      id: 'plugin.alt.strong-candidate', dimension: 'alternatives', severity: 'major',
      title: '发现更受采用的同类候选', detail,
      evidence: { excerpt: strongAlternative.description || strongAlternative.title || strongAlternative.name },
      suggestion: `评估迁移到 ${strongAlternative.name}；若功能确实覆盖当前插件，可停用当前插件。`, actionIds: [],
    });
  }
  if (market.updateAvailable) {
    findings.push({
      id: 'plugin.alt.update-available', dimension: 'alternatives', severity: 'major',
      title: '市场存在更新版本',
      detail: `当前 ${plugin.version}，市场最新 ${market.latestVersion}${market.latestTimestamp ? `（发布于 ${new Date(market.latestTimestamp * 1000).toISOString().slice(0, 10)}）` : ''}。`,
      evidence: { excerpt: `${plugin.version} → ${market.latestVersion}` },
      suggestion: '在插件中心更新到最新版本后再评估。', actionIds: [],
    });
  }
  const SEVERITY_RANK = { critical: 0, major: 1, minor: 2, info: 3 };
  findings.sort((a, b) => (SEVERITY_RANK[a.severity] ?? 9) - (SEVERITY_RANK[b.severity] ?? 9));

  // ------------------------------------------------------------------ verdict
  const ctxDim = dimensions.find((dim) => dim.id === 'context');
  const resDim = dimensions.find((dim) => dim.id === 'resource');
  const heavy = (ctxDim.applicable && ctxDim.score < ctxDim.max * 0.5)
    || (resDim.applicable && resDim.score < resDim.max * 0.5);
  const idle = enabled && usage.observable && usage.sufficient && (usage.calls || 0) === 0 && exposureDays >= 14;
  let verdict;
  if (!enabled) {
    const extra = supersededBy ? `；市场说明已被 ${supersededBy} 取代` : market.updateAvailable ? `；市场已有 ${market.latestVersion}` : '';
    verdict = { code: 'remove', label: '卸载', reason: `当前未启用${extra}。` };
  } else if (supersededBy) {
    verdict = { code: 'replace', label: '替换', reason: `市场说明已被 ${supersededBy}${market.supersededMinVersion ? ` ≥ ${market.supersededMinVersion}` : ''} 取代。` };
  } else if (strongAlternative) {
    verdict = { code: 'replace', label: '替换', reason: `市场候选 ${strongAlternative.name} 更受采用且功能相近（相似度 ${strongAlternative.similarity}）。` };
  } else if (market.updateAvailable) {
    verdict = { code: 'update', label: '更新', reason: `市场最新 ${market.latestVersion}，当前 ${plugin.version}。` };
  } else if (heavy) {
    const why = ctxDim.applicable && ctxDim.score < ctxDim.max * 0.5 ? `上下文维度 ${ctxDim.score}/${ctxDim.max}` : `资源维度 ${resDim.score}/${resDim.max}`;
    verdict = { code: 'trim', label: '精简', reason: `${why} 偏低${overlapWith && overlapMax >= 0.55 ? `，且与 ${overlapWith.name} 重叠 ${overlapMax.toFixed(2)}` : ''}。` };
  } else if (idle) {
    verdict = { code: 'remove', label: '卸载', reason: `样本充分（${usage.sessionsScanned} 个会话）但窗口内 0 次调用，已安装约 ${exposureDays} 天。` };
  } else if (total < 70) {
    verdict = { code: 'watch', label: '观察', reason: `总分 ${total}，存在待改进项但不足以直接替换或卸载。` };
  } else {
    verdict = { code: 'keep', label: '保留', reason: `总分 ${total}，当前表现基本健康。` };
  }

  let summary;
  if (!enabled) summary = '当前未启用';
  else if (total >= 85) summary = '表现良好，建议保留';
  else if (verdict.code === 'keep') summary = '基本健康，可保留';
  else summary = verdict.reason;

  return {
    total,
    grade: grade.code,
    letter: grade.letter,
    tier: grade.tier,
    rank: grade.rank,
    confidence,
    delta: null,
    dimensions,
    items,
    findings,
    suggestions,
    verdict,
    summary,
  };
}

export const __internals = Object.freeze({ band, configSecrets });
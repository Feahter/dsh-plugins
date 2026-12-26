/**
 * Plugin-surface taxonomy: four navigation axes (role / kind / scope / state)
 * plus a plugin-specific catalog. Classification is a deterministic keyword +
 * structure heuristic; it never affects the score and always exposes evidence.
 */

export const PLUGIN_TAXONOMY_VERSION = 1;

export const PLUGIN_ROLES = [
  { id: 'voice', label: '语音交互', description: '语音输入/播报/TTS/ASR', keywords: ['voice', 'speech', 'tts', 'asr', 'dictation', 'read aloud', 'audio', 'speak', '语音', '朗读', '播报', '听写', '合成'] },
  { id: 'context', label: '上下文增强', description: '上下文/记忆/技能/检索/资源库', keywords: ['context', 'memory', 'skill', 'skills', 'prompt', 'knowledge', 'rag', 'library', 'archive', 'session', 'briefing', 'search', '上下文', '记忆', '技能', '知识', '资源库', '归档', '检索', '会话'] },
  { id: 'devtools', label: '开发工具', description: 'Git/GitHub/浏览器/终端/版本/体检', keywords: ['github', 'git', 'browser', 'terminal', 'inspector', 'developer', 'debug', 'update', 'checkup', 'health', 'audit', '360', 'browser-takeover', '开发', '浏览器', '终端', '更新', '版本', '体检', '健康', '审计'] },
  { id: 'creative', label: '内容创作', description: '小说/脑图/媒体/图片/视频', keywords: ['novel', 'canvas', 'mind', 'media', 'image', 'video', 'story', 'creative', 'music', 'design', '创作', '画布', '脑图', '图片', '视频', '小说', '媒体', '设计'] },
  { id: 'productivity', label: '效率协作', description: '任务/账本/时间线/邮件/提醒', keywords: ['task', 'todo', 'ledger', 'timeline', 'mail', 'schedule', 'calendar', 'time', 'chime', 'productivity', '任务', '待办', '账本', '时间线', '邮件', '提醒', '效率'] },
  { id: 'utility', label: '通用工具', description: '计算/图表/文档/压缩/格式', keywords: ['toolbox', 'toolkit', 'calc', 'chart', 'diagram', 'archive', 'document', 'office', 'format', 'convert', 'image', '工具', '计算', '图表', '图示', '压缩', '文档', '格式'] },
  { id: 'interface', label: '界面交互', description: '侧栏/面板/主题/标签/入口', keywords: ['panel', 'sidebar', 'ui', 'widget', 'theme', 'badge', 'label', 'entries', 'menu', '界面', '面板', '侧栏', '主题', '标签', '入口'] },
  { id: 'other', label: '其他', description: '关键词未命中任何领域', keywords: [] },
];

export const PLUGIN_KINDS = [
  { id: 'full', label: '工具+界面', description: '既注册 agent 工具也带客户端面板' },
  { id: 'toolkit', label: '工具型', description: '主要向模型注册 agent 工具' },
  { id: 'panel', label: '界面型', description: '提供侧栏面板/客户端界面' },
  { id: 'bundle', label: '组合包', description: '一个 bundle 含多条 loader 行或后台服务' },
  { id: 'preset', label: '预设包', description: 'agent preset / 纯配置补丁，无独立宿主代码' },
  { id: 'service', label: '后台服务', description: '注册路由/服务，无工具无面板' },
  { id: 'core', label: '核心框架', description: 'DSH 基础层，不参与插件评分' },
  { id: 'other', label: '其他', description: '无法判断形态' },
];

export const PLUGIN_SCOPES = [
  { id: 'builtin', label: '官方内置', description: '随 DSH 应用安装提供' },
  { id: 'profile', label: 'profile 全局', description: '安装在 profile 依赖里，对整个 profile 生效' },
  { id: 'workspace', label: '本地工作区', description: 'link:/file: 指向本地开发目录' },
  { id: 'other', label: '其他', description: '来源不明' },
];

export const PLUGIN_STATES = [
  { id: 'enabled', label: '已启用', description: '当前 bundle/row 处于启用状态' },
  { id: 'disabled', label: '已停用', description: '已安装但当前未启用' },
  { id: 'active', label: '近期在用', description: '窗口内观测到它注册的工具被调用' },
  { id: 'idle', label: '闲置', description: '样本充分但窗口内 0 次调用' },
  { id: 'unobserved', label: '未观测', description: '没有可观测工具或样本不足' },
  { id: 'update', label: '有更新', description: '市场已有更新版本' },
  { id: 'superseded', label: '已被取代', description: '市场说明或同类插件表明其能力已被合并/取代' },
  { id: 'heavy', label: '高占用', description: '上下文或设备资源占用偏高' },
  { id: 'overlap', label: '功能重叠', description: '与另一个已装插件能力高度重叠' },
  { id: 'critical', label: '严重问题', description: '存在 critical 级别发现' },
];

const ROLE_BY_ID = new Map(PLUGIN_ROLES.map((role) => [role.id, role]));
const KIND_BY_ID = new Map(PLUGIN_KINDS.map((kind) => [kind.id, kind]));
const SCOPE_BY_ID = new Map(PLUGIN_SCOPES.map((scope) => [scope.id, scope]));
const STATE_BY_ID = new Map(PLUGIN_STATES.map((state) => [state.id, state]));

function hit(text, keyword) {
  const k = String(keyword || '').toLowerCase();
  if (!k) return false;
  if (/^[a-z0-9.@_/-]+$/.test(k)) {
    const esc = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp('(^|[^a-z0-9])' + esc + '([^a-z0-9]|$)', 'i').test(text);
  }
  return text.includes(k);
}

export function classifyPluginRole({ name, title, description, keywords, category }) {
  const nameText = String([name, title].filter(Boolean).join(' ')).toLowerCase();
  const descText = String([description, Array.isArray(keywords) ? keywords.join(' ') : '', category || ''].filter(Boolean).join(' ')).toLowerCase();
  let best = null;
  for (const role of PLUGIN_ROLES) {
    let score = 0;
    const evidence = [];
    for (const kw of role.keywords) {
      const n = hit(nameText, kw) ? 3 : 0;
      const d = hit(descText, kw) ? 1 : 0;
      if (n + d > 0) {
        score += n + d;
        evidence.push(kw);
      }
    }
    if (!best || score > best.score) best = { role, score, evidence };
  }
  if (!best || best.score === 0) {
    return { id: 'other', label: '其他', confidence: 0.25, evidence: ['no-keyword-hit'] };
  }
  return {
    id: best.role.id,
    label: best.role.label,
    confidence: Math.min(0.9, 0.4 + 0.1 * best.score),
    evidence: best.evidence.slice(0, 5),
  };
}

export function classifyPluginKind({ toolCount = 0, hasClient = false, presetRows = 0, rows = 1, hasHostCode = false, hasRoutes = false }) {
  if (presetRows > 0 || (!hasHostCode && !hasClient && rows <= 1)) return KIND_BY_ID.get('preset');
  if (toolCount > 0 && hasClient) return KIND_BY_ID.get('full');
  if (toolCount > 0) return KIND_BY_ID.get('toolkit');
  if (hasClient) return KIND_BY_ID.get('panel');
  if (rows > 1) return KIND_BY_ID.get('bundle');
  if (hasRoutes) return KIND_BY_ID.get('service');
  if (hasHostCode) return KIND_BY_ID.get('service');
  return KIND_BY_ID.get('other');
}

export function pluginTaxonomyCatalog() {
  const axis = (id, label, values) => ({
    id,
    label,
    values: values.map((value) => ({ id: value.id, label: value.label, description: value.description })),
  });
  return {
    version: PLUGIN_TAXONOMY_VERSION,
    axes: [
      axis('role', '职责', PLUGIN_ROLES),
      axis('kind', '类型', PLUGIN_KINDS),
      axis('scope', '范围', PLUGIN_SCOPES),
      axis('state', '状态', PLUGIN_STATES),
    ],
  };
}

export function classifyPlugin(report, hints = {}) {
  const r = report || {};
  const role = classifyPluginRole({
    name: r.name,
    title: r.title,
    description: r.description,
    keywords: hints.keywords || [],
    category: hints.category || null,
  });
  const kind = classifyPluginKind({
    toolCount: r.metrics?.toolCount || 0,
    hasClient: !!r.metrics?.hasClient,
    presetRows: r.metrics?.presetRows || 0,
    rows: r.metrics?.rows || 1,
    hasHostCode: (r.metrics?.codeBytes || 0) > 0 && !(r.metrics?.onlyClientCode),
    hasRoutes: (r.metrics?.servers || 0) > 0 || (r.metrics?.routes || 0) > 0,
  });
  const scopeId = r.source === 'official-builtin' ? 'builtin' : r.source === 'local-link' ? 'workspace' : r.source === 'profile' ? 'profile' : 'other';
  const scope = SCOPE_BY_ID.get(scopeId) || SCOPE_BY_ID.get('other');
  const states = [];
  const addState = (id) => {
    if (!id || states.some((entry) => entry.id === id)) return;
    const value = STATE_BY_ID.get(id);
    if (value) states.push({ id: value.id, label: value.label });
  };
  addState(r.enabled ? 'enabled' : 'disabled');
  if (r.enabled) {
    if (r.usage?.observable && r.usage?.sufficient) addState((r.usage.calls || 0) > 0 ? 'active' : 'idle');
    else addState('unobserved');
  }
  if (r.market?.updateAvailable) addState('update');
  if (r.market?.supersededBy) addState('superseded');
  const dim = (id) => (r.score?.dimensions || []).find((entry) => entry.id === id);
  const ctxDim = dim('context');
  const resDim = dim('resource');
  if ((ctxDim && ctxDim.applicable !== false && ctxDim.score < 12) || (resDim && resDim.applicable !== false && resDim.score < 8)) addState('heavy');
  if ((r.findings || []).some((finding) => finding.severity === 'critical')) addState('critical');
  if ((r.overlaps || []).some((overlap) => overlap.score >= 0.6)) addState('overlap');
  const bits = [role.label, kind.label];
  if (r.version) bits.push('v' + r.version);
  if (r.enabled) {
    if (r.metrics?.toolCount) bits.push(`${r.metrics.toolCount} 个工具`);
    if (r.usage?.observable && r.usage?.sufficient) bits.push(`窗口内调用 ${r.usage.calls} 次`);
  } else bits.push('未启用');
  const summary = bits.join(' · ').slice(0, 60);
  const classification = { role, kind: { id: kind.id, label: kind.label }, scope: { id: scope.id, label: scope.label }, state: states, summary };
  classification.tags = classificationTags(classification);
  return classification;
}

export function classificationTags(classification) {
  const tags = [];
  if (classification?.role?.id) tags.push('role:' + classification.role.id);
  if (classification?.kind?.id) tags.push('kind:' + classification.kind.id);
  if (classification?.scope?.id) tags.push('scope:' + classification.scope.id);
  for (const state of classification?.state || []) if (state?.id) tags.push('state:' + state.id);
  return tags;
}

export function pluginRoleLabel(id) { return ROLE_BY_ID.get(id)?.label || id || '其他'; }
export function pluginKindLabel(id) { return KIND_BY_ID.get(id)?.label || id || '其他'; }
export function pluginScopeLabel(id) { return SCOPE_BY_ID.get(id)?.label || id || '其他'; }
export function pluginStateLabel(id) { return STATE_BY_ID.get(id)?.label || id || ''; }
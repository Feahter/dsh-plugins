/**
 * Markdown export for the plugin surface (Chinese by default).
 */

function fmtNum(n) {
  const value = Number(n) || 0;
  if (value >= 1_000_000) return (value / 1_000_000).toFixed(1) + 'M';
  if (value >= 1_000) return (value / 1_000).toFixed(1) + 'k';
  return String(value);
}

function fmtDate(ms) {
  if (!ms) return '-';
  const d = new Date(ms);
  const pad = (v) => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function esc(value) {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
}

function gradeCell(report) {
  return `${report.score.grade}（${report.score.total}）`;
}

function dimLine(report) {
  return (report.score.dimensions || []).map((dim) => {
    const score = dim.applicable === false ? 'N/A' : `${dim.score}/${dim.max}`;
    return `${dim.label} ${score}`;
  }).join(' · ');
}

function table(headers, rows) {
  const lines = [];
  lines.push('| ' + headers.join(' | ') + ' |');
  lines.push('|' + headers.map(() => '---').join('|') + '|');
  for (const row of rows) lines.push('| ' + row.map((cell) => esc(cell)).join(' | ') + ' |');
  return lines.join('\n');
}

/** Build the full Markdown report. */
export function buildPluginsReport(portfolio, options = {}) {
  if (!portfolio) return '';
  const subjects = portfolio.subjects || [];
  const enabled = subjects.filter((report) => report.enabled);
  const disabled = subjects.filter((report) => !report.enabled);
  const totals = portfolio.totals || {};
  const breakdown = totals.tokenBreakdown || {};
  const lines = [];
  const now = portfolio.generatedAt || Date.now();
  const title = options.title || '已安装插件体检报告';
  lines.push(`# ${title}`);
  lines.push('');
  lines.push('生成时间：' + fmtDate(now) + ' · 会话窗口：' + (portfolio.windowDays || 30) + ' 天（扫描 ' + (portfolio.sessionsScanned || 0) + ' 个会话） · profile：`' + (portfolio.profileDir || '-') + '`');
  lines.push('');
  lines.push(`**总览**：已安装插件 ${totals.plugins || 0} 个（启用 ${totals.enabled || 0}、停用 ${totals.disabled || 0}），平均分 ${totals.avgScore ?? 0}。启用插件常驻模型上下文约 **${fmtNum(totals.residentTokens || 0)} tokens**（工具 schema ${fmtNum(breakdown.tools)} + 引导 ${fmtNum(breakdown.guidance)} + preset 前缀 ${fmtNum(breakdown.preset)} + 技能目录 ${fmtNum(breakdown.skills)}）。上下文或资源维度低于一半的插件 ${totals.heavy || 0} 个；样本充分但窗口内 0 调用的闲置插件 ${totals.idle || 0} 个。`);
  lines.push('');
  const market = portfolio.market || {};
  const sources = market.sources || [];
  lines.push(`市场索引：${market.available ? sources.filter((s) => s.ok).map((s) => `${s.url}（${s.count} 条${s.cached ? '，缓存' : ''}${s.stale ? '，离线回退' : ''}）`).join('；') : '不可用（离线且无缓存），市场维度未评分'}`);
  lines.push('');
  if (!portfolio.runtimeToolsAvailable) {
    lines.push('> 运行时工具表不可用：工具数量与 schema token 为静态估算（按 200 tokens/工具），置信度已下调。');
    lines.push('');
  }
  // ------------------------------------------------------------ 总览表
  lines.push('## 1. 等级分布与各插件结论');
  lines.push('');
  const ordered = subjects.slice().sort((a, b) => a.score.total - b.score.total || a.name.localeCompare(b.name));
  lines.push(table(
    ['插件', '版本', '状态', '总分', '等级', '结论', '上下文 tokens', '窗口调用'],
    ordered.map((report) => [
      report.name, report.version || '-', report.enabled ? '启用' : '停用', report.score.total, report.score.grade,
      report.verdict.label, report.metrics.contextTokens, report.usage.observable ? (report.usage.sufficient ? report.usage.calls : '样本不足') : '未观测',
    ]),
  ));
  lines.push('');
  // ------------------------------------------------------- 上下文占用
  lines.push('## 2. 上下文占用（启用插件）');
  lines.push('');
  const byTokens = enabled.slice().sort((a, b) => b.metrics.contextTokens - a.metrics.contextTokens);
  const heavyTokens = byTokens.filter((report) => report.metrics.contextTokens > 0);
  if (heavyTokens.length === 0) {
    lines.push('启用插件没有登记任何 agent 工具、preset 前缀或技能描述。');
  } else {
    lines.push(table(
      ['插件', '工具数', 'schema', '引导', 'preset 前缀', '技能目录', '合计', '上下文维度'],
      heavyTokens.map((report) => [
        report.name, report.metrics.toolCount, report.metrics.toolTokens, report.metrics.guidanceTokens,
        report.metrics.presetTokens, report.metrics.skillTokens, report.metrics.contextTokens,
        dimensionScore(report, 'context'),
      ]),
    ));
    lines.push('');
    const top = byTokens[0];
    if (top && top.metrics.contextTokens > 0) {
      const share = totals.residentTokens > 0 ? Math.round((top.metrics.contextTokens / totals.residentTokens) * 100) : 0;
      lines.push(`占用最多的是 **${top.name}**（约 ${top.metrics.contextTokens} tokens，占启用插件常驻上下文的 ${share}%）。工具 schema 与长 guidance 是主要来源；` +
        '这些 token 每一轮请求都会随工具表发送，直接挤占上下文预算与注意力。');
      lines.push('');
    }
  }
  // ------------------------------------------------------- 设备资源
  lines.push('## 3. 设备资源（静态代理）');
  lines.push('');
  const resourceRows = enabled
    .map((report) => ({ report, dim: report.score.dimensions.find((d) => d.id === 'resource') }))
    .filter(({ dim }) => dim && dim.applicable && dim.score < dim.max * 0.75)
    .sort((a, b) => (a.dim.score / a.dim.max) - (b.dim.score / b.dim.max));
  if (resourceRows.length === 0) {
    lines.push('启用的插件在定时器、子进程、依赖与体积上没有明显偏高的信号。');
  } else {
    lines.push(table(
      ['插件', '资源维度', 'setInterval 宿主/客户端', 'watch', '子进程', '依赖', '体积', '主要信号'],
      resourceRows.map(({ report, dim }) => [
        report.name, `${dim.score}/${dim.max}`,
        `${report.metrics.hostIntervals}/${report.metrics.clientIntervals}`, report.metrics.watchers,
        report.metrics.childProcesses, report.metrics.dependencies + (report.metrics.heavyDeps.length ? `（重：${report.metrics.heavyDeps.join(',')}）` : ''),
        `${Math.round(report.metrics.totalBytes / 1024)} KB`,
        dim.items.filter((item) => item.applicable && item.score < item.max).map((item) => item.label).join('、'),
      ]),
    ));
  }
  lines.push('');
  lines.push('> 设备资源维度是**静态代码代理**：统计 setInterval/fs.watch/child_process/fetch/server 等调用点、依赖与代码体积，并不采样真实 CPU/内存/磁盘；数值越高表示代码里潜在常驻活动越多。');
  lines.push('');
  // ------------------------------------------------------- 使用与闲置
  lines.push('## 4. 使用证据与闲置');
  lines.push('');
  const usageRows = enabled.filter((report) => report.usage.observable);
  if (usageRows.length === 0) {
    lines.push('没有可从会话日志观测到使用情况的启用插件（面板/纯配置类插件无法从工具调用归因）。');
  } else {
    lines.push(table(
      ['插件', '可观测入口', '窗口调用', '报错', '样本', '最近使用'],
      usageRows.map((report) => [
        report.name, report.usage.kinds.join('/'), report.usage.calls, report.usage.errors,
        report.usage.sufficient ? `充分（${report.usage.sessionsScanned} 会话）` : '不足', report.usage.lastUsedAt ? fmtDate(report.usage.lastUsedAt) : '-',
      ]),
    ));
  }
  lines.push('');
  if (disabled.length > 0) {
    lines.push('**已安装但未启用**：' + disabled.map((report) => `${report.name}${report.version ? ` v${report.version}` : ''}${report.market.updateAvailable ? `（市场有 ${report.market.latestVersion}）` : ''}`).join('、') + '。若长期不用可卸载以减少 profile 噪声。');
    lines.push('');
  }
  // ------------------------------------------------------- 市场
  lines.push('## 5. 市场更新、取代与替代候选');
  lines.push('');
  if (!market.available) {
    lines.push('市场索引不可用，本维度未评分。');
  } else {
    const updates = subjects.filter((report) => report.market.updateAvailable);
    const superseded = subjects.filter((report) => report.market.supersededBy);
    if (updates.length > 0) {
      lines.push('**有更新**：' + updates.map((report) => `${report.name} ${report.version} → ${report.market.latestVersion}`).join('；') + '。');
    } else lines.push('**有更新**：无（所有已收录插件均为最新或领先市场）。');
    if (superseded.length > 0) {
      lines.push('**已被取代**：' + superseded.map((report) => `${report.name} → ${report.market.supersededBy}${report.market.supersededMinVersion ? ` ≥ ${report.market.supersededMinVersion}` : ''}`).join('；') + '。');
    } else lines.push('**已被取代**：无（市场描述中没有取代声明，已装插件之间也未被标注取代）。');
    lines.push('');
    const withAlts = subjects.filter((report) => (report.market.alternatives || []).length > 0)
      .sort((a, b) => (b.market.alternatives[0]?.outranksByAdoption ? 1 : 0) - (a.market.alternatives[0]?.outranksByAdoption ? 1 : 0));
    if (withAlts.length > 0) {
      lines.push('**同类替代候选**（仅按关键词/描述相似度与市场采用度排序，不构成直接替换结论）：');
      lines.push('');
      for (const report of withAlts) {
        const alts = report.market.alternatives.map((alt) => {
          const adoption = `下载 ${fmtNum(alt.downloads)} / 星标 ${fmtNum(alt.stars)}`;
          const flag = alt.outranksByAdoption ? '，**采用度明显更高**' : '';
          return `${alt.name}（相似度 ${alt.similarity}，${adoption}${flag}）`;
        }).join('；');
        lines.push(`- **${report.name}**${report.market.matched ? '' : '（市场未收录）'} → ${alts}`);
      }
      lines.push('');
    }
  }
  // ------------------------------------------------------- 逐插件明细
  lines.push('## 6. 逐插件明细');
  lines.push('');
  for (const report of ordered) {
    lines.push(`### ${report.name}${report.version ? ` v${report.version}` : ''} — ${report.score.grade}（${report.score.total}/100，${report.verdict.label}）`);
    lines.push('');
    lines.push(`- 定位：${report.classification?.summary || report.source} · 置信度 ${Math.round((report.score.confidence || 0) * 100)}%`);
    lines.push(`- 六维：${dimLine(report)}`);
    lines.push(`- 指标：工具 ${report.metrics.toolCount}（≈${report.metrics.toolTokens} tokens）· 引导/preset ≈${report.metrics.promptTokens} tokens · 技能 ${report.metrics.skillCount} · setInterval ${report.metrics.hostIntervals}/${report.metrics.clientIntervals} · 子进程 ${report.metrics.childProcesses} · 代码 ${Math.round(report.metrics.codeBytes / 1024)}KB + 客户端 ${Math.round(report.metrics.clientBytes / 1024)}KB · 依赖 ${report.metrics.dependencies}${report.metrics.heavyDeps.length ? `（重型：${report.metrics.heavyDeps.join(', ')}）` : ''}`);
    if (report.market.matched) {
      lines.push(`- 市场：v${report.market.latestVersion || '-'}${report.market.updateAvailable ? '（有更新）' : ''} · 下载 ${fmtNum(report.market.downloads)} · 星标 ${fmtNum(report.market.stars)}${report.market.supersededBy ? ` · 已被 ${report.market.supersededBy} 取代` : ''}`);
    } else if (market.available) {
      lines.push('- 市场：未收录');
    }
    lines.push(`- 结论：${report.verdict.label} — ${report.verdict.reason}`);
    if (report.error) lines.push(`- 读取错误：${report.error}`);
    const notes = report.findings.filter((finding) => finding.severity !== 'info').slice(0, 6);
    if (notes.length > 0) {
      lines.push('- 主要发现：');
      for (const finding of notes) lines.push(`  - [${finding.severity}] ${finding.title}：${finding.detail}`);
    }
    if ((report.market.alternatives || []).length > 0) {
      lines.push('- 替代候选：' + report.market.alternatives.map((alt) => `${alt.name}（相似度 ${alt.similarity}${alt.outranksByAdoption ? '，采用度更高' : ''}）`).join('；'));
    }
    lines.push('');
  }
  // ------------------------------------------------------- 建议
  lines.push('## 7. 优先处理建议');
  lines.push('');
  const wins = portfolio.quickWins || [];
  if (wins.length === 0) lines.push('没有需要特别处理的项。');
  for (let i = 0; i < wins.length; i += 1) {
    lines.push(`${i + 1}. **${wins[i].name}**：${wins[i].title}（预计可挽回 ${wins[i].gain} 分）`);
  }
  lines.push('');
  lines.push('## 8. 口径与局限');
  lines.push('');
  lines.push('- 有用性看启用状态、能力价值、窗口内会话日志的真实调用（agent 工具 / preset 会话 / 技能加载）以及与已装插件的重叠；面板/路由类插件无法从日志归因，使用证据记 N/A 而不是 0 分。');
  lines.push('- 上下文占用按运行时工具定义（name/description/parameters/guidance）与会话/技能目录估算 token；CJK 按 1 字≈1 token、其余约 4 字符/token。工具表不可用时按 200 tokens/工具静态估算并降低置信度。');
  lines.push('- 设备资源是静态代码代理（定时器/监听/子进程/依赖/体积/服务），不是运行时采样，可能高估或低估实际开销；`npm` 依赖只看包自身 manifest，不含传递依赖。');
  lines.push('- 市场维度只读取 profile 配置的 plugin-market 索引（24h 缓存，离线回退旧缓存）；「替代候选」只按相似度与采用度排序，是否替换需要人工确认。');
  lines.push('- 本插件只读：扫描不会修改 profile、不会停用/卸载任何插件；所有建议均为 manual，需你在插件中心操作。');
  lines.push('');
  return lines.join('\n');
}

function dimensionScore(report, id) {
  const dim = (report.score.dimensions || []).find((entry) => entry.id === id);
  if (!dim) return '-';
  return dim.applicable === false ? 'N/A' : `${dim.score}/${dim.max}`;
}


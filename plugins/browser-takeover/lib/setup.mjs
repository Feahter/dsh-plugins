import { homedir } from 'node:os';
import { join } from 'node:path';
import { BRIDGE_FILE, ROOT, VERSION, health, readBridgeFile, rpc } from './bridge.mjs';
import { PLUGIN_ROOT, inspectInstall } from '../install.mjs';

const realHome = () => homedir();

function computeInstall(home, root) {
  try { return inspectInstall({ home, root }); } catch (error) {
    return {
      ok: false,
      home,
      root,
      issues: [{ id: 'inspect', ok: false, detail: String(error.message || error) }],
      checks: [],
      extensionDir: join(PLUGIN_ROOT, 'extension'),
    };
  }
}

function composeSetup({ install, root, home, live }) {
  const extensionDir = install.extensionDir || join(PLUGIN_ROOT, 'extension');
  const steps = [
    {
      id: 'host',
      title: '安装本机桥接：复制 app/ 并注册 Native Messaging 宿主',
      done: install.ok === true,
      detail: install.ok
        ? '已安装：' + root
        : (install.issues && install.issues[0] && !/^missing /.test(install.issues[0].detail)
          ? '未完成：' + install.issues[0].detail
          : '未安装本机桥接：运行 browser_setup({action:"install",confirm:true}) 或 node install.mjs'),
      action: 'browser_setup({action:"install",confirm:true})',
    },
    {
      id: 'extension',
      title: '在 Chrome 加载扩展（只能手动，一次性）',
      done: Boolean(live),
      detail: 'chrome://extensions → 开发者模式 → 加载已解压的扩展程序 → ' + extensionDir,
      action: 'manual',
    },
    {
      id: 'connect',
      title: '打开 Chrome，让扩展连上本机宿主',
      done: Boolean(live),
      detail: live
        ? '已连接：bridge ' + live.bridgeVersion + '，ownership=' + live.ownership
        : '扩展加载后会自动拉起宿主；若先加载扩展后才装宿主，扩展按 0.5s→30s 退避重试，最多等 30 秒，或重启 Chrome。',
      action: 'manual',
    },
    {
      id: 'verify',
      title: '验收：browser_status 显示 reachable:true',
      done: Boolean(live),
      detail: live ? 'browser_status / browser_setup({action:"verify"})' : '连接成功后再验收，不要在未连接时声称可用。',
      action: 'browser_status',
    },
  ];
  const pending = steps.find((step) => !step.done) || null;
  return {
    plugin: 'browser-takeover',
    version: VERSION,
    ready: Boolean(live),
    stage: live ? 'connected' : install.ok ? 'host-installed' : 'needs-host',
    next: pending ? pending.title + ' — ' + pending.detail : null,
    steps,
    paths: { root, bridgeFile: BRIDGE_FILE, app: install.app, manifestPath: install.manifestPath, extensionDir },
    install: { ok: install.ok === true, issues: install.issues || [] },
    live,
  };
}

/**
 * Synchronous, filesystem-only detection. Used at plugin load so the onboarding
 * line is emitted before any async work; it never probes the loopback bridge and
 * therefore never reports "connected". Never throws.
 */
export function detectSetupSync(options = {}) {
  const home = options.home || realHome();
  const root = options.root || ROOT;
  return composeSetup({ install: computeInstall(home, root), root, home, live: null });
}

/**
 * Read-only setup detection: filesystem checks always, loopback probe only when
 * probe !== false. Never throws.
 */
export async function detectSetup(options = {}) {
  const home = options.home || realHome();
  const root = options.root || ROOT;
  const install = computeInstall(home, root);
  let live = null;
  if (options.probe !== false) {
    try {
      const conn = readBridgeFile(join(root, 'bridge.json'));
      const ping = await health(conn, 1500);
      const status = await rpc(conn, 'status', {}, 2500);
      live = { bridgeVersion: ping.bridgeVersion || VERSION, ownership: status && status.ownership ? status.ownership : 'agent' };
    } catch { live = null; }
  }
  return composeSetup({ install, root, home, live });
}

export function formatSetup(setup) {
  const lines = [
    'Browser Takeover 初始化 · 阶段 ' + setup.stage + (setup.ready ? '（已连接）' : '（未连接）'),
    '',
  ];
  setup.steps.forEach((step, index) => {
    lines.push((step.done ? '[x] ' : '[ ] ') + (index + 1) + '. ' + step.title);
    if (!step.done) lines.push('      ' + step.detail);
  });
  if (setup.paths) {
    lines.push('', '扩展目录：' + setup.paths.extensionDir);
    lines.push('运行目录：' + setup.paths.root);
  }
  if (setup.next) {
    lines.push('', setup.ready
      ? '注意：桥接已连通，但本机安装项不完整（多为升级后未重装），先修复：' + setup.next
      : '下一步：' + setup.next);
  }
  if (setup.ready && setup.install && setup.install.ok === false) {
    lines.push('修复命令：browser_setup({action:"install",confirm:true}) 或 /browser-setup install --yes，然后重新 verify。');
  }
  return lines.join('\n');
}

export async function verifySetup(options = {}) {
  const setup = await detectSetup({ ...options, probe: options.probe !== false });
  const checks = [];
  for (const item of setup.install.issues || []) checks.push({ id: item.id, ok: false, detail: item.detail });
  if (setup.install.ok) checks.push({ id: 'install', ok: true, detail: 'runtime files, modes and Native Messaging manifest match' });
  checks.push({ id: 'live', ok: setup.ready, detail: setup.ready ? 'bridge reachable, ownership=' + setup.live.ownership : 'bridge not reachable (extension not loaded, Chrome closed, or token stale)' });
  return { ok: setup.ready && setup.install.ok, ready: setup.ready, stage: setup.stage, checks, next: setup.next, steps: setup.steps, paths: setup.paths };
}

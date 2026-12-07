import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { BridgeError, SCREENSHOT_DIR, readBridge, rpc, health } from './bridge.mjs';

const list = (value, fallback) => (Array.isArray(value) ? value : [value ?? fallback]);
const text = (value) => String(value ?? '').trim();

/**
 * Helpers are bound into the user script by name. Keep this surface small: each
 * entry is one RPC shape, and the script flow lives in the model's code.
 */
export function createHelpers({ conn = readBridge(), onCall } = {}) {
  const clientId = randomUUID();
  const state = { workspace: null, tab: null, mode: null };
  const call = (method, params = {}, timeoutMs) => {
    onCall?.(method);
    return rpc(conn, method, { ...params, clientId, leaseWorkspaceId: state.workspace }, timeoutMs);
  };
  const page = (action, args = {}, timeoutMs) => call('page.' + action, { tabId: state.tab, ...args }, timeoutMs);

  return {
    clientId,
    health: () => health(conn),
    status: () => call('status', { tabId: state.tab }),
    listWorkspaces: () => call('workspace.list'),
    enterWorkspace(nameOrOpts = 'Agent', opts = {}) {
      const args = typeof nameOrOpts === 'string' ? { name: nameOrOpts, ...opts } : nameOrOpts;
      return call('workspace.enter', args).then((result) => {
        if (result?.workspaceId) state.workspace = result.workspaceId;
        state.mode = result?.mode ?? args?.mode ?? 'window';
        return result;
      });
    },
    switchWorkspace: (name) => call('workspace.switch', { name }),
    keepWorkspace: () => call('workspace.keep', { workspaceId: state.workspace }, 5000),
    complete: (opts = {}) => call(opts.workspaceId ? 'workspace.complete' : 'runner.release', {
      workspaceId: opts.workspaceId || state.workspace,
      keepWorkspace: opts.keepWorkspace === true,
    }, 10_000),
    listTabs: (opts = {}) => call('tab.list', { ...opts, workspaceId: opts.workspaceId ?? state.workspace }),
    openTab(url = 'about:blank', opts = {}) {
      const args = { ...opts, url, workspaceId: opts.workspaceId ?? state.workspace };
      return call('tab.open', args, 30_000).then((tab) => {
        state.tab = tab?.tabId ?? state.tab;
        return tab;
      });
    },
    selectTab: (tabId = state.tab, opts = {}) => call('tab.select', { ...opts, activate: opts.activate === true, tabId }).then((tab) => {
      state.tab = tab?.tabId ?? tabId;
      return tab;
    }),
    closeTab: (tabId = state.tab) => call('tab.close', { tabId }),
    moveTabsToWorkspace: (tabIds, workspace, opts = {}) => call('tab.moveToWorkspace', { ...opts, tabIds: list(tabIds), workspace }),
    pinTab: (tabIds = state.tab) => call('tab.pin', { tabIds: list(tabIds), pinned: true }),
    unpinTab: (tabIds = state.tab) => call('tab.pin', { tabIds: list(tabIds), pinned: false }),
    unloadTabs: (tabIds = state.tab) => call('tab.unload', { tabIds: list(tabIds) }),
    navigate: (url, opts = {}) => call('page.navigate', { ...opts, tabId: state.tab, url }),
    back: (opts = {}) => call('page.back', { ...opts, tabId: state.tab }),
    forward: (opts = {}) => call('page.forward', { ...opts, tabId: state.tab }),
    reload: (opts = {}) => call('page.reload', { ...opts, tabId: state.tab }),
    waitForLoad: (timeoutMs = 20_000) => call('page.waitForLoad', { tabId: state.tab, timeoutMs }),
    pageInfo: () => page('info'),
    observe: (opts = {}) => page('scan', { compactLoc: true, viewportOnly: true, bufferPx: 120, ...opts }),
    async viewportSnapshot(opts = {}) {
      const data = await page('scan', { viewportOnly: true, bufferPx: 120, compactLoc: true, ...opts });
      const lines = text(data.text).split('\n').map((line) => line.trim()).filter((line, index, all) => line && line !== all[index - 1]);
      const info = data.info;
      const notice = data.info?.challenge === true
        ? '[当前文档检测到验证码或浏览器挑战：停止对此文档的操作；若任务受阻，按移交规则处理。]'
        : data.challenge
          ? '[检测到验证码或浏览器挑战信号（可能来自嵌入组件）：严禁操作验证框；若目标内容已正常显示且无需验证可继续只读，若目标受阻则停止并按移交规则处理。]'
          : null;
      const header = [
        '# ' + (data.title || '(untitled)'),
        'URL: ' + (data.url || ''),
        info && 'Viewport: ' + info.w + 'x' + info.h + ' scrollY=' + info.sy + '/' + info.ph + ' webdriver=' + info.webdriver,
        notice,
      ].filter(Boolean).join('\n');
      const body = header + '\n---\n' + lines.join('\n');
      const cap = Math.max(1, Math.min(120_000, Number(opts.maxChars) || 16_000));
      if (body.length <= cap) return body;
      const suffix = '\n…[truncated at ' + cap + ' chars]';
      return body.slice(0, cap - suffix.length) + suffix;
    },
    readerArticle: () => page('readerArticle'),
    click: (target, opts = {}) => page('click', { ...opts, target }),
    hover: (target, opts = {}) => page('hover', { ...opts, target }),
    fill: (target, value, opts = {}) => page('fill', { ...opts, target, value }),
    press: (key, opts = {}) => page('press', { ...opts, key }),
    type: (value, opts = {}) => page('type', { ...opts, text: value }),
    scroll: (opts = {}) => page('scroll', typeof opts === 'number' ? { by: opts } : opts),
    evalInPage: (expr, opts = {}) => page('eval', { ...opts, expr }, 40_000).then((result) => result?.value),
    waitFor: (selectorOrOpts, timeoutMs = 15_000) => page('waitFor', typeof selectorOrOpts === 'string' ? { selector: selectorOrOpts, timeoutMs } : { timeoutMs, ...selectorOrOpts }, 60_000),
    async screenshot(filePath = null, opts = {}) {
      const result = await page('screenshot', opts, 45_000);
      const buffer = Buffer.from(result.base64, 'base64');
      const png = buffer.length >= 24 && buffer.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'));
      if (!png) throw new BridgeError('Chrome 没有返回 PNG 截图', 'bad-screenshot');
      const target = filePath || join(SCREENSHOT_DIR, 'shot-' + Date.now() + '.png');
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, buffer);
      return { path: target, width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20), bytes: buffer.length };
    },
    detach: (opts = {}) => page('detach', opts),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  };
}

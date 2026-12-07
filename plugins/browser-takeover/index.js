import { appendFile, mkdir } from 'node:fs/promises';
import { Worker } from 'node:worker_threads';
import { AUDIT_FILE, BridgeError, ROOT, VERSION, health, readBridge, rpc } from './lib/bridge.mjs';

const MAX_SCRIPT_CHARS = 20_000;
const DEFAULT_TIMEOUT_MS = 60_000;
const MAX_TIMEOUT_MS = 180_000;
const MAX_RESULT_CHARS = 20_000;

const textOutput = (value) => [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }];

function defineTool(name, description, parameters, execute, timeoutMs = 30_000) {
  return {
    name,
    description,
    parameters,
    output: { schema: { type: 'object' }, render: (_args, value) => textOutput(value) },
    execute,
    timeoutMs,
  };
}

const alive = (pid) => {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (error) { return error.code === 'EPERM'; }
};

function audit(entry) {
  const line = JSON.stringify({ ts: new Date().toISOString(), plugin: 'browser-takeover', version: VERSION, ...entry }) + '\n';
  return mkdir(ROOT, { recursive: true }).then(() => appendFile(AUDIT_FILE, line, { mode: 0o600 })).catch(() => {});
}

function clipped(value) {
  const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  if (typeof text !== 'string') return { truncated: true, value: String(value).slice(0, MAX_RESULT_CHARS) };
  if (text.length <= MAX_RESULT_CHARS) return { value };
  return { truncated: true, chars: text.length, value: text.slice(0, MAX_RESULT_CHARS) + '\n…[truncated at ' + MAX_RESULT_CHARS + ' chars]' };
}

const HELPERS = 'enterWorkspace, switchWorkspace, keepWorkspace, complete, listWorkspaces, listTabs, openTab, selectTab, closeTab, moveTabsToWorkspace, pinTab, unpinTab, unloadTabs, navigate, back, forward, reload, waitForLoad, pageInfo, observe, viewportSnapshot, readerArticle, click, hover, fill, press, type, scroll, evalInPage, waitFor, screenshot, detach, status, health, clientId, sleep';

async function statusReport() {
  const base = { plugin: 'browser-takeover', version: VERSION };
  let bridge;
  try {
    bridge = readBridge();
  } catch (error) {
    return {
      ...base,
      installed: false,
      reachable: false,
      hint: error.message,
      next: '安装桥接后再调用本工具：复制 ~/.dsh/browser-takeover，注册 Native Messaging 宿主，然后在 chrome://extensions 里加载扩展。',
    };
  }
  const info = { port: bridge.port, pid: bridge.pid, bridgeVersion: bridge.version, credentialModeInsecure: bridge.insecure };
  try {
    const probe = await health(bridge, 2500);
    const status = await rpc(bridge, 'status', {}, 5000);
    let workspaces = [];
    try {
      workspaces = (await rpc(bridge, 'workspace.list', {}, 5000)).workspaces || [];
    } catch {}
    return {
      ...base,
      installed: true,
      reachable: true,
      bridge: { ...info, bridgeVersion: probe.bridgeVersion },
      ownership: status.ownership,
      workspaces: workspaces.map((item) => ({ name: item.name, mode: item.mode, tabIds: item.tabIds })).slice(0, 20),
      hint: status.ownership === 'user' ? '用户正在接管：写操作被拒绝，只能只读；等用户点「交还 Agent」。' : undefined,
    };
  } catch (error) {
    return {
      ...base,
      installed: true,
      reachable: false,
      bridge: info,
      error: String(error.message || error),
      hint: alive(bridge.pid)
        ? '桥接进程在，但 HTTP 没响应；等一秒重试，或重启 Chrome 让它重新拉起宿主。'
        : '桥接进程不在：Chrome 没运行，或扩展没有启用（扩展断开时 Chrome 会杀掉宿主）。',
    };
  }
}

function runScript(script, timeoutMs) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./runner-worker.mjs', import.meta.url), { workerData: { script } });
    let settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      void worker.terminate();
      fn(value);
    };
    const timer = setTimeout(() => finish(reject, new BridgeError('脚本超时（' + timeoutMs + 'ms）已中止；已开的标签留在当前 workspace，用 keepWorkspace/complete 决定去留。', 'timeout')), timeoutMs);
    worker.once('message', (message) => finish(resolve, message));
    worker.once('error', (error) => finish(reject, new BridgeError('脚本执行失败：' + error.message, 'script-error')));
    worker.once('exit', (code) => { if (code !== 0) finish(reject, new BridgeError('脚本线程退出（code ' + code + '）', 'script-error')); });
  });
}

export const inject = ['tools'];

export function apply(ctx) {
  ctx.effect(() => ctx.tools.register(defineTool(
    'browser_status',
    'Check the local Chrome bridge (Browser Takeover extension): whether it is installed, whether the Host can reach it, who currently owns the browser, and which temporary workspaces exist. Call this first when a browser tool fails, or to tell the user exactly which setup step is missing. Never throws.',
    { type: 'object', properties: {}, additionalProperties: false },
    async () => statusReport(),
  )));

  ctx.effect(() => ctx.tools.register(defineTool(
    'browser_run',
    'Run one JavaScript batch against the user\'s own logged-in Chrome and return its last expression plus console output. This is the only browser action tool: put navigation, scanning, clicking and filling inside one script instead of calling step by step. Helpers available as globals: ' + HELPERS + '. Typical flow: await enterWorkspace(\'Agent\', { create: true }); const tab = await openTab(url, { active: false, waitLoad: true }); console.log(await viewportSnapshot()); await click(\'@12\'); await fill(\'@13\', \'text\'); await complete();. Refs like @12 come from viewportSnapshot/observe and go stale after navigation — scan again. Returns { ok, result, logs, calls, truncated }.',
    {
      type: 'object',
      properties: {
        script: { type: 'string', description: 'Async function body. Top-level await is allowed. Use the helper globals listed in the description.' },
        timeoutMs: { type: 'integer', description: 'Hard limit, 1000-180000. Defaults to 60000.' },
      },
      required: ['script'],
      additionalProperties: false,
    },
    async (args) => {
      const script = typeof args?.script === 'string' ? args.script : '';
      if (!script.trim()) throw new BridgeError('script 不能为空', 'invalid-argument');
      if (script.length > MAX_SCRIPT_CHARS) throw new BridgeError('script 超过 ' + MAX_SCRIPT_CHARS + ' 字符，拆成多段', 'invalid-argument');
      readBridge();
      const timeoutMs = Math.min(MAX_TIMEOUT_MS, Math.max(1000, Number(args?.timeoutMs) || DEFAULT_TIMEOUT_MS));
      const startedAt = Date.now();
      let message;
      try {
        message = await runScript(script, timeoutMs);
      } catch (error) {
        await audit({ ok: false, ms: Date.now() - startedAt, chars: script.length, error: error.code || 'script-error' });
        throw error;
      }
      const ms = Date.now() - startedAt;
      await audit({ ok: message.ok === true, ms, chars: script.length, calls: (message.calls || []).slice(0, 40) });
      if (!message.ok) {
        const error = new BridgeError(String(message.error || '脚本失败'), message.code || 'script-error');
        error.logs = message.logs || [];
        throw error;
      }
      const output = clipped(message.result);
      return {
        ok: true,
        result: output.value,
        truncated: output.truncated === true,
        logs: (message.logs || []).slice(-50),
        calls: (message.calls || []).slice(0, 60),
        elapsedMs: ms,
      };
    },
    200_000,
  )));

  ctx.effect(() => ctx.tools.register(defineTool(
    'browser_handoff',
    'Lock the browser to the human so they can finish a login or CAPTCHA themselves. Only a real click on the page capsule can hand control back — this tool can lock, never unlock. Use it when a login wall or challenge blocks the task, then stop and tell the user what to do.',
    { type: 'object', properties: {}, additionalProperties: false },
    async () => {
      const bridge = readBridge();
      const pill = await rpc(bridge, 'ownership.set', { owner: 'user' }, 10_000);
      return {
        ownership: pill?.ownership === 'user' ? 'user' : 'agent',
        hint: '已把控制权锁给用户：页面右下角的胶囊由用户点击「交还 Agent」后才能恢复。',
      };
    },
  )));
}

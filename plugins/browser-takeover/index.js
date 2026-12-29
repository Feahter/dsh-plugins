import { appendFile, mkdir } from 'node:fs/promises';
import { Worker } from 'node:worker_threads';
import { AUDIT_FILE, BridgeError, ROOT, VERSION, health, readBridge, rpc } from './lib/bridge.mjs';
import { detectSetup, detectSetupSync, formatSetup, verifySetup } from './lib/setup.mjs';
import { installHost } from './install.mjs';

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

const INSTALL_CONFIRM_ID = 'browser-takeover-install';
const INSTALL_CONFIRM_LABEL = '确认安装';
const INSTALL_CANCEL_LABEL = '取消';

/**
 * Ask the user to confirm the host installation in the host UI. The model
 * cannot answer this prompt: only a real answer from the host's question UI
 * counts as consent, and any missing channel fails closed.
 * @param {any} ctx Host context (uses ctx.get('userQuestions')).
 * @param {{ agent?: any, signal?: AbortSignal }} [execution]
 */
async function requestInstallConfirmation(ctx, { agent, signal } = {}) {
  const questions = typeof ctx.get === 'function' ? ctx.get('userQuestions') : undefined;
  if (agent === undefined || questions === undefined || questions === null || typeof questions.ask !== 'function') {
    return {
      ok: false,
      code: 'needs-host-confirm',
      reason: '安装需要由用户在宿主界面确认；当前没有可用的宿主确认界面。',
    };
  }
  const detail = '写入 ~/.dsh/browser-takeover/app 并注册 Chrome Native Messaging 宿主 com.feahter.browser_takeover（可逆；node install.mjs --check 可复核）。';
  try {
    const result = await questions.ask({
      questions: [{
        id: INSTALL_CONFIRM_ID,
        header: '安装 Browser Takeover 本机宿主',
        question: '允许安装 Browser Takeover 本机宿主并注册 Chrome Native Messaging 宿主吗？',
        detail,
        options: [
          { label: INSTALL_CONFIRM_LABEL, description: '复制宿主到 ~/.dsh/browser-takeover/app 并写入 Chrome 注册项' },
          { label: INSTALL_CANCEL_LABEL, description: '不写入任何文件' },
        ],
        intent: {
          kind: 'approval',
          approve: INSTALL_CONFIRM_LABEL,
          reject: INSTALL_CANCEL_LABEL,
          display: {
            question: {
              en: 'Allow installing the Browser Takeover host and registering it with Chrome?',
              zh: '允许安装 Browser Takeover 本机宿主并注册 Chrome Native Messaging 宿主吗？',
            },
            detail: {
              en: 'Writes ~/.dsh/browser-takeover/app and registers com.feahter.browser_takeover with Chrome (reversible; verify with node install.mjs --check).',
              zh: detail,
            },
            approve: { en: 'Allow install', zh: INSTALL_CONFIRM_LABEL },
          },
        },
      }],
      agent,
      ...(signal === undefined ? {} : { signal }),
    });
    const answer = Array.isArray(result?.answers) ? result.answers[0] : undefined;
    const approved = answer?.id === INSTALL_CONFIRM_ID
      && Array.isArray(answer.selected)
      && answer.selected.length === 1
      && answer.selected[0] === INSTALL_CONFIRM_LABEL
      && !(typeof answer.custom === 'string' && answer.custom.trim() !== '');
    return approved
      ? { ok: true }
      : { ok: false, code: 'rejected', reason: '用户未在宿主界面确认安装，未执行安装。' };
  } catch (error) {
    if (error?.code === 'ASK_CANCELLED') {
      return { ok: false, code: 'rejected', reason: '用户取消了宿主界面安装确认，未执行安装。' };
    }
    return {
      ok: false,
      code: 'needs-host-confirm',
      reason: '宿主界面确认未完成，未执行安装：' + String(error?.message || error),
    };
  }
}

const HELPERS = 'enterWorkspace, switchWorkspace, keepWorkspace, complete, listWorkspaces, listTabs, openTab, selectTab, closeTab, moveTabsToWorkspace, pinTab, unpinTab, unloadTabs, navigate, back, forward, reload, waitForLoad, pageInfo, observe, viewportSnapshot, readerArticle, click, hover, fill, press, type, scroll, evalInPage, waitFor, screenshot, detach, status, health, clientId, sleep';

async function setupSummary(ready) {
  try {
    const setup = await detectSetup({ probe: false });
    return { stage: ready ? 'connected' : setup.stage, ready: Boolean(ready), next: ready ? null : (setup.next ?? null) };
  } catch {
    return { stage: ready ? 'connected' : 'unknown', ready: Boolean(ready), next: ready ? null : '运行 browser_setup({action:"guide"})' };
  }
}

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
      next: '还没串连：先 browser_setup({action:"guide"}) 拿步骤，按顺序装本机宿主 → 在 Chrome 加载扩展。',
      setup: await setupSummary(false),
    };
  }
  const info = { port: bridge.port, pid: bridge.pid, bridgeVersion: bridge.version ?? null, credentialModeInsecure: bridge.insecure === true };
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
      bridge: { ...info, bridgeVersion: probe.bridgeVersion ?? info.bridgeVersion },
      ownership: status.ownership ?? null,
      workspaces: workspaces.map((item) => ({ name: item.name, mode: item.mode ?? null, tabIds: item.tabIds ?? [] })).slice(0, 20),
      hint: status.ownership === 'user' ? '用户正在接管：写操作被拒绝，只能只读；等用户点「交还 Agent」。' : null,
      setup: await setupSummary(true),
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
      setup: await setupSummary(false),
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

export const inject = ['tools', 'systemPrompt'];

const SETUP_PROMPT = [
  '## Browser Takeover 初始化（串连三件套）',
  'Browser Takeover 需要三样东西同时就位才可用：本机 Native 宿主（app/ + Chrome 注册项）、Chrome 里的扩展、DSH 插件。只有 browser_status/setup.stage 为 connected 才算接通。',
  '- 用户第一次要用浏览器能力、或浏览器工具报错时，先看 browser_status 的 setup.stage；未 connected 就调用 browser_setup({action:"guide"})，按返回的 steps 顺序推进，一次只做一步。',
  '- 第 1 步（本机宿主）调用 browser_setup({action:"install"}) 后会弹出宿主界面确认；只有用户本人在宿主界面点确认后才会写本机文件与 Chrome 注册项。模型不能代替用户确认，用户未确认时不要反复重试。',
  '- 第 2 步（加载扩展）只能由用户在 chrome://extensions → 开发者模式 → 加载已解压的扩展程序 完成；把 guide 返回的绝对路径原样告诉用户，不要代劳、不要声称已加载。',
  '- 每一步之后调用 browser_setup({action:"verify"}) 重新检测；ready=false 时不要声称浏览器可用，也不要伪造成功。',
  '- 用户可随时输入 /browser-setup（guide | install | verify）自己跑同一套步骤。',
].join('\n');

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
    'browser_setup',
    'First-run wiring guide for Browser Takeover: the DSH plugin, the local Native Messaging host and the Chrome extension must be connected before any browser action works. Actions: "guide" (default) returns stage-aware steps and the exact next action; "verify" runs read-only install + live bridge checks; "install" asks the user to confirm in the host UI, then copies the host into ~/.dsh/browser-takeover/app and registers com.feahter.browser_takeover with Chrome — it writes local files and a Chrome registration, so it runs only after that host-UI confirmation. The Chrome extension itself can only be loaded by the user via chrome://extensions, so walk them through the printed path and re-verify after each step. Never claim the browser works while setup.ready is false.',
    {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['guide', 'install', 'verify'], description: 'guide (default) | install (user confirms in the host UI) | verify' },
      },
      additionalProperties: false,
    },
    async (args, exec) => {
      const action = args?.action || 'guide';
      if (action === 'install') {
        const confirmed = await requestInstallConfirmation(ctx, { agent: exec?.agent, signal: exec?.signal });
        if (!confirmed.ok) {
          const setup = await detectSetup({ probe: false });
          return {
            ok: false,
            needsConfirm: true,
            reason: confirmed.reason,
            plan: formatSetup(setup),
            hint: confirmed.reason + ' 安装会在宿主界面请求用户确认，用户点确认后才会执行。',
          };
        }
        const installed = installHost({});
        const setup = await detectSetup({ probe: true });
        return { ok: true, installed: { app: installed.app, manifest: installed.manifestPath, extensionDir: installed.extensionDir }, setup, guide: formatSetup(setup) };
      }
      if (action === 'verify') return await verifySetup();
      const setup = await detectSetup({ probe: true });
      return { ...setup, guide: formatSetup(setup) };
    },
    60_000,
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

  ctx.effect(() => ctx.systemPrompt.section({
    name: 'BROWSER_TAKEOVER_SETUP',
    order: Number.isFinite(ctx.systemPrompt.getSectionOrder?.('TOOL_GOAL'))
      ? ctx.systemPrompt.getSectionOrder('TOOL_GOAL') + 60
      : 2460,
    text: SETUP_PROMPT,
    interpolate: false,
  }));

  // Load-time onboarding: detect once, cheaply (filesystem only) and log the
  // stage plus the next wiring step. It does not probe the loopback bridge, so
  // it never claims the browser is connected. Never throws.
  try {
    const setup = detectSetupSync();
    const line = '[browser-takeover] 自检 stage=' + setup.stage + '（加载时不探测回环）：' + (setup.next || '已就绪');
    const logger = ctx.logger;
    if (setup.stage === 'needs-host') (logger?.warn || logger?.info)?.call(logger, line);
    else logger?.info?.(line);
  } catch {}

  ctx.inject(['commands'], (commandCtx) => {
    commandCtx.effect(() => commandCtx.commands.register({
      name: 'browser-setup',
      description: 'Browser Takeover 初始化引导：guide | install | verify（install 先在宿主界面确认）',
      input: { hint: '[guide | install | verify]' },
      handler: async (invocation) => {
        const raw = String(invocation?.rawInput || '').trim();
        const sub = raw.split(/\s+/)[0] || 'guide';
        try {
          if (sub === 'install') {
            const confirmed = await requestInstallConfirmation(ctx, { agent: invocation?.agent, signal: invocation?.signal });
            if (!confirmed.ok) return { kind: 'error', text: confirmed.reason };
            installHost({});
            const setup = await detectSetup({ probe: true });
            return { kind: 'success', text: formatSetup(setup) };
          }
          if (sub === 'verify') {
            const result = await verifySetup();
            const lines = result.checks.map((check) => (check.ok ? '[x] ' : '[ ] ') + check.id + ' — ' + check.detail);
            lines.push('', result.ok ? '验收通过：桥接可用。' : '验收未通过：' + (result.next || '按 /browser-setup 继续。'));
            return { kind: result.ok ? 'success' : 'error', text: lines.join('\n') };
          }
          const setup = await detectSetup({ probe: true });
          return { kind: 'success', text: formatSetup(setup) };
        } catch (error) {
          return { kind: 'error', text: String(error?.message || error) };
        }
      },
    }));
  });
}

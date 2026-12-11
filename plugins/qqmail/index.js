/**
 * Host half of the QQ Mail plugin.
 *
 * Everything that touches IMAP lives in scripts/mailbox.py: this half resolves
 * the engine path, enforces argument bounds and confirmation gates, and shapes
 * results for the agent. Credentials never enter the model context: the engine
 * reads them from ~/.dsh/qqmail/credentials.json (or QQMAIL_EMAIL /
 * QQMAIL_AUTHCODE) and only reports which source it used.
 *
 * Design rules that the tools expose and the tests pin down:
 * - read-only by default: only qqmail_apply mutates the mailbox, and only with
 *   confirm: true; it never deletes, it marks read or copies to an archive folder.
 * - every scan is windowed (days / scanLimit) so one call cannot freeze a session.
 * - results are bounded: bodies are truncated, sender buckets are capped.
 */
import { spawn } from 'node:child_process';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ENGINE_PATH = fileURLToPath(new URL('./scripts/mailbox.py', import.meta.url));
const DEFAULT_TIMEOUT_MS = 60_000;
const SCAN_TIMEOUT_MS = 180_000;
const MAX_BODY_CHARS = 20_000;
const MAX_UIDS = 200;
const DATA_DIR = join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'qqmail');
const DIGEST_DIR = join(DATA_DIR, 'digests');

class MailToolError extends Error {
  constructor(message, code = 'mail-error') {
    super(message);
    this.name = 'MailToolError';
    this.code = code;
  }
}

function textOutput(value) {
  return [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }];
}

function defineTool(name, description, parameters, execute, timeoutMs = DEFAULT_TIMEOUT_MS) {
  return {
    name,
    description,
    parameters,
    output: { schema: { type: 'object' }, render: (_args, value) => textOutput(value) },
    execute,
    timeoutMs,
  };
}

// ------------------------------------------------------------------ engine

function pythonBinary() {
  return process.env.QQMAIL_PYTHON || 'python3';
}

/** Test seam: lets the verifier point at a fake engine instead of python. */
let enginePath = ENGINE_PATH;
function setEnginePath(path) {
  enginePath = path || ENGINE_PATH;
}

function runEngine(payload, timeoutMs = DEFAULT_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    // detached: true puts the engine in its own process group, so the timeout can
    // kill a wrapper/shim's children too instead of only the direct child.
    const child = spawn(pythonBinary(), [enginePath], { stdio: ['pipe', 'pipe', 'pipe'], detached: true });
    let stdout = '';
    let stderr = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { process.kill(-child.pid, 'SIGKILL'); } catch { child.kill('SIGKILL'); }
      reject(new MailToolError('mailbox engine timed out after ' + timeoutMs + 'ms (killed its process group)', 'timeout'));
    }, timeoutMs);
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(value);
    };
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr = (stderr + chunk).slice(-4000); });
    child.on('error', (error) => finish(reject, new MailToolError('cannot start python engine: ' + error.message, 'spawn')));
    child.on('close', (code) => {
      const parsed = parseEngineOutput(stdout);
      if (parsed && parsed.ok === false) {
        return finish(reject, new MailToolError(parsed.error?.message || 'engine failed', parsed.error?.code || 'mail-error'));
      }
      if (!parsed) {
        return finish(reject, new MailToolError(
          'engine returned no JSON (exit ' + code + ')' + (stderr ? ': ' + stderr.trim().slice(-400) : ''),
          'engine-output'));
      }
      finish(resolve, parsed);
    });
    child.stdin.on('error', () => {});
    child.stdin.end(JSON.stringify(payload));
  });
}

function parseEngineOutput(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return null;
  try {
    const value = JSON.parse(trimmed);
    return value && typeof value === 'object' ? value : null;
  } catch {
    const lastLine = trimmed.split('\n').pop();
    try {
      const value = JSON.parse(lastLine);
      return value && typeof value === 'object' ? value : null;
    } catch {
      return null;
    }
  }
}

// --------------------------------------------------------------- arguments

function clampInt(value, fallback, min, max) {
  const parsed = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(Math.max(Math.trunc(parsed), min), max);
}

function optionalFolder(value, fallback = 'INBOX') {
  if (value === undefined || value === null || String(value).trim() === '') return fallback;
  const folder = String(value).trim();
  if (folder.length > 200) throw new MailToolError('folder name is too long', 'invalid-argument');
  return folder;
}

function uidList(value) {
  if (!Array.isArray(value)) throw new MailToolError('uids must be an array of numeric UIDs', 'invalid-argument');
  const uids = value.map((item) => String(item).trim()).filter((item) => /^\d+$/.test(item));
  if (uids.length === 0) throw new MailToolError('uids must contain numeric UIDs', 'invalid-argument');
  if (uids.length > MAX_UIDS) throw new MailToolError('attach at most ' + MAX_UIDS + ' UIDs per call', 'invalid-argument');
  return uids;
}

function maskAccount(address) {
  const value = String(address || '');
  const at = value.indexOf('@');
  if (at <= 0) return value ? '***' : '';
  const local = value.slice(0, at);
  const kept = local.length <= 2 ? '' : local.slice(0, 2);
  return kept + '*'.repeat(local.length - kept.length) + value.slice(at);
}

function timestampSlug(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
    + '-' + pad(date.getHours()) + pad(date.getMinutes());
}

// ----------------------------------------------------------------- digest

function buildDigest(result, { account = '', generatedAt = new Date() } = {}) {
  const buckets = result?.buckets || {};
  const actionable = Array.isArray(result?.actionable) ? result.actionable : [];
  const noiseTop = Array.isArray(result?.noiseTop) ? result.noiseTop : [];
  const lines = [];
  lines.push('# 邮件摘要 · ' + timestampSlug(generatedAt).slice(0, 10));
  lines.push('');
  lines.push('- 账号：' + (account || '未知') + '（只读扫描）');
  lines.push('- 扫描窗口：最近 ' + (result?.windowDays ?? '?') + ' 天，读取 ' + (result?.scanned ?? 0) + ' 封未读');
  lines.push('- 分类：需要处理 ' + (buckets.keep ?? 0) + ' · 通知营销 ' + (buckets.noise ?? 0) + ' · 验证码 ' + (buckets.code ?? 0));
  lines.push('');
  lines.push('## 需要你处理');
  if (actionable.length === 0) {
    lines.push('');
    lines.push('本次窗口内没有需要人工处理的邮件。');
  } else {
    lines.push('');
    lines.push('| UID | 发件人 | 主题 | 摘要 |');
    lines.push('| --- | --- | --- | --- |');
    for (const item of actionable.slice(0, 25)) {
      const subject = String(item.subject || '(无主题)').replace(/\|/g, '\\|').slice(0, 90);
      const sender = String(item.fromName || item.addr || '').replace(/\|/g, '\\|').slice(0, 40);
      const preview = String(item.preview || '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').slice(0, 120);
      lines.push('| ' + item.uid + ' | ' + sender + ' | ' + subject + ' | ' + preview + ' |');
    }
  }
  if (noiseTop.length > 0) {
    lines.push('');
    lines.push('## 噪音来源（本次窗口）');
    lines.push('');
    for (const row of noiseTop.slice(0, 10)) {
      lines.push('- ' + (row.addr || row.name) + ' × ' + row.count);
    }
  }
  lines.push('');
  lines.push('> 只读生成。要归档或标记已读，调用 qqmail_apply 并显式传 confirm: true。');
  lines.push('');
  return lines.join('\n');
}

async function writeDigest(markdown, generatedAt = new Date()) {
  await mkdir(DIGEST_DIR, { recursive: true });
  const path = join(DIGEST_DIR, timestampSlug(generatedAt) + '.md');
  await writeFile(path, markdown, 'utf8');
  return path;
}

async function listDigests(limit = 10) {
  try {
    const names = (await readdir(DIGEST_DIR)).filter((name) => name.endsWith('.md')).sort().reverse();
    return names.slice(0, limit).map((name) => join(DIGEST_DIR, name));
  } catch {
    return [];
  }
}

// ------------------------------------------------------------------- tools

const TOOLS = [
  defineTool(
    'qqmail_status',
    'Report QQ Mail connectivity, which credential source the Host used, the folder list and INBOX counters. Call this first when any other qqmail_* tool fails. Credentials are read by the local engine and never returned.',
    { type: 'object', properties: {}, additionalProperties: false },
    async () => {
      const result = await runEngine({ cmd: 'status' });
      return { ...result, account: maskAccount(result.account), ok: true };
    },
  ),

  defineTool(
    'qqmail_list',
    'List message headers from one QQ Mail folder: sender, address, subject, date and UID. Read-only, bounded by limit (1-200). Use qqmail_read for a body.',
    {
      type: 'object',
      properties: {
        folder: { type: 'string', description: 'Folder name as shown by qqmail_status. Defaults to INBOX.' },
        unread: { type: 'boolean', description: 'Only unseen messages when true.' },
        since: { type: 'string', description: 'IMAP SINCE date, for example 01-Dec-2026 (day-month-year).' },
        limit: { type: 'integer', description: 'How many of the newest matching messages to return (1-200, default 20).' },
      },
      additionalProperties: false,
    },
    async (args) => {
      const result = await runEngine({
        cmd: 'list',
        folder: optionalFolder(args.folder),
        unread: Boolean(args.unread),
        since: typeof args.since === 'string' ? args.since.trim() : undefined,
        limit: clampInt(args.limit, 20, 1, 200),
      });
      return result;
    },
  ),

  defineTool(
    'qqmail_read',
    'Read one message by UID: decoded headers, attachment names and the text body (truncated). Use qqmail_list first to get a UID.',
    {
      type: 'object',
      properties: {
        uid: { type: 'string', description: 'Message UID from qqmail_list.' },
        folder: { type: 'string', description: 'Folder holding the message. Defaults to INBOX.' },
        bodyLimit: { type: 'integer', description: 'Maximum body characters to return (500-20000, default 8000).' },
      },
      required: ['uid'],
      additionalProperties: false,
    },
    async (args) => {
      const uid = String(args.uid ?? '').trim();
      if (!/^\d+$/.test(uid)) throw new MailToolError('uid must be numeric', 'invalid-argument');
      const result = await runEngine({
        cmd: 'read',
        uid,
        folder: optionalFolder(args.folder),
        bodyLimit: clampInt(args.bodyLimit, 8000, 500, MAX_BODY_CHARS),
      });
      return result;
    },
  ),

  defineTool(
    'qqmail_triage',
    'Scan unseen mail in a time window and split it into actionable, noise/newsletter and verification-code buckets, with a per-sender count of the noise and a short text preview for the actionable ones. Read-only. This is the tool behind the daily digest.',
    {
      type: 'object',
      properties: {
        days: { type: 'integer', description: 'Lookback window in days (1-365, default 14).' },
        scanLimit: { type: 'integer', description: 'Cap on messages scanned, newest kept (10-3000, default 400).' },
        maxBodies: { type: 'integer', description: 'How many actionable messages get a body preview (0-40, default 8).' },
      },
      additionalProperties: false,
    },
    async (args) => {
      const result = await runEngine({
        cmd: 'triage',
        days: clampInt(args.days, 14, 1, 365),
        scanLimit: clampInt(args.scanLimit, 400, 10, 3000),
        maxBodies: clampInt(args.maxBodies, 8, 0, 40),
      }, SCAN_TIMEOUT_MS);
      // The engine reports the raw login; the tool result is what reaches the model.
      return { ...result, account: maskAccount(result.account) };
    },
  ),

  defineTool(
    'qqmail_apply',
    'Change mailbox state for explicit UIDs: mark-read or archive (copy to an archive folder, then remove from the source folder). Requires confirm: true; without it the call only validates and does nothing. Never deletes mail permanently, never sends mail.',
    {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['mark-read', 'archive'], description: 'What to do with the listed UIDs.' },
        uids: { type: 'array', items: { type: 'string' }, description: 'Message UIDs (max 200) from qqmail_list or qqmail_triage.' },
        folder: { type: 'string', description: 'Source folder. Defaults to INBOX.' },
        archiveFolder: { type: 'string', description: 'Destination for action=archive. Defaults to Archive; it must already exist.' },
        confirm: { type: 'boolean', description: 'Must be true to actually change the mailbox.' },
      },
      required: ['action', 'uids'],
      additionalProperties: false,
    },
    async (args) => {
      const action = String(args.action || '');
      if (action !== 'mark-read' && action !== 'archive') {
        throw new MailToolError('action must be "mark-read" or "archive"', 'invalid-argument');
      }
      const uids = uidList(args.uids);
      if (args.confirm !== true) {
        throw new MailToolError(
          'confirmation required: re-call with confirm: true to apply ' + action + ' to ' + uids.length + ' message(s)',
          'confirmation-required');
      }
      return runEngine({
        cmd: 'apply',
        action,
        uids,
        folder: optionalFolder(args.folder),
        archiveFolder: optionalFolder(args.archiveFolder, 'Archive'),
        confirm: true,
      });
    },
  ),

  defineTool(
    'qqmail_digest',
    'Produce the fixed daily digest: triage the window, render a Markdown report and (by default) save it under ~/.dsh/qqmail/digests/. Read-only for the mailbox.',
    {
      type: 'object',
      properties: {
        days: { type: 'integer', description: 'Lookback window in days (1-90, default 1).' },
        maxBodies: { type: 'integer', description: 'Body previews for actionable mail (0-40, default 8).' },
        save: { type: 'boolean', description: 'Write the Markdown file. Defaults to true.' },
      },
      additionalProperties: false,
    },
    async (args) => {
      const days = clampInt(args.days, 1, 1, 90);
      const triage = await runEngine({
        cmd: 'triage',
        days,
        scanLimit: 400,
        maxBodies: clampInt(args.maxBodies, 8, 0, 40),
      }, SCAN_TIMEOUT_MS);
      const generatedAt = new Date();
      const markdown = buildDigest(triage, { account: maskAccount(triage.account), generatedAt });
      const save = args.save !== false;
      const path = save ? await writeDigest(markdown, generatedAt) : null;
      return {
        ok: true,
        path,
        buckets: triage.buckets,
        scanned: triage.scanned,
        windowDays: days,
        markdown: markdown.slice(0, 6000),
        digestsOnDisk: await listDigests(5),
      };
    },
    SCAN_TIMEOUT_MS,
  ),
];

export const inject = ['tools'];

export function apply(ctx) {
  for (const definition of TOOLS) {
    ctx.effect(() => ctx.tools.register(definition));
  }
}

export const __testing = {
  ENGINE_PATH,
  buildDigest,
  clampInt,
  listDigests,
  maskAccount,
  parseEngineOutput,
  runEngine,
  setEnginePath,
  timestampSlug,
  uidList,
  writeDigest,
  DATA_DIR,
  DIGEST_DIR,
  TOOLS,
};

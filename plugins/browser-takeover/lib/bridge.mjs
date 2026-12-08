import { readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { request } from 'node:http';

export const VERSION = '0.1.0';
export const ROOT = process.env.BROWSER_TAKEOVER_HOME || join(homedir(), '.dsh', 'browser-takeover');
export const BRIDGE_FILE = join(ROOT, 'bridge.json');
export const AUDIT_FILE = join(ROOT, 'audit.jsonl');
export const SCREENSHOT_DIR = join(ROOT, 'screenshots');
export const MAX_BODY = 16 * 1024 * 1024;

export class BridgeError extends Error {
  constructor(message, code = 'bridge-error', details = {}) {
    super(message);
    this.name = 'BridgeError';
    this.code = code;
    Object.assign(this, details);
  }
}

/**
 * The bridge writes a JSON document with the loopback port and a 256-bit token.
 * Treat anything unexpected as "not installed" rather than guessing a port.
 */
export function readBridge() {
  return readBridgeFile(BRIDGE_FILE);
}

export function readBridgeFile(file) {
  let text;
  try {
    text = readFileSync(file, 'utf8');
    statSync(file);
  } catch {
    throw new BridgeError(
      '浏览器桥接还没装好：缺少 ' + file + '。先运行浏览器接管插件的安装步骤（复制宿主 + 注册 Native Messaging），再在 Chrome 里加载扩展。',
      'not-installed',
    );
  }
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new BridgeError('桥接凭据文件不是合法 JSON：' + file, 'bad-credential');
  }
  const port = data?.port;
  const token = data?.token;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new BridgeError('桥接凭据里的端口无效：' + JSON.stringify(port), 'bad-credential');
  }
  if (typeof token !== 'string' || !/^[a-f\d]{64}$/.test(token)) {
    throw new BridgeError('桥接凭据里的 token 无效（应为 64 位十六进制）', 'bad-credential');
  }
  const pid = Number.isInteger(data.pid) && data.pid > 0 ? data.pid : null;
  let insecure = false;
  try {
    const mode = statSync(file).mode & 0o777;
    insecure = (mode & 0o077) !== 0;
  } catch {}
  return { port, token, pid, version: typeof data.bridgeVersion === 'string' ? data.bridgeVersion : null, insecure };
}

function localRequest(conn, path, body, timeoutMs) {
  return new Promise((resolve, reject) => {
    const payload = body == null ? null : Buffer.from(JSON.stringify(body), 'utf8');
    const req = request(
      {
        host: '127.0.0.1',
        port: conn.port,
        path,
        method: payload ? 'POST' : 'GET',
        agent: false,
        headers: {
          Authorization: 'Bearer ' + conn.token,
          ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': payload.length } : {}),
        },
      },
      (res) => {
        let size = 0;
        const chunks = [];
        res.on('data', (chunk) => {
          size += chunk.length;
          if (size > 64 * 1024 * 1024) req.destroy(new BridgeError('桥接响应超过 64 MiB', 'too-large'));
          else chunks.push(chunk);
        });
        res.on('error', reject);
        res.on('end', () => {
          let data;
          try { data = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch {}
          resolve({ status: res.statusCode, data });
        });
      },
    );
    const timer = setTimeout(() => req.destroy(new BridgeError('桥接请求超时（' + timeoutMs + 'ms）', 'timeout')), timeoutMs);
    req.on('close', () => clearTimeout(timer));
    req.on('error', (error) => reject(error instanceof BridgeError ? error : new BridgeError('连不上本机桥接：' + error.message, 'unreachable')));
    req.end(payload);
  });
}

export async function health(conn = readBridge(), timeoutMs = 3000) {
  const result = await localRequest(conn, '/health', null, timeoutMs);
  if (result.status !== 200 || !result.data?.ok) {
    throw new BridgeError('桥接健康检查失败（HTTP ' + result.status + '）', 'unhealthy');
  }
  return result.data;
}

export async function rpc(conn, method, params = {}, timeoutMs = 52_000) {
  const result = await localRequest(conn, '/rpc', { method, params }, timeoutMs);
  if (result.status === 401) throw new BridgeError('桥接拒绝了凭据（401）：bridge.json 可能已过期，重启 DSH 或重新安装桥接。', 'unauthorized');
  if (result.status !== 200 || !result.data?.ok) {
    const text = String(result.data?.error || 'RPC ' + method + ' 失败（HTTP ' + result.status + '）');
    throw new BridgeError(text.replaceAll(conn.token, '[redacted]'), 'rpc-error', { pausedByUser: result.data?.pausedByUser === true });
  }
  return result.data.result;
}

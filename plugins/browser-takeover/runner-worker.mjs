import { parentPort, workerData } from 'node:worker_threads';
import { createHelpers } from './lib/helpers.mjs';

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const logs = [];
const calls = [];
const fmt = (value) => {
  if (typeof value === 'string') return value;
  try { return JSON.stringify(value); } catch { return String(value); }
};
const emit = (...args) => {
  if (logs.length < 200) logs.push(args.map(fmt).join(' ').slice(0, 2000));
};
globalThis.console = { log: emit, info: emit, warn: emit, error: emit, debug: emit };

const printable = (value) => {
  if (value === undefined) return null;
  try { return JSON.parse(JSON.stringify(value)); } catch { return String(value); }
};

try {
  const helpers = createHelpers({ onCall: (method) => { if (calls.length < 500) calls.push(method); } });
  const names = Object.keys(helpers);
  const run = new AsyncFunction(...names, workerData.script);
  const value = await run(...names.map((name) => helpers[name]));
  parentPort.postMessage({ ok: true, result: printable(value), logs, calls });
} catch (error) {
  parentPort.postMessage({ ok: false, error: String(error?.message || error), code: error?.code || 'script-error', logs, calls });
}

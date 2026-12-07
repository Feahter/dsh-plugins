/**
 * Verify a real Browser Takeover install without Chrome:
 * registration, manifest identity, installed runtime bytes, and a Native
 * Messaging probe that starts the host with PATH stripped, authenticates
 * /health and round-trips a large Unicode RPC.
 *
 *   node tools/verify-installed.mjs
 */
import assert from 'node:assert/strict';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXTENSION_ID, HOST_NAME, VERSION } from '../extension/shared.mjs';
import { chromeManifest, macNativeManifestDir, wrapPosixNode } from '../install.mjs';
import { probeNative } from './probe-native.mjs';

const source = fileURLToPath(new URL('../', import.meta.url));
const runtimePlan = ['host/main.mjs', 'host/http.mjs', 'host/native.mjs', 'extension/shared.mjs'];

try {
  if (process.platform !== 'darwin') throw new Error('This verifier covers the macOS install only');
  const home = realpathSync(homedir());
  const root = process.env.BROWSER_TAKEOVER_HOME || join(home, '.dsh', 'browser-takeover');
  const app = join(root, 'app');
  const wrapper = join(app, 'host', 'host.sh');
  const registered = join(macNativeManifestDir(home), HOST_NAME + '.json');

  const template = readFileSync(join(source, 'host', 'host.sh'), 'utf8');
  const expectedWrapper = wrapPosixNode(template, realpathSync(process.execPath));
  assert.ok(expectedWrapper.equals(readFileSync(wrapper)), 'Installed launcher differs from the expected wrapper');

  const hostManifest = JSON.parse(readFileSync(registered, 'utf8'));
  const expected = chromeManifest(JSON.parse(readFileSync(join(source, 'extension', 'manifest.json'), 'utf8')), wrapper);
  assert.deepEqual(hostManifest, expected);

  for (const entry of runtimePlan) {
    assert.ok(readFileSync(join(source, entry)).equals(readFileSync(join(app, entry))), 'Runtime readback mismatch: ' + entry);
    const expectedMode = entry.endsWith('.sh') ? 0o700 : 0o600;
    const mode = statSync(join(app, entry)).mode & 0o777;
    assert.equal(mode, expectedMode, 'Runtime mode mismatch: ' + entry + ' (0' + mode.toString(8) + ')');
  }

  const probe = await probeNative(wrapper);
  assert.equal(probe.bridgeVersion, VERSION);
  assert.equal(probe.bridgeMode, 0o600, 'bridge.json must be 0600');
  console.log('PASS: ' + HOST_NAME + ' registered for ' + EXTENSION_ID + ', ' + runtimePlan.length + ' runtime files match, launcher runs without PATH, authenticated /health on port ' + probe.port + ', bridge.json 0600, host exit ' + probe.nativeExit);
} catch (error) { console.error('[verify] ' + error.message); process.exitCode = 1; }

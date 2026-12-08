/**
 * Verify a real Browser Takeover install without Chrome: registration,
 * installed bytes/modes (via inspectInstall), and a Native Messaging probe that
 * starts the host with PATH stripped, authenticates /health and round-trips a
 * large Unicode RPC.
 *
 *   node tools/verify-installed.mjs
 */
import assert from "node:assert/strict";
import { readFileSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { HOST_NAME, VERSION } from "../extension/shared.mjs";
import { chromeManifest, inspectInstall } from "../install.mjs";
import { probeNative } from "./probe-native.mjs";

const source = fileURLToPath(new URL("../", import.meta.url));

try {
  if (process.platform !== "darwin") throw new Error("This verifier covers the macOS install only");
  const home = realpathSync(homedir());
  const report = inspectInstall({ home });
  assert.equal(report.ok, true, (report.issues[0] && report.issues[0].detail) || "install inspection failed");

  const wrapper = report.launcherPath;
  const hostManifest = JSON.parse(readFileSync(report.manifestPath, "utf8"));
  const expected = chromeManifest(JSON.parse(readFileSync(source + "extension/manifest.json", "utf8")), wrapper);
  assert.deepEqual(hostManifest, expected);
  assert.equal(hostManifest.name, HOST_NAME);

  const probe = await probeNative(wrapper);
  assert.equal(probe.bridgeVersion, VERSION);
  assert.equal(probe.bridgeMode, 0o600, "bridge.json must be 0600");
  console.log("PASS: " + HOST_NAME + " registered for " + expected.allowed_origins[0].replace(/^chrome-extension:\/\/|\/$/g, "") + ", " + report.checks.length + " install checks pass, launcher runs without PATH, authenticated /health on port " + probe.port + ", bridge.json 0600, host exit " + probe.nativeExit);
} catch (error) { console.error("[verify] " + error.message); process.exitCode = 1; }

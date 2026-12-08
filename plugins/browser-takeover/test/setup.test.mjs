import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { installHost, inspectInstall, resolveNode } from "../install.mjs";
import { detectSetup, formatSetup, verifySetup } from "../lib/setup.mjs";

const plugin = fileURLToPath(new URL("..", import.meta.url));
const darwin = process.platform === "darwin";

function tempHome() {
  const home = mkdtempSync(join(realpathSync(tmpdir()), "bt-setup-test-"));
  return { home, root: join(home, ".dsh", "browser-takeover"), done() { rmSync(home, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 }); } };
}

test("setup reports needs-host before the host is installed and never writes", { skip: !darwin }, async () => {
  const t = tempHome();
  try {
    const setup = await detectSetup({ home: t.home, root: t.root, probe: false });
    assert.equal(setup.stage, "needs-host");
    assert.equal(setup.ready, false);
    assert.equal(setup.steps.length, 4);
    assert.equal(setup.steps[0].done, false);
    assert.equal(setup.steps[1].done, false);
    assert.match(setup.next, /安装本机桥接/);
    assert.equal(existsSync(join(t.root, "app")), false);
    const verified = await verifySetup({ home: t.home, root: t.root, probe: false });
    assert.equal(verified.ok, false);
    assert.equal(verified.ready, false);
  } finally { t.done(); }
});

test("after installHost the guide advances to loading the extension", { skip: !darwin }, async () => {
  const t = tempHome();
  try {
    const installed = installHost({ home: t.home, root: t.root });
    assert.equal(existsSync(installed.launcherPath), true);
    const report = inspectInstall({ home: t.home, root: t.root });
    assert.equal(report.ok, true, report.issues.map((item) => item.detail).join("; "));
    const marker = JSON.parse(readFileSync(join(t.root, "app", ".browser-takeover-install.json"), "utf8"));
    assert.equal(marker.node, realpathSync(process.execPath), "the marker must record the launcher node");
    const setup = await detectSetup({ home: t.home, root: t.root, probe: false });
    assert.equal(setup.stage, "host-installed");
    assert.equal(setup.ready, false);
    assert.equal(setup.steps[0].done, true);
    assert.equal(setup.steps[1].done, false);
    assert.match(setup.next, /chrome:\/\/extensions/);
    assert.equal(setup.paths.extensionDir, join(plugin, "extension"));
    const guide = formatSetup(setup);
    assert.match(guide, /\[x\] 1\./);
    assert.match(guide, /chrome:\/\/extensions/);
    assert.match(guide, new RegExp(setup.paths.extensionDir.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  } finally { t.done(); }
});

test("resolveNode finds a real Node.js >= 20", () => {
  const node = resolveNode();
  assert.equal(typeof node.path, "string");
  assert.equal(Number(node.version.split(".")[0]) >= 20, true);
  assert.equal(existsSync(node.path), true);
});

test("installHost is idempotent and dry-run writes nothing", { skip: !darwin }, async () => {
  const t = tempHome();
  try {
    installHost({ home: t.home, root: t.root });
    const again = installHost({ home: t.home, root: t.root });
    assert.equal(existsSync(again.manifestPath), true);
    assert.equal(inspectInstall({ home: t.home, root: t.root }).ok, true);
    const fresh = tempHome();
    try {
      installHost({ home: fresh.home, root: fresh.root, dryRun: true });
      assert.equal(existsSync(join(fresh.root, "app")), false);
      assert.equal(existsSync(join(fresh.home, "Library")), false);
    } finally { fresh.done(); }
  } finally { t.done(); }
});

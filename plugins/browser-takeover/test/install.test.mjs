import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { installHost, inspectInstall } from "../install.mjs";

const plugin = fileURLToPath(new URL("..", import.meta.url));
const darwin = process.platform === "darwin";
const manifestName = "com.feahter.browser_takeover.json";

function tempHome() {
  const dir = mkdtempSync(join(realpathSync(tmpdir()), "bt-install-test-"));
  return { dir, done() { rmSync(dir, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 }); } };
}

function install(home, ...args) {
  const env = { ...process.env, HOME: home };
  delete env.BROWSER_TAKEOVER_HOME;
  return spawnSync(process.execPath, ["install.mjs", ...args], { cwd: plugin, env, encoding: "utf8" });
}

const app = (home) => join(home, ".dsh", "browser-takeover", "app");
const manifestPath = (home) => join(home, "Library", "Application Support", "Google", "Chrome", "NativeMessagingHosts", manifestName);

test("fresh install registers the manifest and is idempotent", { skip: !darwin }, () => {
  const t = tempHome();
  try {
    assert.equal(install(t.dir).status, 0);
    const first = install(t.dir);
    assert.equal(first.status, 0, first.stderr);
    const manifest = JSON.parse(readFileSync(manifestPath(t.dir), "utf8"));
    assert.equal(manifest.name, "com.feahter.browser_takeover");
    assert.equal(manifest.type, "stdio");
    assert.deepEqual(manifest.allowed_origins, ["chrome-extension://faphpoegpfdnamcolmggameiblbofdfm/"]);
    assert.equal(statSync(join(app(t.dir), "host", "host.sh")).mode & 0o777, 0o700);
    assert.equal(statSync(join(app(t.dir), "host", "main.mjs")).mode & 0o777, 0o600);
    assert.equal(statSync(manifestPath(t.dir)).mode & 0o777, 0o600);
    assert.equal(install(t.dir, "--check").status, 0);
  } finally { t.done(); }
});

test("--check fails when the launcher loses its execute bit", { skip: !darwin }, () => {
  const t = tempHome();
  try {
    assert.equal(install(t.dir).status, 0);
    chmodSync(join(app(t.dir), "host", "host.sh"), 0o644);
    const result = install(t.dir, "--check");
    assert.equal(result.status, 1);
    assert.match(result.stderr, /mode 0644/);
  } finally { t.done(); }
});

test("--check and install fail when a runtime file was modified", { skip: !darwin }, () => {
  const t = tempHome();
  try {
    assert.equal(install(t.dir).status, 0);
    const file = join(app(t.dir), "host", "main.mjs");
    writeFileSync(file, readFileSync(file, "utf8") + "\n// tampered\n");
    assert.equal(install(t.dir, "--check").status, 1);
    const reinstall = install(t.dir);
    assert.equal(reinstall.status, 1);
    assert.match(reinstall.stderr, /Will not overwrite an unowned or modified file/);
  } finally { t.done(); }
});

test("a semantically identical reordered manifest is accepted", { skip: !darwin }, () => {
  const t = tempHome();
  try {
    assert.equal(install(t.dir).status, 0);
    const manifest = JSON.parse(readFileSync(manifestPath(t.dir), "utf8"));
    const reordered = Object.fromEntries(Object.entries(manifest).reverse());
    writeFileSync(manifestPath(t.dir), JSON.stringify(reordered, null, 4));
    assert.equal(install(t.dir).status, 0);
    assert.equal(install(t.dir, "--check").status, 0);
  } finally { t.done(); }
});

test("a foreign manifest is refused", { skip: !darwin }, () => {
  const t = tempHome();
  try {
    assert.equal(install(t.dir).status, 0);
    writeFileSync(manifestPath(t.dir), JSON.stringify({ name: "com.other" }));
    const result = install(t.dir);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /another installation/);
  } finally { t.done(); }
});

test("--dry-run writes nothing", { skip: !darwin }, () => {
  const t = tempHome();
  try {
    const result = install(t.dir, "--dry-run");
    assert.equal(result.status, 0);
    assert.match(result.stdout, /\[dry-run\]/);
    assert.equal(existsSync(join(t.dir, ".dsh")), false);
    assert.equal(existsSync(manifestPath(t.dir)), false);
  } finally { t.done(); }
});
test("inspect uses the recorded launcher node, not the inspecting process", { skip: !darwin }, () => {
  const t = tempHome();
  try {
    const alt = join(t.dir, "alt-bin", "node");
    mkdirSync(join(t.dir, "alt-bin"), { recursive: true });
    copyFileSync(realpathSync(process.execPath), alt);
    chmodSync(alt, 0o755);
    installHost({ home: t.dir, root: join(t.dir, ".dsh", "browser-takeover"), node: alt });
    const marker = JSON.parse(readFileSync(join(app(t.dir), ".browser-takeover-install.json"), "utf8"));
    assert.equal(marker.node, realpathSync(alt));
    const report = inspectInstall({ home: t.dir });
    assert.equal(report.ok, true, report.issues.map((item) => item.detail).join("; "));
    assert.match(readFileSync(join(app(t.dir), "host", "host.sh"), "utf8"), new RegExp(realpathSync(alt).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  } finally { t.done(); }
});

test("reinstall repairs a manifest whose mode was changed", { skip: !darwin }, () => {
  const t = tempHome();
  try {
    installHost({ home: t.dir, root: join(t.dir, ".dsh", "browser-takeover") });
    chmodSync(manifestPath(t.dir), 0o644);
    assert.equal(install(t.dir, "--check").status, 1);
    assert.equal(install(t.dir).status, 0);
    assert.equal(statSync(manifestPath(t.dir)).mode & 0o777, 0o600);
    assert.equal(install(t.dir, "--check").status, 0);
  } finally { t.done(); }
});

test("a fresh root under /tmp (symlinked parent) is accepted", { skip: !darwin }, () => {
  const t = tempHome();
  const root = join("/tmp", "bt-fresh-" + Date.now() + "-" + Math.random().toString(16).slice(2));
  try {
    const result = installHost({ home: t.dir, root });
    assert.equal(existsSync(join(result.root, "app", "host", "host.sh")), true);
    assert.equal(result.root.startsWith("/private/tmp/"), true);
    assert.equal(inspectInstall({ home: t.dir, root }).ok, true);
  } finally {
    rmSync(realpathSync("/tmp") + "/" + root.split("/").pop(), { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
    t.done();
  }
});

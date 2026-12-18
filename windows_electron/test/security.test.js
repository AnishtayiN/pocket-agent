"use strict";
const assert = require("assert");
const path = require("path");
const os = require("os");
const { pathToFileURL } = require("url");
const { isTrustedRendererUrl, externalUrl, workspaceFilePath } = require("../src/lib/security");
const expectedFile = path.join(__dirname, "..", "renderer", "index.html");
const trusted = pathToFileURL(path.resolve(expectedFile)).href;
assert.strictEqual(isTrustedRendererUrl(trusted, expectedFile), true);
assert.strictEqual(isTrustedRendererUrl("https://attacker.invalid/renderer/index.html", expectedFile), false);
assert.strictEqual(isTrustedRendererUrl(trusted + "?inject=1", expectedFile), false);
assert.strictEqual(isTrustedRendererUrl("file:///tmp/other.html", expectedFile), false);
assert.strictEqual(externalUrl("https://example.com/a"), "https://example.com/a");
assert.strictEqual(externalUrl("mailto:hello@example.com"), "mailto:hello@example.com");
assert.strictEqual(externalUrl("mailto:bad"), null);
assert.strictEqual(externalUrl("http://"), null);
for (const unsafe of ["javascript:alert(1)", "file:///etc/passwd", "data:text/html,hi", "//attacker.invalid"]) assert.strictEqual(externalUrl(unsafe), null, unsafe);
const workspace = path.join(os.tmpdir(), "aura-safe-open");
assert.strictEqual(workspaceFilePath(path.join(workspace, "images", "x.png"), workspace), path.join(workspace, "images", "x.png"));
assert.strictEqual(workspaceFilePath(path.join(workspace, "..", "outside.exe"), workspace), null);
assert.strictEqual(workspaceFilePath(workspace, workspace), null);

/* --- سخت‌سازی: میزبانِ نشانی file: --- */
/* pathname یکسان است اما میزبان «attacker-host» است؛ Chromium این را مسیر
   UNC روی اشتراک شبکهٔ مهاجم باز می‌کند، نه فایل محلی برنامه. */
assert.strictEqual(isTrustedRendererUrl("file://attacker-host" + new URL(trusted).pathname, expectedFile), false);
assert.strictEqual(isTrustedRendererUrl("file://localhost" + new URL(trusted).pathname, expectedFile), true);

/* --- سخت‌سازی: پیوند نمادین داخل فضای کاری نباید به بیرون فرار کند --- */
const fs = require("fs");
const realTmp = fs.mkdtempSync(path.join(os.tmpdir(), "aura-symlink-"));
const realWorkspace = path.join(realTmp, "workspace");
const outside = path.join(realTmp, "outside");
fs.mkdirSync(realWorkspace);
fs.mkdirSync(outside);
fs.writeFileSync(path.join(outside, "secret.txt"), "secret");
fs.symlinkSync(path.join(outside, "secret.txt"), path.join(realWorkspace, "link.txt"));
assert.strictEqual(workspaceFilePath(path.join(realWorkspace, "link.txt"), realWorkspace), null,
  "پیوند نمادینِ داخل فضای کاری که به بیرون اشاره می‌کند باید رد شود");
fs.writeFileSync(path.join(realWorkspace, "ok.txt"), "ok");
assert.strictEqual(workspaceFilePath(path.join(realWorkspace, "ok.txt"), realWorkspace),
  path.join(realWorkspace, "ok.txt"), "فایل واقعیِ داخل فضای کاری باید آزاد بماند");

/* --- سخت‌سازی: پسوندهای اجراییِ هم‌خانواده --- */
const { isExecutablePath } = require("../src/lib/security");
for (const ext of [".hta", ".com", ".pif", ".cpl", ".msc", ".reg", ".wsf", ".wsh", ".jar",
  ".url", ".scf", ".appref-ms", ".application", ".xll", ".wll", ".msp"]) {
  assert.strictEqual(isExecutablePath("payload" + ext), true, ext);
  assert.strictEqual(isExecutablePath("payload" + ext.toUpperCase()), true, ext.toUpperCase());
}
for (const ext of [".png", ".txt", ".pdf", ".md", ".jpg", ".mp3", ".zip", ".html"]) {
  assert.strictEqual(isExecutablePath("payload" + ext), false, ext);
}
console.log("  ✓ IPC origin, external URL and workspace-open security checks");

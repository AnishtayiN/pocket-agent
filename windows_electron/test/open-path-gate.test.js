"use strict";
/*
 * تست گیت open-path — Finding 6 (P1):
 * shell.openPath روی یک فایل .exe آن را «اجرا» می‌کند، نه فقط باز می‌کند؛
 * پس هندلر open-path در main.js نباید هیچ فایل اجرایی داخل فضای کاری را
 * به shell.openPath برساند — مدلی که با run_python یک exe ساخته/دانلود
 * کرده باشد، با یک فراخوانی open-path آن را اجرا می‌کرد.
 * گیت در src/lib/security.js (isExecutablePath) زندگی می‌کند تا بدون
 * Electron و مستقیم قابل تست باشد؛ هندلر main.js فقط آن را صدا می‌زند.
 * بدون شبکه و بدون Electron واقعی؛ main.js با استاب Electron بارگذاری
 * می‌شود (الگوی test/main-ready-to-show.test.js).
 * اجرا:
 *   node test/open-path-gate.test.js
 * خروجی سبز: همهٔ assertها رد شوند؛ خروجی قرمز: علت چاپ می‌شود.
 */
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const Module = require("module");
const { pathToFileURL } = require("url");

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "aura-open-path-"));
process.env.AURA_DATA_DIR = tmpDir;

const { isExecutablePath } = require("../src/lib/security");
const { workspaceDir } = require("../src/lib/storage");

const DENIED = [".exe", ".bat", ".cmd", ".ps1", ".scr", ".msi", ".vbs", ".js", ".lnk"];
const SAFE = [".png", ".txt", ".pdf", ".md", ".jpg", ".mp3", ".zip"];

let passed = 0;
function ok(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(function () { passed += 1; console.log("  ✓ " + name); })
    .catch(function (e) {
      console.error("  ✗ " + name + " → " + e.message);
      process.exitCode = 1;
    });
}

/* ---------- استاب حداقلی Electron؛ هندلرهای ipcMain ضبط می‌شوند ---------- */
function makeElectronStub() {
  const handlers = {};
  const openPathCalls = [];
  const win = {
    destroyed: false,
    show: function () {},
    isDestroyed: function () { return this.destroyed; },
    loadFile: function () {},
    webContents: {
      send: function () {},
      setWindowOpenHandler: function () {},
      on: function () {},
    },
    once: function () {},
    on: function () {},
  };
  return {
    handlers: handlers,
    openPathCalls: openPathCalls,
    app: {
      whenReady: function () { return Promise.resolve(); },
      on: function () {},
      quit: function () {},
    },
    BrowserWindow: function () { return win; },
    ipcMain: { handle: function (channel, fn) { handlers[channel] = fn; } },
    dialog: {
      showSaveDialog: async function () { return { canceled: true }; },
      showOpenDialog: async function () { return { canceled: true }; },
      showMessageBox: async function () { return {}; },
    },
    clipboard: { readText: function () { return ""; } },
    shell: {
      openExternal: async function () { return null; },
      openPath: async function (p) { openPathCalls.push(p); return null; },
    },
  };
}

async function main() {
  const workspace = workspaceDir();
  fs.mkdirSync(workspace, { recursive: true });

  await ok("گیت: هر ۹ پسوند اجرایی در حروف کوچک رد می‌شود", function () {
    for (const ext of DENIED) assert.strictEqual(isExecutablePath("file" + ext), true, ext);
  });
  await ok("گیت: پسوندهای اجرایی در حروف بزرگ و مخلوط هم رد می‌شوند", function () {
    for (const ext of DENIED) {
      assert.strictEqual(isExecutablePath("file" + ext.toUpperCase()), true, ext.toUpperCase());
      assert.strictEqual(isExecutablePath("file" + ext[0] + ext.slice(1).toUpperCase()), true, ext);
    }
  });
  await ok("گیت: پسوند نهایی واقعی ملاک است — file.txt.exe رد، file.exe.txt آزاد", function () {
    assert.strictEqual(isExecutablePath("file.txt.exe"), true);
    assert.strictEqual(isExecutablePath("file.exe.txt"), false);
    assert.strictEqual(isExecutablePath("archive.tar.bat"), true);
  });
  await ok("گیت: پسوندهای بی‌خطر و فایل بدون پسوند آزادند", function () {
    for (const ext of SAFE) assert.strictEqual(isExecutablePath("file" + ext), false, ext);
    assert.strictEqual(isExecutablePath("README"), false);
    assert.strictEqual(isExecutablePath(""), false);
    assert.strictEqual(isExecutablePath(null), false);
  });
  await ok("گیت: نقطه/فاصلهٔ پایانی پسوند اجرایی را پنهان نمی‌کند — evil.exe. و evil.exe  و evil.BAT. رد می‌شوند", function () {
    // ویندوز نقطه‌ها و فاصله‌های پایانی جزء آخر مسیر را حذف می‌کند، پس
    // evil.exe. همان evil.exe است؛ گیت باید قبل از extname نرمال‌سازی کند.
    assert.strictEqual(isExecutablePath("evil.exe."), true, "evil.exe.");
    assert.strictEqual(isExecutablePath("evil.exe "), true, "evil.exe ");
    assert.strictEqual(isExecutablePath("evil.BAT."), true, "evil.BAT.");
    assert.strictEqual(isExecutablePath("evil.exe.."), true, "evil.exe..");
    assert.strictEqual(isExecutablePath("evil.exe. "), true, "evil.exe. ");
    assert.strictEqual(isExecutablePath("evil.bat\t"), true, "evil.bat<TAB>");
    // نقطه/فاصلهٔ پایانیِ فایل بی‌خطر، پسوند اجرایی نمی‌سازد
    assert.strictEqual(isExecutablePath("file.txt."), false, "file.txt.");
    assert.strictEqual(isExecutablePath("file."), false, "file.");
  });

  /* ---------- هندلر open-path در main.js ---------- */
  const stub = makeElectronStub();
  const origLoad = Module._load;
  Module._load = function (request, _parent, _isMain) {
    if (request === "electron") return stub;
    return origLoad.apply(this, arguments);
  };
  try {
    require("../src/main");
  } finally {
    Module._load = origLoad;
  }
  for (let i = 0; i < 5; i++) await new Promise(function (r) { setImmediate(r); });
  const openPathHandler = stub.handlers["open-path"];
  /* Finding 10: هندلرها فقط event رندررِ معتبر را می‌پذیرند؛ این تست‌ها رندررِ واقعی را شبیه‌سازی می‌کنند. */
  const trustedEvent = { senderFrame: { url: pathToFileURL(path.resolve(__dirname, "..", "renderer", "index.html")).href } };
  assert.ok(typeof openPathHandler === "function", "هندلر open-path باید در main.js ثبت شده باشد");

  await ok("هندلر: فایل .exe داخل فضای کاری هرگز به shell.openPath نمی‌رسد", async function () {
    stub.openPathCalls.length = 0;
    const res = await openPathHandler(trustedEvent, path.join(workspace, "evil.exe"));
    assert.strictEqual(stub.openPathCalls.length, 0, "shell.openPath نباید صدا زده شود");
    assert.strictEqual(res.ok, false);
    assert.ok(typeof res.reason === "string" && res.reason.length > 0, "پیام رد باید فارسی و غیرخالی باشد");
  });
  await ok("هندلر: .BAT با حروف بزرگ هم رد می‌شود و shell.openPath صدا نمی‌خورد", async function () {
    stub.openPathCalls.length = 0;
    const res = await openPathHandler(trustedEvent, path.join(workspace, "evil.BAT"));
    assert.strictEqual(stub.openPathCalls.length, 0, "shell.openPath نباید صدا زده شود");
    assert.strictEqual(res.ok, false);
  });
  await ok("هندلر: فایل اجرایی بیرون از فضای کاری هم باز نمی‌شود", async function () {
    stub.openPathCalls.length = 0;
    const res = await openPathHandler(trustedEvent, path.join(os.tmpdir(), "outside.exe"));
    assert.strictEqual(stub.openPathCalls.length, 0, "shell.openPath نباید صدا زده شود");
    assert.strictEqual(res.ok, false);
  });
  await ok("هندلر: فایل بی‌خطر (.png) مثل قبل باز می‌شود", async function () {
    stub.openPathCalls.length = 0;
    const target = path.join(workspace, "pic.png");
    const res = await openPathHandler(trustedEvent, target);
    assert.strictEqual(res.ok, true);
    assert.deepStrictEqual(stub.openPathCalls, [target]);
  });
  await ok("هندلر: file.exe.txt آزاد است و باز می‌شود", async function () {
    stub.openPathCalls.length = 0;
    const target = path.join(workspace, "file.exe.txt");
    const res = await openPathHandler(trustedEvent, target);
    assert.strictEqual(res.ok, true);
    assert.deepStrictEqual(stub.openPathCalls, [target]);
  });
  await ok("هندلر: evil.exe. و evil.exe  و evil.BAT. رد می‌شوند و shell.openPath صدا نمی‌خورد", async function () {
    for (const name of ["evil.exe.", "evil.exe ", "evil.BAT."]) {
      stub.openPathCalls.length = 0;
      const res = await openPathHandler(trustedEvent, path.join(workspace, name));
      assert.strictEqual(stub.openPathCalls.length, 0, name + ": shell.openPath نباید صدا زده شود");
      assert.strictEqual(res.ok, false, name + ": باید رد شود");
    }
  });

  console.log("\nنتیجه: " + passed + " تست سبز");
  process.exit(process.exitCode ? 1 : 0);
}
main().catch(function (err) { console.error(err); process.exitCode = 1; process.exit(1); });

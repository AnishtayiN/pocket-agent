"use strict";
/*
 * تست گیت فرستندهٔ IPC — Finding 10 (P1):
 * security.js و isTrustedRendererUrl فقط در will-navigate استفاده می‌شدند؛
 * هیچ‌کدام از هندلرهای ipcMain.handle بررسی نمی‌کردند که فرستنده واقعاً
 * رندررِ خود برنامه (renderer/index.html) است یا یک فریم خارجی.
 * گیت در src/lib/security.js زندگی می‌کند (assertTrustedIpcSender) و
 * هر ۲۰ هندلر main.js پیش از هر کاری آن را صدا می‌زنند؛ fail-closed:
 * نبودِ senderFrame هم رد می‌شود، نه آزاد.
 * بدون شبکه و بدون Electron واقعی؛ main.js با استاب Electron بارگذاری
 * می‌شود (الگوی test/main-ready-to-show.test.js).
 * اجرا:
 *   node test/ipc-sender.test.js
 * خروجی سبز: همهٔ assertها رد شوند؛ خروجی قرمز: علت چاپ می‌شود.
 */
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { pathToFileURL } = require("url");
const Module = require("module");

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "aura-ipc-sender-"));
process.env.AURA_DATA_DIR = tmpDir;

const { assertTrustedIpcSender, IPC_SENDER_DENIED } = require("../src/lib/security");

const rendererFile = path.join(__dirname, "..", "renderer", "index.html");
const TRUSTED_URL = pathToFileURL(path.resolve(rendererFile)).href;
const FOREIGN_URL = "https://attacker.invalid/renderer/index.html";

const trustedEvent = { senderFrame: { url: TRUSTED_URL } };
const foreignEvent = { senderFrame: { url: FOREIGN_URL } };
const noFrameEvent = {};
const noEvent = undefined;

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

/* ---------- استاب حداقلی Electron (فقط همان‌قدر که main.js لازم دارد) ---------- */
function makeElectronStub() {
  const handlers = {};
  const win = {
    shown: false,
    destroyed: false,
    show: function () { this.shown = true; },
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
    win: win,
    handlers: handlers,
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
    clipboard: { readText: function () { return "clipboard-text"; } },
    shell: {
      openExternal: async function () { return null; },
      openPath: async function () { return null; },
    },
  };
}

/* فراخوانی هندلر با event داده‌شده؛ خطا (پرتاب همگام یا promise ردشده) برگردانده می‌شود،
   نه پرتاب — تا بتوان پیام خطا را با خطای گیت مقایسه کرد. */
async function invoke(handlers, channel, event, arg) {
  const fn = handlers[channel];
  assert.strictEqual(typeof fn, "function", "هندلر " + channel + " باید ثبت شده باشد");
  try {
    const result = await fn(event, arg);
    return { rejected: false, result: result };
  } catch (e) {
    return { rejected: true, error: e };
  }
}
function isGuardRejection(out) {
  return out.rejected && out.error && out.error.message === IPC_SENDER_DENIED;
}

/* همهٔ هندلرهای ثبت‌شده در main.js — دقیقاً همین ۲۰ تا؛ اگر هندلری اضافه یا کم شد
   این تست باید به‌روز شود (شمارش، بخشی از گیت است). */
const CHANNELS = ["bootstrap", "send", "stop", "python-confirm-reply", "new-chat",
  "history-get", "memory-get", "memory-save", "agent-rename", "auto-speak", "set-api-key", "set-provider",
  "skills-get", "skills-clear", "export-chat",
  "attach-file", "clipboard-read", "open-external", "open-path", "dialog-message"];

/* آرگومان دومِ بی‌خطر برای هندلرهایی که ورودی می‌گیرند (با event معتبر). */
function safeArg(channel) {
  if (channel === "send") return "سلام";
  if (channel === "memory-save") return ["واقعیت تست"];
  if (channel === "agent-rename") return "آورا";
  if (channel === "auto-speak") return true;
  if (channel === "set-api-key") return "test-key";
  if (channel === "set-provider") return ["https://example.com/v1", "model-x"];
  if (channel === "open-external") return "https://example.com";
  if (channel === "open-path") return path.join(tmpDir, "x.txt");
  if (channel === "dialog-message") return { title: "ت", message: "م" };
  if (channel === "python-confirm-reply") return { requestId: "no-such-id", allowed: false, always: false };
  return undefined;
}

async function main() {
  /* --- تست مستقیم گیت (بدون Electron) --- */
  await ok("گیت: event رندررِ معتبر رد نمی‌شود", function () {
    assertTrustedIpcSender(trustedEvent, rendererFile);
  });
  await ok("گیت: فریم خارجی (https) رد می‌شود", function () {
    assert.throws(function () { assertTrustedIpcSender(foreignEvent, rendererFile); }, function (e) { return e.message === IPC_SENDER_DENIED; });
  });
  await ok("گیت: نبودِ senderFrame رد می‌شود (fail-closed)", function () {
    assert.throws(function () { assertTrustedIpcSender(noFrameEvent, rendererFile); }, function (e) { return e.message === IPC_SENDER_DENIED; });
  });
  await ok("گیت: نبودِ event رد می‌شود (fail-closed)", function () {
    assert.throws(function () { assertTrustedIpcSender(noEvent, rendererFile); }, function (e) { return e.message === IPC_SENDER_DENIED; });
  });
  await ok("گیت: نشانی معتبر با query رد می‌شود", function () {
    assert.throws(function () { assertTrustedIpcSender({ senderFrame: { url: TRUSTED_URL + "?inject=1" } }, rendererFile); }, function (e) { return e.message === IPC_SENDER_DENIED; });
  });

  /* --- بارگذاری main.js با استاب Electron --- */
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
  for (let i = 0; i < 5; i++) await new Promise(function (r) { setImmediate(r); }); // app.whenReady().then(createWindow)

  await ok("دقیقاً ۲۰ هندلر ipcMain.handle ثبت شده است", function () {
    assert.deepStrictEqual(Object.keys(stub.handlers).sort(), CHANNELS.slice().sort());
  });

  /* --- هر هندلر: فریم خارجی و نبودِ فریم رد می‌شوند --- */
  for (const channel of CHANNELS) {
    await ok("هندلر " + channel + ": فریم خارجی رد می‌شود", async function () {
      const out = await invoke(stub.handlers, channel, foreignEvent);
      assert.ok(isGuardRejection(out), channel + " باید با خطای گیت رد شود، اما شد: " + JSON.stringify(out.rejected ? out.error.message : out.result));
    });
    await ok("هندلر " + channel + ": نبودِ senderFrame رد می‌شود", async function () {
      const out = await invoke(stub.handlers, channel, noFrameEvent);
      assert.ok(isGuardRejection(out), channel + " باید با خطای گیت رد شود، اما شد: " + JSON.stringify(out.rejected ? out.error.message : out.result));
    });
  }

  /* --- هر هندلر: event رندررِ معتبر از گیت می‌گذرد --- */
  for (const channel of CHANNELS) {
    await ok("هندلر " + channel + ": رندررِ معتبر از گیت می‌گذرد", async function () {
      /* «send» ایجنت را راه می‌اندازد (شبکه)؛ گذشتن از گیت را با مسابقهٔ زمانی
         می‌سنجیم: اگر تا ۱۵ ثانیه هیچ خطای گیتی نیامد، هندلر از گیت گذشته است. */
      if (channel === "send") {
        const raced = await Promise.race([
          invoke(stub.handlers, channel, trustedEvent).then(function (out) { return { done: true, out: out }; }),
          new Promise(function (r) { setTimeout(function () { r({ done: false }); }, 15000); }),
        ]);
        /* تایم‌اوت یعنی گذشتن از گیت اثبات نشده است: تست باید قرمز شود، نه اینکه
           بی‌صدا رد شود (قبلاً این شاخه فقط return می‌کرد و تست سبزِ پوچ می‌داد).
           در این حالت promise ی invoke هنوز در حال اجراست؛ process.exit در پایان
           فایل آن را پاک می‌کند، پس نیازی به لغوِ صریح نیست. */
        assert.ok(raced.done, "send timed out — guard passage unproven");
        assert.ok(!isGuardRejection(raced.out), "send با event معتبر نباید با خطای گیت رد شود");
        return;
      }
      const out = await invoke(stub.handlers, channel, trustedEvent, safeArg(channel));
      assert.ok(!isGuardRejection(out), channel + " با event معتبر نباید با خطای گیت رد شود");
    });
  }

  console.log("\nنتیجه: " + passed + " تست سبز");
  process.exit(process.exitCode ? 1 : 0);
}
main().catch(function (err) { console.error(err); process.exitCode = 1; process.exit(1); });

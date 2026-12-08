"use strict";
/*
 * تست پیوست فایل — Finding 8 (P1):
 * main.js پیش‌تر کل فایل را با readFileSync می‌خواند و بعد به ۱۵٬۰۰۰
 * کاراکتر می‌برید؛ انتخاب یک فایل ۲ گیگابایتی حافظهٔ فرایند اصلی را پر
 * می‌کرد و برنامه قفل/کرش می‌کرد.
 * منطق پیوست در src/lib/attach.js زندگی می‌کند تا بدون Electron و
 * مستقیم قابل تست باشد؛ هندلر main.js فقط آن را صدا می‌زند.
 * قوانین:
 *   - سقف اندازه: ۲ مگابایت (۲٬۰۹۷٬۱۵۲ بایت) — بزرگ‌تر رد می‌شود، بدون
 *     اینکه خوانده شود (stat اول، read بعد).
 *   - باینری: اگر در ۸ کیلوبایت اول بایت NUL (\0) باشد، فایل باینری
 *     است و رد می‌شود.
 *   - فایل متنی کوچک مثل قبل برمی‌گردد، بریده‌شده به ۱۵٬۰۰۰ کاراکتر.
 * بدون شبکه و بدون Electron واقعی برای بخش واحد؛ بخش هندلر با استاب
 * Electron (الگوی test/open-path-gate.test.js) بارگذاری می‌شود.
 * اجرا:
 *   node test/attach-file.test.js
 */
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const Module = require("module");
const { pathToFileURL } = require("url");

const { readAttachedFile, ATTACH_MAX_BYTES, ATTACH_BINARY_PROBE_BYTES } = require("../src/lib/attach");

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "aura-attach-"));
process.env.AURA_DATA_DIR = tmpDir;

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

/* fs جعلی: statSync اندازهٔ دلخواه می‌دهد و readFileSync فراخوانی را ثبت می‌کند */
function fakeFs(size, contentBuffer) {
  let reads = 0;
  return {
    reads: function () { return reads; },
    statSync: function () { return { size: size }; },
    readFileSync: function () { reads += 1; return contentBuffer; },
  };
}

async function main() {
  await ok("سقف: ۲٬۰۹۷٬۱۵۲ بایت است", function () {
    assert.strictEqual(ATTACH_MAX_BYTES, 2 * 1024 * 1024);
    assert.strictEqual(ATTACH_BINARY_PROBE_BYTES, 8192);
  });

  await ok("فایل بزرگ‌تر از ۲ مگابایت بدون خوانده شدن رد می‌شود", function () {
    const fake = fakeFs(ATTACH_MAX_BYTES + 1, Buffer.from("x"));
    const res = readAttachedFile("big.iso", fake);
    assert.strictEqual(fake.reads(), 0, "readFileSync نباید برای فایل بزرگ صدا زده شود");
    assert.strictEqual(res.ok, false);
    assert.match(res.reason, /۲ مگابایت/);
  });

  await ok("فایل دقیقاً ۲ مگابایتی پذیرفته می‌شود", function () {
    const fake = fakeFs(ATTACH_MAX_BYTES, Buffer.from("سلام"));
    const res = readAttachedFile("exact.txt", fake);
    assert.strictEqual(res.ok, true);
    assert.strictEqual(res.content, "سلام");
    assert.strictEqual(res.name, "exact.txt");
  });

  await ok("بایت NUL در ۸ کیلوبایت اول یعنی فایل باینری و رد می‌شود", function () {
    const buf = Buffer.alloc(1000, 65); buf[100] = 0;
    const fake = fakeFs(buf.length, buf);
    const res = readAttachedFile("photo.png", fake);
    assert.strictEqual(res.ok, false);
    assert.match(res.reason, /باینری/);
  });

  await ok("بایت NUL بعد از ۸ کیلوبایت اول، فایل را باینری نمی‌کند", function () {
    const buf = Buffer.alloc(9000, 65); buf[8192] = 0;
    const fake = fakeFs(buf.length, buf);
    const res = readAttachedFile("text.txt", fake);
    assert.strictEqual(res.ok, true);
    assert.strictEqual(res.content.length, 9000);
  });

  await ok("فایل متنی کوچک واقعاً خوانده می‌شود و به ۱۵٬۰۰۰ کاراکتر بریده می‌شود", function () {
    const p = path.join(tmpDir, "long.txt");
    fs.writeFileSync(p, "ب".repeat(20000), "utf8");
    const res = readAttachedFile(p);
    assert.strictEqual(res.ok, true);
    assert.strictEqual(res.name, "long.txt");
    assert.strictEqual(res.content.length, 15000);
  });

  await ok("فایل باینری واقعی (با NUL) رد می‌شود", function () {
    const p = path.join(tmpDir, "bin.dat");
    fs.writeFileSync(p, Buffer.concat([Buffer.from("MZ"), Buffer.from([0, 1, 2, 3])]));
    const res = readAttachedFile(p);
    assert.strictEqual(res.ok, false);
    assert.match(res.reason, /باینری/);
  });

  /* ---------- هندلر attach-file در main.js (استاب Electron) ---------- */
  const handlers = {};
  let nextFile = null;
  const win = {
    destroyed: false,
    show: function () {}, isDestroyed: function () { return this.destroyed; },
    loadFile: function () {},
    webContents: { send: function () {}, setWindowOpenHandler: function () {}, on: function () {} },
    once: function () {}, on: function () {},
  };
  const stub = {
    app: { whenReady: function () { return Promise.resolve(); }, on: function () {}, quit: function () {} },
    BrowserWindow: function () { return win; },
    ipcMain: { handle: function (channel, fn) { handlers[channel] = fn; } },
    dialog: {
      showSaveDialog: async function () { return { canceled: true }; },
      showOpenDialog: async function () { return nextFile ? { canceled: false, filePaths: [nextFile] } : { canceled: true }; },
      showMessageBox: async function () { return {}; },
    },
    clipboard: { readText: function () { return ""; } },
    shell: { openExternal: async function () { return null; }, openPath: async function () { return null; } },
  };
  const origLoad = Module._load;
  Module._load = function (request, _parent, _isMain) {
    if (request === "electron") return stub;
    return origLoad.apply(this, arguments);
  };
  try { require("../src/main"); } finally { Module._load = origLoad; }
  for (let i = 0; i < 5; i++) await new Promise(function (r) { setImmediate(r); });
  const attachHandler = handlers["attach-file"];
  const trustedEvent = { senderFrame: { url: pathToFileURL(path.resolve(__dirname, "..", "renderer", "index.html")).href } };
  assert.ok(typeof attachHandler === "function", "هندلر attach-file باید در main.js ثبت شده باشد");

  await ok("هندلر: فایل بزرگ‌تر از ۲ مگابایت با پیام فارسی رد می‌شود", async function () {
    const p = path.join(tmpDir, "huge.bin");
    const fd = fs.openSync(p, "w");
    fs.writeSync(fd, Buffer.alloc(1024, 65), 0, 1024, 0);
    fs.ftruncateSync(fd, ATTACH_MAX_BYTES + 1);
    fs.closeSync(fd);
    nextFile = p;
    const res = await attachHandler(trustedEvent);
    assert.strictEqual(res.ok, false);
    assert.match(res.reason, /۲ مگابایت/);
  });

  await ok("هندلر: فایل متنی کوچک پیوست می‌شود", async function () {
    const p = path.join(tmpDir, "note.txt");
    fs.writeFileSync(p, "سلام دنیا", "utf8");
    nextFile = p;
    const res = await attachHandler(trustedEvent);
    assert.strictEqual(res.ok, true);
    assert.strictEqual(res.name, "note.txt");
    assert.strictEqual(res.content, "سلام دنیا");
  });

  console.log("\nنتیجه: " + passed + " تست سبز");
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_e) {}
}

main();

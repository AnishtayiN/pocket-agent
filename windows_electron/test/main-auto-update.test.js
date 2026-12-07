"use strict";
/*
 * تست به‌روزرسانی خودکار فرایند اصلی — Finding 37 (P3):
 * main.js باید با electron-updater (فید GitHub Releases) دقیقاً یک بار
 * هنگام آماده‌شدن برنامه بررسی به‌روزرسانی کند؛ دانلود در پس‌زمینه
 * انجام شود و با آماده‌شدن نسخهٔ جدید، دیالوگ فارسی نشان داده شود؛
 * نصب فقط با تأیید کاربر (quitAndInstall) انجام شود، نه با «بعداً».
 * خطای بررسی (آفلاین / نبود انتشار تازه) هرگز دیالوگ نشان نمی‌دهد و
 * خراب‌بودن ماژول electron-updater هم راه‌اندازی را خراب نمی‌کند.
 * main.js با استاب Electron و electron-updater در همین پروسهٔ node
 * بارگذاری می‌شود (بدون Electron واقعی) و رویدادهای autoUpdater
 * مستقیم آتش زده می‌شوند — همان الگوی main-ready-to-show.test.js.
 * اجرا:
 *   node test/main-auto-update.test.js
 * خروجی سبز: همهٔ assertها رد شوند؛ خروجی قرمز: علت چاپ می‌شود.
 */
const assert = require("assert");
const Module = require("module");

/* ---------- استاب حداقلی Electron (فقط همان‌قدر که main.js لازم دارد) ---------- */
function makeElectronStub() {
  const events = [];
  const handlers = {};
  const win = {
    shown: false,
    destroyed: false,
    show: function () {
      this.shown = true;
    },
    isDestroyed: function () {
      return this.destroyed;
    },
    loadFile: function () {},
    webContents: {
      send: function (channel, payload) {
        events.push({ channel: channel, payload: payload });
      },
      setWindowOpenHandler: function () {},
      on: function () {},
    },
    once: function (type, fn) {
      handlers[type] = fn;
    },
    on: function (type, fn) {
      handlers[type] = fn;
    },
  };
  const dialogCalls = [];
  return {
    win: win,
    events: events,
    handlers: handlers,
    dialogCalls: dialogCalls,
    dialogResponse: 0,
    app: {
      whenReady: function () {
        return Promise.resolve();
      },
      on: function () {},
      quit: function () {},
    },
    BrowserWindow: function () {
      return win;
    },
    ipcMain: { handle: function () {} },
    dialog: {
      showSaveDialog: async function () {
        return { canceled: true };
      },
      showOpenDialog: async function () {
        return { canceled: true };
      },
      showMessageBox: async function (_winArg, opts) {
        dialogCalls.push(opts || {});
        return { response: this.dialogResponse };
      },
    },
    clipboard: {
      readText: function () {
        return "";
      },
    },
    shell: {
      openExternal: async function () {
        return null;
      },
      openPath: async function () {
        return null;
      },
    },
  };
}

/* ---------- استاب electron-updater ---------- */
function makeUpdaterStub() {
  const listeners = {};
  const stub = {
    checkCalls: 0,
    quitCalls: 0,
    autoDownload: undefined,
    autoInstallOnAppQuit: undefined,
    on: function (event, fn) {
      (listeners[event] = listeners[event] || []).push(fn);
      return this;
    },
    checkForUpdates: function () {
      this.checkCalls += 1;
      return Promise.resolve({});
    },
    quitAndInstall: function () {
      this.quitCalls += 1;
    },
    fire: function (event, arg) {
      (listeners[event] || []).forEach(function (fn) {
        fn(arg);
      });
    },
    listenerCount: function (event) {
      return (listeners[event] || []).length;
    },
  };
  return stub;
}

function flush() {
  let p = Promise.resolve();
  for (let i = 0; i < 10; i++)
    p = p.then(function () {
      return new Promise(function (r) {
        setImmediate(r);
      });
    });
  return p;
}

let passed = 0;
function ok(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(function () {
      passed += 1;
      console.log("  ✓ " + name);
    })
    .catch(function (e) {
      console.error("  ✗ " + name + " → " + e.message);
      process.exitCode = 1;
    });
}

/* main.js را با استاب‌های داده‌شده تازه بارگذاری می‌کند (کش را پاک می‌کند). */
function loadMain(electronStub, updaterStubOrThrow) {
  delete require.cache[require.resolve("../src/main")];
  const origLoad = Module._load;
  Module._load = function (request, _parent, _isMain) {
    if (request === "electron") return electronStub;
    if (request === "electron-updater") {
      if (updaterStubOrThrow instanceof Error) throw updaterStubOrThrow;
      return { autoUpdater: updaterStubOrThrow };
    }
    return origLoad.apply(this, arguments);
  };
  try {
    require("../src/main");
  } finally {
    Module._load = origLoad;
  }
  return flush();
}

async function main() {
  const stub = makeElectronStub();
  const updater = makeUpdaterStub();
  /* showMessageBox به this استاب نیاز دارد (dialogResponse) — متد را بایند می‌کنیم. */
  stub.dialog.showMessageBox = stub.dialog.showMessageBox.bind(stub);
  await loadMain(stub, updater);

  await ok("بررسی به‌روزرسانی دقیقاً یک بار هنگام آماده‌شدن برنامه فراخوانی می‌شود", function () {
    assert.strictEqual(
      updater.checkCalls,
      1,
      "checkForUpdates باید دقیقاً یک بار صدا زده شود، ولی " + updater.checkCalls + " بار صدا زده شد"
    );
    assert.strictEqual(updater.autoDownload, true, "autoDownload باید true باشد (دانلود در پس‌زمینه)");
    assert.strictEqual(
      updater.autoInstallOnAppQuit,
      false,
      "autoInstallOnAppQuit باید false باشد (نصب بدون تأیید، غافلگیرکننده نباشد)"
    );
  });

  await ok("ready-to-show دوباره: بررسی به‌روزرسانی تکرار نمی‌شود", function () {
    const handler = stub.handlers["ready-to-show"];
    assert.ok(typeof handler === "function", "هندلر ready-to-show باید ثبت شده باشد");
    handler();
    assert.ok(stub.win.shown, "پنجره باید show شده باشد");
    assert.strictEqual(updater.checkCalls, 1, "بررسی به‌روزرسانی نباید با ready-to-show تکرار شود");
  });

  await ok(
    "update-downloaded: دیالوگ فارسی نشان داده می‌شود و با تأیید، quitAndInstall اجرا می‌شود",
    async function () {
      stub.dialogResponse = 0;
      stub.dialogCalls.length = 0;
      updater.fire("update-downloaded", { version: "9.5.2" });
      await flush();
      assert.strictEqual(stub.dialogCalls.length, 1, "باید دقیقاً یک دیالوگ نشان داده شود");
      const opts = stub.dialogCalls[0];
      assert.ok(
        String(opts.message || "").includes("نسخهٔ جدید آماده است"),
        "متن دیالوگ باید «نسخهٔ جدید آماده است» را داشته باشد"
      );
      assert.ok((opts.buttons || []).includes("نصب و راه‌اندازی مجدد"), "دکمهٔ «نصب و راه‌اندازی مجدد» باید باشد");
      assert.ok((opts.buttons || []).includes("بعداً"), "دکمهٔ «بعداً» باید باشد");
      assert.strictEqual(updater.quitCalls, 1, "با تأیید کاربر باید quitAndInstall یک بار صدا زده شود");
    }
  );

  await ok("update-downloaded: با «بعداً» نصب انجام نمی‌شود", async function () {
    stub.dialogResponse = 1;
    stub.dialogCalls.length = 0;
    const before = updater.quitCalls;
    updater.fire("update-downloaded", { version: "9.5.2" });
    await flush();
    assert.strictEqual(stub.dialogCalls.length, 1, "دیالوگ باید نشان داده شود");
    assert.strictEqual(updater.quitCalls, before, "با «بعداً» نباید quitAndInstall صدا زده شود");
  });

  await ok("error: خطا فقط ثبت می‌شود، دیالوگی نشان داده نمی‌شود", async function () {
    stub.dialogCalls.length = 0;
    updater.fire("error", new Error("offline"));
    await flush();
    assert.strictEqual(stub.dialogCalls.length, 0, "خطای بررسی به‌روزرسانی نباید دیالوگ نشان دهد");
  });

  await ok("require خرابِ electron-updater راه‌اندازی را خراب نمی‌کند", async function () {
    const stub2 = makeElectronStub();
    stub2.dialog.showMessageBox = stub2.dialog.showMessageBox.bind(stub2);
    await loadMain(stub2, new Error("Cannot find module 'electron-updater'"));
    const handler = stub2.handlers["ready-to-show"];
    assert.ok(typeof handler === "function", "هندلر ready-to-show باید ثبت شده باشد");
    let err = null;
    try {
      handler();
    } catch (e) {
      err = e;
    }
    assert.strictEqual(err, null, "هندلر ready-to-show نباید استثنا بدهد" + (err ? " (" + err.message + ")" : ""));
    assert.ok(stub2.win.shown, "پنجره باید show شده باشد");
  });

  console.log("\nنتیجه: " + passed + " تست سبز");
  process.exit(process.exitCode ? 1 : 0);
}
main().catch(function (err) {
  console.error(err);
  process.exitCode = 1;
  process.exit(1);
});

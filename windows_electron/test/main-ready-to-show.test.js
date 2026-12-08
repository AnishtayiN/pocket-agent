"use strict";
/*
 * تست ready-to-show فرایند اصلی — Finding 3 (P0):
 * با AURA_SMOKE=1 یا AURA_SHOT=1، هندلر ready-to-show در main.js
 * runSmokeCheck() / runScreenshot() را صدا می‌زد، در حالی که هیچ‌کدام
 * در هیچ‌جای ریپو تعریف نشده‌اند → ReferenceError وسط نمایش پنجره.
 * main.js با استاب Electron در همین پروسهٔ node بارگذاری می‌شود
 * (بدون Electron واقعی) و هندلر ready-to-show مستقیم آتش زده می‌شود.
 * اجرا:
 *   node test/main-ready-to-show.test.js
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
    show: function () { this.shown = true; },
    isDestroyed: function () { return this.destroyed; },
    loadFile: function () {},
    webContents: {
      send: function (channel, payload) { events.push({ channel: channel, payload: payload }); },
      setWindowOpenHandler: function () {},
      on: function () {},
    },
    once: function (type, fn) { handlers[type] = fn; },
    on: function (type, fn) { handlers[type] = fn; },
  };
  return {
    win: win,
    events: events,
    handlers: handlers,
    app: {
      whenReady: function () { return Promise.resolve(); },
      on: function () {},
      quit: function () {},
    },
    BrowserWindow: function () { return win; },
    ipcMain: { handle: function () {} },
    dialog: {
      showSaveDialog: async function () { return { canceled: true }; },
      showOpenDialog: async function () { return { canceled: true }; },
      showMessageBox: async function () { return {}; },
    },
    clipboard: { readText: function () { return ""; } },
    shell: {
      openExternal: async function () { return null; },
      openPath: async function () { return null; },
    },
  };
}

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

function fireReadyToShow(stub) {
  const handler = stub.handlers["ready-to-show"];
  assert.ok(typeof handler === "function", "هندلر ready-to-show باید ثبت شده باشد");
  try {
    handler();
    return null;
  } catch (e) {
    return e;
  }
}

async function main() {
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

  await ok("بدون متغیر محیطی: پنجره نشان داده می‌شود و app-ready فرستاده می‌شود", function () {
    delete process.env.AURA_SMOKE;
    delete process.env.AURA_SHOT;
    stub.events.length = 0;
    stub.win.shown = false;
    const err = fireReadyToShow(stub);
    assert.strictEqual(err, null, "هندلر ready-to-show نباید استثنا بدهد" + (err ? " (" + err.message + ")" : ""));
    assert.ok(stub.win.shown, "پنجره باید show شده باشد");
    assert.ok(stub.events.some(function (e) { return e.payload && e.payload.kind === "app-ready"; }), "رویداد app-ready باید فرستاده شده باشد");
  });

  await ok("با AURA_SMOKE=1: هندلر ready-to-show نباید ReferenceError بدهد", function () {
    process.env.AURA_SMOKE = "1";
    delete process.env.AURA_SHOT;
    const err = fireReadyToShow(stub);
    assert.strictEqual(err, null, "هندلر ready-to-show نباید استثنا بدهد" + (err ? " (" + err.message + ")" : ""));
    assert.ok(stub.win.shown, "پنجره باید show شده باشد");
  });

  await ok("با AURA_SHOT=1: هندلر ready-to-show نباید ReferenceError بدهد", function () {
    delete process.env.AURA_SMOKE;
    process.env.AURA_SHOT = "1";
    const err = fireReadyToShow(stub);
    assert.strictEqual(err, null, "هندلر ready-to-show نباید استثنا بدهد" + (err ? " (" + err.message + ")" : ""));
    assert.ok(stub.win.shown, "پنجره باید show شده باشد");
  });

  await ok("با هر دو متغیر: هندلر ready-to-show نباید استثنا بدهد", function () {
    process.env.AURA_SMOKE = "1";
    process.env.AURA_SHOT = "1";
    const err = fireReadyToShow(stub);
    assert.strictEqual(err, null, "هندلر ready-to-show نباید استثنا بدهد" + (err ? " (" + err.message + ")" : ""));
  });

  delete process.env.AURA_SMOKE;
  delete process.env.AURA_SHOT;
  console.log("\nنتیجه: " + passed + " تست سبز");
  process.exit(process.exitCode ? 1 : 0);
}
main().catch(function (err) { console.error(err); process.exitCode = 1; process.exit(1); });

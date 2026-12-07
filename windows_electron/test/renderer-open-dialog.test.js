"use strict";
/*
 * تست openDialog رندرر — Finding 18 (P2):
 * دکمهٔ «ذخیره» در openDialog هرگز Promise را حل نمی‌کرد — فقط «بستن»
 * resolve(false) می‌کرد؛ پس await openDialog(...) در openMemoryDialog و
 * openRenameDialog بعد از ذخیره برای همیشه پارک می‌ماند (Promise آویخته).
 * اجرا:
 *   node test/renderer-open-dialog.test.js
 * خروجی سبز: همهٔ assertها رد شوند؛ خروجی قرمز: علت چاپ می‌شود.
 */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { marked } = require("marked");

/* ---------- دامنهٔ جعلی حداقلی (همان سبک test/renderer-stream-error.test.js) ---------- */
function makeClassList(el) {
  const set = el._classSet;
  return {
    add: function () { for (const c of arguments) set.add(c); },
    remove: function () { for (const c of arguments) set.delete(c); },
    toggle: function (c, force) {
      const on = force === undefined ? !set.has(c) : !!force;
      if (on) set.add(c); else set.delete(c);
      return on;
    },
    contains: function (c) { return set.has(c); },
  };
}

class FakeElement {
  constructor(tag) {
    this.tagName = (tag || "div").toUpperCase();
    this.children = [];
    this.parentNode = null;
    this.parentElement = null;
    this.style = {};
    this.dataset = {};
    this._listeners = {};
    this._text = "";
    this._html = "";
    this._classSet = new Set();
    this.classList = makeClassList(this);
    this.value = "";
    this.title = "";
    this.scrollHeight = 0;
    this.scrollTop = 0;
    this.clientHeight = 0;
  }
  get childNodes() { return this.children; }
  get className() { return [...this._classSet].join(" "); }
  set className(v) { this._classSet = new Set(String(v || "").split(/\s+/).filter(Boolean)); }
  get textContent() { return this._text; }
  set textContent(v) { this._text = String(v == null ? "" : v); }
  get innerHTML() { return this._html; }
  set innerHTML(v) { this._html = String(v == null ? "" : v); this.children = []; }
  appendChild(child) {
    child.parentNode = this;
    child.parentElement = this;
    this.children.push(child);
    return child;
  }
  replaceChildren() {
    this.children = [];
    for (const n of arguments) {
      if (n && typeof n === "object") {
        n.parentNode = this;
        n.parentElement = this;
        this.children.push(n);
      }
    }
  }
  remove() {
    if (this.parentNode) {
      const i = this.parentNode.children.indexOf(this);
      if (i >= 0) this.parentNode.children.splice(i, 1);
      this.parentNode = null;
      this.parentElement = null;
    }
  }
  addEventListener(type, fn) {
    (this._listeners[type] = this._listeners[type] || []).push(fn);
  }
  fire(type, arg) {
    (this._listeners[type] || []).forEach(function (fn) { fn(arg || {}); });
  }
  querySelector(sel) {
    if (sel[0] === ".") {
      const want = sel.slice(1);
      const walk = function (el) {
        for (const c of el.children) {
          if (c._classSet && c._classSet.has(want)) return c;
          const hit = walk(c);
          if (hit) return hit;
        }
        return null;
      };
      return walk(this);
    }
    return null;
  }
  querySelectorAll() { return []; }
  setAttribute() {}
  getContext() {
    return { clearRect: function () {}, beginPath: function () {}, arc: function () {}, fill: function () {} };
  }
  scrollTo() {}
  focus() {}
}

function fakeMascot() {
  return { setState: function () {}, setVisible: function () {}, dispose: function () {} };
}

/* ---------- بارگذاری app.js در یک کانتکست vm با دامنهٔ جعلی ---------- */
async function loadApp() {
  const { createSafeMarkdownRenderer } = await import("../renderer/safe-markdown.mjs");
  const timers = [];
  const ids = {};
  const documentStub = {
    body: new FakeElement("body"),
    createElement: function (tag) { return new FakeElement(tag); },
    getElementById: function (id) { return (ids[id] = ids[id] || new FakeElement("div")); },
    querySelectorAll: function () { return []; },
    querySelector: function () { return null; },
  };
  const captured = { handler: null };
  const calls = { memorySave: [], agentRename: [] };
  const windowStub = {
    aura: {
      onEvent: function (cb) { captured.handler = cb; },
      bootstrap: async function () {
        return { version: "9.5.1", agentName: "آورا", suggestions: [], history: [] };
      },
      send: function () { return new Promise(function () {}); },
      stop: async function () { return { ok: true }; },
      attachFile: async function () { return { ok: false }; },
      clipboardRead: async function () { return ""; },
      newChat: async function () { return { ok: true }; },
      exportChat: async function () { return { ok: false }; },
      memoryGet: async function () { return ["واقعیت یک"]; },
      memorySave: async function (items) { calls.memorySave.push(items.slice()); return { count: items.length }; },
      agentRename: async function (name) { calls.agentRename.push(name); return { agentName: name }; },
    },
    marked: marked,
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener: function () {},
  };
  const sandbox = {
    window: windowStub,
    document: documentStub,
    navigator: { clipboard: { writeText: function () { return Promise.resolve(); } } },
    console: console,
    setTimeout: function (fn, ms) { const h = setTimeout(fn, ms); timers.push(h); return h; },
    clearTimeout: clearTimeout,
    setInterval: function (fn, ms) { const h = setInterval(fn, ms); timers.push(h); return h; },
    clearInterval: clearInterval,
    IntersectionObserver: class { constructor() {} observe() {} unobserve() {} disconnect() {} },
    requestAnimationFrame: function () { return 0; },
    createMascot: fakeMascot,
    createSafeMarkdownRenderer: createSafeMarkdownRenderer,
    THREE: {},
  };
  vm.createContext(sandbox);
  const src = fs.readFileSync(path.join(__dirname, "..", "renderer", "app.js"), "utf8")
    .replace(/^import .*$/gm, ""); // سه import بالای فایل با استاب‌های کانتکست جایگزین می‌شوند
  new vm.Script(src, { filename: "app.js" }).runInContext(sandbox);
  for (let i = 0; i < 5; i++) await new Promise(function (r) { setImmediate(r); }); // بوت async تمام شود
  assert.ok(captured.handler, "هندلر onEvent باید ثبت شده باشد");
  assert.strictEqual(typeof sandbox.openDialog, "function", "openDialog باید در سطح بالای app.js در دسترس باشد");
  return {
    doc: documentStub,
    calls: calls,
    openDialog: sandbox.openDialog,
    openMemoryDialog: sandbox.openMemoryDialog,
    openRenameDialog: sandbox.openRenameDialog,
    teardown: function () { timers.forEach(function (h) { clearTimeout(h); clearInterval(h); }); },
  };
}

/* دکمه‌های دیالوگ شیشه‌ای: اولی «ذخیره» (btnOk)، دومی «بستن» (btnClose) */
function dialogButtons(app) {
  const actions = app.doc.getElementById("dialog-actions");
  assert.strictEqual(actions.children.length, 2, "دیالوگ باید دقیقاً دو دکمه داشته باشد");
  const btnOk = actions.children[0];
  const btnClose = actions.children[1];
  assert.strictEqual(btnOk.textContent, "ذخیره", "دکمهٔ اول باید «ذخیره» باشد");
  assert.strictEqual(btnClose.textContent, "بستن", "دکمهٔ دوم باید «بستن» باشد");
  return { btnOk: btnOk, btnClose: btnClose };
}

function backdropHidden(app) {
  return app.doc.getElementById("dialog-backdrop").classList.contains("hidden");
}

/* اگر Promise در ms میلی‌ثانیه حل نشد، آویخته است */
function settledWithin(promise, ms) {
  return Promise.race([
    promise.then(function (v) { return { settled: true, value: v }; }),
    new Promise(function (resolve) {
      setTimeout(function () { resolve({ settled: false, value: undefined }); }, ms);
    }),
  ]);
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

async function main() {
  /* --- مسیر ذخیره: Promise باید true حل شود و کالبک قبل از آن اجرا شده باشد --- */
  await ok("ذخیره: Promise برابر true حل می‌شود و کالبک قبل از حل شدن اجرا شده است", async function () {
    const app = await loadApp();
    try {
      const order = [];
      const p = app.openDialog("تست", function (body, btnOk) {
        btnOk.addEventListener("click", function () { order.push("callback"); });
      });
      assert.ok(!backdropHidden(app), "بعد از باز شدن دیالوگ، بک‌دراپ نباید پنهان باشد");
      p.then(function () { order.push("resolved"); });
      const btns = dialogButtons(app);
      btns.btnOk.fire("click");
      const res = await settledWithin(p, 500);
      assert.ok(res.settled, "Promise دیالوگ بعد از کلیک «ذخیره» نباید آویخته بماند (Finding 18)");
      assert.strictEqual(res.value, true, "کلیک «ذخیره» باید Promise را با true حل کند");
      for (let i = 0; i < 5; i++) await new Promise(function (r) { setImmediate(r); });
      assert.deepStrictEqual(order, ["callback", "resolved"], "کالبک ذخیره باید پیش از حل شدن Promise اجرا شده باشد");
      assert.ok(backdropHidden(app), "بعد از ذخیره، بک‌دراپ باید پنهان شود");
    } finally {
      app.teardown();
    }
  });

  /* --- مسیر بستن: Promise باید false حل شود (رفتار قبلی — نباید بشکند) --- */
  await ok("بستن: Promise برابر false حل می‌شود", async function () {
    const app = await loadApp();
    try {
      const p = app.openDialog("تست", function () {});
      const btns = dialogButtons(app);
      btns.btnClose.fire("click");
      const res = await settledWithin(p, 500);
      assert.ok(res.settled, "Promise دیالوگ بعد از کلیک «بستن» نباید آویخته بماند");
      assert.strictEqual(res.value, false, "کلیک «بستن» باید Promise را با false حل کند");
      assert.ok(backdropHidden(app), "بعد از بستن، بک‌دراپ باید پنهان شود");
    } finally {
      app.teardown();
    }
  });

  /* --- دقیقاً یک بار حل شدن: ذخیره و بعد بستن، مقدار true می‌ماند --- */
  await ok("ذخیره و بعد بستن: مقدار Promise همان true می‌ماند (حل دقیقاً یک بار)", async function () {
    const app = await loadApp();
    try {
      const p = app.openDialog("تست", function () {});
      const btns = dialogButtons(app);
      btns.btnOk.fire("click");
      btns.btnClose.fire("click");
      const res = await settledWithin(p, 500);
      assert.ok(res.settled, "Promise باید حل شده باشد");
      assert.strictEqual(res.value, true, "بعد از ذخیره، کلیک بعدی «بستن» نباید مقدار را عوض کند");
    } finally {
      app.teardown();
    }
  });

  /* --- دقیقاً یک بار حل شدن: بستن و بعد ذخیره، مقدار false می‌ماند --- */
  await ok("بستن و بعد ذخیره: مقدار Promise همان false می‌ماند (حل دقیقاً یک بار)", async function () {
    const app = await loadApp();
    try {
      const p = app.openDialog("تست", function () {});
      const btns = dialogButtons(app);
      btns.btnClose.fire("click");
      btns.btnOk.fire("click");
      const res = await settledWithin(p, 500);
      assert.ok(res.settled, "Promise باید حل شده باشد");
      assert.strictEqual(res.value, false, "بعد از بستن، کلیک بعدی «ذخیره» نباید مقدار را عوض کند");
    } finally {
      app.teardown();
    }
  });

  /* --- سطح فراخوان: دیالوگ حافظه — ذخیره واقعاً انجام می‌شود و await ادامه می‌یابد --- */
  await ok("دیالوگ حافظه: کلیک ذخیره memorySave را صدا می‌زند و await openDialog ادامه می‌یابد", async function () {
    const app = await loadApp();
    try {
      const done = app.openMemoryDialog();
      for (let i = 0; i < 5; i++) await new Promise(function (r) { setImmediate(r); });
      assert.ok(!backdropHidden(app), "دیالوگ حافظه باید باز شده باشد");
      const btns = dialogButtons(app);
      btns.btnOk.fire("click");
      const res = await settledWithin(done, 500);
      assert.ok(res.settled, "openMemoryDialog بعد از ذخیره نباید برای همیشه پارک بماند (await openDialog)");
      assert.strictEqual(app.calls.memorySave.length, 1, "memorySave باید دقیقاً یک بار صدا زده شده باشد");
      assert.deepStrictEqual(app.calls.memorySave[0], ["واقعیت یک"], "memorySave باید همان واقعیت‌های نمایش‌داده‌شده را ذخیره کند");
      assert.ok(backdropHidden(app), "بعد از ذخیرهٔ حافظه، بک‌دراپ باید پنهان شود");
    } finally {
      app.teardown();
    }
  });

  /* --- سطح فراخوان: دیالوگ تغییر نام — ذخیره واقعاً انجام می‌شود و await ادامه می‌یابد --- */
  await ok("دیالوگ تغییر نام: کلیک ذخیره agentRename را صدا می‌زند و await openDialog ادامه می‌یابد", async function () {
    const app = await loadApp();
    try {
      const done = app.openRenameDialog();
      for (let i = 0; i < 5; i++) await new Promise(function (r) { setImmediate(r); });
      assert.ok(!backdropHidden(app), "دیالوگ تغییر نام باید باز شده باشد");
      const btns = dialogButtons(app);
      btns.btnOk.fire("click");
      const res = await settledWithin(done, 500);
      assert.ok(res.settled, "openRenameDialog بعد از ذخیره نباید برای همیشه پارک بماند (await openDialog)");
      assert.strictEqual(app.calls.agentRename.length, 1, "agentRename باید دقیقاً یک بار صدا زده شده باشد");
      assert.ok(backdropHidden(app), "بعد از ذخیرهٔ نام، بک‌دراپ باید پنهان شود");
    } finally {
      app.teardown();
    }
  });

  console.log("\nنتیجه: " + passed + " تست سبز");
  process.exit(process.exitCode ? 1 : 0);
}
main().catch(function (err) { console.error(err); process.exitCode = 1; process.exit(1); });

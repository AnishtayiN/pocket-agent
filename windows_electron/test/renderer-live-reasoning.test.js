"use strict";
/*
 * تست پیش‌نمایش زندهٔ تفکر + میان‌برهای کیبورد رندرر (v9.6.0).
 * رویداد reason باید هنگام استریم یک details زندهٔ باز نشان دهد (دمِ ۶۰۰
 * نویسه)، در پایان/خطا حذف شود و جایش را به details کامل فوتر بدهد.
 * میان‌برها: Ctrl+N گفت‌وگوی جدید، Ctrl+E خروجی، Ctrl+M حافظه، Ctrl+K فوکوس،
 * Esc توقف هنگام کار.
 * اجرا: node test/renderer-live-reasoning.test.js
 */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { marked } = require("marked");

/* ---------- دامنهٔ جعلی (همان الگوی renderer-stream-throttle) ---------- */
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
    this.focused = 0;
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
  addEventListener(type, fn) { (this._listeners[type] = this._listeners[type] || []).push(fn); }
  fire(type, arg) { (this._listeners[type] || []).forEach(function (fn) { fn(arg || {}); }); }
  click() { this.fire("click"); }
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
  getContext() { return { clearRect: function () {}, beginPath: function () {}, arc: function () {}, fill: function () {} }; }
  scrollTo() {}
  focus() { this.focused += 1; }
}

function fakeMascot() {
  return { setState: function () {}, setVisible: function () {}, dispose: function () {} };
}

async function loadApp() {
  const { createSafeMarkdownRenderer } = await import("../renderer/safe-markdown.mjs");
  const timers = [];
  const ids = {};
  const winListeners = {};
  const calls = { stop: 0, exportChat: 0, memoryGet: 0, newChat: 0 };
  const documentStub = {
    body: new FakeElement("body"),
    createElement: function (tag) { return new FakeElement(tag); },
    getElementById: function (id) { return (ids[id] = ids[id] || new FakeElement("div")); },
    querySelectorAll: function () { return []; },
    querySelector: function () { return null; },
  };
  const captured = { handler: null };
  const windowStub = {
    aura: {
      onEvent: function (cb) { captured.handler = cb; },
      bootstrap: async function () {
        return { version: "9.6.0", agentName: "آورا", suggestions: [], history: [] };
      },
      send: function () { return new Promise(function () {}); },
      stop: async function () { calls.stop += 1; return { ok: true }; },
      attachFile: async function () { return { ok: false }; },
      clipboardRead: async function () { return ""; },
      newChat: async function () { calls.newChat += 1; return { ok: true }; },
      exportChat: async function () { calls.exportChat += 1; return { ok: false }; },
      memoryGet: async function () { calls.memoryGet += 1; return []; },
      memorySave: async function () { return { count: 0 }; },
      agentRename: async function (name) { return { agentName: name }; },
    },
    marked: marked,
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener: function (type, fn) { (winListeners[type] = winListeners[type] || []).push(fn); },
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
    .replace(/^import .*$/gm, "");
  new vm.Script(src, { filename: "app.js" }).runInContext(sandbox);
  for (let i = 0; i < 5; i++) await new Promise(function (r) { setImmediate(r); });
  assert.ok(captured.handler, "هندلر onEvent باید ثبت شده باشد");
  return {
    doc: documentStub,
    calls: calls,
    emit: function (kind, payload) {
      try { captured.handler(kind, payload); return null; } catch (e) { return e; }
    },
    key: function (ev) {
      const e = Object.assign({ preventDefault: function () { e.defaultPrevented = true; }, defaultPrevented: false }, ev);
      (winListeners["keydown"] || []).forEach(function (fn) { fn(e); });
      return e;
    },
    startSend: function () {
      documentStub.getElementById("entry").value = "سلام";
      documentStub.getElementById("btn-send").fire("click");
    },
    teardown: function () { timers.forEach(function (h) { clearTimeout(h); clearInterval(h); }); },
  };
}

function findLiveReasoning(app) {
  const rows = app.doc.getElementById("messages").children;
  for (const row of rows) {
    for (const c of row.children) {
      if (!c._classSet || !c._classSet.has("bubble-agent")) continue;
      const det = c.children.find(function (n) { return n._classSet && n._classSet.has("reasoning-live"); });
      if (det) return det;
    }
  }
  return null;
}

let passed = 0;
function ok(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(function () { passed += 1; console.log("  ✓ " + name); })
    .catch(function (e) { console.error("  ✗ " + name + " → " + e.message); process.exitCode = 1; });
}

async function main() {
  await ok("reason: پیش از اولین توکن مخفی؛ با توکن باز و زنده می‌شود", async function () {
    const app = await loadApp();
    try {
      app.startSend();
      assert.strictEqual(app.emit("reason", "قدم اول فکر"), null);
      const det = findLiveReasoning(app);
      assert.ok(det, "details زندهٔ تفکر باید ساخته شده باشد");
      assert.ok(!det.classList.contains("hidden"), "باید بعد از اولین توکن نمایان شود");
      assert.strictEqual(det.open, true, "باید باز باشد");
      const body = det.children.find(function (c) { return c._classSet.has("reasoning-body"); });
      assert.strictEqual(body.textContent, "قدم اول فکر");
    } finally { app.teardown(); }
  });

  await ok("reason: توکن‌ها جمع می‌شوند و فقط دمِ ۶۰۰ نویسه نمایش داده می‌شود", async function () {
    const app = await loadApp();
    try {
      app.startSend();
      app.emit("reason", "الف".repeat(500));
      app.emit("reason", "ب".repeat(300));
      const det = findLiveReasoning(app);
      const body = det.children.find(function (c) { return c._classSet.has("reasoning-body"); });
      assert.strictEqual(body.textContent.length, 600, "باید فقط ۶۰۰ نویسهٔ آخر دیده شود");
      assert.ok(body.textContent.endsWith("ب".repeat(300)));
      assert.ok(body.textContent.startsWith("الف".repeat(100)));
    } finally { app.teardown(); }
  });

  await ok("done: نسخهٔ زنده حذف و details کامل فوتر جایگزین می‌شود", async function () {
    const app = await loadApp();
    try {
      app.startSend();
      app.emit("reason", "فکر کامل");
      app.emit("delta", "پاسخ");
      const det = findLiveReasoning(app);
      assert.ok(det);
      assert.strictEqual(app.emit("done", { answer: "پاسخ", reasoning: "فکر کامل", stopped: false, seconds: 2 }), null);
      assert.strictEqual(det.parentNode, null, "details زنده باید حذف شده باشد");
      assert.strictEqual(findLiveReasoning(app), null);
      const rows = app.doc.getElementById("messages").children;
      let finalDet = null;
      for (const row of rows) {
        for (const c of row.children) {
          if (!c._classSet || !c._classSet.has("bubble-agent")) continue;
          const foot = c.children.find(function (n) { return n._classSet && n._classSet.has("msg-foot"); });
          if (foot) {
            finalDet = foot.children.find(function (n) { return n._classSet && n._classSet.has("reasoning"); }) || finalDet;
          }
        }
      }
      assert.ok(finalDet, "details کامل تفکر باید در فوتر باشد");
      const body = finalDet.children.find(function (c) { return c._classSet.has("reasoning-body"); });
      assert.strictEqual(body.textContent, "فکر کامل");
    } finally { app.teardown(); }
  });

  await ok("error: نسخهٔ زندهٔ تفکر حذف می‌شود و حباب خطا می‌آید", async function () {
    const app = await loadApp();
    try {
      app.startSend();
      app.emit("reason", "فکر نیمه‌کاره");
      const det = findLiveReasoning(app);
      assert.ok(det);
      assert.strictEqual(app.emit("error", "قطع شد"), null);
      assert.strictEqual(det.parentNode, null, "details زنده باید بعد از خطا حذف شود");
    } finally { app.teardown(); }
  });

  await ok("میان‌بر Ctrl+E: خروجی گفتگو را صدا می‌زند", async function () {
    const app = await loadApp();
    try {
      const e = app.key({ key: "e", ctrlKey: true });
      await new Promise(function (r) { setImmediate(r); });
      assert.strictEqual(app.calls.exportChat, 1);
      assert.ok(e.defaultPrevented, "باید preventDefault شده باشد");
    } finally { app.teardown(); }
  });

  await ok("میان‌بر Ctrl+N: دیالوگ تأیید گفت‌وگوی جدید باز می‌شود", async function () {
    const app = await loadApp();
    try {
      app.key({ key: "n", ctrlKey: true });
      await new Promise(function (r) { setImmediate(r); });
      const backdrop = app.doc.getElementById("dialog-backdrop");
      assert.ok(!backdrop.classList.contains("hidden"), "دیالوگ تأیید باید باز شده باشد");
      assert.strictEqual(app.doc.getElementById("dialog-title").textContent, "گفت‌وگوی جدید");
    } finally { app.teardown(); }
  });

  await ok("میان‌بر Ctrl+M: حافظه را می‌خواند و دیالوگ را باز می‌کند", async function () {
    const app = await loadApp();
    try {
      app.key({ key: "m", ctrlKey: true });
      for (let i = 0; i < 5; i++) await new Promise(function (r) { setImmediate(r); });
      assert.strictEqual(app.calls.memoryGet, 1);
      assert.strictEqual(app.doc.getElementById("dialog-title").textContent, "حافظه بلندمدت ایجنت");
    } finally { app.teardown(); }
  });

  await ok("میان‌بر Ctrl+K: فوکوس روی ورودی می‌رود", async function () {
    const app = await loadApp();
    try {
      const before = app.doc.getElementById("entry").focused;
      app.key({ key: "k", ctrlKey: true });
      assert.strictEqual(app.doc.getElementById("entry").focused, before + 1);
    } finally { app.teardown(); }
  });

  await ok("میان‌بر Esc: هنگام کار توقف را صدا می‌زند؛ در بیکاری نه", async function () {
    const app = await loadApp();
    try {
      app.key({ key: "Escape" });
      assert.strictEqual(app.calls.stop, 0, "در بیکاری نباید توقفی باشد");
      app.startSend();
      app.key({ key: "Escape" });
      assert.strictEqual(app.calls.stop, 1, "هنگام کار باید stop صدا زده شود");
    } finally { app.teardown(); }
  });

  await ok("کلید معمولی بدون Ctrl هیچ کاری نمی‌کند", async function () {
    const app = await loadApp();
    try {
      app.key({ key: "e" });
      await new Promise(function (r) { setImmediate(r); });
      assert.strictEqual(app.calls.exportChat, 0);
    } finally { app.teardown(); }
  });

  console.log("\nنتیجه: " + passed + " تست سبز");
  process.exit(process.exitCode ? 1 : 0);
}
main().catch(function (err) { console.error(err); process.exitCode = 1; process.exit(1); });
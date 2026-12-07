"use strict";
/*
 * تست پاسخ خالی رندرر — Finding 17 (P2):
 * اگر مدل متن خالی برگرداند و هیچ بلوک ابزاری هم نباشد، brain.js مقدار
 * answer: "" برمی‌گرداند و هندلر done در app.js هیچ شاخه‌ای را اجرا نمی‌کند
 * (نه streamMsg هست، نه payload.answer truthy است) → سکوت کامل: نه حباب،
 * نه خطا؛ کاربر فکر می‌کند کلیکش هیچ کاری نکرد.
 * رفتار مورد انتظار: وقتی پاسخ نهایی خالی است (بعد از trim) و هیچ ابزاری هم
 * اجرا نشده، دقیقاً یک حباب خطای فارسی دیده شود؛ بدون تلاش مجدد خودکار.
 * اجرا:
 *   node test/renderer-empty-answer.test.js
 * خروجی سبز: همهٔ assertها رد شوند؛ خروجی قرمز: علت چاپ می‌شود.
 */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { marked } = require("marked");

/* ---------- دامنهٔ جعلی حداقلی (همان harness تست renderer-stream-error) ---------- */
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
  const windowStub = {
    aura: {
      onEvent: function (cb) { captured.handler = cb; },
      bootstrap: async function () {
        return { version: "9.5.1", agentName: "آورا", suggestions: [], history: [] };
      },
      send: function () { return new Promise(function () {}); }, // هرگز حل نمی‌شود → doSend پارک می‌ماند و busy=true می‌ماند
      stop: async function () { return { ok: true }; },
      attachFile: async function () { return { ok: false }; },
      clipboardRead: async function () { return ""; },
      newChat: async function () { return { ok: true }; },
      exportChat: async function () { return { ok: false }; },
      memoryGet: async function () { return []; },
      memorySave: async function () { return { count: 0 }; },
      agentRename: async function (name) { return { agentName: name }; },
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
  return {
    doc: documentStub,
    emit: function (kind, payload) {
      try {
        captured.handler(kind, payload);
        return null;
      } catch (e) {
        return e;
      }
    },
    startSend: function () {
      const entry = documentStub.getElementById("entry");
      entry.value = "سلام";
      documentStub.getElementById("btn-send").fire("click");
    },
    teardown: function () { timers.forEach(function (h) { clearTimeout(h); clearInterval(h); }); },
  };
}

function findRows(app) {
  return app.doc.getElementById("messages").children.slice();
}
function findBubble(row, cls) {
  return row.children.find(function (c) {
    return c._classSet.has("bubble-agent") && (!cls || c._classSet.has(cls));
  });
}
function countErrorBubbles(app) {
  let n = 0;
  for (const row of findRows(app)) {
    const bub = findBubble(row, "error");
    if (bub && bub.textContent.indexOf("خطا:") === 0) n += 1;
  }
  return n;
}
function countNormalBubbles(app) {
  let n = 0;
  for (const row of findRows(app)) {
    const bub = findBubble(row);
    if (bub && !bub._classSet.has("error")) n += 1;
  }
  return n;
}
function errorBubbleText(app) {
  for (const row of findRows(app)) {
    const bub = findBubble(row, "error");
    if (bub && bub.textContent.indexOf("خطا:") === 0) return bub.textContent;
  }
  return null;
}
function assertBusyReleased(app) {
  assert.ok(!app.doc.getElementById("btn-send").classList.contains("stop"), "بعد از done دکمه نباید در حالت توقف بماند (busy=false)");
  assert.strictEqual(app.doc.getElementById("status-text").textContent, "آماده", "وضعیت باید به «آماده» برگردد");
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
  /* --- پاسخ خالی بدون استریم و بدون ابزار: سکوت کامل (باگ Finding 17) --- */
  await ok("done با answer خالی: دقیقاً یک حباب خطای فارسی دیده می‌شود", async function () {
    const app = await loadApp();
    try {
      app.startSend();
      const err = app.emit("done", { answer: "", reasoning: "", stopped: false, seconds: 1 });
      assert.strictEqual(err, null, "هندلر done نباید استثنا بدهد" + (err ? " (" + err.message + ")" : ""));
      assert.strictEqual(countErrorBubbles(app), 1, "باید دقیقاً یک حباب خطا باشد، نه صفر و نه بیشتر");
      assert.ok(errorBubbleText(app).indexOf("پاسخ خالی") !== -1, "متن حباب خطا باید فارسی و دربارهٔ پاسخ خالی باشد");
      assert.strictEqual(countNormalBubbles(app), 0, "حباب عادی نباید ساخته شده باشد");
      assertBusyReleased(app);
    } finally {
      app.teardown();
    }
  });

  /* --- پاسخ فقط-فاصله هم خالی محسوب می‌شود --- */
  await ok("done با answer فقط-فاصله: حباب خطا دیده می‌شود، نه حباب خالی", async function () {
    const app = await loadApp();
    try {
      app.startSend();
      const err = app.emit("done", { answer: "   \n ", reasoning: "", stopped: false, seconds: 1 });
      assert.strictEqual(err, null, "هندلر done نباید استثنا بدهد" + (err ? " (" + err.message + ")" : ""));
      assert.strictEqual(countErrorBubbles(app), 1, "باید دقیقاً یک حباب خطا باشد");
      assert.strictEqual(countNormalBubbles(app), 0, "حباب خالی/سفید نباید ساخته شده باشد");
      assertBusyReleased(app);
    } finally {
      app.teardown();
    }
  });

  /* --- پاسخ عادی بدون تغییر می‌ماند (رگرسیون) --- */
  await ok("done با answer غیرخالی: حباب عادی، بدون حباب خطا", async function () {
    const app = await loadApp();
    try {
      app.startSend();
      const err = app.emit("done", { answer: "سلام دنیا", reasoning: "", stopped: false, seconds: 1 });
      assert.strictEqual(err, null, "هندلر done نباید استثنا بدهد" + (err ? " (" + err.message + ")" : ""));
      assert.strictEqual(countErrorBubbles(app), 0, "حباب خطا نباید ساخته شده باشد");
      assert.strictEqual(countNormalBubbles(app), 1, "باید دقیقاً یک حباب عادی باشد");
      assertBusyReleased(app);
    } finally {
      app.teardown();
    }
  });

  /* --- استریم خالی (دلتای فقط-فاصله) + done خالی: ردیف استریم حذف و حباب خطا --- */
  await ok("done خالی بعد از استریم خالی: ردیف خالی حذف و یک حباب خطا می‌آید", async function () {
    const app = await loadApp();
    try {
      app.startSend();
      assert.strictEqual(app.emit("delta", " "), null, "delta نباید خطا بدهد");
      const streamRow = findRows(app).find(function (r) { return findBubble(r, "streaming"); });
      assert.ok(streamRow, "باید ردیف استریم ساخته شده باشد");
      const err = app.emit("done", { answer: "", reasoning: "", stopped: false, seconds: 1 });
      assert.strictEqual(err, null, "هندلر done نباید استثنا بدهد" + (err ? " (" + err.message + ")" : ""));
      assert.strictEqual(streamRow.parentNode, null, "ردیف خالی استریم باید حذف شده باشد");
      assert.strictEqual(countErrorBubbles(app), 1, "باید دقیقاً یک حباب خطا باشد");
      assert.strictEqual(countNormalBubbles(app), 0, "حباب خالی استریم نباید بماند");
      assertBusyReleased(app);
    } finally {
      app.teardown();
    }
  });

  /* --- ابزار اجرا شده + پاسخ خالی: طبق اسکوپ بریف، حباب خطا لازم نیست (ردیف ابزار دیده می‌شود) --- */
  await ok("done خالی بعد از اجرای ابزار: حباب خطا نمی‌آید (فعالیت ابزار دیده شده)", async function () {
    const app = await loadApp();
    try {
      app.startSend();
      assert.strictEqual(app.emit("tool", "get_time"), null, "رویداد tool نباید خطا بدهد");
      assert.strictEqual(app.emit("tool_done", "get_time"), null, "رویداد tool_done نباید خطا بدهد");
      const err = app.emit("done", { answer: "", reasoning: "", stopped: false, seconds: 1 });
      assert.strictEqual(err, null, "هندلر done نباید استثنا بدهد" + (err ? " (" + err.message + ")" : ""));
      assert.strictEqual(countErrorBubbles(app), 0, "وقتی ابزار اجرا شده، حباب خطای پاسخ خالی نباید بیاید");
      assertBusyReleased(app);
    } finally {
      app.teardown();
    }
  });

  /* --- دقیقاً یک حباب به‌ازای هر پاسخ خالی، در دو ارسال پیاپی --- */
  await ok("دو ارسال پیاپی با پاسخ خالی: دو حباب خطا، یکی به‌ازای هر پاسخ", async function () {
    const app = await loadApp();
    try {
      app.startSend();
      assert.strictEqual(app.emit("done", { answer: "", reasoning: "", stopped: false, seconds: 1 }), null);
      assert.strictEqual(countErrorBubbles(app), 1, "بعد از پاسخ خالی اول باید یک حباب خطا باشد");
      app.startSend();
      assert.strictEqual(app.emit("done", { answer: "", reasoning: "", stopped: false, seconds: 1 }), null);
      assert.strictEqual(countErrorBubbles(app), 2, "بعد از پاسخ خالی دوم باید دو حباب خطا باشد، نه بیشتر");
      assertBusyReleased(app);
    } finally {
      app.teardown();
    }
  });

  console.log("\nنتیجه: " + passed + " تست سبز");
  process.exit(process.exitCode ? 1 : 0);
}
main().catch(function (err) { console.error(err); process.exitCode = 1; process.exit(1); });

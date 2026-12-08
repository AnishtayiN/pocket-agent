"use strict";
/*
 * تست تروتل رندر استریم رندرر — Finding 19 (P2):
 * هر دلتا نباید کل مارک‌داون را از نو پارس و کل حباب را replaceChildren کند.
 * رندر استریم باید حداکثر یک بار در هر فریم انیمیشن انجام شود و دلتاهای
 * بین دو رندر در یک رندر ادغام شوند؛ محتوای نهایی باید دقیقاً برابر
 * نتیجهٔ بدون تروتل باشد و متن هنگام استریم همچنان رشد کند.
 * اجرا:
 *   node test/renderer-stream-throttle.test.js
 * خروجی سبز: همهٔ assertها رد شوند؛ خروجی قرمز: علت چاپ می‌شود.
 */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { marked } = require("marked");

/* ---------- دامنهٔ جعلی حداقلی (برگرفته از test/renderer-stream-error.test.js) ---------- */
const renderedHtml = []; // هر innerHTML که renderMarkdown روی holder می‌گذارد، به ترتیب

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
  set innerHTML(v) {
    this._html = String(v == null ? "" : v);
    this.children = [];
    renderedHtml.push(this._html);
  }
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
  const rafQueue = [];
  let rafId = 0;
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
        return { version: "9.5.2", agentName: "آورا", suggestions: [], history: [] };
      },
      send: function () { return new Promise(function () {}); },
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
    // rAF جعلیِ قابل‌کنترل: کالبک‌ها در صف می‌مانند تا تست flush کند.
    requestAnimationFrame: function (cb) {
      const id = ++rafId;
      rafQueue.push({ id: id, cb: cb });
      return id;
    },
    cancelAnimationFrame: function (id) {
      const i = rafQueue.findIndex(function (e) { return e.id === id; });
      if (i >= 0) rafQueue.splice(i, 1);
    },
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
    // اجرای همهٔ کالبک‌های rAF که تا این لحظه در صف‌اند (اسنپ‌شات؛
    // کالبک‌هایی که خودشان rAF تازه می‌گیرند — مثل حلقهٔ ستاره‌ها — در
    // همین flush اجرا نمی‌شوند).
    flushFrames: function () {
      let now = 1000;
      for (let round = 0; round < 10 && rafQueue.length; round++) {
        const batch = rafQueue.splice(0, rafQueue.length);
        for (const e of batch) e.cb(now);
        now += 16;
      }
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
function findStreamParts(app) {
  const streamRow = findRows(app).find(function (r) { return findBubble(r, "streaming"); });
  assert.ok(streamRow, "باید ردیف استریم ساخته شده باشد");
  const bub = findBubble(streamRow, "streaming");
  const body = bub.children.find(function (c) { return c._classSet.has("stream-body"); });
  assert.ok(body, "باید بدنهٔ استریم ساخته شده باشد");
  const caret = body.children.find(function (c) { return c._classSet.has("stream-caret"); });
  return { row: streamRow, bub: bub, body: body, caret: caret };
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
  /* --- ۱۰۰ دلتای سریع باید در یک رندر ادغام شوند، نه ۱۰۰ رندر --- */
  await ok("۱۰۰ دلتای سریع: پیش از فریم هیچ رندری، بعد از یک فریم فقط یک رندر", async function () {
    renderedHtml.length = 0;
    const app = await loadApp();
    try {
      app.startSend();
      assert.strictEqual(app.emit("delta", "شروع **پاسخ** "), null, "delta نباید خطا بدهد");
      app.flushFrames();
      const base = renderedHtml.length;
      assert.ok(base >= 1, "بعد از اولین فریم باید دست‌کم یک رندر شده باشد");

      for (let i = 0; i < 100; i++) {
        assert.strictEqual(app.emit("delta", "توکن" + i + " "), null, "delta نباید خطا بدهد");
      }
      assert.strictEqual(renderedHtml.length, base,
        "۱۰۰ دلتا پیش از فریم بعدی نباید هیچ رندر تازه‌ای بسازد (تروتل)؛ شد " +
        (renderedHtml.length - base) + " رندر");
      app.flushFrames();
      assert.strictEqual(renderedHtml.length, base + 1,
        "بعد از یک فریم باید دقیقاً یک رندر ادغام‌شده انجام شده باشد؛ شد " +
        (renderedHtml.length - base) + " رندر");
      const last = renderedHtml[renderedHtml.length - 1];
      assert.ok(last.indexOf("توکن0") >= 0, "رندر ادغام‌شده باید اولین توکن را داشته باشد");
      assert.ok(last.indexOf("توکن99") >= 0, "رندر ادغام‌شده باید آخرین توکن را داشته باشد");
    } finally {
      app.teardown();
    }
  });

  /* --- متن هنگام استریم رشد می‌کند (بافر تا پایان نگه داشته نمی‌شود) --- */
  await ok("متن هنگام استریم رشد می‌کند: بعد از هر فریم، متنِ تا آن لحظه دیده می‌شود", async function () {
    renderedHtml.length = 0;
    const app = await loadApp();
    try {
      app.startSend();
      assert.strictEqual(app.emit("delta", "قسمت اول "), null);
      app.flushFrames();
      let last = renderedHtml[renderedHtml.length - 1];
      assert.ok(last.indexOf("قسمت اول") >= 0, "بعد از فریم اول باید «قسمت اول» رندر شده باشد");
      assert.ok(last.indexOf("قسمت دوم") < 0, "«قسمت دوم» هنوز نرسیده و نباید دیده شود");
      assert.strictEqual(app.emit("delta", "قسمت دوم "), null);
      app.flushFrames();
      last = renderedHtml[renderedHtml.length - 1];
      assert.ok(last.indexOf("قسمت اول") >= 0, "رندر دوم باید «قسمت اول» را نگه داشته باشد");
      assert.ok(last.indexOf("قسمت دوم") >= 0, "بعد از فریم دوم باید «قسمت دوم» هم دیده شود");
    } finally {
      app.teardown();
    }
  });

  /* --- محتوای نهایی کامل و دقیقاً برابر رندر بدون تروتل است --- */
  await ok("محتوای نهایی: کامل و دقیقاً برابر رندر مستقیم همان متن است", async function () {
    renderedHtml.length = 0;
    const app = await loadApp();
    try {
      app.startSend();
      const parts = [];
      for (let i = 0; i < 50; i++) parts.push("بخش" + i);
      const fullText = "**پاسخ کامل:** " + parts.join(" ") + " *پایان*";
      for (let i = 0; i < parts.length; i++) {
        assert.strictEqual(app.emit("delta", (i === 0 ? "**پاسخ کامل:** " : "") + parts[i] + " "), null);
        if (i % 10 === 9) app.flushFrames();
      }
      app.flushFrames();
      const stream = findStreamParts(app);
      assert.ok(stream.caret, "کرسر استریم باید پیش از پایان وجود داشته باشد");
      assert.strictEqual(app.emit("done", { answer: fullText, reasoning: null, stopped: false, seconds: 3 }), null, "done نباید خطا بدهد");
      assert.strictEqual(stream.caret.parentNode, null, "کرسر استریم باید بعد از پایان حذف شده باشد");
      assert.ok(!stream.bub.classList.contains("streaming"), "حباب باید بعد از پایان کلاس streaming را از دست بدهد");

      const { createSafeMarkdownRenderer } = await import("../renderer/safe-markdown.mjs");
      const ref = marked;
      ref.setOptions({ breaks: true, gfm: true, renderer: createSafeMarkdownRenderer() });
      const expected = ref.parse(fullText);
      assert.strictEqual(renderedHtml[renderedHtml.length - 1], expected,
        "آخرین رندر (پایانی) باید دقیقاً برابر پارس مستقیم همان متن کامل باشد");
      assert.ok(expected.indexOf("بخش49") >= 0, "مرجع باید آخرین بخش را داشته باشد");
    } finally {
      app.teardown();
    }
  });

  /* --- رندرِ معلقِ لغوشده بعد از پایان استریم اجرا نمی‌شود --- */
  await ok("دلتای رندرنشده + پایان فوری: بعد از done هیچ رندر معلقی اضافه نمی‌شود", async function () {
    renderedHtml.length = 0;
    const app = await loadApp();
    try {
      app.startSend();
      assert.strictEqual(app.emit("delta", "متن کوتاه "), null);
      app.flushFrames();
      const beforeDone = renderedHtml.length;
      assert.strictEqual(app.emit("delta", "ادامه "), null);
      assert.strictEqual(app.emit("done", { answer: "متن کوتاه ادامه", reasoning: null, stopped: false, seconds: 1 }), null);
      assert.strictEqual(renderedHtml.length, beforeDone + 1,
        "done فقط باید یک رندر پایانی بسازد؛ شد " + (renderedHtml.length - beforeDone));
      app.flushFrames();
      assert.strictEqual(renderedHtml.length, beforeDone + 1,
        "بعد از done، فریم بعدی نباید رندر معلق استریم را اجرا کند");
      const last = renderedHtml[renderedHtml.length - 1];
      assert.ok(last.indexOf("متن کوتاه") >= 0 && last.indexOf("ادامه") >= 0,
        "محتوای نهایی باید هر دو بخش را داشته باشد");
    } finally {
      app.teardown();
    }
  });

  console.log("\nنتیجه: " + passed + " تست سبز");
  process.exit(process.exitCode ? 1 : 0);
}
main().catch(function (err) { console.error(err); process.exitCode = 1; process.exit(1); });

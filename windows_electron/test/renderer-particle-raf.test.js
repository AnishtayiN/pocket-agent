"use strict";
/*
 * تست توقف حلقهٔ ذرات و dispose نهایی ماسکات‌ها — Findings 26+27 (P2):
 * (الف) بعد از focus-change(false) هیچ کالبک requestAnimationFrame تازه‌ای
 * نباید اجرا شود (نه فقط عدم رندر)؛ بعد از refocus فریم‌ها باید برگردند؛
 * بلر/فوکوس سریع نباید زنجیرهٔ دوم بسازد؛ تروتل ۳۴ms باید بماند.
 * (ب) beforeunload باید همهٔ ماسکات‌های زنده را دقیقاً یک بار dispose کند
 * و با اسلات خالی (voice) خطا ندهد؛ مخفی‌شدن welcome نباید hero را dispose کند.
 * اجرا:
 *   node test/renderer-particle-raf.test.js
 * خروجی سبز: همهٔ assertها رد شوند؛ خروجی قرمز: علت چاپ می‌شود.
 */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { marked } = require("marked");

/* ---------- دامنهٔ جعلی حداقلی (برگرفته از test/renderer-stream-throttle.test.js) ---------- */
let drawCount = 0; // هر clearRect روی بوم ذرات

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
    this.width = 0;
    this.height = 0;
    this._id = "";
    this._ctx = null;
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
    if (!this._ctx) {
      this._ctx = {
        clearRect: function () { drawCount += 1; },
        beginPath: function () {}, arc: function () {}, fill: function () {},
        createRadialGradient: function () { return { addColorStop: function () {} }; },
        fillRect: function () {},
      };
    }
    return this._ctx;
  }
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
  scrollTo() {}
  focus() {}
}

/* ---------- بارگذاری app.js در یک کانتکست vm با دامنهٔ جعلی ---------- */
async function loadApp() {
  const { createSafeMarkdownRenderer } = await import("../renderer/safe-markdown.mjs");
  const ids = {};
  const rafQueue = [];
  let rafId = 0;
  let now = 1000;
  const mascotsCreated = [];
  const windowListeners = {};
  const timers = [];
  let timerId = 0;
  const documentStub = {
    body: new FakeElement("body"),
    createElement: function (tag) { return new FakeElement(tag); },
    getElementById: function (id) {
      if (!ids[id]) { ids[id] = new FakeElement("div"); ids[id]._id = id; }
      return ids[id];
    },
    querySelectorAll: function () { return []; },
    querySelector: function () { return null; },
  };
  const captured = { handler: null };
  function fakeMascot(canvas) {
    const m = {
      id: canvas ? canvas._id : "",
      disposeCount: 0,
      setState: function () {},
      setVisible: function () {},
      dispose: function () { m.disposeCount += 1; },
    };
    mascotsCreated.push(m);
    return m;
  }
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
      memoryGet: async function () { return []; },
      memorySave: async function () { return { count: 0 }; },
      agentRename: async function (name) { return { agentName: name }; },
    },
    marked: marked,
    innerWidth: 1280,
    innerHeight: 800,
    devicePixelRatio: 1,
    addEventListener: function (type, fn) { windowListeners[type] = fn; },
  };
  const sandbox = {
    window: windowStub,
    document: documentStub,
    navigator: { clipboard: { writeText: function () { return Promise.resolve(); } } },
    console: console,
    // تایمر جعلیِ قطعی: کالبک‌ها فقط ثبت می‌شوند و هرگز خودبه‌خود اجرا نمی‌شوند
    // (تایم‌اوت اسپلش ۱۰۵۰ms نباید وسط تست ماسکات را dispose کند).
    setTimeout: function (fn) { const id = ++timerId; timers.push({ id: id, fn: fn }); return id; },
    clearTimeout: function (id) {
      const i = timers.findIndex(function (t) { return t.id === id; });
      if (i >= 0) timers.splice(i, 1);
    },
    setInterval: function (fn, ms) { const h = setInterval(fn, ms); timers.push({ id: h, real: true }); return h; },
    clearInterval: clearInterval,
    IntersectionObserver: class { constructor() {} observe() {} unobserve() {} disconnect() {} },
    // rAF جعلیِ قابل‌کنترل: کالبک‌ها در صف می‌مانند تا تست قدم‌به‌قدم اجرا کند.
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
    windowStub: windowStub,
    mascotsCreated: mascotsCreated,
    mascotById: function (id) { return mascotsCreated.find(function (m) { return m.id === id; }); },
    emit: function (kind, payload) {
      try {
        captured.handler(kind, payload);
        return null;
      } catch (e) {
        return e;
      }
    },
    fireWindow: function (type) {
      assert.ok(windowListeners[type], "هندلر window." + type + " باید ثبت شده باشد");
      windowListeners[type]();
    },
    pendingFrames: function () { return rafQueue.length; },
    // اجرای دقیقاً یک کالبک rAF با گذر زمان dt
    stepOne: function (dt) {
      const e = rafQueue.shift();
      if (!e) return 0;
      now += dt;
      e.cb(now);
      return 1;
    },
    // اجرای حداکثر n کالبک rAF، هر کدام با گذر ۴۰ms (بالای تروتل ۳۴ms)
    stepFrames: function (n) {
      let fired = 0;
      for (let i = 0; i < n; i++) fired += this.stepOne(40);
      return fired;
    },
    draws: function () { return drawCount; },
    ui: function () { return windowStub.__ui; },
    teardown: function () {
      timers.forEach(function (t) { if (t.real) clearInterval(t.id); });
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

async function main() {
  await ok("فوکوس: فریم‌های ذرات پشت سر هم اجرا و رسم می‌شوند", async function () {
    drawCount = 0;
    const app = await loadApp();
    try {
      assert.strictEqual(app.pendingFrames(), 1, "پس از boot باید دقیقاً یک زنجیرهٔ rAF ذرات در صف باشد");
      assert.strictEqual(app.stepFrames(5), 5, "۵ قدم باید ۵ کالبک اجرا کند");
      assert.strictEqual(app.draws(), 5, "هر فریمِ با گذر ۴۰ms باید یک رسم داشته باشد؛ شد " + app.draws());
      assert.strictEqual(app.pendingFrames(), 1, "بعد از ۵ فریم باید هنوز دقیقاً یک زنجیره در صف باشد");
    } finally {
      app.teardown();
    }
  });

  await ok("بلر: بعد از focus-change(false) هیچ کالبک rAF تازه‌ای اجرا نمی‌شود", async function () {
    drawCount = 0;
    const app = await loadApp();
    try {
      assert.strictEqual(app.stepFrames(2), 2);
      assert.strictEqual(app.draws(), 2);
      assert.strictEqual(app.emit("focus-change", false), null, "focus-change نباید خطا بدهد");
      assert.strictEqual(app.pendingFrames(), 0,
        "بعد از بلر باید صف rAF خالی شده باشد (cancel)؛ هنوز " + app.pendingFrames() + " کالبک در صف است");
      assert.strictEqual(app.stepFrames(5), 0, "بعد از بلر نباید هیچ کالبکی برای اجرا مانده باشد");
      assert.strictEqual(app.draws(), 2, "بعد از بلر نباید رسم تازه‌ای انجام شود؛ شد " + app.draws());
    } finally {
      app.teardown();
    }
  });

  await ok("رفوکوس: بعد از focus-change(true) فریم‌ها برمی‌گردند", async function () {
    drawCount = 0;
    const app = await loadApp();
    try {
      assert.strictEqual(app.stepFrames(2), 2);
      assert.strictEqual(app.emit("focus-change", false), null);
      assert.strictEqual(app.pendingFrames(), 0, "بعد از بلر صف باید خالی باشد");
      assert.strictEqual(app.emit("focus-change", true), null, "focus-change(true) نباید خطا بدهد");
      assert.strictEqual(app.pendingFrames(), 1, "بعد از رفوکوس باید دقیقاً یک زنجیره برگشته باشد");
      assert.strictEqual(app.stepFrames(3), 3, "بعد از رفوکوس باید ۳ کالبک اجرا شود");
      assert.strictEqual(app.draws(), 5, "بعد از رفوکوس رسم‌ها باید ادامه پیدا کنند؛ شد " + app.draws());
    } finally {
      app.teardown();
    }
  });

  await ok("بلر/فوکوس سریع (۵ بار): دقیقاً یک زنجیره باقی می‌ماند، نه بیشتر", async function () {
    drawCount = 0;
    const app = await loadApp();
    try {
      for (let i = 0; i < 5; i++) {
        assert.strictEqual(app.emit("focus-change", false), null);
        assert.strictEqual(app.emit("focus-change", true), null);
      }
      assert.strictEqual(app.pendingFrames(), 1,
        "بعد از ۵ بار بلر/فوکوس باید دقیقاً یک زنجیره در صف باشد؛ شد " + app.pendingFrames());
      assert.strictEqual(app.stepFrames(1), 1, "یک قدم باید دقیقاً یک کالبک اجرا کند");
      assert.strictEqual(app.pendingFrames(), 1, "بعد از یک قدم هنوز باید دقیقاً یک زنجیره باشد");
    } finally {
      app.teardown();
    }
  });

  await ok("تروتل ۳۴ms حفظ شده: فریمِ با گذر کمتر از ۳۴ms رسم نمی‌کند", async function () {
    drawCount = 0;
    const app = await loadApp();
    try {
      assert.strictEqual(app.stepOne(40), 1, "فریم اول باید اجرا شود");
      assert.strictEqual(app.draws(), 1, "فریم اول باید رسم کند");
      assert.strictEqual(app.stepOne(10), 1, "فریم تروتل‌شده هم باید زمان‌بندی شده باشد");
      assert.strictEqual(app.draws(), 1, "گذر ۱۰ms نباید رسم تازه بسازد؛ شد " + app.draws());
      assert.strictEqual(app.stepOne(10), 1);
      assert.strictEqual(app.draws(), 1, "گذر مجموع ۲۰ms هنوز زیر تروتل است؛ شد " + app.draws());
      assert.strictEqual(app.stepOne(40), 1);
      assert.strictEqual(app.draws(), 2, "بعد از گذر ۴۰ms باید رسم دوم انجام شود؛ شد " + app.draws());
    } finally {
      app.teardown();
    }
  });

  await ok("beforeunload: همهٔ ماسکات‌های زنده دقیقاً یک بار dispose می‌شوند و تکرار امن است", async function () {
    const app = await loadApp();
    try {
      const mini = app.mascotById("mascot-mini");
      const hero = app.mascotById("mascot-hero");
      const splash = app.mascotById("splash-mascot");
      assert.ok(mini && hero && splash, "mini و hero و splash باید ساخته شده باشند");
      app.fireWindow("beforeunload");
      assert.strictEqual(mini.disposeCount, 1, "mini باید دقیقاً یک بار dispose شود؛ شد " + mini.disposeCount);
      assert.strictEqual(hero.disposeCount, 1, "hero باید دقیقاً یک بار dispose شود؛ شد " + hero.disposeCount);
      assert.strictEqual(splash.disposeCount, 1, "splash باید دقیقاً یک بار dispose شود؛ شد " + splash.disposeCount);
      app.fireWindow("beforeunload");
      assert.strictEqual(mini.disposeCount, 1, "beforeunload دوم نباید mini را دوباره dispose کند");
      assert.strictEqual(hero.disposeCount, 1, "beforeunload دوم نباید hero را دوباره dispose کند");
      assert.strictEqual(splash.disposeCount, 1, "beforeunload دوم نباید splash را دوباره dispose کند");
    } finally {
      app.teardown();
    }
  });

  await ok("مخفی‌شدن welcome نباید hero را dispose کند و hero دوباره ساخته نمی‌شود", async function () {
    const app = await loadApp();
    try {
      const heroBefore = app.mascotById("mascot-hero");
      assert.ok(heroBefore, "hero باید ساخته شده باشد");
      app.ui().showWelcome(false);
      assert.strictEqual(heroBefore.disposeCount, 0, "showWelcome(false) نباید hero را dispose کند");
      app.ui().showWelcome(true);
      assert.strictEqual(app.mascotsCreated.filter(function (m) { return m.id === "mascot-hero"; }).length, 1,
        "hero نباید بعد از showWelcome دوباره ساخته شود");
      assert.strictEqual(heroBefore.disposeCount, 0, "hero بعد از بازگشت welcome هم نباید dispose شده باشد");
    } finally {
      app.teardown();
    }
  });

  console.log("\nنتیجه: " + passed + " تست سبز");
  process.exit(process.exitCode ? 1 : 0);
}
main().catch(function (err) { console.error(err); process.exitCode = 1; process.exit(1); });

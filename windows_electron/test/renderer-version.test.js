"use strict";
/*
 * تست تک‌منبعی بودن نسخهٔ نمایشی (Finding 23, P2):
 * app.js:14 مقدار "9.5.0" و index.html:100 متن «v9.5.0» را هاردکد کرده‌اند،
 * در حالی که نسخهٔ واقعی از package.json می‌آید؛ boot بعداً
 * status-right را درست می‌کند، اما تا رسیدن bootstrap — و برای همیشه اگر
 * bootstrap خطا بدهد — نسخهٔ اشتباهِ 9.5.0 دیده می‌شود.
 * رفتار مورد انتظار: package.json تنها منبع حقیقت است؛ نسخه فقط از IPC
 * (bootstrap / رویداد app-ready) به رندرر می‌رسد؛ پیش از رسیدن IPC هیچ
 * عدد نسخه‌ای نشان داده نمی‌شود، فقط جای‌نگهدار خنثی «…».
 * اجرا:
 *   node test/renderer-version.test.js
 * خروجی سبز: همهٔ assertها رد شوند؛ خروجی قرمز: علت چاپ می‌شود.
 */
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const Module = require("module");
const { marked } = require("marked");

const ROOT = path.join(__dirname, "..");
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
const VERSION_RE = /\b\d+\.\d+\.\d+\b/;
const APP_JS = fs.readFileSync(path.join(ROOT, "renderer", "app.js"), "utf8");
const INDEX_HTML = fs.readFileSync(path.join(ROOT, "renderer", "index.html"), "utf8");

/* ---------- دامنهٔ جعلی حداقلی (همان harness تست renderer-auto-speak) ---------- */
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

/* متن اولیهٔ status-right دقیقاً همان چیزی است که index.html دارد. */
function initialStatusRightText() {
  const m = INDEX_HTML.match(/<span id="status-right">([\s\S]*?)<\/span>/);
  return m ? m[1] : "";
}

async function loadApp(opts) {
  const o = opts || {};
  const { createSafeMarkdownRenderer } = await import("../renderer/safe-markdown.mjs");
  const timers = [];
  const ids = {};
  const speechStub = {
    cancel: function () {},
    getVoices: function () { return []; },
    speak: function () {},
  };
  class FakeUtterance {
    constructor(text) { this.text = text; this.lang = ""; this.voice = null; }
  }
  const documentStub = {
    body: new FakeElement("body"),
    createElement: function (tag) { return new FakeElement(tag); },
    createTextNode: function (t) { return { textContent: String(t), nodeType: 3 }; },
    getElementById: function (id) { return (ids[id] = ids[id] || new FakeElement("div")); },
    querySelectorAll: function () { return []; },
    querySelector: function () { return null; },
  };
  // بذر متن اولیهٔ status-right از index.html واقعی، پیش از اجرای app.js
  documentStub.getElementById("status-right").textContent = initialStatusRightText();
  const captured = { handler: null };
  const windowStub = {
    aura: {
      onEvent: function (cb) { captured.handler = cb; },
      bootstrap: o.bootstrapPending
        ? function () { return new Promise(function () {}); } // هرگز حل نمی‌شود → boot پشت IPC می‌ماند
        : async function () {
            return { version: o.bootstrapVersion || PKG.version, agentName: "آورا", autoSpeak: false, suggestions: [], history: [] };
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
      setAutoSpeak: async function (v) { return { ok: true, autoSpeak: v }; },
    },
    marked: marked,
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener: function () {},
    speechSynthesis: speechStub,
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
    speechSynthesis: speechStub,
    SpeechSynthesisUtterance: FakeUtterance,
    createMascot: fakeMascot,
    createSafeMarkdownRenderer: createSafeMarkdownRenderer,
    THREE: {},
  };
  vm.createContext(sandbox);
  const src = APP_JS.replace(/^import .*$/gm, ""); // سه import بالای فایل با استاب‌های کانتکست جایگزین می‌شوند
  new vm.Script(src, { filename: "app.js" }).runInContext(sandbox);
  for (let i = 0; i < 5; i++) await new Promise(function (r) { setImmediate(r); }); // بوت async تمام شود
  assert.ok(captured.handler, "هندلر onEvent باید ثبت شده باشد");
  return {
    doc: documentStub,
    emit: function (kind, payload) {
      try { captured.handler(kind, payload); return null; } catch (e) { return e; }
    },
    teardown: function () { timers.forEach(function (h) { clearTimeout(h); clearInterval(h); }); },
  };
}

function dialogText(app) {
  const body = app.doc.getElementById("dialog-body");
  let out = "";
  const walk = function (el) {
    out += (el.textContent || "") + " ";
    (el.children || []).forEach(walk);
  };
  walk(body);
  return out;
}

/* ---------- بارگذاری main.js با استاب Electron ---------- */
function loadMain() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "aura-version-"));
  process.env.AURA_DATA_DIR = tmpDir;
  const handlers = {};
  const sent = [];
  const onceHandlers = {};
  const win = {
    shown: false,
    destroyed: false,
    show: function () { this.shown = true; },
    isDestroyed: function () { return this.destroyed; },
    loadFile: function () {},
    webContents: {
      send: function (channel, data) { sent.push({ channel: channel, data: data }); },
      setWindowOpenHandler: function () {},
      on: function () {},
    },
    once: function (ev, fn) { onceHandlers[ev] = fn; },
    on: function () {},
  };
  const stub = {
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
      openPath: async function () { return null; },
    },
  };
  const origLoad = Module._load;
  Module._load = function (request, _parent, _isMain) {
    if (request === "electron") return stub;
    return origLoad.apply(this, arguments);
  };
  try {
    delete require.cache[require.resolve("../src/main")];
    delete require.cache[require.resolve("../src/lib/storage")];
    require("../src/main");
  } finally {
    Module._load = origLoad;
  }
  const trustedEvent = {
    senderFrame: { url: "file://" + path.resolve(__dirname, "..", "renderer", "index.html") },
  };
  return {
    handlers: handlers,
    sent: sent,
    onceHandlers: onceHandlers,
    event: trustedEvent,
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
  /* --- ایستا: هیچ عدد نسخهٔ هاردکدشده‌ای در فایل‌های خودِ رندرر نیست --- */
  await ok("app.js: هیچ عدد نسخهٔ هاردکدشده‌ای (مثل 9.5.0) ندارد", async function () {
    assert.ok(!VERSION_RE.test(APP_JS), "در app.js عدد نسخهٔ هاردکدشده پیدا شد: " + (APP_JS.match(VERSION_RE) || [])[0]);
    assert.ok(APP_JS.indexOf("9.5.0") === -1, "در app.js رشتهٔ کهنهٔ 9.5.0 هنوز هست");
  });

  await ok("index.html: هیچ عدد نسخهٔ هاردکدشده‌ای ندارد و status-right جای‌نگهدار خنثی دارد", async function () {
    // در کل فایل نباید «vX.Y.Z» باشد؛ regex سه‌تایی روی کل فایل جواب نمی‌دهد
    // چون مختصات SVG (مثل ‎-1.13.57‎ در path) هم سه عدد نقطه‌دار دارند.
    assert.ok(!/v\d+\.\d+\.\d+/.test(INDEX_HTML), "در index.html هنوز «vX.Y.Z» هاردکدشده هست");
    assert.ok(INDEX_HTML.indexOf("9.5.0") === -1, "در index.html رشتهٔ کهنهٔ v9.5.0 هنوز هست");
    assert.ok(!VERSION_RE.test(initialStatusRightText()), "در متن status-right نباید عدد نسخه باشد: " + initialStatusRightText());
    assert.ok(initialStatusRightText().indexOf("…") !== -1, "متن اولیهٔ status-right باید جای‌نگهدار خنثی «…» داشته باشد، نه عدد نسخه: " + initialStatusRightText());
  });

  await ok("storage.js: نسخه فقط از package.json خوانده می‌شود، نه هاردکد", async function () {
    const src = fs.readFileSync(path.join(ROOT, "src", "lib", "storage.js"), "utf8");
    assert.ok(!/"\d+\.\d+\.\d+"/.test(src), "در storage.js هنوز یک رشتهٔ نسخهٔ هاردکدشده هست");
    delete require.cache[require.resolve("../src/lib/storage")];
    const storage = require("../src/lib/storage");
    assert.strictEqual(storage.APP_VERSION, PKG.version, "APP_VERSION باید دقیقاً برابر نسخهٔ package.json باشد، نه " + storage.APP_VERSION);
  });

  await ok("package.json: نسخه با فایل قفل و نسخهٔ اندروید یکی است", async function () {
    const lock = require("../package-lock.json");
    assert.strictEqual(PKG.version, lock.version);
    assert.strictEqual(PKG.version, lock.packages[""].version);
    const android = fs.readFileSync(path.join(__dirname, "../../app/build.gradle.kts"), "utf8");
    assert.strictEqual(PKG.version, android.match(/versionName\s*=\s*"([^"]+)"/)[1]);
  });

  /* --- رفتاری رندرر: نسخه فقط از IPC می‌آید --- */
  await ok("boot: نسخهٔ رسیده از bootstrap در status-right نمایش داده می‌شود", async function () {
    const app = await loadApp({});
    try {
      const text = app.doc.getElementById("status-right").textContent;
      assert.strictEqual(text, "آورا v" + PKG.version + " — داده‌ها در %APPDATA%\\Aura", "status-right باید نسخهٔ IPC را نشان بدهد، نه: " + text);
    } finally {
      app.teardown();
    }
  });

  await ok("دیالوگ «درباره»: نسخهٔ رسیده از bootstrap را نشان می‌دهد", async function () {
    const app = await loadApp({});
    try {
      app.doc.getElementById("btn-about").fire("click");
      const text = dialogText(app);
      assert.ok(text.indexOf("Aura v" + PKG.version) !== -1, "در دیالوگ درباره باید «Aura v" + PKG.version + "» باشد؛ متن واقعی: " + text);
      assert.ok(text.indexOf("9.5.0") === -1, "در دیالوگ درباره نباید 9.5.0 کهنه باشد");
    } finally {
      app.teardown();
    }
  });

  await ok("بدون IPC: تا وقتی bootstrap نرسیده هیچ عدد نسخه‌ای نشان داده نمی‌شود", async function () {
    const app = await loadApp({ bootstrapPending: true });
    try {
      const text = app.doc.getElementById("status-right").textContent;
      assert.ok(!VERSION_RE.test(text), "پیش از رسیدن IPC نباید هیچ عدد نسخه‌ای دیده شود: " + text);
      assert.ok(text.indexOf("…") !== -1, "پیش از رسیدن IPC باید جای‌نگهدار خنثی «…» دیده شود: " + text);
    } finally {
      app.teardown();
    }
  });

  /* --- فرایند اصلی: نسخهٔ package.json از IPC می‌آید --- */
  await ok("main: bootstrap نسخهٔ package.json را برمی‌گرداند", async function () {
    const m = loadMain();
    assert.ok(typeof m.handlers["bootstrap"] === "function", "هندلر bootstrap باید ثبت شده باشد");
    const res = await m.handlers["bootstrap"](m.event);
    assert.strictEqual(res.version, PKG.version, "bootstrap باید نسخهٔ package.json را برگرداند، نه " + res.version);
  });

  await ok("main: رویداد app-ready همان نسخهٔ package.json را می‌فرستد", async function () {
    const m = loadMain();
    for (let i = 0; i < 5; i++) await new Promise(function (r) { setImmediate(r); }); // whenReady().then(createWindow)
    assert.ok(typeof m.onceHandlers["ready-to-show"] === "function", "هندلر ready-to-show باید ثبت شده باشد");
    m.onceHandlers["ready-to-show"]();
    const ready = m.sent.filter(function (s) { return s.data && s.data.kind === "app-ready"; });
    assert.strictEqual(ready.length, 1, "باید دقیقاً یک رویداد app-ready فرستاده شده باشد، نه " + ready.length);
    assert.strictEqual(ready[0].data.payload, PKG.version, "رویداد app-ready باید نسخهٔ package.json را بفرستد، نه " + ready[0].data.payload);
  });

  console.log("\nنتیجه: " + passed + " تست سبز");
  process.exit(process.exitCode ? 1 : 0);
}
main().catch(function (err) { console.error(err); process.exitCode = 1; process.exit(1); });

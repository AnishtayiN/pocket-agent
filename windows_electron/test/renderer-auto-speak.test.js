"use strict";
/*
 * تست خواندن خودکار جواب‌ها (autoSpeak) در رندرر ویندوز — Finding 20 (P2):
 * app.js:18 مقدار autoSpeak: false دارد و هیچ‌جای رندرر مقدار نمی‌گیرد
 * (نه تنظیمات، نه IPC) → شرط `if (state.autoSpeak && …)` در هندلر done
 * هرگز true نمی‌شود؛ یعنی ویژگی مرده است. در اندروید Settings.autoSpeak
 * با یک سوییچ در صفحهٔ تنظیمات قابل تغییر است و جواب نهایی خوانده می‌شود.
 * رفتار مورد انتظار (عین اندروید): مقدار از settings.json در boot خوانده
 * شود، تیک «خواندن خودکار جواب‌ها» در دیالوگ تنظیمات آن را تغییر دهد و
 * با همان مکانیزم ذخیرهٔ تنظیمات (IPC auto-speak) ماندگار شود، و وقتی
 * روشن است رویداد done جواب نهایی را با همان مسیر TTS موجود بخواند.
 * اجرا:
 *   node test/renderer-auto-speak.test.js
 * خروجی سبز: همهٔ assertها رد شوند؛ خروجی قرمز: علت چاپ می‌شود.
 */
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const Module = require("module");
const { marked } = require("marked");

/* ---------- دامنهٔ جعلی حداقلی (همان harness تست renderer-empty-answer) ---------- */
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
async function loadApp(opts) {
  const o = opts || {};
  const { createSafeMarkdownRenderer } = await import("../renderer/safe-markdown.mjs");
  const timers = [];
  const ids = {};
  const spoken = [];
  const setAutoSpeakCalls = [];
  const speechStub = {
    cancel: function () {},
    getVoices: function () { return []; },
    speak: function (u) { spoken.push(u); },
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
  const captured = { handler: null };
  const windowStub = {
    aura: {
      onEvent: function (cb) { captured.handler = cb; },
      bootstrap: async function () {
        return { version: "9.5.2", agentName: "آورا", autoSpeak: !!o.autoSpeak, suggestions: [], history: [] };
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
      setAutoSpeak: async function (v) { setAutoSpeakCalls.push(v); return { ok: true, autoSpeak: v }; },
      setProvider: async function (u, m) { return { ok: true, baseUrl: String(u || "").trim(), model: String(m || "").trim() }; },
      skillsGet: async function () { return []; },
      skillsClear: async function () { return { ok: true }; },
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
  const src = fs.readFileSync(path.join(__dirname, "..", "renderer", "app.js"), "utf8")
    .replace(/^import .*$/gm, ""); // سه import بالای فایل با استاب‌های کانتکست جایگزین می‌شوند
  new vm.Script(src, { filename: "app.js" }).runInContext(sandbox);
  for (let i = 0; i < 5; i++) await new Promise(function (r) { setImmediate(r); }); // بوت async تمام شود
  assert.ok(captured.handler, "هندلر onEvent باید ثبت شده باشد");
  return {
    doc: documentStub,
    spoken: spoken,
    setAutoSpeakCalls: setAutoSpeakCalls,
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

function findAutoSpeakCheckbox(app) {
  const body = app.doc.getElementById("dialog-body");
  const stack = body.children.slice();
  while (stack.length) {
    const el = stack.shift();
    if (el.tagName === "INPUT" && el.type === "checkbox") return el;
    stack.push.apply(stack, el.children);
  }
  return null;
}

function dialogText(app) {
  const body = app.doc.getElementById("dialog-body");
  let out = "";
  const walk = function (el) {
    out += (el.textContent || "") + " ";
    el.children.forEach(walk);
  };
  walk(body);
  return out;
}

/* ---------- بارگذاری main.js با استاب Electron (همان الگوی main-ready-to-show) ---------- */
function makeElectronStub(handlers) {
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
}

function loadMain() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "aura-autospeak-"));
  process.env.AURA_DATA_DIR = tmpDir;
  const handlers = {};
  const stub = makeElectronStub(handlers);
  const origLoad = Module._load;
  Module._load = function (request, _parent, _isMain) {
    if (request === "electron") return stub;
    return origLoad.apply(this, arguments);
  };
  try {
    // main.js فقط یک بار هندلرها را ثبت می‌کند؛ کش require را پاک می‌کنیم
    // تا هر loadMain با استاب تازهٔ خودش ثبت شود.
    delete require.cache[require.resolve("../src/main")];
    require("../src/main");
  } finally {
    Module._load = origLoad;
  }
  const trustedEvent = {
    senderFrame: { url: "file://" + path.resolve(__dirname, "..", "renderer", "index.html") },
  };
  return {
    handlers: handlers,
    tmpDir: tmpDir,
    event: trustedEvent,
    readSettings: function () {
      try { return JSON.parse(fs.readFileSync(path.join(tmpDir, "Aura", "settings.json"), "utf8")); }
      catch (_e) { return null; }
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
  /* --- رندرر: boot مقدار autoSpeak را از bootstrap می‌خواند --- */
  await ok("bootstrap با autoSpeak=true: رویداد done جواب نهایی را با صدا می‌خواند", async function () {
    const app = await loadApp({ autoSpeak: true });
    try {
      app.startSend();
      const err = app.emit("done", { answer: "سلام دنیا", reasoning: "", stopped: false, seconds: 1 });
      assert.strictEqual(err, null, "هندلر done نباید استثنا بدهد" + (err ? " (" + err.message + ")" : ""));
      assert.strictEqual(app.spoken.length, 1, "باید دقیقاً یک بار speak صدا زده شده باشد، نه " + app.spoken.length);
      assert.strictEqual(app.spoken[0].text, "سلام دنیا", "متن خوانده‌شده باید همان جواب نهایی باشد");
    } finally {
      app.teardown();
    }
  });

  await ok("bootstrap با autoSpeak=false: رویداد done جواب را با صدا نمی‌خواند", async function () {
    const app = await loadApp({ autoSpeak: false });
    try {
      app.startSend();
      const err = app.emit("done", { answer: "سلام دنیا", reasoning: "", stopped: false, seconds: 1 });
      assert.strictEqual(err, null, "هندلر done نباید استثنا بدهد" + (err ? " (" + err.message + ")" : ""));
      assert.strictEqual(app.spoken.length, 0, "وقتی autoSpeak خاموش است نباید speak صدا زده شود");
    } finally {
      app.teardown();
    }
  });

  /* --- رندرر: تیک تنظیمات فارسی، وضعیت را نشان می‌دهد و تغییر را ماندگار می‌کند --- */
  await ok("دیالوگ تنظیمات: تیک «خواندن خودکار جواب‌ها» وضعیت ذخیره‌شده را نشان می‌دهد", async function () {
    const app = await loadApp({ autoSpeak: true });
    try {
      app.doc.getElementById("btn-settings").fire("click");
      const box = findAutoSpeakCheckbox(app);
      assert.ok(box, "در دیالوگ تنظیمات باید یک چک‌باکس autoSpeak باشد");
      assert.strictEqual(box.checked, true, "وقتی autoSpeak روشن است تیک باید خورده باشد");
      assert.ok(dialogText(app).indexOf("خواندن خودکار جواب‌ها") !== -1, "برچسب تیک باید فارسی «خواندن خودکار جواب‌ها» باشد");
    } finally {
      app.teardown();
    }
  });

  await ok("تیک تنظیمات: تغییر آن setAutoSpeak را با مقدار جدید صدا می‌زند", async function () {
    const app = await loadApp({ autoSpeak: false });
    try {
      app.doc.getElementById("btn-settings").fire("click");
      const box = findAutoSpeakCheckbox(app);
      assert.ok(box, "در دیالوگ تنظیمات باید یک چک‌باکس autoSpeak باشد");
      assert.strictEqual(box.checked, false, "وقتی autoSpeak خاموش است تیک نباید خورده باشد");
      box.checked = true;
      box.fire("change");
      for (let i = 0; i < 5; i++) await new Promise(function (r) { setImmediate(r); });
      assert.deepStrictEqual(app.setAutoSpeakCalls, [true], "تغییر تیک باید setAutoSpeak(true) را صدا بزند");
    } finally {
      app.teardown();
    }
  });

  /* --- فرایند اصلی: bootstrap مقدار را برمی‌گرداند و هندلر آن را در settings.json ذخیره می‌کند --- */
  await ok("main: bootstrap بدون تنظیم، autoSpeak برابر false برمی‌گرداند", async function () {
    const m = loadMain();
    assert.ok(typeof m.handlers["bootstrap"] === "function", "هندلر bootstrap باید ثبت شده باشد");
    const res = await m.handlers["bootstrap"](m.event);
    assert.strictEqual(res.autoSpeak, false, "وقتی settings.json مقدار ندارد، autoSpeak باید false باشد، نه " + res.autoSpeak);
  });

  await ok("main: هندلر auto-speak مقدار true را در settings.json ذخیره می‌کند و bootstrap بعدی آن را برمی‌گرداند", async function () {
    const m = loadMain();
    assert.ok(typeof m.handlers["auto-speak"] === "function", "هندلر auto-speak باید ثبت شده باشد");
    const res = await m.handlers["auto-speak"](m.event, true);
    assert.strictEqual(res.ok, true, "هندلر باید ok برگرداند");
    assert.strictEqual(res.autoSpeak, true, "نتیجهٔ هندلر باید autoSpeak=true باشد");
    const saved = m.readSettings();
    assert.ok(saved, "settings.json باید روی دیسک نوشته شده باشد");
    assert.strictEqual(saved.auto_speak, true, "در settings.json باید auto_speak=true ذخیره شده باشد");
    const boot = await m.handlers["bootstrap"](m.event);
    assert.strictEqual(boot.autoSpeak, true, "bootstrap بعدی باید autoSpeak=true برگرداند");
  });

  await ok("main: هندلر auto-speak با false مقدار را خاموش ذخیره می‌کند", async function () {
    const m = loadMain();
    await m.handlers["auto-speak"](m.event, true);
    const res = await m.handlers["auto-speak"](m.event, false);
    assert.strictEqual(res.autoSpeak, false, "نتیجهٔ هندلر باید autoSpeak=false باشد");
    assert.strictEqual(m.readSettings().auto_speak, false, "در settings.json باید auto_speak=false ذخیره شده باشد");
    const boot = await m.handlers["bootstrap"](m.event);
    assert.strictEqual(boot.autoSpeak, false, "bootstrap بعدی باید autoSpeak=false برگرداند");
  });

  console.log("\nنتیجه: " + passed + " تست سبز");
  process.exit(process.exitCode ? 1 : 0);
}
main().catch(function (err) { console.error(err); process.exitCode = 1; process.exit(1); });

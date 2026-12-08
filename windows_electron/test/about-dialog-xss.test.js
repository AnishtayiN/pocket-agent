"use strict";
/*
 * تست دیالوگ «درباره» — Finding 12 (P1):
 * ساخت دیالوگ درباره با innerHTML و الحاق state.version تزریق HTML را ممکن
 * می‌کرد (نسخه از IPC می‌آید؛ امروز بی‌ضرر، فردا نه). پس از اصلاح، دیالوگ
 * باید فقط با createElement/textContent ساخته شود و نسخهٔ خصمانه عین متن
 * دیده شود، نه به‌عنوان نشانه‌گذاری.
 * اجرا:
 *   node test/about-dialog-xss.test.js
 * خروجی سبز: همهٔ assertها رد شوند؛ خروجی قرمز: علت چاپ می‌شود.
 */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { marked } = require("marked");

/* ---------- دامنهٔ جعلی حداقلی (برگرفته از renderer-stream-error.test.js) ---------- */
const htmlWrites = []; // هر مقداردهی innerHTML اینجا ثبت می‌شود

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
  get textContent() {
    // مثل DOM واقعی: متن خود گره + متن فرزندان
    let out = this._text;
    for (const c of this.children) out += c.textContent;
    return out;
  }
  set textContent(v) { this._text = String(v == null ? "" : v); this.children = []; }
  get innerHTML() { return this._html; }
  set innerHTML(v) {
    this._html = String(v == null ? "" : v);
    this.children = [];
    htmlWrites.push(this._html);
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
async function loadApp(bootstrapVersion) {
  const { createSafeMarkdownRenderer } = await import("../renderer/safe-markdown.mjs");
  const timers = [];
  const ids = {};
  const documentStub = {
    body: new FakeElement("body"),
    createElement: function (tag) { return new FakeElement(tag); },
    createTextNode: function (text) {
      const n = new FakeElement("#text");
      n.textContent = text;
      return n;
    },
    getElementById: function (id) { return (ids[id] = ids[id] || new FakeElement("div")); },
    querySelectorAll: function () { return []; },
    querySelector: function () { return null; },
  };
  const windowStub = {
    aura: {
      onEvent: function () {},
      bootstrap: async function () {
        return { version: bootstrapVersion, agentName: "آورا", suggestions: [], history: [] };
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
  return {
    doc: documentStub,
    openAbout: function () { documentStub.getElementById("btn-about").fire("click"); },
    teardown: function () { timers.forEach(function (h) { clearTimeout(h); clearInterval(h); }); },
  };
}

function walk(el, out) {
  out = out || [];
  for (const c of el.children) { out.push(c); walk(c, out); }
  return out;
}

function dialogNodes(app) {
  return walk(app.doc.getElementById("dialog-body"));
}

function findByClass(app, cls) {
  return dialogNodes(app).find(function (n) { return n._classSet && n._classSet.has(cls); });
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
  /* --- نسخهٔ عادی: متن و ساختار دیالوگ باید عین قبل بماند --- */
  await ok("نسخهٔ عادی: نام، زیرعنوان و فهرست قابلیت‌ها عین قبل رندر می‌شوند", async function () {
    const app = await loadApp("9.5.2");
    try {
      app.openAbout();
      const name = findByClass(app, "about-name");
      assert.ok(name, "باید div.about-name ساخته شود");
      assert.strictEqual(name.textContent, "آورا — Aura v9.5.2");
      assert.strictEqual(findByClass(app, "about-sub").textContent, "دستیار هوشمند شخصی تو روی ویندوز");
      const list = findByClass(app, "about-list");
      assert.ok(list, "باید div.about-list ساخته شود");
      assert.ok(list.textContent.indexOf("قابلیت‌ها:") >= 0, "فهرست باید «قابلیت‌ها:» را داشته باشد");
      assert.ok(list.textContent.indexOf("تحقیق زنده در وب") >= 0);
      assert.ok(list.textContent.indexOf("مغز: سرویس رایگان بدون کلید") >= 0);
      assert.ok(list.textContent.indexOf("%APPDATA%\\Aura") >= 0);
      assert.ok(list.textContent.indexOf("داده‌ها در %APPDATA%\\Aura نگهداری می‌شوند.") >= 0);
    } finally { app.teardown(); }
  });

  /* --- نسخهٔ خصمانه: هیچ نشانه‌گذاری‌ای نباید تزریق شود --- */
  await ok("نسخهٔ خصمانه: payload به‌عنوان متن خام دیده می‌شود، نه نشانه‌گذاری", async function () {
    const hostile = '<img src=x onerror=alert(1)>';
    const app = await loadApp(hostile);
    try {
      const before = htmlWrites.length;
      app.openAbout();
      const writes = htmlWrites.slice(before);
      assert.ok(!writes.some(function (h) { return h.indexOf("<img") >= 0; }),
        "هیچ مقداردهی innerHTML نباید payload را داشته باشد؛ یافت شد: " + JSON.stringify(writes));
      assert.ok(!writes.some(function (h) { return h.indexOf("onerror") >= 0; }),
        "هیچ مقداردهی innerHTML نباید onerror را داشته باشد");
      const nodes = dialogNodes(app);
      assert.ok(!nodes.some(function (n) { return n.tagName === "IMG"; }),
        "نباید هیچ گره IMG در دیالوگ ساخته شود");
      const name = findByClass(app, "about-name");
      assert.ok(name, "باید div.about-name ساخته شود");
      assert.ok(name.textContent.indexOf(hostile) >= 0,
        "نسخهٔ خصمانه باید عین متن در about-name دیده شود؛ دیده شد: " + JSON.stringify(name.textContent));
    } finally { app.teardown(); }
  });

  /* --- نگهبان سطح سورس: openAboutDialog نباید هیچ innerHTML داشته باشد --- */
  await ok("سورس: openAboutDialog هیچ innerHTML ندارد", async function () {
    const src = fs.readFileSync(path.join(__dirname, "..", "renderer", "app.js"), "utf8");
    const start = src.indexOf("function openAboutDialog");
    assert.ok(start >= 0, "openAboutDialog باید در app.js باشد");
    const end = src.indexOf("\n/* ", start + 1);
    const block = src.slice(start, end === -1 ? start + 3000 : end);
    assert.ok(!/\.innerHTML/.test(block), "بلوک openAboutDialog نباید innerHTML داشته باشد");
    assert.ok(/textContent/.test(block) && /state\.version/.test(block),
      "نسخه باید از راه textContent نمایش داده شود");
  });

  console.log("  نتیجه: " + passed + "/3 تست گذشت");
}

main().catch(function (err) { console.error(err); process.exitCode = 1; });

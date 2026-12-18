"use strict";
/*
 * تست رشته‌های مشترک فارسی (Finding 36, P3):
 * windows_electron/strings/fa.json تنها منبع حقیقت برای رشته‌هایی است که
 * در دست‌کم دو ران‌تایم یکسان‌اند (۱۷ برچسب ابزار: ۱۱ مشترک JS و پایتونِ
 * قدیمی + ۴ ابزار جدید v9.6.0 مشترک JS و اندروید + ۲ برچسب v9.9.0 (بازبینی پاسخ و تحقیق عمیق وب)، نام «آورا»، وضعیت
 * «در حال فکر کردن…»). ران‌تایم JS در زمان
 * اجرا از همین فایل می‌خواند (لودر Node + IPC bootstrap)؛ فایل‌های
 * تولیدشدهٔ Kotlin و Python فقط مرجعِ متعارفِ کامیت‌شده‌اند، نه سیم‌کشیِ
 * زنده — جدول زندهٔ اندروید ToolExecutor.label() و جدول زندهٔ پایتونِ
 * قدیمی TOOL_LABELS دست نخورده می‌مانند.
 * اجرا:
 *   node test/strings.test.js
 * خروجی سبز: همهٔ assertها رد شوند؛ خروجی قرمز: علت چاپ می‌شود.
 */
const assert = require("assert");
const childProcess = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const Module = require("module");
const { marked } = require("marked");

const ROOT = path.join(__dirname, "..");
const FA_JSON_PATH = path.join(ROOT, "strings", "fa.json");
const FA_JSON = JSON.parse(fs.readFileSync(FA_JSON_PATH, "utf8"));
const APP_JS = fs.readFileSync(path.join(ROOT, "renderer", "app.js"), "utf8");
const INDEX_HTML = fs.readFileSync(path.join(ROOT, "renderer", "index.html"), "utf8");
const SYNC_SCRIPT = path.join(ROOT, "..", "scripts", "sync-strings.py");
const KOTLIN_COMMITTED = path.join(
  ROOT,
  "..",
  "app",
  "src",
  "main",
  "java",
  "com",
  "anishtayin",
  "pocketagent",
  "SharedStrings.kt"
);
const PYTHON_COMMITTED = path.join(ROOT, "..", "legacy", "strings_fa.py");

/* برچسب‌های مورد انتظار — عین مقدارهای امروزِ app.js و pocket_agent.py؛
   این تست نگهبان است که هیچ‌کس هنگام جابه‌جایی، واژه‌ای را عوض نکند. */
const EXPECTED_LABELS = {
  calculate: "ماشین‌حساب",
  create_qr: "ساخت QR کد",
  get_crypto_price: "قیمت رمزارز",
  unit_convert: "تبدیل واحد",
  web_search: "جستجوی وب",
  web_fetch: "خواندن صفحه",
  generate_image: "ساخت تصویر",
  run_python: "اجرای کد پایتون",
  write_file: "ذخیره فایل",
  read_file: "خواندن فایل",
  get_weather: "آب‌وهوا",
  get_exchange_rate: "نرخ ارز",
  wikipedia_summary: "ویکی‌پدیا",
  remember: "ذخیره در حافظه",
  get_time: "ساعت",
  verify: "بازبینی پاسخ",
  web_research: "تحقیق عمیق وب",
};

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

/* ---------- دامنهٔ جعلی حداقلی (همان harness تست renderer-version) ---------- */
function makeClassList(el) {
  const set = el._classSet;
  return {
    add: function () {
      for (const c of arguments) set.add(c);
    },
    remove: function () {
      for (const c of arguments) set.delete(c);
    },
    toggle: function (c, force) {
      const on = force === undefined ? !set.has(c) : !!force;
      if (on) set.add(c);
      else set.delete(c);
      return on;
    },
    contains: function (c) {
      return set.has(c);
    },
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
  get childNodes() {
    return this.children;
  }
  get className() {
    return [...this._classSet].join(" ");
  }
  set className(v) {
    this._classSet = new Set(
      String(v || "")
        .split(/\s+/)
        .filter(Boolean)
    );
  }
  get textContent() {
    return this._text;
  }
  set textContent(v) {
    this._text = String(v == null ? "" : v);
  }
  get innerHTML() {
    return this._html;
  }
  set innerHTML(v) {
    this._html = String(v == null ? "" : v);
    this.children = [];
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
        this.children.push(n);
      }
    }
  }
  addEventListener(ev, fn) {
    (this._listeners[ev] = this._listeners[ev] || []).push(fn);
  }
  removeEventListener() {}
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
  querySelectorAll() {
    return [];
  }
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

function initialStatusRightText() {
  const m = INDEX_HTML.match(/<span id="status-right">([\s\S]*?)<\/span>/);
  return m ? m[1] : "";
}

async function loadApp() {
  const { createSafeMarkdownRenderer } = await import("../renderer/safe-markdown.mjs");
  const timers = [];
  const ids = {};
  const speechStub = {
    cancel: function () {},
    getVoices: function () {
      return [];
    },
    speak: function () {},
  };
  class FakeUtterance {
    constructor(text) {
      this.text = text;
      this.lang = "";
      this.voice = null;
    }
  }
  const documentStub = {
    body: new FakeElement("body"),
    createElement: function (tag) {
      return new FakeElement(tag);
    },
    createTextNode: function (t) {
      return { textContent: String(t), nodeType: 3 };
    },
    getElementById: function (id) {
      return (ids[id] = ids[id] || new FakeElement("div"));
    },
    querySelectorAll: function () {
      return [];
    },
    querySelector: function () {
      return null;
    },
  };
  documentStub.getElementById("status-right").textContent = initialStatusRightText();
  const captured = { handler: null };
  const windowStub = {
    aura: {
      onEvent: function (cb) {
        captured.handler = cb;
      },
      bootstrap: async function () {
        return {
          version: "9.5.2",
          agentName: "آورا",
          autoSpeak: false,
          toolLabels: FA_JSON.toolLabels,
          suggestions: [],
          history: [],
        };
      },
      send: function () {
        return new Promise(function () {});
      },
      stop: async function () {
        return { ok: true };
      },
      attachFile: async function () {
        return { ok: false };
      },
      clipboardRead: async function () {
        return "";
      },
      newChat: async function () {
        return { ok: true };
      },
      exportChat: async function () {
        return { ok: false };
      },
      memoryGet: async function () {
        return [];
      },
      memorySave: async function () {
        return { count: 0 };
      },
      agentRename: async function (name) {
        return { agentName: name };
      },
      setAutoSpeak: async function (v) {
        return { ok: true, autoSpeak: v };
      },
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
    navigator: {
      clipboard: {
        writeText: function () {
          return Promise.resolve();
        },
      },
    },
    console: console,
    setTimeout: function (fn, ms) {
      const h = setTimeout(fn, ms);
      timers.push(h);
      return h;
    },
    clearTimeout: clearTimeout,
    setInterval: function (fn, ms) {
      const h = setInterval(fn, ms);
      timers.push(h);
      return h;
    },
    clearInterval: clearInterval,
    IntersectionObserver: class {
      constructor() {}
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    requestAnimationFrame: function () {
      return 0;
    },
    speechSynthesis: speechStub,
    SpeechSynthesisUtterance: FakeUtterance,
    createMascot: fakeMascot,
    createSafeMarkdownRenderer: createSafeMarkdownRenderer,
    THREE: {},
  };
  vm.createContext(sandbox);
  const src = APP_JS.replace(/^import .*$/gm, "");
  new vm.Script(src, { filename: "app.js" }).runInContext(sandbox);
  for (let i = 0; i < 10; i++)
    await new Promise(function (r) {
      setImmediate(r);
    }); // بوت async تمام شود
  assert.ok(captured.handler, "هندلر onEvent باید ثبت شده باشد");
  return {
    doc: documentStub,
    ui: windowStub.__ui,
    teardown: function () {
      timers.forEach(function (h) {
        clearTimeout(h);
        clearInterval(h);
      });
    },
  };
}

/* ---------- بارگذاری main.js با استاب Electron (همان الگوی renderer-auto-speak) ---------- */
function makeElectronStub(handlers) {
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
      send: function () {},
      setWindowOpenHandler: function () {},
      on: function () {},
    },
    once: function () {},
    on: function () {},
  };
  return {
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
    ipcMain: {
      handle: function (channel, fn) {
        handlers[channel] = fn;
      },
    },
    dialog: {
      showSaveDialog: async function () {
        return { canceled: true };
      },
      showOpenDialog: async function () {
        return { canceled: true };
      },
      showMessageBox: async function () {
        return {};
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

function loadMain() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "aura-strings-"));
  process.env.AURA_DATA_DIR = tmpDir;
  const handlers = {};
  const stub = makeElectronStub(handlers);
  const origLoad = Module._load;
  Module._load = function (request, _parent, _isMain) {
    if (request === "electron") return stub;
    return origLoad.apply(this, arguments);
  };
  try {
    delete require.cache[require.resolve("../src/main")];
    require("../src/main");
  } finally {
    Module._load = origLoad;
  }
  const trustedEvent = {
    senderFrame: { url: "file://" + path.resolve(__dirname, "..", "renderer", "index.html") },
  };
  return { handlers: handlers, event: trustedEvent };
}

function runGenerator(kotlinOut, pythonOut) {
  childProcess.execFileSync("python3", [SYNC_SCRIPT, "--kotlin-out", kotlinOut, "--python-out", pythonOut], {
    encoding: "utf8",
  });
}

async function main() {
  /* --- لودر Node --- */
  await ok("loader: ۱۷ برچسب ابزار را دقیقاً برابر fa.json برمی‌گرداند", async function () {
    const { loadStrings } = require("../src/lib/strings");
    const data = loadStrings();
    assert.deepStrictEqual(data.toolLabels, EXPECTED_LABELS, "برچسب‌ها باید عین fa.json باشند");
  });

  await ok("loader: نام برنامه «آورا» و وضعیت «در حال فکر کردن…» را برمی‌گرداند", async function () {
    const { loadStrings } = require("../src/lib/strings");
    const data = loadStrings();
    assert.strictEqual(data.app.name, "آورا", "نام برنامه باید «آورا» باشد");
    assert.strictEqual(data.status.thinking, "در حال فکر کردن…", "وضعیت فکر کردن باید یکسان باشد");
  });

  await ok("loader: خواندن دوم همان شیء کش‌شده را برمی‌گرداند", async function () {
    const { loadStrings } = require("../src/lib/strings");
    assert.strictEqual(loadStrings(), loadStrings(), "لودر باید بعد از اولین خواندن کش کند");
  });

  await ok("loader: وقتی فایل نیست خطای واضح با مسیر می‌دهد، نه بازگشت پنهانی", async function () {
    const { loadStrings } = require("../src/lib/strings");
    const missing = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "aura-strings-")), "fa.json");
    assert.throws(
      function () {
        loadStrings(missing);
      },
      function (err) {
        return err instanceof Error && /not found/.test(err.message) && err.message.indexOf(missing) !== -1;
      },
      "لودر باید با پیامِ شاملِ مسیر خطا بدهد، نه اینکه بی‌صدا به نسخهٔ هاردکدشده برگردد"
    );
  });

  await ok("loader: محتوای fa.json روی دیسک با خروجی لودر برابر است", async function () {
    const { loadStrings } = require("../src/lib/strings");
    assert.deepStrictEqual(loadStrings(), FA_JSON, "لودر باید دقیقاً همان fa.json را برگرداند");
  });

  /* --- ژنراتور --- */
  await ok("generator: دو اجرای متوالی خروجی بایت‌به‌بایت یکسان می‌دهند", async function () {
    const dirA = fs.mkdtempSync(path.join(os.tmpdir(), "aura-strings-a-"));
    const dirB = fs.mkdtempSync(path.join(os.tmpdir(), "aura-strings-b-"));
    runGenerator(path.join(dirA, "SharedStrings.kt"), path.join(dirA, "strings_fa.py"));
    runGenerator(path.join(dirB, "SharedStrings.kt"), path.join(dirB, "strings_fa.py"));
    assert.strictEqual(
      fs.readFileSync(path.join(dirA, "SharedStrings.kt"), "utf8"),
      fs.readFileSync(path.join(dirB, "SharedStrings.kt"), "utf8"),
      "خروجی Kotlin در دو اجرا باید بایت‌به‌بایت یکسان باشد"
    );
    assert.strictEqual(
      fs.readFileSync(path.join(dirA, "strings_fa.py"), "utf8"),
      fs.readFileSync(path.join(dirB, "strings_fa.py"), "utf8"),
      "خروجی Python در دو اجرا باید بایت‌به‌بایت یکسان باشد"
    );
  });

  await ok("generator: فایل‌های کامیت‌شده با تولید تازه برابرند (نگهبان انحراف)", async function () {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aura-strings-drift-"));
    const kt = path.join(dir, "SharedStrings.kt");
    const py = path.join(dir, "strings_fa.py");
    runGenerator(kt, py);
    assert.strictEqual(
      fs.readFileSync(kt, "utf8"),
      fs.readFileSync(KOTLIN_COMMITTED, "utf8"),
      "SharedStrings.kt کامیت‌شده باید با تولید تازه برابر باشد؛ اگر fa.json عوض شده، ژنراتور را اجرا کن"
    );
    assert.strictEqual(
      fs.readFileSync(py, "utf8"),
      fs.readFileSync(PYTHON_COMMITTED, "utf8"),
      "strings_fa.py کامیت‌شده باید با تولید تازه برابر باشد؛ اگر fa.json عوض شده، ژنراتور را اجرا کن"
    );
  });

  await ok("generator: فایل Kotlin برچسب‌ها را دارد و به ToolExecutor.label() ارجاع می‌دهد", async function () {
    const text = fs.readFileSync(KOTLIN_COMMITTED, "utf8");
    assert.ok(text.indexOf("GENERATED") !== -1, "فایل Kotlin باید سربرگ GENERATED داشته باشد");
    assert.ok(text.indexOf("ToolExecutor.label()") !== -1, "فایل Kotlin باید بگوید جدول زنده ToolExecutor.label() است");
    assert.ok(text.indexOf('"web_search" to "جستجوی وب"') !== -1, "فایل Kotlin باید برچسب web_search را داشته باشد");
    assert.ok(text.indexOf('"آورا"') !== -1, "فایل Kotlin باید نام برنامه را داشته باشد");
    assert.ok(text.indexOf('"در حال فکر کردن…"') !== -1, "فایل Kotlin باید وضعیت فکر کردن را داشته باشد");
  });

  await ok("generator: فایل Python دیکشنری STRINGS_FA با همان محتوا را دارد", async function () {
    const text = fs.readFileSync(PYTHON_COMMITTED, "utf8");
    assert.ok(text.indexOf("GENERATED") !== -1, "فایل Python باید سربرگ GENERATED داشته باشد");
    assert.ok(
      text.indexOf("TOOL_LABELS") !== -1,
      "فایل Python باید بگوید جدول زنده TOOL_LABELS در pocket_agent.py است"
    );
    assert.ok(text.indexOf('"web_search": "جستجوی وب"') !== -1, "فایل Python باید برچسب web_search را داشته باشد");
  });

  /* --- فرایند اصلی: bootstrap --- */
  await ok("main: bootstrap فیلد toolLabels را با ۱۷ برچسب fa.json برمی‌گرداند", async function () {
    const m = loadMain();
    assert.ok(typeof m.handlers["bootstrap"] === "function", "هندلر bootstrap باید ثبت شده باشد");
    const res = await m.handlers["bootstrap"](m.event);
    assert.deepStrictEqual(res.toolLabels, EXPECTED_LABELS, "bootstrap باید toolLabels را از fa.json برگرداند");
  });

  /* --- رندرر --- */
  await ok("renderer: boot برچسب‌ها را از bootstrap می‌گیرد و «جستجوی وب» را نشان می‌دهد", async function () {
    const app = await loadApp();
    try {
      const row = app.ui.addToolRow("web_search");
      const label = row.querySelector(".tool-label");
      assert.ok(label, "ردیف ابزار باید span.tool-label داشته باشد");
      assert.strictEqual(label.textContent, "جستجوی وب", "برچسب web_search باید از bootstrap آمده باشد");
    } finally {
      app.teardown();
    }
  });

  await ok("renderer: ابزار ناشناخته به نام خودش برمی‌گردد (fallback)", async function () {
    const app = await loadApp();
    try {
      const row = app.ui.addToolRow("some_unknown_tool");
      const label = row.querySelector(".tool-label");
      assert.strictEqual(label.textContent, "some_unknown_tool", "ابزار بدون برچسب باید نام خودش را نشان دهد");
    } finally {
      app.teardown();
    }
  });

  await ok("renderer-static: در app.js دیگر لیترال هاردکدشدهٔ TOOL_LABELS نیست", async function () {
    assert.ok(APP_JS.indexOf("const TOOL_LABELS = {") === -1, "لیترال const TOOL_LABELS باید حذف شده باشد");
    assert.ok(APP_JS.indexOf("جستجوی وب") === -1, "هیچ برچسب فارسیِ هاردکدشده‌ای نباید در app.js بماند");
    assert.ok(APP_JS.indexOf("data.toolLabels") !== -1, "app.js باید برچسب‌ها را از bootstrap بگیرد");
  });

  console.log("\nنتیجه: " + passed + " تست سبز");
  process.exit(process.exitCode ? 1 : 0);
}
main().catch(function (err) {
  console.error(err);
  process.exitCode = 1;
  process.exit(1);
});

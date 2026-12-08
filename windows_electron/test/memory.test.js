"use strict";
/*
 * تست سقف حافظه بلندمدت — Finding 9 (P1):
 * memory-save پیش‌تر هر تعداد واقعیت با هر طولی را می‌پذیرفت و brain.js
 * همهٔ آن‌ها را در پرامپت سیستم می‌ریخت؛ مدل می‌توانست با ابزار remember
 * یا از محتوای یک صفحهٔ وب صدها واقعیت ذخیره کند و هر درخواست بعدی با
 * یک پرامپت سیستم بزرگ و دست‌کاری‌شده شروع شود (مسمومیت دائمی زمینه).
 * منطق سقف در src/lib/memory.js زندگی می‌کند تا بدون Electron و مستقیم
 * قابل تست باشد؛ هندلرهای main.js فقط آن را صدا می‌زنند.
 * قوانین:
 *   - سقف تعداد: ۵۰ واقعیت — واقعیت جدیدِ بعد از سقف، قدیمی‌ترین را
 *     بیرون می‌اندازد (FIFO)؛ ذخیره هرگز بی‌خبر رد نمی‌شود.
 *   - سقف طول: ۲۰۰ کاراکتر برای هر واقعیت — بلندترها بریده می‌شوند و
 *     تعداد بریده‌شده‌ها در نتیجهٔ برگشتی گفته می‌شود.
 *   - تکراری: واقعیت دقیقاً تکراری (بعد از trim) دو بار ذخیره نمی‌شود.
 *   - فایل قدیمیِ بزرگ‌تر از سقف با اولین خواندن خودبه‌خود به ۵۰
 *     بریده و دوباره ذخیره می‌شود (self-heal on load).
 * بدون شبکه و بدون Electron واقعی برای بخش واحد؛ بخش هندلر با استاب
 * Electron (الگوی test/open-path-gate.test.js) بارگذاری می‌شود.
 * اجرا:
 *   node test/memory.test.js
 * خروجی سبز: همهٔ assertها رد شوند؛ خروجی قرمز: علت چاپ می‌شود.
 */
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const Module = require("module");
const { pathToFileURL } = require("url");

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "aura-memory-"));
process.env.AURA_DATA_DIR = tmpDir;

const {
  MAX_MEMORY_FACTS,
  MAX_MEMORY_FACT_LENGTH,
  sanitizeMemoryFacts,
  addMemoryFact,
} = require("../src/lib/memory");
const { Agent } = require("../src/lib/brain");
const { saveJson, loadJson } = require("../src/lib/storage");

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

function factList(n) {
  const out = [];
  for (let i = 0; i < n; i += 1) out.push("واقعیت " + i);
  return out;
}

async function main() {
  /* ---------- ثابت‌های سقف ---------- */
  await ok("سقف تعداد ۵۰ و سقف طول ۲۰۰ کاراکتر است", function () {
    assert.strictEqual(MAX_MEMORY_FACTS, 50);
    assert.strictEqual(MAX_MEMORY_FACT_LENGTH, 200);
  });

  /* ---------- sanitizeMemoryFacts ---------- */
  await ok("واقعیت پنجاه‌ویکم قدیمی‌ترین را بیرون می‌اندازد (FIFO)", function () {
    const s = sanitizeMemoryFacts(factList(51));
    assert.strictEqual(s.facts.length, 50);
    assert.strictEqual(s.evicted, 1);
    assert.strictEqual(s.facts[0], "واقعیت 1");
    assert.strictEqual(s.facts[49], "واقعیت 50");
  });
  await ok("صد واقعیت → فقط ۵۰ تای آخر می‌ماند", function () {
    const s = sanitizeMemoryFacts(factList(100));
    assert.strictEqual(s.facts.length, 50);
    assert.strictEqual(s.evicted, 50);
    assert.strictEqual(s.facts[0], "واقعیت 50");
    assert.strictEqual(s.facts[49], "واقعیت 99");
  });
  await ok("واقعیت ۵۰۰ کاراکتری به ۲۰۰ کاراکتر بریده می‌شود", function () {
    const long = "x".repeat(500);
    const s = sanitizeMemoryFacts([long]);
    assert.strictEqual(s.facts.length, 1);
    assert.strictEqual(s.facts[0].length, 200);
    assert.strictEqual(s.truncated, 1);
    assert.strictEqual(s.facts[0], "x".repeat(200));
  });
  await ok("واقعیت دقیقاً ۲۰۰ کاراکتری دست نمی‌خورد", function () {
    const s = sanitizeMemoryFacts(["y".repeat(200)]);
    assert.strictEqual(s.facts[0].length, 200);
    assert.strictEqual(s.truncated, 0);
  });
  await ok("واقعیت تکراری دقیق فقط یک بار ذخیره می‌شود", function () {
    const s = sanitizeMemoryFacts(["اسم کاربر مهر است", "اسم کاربر مهر است", "شهر کرمانشاه است"]);
    assert.deepStrictEqual(s.facts, ["اسم کاربر مهر است", "شهر کرمانشاه است"]);
    assert.strictEqual(s.duplicates, 1);
  });
  await ok("تکراریِ بعد از trim هم تکراری است", function () {
    const s = sanitizeMemoryFacts(["  اسم کاربر مهر است  ", "اسم کاربر مهر است"]);
    assert.deepStrictEqual(s.facts, ["اسم کاربر مهر است"]);
    assert.strictEqual(s.duplicates, 1);
  });
  await ok("دو واقعیت بلند با ۲۰۰ کاراکتر اولِ یکسان، بعد از برش تکراری‌اند", function () {
    const s = sanitizeMemoryFacts(["z".repeat(200) + "الف", "z".repeat(200) + "ب"]);
    assert.strictEqual(s.facts.length, 1);
    assert.strictEqual(s.duplicates, 1);
    assert.strictEqual(s.truncated, 2);
  });
  await ok("رشته‌های خالی و فقط-فاصله حذف می‌شوند؛ ورودی غیرآرایه خالی است", function () {
    const s = sanitizeMemoryFacts(["", "   ", "واقعیت", null, undefined, 0]);
    assert.deepStrictEqual(s.facts, ["واقعیت"]);
    assert.deepStrictEqual(sanitizeMemoryFacts(null).facts, []);
    assert.deepStrictEqual(sanitizeMemoryFacts("نه آرایه").facts, []);
  });
  await ok("لیست کوتاه و سالم دست نمی‌خورد (changed=false)", function () {
    const s = sanitizeMemoryFacts(["الف", "ب"]);
    assert.deepStrictEqual(s.facts, ["الف", "ب"]);
    assert.strictEqual(s.changed, false);
    assert.strictEqual(s.truncated, 0);
    assert.strictEqual(s.evicted, 0);
    assert.strictEqual(s.duplicates, 0);
  });
  await ok("ورودی اصلی تغییر نمی‌کند", function () {
    const input = factList(55);
    const copy = input.slice();
    sanitizeMemoryFacts(input);
    assert.deepStrictEqual(input, copy);
  });

  /* ---------- addMemoryFact (مسیر ابزار remember در brain.js) ---------- */
  await ok("addMemoryFact واقعیت تازه را اضافه می‌کند", function () {
    const mem = ["الف"];
    const r = addMemoryFact(mem, "ب");
    assert.strictEqual(r.added, true);
    assert.deepStrictEqual(mem, ["الف", "ب"]);
  });
  await ok("addMemoryFact تکراری را اضافه نمی‌کند", function () {
    const mem = ["الف"];
    const r = addMemoryFact(mem, "  الف ");
    assert.strictEqual(r.added, false);
    assert.strictEqual(r.duplicate, true);
    assert.deepStrictEqual(mem, ["الف"]);
  });
  await ok("addMemoryFact واقعیت بلند را به ۲۰۰ کاراکتر می‌بُرد", function () {
    const mem = [];
    const r = addMemoryFact(mem, "w".repeat(500));
    assert.strictEqual(r.added, true);
    assert.strictEqual(r.truncated, true);
    assert.strictEqual(mem[0].length, 200);
  });
  await ok("addMemoryFact در سقف ۵۰، قدیمی‌ترین را بیرون می‌اندازد", function () {
    const mem = factList(50);
    const r = addMemoryFact(mem, "تازه");
    assert.strictEqual(r.added, true);
    assert.strictEqual(r.evicted, true);
    assert.strictEqual(mem.length, 50);
    assert.strictEqual(mem[0], "واقعیت 1");
    assert.strictEqual(mem[49], "تازه");
  });
  await ok("addMemoryFact واقعیت خالی را اضافه نمی‌کند", function () {
    const mem = ["الف"];
    const r = addMemoryFact(mem, "   ");
    assert.strictEqual(r.added, false);
    assert.deepStrictEqual(mem, ["الف"]);
  });

  /* ---------- ابزار remember در Agent هم سقف را رعایت می‌کند ---------- */
  await ok("ابزار remember در حافظهٔ ۵۰ تایی، قدیمی‌ترین را بیرون می‌اندازد", async function () {
    const memory = factList(50);
    const saved = [];
    const agent = new Agent({ agent_name: "آورا" }, memory, {
      saveMemory: function (m) { saved.push(m.slice()); },
    });
    const res = await agent.executeTool("remember", { fact: "تازه از مدل" });
    assert.strictEqual(res, "در حافظه ذخیره شد.");
    assert.strictEqual(memory.length, 50);
    assert.strictEqual(memory[0], "واقعیت 1");
    assert.strictEqual(memory[49], "تازه از مدل");
    assert.strictEqual(saved.length, 1);
    assert.strictEqual(saved[0].length, 50);
  });
  await ok("ابزار remember واقعیت ۵۰۰ کاراکتری را بریده ذخیره می‌کند", async function () {
    const memory = [];
    const agent = new Agent({ agent_name: "آورا" }, memory, {});
    await agent.executeTool("remember", { fact: "q".repeat(500) });
    assert.strictEqual(memory.length, 1);
    assert.strictEqual(memory[0].length, 200);
  });
  await ok("ابزار remember تکراری، saveMemory را صدا نمی‌زند", async function () {
    const memory = ["الف"];
    let calls = 0;
    const agent = new Agent({ agent_name: "آورا" }, memory, {
      saveMemory: function () { calls += 1; },
    });
    await agent.executeTool("remember", { fact: "الف" });
    assert.strictEqual(calls, 0);
    assert.deepStrictEqual(memory, ["الف"]);
  });

  /* ---------- هندلرهای main.js با استاب Electron ---------- */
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
  for (let i = 0; i < 5; i++) await new Promise(function (r) { setImmediate(r); });
  const memorySave = stub.handlers["memory-save"];
  const memoryGet = stub.handlers["memory-get"];
  const bootstrap = stub.handlers["bootstrap"];
  const trustedEvent = { senderFrame: { url: pathToFileURL(path.resolve(__dirname, "..", "renderer", "index.html")).href } };
  assert.ok(typeof memorySave === "function", "هندلر memory-save باید در main.js ثبت شده باشد");
  assert.ok(typeof memoryGet === "function", "هندلر memory-get باید در main.js ثبت شده باشد");
  assert.ok(typeof bootstrap === "function", "هندلر bootstrap باید در main.js ثبت شده باشد");

  await ok("هندلر memory-save: ۵۵ واقعیت → ۵۰ تا ذخیره می‌شود و نتیجه می‌گوید", async function () {
    const res = await memorySave(trustedEvent, factList(55));
    assert.strictEqual(res.ok, true);
    assert.strictEqual(res.count, 50);
    assert.strictEqual(res.evicted, 5);
    const stored = loadJson("memory.json", []);
    assert.strictEqual(stored.length, 50);
    assert.strictEqual(stored[0], "واقعیت 5");
    assert.strictEqual(stored[49], "واقعیت 54");
  });
  await ok("هندلر memory-save: واقعیت بلند بریده و تکراری حذف می‌شود", async function () {
    const res = await memorySave(trustedEvent, ["x".repeat(500), "تکراری", "تکراری", "سالم"]);
    assert.strictEqual(res.ok, true);
    assert.strictEqual(res.count, 3);
    assert.strictEqual(res.truncated, 1);
    assert.strictEqual(res.duplicates, 1);
    const stored = loadJson("memory.json", []);
    assert.strictEqual(stored[0].length, 200);
    assert.deepStrictEqual(stored, ["x".repeat(200), "تکراری", "سالم"]);
  });
  await ok("فایل قدیمیِ ۶۰ تایی با اولین memory-get خودبه‌خود به ۵۰ بریده می‌شود", async function () {
    saveJson("memory.json", factList(60));
    const got = await memoryGet(trustedEvent);
    assert.strictEqual(got.length, 50);
    assert.strictEqual(got[0], "واقعیت 10");
    assert.strictEqual(got[49], "واقعیت 59");
    // فایل روی دیسک هم ترمیم شده باشد
    assert.strictEqual(loadJson("memory.json", []).length, 50);
  });
  await ok("bootstrap هم حافظهٔ قدیمیِ بزرگ را ترمیم‌شده برمی‌گرداند", async function () {
    saveJson("memory.json", factList(60));
    const res = await bootstrap(trustedEvent);
    assert.strictEqual(res.memory.length, 50);
    assert.strictEqual(loadJson("memory.json", []).length, 50);
  });

  console.log("\nنتیجه: " + passed + " تست سبز");
  if (process.exitCode) {
    console.error("قرمز: بعضی تست‌ها رد شدند");
  } else {
    console.log("همهٔ تست‌های سقف حافظه سبز هستند ✓");
  }
}

/* ---------- استاب حداقلی Electron؛ هندلرهای ipcMain ضبط می‌شوند ---------- */
function makeElectronStub() {
  const handlers = {};
  const win = {
    destroyed: false,
    show: function () {},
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
    handlers: handlers,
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

main().catch(function (e) {
  console.error("خطای اجرای تست‌ها: " + (e && e.stack ? e.stack : e));
  process.exit(1);
});

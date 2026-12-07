"use strict";
/*
 * تست بلوک‌های ابزار — Findings 15+16 (P2):
 * - بلوک tool با محتوای شامل ``` (مثلاً write_file یک فایل مارک‌داون) نباید بریده شود
 * - چند بلوک tool در یک پاسخ باید همه اجرا شوند و هیچ‌کدام خام در حباب کاربر نماند
 * - بلوک خراب (JSON نامعتبر) نباید بی‌صدا به‌صورت پاسخ نیمه‌کاره تحویل داده شود؛
 *   باید خطا به مدل برگردد تا اصلاح کند
 * - اسپینر ابزار (app.js) با رسیدن ابزار دوم یا پایان دور باید پاک شود، نه اینکه برای همیشه بچرخد
 * اجرا: node test/tool-blocks.test.js
 */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { marked } = require("marked");
const {
  TOOL_BLOCK_RE,
  extractToolBlocks,
  stripToolBlocks,
  Agent,
} = require("../src/lib/brain");

let passed = 0;
function ok(name, fn) {
  try {
    fn();
    passed += 1;
    console.log("  ✓ " + name);
  } catch (e) {
    console.error("  ✗ " + name + " → " + e.message);
    process.exitCode = 1;
  }
}
async function okAsync(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log("  ✓ " + name);
  } catch (e) {
    console.error("  ✗ " + name + " → " + e.message);
    process.exitCode = 1;
  }
}

/* ---------- فیک SSE (مثل brain.test.js) ---------- */
function sseResponse(lines, status) {
  const encoder = new TextEncoder();
  let i = 0;
  return {
    ok: (status || 200) === 200,
    status: status || 200,
    body: {
      getReader: function () {
        return {
          read: function () {
            if (i < lines.length) return Promise.resolve({ done: false, value: encoder.encode(lines[i++] + "\n") });
            return Promise.resolve({ done: true });
          },
        };
      },
    },
  };
}
function sseReply(content) {
  return sseResponse([
    "data: " + JSON.stringify({ choices: [{ delta: { content: content } }] }),
    "data: [DONE]",
  ]);
}
function sseFinal(text) {
  return sseReply(text || "پاسخ نهایی کامل");
}
function toolReply(blocks) {
  return sseReply(blocks.join("\n"));
}
function toolBlock(call) {
  return "```tool\n" + JSON.stringify(call) + "\n```";
}

async function main() {
  /* --- اسکنر: Finding 15 — ``` داخل محتوای JSON --- */
  ok("اسکنر: محتوای write_file شامل ``` بریده نمی‌شود", function () {
    const md = "# راهنما\n} ```js\nconsole.log(1);\n```\nتمام.";
    const content = toolBlock({ name: "write_file", args: { name: "guide.md", content: md } });
    const blocks = extractToolBlocks(content);
    assert.strictEqual(blocks.length, 1);
    assert.strictEqual(blocks[0].error, null);
    assert.strictEqual(blocks[0].call.name, "write_file");
    assert.strictEqual(blocks[0].call.args.content, md);
  });
  ok("اسکنر: آکولاد و گیومه داخل رشته، و \\} و \\\" فرار شده، شمارش نمی‌شوند", function () {
    const content = toolBlock({ name: "remember", args: { fact: 'گفت "سلام {دنیا}" و رفت \\' } });
    const blocks = extractToolBlocks(content);
    assert.strictEqual(blocks.length, 1);
    assert.strictEqual(blocks[0].error, null);
    assert.strictEqual(blocks[0].call.args.fact, 'گفت "سلام {دنیا}" و رفت \\');
  });
  ok("اسکنر: بلوک json معمولی ابزار نیست", function () {
    assert.deepStrictEqual(extractToolBlocks('```json\n{"a":1}\n```'), []);
  });
  ok("اسکنر: متن بدون بلوک → آرایه خالی", function () {
    assert.deepStrictEqual(extractToolBlocks("پاسخ نهایی بدون ابزار"), []);
  });
  ok("اسکنر: JSON نامعتبر → ورودی خراب با خطا (نه برش خاموش)", function () {
    const blocks = extractToolBlocks('```tool\n{"name": "get_time", "args": }\n```');
    assert.strictEqual(blocks.length, 1);
    assert.ok(blocks[0].error, "باید خطا داشته باشد");
    assert.strictEqual(blocks[0].call, null);
  });
  ok("اسکنر: حصار پایانیِ جاافتاده → ورودی خراب", function () {
    const blocks = extractToolBlocks('```tool\n{"name": "get_time", "args": {}}');
    assert.strictEqual(blocks.length, 1);
    assert.ok(blocks[0].error, "باید خطا داشته باشد");
  });
  ok("اسکنر: حصار فشرده ```tool{...}``` بدون فاصله هم استخراج می‌شود", function () {
    const blocks = extractToolBlocks('```tool{"name": "get_time", "args": {}}```');
    assert.strictEqual(blocks.length, 1);
    assert.strictEqual(blocks[0].error, null);
    assert.strictEqual(blocks[0].call.name, "get_time");
  });
  ok("اسکنر: حصارهای toolbar و toolbox ابزار نیستند", function () {
    assert.deepStrictEqual(extractToolBlocks('```toolbar\n{"a":1}\n```'), []);
    assert.deepStrictEqual(extractToolBlocks('```toolbox\n{"a":1}\n```'), []);
    assert.deepStrictEqual(extractToolBlocks('```toolbox{"name": "get_time", "args": {}}```'), []);
  });

  /* --- چند بلوک در یک پاسخ: Finding 16 --- */
  ok("اسکنر: دو بلوک پشت سر هم هر دو استخراج می‌شوند", function () {
    const content = toolBlock({ name: "get_time", args: {} }) + "\n" + toolBlock({ name: "remember", args: { fact: "x" } });
    const blocks = extractToolBlocks(content);
    assert.strictEqual(blocks.length, 2);
    assert.strictEqual(blocks[0].call.name, "get_time");
    assert.strictEqual(blocks[1].call.name, "remember");
  });
  ok("stripToolBlocks: همه بلوک‌ها از متن نهایی حذف می‌شوند", function () {
    const content = "شروع\n" + toolBlock({ name: "get_time", args: {} }) + "\nوسط\n" + toolBlock({ name: "remember", args: { fact: "x" } }) + "\nپایان";
    const stripped = stripToolBlocks(content);
    assert.strictEqual(stripped.indexOf("```tool"), -1);
    assert.ok(stripped.indexOf("شروع") !== -1);
    assert.ok(stripped.indexOf("پایان") !== -1);
  });

  /* --- Agent.run سرتاسری --- */
  await okAsync("دو بلوک در یک پاسخ: هر دو اجرا می‌شوند و هیچ بلوک خامی در جواب نیست", async function () {
    const reply = toolBlock({ name: "get_time", args: {} }) + "\n" + toolBlock({ name: "remember", args: { fact: "دو بلوک" } });
    let call = 0;
    const fetchImpl = function () {
      call += 1;
      return Promise.resolve(call === 1 ? toolReply([reply]) : sseFinal());
    };
    const agent = new Agent({ agent_name: "آورا" }, [], { fetchImpl: fetchImpl });
    const ran = [];
    agent.executeTool = async function (name, args) { ran.push(name); return "ok:" + name; };
    const events = [];
    const res = await agent.run([], function (k, p) { events.push(k + ":" + p); });
    assert.deepStrictEqual(ran, ["get_time", "remember"]);
    assert.strictEqual(res.answer, "پاسخ نهایی کامل");
    assert.strictEqual(res.answer.indexOf("```tool"), -1);
    assert.ok(events.indexOf("tool:get_time") !== -1);
    assert.ok(events.indexOf("tool:remember") !== -1);
  });

  await okAsync("write_file با ``` در محتوا: واقعاً اجرا می‌شود (نه تحویل خاموش)", async function () {
    const md = "# راهنما\n} ```js\nconsole.log(1);\n```\nتمام.";
    let call = 0;
    const fetchImpl = function () {
      call += 1;
      return Promise.resolve(call === 1
        ? toolReply([toolBlock({ name: "write_file", args: { name: "guide.md", content: md } })])
        : sseFinal("فایل ذخیره شد."));
    };
    const agent = new Agent({ agent_name: "آورا" }, [], { fetchImpl: fetchImpl });
    const ran = [];
    agent.executeTool = async function (name, args) { ran.push({ name: name, args: args }); return "ذخیره شد"; };
    const res = await agent.run([], function () {});
    assert.strictEqual(ran.length, 1);
    assert.strictEqual(ran[0].name, "write_file");
    assert.strictEqual(ran[0].args.content, md);
    assert.strictEqual(res.answer, "فایل ذخیره شد.");
    assert.strictEqual(res.answer.indexOf("```tool"), -1);
  });

  await okAsync("بلوک خراب: خطا به مدل برمی‌گردد، نه پاسخ نیمه‌کاره خاموش", async function () {
    const bad = '```tool\n{"name": "get_time", "args": }\n```';
    const sentBodies = [];
    let call = 0;
    const fetchImpl = function (url, opts) {
      sentBodies.push(JSON.parse(opts.body).messages);
      call += 1;
      return Promise.resolve(call === 1 ? toolReply([bad]) : sseFinal("باشه، دوباره درست می‌فرستم."));
    };
    const agent = new Agent({ agent_name: "آورا" }, [], { fetchImpl: fetchImpl });
    let toolRan = 0;
    agent.executeTool = async function () { toolRan += 1; return "ok"; };
    const events = [];
    const res = await agent.run([], function (k) { events.push(k); });
    assert.strictEqual(toolRan, 0, "ابزار خراب نباید اجرا شود");
    assert.strictEqual(res.answer, "باشه، دوباره درست می‌فرستم.");
    assert.strictEqual(res.answer.indexOf("```tool"), -1, "بلوک خام نباید در جواب نهایی باشد");
    assert.ok(events.indexOf("tool") === -1, "برای بلوک خراب نباید رویداد tool بیاید");
    // پیام خطا باید در دور دوم به مدل رسیده باشد
    const round2 = sentBodies[1] || [];
    const feedback = round2.filter(function (m) { return m.role === "user"; }).map(function (m) { return m.content; }).join("\n");
    assert.ok(feedback.indexOf("خطا") !== -1, "بازخورد خطا به مدل نرسید: " + feedback);
  });

  await okAsync("حصار فشرده ```tool{...}```: ابزار اجرا می‌شود", async function () {
    const compact = '```tool{"name": "get_time", "args": {}}```';
    let call = 0;
    const fetchImpl = function () {
      call += 1;
      return Promise.resolve(call === 1 ? toolReply([compact]) : sseFinal());
    };
    const agent = new Agent({ agent_name: "آورا" }, [], { fetchImpl: fetchImpl });
    const ran = [];
    agent.executeTool = async function (name) { ran.push(name); return "ok:" + name; };
    const res = await agent.run([], function () {});
    assert.deepStrictEqual(ran, ["get_time"]);
    assert.strictEqual(res.answer, "پاسخ نهایی کامل");
    assert.strictEqual(res.answer.indexOf("```tool"), -1, "بلوک خام نباید در جواب نهایی باشد");
  });

  await okAsync("دور مختلط: بلوک معتبر اجرا می‌شود و فقط برای بلوک خراب خطا برمی‌گردد", async function () {
    // بلوک خراب: آکولاد بستهٔ جاافتاده (unbalanced) — همان شاخهٔ تست‌نشدهٔ اسکنر
    const bad = '```tool\n{"name": "remember", "args": {"fact": "x"}\n```';
    const reply = toolBlock({ name: "get_time", args: {} }) + "\n" + bad;
    const sentBodies = [];
    let call = 0;
    const fetchImpl = function (url, opts) {
      sentBodies.push(JSON.parse(opts.body).messages);
      call += 1;
      return Promise.resolve(call === 1 ? toolReply([reply]) : sseFinal("پاسخ نهایی کامل"));
    };
    const agent = new Agent({ agent_name: "آورا" }, [], { fetchImpl: fetchImpl });
    const ran = [];
    agent.executeTool = async function (name) { ran.push(name); return "ok:" + name; };
    const events = [];
    const res = await agent.run([], function (k) { events.push(k); });
    assert.deepStrictEqual(ran, ["get_time"], "فقط بلوک معتبر باید اجرا شود");
    assert.ok(events.indexOf("tool") === -1 || events.indexOf("tool:remember") === -1, "برای بلوک خراب نباید رویداد tool بیاید");
    assert.strictEqual(res.answer, "پاسخ نهایی کامل");
    assert.strictEqual(res.answer.indexOf("```tool"), -1, "بلوک خام نباید در جواب نهایی باشد");
    // نتیجهٔ بلوک معتبر به مدل رسیده و کار معتبر دوباره درخواست نشده است
    const round2 = sentBodies[1] || [];
    const userMsgs = round2.filter(function (m) { return m.role === "user"; }).map(function (m) { return m.content; });
    assert.ok(userMsgs.some(function (c) { return c.indexOf("نتیجه ابزار get_time") !== -1; }), "نتیجهٔ ابزار معتبر باید به مدل رسیده باشد");
    const feedback = userMsgs.join("\n");
    assert.ok(feedback.indexOf("خطا") !== -1, "بازخورد خطا برای بلوک خراب به مدل نرسید: " + feedback);
    assert.ok(feedback.indexOf("فقط بلوک خراب") !== -1, "بازخورد باید بگوید فقط بلوک خراب دوباره فرستاده شود: " + feedback);
  });

  await okAsync("سقف دور با بلوک خرابِ مداوم: خطای فارسی در جمع‌بندی به کاربر می‌رسد", async function () {
    const bad = '```tool\n{"name": "get_time", "args": }\n```';
    let call = 0;
    const fetchImpl = function () {
      call += 1;
      return Promise.resolve(toolReply([bad]));
    };
    const agent = new Agent({ agent_name: "آورا" }, [], { fetchImpl: fetchImpl });
    let toolRan = 0;
    agent.executeTool = async function () { toolRan += 1; return "ok"; };
    const res = await agent.run([], function () {});
    assert.strictEqual(call, 8, "باید دقیقاً تا سقف ۸ دور رفته باشد");
    assert.strictEqual(toolRan, 0, "ابزار خراب نباید اجرا شود");
    assert.ok(res.answer.indexOf("بلوک ابزار خراب") !== -1, "جمع‌بندی سقف دور باید خطای بلوک خراب را به کاربر بگوید: " + res.answer);
    assert.strictEqual(res.answer.indexOf("```tool"), -1, "بلوک خام نباید در جواب نهایی باشد");
  });

  /* --- رندرر: اسپینر ابزار (Finding 16) --- */
  await okAsync("ابزار دوم بدون tool_done قبلی: ردیف اول تمام می‌شود، نه اینکه برای همیشه بچرخد", async function () {
    const app = await loadApp();
    try {
      assert.strictEqual(app.emit("tool", "get_time"), null);
      assert.strictEqual(app.emit("tool", "remember"), null);
      const rows = toolRows(app);
      assert.strictEqual(rows.length, 2, "باید دو ردیف ابزار ساخته شده باشد");
      assert.ok(rows[0].classList.contains("done"), "ردیف اول باید با رسیدن ابزار دوم تمام شده باشد");
      assert.ok(!rows[1].classList.contains("done"), "ردیف دوم هنوز فعال است");
      assert.strictEqual(app.emit("tool_done", "remember"), null);
      assert.ok(rows[1].classList.contains("done"), "ردیف دوم باید با tool_done تمام شود");
    } finally {
      app.teardown();
    }
  });

  await okAsync("پایان دور (done) بدون tool_done: اسپینر فعال پاک می‌شود", async function () {
    const app = await loadApp();
    try {
      assert.strictEqual(app.emit("tool", "get_time"), null);
      const rows = toolRows(app);
      assert.strictEqual(rows.length, 1);
      assert.ok(!rows[0].classList.contains("done"), "قبل از done ردیف هنوز فعال است");
      assert.strictEqual(app.emit("done", { answer: "تمام", reasoning: "", stopped: false, seconds: 1 }), null);
      assert.ok(rows[0].classList.contains("done"), "با done باید ردیف ابزار تمام شود حتی اگر tool_done نیامده باشد");
    } finally {
      app.teardown();
    }
  });

  console.log("\nنتیجه: " + passed + " تست سبز");
  if (process.exitCode) {
    console.error("قرمز: بعضی تست‌ها رد شدند");
  } else {
    console.log("همهٔ تست‌های بلوک ابزار سبز هستند ✓");
  }
}

/* ---------- رندرر: دامنهٔ جعلی حداقلی (برگرفته از renderer-stream-error.test.js) ---------- */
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
    teardown: function () { timers.forEach(function (h) { clearTimeout(h); clearInterval(h); }); },
  };
}
function toolRows(app) {
  return app.doc.getElementById("messages").children.filter(function (r) {
    return r._classSet.has("tool-row");
  });
}

main().catch(function (e) {
  console.error("خطای اجرای تست‌ها: " + (e && e.stack ? e.stack : e));
  process.exit(1);
});

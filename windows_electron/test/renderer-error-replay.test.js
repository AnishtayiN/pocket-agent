"use strict";
/*
 * تست بازپخش خطای رندرر — Finding 24 (P2):
 * اگر ورودی تاریخچه پرچم error:true داشته باشد (فایل دست‌کاری‌شده، نسخهٔ
 * قدیمی‌تر/جدیدتر، یا تغییر آیندهٔ ذخیره‌سازی خطا)، boot() در app.js آن را
 * مثل بقیهٔ پاسخ‌های دستیار مارک‌داون‌پارس می‌کند؛ در حالی که نمایش زندهٔ
 * همان خطا (addAgentBubble با { error: true }) متن خام است. رفتار مورد
 * انتظار: ورودی دارای error:true در بازپخش هم حباب خطای متنیِ خام باشد
 * (بدون پارس مارک‌داون)، و ورودی بدون پرچم مثل امروز مارک‌داون رندر شود.
 * توجه: در v9.5.1 هیچ مسیری خطا را ذخیره نمی‌کند (main.js catch بدون
 * افزودن ورودی خطا ذخیره می‌کند)؛ این تست قرارداد دفاعی بازپخش را قفل
 * می‌کند، نه ذخیره‌سازی خطا را.
 * اجرا:
 *   node test/renderer-error-replay.test.js
 * خروجی سبز: همهٔ assertها رد شوند؛ خروجی قرمز: علت چاپ می‌شود.
 */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { marked } = require("marked");

/* ---------- دامنهٔ جعلی حداقلی (همان harness تست renderer-empty-answer) ---------- */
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
    (this._listeners[type] || []).forEach(function (fn) {
      fn(arg || {});
    });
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

/* ---------- بارگذاری app.js در یک کانتکست vm با دامنهٔ جعلی ---------- */
async function loadApp(history) {
  const { createSafeMarkdownRenderer } = await import("../renderer/safe-markdown.mjs");
  const timers = [];
  const ids = {};
  const documentStub = {
    body: new FakeElement("body"),
    createElement: function (tag) {
      return new FakeElement(tag);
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
  const captured = { handler: null };
  const windowStub = {
    aura: {
      onEvent: function (cb) {
        captured.handler = cb;
      },
      bootstrap: async function () {
        return { version: "9.5.1", agentName: "آورا", suggestions: [], history: history || [] };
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
    },
    marked: marked,
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener: function () {},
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
    createMascot: fakeMascot,
    createSafeMarkdownRenderer: createSafeMarkdownRenderer,
    THREE: {},
  };
  vm.createContext(sandbox);
  const src = fs.readFileSync(path.join(__dirname, "..", "renderer", "app.js"), "utf8").replace(/^import .*$/gm, ""); // سه import بالای فایل با استاب‌های کانتکست جایگزین می‌شوند
  new vm.Script(src, { filename: "app.js" }).runInContext(sandbox);
  for (let i = 0; i < 5; i++)
    await new Promise(function (r) {
      setImmediate(r);
    }); // بوت async تمام شود
  assert.ok(captured.handler, "هندلر onEvent باید ثبت شده باشد");
  return {
    doc: documentStub,
    teardown: function () {
      timers.forEach(function (h) {
        clearTimeout(h);
        clearInterval(h);
      });
    },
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
function findUserBubble(row) {
  return row.children.find(function (c) {
    return c._classSet.has("bubble-user");
  });
}
function markdownHtml(bub) {
  // شاخهٔ مارک‌داون یک holder را به‌عنوان فرزند حباب می‌افزاید و innerHTML آن
  // همان خروجی پارس‌شده است؛ شاخهٔ خطا فرزندی ندارد و textContent خام است.
  return bub.children
    .map(function (c) {
      return c.innerHTML || "";
    })
    .join("");
}

const MD_TEXT = "**bold** [x](https://example.com)"; // لینک نسبی را رندرر امن حذف می‌کند؛ لینک https لازم است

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

async function main() {
  /* --- ورودی دارای error:true با متن مارک‌داون‌نما: متن خام، حباب خطا --- */
  await ok("بازپخش ورودی error:true: متن خام در حباب خطا، بدون پارس مارک‌داون", async function () {
    const app = await loadApp([{ role: "assistant", content: MD_TEXT, error: true }]);
    try {
      const rows = findRows(app);
      assert.strictEqual(rows.length, 1, "باید دقیقاً یک ردیف بازپخش شده باشد");
      const bub = findBubble(rows[0], "error");
      assert.ok(bub, "حباب باید کلاس error داشته باشد");
      assert.strictEqual(bub.textContent, MD_TEXT, "متن حباب باید عین رشتهٔ خام باشد");
      assert.strictEqual(bub.children.length, 0, "حباب خطا نباید فرزند مارک‌داون داشته باشد");
      assert.ok(markdownHtml(bub).indexOf("<strong>") === -1, "نباید <strong> پارس شده باشد");
      assert.ok(markdownHtml(bub).indexOf("<a ") === -1, "نباید <a> پارس شده باشد");
    } finally {
      app.teardown();
    }
  });

  /* --- همان متن بدون پرچم: مارک‌داون پارس می‌شود (سازگاری عقب‌رو) --- */
  await ok("بازپخش ورودی بدون پرچم: همان متن مارک‌داون پارس می‌شود", async function () {
    const app = await loadApp([{ role: "assistant", content: MD_TEXT }]);
    try {
      const rows = findRows(app);
      assert.strictEqual(rows.length, 1, "باید دقیقاً یک ردیف بازپخش شده باشد");
      const bub = findBubble(rows[0]);
      assert.ok(bub, "حباب دستیار باید ساخته شده باشد");
      assert.ok(!bub._classSet.has("error"), "حباب بدون پرچم نباید کلاس error داشته باشد");
      const html = markdownHtml(bub);
      assert.ok(html.indexOf("<strong>") !== -1, "بولد باید به <strong> پارس شده باشد");
      assert.ok(html.indexOf("<a ") !== -1, "لینک باید به <a> پارس شده باشد");
    } finally {
      app.teardown();
    }
  });

  /* --- پیام کاربر بدون تغییر بازپخش می‌شود --- */
  await ok("بازپخش پیام کاربر: حباب کاربر با همان متن", async function () {
    const app = await loadApp([{ role: "user", content: "سلام **نه**" }]);
    try {
      const rows = findRows(app);
      assert.strictEqual(rows.length, 1, "باید دقیقاً یک ردیف بازپخش شده باشد");
      const bub = findUserBubble(rows[0]);
      assert.ok(bub, "حباب کاربر باید ساخته شده باشد");
      assert.strictEqual(bub.textContent, "سلام **نه**", "متن کاربر باید خام بماند");
    } finally {
      app.teardown();
    }
  });

  /* --- تاریخچهٔ ترکیبی: ترتیب و نوع هر ورودی حفظ می‌شود --- */
  await ok("بازپخش تاریخچهٔ ترکیبی: کاربر، خطا، عادی — به‌ترتیب و با نوع درست", async function () {
    const app = await loadApp([
      { role: "user", content: "سؤال من" },
      { role: "assistant", content: MD_TEXT, error: true },
      { role: "assistant", content: MD_TEXT },
    ]);
    try {
      const rows = findRows(app);
      assert.strictEqual(rows.length, 3, "باید سه ردیف به‌ترتیب بازپخش شده باشد");
      assert.ok(findUserBubble(rows[0]), "ردیف اول باید حباب کاربر باشد");
      assert.strictEqual(findUserBubble(rows[0]).textContent, "سؤال من");
      const errBub = findBubble(rows[1], "error");
      assert.ok(errBub, "ردیف دوم باید حباب خطا باشد");
      assert.strictEqual(errBub.textContent, MD_TEXT, "حباب خطا باید متن خام باشد");
      const mdBub = findBubble(rows[2]);
      assert.ok(mdBub && !mdBub._classSet.has("error"), "ردیف سوم باید حباب عادی باشد");
      assert.ok(markdownHtml(mdBub).indexOf("<strong>") !== -1, "ردیف سوم باید مارک‌داون پارس شده باشد");
    } finally {
      app.teardown();
    }
  });

  console.log("\nنتیجه: " + passed + " تست سبز");
  process.exit(process.exitCode ? 1 : 0);
}
main().catch(function (err) {
  console.error(err);
  process.exitCode = 1;
  process.exit(1);
});

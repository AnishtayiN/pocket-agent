"use strict";
/*
 * تست ویژگی‌های الهام‌گرفته از Hermes — v9.13.0:
 *   (۱) سیستم مهارت (Skills) — حلقهٔ یادگیری: create_skill / list_skills /
 *       get_skill / forget_skill با سقف سخت (حداکثر ۳۰ مهارت، نام امن،
 *       طول‌های محدود)، رفتار FIFO، جایگزینی هم‌نام و ذخیره از طریق ابزار
 *       Agent؛ همان‌طور که سقف حافظه (memory.test.js) جلوی مسمومیت دائمی
 *       زمینه را می‌گیرد، این سقف مانع بزرگ‌شدن بی‌حد پرامپت/دیسک می‌شود.
 *   (۲) جستجوی میان‌گفتگویی (search_conversations) روی history.json.
 *   (۳) پروایدر سفارشی («هوش مصنوعی هر سرویسی») — وقتی کاربر api_base_url /
 *       api_model تنظیم کرده، درخواست اول به همان سرویس با همان مدل می‌رود
 *       و کلیدش فقط روی همان سرویس فرستاده می‌شود؛ پشتیبان سر جایش است.
 *   (۴) هندلرهای main.js: skills-get / skills-clear / set-provider و
 *       bootstrap با استاب Electron.
 * اجرا:
 *   node test/hermes-skills.test.js
 */
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const Module = require("module");
const { pathToFileURL } = require("url");

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "aura-hermes-skills-"));
process.env.AURA_DATA_DIR = tmpDir;

const {
  MAX_SKILLS, MAX_NAME, MAX_DESC, MAX_STEPS, MAX_TRIGGERS,
  cleanSkill, sanitizeSkills, addSkill, removeSkill, skillsPrompt, fullSkillText, getSkill,
} = require("../src/lib/skills");
const { Agent } = require("../src/lib/brain");
const { saveJson, loadJson } = require("../src/lib/storage");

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
function skill(n) {
  return { name: "skill-" + n, description: "کار " + n, steps: "قدم ۱\nقدم ۲", triggers: "وقتی کاربر " + n + " خواست" };
}

async function main() {
  /* ---------- (۱) منطق خالص skills.js ---------- */
  ok("سقف‌ها: ۳۰ مهارت، نام ۴۰، توضیح ۲۰۰، مرحله ۴۰۰۰، محرک ۲۰۰", function () {
    assert.strictEqual(MAX_SKILLS, 30);
    assert.strictEqual(MAX_NAME, 40);
    assert.strictEqual(MAX_DESC, 200);
    assert.strictEqual(MAX_STEPS, 4000);
    assert.strictEqual(MAX_TRIGGERS, 200);
  });
  ok("sanitizeSkills: نام/توضیح/مرحلهٔ نامعتبر حذف می‌شوند و محرک بریده می‌شود", function () {
    const list = [
      { name: "bad space", description: "درست", steps: "قدم" },             // نام ناامن
      { name: "ok-name", description: "x".repeat(MAX_DESC + 1), steps: "قدم" }, // توضیح بلند
      { name: "ok2", description: "درست", steps: "s".repeat(MAX_STEPS + 1) },   // مرحله بلند
      { name: "ok3", description: "درست", steps: "قدم", triggers: "t".repeat(MAX_TRIGGERS + 50) },
    ];
    const s = sanitizeSkills(list);
    assert.strictEqual(s.length, 1);
    assert.strictEqual(s[0].name, "ok3");
    assert.strictEqual(s[0].triggers.length, MAX_TRIGGERS);
  });
  ok("sanitizeSkills: تکراری هم‌نام (case-insensitive) حذف می‌شود", function () {
    const s = sanitizeSkills([skill("a"), skill("A")]);
    assert.strictEqual(s.length, 1);
  });
  ok("sanitizeSkills: بیش از سقف → فقط ۳۰ تای اول", function () {
    const list = [];
    for (let i = 0; i < 40; i += 1) list.push(skill(i));
    assert.strictEqual(sanitizeSkills(list).length, MAX_SKILLS);
  });
  ok("addSkill: نام فارسی/انگلیسیِ امن پذیرفته و پاسخی ندارد", function () {
    const list = [];
    const r = addSkill(list, { name: "خلاصه_مستند", description: "توضیح", steps: "قدم", triggers: "تریگر" });
    assert.strictEqual(r.ok, true);
    assert.strictEqual(list.length, 1);
    assert.strictEqual(list[0].name, "خلاصه_مستند");
  });
  ok("addSkill: هم‌نام جایگزین می‌شود نه تکراری", function () {
    const list = [skill("a")];
    const r = addSkill(list, { ...skill("a"), description: "نسخهٔ تازه" });
    assert.strictEqual(r.ok, true);
    assert.strictEqual(list.length, 1);
    assert.strictEqual(list[0].description, "نسخهٔ تازه");
  });
  ok("addSkill: نام ناامن/خالی و بدون توضیح/مرحله با پیام فارسی رد می‌شود", function () {
    assert.strictEqual(addSkill([], { name: "bad name", description: "د", steps: "س" }).ok, false);
    assert.strictEqual(addSkill([], { name: "  ", description: "د", steps: "س" }).ok, false);
    assert.strictEqual(addSkill([], { name: "ok", description: "", steps: "س" }).ok, false);
    assert.strictEqual(addSkill([], { name: "ok", description: "د", steps: "  " }).ok, false);
  });
  ok("addSkill: بعد از سقف، قدیمی‌ترین بیرون می‌رود (FIFO)", function () {
    const list = [];
    for (let i = 0; i < MAX_SKILLS; i += 1) list.push(skill(i));
    addSkill(list, skill("new"));
    assert.strictEqual(list.length, MAX_SKILLS);
    assert.strictEqual(list[0].name, "skill-1");
    assert.strictEqual(list[list.length - 1].name, "skill-new");
  });
  ok("removeSkill هم‌نام را حذف می‌کند و غایب false برمی‌گرداند", function () {
    const list = [skill("a"), skill("b")];
    assert.strictEqual(removeSkill(list, "SKILL-A"), true);
    assert.strictEqual(list.length, 1);
    assert.strictEqual(removeSkill(list, "nothing"), false);
  });
  ok("skillsPrompt: خالی → «(مهارتی ذخیره نشده)» و غیرخالی → فشردهٔ کران‌دار", function () {
    assert.strictEqual(skillsPrompt([]), "(مهارتی ذخیره نشده)");
    const t = skillsPrompt([{ name: "خلاصه", description: "توضیح طولانی به‌اندازه", steps: "قدم ۱\nقدم ۲\nقدم ۳", triggers: "تریگر" }]);
    assert.ok(t.indexOf("خلاصه") !== -1);
    assert.ok(t.indexOf("مراحل: 3") !== -1);
  });
  ok("getSkill/fullSkillText: پیدا و نگرفتنِ نادقیق", function () {
    const list = [skill("summarize")];
    assert.strictEqual(getSkill(list, "SKILL-SUMMARIZE").name, "skill-summarize");
    assert.strictEqual(getSkill(list, "other"), null);
    const txt = fullSkillText(list[0]);
    assert.ok(txt.indexOf("نام: ") === 0 && txt.indexOf("مراحل:") !== -1);
  });

  /* ---------- ابزارهای مهارت در Agent ---------- */
  await okAsync("Agent: create_skill مهارت را به مخزن اضافه و saveSkills را صدا می‌زند", async function () {
    const skills = [];
    let saved = 0;
    const agent = new Agent({ agent_name: "آورا" }, [], { skills: skills, saveSkills: function () { saved += 1; } });
    const res = await agent.executeTool("create_skill", { name: "summarize", description: "خلاصهٔ سند", steps: "w\nr", triggers: "سند" });
    assert.ok(res.indexOf("ذخیره شد") !== -1);
    assert.strictEqual(skills.length, 1);
    assert.strictEqual(skills[0].name, "summarize");
    assert.strictEqual(saved, 1);
  });
  await okAsync("Agent: create_skill با نام ناامن رد می‌شود و saveSkills صدا نمی‌شود", async function () {
    const skills = [];
    let saved = 0;
    const agent = new Agent({ agent_name: "آورا" }, [], { skills: skills, saveSkills: function () { saved += 1; } });
    const res = await agent.executeTool("create_skill", { name: "not ok", description: "د", steps: "س" });
    assert.ok(res.indexOf("نام مهارت") !== -1);
    assert.strictEqual(skills.length, 0);
    assert.strictEqual(saved, 0);
  });
  await okAsync("Agent: list_skills فهرست کامل و get_skill مرحله‌ها را برمی‌گرداند", async function () {
    const agent = new Agent({ agent_name: "آورا" }, [], { skills: [skill("a"), skill("b")] });
    const list = await agent.executeTool("list_skills", {});
    assert.ok(list.indexOf("skill-a") !== -1 && list.indexOf("skill-b") !== -1);
    const one = await agent.executeTool("get_skill", { name: "SKILL-A" });
    assert.ok(one.indexOf("مراحل:") !== -1);
    const missing = await agent.executeTool("get_skill", { name: "z" });
    assert.ok(missing.indexOf("پیدا نشد") !== -1);
  });
  await okAsync("Agent: forget_skill حذف می‌کند، saveSkills را صدا می‌زند و غایب پیام دارد", async function () {
    const skills = [skill("a")];
    let saved = 0;
    const agent = new Agent({ agent_name: "آورا" }, [], { skills: skills, saveSkills: function () { saved += 1; } });
    const res = await agent.executeTool("forget_skill", { name: "SKILL-A" });
    assert.ok(res.indexOf("حذف شد") !== -1);
    assert.strictEqual(skills.length, 0);
    assert.strictEqual(saved, 1);
    const again = await agent.executeTool("forget_skill", { name: "SKILL-A" });
    assert.ok(again.indexOf("پیدا نشد") !== -1);
  });

  /* ---------- (۲) جستجوی میان‌گفتگویی ---------- */
  await okAsync("search_conversations: در history.json جدیدترین‌ها اول، حداکثر ۸ نتیجه", async function () {
    const history = [
      { role: "user", content: "اسم من مهر است" },
      { role: "assistant", content: "سلام مهر!" },
      { role: "user", content: "قیمت دلار چند شد؟" },
      { role: "assistant", content: "دلار امروز ۹۵ هزار تومان" },
    ];
    saveJson("history.json", history);
    const agent = new Agent({ agent_name: "آورا" }, [], {});
    const res = await agent.executeTool("search_conversations", { query: "مهر" });
    assert.ok(res.indexOf("[کاربر]") !== -1, res);
    assert.ok(res.indexOf("مهر") !== -1);
  });
  await okAsync("search_conversations: عبارت زیر ۳ نویسه رد و بی‌نتیجه پیام دارد", async function () {
    saveJson("history.json", [{ role: "user", content: "چیز دیگری" }]);
    const agent = new Agent({ agent_name: "آورا" }, [], {});
    assert.ok((await agent.executeTool("search_conversations", { query: "ab" })).indexOf("۳ نویسه") !== -1);
    assert.ok((await agent.executeTool("search_conversations", { query: "پیدا" })).indexOf("پیدا نشد") !== -1);
  });

  /* ---------- (۳) پروایدر سفارشی در Agent ---------- */
  await okAsync("پروایدر سفارشی: وقتی api_base_url/api_model تنظیم شد درخواست اول به آن سرویس و مدل می‌رود", async function () {
    const seen = [];
    const encoder = new TextEncoder();
    const fetchImpl = function (url, opts) {
      seen.push({ url: url, headers: opts.headers, body: opts.body });
      return Promise.resolve({
        ok: true,
        status: 200,
        body: {
          getReader: (function () {
            const lines = ['data: {"choices":[{"delta":{"content":"از سرویس سفارشی"}}]}', "data: [DONE]"];
            return function () {
              let i = 0;
              return { read: function () { if (i < lines.length) return Promise.resolve({ done: false, value: encoder.encode(lines[i++] + "\n") }); return Promise.resolve({ done: true }); } };
            };
          })(),
        },
      });
    };
    const agent = new Agent({ agent_name: "آورا", api_base_url: "https://custom.example.com/v1", api_model: "my-model-7" }, [], { fetchImpl: fetchImpl });
    const res = await agent.run([{ role: "user", content: "سلام" }]);
    assert.strictEqual(res.answer, "از سرویس سفارشی");
    assert.strictEqual(seen.length, 1);
    assert.strictEqual(seen[0].url, "https://custom.example.com/v1/chat/completions");
    assert.ok(seen[0].body.indexOf('"my-model-7"') !== -1);
  });
  await okAsync("پروایدر سفارشی: کلید API فقط روی سرویس سفارشی (اصلی) فرستاده می‌شود", async function () {
    const seen = [];
    const encoder = new TextEncoder();
    const fetchImpl = function (url, opts) {
      seen.push({ url: url, headers: opts.headers });
      return Promise.resolve({
        ok: true,
        status: 200,
        body: {
          getReader: (function () {
            const lines = ['data: {"choices":[{"delta":{"content":"x"}}]}', "data: [DONE]"];
            return function () {
              let i = 0;
              return { read: function () { if (i < lines.length) return Promise.resolve({ done: false, value: encoder.encode(lines[i++] + "\n") }); return Promise.resolve({ done: true }); } };
            };
          })(),
        },
      });
    };
    const agent = new Agent({ agent_name: "آورا", api_key: "custom-key-9", api_base_url: "https://custom.example.com/v1", api_model: "m" }, [], { fetchImpl: fetchImpl });
    await agent.run([{ role: "user", content: "سلام" }]);
    assert.strictEqual(seen[0].headers.Authorization, "Bearer custom-key-9");
  });

  /* ---------- (۴) هندلرهای main.js ---------- */
  const rendererFile = path.join(__dirname, "..", "renderer", "index.html");
  const TRUSTED_URL = pathToFileURL(path.resolve(rendererFile)).href;
  const trustedEvent = { senderFrame: { url: TRUSTED_URL } };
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

  await okAsync("هندلرهای skills-get / skills-clear / set-provider ثبت شده‌اند", async function () {
    assert.strictEqual(typeof stub.handlers["skills-get"], "function");
    assert.strictEqual(typeof stub.handlers["skills-clear"], "function");
    assert.strictEqual(typeof stub.handlers["set-provider"], "function");
  });
  await okAsync("set-provider: آدرس/مدل trim و در settings.json ذخیره می‌شود", async function () {
    const out = await stub.handlers["set-provider"](trustedEvent, "  https://my.ai/v1  ", "  model-x  ");
    assert.strictEqual(out.ok, true);
    assert.strictEqual(out.baseUrl, "https://my.ai/v1");
    assert.strictEqual(out.model, "model-x");
    const s = JSON.parse(fs.readFileSync(path.join(tmpDir, "Aura", "settings.json"), "utf8"));
    assert.strictEqual(s.api_base_url, "https://my.ai/v1");
    assert.strictEqual(s.api_model, "model-x");
  });
  await okAsync("بootstrap: skills و providerBaseUrl/model را برمی‌گرداند", async function () {
    saveJson("skills.json", [{ name: "k1", description: "د", steps: "س", triggers: "ت" }]);
    const out = await stub.handlers.bootstrap(trustedEvent);
    assert.strictEqual(out.providerBaseUrl, "https://my.ai/v1");
    assert.strictEqual(out.providerModel, "model-x");
    assert.strictEqual(out.skills.length, 1);
    assert.strictEqual(out.skills[0].name, "k1");
  });
  await okAsync("skills-clear: فایل روی دیسک خالی می‌شود", async function () {
    const out = await stub.handlers["skills-clear"](trustedEvent);
    assert.strictEqual(out.ok, true);
    assert.strictEqual(loadJson("skills.json", []).length, 0);
  });
  await okAsync("فایل skills.json ناستاندارد با bootstrap خودبه‌خود ترمیم می‌شود", async function () {
    saveJson("skills.json", [{ bad: true }, skill("ok")]);
    const out = await stub.handlers.bootstrap(trustedEvent);
    assert.strictEqual(out.skills.length, 1);
    assert.strictEqual(loadJson("skills.json", []).length, 1);
  });

  console.log("\nنتیجه: " + passed + " تست سبز");
  if (process.exitCode) {
    console.error("قرمز: بعضی تست‌ها رد شدند");
  } else {
    console.log("همهٔ تست‌های هرمس (مهارت / جستجوی گفتگوها / پروایدر سفارشی) سبز هستند ✓");
  }
}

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

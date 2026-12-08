"use strict";
/*
 * تست‌های گیت تأیید run_python — Findings 5+7 (P1):
 * هیچ کد پایتونی بدون اجازهٔ کاربر اجرا نمی‌شود؛ «همیشه برای این نشست»
 * فقط در حافظهٔ همین نمونهٔ گیت می‌ماند و با شروع تازهٔ برنامه از بین می‌رود.
 * بدون شبکه؛ اجرای واقعی پایتون فقط با AURA_DATA_DIR موقت. اجرا:
 *   node test/python-gate.test.js
 * خروجی سبز: همهٔ assertها رد شوند؛ خروجی قرمز: علت چاپ می‌شود.
 */
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "aura-py-gate-"));
process.env.AURA_DATA_DIR = tmpDir;

const { createPythonGate } = require("../src/lib/python-gate");
const { toolRunPython } = require("../src/lib/tools");
const { workspaceDir } = require("../src/lib/storage");
const { systemPrompt, Agent } = require("../src/lib/brain");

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

function runFiles() {
  return fs.readdirSync(workspaceDir()).filter(function (f) { return f.indexOf("run_") === 0; });
}

async function main() {
  /* --- گیت: منطق خالص تأیید --- */
  await okAsync("بدون تابع تأیید، پیش‌فرض رد می‌کند (هرگز بی‌اجازه اجرا نمی‌شود)", async function () {
    const gate = createPythonGate();
    assert.strictEqual(await gate.requestRun("print(1)"), false);
  });

  await okAsync("رد کاربر → false و دفعات بعد دوباره سؤال می‌شود", async function () {
    let asked = 0;
    const gate = createPythonGate(function () { asked += 1; return Promise.resolve({ allowed: false, always: false }); });
    assert.strictEqual(await gate.requestRun("print(1)"), false);
    assert.strictEqual(await gate.requestRun("print(2)"), false);
    assert.strictEqual(asked, 2);
  });

  await okAsync("اجازهٔ یک‌باره → فقط همان یک اجرا؛ اجرای بعد دوباره سؤال می‌شود", async function () {
    let asked = 0;
    const gate = createPythonGate(function () { asked += 1; return Promise.resolve({ allowed: true, always: false }); });
    assert.strictEqual(await gate.requestRun("print(1)"), true);
    assert.strictEqual(await gate.requestRun("print(2)"), true);
    assert.strictEqual(asked, 2);
  });

  await okAsync("«همیشه برای این نشست» → دفعات بعد بدون سؤال اجازه می‌دهد", async function () {
    let asked = 0;
    const gate = createPythonGate(function () { asked += 1; return Promise.resolve({ allowed: true, always: true }); });
    assert.strictEqual(await gate.requestRun("print(1)"), true);
    assert.strictEqual(await gate.requestRun("print(2)"), true);
    assert.strictEqual(await gate.requestRun("print(3)"), true);
    assert.strictEqual(asked, 1);
  });

  await okAsync("نمونهٔ جدید گیت یعنی نشست تازه → دوباره سؤال می‌شود", async function () {
    let asked = 0;
    const askUser = function () { asked += 1; return Promise.resolve({ allowed: true, always: true }); };
    const gate1 = createPythonGate(askUser);
    assert.strictEqual(await gate1.requestRun("print(1)"), true);
    assert.strictEqual(await gate1.requestRun("print(2)"), true);
    const gate2 = createPythonGate(askUser);
    assert.strictEqual(await gate2.requestRun("print(3)"), true);
    assert.strictEqual(asked, 2);
  });

  await okAsync("خطای تابع تأیید → رد می‌کند (fail-closed)", async function () {
    const gate = createPythonGate(function () { return Promise.reject(new Error("پنجره بسته شد")); });
    assert.strictEqual(await gate.requestRun("print(1)"), false);
  });

  /* --- toolRunPython: گیت پیش از نوشتن فایل و spawn --- */
  await okAsync("رد گیت → نتیجهٔ «کاربر رد کرد» و هیچ فایل run_ ساخته نمی‌شود", async function () {
    const before = runFiles();
    const gate = createPythonGate(function () { return Promise.resolve({ allowed: false, always: false }); });
    const res = await toolRunPython({ code: "print(1)" }, gate);
    assert.ok(res.indexOf("رد کرد") !== -1, "result=" + res);
    assert.deepStrictEqual(runFiles(), before);
  });

  await okAsync("بدون گیت → پیش‌فرض رد می‌شود و هیچ فایل run_ ساخته نمی‌شود", async function () {
    const before = runFiles();
    const res = await toolRunPython({ code: "print(1)" });
    assert.ok(res.indexOf("رد کرد") !== -1, "result=" + res);
    assert.deepStrictEqual(runFiles(), before);
  });

  await okAsync("کد خالی → خطای خالی بودن، بدون سؤال از کاربر", async function () {
    let asked = 0;
    const gate = createPythonGate(function () { asked += 1; return Promise.resolve({ allowed: true, always: false }); });
    const res = await toolRunPython({ code: "   " }, gate);
    assert.ok(res.indexOf("خالی است") !== -1, "result=" + res);
    assert.strictEqual(asked, 0);
  });

  await okAsync("اجازهٔ گیت → کد واقعاً اجرا می‌شود و خروجی برمی‌گردد", async function () {
    const gate = createPythonGate(function () { return Promise.resolve({ allowed: true, always: false }); });
    const res = await toolRunPython({ code: "print(40+2)" }, gate);
    assert.ok(res.indexOf("42") !== -1, "result=" + res);
  });

  /* --- پرامپت سیستم: مدل بداند اجرا نیاز به اجازه دارد --- */
  ok("پرامپت سیستم می‌گوید اجرای پایتون نیاز به اجازهٔ کاربر دارد", function () {
    const p = systemPrompt("آورا", []);
    assert.ok(p.indexOf("اجازه") !== -1, "prompt must mention user permission for run_python");
    assert.ok(p.indexOf("run_python") !== -1);
  });

  /* --- Agent: ابزار run_python از گیت deps عبور می‌کند --- */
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
  function toolCallFetch(code, seen) {
    const content = "```tool\n" + JSON.stringify({ name: "run_python", args: { code: code } }) + "\n```";
    const toolLine = "data: " + JSON.stringify({ choices: [{ delta: { content: content } }] });
    const finalLine = "data: " + JSON.stringify({ choices: [{ delta: { content: "تمام شد" } }] });
    let call = 0;
    return function (url, opts) {
      call += 1;
      seen.push(JSON.parse(opts.body).messages);
      if (call === 1) return Promise.resolve(sseResponse([toolLine, "data: [DONE]"]));
      return Promise.resolve(sseResponse([finalLine, "data: [DONE]"]));
    };
  }

  await okAsync("Agent با گیتِ ردکننده → نتیجهٔ رد به مدل برمی‌گردد و کدی اجرا نمی‌شود", async function () {
    const seen = [];
    let asked = 0;
    const gate = createPythonGate(function (code) { asked += 1; assert.strictEqual(code, "print(1)"); return Promise.resolve({ allowed: false, always: false }); });
    const before = runFiles();
    const agent = new Agent({ agent_name: "آورا" }, [], { fetchImpl: toolCallFetch("print(1)", seen), pythonGate: gate });
    const res = await agent.run([{ role: "user", content: "یک را چاپ کن" }]);
    assert.strictEqual(res.answer, "تمام شد");
    assert.strictEqual(asked, 1);
    assert.deepStrictEqual(runFiles(), before);
    const toolResult = seen[1].filter(function (m) { return m.role === "user" && m.content.indexOf("نتیجه ابزار run_python") === 0; });
    assert.strictEqual(toolResult.length, 1);
    assert.ok(toolResult[0].content.indexOf("رد کرد") !== -1, "tool result=" + toolResult[0].content);
  });

  await okAsync("Agent با گیتِ اجازه‌دهنده → کد اجرا و خروجی به مدل برمی‌گردد", async function () {
    const seen = [];
    const gate = createPythonGate(function () { return Promise.resolve({ allowed: true, always: false }); });
    const agent = new Agent({ agent_name: "آورا" }, [], { fetchImpl: toolCallFetch("print(40+2)", seen), pythonGate: gate });
    const res = await agent.run([{ role: "user", content: "چهل و دو را چاپ کن" }]);
    assert.strictEqual(res.answer, "تمام شد");
    const toolResult = seen[1].filter(function (m) { return m.role === "user" && m.content.indexOf("نتیجه ابزار run_python") === 0; });
    assert.strictEqual(toolResult.length, 1);
    assert.ok(toolResult[0].content.indexOf("42") !== -1, "tool result=" + toolResult[0].content);
  });

  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_e) {}
  console.log("\nنتیجه: " + passed + " تست سبز");
  if (process.exitCode) {
    console.error("قرمز: بعضی تست‌ها رد شدند");
  } else {
    console.log("همهٔ تست‌های گیت پایتون سبز هستند ✓");
  }
}

main().catch(function (e) {
  console.error("خطای اجرای تست‌ها: " + (e && e.stack ? e.stack : e));
  process.exit(1);
});

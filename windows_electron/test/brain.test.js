"use strict";
/*
 * تست‌های مغز JS — بدون شبکه (با fetch جعلی). اجرا:
 *   node test/brain.test.js
 * خروجی سبز: همهٔ assertها رد شوند؛ خروجی قرمز: علت چاپ می‌شود.
 */
const assert = require("assert");
const {
  TOOL_BLOCK_RE,
  systemPrompt,
  looksFactualQuestion,
  parseVerifyVerdict,
  consumeSseLines,
  formatLocalTime,
  Agent,
  MAX_TOOL_ROUNDS,
} = require("../src/lib/brain");
const {
  MAX_HISTORY_MESSAGES,
  HISTORY_CHAR_BUDGET,
  trimHistory,
  buildMessages,
} = require("../src/lib/history");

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

async function main() {
  /* --- regex بلوک ابزار --- */
  ok("بلوک tool ساده استخراج می‌شود", function () {
    const m = TOOL_BLOCK_RE.exec('سلام\n```tool\n{"name": "get_time", "args": {}}\n```');
    assert.ok(m);
    const call = JSON.parse(m[1]);
    assert.strictEqual(call.name, "get_time");
  });
  ok("بلوک چندخطی با DOTALL", function () {
    const m = TOOL_BLOCK_RE.exec('```tool\n{\n  "name": "web_search",\n  "args": {"query": "آخرین اخبار"}\n}\n```');
    assert.ok(m);
    assert.strictEqual(JSON.parse(m[1]).args.query, "آخرین اخبار");
  });
  ok("بلوک json معمولی به‌عنوان ابزار شناخته نمی‌شود", function () {
    assert.strictEqual(TOOL_BLOCK_RE.exec('```json\n{"a":1}\n```'), null);
  });
  ok("پاسخ بدون بلوک، نهایی است", function () {
    assert.strictEqual(TOOL_BLOCK_RE.exec("پاسخ نهایی بدون ابزار"), null);
  });

  /* --- پرامپت سیستم --- */
  ok("پرامپت سیستم نام و حافظه را دارد", function () {
    const p = systemPrompt("جیبی", ["اسم کاربر مهر است"]);
    assert.ok(p.indexOf("جیبی") !== -1);
    assert.ok(p.indexOf("- اسم کاربر مهر است") !== -1);
    assert.ok(p.indexOf("```tool") !== -1);
  });
  ok("حافظهٔ خالی → (خالی)", function () {
    assert.ok(systemPrompt("آورا", []).indexOf("(خالی)") !== -1);
  });

  /* --- پارس SSE --- */
  ok("دلتا و ریژنینگ جدا می‌شوند", function () {
    const events = [];
    const r = consumeSseLines([
      'data: {"choices":[{"delta":{"reasoning":"فکر"}}]}',
      'data: {"choices":[{"delta":{"content":"سلام"}}]}',
      'data: {"choices":[{"delta":{"content":" خوب"}}]}',
      "data: [DONE]",
    ], function (k, p) { events.push(k + ":" + p); });
    assert.strictEqual(r.content, "سلام خوب");
    assert.strictEqual(r.reasoning, "فکر");
    assert.strictEqual(r.done, true);
    assert.deepStrictEqual(events, ["reason:فکر", "delta:سلام", "delta: خوب"]);
  });
  ok("reasoning_content هم پشتیبانی می‌شود", function () {
    const r = consumeSseLines(['data: {"choices":[{"delta":{"reasoning_content":"فکر۲"}}]}']);
    assert.strictEqual(r.reasoning, "فکر۲");
  });
  ok("chunk.error پیام خطا را می‌دهد", function () {
    const r = consumeSseLines(['data: {"error": {"message": "سقف روزانه پر است"}}']);
    assert.strictEqual(r.error, "سقف روزانه پر است");
  });
  ok("error رشته‌ای هم پشتیبانی می‌شود", function () {
    const r = consumeSseLines(['data: {"error": "خطای سرور"}']);
    assert.strictEqual(r.error, "خطای سرور");
  });
  ok("خطوط نامعتبر نادیده گرفته می‌شوند", function () {
    const r = consumeSseLines(["", "event: ping", "data: نه-جیسون", 'data: {"choices":[{"delta":{"content":"اوکی"}}]}']);
    assert.strictEqual(r.content, "اوکی");
  });
  ok("خط بدون data نادیده گرفته می‌شود", function () {
    const r = consumeSseLines([":keepalive"]);
    assert.strictEqual(r.content, "");
    assert.strictEqual(r.done, false);
  });

  /* --- فرمت ساعت --- */
  ok("فرمت ساعت عین strftime است", function () {
    assert.match(formatLocalTime(), /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  });

  /* --- ساخت Response جعلی برای استریم --- */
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
              // SSE واقعی هر رویداد را با \n تمام می‌کند
              if (i < lines.length) return Promise.resolve({ done: false, value: encoder.encode(lines[i++] + "\n") });
              return Promise.resolve({ done: true });
            },
          };
        },
      },
    };
  }

  function jsonResponder(map) {
    return function (url) {
      for (const key of Object.keys(map)) {
        if (url.indexOf(key) !== -1) return Promise.resolve(map[key]);
      }
      return Promise.resolve(sseResponse([], 500));
    };
  }

  // فیک‌ها باید per-call باشند (streamer حالت‌دار است)
  const sseFinal = function () {
    return sseResponse([
      'data: {"choices":[{"delta":{"content":"پاسخ نهایی کامل"}}]}',
      "data: [DONE]",
    ]);
  };

  /* --- Agent.run با چت جعلی --- */
  await okAsync("دور اول بدون ابزار → پاسخ نهایی", async function () {
    const agent = new Agent({ agent_name: "آورا" }, [], { fetchImpl: jsonResponder({ "text.pollinations.ai": sseFinal() }) });
    const events = [];
    const res = await agent.run([{ role: "user", content: "سلام" }], function (k) { events.push(k); });
    assert.strictEqual(res.answer, "پاسخ نهایی کامل");
    assert.strictEqual(res.stopped, false);
    assert.deepStrictEqual(events, ["delta"]);
  });

  await okAsync("یک ابزار کامل اجرا و نتیجه به تاریخچه می‌رود", async function () {
    const lines = [
      'data: {"choices":[{"delta":{"content":"بررسی می‌کنم.\\n```tool\\n{\\"name\\": \\"remember\\", \\"args\\": {\\"fact\\": \\"آزمون\\"}}\\n```"}}]}',
      "data: [DONE]",
    ];
    let call = 0;
    const fetchImpl = function () {
      call += 1;
      return Promise.resolve(call === 1 ? sseResponse(lines) : sseFinal());
    };
    const saved = [];
    const memory = [];
    const agent = new Agent({ agent_name: "آورا" }, memory, {
      fetchImpl: fetchImpl,
      saveMemory: function (m) { saved.push(m.slice()); },
    });
    const events = [];
    const res = await agent.run([], function (k, p) { events.push(k + ":" + p); });
    assert.strictEqual(res.answer, "پاسخ نهایی کامل");
    assert.deepStrictEqual(memory, ["آزمون"]);
    assert.strictEqual(saved.length, 1);
    assert.deepStrictEqual(events, [
      "delta:بررسی می‌کنم.\n```tool\n{\"name\": \"remember\", \"args\": {\"fact\": \"آزمون\"}}\n```",
      "tool:remember",
      "tool_done:remember",
      "delta:پاسخ نهایی کامل",
    ]);
  });

  await okAsync("fallback دوم بعد از شکست اول استفاده می‌شود", async function () {
    const calls = [];
    const fetchImpl = function (url) {
      calls.push(url);
      if (calls.length === 1) return Promise.resolve(sseResponse([], 500));
      return Promise.resolve(sseFinal());
    };
    const agent = new Agent({ agent_name: "آورا" }, [], { fetchImpl: fetchImpl });
    const res = await agent.run([{ role: "user", content: "سلام" }]);
    assert.strictEqual(res.answer, "پاسخ نهایی کامل");
    assert.ok(calls[0].indexOf("text.pollinations.ai") !== -1);
    assert.ok(calls[1].indexOf("apisfreellm.com") !== -1);
  });

  await okAsync("partial وسط استریم حفظ می‌شود", async function () {
    const encoder = new TextEncoder();
    let read = 0;
    const first = 'data: {"choices":[{"delta":{"content":"بخش اول "}}]}';
    const failingStream = {
      ok: true,
      status: 200,
      body: {
        getReader: function () {
          return {
            read: function () {
              if (read === 0) {
                read += 1;
                return Promise.resolve({ done: false, value: encoder.encode(first + "\n") });
              }
              return Promise.reject(new Error("connection reset"));
            },
          };
        },
      },
    };
    let calls = 0;
    const fetchImpl = function () { calls += 1; return Promise.resolve(failingStream); };
    const agent = new Agent({ agent_name: "آورا" }, [], { fetchImpl: fetchImpl });
    const res = await agent.run([{ role: "user", content: "سلام" }]);
    assert.strictEqual(res.answer, "بخش اول");
    assert.strictEqual(calls, 1);
  });

  await okAsync("stop وسط حلقه → «⏹ متوقف شد.»", async function () {
    const agent = new Agent({ agent_name: "آورا" }, [], { fetchImpl: jsonResponder({ "text.pollinations.ai": sseFinal() }) });
    const res = await agent.run([{ role: "user", content: "سلام" }], function () {}, function () { return true; });
    assert.strictEqual(res.stopped, true);
    assert.ok(res.answer.indexOf("⏹ متوقف شد.") === 0);
  });

  await okAsync("ابزار ناشناخته پیام خطا می‌دهد و ادامه می‌یابد", async function () {
    const toolLine = 'data: {"choices":[{"delta":{"content":"```tool\\n{\\"name\\": \\"nope\\", \\"args\\": {}}\\n```"}}]}';
    let call = 0;
    const fetchImpl = function () {
      call += 1;
      return Promise.resolve(call === 1 ? sseResponse([toolLine, "data: [DONE]"]) : sseFinal());
    };
    const agent = new Agent({ agent_name: "آورا" }, [], { fetchImpl: fetchImpl });
    const events = [];
    const res = await agent.run([], function (k, p) { events.push(k + ":" + p); });
    assert.strictEqual(res.answer, "پاسخ نهایی کامل");
    assert.ok(events.indexOf("tool_done:nope") !== -1);
  });

  await okAsync("سقف ۸ دور ابزار → جمع‌بندی اجباری", async function () {
    const toolLine = 'data: {"choices":[{"delta":{"content":"```tool\\n{\\"name\\": \\"get_time\\", \\"args\\": {}}\\n```"}}]}';
    const fetchImpl = function () { return Promise.resolve(sseResponse([toolLine, "data: [DONE]"])); };
    const agent = new Agent({ agent_name: "آورا" }, [], { fetchImpl: fetchImpl });
    let toolCalls = 0;
    const res = await agent.run([], function (k) { if (k === "tool") toolCalls += 1; });
    assert.strictEqual(toolCalls, MAX_TOOL_ROUNDS);
    assert.ok(res.answer.indexOf("به سقف دفعات استفاده از ابزار رسیدم") === 0);
    assert.strictEqual(res.stopped, false);
  });

  await okAsync("هر دو ارائه‌دهنده مردند → پیام نهایی خطا", async function () {
    const fetchImpl = function () { return Promise.resolve(sseResponse([], 500)); };
    const agent = new Agent({ agent_name: "آورا" }, [], { fetchImpl: fetchImpl });
    await assert.rejects(
      function () { return agent.run([{ role: "user", content: "سلام" }]); },
      /سرویس هوش مصنوعی پاسخ نداد/
    );
  });

  /* --- برش تاریخچه: سقف ۶۰ پیام (مثل پایتون) + بودجه کاراکتر (مثل اندروید) --- */
  function fakeHistory(n, len) {
    const out = [];
    for (let i = 0; i < n; i += 1) out.push({ role: i % 2 === 0 ? "user" : "assistant", content: "m" + i + " " + "x".repeat(Math.max(0, (len || 10) - 4)) });
    return out;
  }
  ok("سقف تاریخچه ۶۰ پیام است (مثل پایتون)", function () {
    assert.strictEqual(MAX_HISTORY_MESSAGES, 60);
  });
  ok("بودجه کاراکتر تاریخچه ۴۲۰۰۰ است (مثل اندروید)", function () {
    assert.strictEqual(HISTORY_CHAR_BUDGET, 42000);
  });
  ok("trimHistory فقط ۶۰ پیام آخر را نگه می‌دارد", function () {
    const kept = trimHistory(fakeHistory(100, 10));
    assert.strictEqual(kept.length, 60);
    assert.ok(kept[0].content.indexOf("m40") === 0);
    assert.ok(kept[59].content.indexOf("m99") === 0);
  });
  ok("trimHistory تاریخچه کوتاه را دست نمی‌زند و ورودی را تغییر نمی‌دهد", function () {
    const h = fakeHistory(3, 10);
    const kept = trimHistory(h);
    assert.strictEqual(kept.length, 3);
    assert.strictEqual(h.length, 3);
    assert.notStrictEqual(kept, h);
  });
  ok("buildMessages پرامپت سیستم را همیشه اول نگه می‌دارد", function () {
    const msgs = buildMessages("سیستم", fakeHistory(100, 1000));
    assert.strictEqual(msgs[0].role, "system");
    assert.strictEqual(msgs[0].content, "سیستم");
  });
  ok("buildMessages قدیمی‌ها را اول حذف می‌کند تا در بودجه ۴۲۰۰۰ بگنجد", function () {
    const msgs = buildMessages("سیستم", fakeHistory(100, 1000));
    const histChars = msgs.slice(1).reduce(function (s, m) { return s + m.content.length; }, 0);
    assert.ok(histChars <= HISTORY_CHAR_BUDGET, "chars=" + histChars);
    assert.ok(msgs.length <= 61, "msgs=" + msgs.length);
    // جدیدترین پیام حتماً هست، قدیمی‌ترین‌ها حذف شده‌اند
    assert.ok(msgs[msgs.length - 1].content.indexOf("m99") === 0);
    assert.ok(msgs.slice(1).every(function (m) { return m.content.indexOf("m0 ") !== 0; }));
  });
  ok("buildMessages یک پیام تکیِ بزرگ‌تر از بودجه را هم نگه می‌دارد (مثل اندروید)", function () {
    const msgs = buildMessages("سیستم", [{ role: "user", content: "y".repeat(50000) }]);
    assert.strictEqual(msgs.length, 2);
    assert.strictEqual(msgs[1].content.length, 50000);
  });
  ok("buildMessages بیش از ۶۰ پیام تاریخچه نمی‌فرستد", function () {
    const msgs = buildMessages("سیستم", fakeHistory(100, 10));
    assert.strictEqual(msgs.length, 61);
  });

  await okAsync("Agent.run در زمان ارسال تاریخچه را می‌بُرد (سقف ۶۰ + بودجه)", async function () {
    let sent = null;
    const fetchImpl = function (url, opts) {
      sent = JSON.parse(opts.body).messages;
      return Promise.resolve(sseFinal());
    };
    const agent = new Agent({ agent_name: "آورا" }, [], { fetchImpl: fetchImpl });
    await agent.run(fakeHistory(100, 1000));
    assert.ok(sent, "no request captured");
    assert.strictEqual(sent[0].role, "system");
    assert.ok(sent.length <= 61, "sent=" + sent.length);
    const histChars = sent.slice(1).reduce(function (s, m) { return s + (m.content || "").length; }, 0);
    assert.ok(histChars <= HISTORY_CHAR_BUDGET, "chars=" + histChars);
  });

  /* --- v9.9.0: گیت ضد‌تنبلی + بازبین سخت‌گیر (همتا با اندروید) --- */
  ok("looksFactualQuestion: سؤال اطلاعاتی آری، کد و احوال‌پرسی نه", function () {
    assert.strictEqual(looksFactualQuestion("قیمت دلار امروز چنده؟"), true);
    assert.strictEqual(looksFactualQuestion("چرا آسمان آبی است؟"), true);
    assert.strictEqual(looksFactualQuestion("یه کد پایتون بنویس"), false);
    assert.strictEqual(looksFactualQuestion("سلام"), false);
    assert.strictEqual(looksFactualQuestion(""), false);
  });
  ok("parseVerifyVerdict: کامل → null، ناقص → کاستی", function () {
    assert.strictEqual(parseVerifyVerdict("کامل"), null);
    assert.strictEqual(parseVerifyVerdict(null), null);
    assert.strictEqual(parseVerifyVerdict("هر چیز دیگر"), null);
    assert.strictEqual(parseVerifyVerdict("ناقص: منبع کم است"), "منبع کم است");
    assert.ok(parseVerifyVerdict("ناقص").length > 0);
  });

  function sseText(text) {
    return sseResponse([
      'data: {"choices":[{"delta":{"content":' + JSON.stringify(text) + '}}]}',
      "data: [DONE]",
    ]);
  }

  await okAsync("گیت ضد‌تنبلی: سؤال اطلاعاتی بدون وب یک بار برگشت می‌خورد", async function () {
    let call = 0;
    const bodies = [];
    const fetchImpl = function (url, opts) {
      call += 1;
      bodies.push(JSON.parse(opts.body).messages);
      return Promise.resolve(call === 1 ? sseText("جواب از حافظه") : sseText("جواب کامل با منبع"));
    };
    const agent = new Agent({ agent_name: "آورا" }, [], { fetchImpl: fetchImpl });
    const res = await agent.run([{ role: "user", content: "پایتخت فرانسه کجاست؟" }]);
    assert.strictEqual(call, 2);
    assert.strictEqual(res.answer, "جواب کامل با منبع");
    const second = bodies[1];
    assert.ok(second[second.length - 1].content.indexOf("[دستور سیستمی]") === 0);
  });

  await okAsync("گیت ضد‌تنبلی فقط یک بار است و احوال‌پرسی را نمی‌گیرد", async function () {
    let call = 0;
    const fetchImpl = function () { call += 1; return Promise.resolve(sseText("سلام! چطوری؟")); };
    const agent = new Agent({ agent_name: "آورا" }, [], { fetchImpl: fetchImpl });
    const res = await agent.run([{ role: "user", content: "سلام" }]);
    assert.strictEqual(call, 1);
    assert.strictEqual(res.answer, "سلام! چطوری؟");
  });

  await okAsync("بازبین: پاسخ وب‌دار یک بار بررسی می‌شود و «کامل» یعنی تحویل", async function () {
    const toolLine = 'data: {"choices":[{"delta":{"content":"```tool\\n{\\"name\\": \\"web_search\\", \\"args\\": {\\"query\\": \\"x\\"}}\\n```"}}]}';
    let call = 0;
    const fetchImpl = function () {
      call += 1;
      if (call === 1) return Promise.resolve(sseResponse([toolLine, "data: [DONE]"]));
      if (call === 2) return Promise.resolve(sseText("پاسخ نهایی https://example.com/a"));
      return Promise.resolve(sseText("کامل"));
    };
    const agent = new Agent({ agent_name: "آورا" }, [], {
      fetchImpl: fetchImpl,
      webSearchImpl: function () { return Promise.resolve("1. t\nhttps://example.com/a\nsnippet"); },
    });
    const events = [];
    const res = await agent.run([{ role: "user", content: "x چیست؟" }], function (k, p) { events.push(k + ":" + p); });
    assert.strictEqual(res.answer, "پاسخ نهایی https://example.com/a");
    assert.ok(events.indexOf("tool:verify") !== -1);
    assert.ok(events.indexOf("tool_done:verify") !== -1);
    assert.strictEqual(call, 3);
  });

  await okAsync("بازبین: «ناقص» یک دور اصلاح می‌گیرد", async function () {
    const toolLine = 'data: {"choices":[{"delta":{"content":"```tool\\n{\\"name\\": \\"web_search\\", \\"args\\": {\\"query\\": \\"x\\"}}\\n```"}}]}';
    let call = 0;
    const fetchImpl = function () {
      call += 1;
      if (call === 1) return Promise.resolve(sseResponse([toolLine, "data: [DONE]"]));
      if (call === 2) return Promise.resolve(sseText("پاسخ ناقص اولیه"));
      if (call === 3) return Promise.resolve(sseText("ناقص: بخش دوم جا افتاده"));
      return Promise.resolve(sseText("پاسخ کامل اصلاح‌شده"));
    };
    const agent = new Agent({ agent_name: "آورا" }, [], {
      fetchImpl: fetchImpl,
      webSearchImpl: function () { return Promise.resolve("1. t\nhttps://example.com/a\nsnippet"); },
    });
    const res = await agent.run([{ role: "user", content: "x چیست؟" }]);
    assert.strictEqual(res.answer, "پاسخ کامل اصلاح‌شده");
    assert.strictEqual(call, 4);
  });

  console.log("\nنتیجه: " + passed + " تست سبز");
  if (process.exitCode) {
    console.error("قرمز: بعضی تست‌ها رد شدند");
  } else {
    console.log("همهٔ تست‌های مغز سبز هستند ✓");
  }
}

main().catch(function (e) {
  console.error("خطای اجرای تست‌ها: " + (e && e.stack ? e.stack : e));
  process.exit(1);
});

"use strict";
/*
 * اجرای کنسولی مغز — برای راستی‌آزمایی فاز ۱:
 *   node src/cli.js "پیام فارسی"
 * یک مکالمهٔ واقعی با استریم (توکن‌به‌توکن روی stdout) و اجرای ابزار.
 * داده‌ها عیناً از %APPDATA%\Aura خوانده/ذخیره می‌شوند.
 */
const { loadJson, saveJson } = require("./lib/storage");
const { sanitizeMemoryFacts } = require("./lib/memory");
const { Agent } = require("./lib/brain");

async function main() {
  const prompt = process.argv.slice(2).join(" ").trim();
  if (!prompt) {
    process.stderr.write("استفاده: node src/cli.js \"پیام\"\n");
    process.exit(2);
  }
  const settings = loadJson("settings.json", { agent_name: "آورا" });
  /* سقف حافظه (Finding 9): مثل main.js — حافظهٔ قدیمیِ بی‌سقف هم
     پیش از ورود به پرامپت سیستم به ۵۰ واقعیتِ ۲۰۰ کاراکتری بریده شود. */
  const memory = sanitizeMemoryFacts(loadJson("memory.json", [])).facts;
  const history = loadJson("history.json", []);
  history.push({ role: "user", content: prompt });

  const agent = new Agent(settings, memory);
  const events = { tool: 0, tool_done: 0, reason: 0, delta: 0 };
  const result = await agent.run(history, function (kind, payload) {
    if (kind in events) events[kind] += 1;
    if (kind === "delta") process.stdout.write(payload);
    else if (kind === "reason") { /* تفکر مدل — نمایش داده نمی‌شود */ }
    else if (kind === "tool") process.stdout.write("\n[ابزار] " + payload + " …\n");
    else if (kind === "tool_done") process.stdout.write("[پایان ابزار] " + payload + "\n");
  });

  history.push({ role: "assistant", content: result.answer });
  while (history.length > 60) history.shift();
  saveJson("history.json", history);

  process.stdout.write("\n\n--- جمع‌بندی کنسول ---\n");
  process.stdout.write(
    "رویدادها: delta=" + events.delta + " reason=" + events.reason +
    " tool=" + events.tool + " tool_done=" + events.tool_done + "\n"
  );
  process.stdout.write("متوقف شد: " + (result.stopped ? "بله" : "خیر") + "\n");
  process.stdout.write("طول پاسخ: " + result.answer.length + " نویسه\n");
}

main().catch(function (err) {
  process.stderr.write("خطا: " + (err && err.message ? err.message : String(err)) + "\n");
  process.exit(1);
});

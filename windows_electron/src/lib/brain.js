"use strict";
/*
 * Brain — پورت یک‌به‌یکِ مغز پایتون (windows/pocket_agent.py، کلاس Agent)
 * اندپوینت‌ها، ترتیب fallback، رفتار خطای وسط استریم (حفظ partial)،
 * پروتکل fenced-JSON و سقف MAX_TOOL_ROUNDS = 8 عیناً حفظ شده‌اند.
 */
const { APP_VERSION } = require("./storage");
const tools = require("./tools");

const POLLINATIONS_CHAT = "https://text.pollinations.ai/openai";
const POLLINATIONS_MODEL = "openai";
const FALLBACK_CHAT = "https://api.apisfreellm.com/v1";
const FALLBACK_MODEL = "free-ai";
const MAX_TOOL_ROUNDS = 8;
const HTTP_TIMEOUT = 120;

const UA = "Aura-Windows/" + APP_VERSION;

/* پایتون: re.compile(r"```tool\s*(\{.*?\})\s*```", re.DOTALL) */
const TOOL_BLOCK_RE = /```tool\s*(\{[\s\S]*?\})\s*```/;

function systemPrompt(agentName, memoryFacts) {
  const memoryText =
    (memoryFacts || []).map(function (f) { return "- " + f; }).join("\n") || "(خالی)";
  return (
    "تو «" + agentName + "» هستی، یک ایجنت هوشمند فارسی‌زبان روی ویندوز کاربر. " +
    "دقیق، کامل و صادق جواب بده؛ اگر چیزی را نمی‌دانی، از ابزارها استفاده کن " +
    "و هرگز اطلاعات ساختگی (عدد، تاریخ، لینک) نساز.\n\n" +
    "حافظه بلندمدت تو درباره کاربر:\n" + memoryText + "\n\n" +
    "ابزارها: برای استفاده از ابزار، پاسخ را فقط با یک بلوک به این شکل بده " +
    "و هیچ متن دیگری ننویس:\n" +
    '```tool\n{"name": "web_search", "args": {"query": "..."}}\n```\n' +
    "ابزارهای موجود:\n" +
    "- web_search {query}: جستجوی وب (برای هر سؤال واقعی/خبری حتماً استفاده کن)\n" +
    "- web_fetch {url}: خواندن کامل یک صفحه وب\n" +
    "- generate_image {prompt}: ساخت تصویر از توضیح انگلیسی\n" +
    "- run_python {code}: اجرای کد پایتون روی همین کامپیوتر و گرفتن خروجی؛ " +
    "برای کدنویسی: کد را اجرا کن، اگر خطا داد اصلاح و دوباره اجرا کن\n" +
    "- write_file {name, content}: ذخیره فایل در پوشه کاری\n" +
    "- read_file {name}: خواندن فایل از پوشه کاری\n" +
    "- get_weather {city}: آب‌وهوای زنده یک شهر (اسم انگلیسی بده)\n" +
    "- get_exchange_rate {amount, from, to}: نرخ زنده ارز و تبدیل پول\n" +
    "- wikipedia_summary {title, lang}: خلاصه دانشنامه‌ای ویکی‌پدیا\n" +
    "- remember {fact}: ذخیره یک واقعیت در حافظه بلندمدت\n" +
    "- get_time {}: تاریخ و ساعت فعلی\n" +
    "بعد از دیدن نتیجه ابزار، یا ابزار بعدی را صدا بزن یا پاسخ نهایی کامل را بنویس."
  );
}

/*
 * پارس خطوط SSE — تابع خالص برای تست‌پذیری. خروجی:
 * { content, reasoning, error, done }
 * error = پیام خطای سرور (chunk.error)، done = رسیدن [DONE]
 */
function consumeSseLines(lines, onEvent) {
  let content = "";
  let reasoning = "";
  let error = null;
  let done = false;
  for (const raw of lines) {
    const line = String(raw).replace(/\r/g, "").trim();
    if (!line.startsWith("data:")) continue;
    const data = line.slice(5).trim();
    if (!data) continue;
    if (data === "[DONE]") { done = true; break; }
    let chunk;
    try {
      chunk = JSON.parse(data);
    } catch (e) {
      continue;
    }
    if (chunk.error) {
      const err = chunk.error;
      if (err && typeof err === "object") {
        error = err.message || JSON.stringify(err) || "خطای سرویس";
      } else {
        error = String(err) || "خطای سرویس";
      }
      break;
    }
    const choices = chunk.choices || [];
    if (!choices.length) continue;
    const delta = choices[0].delta || {};
    const r = delta.reasoning || delta.reasoning_content || "";
    const c = delta.content || "";
    if (r) {
      reasoning += r;
      if (onEvent) onEvent("reason", r);
    }
    if (c) {
      content += c;
      if (onEvent) onEvent("delta", c);
    }
  }
  return { content: content, reasoning: reasoning, error: error, done: done };
}

function sleep(ms) {
  return new Promise(function (r) { setTimeout(r, ms); });
}

function providersFor(messages) {
  return [
    { url: POLLINATIONS_CHAT, payload: { model: POLLINATIONS_MODEL, messages: messages } },
    {
      url: FALLBACK_CHAT,
      payload: { model: FALLBACK_MODEL, messages: messages, reasoning: true },
    },
  ];
}

class Agent {
  constructor(settings, memory, deps) {
    this.settings = settings || {};
    this.memory = memory || [];
    // deps برای تست‌ها: fetchImpl، openPath، saveMemory
    this.deps = deps || {};
  }

  _fetch() {
    return this.deps.fetchImpl || fetch;
  }

  /*
   * عین chat_stream پایتون: استریم روی ارائه‌دهندهٔ اصلی، بعد جایگزین،
   * بعد دو تلاش non-streaming. partial وسط استریم حفظ می‌شود.
   * خروجی: { content, reasoning }
   */
  async chatStream(messages, onEvent, shouldStop) {
    const providers = providersFor(messages);
    const doFetch = this._fetch();
    let lastErr = null;
    for (const p of providers) {
      const body = Object.assign({}, p.payload, { stream: true });
      let contentParts = "";
      let reasonParts = "";
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(function () { ctrl.abort(); }, HTTP_TIMEOUT * 1000);
        try {
          const resp = await doFetch(p.url, {
            method: "POST",
            headers: { "Content-Type": "application/json", "User-Agent": UA },
            body: JSON.stringify(body),
            signal: ctrl.signal,
          });
          if (!resp.ok) throw new Error("HTTP " + resp.status);
          const reader = resp.body.getReader();
          const decoder = new TextDecoder("utf-8");
          let buf = "";
          for (;;) {
            const chunk = await reader.read();
            if (chunk.done) break;
            if (shouldStop && shouldStop()) break;
            buf += decoder.decode(chunk.value, { stream: true });
            const lines = buf.split("\n");
            buf = lines.pop();
            const r = consumeSseLines(lines, onEvent);
            if (r.error) throw new Error(r.error);
            contentParts += r.content;
            reasonParts += r.reasoning;
            if (r.done) break;
          }
          if (buf) {
            const r = consumeSseLines([buf], onEvent);
            if (r.error) throw new Error(r.error);
            contentParts += r.content;
            reasonParts += r.reasoning;
          }
        } finally {
          clearTimeout(timer);
        }
        const gotAny = contentParts.length > 0 || reasonParts.length > 0;
        if (gotAny || (shouldStop && shouldStop())) {
          return { content: contentParts, reasoning: reasonParts };
        }
        lastErr = new Error("پاسخ خالی از سرویس");
      } catch (exc) {
        if (contentParts.length || reasonParts.length) {
          // استریم وسط پاسخ مرد: همان بخش رسیده نگه داشته می‌شود
          return { content: contentParts, reasoning: reasonParts };
        }
        lastErr = exc;
        await sleep(1500);
      }
    }
    // آخرین راه: درخواست‌های بدون استریم، یک تلاش برای هر ارائه‌دهنده
    for (const p of providers) {
      try {
        const doFetch2 = this._fetch();
        const ctrl = new AbortController();
        const timer = setTimeout(function () { ctrl.abort(); }, HTTP_TIMEOUT * 1000);
        let result;
        try {
          const resp = await doFetch2(p.url, {
            method: "POST",
            headers: { "Content-Type": "application/json", "User-Agent": UA },
            body: JSON.stringify(p.payload),
            signal: ctrl.signal,
          });
          result = JSON.parse(await resp.text());
        } finally {
          clearTimeout(timer);
        }
        const choice = (result.choices || [{}])[0];
        const message = choice.message || {};
        return {
          content: message.content || "",
          reasoning: message.reasoning || "",
        };
      } catch (exc) {
        lastErr = exc;
      }
    }
    throw new Error("سرویس هوش مصنوعی پاسخ نداد: " + (lastErr ? lastErr.message : ""));
  }

  /*
   * عین run پایتون: حلقهٔ ۸ دورِ ابزار با fenced-JSON.
   * خروجی: { answer, reasoning, stopped }
   */
  async run(history, onEvent, shouldStop) {
    const emit = onEvent || function () {};
    const agentName = this.settings.agent_name || "آورا";
    const messages = [
      { role: "system", content: systemPrompt(agentName, this.memory) },
    ].concat(history || []);
    const reasoningAll = [];
    let content = "";
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      if (shouldStop && shouldStop()) {
        let stopped = "⏹ متوقف شد.";
        if (content.trim()) stopped += "\n" + content.trim();
        return { answer: stopped, reasoning: reasoningAll.join("\n").trim(), stopped: true };
      }
      const res = await this.chatStream(messages, emit, shouldStop);
      content = res.content || "";
      if (res.reasoning) reasoningAll.push(res.reasoning);
      if (shouldStop && shouldStop()) {
        let stopped = "⏹ متوقف شد.";
        if (content.trim()) stopped += "\n" + content.trim();
        return { answer: stopped, reasoning: reasoningAll.join("\n").trim(), stopped: true };
      }
      const match = TOOL_BLOCK_RE.exec(content || "");
      if (!match) {
        return { answer: content.trim(), reasoning: reasoningAll.join("\n").trim(), stopped: false };
      }
      let call;
      try {
        call = JSON.parse(match[1]);
      } catch (e) {
        return { answer: content.trim(), reasoning: reasoningAll.join("\n").trim(), stopped: false };
      }
      const name = call.name || "";
      const args = call.args || {};
      emit("tool", name);
      const resultText = await this.executeTool(name, args);
      emit("tool_done", name);
      messages.push({ role: "assistant", content: content });
      messages.push({
        role: "user",
        content: "نتیجه ابزار " + name + ":\n" + resultText,
      });
    }
    return {
      answer:
        "به سقف دفعات استفاده از ابزار رسیدم؛ همین‌جا جمع‌بندی می‌کنم: " + (content || ""),
      reasoning: reasoningAll.join("\n").trim(),
      stopped: false,
    };
  }

  /* عین execute_tool پایتون (ابزارهای شبکه‌ای Promise برمی‌گردانند) */
  async executeTool(name, args) {
    args = args || {};
    if (name === "remember") {
      const fact = (args.fact || "").toString().trim();
      if (fact && this.memory.indexOf(fact) === -1) {
        this.memory.push(fact);
        if (this.deps.saveMemory) this.deps.saveMemory(this.memory);
      }
      return "در حافظه ذخیره شد.";
    }
    if (name === "get_time") {
      return formatLocalTime();
    }
    const map = toolsMap(this.deps);
    const fn = map[name];
    if (!fn) return "ابزار ناشناخته: " + name;
    try {
      return await fn(args);
    } catch (exc) {
      return "خطای ابزار " + name + ": " + (exc && exc.message ? exc.message : String(exc));
    }
  }
}

/* %Y-%m-%d %H:%M:%S محلی — عین datetime.now().strftime */
function formatLocalTime() {
  const d = new Date();
  const p = function (n) { return (n < 10 ? "0" : "") + n; };
  return (
    d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " +
    p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds())
  );
}

function toolsMap(deps) {
  const openPath = deps && deps.openPath;
  return {
    web_search: function (a) { return tools.toolWebSearch(a); },
    web_fetch: function (a) { return tools.toolWebFetch(a); },
    generate_image: function (a) { return tools.toolGenerateImage(a, openPath); },
    run_python: function (a) { return tools.toolRunPython(a); },
    write_file: function (a) { return tools.toolWriteFile(a); },
    read_file: function (a) { return tools.toolReadFile(a); },
    get_weather: function (a) { return tools.toolGetWeather(a); },
    get_exchange_rate: function (a) { return tools.toolExchangeRate(a); },
    wikipedia_summary: function (a) { return tools.toolWikipedia(a); },
  };
}

module.exports = {
  APP_NAME: "Aura",
  APP_VERSION: APP_VERSION,
  POLLINATIONS_CHAT: POLLINATIONS_CHAT,
  POLLINATIONS_MODEL: POLLINATIONS_MODEL,
  FALLBACK_CHAT: FALLBACK_CHAT,
  FALLBACK_MODEL: FALLBACK_MODEL,
  MAX_TOOL_ROUNDS: MAX_TOOL_ROUNDS,
  HTTP_TIMEOUT: HTTP_TIMEOUT,
  TOOL_BLOCK_RE: TOOL_BLOCK_RE,
  systemPrompt: systemPrompt,
  consumeSseLines: consumeSseLines,
  formatLocalTime: formatLocalTime,
  Agent: Agent,
};

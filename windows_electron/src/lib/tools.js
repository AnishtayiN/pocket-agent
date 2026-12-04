"use strict";
/*
 * Tools — پورت عینِ ابزارهای ویندوز از پایتون (windows/pocket_agent.py)
 * نام، آرگومان، پیام‌های فارسی و برش‌ها یک‌به‌یک حفظ شده‌اند.
 * فقط کتابخانهٔ استاندارد Node (fetch جهانی در Node 20).
 */
const fs = require("fs");
const path = require("path");
const { workspaceDir, APP_VERSION } = require("./storage");

const UA = "Aura-Windows/" + APP_VERSION;

async function httpJson(url, payload, timeoutMs, extraHeaders) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs || 120000);
  try {
    const resp = await fetch(url, {
      method: "POST",
      headers: Object.assign(
        { "Content-Type": "application/json", "User-Agent": UA },
        extraHeaders || {}
      ),
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    return JSON.parse(await resp.text());
  } finally {
    clearTimeout(t);
  }
}

/* Keenable در درخواست‌های بی‌کلید هدر نام برنامه را الزامی می‌کند
 * (بدون آن 400 «Missing app identifier» می‌دهد و جستجو می‌شکند). */
const KEENABLE_HEADERS = { "X-Keenable-Title": "Aura" };

async function httpGetBytes(url, timeoutMs) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs || 120000);
  try {
    const resp = await fetch(url, { headers: { "User-Agent": UA }, signal: ctrl.signal });
    return Buffer.from(await resp.arrayBuffer());
  } finally {
    clearTimeout(t);
  }
}

async function httpGetJson(url, timeoutMs) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs || 120000);
  try {
    const resp = await fetch(url, { headers: { "User-Agent": UA }, signal: ctrl.signal });
    return JSON.parse(await resp.text());
  } finally {
    clearTimeout(t);
  }
}

function clip(s, n) {
  s = s || "";
  return s.length > n ? s.slice(0, n) : s;
}

async function toolWebSearch(args) {
  const query = (args.query || "").toString().trim();
  if (!query) return "خطا: query خالی است";
  const result = await httpJson(
    "https://api.keenable.ai/v1/search/public",
    { query: query, max_results: 6 },
    120000,
    KEENABLE_HEADERS
  );
  const items = result.results || result.data || [];
  if (!items.length) return "نتیجه‌ای پیدا نشد.";
  const lines = [];
  items.slice(0, 6).forEach(function (item, i) {
    const title = item.title || "";
    const url = item.url || "";
    const snippet = clip(item.snippet || item.content || "", 400);
    const date = item.published_date || item.date || "";
    lines.push(i + 1 + ". " + title + "\n" + url + "\n" + snippet + " " + date);
  });
  return clip(lines.join("\n\n"), 9000);
}

async function toolWebFetch(args) {
  const url = (args.url || "").toString().trim();
  if (!url) return "خطا: url خالی است";
  const result = await httpJson(
    "https://api.keenable.ai/v1/fetch/public",
    { urls: [url] },
    120000,
    KEENABLE_HEADERS
  );
  const pages = result.results || result.data || [];
  if (pages.length) {
    const content = pages[0].content || pages[0].text || "";
    if (content) return clip(content, 12000);
  }
  return "محتوای صفحه خوانده نشد.";
}

async function toolGenerateImage(args, openPath) {
  const prompt = (args.prompt || "").toString().trim();
  if (!prompt) return "خطا: prompt خالی است";
  const url =
    "https://image.pollinations.ai/prompt/" +
    encodeURIComponent(prompt) +
    "?width=1024&height=1024&nologo=true";
  const raw = await httpGetBytes(url, 180000);
  const folder = path.join(workspaceDir(), "images");
  if (!fs.existsSync(folder)) fs.mkdirSync(folder, { recursive: true });
  const p = path.join(folder, "img_" + Math.floor(Date.now() / 1000) + ".png");
  fs.writeFileSync(p, raw);
  try {
    if (openPath) openPath(p);
  } catch (e) {
    /* بازشدن تصویر اختیاری است — عین پایتون */
  }
  return "تصویر ساخته و باز شد: " + p;
}

/*
 * run_python — در نسخهٔ پایتون، خود برنامه (PyInstaller) کد را با
 * --run-code اجرا می‌کرد. در Electron مفسر پایتون همراه بسته نیست؛
 * همان رفتار کاربری با اولین پایتونِ موجود روی سیستم بازسازی می‌شود
 * (python → py -3 → python3)، با همان timeout ۳۰ ثانیه و همان پیام‌ها.
 */
function findPython() {
  const { spawnSync } = require("child_process");
  for (const c of ["python", "py", "python3"]) {
    const r = spawnSync(c, ["-c", "print(1)"], { timeout: 15000, windowsHide: true });
    if (!r.error && r.status === 0) return c === "py" ? ["py", "-3"] : [c];
  }
  return null;
}

async function toolRunPython(args) {
  const code = (args.code || "").toString();
  if (!code.trim()) return "خطا: code خالی است";
  const { spawn } = require("child_process");
  const folder = workspaceDir();
  const stamp = Date.now();
  const codePath = path.join(folder, "run_" + stamp + ".py");
  const outPath = codePath + ".out";
  fs.writeFileSync(codePath, code, "utf8");
  const py = findPython();
  if (!py) return "خطا در اجرا: پایتون روی این سیستم پیدا نشد؛ Python 3 را نصب کنید.";
  return await new Promise(function (resolve) {
    const proc = spawn(py[0], py.concat([codePath]), {
      cwd: folder,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    let finished = false;
    const timer = setTimeout(function () {
      if (!finished) {
        finished = true;
        try { proc.kill(); } catch (e) {}
        resolve("خطا: اجرای کد بیش از ۳۰ ثانیه طول کشید و متوقف شد.");
      }
    }, 30000);
    proc.stdout.on("data", function (d) { out += d.toString("utf8"); });
    proc.stderr.on("data", function (d) { out += d.toString("utf8"); });
    proc.on("error", function (exc) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      resolve("خطا در اجرا: " + exc.message);
    });
    proc.on("close", function (rc) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      let output = "";
      try { output = fs.readFileSync(outPath, "utf8"); } catch (e) {}
      output = output.trim() || out.trim();
      if (output.length > 6000) output = output.slice(0, 6000) + "\n…(بریده شد)";
      if (!output) {
        output = rc === 0 ? "(بدون خروجی) — کد با موفقیت اجرا شد" : "(بدون خروجی)";
      }
      resolve("خروجی اجرا (کد بازگشت " + (rc || 0) + "):\n" + output);
    });
  });
}

async function toolWriteFile(args) {
  const name = path.basename((args.name || "").toString().trim());
  const content = args.content;
  if (!name || content === undefined || content === null) {
    return "خطا: name یا content خالی است";
  }
  const p = path.join(workspaceDir(), name);
  fs.writeFileSync(p, String(content), "utf8");
  return "فایل ذخیره شد: " + p + " (" + String(content).length + " نویسه)";
}

async function toolReadFile(args) {
  const name = path.basename((args.name || "").toString().trim());
  if (!name) return "خطا: name خالی است";
  const p = path.join(workspaceDir(), name);
  try {
    return clip(fs.readFileSync(p, "utf8"), 12000);
  } catch (exc) {
    return "خطا در خواندن فایل: " + exc.message;
  }
}

async function toolGetWeather(args) {
  const city = (args.city || "").toString().trim();
  if (!city) return "خطا: city خالی است";
  const root = await httpGetJson(
    "https://wttr.in/" + encodeURIComponent(city) + "?format=j1", 60000
  );
  const cur = (root.current_condition || [{}])[0];
  let desc = "";
  if (cur.lang_fa && cur.lang_fa[0]) desc = cur.lang_fa[0].value || "";
  if (!desc) {
    const wd = cur.weatherDesc || [{}];
    desc = wd[0].value || "";
  }
  const today = (root.weather || [{}])[0];
  return (
    "آب‌وهوای " + city + ":\nوضعیت: " + desc + "\nدما: " + (cur.temp_C || "") +
    "°C (حس واقعی " + (cur.FeelsLikeC || "") + "°C)\nرطوبت: " + (cur.humidity || "") +
    "%\nباد: " + (cur.windspeedKmph || "") + " کیلومتر/ساعت\nامروز: کمینه " +
    (today.mintempC || "") + " و بیشینه " + (today.maxtempC || "") + " درجه"
  );
}

async function toolExchangeRate(args) {
  const amount = args.amount || 1;
  const src = (args.from || "").toString().trim().toUpperCase();
  const dst = (args.to || "").toString().trim().toUpperCase();
  if (!src || !dst) return "خطا: from و to لازم است";
  const root = await httpGetJson("https://open.er-api.com/v6/latest/" + src, 60000);
  if (root.result !== "success") {
    return "ارز «" + src + "» شناخته نشد (کد سه‌حرفی مثل USD بده)";
  }
  const rates = root.rates || {};
  if (!(dst in rates)) return "ارز «" + dst + "» در فهرست نرخ‌ها نیست";
  const rate = rates[dst];
  const conv = parseFloat(amount) * parseFloat(rate);
  return (
    "نرخ زنده: هر 1 " + src + " = " + rate + " " + dst +
    "\nتبدیل: " + amount + " " + src + " = " + conv + " " + dst
  );
}

async function toolWikipedia(args) {
  const title = (args.title || "").toString().trim();
  const lang = ((args.lang || "fa").toString().trim()) || "fa";
  if (!title) return "خطا: title خالی است";
  const q = encodeURIComponent(title.replace(/ /g, "_"));
  const root = await httpGetJson(
    "https://" + lang + ".wikipedia.org/api/rest_v1/page/summary/" + q, 60000
  );
  const extract = (root.extract || "").trim();
  if (!extract) return "خلاصه‌ای برای «" + title + "» پیدا نشد";
  return clip((root.title || title) + "\n" + extract, 6000);
}

module.exports = {
  UA,
  httpJson,
  httpGetBytes,
  httpGetJson,
  toolWebSearch,
  toolWebFetch,
  toolGenerateImage,
  toolRunPython,
  toolWriteFile,
  toolReadFile,
  toolGetWeather,
  toolExchangeRate,
  toolWikipedia,
};

"use strict";
/*
 * تست ابزارهای جدید v9.6.0 — calculate، unit_convert، get_crypto_price، create_qr.
 * محاسبه و تبدیل واحد کاملاً آفلاین‌اند؛ شبکه با استاب fetch جعلی می‌شود.
 * اجرا: node test/new-tools.test.js
 */
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "aura-new-tools-"));
process.env.AURA_DATA_DIR = tmpDir;

const { calculateExpression, convertUnit, formatNumber } = require("../src/lib/mathx");
const tools = require("../src/lib/tools");
const { Agent, systemPrompt } = require("../src/lib/brain");

let passed = 0;
function ok(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(function () { passed += 1; console.log("  ✓ " + name); })
    .catch(function (e) { console.error("  ✗ " + name + " → " + e.message); process.exitCode = 1; });
}

/* استاب fetch: پاسخ JSON یا بایت دلخواه بدون شبکه */
function stubFetch(responder) {
  const original = global.fetch;
  global.fetch = responder;
  return function () { global.fetch = original; };
}
function jsonResponse(obj) {
  return { ok: true, status: 200, headers: { get: function () { return null; } }, text: async function () { return JSON.stringify(obj); } };
}
function bytesResponse(bytes) {
  return { ok: true, status: 200, headers: { get: function () { return null; } }, arrayBuffer: async function () { return bytes.buffer; } };
}

async function main() {
  /* ---------- calculate ---------- */
  await ok("calculate: اولویت عملگرها و پرانتز", async function () {
    assert.strictEqual(calculateExpression("2+3*4"), "نتیجه: 2+3*4 = 14");
    assert.strictEqual(calculateExpression("(1250*3 + 400)/2"), "نتیجه: (1250*3 + 400)/2 = 2075");
  });
  await ok("calculate: توان راست‌شرکت‌پذیر و منفی یکانی", async function () {
    assert.strictEqual(calculateExpression("2^3^2"), "نتیجه: 2^3^2 = 512");
    assert.strictEqual(calculateExpression("-2^2"), "نتیجه: -2^2 = -4");
    assert.strictEqual(calculateExpression("2^-3"), "نتیجه: 2^-3 = 0.125");
  });
  await ok("calculate: توابع و ثابت‌ها", async function () {
    assert.strictEqual(calculateExpression("sqrt(16)"), "نتیجه: sqrt(16) = 4");
    assert.strictEqual(calculateExpression("max(3, 7, 2)"), "نتیجه: max(3, 7, 2) = 7");
    assert.strictEqual(calculateExpression("round(pi*100)"), "نتیجه: round(pi*100) = 314");
    assert.strictEqual(calculateExpression("abs(-5) + ln(e)"), "نتیجه: abs(-5) + ln(e) = 6");
    assert.strictEqual(calculateExpression("pow(2, 10)"), "نتیجه: pow(2, 10) = 1024");
  });
  await ok("calculate: اعشار شناور تا ۱۲ رقم بامعنا گرد می‌شود", async function () {
    assert.strictEqual(calculateExpression("0.1+0.2"), "نتیجه: 0.1+0.2 = 0.3");
  });
  await ok("calculate: خطاهای فارسی", async function () {
    assert.strictEqual(calculateExpression("   "), "خطا: عبارت خالی است");
    assert.strictEqual(calculateExpression("1/0"), "خطا: تقسیم بر صفر");
    assert.strictEqual(calculateExpression("sqrt(-1)"), "خطا: ریشهٔ عدد منفی تعریف نشده است");
    assert.strictEqual(calculateExpression("(2+3"), "خطا: پرانتز بستهٔ «)» پیدا نشد");
    assert.strictEqual(calculateExpression("foo"), "خطا: شناسهٔ ناشناخته «foo»");
    assert.ok(calculateExpression("2+2; drop").startsWith("خطا: نویسهٔ غیرمجاز"));
    assert.ok(calculateExpression("x".repeat(501)).startsWith("خطا: عبارت بیش از اندازه بلند"));
  });
  await ok("calculate: هیچ اجرای کدی ممکن نیست (eval نیست)", async function () {
    assert.ok(calculateExpression("exec(1)").startsWith("خطا: شناسهٔ ناشناخته"));
    assert.ok(calculateExpression('"a"+"b"').startsWith("خطا: نویسهٔ غیرمجاز"));
    assert.ok(calculateExpression("process.exit(1)").startsWith("خطا:"));
  });

  /* ---------- unit_convert ---------- */
  await ok("unit_convert: طول و جرم", async function () {
    assert.strictEqual(convertUnit(1, "km", "m"), "تبدیل واحد: 1 km = 1000 m");
    assert.strictEqual(convertUnit(1, "mi", "km"), "تبدیل واحد: 1 mi = 1.609344 km");
    assert.strictEqual(convertUnit(2.5, "kg", "g"), "تبدیل واحد: 2.5 kg = 2500 g");
  });
  await ok("unit_convert: دما", async function () {
    assert.strictEqual(convertUnit(100, "c", "f"), "تبدیل واحد: 100 c = 212 f");
    assert.strictEqual(convertUnit(0, "c", "k"), "تبدیل واحد: 0 c = 273.15 k");
    assert.strictEqual(convertUnit(-40, "f", "c"), "تبدیل واحد: -40 f = -40 c");
  });
  await ok("unit_convert: نام‌های فارسی واحدها", async function () {
    assert.strictEqual(convertUnit(5, "کیلومتر", "متر"), "تبدیل واحد: 5 km = 5000 m");
    assert.strictEqual(convertUnit(1, "کیلوگرم", "گرم"), "تبدیل واحد: 1 kg = 1000 g");
  });
  await ok("unit_convert: داده ده‌دهی است (۱ گیگابایت = ۱۰۰۰ مگابایت)", async function () {
    assert.strictEqual(convertUnit(1, "gb", "mb"), "تبدیل واحد: 1 gb = 1000 mb");
  });
  await ok("unit_convert: خطاهای فارسی", async function () {
    assert.strictEqual(convertUnit("abc", "m", "km"), "خطا: value باید عدد باشد");
    assert.strictEqual(convertUnit(1, "parsec", "m"), "خطا: واحد ناشناخته «parsec»");
    assert.ok(convertUnit(1, "kg", "m").startsWith("خطا: واحدها هم‌جنس نیستند"));
  });

  /* ---------- get_crypto_price ---------- */
  await ok("crypto: نماد btc به bitcoin نگاشت می‌شود و قیمت فارسی برمی‌گردد", async function () {
    let seenUrl = "";
    const restore = stubFetch(async function (url) {
      seenUrl = url;
      return jsonResponse({ bitcoin: { usd: 67432.1, eur: 62000.5, usd_24h_change: 1.234, usd_market_cap: 1330000000000 } });
    });
    try {
      const out = await tools.toolCryptoPrice({ coin: "BTC" });
      assert.ok(seenUrl.indexOf("ids=bitcoin") !== -1, "باید ids=bitcoin فرستاده شود: " + seenUrl);
      assert.ok(out.indexOf("قیمت زندهٔ bitcoin (CoinGecko):") === 0);
      assert.ok(out.indexOf("دلار: 67,432.10 USD") !== -1, out);
      assert.ok(out.indexOf("تغییر ۲۴ ساعت: +1.23%") !== -1, out);
      assert.ok(out.indexOf("ارزش بازار: 1,330,000,000,000 USD") !== -1, out);
    } finally { restore(); }
  });
  await ok("crypto: رمزارز ناشناخته و coin خالی خطای فارسی می‌دهند", async function () {
    const restore = stubFetch(async function () { return jsonResponse({}); });
    try {
      assert.ok((await tools.toolCryptoPrice({ coin: "notacoin" })).indexOf("پیدا نشد") !== -1);
      assert.ok((await tools.toolCryptoPrice({ coin: "  " })).startsWith("خطا: coin خالی است"));
    } finally { restore(); }
  });
  await ok("crypto: قیمت‌های خیلی کوچک با ۸ رقم اعشار (بدون صفر انتهایی)", async function () {
    assert.strictEqual(tools.formatCryptoPrice(0.00001234), "0.00001234");
    assert.strictEqual(tools.formatCryptoPrice(67432.1), "67,432.10");
  });

  /* ---------- create_qr ---------- */
  await ok("qr: تصویر در workspace/images ذخیره و با openPath باز می‌شود", async function () {
    let opened = "";
    const restore = stubFetch(async function (url) {
      assert.ok(url.indexOf("api.qrserver.com") !== -1);
      assert.ok(url.indexOf(encodeURIComponent("https://example.com")) !== -1);
      return bytesResponse(new Uint8Array([137, 80, 78, 71]));
    });
    try {
      const out = await tools.toolCreateQr({ text: "https://example.com" }, async function (p) { opened = p; });
      assert.ok(out.startsWith("QR کد ساخته و باز شد: "), out);
      assert.ok(opened.indexOf(path.join(tmpDir, "Aura", "workspace", "images")) === 0, opened);
      assert.ok(fs.existsSync(opened), "فایل QR باید روی دیسک باشد");
    } finally { restore(); }
  });
  await ok("qr: متن خالی رد می‌شود", async function () {
    assert.strictEqual(await tools.toolCreateQr({ text: " " }), "خطا: text خالی است");
  });

  /* ---------- سخت‌سازی: کد زبان ویکی‌پدیا (میزبانِ نشانی) ---------- */
  await ok("wikipedia: کد زبانِ نامعتبر رد می‌شود و هیچ درخواستی به میزبان دلخواه نمی‌رود", async function () {
    const seen = [];
    const restore = stubFetch(function (url) { seen.push(String(url)); return Promise.resolve(jsonResponse({ title: "x", extract: "y" })); });
    try {
      for (const bad of ["evil.example/x?", "attacker.tld", "en/../..", "a".repeat(40), "en;evil"]) {
        const out = await tools.toolWikipedia({ title: "ایران", lang: bad });
        assert.ok(out.indexOf("معتبر نیست") !== -1, "باید برای «" + bad + "» رد شود؛ شد: " + out);
      }
      assert.strictEqual(seen.length, 0, "هیچ درخواستی نباید فرستاده شود؛ شد: " + JSON.stringify(seen));
    } finally { restore(); }
  });
  await ok("wikipedia: کد زبان معتبر (fa/en/zh-yue) پذیرفته می‌شود", async function () {
    const seen = [];
    const restore = stubFetch(function (url) { seen.push(String(url)); return Promise.resolve(jsonResponse({ title: "ایران", extract: "کشوری در غرب آسیا" })); });
    try {
      const out = await tools.toolWikipedia({ title: "ایران", lang: "EN" });
      assert.ok(out.indexOf("کشوری در غرب آسیا") !== -1, out);
      assert.ok(seen[0].indexOf("https://en.wikipedia.org/") === 0, seen[0]);
      await tools.toolWikipedia({ title: "Iran", lang: "zh-yue" });
      assert.ok(seen[1].indexOf("https://zh-yue.wikipedia.org/") === 0, seen[1]);
    } finally { restore(); }
  });

  /* ---------- سخت‌سازی: سقف اندازهٔ فایل‌های فضای کاری ---------- */
  await ok("write_file: محتوای بیش از ۵ مگابایت رد می‌شود", async function () {
    const out = await tools.toolWriteFile({ name: "huge.txt", content: "x".repeat(5 * 1024 * 1024 + 1) });
    assert.ok(out.indexOf("بیش از اندازه بزرگ") !== -1, out);
    assert.strictEqual(fs.existsSync(path.join(tmpDir, "Aura", "workspace", "huge.txt")), false);
  });
  await ok("read_file: فایل بزرگ‌تر از ۲ مگابایت خوانده نمی‌شود", async function () {
    await tools.toolWriteFile({ name: "big.txt", content: "y".repeat(3 * 1024 * 1024) });
    const out = await tools.toolReadFile({ name: "big.txt" });
    assert.ok(out.indexOf("بزرگ‌تر از ۲ مگابایت") !== -1, out);
  });

  /* ---------- سیم‌کشی مغز ---------- */
  await ok("brain: ابزارهای جدید در toolsMap اجرا می‌شوند", async function () {
    const agent = new Agent({}, [], {});
    assert.strictEqual(await agent.executeTool("calculate", { expression: "6*7" }), "نتیجه: 6*7 = 42");
    assert.strictEqual(await agent.executeTool("unit_convert", { value: 1, from: "km", to: "m" }), "تبدیل واحد: 1 km = 1000 m");
  });
  await ok("brain: پرامپت سیستم ابزارهای جدید را معرفی می‌کند", async function () {
    const p = systemPrompt("آورا", []);
    for (const name of ["calculate", "unit_convert", "get_crypto_price", "create_qr"]) {
      assert.ok(p.indexOf("- " + name + " {") !== -1, "پرامپت باید " + name + " را داشته باشد");
    }
  });
  await ok("formatNumber: صحیح بدون اعشار، اعشار بدون صفر انتهایی", async function () {
    assert.strictEqual(formatNumber(42), "42");
    assert.strictEqual(formatNumber(0.5), "0.5");
    assert.strictEqual(formatNumber(1e21), "1e+21");
  });

  console.log("\nنتیجه: " + passed + " تست سبز");
  process.exit(process.exitCode ? 1 : 0);
}
main().catch(function (err) { console.error(err); process.exit(1); });
"use strict";
/*
 * تست یکپارچگی فایل‌های رندرر — Finding 28 (P3):
 * سه کامیت «restore» متوالی در یک بچ hardening، فایل‌های رندرر را ناقص
 * (truncated) کرده بودند و UI ویندوز اصلاً بالا نمی‌آمد. این تست نگهبان
 * است تا تکرار نشود: برای هر یک از سه فایل رندرر، بودنِ مارکرهای کلیدی،
 * حداقل تعداد خط، تمیز بودنِ انتهای فایل (بدون TODO / placeholder / …)
 * و — برای app.js — سالم بودنِ سینتکس بررسی می‌شود.
 *
 * سه دامنهٔ بررسی‌شده در baseline (وگرنه تستِ ساده‌لوحانه در baseline
 * قرمز می‌شد):
 *  ۱) «…» در میانهٔ فایل مشروع است (app.js:508 و :534 «در حال فکر کردن…»،
 *     index.html:92 و :100) — پس بررسی TODO/placeholder/… فقط روی
 *     «دم» فایل است: ۵ خط آخر.
 *  ۲) «placeholder» هم مشروع است (style.css:428 «#entry::placeholder» و
 *     index.html:92 ویژگی placeholder) — همان محدودهٔ دمِ فایل.
 *  ۳) app.js فایل ESM است؛ «new vm.Script» خام روی دستور import خطا
 *     می‌دهد حتی برای فایل سالم. سینتکس با همان تبدیلی بررسی می‌شود که
 *     harness تست‌های رندرر (renderer-stream-error.test.js و
 *     renderer-version.test.js) به‌کار می‌برند: حذف خط‌های import و بعد
 *     «new vm.Script». این بررسی، parse کاملِ ماژول نیست؛ کارش گرفتنِ
 *     فایلِ ناقص/استاب است، نه جایگزینیِ parse کامل.
 * اجرا:
 *   node test/integrity.test.js
 * خروجی سبز: همهٔ assertها رد شوند؛ خروجی قرمز: علت چاپ می‌شود.
 */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "..");

/* دمِ فایل: ۵ خط آخر — همان‌جایی که review می‌گوید «انتهای فایل». */
const TAIL_LINES = 5;
/* نشانه‌های استاب/جای‌نگهدار که فقط در دمِ فایل ممنوع‌اند (نه در کل فایل). */
const TAIL_FORBIDDEN = ["TODO", "placeholder", "…"];

/*
 * حداقل خط‌ها: خیلی پایین‌تر از اندازهٔ فعلی (تا ویرایش‌های مشروع گیر
 * نکنند) و خیلی بالاتر از یک استابِ ناقص (مرتبهٔ بزرگی):
 *   app.js     ‏1009 خط فعلی → حداقل ۵۰۰ (حدود نصف)
 *   style.css  ‏568 خط فعلی  → حداقل ۲۰۰ (حدود یک‌سوم)
 *   index.html ‏128 خط فعلی  → حداقل ۵۰  (حدود دوپنجم)
 * تعداد دقیقِ فعلی هاردکد نشده تا هر ویرایشِ کوچک تست را قرمز نکند.
 *
 * یک اصلاحِ کوچک در regex review: «/id="mascots?"/» با نقل‌قولِ پایانی،
 * فقط «id="mascot"» خالی را می‌گیرد و در baseline قرمز می‌شود، چون
 * index.html هیچ «id="mascot"» خالی ندارد (فقط mascot-hero/mini/say/
 * voice و splash-mascot). نقل‌قولِ پایانی حذف شد: «/id="mascots?/»
 * همان قصدِ review (وجودِ یک id ماسکوت) را می‌سنجد و در baseline سبز است.
 */
const FILES = {
  "renderer/app.js": {
    minLines: 500,
    markers: [/window\.__APP_RAN/, /boot\(\)/],
    js: true,
  },
  "renderer/style.css": {
    minLines: 200,
    markers: [/\.composer/, /\.bubble-agent/],
  },
  "renderer/index.html": {
    minLines: 50,
    markers: [/id="entry"/, /id="mascots?/],
  },
};

function lineCount(src) {
  const lines = src.split("\n");
  if (lines.length && lines[lines.length - 1] === "") lines.pop();
  return lines.length;
}

function tailOf(src) {
  return src.split("\n").slice(-TAIL_LINES).join("\n");
}

/* بررسی سینتکس JS با همان تبدیلِ harness تست‌های رندرر: حذف خط‌های import. */
function checkJsSyntax(src) {
  const stripped = src.replace(/^import .*$/gm, "");
  new vm.Script(stripped, { filename: "app.js" });
}

/*
 * منطق نگهبان روی یک رشتهٔ محتوا (نه روی دیسک) تا تست‌های منفی بتوانند
 * آن را روی فیکسچرهای بد هم اجرا کنند. برمی‌گرداند: آرایهٔ مشکلات
 * (خالی = فایل سالم است).
 */
function checkFile(rel, src) {
  const spec = FILES[rel];
  const problems = [];
  for (const re of spec.markers) {
    if (!re.test(src)) problems.push("مارکر " + re + " پیدا نشد");
  }
  const lines = lineCount(src);
  if (lines < spec.minLines) {
    problems.push("فقط " + lines + " خط دارد (حداقل " + spec.minLines + ")");
  }
  const tail = tailOf(src);
  for (const bad of TAIL_FORBIDDEN) {
    if (tail.indexOf(bad) !== -1) {
      problems.push("در " + TAIL_LINES + " خط آخر «" + bad + "» هست");
    }
  }
  if (spec.js) {
    try {
      checkJsSyntax(src);
    } catch (e) {
      problems.push("سینتکس خراب است: " + e.message);
    }
  }
  return problems;
}

function readFile(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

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

async function main() {
  /* --- فایل‌های واقعی: مارکرها --- */
  await ok("app.js: مارکرهای window.__APP_RAN و boot() وجود دارند", async function () {
    const src = readFile("renderer/app.js");
    assert.ok(/window\.__APP_RAN/.test(src), "window.__APP_RAN پیدا نشد");
    assert.ok(/boot\(\)/.test(src), "boot() پیدا نشد");
  });

  await ok("style.css: مارکرهای .composer و .bubble-agent وجود دارند", async function () {
    const src = readFile("renderer/style.css");
    assert.ok(/\.composer/.test(src), ".composer پیدا نشد");
    assert.ok(/\.bubble-agent/.test(src), ".bubble-agent پیدا نشد");
  });

  await ok("index.html: مارکرهای id=\"entry\" و id=\"mascot…\" وجود دارند", async function () {
    const src = readFile("renderer/index.html");
    assert.ok(/id="entry"/.test(src), "id=\"entry\" پیدا نشد");
    assert.ok(/id="mascots?/.test(src), "id=\"mascot…\" پیدا نشد");
  });

  /* --- فایل‌های واقعی: حداقل خط --- */
  await ok("app.js: حداقل ۵۰۰ خط دارد (فعلی: 1009)", async function () {
    const n = lineCount(readFile("renderer/app.js"));
    assert.ok(n >= 500, "فقط " + n + " خط دارد (حداقل ۵۰۰)");
  });

  await ok("style.css: حداقل ۲۰۰ خط دارد (فعلی: 568)", async function () {
    const n = lineCount(readFile("renderer/style.css"));
    assert.ok(n >= 200, "فقط " + n + " خط دارد (حداقل ۲۰۰)");
  });

  await ok("index.html: حداقل ۵۰ خط دارد (فعلی: 128)", async function () {
    const n = lineCount(readFile("renderer/index.html"));
    assert.ok(n >= 50, "فقط " + n + " خط دارد (حداقل ۵۰)");
  });

  /* --- فایل‌های واقعی: دمِ تمیز --- */
  await ok("app.js: در ۵ خط آخر TODO / placeholder / … نیست", async function () {
    const tail = tailOf(readFile("renderer/app.js"));
    for (const bad of TAIL_FORBIDDEN) {
      assert.ok(tail.indexOf(bad) === -1, "در دمِ فایل «" + bad + "» هست: " + tail);
    }
  });

  await ok("style.css: در ۵ خط آخر TODO / placeholder / … نیست", async function () {
    const tail = tailOf(readFile("renderer/style.css"));
    for (const bad of TAIL_FORBIDDEN) {
      assert.ok(tail.indexOf(bad) === -1, "در دمِ فایل «" + bad + "» هست: " + tail);
    }
  });

  await ok("index.html: در ۵ خط آخر TODO / placeholder / … نیست", async function () {
    const tail = tailOf(readFile("renderer/index.html"));
    for (const bad of TAIL_FORBIDDEN) {
      assert.ok(tail.indexOf(bad) === -1, "در دمِ فایل «" + bad + "» هست: " + tail);
    }
  });

  /* --- فایل واقعی: سینتکس app.js (با تبدیلِ harness) --- */
  await ok("app.js: سینتکس سالم است (vm.Script پس از حذف importها)", async function () {
    assert.doesNotThrow(function () {
      checkJsSyntax(readFile("renderer/app.js"));
    });
  });

  /* --- منفی (RED): نگهبان ورودیِ بد را رد می‌کند --- */
  await ok("منفی: استابِ ناقصِ app.js رد می‌شود (مارکرِ boot نیست + خطِ کم)", async function () {
    const stub = "window.__APP_RAN = true;\n// TODO: write the rest later\n";
    const problems = checkFile("renderer/app.js", stub);
    assert.ok(problems.length > 0, "استابِ ناقص باید رد می‌شد");
    assert.ok(problems.some(function (p) { return p.indexOf("boot") !== -1; }), "باید نبودِ مارکر boot گزارش می‌شد: " + problems.join("; "));
    assert.ok(problems.some(function (p) { return p.indexOf("خط دارد") !== -1; }), "باید کمبودِ خط گزارش می‌شد: " + problems.join("; "));
  });

  await ok("منفی: «…» در دمِ فایل رد می‌شود، اما «…» در میانهٔ فایل قبول است", async function () {
    const badTail = "line 1\nline 2\nline 3\nline 4\n// در حال فکر کردن…\n";
    const bad = checkFile("renderer/style.css", badTail);
    assert.ok(bad.some(function (p) { return p.indexOf("…") !== -1; }), "«…» در دم باید رد می‌شد: " + bad.join("; "));
    /* «…» فقط در نیمهٔ اولِ فایل است؛ ۱۵۰ خطِ آخر تمیزند. */
    const midOk = "a…b\n".repeat(100) + "clean\n".repeat(150);
    const good = checkFile("renderer/style.css", midOk);
    assert.ok(!good.some(function (p) { return p.indexOf("…") !== -1; }), "«…» در میانه نباید رد می‌شد: " + good.join("; "));
  });

  await ok("منفی: placeholder در دمِ فایل رد می‌شود، اما ::placeholder در میانه قبول است", async function () {
    const badTail = "a\nb\nc\nd\n/* placeholder: finish me */\n";
    const bad = checkFile("renderer/style.css", badTail);
    assert.ok(bad.some(function (p) { return p.indexOf("placeholder") !== -1; }), "placeholder در دم باید رد می‌شد: " + bad.join("; "));
    const midOk = "#entry::placeholder { color: red; }\n.composer {}\n.bubble-agent {}\n" + "x\n".repeat(250);
    const good = checkFile("renderer/style.css", midOk);
    assert.ok(!good.some(function (p) { return p.indexOf("placeholder") !== -1; }), "::placeholder در میانه نباید رد می‌شد: " + good.join("; "));
  });

  await ok("منفی: TODO در دمِ فایل رد می‌شود", async function () {
    const badTail = "a\nb\nc\nd\n// TODO: restore me\n";
    const bad = checkFile("renderer/index.html", badTail);
    assert.ok(bad.some(function (p) { return p.indexOf("TODO") !== -1; }), "TODO در دم باید رد می‌شد: " + bad.join("; "));
  });

  await ok("منفی: فایلِ بلندِ بدونِ یک مارکر رد می‌شود", async function () {
    const noMarker = "window.__APP_RAN = true;\n" + "// filler\n".repeat(600);
    const problems = checkFile("renderer/app.js", noMarker);
    assert.ok(problems.some(function (p) { return p.indexOf("boot") !== -1; }), "نبودِ مارکر boot باید گزارش می‌شد: " + problems.join("; "));
    assert.ok(!problems.some(function (p) { return p.indexOf("خط دارد") !== -1; }), "خطِ کافی نباید مشکل باشد: " + problems.join("; "));
  });

  await ok("منفی: سینتکسِ خرابِ app.js رد می‌شود", async function () {
    const broken = "window.__APP_RAN = true;\nasync function boot() {}\nboot();\n" + "// filler\n".repeat(600) + "const a = ;\n";
    const problems = checkFile("renderer/app.js", broken);
    assert.ok(problems.some(function (p) { return p.indexOf("سینتکس") !== -1; }), "سینتکسِ خراب باید گزارش می‌شد: " + problems.join("; "));
    assert.throws(function () { checkJsSyntax(broken); }, SyntaxError);
  });

  console.log("\nنتیجه: " + passed + " تست سبز");
  process.exit(process.exitCode ? 1 : 0);
}
main().catch(function (err) { console.error(err); process.exitCode = 1; process.exit(1); });

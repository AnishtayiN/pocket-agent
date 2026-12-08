"use strict";
/* پیوست فایل — Finding 8 (P1):
   خواندن کل فایل با readFileSync پیش از بریدن به ۱۵٬۰۰۰ کاراکتر، با
   انتخاب یک فایل چندگیگابایتی حافظهٔ فرایند اصلی را پر می‌کرد و برنامه
   قفل/کرش می‌کرد. پس اول stat می‌کنیم و فقط فایل‌های متنی کوچک را
   می‌خوانیم. بدون Electron؛ مستقیم قابل تست است. */
const path = require("path");

/* سقف اندازهٔ فایل پیوستی: ۲ مگابایت */
const ATTACH_MAX_BYTES = 2 * 1024 * 1024; // 2,097,152
/* باینری‌یابی: فقط ۸ کیلوبایت اول بررسی می‌شود */
const ATTACH_BINARY_PROBE_BYTES = 8 * 1024; // 8192
const ATTACH_MAX_CHARS = 15000;

/* filePath را می‌خواند و {ok:true,name,content} یا {ok:false,reason}
   برمی‌گرداند. fsLike فقط برای تست تزریق می‌شود (پیش‌فرض: fs واقعی).
   خطای stat/read پرتاب می‌شود تا هندلر main.js آن را به پیام خطا
   تبدیل کند؛ رد به‌خاطر اندازه/باینری پرتاب نیست، نتیجه است. */
function readAttachedFile(filePath, fsLike) {
  const fs = fsLike || require("fs");
  const size = fs.statSync(filePath).size;
  if (size > ATTACH_MAX_BYTES) {
    return { ok: false, reason: "این فایل بزرگ‌تر از ۲ مگابایت است و نمی‌توان آن را پیوست کرد" };
  }
  const buf = fs.readFileSync(filePath);
  if (buf.subarray(0, ATTACH_BINARY_PROBE_BYTES).includes(0)) {
    return { ok: false, reason: "این فایل باینری است؛ فقط فایل‌های متنی قابل پیوست‌اند" };
  }
  return { ok: true, name: path.basename(filePath), content: buf.toString("utf8").slice(0, ATTACH_MAX_CHARS) };
}

module.exports = { readAttachedFile, ATTACH_MAX_BYTES, ATTACH_BINARY_PROBE_BYTES, ATTACH_MAX_CHARS };

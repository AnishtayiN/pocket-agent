"use strict";
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");

/* میزبانِ مجاز برای نشانی‌های file: — فقط «بدون میزبان» (مسیر محلی) یا
   localhost. بدون این شرط، نشانی‌ای مثل
   file://attacker-host/<path>/renderer/index.html از گیت رد می‌شد، چون
   pathname آن با مسیر مورد انتظار یکسان است، اما Chromium آن را به‌عنوان
   مسیر UNC روی اشتراک شبکهٔ مهاجم باز می‌کند (نه فایل محلی برنامه). */
function isTrustedRendererUrl(candidate, expectedFile) {
  try {
    const actual = new URL(candidate);
    const expected = pathToFileURL(path.resolve(expectedFile));
    const host = actual.hostname;
    return actual.protocol === "file:" &&
      (host === "" || host === "localhost") &&
      actual.pathname === expected.pathname && !actual.search && !actual.hash;
  } catch (_err) { return false; }
}
/* گیت فرستندهٔ IPC (Finding 10): فقط رندررِ خود برنامه (renderer/index.html)
   اجازهٔ فراخوانی هندلرهای IPC را دارد؛ فریم خارجی یا نبودِ فریم رد می‌شود.
   fail-closed: نبودِ event یا senderFrame هم رد می‌شود، نه آزاد.
   همان isTrustedRendererUrl ملاک است — تعریف دومی از «معتبر» ساخته نشده. */
const IPC_SENDER_DENIED = "فرستندهٔ IPC معتبر نیست";
function assertTrustedIpcSender(event, expectedFile) {
  if (!event || !event.senderFrame || !isTrustedRendererUrl(event.senderFrame.url, expectedFile)) {
    throw new Error(IPC_SENDER_DENIED);
  }
}
function externalUrl(raw) {
  try {
    const url = new URL(String(raw || ""));
    if ((url.protocol === "https:" || url.protocol === "http:") && url.hostname) return url.href;
    if (url.protocol === "mailto:" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(url.pathname)) return url.href;
    return null;
  } catch (_err) { return null; }
}
function workspaceFilePath(rawPath, workspace) {
  try {
    const root = path.resolve(workspace);
    const target = path.resolve(String(rawPath || ""));
    const relative = path.relative(root, target);
    if (!relative || relative.startsWith(".." + path.sep) || relative === ".." || path.isAbsolute(relative)) return null;
    /* گیتِ پیوند نمادین/ Junction: مسیرِ resolveشده ممکن است داخل فضای کاری
       باشد اما به فایلی بیرون از آن اشاره کند (پیوندی که مدل با run_python یا
       write_file ساخته). مسیرِ واقعی (realpath) باید هم داخل ریشهٔ واقعی بماند.
       اگر فایل هنوز وجود ندارد، realpath خطا می‌دهد؛ در آن حالت پیوندی هم در
       کار نیست و shell.openPath خودش خطای «فایل نیست» را برمی‌گرداند.
       مسیرِ بازگشتی همان targetِ اصلی است تا رفتار قبلی حفظ شود. */
    try {
      const realRoot = fs.realpathSync.native(root);
      const realTarget = fs.realpathSync.native(target);
      const realRelative = path.relative(realRoot, realTarget);
      if (!realRelative || realRelative.startsWith(".." + path.sep) || realRelative === ".." || path.isAbsolute(realRelative)) return null;
    } catch (_notThere) { /* فایل/پوشه وجود ندارد — پیوندی هم برای دور زدن گیت نیست */ }
    return target;
  } catch (_err) { return null; }
}
/* پسوندهایی که shell.openPath آن‌ها را «اجرا» می‌کند، نه فقط باز می‌کند
   (Finding 6): یک فایل اجرایی ساخته‌شده با run_python نباید از مسیر
   open-path اجرا شود. فقط پسوند نهایی واقعی ملاک است — file.txt.exe
   رد می‌شود و file.exe.txt آزاد است.
   ویندوز نقطه‌ها و فاصله‌های پایانی جزء آخر مسیر را حذف می‌کند، پس
   evil.exe. و evil.exe  همان evil.exe هستند؛ پیش از extname باید
   نقطه‌ها و فضای خالی پایانی را برداشت تا گیت دور زده نشود.
   فهرست، علاوه بر ۹ پسوند اولیه، پسوندهای هم‌خانواده‌ای را هم دارد که
   ویندوز آن‌ها را با یک هندلرِ اجرایی باز می‌کند: .hta (mshta)، .com،
   .pif، .cpl/.msc (پنل کنترل)، .reg، .wsf/.wsh (WSH)، .jar، .url/.scf
   (پرش به نشانی/فرمان دلخواه)، .appref-ms/.application (ClickOnce)،
   .xll/.wll (افزونهٔ آفیس) و .msp (پچ نصب‌کننده). */
const EXECUTABLE_EXTENSIONS = new Set([
  ".exe", ".bat", ".cmd", ".ps1", ".scr", ".msi", ".vbs", ".js", ".lnk",
  ".hta", ".com", ".pif", ".cpl", ".msc", ".reg", ".wsf", ".wsh", ".jar",
  ".url", ".scf", ".appref-ms", ".application", ".xll", ".wll", ".msp",
]);
function isExecutablePath(filePath) {
  try {
    const normalized = String(filePath || "").replace(/[.\s]+$/, "");
    return EXECUTABLE_EXTENSIONS.has(path.extname(normalized).toLowerCase());
  } catch (_err) { return false; }
}
module.exports = { isTrustedRendererUrl, externalUrl, workspaceFilePath, isExecutablePath, assertTrustedIpcSender, IPC_SENDER_DENIED };

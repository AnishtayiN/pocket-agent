"use strict";
const path = require("path");
const { pathToFileURL } = require("url");

function isTrustedRendererUrl(candidate, expectedFile) {
  try {
    const actual = new URL(candidate);
    const expected = pathToFileURL(path.resolve(expectedFile));
    return actual.protocol === "file:" && actual.pathname === expected.pathname && !actual.search && !actual.hash;
  } catch (_err) { return false; }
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
    return target;
  } catch (_err) { return null; }
}
/* پسوندهایی که shell.openPath آن‌ها را «اجرا» می‌کند، نه فقط باز می‌کند
   (Finding 6): یک فایل اجرایی ساخته‌شده با run_python نباید از مسیر
   open-path اجرا شود. فقط پسوند نهایی واقعی ملاک است — file.txt.exe
   رد می‌شود و file.exe.txt آزاد است.
   ویندوز نقطه‌ها و فاصله‌های پایانی جزء آخر مسیر را حذف می‌کند، پس
   evil.exe. و evil.exe  همان evil.exe هستند؛ پیش از extname باید
   نقطه‌ها و فضای خالی پایانی را برداشت تا گیت دور زده نشود. */
const EXECUTABLE_EXTENSIONS = new Set([".exe", ".bat", ".cmd", ".ps1", ".scr", ".msi", ".vbs", ".js", ".lnk"]);
function isExecutablePath(filePath) {
  try {
    const normalized = String(filePath || "").replace(/[.\s]+$/, "");
    return EXECUTABLE_EXTENSIONS.has(path.extname(normalized).toLowerCase());
  } catch (_err) { return false; }
}
module.exports = { isTrustedRendererUrl, externalUrl, workspaceFilePath, isExecutablePath };

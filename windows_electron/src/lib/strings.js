"use strict";
/*
 * لودر رشته‌های مشترک فارسی (Finding 36, P3) — آورا (Windows/Electron).
 * fa.json را از کنار همین ماژول می‌خواند: در حالت dev مسیر
 * windows_electron/strings/fa.json و در برنامهٔ بسته‌بندی‌شده مسیر
 * resources/app.asar/strings/fa.json است (build.files در package.json
 * الگوی "strings/**\/*" را دارد)؛ چون چیدمان نسبی در هر دو حالت یکی
 * است، همان __dirname در هر دو حالت درست حل می‌شود. بعد از اولین خواندن
 * کش می‌شود. اگر فایل نباشد خطای واضح با مسیر کامل می‌دهد — هیچ بازگشت
 * پنهانی به نسخهٔ دومِ هاردکدشده وجود ندارد؛ نبودِ فایل یعنی باگِ بسته‌بندی
 * و باید بلند دیده شود، نه اینکه بی‌صدا با رشتهٔ دوم پوشانده شود.
 */
const fs = require("fs");
const path = require("path");

const DEFAULT_PATH = path.join(__dirname, "..", "..", "strings", "fa.json");

let cached = null;
let cachedPath = null;

function loadStrings(filePath) {
  const resolved = path.resolve(filePath || DEFAULT_PATH);
  if (cached && cachedPath === resolved) return cached;
  let raw;
  try {
    raw = fs.readFileSync(resolved, "utf8");
  } catch (_err) {
    throw new Error("strings file not found: " + resolved);
  }
  const data = JSON.parse(raw);
  cached = data;
  cachedPath = resolved;
  return data;
}

module.exports = { loadStrings };

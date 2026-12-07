"use strict";
/*
 * Storage — عین پورتِ ذخیره‌سازی پایتون (windows/pocket_agent.py)
 * داده‌ها دقیقاً در %APPDATA%\Aura با همان فرمت‌های JSON فعلی ذخیره می‌شوند
 * تا دادهٔ کاربران نسخهٔ پایتون بدون تبدیل باز شود.
 * (متغیر AURA_DATA_DIR فقط برای تست‌ها؛ در استفادهٔ عادی خالی است.)
 */
const fs = require("fs");
const path = require("path");
const os = require("os");
const APP_NAME = "Aura";
/* نسخه فقط از package.json خوانده می‌شود (Finding 23): تنها منبع حقیقت
   برای نمایش نسخه؛ هیچ عدد نسخه‌ای اینجا هاردکد نمی‌شود. اگر خواندن
   ممکن نشد، رشتهٔ خالی می‌ماند تا هیچ‌وقت نسخهٔ کهنه نشان داده نشود. */
let APP_VERSION = "";
try {
  APP_VERSION = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "package.json"), "utf8")).version || "";
} catch (_e) { APP_VERSION = ""; }
function dataDir() {
  const base = process.env.AURA_DATA_DIR || process.env.APPDATA || os.homedir();
  const p = path.join(base, APP_NAME);
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
  return p;
}
function workspaceDir() {
  const p = path.join(dataDir(), "workspace");
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
  return p;
}
function loadJson(name, fallback) {
  try { return JSON.parse(fs.readFileSync(path.join(dataDir(), name), "utf8")); } catch (_e) { return fallback; }
}
function saveJson(name, value) {
  try { fs.writeFileSync(path.join(dataDir(), name), JSON.stringify(value, null, 1), "utf8"); } catch (_e) {}
}
module.exports = { APP_NAME, APP_VERSION, dataDir, workspaceDir, loadJson, saveJson };

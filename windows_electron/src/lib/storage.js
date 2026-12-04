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
const APP_VERSION = "9.5.0";

function dataDir() {
  const base =
    process.env.AURA_DATA_DIR ||
    process.env.APPDATA ||
    os.homedir();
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
  try {
    return JSON.parse(fs.readFileSync(path.join(dataDir(), name), "utf8"));
  } catch (e) {
    return fallback;
  }
}

function saveJson(name, value) {
  try {
    fs.writeFileSync(
      path.join(dataDir(), name),
      JSON.stringify(value, null, 1),
      "utf8"
    );
  } catch (e) {
    /* عین پایتون: خطای ذخیره بی‌صدا نادیده گرفته می‌شود */
  }
}

module.exports = { APP_NAME, APP_VERSION, dataDir, workspaceDir, loadJson, saveJson };

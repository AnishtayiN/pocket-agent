"use strict";
/* آورا — فرایند اصلی Electron؛ همهٔ دسترسی‌ها از IPC محدود عبور می‌کنند. */
const { app, BrowserWindow, ipcMain, dialog, clipboard, shell } = require("electron");
/* به‌روزرسانی خودکار (Finding 37): electron-updater با فید GitHub Releases.
   require محافظت‌شده است — اگر ماژول نباشد یا خراب باشد، راه‌اندازی هرگز
   به به‌روزرسانی وابسته نمی‌شود و برنامه بدون آن بالا می‌آید. */
let autoUpdater = null;
try {
  ({ autoUpdater } = require("electron-updater"));
} catch (_e) {
  console.error("به‌روزرسانی خودکار در دسترس نیست:", _e && _e.message);
}
const path = require("path");
const fs = require("fs");
const { loadJson, saveJson, APP_VERSION, workspaceDir } = require("./lib/storage");
const { loadStrings } = require("./lib/strings");
const { sanitizeMemoryFacts } = require("./lib/memory");
const { sanitizeSkills } = require("./lib/skills");
const { trimHistory } = require("./lib/history");
const { Agent } = require("./lib/brain");
const { createPythonGate } = require("./lib/python-gate");
const { isTrustedRendererUrl, externalUrl, workspaceFilePath, isExecutablePath, assertTrustedIpcSender } = require("./lib/security");
const { readAttachedFile } = require("./lib/attach");
const RENDERER_PATH = path.resolve(__dirname, "..", "renderer", "index.html");
/* گیت فرستندهٔ IPC (Finding 10): هر هندلر پیش از هر کاری صدا می‌زند؛
   فقط رندررِ خود برنامه (renderer/index.html) مجاز است، بقیه با خطا رد
   می‌شوند — همان isTrustedRendererUrl که will-navigate هم از آن استفاده می‌کند. */
function guardIpc(event) { assertTrustedIpcSender(event, RENDERER_PATH); }
let win = null, agent = null, stopFlag = false, running = false;
/* گیت تأیید پایتون (Finding 5): اجازهٔ «همیشه برای این نشست» فقط در
   حافظهٔ همین اجرای برنامه می‌ماند؛ با بستن برنامه از بین می‌رود. */
let pythonConfirmSeq = 0;
const pendingPythonConfirms = new Map();
const pythonGate = createPythonGate(function (code) {
  return new Promise(function (resolve) {
    if (!win || win.isDestroyed()) { resolve({ allowed: false, always: false }); return; }
    const id = "py" + Date.now() + "_" + (pythonConfirmSeq += 1);
    pendingPythonConfirms.set(id, resolve);
    sendEvent("python-confirm", { requestId: id, code: code });
  });
});
function denyPendingPythonConfirms() { pendingPythonConfirms.forEach(function (r) { r({ allowed: false, always: false }); }); pendingPythonConfirms.clear(); }
const SUGGESTIONS = [
  { icon: "sky", title: "آب‌وهوا", text: "هوای تهران الان چطوره؟" },
  { icon: "rates", title: "بازار ارز", text: "قیمت دلار و یورو امروز چنده؟" },
  { icon: "art", title: "ساخت تصویر", text: "یه عکس از غروب دریا بساز" },
  { icon: "news", title: "مرور اخبار", text: "اخبار امروز دنیا رو بگو" },
  { icon: "code", title: "برنامه‌نویسی", text: "یه اسکریپت پایتون بنویس که فایل‌های تکراری رو پیدا کنه" },
  { icon: "book", title: "مطالعه", text: "خلاصه‌ای از تاریخ ایران باستان بگو" },
];
function sendEvent(kind, payload) { if (win && !win.isDestroyed()) win.webContents.send("aura:event", { kind, payload }); }
function createWindow() {
  win = new BrowserWindow({ width: 1240, height: 820, minWidth: 920, minHeight: 640, backgroundColor: "#070B14", title: "آورا — Aura", autoHideMenuBar: true, show: false,
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, spellcheck: false, webviewTag: false, sandbox: true }
  });
  win.webContents.setWindowOpenHandler(function ({ url }) { const safe = externalUrl(url); if (safe) shell.openExternal(safe); return { action: "deny" }; });
  win.webContents.on("will-navigate", function (event, url) { if (!isTrustedRendererUrl(url, RENDERER_PATH)) event.preventDefault(); });
  win.webContents.on("will-attach-webview", function (event) { event.preventDefault(); });
  win.loadFile(RENDERER_PATH);
  win.once("ready-to-show", function () { win.show(); sendEvent("app-ready", APP_VERSION); });
  win.on("focus", function () { sendEvent("focus-change", true); }); win.on("blur", function () { sendEvent("focus-change", false); }); win.on("closed", function () { denyPendingPythonConfirms(); win = null; });
}
function pushHistory(history) { saveJson("history.json", trimHistory(history)); }
function settings() { return loadJson("settings.json", { agent_name: "آورا" }); }
/* حافظه بلندمدت (Finding 9): فایل قدیمیِ بزرگ‌تر از سقف با اولین خواندن
   خودبه‌خود به سقف بریده و دوباره ذخیره می‌شود؛ همهٔ خواندن‌ها از این
   مسیر می‌گذرند تا هیچ‌وقت حافظهٔ بی‌سقف وارد پرامپت سیستم نشود. */
function loadMemory() { const raw = loadJson("memory.json", []); const s = sanitizeMemoryFacts(raw); if (s.changed) saveJson("memory.json", s.facts); return s.facts; }
/* مهارت‌های یادگرفته‌شده (v9.13.0): فایل غیراستاندارد با اولین خواندن به
   سقف و فرمتِ مجاز (sanitizeSkills) بریده می‌شود تا هیچ‌وقت مهارتِ بی‌سقف
   وارد پرامپت سیستم یا دیسک نشود. */
function loadSkills() { const raw = loadJson("skills.json", []); const s = sanitizeSkills(raw); if (s.length !== (Array.isArray(raw) ? raw.length : 0)) saveJson("skills.json", s); return s; }
/* کلید API هرگز به رندرر فرستاده نمی‌شود (سخت‌سازی): رندرر فقط می‌فهمد که
   کلیدی ذخیره شده است یا نه. اگر متن مدل somehow به اجرای JS در رندرر
   برسد، دیگر نمی‌تواند کلید را بخواند و با openExternal بفرستد بیرون. */
ipcMain.handle("bootstrap", function (ev) { guardIpc(ev); const s = settings(); return { version: APP_VERSION, agentName: s.agent_name || "آورا", autoSpeak: s.auto_speak === true, hasApiKey: typeof s.api_key === "string" && s.api_key.trim().length > 0, toolLabels: loadStrings().toolLabels, memory: loadMemory(), skills: loadSkills(), providerBaseUrl: (s.api_base_url || ""), providerModel: (s.api_model || ""), history: loadJson("history.json", []), suggestions: SUGGESTIONS, workspace: workspaceDir() }; });
/* سقف طول پیام کاربر: بدون آن، یک متن چندصد مگابایتی history.json را باد
   می‌کند و هر درخواست بعدی را کند/گران می‌کند. */
const MAX_USER_MESSAGE_CHARS = 100000;
ipcMain.handle("send", async function (ev, text) {
  guardIpc(ev);
  if (running) return { ok: false, reason: "busy" }; running = true; stopFlag = false;
  const userText = String(text || "");
  if (userText.length > MAX_USER_MESSAGE_CHARS) { running = false; return { ok: false, reason: "پیام بیش از اندازه بلند است (حداکثر ۱۰۰٬۰۰۰ نویسه)" }; }
  const history = loadJson("history.json", []), s = settings(); history.push({ role: "user", content: userText }); const started = Date.now();
  try {
    agent = new Agent(s, loadMemory(), {
      pythonGate: pythonGate,
      openPath: function (p) { return shell.openPath(p); },
      skills: loadSkills(),
      saveSkills: function (sk) { saveJson("skills.json", sanitizeSkills(sk)); },
    }); sendEvent("busy", true);
    const result = await agent.run(history, function (kind, payload) { if (["delta", "reason", "tool", "tool_done"].includes(kind)) sendEvent(kind, payload); }, function () { return stopFlag; });
    history.push({ role: "assistant", content: result.answer }); pushHistory(history); sendEvent("done", { answer: result.answer, reasoning: result.reasoning, stopped: result.stopped, seconds: Math.round((Date.now() - started) / 1000) }); return { ok: true };
  } catch (err) { pushHistory(history); sendEvent("error", (err && err.message) || String(err)); return { ok: false, reason: (err && err.message) || String(err) }; }
  finally { running = false; agent = null; stopFlag = false; }
});
ipcMain.handle("stop", function (ev) { guardIpc(ev); stopFlag = true; return { ok: true }; });
ipcMain.handle("python-confirm-reply", function (ev, res) { guardIpc(ev); const r = res && pendingPythonConfirms.get(res.requestId); if (r) { pendingPythonConfirms.delete(res.requestId); r({ allowed: !!res.allowed, always: !!res.always }); } return { ok: true }; });
ipcMain.handle("new-chat", function (ev) { guardIpc(ev); saveJson("history.json", []); return { ok: true }; });
ipcMain.handle("history-get", function (ev) { guardIpc(ev); return loadJson("history.json", []); });
ipcMain.handle("memory-get", function (ev) { guardIpc(ev); return loadMemory(); });
/* سقف حافظه (Finding 9): حداکثر ۵۰ واقعیت، هر کدام حداکثر ۲۰۰ کاراکتر،
   بدون تکراری؛ واقعیت جدیدِ بعد از سقف قدیمی‌ترین را بیرون می‌اندازد
   (FIFO) و تعداد بریده/حذف‌شده‌ها در نتیجه گزارش می‌شود تا رابط کاربری
   نشان دهد. */
ipcMain.handle("memory-save", function (ev, facts) { guardIpc(ev); const s = sanitizeMemoryFacts(facts); saveJson("memory.json", s.facts); return { ok: true, count: s.facts.length, truncated: s.truncated, evicted: s.evicted, duplicates: s.duplicates }; });
ipcMain.handle("agent-rename", function (ev, name) { guardIpc(ev); const s = settings(); s.agent_name = String(name || "").trim() || "آورا"; saveJson("settings.json", s); return { ok: true, agentName: s.agent_name }; });
/* خواندن خودکار جواب‌ها (Finding 20): عین اندروید (Settings.autoSpeak)؛
   در همان settings.json کنار agent_name ذخیره می‌شود. */
ipcMain.handle("auto-speak", function (ev, value) { guardIpc(ev); const s = settings(); s.auto_speak = value === true; saveJson("settings.json", s); return { ok: true, autoSpeak: s.auto_speak }; });
/* کلید API خود کاربر (Finding 39): برای سرویس اصلی (Pollinations)؛
   خالی = حالت رایگان بدون کلید. در همان settings.json کنار agent_name
   ذخیره می‌شود؛ مقدار کلید هرگز لاگ نمی‌شود. */
ipcMain.handle("set-api-key", function (ev, value) { guardIpc(ev); if (typeof value !== "string") return { ok: false, reason: "کلید باید رشته باشد" }; const s = settings(); s.api_key = value.trim(); saveJson("settings.json", s); return { ok: true }; });
/* پروایدر سفارشی (v9.13.0): آدرس سرور OpenAI-compatible و نام مدل؛ در همان
   settings.json کنار گرگه ذخیره می‌شوند (آدرس/مدل محرمانه نیست؛ کلیدش در
   api_key می‌ماند). دفعهٔ بعدِ پیام، ایجنت به‌جای سرویس پیش‌فرض از آن استفاده
   می‌کند؛ خالی = سرویس رایگان پیش‌فرض. */
ipcMain.handle("set-provider", function (ev, baseUrl, model) { guardIpc(ev); const s = settings(); s.api_base_url = String((baseUrl == null ? "" : baseUrl) || "").trim(); s.api_model = String((model == null ? "" : model) || "").trim(); saveJson("settings.json", s); return { ok: true, baseUrl: s.api_base_url, model: s.api_model }; });
ipcMain.handle("skills-get", function (ev) { guardIpc(ev); return loadSkills(); });
ipcMain.handle("skills-clear", function (ev) { guardIpc(ev); saveJson("skills.json", []); return { ok: true }; });
ipcMain.handle("export-chat", async function (ev) {
  guardIpc(ev);
  const history = loadJson("history.json", []); if (!history.length) return { ok: false, reason: "گفتگویی برای خروجی گرفتن نیست" };
  const res = await dialog.showSaveDialog(win, { title: "خروجی گفتگو", defaultPath: "aura-chat-" + new Date().toISOString().slice(0, 10) + ".txt", filters: [{ name: "متن", extensions: ["txt"] }] });
  if (res.canceled || !res.filePath) return { ok: false, reason: "canceled" };
  try { const name = settings().agent_name || "آورا", now = new Date(), pad = n => (n < 10 ? "0" : "") + n; let out = "گفتگو با " + name + " — آورا v" + APP_VERSION + "\n" + now.getFullYear()+"/"+pad(now.getMonth()+1)+"/"+pad(now.getDate())+" "+pad(now.getHours())+":"+pad(now.getMinutes())+"\n\n"; for (const msg of history) out += "["+(msg.role === "user" ? "شما" : name)+"]\n"+(msg.content||"")+"\n\n"; fs.writeFileSync(res.filePath,out,"utf8"); return { ok:true,path:res.filePath }; } catch (exc) { return { ok:false,reason:"ذخیره خروجی ممکن نشد: "+exc.message }; }
});
ipcMain.handle("attach-file", async function (ev) { guardIpc(ev); const res = await dialog.showOpenDialog(win,{title:"پیوست فایل",properties:["openFile"]}); if(res.canceled||!res.filePaths.length)return {ok:false}; const p=res.filePaths[0]; try { return readAttachedFile(p); } catch(exc){return {ok:false,reason:"خواندن فایل ممکن نشد: "+exc.message};} });
ipcMain.handle("clipboard-read", function (ev) { guardIpc(ev); return clipboard.readText() || ""; });
ipcMain.handle("open-external", async function (ev, raw) { guardIpc(ev); const url=externalUrl(raw); if(!url)return {ok:false,reason:"نشانی امن و معتبری نیست"}; const error=await shell.openExternal(url); return error?{ok:false,reason:error}:{ok:true}; });
ipcMain.handle("open-path", async function (ev, p) { guardIpc(ev); const safePath=workspaceFilePath(p,workspaceDir()); if(!safePath)return {ok:false,reason:"مسیر فایل خارج از فضای کاری مجاز است"}; if(isExecutablePath(safePath))return {ok:false,reason:"باز کردن فایل‌های اجرایی از اینجا مجاز نیست"}; const error=await shell.openPath(safePath); return error?{ok:false,reason:error}:{ok:true}; });
ipcMain.handle("dialog-message", async function (ev, opts) { guardIpc(ev); await dialog.showMessageBox(win,{type:opts&&opts.type==="error"?"error":"info",title:(opts&&opts.title)||"آورا",message:(opts&&opts.message)||""}); return {ok:true}; });
/* به‌روزرسانی خودکار (Finding 37): دقیقاً یک بار در هر اجرا، بعد از
   ساخته‌شدن پنجره. checkForUpdates (نه checkForUpdatesAndNotify) انتخاب
   شده است چون نسخهٔ دوم در 6.x بعد از دانلود، یک اعلان سیستمی انگلیسی هم
   نشان می‌دهد و با دیالوگ فارسی ما دو اعلان می‌شد؛ اینجا فقط دیالوگ
   فارسی نشان داده می‌شود. دانلود در پس‌زمینه انجام می‌شود؛ نصب فقط با
   تأیید کاربر (quitAndInstall) و autoInstallOnAppQuit خاموش است تا
   «بعداً» غافلگیرکننده نباشد. خطا فقط ثبت می‌شود — آفلاین بودن یا نبود
   انتشار تازه، طبیعی است و دیالوگ خطا نشان داده نمی‌شود. */
function setupAutoUpdate() {
  if (!autoUpdater) return;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.on("update-downloaded", function () {
    dialog.showMessageBox(win, {
      type: "info",
      title: "به‌روزرسانی آورا",
      message: "نسخهٔ جدید آماده است. برای نصب آن، برنامه راه‌اندازی مجدد می‌شود.",
      buttons: ["نصب و راه‌اندازی مجدد", "بعداً"],
      defaultId: 0,
      cancelId: 1,
    }).then(function (res) {
      if (res && res.response === 0) autoUpdater.quitAndInstall();
    });
  });
  autoUpdater.on("error", function (err) {
    console.error("بررسی به‌روزرسانی ناموفق بود:", err && err.message);
  });
  try {
    const p = autoUpdater.checkForUpdates();
    if (p && typeof p.catch === "function") p.catch(function (err) { console.error("بررسی به‌روزرسانی ناموفق بود:", err && err.message); });
  } catch (err) {
    console.error("بررسی به‌روزرسانی ناموفق بود:", err && err.message);
  }
}
app.whenReady().then(function () { createWindow(); setupAutoUpdate(); }); app.on("window-all-closed", function () { if (process.platform !== "darwin") app.quit(); }); app.on("activate", function () { if (BrowserWindow.getAllWindows().length===0) createWindow(); });

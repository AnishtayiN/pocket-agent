"use strict";
/*
 * آورا — فرایند اصلی Electron
 * مغز (lib/brain.js) همین‌جاست؛ رندرر فقط UI است و همه‌چیز از راه
 * IPC امن (contextBridge) رد و بدل می‌شود. داده‌ها عیناً در %APPDATA%\Aura.
 */
const { app, BrowserWindow, ipcMain, dialog, clipboard, shell } = require("electron");
const path = require("path");
const fs = require("fs");
const { loadJson, saveJson, APP_VERSION, workspaceDir } = require("./lib/storage");
const { Agent } = require("./lib/brain");

let win = null;
let agent = null;
let stopFlag = false;
let running = false;

const SUGGESTIONS = [
  "هوای تهران الان چطوره؟",
  "قیمت دلار و یورو امروز چنده؟",
  "یه عکس از غروب دریا بساز",
  "اخبار امروز دنیا رو بگو",
  "یه اسکریپت پایتون بنویس که فایل‌های تکراری رو پیدا کنه",
  "خلاصه‌ای از تاریخ ایران باستان بگو",
];

function sendEvent(kind, payload) {
  if (win && !win.isDestroyed()) {
    win.webContents.send("aura:event", { kind: kind, payload: payload });
  }
}

function createWindow() {
  win = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 920,
    minHeight: 640,
    backgroundColor: "#070B14",
    title: "آورا — Aura",
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });
  win.loadFile(path.join(__dirname, "..", "renderer", "index.html"));
  win.once("ready-to-show", function () {
    win.show();
    sendEvent("app-ready", APP_VERSION);
    if (process.env.AURA_SMOKE) runSmokeCheck();
    if (process.env.AURA_SHOT) runScreenshot();
  });
  win.on("focus", function () { sendEvent("focus-change", true); });
  win.on("blur", function () { sendEvent("focus-change", false); });
  win.on("closed", function () { win = null; });
}

/* عین پایتون: تاریخچهٔ آخرین ۶۰ پیام */
function pushHistory(history) {
  while (history.length > 60) history.shift();
  saveJson("history.json", history);
}

function settings() {
  return loadJson("settings.json", { agent_name: "آورا" });
}

ipcMain.handle("bootstrap", function () {
  const s = settings();
  return {
    version: APP_VERSION,
    agentName: s.agent_name || "آورا",
    memory: loadJson("memory.json", []),
    history: loadJson("history.json", []),
    suggestions: SUGGESTIONS,
    workspace: workspaceDir(),
  };
});

ipcMain.handle("send", async function (ev, text) {
  if (running) return { ok: false, reason: "busy" };
  running = true;
  stopFlag = false;
  const memory = loadJson("memory.json", []);
  const history = loadJson("history.json", []);
  const s = settings();
  history.push({ role: "user", content: String(text || "") });
  const started = Date.now();
  try {
    agent = new Agent(s, memory);
    sendEvent("busy", true);
    const result = await agent.run(history, function (kind, payload) {
      if (kind === "delta") sendEvent("delta", payload);
      else if (kind === "reason") sendEvent("reason", payload);
      else if (kind === "tool") sendEvent("tool", payload);
      else if (kind === "tool_done") sendEvent("tool_done", payload);
    }, function () { return stopFlag; });
    history.push({ role: "assistant", content: result.answer });
    pushHistory(history);
    sendEvent("done", {
      answer: result.answer,
      reasoning: result.reasoning,
      stopped: result.stopped,
      seconds: Math.round((Date.now() - started) / 1000),
    });
    return { ok: true };
  } catch (err) {
    // پیام user اضافه‌شده در خطا هم باید بماند تا کاربر دوباره بفرستد
    pushHistory(history);
    sendEvent("error", (err && err.message) || String(err));
    return { ok: false, reason: (err && err.message) || String(err) };
  } finally {
    running = false;
    stopFlag = false;
    sendEvent("busy", false);
  }
});

ipcMain.handle("stop", function () {
  stopFlag = true;
  sendEvent("status", "در حال توقف…");
  return { ok: true };
});

ipcMain.handle("new-chat", function () {
  saveJson("history.json", []);
  return { ok: true };
});

ipcMain.handle("history-get", function () {
  return loadJson("history.json", []);
});

ipcMain.handle("memory-get", function () {
  return loadJson("memory.json", []);
});

ipcMain.handle("memory-save", function (ev, facts) {
  const clean = (Array.isArray(facts) ? facts : [])
    .map(function (f) { return String(f || "").trim(); })
    .filter(function (f) { return f.length > 0; });
  saveJson("memory.json", clean);
  return { ok: true, count: clean.length };
});

ipcMain.handle("agent-rename", function (ev, name) {
  const s = settings();
  s.agent_name = String(name || "").trim() || "آورا";
  saveJson("settings.json", s);
  return { ok: true, agentName: s.agent_name };
});

ipcMain.handle("export-chat", async function () {
  const history = loadJson("history.json", []);
  if (!history.length) return { ok: false, reason: "گفتگویی برای خروجی گرفتن نیست" };
  const res = await dialog.showSaveDialog(win, {
    title: "خروجی گفتگو",
    defaultPath: "aura-chat-" + new Date().toISOString().slice(0, 10) + ".txt",
    filters: [{ name: "متن", extensions: ["txt"] }],
  });
  if (res.canceled || !res.filePath) return { ok: false, reason: "canceled" };
  try {
    const name = settings().agent_name || "آورا";
    const now = new Date();
    const pad = function (n) { return (n < 10 ? "0" : "") + n; };
    const stamp = now.getFullYear() + "/" + pad(now.getMonth() + 1) + "/" + pad(now.getDate()) +
      " " + pad(now.getHours()) + ":" + pad(now.getMinutes());
    let out = "گفتگو با " + name + " — آورا v" + APP_VERSION + "\n" + stamp + "\n\n";
    for (const msg of history) {
      const who = msg.role === "user" ? "شما" : name;
      out += "[" + who + "]\n" + (msg.content || "") + "\n\n";
    }
    fs.writeFileSync(res.filePath, out, "utf8");
    return { ok: true, path: res.filePath };
  } catch (exc) {
    return { ok: false, reason: "ذخیره خروجی ممکن نشد: " + exc.message };
  }
});

ipcMain.handle("attach-file", async function () {
  const res = await dialog.showOpenDialog(win, {
    title: "پیوست فایل",
    properties: ["openFile"],
  });
  if (res.canceled || !res.filePaths.length) return { ok: false };
  const p = res.filePaths[0];
  try {
    const content = fs.readFileSync(p, "utf8");
    return {
      ok: true,
      name: path.basename(p),
      content: content.slice(0, 15000),
    };
  } catch (exc) {
    return { ok: false, reason: "خواندن فایل ممکن نشد: " + exc.message };
  }
});

ipcMain.handle("clipboard-read", function () {
  return clipboard.readText() || "";
});

ipcMain.handle("open-path", function (ev, p) {
  shell.openPath(String(p || ""));
  return { ok: true };
});

ipcMain.handle("dialog-message", async function (ev, opts) {
  await dialog.showMessageBox(win, {
    type: opts && opts.type === "error" ? "error" : "info",
    title: (opts && opts.title) || "آورا",
    message: (opts && opts.message) || "",
  });
  return { ok: true };
});

/*
 * سموک‌تست UI (فقط با AURA_SMOKE=1): پنجره باز می‌شود، خطاهای کنسول
 * رندرر جمع می‌شوند، ساختار DOM چک می‌شود و برنامه بسته می‌شود.
 */
function runSmokeCheck() {
  const errors = [];
  win.webContents.on("console-message", function (_e, level, message) {
    errors.push("L" + level + ": " + message);
  });
  win.webContents.on("preload-error", function (_e, _p, err) {
    errors.push("preload: " + (err && err.message));
  });
  win.webContents.on("did-fail-load", function (_e, code, desc) {
    errors.push("load: " + code + " " + desc);
  });
  setTimeout(async function () {
    let checks = {};
    try {
      checks = await win.webContents.executeJavaScript(
        "({ran: !!window.__APP_RAN, aura: typeof window.aura, " +
        "chips: document.querySelectorAll('.chip').length, " +
        "splashGone: document.getElementById('splash').classList.contains('gone'), " +
        "app: !document.getElementById('app').classList.contains('hidden'), " +
        "welcome: !document.getElementById('welcome').classList.contains('hidden'), " +
        "glass: !!document.querySelector('.glass'), " +
        "mascot: !!document.getElementById('mascot-mini')})"
      , true);
    } catch (e) {
      checks = { execError: (e && e.message) || String(e) };
    }
    process.stdout.write("SMOKE " + JSON.stringify({ ok: errors.length === 0, errors: errors, checks: checks }) + "\n");
    app.exit(errors.length === 0 ? 0 : 1);
  }, 4200);
}

/*
 * اسکرین‌شات UI (فقط با AURA_SHOT=<مسیر>): چند پیام نمایشی واقعی از
 * رشته‌های موجود در DOM ساخته می‌شود و یک تصویر ذخیره می‌شود.
 */
function runScreenshot() {
  setTimeout(async function () {
    try {
      await win.webContents.executeJavaScript(
        "window.__ui.showWelcome(false);" +
        "window.__ui.addUserMessage('هوای تهران الان چطوره؟');" +
        "window.__ui.addAgentBubble('الان آب‌وهوای تهران را گرفتم:\\n\\n**وضعیت:** آفتابی\\n**دما:** ۱۸°C (حس واقعی ۱۷°C)\\n**رطوبت:** ۲۳٪\\n**باد:** ۱۱ کیلومتر/ساعت\\n**امروز:** کمینه ۱۲ و بیشینه ۲۱ درجه');" +
        "window.__ui.addUserMessage('یه اسکریپت پایتون بنویس که فایل‌های تکراری رو پیدا کنه');" +
        "window.__ui.addAgentBubble('این اسکریپت را برایت نوشتم و اجرا هم کردم:\\n\\n```python\\nimport hashlib, os\\n\\ndef find_dupes(root):\\n    seen = {}\\n    for dirpath, _, files in os.walk(root):\\n        for f in files:\\n            p = os.path.join(dirpath, f)\\n            h = hashlib.md5(open(p, \\'rb\\').read()).hexdigest()\\n            seen.setdefault(h, []).append(p)\\n    return {h: ps for h, ps in seen.items() if len(ps) > 1}\\n```\\n\\nنتیجهٔ اجرا: **۳ فایل تکراری** پیدا شد.');" +
        "window.__ui.addToolRow('web_search');" +
        "true", true);
      await new Promise(function (r) { setTimeout(r, 700); });
      await win.webContents.executeJavaScript(
        "window.__ui.finishToolRow(document.querySelectorAll('.tool-row')[document.querySelectorAll('.tool-row').length-1], 'web_search'); true", true);
      await new Promise(function (r) { setTimeout(r, 1200); });
      const img = await win.webContents.capturePage();
      fs.writeFileSync(process.env.AURA_SHOT, img.toPNG());
      process.stdout.write("SHOT saved\n");
    } catch (e) {
      process.stdout.write("SHOT error: " + ((e && e.message) || e) + "\n");
    }
    app.exit(0);
  }, 3000);
}

app.whenReady().then(createWindow);
app.on("window-all-closed", function () { app.quit(); });

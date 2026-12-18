"use strict";
/*
 * تست کلید API خود کاربر — Finding 39 (P3):
 * سرویس اصلی (Pollinations) بدون کلید کار می‌کند، ولی کاربر باید بتواند
 * کلید خودش را بدهد تا سهمیهٔ ناشناس تمام نشود. کلید فقط روی درخواست‌های
 * سرویس اصلی فرستاده می‌شود؛ سرویس پشتیبان مثل امروز بدون کلید می‌ماند
 * و بدون کلید، هدرها بایت‌به‌بایت مثل قبل‌اند. کلید هرگز لاگ نمی‌شود.
 * دو سطح: (۱) مغز — Agent با fetch جعلی؛ (۲) فرایند اصلی — هندلر
 * set-api-key و bootstrap با استاب Electron (الگوی ipc-sender.test.js).
 * اجرا:
 *   node test/api-key.test.js
 * خروجی سبز: همهٔ assertها رد شوند؛ خروجی قرمز: علت چاپ می‌شود.
 */
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { pathToFileURL } = require("url");
const Module = require("module");

const { Agent, requestHeaders } = require("../src/lib/brain");

let passed = 0;
function ok(name, fn) {
  try {
    fn();
    passed += 1;
    console.log("  ✓ " + name);
  } catch (e) {
    console.error("  ✗ " + name + " → " + e.message);
    process.exitCode = 1;
  }
}
async function okAsync(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log("  ✓ " + name);
  } catch (e) {
    console.error("  ✗ " + name + " → " + e.message);
    process.exitCode = 1;
  }
}

/* ---------- fetch جعلی برای Agent (الگوی brain.test.js) ---------- */
function sseResponse(lines, status) {
  const encoder = new TextEncoder();
  let i = 0;
  return {
    ok: (status || 200) === 200,
    status: status || 200,
    body: {
      getReader: function () {
        return {
          read: function () {
            if (i < lines.length) return Promise.resolve({ done: false, value: encoder.encode(lines[i++] + "\n") });
            return Promise.resolve({ done: true });
          },
        };
      },
    },
  };
}
function sseFinal() {
  return sseResponse(['data: {"choices":[{"delta":{"content":"پاسخ نهایی کامل"}}]}', "data: [DONE]"]);
}
function jsonOk(content) {
  return {
    ok: true,
    status: 200,
    text: async function () {
      return JSON.stringify({ choices: [{ message: { content: content } }] });
    },
  };
}

async function main() {
  /* --- requestHeaders: واحد --- */
  ok("هدر اصلی با کلید → Authorization: Bearer <key>", function () {
    const h = requestHeaders(true, { api_key: "my-key-123" });
    assert.strictEqual(h.Authorization, "Bearer my-key-123");
    assert.strictEqual(h["Content-Type"], "application/json");
    assert.ok(h["User-Agent"]);
  });
  ok("هدر اصلی بدون کلید → دقیقاً دو هدرِ امروز، بدون Authorization", function () {
    const h = requestHeaders(true, {});
    assert.deepStrictEqual(Object.keys(h).sort(), ["Content-Type", "User-Agent"]);
    assert.strictEqual("Authorization" in h, false);
  });
  ok("کلیدِ فقط-فاصله → بدون Authorization (trim)", function () {
    const h = requestHeaders(true, { api_key: "   " });
    assert.strictEqual("Authorization" in h, false);
  });
  ok("کلید با فاصلهٔ دور → trim می‌شود", function () {
    const h = requestHeaders(true, { api_key: "  abc  " });
    assert.strictEqual(h.Authorization, "Bearer abc");
  });
  ok("api_key غیررشته‌ای → بدون Authorization", function () {
    const h = requestHeaders(true, { api_key: 123 });
    assert.strictEqual("Authorization" in h, false);
  });
  ok("سرویس پشتیبان با کلیدِ تنظیم‌شده → بدون Authorization", function () {
    const h = requestHeaders(false, { api_key: "my-key-123" });
    assert.strictEqual("Authorization" in h, false);
  });

  /* --- Agent با fetch جعلی: استریم اصلی --- */
  await okAsync("با کلید: درخواست استریمِ اصلی Authorization دارد", async function () {
    const seen = [];
    const fetchImpl = function (url, opts) {
      seen.push({ url: url, headers: opts.headers });
      return Promise.resolve(sseFinal());
    };
    const agent = new Agent({ agent_name: "آورا", api_key: "user-key-1" }, [], { fetchImpl: fetchImpl });
    const res = await agent.run([{ role: "user", content: "سلام" }]);
    assert.strictEqual(res.answer, "پاسخ نهایی کامل");
    assert.strictEqual(seen.length, 1);
    assert.ok(seen[0].url.indexOf("text.pollinations.ai") !== -1);
    assert.strictEqual(seen[0].headers.Authorization, "Bearer user-key-1");
  });
  await okAsync("بدون کلید: درخواست اصلی دقیقاً هدرهای امروز را دارد", async function () {
    const seen = [];
    const fetchImpl = function (url, opts) {
      seen.push({ url: url, headers: opts.headers });
      return Promise.resolve(sseFinal());
    };
    const agent = new Agent({ agent_name: "آورا" }, [], { fetchImpl: fetchImpl });
    await agent.run([{ role: "user", content: "سلام" }]);
    assert.strictEqual(seen.length, 1);
    assert.deepStrictEqual(Object.keys(seen[0].headers).sort(), ["Content-Type", "User-Agent"]);
    assert.strictEqual("Authorization" in seen[0].headers, false);
  });
  await okAsync("با کلید: پشتیبان (بعد از خطای اصلی) بدون Authorization است", async function () {
    const seen = [];
    const fetchImpl = function (url, opts) {
      seen.push({ url: url, headers: opts.headers });
      if (url.indexOf("text.pollinations.ai") !== -1) return Promise.resolve(sseResponse([], 500));
      return Promise.resolve(sseFinal());
    };
    const agent = new Agent({ agent_name: "آورا", api_key: "user-key-1" }, [], { fetchImpl: fetchImpl });
    const res = await agent.run([{ role: "user", content: "سلام" }]);
    assert.strictEqual(res.answer, "پاسخ نهایی کامل");
    assert.strictEqual(seen.length, 2);
    assert.strictEqual(seen[0].headers.Authorization, "Bearer user-key-1");
    assert.strictEqual("Authorization" in seen[1].headers, false);
    assert.ok(seen[1].url.indexOf("api.apisfreellm.com") !== -1);
  });
  await okAsync("با کلید: مسیر plain هم روی اصلی Authorization دارد", async function () {
    const seen = [];
    const fetchImpl = function (url, opts) {
      seen.push({ url: url, headers: opts.headers, body: opts.body });
      if (String(opts.body).indexOf('"stream":true') !== -1) return Promise.resolve(sseResponse([], 500));
      return Promise.resolve(jsonOk("پاسخ plain"));
    };
    const agent = new Agent({ agent_name: "آورا", api_key: "user-key-1" }, [], { fetchImpl: fetchImpl });
    const res = await agent.run([{ role: "user", content: "سلام" }]);
    assert.strictEqual(res.answer, "پاسخ plain");
    const plainPrimary = seen.filter(function (c) {
      return c.url.indexOf("text.pollinations.ai") !== -1 && String(c.body).indexOf('"stream":true') === -1;
    });
    assert.strictEqual(plainPrimary.length, 1);
    assert.strictEqual(plainPrimary[0].headers.Authorization, "Bearer user-key-1");
  });

  /* --- main.js: هندلر set-api-key و bootstrap (استاب Electron) --- */
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "aura-api-key-"));
  process.env.AURA_DATA_DIR = tmpDir;
  const dataDir = path.join(tmpDir, "Aura");
  const settingsFile = path.join(dataDir, "settings.json");
  function readSettings() {
    return JSON.parse(fs.readFileSync(settingsFile, "utf8"));
  }

  const rendererFile = path.join(__dirname, "..", "renderer", "index.html");
  const TRUSTED_URL = pathToFileURL(path.resolve(rendererFile)).href;
  const trustedEvent = { senderFrame: { url: TRUSTED_URL } };
  const { IPC_SENDER_DENIED } = require("../src/lib/security");

  function makeElectronStub() {
    const handlers = {};
    const win = {
      shown: false,
      destroyed: false,
      show: function () {
        this.shown = true;
      },
      isDestroyed: function () {
        return this.destroyed;
      },
      loadFile: function () {},
      webContents: {
        send: function () {},
        setWindowOpenHandler: function () {},
        on: function () {},
      },
      once: function () {},
      on: function () {},
    };
    return {
      win: win,
      handlers: handlers,
      app: {
        whenReady: function () {
          return Promise.resolve();
        },
        on: function () {},
        quit: function () {},
      },
      BrowserWindow: function () {
        return win;
      },
      ipcMain: {
        handle: function (channel, fn) {
          handlers[channel] = fn;
        },
      },
      dialog: {
        showSaveDialog: async function () {
          return { canceled: true };
        },
        showOpenDialog: async function () {
          return { canceled: true };
        },
        showMessageBox: async function () {
          return {};
        },
      },
      clipboard: {
        readText: function () {
          return "clipboard-text";
        },
      },
      shell: {
        openExternal: async function () {
          return null;
        },
        openPath: async function () {
          return null;
        },
      },
    };
  }

  const stub = makeElectronStub();
  const origLoad = Module._load;
  Module._load = function (request, _parent, _isMain) {
    if (request === "electron") return stub;
    return origLoad.apply(this, arguments);
  };
  try {
    require("../src/main");
  } finally {
    Module._load = origLoad;
  }
  for (let i = 0; i < 5; i++)
    await new Promise(function (r) {
      setImmediate(r);
    });

  await okAsync("هندلر set-api-key ثبت شده است", async function () {
    assert.strictEqual(typeof stub.handlers["set-api-key"], "function");
  });
  await okAsync("bootstrap بدون کلید → hasApiKey نادرست و بدون فیلد apiKey", async function () {
    const out = await stub.handlers.bootstrap(trustedEvent);
    assert.strictEqual(out.hasApiKey, false);
    assert.strictEqual("apiKey" in out, false, "کلید هرگز نباید به رندرر فرستاده شود");
  });
  await okAsync("set-api-key: کلید trim و در settings.json ذخیره می‌شود", async function () {
    const out = await stub.handlers["set-api-key"](trustedEvent, "  user-key-1  ");
    assert.strictEqual(out.ok, true);
    assert.strictEqual(readSettings().api_key, "user-key-1");
    const boot = await stub.handlers.bootstrap(trustedEvent);
    assert.strictEqual(boot.hasApiKey, true);
    assert.strictEqual("apiKey" in boot, false, "کلید هرگز نباید به رندرر فرستاده شود");
  });
  await okAsync("set-api-key: کلید خالی، کلید قبلی را پاک می‌کند", async function () {
    const out = await stub.handlers["set-api-key"](trustedEvent, "   ");
    assert.strictEqual(out.ok, true);
    assert.strictEqual(readSettings().api_key, "");
    const boot = await stub.handlers.bootstrap(trustedEvent);
    assert.strictEqual(boot.hasApiKey, false);
  });
  await okAsync("set-api-key: غیررشته‌ای رد می‌شود و settings.json دست نمی‌خورد", async function () {
    await stub.handlers["set-api-key"](trustedEvent, "keep-me");
    for (const bad of [123, null, undefined, {}, ["k"]]) {
      const out = await stub.handlers["set-api-key"](trustedEvent, bad);
      assert.strictEqual(out.ok, false, "باید برای " + JSON.stringify(bad) + " رد شود");
    }
    assert.strictEqual(readSettings().api_key, "keep-me");
  });
  await okAsync("set-api-key: فریم خارجی با خطای گیت رد می‌شود", async function () {
    const foreignEvent = { senderFrame: { url: "https://attacker.invalid/renderer/index.html" } };
    let denied = false;
    try {
      await stub.handlers["set-api-key"](foreignEvent, "x");
    } catch (e) {
      denied = e && e.message === IPC_SENDER_DENIED;
    }
    assert.ok(denied, "هندلر set-api-key باید فریم خارجی را با خطای گیت رد کند");
  });

  console.log("\nنتیجه: " + passed + " تست سبز");
  process.exit(process.exitCode ? 1 : 0);
}
main().catch(function (err) {
  console.error(err);
  process.exitCode = 1;
  process.exit(1);
});

"use strict";
/*
 * تست vendor — Finding 34 (P3):
 * رندرر نباید مستقیم به node_modules اشاره کند؛ در بستهٔ ساخته‌شده
 * (files محدود در package.json) اگر node_modules وارد asar نشود، UI کاملاً
 * سفید می‌شود. three و marked باید در renderer/vendor/ کپی شده باشند و
 * index.html / app.js / safe-markdown.mjs به همان کپی‌ها اشاره کنند.
 * اجرا:
 *   node test/vendor.test.js
 * خروجی سبز: همهٔ assertها رد شوند؛ خروجی قرمز: علت چاپ می‌شود.
 */
const assert = require("assert");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const renderer = path.join(root, "renderer");
const vendor = path.join(renderer, "vendor");

function read(rel) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

function rendererFiles(dir) {
  const out = [];
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const st = fs.statSync(full);
    if (st.isDirectory()) out.push.apply(out, rendererFiles(full));
    else out.push(full);
  }
  return out;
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
  /* --- فایل‌های vendor باید وجود داشته باشند --- */
  await ok("vendor: three.module.js وجود دارد", async function () {
    assert.ok(fs.existsSync(path.join(vendor, "three.module.js")),
      "renderer/vendor/three.module.js باید وجود داشته باشد");
  });
  await ok("vendor: three.core.js وجود دارد (three.module.js در 0.187.0 از آن import می‌کند)", async function () {
    assert.ok(fs.existsSync(path.join(vendor, "three.core.js")),
      "renderer/vendor/three.core.js باید وجود داشته باشد");
  });
  await ok("vendor: marked.umd.js وجود دارد", async function () {
    assert.ok(fs.existsSync(path.join(vendor, "marked.umd.js")),
      "renderer/vendor/marked.umd.js باید وجود داشته باشد");
  });
  await ok("vendor: marked.esm.js وجود دارد (safe-markdown.mjs از آن import می‌کند)", async function () {
    assert.ok(fs.existsSync(path.join(vendor, "marked.esm.js")),
      "renderer/vendor/marked.esm.js باید وجود داشته باشد");
  });

  /* --- نسخه‌ها: باید همان نسخه‌های ارتقایافتهٔ Task 13 باشند --- */
  await ok("نسخه: three.module.js از ./three.core.js import می‌کند و REVISION را re-export می‌کند", async function () {
    const src = read("renderer/vendor/three.module.js");
    assert.ok(src.indexOf("from './three.core.js'") >= 0,
      "three.module.js باید از './three.core.js' import کند");
    assert.ok(/(^|[^A-Za-z0-9_$])REVISION[^A-Za-z0-9_$]/.test(src),
      "three.module.js باید REVISION را re-export کند");
  });
  await ok("نسخه: three.core.js حاوی REVISION = '187' است (three 0.187.0)", async function () {
    const src = read("renderer/vendor/three.core.js");
    assert.ok(src.indexOf("REVISION = '187'") >= 0,
      "three.core.js باید REVISION = '187' داشته باشد");
  });
  await ok("نسخه: marked.umd.js حاوی marked v18.4.0 است", async function () {
    const src = read("renderer/vendor/marked.umd.js");
    assert.ok(src.indexOf("marked v18.4.0") >= 0,
      "marked.umd.js باید «marked v18.4.0» داشته باشد");
  });
  await ok("نسخه: marked.esm.js حاوی marked v18.4.0 است", async function () {
    const src = read("renderer/vendor/marked.esm.js");
    assert.ok(src.indexOf("marked v18.4.0") >= 0,
      "marked.esm.js باید «marked v18.4.0» داشته باشد");
  });

  /* --- سیم‌کشی: ارجاع‌ها باید به vendor باشند، نه node_modules --- */
  await ok("index.html: اسکریپت marked به ./vendor/marked.umd.js اشاره می‌کند", async function () {
    const src = read("renderer/index.html");
    assert.ok(src.indexOf("./vendor/marked.umd.js") >= 0,
      "index.html باید ./vendor/marked.umd.js را بار کند");
    assert.ok(src.indexOf("node_modules/marked") === -1,
      "index.html نباید به node_modules/marked اشاره کند");
  });
  await ok("app.js: ایمپورت THREE به ./vendor/three.module.js اشاره می‌کند", async function () {
    const src = read("renderer/app.js");
    assert.ok(src.indexOf("./vendor/three.module.js") >= 0,
      "app.js باید ./vendor/three.module.js را import کند");
    assert.ok(src.indexOf("node_modules/three") === -1,
      "app.js نباید به node_modules/three اشاره کند");
  });
  await ok("safe-markdown.mjs: ایمپورت marked به ./vendor/marked.esm.js اشاره می‌کند", async function () {
    const src = read("renderer/safe-markdown.mjs");
    assert.ok(src.indexOf("./vendor/marked.esm.js") >= 0,
      "safe-markdown.mjs باید ./vendor/marked.esm.js را import کند");
    assert.ok(src.indexOf("node_modules/marked") === -1,
      "safe-markdown.mjs نباید به node_modules/marked اشاره کند");
  });
  await ok("نگهبان: هیچ ارجاع node_modules در کل renderer/ نیست", async function () {
    const bad = rendererFiles(renderer).filter(function (f) {
      return fs.readFileSync(f, "utf8").indexOf("node_modules") >= 0;
    });
    assert.strictEqual(bad.length, 0,
      "این فایل‌ها هنوز به node_modules اشاره می‌کنند: " + bad.map(function (f) {
        return path.relative(root, f);
      }).join(", "));
  });

  /* --- بسته‌بندی: files باید renderer/vendor/ را پوشش دهد --- */
  await ok("package.json: build.files الگوی پوشش‌دهندهٔ renderer/vendor/ را دارد", async function () {
    const pkg = JSON.parse(read("package.json"));
    assert.ok(pkg.build && Array.isArray(pkg.build.files),
      "package.json باید build.files داشته باشد");
    const covers = pkg.build.files.some(function (p) {
      return p === "renderer/**/*" || p === "renderer/vendor/**/*" || p === "renderer/vendor/*";
    });
    assert.ok(covers, "build.files باید renderer/vendor/ را پوشش دهد؛ مقدار فعلی: " + JSON.stringify(pkg.build.files));
  });

  console.log("  نتیجه: " + passed + "/13 تست گذشت");
}

main().catch(function (err) { console.error(err); process.exitCode = 1; });

"use strict";
/*
 * تست رندر ریاضی Vega — v9.14.0:
 * latexToUnicode (پورت از Vega-Agent) و رندرر امن مارک‌داون باید
 * $$…$$ را به بلوک مرکزی و $…$ را به اسپن درون‌خطی تبدیل کنند؛
 * کد اسپن‌ها و «$5 و $10» دست‌نخورده بمانند.
 * اجرا:
 *   node test/math-render.test.js
 */
const assert = require("assert");

async function main() {
  const { createSafeMarkdownRenderer, latexToUnicode } = await import("../renderer/safe-markdown.mjs");
  const { Marked } = await import("../renderer/vendor/marked.esm.js");
  const md = new Marked();
  md.setOptions({ breaks: true, gfm: true, renderer: createSafeMarkdownRenderer() });

  assert.strictEqual(latexToUnicode("\\frac{1}{2}"), "½");
  assert.strictEqual(latexToUnicode("\\alpha^2"), "α²");
  assert.strictEqual(latexToUnicode("x_1"), "x₁");
  assert.strictEqual(latexToUnicode("\\sqrt{x}"), "√(x)");
  assert.strictEqual(latexToUnicode("\\leq"), "≤");
  assert.strictEqual(latexToUnicode("\\unknowncmd"), "\\unknowncmd");

  const out = md.parse("$$x^2 + y_1 = \\pi$$\n\nمتن با $E=mc^2$ و قیمت $5 و $10\n\n`$x$` کوتاه");
  assert.ok(out.includes('class="math-block"'), "بلوک ریاضی مرکزی باید ساخته شود");
  assert.ok(out.includes("x² + y₁ = π"), "محتوای بلوک باید یونیکد شود");
  assert.ok(out.includes('class="math-inline"'), "ریاضی درون‌خطی باید اسپن شود");
  assert.ok(out.includes("E=mc²"), "درون‌خطی باید یونیکد شود");
  assert.ok(out.includes("$5 و $10"), "جفت دلار با لبهٔ فاصله نباید ریاضی شود");
  assert.ok(out.includes("<code>$x$</code>"), "کد اسپن نباید ریاضی شود");

  /* XSS: ورودی HTML داخل فرمول باید escape شود */
  const evil = md.parse("$$<img src=x onerror=alert(1)>$$");
  assert.ok(!evil.includes("<img"), "HTML داخل فرمول باید escape شود");

  console.log("نتیجه: تست رندر ریاضی Vega سبز است ✓");
}

main().catch(function (e) {
  console.error("✗ تست رندر ریاضی قرمز:", e && e.message);
  process.exit(1);
});
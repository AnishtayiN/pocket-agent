"use strict";
/*
 * حافظه بلندمدت — Finding 9 (P1):
 * memory-save پیش‌تر هر تعداد واقعیت با هر طولی را می‌پذیرفت و brain.js
 * همهٔ آن‌ها را در پرامپت سیستم می‌ریخت؛ مدل می‌توانست صدها واقعیت
 * ذخیره کند و هر درخواست بعدی با یک پرامپت سیستم بزرگ و دست‌کاری‌شده
 * شروع شود (مسمومیت دائمی زمینه). سقف‌ها:
 *   - MAX_MEMORY_FACTS = 50 واقعیت؛ واقعیت جدیدِ بعد از سقف،
 *     قدیمی‌ترین را بیرون می‌اندازد (FIFO) — ذخیره هرگز بی‌خبر رد
 *     نمی‌شود.
 *   - MAX_MEMORY_FACT_LENGTH = 200 کاراکتر برای هر واقعیت؛ بلندترها
 *     بریده می‌شوند و تعدادشان در نتیجه گزارش می‌شود.
 *   - تکراری دقیق (بعد از trim) فقط یک بار ذخیره می‌شود.
 * فرمت ذخیره‌شده همان آرایهٔ JSON قبلی در memory.json است؛ فقط محدود
 * شده. فایل قدیمیِ بزرگ‌تر از سقف با اولین خواندن (loadMemory در
 * main.js) خودبه‌خود ترمیم می‌شود.
 */
const MAX_MEMORY_FACTS = 50;
const MAX_MEMORY_FACT_LENGTH = 200;

function cleanFact(fact) {
  /* مثل رفتار قبلی main.js: مقدارهای falsy (‎0، false، null) واقعیت نیستند */
  return String(fact || "").trim();
}
function truncateFact(fact) {
  return fact.length > MAX_MEMORY_FACT_LENGTH ? fact.slice(0, MAX_MEMORY_FACT_LENGTH) : fact;
}

/* پاک‌سازی یک لیست کامل (مسیر memory-save و ترمیم فایل قدیمی):
   برمی‌گرداند { facts, truncated, evicted, duplicates, changed } */
function sanitizeMemoryFacts(facts) {
  const cleaned = (Array.isArray(facts) ? facts : []).map(cleanFact).filter(Boolean);
  let truncated = 0, duplicates = 0;
  const seen = new Set();
  const kept = [];
  for (const fact of cleaned) {
    const stored = truncateFact(fact);
    if (stored.length !== fact.length) truncated += 1;
    if (seen.has(stored)) { duplicates += 1; continue; }
    seen.add(stored);
    kept.push(stored);
  }
  const evicted = Math.max(0, kept.length - MAX_MEMORY_FACTS);
  const out = kept.slice(evicted);
  const changed = truncated > 0 || duplicates > 0 || evicted > 0 ||
    cleaned.length !== out.length || cleaned.some(function (f, i) { return f !== out[i]; });
  return { facts: out, truncated: truncated, evicted: evicted, duplicates: duplicates, changed: changed };
}

/* افزودن یک واقعیت به لیست موجود (مسیر ابزار remember در brain.js):
   لیستِ داده‌شده درجا تغییر می‌کند تا ارجاعِ آن برای فراخواننده حفظ شود.
   برمی‌گرداند { added, truncated, evicted, duplicate } */
function addMemoryFact(facts, fact) {
  const list = Array.isArray(facts) ? facts : [];
  const text = cleanFact(fact);
  if (!text) return { added: false, truncated: false, evicted: false, duplicate: false };
  const stored = truncateFact(text);
  if (list.indexOf(stored) !== -1) return { added: false, truncated: false, evicted: false, duplicate: true };
  list.push(stored);
  let evicted = false;
  if (list.length > MAX_MEMORY_FACTS) { list.shift(); evicted = true; }
  return { added: true, truncated: stored.length !== text.length, evicted: evicted, duplicate: false };
}

module.exports = { MAX_MEMORY_FACTS, MAX_MEMORY_FACT_LENGTH, sanitizeMemoryFacts, addMemoryFact };

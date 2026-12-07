"use strict";
/* برش تاریخچه — سقف پیام و بودجه کاراکتر، آینهٔ اندروید و پایتون.
 *
 * سقف ۶۰ پیام: مثل پایتون (windows/pocket_agent.py:1537، history[-60:])
 * و PARITY.md («آخرین ۶۰ پیام + پرامپت سیستم»).
 * بودجه ۴۲۰۰۰ کاراکتر: مثل اندروید
 * (app/src/main/java/com/anishtayin/pocketagent/AgentViewModel.kt:817،
 * HISTORY_CHAR_BUDGET = 42_000؛ قانون برش در همان فایل، سطرهای ۷۲۸ تا ۷۴۲:
 * از جدیدترین پیام به عقب، هر پیام content.length + 64 کاراکتر سربار حساب
 * می‌شود؛ وقتی چیزی نگه داشته شده و پیام بعدی در بودجهٔ باقی‌مانده نمی‌گنجد
 * توقف؛ اما یک پیام تکیِ بزرگ‌تر از بودجه هم نگه داشته می‌شود).
 * پرامپت سیستم همیشه اول می‌ماند و خارج از بودجه حساب می‌شود.
 */
const MAX_HISTORY_MESSAGES = 60;
const HISTORY_CHAR_BUDGET = 42000;
const MESSAGE_OVERHEAD_CHARS = 64;

function trimHistory(history) {
  const list = Array.isArray(history) ? history : [];
  return list.length > MAX_HISTORY_MESSAGES
    ? list.slice(list.length - MAX_HISTORY_MESSAGES)
    : list.slice();
}

function buildMessages(systemContent, history) {
  const kept = [];
  let budget = HISTORY_CHAR_BUDGET;
  const recent = trimHistory(history);
  for (let i = recent.length - 1; i >= 0; i -= 1) {
    const msg = recent[i];
    const size = String((msg && msg.content) || "").length + MESSAGE_OVERHEAD_CHARS;
    if (kept.length > 0 && size > budget) break;
    budget -= size;
    kept.unshift(msg);
  }
  return [{ role: "system", content: systemContent }].concat(kept);
}

module.exports = { MAX_HISTORY_MESSAGES, HISTORY_CHAR_BUDGET, MESSAGE_OVERHEAD_CHARS, trimHistory, buildMessages };

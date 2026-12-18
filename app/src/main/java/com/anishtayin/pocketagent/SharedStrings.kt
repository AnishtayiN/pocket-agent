package com.anishtayin.pocketagent

// GENERATED — do not edit by hand; run scripts/sync-strings.py
//
// Canonical reference snapshot of the Persian strings shared by at least
// two runtimes (Electron JS + legacy Python + Android Kotlin), taken from
// windows_electron/strings/fa.json. This file is NOT wired into any live
// code: the live Android label table is ToolExecutor.label() (Tools.kt),
// whose wording differs from this file for the tools listed below — those
// divergences are deliberate and documented, never silently unified.
//
// Android divergences (ToolExecutor.label() wording vs. fa.json):
//   generate_image: live Android "ساخت عکس" — fa.json "ساخت تصویر"
//   run_python: live Android "اجرای پایتون" — fa.json "اجرای کد پایتون"
//   web_fetch: live Android "خواندن صفحه وب" — fa.json "خواندن صفحه"
//   web_search: live Android "جستجو در وب" — fa.json "جستجوی وب"
//   write_file: live Android "نوشتن فایل" — fa.json "ذخیره فایل"
// The remaining shared labels (read_file, get_weather, get_exchange_rate,
// wikipedia_summary) are worded identically in ToolExecutor.label().
// Android-only tools (25: get_battery_info, set_timer, speak, …) have no
// fa.json entry at all — they exist only in ToolExecutor.label().
//
// «در حال پاسخ دادن…» is intentionally absent: it exists only in Kotlin
// (AgentViewModel.kt:455), so it is not a shared string.

/** Shared Persian strings — generated reference; see the header above. */
object SharedStrings {
    val toolLabels: Map<String, String> = mapOf(
        "calculate" to "ماشین‌حساب",
        "create_qr" to "ساخت QR کد",
        "generate_image" to "ساخت تصویر",
        "get_crypto_price" to "قیمت رمزارز",
        "get_exchange_rate" to "نرخ ارز",
        "get_time" to "ساعت",
        "get_weather" to "آب‌وهوا",
        "read_file" to "خواندن فایل",
        "remember" to "ذخیره در حافظه",
        "run_python" to "اجرای کد پایتون",
        "unit_convert" to "تبدیل واحد",
        "verify" to "بازبینی پاسخ",
        "web_fetch" to "خواندن صفحه",
        "web_research" to "تحقیق عمیق وب",
        "web_search" to "جستجوی وب",
        "wikipedia_summary" to "ویکی‌پدیا",
        "write_file" to "ذخیره فایل"
    )

    const val APP_NAME: String = "آورا"

    const val STATUS_THINKING: String = "در حال فکر کردن…"
}

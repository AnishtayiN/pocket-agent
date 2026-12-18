# -*- coding: utf-8 -*-
# GENERATED — do not edit by hand; run scripts/sync-strings.py
#
# Canonical reference snapshot of the Persian strings shared by at least
# two runtimes (Electron JS + legacy Python + Android Kotlin), taken from
# windows_electron/strings/fa.json. This file is NOT wired into any live
# code: the live legacy table is TOOL_LABELS in pocket_agent.py, which
# stays frozen. Only the Electron JS runtime reads fa.json at runtime.
#
# Android divergences (ToolExecutor.label() wording vs. fa.json) —
# deliberately NOT unified; the live Android table stays as it is:
#   generate_image: live Android "ساخت عکس" — fa.json "ساخت تصویر"
#   run_python: live Android "اجرای پایتون" — fa.json "اجرای کد پایتون"
#   web_fetch: live Android "خواندن صفحه وب" — fa.json "خواندن صفحه"
#   web_search: live Android "جستجو در وب" — fa.json "جستجوی وب"
#   write_file: live Android "نوشتن فایل" — fa.json "ذخیره فایل"
#
# «در حال پاسخ دادن…» is intentionally absent: it exists only in Kotlin
# (AgentViewModel.kt:455), so it is not a shared string.

STRINGS_FA = {
    "toolLabels": {
        "calculate": "ماشین‌حساب",
        "create_qr": "ساخت QR کد",
        "generate_image": "ساخت تصویر",
        "get_crypto_price": "قیمت رمزارز",
        "get_exchange_rate": "نرخ ارز",
        "get_time": "ساعت",
        "get_weather": "آب‌وهوا",
        "read_file": "خواندن فایل",
        "remember": "ذخیره در حافظه",
        "run_python": "اجرای کد پایتون",
        "unit_convert": "تبدیل واحد",
        "verify": "بازبینی پاسخ",
        "web_fetch": "خواندن صفحه",
        "web_research": "تحقیق عمیق وب",
        "web_search": "جستجوی وب",
        "wikipedia_summary": "ویکی‌پدیا",
        "write_file": "ذخیره فایل"
    },
    "app": {"name": "آورا"},
    "status": {"thinking": "در حال فکر کردن…"},
}

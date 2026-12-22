package com.anishtayin.pocketagent.vega

/** The Persian UI strings the ported Vega rendering engine needs. Kept in
 *  the engine's own vocabulary (Fa.*) so the ported files stay verbatim. */
internal object Fa {
    const val APP_NAME = "آورا"
    const val COPY = "کپی"
    const val COPIED = "کپی شد"
    const val SELECT = "انتخاب"
    const val SHARE = "اشتراک‌گذاری"
    const val SHARE_FAILED = "اشتراک‌گذاری ناموفق بود"

    // NetworkPolicy block reasons
    const val NET_BLOCK_METADATA = "این آدرس یک سرویس متادیتای ابری است و همیشه مسدود است"
    const val NET_BLOCK_SCHEME = "فقط آدرس‌های http/https مجازند"
    const val NET_BLOCK_LOCAL = "دسترسی به شبکه محلی خاموش است؛ از تنظیمات روشنش کن"
    const val NET_BLOCK_HTTP = "برای آدرس‌های عمومی فقط https مجاز است"
    const val NET_BLOCK_EMPTY = "آدرس خالی است"
    const val NET_BLOCK_MALFORMED = "آدرس نامعتبر است"
}
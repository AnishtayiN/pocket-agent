package com.anishtayin.pocketagent

import android.content.Context
import android.content.SharedPreferences

/** Internal AI provider config — deliberately NOT shown in the app UI.
 *  Primary: Pollinations (keyless) serving a real reasoning model
 *  (gpt-oss) that thinks natively and streams its reasoning — this is the
 *  brain. Fallback: APIsFreeLLM (keyless, reasoning mode on), used
 *  automatically only if the primary fails before answering (e.g. its
 *  daily anonymous cap), so a dead provider never kills the agent. */
object AiConfig {
    const val BASE_URL = "https://text.pollinations.ai/openai"
    const val MODEL = "openai"
    const val API_KEY = ""
    const val FALLBACK_BASE_URL = "https://api.apisfreellm.com/v1"
    const val FALLBACK_MODEL = "free-ai"
    const val FALLBACK_API_KEY = ""
}

/** User-facing settings: identity, appearance and voice. */
class Settings(context: Context) {
    private val prefs: SharedPreferences =
        context.getSharedPreferences("pocket_agent_settings", Context.MODE_PRIVATE)

    /** Secrets live in their own SharedPreferences file that is NOT in the
     *  backup allowlist (backup_rules.xml / full_backup_content.xml include
     *  only pocket_agent_settings.xml), so the user's API key never leaves
     *  the device through Google cloud backup or device-to-device transfer.
     *  Since v9.12.0 the value itself is encrypted at rest with the Android
     *  Keystore (AES-GCM, see SecretVault); a legacy plaintext value written
     *  by an older build decrypts transparently and migrates on next write. */
    private val secretPrefs: SharedPreferences =
        context.getSharedPreferences("pocket_agent_secrets", Context.MODE_PRIVATE)

    var agentName: String
        get() = prefs.getString("agent_name", DEFAULT_AGENT_NAME) ?: DEFAULT_AGENT_NAME
        set(value) = prefs.edit().putString("agent_name", value.trim()).apply()

    /** The user's own API key for the primary provider (Pollinations).
     *  Blank = free keyless mode. Stored in the non-backed-up secrets file,
     *  encrypted at rest with the Android Keystore (SecretVault); never
     *  logged, never shown outside the password field in the settings
     *  screen. */
    var userApiKey: String
        get() {
            val raw = secretPrefs.getString("user_api_key", "") ?: ""
            if (raw.isBlank()) return ""
            // "enc:..." → Keystore AES-GCM; a legacy plaintext value is
            // returned as-is and migrated to encrypted on the next write.
            return SecretVault.decrypt(raw) ?: ""
        }
        set(value) {
            secretPrefs.edit().putString("user_api_key", SecretVault.encrypt(value.trim())).apply()
        }

    init {
        // One-time migration: builds before v9.7.0 kept the key in the
        // backed-up pocket_agent_settings.xml. Move it into the secrets file
        // (now encrypted via SecretVault) and delete the old copy, so the
        // key stops being uploaded by cloud backup and the user does not
        // silently lose it on upgrade.
        val legacy = prefs.getString("user_api_key", null)
        if (!legacy.isNullOrBlank()) {
            if (secretPrefs.getString("user_api_key", "").isNullOrBlank()) {
                secretPrefs.edit().putString("user_api_key", SecretVault.encrypt(legacy.trim())).apply()
            }
            prefs.edit().remove("user_api_key").apply()
        }
    }

    /** "system" | "light" | "dark" */
    var themeMode: String
        get() = prefs.getString("theme_mode", "system") ?: "system"
        set(value) = prefs.edit().putString("theme_mode", value).apply()

    /** Read every finished answer aloud automatically (TTS). */
    var autoSpeak: Boolean
        get() = prefs.getBoolean("auto_speak", false)
        set(value) = prefs.edit().putBoolean("auto_speak", value).apply()

    /** Deep-thinking mode: native reasoning + research nudge + answer
     *  verification. Off = fast mode: the plain API answer, no extra passes. */
    var thinkingMode: Boolean
        get() = prefs.getBoolean("thinking_mode", true)
        set(value) = prefs.edit().putBoolean("thinking_mode", value).apply()

    /** Vega-style thinking level 0..4 (low → max), mapped onto the
     *  provider's reasoning_effort scale. Only used when thinkingMode is on. */
    var thinkLevel: Int
        get() = prefs.getInt("think_level", 2).coerceIn(0, 4)
        set(value) = prefs.edit().putInt("think_level", value.coerceIn(0, 4)).apply()

    /** Agent execution mode (Vega): "auto" runs tools without confirmation,
     *  "plan" presents a plan first and confirms sensitive actions,
     *  "accept" (default) asks before every sensitive action. */
    var execMode: String
        get() = prefs.getString("exec_mode", "accept") ?: "accept"
        set(value) = prefs.edit().putString("exec_mode", value).apply()

    /** Let the agent's web tools reach the user's own local network
     *  (LAN / loopback, plain HTTP). Cloud metadata stays blocked always. */
    var allowLocalNetwork: Boolean
        get() = prefs.getBoolean("allow_local_network", false)
        set(value) = prefs.edit().putBoolean("allow_local_network", value).apply()

    /** Sticky Key Router cursor: which of the user's API keys is active. */
    var keyCursor: Int
        get() = prefs.getInt("key_cursor", 0)
        set(value) = prefs.edit().putInt("key_cursor", value).apply()

    /** Optional custom OpenAI-compatible provider (v9.13.0): e.g. a
     *  Cloudflare Workers AI / LM Studio / OpenAI-compatible gateway the user
     *  runs or subscribes to. Blank defaults to the built-in keyless
     *  provider. Kept here (not the secrets file): a base URL is not a
     *  credential; the API key for it stays in userApiKey. */
    var providerBaseUrl: String
        get() = prefs.getString("provider_base_url", "") ?: ""
        set(value) = prefs.edit().putString("provider_base_url", value.trim()).apply()

    var providerModel: String
        get() = prefs.getString("provider_model", "") ?: ""
        set(value) = prefs.edit().putString("provider_model", value.trim()).apply()

    /** First-run onboarding shown once (v9.4). */
    var onboarded: Boolean
        get() = prefs.getBoolean("onboarded", false)
        set(value) = prefs.edit().putBoolean("onboarded", value).apply()

    companion object {
        const val DEFAULT_AGENT_NAME = "آورا"
    }
}

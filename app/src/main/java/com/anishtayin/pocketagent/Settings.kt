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
     *  It is still plaintext on disk (no keystore dependency), but it is no
     *  longer uploaded anywhere. */
    private val secretPrefs: SharedPreferences =
        context.getSharedPreferences("pocket_agent_secrets", Context.MODE_PRIVATE)

    var agentName: String
        get() = prefs.getString("agent_name", DEFAULT_AGENT_NAME) ?: DEFAULT_AGENT_NAME
        set(value) = prefs.edit().putString("agent_name", value.trim()).apply()

    /** The user's own API key for the primary provider (Pollinations).
     *  Blank = free keyless mode. Stored in the non-backed-up secrets file;
     *  never logged, never shown outside the password field in the settings
     *  screen. */
    var userApiKey: String
        get() = secretPrefs.getString("user_api_key", "") ?: ""
        set(value) = secretPrefs.edit().putString("user_api_key", value.trim()).apply()

    init {
        // One-time migration: builds before v9.7.0 kept the key in the
        // backed-up pocket_agent_settings.xml. Move it into the secrets file
        // and delete the old copy, so the key stops being uploaded by cloud
        // backup and the user does not silently lose it on upgrade.
        val legacy = prefs.getString("user_api_key", null)
        if (!legacy.isNullOrBlank()) {
            if (secretPrefs.getString("user_api_key", "").isNullOrBlank()) {
                secretPrefs.edit().putString("user_api_key", legacy.trim()).apply()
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

    /** First-run onboarding shown once (v9.4). */
    var onboarded: Boolean
        get() = prefs.getBoolean("onboarded", false)
        set(value) = prefs.edit().putBoolean("onboarded", value).apply()

    companion object {
        const val DEFAULT_AGENT_NAME = "آورا"
    }
}

package com.anishtayin.pocketagent

import java.util.Locale

/**
 * Key Router — ported from Vega-Agent (github.com/Vegxz/Vega-Agent,
 * AGPL-3.0). Rotates through the user's API keys when the active key hits a
 * rate limit (HTTP 429 / RPM / quota wording). Rotation is silent: the
 * request is retried immediately with the next key — even mid-task — without
 * showing the user an error. When every key has been tried, the original
 * error passes through to the normal retry/error path.
 *
 * Pure JVM (no Android deps) so unit tests can drive it directly.
 */
internal class KeyRouter(
    private val keys: List<String>,
    startIndex: Int,
    private val store: IndexStore?
) {
    /** Persistence hook for the sticky rotation cursor (backed by Settings). */
    internal interface IndexStore {
        fun get(): Int
        fun set(index: Int)
    }

    private var index: Int =
        if (keys.isEmpty()) 0 else ((startIndex % keys.size) + keys.size) % keys.size
    private var rotations: Int = 0

    fun size(): Int = keys.size

    fun currentIndex(): Int = index

    fun currentKey(): String = if (keys.isEmpty()) "" else keys[index]

    /** Advances to the next key; returns false once all keys were tried. */
    fun rotate(): Boolean {
        if (keys.size < 2 || rotations >= keys.size - 1) {
            return false
        }
        index = (index + 1) % keys.size
        rotations++
        store?.set(index)
        return true
    }

    companion object {
        /** Up to 50 keys, one per line (commas/semicolons also accepted). */
        fun parseKeys(raw: String): List<String> =
            raw.split('\n', ',', ';')
                .map { it.trim() }
                .filter { it.isNotBlank() }
                .distinct()
                .take(50)

        /**
         * Rate-limit detector: HTTP 429, or the usual RPM/quota phrasing
         * emitted by OpenAI/Anthropic/Gemini and the popular proxies.
         * A 4xx that is not 429 is the request's fault, not the key's.
         * Text matching runs against the SERVER's own detail only — never
         * against a formatted message carrying request ids.
         */
        fun isRateLimit(error: AiException?): Boolean {
            if (error == null) return false
            if (error.httpCode == 429) return true
            if (error.httpCode in 400..499) return false
            val detail = error.serverDetail
            if (detail.isEmpty()) return false
            val l = detail.lowercase(Locale.US)
            return l.contains("429") || l.contains("rate limit") ||
                l.contains("rate_limit") || l.contains("ratelimit") ||
                l.contains("rpm") || l.contains("quota") ||
                l.contains("too many requests") || l.contains("resource exhausted") ||
                l.contains("resource_exhausted")
        }
    }
}
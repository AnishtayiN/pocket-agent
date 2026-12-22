package com.anishtayin.pocketagent

import com.anishtayin.pocketagent.vega.Diff
import com.anishtayin.pocketagent.vega.MarkdownRenderer
import com.anishtayin.pocketagent.vega.NetworkPolicy
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

/**
 * Headless JVM tests for the v9.14.0 Vega ports: Key Router rotation and
 * rate-limit detection, the line diff / hunk narrowing, the SSRF network
 * policy, and the LaTeX→Unicode math converter. No android.* calls.
 */
class VegaPortTest {

    // ---------- KeyRouter ----------

    @Test
    fun parseKeys_splitsLinesCommasAndCapsAt50() {
        assertEquals(listOf("a", "b", "c"), KeyRouter.parseKeys("a\nb,c"))
        assertEquals(50, KeyRouter.parseKeys((1..60).joinToString("\n") { "k$it" }).size)
        assertEquals(emptyList<String>(), KeyRouter.parseKeys("  \n "))
        assertEquals(listOf("a"), KeyRouter.parseKeys("a\na"))
    }

    @Test
    fun rotate_advancesOncePerKeyThenStops() {
        val router = KeyRouter(listOf("k1", "k2", "k3"), 0, null)
        assertEquals("k1", router.currentKey())
        assertTrue(router.rotate())
        assertEquals("k2", router.currentKey())
        assertTrue(router.rotate())
        assertEquals("k3", router.currentKey())
        assertFalse(router.rotate())
    }

    @Test
    fun rotate_singleKeyNeverRotates() {
        val router = KeyRouter(listOf("only"), 0, null)
        assertFalse(router.rotate())
        assertEquals("only", router.currentKey())
    }

    @Test
    fun startIndex_wrapsNegativeCursor() {
        val router = KeyRouter(listOf("a", "b", "c"), -1, null)
        assertEquals("c", router.currentKey())
    }

    @Test
    fun isRateLimit_429AlwaysRotates() {
        assertTrue(KeyRouter.isRateLimit(AiException("slow down", 429)))
    }

    @Test
    fun isRateLimit_non429ClientErrorNeverRotates() {
        assertFalse(KeyRouter.isRateLimit(AiException("rate limit", 401)))
        assertFalse(KeyRouter.isRateLimit(AiException("quota", 400)))
    }

    @Test
    fun isRateLimit_matchesServerDetailOnly() {
        assertTrue(KeyRouter.isRateLimit(AiException("HTTP 500", 500, 0, "Resource exhausted")))
        assertFalse(KeyRouter.isRateLimit(AiException("request id 429abc", 500, 0, "")))
        assertFalse(KeyRouter.isRateLimit(null))
    }

    // ---------- Diff ----------

    @Test
    fun diff_rowsDetectAddRemoveAndContext() {
        val rows = Diff.rows(listOf("a", "b", "c"), listOf("a", "x", "c"))
        assertEquals(4, rows.size)
        assertEquals(0, rows[0].op)
        assertEquals(-1, rows[1].op)
        assertEquals(1, rows[2].op)
        assertEquals(0, rows[3].op)
    }

    @Test
    fun hunk_countsAndNarrows() {
        val before = (1..50).joinToString("\n") { "line$it" }
        val after = before.replace("line25", "changed25")
        val hunk = Diff.hunk(before, after)
        assertEquals(1, hunk.added)
        assertEquals(1, hunk.removed)
        assertTrue(hunk.clipped)
        assertTrue(hunk.before.length < before.length)
        assertTrue(hunk.before.contains("line25"))
    }

    @Test
    fun hunk_identicalIsEmpty() {
        assertTrue(Diff.hunk("same", "same").isEmpty())
    }

    @Test
    fun created_countsEveryLineAsAdded() {
        val hunk = Diff.created("a\nb\nc")
        assertEquals(3, hunk.added)
        assertEquals(0, hunk.removed)
    }

    // ---------- NetworkPolicy ----------

    private fun blocked(url: String): Boolean = try {
        NetworkPolicy.requireSafeHttps(url)
        false
    } catch (e: SecurityException) {
        true
    }

    @Test
    fun policy_publicHttpsPasses() {
        assertFalse(blocked("https://example.com/page"))
    }

    @Test
    fun policy_plainHttpToPublicIsBlocked() {
        assertTrue(blocked("http://example.com"))
    }

    @Test
    fun policy_localNamesAndLiteralIpsAreBlockedByDefault() {
        NetworkPolicy.allowLocalNetwork = false
        assertTrue(blocked("https://localhost/x"))
        assertTrue(blocked("https://127.0.0.1/x"))
        assertTrue(blocked("https://192.168.1.5/x"))
        assertTrue(blocked("https://10.0.0.2/x"))
        assertTrue(blocked("https://router.local/x"))
    }

    @Test
    fun policy_disguisedLoopbackLiteralsAreBlocked() {
        NetworkPolicy.allowLocalNetwork = false
        assertTrue(blocked("https://2130706433/x"))       // 127.0.0.1 decimal
        assertTrue(blocked("https://0x7f.0.0.1/x"))       // hex
        assertTrue(blocked("https://0177.0.0.1/x"))       // octal
        assertTrue(blocked("https://127.0.0.1./x"))       // trailing dot
        assertTrue(blocked("https://[::ffff:127.0.0.1]/x"))
    }

    @Test
    fun policy_metadataIsBlockedEvenWithLocalAccess() {
        NetworkPolicy.allowLocalNetwork = true
        try {
            assertTrue(blocked("https://169.254.169.254/latest/meta-data"))
            assertTrue(blocked("https://2852039166/"))    // same IP, decimal
            assertTrue(blocked("https://metadata.google.internal/"))
            assertFalse(blocked("https://192.168.1.5:8080/v1"))
            assertFalse(blocked("http://localhost:11434/v1"))
        } finally {
            NetworkPolicy.allowLocalNetwork = false
        }
    }

    @Test
    fun policy_credentialsAndBadSchemesAreBlocked() {
        assertTrue(blocked("https://user:pass@example.com/"))
        assertTrue(blocked("ftp://example.com/"))
        assertTrue(blocked("not a url"))
    }

    // ---------- LaTeX → Unicode ----------

    @Test
    fun latex_fractionSqrtScriptsAndGreek() {
        assertEquals("½", MarkdownRenderer.latexToUnicode("\\frac{1}{2}"))
        assertEquals("a⁄b", MarkdownRenderer.latexToUnicode("\\frac{a}{b}"))
        assertEquals("√(x)", MarkdownRenderer.latexToUnicode("\\sqrt{x}"))
        assertEquals("α²", MarkdownRenderer.latexToUnicode("\\alpha^2"))
        assertEquals("x₁", MarkdownRenderer.latexToUnicode("x_1"))
        assertEquals("≤", MarkdownRenderer.latexToUnicode("\\leq"))
        assertEquals("\\unknowncmd", MarkdownRenderer.latexToUnicode("\\unknowncmd"))
    }
}
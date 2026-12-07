package com.anishtayin.pocketagent

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Headless JVM tests for the pure logic extracted from [AgentViewModel]:
 * history trimming ([trimHistoryForApi]), the factual-question heuristic
 * ([looksFactualQuestion]), tool-call detail parsing ([toolDetail]) and
 * verification-verdict parsing ([parseVerifyVerdict]).
 *
 * No android.* imports and no ViewModel instance is needed: all four are
 * top-level functions. The agent loop, verification call and persistence
 * need an Application and are NOT covered here.
 */
class AgentLogicTest {

    private fun msg(role: String, content: String, attachmentNote: String? = null) =
        ChatMsg(role = role, content = content, attachmentNote = attachmentNote)

    // ---------- trimHistoryForApi ----------

    @Test
    fun trimHistory_emptyHistoryStaysEmpty() {
        assertEquals(emptyList<ChatMsg>(), trimHistoryForApi(emptyList()))
    }

    @Test
    fun trimHistory_shortHistoryIsKeptInOrder() {
        val history = listOf(
            msg("user", "سلام"),
            msg("assistant", "سلام! چطورم؟"),
            msg("user", "خوبم")
        )
        assertEquals(history, trimHistoryForApi(history))
    }

    @Test
    fun trimHistory_overBudgetDropsOldestAndKeepsNewest() {
        // Each message costs 100 chars + 64 framing = 164; budget 200 fits
        // only the newest one.
        val old = msg("user", "a".repeat(100))
        val new = msg("assistant", "b".repeat(100))
        assertEquals(listOf(new), trimHistoryForApi(listOf(old, new), budget = 200))
    }

    @Test
    fun trimHistory_singleOversizedMessageIsStillKept() {
        val huge = msg("user", "x".repeat(1000))
        assertEquals(listOf(huge), trimHistoryForApi(listOf(huge), budget = 100))
    }

    @Test
    fun trimHistory_attachmentNoteCountsTowardSize() {
        // Old message: 50 content + 100 note + 64 framing = 214; newest is
        // 10 + 64 = 74. Budget 200 keeps only the newest; without the note
        // the old one (114) would have fit in the remaining 126.
        val old = msg("user", "a".repeat(50), attachmentNote = "n".repeat(100))
        val new = msg("assistant", "b".repeat(10))
        assertEquals(listOf(new), trimHistoryForApi(listOf(old, new), budget = 200))
    }

    @Test
    fun trimHistory_defaultBudgetKeepsNewestFourOfFiveLongMessages() {
        // Each message costs 10_000 + 64 = 10_064 chars; the 42_000 budget
        // fits the newest four (40_256) but not a fifth (50_320).
        val history = (1..5).map { msg("user", "m$it " + "x".repeat(9997)) }
        val kept = trimHistoryForApi(history)
        assertEquals(4, kept.size)
        assertEquals(history.subList(1, 5), kept)
    }

    @Test
    fun trimHistory_budgetBoundaryIsInclusive() {
        // Two messages of 164 chars each cost exactly 328 together.
        val old = msg("user", "a".repeat(100))
        val new = msg("assistant", "b".repeat(100))
        assertEquals(listOf(old, new), trimHistoryForApi(listOf(old, new), budget = 328))
        assertEquals(listOf(new), trimHistoryForApi(listOf(old, new), budget = 327))
    }

    // ---------- looksFactualQuestion ----------

    @Test
    fun factualQuestion_questionMarkMakesItFactual() {
        assertTrue(looksFactualQuestion("پایتخت فرانسه چیست؟"))
    }

    @Test
    fun factualQuestion_priceQuestionIsFactual() {
        assertTrue(looksFactualQuestion("قیمت طلا امروز چقدر است؟"))
    }

    @Test
    fun factualQuestion_shortTextIsNotFactual() {
        assertFalse(looksFactualQuestion("سلام"))
    }

    @Test
    fun factualQuestion_codingRequestIsNotFactual() {
        assertFalse(looksFactualQuestion("یک کد پایتون بنویس"))
    }

    @Test
    fun factualQuestion_deviceQuestionIsNotFactual() {
        assertFalse(looksFactualQuestion("باتری گوشیم چنده؟"))
    }

    @Test
    fun factualQuestion_weatherQuestionIsNotFactual() {
        assertFalse(looksFactualQuestion("آب‌وهوای تهران چطوره؟"))
    }

    @Test
    fun factualQuestion_plainChatIsNotFactual() {
        assertFalse(looksFactualQuestion("سلام دوست من خوبی"))
    }

    @Test
    fun factualQuestion_questionWordIsMatchedAsSubstring() {
        // "چطوری" contains the question word "چطور", so the heuristic
        // fires even on small talk — current behaviour, pinned here.
        assertTrue(looksFactualQuestion("سلام چطوری"))
    }

    // ---------- toolDetail ----------

    @Test
    fun toolDetail_webSearchReturnsQuery() {
        assertEquals("تهران", toolDetail("web_search", """{"query":"تهران"}"""))
    }

    @Test
    fun toolDetail_webFetchReturnsUrl() {
        assertEquals(
            "https://example.com",
            toolDetail("web_fetch", """{"url":"https://example.com"}""")
        )
    }

    @Test
    fun toolDetail_invalidJsonReturnsNull() {
        assertNull(toolDetail("web_search", "not json{"))
    }

    @Test
    fun toolDetail_blankQueryReturnsNull() {
        assertNull(toolDetail("web_search", """{"query":"   "}"""))
    }

    @Test
    fun toolDetail_unknownToolReturnsNull() {
        assertNull(toolDetail("fly_to_moon", """{"query":"x"}"""))
    }

    @Test
    fun toolDetail_generateImageTruncatesPromptTo70Chars() {
        val detail = toolDetail("generate_image", """{"prompt":"${"a".repeat(100)}"}""")
        assertEquals(70, detail?.length)
    }

    @Test
    fun toolDetail_timerReturnsSeconds() {
        assertEquals("120 ثانیه", toolDetail("set_timer", """{"seconds":120}"""))
    }

    @Test
    fun toolDetail_timerWithZeroSecondsReturnsNull() {
        assertNull(toolDetail("set_timer", """{"seconds":0}"""))
    }

    @Test
    fun toolDetail_exchangeRateFormatsCurrencyPair() {
        assertEquals(
            "USD → EUR",
            toolDetail("get_exchange_rate", """{"from":"USD","to":"EUR"}""")
        )
    }

    @Test
    fun toolDetail_flashlightOnOff() {
        assertEquals("روشن", toolDetail("set_flashlight", """{"on":true}"""))
        assertEquals("خاموش", toolDetail("set_flashlight", """{"on":false}"""))
    }

    @Test
    fun toolDetail_alarmFormatsTimeWithLeadingZeros() {
        assertEquals("07:05", toolDetail("set_alarm", """{"hour":7,"minute":5}"""))
    }

    // ---------- parseVerifyVerdict ----------

    @Test
    fun verifyVerdict_nullVerdictPasses() {
        assertNull(parseVerifyVerdict(null))
    }

    @Test
    fun verifyVerdict_completeVerdictPasses() {
        assertNull(parseVerifyVerdict("کامل"))
    }

    @Test
    fun verifyVerdict_incompleteVerdictReturnsGaps() {
        assertEquals("منبع کم است", parseVerifyVerdict("ناقص: منبع کم است"))
    }

    @Test
    fun verifyVerdict_bareIncompleteVerdictReturnsDefaultMessage() {
        assertEquals(
            "پاسخ ناقص تشخیص داده شد؛ اطلاعات بیشتری لازم است",
            parseVerifyVerdict("ناقص")
        )
    }

    @Test
    fun verifyVerdict_incompleteWithBlankGapsReturnsDefaultMessage() {
        assertEquals(
            "پاسخ ناقص تشخیص داده شد؛ اطلاعات بیشتری لازم است",
            parseVerifyVerdict("ناقص: ")
        )
    }

    @Test
    fun verifyVerdict_otherVerdictPasses() {
        assertNull(parseVerifyVerdict("خوب است"))
    }
}

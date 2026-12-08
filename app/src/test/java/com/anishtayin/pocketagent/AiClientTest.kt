package com.anishtayin.pocketagent

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

/**
 * Headless JVM tests for [AiClient]'s pure logic: daily-cap detection,
 * retry/backoff delays, reply parsing, server-error parsing, and the
 * primary-request Authorization header (Finding 39).
 *
 * No android.* imports, no network: [AiClient] is constructed directly
 * (its OkHttpClient is plain JVM) and only its internal pure functions
 * are exercised. The network paths (chat/streamChat/plainChat) cannot run
 * headless and are NOT covered here; [buildPrimaryRequest] only builds
 * the OkHttp request, so it is covered without any network call.
 */
class AiClientTest {

    private val client = AiClient()

    private fun assertAiExceptionWithMessage(expectedMessage: String, block: () -> Unit) {
        try {
            block()
            fail("Expected AiException with message \"$expectedMessage\"")
        } catch (e: AiException) {
            assertEquals(expectedMessage, e.message)
        }
    }

    // ---------- AiException.dailyCapReached ----------

    @Test
    fun dailyCapReached_429WithDailyKeyword() {
        assertTrue(AiException("daily allowance exceeded", 429).dailyCapReached)
    }

    @Test
    fun dailyCapReached_keywordMatchIsCaseInsensitive() {
        assertTrue(AiException("DAILY Allowance Exceeded", 429).dailyCapReached)
    }

    @Test
    fun dailyCapReached_429WithPersianDailyKeyword() {
        assertTrue(AiException("سهمیه روزانه تمام شد", 429).dailyCapReached)
    }

    @Test
    fun dailyCapReached_429WithQuotaKeyword() {
        assertTrue(AiException("quota exceeded for today", 429).dailyCapReached)
    }

    @Test
    fun dailyCapReached_429WithUnrelatedMessageIsNotDailyCap() {
        assertFalse(AiException("too many requests, slow down", 429).dailyCapReached)
    }

    @Test
    fun dailyCapReached_429WithEmptyMessageIsNotDailyCap() {
        assertFalse(AiException("", 429).dailyCapReached)
    }

    @Test
    fun dailyCapReached_dailyKeywordWithNon429CodeIsNotDailyCap() {
        assertFalse(AiException("daily allowance exceeded", 503).dailyCapReached)
    }

    // ---------- retryWaitMs ----------

    @Test
    fun retryWaitMs_honorsRetryAfterOfOneSecond() {
        assertEquals(1000L, client.retryWaitMs(AiException("429", 429, 1), 1))
    }

    @Test
    fun retryWaitMs_honorsRetryAfterOfFiveSeconds() {
        assertEquals(5000L, client.retryWaitMs(AiException("429", 429, 5), 1))
    }

    @Test
    fun retryWaitMs_retryAfterOfTenSecondsIsCappedAtFive() {
        // 10 s is in range, so it is honored — but the 5 s cap still applies.
        assertEquals(5000L, client.retryWaitMs(AiException("429", 429, 10), 1))
    }

    @Test
    fun retryWaitMs_noRetryAfterFallsBackToTwoSecondsOnFirstTry() {
        assertEquals(2000L, client.retryWaitMs(AiException("429", 429, 0), 1))
    }

    @Test
    fun retryWaitMs_retryAfterAboveRangeFallsBackToBackoff() {
        assertEquals(2000L, client.retryWaitMs(AiException("429", 429, 11), 1))
    }

    @Test
    fun retryWaitMs_exponentialBackoffDoublesOnSecondTry() {
        assertEquals(4000L, client.retryWaitMs(AiException("429", 429, 0), 2))
    }

    @Test
    fun retryWaitMs_exponentialBackoffIsCappedAtFiveSeconds() {
        // Third try would be 8 s; the cap holds it at 5 s.
        assertEquals(5000L, client.retryWaitMs(AiException("429", 429, 0), 3))
    }

    // ---------- parseReply ----------

    @Test
    fun parseReply_contentOnlyReply() {
        val reply = client.parseReply("""{"choices":[{"message":{"role":"assistant","content":"سلام"}}]}""")
        assertEquals(AiReply("سلام", null, emptyList()), reply)
    }

    @Test
    fun parseReply_reasoningFieldIsKept() {
        val reply = client.parseReply(
            """{"choices":[{"message":{"content":"hi","reasoning":"step by step"}}]}"""
        )
        assertEquals("hi", reply.content)
        assertEquals("step by step", reply.reasoning)
    }

    @Test
    fun parseReply_reasoningContentFallsBackWhenNoReasoningField() {
        val reply = client.parseReply(
            """{"choices":[{"message":{"content":"hi","reasoning_content":"thinking aloud"}}]}"""
        )
        assertEquals("thinking aloud", reply.reasoning)
    }

    @Test
    fun parseReply_toolCallsAreParsed() {
        val reply = client.parseReply(
            """{"choices":[{"message":{"content":null,"tool_calls":[{"id":"call_abc","type":"function","function":{"name":"web_search","arguments":"{\"query\":\"تهران\"}"}}]}}]}"""
        )
        assertNull(reply.content)
        assertEquals(1, reply.toolCalls.size)
        assertEquals(
            ToolCall("call_abc", "web_search", """{"query":"تهران"}"""),
            reply.toolCalls[0]
        )
    }

    @Test
    fun parseReply_toolCallWithoutIdDefaultsToCallIndex() {
        val reply = client.parseReply(
            """{"choices":[{"message":{"tool_calls":[{"type":"function","function":{"name":"get_weather","arguments":"{}"}}]}}]}"""
        )
        assertEquals("call_0", reply.toolCalls[0].id)
    }

    @Test
    fun parseReply_toolCallWithoutArgumentsDefaultsToEmptyObject() {
        val reply = client.parseReply(
            """{"choices":[{"message":{"tool_calls":[{"id":"call_1","type":"function","function":{"name":"list_files"}}]}}]}"""
        )
        assertEquals("{}", reply.toolCalls[0].arguments)
    }

    @Test
    fun parseReply_blankContentBecomesNull() {
        val reply = client.parseReply("""{"choices":[{"message":{"content":"   "}}]}""")
        assertNull(reply.content)
    }

    @Test
    fun parseReply_errorObjectThrowsAiExceptionWithServerMessage() {
        assertAiExceptionWithMessage("provider exploded") {
            client.parseReply("""{"error":{"message":"provider exploded"}}""")
        }
    }

    @Test
    fun parseReply_malformedJsonThrowsAiException() {
        assertAiExceptionWithMessage("پاسخ نامعتبر از سرویس") {
            client.parseReply("this is not json")
        }
    }

    @Test
    fun parseReply_emptyChoicesThrowsAiException() {
        assertAiExceptionWithMessage("پاسخ خالی از سرویس") {
            client.parseReply("""{"choices":[]}""")
        }
    }

    @Test
    fun parseReply_missingChoicesThrowsAiException() {
        assertAiExceptionWithMessage("پاسخ خالی از سرویس") {
            client.parseReply("""{}""")
        }
    }

    // ---------- serverMessage ----------

    @Test
    fun serverMessage_objectErrorReturnsItsMessage() {
        assertEquals("boom", client.serverMessage("""{"error":{"message":"boom"}}"""))
    }

    @Test
    fun serverMessage_stringErrorReturnsTheString() {
        assertEquals("plain failure", client.serverMessage("""{"error":"plain failure"}"""))
    }

    @Test
    fun serverMessage_noErrorKeyReturnsNull() {
        assertNull(client.serverMessage("""{"choices":[]}"""))
    }

    @Test
    fun serverMessage_malformedJsonReturnsNull() {
        assertNull(client.serverMessage("not json"))
    }

    @Test
    fun serverMessage_blankErrorMessageReturnsNull() {
        assertNull(client.serverMessage("""{"error":{"message":"   "}}"""))
    }

    // ---------- buildPrimaryRequest: user API key (Finding 39) ----------

    @Test
    fun buildPrimaryRequest_withUserKey_setsBearerAuthorizationHeader() {
        val req = AiClient("user-key-1").buildPrimaryRequest("{}")
        assertEquals("Bearer user-key-1", req.header("Authorization"))
        assertEquals(
            "https://text.pollinations.ai/openai/chat/completions",
            req.url.toString()
        )
    }

    @Test
    fun buildPrimaryRequest_blankKey_sendsNoAuthorizationHeader() {
        val req = AiClient().buildPrimaryRequest("{}")
        assertNull(req.header("Authorization"))
    }

    @Test
    fun buildPrimaryRequest_whitespaceKey_sendsNoAuthorizationHeader() {
        val req = AiClient("   ").buildPrimaryRequest("{}")
        assertNull(req.header("Authorization"))
    }

    @Test
    fun buildPrimaryRequest_keyUpdatedAfterConstruction_takesEffect() {
        // The ViewModel refreshes the key on the live client (no restart):
        // a key set after construction must reach the very next request,
        // and clearing it must return to keyless mode.
        val live = AiClient()
        assertNull(live.buildPrimaryRequest("{}").header("Authorization"))
        live.userApiKey = "fresh-key"
        assertEquals("Bearer fresh-key", live.buildPrimaryRequest("{}").header("Authorization"))
        live.userApiKey = ""
        assertNull(live.buildPrimaryRequest("{}").header("Authorization"))
    }
}

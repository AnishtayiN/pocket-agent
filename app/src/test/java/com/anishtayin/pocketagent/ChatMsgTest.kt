package com.anishtayin.pocketagent

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Headless JVM tests for [ChatMsg]'s JSON persistence (the history file):
 * round-trip fidelity, list order, and the lenient parsing of damaged or
 * partial history.
 *
 * No android.* imports: [ChatMsg] is a pure data class over org.json.
 */
class ChatMsgTest {

    private fun fullMessage() = ChatMsg(
        role = "assistant",
        content = "سلام، چطورم؟",
        imagePath = "/tmp/img.jpg",
        toolLabel = "جستجو در وب",
        toolName = "web_search",
        toolDetail = "تهران",
        toolDone = true,
        attachmentNote = "متن OCR",
        filePath = "/tmp/note.txt",
        sources = "https://example.com",
        reasoning = "فکر کردن",
        time = 1234567890L
    )

    @Test
    fun jsonRoundTrip_preservesAllFields() {
        val original = fullMessage()
        assertEquals(original, ChatMsg.fromJson(original.toJson()))
    }

    @Test
    fun jsonListRoundTrip_preservesOrderAndCount() {
        val original = listOf(
            ChatMsg(role = "user", content = "one", time = 1L),
            ChatMsg(role = "assistant", content = "two", time = 2L),
            ChatMsg(role = "user", content = "three", time = 3L)
        )
        val restored = ChatMsg.listFromJson(ChatMsg.listToJson(original))
        assertEquals(original, restored)
    }

    @Test
    fun listFromJson_invalidTextReturnsEmptyList() {
        assertEquals(emptyList<ChatMsg>(), ChatMsg.listFromJson("not-json"))
        assertEquals(emptyList<ChatMsg>(), ChatMsg.listFromJson(""))
    }

    @Test
    fun fromJson_defaultsForMissingFields() {
        val parsed = ChatMsg.fromJson(JSONObject())
        assertEquals("assistant", parsed.role)
        assertEquals("", parsed.content)
        assertEquals(0L, parsed.time)
        assertFalse(parsed.toolDone)
        assertNull(parsed.imagePath)
    }

    @Test
    fun fromJson_blankOptionalFieldsBecomeNull() {
        val parsed = ChatMsg.fromJson(
            JSONObject().apply {
                put("role", "user")
                put("content", "hi")
                put("imagePath", "")
                put("sources", "   ")
            }
        )
        assertNull(parsed.imagePath)
        assertNull(parsed.sources)
    }

    @Test
    fun toJson_omitsNullOptionalsButAlwaysWritesToolDone() {
        val json = ChatMsg(role = "user", content = "hi").toJson()
        assertFalse(json.has("imagePath"))
        assertFalse(json.has("toolLabel"))
        assertTrue(json.has("toolDone"))
        assertFalse(json.getBoolean("toolDone"))
    }
}

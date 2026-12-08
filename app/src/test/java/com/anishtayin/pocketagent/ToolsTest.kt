package com.anishtayin.pocketagent

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Headless JVM tests for [ToolExecutor]'s pure logic: the Persian tool
 * labels, the OpenAI tool specs sent with every chat request, the HTML →
 * text extraction used by the web-fetch fallback, and plan validation.
 *
 * No android.* imports and no [ToolExecutor] instance is needed: [label]
 * and [specs] are companion functions, [htmlToText] and [acknowledgePlan]
 * are top-level functions. The device/network tools themselves need a
 * Context and are NOT covered here.
 */
class ToolsTest {

    private fun specByName(name: String): JSONObject {
        val specs = ToolExecutor.specs()
        for (i in 0 until specs.length()) {
            val fn = specs.getJSONObject(i).getJSONObject("function")
            if (fn.getString("name") == name) return fn
        }
        throw AssertionError("No spec for tool $name")
    }

    private fun JSONArray.toStringList(): List<String> =
        (0 until length()).map { getString(it) }

    private fun specNames(): List<String> {
        val specs = ToolExecutor.specs()
        return (0 until specs.length()).map {
            specs.getJSONObject(it).getJSONObject("function").getString("name")
        }
    }

    // ---------- label ----------

    @Test
    fun label_knownToolHasPersianLabel() {
        assertEquals("جستجو در وب", ToolExecutor.label("web_search"))
    }

    @Test
    fun label_unknownToolReturnsItsOwnName() {
        assertEquals("fly_to_moon", ToolExecutor.label("fly_to_moon"))
    }

    @Test
    fun label_everySpecHasAPersianLabelDifferentFromItsName() {
        for (name in specNames()) {
            val label = ToolExecutor.label(name)
            assertTrue("tool $name has no Persian label", label.isNotBlank() && label != name)
        }
    }

    // ---------- specs ----------

    @Test
    fun specs_hasThirtySevenTools() {
        assertEquals(37, ToolExecutor.specs().length())
    }

    @Test
    fun specs_everyEntryIsAWellFormedFunctionDefinition() {
        val specs = ToolExecutor.specs()
        for (i in 0 until specs.length()) {
            val entry = specs.getJSONObject(i)
            assertEquals("function", entry.getString("type"))
            val fn = entry.getJSONObject("function")
            assertTrue("spec #$i has a blank name", fn.getString("name").isNotBlank())
            val params = fn.getJSONObject("parameters")
            assertEquals("object", params.getString("type"))
            assertTrue(params.has("properties"))
            assertTrue(params.has("required"))
        }
    }

    @Test
    fun specs_toolNamesAreUnique() {
        val names = specNames()
        assertEquals(names.size, names.toSet().size)
    }

    @Test
    fun specs_everyRequiredParamIsDeclaredInProperties() {
        val specs = ToolExecutor.specs()
        for (i in 0 until specs.length()) {
            val fn = specs.getJSONObject(i).getJSONObject("function")
            val params = fn.getJSONObject("parameters")
            val properties = params.getJSONObject("properties")
            for (required in params.getJSONArray("required").toStringList()) {
                assertTrue(
                    "required param '$required' of '${fn.getString("name")}' is not declared",
                    properties.has(required)
                )
            }
        }
    }

    @Test
    fun specs_spotCheckRequiredParams() {
        assertEquals(
            listOf("query"),
            specByName("web_search").getJSONObject("parameters")
                .getJSONArray("required").toStringList()
        )
        assertEquals(
            listOf("seconds"),
            specByName("set_timer").getJSONObject("parameters")
                .getJSONArray("required").toStringList()
        )
        assertEquals(
            listOf("from", "to"),
            specByName("get_exchange_rate").getJSONObject("parameters")
                .getJSONArray("required").toStringList()
        )
    }

    // ---------- htmlToText ----------

    @Test
    fun htmlToText_stripsScriptAndStyleBlocks() {
        val html = "<script>var x = 1;</script><style>.a{color:red}</style><p>Hello</p>"
        assertEquals("Hello", htmlToText(html))
    }

    @Test
    fun htmlToText_convertsBrToNewline() {
        assertEquals("a\nb\nc", htmlToText("a<br>b<br/>c"))
    }

    @Test
    fun htmlToText_convertsBlockCloseTagsToNewline() {
        // Pinned pre-existing behaviour: the opening <p> of the second
        // paragraph is stripped to a space (tag-strip runs after the
        // block-close → newline pass), so the result is "one\n two".
        assertEquals("one\n two", htmlToText("<p>one</p><p>two</p>"))
    }

    @Test
    fun htmlToText_stripsRemainingTags() {
        val html = "<div><b>bold</b> and <a href=\"https://x\">link</a></div>"
        assertEquals("bold and link", htmlToText(html))
    }

    @Test
    fun htmlToText_decodesEntitiesAfterStrippingTags() {
        val html = "a &amp; b &lt;tag&gt; &quot;q&quot; &#39;x&#39; &nbsp; end"
        assertEquals("a & b <tag> \"q\" 'x' end", htmlToText(html))
    }

    @Test
    fun htmlToText_collapsesThreeOrMoreNewlinesToTwo() {
        assertEquals("a\n\nb", htmlToText("a<br><br><br>b"))
    }

    @Test
    fun htmlToText_trimsWhitespaceAndCollapsesSpaces() {
        assertEquals("hello world", htmlToText("   hello    world   "))
    }

    // ---------- acknowledgePlan ----------

    @Test
    fun acknowledgePlan_blankPlanIsEmpty() {
        assertEquals("پلن خالی است", acknowledgePlan(""))
        assertEquals("پلن خالی است", acknowledgePlan("  \n \n "))
    }

    @Test
    fun acknowledgePlan_countsNonBlankSteps() {
        assertEquals(
            "پلن 3 مرحله‌ای به کاربر نشان داده شد. بعد از هر مرحله، وضعیت را با update_plan به‌روز کن.",
            acknowledgePlan("[x] جستجو\n[~] خواندن\n[ ] نوشتن")
        )
    }

    @Test
    fun acknowledgePlan_blankLinesAreIgnored() {
        assertTrue(acknowledgePlan("step one\n\n\nstep two\n").contains("2 مرحله‌ای"))
    }
}

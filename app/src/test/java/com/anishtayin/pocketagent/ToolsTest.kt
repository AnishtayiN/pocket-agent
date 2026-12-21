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
    fun specs_hasFortyFiveTools() {
        assertEquals(45, ToolExecutor.specs().length())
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

    // ---------- calculateExpression (v9.6.0) ----------

    @Test
    fun calculate_basicArithmetic() {
        assertEquals("نتیجه: 2+3*4 = 14", calculateExpression("2+3*4"))
        assertEquals("نتیجه: (1250*3 + 400)/2 = 2075", calculateExpression("(1250*3 + 400)/2"))
    }

    @Test
    fun calculate_powerIsRightAssociativeAndUnaryMinusBindsLooser() {
        assertEquals("نتیجه: 2^3^2 = 512", calculateExpression("2^3^2"))
        assertEquals("نتیجه: -2^2 = -4", calculateExpression("-2^2"))
        assertEquals("نتیجه: 2^-3 = 0.125", calculateExpression("2^-3"))
    }

    @Test
    fun calculate_functionsAndConstants() {
        assertEquals("نتیجه: sqrt(16) = 4", calculateExpression("sqrt(16)"))
        assertEquals("نتیجه: max(3, 7, 2) = 7", calculateExpression("max(3, 7, 2)"))
        assertEquals("نتیجه: round(pi*100) = 314", calculateExpression("round(pi*100)"))
        assertEquals("نتیجه: abs(-5) + ln(e) = 6", calculateExpression("abs(-5) + ln(e)"))
    }

    @Test
    fun calculate_floatingPointIsRoundedTo12SignificantDigits() {
        assertEquals("نتیجه: 0.1+0.2 = 0.3", calculateExpression("0.1+0.2"))
    }

    @Test
    fun calculate_persianErrors() {
        assertEquals("خطا: عبارت خالی است", calculateExpression("   "))
        assertEquals("خطا: تقسیم بر صفر", calculateExpression("1/0"))
        assertEquals("خطا: ریشهٔ عدد منفی تعریف نشده است", calculateExpression("sqrt(-1)"))
        assertEquals("خطا: پرانتز بستهٔ «)» پیدا نشد", calculateExpression("(2+3"))
        assertEquals("خطا: شناسهٔ ناشناخته «foo»", calculateExpression("foo"))
        assertTrue(calculateExpression("2+2; drop").startsWith("خطا: نویسهٔ غیرمجاز"))
        assertTrue(calculateExpression("x".repeat(501)).startsWith("خطا: عبارت بیش از اندازه بلند"))
    }

    @Test
    fun calculate_noCodeExecutionPossible() {
        // شبیه eval نیست: فراخوانی تابعِ ناشناخته و الحاق رشته رد می‌شود
        assertTrue(calculateExpression("exec(1)").startsWith("خطا: شناسهٔ ناشناخته"))
        assertTrue(calculateExpression("\"a\"+\"b\"").startsWith("خطا: نویسهٔ غیرمجاز"))
    }

    // ---------- convertUnit (v9.6.0) ----------

    @Test
    fun convert_lengthAndMass() {
        assertEquals("تبدیل واحد: 1 km = 1000 m", convertUnit(1.0, "km", "m"))
        assertEquals("تبدیل واحد: 1 mi = 1.609344 km", convertUnit(1.0, "mi", "km"))
        assertEquals("تبدیل واحد: 2.5 kg = 2500 g", convertUnit(2.5, "kg", "g"))
    }

    @Test
    fun convert_temperature() {
        assertEquals("تبدیل واحد: 100 c = 212 f", convertUnit(100.0, "c", "f"))
        assertEquals("تبدیل واحد: 0 c = 273.15 k", convertUnit(0.0, "c", "k"))
        assertEquals("تبدیل واحد: -40 f = -40 c", convertUnit(-40.0, "f", "c"))
    }

    @Test
    fun convert_persianAliases() {
        assertEquals("تبدیل واحد: 5 km = 5000 m", convertUnit(5.0, "کیلومتر", "متر"))
        assertEquals("تبدیل واحد: 1 kg = 1000 g", convertUnit(1.0, "کیلوگرم", "گرم"))
    }

    @Test
    fun convert_dataUnitsAreDecimal() {
        assertEquals("تبدیل واحد: 1 gb = 1000 mb", convertUnit(1.0, "gb", "mb"))
    }

    @Test
    fun convert_persianErrors() {
        assertEquals("خطا: value باید عدد باشد", convertUnit(Double.NaN, "m", "km"))
        assertEquals("خطا: واحد ناشناخته «parsec»", convertUnit(1.0, "parsec", "m"))
        assertTrue(convertUnit(1.0, "kg", "m").startsWith("خطا: واحدها هم‌جنس نیستند"))
    }

    // ---------- crypto helpers (v9.6.0) ----------

    @Test
    fun crypto_symbolMapHasCommonCoins() {
        assertEquals("bitcoin", ToolExecutor.CRYPTO_IDS["btc"])
        assertEquals("ethereum", ToolExecutor.CRYPTO_IDS["eth"])
        assertEquals("the-open-network", ToolExecutor.CRYPTO_IDS["ton"])
    }

    @Test
    fun crypto_priceFormatting() {
        assertEquals("67,432.10", formatCryptoPrice(67432.1))
        assertEquals("0.00001234", formatCryptoPrice(0.00001234))
    }

    @Test
    fun label_newToolsHavePersianLabels() {
        assertEquals("ماشین‌حساب", ToolExecutor.label("calculate"))
        assertEquals("تبدیل واحد", ToolExecutor.label("unit_convert"))
        assertEquals("قیمت رمزارز", ToolExecutor.label("get_crypto_price"))
    }

    @Test
    fun specs_newToolsRequireTheirCoreParams() {
        assertEquals(
            listOf("expression"),
            specByName("calculate").getJSONObject("parameters")
                .getJSONArray("required").toStringList()
        )
        assertEquals(
            listOf("value", "from", "to"),
            specByName("unit_convert").getJSONObject("parameters")
                .getJSONArray("required").toStringList()
        )
        assertEquals(
            listOf("coin"),
            specByName("get_crypto_price").getJSONObject("parameters")
                .getJSONArray("required").toStringList()
        )
    }
}

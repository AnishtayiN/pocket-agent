package com.anishtayin.pocketagent

import android.app.ActivityManager
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.BatteryManager
import android.os.Build
import android.os.Environment
import android.os.StatFs
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.AlarmClock
import android.provider.CalendarContract
import com.anishtayin.pocketagent.vega.Diff
import com.anishtayin.pocketagent.vega.NetworkPolicy
import com.chaquo.python.Python
import com.chaquo.python.android.AndroidPlatform
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.math.BigDecimal
import java.math.MathContext
import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.TimeUnit
import kotlin.math.abs
import kotlin.math.acos
import kotlin.math.asin
import kotlin.math.atan
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.floor
import kotlin.math.ln
import kotlin.math.log10
import kotlin.math.log2
import kotlin.math.pow
import kotlin.math.round
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.math.tan

data class ToolOutcome(
    val text: String,
    val imagePath: String? = null,
    val sources: List<String> = emptyList(),
    // Vega-style change preview: narrowed before/after of a file write/edit,
    // rendered as a unified diff card in the chat.
    val diffBefore: String? = null,
    val diffAfter: String? = null,
    val diffAllNew: Boolean = false
)

/** The agent's hands: device info & controls (flashlight, vibration,
 *  clipboard, network), web (Keenable, keyless), weather (wttr.in, keyless),
 *  image generation (Pollinations, keyless), alarms/timer/calendar, opening
 *  links & sharing, a speaking voice, a private file workspace, planning,
 *  and long-term memory about the user. */
class ToolExecutor(
    private val context: Context,
    private val memory: MemoryStore,
    private val voice: Voice,
    private val skills: SkillsStore
) {

    private val http = OkHttpClient.Builder()
        .connectTimeout(30, TimeUnit.SECONDS)
        .readTimeout(90, TimeUnit.SECONDS)
        .writeTimeout(60, TimeUnit.SECONDS)
        .build()

    private val workspace: File by lazy {
        File(context.filesDir, "workspace").apply { mkdirs() }
    }

    suspend fun execute(name: String, argumentsJson: String): ToolOutcome {
        val args = try {
            JSONObject(argumentsJson.ifBlank { "{}" })
        } catch (e: Exception) {
            JSONObject()
        }
        return try {
            when (name) {
                "get_battery_info" -> ToolOutcome(batteryInfo())
                "get_device_info" -> ToolOutcome(deviceInfo())
                "get_current_time" -> ToolOutcome(currentTime())
                "web_search" -> webSearch(args.getString("query"))
                "web_fetch" -> ToolOutcome(webFetch(args.getString("url")))
                "web_research" -> webResearch(args.getString("query"))
                "generate_image" -> generateImage(args.getString("prompt"))
                "write_file" -> writeFile(args.getString("name"), args.getString("content"))
                "edit_file" -> editFile(
                    args.getString("name"),
                    args.getString("old_string"),
                    args.getString("new_string")
                )
                "read_file" -> ToolOutcome(readFile(args.getString("name")))
                "list_files" -> ToolOutcome(listFiles())
                "save_memory" -> ToolOutcome(saveMemory(args.getString("fact")))
                "read_memory" -> ToolOutcome(readMemory())
                "delete_memory" -> ToolOutcome(deleteMemory(args.getString("text")))
                "process_file" -> ToolOutcome(processFile(args.getString("name")))
                "run_python" -> ToolOutcome(runPython(args.getString("code")))
                "run_python_file" -> ToolOutcome(runPythonFile(args.getString("name")))
                "get_weather" -> getWeather(args.getString("city"))
                "set_timer" -> ToolOutcome(setTimer(args.getInt("seconds"), args.optString("label")))
                "set_alarm" -> ToolOutcome(setAlarm(args.getInt("hour"), args.getInt("minute"), args.optString("message")))
                "add_calendar_event" -> ToolOutcome(
                    addCalendarEvent(
                        args.getString("title"),
                        args.optString("description"),
                        args.optInt("in_minutes", 60),
                        args.optInt("duration_minutes", 60)
                    )
                )
                "open_url" -> ToolOutcome(openUrl(args.getString("url")))
                "share_text" -> ToolOutcome(shareText(args.getString("text")))
                "speak" -> ToolOutcome(speak(args.getString("text")))
                "set_flashlight" -> ToolOutcome(setFlashlight(args.getBoolean("on")))
                "vibrate" -> ToolOutcome(vibrate(args.optInt("milliseconds", 300)))
                "get_network_info" -> ToolOutcome(networkInfo())
                "clipboard_read" -> clipboardRead()
                "clipboard_write" -> clipboardWrite(args.getString("text"))
                "update_plan" -> ToolOutcome(acknowledgePlan(args.getString("plan")))
                "create_qr" -> createQr(args.getString("text"))
                "get_exchange_rate" -> getExchangeRate(
                    args.optDouble("amount", 1.0),
                    args.getString("from"),
                    args.getString("to")
                )
                "wikipedia_summary" -> wikipediaSummary(
                    args.getString("title"),
                    args.optString("lang", "fa")
                )
                "open_dialer" -> ToolOutcome(openDialer(args.getString("number")))
                "compose_sms" -> ToolOutcome(composeSms(args.getString("number"), args.optString("text")))
                "compose_email" -> ToolOutcome(
                    composeEmail(args.getString("to"), args.optString("subject"), args.optString("body"))
                )
                "open_maps" -> ToolOutcome(openMaps(args.getString("query")))
                "company_reviews" -> companyReviews(args.getString("query"))
                "calculate" -> ToolOutcome(calculateExpression(args.optString("expression")))
                "unit_convert" -> ToolOutcome(convertUnit(args.optDouble("value", Double.NaN), args.optString("from"), args.optString("to")))
                "get_crypto_price" -> cryptoPrice(args.getString("coin"))
                "create_skill" -> ToolOutcome(
                    createSkill(
                        args.optString("name"),
                        args.optString("description"),
                        args.optString("steps"),
                        args.optString("triggers")
                    )
                )
                "list_skills" -> ToolOutcome(listSkills())
                "get_skill" -> ToolOutcome(getSkill(args.optString("name")))
                "forget_skill" -> ToolOutcome(forgetSkill(args.optString("name")))
                "search_conversations" -> ToolOutcome(searchConversations(args.optString("query")))
                else -> ToolOutcome("ابزار ناشناخته: $name")
            }
        } catch (e: Exception) {
            val raw = e.message ?: "نامشخص"
            // Missing/invalid arguments arrive as JSONException with an
            // English message; translate the common case so the model can
            // understand and fix its own call.
            val msg = if (raw.startsWith("No value for ")) {
                "پارامتر لازم داده نشد: " + raw.removePrefix("No value for ")
            } else raw
            ToolOutcome("خطا در اجرای ابزار $name: $msg")
        }
    }

    // ---------- device ----------

    private fun batteryInfo(): String {
        val intent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
            ?: return "اطلاعات باتری در دسترس نیست"
        val level = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
        val scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, 100)
        val pct = if (level >= 0) level * 100 / scale else -1
        val status = intent.getIntExtra(BatteryManager.EXTRA_STATUS, -1)
        val statusText = when (status) {
            BatteryManager.BATTERY_STATUS_CHARGING -> "در حال شارژ"
            BatteryManager.BATTERY_STATUS_FULL -> "کامل (۱۰۰٪)"
            BatteryManager.BATTERY_STATUS_DISCHARGING -> "در حال تخلیه (شارژ نیست)"
            BatteryManager.BATTERY_STATUS_NOT_CHARGING -> "به شارژر وصل است ولی شارژ نمی‌شود"
            else -> "نامشخص"
        }
        val tempC = intent.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, -1) / 10.0
        val voltageMv = intent.getIntExtra(BatteryManager.EXTRA_VOLTAGE, -1)
        val health = when (intent.getIntExtra(BatteryManager.EXTRA_HEALTH, -1)) {
            BatteryManager.BATTERY_HEALTH_GOOD -> "خوب"
            BatteryManager.BATTERY_HEALTH_OVERHEAT -> "داغ کرده"
            BatteryManager.BATTERY_HEALTH_DEAD -> "خراب"
            BatteryManager.BATTERY_HEALTH_OVER_VOLTAGE -> "ولتاژ بالا"
            BatteryManager.BATTERY_HEALTH_COLD -> "سرد"
            else -> "نامشخص"
        }
        return "درصد شارژ: $pct٪\nوضعیت: $statusText\nدمای باتری: $tempC درجه سانتی‌گراد\nولتاژ: $voltageMv میلی‌ولت\nسلامت باتری: $health"
    }

    private fun deviceInfo(): String {
        val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val mem = ActivityManager.MemoryInfo()
        am.getMemoryInfo(mem)
        val stat = StatFs(Environment.getDataDirectory().path)
        val totalGb = stat.totalBytes / (1024.0 * 1024 * 1024)
        val freeGb = stat.availableBytes / (1024.0 * 1024 * 1024)
        val totalRamGb = mem.totalMem / (1024.0 * 1024 * 1024)
        return buildString {
            appendLine("سازنده: ${Build.MANUFACTURER}")
            appendLine("مدل: ${Build.MODEL}")
            appendLine("اندروید: ${Build.VERSION.RELEASE} (SDK ${Build.VERSION.SDK_INT})")
            appendLine("رم کل: ${"%.1f".format(totalRamGb)} گیگابایت")
            append("حافظه داخلی: ${"%.1f".format(freeGb)} از ${"%.1f".format(totalGb)} گیگابایت آزاد")
        }
    }

    private fun currentTime(): String {
        val now = Date()
        val fa = SimpleDateFormat("EEEE d MMMM yyyy، ساعت HH:mm", Locale("fa", "IR")).format(now)
        val en = SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(now)
        return "زمان فعلی: $fa\n($en)"
    }

    // ---------- web (Keenable public, keyless) ----------

    private data class SearchHit(
        val title: String,
        val url: String,
        val snippet: String,
        val date: String
    )

    /** Search with automatic provider fallback: Keenable first, then the
     *  keyless FreeSerp global index if Keenable fails or returns nothing. */
    private suspend fun searchRaw(query: String, maxResults: Int): List<SearchHit> {
        val primary = try {
            keenableSearch(query, maxResults)
        } catch (e: Exception) {
            emptyList()
        }
        if (primary.isNotEmpty()) return primary
        return try {
            freeSerpSearch(query, maxResults)
        } catch (e: Exception) {
            emptyList()
        }
    }

    private suspend fun freeSerpSearch(query: String, maxResults: Int): List<SearchHit> =
        withContext(Dispatchers.IO) {
            val encoded = URLEncoder.encode(query, "UTF-8")
            val req = Request.Builder()
                .url("https://freeserp.ai/api.php?index=web&q=$encoded&size=${maxResults.coerceIn(1, 100)}")
                .build()
            http.newCall(req).execute().use { resp ->
                val text = resp.body?.string() ?: ""
                if (!resp.isSuccessful) return@withContext emptyList()
                val root = JSONObject(text)
                val results = root.optJSONArray("results") ?: return@withContext emptyList()
                val hits = mutableListOf<SearchHit>()
                for (i in 0 until results.length()) {
                    val r = results.getJSONObject(i)
                    val url = r.optString("url")
                    if (url.isBlank()) continue
                    val date = sequenceOf("published_at", "crawled_at")
                        .map { r.optString(it) }
                        .firstOrNull { it.isNotBlank() && it != "null" } ?: ""
                    hits.add(
                        SearchHit(
                            title = r.optString("title"),
                            url = url,
                            snippet = r.optString("snippet"),
                            date = date
                        )
                    )
                }
                hits
            }
        }

    private suspend fun keenableSearch(query: String, maxResults: Int): List<SearchHit> =
        withContext(Dispatchers.IO) {
            val body = JSONObject().apply {
                put("query", query)
                put("max_results", maxResults)
            }.toString()
            val req = Request.Builder()
                .url("https://api.keenable.ai/v1/search/public")
                .header("Content-Type", "application/json")
                .header("X-Keenable-Title", "Aura")
                .post(body.toRequestBody("application/json".toMediaType()))
                .build()
            http.newCall(req).execute().use { resp ->
                val text = resp.body?.string() ?: ""
                if (!resp.isSuccessful) return@withContext emptyList()
                val root = JSONObject(text)
                val results = root.optJSONArray("results") ?: return@withContext emptyList()
                val hits = mutableListOf<SearchHit>()
                for (i in 0 until results.length()) {
                    val r = results.getJSONObject(i)
                    val url = r.optString("url")
                    if (url.isBlank()) continue
                    val date = sequenceOf("published_at", "publishedAt", "published_date", "date")
                        .map { r.optString(it) }
                        .firstOrNull { it.isNotBlank() } ?: ""
                    hits.add(
                        SearchHit(
                            title = r.optString("title"),
                            url = url,
                            snippet = r.optString("snippet")
                                .ifBlank { r.optString("description") },
                            date = date
                        )
                    )
                }
                hits
            }
        }

    private suspend fun fetchRaw(url: String): Pair<String, String>? =
        withContext(Dispatchers.IO) {
            val body = JSONObject().apply {
                put("urls", JSONArray().put(url))
            }.toString()
            val req = Request.Builder()
                .url("https://api.keenable.ai/v1/fetch/public")
                .header("Content-Type", "application/json")
                .header("X-Keenable-Title", "Aura")
                .post(body.toRequestBody("application/json".toMediaType()))
                .build()
            http.newCall(req).execute().use { resp ->
                val text = resp.body?.string() ?: ""
                if (!resp.isSuccessful) return@withContext null
                val root = JSONObject(text)
                val results = root.optJSONArray("results") ?: return@withContext null
                if (results.length() == 0) return@withContext null
                val r = results.getJSONObject(0)
                Pair(r.optString("title"), r.optString("content"))
            }
        }

    private suspend fun webSearch(query: String): ToolOutcome {
        val hits = searchRaw(query, 8)
        if (hits.isEmpty()) return ToolOutcome("نتیجه‌ای پیدا نشد یا جستجو ناموفق بود")
        val sb = StringBuilder("نتایج جستجو برای «$query»:\n")
        hits.forEachIndexed { i, h ->
            sb.appendLine()
            sb.appendLine("${i + 1}. ${h.title}")
            sb.appendLine(h.url)
            if (h.date.isNotBlank()) sb.appendLine("تاریخ: ${h.date}")
            if (h.snippet.isNotBlank()) sb.appendLine(h.snippet.take(600))
        }
        return ToolOutcome(
            text = sb.toString().take(9000),
            sources = hits.map { it.url }
        )
    }

    private suspend fun webFetch(url: String): String {
        try {
            NetworkPolicy.requireSafeHttps(url)
        } catch (e: SecurityException) {
            return "آدرس مسدود شد: ${e.message}"
        }
        val fetched = try {
            fetchRaw(url)
        } catch (e: Exception) {
            null
        }
        if (fetched != null && fetched.second.isNotBlank()) {
            return "عنوان: ${fetched.first}\n\n${fetched.second}".take(12000)
        }
        // The extraction service failed or returned nothing: read the page
        // directly so a dead service never kills the tool.
        return directFetch(url) ?: "خواندن صفحه ناموفق بود"
    }

    /** Direct HTTP read of a page with HTML stripped to plain text — the
     *  fallback path for [webFetch]. */
    private suspend fun directFetch(url: String): String? = withContext(Dispatchers.IO) {
        val clean = url.trim()
        if (!clean.startsWith("http://") && !clean.startsWith("https://")) {
            return@withContext null
        }
        try {
            val req = Request.Builder()
                .url(clean)
                .header("User-Agent", "Mozilla/5.0 (Linux; Android 14) Aura/9.2")
                .build()
            http.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return@withContext null
                val body = resp.body?.string() ?: return@withContext null
                val text = htmlToText(body)
                if (text.length < 80) return@withContext null
                "عنوان: ${resp.request.url.host}\n\n(مستقیم از وب خوانده شد)\n$text".take(12000)
            }
        } catch (e: Exception) {
            null
        }
    }

    /** Deep research in ONE call: search wide, then actually read the top
     *  pages and return their combined content with sources — this is what
     *  makes answers complete instead of snippet-thin. */
    private suspend fun webResearch(query: String): ToolOutcome {
        val hits = searchRaw(query, 8)
        if (hits.isEmpty()) return ToolOutcome("نتیجه‌ای پیدا نشد یا جستجو ناموفق بود")
        val sb = StringBuilder("تحقیق وب برای «$query»\n")
        sb.appendLine("\n— نتایج جستجو —")
        hits.forEachIndexed { i, h ->
            sb.appendLine("${i + 1}. ${h.title} — ${h.url}")
            if (h.snippet.isNotBlank()) sb.appendLine("   ${h.snippet.take(300)}")
        }
        val top = hits.take(3)
        sb.appendLine("\n— متن کامل منابع برتر —")
        for ((i, h) in top.withIndex()) {
            val fetched = try {
                NetworkPolicy.requireSafeHttps(h.url)
                fetchRaw(h.url)
            } catch (e: Exception) {
                null
            }
            sb.appendLine()
            sb.appendLine("=== منبع ${i + 1}: ${h.title} (${h.url}) ===")
            if (fetched != null && fetched.second.isNotBlank()) {
                sb.appendLine(fetched.second.take(4500))
            } else {
                sb.appendLine("(خواندن کامل صفحه ممکن نشد؛ خلاصه جستجو: ${h.snippet.take(600)})")
            }
        }
        sb.appendLine()
        sb.appendLine("دستور: بر اساس همین منابع یک جواب کامل و ساخت‌یافته بنویس و در پایان، منابع را با همین لینک‌ها ذکر کن.")
        return ToolOutcome(
            text = sb.toString().take(17000),
            sources = hits.map { it.url }
        )
    }

    // ---------- image (Pollinations, keyless) ----------

    private suspend fun generateImage(prompt: String): ToolOutcome = withContext(Dispatchers.IO) {
        val encoded = URLEncoder.encode(prompt, "UTF-8").replace("+", "%20")
        val seed = (1000..999999).random()
        val url = "https://image.pollinations.ai/prompt/$encoded?width=1024&height=1024&nologo=true&seed=$seed"
        val req = Request.Builder().url(url).build()
        http.newCall(req).execute().use { resp ->
            if (!resp.isSuccessful) {
                return@withContext ToolOutcome("ساخت عکس ناموفق بود (HTTP ${resp.code})")
            }
            val bytes = resp.body?.bytes() ?: return@withContext ToolOutcome("عکس خالی برگشت")
            val dir = File(context.filesDir, "images").apply { mkdirs() }
            val file = File(dir, "img_${System.currentTimeMillis()}.jpg")
            file.writeBytes(bytes)
            ToolOutcome(
                text = "عکس ساخته و به کاربر نشان داده شد. (پرامپت: $prompt)",
                imagePath = file.absolutePath
            )
        }
    }

    // ---------- files (private workspace) ----------

    private fun safeFile(name: String): File? {
        if (name.isBlank()) return null
        val f = File(workspace, name)
        // startsWith on the bare root is not a containment test: a sibling
        // directory whose name merely starts with "workspace" (e.g.
        // "../workspace-backup/x") passed. Compare against root + separator
        // and require the result to be strictly below the root.
        val ws = workspace.canonicalPath + File.separator
        return if (f.canonicalPath.startsWith(ws)) f else null
    }

    /** Hard cap on one write_file payload, so a runaway or injected model
     *  cannot fill the device's storage from inside the sandbox. */
    private val writeMaxChars = 1_000_000
    /** Hard cap on one read_file / process_file input, so a huge file cannot
     *  OOM the app before it is truncated. */
    private val readMaxBytes = 2L * 1024 * 1024

    private fun writeFile(name: String, content: String): ToolOutcome {
        val f = safeFile(name) ?: return ToolOutcome("نام فایل مجاز نیست")
        if (content.length > writeMaxChars) return ToolOutcome("محتوا بیش از اندازه بزرگ است (حداکثر ۱ مگابایت)")
        val before = if (f.exists() && f.length() <= readMaxBytes) f.readText() else ""
        val created = !f.exists()
        f.parentFile?.mkdirs()
        f.writeText(content)
        val hunk = if (created) Diff.created(content) else Diff.hunk(before, content)
        return ToolOutcome(
            text = "فایل «$name» نوشته شد (${content.length} نویسه، +${hunk.added} −${hunk.removed})",
            diffBefore = if (hunk.isEmpty()) null else hunk.before,
            diffAfter = if (hunk.isEmpty()) null else hunk.after,
            diffAllNew = created
        )
    }

    /** Vega-style precise edit: replace an EXACT, unique occurrence of
     *  [oldString] with [newString]. Fails closed on zero or multiple
     *  matches so a model guess can never silently corrupt a file. */
    private fun editFile(name: String, oldString: String, newString: String): ToolOutcome {
        val f = safeFile(name) ?: return ToolOutcome("نام فایل مجاز نیست")
        if (!f.exists()) return ToolOutcome("فایل «$name» وجود ندارد")
        if (f.length() > readMaxBytes) return ToolOutcome("فایل بزرگ‌تر از ۲ مگابایت است و ویرایش نمی‌شود")
        if (oldString.isEmpty()) return ToolOutcome("old_string خالی است؛ متن دقیقِ فعلی را بده")
        if (oldString == newString) return ToolOutcome("تغییری درخواست نشده: old_string و new_string یکی‌اند")
        val before = f.readText()
        val count = Regex(Regex.escape(oldString)).findAll(before).count()
        if (count == 0) return ToolOutcome("متن old_string در فایل پیدا نشد؛ با read_file متن دقیق را بخوان و دوباره تلاش کن")
        if (count > 1) return ToolOutcome("old_string ${count} بار در فایل هست؛ بخش بزرگ‌تری بده تا یکتا شود")
        val after = before.replace(oldString, newString)
        if (after.length > writeMaxChars) return ToolOutcome("نتیجه ویرایش بیش از اندازه بزرگ است")
        f.writeText(after)
        val hunk = Diff.hunk(before, after)
        return ToolOutcome(
            text = "فایل «$name» ویرایش شد (+${hunk.added} −${hunk.removed})",
            diffBefore = if (hunk.isEmpty()) null else hunk.before,
            diffAfter = if (hunk.isEmpty()) null else hunk.after,
            diffAllNew = false
        )
    }

    private fun readFile(name: String): String {
        val f = safeFile(name) ?: return "نام فایل مجاز نیست"
        if (!f.exists()) return "فایل «$name» وجود ندارد"
        if (f.length() > readMaxBytes) return "فایل بزرگ‌تر از ۲ مگابایت است و خوانده نمی‌شود"
        return f.readText().take(6000)
    }

    private fun listFiles(): String {
        val files = workspace.walkTopDown().filter { it.isFile }.toList()
        if (files.isEmpty()) return "پوشه کاری خالی است"
        return files.joinToString("\n") {
            it.relativeTo(workspace).path + " (${it.length()} بایت)"
        }
    }

    private suspend fun processFile(name: String): String {
        val f = safeFile(name) ?: return "نام فایل مجاز نیست"
        if (!f.exists()) return "فایل «$name» وجود ندارد"
        return Processing.fileNote(context, f)
    }

    // ---------- Python execution (Chaquopy, on-device) ----------

    private suspend fun runPythonFile(name: String): String {
        val f = safeFile(name) ?: return "نام فایل مجاز نیست"
        if (!f.exists()) return "فایل «$name» وجود ندارد"
        // v9.12.0: same 2 MB cap as read_file — an oversized workspace file
        // (e.g. a huge attachment) must not be read fully into memory as code.
        if (f.length() > readMaxBytes) return "فایل بزرگ‌تر از ۲ مگابایت است و به‌عنوان کد اجرا نمی‌شود"
        return runPython(f.readText())
    }

    private suspend fun runPython(code: String): String {
        val json = withTimeoutOrNull(25_000) {
            withContext(Dispatchers.IO) {
                if (!Python.isStarted()) {
                    Python.start(AndroidPlatform(context))
                }
                val module = Python.getInstance().getModule("runner")
                module.callAttr("run", code).toString()
            }
        } ?: return "اجرا بیش از ۲۵ ثانیه طول کشید و متوقف شد (احتمال حلقه بی‌نهایت یا انتظار برای ورودی). ورودی تعاملی (input) پشتیبانی نمی‌شود."
        val root = try {
            JSONObject(json)
        } catch (e: Exception) {
            return "خطای داخلی موتور پایتون"
        }
        val ok = root.optBoolean("ok")
        val out = root.optString("stdout")
        val err = root.optString("stderr")
        return buildString {
            appendLine(if (ok) "✅ اجرا موفق بود." else "❌ اجرا با خطا مواجه شد.")
            if (out.isNotBlank()) {
                appendLine("خروجی (stdout):")
                appendLine(out.take(4000))
            }
            if (err.isNotBlank()) {
                appendLine(if (ok) "هشدارها (stderr):" else "خطا (traceback):")
                appendLine(err.take(4000))
            }
            if (out.isBlank() && err.isBlank()) appendLine("(بدون خروجی)")
        }.trim()
    }

    // ---------- weather (wttr.in, keyless) ----------

    private suspend fun getWeather(city: String): ToolOutcome = withContext(Dispatchers.IO) {
        val encoded = URLEncoder.encode(city.trim(), "UTF-8").replace("+", "%20")
        val req = Request.Builder()
            .url("https://wttr.in/$encoded?format=j1")
            .header("Accept-Language", "fa")
            .build()
        http.newCall(req).execute().use { resp ->
            val text = resp.body?.string() ?: ""
            if (!resp.isSuccessful || text.isBlank()) {
                return@withContext ToolOutcome("گرفتن آب‌وهوا ناموفق بود (HTTP ${resp.code})")
            }
            val root = try {
                JSONObject(text)
            } catch (e: Exception) {
                return@withContext ToolOutcome("پاسخ آب‌وهوا قابل خواندن نبود")
            }
            val current = root.optJSONArray("current_condition")?.optJSONObject(0)
                ?: return@withContext ToolOutcome("اطلاعات آب‌وهوای «$city» پیدا نشد")
            val descFa = current.optJSONArray("lang_fa")?.optJSONObject(0)?.optString("value")
            val desc = descFa?.ifBlank { null }
                ?: current.optJSONArray("weatherDesc")?.optJSONObject(0)?.optString("value") ?: ""
            val sb = StringBuilder("آب‌وهوای فعلی $city:\n")
            sb.appendLine("وضعیت: $desc")
            sb.appendLine("دما: ${current.optString("temp_C")}°C (حس واقعی: ${current.optString("FeelsLikeC")}°C)")
            sb.appendLine("رطوبت: ${current.optString("humidity")}٪")
            sb.appendLine("باد: ${current.optString("windspeedKmph")} کیلومتر بر ساعت")
            sb.appendLine("دید افق: ${current.optString("visibility")} کیلومتر")
            val today = root.optJSONArray("weather")?.optJSONObject(0)
            if (today != null) {
                sb.appendLine("امروز: کمینه ${today.optString("mintempC")}°C، بیشینه ${today.optString("maxtempC")}°C")
            }
            ToolOutcome(sb.toString().trim(), sources = listOf("https://wttr.in/$encoded"))
        }
    }

    // ---------- device actions ----------

    private fun launchIntent(intent: Intent): Boolean = try {
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)
        true
    } catch (e: Exception) {
        false
    }

    private fun setTimer(seconds: Int, label: String): String {
        if (seconds !in 1..86400) return "مدت تایمر باید بین ۱ تا ۸۶۴۰۰ ثانیه باشد"
        val intent = Intent(AlarmClock.ACTION_SET_TIMER).apply {
            putExtra(AlarmClock.EXTRA_LENGTH, seconds)
            putExtra(AlarmClock.EXTRA_SKIP_UI, true)
            if (label.isNotBlank()) putExtra(AlarmClock.EXTRA_MESSAGE, label)
        }
        return if (launchIntent(intent)) "تایمر $seconds ثانیه‌ای${if (label.isNotBlank()) " با برچسب «$label»" else ""} تنظیم شد"
        else "برنامه ساعت برای تنظیم تایمر در دسترس نیست"
    }

    private fun setAlarm(hour: Int, minute: Int, message: String): String {
        if (hour !in 0..23 || minute !in 0..59) return "ساعت نامعتبر است"
        val intent = Intent(AlarmClock.ACTION_SET_ALARM).apply {
            putExtra(AlarmClock.EXTRA_HOUR, hour)
            putExtra(AlarmClock.EXTRA_MINUTES, minute)
            putExtra(AlarmClock.EXTRA_SKIP_UI, true)
            if (message.isNotBlank()) putExtra(AlarmClock.EXTRA_MESSAGE, message)
        }
        return if (launchIntent(intent)) "آلارم برای %02d:%02d تنظیم شد".format(hour, minute)
        else "برنامه ساعت برای تنظیم آلارم در دسترس نیست"
    }

    private fun addCalendarEvent(title: String, description: String, inMinutes: Int, durationMinutes: Int): String {
        val begin = System.currentTimeMillis() + inMinutes.coerceAtLeast(0) * 60_000L
        val end = begin + durationMinutes.coerceAtLeast(5) * 60_000L
        val intent = Intent(Intent.ACTION_INSERT).apply {
            data = CalendarContract.Events.CONTENT_URI
            putExtra(CalendarContract.Events.TITLE, title)
            if (description.isNotBlank()) putExtra(CalendarContract.Events.DESCRIPTION, description)
            putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, begin)
            putExtra(CalendarContract.EXTRA_EVENT_END_TIME, end)
        }
        return if (launchIntent(intent)) "رویداد «$title» برای $inMinutes دقیقه دیگر در تقویم باز شد تا تأیید شود"
        else "برنامه تقویم در دسترس نیست"
    }

    private fun openUrl(url: String): String {
        val clean = url.trim()
        if (!clean.startsWith("http://") && !clean.startsWith("https://")) {
            return "فقط لینک‌های http/https باز می‌شوند"
        }
        return if (launchIntent(Intent(Intent.ACTION_VIEW, Uri.parse(clean)))) "لینک در مرورگر باز شد: $clean"
        else "مرورگری برای باز کردن لینک پیدا نشد"
    }

    private fun shareText(text: String): String {
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_TEXT, text)
        }
        return try {
            context.startActivity(Intent.createChooser(intent, "اشتراک‌گذاری").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            "منوی اشتراک‌گذاری باز شد"
        } catch (e: Exception) {
            "اشتراک‌گذاری ممکن نشد"
        }
    }

    private fun speak(text: String): String {
        return if (voice.speak(text)) "متن با صدا خوانده شد"
        else "موتور گفتار روی این گوشی در دسترس نیست یا هنوز آماده نشده"
    }

    private fun setFlashlight(on: Boolean): String {
        return try {
            val cm = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
            val id = cm.cameraIdList.firstOrNull { id ->
                cm.getCameraCharacteristics(id).get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
            } ?: return "این گوشی چراغ‌قوه ندارد"
            cm.setTorchMode(id, on)
            if (on) "چراغ‌قوه روشن شد 🔦" else "چراغ‌قوه خاموش شد"
        } catch (e: Exception) {
            "کنترل چراغ‌قوه ممکن نشد: ${e.message ?: "نامشخص"}"
        }
    }

    @Suppress("DEPRECATION")
    private fun vibrate(milliseconds: Int): String {
        val ms = milliseconds.coerceIn(50, 3000).toLong()
        return try {
            val vibrator = if (Build.VERSION.SDK_INT >= 31) {
                (context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
            } else {
                context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
            }
            vibrator.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE))
            "گوشی به مدت $ms میلی‌ثانیه لرزید"
        } catch (e: Exception) {
            "لرزش ممکن نشد"
        }
    }

    private fun networkInfo(): String {
        return try {
            val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            val network = cm.activeNetwork ?: return "گوشی به هیچ شبکه‌ای وصل نیست (آفلاین)"
            val caps = cm.getNetworkCapabilities(network) ?: return "اطلاعات شبکه در دسترس نیست"
            val type = when {
                caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "وای‌فای"
                caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "اینترنت سیم‌کارت"
                caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "اترنت"
                caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN) -> "VPN"
                else -> "نامشخص"
            }
            val validated = if (caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)) "اتصال اینترنت تأیید شده" else "اتصال به اینترنت تأیید نشده"
            "نوع اتصال: $type\nوضعیت: $validated"
        } catch (e: Exception) {
            "اطلاعات شبکه در دسترس نیست"
        }
    }

    private suspend fun clipboardRead(): ToolOutcome = withContext(Dispatchers.Main) {
        try {
            val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            val clip = cm.primaryClip
            val text = clip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(context)?.toString()
            if (text.isNullOrBlank()) ToolOutcome("کلیپ‌بورد خالی است یا متن ندارد")
            else ToolOutcome("متن کلیپ‌بورد:\n${text.take(4000)}")
        } catch (e: Exception) {
            ToolOutcome("خواندن کلیپ‌بورد ممکن نشد")
        }
    }

    private suspend fun clipboardWrite(text: String): ToolOutcome = withContext(Dispatchers.Main) {
        try {
            val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            cm.setPrimaryClip(ClipData.newPlainText("Aura", text))
            ToolOutcome("متن در کلیپ‌بورد کپی شد")
        } catch (e: Exception) {
            ToolOutcome("کپی در کلیپ‌بورد ممکن نشد")
        }
    }

    // ---------- QR (goqr.me, keyless) ----------

    private suspend fun createQr(text: String): ToolOutcome = withContext(Dispatchers.IO) {
        val encoded = URLEncoder.encode(text, "UTF-8").replace("+", "%20")
        val url = "https://api.qrserver.com/v1/create-qr-code/?size=512x512&margin=16&data=$encoded"
        val req = Request.Builder().url(url).build()
        http.newCall(req).execute().use { resp ->
            if (!resp.isSuccessful) {
                return@withContext ToolOutcome("ساخت QR کد ناموفق بود (HTTP ${resp.code})")
            }
            val bytes = resp.body?.bytes() ?: return@withContext ToolOutcome("تصویر QR خالی برگشت")
            val dir = File(context.filesDir, "images").apply { mkdirs() }
            val file = File(dir, "qr_${System.currentTimeMillis()}.png")
            file.writeBytes(bytes)
            ToolOutcome(
                text = "QR کد ساخته و به کاربر نشان داده شد. (محتوا: ${text.take(120)})",
                imagePath = file.absolutePath
            )
        }
    }

    // ---------- currency (open.er-api.com, keyless) ----------

    private suspend fun getExchangeRate(amount: Double, from: String, to: String): ToolOutcome =
        withContext(Dispatchers.IO) {
            val base = from.trim().uppercase(Locale.US)
            val target = to.trim().uppercase(Locale.US)
            // Same reasoning as the Wikipedia language code: `base` is
            // interpolated into the URL path, so only a three-letter ISO
            // currency code may reach it.
            if (!Regex("^[A-Z]{3}$").matches(base)) {
                return@withContext ToolOutcome("کد ارز «$base» معتبر نیست (کد سه‌حرفی مثل USD, EUR, IRR بده)")
            }
            if (!Regex("^[A-Z]{3}$").matches(target)) {
                return@withContext ToolOutcome("کد ارز «$target» معتبر نیست (کد سه‌حرفی مثل USD, EUR, IRR بده)")
            }
            val req = Request.Builder()
                .url("https://open.er-api.com/v6/latest/$base")
                .build()
            http.newCall(req).execute().use { resp ->
                val text = resp.body?.string() ?: ""
                if (!resp.isSuccessful) {
                    return@withContext ToolOutcome("گرفتن نرخ ارز ناموفق بود (HTTP ${resp.code})")
                }
                val root = try {
                    JSONObject(text)
                } catch (e: Exception) {
                    return@withContext ToolOutcome("پاسخ نرخ ارز قابل خواندن نبود")
                }
                if (root.optString("result") != "success") {
                    return@withContext ToolOutcome("ارز «$base» شناخته نشد (کد سه‌حرفی مثل USD, EUR, IRR بده)")
                }
                val rates = root.optJSONObject("rates")
                    ?: return@withContext ToolOutcome("نرخ‌ها در دسترس نیست")
                if (!rates.has(target)) {
                    return@withContext ToolOutcome("ارز «$target» در فهرست نرخ‌ها نیست")
                }
                val rate = rates.getDouble(target)
                val converted = amount * rate
                val updated = root.optString("time_last_update_utc")
                ToolOutcome(
                    buildString {
                        appendLine("نرخ زنده: هر 1 $base = ${"%.6f".format(rate)} $target")
                        appendLine("تبدیل: ${"%.2f".format(amount)} $base = ${"%.2f".format(converted)} $target")
                        if (updated.isNotBlank()) appendLine("به‌روزرسانی: $updated")
                        append("نکته: این نرخ بازار رسمی/میانی است؛ نرخ تومان بازار آزاد ایران (IRT) با IRR رسمی فرق دارد. اگر کاربر تومان خواست، شفاف بگو کدام نرخ را داری.")
                    },
                    sources = listOf("https://open.er-api.com/v6/latest/$base")
                )
            }
        }

    // ---------- Wikipedia (keyless REST API) ----------

    private suspend fun wikipediaSummary(title: String, lang: String): ToolOutcome =
        withContext(Dispatchers.IO) {
            val l = lang.trim().lowercase(Locale.US).ifBlank { "fa" }
            // The language code is interpolated straight into the URL host, so
            // an injected value like "evil.example/x?" would send the request
            // to an attacker-chosen host and feed their JSON into the chat.
            // Only real Wikipedia language codes are accepted.
            if (!Regex("^[a-z]{2,3}(-[a-z0-9]{2,8})?$").matches(l)) {
                return@withContext ToolOutcome("کد زبان «$l» معتبر نیست (نمونهٔ درست: fa، en، ar، zh-yue)")
            }
            val encoded = URLEncoder.encode(title.trim().replace(' ', '_'), "UTF-8").replace("+", "%20")
            val url = "https://$l.wikipedia.org/api/rest_v1/page/summary/$encoded"
            val req = Request.Builder().url(url).header("User-Agent", "Aura/9.0").build()
            http.newCall(req).execute().use { resp ->
                val text = resp.body?.string() ?: ""
                if (!resp.isSuccessful) {
                    return@withContext ToolOutcome("صفحه «$title» در ویکی‌پدیای $l پیدا نشد (HTTP ${resp.code})؛ عنوان دقیق‌تر یا زبان دیگر (lang=en) را امتحان کن")
                }
                val root = try {
                    JSONObject(text)
                } catch (e: Exception) {
                    return@withContext ToolOutcome("پاسخ ویکی‌پدیا قابل خواندن نبود")
                }
                val extract = root.optString("extract")
                if (extract.isBlank()) {
                    return@withContext ToolOutcome("خلاصه‌ای برای «$title» پیدا نشد")
                }
                val pageUrl = root.optJSONObject("content_urls")
                    ?.optJSONObject("desktop")?.optJSONObject("page")?.optString("uri") ?: url
                ToolOutcome(
                    "ویکی‌پدیا ($l) — ${root.optString("title")}\n${root.optString("description").let { if (it.isNotBlank()) "$it\n" else "" }}\n$extract",
                    sources = listOf(pageUrl)
                )
            }
        }

    // ---------- phone / messages / navigation ----------

    private fun openDialer(number: String): String {
        val clean = number.filter { it.isDigit() || it == '+' || it == '#' || it == '*' }
        if (clean.isBlank()) return "شماره معتبر نیست"
        return if (launchIntent(Intent(Intent.ACTION_DIAL, Uri.parse("tel:$clean")))) "شماره‌گیر با شماره $clean باز شد (تماس با خود کاربر است)"
        else "برنامه تلفن در دسترس نیست"
    }

    private fun composeSms(number: String, text: String): String {
        val clean = number.filter { it.isDigit() || it == '+' }
        if (clean.isBlank()) return "شماره معتبر نیست"
        val intent = Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:$clean")).apply {
            if (text.isNotBlank()) putExtra("sms_body", text)
        }
        return if (launchIntent(intent)) "پیش‌نویس پیامک برای $clean باز شد (ارسال با خود کاربر است)"
        else "برنامه پیامک در دسترس نیست"
    }

    private fun composeEmail(to: String, subject: String, body: String): String {
        if (!to.contains("@")) return "آدرس ایمیل معتبر نیست"
        val intent = Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:${to.trim()}")).apply {
            if (subject.isNotBlank()) putExtra(Intent.EXTRA_SUBJECT, subject)
            if (body.isNotBlank()) putExtra(Intent.EXTRA_TEXT, body)
        }
        return if (launchIntent(intent)) "پیش‌نویس ایمیل به $to باز شد (ارسال با خود کاربر است)"
        else "برنامه ایمیل در دسترس نیست"
    }

    private fun openMaps(query: String): String {
        val encoded = URLEncoder.encode(query.trim(), "UTF-8")
        return if (launchIntent(Intent(Intent.ACTION_VIEW, Uri.parse("geo:0,0?q=$encoded")))) "نقشه برای «$query» باز شد"
        else "برنامه نقشه در دسترس نیست"
    }

    // ---------- company reputation (Trustburn, keyless) ----------

    private suspend fun companyReviews(query: String): ToolOutcome = withContext(Dispatchers.IO) {
        val q = query.trim()
        val looksDomain = q.contains('.') && !q.contains(' ')
        val encoded = URLEncoder.encode(q, "UTF-8")
        val url = if (looksDomain) {
            "https://api.trustburn.com/company?domain=$encoded"
        } else {
            "https://api.trustburn.com/search?q=$encoded"
        }
        val req = Request.Builder().url(url).build()
        http.newCall(req).execute().use { resp ->
            val text = resp.body?.string() ?: ""
            if (!resp.isSuccessful) {
                return@withContext ToolOutcome("گرفتن اطلاعات اعتبار شرکت ناموفق بود (HTTP ${resp.code})")
            }
            val root = try {
                JSONObject(text)
            } catch (e: Exception) {
                return@withContext ToolOutcome("پاسخ سرویس اعتبار قابل خواندن نبود")
            }
            if (!root.optBoolean("ok")) {
                return@withContext ToolOutcome("شرکتی مطابق «$q» پیدا نشد")
            }
            fun describe(c: JSONObject): String = buildString {
                appendLine("${c.optString("name")} (${c.optString("domain")})")
                appendLine("امتیاز: ${c.optDouble("rating", 0.0)} از ۵ — ${c.optInt("reviews")} نظر")
                if (c.optString("country").isNotBlank()) appendLine("کشور: ${c.optString("country")}")
                append("پروفایل نظرات: ${c.optString("profile")}")
            }
            val single = root.optJSONObject("company")
            if (single != null) {
                return@withContext ToolOutcome(
                    "اعتبار شرکت (Trustburn):\n" + describe(single),
                    sources = listOf(single.optString("profile")).filter { it.isNotBlank() }
                )
            }
            val results = root.optJSONArray("results")
            if (results == null || results.length() == 0) {
                return@withContext ToolOutcome("شرکتی مطابق «$q» پیدا نشد")
            }
            val sb = StringBuilder("نتایج اعتبار شرکت‌ها برای «$q» (Trustburn):\n")
            val srcs = mutableListOf<String>()
            for (i in 0 until minOf(results.length(), 5)) {
                val c = results.getJSONObject(i)
                sb.appendLine()
                sb.appendLine(describe(c))
                c.optString("profile").takeIf { it.isNotBlank() }?.let { srcs.add(it) }
            }
            ToolOutcome(sb.toString().trim(), sources = srcs)
        }
    }

    // ---------- crypto prices (CoinGecko, keyless) — v9.6.0 ----------

    private suspend fun cryptoPrice(coin: String): ToolOutcome = withContext(Dispatchers.IO) {
        val raw = coin.trim().lowercase(Locale.US)
        if (raw.isEmpty()) {
            return@withContext ToolOutcome("خطا: coin خالی است (نماد مثل btc یا شناسهٔ CoinGecko مثل bitcoin)")
        }
        val id = CRYPTO_IDS[raw] ?: raw
        val url = "https://api.coingecko.com/api/v3/simple/price?ids=" +
            URLEncoder.encode(id, "UTF-8") +
            "&vs_currencies=usd,eur&include_24hr_change=true&include_market_cap=true"
        val req = Request.Builder().url(url).build()
        http.newCall(req).execute().use { resp ->
            val text = resp.body?.string() ?: ""
            if (!resp.isSuccessful) {
                return@withContext ToolOutcome("گرفتن قیمت رمزارز ناموفق بود (HTTP ${resp.code})")
            }
            val root = try {
                JSONObject(text)
            } catch (e: Exception) {
                return@withContext ToolOutcome("پاسخ قیمت رمزارز قابل خواندن نبود")
            }
            val c = root.optJSONObject(id)
                ?: return@withContext ToolOutcome("رمزارز «$raw» پیدا نشد؛ نماد رایج (btc, eth, …) یا شناسهٔ CoinGecko را امتحان کن")
            val lines = mutableListOf("قیمت زندهٔ $id (CoinGecko):")
            if (c.has("usd")) lines.add("دلار: ${formatCryptoPrice(c.getDouble("usd"))} USD")
            if (c.has("eur")) lines.add("یورو: ${formatCryptoPrice(c.getDouble("eur"))} EUR")
            if (c.has("usd_24h_change")) {
                lines.add("تغییر ۲۴ ساعت: ${String.format(Locale.US, "%+.2f", c.getDouble("usd_24h_change"))}%")
            }
            if (c.has("usd_market_cap")) {
                lines.add("ارزش بازار: ${String.format(Locale.US, "%,.0f", c.getDouble("usd_market_cap"))} USD")
            }
            ToolOutcome(lines.joinToString("\n"), sources = listOf("https://www.coingecko.com/en/coins/$id"))
        }
    }

    // ---------- long-term memory ----------

    private fun saveMemory(fact: String): String {
        val clean = fact.trim()
        return when {
            clean.isBlank() -> "این مورد خالی بود"
            clean.length > MemoryStore.MAX_FACT_LENGTH ->
                "ذخیره نشد: هر واقعیت حداکثر ${MemoryStore.MAX_FACT_LENGTH} نویسه می‌تواند باشد"
            memory.all().size >= MemoryStore.MAX_FACTS ->
                "ذخیره نشد: حافظه پر است (حداکثر ${MemoryStore.MAX_FACTS} مورد). از کاربر بخواه موارد قدیمی را از تنظیمات پاک کند."
            memory.add(clean) -> "در حافظه بلندمدت ذخیره شد: $clean"
            else -> "این مورد از قبل در حافظه بود"
        }
    }

    private fun readMemory(): String {
        val all = memory.all()
        if (all.isEmpty()) return "حافظه بلندمدت خالی است"
        return all.mapIndexed { i, e -> "${i + 1}. $e" }.joinToString("\n")
    }

    private fun deleteMemory(text: String): String {
        val removed = memory.removeMatching(text)
        return when {
            removed < 0 -> "حذف گروهی رد شد: «$text» با بیش از ۵ مورد مطابقت دارد. برای پاک‌کردن چند مورد، هر کدام را جداگانه و با عبارت دقیق‌تر بگو، یا از تنظیمات حافظه را ویرایش کن."
            removed > 0 -> "$removed مورد از حافظه حذف شد"
            text.trim().length < MemoryStore.MIN_DELETE_FRAGMENT ->
                "عبارت «$text» خیلی کوتاه است؛ برای جلوگیری از پاک‌شدن کل حافظه، حداقل ۳ نویسه بنویس"
            else -> "موردی مطابق «$text» در حافظه پیدا نشد"
        }
    }

    // ---------- skills (Hermes-style learning loop) ----------

    private fun createSkill(name: String, description: String, steps: String, triggers: String): String {
        val err = skills.add(AgentSkill(name, description, steps, triggers))
        return err ?: "مهارت «${name.trim()}» ذخیره شد و از حالا با list_skills/get_skill قابل استفاده‌ی دوباره است."
    }

    private fun listSkills(): String {
        val all = skills.all()
        if (all.isEmpty()) {
            return "مهارتی ذخیره نشده است. بعد از انجام یک کار چندمرحله‌ای که احتمالاً دوباره می‌آید، آن را با create_skill ذخیره کن (نام، توضیح، مرحله‌ها با ابزارت، و چه موقع دوباره استفاده شود)."
        }
        return all.joinToString("\n\n") { s ->
            "نام: ${s.name}\nتوضیح: ${s.description}\nمراحل:\n${s.steps}\nکاربرد: ${s.triggers}"
        }
    }

    private fun getSkill(name: String): String {
        val s = skills.get(name)
            ?: return "مهارتی به نام «${name.trim()}» پیدا نشد. با list_skills فهرست مهارت‌ها را ببین."
        return "نام: ${s.name}\nتوضیح: ${s.description}\nمراحل:\n${s.steps}\nکاربرد: ${s.triggers}"
    }

    private fun forgetSkill(name: String): String {
        return if (skills.remove(name)) "مهارت «${name.trim()}» حذف شد."
        else "مهارتی به نام «${name.trim()}» پیدا نشد."
    }

    // ---------- cross-session conversation search ----------

    private fun searchConversations(query: String): String {
        val q = query.trim()
        if (q.length < 3) return "عبارت جستجو حداقل ۳ نویسه بنویس"
        val historyFile = File(context.filesDir, "history.json")
        if (!historyFile.exists()) return "تاریخچه‌ای برای جستجو نیست"
        val history = try {
            ChatMsg.listFromJson(historyFile.readText())
        } catch (e: Exception) {
            return "خواندن تاریخچه ممکن نشد"
        }
        val needle = q.lowercase()
        val hits = mutableListOf<Pair<String, String>>() // (who, snippet)
        // newest first, bounded to the most recent 8 matches
        for (m in history.asReversed()) {
            if (m.role != "user" && m.role != "assistant") continue
            val text = m.content
            if (text.isBlank()) continue
            if (text.lowercase().contains(needle)) {
                val snippet = text.replace('\n', ' ').trim().take(300)
                hits.add((if (m.role == "user") "کاربر" else "ایجنت") to snippet)
                if (hits.size >= 8) break
            }
        }
        if (hits.isEmpty()) return "نتیجه‌ای در گفتگوهای گذشته برای «$q» پیدا نشد"
        return hits.mapIndexed { i, (who, snip) -> "${i + 1}. [$who] $snip" }.joinToString("\n")
    }

    companion object {
        /** Common crypto symbols → CoinGecko ids; anything else is sent as an id as-is. */
        val CRYPTO_IDS: Map<String, String> = mapOf(
            "btc" to "bitcoin", "eth" to "ethereum", "usdt" to "tether", "bnb" to "binancecoin",
            "sol" to "solana", "xrp" to "ripple", "usdc" to "usd-coin", "ada" to "cardano",
            "doge" to "dogecoin", "trx" to "tron", "ton" to "the-open-network", "ltc" to "litecoin",
            "dot" to "polkadot", "shib" to "shiba-inu", "avax" to "avalanche-2", "link" to "chainlink",
            "atom" to "cosmos", "matic" to "matic-network", "uni" to "uniswap", "bch" to "bitcoin-cash",
            "xlm" to "stellar", "etc" to "ethereum-classic"
        )

        /** Persian UI label for each tool, shown as an activity row in the chat. */
        fun label(name: String): String = when (name) {
            "get_battery_info" -> "بررسی باتری"
            "get_device_info" -> "مشخصات گوشی"
            "get_current_time" -> "ساعت و تاریخ"
            "web_search" -> "جستجو در وب"
            "web_fetch" -> "خواندن صفحه وب"
            "edit_file" -> "ویرایش فایل"
            "web_research" -> "تحقیق عمیق در وب"
            "generate_image" -> "ساخت عکس"
            "write_file" -> "نوشتن فایل"
            "read_file" -> "خواندن فایل"
            "list_files" -> "فهرست فایل‌ها"
            "save_memory" -> "ذخیره در حافظه"
            "read_memory" -> "خواندن حافظه"
            "delete_memory" -> "حذف از حافظه"
            "process_file" -> "پردازش فایل"
            "run_python" -> "اجرای پایتون"
            "run_python_file" -> "اجرا و دیباگ پایتون"
            "get_weather" -> "آب‌وهوا"
            "set_timer" -> "تنظیم تایمر"
            "set_alarm" -> "تنظیم آلارم"
            "add_calendar_event" -> "رویداد تقویم"
            "open_url" -> "باز کردن لینک"
            "share_text" -> "اشتراک‌گذاری متن"
            "speak" -> "خواندن با صدا"
            "set_flashlight" -> "چراغ‌قوه"
            "vibrate" -> "لرزش گوشی"
            "get_network_info" -> "وضعیت شبکه"
            "clipboard_read" -> "خواندن کلیپ‌بورد"
            "clipboard_write" -> "کپی در کلیپ‌بورد"
            "update_plan" -> "پلن کار"
            "create_qr" -> "ساخت QR کد"
            "get_exchange_rate" -> "نرخ ارز"
            "wikipedia_summary" -> "ویکی‌پدیا"
            "open_dialer" -> "شماره‌گیر"
            "compose_sms" -> "پیش‌نویس پیامک"
            "compose_email" -> "پیش‌نویس ایمیل"
            "open_maps" -> "نقشه و مسیریابی"
            "company_reviews" -> "اعتبار و نظرات شرکت"
            "calculate" -> "ماشین‌حساب"
            "unit_convert" -> "تبدیل واحد"
            "get_crypto_price" -> "قیمت رمزارز"
            "create_skill" -> "ذخیره مهارت"
            "list_skills" -> "فهرست مهارت‌ها"
            "get_skill" -> "خواندن مهارت"
            "forget_skill" -> "حذف مهارت"
            "search_conversations" -> "جستجو در گفتگوها"
            else -> name
        }

        /** OpenAI-format tool definitions sent with every chat request. */
        fun specs(): JSONArray {
            fun fn(name: String, desc: String, props: JSONObject, required: List<String>): JSONObject =
                JSONObject().apply {
                    put("type", "function")
                    put("function", JSONObject().apply {
                        put("name", name)
                        put("description", desc)
                        put("parameters", JSONObject().apply {
                            put("type", "object")
                            put("properties", props)
                            put("required", JSONArray(required))
                        })
                    })
                }

            fun strProp(desc: String): JSONObject =
                JSONObject().apply { put("type", "string"); put("description", desc) }

            val none = JSONObject()
            return JSONArray().apply {
                put(fn("get_battery_info", "Get the phone's current battery level, charging status, temperature, voltage and health.", none, emptyList()))
                put(fn("get_device_info", "Get phone model, manufacturer, Android version, RAM and storage.", none, emptyList()))
                put(fn("get_current_time", "Get the current date and time.", none, emptyList()))
                put(fn("web_search", "Search the live web. Returns titles, links, dates and snippets. This is your DEFAULT for any factual question — search first, then answer from the results, not from memory.",
                    JSONObject().put("query", strProp("Search query")), listOf("query")))
                put(fn("web_fetch", "Fetch and read the full text content of a web page URL. Use it on the most relevant search result when snippets are not enough.",
                    JSONObject().put("url", strProp("Full URL, including https://")), listOf("url")))
                put(fn("web_research", "Deep web research in one call: searches wide AND reads the full text of the top pages, returning combined content with sources. Use for important, complex or multi-part factual questions where a complete answer matters.",
                    JSONObject().put("query", strProp("Research topic / question")), listOf("query")))
                put(fn("generate_image", "Generate an image from a text prompt and show it to the user. Write the prompt in English for best results.",
                    JSONObject().put("prompt", strProp("Detailed image description in English")), listOf("prompt")))
                put(fn("write_file", "Write a text file into the app's private workspace (for code, notes, drafts).",
                    JSONObject().put("name", strProp("File name, e.g. note.txt or Main.kt")).put("content", strProp("Full file content")),
                    listOf("name", "content")))
                put(fn("edit_file", "Precisely edit an existing workspace file: replace ONE exact, unique occurrence of old_string with new_string. Read the file first so old_string matches verbatim (including whitespace). The user sees a diff preview of the change.",
                    JSONObject().put("name", strProp("File name")).put("old_string", strProp("Exact current text to replace (must be unique in the file)")).put("new_string", strProp("Replacement text")),
                    listOf("name", "old_string", "new_string")))
                put(fn("read_file", "Read a text file from the app's private workspace.",
                    JSONObject().put("name", strProp("File name")), listOf("name")))
                put(fn("list_files", "List files in the app's private workspace.", none, emptyList()))
                put(fn("save_memory", "Save an important, durable fact about the user into your long-term memory (their name, city, preferences, important people, goals, decisions). Save facts as you learn them; do not announce every save.",
                    JSONObject().put("fact", strProp("One clear, self-contained fact about the user")), listOf("fact")))
                put(fn("read_memory", "Read everything currently in your long-term memory about the user.", none, emptyList()))
                put(fn("delete_memory", "Forget long-term memory entries that match a text fragment (when the user asks you to forget something, or a fact turns out to be wrong).",
                    JSONObject().put("text", strProp("Fragment that matches the memory entries to remove")), listOf("text")))
                put(fn("process_file", "Extract and read the content of a file in the workspace: PDF text, plain-text/code files, or a CSV summary. Use it for files the user attached or that you wrote earlier when you need their full content.",
                    JSONObject().put("name", strProp("File name in the workspace")), listOf("name")))
                put(fn("run_python", "Run a Python 3 code snippet on the device and get its stdout/stderr back. No interactive input; 25-second limit. The user is shown the code and must approve every single run — if they refuse, nothing runs, so propose another approach. Use it to test and debug code.",
                    JSONObject().put("code", strProp("Python code to execute")), listOf("code")))
                put(fn("run_python_file", "Run a Python file from the workspace on the device and get its output or traceback back. The user is shown the file name and must approve every single run — if they refuse, nothing runs. This is your debug step after writing a .py file: run it, read the error, fix the file with write_file, run again.",
                    JSONObject().put("name", strProp("Python file name in the workspace, e.g. script.py")), listOf("name")))
                put(fn("get_weather", "Get the CURRENT live weather for a city (temperature, feels-like, humidity, wind, today's min/max). Keyless and instant — prefer it over web search for weather questions.",
                    JSONObject().put("city", strProp("City name in English, e.g. Tehran, Kermanshah, London")), listOf("city")))
                put(fn("set_timer", "Set a countdown timer on the phone's clock app.",
                    JSONObject().put("seconds", JSONObject().apply { put("type", "integer"); put("description", "Timer length in seconds (1..86400)") })
                        .put("label", strProp("Optional timer label")), listOf("seconds")))
                put(fn("set_alarm", "Set an alarm on the phone's clock app (24-hour time).",
                    JSONObject().put("hour", JSONObject().apply { put("type", "integer"); put("description", "Hour, 0-23") })
                        .put("minute", JSONObject().apply { put("type", "integer"); put("description", "Minute, 0-59") })
                        .put("message", strProp("Optional alarm label")), listOf("hour", "minute")))
                put(fn("add_calendar_event", "Create an event in the user's calendar app (opens pre-filled for the user to confirm).",
                    JSONObject().put("title", strProp("Event title"))
                        .put("description", strProp("Optional event description"))
                        .put("in_minutes", JSONObject().apply { put("type", "integer"); put("description", "Minutes from now when the event starts (default 60)") })
                        .put("duration_minutes", JSONObject().apply { put("type", "integer"); put("description", "Event length in minutes (default 60)") }),
                    listOf("title")))
                put(fn("open_url", "Open a http/https link in the user's browser (e.g. a source the user wants to see).",
                    JSONObject().put("url", strProp("Full URL")), listOf("url")))
                put(fn("share_text", "Open the Android share sheet with a text, so the user can send it to any app.",
                    JSONObject().put("text", strProp("Text to share")), listOf("text")))
                put(fn("speak", "Read a text aloud on the phone with the built-in voice (TTS). Use when the user asks you to say/read something out loud.",
                    JSONObject().put("text", strProp("Text to speak (Persian preferred)")), listOf("text")))
                put(fn("set_flashlight", "Turn the phone's flashlight (camera torch) on or off.",
                    JSONObject().put("on", JSONObject().apply { put("type", "boolean"); put("description", "true = on, false = off") }), listOf("on")))
                put(fn("vibrate", "Vibrate the phone briefly (e.g. as a notification the task is done).",
                    JSONObject().put("milliseconds", JSONObject().apply { put("type", "integer"); put("description", "Duration 50..3000 ms") }), emptyList()))
                put(fn("get_network_info", "Get the phone's current network connection type (Wi-Fi / cellular / offline) and whether internet access is validated.", none, emptyList()))
                put(fn("clipboard_read", "Read the text currently on the user's clipboard (works while the app is in the foreground).", none, emptyList()))
                put(fn("clipboard_write", "Copy a text to the user's clipboard.",
                    JSONObject().put("text", strProp("Text to copy")), listOf("text")))
                put(fn("update_plan", "Show/update a live task plan checklist in the chat for multi-step work. Each line is one step, prefixed with its status: '[x] ' done, '[~] ' in progress, '[ ] ' pending. Call it at the start of a multi-step task and after each step completes. Keep steps short.",
                    JSONObject().put("plan", strProp("Full plan, one step per line, e.g.\n[x] جستجوی منابع\n[~] خواندن مقاله اصلی\n[ ] نوشتن جمع‌بندی")), listOf("plan")))
                put(fn("create_qr", "Generate a QR code image from any text (link, Wi-Fi info, contact, plain text) and show it to the user in the chat.",
                    JSONObject().put("text", strProp("The exact content to encode in the QR code")), listOf("text")))
                put(fn("get_exchange_rate", "Get LIVE currency exchange rates and convert an amount between currencies (e.g. USD to IRR, EUR to USD). Uses official/mid-market rates.",
                    JSONObject().put("amount", JSONObject().apply { put("type", "number"); put("description", "Amount to convert (default 1)") })
                        .put("from", strProp("Source currency code, e.g. USD, EUR, IRR"))
                        .put("to", strProp("Target currency code")),
                    listOf("from", "to")))
                put(fn("wikipedia_summary", "Get the Wikipedia summary of a topic/person/concept — a fast, reliable encyclopedic source. Try lang=fa first for Persian topics, lang=en for international ones.",
                    JSONObject().put("title", strProp("Article title, e.g. سیاه‌چاله or Black hole"))
                        .put("lang", strProp("Wikipedia language code: fa, en, … (default fa)")),
                    listOf("title")))
                put(fn("open_dialer", "Open the phone dialer pre-filled with a number (the user taps call themselves).",
                    JSONObject().put("number", strProp("Phone number")), listOf("number")))
                put(fn("compose_sms", "Open the SMS app with a pre-filled recipient and message (the user sends it themselves).",
                    JSONObject().put("number", strProp("Recipient phone number"))
                        .put("text", strProp("Message text")),
                    listOf("number")))
                put(fn("compose_email", "Open the email app with a pre-filled recipient, subject and body (the user sends it themselves).",
                    JSONObject().put("to", strProp("Recipient email address"))
                        .put("subject", strProp("Email subject"))
                        .put("body", strProp("Email body")),
                    listOf("to")))
                put(fn("open_maps", "Open the maps app searching for a place/address or showing directions to it.",
                    JSONObject().put("query", strProp("Place name or address, e.g. برج میلاد تهران")), listOf("query")))
                put(fn("company_reviews", "Look up a company's public reputation: star rating (out of 5), number of reviews and its review-profile link (Trustburn index). Use for 'is X trustworthy / what do people say about X' questions about companies, brands or websites.",
                    JSONObject().put("query", strProp("Company name or domain, e.g. Digikala or digikala.com")), listOf("query")))
                put(fn("calculate", "Evaluate a math expression EXACTLY, offline (no network). Supports + - * / % ^, parentheses, functions sqrt, abs, sin, cos, tan, asin, acos, atan, ln, log, log2, exp, floor, ceil, round, pow, min, max and constants pi, e, tau (trig in radians). Use it for ANY numeric computation instead of mental math.",
                    JSONObject().put("expression", strProp("Expression, e.g. (1250*3 + 400)/2 or sqrt(2)^2")), listOf("expression")))
                put(fn("unit_convert", "Convert between units offline: length (mm, cm, m, km, in, ft, yd, mi), mass (mg, g, kg, t, oz, lb), temperature (c, f, k) and data (b, kb, mb, gb, tb — decimal, 1 kb = 1000 b). Persian unit names like کیلومتر are also accepted.",
                    JSONObject().put("value", JSONObject().apply { put("type", "number"); put("description", "Value to convert") })
                        .put("from", strProp("Source unit, e.g. km or کیلومتر"))
                        .put("to", strProp("Target unit, e.g. mi")),
                    listOf("value", "from", "to")))
                put(fn("get_crypto_price", "Get the LIVE price of a cryptocurrency in USD and EUR, plus 24h change and market cap (CoinGecko, keyless). Accepts common symbols (btc, eth, sol, …) or a CoinGecko id (e.g. bitcoin).",
                    JSONObject().put("coin", strProp("Symbol like btc/eth or CoinGecko id like bitcoin")), listOf("coin")))
                put(fn("create_skill", "Save a reusable skill — a named, step-by-step procedure the user is likely to ask for again (for example 'summarize a meeting file', 'make a weekly expense report'). Save it AFTER you successfully complete a repeatable multi-step task, then next time reuse it with list_skills/get_skill instead of re-improvising. Keep steps short, action-focused, and written with your tools.",
                    JSONObject()
                        .put("name", strProp("Short lowercase safe name, e.g. summarize-meeting"))
                        .put("description", strProp("One line: what doing this skill accomplishes"))
                        .put("steps", strProp("Ordered steps, one per line, using your tools"))
                        .put("triggers", strProp("When to reuse it, e.g. 'when the user shares a meeting transcript and asks for a summary'")),
                    listOf("name", "description", "steps", "triggers")))
                put(fn("list_skills", "List all saved reusable skills with their names, descriptions, step counts and when to use them.", none, emptyList()))
                put(fn("get_skill", "Read one saved skill's full steps so you can follow or improve it.",
                    JSONObject().put("name", strProp("Skill name")), listOf("name")))
                put(fn("forget_skill", "Delete a saved skill (when the user asks you to remove it, or it no longer works).",
                    JSONObject().put("name", strProp("Skill name")), listOf("name")))
                put(fn("search_conversations", "Search your past conversations on this device for messages containing a phrase — cross-session recall, so you can remember what was discussed before (for example names, numbers, decisions, promises). Returns the most recent matching messages.",
                    JSONObject().put("query", strProp("Phrase to search for (at least 3 characters)")), listOf("query")))
            }
        }
    }
}

/** Linear-time equivalent of `s.replace(Regex("<[^>]+>"), " ")`.
 *  The regex is quadratic on hostile markup: a long run of "<" with no ">"
 *  makes the engine scan to the end of the string from every start
 *  position, so one fetched page could pin a core for minutes. This scanner
 *  does exactly what the regex does — a "<", one or more non-">" characters
 *  and a ">" become a single space — in a single left-to-right pass. */
private fun stripTagsLinear(s: String): String {
    val sb = StringBuilder(s.length)
    var i = 0
    while (i < s.length) {
        val lt = s.indexOf('<', i)
        if (lt < 0) {
            sb.append(s, i, s.length)
            break
        }
        val gt = s.indexOf('>', lt + 1)
        if (gt < 0) {
            // no ">" left at all: the regex cannot match anything from here
            sb.append(s, lt, s.length)
            break
        }
        if (gt == lt + 1) {
            // "<>" — the regex needs at least one character between the
            // brackets, so this is not a tag; emit "<" and keep scanning.
            sb.append(s, i, lt + 1)
            i = lt + 1
            continue
        }
        sb.append(s, i, lt)
        sb.append(' ')
        i = gt + 1
    }
    return sb.toString()
}

/** Hard cap on the HTML handed to [htmlToText]. The result is truncated to
 *  12 000 characters of text anyway, so a larger page only costs CPU. */
private const val HTML_MAX_INPUT = 500_000

/** Minimal HTML → text: drops script/style/comments, keeps line breaks.
 *  Top-level + internal (not a private method) so unit tests can pin the
 *  web-fetch fallback's text extraction without an Android Context. */
internal fun htmlToText(html: String): String {
    val src = if (html.length > HTML_MAX_INPUT) html.substring(0, HTML_MAX_INPUT) else html
    val lower = src.lowercase(java.util.Locale.ROOT)
    var t = src
    // The paired-tag pass uses a lazy `.*?</\1>`, which is O(k·n) when a page
    // has many unclosed openings. An alternative whose closing tag is absent
    // can never match, so build the pattern from the names that do occur —
    // identical output, no wasted scanning.
    val paired = listOf("script", "style", "noscript", "svg").filter { lower.contains("</" + it + ">") }
    if (paired.isNotEmpty()) {
        t = t.replace(Regex("(?is)<(" + paired.joinToString("|") + ")[^>]*>.*?</\\1>"), " ")
    }
    if (lower.contains("-->")) {
        t = t.replace(Regex("(?s)<!--.*?-->"), " ")
    }
    if (lower.contains("<br")) {
        t = t.replace(Regex("(?i)<br\\s*/?>"), "\n")
    }
    if (lower.contains("</")) {
        t = t.replace(Regex("(?i)</(p|div|li|tr|h[1-6]|section|article)>"), "\n")
    }
    t = stripTagsLinear(t)
    val entities = mapOf(
        "&nbsp;" to " ", "&amp;" to "&", "&lt;" to "<", "&gt;" to ">",
        "&quot;" to "\"", "&#39;" to "'", "&apos;" to "'"
    )
    entities.forEach { (k, v) -> t = t.replace(k, v) }
    t = t.replace(Regex("[ \\t]+"), " ")
    t = t.replace(Regex("\n{3,}"), "\n\n")
    return t.trim()
}

/** The plan itself is rendered by the ViewModel as a live checklist card;
 *  here we only validate and acknowledge it. Top-level + internal (not a
 *  private method) so unit tests can pin the validation without a Context. */
internal fun acknowledgePlan(plan: String): String {
    val steps = plan.lines().map { it.trim() }.filter { it.isNotBlank() }
    if (steps.isEmpty()) return "پلن خالی است"
    return "پلن ${steps.size} مرحله‌ای به کاربر نشان داده شد. بعد از هر مرحله، وضعیت را با update_plan به‌روز کن."
}

// ---------- offline math & unit conversion (v9.6.0) ----------
// رفتار و رشته‌های فارسی عین همتای JS (windows_electron/src/lib/mathx.js)
// است تا calculate و unit_convert در هر دو پلتفرم یک جواب بدهند.
// بدون eval و بدون شبکه؛ توابع مثلثاتی بر حسب رادیان. Top-level + internal
// تا تست‌های JVM بدون Context بتوانند رفتار را پین کنند.

private class CalcException(message: String) : Exception(message)

private fun calcFail(msg: String): Nothing = throw CalcException("خطا: $msg")

private data class CalcTok(val type: String, val num: Double = 0.0, val text: String = "")

private val CALC_CONSTS = mapOf("pi" to Math.PI, "e" to Math.E, "tau" to Math.PI * 2)

private fun calcTokenize(src: String): List<CalcTok> {
    val tokens = mutableListOf<CalcTok>()
    var i = 0
    while (i < src.length) {
        val ch = src[i]
        if (ch.isWhitespace()) { i += 1; continue }
        if (ch in '0'..'9' || ch == '.') {
            var j = i
            while (j < src.length && (src[j] in '0'..'9' || src[j] == '.')) j += 1
            val raw = src.substring(i, j)
            if (!Regex("^\\d+(\\.\\d+)?$|^\\.\\d+$").matches(raw)) calcFail("عدد نامعتبر «$raw»")
            tokens.add(CalcTok("num", raw.toDouble()))
            i = j
            continue
        }
        if (ch in 'a'..'z' || ch in 'A'..'Z') {
            var j = i
            while (j < src.length && (src[j] in 'a'..'z' || src[j] in 'A'..'Z' || src[j] in '0'..'9' || src[j] == '_')) j += 1
            tokens.add(CalcTok("id", text = src.substring(i, j).lowercase(Locale.US)))
            i = j
            continue
        }
        if (ch in "+-*/%^(),") { tokens.add(CalcTok(ch.toString())); i += 1; continue }
        calcFail("نویسهٔ غیرمجاز «$ch» در عبارت")
    }
    return tokens
}

private fun calcApplyFunc(name: String, args: List<Double>): Double {
    val variadic = name == "min" || name == "max"
    val arity = if (variadic) -1 else if (name == "pow") 2 else 1
    if (name !in setOf(
            "sqrt", "abs", "sin", "cos", "tan", "asin", "acos", "atan",
            "ln", "log", "log2", "exp", "floor", "ceil", "round", "pow", "min", "max"
        )
    ) calcFail("تابع ناشناخته «$name»")
    if (variadic) {
        if (args.isEmpty()) calcFail("تابع $name دست‌کم یک آرگومان می‌خواهد")
    } else if (args.size != arity) {
        calcFail("تابع $name دقیقاً $arity آرگومان می‌خواهد")
    }
    val x = args[0]
    val out = when (name) {
        "sqrt" -> { if (x < 0) calcFail("ریشهٔ عدد منفی تعریف نشده است"); sqrt(x) }
        "abs" -> abs(x)
        "sin" -> sin(x)
        "cos" -> cos(x)
        "tan" -> tan(x)
        "asin", "acos" -> {
            if (x < -1 || x > 1) calcFail("ورودی $name باید بین ۱- و ۱ باشد")
            if (name == "asin") asin(x) else acos(x)
        }
        "atan" -> atan(x)
        "ln" -> { if (x <= 0) calcFail("لگاریتم عدد نامثبت تعریف نشده است"); ln(x) }
        "log" -> { if (x <= 0) calcFail("لگاریتم عدد نامثبت تعریف نشده است"); log10(x) }
        "log2" -> { if (x <= 0) calcFail("لگاریتم عدد نامثبت تعریف نشده است"); log2(x) }
        "exp" -> exp(x)
        "floor" -> floor(x)
        "ceil" -> ceil(x)
        "round" -> round(x)
        "pow" -> args[0].pow(args[1])
        "min" -> args.min()
        "max" -> args.max()
        else -> calcFail("تابع ناشناخته «$name»")
    }
    if (!out.isFinite()) calcFail("نتیجه خارج از بازهٔ مجاز است")
    return out
}

private class CalcParser(src: String) {
    private val tokens = calcTokenize(src)
    private var pos = 0

    fun parse(): Double {
        val v = parseExpr()
        if (pos != tokens.size) calcFail("بخش اضافی در انتهای عبارت")
        if (!v.isFinite()) calcFail("نتیجه خارج از بازهٔ مجاز است")
        return v
    }

    private fun peek(): CalcTok? = tokens.getOrNull(pos)
    private fun take(): CalcTok? = tokens.getOrNull(pos)?.also { pos += 1 }
    private fun expect(type: String) {
        val tok = take()
        if (tok == null || tok.type != type) {
            calcFail(if (type == ")") "پرانتز بستهٔ «)» پیدا نشد" else "«$type» مورد انتظار بود")
        }
    }

    private fun parseExpr(): Double {
        var v = parseTerm()
        while (true) {
            val tok = peek() ?: return v
            if (tok.type != "+" && tok.type != "-") return v
            take()
            val r = parseTerm()
            v = if (tok.type == "+") v + r else v - r
        }
    }

    private fun parseTerm(): Double {
        var v = parseUnary()
        while (true) {
            val tok = peek() ?: return v
            if (tok.type != "*" && tok.type != "/" && tok.type != "%") return v
            take()
            val r = parseUnary()
            v = when (tok.type) {
                "*" -> v * r
                else -> {
                    if (r == 0.0) calcFail("تقسیم بر صفر")
                    if (tok.type == "/") v / r else v % r
                }
            }
        }
    }

    private fun parseUnary(): Double {
        val tok = peek()
        if (tok != null && (tok.type == "+" || tok.type == "-")) {
            take()
            val v = parseUnary()
            return if (tok.type == "-") -v else v
        }
        return parsePower()
    }

    private fun parsePower(): Double {
        val base = parsePrimary()
        val tok = peek()
        if (tok != null && tok.type == "^") {
            take()
            val exp = parseUnary() // راست‌شرکت‌پذیر: 2^3^2 = 2^(3^2)
            val out = base.pow(exp)
            if (!out.isFinite()) calcFail("نتیجه خارج از بازهٔ مجاز است")
            return out
        }
        return base
    }

    private fun parsePrimary(): Double {
        val tok = take() ?: calcFail("عبارت ناقص است")
        when (tok.type) {
            "num" -> return tok.num
            "(" -> {
                val v = parseExpr()
                expect(")")
                return v
            }
            "id" -> {
                CALC_CONSTS[tok.text]?.let { return it }
                if (tok.text !in setOf(
                        "sqrt", "abs", "sin", "cos", "tan", "asin", "acos", "atan",
                        "ln", "log", "log2", "exp", "floor", "ceil", "round", "pow", "min", "max"
                    )
                ) calcFail("شناسهٔ ناشناخته «${tok.text}»")
                expect("(")
                val args = mutableListOf<Double>()
                if (peek()?.type != ")") {
                    args.add(parseExpr())
                    while (peek()?.type == ",") { take(); args.add(parseExpr()) }
                }
                expect(")")
                return calcApplyFunc(tok.text, args)
            }
            else -> calcFail("توکن غیرمنتظره در عبارت")
        }
    }
}

/** نمایش عدد: صحیح‌ها بدون اعشار؛ بقیه با ۱۲ رقم بامعنا و بدون صفرهای انتهایی. */
internal fun formatCalcNumber(x: Double): String {
    if (x == floor(x) && abs(x) < 1e15) return x.toLong().toString()
    val a = abs(x)
    if (a != 0.0 && (a >= 1e15 || a < 1e-9)) {
        return String.format(Locale.US, "%.9e", x).replace(Regex("\\.?0+e"), "e")
    }
    return BigDecimal(x).round(MathContext(12)).stripTrailingZeros().toPlainString()
}

/** ابزار calculate — محاسبهٔ امن آفلاین؛ خطاها به فارسی برگردانده می‌شوند. */
internal fun calculateExpression(expr: String?): String {
    val src = (expr ?: "").trim()
    if (src.isEmpty()) return "خطا: عبارت خالی است"
    if (src.length > 500) return "خطا: عبارت بیش از اندازه بلند است (حداکثر ۵۰۰ نویسه)"
    return try {
        "نتیجه: $src = " + formatCalcNumber(CalcParser(src).parse())
    } catch (e: CalcException) {
        e.message ?: "خطا: عبارت قابل محاسبه نیست"
    } catch (e: Exception) {
        "خطا: عبارت قابل محاسبه نیست"
    }
}

private data class UnitDef(val cat: String, val factor: Double = 1.0)

private val UNIT_CATEGORIES = mapOf("length" to "طول", "mass" to "جرم", "temperature" to "دما", "data" to "داده")

private val UNITS = mapOf(
    "mm" to UnitDef("length", 0.001), "cm" to UnitDef("length", 0.01), "m" to UnitDef("length", 1.0),
    "km" to UnitDef("length", 1000.0), "in" to UnitDef("length", 0.0254), "ft" to UnitDef("length", 0.3048),
    "yd" to UnitDef("length", 0.9144), "mi" to UnitDef("length", 1609.344),
    "mg" to UnitDef("mass", 1e-6), "g" to UnitDef("mass", 0.001), "kg" to UnitDef("mass", 1.0),
    "t" to UnitDef("mass", 1000.0), "oz" to UnitDef("mass", 0.028349523125), "lb" to UnitDef("mass", 0.45359237),
    "c" to UnitDef("temperature"), "f" to UnitDef("temperature"), "k" to UnitDef("temperature"),
    "b" to UnitDef("data", 1.0), "kb" to UnitDef("data", 1e3), "mb" to UnitDef("data", 1e6),
    "gb" to UnitDef("data", 1e9), "tb" to UnitDef("data", 1e12)
)

private val UNIT_ALIASES = mapOf(
    "میلی‌متر" to "mm", "میلیمتر" to "mm", "millimeter" to "mm",
    "سانتی‌متر" to "cm", "سانتیمتر" to "cm", "centimeter" to "cm",
    "متر" to "m", "meter" to "m",
    "کیلومتر" to "km", "kilometer" to "km",
    "اینچ" to "in", "inch" to "in",
    "فوت" to "ft", "foot" to "ft", "feet" to "ft",
    "یارد" to "yd", "yard" to "yd",
    "مایل" to "mi", "mile" to "mi",
    "میلی‌گرم" to "mg", "میلیگرم" to "mg", "milligram" to "mg",
    "گرم" to "g", "gram" to "g",
    "کیلوگرم" to "kg", "کیلو" to "kg", "kilogram" to "kg",
    "تن" to "t", "ton" to "t",
    "اونس" to "oz", "ounce" to "oz",
    "پوند" to "lb", "pound" to "lb",
    "سلسیوس" to "c", "سانتی‌گراد" to "c", "سانتیگراد" to "c", "celsius" to "c",
    "فارنهایت" to "f", "fahrenheit" to "f",
    "کلوین" to "k", "kelvin" to "k",
    "بایت" to "b", "byte" to "b",
    "کیلوبایت" to "kb", "kilobyte" to "kb",
    "مگابایت" to "mb", "megabyte" to "mb",
    "گیگابایت" to "gb", "gigabyte" to "gb",
    "ترابایت" to "tb", "terabyte" to "tb"
)

private fun normalizeUnit(u: String?): String? {
    val raw = (u ?: "").trim()
    val s = raw.lowercase(Locale.US)
    if (UNITS.containsKey(s)) return s
    return UNIT_ALIASES[raw] ?: UNIT_ALIASES[s]
}

private fun tempToKelvin(v: Double, unit: String): Double = when (unit) {
    "c" -> v + 273.15
    "f" -> (v + 459.67) * 5 / 9
    else -> v
}

private fun tempFromKelvin(v: Double, unit: String): Double = when (unit) {
    "c" -> v - 273.15
    "f" -> v * 9 / 5 - 459.67
    else -> v
}

/** ابزار unit_convert — تبدیل واحد آفلاین؛ پیام‌ها عین همتای JS. */
internal fun convertUnit(value: Double, from: String?, to: String?): String {
    if (!value.isFinite()) return "خطا: value باید عدد باشد"
    val src = normalizeUnit(from) ?: return "خطا: واحد ناشناخته «${(from ?: "").trim()}»"
    val dst = normalizeUnit(to) ?: return "خطا: واحد ناشناخته «${(to ?: "").trim()}»"
    val a = UNITS.getValue(src)
    val b = UNITS.getValue(dst)
    if (a.cat != b.cat) {
        return "خطا: واحدها هم‌جنس نیستند («$src» از دستهٔ ${UNIT_CATEGORIES[a.cat]} و «$dst» از دستهٔ ${UNIT_CATEGORIES[b.cat]})"
    }
    val out = if (a.cat == "temperature") tempFromKelvin(tempToKelvin(value, src), dst) else value * a.factor / b.factor
    if (!out.isFinite()) return "خطا: نتیجه خارج از بازهٔ مجاز است"
    return "تبدیل واحد: ${formatCalcNumber(value)} $src = ${formatCalcNumber(out)} $dst"
}

/** قیمت رمزارز: بزرگ‌تر از ۱ با جداکنندهٔ هزارگان و ۲ رقم اعشار؛ کوچک‌تر با ۸ رقم. */
internal fun formatCryptoPrice(v: Double): String =
    if (abs(v) >= 1) String.format(Locale.US, "%,.2f", v)
    else String.format(Locale.US, "%.8f", v).trimEnd('0').trimEnd('.')

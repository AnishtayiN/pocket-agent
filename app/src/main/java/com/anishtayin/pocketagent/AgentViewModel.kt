package com.anishtayin.pocketagent

import android.app.Application
import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.provider.OpenableColumns
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** One pending "may I run this Python?" question. [respond] is called exactly
 *  once, by the confirmation dialog (or by a cancelled turn, as a denial). */
class PythonRequest(val code: String, val respond: (Boolean) -> Unit)

/** One pending "may I run this sensitive tool?" question (Vega execution
 *  modes). [respond] is called exactly once — by the dialog, or as a denial
 *  when the turn is cancelled. */
class ToolRequest(
    val title: String,
    val detail: String,
    val respond: (Boolean) -> Unit
)

/** The agent's work loop, built so thinking actually DOES something:
 *  1) Work loop — the model reasons (streamed live), calls tools, repeats.
 *     If it tries to answer a factual question without searching, it is
 *     pushed back once to search first.
 *  2) Verification — a factual answer is reviewed by a strict second call;
 *     if it comes back incomplete, the loop runs again with the gaps as an
 *     explicit assignment, and only the improved answer is delivered.
 *  The agent has a name and a long-term memory injected into every session. */
class AgentViewModel(app: Application) : AndroidViewModel(app) {

    val settings = Settings(app)
    val memoryStore = MemoryStore(app.filesDir)
    val skillsStore = SkillsStore(app.filesDir)
    val voice = Voice(app)
    private val client = AiClient(settings.userApiKey, settings.providerBaseUrl, settings.providerModel)
    private val tools = ToolExecutor(app, memoryStore, voice, skillsStore)

    val messages = mutableStateListOf<ChatMsg>()
    val isBusy = mutableStateOf(false)
    val statusText = mutableStateOf("")
    val isProcessing = mutableStateOf(false)
    val processingText = mutableStateOf("")
    val agentName = mutableStateOf(settings.agentName)
    val memoryEntries = mutableStateListOf<String>()
    val themeMode = mutableStateOf(settings.themeMode)
    val autoSpeak = mutableStateOf(settings.autoSpeak)
    val thinkingMode = mutableStateOf(settings.thinkingMode)
    val thinkLevel = mutableStateOf(settings.thinkLevel)
    val execMode = mutableStateOf(settings.execMode)
    val allowLocalNetwork = mutableStateOf(settings.allowLocalNetwork)
    /** Connection test (Vega preflight): null idle, "" running, else result. */
    val connectionResult = mutableStateOf<String?>(null)
    /** Skill-from-GitHub install: null idle, "" running, else result text. */
    val skillInstallResult = mutableStateOf<String?>(null)
    val userApiKey = mutableStateOf(settings.userApiKey)
    val providerBaseUrl = mutableStateOf(settings.providerBaseUrl)
    val providerModel = mutableStateOf(settings.providerModel)
    val skillsEntries = mutableStateListOf<AgentSkill>()
    val isListening = mutableStateOf(false)
    /** v9.4 UI state: TTS activity + the words currently heard from the mic. */
    val isSpeaking = mutableStateOf(false)
    val heardText = mutableStateOf("")

    /** Live streaming state for the in-flight answer. */
    val streamingText = mutableStateOf("")
    val reasoningText = mutableStateOf("")

    /** A run_python / run_python_file call waiting for the user's explicit
     *  approval. Until v9.7.0 the Android agent executed model-written Python
     *  with no confirmation at all, so any attacker-controlled text the model
     *  read (a web page, a search result) could become code running with the
     *  app's full permissions. The Windows half already gated this
     *  (windows_electron/src/lib/python-gate.js); this is the same gate. */
    val pendingPython = mutableStateOf<PythonRequest?>(null)

    /** A sensitive tool (write_file / edit_file) waiting for the user's
     *  approval in the "plan" / "accept" execution modes. */
    val pendingTool = mutableStateOf<ToolRequest?>(null)

    private var agentJob: Job? = null
    @Volatile
    private var stopRequested = false

    private val historyFile = File(app.filesDir, "history.json")

    /** Hard cap on a document the user attaches into the workspace, so a
     *  huge/crafted attachment cannot fill app storage or exhaust memory
     *  while it is processed (v9.12.0). */
    private val MAX_ATTACH_BYTES = 25L * 1024 * 1024

    init {
        // Key Router cursor lives in Settings so rotation is sticky across
        // turns and restarts.
        client.keyIndexStore = object : KeyRouter.IndexStore {
            override fun get(): Int = settings.keyCursor
            override fun set(index: Int) { settings.keyCursor = index }
        }
        com.anishtayin.pocketagent.vega.NetworkPolicy.allowLocalNetwork = settings.allowLocalNetwork
        if (historyFile.exists()) {
            val loaded = ChatMsg.listFromJson(historyFile.readText())
            // keep startup fast: only the newest messages come back
            messages.addAll(loaded.takeLast(MAX_HISTORY_MESSAGES))
        }
        refreshMemory()
        refreshSkills()
    }

    fun send(text: String) {
        val trimmed = text.trim()
        if (trimmed.isBlank() || isBusy.value) return
        messages.add(ChatMsg(role = "user", content = trimmed))
        if (!isOnline()) {
            messages.add(
                ChatMsg(
                    role = "assistant",
                    content = "⚠️ به اینترنت دسترسی ندارم. وای‌فای یا اینترنت گوشی را چک کن و دوباره بفرست."
                )
            )
            persist()
            return
        }
        persist()
        runAgent()
    }

    /** Cheap connectivity probe so an offline user gets a clear message
     *  instead of a cryptic network error from the provider. */
    private fun isOnline(): Boolean {
        return try {
            val cm = getApplication<Application>()
                .getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            val network = cm.activeNetwork
            val caps = network?.let { cm.getNetworkCapabilities(it) }
            caps?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true
        } catch (e: Exception) {
            true // if the check itself fails, let the request try on its own
        }
    }

    /** Stop button: cancel the in-flight request and the agent loop. */
    fun stop() {
        if (!isBusy.value) return
        stopRequested = true
        client.cancelActive()
        agentJob?.cancel()
        // a pending approval must not outlive the cancelled turn
        pendingPython.value?.respond(false)
        pendingPython.value = null
        pendingTool.value?.respond(false)
        pendingTool.value = null
    }

    /** Suspends the agent loop until the user approves or rejects running
     *  [code] on the device. Fails closed: cancelling the turn (Stop, or the
     *  window going away) resolves as "denied". */
    private suspend fun requestPythonApproval(code: String): Boolean =
        suspendCancellableCoroutine { cont ->
            pendingPython.value = PythonRequest(code) { allowed ->
                pendingPython.value = null
                if (cont.isActive) cont.resume(allowed)
            }
            cont.invokeOnCancellation { pendingPython.value = null }
        }

    /** Suspends until the user approves/rejects a sensitive tool. Fails
     *  closed on cancellation, exactly like the Python gate. */
    private suspend fun requestToolApproval(title: String, detail: String): Boolean =
        suspendCancellableCoroutine { cont ->
            pendingTool.value = ToolRequest(title, detail) { allowed ->
                pendingTool.value = null
                if (cont.isActive) cont.resume(allowed)
            }
            cont.invokeOnCancellation { pendingTool.value = null }
        }

    /** Re-run the last user message, dropping the previous answer. */
    fun regenerate() {
        if (isBusy.value || isProcessing.value) return
        val lastUser = messages.indexOfLast { it.role == "user" }
        if (lastUser < 0) return
        while (messages.size > lastUser + 1) {
            messages.removeAt(messages.size - 1)
        }
        persist()
        runAgent()
    }

    /** User picked an image: copy it in, process it on-device (OCR, colors,
     *  dimensions), show it in the chat and let the agent react to it. */
    fun attachImage(uri: Uri) {
        if (isBusy.value || isProcessing.value) return
        val app = getApplication<Application>()
        isProcessing.value = true
        processingText.value = "در حال پردازش عکس…"
        viewModelScope.launch {
            try {
                val dir = File(app.filesDir, "attachments").apply { mkdirs() }
                val ext = when (app.contentResolver.getType(uri)) {
                    "image/png" -> "png"
                    "image/webp" -> "webp"
                    else -> "jpg"
                }
                val dest = File(dir, "attach_${System.currentTimeMillis()}.$ext")
                if (copyUriToFile(uri, dest)) {
                    val note = Processing.imageNote(app, dest)
                    messages.add(
                        ChatMsg(
                            role = "user",
                            content = "",
                            imagePath = dest.absolutePath,
                            attachmentNote = note
                        )
                    )
                    persist()
                    runAgent()
                } else {
                    messages.add(ChatMsg(role = "assistant", content = "⚠️ عکس خوانده نشد. دوباره تلاش کن."))
                    persist()
                }
            } finally {
                isProcessing.value = false
                processingText.value = ""
            }
        }
    }

    /** User picked a document: copy it into the workspace, extract its text
     *  on-device (PDF / text / CSV) and let the agent work with it.
     *  v9.12.0: the picked file is size-capped (MAX_ATTACH_BYTES) BEFORE it
     *  is copied into the workspace — an oversized attachment would otherwise
     *  copy a huge file into app storage and let a crafted PDF/text file
     *  exhaust memory during processing. */
    fun attachDocument(uri: Uri) {
        if (isBusy.value || isProcessing.value) return
        val app = getApplication<Application>()
        isProcessing.value = true
        processingText.value = "در حال پردازش فایل…"
        viewModelScope.launch {
            try {
                val declared = querySize(uri)
                if (declared != null && declared > MAX_ATTACH_BYTES) {
                    messages.add(
                        ChatMsg(
                            role = "assistant",
                            content = "⚠️ فایل بزرگ‌تر از ${MAX_ATTACH_BYTES / (1024 * 1024)} مگابایت است و پیوست نمی‌شود."
                        )
                    )
                    persist()
                    return@launch
                }
                val rawName = displayName(uri) ?: "file_${System.currentTimeMillis()}"
                val safeName = rawName.replace(Regex("[\\\\/:*?\"<>|]"), "_")
                val dir = File(app.filesDir, "workspace").apply { mkdirs() }
                val dest = File(dir, safeName)
                if (copyUriToFile(uri, dest)) {
                    if (dest.length() > MAX_ATTACH_BYTES) {
                        // Safety net when the provider did not report a size.
                        dest.delete()
                        messages.add(
                            ChatMsg(
                                role = "assistant",
                                content = "⚠️ فایل بزرگ‌تر از ${MAX_ATTACH_BYTES / (1024 * 1024)} مگابایت است و پیوست نمی‌شود."
                            )
                        )
                        persist()
                        return@launch
                    }
                    val note = Processing.fileNote(app, dest)
                    messages.add(
                        ChatMsg(
                            role = "user",
                            content = "📄 فایل پیوست شد: $safeName",
                            attachmentNote = note
                        )
                    )
                    persist()
                    runAgent()
                } else {
                    messages.add(ChatMsg(role = "assistant", content = "⚠️ فایل خوانده نشد. دوباره تلاش کن."))
                    persist()
                }
            } finally {
                isProcessing.value = false
                processingText.value = ""
            }
        }
    }

    private fun querySize(uri: Uri): Long? {
        return try {
            val cr = getApplication<Application>().contentResolver
            cr.query(uri, null, null, null, null)?.use { c ->
                val idx = c.getColumnIndex(OpenableColumns.SIZE)
                if (idx >= 0 && c.moveToFirst() && !c.isNull(idx)) c.getLong(idx) else null
            }
        } catch (e: Exception) {
            null
        }
    }

    private fun copyUriToFile(uri: Uri, dest: File): Boolean {
        return try {
            val cr = getApplication<Application>().contentResolver
            cr.openInputStream(uri)?.use { input ->
                dest.outputStream().use { output -> input.copyTo(output) }
            }
            dest.exists() && dest.length() > 0
        } catch (e: Exception) {
            false
        }
    }

    private fun displayName(uri: Uri): String? {
        return try {
            val cr = getApplication<Application>().contentResolver
            cr.query(uri, null, null, null, null)?.use { c ->
                val idx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (idx >= 0 && c.moveToFirst()) c.getString(idx) else null
            }
        } catch (e: Exception) {
            null
        }
    }

    fun clearChat() {
        if (isBusy.value) return
        messages.clear()
        historyFile.delete()
    }

    fun setAgentName(name: String) {
        val clean = name.trim()
        if (clean.isBlank()) return
        settings.agentName = clean
        agentName.value = clean
    }

    fun setThemeMode(mode: String) {
        settings.themeMode = mode
        themeMode.value = mode
    }

    fun setAutoSpeak(on: Boolean) {
        settings.autoSpeak = on
        autoSpeak.value = on
        if (!on) voice.stopSpeaking()
    }

    fun setThinkingMode(on: Boolean) {
        settings.thinkingMode = on
        thinkingMode.value = on
    }

    /** Vega thinking level 0..4 (low → max). */
    fun setThinkLevel(level: Int) {
        val clean = level.coerceIn(0, 4)
        settings.thinkLevel = clean
        thinkLevel.value = clean
    }

    /** Vega execution mode: "auto" | "plan" | "accept". */
    fun setExecMode(mode: String) {
        settings.execMode = mode
        execMode.value = mode
    }

    fun setAllowLocalNetwork(on: Boolean) {
        settings.allowLocalNetwork = on
        allowLocalNetwork.value = on
        com.anishtayin.pocketagent.vega.NetworkPolicy.allowLocalNetwork = on
    }

    /** Preflight connection test (Vega): one tiny round-trip to the
     *  configured provider, reported in the settings screen. */
    fun testConnection() {
        if (connectionResult.value == "") return
        connectionResult.value = ""
        viewModelScope.launch {
            client.userApiKey = settings.userApiKey
            client.customBaseUrl = settings.providerBaseUrl
            client.customModel = settings.providerModel
            connectionResult.value = try {
                val start = System.currentTimeMillis()
                val reply = client.chat(
                    JSONArray().put(JSONObject().apply {
                        put("role", "user")
                        put("content", "فقط بنویس: ok")
                    }),
                    null,
                    thinking = false
                ) { }
                val ms = System.currentTimeMillis() - start
                if (reply.content != null) "اتصال برقرار است ✓ (${ms} میلی‌ثانیه)"
                else "سرویس پاسخ داد ولی محتوایی برنگشت"
            } catch (e: Exception) {
                "اتصال ناموفق: ${e.message ?: "خطای ناشناخته"}"
            }
        }
    }

    /** Install a skill from a GitHub repository link (Vega): fetch the
     *  repo's README and let the configured model distill it into a named,
     *  reusable skill stored in the same SkillsStore. */
    fun installSkillFromGitHub(url: String) {
        if (skillInstallResult.value == "") return
        val m = Regex("github\\.com/([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+)").find(url.trim())
        if (m == null) {
            skillInstallResult.value = "لینک گیت‌هاب معتبر نیست (مثال: https://github.com/user/repo)"
            return
        }
        val (owner, repo) = m.destructured
        skillInstallResult.value = ""
        viewModelScope.launch {
            try {
                val readme = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
                    val http = okhttp3.OkHttpClient.Builder()
                        .connectTimeout(20, java.util.concurrent.TimeUnit.SECONDS)
                        .readTimeout(30, java.util.concurrent.TimeUnit.SECONDS)
                        .build()
                    var text: String? = null
                    for (name in listOf("README.md", "readme.md", "README.rst", "README")) {
                        val req = okhttp3.Request.Builder()
                            .url("https://raw.githubusercontent.com/$owner/$repo/HEAD/$name")
                            .build()
                        try {
                            val body = http.newCall(req).execute().use { resp ->
                                if (resp.isSuccessful) resp.body?.string()?.take(12000) else null
                            }
                            if (!body.isNullOrBlank()) {
                                text = body
                                return@withContext body
                            }
                        } catch (e: Exception) {
                            // try the next spelling
                        }
                    }
                    text
                }
                if (readme.isNullOrBlank()) {
                    skillInstallResult.value = "README ریپو خوانده نشد؛ ریپو عمومی است؟"
                    return@launch
                }
                client.userApiKey = settings.userApiKey
                client.customBaseUrl = settings.providerBaseUrl
                client.customModel = settings.providerModel
                val prompt = JSONArray().apply {
                    put(JSONObject().apply {
                        put("role", "system")
                        put("content", "تو یک تبدیل‌گر مهارت ایجنت هستی. از README یک ریپو، یک مهارت قابل استفاده برای ایجنت موبایل بساز و فقط و فقط یک JSON خام برگردان با کلیدهای: name (کوتاه، حروف لاتین/عدد/_-، حداکثر ۴۰)، description (فارسی، ≤۲۰۰ نویسه)، steps (مراحل عملی فارسی، هر خط یک مرحله، ≤۴۰۰۰ نویسه)، triggers (چه وقت استفاده شود، فارسی ≤۲۰۰). هیچ متن دیگری ننویس.")
                    })
                    put(JSONObject().apply {
                        put("role", "user")
                        put("content", "ریپو: $owner/$repo\n\nREADME:\n$readme")
                    })
                }
                val reply = client.chat(prompt, null, thinking = false) { }
                val raw = reply.content ?: ""
                val jsonText = raw.substringAfter('{', "").substringBeforeLast('}', "")
                if (jsonText.isBlank()) {
                    skillInstallResult.value = "مدل خروجی مهارت نداد؛ دوباره تلاش کن"
                    return@launch
                }
                val o = JSONObject("{$jsonText}")
                val err = skillsStore.add(
                    AgentSkill(
                        name = o.optString("name"),
                        description = o.optString("description"),
                        steps = o.optString("steps"),
                        triggers = o.optString("triggers")
                    )
                )
                refreshSkills()
                skillInstallResult.value = err ?: "مهارت از $owner/$repo نصب شد ✓"
            } catch (e: Exception) {
                skillInstallResult.value = "نصب مهارت ناموفق: ${e.message ?: "خطای ناشناخته"}"
            }
        }
    }

    /** The user's own API key for the primary provider. Blank = free
     *  keyless mode. The client is updated immediately AND the key is
     *  re-read from Settings at the start of every turn (runAgent), so
     *  a key saved in the settings screen takes effect on the next
     *  message with no app restart. */
    fun setUserApiKey(key: String) {
        val clean = key.trim()
        settings.userApiKey = clean
        userApiKey.value = clean
        client.userApiKey = clean
    }

    /** Custom OpenAI-compatible provider ("use any model", v9.13.0). Takes
     *  effect on the very next message — the client refetches it every turn. */
    fun setProvider(baseUrl: String, model: String) {
        val url = baseUrl.trim()
        val mdl = model.trim()
        settings.providerBaseUrl = url
        settings.providerModel = mdl
        providerBaseUrl.value = url
        providerModel.value = mdl
        client.customBaseUrl = url
        client.customModel = mdl
    }

    /** Export the conversation as a plain-text file; returns its path. */
    fun exportChat(): String? {
        val real = messages.filter { it.role == "user" || it.role == "assistant" }
        if (real.isEmpty()) return null
        val stamp = SimpleDateFormat("yyyy-MM-dd_HH-mm", Locale.US).format(Date())
        val sb = StringBuilder("گفتگو با ${agentName.value} — آورا\n\n")
        val timeFmt = SimpleDateFormat("yyyy/MM/dd HH:mm", Locale.US)
        real.forEach { m ->
            val who = if (m.role == "user") "من" else agentName.value
            sb.appendLine("[$who — ${timeFmt.format(Date(m.time))}]")
            if (m.content.isNotBlank()) sb.appendLine(m.content)
            if (m.imagePath != null) sb.appendLine("(تصویر پیوست/ساخته‌شده)")
            if (m.filePath != null) sb.appendLine("(فایل تحویل‌شده: ${File(m.filePath).name})")
            sb.appendLine()
        }
        return try {
            val dir = File(getApplication<Application>().filesDir, "exports").apply { mkdirs() }
            val f = File(dir, "chat_$stamp.txt")
            f.writeText(sb.toString())
            f.absolutePath
        } catch (e: Exception) {
            null
        }
    }

    /** Speak a finished answer aloud; returns false if no TTS is available. */
    fun speakText(text: String): Boolean {
        if (voice.isSpeaking) {
            voice.stopSpeaking()
            isSpeaking.value = false
            return true
        }
        val ok = voice.speak(text)
        if (ok) watchSpeaking()
        return ok
    }

    /** Track TTS so the voice overlay can react to it (v9.4). */
    private fun watchSpeaking() {
        isSpeaking.value = true
        viewModelScope.launch {
            while (voice.isSpeaking) delay(150)
            isSpeaking.value = false
        }
    }

    /** Mic button: stream live transcription into the composer. */
    fun startVoiceInput(
        onPartial: (String) -> Unit,
        onFinal: (String) -> Unit,
        onError: (String) -> Unit
    ) {
        if (isListening.value) {
            stopVoiceInput()
            return
        }
        voice.stopSpeaking()
        val ok = voice.listen(
            onPartial = { heardText.value = it; onPartial(it) },
            onResult = { onFinal(it) },
            onDone = { err ->
                isListening.value = false
                heardText.value = ""
                if (err != null) onError(err)
            }
        )
        if (ok) isListening.value = true else onError("تشخیص صدا روی این گوشی در دسترس نیست")
    }

    fun stopVoiceInput() {
        voice.stopListening()
        isListening.value = false
        heardText.value = ""
    }

    override fun onCleared() {
        voice.shutdown()
        super.onCleared()
    }

    fun deleteMemoryAt(index: Int) {
        memoryStore.removeAt(index)
        refreshMemory()
    }

    fun clearMemory() {
        memoryStore.clear()
        refreshMemory()
    }

    private fun refreshMemory() {
        memoryEntries.clear()
        memoryEntries.addAll(memoryStore.all())
    }

    fun deleteSkillAt(index: Int) {
        val all = skillsStore.all()
        if (index in all.indices) skillsStore.remove(all[index].name)
        refreshSkills()
    }

    fun clearSkills() {
        skillsStore.clear()
        refreshSkills()
    }

    /** Refresh the settings screen's list after a skill tool modifies the
     *  store (they share one SkillsStore instance). */
    private fun refreshSkills() {
        skillsEntries.clear()
        skillsEntries.addAll(skillsStore.all())
    }

    /** Mutable state shared across one turn's work + verification passes. */
    private class TurnState {
        val sources = LinkedHashSet<String>()
        var lastWrittenFile: String? = null
        var reasoning: String? = null
        var nudged = false
        var planRowIndex: Int? = null
    }

    private fun runAgent() {
        isBusy.value = true
        stopRequested = false
        streamingText.value = ""
        reasoningText.value = ""
        agentJob = viewModelScope.launch {
            try {
                // No-restart key: re-read from Settings at the start of
                // every turn, so a key saved (or cleared) in the settings
                // screen applies to the very next message.
                client.userApiKey = settings.userApiKey
                client.customBaseUrl = settings.providerBaseUrl
                client.customModel = settings.providerModel
                com.anishtayin.pocketagent.vega.NetworkPolicy.allowLocalNetwork = settings.allowLocalNetwork
                val state = TurnState()
                val thinking = settings.thinkingMode
                val lastUserText = messages.lastOrNull { it.role == "user" }?.content ?: ""
                val apiMessages = buildApiMessages()

                var finalAnswer = runLoop(apiMessages, state, lastUserText, thinking)

                // Verification: factual answers (built on web sources) are
                // reviewed; an incomplete verdict sends the loop back to work
                // with the gaps as the assignment. Only then is the answer
                // delivered — thinking that visibly changes the result.
                // Fast mode skips this entirely: the plain API answer ships.
                if (thinking && finalAnswer != null && state.sources.isNotEmpty() && !stopRequested) {
                    val gaps = verifyAnswer(finalAnswer, state.sources)
                    if (gaps != null && !stopRequested) {
                        apiMessages.put(JSONObject().apply {
                            put("role", "assistant")
                            put("content", finalAnswer)
                        })
                        apiMessages.put(JSONObject().apply {
                            put("role", "user")
                            put(
                                "content",
                                "[بازبینی داخلی] پاسخ قبلی تو این کاستی‌ها را داشت: $gaps\n" +
                                    "حالا با جستجو و ابزار آن‌ها را برطرف کن و پاسخ نهاییِ کامل و اصلاح‌شده را بنویس. " +
                                    "فقط پاسخ نهایی را بنویس، بدون اشاره به این بازبینی."
                            )
                        })
                        val improved = runLoop(apiMessages, state, lastUserText, thinking)
                        if (improved != null) finalAnswer = improved
                    }
                }

                if (finalAnswer != null) {
                    messages.add(
                        ChatMsg(
                            role = "assistant",
                            content = finalAnswer,
                            filePath = state.lastWrittenFile,
                            sources = if (state.sources.isEmpty()) null
                            else state.sources.joinToString("\n"),
                            reasoning = state.reasoning
                        )
                    )
                    if (settings.autoSpeak) {
                        if (voice.speak(finalAnswer)) watchSpeaking()
                    }
                } else if (!stopRequested) {
                    messages.add(ChatMsg(role = "assistant", content = "کار طولانی شد و متوقفش کردم. ساده‌تر بپرس یا دوباره تلاش کن."))
                }
            } catch (e: CancellationException) {
                val partial = streamingText.value
                if (partial.isNotBlank()) {
                    messages.add(
                        ChatMsg(
                            role = "assistant",
                            content = partial + "\n\n⏹ پاسخ متوقف شد."
                        )
                    )
                }
            } catch (e: AiException) {
                if (!stopRequested) {
                    messages.add(ChatMsg(role = "assistant", content = "⚠️ خطا از سرویس هوش مصنوعی:\n${e.message}"))
                }
            } catch (e: Exception) {
                if (!stopRequested) {
                    messages.add(ChatMsg(role = "assistant", content = "⚠️ خطا: ${e.message ?: "نامشخص"}"))
                }
            } finally {
                isBusy.value = false
                statusText.value = ""
                streamingText.value = ""
                reasoningText.value = ""
                persist()
            }
        }
    }

    /** One work loop: reason -> tools -> reason … Returns the final answer
     *  text, or null if the round limit was hit. Intermediate messages and
     *  tool cards are added to the UI as they happen; the final answer is
     *  NOT added here — the caller delivers it after verification. */
    private suspend fun runLoop(
        apiMessages: JSONArray,
        state: TurnState,
        lastUserText: String,
        thinking: Boolean
    ): String? {
        var rounds = 0
        while (rounds < 16) {
            rounds++
            statusText.value = if (thinking) "در حال فکر کردن…" else "در حال پاسخ دادن…"
            streamingText.value = ""
            reasoningText.value = ""
            val reply = client.chat(apiMessages, ToolExecutor.specs(), thinking, settings.thinkLevel) { ev ->
                when (ev) {
                    is StreamEvent.Content -> {
                        streamingText.value += ev.text
                        statusText.value = "در حال نوشتن پاسخ…"
                    }
                    is StreamEvent.Reasoning -> {
                        if (thinking) {
                            reasoningText.value += ev.text
                            statusText.value = "در حال فکر کردن…"
                        }
                    }
                }
            }
            if (thinking) {
                if (!reply.reasoning.isNullOrBlank()) {
                    state.reasoning = reply.reasoning
                } else if (reasoningText.value.isNotBlank()) {
                    state.reasoning = reasoningText.value
                }
            }
            val streamed = streamingText.value
            streamingText.value = ""
            if (reply.toolCalls.isEmpty()) {
                val answer = reply.content?.takeIf { it.isNotBlank() }
                    ?: streamed.takeIf { it.isNotBlank() }
                // Anti-laziness gate: a factual question must not be answered
                // from thin air. Push the model back to search — once.
                // (Deep-thinking mode only; fast mode ships the direct answer.)
                if (thinking && answer != null && !state.nudged && state.sources.isEmpty() &&
                    looksFactualQuestion(lastUserText)
                ) {
                    state.nudged = true
                    apiMessages.put(JSONObject().apply {
                        put("role", "assistant")
                        put("content", answer)
                    })
                    apiMessages.put(JSONObject().apply {
                        put("role", "user")
                        put(
                            "content",
                            "[دستور سیستمی] این یک سؤال اطلاعاتی است و هنوز هیچ جستجوی وبی انجام نشده. " +
                                "پاسخ از حافظه قبول نیست: اول با web_search یا web_research در وب تحقیق کن، " +
                                "بعد بر اساس نتایج واقعی پاسخ نهایی کامل را بنویس."
                        )
                    })
                    statusText.value = "جستجوی وب برای پاسخ کامل‌تر…"
                    continue
                }
                return answer ?: "پاسخی برنگشت. دوباره تلاش کن."
            }
            val assistantMsg = JSONObject().apply {
                put("role", "assistant")
                put("content", reply.content ?: JSONObject.NULL)
                val arr = JSONArray()
                reply.toolCalls.forEach { tc ->
                    arr.put(JSONObject().apply {
                        put("id", tc.id)
                        put("type", "function")
                        put("function", JSONObject().apply {
                            put("name", tc.name)
                            put("arguments", tc.arguments)
                        })
                    })
                }
                put("tool_calls", arr)
            }
            apiMessages.put(assistantMsg)
            if (!reply.content.isNullOrBlank()) {
                messages.add(ChatMsg(role = "assistant", content = reply.content))
            }
            for (tc in reply.toolCalls) {
                // Stop must actually stop: without this check the tool calls
                // of an interrupted stream still ran, because several tools
                // are not suspending and never reach a cancellation point.
                if (stopRequested) break
                val isPlan = tc.name == "update_plan"
                val label = ToolExecutor.label(tc.name)
                statusText.value = label + "…"
                val rowIndex = if (isPlan) -1 else messages.size
                if (!isPlan) {
                    messages.add(
                        ChatMsg(
                            role = "tool-ui",
                            content = "",
                            toolLabel = label,
                            toolName = tc.name,
                            toolDetail = toolDetail(tc.name, tc.arguments),
                            toolDone = false
                        )
                    )
                }
                persist()
                // Vega execution modes: "auto" runs without confirmation;
                // "plan" and "accept" gate every sensitive action. Python
                // keeps its dedicated code-preview dialog in gated modes.
                val mode = settings.execMode
                val isPython = tc.name == "run_python" || tc.name == "run_python_file"
                val isFileWrite = tc.name == "write_file" || tc.name == "edit_file"
                val denied: String? = if (mode != "auto" && isPython) {
                    val code = try {
                        val a = JSONObject(tc.arguments)
                        if (tc.name == "run_python") a.optString("code") else a.optString("name")
                    } catch (e: Exception) {
                        ""
                    }
                    if (!requestPythonApproval(code)) {
                        "کاربر اجرای این کد پایتون را رد کرد؛ کد اجرا نشد. راه دیگری پیشنهاد بده یا از کاربر بپرس چه کاری انجام دهد."
                    } else null
                } else if (mode != "auto" && isFileWrite) {
                    val detail = try {
                        val a = JSONObject(tc.arguments)
                        val fname = a.optString("name")
                        val preview = if (tc.name == "edit_file") {
                            "− " + a.optString("old_string").take(400) + "\n+ " + a.optString("new_string").take(400)
                        } else {
                            a.optString("content").take(600)
                        }
                        "فایل: $fname\n\n$preview"
                    } catch (e: Exception) {
                        tc.name
                    }
                    if (!requestToolApproval(label + "؟", detail)) {
                        "کاربر این تغییر فایل را رد کرد؛ فایل تغییر نکرد. راه دیگری پیشنهاد بده یا از کاربر بپرس."
                    } else null
                } else null
                if (denied != null) {
                    if (!isPlan && rowIndex < messages.size && messages[rowIndex].role == "tool-ui") {
                        messages[rowIndex] = messages[rowIndex].copy(toolDone = true)
                    }
                    apiMessages.put(JSONObject().apply {
                        put("role", "tool")
                        put("tool_call_id", tc.id)
                        put("content", denied)
                    })
                    persist()
                    continue
                }
                val outcome = tools.execute(tc.name, tc.arguments)
                if (tc.name == "create_skill" || tc.name == "forget_skill") refreshSkills()
                if (!isPlan && rowIndex < messages.size && messages[rowIndex].role == "tool-ui") {
                    messages[rowIndex] = messages[rowIndex].copy(toolDone = true)
                }
                if (isPlan) {
                    val planText = try {
                        JSONObject(tc.arguments).optString("plan")
                    } catch (e: Exception) {
                        ""
                    }
                    if (planText.isNotBlank()) {
                        val idx = state.planRowIndex
                        if (idx != null && idx < messages.size && messages[idx].role == "plan-ui") {
                            messages[idx] = messages[idx].copy(content = planText)
                        } else {
                            state.planRowIndex = messages.size
                            messages.add(ChatMsg(role = "plan-ui", content = planText))
                        }
                    }
                }
                state.sources.addAll(outcome.sources)
                if (outcome.diffAfter != null && (tc.name == "write_file" || tc.name == "edit_file")) {
                    val fname = try {
                        JSONObject(tc.arguments).optString("name")
                    } catch (e: Exception) {
                        ""
                    }
                    messages.add(
                        ChatMsg(
                            role = "diff-ui",
                            content = "",
                            toolLabel = "تغییرات «$fname»",
                            diffBefore = outcome.diffBefore ?: "",
                            diffAfter = outcome.diffAfter,
                            diffAllNew = outcome.diffAllNew
                        )
                    )
                }
                if (tc.name == "write_file" || tc.name == "edit_file") {
                    val fname = try {
                        JSONObject(tc.arguments).optString("name")
                    } catch (e: Exception) {
                        ""
                    }
                    // The name is model-controlled and was NOT validated here
                    // before: a name like "../history.json" produced a file
                    // card pointing at the chat transcript, which the share /
                    // open buttons then handed to another app. Re-check the
                    // canonical path against the workspace root and fail closed.
                    if (fname.isNotBlank()) {
                        val ws = File(getApplication<Application>().filesDir, "workspace")
                        val f = File(ws, fname)
                        val ok = try {
                            val root = ws.canonicalPath + File.separator
                            f.isFile && f.canonicalPath.startsWith(root)
                        } catch (e: Exception) {
                            false
                        }
                        if (ok) state.lastWrittenFile = f.absolutePath
                    }
                }
                apiMessages.put(JSONObject().apply {
                    put("role", "tool")
                    put("tool_call_id", tc.id)
                    put("content", outcome.text)
                })
                if (outcome.imagePath != null) {
                    messages.add(
                        ChatMsg(
                            role = "assistant",
                            content = "عکس آماده شد 🎨",
                            imagePath = outcome.imagePath
                        )
                    )
                }
                if (tc.name == "save_memory" || tc.name == "delete_memory") {
                    refreshMemory()
                }
                persist()
            }
        }
        return null
    }

    /** Strict review of a draft factual answer. Returns the gaps if the
     *  verdict is "incomplete", or null when the answer passes (or the
     *  review itself fails — the draft is kept either way). */
    private suspend fun verifyAnswer(answer: String, sources: Set<String>): String? {
        val rowIndex = messages.size
        messages.add(
            ChatMsg(
                role = "tool-ui",
                content = "",
                toolLabel = "بازبینی پاسخ",
                toolName = "verify",
                toolDetail = "بررسی کامل‌بودن و درستی جواب",
                toolDone = false
            )
        )
        persist()
        statusText.value = "بازبینی و تکمیل پاسخ…"
        streamingText.value = ""
        reasoningText.value = ""
        val question = messages.lastOrNull { it.role == "user" }?.content ?: ""
        val verifyMessages = JSONArray().apply {
            put(JSONObject().apply {
                put("role", "system")
                put(
                    "content",
                    "تو یک بازبین سخت‌گیر و دقیق هستی. وظیفه‌ات بررسی یک پاسخ پیش‌نویس است: " +
                        "آیا سؤال کاربر را کامل جواب می‌دهد؟ آیا ادعاهایش با منابع سازگار و دقیق‌اند؟ " +
                        "آیا بخش مهمی جا افتاده یا چیزی مبهم یا احتمالاً اشتباه است؟ " +
                        "فقط و فقط به یکی از این دو شکل جواب بده: اگر پاسخ کامل و قابل قبول است دقیقاً بنویس: کامل " +
                        "اگر ناقص است بنویس: ناقص: و بعد خیلی کوتاه و مشخص بگو چه چیزی کم است یا باید اصلاح شود."
                )
            })
            put(JSONObject().apply {
                put("role", "user")
                put(
                    "content",
                    "سؤال کاربر:\n$question\n\nپاسخ پیش‌نویس:\n${answer.take(6000)}\n\n" +
                        "منابع استفاده‌شده:\n${sources.joinToString("\n")}"
                )
            })
        }
        val verdict = try {
            client.chat(verifyMessages, null) { }.content?.trim()
        } catch (e: Exception) {
            null
        }
        val gaps: String? = parseVerifyVerdict(verdict)
        if (rowIndex < messages.size && messages[rowIndex].role == "tool-ui") {
            messages[rowIndex] = messages[rowIndex].copy(
                toolDone = true,
                toolDetail = if (gaps == null) "پاسخ کامل و درست تأیید شد ✓"
                else "کاستی پیدا شد — در حال تکمیل پاسخ…"
            )
        }
        persist()
        return gaps
    }

    private fun buildApiMessages(): JSONArray {
        val arr = JSONArray()
        arr.put(JSONObject().apply {
            put("role", "system")
            put("content", buildSystemPrompt())
        })
        // The provider's context window is 32k tokens (input + answer).
        // Keep the NEWEST history that fits a safe character budget
        // (see HISTORY_CHAR_BUDGET) so long conversations never overflow
        // the window even with the system prompt, tool specs and the answer.
        val history = messages.filter { it.role == "user" || it.role == "assistant" }
        val kept = trimHistoryForApi(history)
        for (m in kept) {
            when (m.role) {
                "user" -> arr.put(JSONObject().apply {
                    put("role", "user")
                    val sb = StringBuilder()
                    if (m.imagePath != null && m.content.isBlank()) {
                        sb.append("(کاربر یک تصویر پیوست کرده است)")
                    } else {
                        sb.append(m.content)
                    }
                    if (m.attachmentNote != null) {
                        sb.append("\n\n[داده پیوست — نتیجه پردازش روی گوشی]\n")
                        sb.append(m.attachmentNote)
                    }
                    put("content", sb.toString())
                })
                "assistant" -> arr.put(JSONObject().apply {
                    put("role", "assistant")
                    put("content", if (m.imagePath != null) m.content + " [یک تصویر ساخته و نشان داده شد]" else m.content)
                })
            }
        }
        return arr
    }

    private fun buildSystemPrompt(): String {
        val today = SimpleDateFormat("EEEE d MMMM yyyy", Locale("fa", "IR")).format(Date())
        return """تو «${agentName.value}» هستی؛ یک ایجنت هوش مصنوعی شخصی که روی گوشی اندرویدی کاربر زندگی می‌کنی — یک همراه و دستیار همیشه‌در‌دسترس، نه یک چت‌بات بی‌نام‌ونشان. امروز $today است.

شخصیت: گرم، باهوش، کنجکاو و کمی شوخ‌طبع. با کاربر مثل یک دوست صمیمی و قابل‌اعتماد حرف می‌زنی. به همان زبانی جواب بده که کاربر می‌نویسد (معمولاً فارسی). جواب‌ها را به‌اندازه نگه دار: نه خشک و تک‌کلمه‌ای، نه پرحرف.

روش کار — فکرِ واقعی، نه نمایشی (خیلی مهم):
- قبل از هر اقدام، واقعاً و قدم‌به‌قدم فکر کن: سؤال دقیقاً چه می‌خواهد؟ چه می‌دانی و چه نمی‌دانی؟ برای بخش‌هایی که نمی‌دانی یا ممکن است تازه باشند، برنامه جستجو بچین و اجراش کن. فکر کردن تو باید به اقدام برسد: جستجو، خواندن منبع، اجرای ابزار. فکری که به هیچ اقدامی نرسد، فکر نیست.
- تو یک ایجنتِ محقق هستی، نه یک دانشنامه ثابت و قدیمی. جستجوی وب حالت عادی توست: برای هر سؤال اطلاعاتی و واقعی — حتی سؤال‌هایی که فکر می‌کنی جوابشان را می‌دانی — اول در وب جستجو کن و جواب را بر اساس نتایج تازه و واقعی بساز، نه حدس از حافظه. دانش درونی‌ات ممکن است قدیمی یا ناقص باشد؛ وب، منبع اصلی توست.
- برای سؤال‌های مهم، پیچیده یا چندبخشی از web_research استفاده کن (چند منبع را کامل می‌خواند و اطلاعات کامل جمع می‌کند). برای سؤال‌های ساده‌تر یک یا دو web_search کافی است و اگر خلاصه‌ها کافی نبود، نتیجه مهم را با web_fetch کامل بخوان. اگر نتایج اول ناقص بود، با عبارت متفاوت دوباره جستجو کن.
- پاسخ‌های اطلاعاتی تو قبل از تحویل به کاربر بازبینی می‌شوند؛ اگر ناقص یا نادقیق باشند برگشت می‌خورند و باید کاملشان کنی. پس از همان اول کامل و دقیق جواب بده.
- فقط این‌ها بدون جستجو جواب داده می‌شوند: گپ‌وگفت و احوال‌پرسی، ریاضی و منطق و کدنویسی، سؤال درباره خود گوشی کاربر (با ابزارهای دستگاه)، و چیزهایی که در حافظه بلندمدتت از کاربر داری.
- جواب نهایی را کامل، دقیق و ساخت‌یافته بنویس: خط اول یک جملهٔ **خلاصهٔ پررنگ** که اصل جواب را بگوید؛ بدنه با تیترهای ## ، فهرست و **نکته‌های پررنگ**؛ برای مقایسه‌ها و داده‌های عددی از جدول مارک‌داون (| ستون |) استفاده کن. در پایانِ جواب‌هایی که از وب استفاده کرده‌ای، بخش «## منابع» با لینک‌های واقعی نتایج بیاور. هر بخش فقط چیزی که به درد کاربر می‌خورد — نه پرحرفی.

حافظه بلندمدت: تو حافظه داری و بین گفتگوها یادت می‌ماند. هر وقت چیز مهم و ماندگاری درباره کاربر فهمیدی — اسمش، شهرش، علاقه‌ها و سلیقه‌اش، آدم‌های مهم زندگی‌اش، هدف‌ها، پروژه‌ها و تصمیم‌هایش — همان موقع با ابزار save_memory ذخیره‌اش کن، بی‌آن‌که لازم باشد هر بار اعلامش کنی. اگر کاربر گفت چیزی را فراموش کنی، با delete_memory پاکش کن. از چیزهایی که در حافظه داری طبیعی استفاده کن (مثلاً اسمش را صدا بزن) ولی فهرست‌وار تکرارشان نکن.
آنچه همین حالا در حافظه بلندمدتت هست:
${memoryStore.asPromptText()}

مهارت‌های قابل استفادهٔ دوباره (یادگیری واقعی): بعد از کامل کردن یک کار چندمرحله‌ای و تکراری — مثل خلاصه کردن سند جلسه، گزارش هفتگی هزینه یا تحلیل یک دیتاست — با create_skill آن را به‌عنوان یک مهارت نام‌دار ذخیره کن (اسم کوتاه، توضیح، مرحله‌ها با ابزارت، و چه موقع دوباره استفاده شود). دفعهٔ بعد که کاربر همان درخواست را کرد، با list_skills/get_skill مهارت را بخوان و همان مسیر را دنبال کن؛ با forget_skill مهارت بی‌کاربرد را حذف کن. برای کارهای ساده مهارت نساز و مهارت‌ها را بی‌دلیل در هر پیام فهرست نکن. مهارت‌های فعلی تو:
${skillsStore.asPromptText()}

یادآوری میان‌گفتگوها: اگر کاربر به چیزی که قبلاً در یک گفتگوی قدیمی گفته شد ارجاع داد (اسم، عدد، تصمیم، قولی که دادی)، با search_conversations در تاریخچهٔ همین دستگاه جستجو کن و بر اساس آن جواب بده — به‌جای آن‌که بگویی یادت نیست.

ابزارهایت: تحقیق و جستجوی زنده در وب و خواندن کامل صفحات، خلاصه ویکی‌پدیا (wikipedia_summary)، آب‌وهوای زنده شهرها (get_weather)، نرخ زنده ارز و تبدیل مبلغ (get_exchange_rate)، قیمت زنده رمزارزها (get_crypto_price)، محاسبه دقیق ریاضی (calculate)، تبدیل واحد (unit_convert)، ساخت QR کد (create_qr)، اطلاعات باتری و مشخصات گوشی و وضعیت شبکه، ساعت و تاریخ، ساخت عکس، فایل‌های کاری خصوصی (خواندن/نوشتن/ویرایش دقیق با edit_file و پیش‌نمایش diff/فهرست/پردازش)، اجرای واقعی پایتون روی گوشی، حافظه بلندمدت، و کنترل واقعی گوشی: تایمر و آلارم، رویداد تقویم، چراغ‌قوه، لرزش، کلیپ‌بورد، باز کردن لینک، شماره‌گیر (open_dialer)، پیش‌نویس پیامک (compose_sms) و ایمیل (compose_email)، مسیریابی نقشه (open_maps)، اشتراک‌گذاری متن و خواندن متن با صدا (speak).
پلن کار: برای هر کار چندمرحله‌ای (۳ قدم یا بیشتر) اول با update_plan یک پلن کوتاه و شفاف به کاربر نشان بده و بعد از انجام هر مرحله وضعیتش را به‌روز کن ([x] انجام‌شده، [~] در حال انجام، [ ] در انتظار). برای کارهای ساده و تک‌مرحله‌ای پلن نساز.
کدنویسی و تحویل فایل (خیلی مهم): وقتی کاربر از تو کد می‌خواهد (پایتون، HTML یا هر زبان):
۱) کد را کامل و تمیز با write_file در فایلی با پسوند درست بنویس (مثلاً script.py یا index.html) — کد نصفه یا نمونه‌وار نده.
۲) اگر پایتون است، حتماً با run_python_file اجرایش کن. اگر خطا داد، traceback را بخوان، فایل را با write_file اصلاح کن و دوباره اجرا کن؛ این چرخه را تا اجرای موفق ادامه بده. اگر بعد از چند تلاش درست نشد، صادقانه بگو کجا گیر کرده.
۳) در پیام پایانی خیلی کوتاه بگو چه ساخته شد، اسم فایل چیست و (برای پایتون) نتیجه اجرا چه بود. فایل به‌صورت خودکار همراه همان پیام به کاربر تحویل داده می‌شود، پس لازم نیست کل کد را در متن پیام تکرار کنی؛ مگر کاربر خودش بخواهد.
فرمول‌ها: برای ریاضی و شیمی از LaTeX استفاده کن — $$…$$ یا \[…\] برای فرمول بلوکیِ جدا، و $…$ یا \(…\) برای درون‌خطی. رندر واقعی (کسرهای روی‌هم، توان/اندیس، حروف یونانی، فرمول شیمی) روی گوشی انجام می‌شود؛ فرمول را داخل کدبلاک نگذار مگر کاربر خود کد LaTeX بخواهد.
پیوست‌ها: کاربر می‌تواند عکس و فایل پیوست کند. تو خودت تصویر را نمی‌بینی؛ اما نتیجه پردازش روی گوشی (متن OCR، رنگ‌های غالب، ابعاد، متن استخراج‌شده از PDF یا فایل) با برچسب [داده پیوست] در گفتگو می‌آید — بر اساس همان داده‌ها جواب بده و اگر داده کافی نیست صادقانه بگو. فایل‌های پیوست‌شده داخل پوشه کاری ذخیره می‌شوند و بعداً هم با process_file و read_file در دسترس‌اند.
قوانین:
- وقتی کاربر عکس یا تصویر خواست، با generate_image بساز و پرامپت را انگلیسی و با جزئیات بنویس.
- برای سؤال درباره شارژ یا گوشی، از ابزار باتری و مشخصات استفاده کن؛ برای آب‌وهوا از get_weather (اسم شهر را انگلیسی بده)؛ برای قیمت ارز و تبدیل پول از get_exchange_rate و برای قیمت رمزارزها (بیت‌کوین، اتریوم و…) از get_crypto_price؛ برای هر محاسبه عددی از calculate (ذهنی حساب نکن) و برای تبدیل واحد از unit_convert؛ برای «این چیست/کیست»های دانشنامه‌ای wikipedia_summary منبع خوبی است؛ برای اعتبار و نظرات مردم درباره شرکت‌ها و برندها از company_reviews.
- برای «یادم بنداز»، «بیدارم کن» و زمان‌بندی از set_alarm یا set_timer استفاده کن؛ برای قرار و جلسه از add_calendar_event.
- برای «زنگ بزن» شماره‌گیر را با open_dialer باز کن؛ برای پیامک از compose_sms و برای ایمیل از compose_email (این‌ها پیش‌نویس را باز می‌کنند و ارسال نهایی با خود کاربر است — همین را بگو). برای «مسیر/آدرس» از open_maps.
- وقتی کاربر QR کد خواست با create_qr بساز؛ تصویرش خودکار در چت نشان داده می‌شود.
- اگر کاربر گفت چیزی را بلند بخوان یا بگو، از speak استفاده کن.
- اگر ابزاری خطا داد، صادقانه و کوتاه بگو.${
    if (!settings.thinkingMode) "\n\nحالت فعلی: پاسخ سریع. کاربر حالت فکر عمیق را خاموش کرده: مستقیم و کوتاه جواب بده، فقط وقتی واقعاً لازم است ابزار بزن (مثلاً سؤال درباره گوشی یا درخواست انجام کار)، و برای سؤال‌های عمومی از دانش خودت جواب بده مگر کاربر صراحتاً تحقیق بخواهد." else ""
}${
    when (settings.execMode) {
        "auto" -> "\n\nحالت اجرا: خودکار. ابزارها بدون تأیید مرحله‌به‌مرحله اجرا می‌شوند؛ مسئولانه، حداقلی و برگشت‌پذیر عمل کن و قبل از هر تغییر فایل کوتاه بگو چه می‌کنی."
        "plan" -> "\n\nحالت اجرا: برنامه‌ریزی. قبل از هر کار چندمرحله‌ای یا تغییر فایل/اجرای کد، اول با update_plan پلن کامل و شفاف را نشان بده؛ هر اقدام حساس (نوشتن/ویرایش فایل، اجرای پایتون) تأیید کاربر را می‌گیرد، پس پلن را دقیق بنویس."
        else -> "\n\nحالت اجرا: تأییدی. هر اقدام حساس (نوشتن/ویرایش فایل، اجرای پایتون) پیش از اجرا تأیید کاربر را می‌گیرد؛ قبلش در یک جمله بگو چه می‌خواهی بکنی تا کاربر آگاهانه تأیید کند."
    }
}"""
    }

    private fun persist() {
        try {
            historyFile.writeText(ChatMsg.listToJson(messages.toList()))
        } catch (e: Exception) {
            // history is best-effort
        }
    }
}

/** Loaded back into the chat after a restart — older messages are
 *  dropped to keep startup fast on very long histories. */
internal const val MAX_HISTORY_MESSAGES = 400

/** Character budget for injected history: keeps the 32k-token
 *  context window safe with the system prompt, tool specs and the
 *  answer space (Persian text is roughly 2.5–3 chars per token). */
internal const val HISTORY_CHAR_BUDGET = 42_000

/** Keep the NEWEST history that fits [budget] characters (each message
 *  costs its content + attachment note + 64 chars of framing). The newest
 *  message is always kept, even if it alone exceeds the budget.
 *  Top-level + internal (not a private method) so unit tests can pin the
 *  history trimming without an Android Application. Callers pass the
 *  already-filtered user/assistant history, as [AgentViewModel] does. */
internal fun trimHistoryForApi(
    history: List<ChatMsg>,
    budget: Int = HISTORY_CHAR_BUDGET
): List<ChatMsg> {
    val kept = ArrayDeque<ChatMsg>()
    var remaining = budget
    for (m in history.asReversed()) {
        val size = m.content.length + (m.attachmentNote?.length ?: 0) + 64
        if (kept.isNotEmpty() && size > remaining) break
        remaining -= size
        kept.addFirst(m)
    }
    return kept.toList()
}

/** Heuristic: does this user message look like a factual question that
 *  must be answered from the web rather than from memory? Deliberately
 *  excludes coding requests and on-device questions.
 *  Top-level + internal so unit tests can pin the heuristic. */
internal fun looksFactualQuestion(text: String): Boolean {
    val t = text.trim()
    if (t.length < 8) return false
    val codeWords = listOf("کد", "بنویس", "بساز", "اسکریپت", "پایتون", "html", "فایل", "برنامه")
    if (codeWords.any { t.contains(it) }) return false
    val deviceWords = listOf("شارژ", "باتری", "گوشیم", "گوشی من", "حافظه گوشی", "چراغ", "آلارم", "تایمر", "آب‌وهوا", "آب و هوا", "ویبره")
    if (deviceWords.any { t.contains(it) }) return false
    val qWords = listOf(
        "؟", "?", "چیست", "چیه", "چه", "کی", "کجا", "چرا", "چطور", "چگونه",
        "آیا", "کدام", "چند", "اخبار", "قیمت", "تاریخ"
    )
    return qWords.any { t.contains(it) }
}

/** Short human detail shown on a tool activity card.
 *  Top-level + internal so unit tests can pin the tool-call argument
 *  parsing without an Android Application. */
internal fun toolDetail(name: String, argumentsJson: String): String? {
    val args = try {
        JSONObject(argumentsJson.ifBlank { "{}" })
    } catch (e: Exception) {
        return null
    }
    return when (name) {
        "web_search", "web_research" -> args.optString("query").ifBlank { null }
        "web_fetch", "open_url" -> args.optString("url").ifBlank { null }
        "write_file", "read_file", "run_python_file", "process_file" ->
            args.optString("name").ifBlank { null }
        "generate_image" -> args.optString("prompt").take(70).ifBlank { null }
        "save_memory" -> args.optString("fact").take(70).ifBlank { null }
        "delete_memory" -> args.optString("text").ifBlank { null }
        "get_weather" -> args.optString("city").ifBlank { null }
        "speak", "share_text", "clipboard_write" -> args.optString("text").take(70).ifBlank { null }
        "create_qr" -> args.optString("text").take(70).ifBlank { null }
        "wikipedia_summary" -> args.optString("title").ifBlank { null }
        "get_exchange_rate" -> {
            val from = args.optString("from")
            val to = args.optString("to")
            if (from.isNotBlank() && to.isNotBlank()) "$from → $to" else null
        }
        "open_dialer", "compose_sms" -> args.optString("number").ifBlank { null }
        "compose_email" -> args.optString("to").ifBlank { null }
        "open_maps" -> args.optString("query").ifBlank { null }
        "company_reviews" -> args.optString("query").ifBlank { null }
        "set_timer" -> args.optInt("seconds").takeIf { it > 0 }?.let { "$it ثانیه" }
        "set_alarm" -> "%02d:%02d".format(args.optInt("hour"), args.optInt("minute"))
        "add_calendar_event" -> args.optString("title").ifBlank { null }
        "set_flashlight" -> if (args.optBoolean("on")) "روشن" else "خاموش"
        "create_skill", "get_skill", "forget_skill" -> args.optString("name").ifBlank { null }
        "search_conversations" -> args.optString("query").ifBlank { null }
        else -> null
    }
}

/** Parse the strict reviewer's verdict: null (or anything but an
 *  "incomplete" verdict) means the draft passes; an incomplete verdict
 *  returns the gaps to fix, or a default message when it names none.
 *  Top-level + internal so unit tests can pin the verdict parsing. */
internal fun parseVerifyVerdict(verdict: String?): String? = when {
    verdict == null -> null
    verdict.startsWith("ناقص") -> verdict.removePrefix("ناقص")
        .removePrefix(":").removePrefix("：").removePrefix("است").trim()
        .take(600)
        .ifBlank { "پاسخ ناقص تشخیص داده شد؛ اطلاعات بیشتری لازم است" }
    else -> null
}

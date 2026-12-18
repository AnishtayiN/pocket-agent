package com.anishtayin.pocketagent

import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** The agent's long-term memory: durable facts about the user, kept on the
 *  device across conversations (filesDir/agent_memory.json). Injected into
 *  the system prompt every session and editable by the agent via tools and
 *  by the user in Settings. */
class MemoryStore(appFilesDir: File) {

    private val file = File(appFilesDir, "agent_memory.json")
    private val entries = mutableListOf<String>()

    init {
        if (file.exists()) {
            try {
                val arr = JSONArray(file.readText())
                for (i in 0 until arr.length()) {
                    val o = arr.getJSONObject(i)
                    val text = o.optString("text")
                    if (text.isNotBlank()) entries.add(text)
                }
            } catch (e: Exception) {
                // corrupted memory starts fresh rather than crashing
            }
        }
    }

    fun all(): List<String> = entries.toList()

    fun add(fact: String): Boolean {
        val clean = fact.trim()
        if (clean.isBlank()) return false
        // A single unbounded fact inflates every future system prompt, and an
        // unbounded list lets a prompt-injected page grow the prompt forever.
        if (clean.length > MAX_FACT_LENGTH) return false
        if (entries.size >= MAX_FACTS) return false
        if (entries.any { it.equals(clean, ignoreCase = true) }) return false
        entries.add(clean)
        persist()
        return true
    }

    /** Remove entries containing [fragment] (case-insensitive). Returns how many were removed.
     *  A very short fragment matches almost everything — "ا" or "the" would
     *  silently wipe the whole memory — so fragments shorter than
     *  [MIN_DELETE_FRAGMENT] are refused, and a bulk delete (more than
     *  [MAX_BULK_DELETE] entries) is refused too and has to be done by the
     *  user in Settings. Returns -1 when the request was refused. */
    fun removeMatching(fragment: String): Int {
        val frag = fragment.trim()
        if (frag.length < MIN_DELETE_FRAGMENT) return 0
        val matches = entries.filter { it.contains(frag, ignoreCase = true) }
        if (matches.size > MAX_BULK_DELETE) return -1
        val before = entries.size
        entries.removeAll(matches.toSet())
        val removed = before - entries.size
        if (removed > 0) persist()
        return removed
    }

    fun removeAt(index: Int) {
        if (index in entries.indices) {
            entries.removeAt(index)
            persist()
        }
    }

    fun clear() {
        entries.clear()
        persist()
    }

    /** Compact text block for the system prompt. */
    fun asPromptText(): String {
        if (entries.isEmpty()) return "(هنوز چیزی در حافظه بلندمدتت نیست)"
        return entries.mapIndexed { i, e -> "${i + 1}. $e" }.joinToString("\n")
    }

    private fun persist() {
        try {
            val arr = JSONArray()
            val stamp = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
            entries.forEach { e ->
                arr.put(JSONObject().apply {
                    put("text", e)
                    put("saved", stamp)
                })
            }
            file.writeText(arr.toString())
        } catch (e: Exception) {
            // memory is best-effort
        }
    }

    companion object {
        /** Upper bounds that keep the injected memory block (and therefore
         *  every future system prompt) bounded. */
        const val MAX_FACTS = 200
        const val MAX_FACT_LENGTH = 300
        const val MIN_DELETE_FRAGMENT = 3
        const val MAX_BULK_DELETE = 5
    }
}

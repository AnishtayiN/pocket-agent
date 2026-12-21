package com.anishtayin.pocketagent

import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/** One reusable agent skill: a named, repeatable procedure saved by the
 *  model so a recurring multi-step job is not re-learned from scratch
 *  every time — the portable slice of Hermes' "closed learning loop"
 *  (v9.13.0). */
data class AgentSkill(
    val name: String,
    val description: String,
    val steps: String,      // ordered recipe, one step per line
    val triggers: String    // when to reuse this skill
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("name", name)
        put("description", description)
        put("steps", steps)
        put("triggers", triggers)
    }

    companion object {
        fun fromJson(o: JSONObject): AgentSkill = AgentSkill(
            name = o.optString("name", ""),
            description = o.optString("description", ""),
            steps = o.optString("steps", ""),
            triggers = o.optString("triggers", "")
        )
    }
}

/** On-device skill store (filesDir/skills.json) with hard bounds so a
 *  runaway or prompt-injected model cannot grow the system prompt forever
 *  or fill the disk. Accessible to the agent via create_skill /
 *  list_skills / get_skill / forget_skill and injected into the system
 *  prompt every session. */
class SkillsStore(appFilesDir: File) {

    private val file = File(appFilesDir, "skills.json")
    private val entries = mutableListOf<AgentSkill>()

    init {
        if (file.exists()) {
            try {
                val arr = JSONArray(file.readText())
                for (i in 0 until arr.length()) {
                    val s = AgentSkill.fromJson(arr.getJSONObject(i))
                    if (s.name.isNotBlank()) entries.add(s)
                }
            } catch (e: Exception) {
                // corrupted skills start fresh rather than crashing
            }
        }
    }

    fun all(): List<AgentSkill> = entries.toList()

    fun get(name: String): AgentSkill? =
        entries.firstOrNull { it.name.equals(name.trim(), ignoreCase = true) }

    /** Persists (with bounds and same-name overwrite). Returns an error
     *  message, or null on success. */
    fun add(skill: AgentSkill): String? {
        val name = skill.name.trim()
        if (!NAME_RE.matches(name)) return "نام مهارت فقط حروف/عدد/_- می‌تواند باشد (حداکثر $MAX_NAME نویسه)"
        val desc = skill.description.trim()
        if (desc.isBlank() || desc.length > MAX_DESC) return "توضیح مهارت باید ۱ تا $MAX_DESC نویسه باشد"
        val steps = skill.steps.trim()
        if (steps.isBlank() || steps.length > MAX_STEPS) return "مرحله‌ها باید ۱ تا $MAX_STEPS نویسه باشند"
        val triggers = skill.triggers.trim().take(MAX_TRIGGERS)
        entries.removeAll { it.name.equals(name, ignoreCase = true) } // overwrite same-name
        entries.add(AgentSkill(name, desc, steps, triggers))
        while (entries.size > MAX_SKILLS) entries.removeAt(0) // FIFO
        persist()
        return null
    }

    fun remove(name: String): Boolean {
        val removed = entries.removeAll { it.name.equals(name.trim(), ignoreCase = true) }
        if (removed) persist()
        return removed
    }

    fun clear() {
        entries.clear()
        persist()
    }

    /** Compact, bounded text block for the system prompt. */
    fun asPromptText(): String {
        if (entries.isEmpty()) return "(مهارتی ذخیره نشده)"
        return entries.joinToString("\n") { s ->
            "- ${s.name}: ${s.description.take(80)} (مراحل: ${s.steps.lines().count { it.isNotBlank() }}؛ کاربرد: ${s.triggers.take(60)})"
        }
    }

    private fun persist() {
        try {
            val arr = JSONArray()
            entries.forEach { arr.put(it.toJson()) }
            file.writeText(arr.toString())
        } catch (e: Exception) {
            // skills are best-effort
        }
    }

    companion object {
        private val NAME_RE = Regex("^[\\p{L}\\p{N}_-]{1,40}$")
        const val MAX_SKILLS = 30
        const val MAX_NAME = 40
        const val MAX_DESC = 200
        const val MAX_STEPS = 4000
        const val MAX_TRIGGERS = 200
    }
}

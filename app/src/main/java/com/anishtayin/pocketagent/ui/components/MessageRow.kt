package com.anishtayin.pocketagent.ui.components

import android.content.Intent
import android.webkit.MimeTypeMap
import android.widget.Toast
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.BatteryFull
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Checklist
import androidx.compose.material.icons.filled.Code
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.ContentPaste
import androidx.compose.material.icons.filled.CurrencyExchange
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.FlashlightOn
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.Language
import androidx.compose.material.icons.filled.Map
import androidx.compose.material.icons.filled.Memory
import androidx.compose.material.icons.filled.MenuBook
import androidx.compose.material.icons.filled.OpenInNew
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Psychology
import androidx.compose.material.icons.filled.Public
import androidx.compose.material.icons.filled.QrCode2
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Sms
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.Vibration
import androidx.compose.material.icons.filled.WbCloudy
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import com.anishtayin.pocketagent.ChatMsg
import com.anishtayin.pocketagent.ui.theme.Depth
import com.anishtayin.pocketagent.ui.theme.EnterAnimated
import com.anishtayin.pocketagent.ui.theme.LocalPalette
import com.anishtayin.pocketagent.ui.theme.depthPanel
import java.io.File


// ==== SECTION: cards ====

/** A file the agent delivered: icon, name, size, open & share actions. */
@Composable
private fun FileCard(path: String) {
    val p = LocalPalette.current
    val context = LocalContext.current
    val file = remember(path) { File(path) }
    if (!file.exists()) return
    val ext = file.extension.lowercase()
    val icon = when (ext) {
        "jpg", "jpeg", "png", "webp", "gif" -> Icons.Filled.Image
        "py", "html", "htm", "kt", "kts", "js", "ts", "css", "json", "md", "txt",
        "java", "c", "cpp", "h", "cs", "go", "rs", "php", "rb", "swift", "sh",
        "yaml", "yml", "sql", "dart" -> Icons.Filled.Code
        else -> Icons.Filled.Description
    }
    fun fileUri() = FileProvider.getUriForFile(
        context, context.packageName + ".fileprovider", file
    )
    fun mime() = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext)
        ?: when (ext) {
            "py", "kt", "kts", "java", "c", "cpp", "h", "hpp", "cs", "go", "rs", "php",
            "rb", "swift", "sh", "yaml", "yml", "toml", "sql", "dart", "js", "ts",
            "json", "md", "txt", "log", "csv", "html", "css" -> "text/plain"
            else -> "*/*"
        }
    fun openFile() {
        try {
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(fileUri(), mime())
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            context.startActivity(intent)
        } catch (e: Exception) {
            Toast.makeText(context, "برنامه‌ای برای باز کردن این فایل نیست", Toast.LENGTH_SHORT).show()
        }
    }
    fun shareFile() {
        try {
            val intent = Intent(Intent.ACTION_SEND).apply {
                type = mime()
                putExtra(Intent.EXTRA_STREAM, fileUri())
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            context.startActivity(Intent.createChooser(intent, "اشتراک‌گذاری فایل"))
        } catch (e: Exception) {
            Toast.makeText(context, "اشتراک‌گذاری ناموفق بود", Toast.LENGTH_SHORT).show()
        }
    }
    EnterAnimated {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .depthPanel(
                Depth.Card, RoundedCornerShape(14.dp),
                p.glass, listOf(p.accent2, p.accent3),
                borderAlpha = 0.25f
            )
            .padding(12.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(
                modifier = Modifier
                    .size(40.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(p.accent),
                contentAlignment = Alignment.Center
            ) {
                Icon(icon, contentDescription = null, tint = Color.White, modifier = Modifier.size(21.dp))
            }
            Spacer(Modifier.width(11.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = file.name,
                    style = MaterialTheme.typography.bodyMedium,
                    fontWeight = FontWeight.Bold,
                    color = p.text
                )
                Text(
                    text = "فایل آماده است — ${(file.length() + 1023) / 1024} کیلوبایت",
                    style = MaterialTheme.typography.bodySmall,
                    color = p.muted
                )
            }
        }
        Row {
            TextButton(onClick = { openFile() }) {
                Icon(Icons.Filled.OpenInNew, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(5.dp))
                Text("باز کردن")
            }
            TextButton(onClick = { shareFile() }) {
                Icon(Icons.Filled.Share, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(5.dp))
                Text("اشتراک‌گذاری")
            }
        }
    }
    }
}

private fun toolIcon(name: String?): ImageVector = when (name) {
    "web_search" -> Icons.Filled.Search
    "web_fetch" -> Icons.Filled.Language
    "web_research" -> Icons.Filled.Public
    "verify" -> Icons.Filled.Psychology
    "generate_image" -> Icons.Filled.Image
    "write_file" -> Icons.Filled.Code
    "read_file", "process_file" -> Icons.Filled.Description
    "run_python", "run_python_file" -> Icons.Filled.PlayArrow
    "get_battery_info" -> Icons.Filled.BatteryFull
    "get_current_time", "set_alarm", "set_timer" -> Icons.Filled.Schedule
    "save_memory", "read_memory", "delete_memory" -> Icons.Filled.Memory
    "get_weather" -> Icons.Filled.WbCloudy
    "add_calendar_event" -> Icons.Filled.CalendarMonth
    "open_url" -> Icons.Filled.OpenInNew
    "share_text" -> Icons.Filled.Share
    "speak" -> Icons.AutoMirrored.Filled.VolumeUp
    "set_flashlight" -> Icons.Filled.FlashlightOn
    "vibrate" -> Icons.Filled.Vibration
    "get_network_info" -> Icons.Filled.Language
    "clipboard_read", "clipboard_write" -> Icons.Filled.ContentPaste
    "update_plan" -> Icons.Filled.Checklist
    "create_qr" -> Icons.Filled.QrCode2
    "get_exchange_rate" -> Icons.Filled.CurrencyExchange
    "wikipedia_summary" -> Icons.Filled.MenuBook
    "open_dialer" -> Icons.Filled.Phone
    "compose_sms" -> Icons.Filled.Sms
    "compose_email" -> Icons.Filled.Email
    "open_maps" -> Icons.Filled.Map
    "company_reviews" -> Icons.Filled.Star
    else -> Icons.Filled.Build
}

/** Slim activity line for one tool call: spinner while running, green check
 *  when done, with the query / file name / URL as detail. */
@Composable
private fun ToolCard(msg: ChatMsg) {
    val p = LocalPalette.current
    EnterAnimated {
    Row(
        modifier = Modifier
            .widthIn(max = 340.dp)
            .depthPanel(
                Depth.Card, RoundedCornerShape(12.dp),
                p.glass, listOf(p.accent1, p.accent2),
                borderAlpha = 0.25f
            )
            .padding(horizontal = 11.dp, vertical = 7.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            toolIcon(msg.toolName),
            contentDescription = null,
            modifier = Modifier.size(16.dp),
            tint = p.accent2
        )
        Spacer(Modifier.width(9.dp))
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = msg.toolLabel ?: "ابزار",
                style = MaterialTheme.typography.labelLarge,
                fontWeight = FontWeight.Bold,
                color = p.text
            )
            val detail = msg.toolDetail
            if (!detail.isNullOrBlank()) {
                Text(
                    text = detail,
                    style = MaterialTheme.typography.labelSmall,
                    color = p.muted,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
        Spacer(Modifier.width(8.dp))
        if (msg.toolDone) {
            Icon(
                Icons.Filled.CheckCircle,
                contentDescription = null,
                modifier = Modifier.size(18.dp),
                tint = p.success
            )
        } else {
            CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp, color = p.accent2)
        }
    }
    }
}

@Composable
internal fun MessageRow(
    msg: ChatMsg,
    agentName: String,
    isLastAssistant: Boolean = false,
    busy: Boolean = false,
    onRegenerate: () -> Unit = {},
    onSpeak: (String) -> Boolean = { false }
) {
    val p = LocalPalette.current
    when (msg.role) {
        "tool-ui" -> ToolCard(msg)
        "plan-ui" -> PlanCard(msg.content)
        "user" -> {
            Column(
                modifier = Modifier.fillMaxWidth(),
                horizontalAlignment = Alignment.Start
            ) {
                Box {
                    // the little tail: a rotated square peeking from the
                    // bubble's start corner — aligns correctly in RTL and LTR
                    Box(
                        modifier = Modifier
                            .align(Alignment.TopStart)
                            .offset(x = 26.dp, y = (-4).dp)
                            .size(13.dp)
                            .graphicsLayer { rotationZ = 45f }
                            .background(p.userBubble2, RoundedCornerShape(2.dp))
                    )
                    Box(
                        modifier = Modifier
                            .widthIn(max = 300.dp)
                            .shadow(
                                10.dp, RoundedCornerShape(20.dp),
                                spotColor = p.accent3.copy(alpha = 0.35f)
                            )
                            .clip(RoundedCornerShape(20.dp))
                            .background(
                                Brush.verticalGradient(listOf(p.userBubble, p.userBubble2))
                            )
                            .border(
                                1.dp,
                                Brush.verticalGradient(
                                    listOf(Color.White.copy(alpha = 0.30f), Color.Transparent)
                                ),
                                RoundedCornerShape(20.dp)
                            )
                            .padding(horizontal = 14.dp, vertical = 10.dp)
                    ) {
                    Column {
                        val path = msg.imagePath
                        if (path != null) {
                            AttachedImage(path)
                            if (msg.content.isNotBlank()) Spacer(Modifier.height(8.dp))
                        }
                        if (msg.content.isNotBlank()) {
                            Text(
                                text = msg.content,
                                color = p.text
                            )
                        }
                        val t = timeLabel(msg.time)
                        if (t.isNotBlank()) {
                            Spacer(Modifier.height(4.dp))
                            Text(
                                text = t,
                                style = MaterialTheme.typography.labelSmall,
                                color = p.muted,
                                modifier = Modifier.align(Alignment.End)
                            )
                        }
                    }
                }
                }
            }
        }
        else -> {
            // Assistant: a soft glass card (depth level 1) lifting the answer
            // off the ambient field — text contrast stays untouched.
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .depthPanel(
                        Depth.Background, RoundedCornerShape(16.dp),
                        p.glass, listOf(p.accent1, p.accent2, p.accent3),
                        borderAlpha = 0.20f
                    )
                    .padding(horizontal = 12.dp, vertical = 10.dp)
            ) {
                AssistantHeader(agentName = agentName, time = msg.time)
                Spacer(Modifier.height(7.dp))
                val reasoning = msg.reasoning
                if (!reasoning.isNullOrBlank()) {
                    ReasoningSection(reasoning)
                    if (msg.content.isNotBlank()) Spacer(Modifier.height(9.dp))
                }
                if (msg.content.isNotBlank()) {
                    MessageContent(msg.content)
                }
                val path = msg.imagePath
                if (path != null) {
                    if (msg.content.isNotBlank()) Spacer(Modifier.height(9.dp))
                    AttachedImage(path)
                }
                val delivered = msg.filePath
                if (delivered != null) {
                    Spacer(Modifier.height(9.dp))
                    FileCard(delivered)
                }
                val sources = msg.sources
                if (!sources.isNullOrBlank()) {
                    Spacer(Modifier.height(11.dp))
                    SourcesSection(sources)
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    val clipboard = LocalClipboardManager.current
                    val context = LocalContext.current
                    IconButton(
                        onClick = {
                            clipboard.setText(AnnotatedString(msg.content))
                            Toast.makeText(context, "کپی شد", Toast.LENGTH_SHORT).show()
                        },
                        modifier = Modifier.size(32.dp)
                    ) {
                        Icon(
                            Icons.Filled.ContentCopy,
                            contentDescription = "کپی پاسخ",
                            modifier = Modifier.size(16.dp),
                            tint = p.muted
                        )
                    }
                    if (msg.content.isNotBlank()) {
                        IconButton(
                            onClick = {
                                if (!onSpeak(msg.content)) {
                                    Toast.makeText(context, "موتور گفتار روی این گوشی در دسترس نیست", Toast.LENGTH_SHORT).show()
                                }
                            },
                            modifier = Modifier.size(32.dp)
                        ) {
                            Icon(
                                Icons.AutoMirrored.Filled.VolumeUp,
                                contentDescription = "خواندن با صدا",
                                modifier = Modifier.size(17.dp),
                                tint = p.muted
                            )
                        }
                        IconButton(
                            onClick = {
                                try {
                                    context.startActivity(
                                        Intent.createChooser(
                                            Intent(Intent.ACTION_SEND).apply {
                                                type = "text/plain"
                                                putExtra(Intent.EXTRA_TEXT, msg.content)
                                            },
                                            "اشتراک‌گذاری پاسخ"
                                        )
                                    )
                                } catch (e: Exception) {
                                    Toast.makeText(context, "اشتراک‌گذاری ممکن نشد", Toast.LENGTH_SHORT).show()
                                }
                            },
                            modifier = Modifier.size(32.dp)
                        ) {
                            Icon(
                                Icons.Filled.Share,
                                contentDescription = "اشتراک‌گذاری پاسخ",
                                modifier = Modifier.size(15.dp),
                                tint = p.muted
                            )
                        }
                    }
                    if (isLastAssistant && !busy) {
                        IconButton(
                            onClick = onRegenerate,
                            modifier = Modifier.size(32.dp)
                        ) {
                            Icon(
                                Icons.Filled.Refresh,
                                contentDescription = "تولید دوباره پاسخ",
                                modifier = Modifier.size(17.dp),
                                tint = p.muted
                            )
                        }
                    }
                }
            }
        }
    }
}

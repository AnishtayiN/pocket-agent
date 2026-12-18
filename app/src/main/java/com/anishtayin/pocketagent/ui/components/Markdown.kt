package com.anishtayin.pocketagent.ui.components

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.compose.foundation.Image
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Image
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.anishtayin.pocketagent.ui.theme.LocalPalette
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale


internal fun timeLabel(ms: Long): String =
    if (ms > 0) SimpleDateFormat("HH:mm", Locale.US).format(Date(ms)) else ""

/** Decode a chat image scaled down to a sane size — decoding full-
 *  resolution camera photos on the UI thread janks and wastes memory. */
private fun decodeChatImage(path: String, maxDim: Int = 1600): Bitmap? {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(path, bounds)
    if (bounds.outWidth <= 0) return null
    var sample = 1
    var w = bounds.outWidth
    var h = bounds.outHeight
    while (w > maxDim || h > maxDim) {
        sample *= 2
        w /= 2
        h /= 2
    }
    return BitmapFactory.decodeFile(path, BitmapFactory.Options().apply { inSampleSize = sample })
}

@Composable
internal fun AttachedImage(path: String) {
    val bitmap = remember(path) { decodeChatImage(path) }
    if (bitmap != null) {
        Image(
            bitmap = bitmap.asImageBitmap(),
            contentDescription = "تصویر پیوست",
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(14.dp)),
            contentScale = ContentScale.FillWidth
        )
    }
}

// ==== SECTION: markdown ====

/** Renders assistant text as real markdown: headings, bold/italic, inline
 *  code, clickable links, bullet & numbered lists, quotes — plus proper
 *  code blocks (``` fences): dark card, language label, copy button. */
@Composable
internal fun MessageContent(text: String) {
    val parts = text.split("```")
    Column {
        parts.forEachIndexed { idx, part ->
            if (idx % 2 == 1) {
                CodeBlock(part)
            } else if (part.isNotBlank()) {
                MarkdownBlocks(part.trim())
            }
            if (idx < parts.size - 1) Spacer(Modifier.height(6.dp))
        }
    }
}

private fun isBullet(line: String) =
    line.startsWith("- ") || line.startsWith("* ") || line.startsWith("• ")

private fun isNumbered(line: String) = line.matches(Regex("^\\d{1,3}[.)]\\s.*"))

@Composable
private fun HeadingText(text: String, level: Int) {
    val p = LocalPalette.current
    val style = when (level) {
        1 -> MaterialTheme.typography.titleLarge
        2 -> MaterialTheme.typography.titleMedium
        else -> MaterialTheme.typography.titleSmall
    }
    if (level <= 2) {
        // v9.9: headings read as sections — aurora bar + gradient ink
        Row(
            modifier = Modifier.height(IntrinsicSize.Min),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(
                modifier = Modifier
                    .width(3.dp)
                    .fillMaxHeight()
                    .clip(RoundedCornerShape(2.dp))
                    .background(p.accent)
            )
            Spacer(Modifier.width(8.dp))
            Text(
                text = parseInline(text),
                style = style.merge(TextStyle(brush = p.accent)),
                fontWeight = FontWeight.ExtraBold
            )
        }
    } else {
        Text(
            text = parseInline(text),
            style = style,
            fontWeight = FontWeight.ExtraBold,
            color = p.text
        )
    }
}

private fun isTableRow(line: String) =
    line.startsWith("|") && line.endsWith("|") && line.length > 2

private fun isTableSeparator(line: String) =
    isTableRow(line) && line.drop(1).dropLast(1).all { it == '-' || it == ':' || it == '|' || it == ' ' }

private fun tableCells(line: String): List<String> =
    line.drop(1).dropLast(1).split("|").map { it.trim() }

/** Markdown table → glass grid: gradient header row, hairline separators,
 *  alternating row tint. Cells wrap; the whole table scrolls horizontally
 *  when it is wider than the bubble. */
@Composable
private fun TableBlock(rows: List<List<String>>) {
    val p = LocalPalette.current
    if (rows.isEmpty()) return
    val cols = rows.maxOf { it.size }
    val scroll = rememberSaveable(saver = ScrollState.Saver) { ScrollState(0) }
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(p.softFill)
            .horizontalScroll(scroll)
    ) {
        rows.forEachIndexed { ri, row ->
            val header = ri == 0
            Row(
                modifier = Modifier
                    .background(
                        if (header) Brush.linearGradient(
                            listOf(p.accent2.copy(alpha = 0.22f), p.accent3.copy(alpha = 0.16f))
                        ) else if (ri % 2 == 0) Brush.linearGradient(
                            listOf(p.hairline.copy(alpha = 0.25f), p.hairline.copy(alpha = 0.25f))
                        ) else Brush.linearGradient(listOf(Color.Transparent, Color.Transparent))
                    )
                    .padding(horizontal = 10.dp, vertical = 7.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                for (ci in 0 until cols) {
                    val cell = row.getOrElse(ci) { "" }
                    Text(
                        text = parseInline(cell),
                        style = if (header) MaterialTheme.typography.labelMedium
                        else MaterialTheme.typography.bodySmall,
                        fontWeight = if (header) FontWeight.Bold else FontWeight.Normal,
                        color = if (header) p.text else p.text,
                        modifier = Modifier.width(150.dp)
                    )
                    if (ci < cols - 1) Spacer(Modifier.width(10.dp))
                }
            }
            if (ri < rows.size - 1) {
                Box(Modifier.fillMaxWidth().height(1.dp).background(p.hairline))
            }
        }
    }
}

@Composable
private fun MarkdownBlocks(text: String) {
    val p = LocalPalette.current
    val lines = text.lines()
    var i = 0
    Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
        while (i < lines.size) {
            val line = lines[i].trim()
            when {
                line.isBlank() -> i++
                line.startsWith("### ") -> {
                    HeadingText(line.drop(4), 3); i++
                }
                line.startsWith("## ") -> {
                    HeadingText(line.drop(3), 2); i++
                }
                line.startsWith("# ") -> {
                    HeadingText(line.drop(2), 1); i++
                }
                line == "---" || line == "***" || line == "___" -> {
                    Box(
                        Modifier
                            .fillMaxWidth()
                            .height(1.dp)
                            .background(
                                Brush.horizontalGradient(
                                    listOf(Color.Transparent, p.accent2.copy(alpha = 0.6f), Color.Transparent)
                                )
                            )
                    )
                    i++
                }
                isTableRow(line) -> {
                    val rows = mutableListOf<List<String>>()
                    while (i < lines.size && isTableRow(lines[i].trim())) {
                        val l = lines[i].trim()
                        if (!isTableSeparator(l)) rows.add(tableCells(l))
                        i++
                    }
                    TableBlock(rows)
                }
                isBullet(line) || isNumbered(line) -> {
                    val items = mutableListOf<String>()
                    while (i < lines.size &&
                        (isBullet(lines[i].trim()) || isNumbered(lines[i].trim()))
                    ) {
                        items.add(lines[i].trim())
                        i++
                    }
                    items.forEach { item ->
                        if (isBullet(item)) {
                            Row {
                                Box(
                                    modifier = Modifier
                                        .padding(top = 7.dp)
                                        .size(6.dp)
                                        .clip(CircleShape)
                                        .background(p.accent)
                                )
                                Spacer(Modifier.width(8.dp))
                                Text(
                                    text = parseInline(item.drop(2).trim()),
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = p.text,
                                    modifier = Modifier.weight(1f)
                                )
                            }
                        } else {
                            val marker = item.takeWhile { it.isDigit() || it == '.' || it == ')' }
                            val number = marker.filter { it.isDigit() }
                            Row {
                                Box(
                                    modifier = Modifier
                                        .size(20.dp)
                                        .clip(CircleShape)
                                        .background(p.accent),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(
                                        text = number,
                                        style = MaterialTheme.typography.labelSmall,
                                        fontWeight = FontWeight.Bold,
                                        color = Color.White
                                    )
                                }
                                Spacer(Modifier.width(8.dp))
                                Text(
                                    text = parseInline(item.drop(marker.length).trim()),
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = p.text,
                                    modifier = Modifier.weight(1f)
                                )
                            }
                        }
                    }
                }
                line.startsWith("> ") -> {
                    Row(modifier = Modifier.height(IntrinsicSize.Min)) {
                        Box(
                            modifier = Modifier
                                .width(3.dp)
                                .fillMaxHeight()
                                .clip(RoundedCornerShape(2.dp))
                                .background(p.accent)
                        )
                        Spacer(Modifier.width(8.dp))
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(8.dp))
                                .background(p.softFill)
                                .padding(horizontal = 10.dp, vertical = 7.dp)
                        ) {
                            Text(
                                text = parseInline(line.drop(2)),
                                style = MaterialTheme.typography.bodyMedium,
                                color = p.muted
                            )
                        }
                    }
                    i++
                }
                else -> {
                    val para = StringBuilder(line)
                    i++
                    while (i < lines.size) {
                        val next = lines[i].trim()
                        if (next.isBlank() || next.startsWith("#") || isBullet(next) ||
                            isNumbered(next) || next.startsWith("> ") || isTableRow(next) ||
                            next == "---" || next == "***"
                        ) break
                        para.append(' ').append(next)
                        i++
                    }
                    Text(
                        text = parseInline(para.toString()),
                        style = MaterialTheme.typography.bodyMedium,
                        color = p.text
                    )
                }
            }
        }
    }
}

/** Inline markdown: **bold**, *italic*, `code`, [label](url) clickable links. */
@Composable
private fun parseInline(text: String): AnnotatedString {
    val p = LocalPalette.current
    return buildAnnotatedString {
        val linkStyles = TextLinkStyles(
            SpanStyle(
                color = p.link,
                textDecoration = TextDecoration.Underline,
                fontWeight = FontWeight.Bold
            )
        )
        var i = 0
        while (i < text.length) {
            when {
                text.startsWith("**", i) -> {
                    val end = text.indexOf("**", i + 2)
                    if (end > i + 2) {
                        withStyle(SpanStyle(fontWeight = FontWeight.Bold)) {
                            append(text.substring(i + 2, end))
                        }
                        i = end + 2
                    } else {
                        append("**")
                        i += 2
                    }
                }
                text[i] == '`' -> {
                    val end = text.indexOf('`', i + 1)
                    if (end > i + 1) {
                        withStyle(
                            SpanStyle(
                                fontFamily = FontFamily.Monospace,
                                background = p.inlineCodeBg
                            )
                        ) {
                            append(text.substring(i + 1, end))
                        }
                        i = end + 1
                    } else {
                        append('`')
                        i++
                    }
                }
                text[i] == '[' -> {
                    val closeBracket = text.indexOf(']', i + 1)
                    val closeParen = if (closeBracket > i && closeBracket + 1 < text.length &&
                        text[closeBracket + 1] == '('
                    ) {
                        text.indexOf(')', closeBracket + 2)
                    } else {
                        -1
                    }
                    if (closeBracket > i && closeParen > closeBracket) {
                        val label = text.substring(i + 1, closeBracket)
                        val url = text.substring(closeBracket + 2, closeParen).trim()
                        val start = length
                        withStyle(
                            SpanStyle(
                                color = p.link,
                                textDecoration = TextDecoration.Underline
                            )
                        ) {
                            append(label)
                        }
                        // Only http/https/mailto may become a tappable link.
                        // A model-written `intent:`, `sms:`, `tel:` or
                        // `content:` link would otherwise launch an arbitrary
                        // activity on tap; the label still renders, just
                        // without a link.
                        val safe = url.startsWith("http://", ignoreCase = true) ||
                            url.startsWith("https://", ignoreCase = true) ||
                            url.startsWith("mailto:", ignoreCase = true)
                        if (safe) {
                            addLink(LinkAnnotation.Url(url, linkStyles), start, length)
                        }
                        i = closeParen + 1
                    } else {
                        append('[')
                        i++
                    }
                }
                text[i] == '*' || text[i] == '_' -> {
                    val marker = text[i]
                    val end = text.indexOf(marker, i + 1)
                    if (end > i + 1) {
                        withStyle(SpanStyle(fontStyle = FontStyle.Italic)) {
                            append(text.substring(i + 1, end))
                        }
                        i = end + 1
                    } else {
                        append(marker)
                        i++
                    }
                }
                else -> {
                    append(text[i])
                    i++
                }
            }
        }
    }
}

@Composable
private fun CodeBlock(raw: String) {
    val trimmed = raw.trim('\n')
    val lines = trimmed.lines()
    val first = lines.firstOrNull()?.trim().orEmpty()
    val isLang = first.isNotEmpty() && first.length <= 12 &&
        first.none { it.isWhitespace() } && lines.size > 1
    val lang = if (isLang) first else "code"
    val code = if (isLang) lines.drop(1).joinToString("\n") else trimmed
    val clipboard = LocalClipboardManager.current
    val codeScroll = rememberSaveable(saver = ScrollState.Saver) { ScrollState(0) }
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(Color(0xFF0B1226))
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(Color(0xFF101A33))
                .padding(start = 12.dp, end = 4.dp, top = 4.dp, bottom = 4.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(6.dp))
                    .background(Color(0xFF1B2440))
                    .padding(horizontal = 8.dp, vertical = 2.dp)
            ) {
                Text(
                    text = lang,
                    color = Color(0xFF7DD3FC),
                    style = MaterialTheme.typography.labelSmall
                )
            }
            Spacer(Modifier.weight(1f))
            IconButton(
                onClick = { clipboard.setText(AnnotatedString(code)) },
                modifier = Modifier.size(30.dp)
            ) {
                Icon(
                    Icons.Filled.ContentCopy,
                    contentDescription = "کپی کد",
                    tint = Color(0xFFB9C6DC),
                    modifier = Modifier.size(15.dp)
                )
            }
        }
        Box(
            Modifier
                .fillMaxWidth()
                .height(1.dp)
                .background(
                    Brush.horizontalGradient(
                        listOf(Color(0xFF22D3EE), Color(0xFF818CF8), Color(0xFFC084FC))
                    )
                )
        )
        Box(
            modifier = Modifier
                .horizontalScroll(codeScroll)
                .padding(horizontal = 12.dp, vertical = 8.dp)
        ) {
            Text(
                text = code,
                color = Color(0xFFE2E8F0),
                fontFamily = FontFamily.Monospace,
                style = MaterialTheme.typography.bodySmall
            )
        }
    }
}

package com.anishtayin.pocketagent.ui.components

import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Checklist
import androidx.compose.material.icons.filled.Link
import androidx.compose.material.icons.filled.Public
import androidx.compose.material.icons.filled.RadioButtonUnchecked
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.anishtayin.pocketagent.ui.theme.Depth
import com.anishtayin.pocketagent.ui.theme.EnterAnimated
import com.anishtayin.pocketagent.ui.theme.LocalPalette
import com.anishtayin.pocketagent.ui.theme.depthPanel


/** Live task plan checklist card, updated by the agent as it works. */
@Composable
internal fun PlanCard(plan: String) {
    val p = LocalPalette.current
    data class Step(val text: String, val status: Int) // 0 todo, 1 doing, 2 done
    val steps = plan.lines().map { it.trim() }.filter { it.isNotBlank() }.map { line ->
        when {
            line.startsWith("[x]") || line.startsWith("[X]") -> Step(line.drop(3).trim(), 2)
            line.startsWith("[~]") || line.startsWith("[-]") -> Step(line.drop(3).trim(), 1)
            line.startsWith("[ ]") -> Step(line.drop(3).trim(), 0)
            else -> Step(line, 0)
        }
    }
    if (steps.isEmpty()) return
    val done = steps.count { it.status == 2 }
    EnterAnimated {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .depthPanel(
                Depth.Card, RoundedCornerShape(14.dp),
                p.glass, listOf(p.accent1, p.accent2, p.accent3),
                borderAlpha = 0.30f
            )
            .padding(12.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(
                modifier = Modifier
                    .size(28.dp)
                    .clip(RoundedCornerShape(8.dp))
                    .background(p.accent),
                contentAlignment = Alignment.Center
            ) {
                Icon(Icons.Filled.Checklist, contentDescription = null, tint = Color.White, modifier = Modifier.size(16.dp))
            }
            Spacer(Modifier.width(9.dp))
            Text(
                text = "پلن کار",
                style = MaterialTheme.typography.labelLarge,
                fontWeight = FontWeight.Bold,
                color = p.text,
                modifier = Modifier.weight(1f)
            )
            Text(
                text = "$done / ${steps.size}",
                style = MaterialTheme.typography.labelSmall,
                color = p.muted
            )
        }
        Spacer(Modifier.height(8.dp))
        val progress by androidx.compose.animation.core.animateFloatAsState(
            targetValue = done.toFloat() / steps.size,
            animationSpec = tween(500),
            label = "planProgress"
        )
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(5.dp)
                .clip(RoundedCornerShape(50))
                .background(p.softFill)
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth(progress)
                    .height(5.dp)
                    .clip(RoundedCornerShape(50))
                    .background(
                        Brush.horizontalGradient(listOf(p.accent1, p.accent2, p.accent3))
                    )
                    .shadow(3.dp, RoundedCornerShape(50), spotColor = p.accent2.copy(alpha = 0.5f))
            )
        }
        Spacer(Modifier.height(7.dp))
        steps.forEach { step ->
            Row(
                modifier = Modifier.padding(vertical = 3.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                when (step.status) {
                    2 -> Icon(
                        Icons.Filled.CheckCircle,
                        contentDescription = null,
                        modifier = Modifier.size(16.dp),
                        tint = p.success
                    )
                    1 -> CircularProgressIndicator(modifier = Modifier.size(14.dp), strokeWidth = 2.dp, color = p.accent2)
                    else -> Icon(
                        Icons.Filled.RadioButtonUnchecked,
                        contentDescription = null,
                        modifier = Modifier.size(16.dp),
                        tint = p.muted
                    )
                }
                Spacer(Modifier.width(9.dp))
                Text(
                    text = step.text,
                    style = MaterialTheme.typography.bodySmall,
                    color = if (step.status == 2) p.muted else p.text,
                    fontWeight = if (step.status == 1) FontWeight.Bold else FontWeight.Normal
                )
            }
        }
    }
    }
}

/** Web sources of an answer: tappable domain chips. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun SourcesSection(sources: String) {
    val p = LocalPalette.current
    val context = LocalContext.current
    val urls = sources.lines().map { it.trim() }.filter { it.isNotBlank() }.distinct()
    if (urls.isEmpty()) return
    EnterAnimated {
    Column(
        modifier = Modifier
            .depthPanel(
                Depth.Card, RoundedCornerShape(14.dp),
                p.glass, listOf(p.accent2, p.accent3),
                borderAlpha = 0.25f
            )
            .padding(horizontal = 12.dp, vertical = 10.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(
                Icons.Filled.Link,
                contentDescription = null,
                modifier = Modifier.size(14.dp),
                tint = p.muted
            )
            Spacer(Modifier.width(5.dp))
            Text(
                text = "منابع",
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.Bold,
                color = p.muted
            )
        }
        Spacer(Modifier.height(6.dp))
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            urls.take(8).forEach { url ->
                val host = try {
                    android.net.Uri.parse(url).host ?: url
                } catch (e: Exception) {
                    url
                }
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(50))
                        .background(p.chipBg)
                        .border(1.dp, p.chipBorder, RoundedCornerShape(50))
                        .clickable {
                            // Source URLs come from remote APIs and from the
                            // model, and ACTION_VIEW accepts any scheme: an
                            // `intent:`, `sms:` or `content:` URL would launch
                            // an arbitrary activity or a pre-addressed message
                            // on tap. Only real web links are opened.
                            val uri = android.net.Uri.parse(url)
                            val scheme = uri.scheme?.lowercase()
                            if (scheme != "http" && scheme != "https") {
                                Toast.makeText(context, "لینک باز نشد", Toast.LENGTH_SHORT).show()
                            } else {
                                try {
                                    context.startActivity(Intent(Intent.ACTION_VIEW, uri))
                                } catch (e: Exception) {
                                    Toast.makeText(context, "لینک باز نشد", Toast.LENGTH_SHORT).show()
                                }
                            }
                        }
                        .padding(horizontal = 10.dp, vertical = 5.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        Icons.Filled.Public,
                        contentDescription = null,
                        modifier = Modifier.size(12.dp),
                        tint = p.accent2
                    )
                    Spacer(Modifier.width(5.dp))
                    Text(
                        text = host.removePrefix("www."),
                        style = MaterialTheme.typography.labelSmall,
                        color = p.chipText
                    )
                }
            }
        }
    }
    }
}

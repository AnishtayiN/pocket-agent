package com.anishtayin.pocketagent.ui.components

import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.Psychology
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.anishtayin.pocketagent.ui.theme.LocalPalette
import kotlinx.coroutines.delay


// ==== SECTION: live ====

/** Thinking state: a shimmering status line, elapsed seconds, and a soft
 *  live preview of the model's reasoning. */
@Composable
internal fun ThinkingBubble(status: String, reasoning: String) {
    val p = LocalPalette.current
    val transition = rememberInfiniteTransition(label = "thinking")
    val shimmer by transition.animateFloat(
        initialValue = 0.45f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(900), RepeatMode.Reverse),
        label = "shimmer"
    )
    // sweeping light band position for the status-text shimmer
    val sweep by transition.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(1600), RepeatMode.Restart),
        label = "sweep"
    )
    val shimmerShift = sweep * 420f - 140f
    var seconds by remember { mutableStateOf(0) }
    LaunchedEffect(Unit) {
        while (true) {
            delay(1000)
            seconds++
        }
    }
    // three staggered bouncing dots
    val dots = rememberInfiniteTransition(label = "dots")
    val d1 by dots.animateFloat(
        initialValue = 0.25f, targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(450), RepeatMode.Reverse, androidx.compose.animation.core.StartOffset(0)),
        label = "d1"
    )
    val d2 by dots.animateFloat(
        initialValue = 0.25f, targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(450), RepeatMode.Reverse, androidx.compose.animation.core.StartOffset(150)),
        label = "d2"
    )
    val d3 by dots.animateFloat(
        initialValue = 0.25f, targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(450), RepeatMode.Reverse, androidx.compose.animation.core.StartOffset(300)),
        label = "d3"
    )
    Column(modifier = Modifier.fillMaxWidth()) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(
                Icons.Filled.Psychology,
                contentDescription = null,
                modifier = Modifier
                    .size(19.dp)
                    .alpha(shimmer),
                tint = p.accent2
            )
            Spacer(Modifier.width(8.dp))
            // a gradient light-band sweeping across the status text
            Text(
                text = status.ifBlank { "در حال فکر کردن…" },
                fontWeight = FontWeight.Bold,
                style = MaterialTheme.typography.bodyMedium.copy(
                    brush = Brush.linearGradient(
                        colors = listOf(
                            p.muted.copy(alpha = 0.75f),
                            p.accent2,
                            p.muted.copy(alpha = 0.75f)
                        ),
                        start = Offset(shimmerShift - 140f, 0f),
                        end = Offset(shimmerShift + 140f, 0f)
                    )
                )
            )
            Spacer(Modifier.width(10.dp))
            listOf(d1 to p.accent1, d2 to p.accent2, d3 to p.accent3).forEach { (a, c) ->
                Box(
                    modifier = Modifier
                        .padding(horizontal = 2.dp)
                        .size(6.dp)
                        .alpha(a)
                        .graphicsLayer {
                            scaleX = 0.7f + 0.5f * a
                            scaleY = 0.7f + 0.5f * a
                        }
                        .clip(CircleShape)
                        .background(c)
                )
            }
            if (seconds > 0) {
                Spacer(Modifier.width(8.dp))
                Text(
                    text = "${seconds}ث",
                    style = MaterialTheme.typography.labelSmall,
                    color = p.muted
                )
            }
        }
        if (reasoning.isNotBlank()) {
            Spacer(Modifier.height(9.dp))
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(p.softFill)
                    .padding(horizontal = 12.dp, vertical = 9.dp)
            ) {
                Text(
                    text = reasoning.takeLast(600),
                    style = MaterialTheme.typography.bodySmall,
                    color = p.muted,
                    maxLines = 6,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}

/** Small name header above assistant text. */
@Composable
internal fun AssistantHeader(agentName: String, time: Long) {
    val p = LocalPalette.current
    Row(verticalAlignment = Alignment.CenterVertically) {
        MiniOrb(26, p)
        Spacer(Modifier.width(8.dp))
        Text(
            text = agentName,
            style = MaterialTheme.typography.labelLarge,
            fontWeight = FontWeight.Bold,
            color = p.text
        )
        val t = timeLabel(time)
        if (t.isNotBlank()) {
            Spacer(Modifier.width(8.dp))
            Text(
                text = t,
                style = MaterialTheme.typography.labelSmall,
                color = p.muted
            )
        }
    }
}

/** The answer appearing token-by-token with a blinking cursor. */
@Composable
internal fun StreamingBubble(text: String, reasoning: String, agentName: String) {
    val p = LocalPalette.current
    val transition = rememberInfiniteTransition(label = "cursor")
    val cursorAlpha by transition.animateFloat(
        initialValue = 1f,
        targetValue = 0f,
        animationSpec = infiniteRepeatable(tween(530), RepeatMode.Reverse),
        label = "cursorAlpha"
    )
    Column(modifier = Modifier.fillMaxWidth()) {
        AssistantHeader(agentName = agentName, time = 0L)
        Spacer(Modifier.height(7.dp))
        if (reasoning.isNotBlank()) {
            ReasoningSection(reasoning = reasoning, live = true)
            Spacer(Modifier.height(9.dp))
        }
        Row(verticalAlignment = Alignment.Bottom) {
            Box(modifier = Modifier.weight(1f)) {
                MessageContent(text)
            }
            Text(
                text = "▌",
                color = p.accent2,
                modifier = Modifier.alpha(cursorAlpha)
            )
        }
    }
}

/** Collapsible "فرایند فکر" card on a finished answer. */
@Composable
internal fun ReasoningSection(reasoning: String, live: Boolean = false) {
    val p = LocalPalette.current
    var expanded by rememberSaveable { mutableStateOf(false) }
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(p.softFill)
            .border(1.dp, p.hairline, RoundedCornerShape(12.dp))
            .padding(horizontal = 11.dp, vertical = 8.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clickable { expanded = !expanded },
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                Icons.Filled.Psychology,
                contentDescription = null,
                modifier = Modifier.size(16.dp),
                tint = p.accent2
            )
            Spacer(Modifier.width(7.dp))
            Text(
                text = if (live) "در حال فکر کردن…" else "فرایند فکر",
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.Bold,
                color = p.accent2,
                modifier = Modifier.weight(1f)
            )
            Icon(
                if (expanded) Icons.Filled.ExpandLess else Icons.Filled.ExpandMore,
                contentDescription = null,
                modifier = Modifier.size(18.dp),
                tint = p.muted
            )
        }
        if (expanded) {
            Spacer(Modifier.height(6.dp))
            Text(
                text = reasoning,
                style = MaterialTheme.typography.bodySmall,
                color = p.muted
            )
        } else if (live) {
            Spacer(Modifier.height(6.dp))
            Text(
                text = reasoning.takeLast(300),
                style = MaterialTheme.typography.bodySmall,
                color = p.muted,
                maxLines = 4,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

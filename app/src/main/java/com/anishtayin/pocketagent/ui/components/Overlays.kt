package com.anishtayin.pocketagent.ui.components

import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.anishtayin.pocketagent.ui.theme.Depth
import com.anishtayin.pocketagent.ui.theme.OrbMode
import com.anishtayin.pocketagent.ui.theme.PocketPalette
import com.anishtayin.pocketagent.ui.theme.bouncyPress
import com.anishtayin.pocketagent.ui.theme.depthPanel
import kotlin.math.PI
import kotlin.math.sin


/* ==========================================================================
 * The ambient field — orbs + stars + vignette, one Canvas
 * ========================================================================== */

/** The v9.3 drifting orbs, enriched with twinkling stars and a soft
 *  vignette for depth. Still a single Canvas with three phases. */
@Composable
internal fun AmbientField(
    p: PocketPalette,
    modifier: Modifier = Modifier
) {
    val t = rememberInfiniteTransition(label = "ambient")
    val phase1 by t.animateFloat(
        initialValue = 0f, targetValue = (2 * PI).toFloat(),
        animationSpec = infiniteRepeatable(tween(36000), RepeatMode.Restart),
        label = "p1"
    )
    val phase2 by t.animateFloat(
        initialValue = 0f, targetValue = (2 * PI).toFloat(),
        animationSpec = infiniteRepeatable(tween(47000), RepeatMode.Restart),
        label = "p2"
    )
    val phase3 by t.animateFloat(
        initialValue = 0f, targetValue = (2 * PI).toFloat(),
        animationSpec = infiniteRepeatable(tween(58000), RepeatMode.Restart),
        label = "p3"
    )
    Canvas(modifier = modifier.fillMaxSize()) {
        val w = size.width
        val h = size.height
        fun orb(color: Color, cx: Float, cy: Float, r: Float) {
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(color.copy(alpha = p.orbAlpha), Color.Transparent),
                    center = Offset(cx, cy), radius = r
                ),
                center = Offset(cx, cy), radius = r
            )
        }
        orb(p.accent1, w * (0.25f + 0.18f * sin(phase1)), h * (0.14f + 0.06f * sin(phase1 * 1.3f)), w * 0.75f)
        orb(p.accent3, w * (0.85f + 0.14f * sin(phase2 + 2f)), h * (0.45f + 0.10f * sin(phase2)), w * 0.85f)
        orb(p.accent2, w * (0.35f + 0.20f * sin(phase3 + 4f)), h * (0.92f + 0.05f * sin(phase3 * 0.7f)), w * 0.9f)
        // twinkling stars — deterministic positions, one shared phase
        val starTint = if (p.dark) Color.White else p.accent2
        for (i in 0 until 44) {
            val fx = ((i * 73) % 97) / 97f
            val fy = ((i * 151) % 89) / 89f
            val tw = 0.5f + 0.5f * sin(phase1 * 2f + i * 1.71f)
            drawCircle(
                color = starTint.copy(alpha = 0.05f + 0.07f * tw),
                radius = (1.1f + tw * 1.1f).dp.toPx(),
                center = Offset(fx * w, fy * h)
            )
        }
        // vignette: darker edges, alive depth
        drawRect(
            brush = Brush.radialGradient(
                colors = listOf(Color.Transparent, p.bg.copy(alpha = 0.5f)),
                center = Offset(w / 2f, h * 0.45f),
                radius = maxOf(w, h) * 0.85f
            ),
            size = size
        )
    }
}

/* ==========================================================================
 * Full-screen voice overlay
 * ========================================================================== */

/** The immersive voice state: the orb in the middle with live sound waves,
 *  the words being heard, and one big stop button. Tap anywhere to close. */
@Composable
internal fun VoiceOverlay(
    mode: OrbMode,
    heardText: String,
    agentName: String,
    p: PocketPalette,
    onStop: () -> Unit
) {
    val haptics = LocalHapticFeedback.current
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(p.bg.copy(alpha = 0.90f))
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null
            ) { onStop() },
        contentAlignment = Alignment.Center
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            AuraOrb(size = 150.dp, mode = mode, p = p)
            Spacer(Modifier.height(22.dp))
            Text(
                text = agentName,
                style = MaterialTheme.typography.headlineSmall.merge(
                    TextStyle(brush = p.accent)
                ),
                fontWeight = FontWeight.ExtraBold
            )
            Spacer(Modifier.height(6.dp))
            Text(
                text = if (mode == OrbMode.Listening) "در حال شنیدن…" else "در حال خواندن پاسخ…",
                style = MaterialTheme.typography.bodyMedium,
                color = p.muted
            )
            if (mode == OrbMode.Listening && heardText.isNotBlank()) {
                Spacer(Modifier.height(20.dp))
                Column(
                    modifier = Modifier
                        .padding(horizontal = 32.dp)
                        .depthPanel(
                            Depth.Card, RoundedCornerShape(16.dp),
                            p.glass, listOf(p.accent1, p.accent2, p.accent3),
                            borderAlpha = 0.25f
                        )
                        .padding(horizontal = 16.dp, vertical = 12.dp)
                ) {
                    Text(
                        text = heardText,
                        style = MaterialTheme.typography.bodyMedium,
                        color = p.text,
                        textAlign = TextAlign.Center
                    )
                }
            }
            Spacer(Modifier.height(40.dp))
            val stopInteraction = remember { MutableInteractionSource() }
            Row(
                modifier = Modifier
                    .bouncyPress(stopInteraction)
                    .clip(CircleShape)
                    .background(p.danger)
                    .clickable(interactionSource = stopInteraction,
                        indication = null) {
                        haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                        onStop()
                    }
                    .padding(horizontal = 26.dp, vertical = 14.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    Icons.Filled.Stop, contentDescription = null,
                    tint = Color.White, modifier = Modifier.size(22.dp)
                )
                Spacer(Modifier.width(8.dp))
                Text(
                    text = "توقف",
                    color = Color.White,
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.Bold
                )
            }
        }
    }
}

/* ==========================================================================
 * Glass dialog (replaces the stock Material3 AlertDialog)
 * ========================================================================== */

@Composable
internal fun AuraDialog(
    title: String,
    text: String,
    confirmLabel: String,
    dismissLabel: String,
    p: PocketPalette,
    danger: Boolean = false,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit
) {
    androidx.compose.ui.window.Dialog(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .depthPanel(
                    Depth.Hero, RoundedCornerShape(20.dp), p.glass,
                    listOf(p.accent1, p.accent2, p.accent3), borderAlpha = 0.45f
                )
                .padding(20.dp)
        ) {
            Text(
                text = title,
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
                color = p.text
            )
            Spacer(Modifier.height(10.dp))
            Text(
                text = text,
                style = MaterialTheme.typography.bodyMedium,
                color = p.muted
            )
            Spacer(Modifier.height(20.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.End,
                verticalAlignment = Alignment.CenterVertically
            ) {
                TextButton(onClick = onDismiss) {
                    Text(dismissLabel, color = p.muted)
                }
                Spacer(Modifier.width(6.dp))
                val confirmInteraction = remember { MutableInteractionSource() }
                Button(
                    onClick = onConfirm,
                    interactionSource = confirmInteraction,
                    modifier = Modifier.bouncyPress(confirmInteraction, 0.94f),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (danger) p.danger else p.accent2
                    )
                ) {
                    Text(confirmLabel, color = Color.White)
                }
            }
        }
    }
}

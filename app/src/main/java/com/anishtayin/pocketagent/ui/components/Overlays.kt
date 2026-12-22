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
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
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
 * The ambient field — aurora curtains + orbs + parallax stars + a
 * shooting star + vignette, all in one Canvas
 * ========================================================================== */

/** The v9.8 «Nebula» sky: two flowing aurora ribbons on top of the v9.3
 *  drifting orbs, a two-layer parallax starfield, and a shooting star
 *  that crosses the sky every ~11s. Still a single Canvas — cheap math,
 *  no blur, steady 60 fps on the reference device. */
@Composable
internal fun AmbientField(
    p: PocketPalette,
    modifier: Modifier = Modifier
) {
    // Vega flat page: zero orb alpha means no ambient sky at all — the
    // background is a plain grouped surface, not a nebula.
    if (p.orbAlpha <= 0f) return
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
    // shooting star: visible only during the first 13% of an 11s cycle
    val meteor by t.animateFloat(
        initialValue = 0f, targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(11000), RepeatMode.Restart),
        label = "meteor"
    )
    // aurora ribbons remember their paths across frames — only the
    // control points move, so no per-frame Path allocation
    val ribbon1 = remember { Path() }
    val ribbon2 = remember { Path() }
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

        // aurora curtains: two sine ribbons flowing across the upper sky,
        // each filled with a vertical fade so they read as light, not paint
        fun ribbon(path: Path, baseY: Float, amp: Float, thick: Float, phase: Float, k: Float, top: Color, alpha: Float) {
            path.rewind()
            val steps = 22
            val dx = w / steps
            path.moveTo(-dx, baseY + amp * sin(phase - k))
            for (i in 0..steps + 1) {
                val x = i * dx
                path.lineTo(x, baseY + amp * sin(k * (x / w) * 2f * PI.toFloat() + phase))
            }
            for (i in steps + 1 downTo -1) {
                val x = i * dx
                val y = baseY + thick + amp * 0.7f * sin(k * (x / w) * 2f * PI.toFloat() + phase + 0.9f)
                path.lineTo(x, y)
            }
            path.close()
            drawPath(
                path = path,
                brush = Brush.verticalGradient(
                    colors = listOf(top.copy(alpha = alpha), top.copy(alpha = alpha * 0.35f), Color.Transparent),
                    startY = baseY - amp,
                    endY = baseY + thick + amp
                )
            )
        }
        val ribbonAlpha = if (p.dark) 0.14f else 0.09f
        ribbon(ribbon1, h * 0.10f, h * 0.035f, h * 0.10f, phase1 * 1.6f, 1.3f, p.accent1, ribbonAlpha)
        ribbon(ribbon2, h * 0.20f, h * 0.045f, h * 0.13f, -phase2 * 1.2f + 2f, 0.9f, p.accent3, ribbonAlpha * 0.85f)

        // parallax starfield: a far layer that barely drifts and a near
        // layer that swims slowly — deterministic positions, shared phases
        val starTint = if (p.dark) Color.White else p.accent2
        for (i in 0 until 30) {
            val fx = (((i * 73) % 97) / 97f + phase3 * 0.004f) % 1f
            val fy = ((i * 151) % 89) / 89f
            val tw = 0.5f + 0.5f * sin(phase1 * 2f + i * 1.71f)
            drawCircle(
                color = starTint.copy(alpha = 0.04f + 0.06f * tw),
                radius = (0.8f + tw * 0.8f).dp.toPx(),
                center = Offset(fx * w, fy * h)
            )
        }
        for (i in 0 until 16) {
            val fx = (((i * 41 + 13) % 83) / 83f + phase2 * 0.009f) % 1f
            val fy = (((i * 97 + 7) % 79) / 79f + phase1 * 0.003f) % 1f
            val tw = 0.5f + 0.5f * sin(phase2 * 2.4f + i * 2.3f)
            drawCircle(
                color = starTint.copy(alpha = 0.07f + 0.11f * tw),
                radius = (1.1f + tw * 1.2f).dp.toPx(),
                center = Offset(fx * w, fy * h)
            )
        }

        // shooting star: a bright head with a fading gradient tail
        if (meteor < 0.13f) {
            val prog = meteor / 0.13f
            val fade = sin(prog * PI.toFloat())
            val hx = w * (0.88f - 0.55f * prog)
            val hy = h * (0.06f + 0.20f * prog)
            val tail = w * 0.16f
            drawLine(
                brush = Brush.linearGradient(
                    colors = listOf(Color.Transparent, starTint.copy(alpha = 0.55f * fade)),
                    start = Offset(hx + tail, hy - tail * 0.36f),
                    end = Offset(hx, hy)
                ),
                start = Offset(hx + tail, hy - tail * 0.36f),
                end = Offset(hx, hy),
                strokeWidth = 1.6.dp.toPx(),
                cap = StrokeCap.Round
            )
            drawCircle(
                color = starTint.copy(alpha = 0.85f * fade),
                radius = 1.8.dp.toPx(),
                center = Offset(hx, hy)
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
                    Text(confirmLabel, color = p.onAccent)
                }
            }
        }
    }
}

package com.anishtayin.pocketagent.ui.theme

import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin
import kotlinx.coroutines.delay


/* ==========================================================================
 * Aura v9.4 — the shared depth system.
 *
 * Three elevation levels (Depth), glass panels, the living orb that reacts
 * to the agent's state, the enriched ambient field (orbs + stars +
 * vignette), entrance animations, bouncy press physics, the full-screen
 * voice overlay and the first-run splash/onboarding. Everything is Canvas +
 * spring/tween — no blur (Poco X3 Pro stays at a steady 60 fps), no new
 * dependencies, minSdk 24 safe.
 * ========================================================================== */

/** Agent moods that drive the mascot — the same 7 states as the Windows
 *  (Three.js) version, all fed from real app state. */
internal enum class OrbMode { Idle, Thinking, Listening, Speaking, Success, Error, Sleep }

/** Short Persian mascot reactions — identical to the Windows version. */
internal val MascotReactions = listOf(
    "سلام! بیدارم و آماده‌ام!",
    "اوه! چه لمسی!",
    "بله؟ می‌شنوتم!",
    "دوباره بگو!",
    "خوشحالم اینجایی!",
    "اوکیه، حسابی‌ام!",
)

/** The shared depth scale. */
internal enum class Depth(val elevation: Dp) {
    Background(2.dp),
    Card(8.dp),
    Hero(16.dp)
}

/** Level-N floating panel: soft shadow + glass fill + aurora hairline. */
internal fun Modifier.depthPanel(
    level: Depth,
    shape: RoundedCornerShape,
    glass: Color,
    accents: List<Color>,
    borderAlpha: Float = 0.35f
): Modifier = this
    .shadow(level.elevation, shape)
    .clip(shape)
    .background(glass)
    .border(
        1.dp,
        Brush.linearGradient(accents.map { it.copy(alpha = borderAlpha) }),
        shape
    )

/** Springy press-in for buttons and chips (physics, not duration). */
@Composable
internal fun Modifier.bouncyPress(
    interaction: MutableInteractionSource,
    pressedScale: Float = 0.88f
): Modifier {
    val pressed by interaction.collectIsPressedAsState()
    val scale by animateFloatAsState(
        targetValue = if (pressed) pressedScale else 1f,
        animationSpec = spring(
            dampingRatio = Spring.DampingRatioMediumBouncy,
            stiffness = Spring.StiffnessMediumLow
        ),
        label = "press"
    )
    return graphicsLayer {
        scaleX = scale
        scaleY = scale
    }
}

/** Gentle entrance: fade + rise + scale-from-0.985, spring-driven.
 *  [delayMillis] staggers siblings so lists cascade in. */
@Composable
internal fun EnterAnimated(
    modifier: Modifier = Modifier,
    delayMillis: Int = 0,
    content: @Composable () -> Unit
) {
    var shown by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        if (delayMillis > 0) delay(delayMillis.toLong())
        shown = true
    }
    val progress by animateFloatAsState(
        targetValue = if (shown) 1f else 0f,
        animationSpec = spring(dampingRatio = 0.8f, stiffness = 380f),
        label = "enter"
    )
    Box(
        modifier = modifier.graphicsLayer {
            alpha = progress
            translationY = (1f - progress) * 12.dp.toPx()
            val s = 0.985f + 0.015f * progress
            scaleX = s
            scaleY = s
        }
    ) { content() }
}

/* ==========================================================================
 * Aura v9.8 — the «Nebula» graphics layer: rotating aurora borders,
 * flowing gradient text and the periodic glass sheen. Same rules as the
 * rest of the depth system: Canvas + tween only, no blur, no new deps.
 * ========================================================================== */

/** A linear-gradient brush whose direction slowly rotates — the aurora
 *  hairline that never sits still. One shared instance can feed many
 *  borders (hoist it once per screen, not per chip). */
@Composable
internal fun rotatingAuroraBrush(
    colors: List<Color>,
    periodMillis: Int = 6000,
    alpha: Float = 1f
): Brush {
    val t = rememberInfiniteTransition(label = "auroraBorder")
    val angle by t.animateFloat(
        initialValue = 0f,
        targetValue = (2 * PI).toFloat(),
        animationSpec = infiniteRepeatable(tween(periodMillis), RepeatMode.Restart),
        label = "auroraAngle"
    )
    // a wide virtual circle so the gradient reads as a smooth sweep on any
    // element size — the border only samples a slice of it
    val r = 900f
    val cx = 450f
    val cy = 450f
    return Brush.linearGradient(
        colors = colors.map { it.copy(alpha = it.alpha * alpha) },
        start = Offset(cx + r * cos(angle), cy + r * sin(angle)),
        end = Offset(cx - r * cos(angle), cy - r * sin(angle))
    )
}

/** A gradient brush that flows through the text it paints — the hero
 *  greeting reads as liquid aurora. [colors] is looped (first == last)
 *  so the wrap-around is seamless. */
@Composable
internal fun flowingTextBrush(
    colors: List<Color>,
    periodMillis: Int = 7000
): Brush {
    val t = rememberInfiniteTransition(label = "flowText")
    val shift by t.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(periodMillis), RepeatMode.Restart),
        label = "flowShift"
    )
    val span = 640f
    val x = shift * span
    return Brush.linearGradient(
        colors = colors + colors.first(),
        start = Offset(x - span, 0f),
        end = Offset(x, 0f)
    )
}

/** Periodic diagonal light band sweeping across a glass surface — the
 *  «sheen» that makes cards read as polished glass. Drawn after content,
 *  clipped by whatever clip precedes it in the chain. The band is only
 *  alive during the first 26% of each cycle, then the surface rests. */
@Composable
internal fun Modifier.shimmerSweep(
    enabled: Boolean = true,
    periodMillis: Int = 4600,
    peakAlpha: Float = 0.10f
): Modifier {
    if (!enabled) return this
    val t = rememberInfiniteTransition(label = "sheen")
    val shift by t.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(periodMillis), RepeatMode.Restart),
        label = "sheenShift"
    )
    return this.drawWithContent {
        drawContent()
        if (shift < 0.26f) {
            val prog = shift / 0.26f
            // fade in and out inside the active window so the band never pops
            val envelope = sin(prog * PI.toFloat())
            val w = size.width
            val h = size.height
            val band = w * 0.38f
            val x = (w + band * 2f) * prog - band
            drawRect(
                brush = Brush.linearGradient(
                    colors = listOf(
                        Color.Transparent,
                        Color.White.copy(alpha = peakAlpha * envelope),
                        Color.Transparent
                    ),
                    start = Offset(x, 0f),
                    end = Offset(x + band, h)
                )
            )
        }
    }
}

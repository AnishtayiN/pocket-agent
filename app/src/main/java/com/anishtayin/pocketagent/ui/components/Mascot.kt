package com.anishtayin.pocketagent.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.anishtayin.pocketagent.ui.theme.Depth
import com.anishtayin.pocketagent.ui.theme.MascotReactions
import com.anishtayin.pocketagent.ui.theme.OrbMode
import com.anishtayin.pocketagent.ui.theme.PocketPalette
import com.anishtayin.pocketagent.ui.theme.depthPanel
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin
import kotlin.random.Random
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch


/* ==========================================================================
 * The living orb
 * ========================================================================== */

/**
 * The one mascot — «جیبی»: the same character as the Windows (Three.js)
 * version. A glossy sphere with a teal→violet radial body, a specular
 * spark, two dark glossy eyes with white highlights, a simple smile, an
 * orbit ring carrying 5 glowing particles, a breathing glow halo and a
 * soft ground shadow. All 7 moods are fed from the real app state:
 * Idle (float + breathe + blink 3–5s), Thinking (eyes up, fast ring),
 * Listening (mic lean + voice waves), Speaking (pulse + gentle hop),
 * Success (happy bounce + particle burst), Error (red glow + shake),
 * Sleep (dim and very slow after a long idle). Tap = bounce + a short
 * Persian reaction.
 */
@Composable
internal fun AuraOrb(
    size: Dp,
    mode: OrbMode,
    p: PocketPalette,
    modifier: Modifier = Modifier,
    tilt: Float = 0f,
    onPoke: (() -> Unit)? = null,
    reactionBubble: Boolean = true
) {
    // Sleep after a long idle — dim and very slow, wakes on any other mood
    var sleeping by remember { mutableStateOf(false) }
    LaunchedEffect(mode) {
        if (mode == OrbMode.Idle) {
            delay(45_000)
            sleeping = true
        } else {
            sleeping = false
        }
    }
    // Success / Error are momentary moods: shown once, then back to calm
    var momentDone by remember { mutableStateOf(false) }
    LaunchedEffect(mode) {
        momentDone = false
        when (mode) {
            OrbMode.Success -> { delay(1400); momentDone = true }
            OrbMode.Error -> { delay(900); momentDone = true }
            else -> {}
        }
    }
    val eff = when {
        mode == OrbMode.Idle && sleeping -> OrbMode.Sleep
        momentDone -> OrbMode.Idle
        else -> mode
    }

    val spinMs = when (eff) {
        OrbMode.Sleep -> 26000
        OrbMode.Idle -> 9000
        OrbMode.Thinking -> 2600
        OrbMode.Listening -> 1900
        OrbMode.Speaking -> 3400
        OrbMode.Success -> 3000
        OrbMode.Error -> 5200
    }
    val breathMs = when (eff) {
        OrbMode.Sleep -> 5200
        OrbMode.Idle -> 2400
        OrbMode.Thinking -> 900
        OrbMode.Listening -> 620
        OrbMode.Speaking -> 1050
        OrbMode.Success -> 800
        OrbMode.Error -> 480
    }
    val breathAmp = when (eff) {
        OrbMode.Sleep -> 0.02f
        OrbMode.Idle -> 0.06f
        OrbMode.Thinking -> 0.12f
        OrbMode.Listening -> 0.15f
        OrbMode.Speaking -> 0.12f
        OrbMode.Success -> 0.14f
        OrbMode.Error -> 0.18f
    }

    val t = rememberInfiniteTransition(label = "orb")
    val angle by t.animateFloat(
        initialValue = 0f, targetValue = 360f,
        animationSpec = infiniteRepeatable(tween(spinMs), RepeatMode.Restart),
        label = "angle"
    )
    val angle2 by t.animateFloat(
        initialValue = 360f, targetValue = 0f,
        animationSpec = infiniteRepeatable(tween(spinMs * 7 / 4), RepeatMode.Restart),
        label = "angle2"
    )
    val breath by t.animateFloat(
        initialValue = 0f, targetValue = (2 * PI).toFloat(),
        animationSpec = infiniteRepeatable(tween(breathMs), RepeatMode.Restart),
        label = "breath"
    )
    val wave by t.animateFloat(
        initialValue = 0f, targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(1400), RepeatMode.Restart),
        label = "wave"
    )
    val wave2 by t.animateFloat(
        initialValue = 0.5f, targetValue = 1.5f,
        animationSpec = infiniteRepeatable(tween(1400), RepeatMode.Restart),
        label = "wave2"
    )
    /* slow, non-repeating-looking phase used for the tiny eye saccades, so the
       gaze never sits perfectly still even when the device is not moving */
    val saccade by t.animateFloat(
        initialValue = 0f, targetValue = (2 * PI).toFloat(),
        animationSpec = infiniteRepeatable(tween(5200), RepeatMode.Restart),
        label = "saccade"
    )
    // success particle burst progress (one tween per mood change)
    val burst by animateFloatAsState(
        targetValue = if (mode == OrbMode.Success) 1f else 0f,
        animationSpec = tween(1150),
        label = "burst"
    )

    // blinking every 3–5s (drawn only while not Thinking)
    var blink by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        while (true) {
            delay(Random.nextLong(2800, 5000))
            blink = true
            delay(130)
            blink = false
        }
    }

    // tap = happy bounce + one short Persian reaction
    val scope = rememberCoroutineScope()
    val haptics = LocalHapticFeedback.current
    val bounce = remember { Animatable(1f) }
    var reaction by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(reaction) {
        if (reaction != null) {
            delay(1900)
            reaction = null
        }
    }
    fun hopTo(value: Float) {
        scope.launch {
            bounce.snapTo(1f)
            bounce.animateTo(
                value,
                spring(dampingRatio = Spring.DampingRatioMediumBouncy, stiffness = 520f)
            )
            bounce.animateTo(
                1f,
                spring(dampingRatio = Spring.DampingRatioMediumBouncy,
                    stiffness = Spring.StiffnessMedium)
            )
        }
    }
    LaunchedEffect(mode) {
        // the automatic happy hop when a tool/work finishes
        if (mode == OrbMode.Success) hopTo(1.16f)
    }

    val pulsing = eff == OrbMode.Listening || eff == OrbMode.Speaking
    val thinking = eff == OrbMode.Thinking
    // the star glint path is reused across frames — no per-frame allocation
    val starPath = remember { Path() }
    // the body really floats now: a gentle vertical bob riding the breath
    // phase, calmer while busy so it never reads as jitter
    val floatAmp = when (eff) {
        OrbMode.Idle -> 3f
        OrbMode.Sleep -> 1.5f
        else -> 1f
    }
    val haloColor = when (eff) {
        OrbMode.Error -> p.danger
        OrbMode.Sleep -> p.accent2.copy(alpha = 0.35f)
        OrbMode.Success -> p.success
        OrbMode.Listening -> p.danger.copy(alpha = 0.85f)
        else -> p.accent2
    }

    Box(
        modifier = modifier
            .size(size)
            .graphicsLayer {
                scaleX = bounce.value
                scaleY = bounce.value
                translationY = -(bounce.value - 1f) * 30.dp.toPx() +
                    sin(breath) * floatAmp.dp.toPx()
                rotationX = tilt * 7f
                rotationY = tilt * 11f
                cameraDistance = 20 * density
            }
            .pointerInput(onPoke) {
                if (onPoke != null) {
                    detectTapGestures {
                        haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                        hopTo(1.14f)
                        reaction = MascotReactions[Random.nextInt(MascotReactions.size)]
                        onPoke()
                    }
                }
            },
        contentAlignment = Alignment.Center
    ) {
        if (reactionBubble && reaction != null) {
            Text(
                text = reaction ?: "",
                style = MaterialTheme.typography.labelSmall,
                color = p.text,
                modifier = Modifier
                    .offset(y = (-size.value * 0.62f).dp)
                    .depthPanel(
                        Depth.Card, RoundedCornerShape(10.dp),
                        p.glass, listOf(p.accent1, p.accent2, p.accent3),
                        borderAlpha = 0.3f
                    )
                    .padding(horizontal = 9.dp, vertical = 5.dp)
            )
        }
        Canvas(modifier = Modifier.fillMaxSize()) {
            // `this.size` — the Dp parameter `size` shadows DrawScope.size here
            val r = this.size.minDimension / 2f
            val c = Offset(this.size.width / 2f, this.size.height / 2f)

            // breathing glow halo (level-3 bloom)
            val haloR = r * (1.28f + breathAmp * (0.5f + 0.5f * sin(breath)))
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(
                        haloColor.copy(alpha = p.orbAlpha * (if (eff == OrbMode.Sleep) 0.8f else 3.2f)),
                        Color.Transparent
                    ),
                    center = c, radius = haloR
                ),
                radius = haloR, center = c
            )

            // expanding voice waves while listening / speaking
            if (pulsing) {
                val wr1 = r * (0.9f + 0.6f * wave)
                drawCircle(
                    color = p.accent1.copy(alpha = (1f - wave) * 0.45f),
                    radius = wr1, center = c,
                    style = Stroke(width = 2.dp.toPx())
                )
                val w2 = if (wave2 >= 1f) wave2 - 1f else wave2
                val wr2 = r * (0.9f + 0.6f * w2)
                drawCircle(
                    color = p.accent3.copy(alpha = (1f - w2) * 0.40f),
                    radius = wr2, center = c,
                    style = Stroke(width = 1.5.dp.toPx())
                )
            }

            // orbit ring 1: the classic aurora sweep
            rotate(degrees = angle, pivot = c) {
                drawCircle(
                    brush = Brush.sweepGradient(
                        listOf(Color.Transparent, p.accent1, p.accent3,
                            Color.Transparent),
                        center = c
                    ),
                    radius = r * 0.97f, center = c,
                    style = Stroke(width = 2.5.dp.toPx())
                )
            }
            // orbit ring 2: squashed ellipse — the 3D gyro feel
            rotate(degrees = angle2, pivot = c) {
                scale(scaleX = 1f, scaleY = 0.42f, pivot = c) {
                    drawCircle(
                        brush = Brush.sweepGradient(
                            listOf(Color.Transparent, p.accent3, p.accent1,
                                Color.Transparent),
                            center = c
                        ),
                        radius = r * 0.80f, center = c,
                        style = Stroke(width = 1.4.dp.toPx())
                    )
                }
            }
            // the 5 glowing particles riding ring 2 — faster while thinking,
            // each with a short fading trail so the orbit reads as motion
            val particleTint = when (eff) {
                OrbMode.Error -> p.danger
                OrbMode.Sleep -> p.accent2.copy(alpha = 0.5f)
                OrbMode.Success -> p.success
                else -> p.accent3
            }
            val pr = r * 0.80f
            for (i in 0 until 5) {
                for (k in 3 downTo 0) {
                    val deg = ((angle2 + i * 72f - k * 9f) % 360f + 360f) % 360f
                    val a = Math.toRadians(deg.toDouble())
                    val px = c.x + pr * cos(a).toFloat()
                    val py = c.y + pr * 0.42f * sin(a).toFloat()
                    if (k == 0) {
                        drawCircle(
                            color = particleTint,
                            radius = r * (if (thinking) 0.075f else 0.05f),
                            center = Offset(px, py)
                        )
                    } else {
                        drawCircle(
                            color = particleTint.copy(alpha = (1f - k * 0.28f) * 0.5f),
                            radius = r * (if (thinking) 0.06f else 0.04f) * (1f - k * 0.2f),
                            center = Offset(px, py)
                        )
                    }
                }
            }
            // orbit ring 3: thin, counter-rotating — the gyro feel
            rotate(degrees = -angle2 * 0.7f, pivot = c) {
                scale(scaleX = 1f, scaleY = 0.55f, pivot = c) {
                    drawCircle(
                        brush = Brush.sweepGradient(
                            listOf(Color.Transparent, p.accent3, p.accent1,
                                Color.Transparent),
                            center = c
                        ),
                        radius = r * 0.92f, center = c,
                        style = Stroke(width = 1.1.dp.toPx())
                    )
                }
            }

            // ==== NOVA v9.10 — the cosmic star-kitten =====================
            // A whole character, not just a face: head with twitching ears,
            // tiny body + paws, a long glowing tail with a star tip, and the
            // star-eyed face. Original design, same 7 real-state moods.
            val headC = Offset(c.x, c.y - r * 0.18f)
            val headR = r * 0.58f
            val bodyColors = when (eff) {
                OrbMode.Error -> listOf(
                    Color(0xFFFFE2E2), p.danger,
                    p.danger.copy(red = 0.35f)
                )
                OrbMode.Sleep -> listOf(
                    _mixCompat(p.accent2, p.bg, 0.45f),
                    _mixCompat(p.accent2, p.bg, 0.66f),
                    _mixCompat(p.accent3, p.bg, 0.80f)
                )
                else -> listOf(
                    _mixCompat(p.accent1, Color(0xFFEAF6FF), 0.45f),
                    p.accent2,
                    _mixCompat(p.accent3, p.bg, 0.32f)
                )
            }
            val furMid = bodyColors[1]
            val furDeep = bodyColors[2]
            val ink = Color(0xFF0B1024)
            val pink = Color(0xFFF9A8D4)

            // ==== NOVA v9.11 — cosmic ambience =============================
            // soft aurora halo behind the whole character (drawn first, so
            // everything sits inside it)
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(
                        haloColor.copy(alpha = if (eff == OrbMode.Sleep) 0.16f else 0.34f),
                        haloColor.copy(alpha = 0.10f),
                        Color.Transparent
                    ),
                    center = headC, radius = r * 1.55f
                ),
                radius = r * 1.55f, center = headC
            )
            // five twinkling mini-stars drifting around the head — fixed
            // positions, alpha waves at different phases so they never blink
            // in sync (breath doubles as the time phase here)
            for (i in 0..4) {
                val ang = i * 1.42f + 0.6f
                val dist = r * (1.02f + (i % 3) * 0.14f)
                val sx = headC.x + cos(ang) * dist
                val sy = headC.y + sin(ang) * dist * 0.82f
                val tw = sin(breath * 4.1f + i * 2.2f) * 0.5f + 0.5f
                val sgr = r * (0.028f + tw * 0.016f)
                starPath.rewind()
                starPath.moveTo(sx, sy - sgr)
                starPath.quadraticBezierTo(sx + sgr * 0.18f, sy - sgr * 0.18f, sx + sgr, sy)
                starPath.quadraticBezierTo(sx + sgr * 0.18f, sy + sgr * 0.18f, sx, sy + sgr)
                starPath.quadraticBezierTo(sx - sgr * 0.18f, sy + sgr * 0.18f, sx - sgr, sy)
                starPath.quadraticBezierTo(sx - sgr * 0.18f, sy - sgr * 0.18f, sx, sy - sgr)
                starPath.close()
                drawPath(
                    starPath,
                    _mixCompat(p.accent1, Color.White, 0.5f).copy(
                        alpha = 0.18f + tw * 0.5f
                    )
                )
            }

            // tail — a tapering glow-chain curving up behind the body,
            // swaying with the breath (faster while thinking)
            val sway = sin(breath * 0.9f) * r * 0.07f
            val tailStart = Offset(c.x + r * 0.26f, c.y + r * 0.58f)
            val tailCtrl = Offset(c.x + r * 0.98f, c.y + r * 0.52f)
            val tailTip = Offset(c.x + r * 0.86f, c.y - r * 0.02f + sway)
            for (i in 0..9) {
                val t = i / 9f
                val mt = 1f - t
                val px = mt * mt * tailStart.x + 2f * mt * t * tailCtrl.x + t * t * tailTip.x
                val py = mt * mt * tailStart.y + 2f * mt * t * tailCtrl.y + t * t * tailTip.y
                drawCircle(
                    color = _mixCompat(furMid, furDeep, t * 0.6f),
                    radius = r * (0.095f - 0.06f * t),
                    center = Offset(px, py)
                )
            }
            // star at the tail tip — the signature sparkle
            run {
                val gr = r * 0.11f
                starPath.rewind()
                starPath.moveTo(tailTip.x, tailTip.y - gr)
                starPath.quadraticBezierTo(tailTip.x + gr * 0.18f, tailTip.y - gr * 0.18f, tailTip.x + gr, tailTip.y)
                starPath.quadraticBezierTo(tailTip.x + gr * 0.18f, tailTip.y + gr * 0.18f, tailTip.x, tailTip.y + gr)
                starPath.quadraticBezierTo(tailTip.x - gr * 0.18f, tailTip.y + gr * 0.18f, tailTip.x - gr, tailTip.y)
                starPath.quadraticBezierTo(tailTip.x - gr * 0.18f, tailTip.y - gr * 0.18f, tailTip.x, tailTip.y - gr)
                starPath.close()
                drawPath(starPath, _mixCompat(p.accent1, Color.White, 0.5f))
            }

            // tiny body + paws
            scale(scaleX = 1f, scaleY = 0.88f, pivot = Offset(c.x, c.y + r * 0.52f)) {
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(_mixCompat(furMid, Color.White, 0.25f), furDeep),
                        center = Offset(c.x - r * 0.08f, c.y + r * 0.42f),
                        radius = r * 0.34f
                    ),
                    radius = r * 0.30f,
                    center = Offset(c.x, c.y + r * 0.52f)
                )
            }
            for (s in listOf(-1f, 1f)) {
                drawCircle(
                    color = _mixCompat(furMid, Color.White, 0.35f),
                    radius = r * 0.085f,
                    center = Offset(c.x + s * r * 0.16f, c.y + r * 0.74f)
                )
            }

            // ears — curved triangles that perk up / droop with the mood
            val earTilt = when (eff) {
                OrbMode.Listening -> -10f
                OrbMode.Success -> -7f
                OrbMode.Thinking -> 5f
                OrbMode.Error -> 24f
                OrbMode.Sleep -> 30f
                else -> 0f
            }
            for (s in listOf(-1f, 1f)) {
                val base = Offset(headC.x + s * r * 0.40f, headC.y - r * 0.34f)
                rotate(degrees = s * earTilt, pivot = base) {
                    val tip = Offset(base.x + s * r * 0.10f, base.y - r * 0.52f)
                    val outer = Offset(base.x + s * r * 0.26f, base.y + r * 0.10f)
                    val inner = Offset(base.x - s * r * 0.14f, base.y + r * 0.06f)
                    val ear = Path()
                    ear.moveTo(inner.x, inner.y)
                    ear.quadraticBezierTo(base.x + s * r * 0.02f, tip.y + r * 0.18f, tip.x, tip.y)
                    ear.quadraticBezierTo(outer.x + s * r * 0.04f, base.y - r * 0.16f, outer.x, outer.y)
                    ear.close()
                    drawPath(ear, furMid)
                    // inner ear — soft pink
                    val it = Offset(base.x + s * r * 0.09f, base.y - r * 0.34f)
                    val ie = Path()
                    ie.moveTo(base.x - s * r * 0.04f, base.y + r * 0.02f)
                    ie.quadraticBezierTo(base.x + s * r * 0.03f, it.y + r * 0.12f, it.x, it.y)
                    ie.quadraticBezierTo(base.x + s * r * 0.17f, base.y - r * 0.10f, base.x + s * r * 0.17f, base.y + r * 0.04f)
                    ie.close()
                    drawPath(ie, pink.copy(alpha = 0.85f))
                }
            }

            // head — the glossy aurora sphere
            val headLight = Offset(headC.x - r * 0.14f, headC.y - r * 0.16f)
            drawCircle(
                brush = Brush.radialGradient(
                    colors = bodyColors,
                    center = headLight, radius = headR
                ),
                radius = headR, center = headC
            )
            // fresnel rim
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(
                        Color.Transparent,
                        Color.Transparent,
                        haloColor.copy(alpha = if (eff == OrbMode.Sleep) 0.25f else 0.6f)
                    ),
                    center = headLight, radius = headR
                ),
                radius = headR, center = headC
            )
            // specular highlights (the glass look)
            drawCircle(
                color = _mixCompat(p.accent1, Color.White, 0.72f)
                    .copy(alpha = if (eff == OrbMode.Sleep) 0.35f else 0.9f),
                radius = r * 0.10f,
                center = Offset(headC.x - r * 0.24f, headC.y - r * 0.30f)
            )
            drawCircle(
                color = Color.White.copy(alpha = if (eff == OrbMode.Sleep) 0.2f else 0.55f),
                radius = r * 0.035f,
                center = Offset(headC.x - r * 0.38f, headC.y - r * 0.16f)
            )
            // forehead star marking
            run {
                val fx = headC.x
                val fy = headC.y - r * 0.33f
                val gr = r * 0.055f
                starPath.rewind()
                starPath.moveTo(fx, fy - gr)
                starPath.quadraticBezierTo(fx + gr * 0.18f, fy - gr * 0.18f, fx + gr, fy)
                starPath.quadraticBezierTo(fx + gr * 0.18f, fy + gr * 0.18f, fx, fy + gr)
                starPath.quadraticBezierTo(fx - gr * 0.18f, fy + gr * 0.18f, fx - gr, fy)
                starPath.quadraticBezierTo(fx - gr * 0.18f, fy - gr * 0.18f, fx, fy - gr)
                starPath.close()
                drawPath(starPath, Color.White.copy(alpha = 0.85f))
            }
            // rim light — a thin luminous crescent hugging the upper-right
            // edge of the head (the studio-light touch that makes the sphere
            // read as a glossy 3D object, not a flat gradient)
            drawArc(
                color = _mixCompat(p.accent1, Color.White, 0.65f)
                    .copy(alpha = if (eff == OrbMode.Sleep) 0.22f else 0.55f),
                startAngle = -150f,
                sweepAngle = 85f,
                useCenter = false,
                topLeft = Offset(headC.x - headR, headC.y - headR),
                size = androidx.compose.ui.geometry.Size(headR * 2f, headR * 2f),
                style = Stroke(
                    width = r * 0.05f,
                    cap = StrokeCap.Round
                )
            )
            // faint counter-light on the lower-left edge — keeps the rim
            // from looking like one flat sticker
            drawArc(
                color = _mixCompat(p.accent3, Color.White, 0.4f)
                    .copy(alpha = if (eff == OrbMode.Sleep) 0.10f else 0.22f),
                startAngle = 115f,
                sweepAngle = 45f,
                useCenter = false,
                topLeft = Offset(headC.x - headR, headC.y - headR),
                size = androidx.compose.ui.geometry.Size(headR * 2f, headR * 2f),
                style = Stroke(
                    width = r * 0.035f,
                    cap = StrokeCap.Round
                )
            )

            // face — star-eyed, blush, cat mouth
            val eyeR = r * 0.145f
            val eyeDx = r * 0.24f
            val sacc = sin(saccade) * sin(saccade * 2.3f)
            val eyeLookX = if (thinking) 0f else tilt * 0.5f + sin(breath * 0.4f) * 0.25f + sacc * 0.22f
            val eyeLookY = if (thinking) -r * 0.10f else sin(breath * 0.3f) * r * 0.04f + sacc * r * 0.025f
            val eyeY = headC.y - r * 0.02f + eyeLookY
            val irisColor = when (eff) {
                OrbMode.Error -> p.danger
                OrbMode.Success -> p.success
                OrbMode.Sleep -> p.accent2.copy(alpha = 0.6f)
                else -> p.accent1
            }
            val irisColor2 = when (eff) {
                OrbMode.Error -> Color(0xFF7F1D1D)
                OrbMode.Success -> Color(0xFF065F46)
                else -> p.accent2
            }
            val squint = when (eff) {
                OrbMode.Success -> 0.4f
                OrbMode.Error -> 0.22f
                else -> 0f
            }
            val openH = 1f - squint * 0.9f
            val blush = pink.copy(alpha = if (p.dark) 0.30f else 0.38f)
            for (s in listOf(-1f, 1f)) {
                scale(scaleX = 1f, scaleY = 0.62f, pivot = Offset(headC.x + s * r * 0.40f, headC.y + r * 0.16f)) {
                    drawCircle(
                        color = blush,
                        radius = r * 0.09f,
                        center = Offset(headC.x + s * r * 0.40f, headC.y + r * 0.16f)
                    )
                }
            }
            for (s in listOf(-1f, 1f)) {
                val ex = headC.x + s * eyeDx + eyeLookX * r * 0.05f
                if ((blink || eff == OrbMode.Sleep) && !thinking) {
                    drawArc(
                        color = ink,
                        startAngle = 25f, sweepAngle = 130f, useCenter = false,
                        topLeft = Offset(ex - eyeR, eyeY - eyeR * 0.3f),
                        size = androidx.compose.ui.geometry.Size(eyeR * 2f, eyeR * 1.2f),
                        style = Stroke(width = eyeR * 0.32f, cap = StrokeCap.Round)
                    )
                } else {
                    scale(scaleX = 0.84f, scaleY = 1.12f * openH, pivot = Offset(ex, eyeY)) {
                        drawCircle(color = ink, radius = eyeR, center = Offset(ex, eyeY))
                        val ix = ex + eyeLookX * eyeR * 0.34f
                        val iy = eyeY + eyeLookY * 0.2f
                        drawCircle(
                            brush = Brush.radialGradient(
                                colors = listOf(irisColor, irisColor2),
                                center = Offset(ix, iy - eyeR * 0.2f),
                                radius = eyeR * 0.8f
                            ),
                            radius = eyeR * 0.78f, center = Offset(ix, iy)
                        )
                        drawCircle(color = ink, radius = eyeR * 0.42f, center = Offset(ix, iy))
                        // star glint
                        val gx = ex + eyeR * 0.30f
                        val gy = eyeY - eyeR * 0.38f
                        val gr = eyeR * 0.34f
                        starPath.rewind()
                        starPath.moveTo(gx, gy - gr)
                        starPath.quadraticBezierTo(gx + gr * 0.18f, gy - gr * 0.18f, gx + gr, gy)
                        starPath.quadraticBezierTo(gx + gr * 0.18f, gy + gr * 0.18f, gx, gy + gr)
                        starPath.quadraticBezierTo(gx - gr * 0.18f, gy + gr * 0.18f, gx - gr, gy)
                        starPath.quadraticBezierTo(gx - gr * 0.18f, gy - gr * 0.18f, gx, gy - gr)
                        starPath.close()
                        drawPath(starPath, Color.White)
                        drawCircle(
                            color = Color.White.copy(alpha = 0.75f),
                            radius = eyeR * 0.13f,
                            center = Offset(ex - eyeR * 0.32f, eyeY + eyeR * 0.34f)
                        )
                        drawArc(
                            color = Color.White.copy(alpha = 0.28f),
                            startAngle = 30f, sweepAngle = 120f, useCenter = false,
                            topLeft = Offset(ex - eyeR * 0.7f, eyeY - eyeR * 0.4f),
                            size = androidx.compose.ui.geometry.Size(eyeR * 1.4f, eyeR * 1.3f),
                            style = Stroke(width = eyeR * 0.12f, cap = StrokeCap.Round)
                        )
                    }
                }
            }
            // tiny curved brows
            val browLift = when (eff) {
                OrbMode.Listening -> r * 0.04f
                OrbMode.Success -> r * 0.05f
                OrbMode.Error -> -r * 0.02f
                OrbMode.Sleep -> -r * 0.04f
                else -> 0f
            }
            for (s in listOf(-1f, 1f)) {
                val bx = headC.x + s * eyeDx
                val by = headC.y - r * 0.24f - browLift
                drawArc(
                    color = ink.copy(alpha = if (eff == OrbMode.Sleep) 0.5f else 0.85f),
                    startAngle = 200f, sweepAngle = 140f, useCenter = false,
                    topLeft = Offset(bx - r * 0.08f, by - r * 0.04f),
                    size = androidx.compose.ui.geometry.Size(r * 0.16f, r * 0.09f),
                    style = Stroke(width = r * 0.028f, cap = StrokeCap.Round)
                )
            }
            // cat mouth — ω smile / voice ellipse / open happy / flat
            val talking = eff == OrbMode.Listening || eff == OrbMode.Speaking
            val mouthC = Offset(headC.x, headC.y + r * 0.22f)
            val tongue = Color(0xFFF472B6)
            if (talking) {
                val v = 0.75f + 0.25f * sin(breath * 3f)
                scale(scaleX = 0.9f + v * 0.2f, scaleY = 0.6f + v * 0.6f, pivot = mouthC) {
                    drawCircle(color = ink, radius = r * 0.085f, center = mouthC)
                    drawCircle(
                        color = tongue,
                        radius = r * 0.04f,
                        center = Offset(mouthC.x, mouthC.y + r * 0.04f)
                    )
                }
            } else if (eff == OrbMode.Success) {
                drawArc(
                    color = ink,
                    startAngle = 0f, sweepAngle = 180f, useCenter = true,
                    topLeft = Offset(headC.x - r * 0.16f, headC.y + r * 0.14f),
                    size = androidx.compose.ui.geometry.Size(r * 0.32f, r * 0.24f)
                )
                drawArc(
                    color = tongue,
                    startAngle = 0f, sweepAngle = 180f, useCenter = true,
                    topLeft = Offset(headC.x - r * 0.08f, headC.y + r * 0.24f),
                    size = androidx.compose.ui.geometry.Size(r * 0.16f, r * 0.12f)
                )
            } else if (eff == OrbMode.Error || eff == OrbMode.Sleep) {
                drawLine(
                    color = ink.copy(alpha = if (eff == OrbMode.Sleep) 0.6f else 0.95f),
                    start = Offset(headC.x - r * 0.10f, mouthC.y),
                    end = Offset(headC.x + r * 0.10f, mouthC.y),
                    strokeWidth = r * 0.035f,
                    cap = StrokeCap.Round
                )
            } else {
                // the ω cat smile: two little arcs side by side
                for (s in listOf(-1f, 1f)) {
                    drawArc(
                        color = ink.copy(alpha = 0.95f),
                        startAngle = 10f, sweepAngle = 160f, useCenter = false,
                        topLeft = Offset(headC.x + s * r * 0.075f - r * 0.075f, mouthC.y - r * 0.05f),
                        size = androidx.compose.ui.geometry.Size(r * 0.15f, r * 0.11f),
                        style = Stroke(width = r * 0.035f, cap = StrokeCap.Round)
                    )
                }
            }            // success particle burst — one happy explosion + an expanding ring
            if (burst > 0.01f && burst < 0.99f) {
                drawCircle(
                    color = p.success.copy(alpha = (1f - burst) * 0.55f),
                    radius = r * (0.85f + burst * 1.15f),
                    center = c,
                    style = Stroke(width = r * 0.03f)
                )
                for (i in 0 until 10) {
                    val a = i * 36f
                    val rad = angle + a
                    val d = r * (0.6f + burst * 1.3f)
                    val px = c.x + d * cos(Math.toRadians(rad.toDouble())).toFloat()
                    val py = c.y + d * sin(Math.toRadians(rad.toDouble())).toFloat() * 0.9f
                    drawCircle(
                        color = (if (i % 2 == 0) p.accent1 else p.success)
                            .copy(alpha = (1f - burst) * 0.9f),
                        radius = r * 0.06f * (1f - burst * 0.5f),
                        center = Offset(px, py)
                    )
                }
            }

            // soft ground shadow — shrinks as the mascot floats up
            val floatUp = -(sin(breath) * breathAmp)
            scale(scaleX = 1f - floatUp * 0.8f, scaleY = 1f, pivot = c) {
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(p.bg.copy(alpha = 0.55f), Color.Transparent),
                        center = Offset(c.x, c.y + r * 1.06f),
                        radius = r * 0.72f
                    ),
                    radius = r * 0.72f,
                    center = Offset(c.x, c.y + r * 1.06f)
                )
            }
        }
    }
}

/** The same mascot face, drawn once — no infinite animation — for the
 *  per-message avatar rows: one canvas per chat row must not cost frames. */
@Composable
internal fun StaticMascot(size: Dp, p: PocketPalette, modifier: Modifier = Modifier) {
    Canvas(modifier = modifier.size(size)) {
        val r = this.size.minDimension / 2f
        val c = Offset(this.size.width / 2f, this.size.height / 2f)
        // ring
        rotate(degrees = 40f, pivot = c) {
            drawCircle(
                brush = Brush.sweepGradient(
                    listOf(Color.Transparent, p.accent1, p.accent3, Color.Transparent),
                    center = c
                ),
                radius = r * 0.97f, center = c,
                style = Stroke(width = 1.8.dp.toPx())
            )
        }
        // NOVA — the same cosmic star-kitten as the animated orb, drawn
        // once (no infinite animation: one canvas per chat row must not
        // cost frames)
        val headC = Offset(c.x, c.y - r * 0.18f)
        val headR = r * 0.58f
        val furMid = p.accent2
        val furDeep = _mixCompat(p.accent3, p.bg, 0.32f)
        val ink = Color(0xFF0B1024)
        val pink = Color(0xFFF9A8D4)
        val starPath = Path()
        fun star(cx: Float, cy: Float, gr: Float, color: Color) {
            starPath.rewind()
            starPath.moveTo(cx, cy - gr)
            starPath.quadraticBezierTo(cx + gr * 0.18f, cy - gr * 0.18f, cx + gr, cy)
            starPath.quadraticBezierTo(cx + gr * 0.18f, cy + gr * 0.18f, cx, cy + gr)
            starPath.quadraticBezierTo(cx - gr * 0.18f, cy + gr * 0.18f, cx - gr, cy)
            starPath.quadraticBezierTo(cx - gr * 0.18f, cy - gr * 0.18f, cx, cy - gr)
            starPath.close()
            drawPath(starPath, color)
        }
        // tail + star tip
        val tailStart = Offset(c.x + r * 0.26f, c.y + r * 0.58f)
        val tailCtrl = Offset(c.x + r * 0.98f, c.y + r * 0.52f)
        val tailTip = Offset(c.x + r * 0.86f, c.y - r * 0.02f)
        for (i in 0..9) {
            val t = i / 9f
            val mt = 1f - t
            drawCircle(
                color = _mixCompat(furMid, furDeep, t * 0.6f),
                radius = r * (0.095f - 0.06f * t),
                center = Offset(
                    mt * mt * tailStart.x + 2f * mt * t * tailCtrl.x + t * t * tailTip.x,
                    mt * mt * tailStart.y + 2f * mt * t * tailCtrl.y + t * t * tailTip.y
                )
            )
        }
        star(tailTip.x, tailTip.y, r * 0.11f, _mixCompat(p.accent1, Color.White, 0.5f))
        // body + paws
        scale(scaleX = 1f, scaleY = 0.88f, pivot = Offset(c.x, c.y + r * 0.52f)) {
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(_mixCompat(furMid, Color.White, 0.25f), furDeep),
                    center = Offset(c.x - r * 0.08f, c.y + r * 0.42f),
                    radius = r * 0.34f
                ),
                radius = r * 0.30f, center = Offset(c.x, c.y + r * 0.52f)
            )
        }
        for (s in listOf(-1f, 1f)) {
            drawCircle(
                color = _mixCompat(furMid, Color.White, 0.35f),
                radius = r * 0.085f,
                center = Offset(c.x + s * r * 0.16f, c.y + r * 0.74f)
            )
        }
        // ears
        for (s in listOf(-1f, 1f)) {
            val base = Offset(headC.x + s * r * 0.40f, headC.y - r * 0.34f)
            val tip = Offset(base.x + s * r * 0.10f, base.y - r * 0.52f)
            val outer = Offset(base.x + s * r * 0.26f, base.y + r * 0.10f)
            val inner = Offset(base.x - s * r * 0.14f, base.y + r * 0.06f)
            val ear = Path()
            ear.moveTo(inner.x, inner.y)
            ear.quadraticBezierTo(base.x + s * r * 0.02f, tip.y + r * 0.18f, tip.x, tip.y)
            ear.quadraticBezierTo(outer.x + s * r * 0.04f, base.y - r * 0.16f, outer.x, outer.y)
            ear.close()
            drawPath(ear, furMid)
            val it = Offset(base.x + s * r * 0.09f, base.y - r * 0.34f)
            val ie = Path()
            ie.moveTo(base.x - s * r * 0.04f, base.y + r * 0.02f)
            ie.quadraticBezierTo(base.x + s * r * 0.03f, it.y + r * 0.12f, it.x, it.y)
            ie.quadraticBezierTo(base.x + s * r * 0.17f, base.y - r * 0.10f, base.x + s * r * 0.17f, base.y + r * 0.04f)
            ie.close()
            drawPath(ie, pink.copy(alpha = 0.85f))
        }
        // head + fresnel + highlights + forehead star
        val headLight = Offset(headC.x - r * 0.14f, headC.y - r * 0.16f)
        drawCircle(
            brush = Brush.radialGradient(
                colors = listOf(
                    _mixCompat(p.accent1, Color(0xFFEAF6FF), 0.45f),
                    p.accent2,
                    furDeep
                ),
                center = headLight, radius = headR
            ),
            radius = headR, center = headC
        )
        drawCircle(
            color = _mixCompat(p.accent1, Color.White, 0.72f).copy(alpha = 0.9f),
            radius = r * 0.10f,
            center = Offset(headC.x - r * 0.24f, headC.y - r * 0.30f)
        )
        star(headC.x, headC.y - r * 0.33f, r * 0.055f, Color.White.copy(alpha = 0.85f))
        // face — star eyes, blush, ω smile
        val eyeR = r * 0.145f
        val eyeY = headC.y - r * 0.02f
        val blush = pink.copy(alpha = if (p.dark) 0.30f else 0.38f)
        for (s in listOf(-1f, 1f)) {
            scale(scaleX = 1f, scaleY = 0.62f, pivot = Offset(headC.x + s * r * 0.40f, headC.y + r * 0.16f)) {
                drawCircle(blush, radius = r * 0.09f, center = Offset(headC.x + s * r * 0.40f, headC.y + r * 0.16f))
            }
        }
        for (s in listOf(-1f, 1f)) {
            val ex = headC.x + s * r * 0.24f
            scale(scaleX = 0.84f, scaleY = 1.12f, pivot = Offset(ex, eyeY)) {
                drawCircle(color = ink, radius = eyeR, center = Offset(ex, eyeY))
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(p.accent1, p.accent2),
                        center = Offset(ex, eyeY - eyeR * 0.2f),
                        radius = eyeR * 0.8f
                    ),
                    radius = eyeR * 0.78f, center = Offset(ex, eyeY)
                )
                drawCircle(color = ink, radius = eyeR * 0.42f, center = Offset(ex, eyeY))
                star(ex + eyeR * 0.30f, eyeY - eyeR * 0.38f, eyeR * 0.34f, Color.White)
                drawCircle(
                    color = Color.White.copy(alpha = 0.75f),
                    radius = eyeR * 0.13f,
                    center = Offset(ex - eyeR * 0.32f, eyeY + eyeR * 0.34f)
                )
            }
            val bx = headC.x + s * r * 0.24f
            val by = headC.y - r * 0.24f
            drawArc(
                color = ink.copy(alpha = 0.85f),
                startAngle = 200f, sweepAngle = 140f, useCenter = false,
                topLeft = Offset(bx - r * 0.08f, by - r * 0.04f),
                size = androidx.compose.ui.geometry.Size(r * 0.16f, r * 0.09f),
                style = Stroke(width = r * 0.028f, cap = StrokeCap.Round)
            )
        }
        val mouthC = Offset(headC.x, headC.y + r * 0.22f)
        for (s in listOf(-1f, 1f)) {
            drawArc(
                color = ink,
                startAngle = 10f, sweepAngle = 160f, useCenter = false,
                topLeft = Offset(headC.x + s * r * 0.075f - r * 0.075f, mouthC.y - r * 0.05f),
                size = androidx.compose.ui.geometry.Size(r * 0.15f, r * 0.11f),
                style = Stroke(width = r * 0.035f, cap = StrokeCap.Round)
            )
        }
    }
}/** Tiny color mix helper (same math as the desktop _mix). */
private fun _mixCompat(a: Color, b: Color, t: Float): Color = Color(
    red = a.red + (b.red - a.red) * t,
    green = a.green + (b.green - a.green) * t,
    blue = a.blue + (b.blue - a.blue) * t,
    alpha = 1f
)


/** Per-message mascot — the same character as everywhere, drawn once
 *  (no infinite animation: one per chat row must not cost frames). */
@Composable
internal fun MiniOrb(size: Int, p: PocketPalette) {
    StaticMascot(size.dp, p)
}

private fun _mixColor(a: Color, b: Color, t: Float): Color = Color(
    red = a.red + (b.red - a.red) * t,
    green = a.green + (b.green - a.green) * t,
    blue = a.blue + (b.blue - a.blue) * t,
    alpha = 1f
)

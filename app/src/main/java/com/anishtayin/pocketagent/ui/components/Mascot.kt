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

            // layered radial body: teal glow upper-start → violet depth
            val coreR = r * 0.80f
            val coreCenter = Offset(c.x - r * 0.16f, c.y - r * 0.18f)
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
            drawCircle(
                brush = Brush.radialGradient(
                    colors = bodyColors,
                    center = coreCenter, radius = coreR
                ),
                radius = coreR, center = coreCenter
            )
            // fresnel rim — a thin bright edge that lifts the body off the
            // background, the same glass-shell effect as the Three.js version
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(
                        Color.Transparent,
                        Color.Transparent,
                        haloColor.copy(alpha = if (eff == OrbMode.Sleep) 0.25f else 0.6f)
                    ),
                    center = coreCenter, radius = coreR
                ),
                radius = coreR, center = coreCenter
            )
            // specular highlight, upper-start (the glass look)
            drawCircle(
                color = _mixCompat(p.accent1, Color.White, 0.72f)
                    .copy(alpha = if (eff == OrbMode.Sleep) 0.35f else 0.9f),
                radius = r * 0.15f,
                center = Offset(c.x - r * 0.36f, c.y - r * 0.42f)
            )
            // second, smaller glint
            drawCircle(
                color = Color.White.copy(alpha = if (eff == OrbMode.Sleep) 0.2f else 0.55f),
                radius = r * 0.05f,
                center = Offset(c.x - r * 0.58f, c.y - r * 0.24f)
            )

            // face v9.9 — «star-eyed»: big gradient-iris eyes with a star
            // glint, blush cheeks, curved brows and a real smiling mouth
            val ink = Color(0xFF0B1024)
            val eyeR = r * 0.16f
            val eyeDx = r * 0.32f
            // gaze: the tilt sensor plus tiny saccades, so the eyes never
            // sit perfectly still — this is what makes the character read
            // as "looking at you" rather than as a static drawing.
            val sacc = sin(saccade) * sin(saccade * 2.3f)
            val eyeLookX = if (thinking) 0f else tilt * 0.5f + sin(breath * 0.4f) * 0.25f + sacc * 0.22f
            val eyeLookY = if (thinking) -r * 0.14f else sin(breath * 0.3f) * r * 0.05f + sacc * r * 0.03f
            val eyeY = c.y - r * 0.06f + eyeLookY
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
                OrbMode.Success -> 0.35f
                OrbMode.Error -> 0.22f
                else -> 0f
            }
            val openH = 1f - squint * 0.9f
            // blush cheeks — the warmth that makes the face read as a character
            val blush = Color(0xFFF9A8D4).copy(alpha = if (p.dark) 0.26f else 0.34f)
            for (s in listOf(-1f, 1f)) {
                scale(scaleX = 1f, scaleY = 0.62f, pivot = Offset(c.x + s * r * 0.52f, c.y + r * 0.18f)) {
                    drawCircle(
                        color = blush,
                        radius = r * 0.11f,
                        center = Offset(c.x + s * r * 0.52f, c.y + r * 0.18f)
                    )
                }
            }
            for (s in listOf(-1f, 1f)) {
                val ex = c.x + s * eyeDx + eyeLookX * r * 0.06f
                if (blink && !thinking && eff != OrbMode.Sleep) {
                    // closed lid: a soft curved line
                    drawArc(
                        color = ink,
                        startAngle = 25f, sweepAngle = 130f, useCenter = false,
                        topLeft = Offset(ex - eyeR, eyeY - eyeR * 0.3f),
                        size = androidx.compose.ui.geometry.Size(eyeR * 2f, eyeR * 1.2f),
                        style = Stroke(width = eyeR * 0.32f, cap = StrokeCap.Round)
                    )
                } else {
                    scale(scaleX = 0.82f, scaleY = 1.12f * openH, pivot = Offset(ex, eyeY)) {
                        drawCircle(color = ink, radius = eyeR, center = Offset(ex, eyeY))
                        // glowing two-tone iris + pupil slide together inside the eye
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
                        // star glint — the signature sparkle of the new face
                        starPath.rewind()
                        val gx = ex + eyeR * 0.30f
                        val gy = eyeY - eyeR * 0.38f
                        val gr = eyeR * 0.34f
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
                        // lower-lid light: the anime glass-eye finish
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
            // brows — curved arcs that lift when listening / happy, tilt on
            // error, drop in sleep
            val browLift = when (eff) {
                OrbMode.Listening -> r * 0.05f
                OrbMode.Success -> r * 0.06f
                OrbMode.Thinking -> r * 0.02f
                OrbMode.Error -> -r * 0.025f
                OrbMode.Sleep -> -r * 0.05f
                else -> 0f
            }
            val browTilt = when (eff) {
                OrbMode.Error -> 22f
                OrbMode.Thinking -> 8f
                OrbMode.Sleep -> 6f
                else -> 0f
            }
            for (s in listOf(-1f, 1f)) {
                val bx = c.x + s * eyeDx
                val by = c.y - r * 0.34f - browLift
                rotate(degrees = -s * browTilt, pivot = Offset(bx, by)) {
                    drawArc(
                        color = ink.copy(alpha = if (eff == OrbMode.Sleep) 0.55f else 0.9f),
                        startAngle = 200f, sweepAngle = 140f, useCenter = false,
                        topLeft = Offset(bx - r * 0.11f, by - r * 0.05f),
                        size = androidx.compose.ui.geometry.Size(r * 0.22f, r * 0.12f),
                        style = Stroke(width = r * 0.034f, cap = StrokeCap.Round)
                    )
                }
            }
            // mouth — voice ellipse / big open smile with tongue / gentle
            // smile / flat line
            val talking = eff == OrbMode.Listening || eff == OrbMode.Speaking
            val mouthCenter = Offset(c.x, c.y + r * 0.30f)
            val tongue = Color(0xFFF472B6)
            if (talking) {
                val v = 0.75f + 0.25f * sin(breath * 3f)
                scale(scaleX = 0.9f + v * 0.2f, scaleY = 0.6f + v * 0.6f, pivot = mouthCenter) {
                    drawCircle(
                        color = ink,
                        radius = r * 0.11f,
                        center = mouthCenter
                    )
                    drawCircle(
                        color = tongue,
                        radius = r * 0.05f,
                        center = Offset(mouthCenter.x, mouthCenter.y + r * 0.05f)
                    )
                }
            } else if (eff == OrbMode.Success) {
                // open happy smile: dark half-disc + pink tongue
                drawArc(
                    color = ink,
                    startAngle = 0f, sweepAngle = 180f, useCenter = true,
                    topLeft = Offset(c.x - r * 0.22f, c.y + r * 0.18f),
                    size = androidx.compose.ui.geometry.Size(r * 0.44f, r * 0.30f)
                )
                drawArc(
                    color = tongue,
                    startAngle = 0f, sweepAngle = 180f, useCenter = true,
                    topLeft = Offset(c.x - r * 0.11f, c.y + r * 0.30f),
                    size = androidx.compose.ui.geometry.Size(r * 0.22f, r * 0.16f)
                )
            } else if (eff == OrbMode.Error || eff == OrbMode.Sleep) {
                drawLine(
                    color = ink.copy(alpha = if (eff == OrbMode.Sleep) 0.6f else 0.95f),
                    start = Offset(c.x - r * 0.16f, mouthCenter.y),
                    end = Offset(c.x + r * 0.16f, mouthCenter.y),
                    strokeWidth = r * 0.045f,
                    cap = StrokeCap.Round
                )
            } else {
                drawArc(
                    color = ink.copy(alpha = 0.95f),
                    startAngle = 18f, sweepAngle = 144f, useCenter = false,
                    topLeft = Offset(c.x - r * 0.30f, c.y + r * 0.16f),
                    size = androidx.compose.ui.geometry.Size(r * 0.60f, r * 0.46f),
                    style = Stroke(width = r * 0.045f, cap = StrokeCap.Round)
                )
            }

            // success particle burst — one happy explosion + an expanding ring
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
        // body
        val coreR = r * 0.80f
        val coreCenter = Offset(c.x - r * 0.16f, c.y - r * 0.18f)
        drawCircle(
            brush = Brush.radialGradient(
                colors = listOf(
                    _mixCompat(p.accent1, Color(0xFFEAF6FF), 0.45f),
                    p.accent2,
                    _mixCompat(p.accent3, p.bg, 0.32f)
                ),
                center = coreCenter, radius = coreR
            ),
            radius = coreR, center = coreCenter
        )
        drawCircle(
            color = _mixCompat(p.accent1, Color.White, 0.72f).copy(alpha = 0.9f),
            radius = r * 0.15f,
            center = Offset(c.x - r * 0.36f, c.y - r * 0.42f)
        )
        // face v9.9 — same star-eyed character as the animated orb, drawn
        // once (no infinite animation: one canvas per chat row must not
        // cost frames)
        val ink = Color(0xFF0B1024)
        val eyeR = r * 0.16f
        val eyeY = c.y - r * 0.06f
        val starPath = Path()
        val blush = Color(0xFFF9A8D4).copy(alpha = if (p.dark) 0.26f else 0.34f)
        for (s in listOf(-1f, 1f)) {
            scale(scaleX = 1f, scaleY = 0.62f, pivot = Offset(c.x + s * r * 0.52f, c.y + r * 0.18f)) {
                drawCircle(blush, radius = r * 0.11f, center = Offset(c.x + s * r * 0.52f, c.y + r * 0.18f))
            }
        }
        for (s in listOf(-1f, 1f)) {
            val ex = c.x + s * r * 0.32f
            scale(scaleX = 0.82f, scaleY = 1.12f, pivot = Offset(ex, eyeY)) {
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
                starPath.rewind()
                val gx = ex + eyeR * 0.30f
                val gy = eyeY - eyeR * 0.38f
                val gr = eyeR * 0.34f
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
            }
            val bx = c.x + s * r * 0.32f
            val by = c.y - r * 0.34f
            drawArc(
                color = ink.copy(alpha = 0.9f),
                startAngle = 200f, sweepAngle = 140f, useCenter = false,
                topLeft = Offset(bx - r * 0.11f, by - r * 0.05f),
                size = androidx.compose.ui.geometry.Size(r * 0.22f, r * 0.12f),
                style = Stroke(width = r * 0.034f, cap = StrokeCap.Round)
            )
        }
        drawArc(
            color = ink,
            startAngle = 18f, sweepAngle = 144f, useCenter = false,
            topLeft = Offset(c.x - r * 0.30f, c.y + r * 0.16f),
            size = androidx.compose.ui.geometry.Size(r * 0.60f, r * 0.46f),
            style = Stroke(width = r * 0.045f, cap = StrokeCap.Round)
        )
    }
}

/** Tiny color mix helper (same math as the desktop _mix). */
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

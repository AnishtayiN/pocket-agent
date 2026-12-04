package com.anishtayin.pocketagent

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
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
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
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.GraphicEq
import androidx.compose.material.icons.filled.Memory
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.PI
import kotlin.math.sin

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

/** Agent moods that drive the orb. */
internal enum class OrbMode { Idle, Thinking, Listening, Speaking, Error }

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
 * The living orb
 * ========================================================================== */

/**
 * The hero orb: layered radial core, specular light, a fast orbit ring and
 * a second ring tilted in 3D (graphicsLayer) spinning the other way — plus
 * a breathing glow halo that follows the agent's mood. When listening or
 * speaking, expanding wave rings ride on top.
 */
@Composable
internal fun AuraOrb(
    size: Dp,
    mode: OrbMode,
    p: PocketPalette,
    modifier: Modifier = Modifier,
    tilt: Float = 0f,
    icon: ImageVector = Icons.Filled.AutoAwesome
) {
    val spinMs = when (mode) {
        OrbMode.Idle -> 9000
        OrbMode.Thinking -> 2600
        OrbMode.Listening -> 1900
        OrbMode.Speaking -> 3400
        OrbMode.Error -> 5200
    }
    val breathMs = when (mode) {
        OrbMode.Idle -> 2400
        OrbMode.Thinking -> 900
        OrbMode.Listening -> 620
        OrbMode.Speaking -> 1050
        OrbMode.Error -> 480
    }
    val breathAmp = when (mode) {
        OrbMode.Idle -> 0.06f
        OrbMode.Thinking -> 0.12f
        OrbMode.Listening -> 0.15f
        OrbMode.Speaking -> 0.12f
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
    val pulsing = mode == OrbMode.Listening || mode == OrbMode.Speaking
    val haloColor = if (mode == OrbMode.Error) p.danger else
        if (mode == OrbMode.Listening) p.danger.copy(alpha = 0.85f) else p.accent2

    Box(modifier.size(size), contentAlignment = Alignment.Center) {
        Canvas(
            modifier = Modifier
                .fillMaxSize()
                .graphicsLayer {
                    rotationX = tilt * 7f
                    rotationY = tilt * 11f
                    cameraDistance = 20 * density
                }
        ) {
            // `this.size` — the Dp parameter `size` shadows DrawScope.size here
            val r = this.size.minDimension / 2f
            val c = Offset(this.size.width / 2f, this.size.height / 2f)
            // breathing glow halo (level-3 bloom)
            val haloR = r * (1.28f + breathAmp * (0.5f + 0.5f * sin(breath)))
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(
                        haloColor.copy(alpha = p.orbAlpha * 3.2f),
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
            // layered radial core: dark rim → bright heart
            val coreR = r * 0.74f
            val coreCenter = Offset(c.x - r * 0.12f, c.y - r * 0.14f)
            drawCircle(
                brush = Brush.radialGradient(
                    colors = when (mode) {
                        OrbMode.Error -> listOf(
                            Color(0xFFFFE2E2), p.danger,
                            p.danger.copy(red = 0.35f)
                        )
                        else -> listOf(
                            _mixCompat(p.accent2, Color(0xFFDFF6FF), 0.55f),
                            p.accent2,
                            _mixCompat(p.accent3, p.bg, 0.30f)
                        )
                    },
                    center = coreCenter, radius = coreR
                ),
                radius = coreR, center = coreCenter
            )
            // specular highlight, upper-start
            drawCircle(
                color = _mixCompat(p.accent1, Color.White, 0.72f)
                    .copy(alpha = 0.9f),
                radius = r * 0.16f,
                center = Offset(c.x - r * 0.36f, c.y - r * 0.40f)
            )
        }
        Icon(
            icon,
            contentDescription = null,
            modifier = Modifier.size((size.value * 0.34f).dp),
            tint = Color.White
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

/* ==========================================================================
 * Splash + first-run onboarding
 * ========================================================================== */

private enum class StartRoute { Splash, Onboard, Chat }

/** The app's entry choreography: splash → (first run only) onboarding → chat. */
@Composable
internal fun StartFlow(
    viewModel: AgentViewModel,
    p: PocketPalette,
    content: @Composable () -> Unit
) {
    var route by remember {
        mutableStateOf(if (viewModel.settings.onboarded) StartRoute.Chat else StartRoute.Splash)
    }
    LaunchedEffect(Unit) {
        if (route == StartRoute.Splash) {
            delay(1100)
            route = if (viewModel.settings.onboarded) StartRoute.Chat
            else StartRoute.Onboard
        }
    }
    when (route) {
        StartRoute.Splash -> Splash(p)
        StartRoute.Onboard -> Onboarding(
            viewModel = viewModel, p = p,
            onDone = {
                viewModel.settings.onboarded = true
                route = StartRoute.Chat
            }
        )
        StartRoute.Chat -> content()
    }
}

@Composable
private fun Splash(p: PocketPalette) {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(p.bg),
        contentAlignment = Alignment.Center
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            EnterAnimated {
                AuraOrb(size = 120.dp, mode = OrbMode.Idle, p = p)
            }
            Spacer(Modifier.height(24.dp))
            Text(
                text = "آورا",
                style = MaterialTheme.typography.headlineLarge.merge(
                    TextStyle(brush = p.accent)
                ),
                fontWeight = FontWeight.ExtraBold
            )
            Spacer(Modifier.height(6.dp))
            Text(
                text = "دستیار هوشمند شخصی تو",
                style = MaterialTheme.typography.bodyMedium,
                color = p.muted
            )
        }
    }
}

private data class OnboardPage(
    val icon: ImageVector,
    val title: String,
    val body: String
)

/** The short first-run tour: meet the agent → abilities → memory note. */
@Composable
private fun Onboarding(viewModel: AgentViewModel, p: PocketPalette, onDone: () -> Unit) {
    val pages = listOf(
        OnboardPage(
            Icons.Filled.AutoAwesome, "با جیبی آشنا شو",
            "من «آورا» هستم؛ دستیار هوشمند شخصی که روی گوشی تو زندگی می‌کند: فکر می‌کنم، تحقیق می‌کنم و کار را کامل تحویل می‌دهم."
        ),
        OnboardPage(
            Icons.Filled.GraphicEq, "توانایی‌های واقعی",
            "تحقیق عمیق وب با منبع، پایتون روی همین گوشی، کنترل واقعی گوشی (آلارم، چراغ‌قوه، تقویم، پیامک)، ساخت عکس و گفتگوی صوتی دوطرفه."
        ),
        OnboardPage(
            Icons.Filled.Memory, "حافظه بلندمدت",
            "چیزهای مهم درباره تو را یادم می‌ماند — اسمت، علاقه‌ها و کارهایت. هر وقت خواستی فراموش کنم، از تنظیمات پاکش کن."
        )
    )
    val pagerState = rememberPagerState(pageCount = { pages.size })
    val scope = rememberCoroutineScope()
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(p.bg)
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Spacer(Modifier.height(46.dp))
        HorizontalPager(
            state = pagerState,
            modifier = Modifier.weight(1f)
        ) { page ->
            val item = pages[page]
            Column(
                modifier = Modifier.fillMaxSize(),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                EnterAnimated {
                    AuraOrb(size = 110.dp, mode = OrbMode.Idle, p = p,
                        icon = item.icon)
                }
                Spacer(Modifier.height(30.dp))
                Text(
                    text = item.title,
                    style = MaterialTheme.typography.headlineSmall.merge(
                        TextStyle(brush = p.accent)
                    ),
                    fontWeight = FontWeight.ExtraBold
                )
                Spacer(Modifier.height(14.dp))
                Text(
                    text = item.body,
                    style = MaterialTheme.typography.bodyLarge,
                    color = p.muted,
                    textAlign = TextAlign.Center
                )
            }
        }
        // page dots
        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            repeat(pages.size) { i ->
                val active = pagerState.currentPage == i
                Box(
                    modifier = Modifier
                        .size(if (active) 10.dp else 7.dp)
                        .clip(CircleShape)
                        .background(if (active) p.accent2 else p.hairline)
                )
            }
        }
        Spacer(Modifier.height(24.dp))
        val btnInteraction = remember { MutableInteractionSource() }
        Button(
            onClick = {
                if (pagerState.currentPage < pages.size - 1) {
                    scope.launch {
                        pagerState.animateScrollToPage(pagerState.currentPage + 1)
                    }
                } else {
                    onDone()
                }
            },
            interactionSource = btnInteraction,
            modifier = Modifier
                .fillMaxWidth()
                .bouncyPress(btnInteraction, 0.96f),
            colors = ButtonDefaults.buttonColors(containerColor = p.accent2)
        ) {
            Text(
                text = if (pagerState.currentPage < pages.size - 1) "بعدی" else "شروع",
                fontWeight = FontWeight.Bold,
                color = Color.White
            )
        }
        if (pagerState.currentPage < pages.size - 1) {
            TextButton(onClick = onDone) {
                Text("رد کردن", color = p.muted)
            }
        } else {
            Spacer(Modifier.height(48.dp))
        }
    }
}

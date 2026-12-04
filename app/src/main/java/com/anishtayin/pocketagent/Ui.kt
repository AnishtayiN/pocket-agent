package com.anishtayin.pocketagent

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.webkit.MimeTypeMap
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.AttachFile
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.BatteryFull
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Checklist
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Code
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.ContentPaste
import androidx.compose.material.icons.filled.CurrencyBitcoin
import androidx.compose.material.icons.filled.CurrencyExchange
import androidx.compose.material.icons.filled.DarkMode
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.FlashlightOn
import androidx.compose.material.icons.filled.GraphicEq
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.Language
import androidx.compose.material.icons.filled.LightMode
import androidx.compose.material.icons.filled.Link
import androidx.compose.material.icons.filled.Map
import androidx.compose.material.icons.filled.Memory
import androidx.compose.material.icons.filled.MenuBook
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.Newspaper
import androidx.compose.material.icons.filled.OpenInNew
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material.icons.filled.PhotoCamera
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Psychology
import androidx.compose.material.icons.filled.Public
import androidx.compose.material.icons.filled.QrCode2
import androidx.compose.material.icons.filled.RadioButtonUnchecked
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Sms
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material.icons.filled.TipsAndUpdates
import androidx.compose.material.icons.filled.Vibration
import androidx.compose.material.icons.filled.WbCloudy
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.WindowInsetsControllerCompat
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.PI
import kotlin.math.sin

// ==== SECTION: palette ====

/* "Aurora" design language: a deep-space dark theme and a cool porcelain
 * light theme, one cyan→indigo→violet aurora accent, drifting ambient orbs,
 * glassy surfaces and hairline borders. */
internal data class PocketPalette(
    val dark: Boolean,
    val bg: Color,
    val surface: Color,
    val glass: Color,
    val hairline: Color,
    val softFill: Color,
    val userBubble: Color,
    val userBubble2: Color,
    val text: Color,
    val muted: Color,
    val accent1: Color,
    val accent2: Color,
    val accent3: Color,
    val chipBg: Color,
    val chipBorder: Color,
    val chipText: Color,
    val link: Color,
    val inlineCodeBg: Color,
    val success: Color,
    val danger: Color,
    val sendDisabled: Color,
    val orbAlpha: Float
) {
    val accent: Brush get() = Brush.linearGradient(listOf(accent1, accent2, accent3))
}

internal val LightPalette = PocketPalette(
    dark = false,
    bg = Color(0xFFF6F7FB),
    surface = Color(0xFFFFFFFF),
    glass = Color(0xF2FFFFFF),
    hairline = Color(0xFFE4E7F0),
    softFill = Color(0xFFF0F2F8),
    userBubble = Color(0xFFEDE9FE),
    userBubble2 = Color(0xFFE0F2FE),
    text = Color(0xFF171A26),
    muted = Color(0xFF69708A),
    accent1 = Color(0xFF06B6D4),
    accent2 = Color(0xFF6366F1),
    accent3 = Color(0xFFA855F7),
    chipBg = Color(0xFFEEF2FF),
    chipBorder = Color(0xFFD9DEFA),
    chipText = Color(0xFF3730A3),
    link = Color(0xFF4F46E5),
    inlineCodeBg = Color(0xFFEBECF4),
    success = Color(0xFF10B981),
    danger = Color(0xFFDC2626),
    sendDisabled = Color(0xFFD5D8E4),
    orbAlpha = 0.10f
)

internal val DarkPalette = PocketPalette(
    dark = true,
    bg = Color(0xFF070B14),
    surface = Color(0xFF0E1424),
    glass = Color(0xF00E1424),
    hairline = Color(0xFF1D2740),
    softFill = Color(0xFF121A2E),
    userBubble = Color(0xFF282150),
    userBubble2 = Color(0xFF1B2A52),
    text = Color(0xFFE7ECF6),
    muted = Color(0xFF93A0B8),
    accent1 = Color(0xFF22D3EE),
    accent2 = Color(0xFF818CF8),
    accent3 = Color(0xFFC084FC),
    chipBg = Color(0xFF141E38),
    chipBorder = Color(0xFF27395C),
    chipText = Color(0xFF9DB8E8),
    link = Color(0xFF8FB3FF),
    inlineCodeBg = Color(0xFF1B2440),
    success = Color(0xFF34D399),
    danger = Color(0xFFF87171),
    sendDisabled = Color(0xFF2A3450),
    orbAlpha = 0.16f
)

internal val LocalPalette = staticCompositionLocalOf { LightPalette }

private fun colorSchemeFor(p: PocketPalette) = if (p.dark) {
    darkColorScheme(
        primary = p.accent2,
        onPrimary = Color.White,
        background = p.bg,
        onBackground = p.text,
        surface = p.surface,
        onSurface = p.text,
        surfaceVariant = p.softFill,
        onSurfaceVariant = p.muted,
        outlineVariant = p.hairline
    )
} else {
    lightColorScheme(
        primary = p.accent2,
        onPrimary = Color.White,
        background = p.bg,
        onBackground = p.text,
        surface = p.surface,
        onSurface = p.text,
        surfaceVariant = p.softFill,
        onSurfaceVariant = p.muted,
        outlineVariant = p.hairline
    )
}

// ==== SECTION: app ====

@Composable
fun AgentApp(viewModel: AgentViewModel) {
    val mode by viewModel.themeMode
    val dark = when (mode) {
        "dark" -> true
        "light" -> false
        else -> isSystemInDarkTheme()
    }
    val palette = if (dark) DarkPalette else LightPalette
    val view = LocalView.current
    LaunchedEffect(dark) {
        val window = (view.context as? Activity)?.window ?: return@LaunchedEffect
        window.statusBarColor = palette.bg.toArgb()
        window.navigationBarColor = palette.bg.toArgb()
        WindowInsetsControllerCompat(window, view).apply {
            isAppearanceLightStatusBars = !dark
            isAppearanceLightNavigationBars = !dark
        }
    }
    MaterialTheme(colorScheme = colorSchemeFor(palette)) {
        CompositionLocalProvider(
            LocalPalette provides palette,
            LocalLayoutDirection provides LayoutDirection.Rtl
        ) {
            StartFlow(viewModel = viewModel, p = palette) {
                var showSettings by remember { mutableStateOf(false) }
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(palette.bg)
                ) {
                    AmbientField(p = palette)
                    if (showSettings) {
                        SettingsScreen(viewModel = viewModel, onBack = { showSettings = false })
                    } else {
                        ChatScreen(viewModel = viewModel, onOpenSettings = { showSettings = true })
                    }
                    // full-screen voice state (listening / speaking)
                    val listening by viewModel.isListening
                    val speaking by viewModel.isSpeaking
                    if (listening || speaking) {
                        VoiceOverlay(
                            mode = if (listening) OrbMode.Listening else OrbMode.Speaking,
                            heardText = viewModel.heardText.value,
                            agentName = viewModel.agentName.value,
                            p = palette,
                            onStop = {
                                if (listening) viewModel.stopVoiceInput()
                                else {
                                    viewModel.voice.stopSpeaking()
                                    viewModel.isSpeaking.value = false
                                }
                            }
                        )
                    }
                }
            }
        }
    }
}

/** Static mini orb for per-message headers — deliberately has no infinite
 *  animation: one per chat row would cost recomposition on every frame. */
@Composable
private fun MiniOrb(size: Int, p: PocketPalette) {
    Box(modifier = Modifier.size(size.dp), contentAlignment = Alignment.Center) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val r = this.size.minDimension / 2f
            val c = Offset(this.size.width / 2f, this.size.height / 2f)
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(
                        _mixColor(p.accent2, Color(0xFFDFF6FF), 0.55f),
                        p.accent2,
                        _mixColor(p.accent3, p.bg, 0.30f)
                    ),
                    center = Offset(c.x - r * 0.12f, c.y - r * 0.14f),
                    radius = r * 0.74f
                ),
                radius = r * 0.74f, center = c
            )
            drawCircle(
                color = _mixColor(p.accent1, Color.White, 0.72f).copy(alpha = 0.9f),
                radius = r * 0.16f,
                center = Offset(c.x - r * 0.36f, c.y - r * 0.40f)
            )
            rotate(degrees = 40f, pivot = c) {
                drawCircle(
                    brush = Brush.sweepGradient(
                        listOf(Color.Transparent, p.accent1, p.accent3, Color.Transparent),
                        center = c
                    ),
                    radius = r * 0.95f, center = c,
                    style = Stroke(width = 1.8.dp.toPx())
                )
            }
        }
        Icon(
            Icons.Filled.AutoAwesome,
            contentDescription = null,
            modifier = Modifier.size((size * 0.38f).dp),
            tint = Color.White
        )
    }
}

private fun _mixColor(a: Color, b: Color, t: Float): Color = Color(
    red = a.red + (b.red - a.red) * t,
    green = a.green + (b.green - a.green) * t,
    blue = a.blue + (b.blue - a.blue) * t,
    alpha = 1f
)

// ==== SECTION: chat ====

@Composable
private fun ChatScreen(viewModel: AgentViewModel, onOpenSettings: () -> Unit) {
    val p = LocalPalette.current
    val messages = viewModel.messages
    val busy by viewModel.isBusy
    val processing by viewModel.isProcessing
    val listState = rememberLazyListState()

    val streaming by viewModel.streamingText
    val itemCount = messages.size + if (busy) 1 else 0
    // Follow the live answer only while the user is already at the bottom —
    // if they scroll up to read, auto-scroll politely stops (the jump
    // button brings them back).
    val followBottom by remember {
        derivedStateOf {
            val info = listState.layoutInfo
            (info.visibleItemsInfo.lastOrNull()?.index ?: 0) >= info.totalItemsCount - 2
        }
    }
    LaunchedEffect(messages.size, busy, processing) {
        if (itemCount > 0 && followBottom) {
            listState.animateScrollToItem(itemCount - 1)
        }
    }
    LaunchedEffect(streaming.length / 90) {
        if (busy && itemCount > 0 && followBottom) {
            listState.scrollToItem(itemCount - 1)
        }
    }
    val showJump by remember { derivedStateOf { listState.canScrollForward && messages.isNotEmpty() } }
    // the header floats up a shadow as soon as content scrolls beneath it
    val headerElevated by remember { derivedStateOf { listState.canScrollBackward } }
    val scope = rememberCoroutineScope()
    var showClearDialog by remember { mutableStateOf(false) }

    Scaffold(
        containerColor = Color.Transparent,
        topBar = {
            HeaderBar(
                viewModel,
                onOpenSettings,
                onClearRequest = { showClearDialog = true },
                elevated = headerElevated
            )
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
        ) {
            Box(modifier = Modifier.weight(1f)) {
                if (messages.isEmpty() && !processing) {
                    EmptyState(
                        viewModel = viewModel,
                        modifier = Modifier.fillMaxSize()
                    )
                } else {
                    val lastAssistantIndex = messages.indexOfLast { it.role == "assistant" }
                    LazyColumn(
                        state = listState,
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(horizontal = 16.dp, vertical = 12.dp),
                        verticalArrangement = Arrangement.spacedBy(16.dp)
                    ) {
                        itemsIndexed(messages) { index, msg ->
                            Box(
                                modifier = Modifier.animateItem(
                                    placementSpec = spring(stiffness = Spring.StiffnessLow)
                                )
                            ) {
                                MessageRow(
                                    msg = msg,
                                    agentName = viewModel.agentName.value,
                                    isLastAssistant = index == lastAssistantIndex,
                                    busy = busy,
                                    onRegenerate = { viewModel.regenerate() },
                                    onSpeak = { text -> viewModel.speakText(text) }
                                )
                            }
                        }
                        if (busy) {
                            item(key = "live") {
                                if (streaming.isNotBlank()) {
                                    StreamingBubble(
                                        text = streaming,
                                        reasoning = viewModel.reasoningText.value,
                                        agentName = viewModel.agentName.value
                                    )
                                } else {
                                    ThinkingBubble(
                                        status = viewModel.statusText.value,
                                        reasoning = viewModel.reasoningText.value
                                    )
                                }
                            }
                        }
                    }
                }
                androidx.compose.animation.AnimatedVisibility(
                    visible = showJump,
                    enter = fadeIn() + scaleIn(initialScale = 0.8f),
                    exit = fadeOut() + scaleOut(targetScale = 0.8f),
                    modifier = Modifier
                        .align(Alignment.BottomStart)
                        .padding(12.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(38.dp)
                            .shadow(6.dp, CircleShape)
                            .clip(CircleShape)
                            .background(p.surface)
                            .border(1.dp, p.hairline, CircleShape)
                            .clickable {
                                scope.launch {
                                    val target = (listState.layoutInfo.totalItemsCount - 1).coerceAtLeast(0)
                                    listState.animateScrollToItem(target)
                                }
                            },
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            Icons.Filled.KeyboardArrowDown,
                            contentDescription = "رفتن به آخر گفتگو",
                            tint = p.muted,
                            modifier = Modifier.size(22.dp)
                        )
                    }
                }
            }
            if (processing) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 20.dp, vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    CircularProgressIndicator(modifier = Modifier.size(15.dp), strokeWidth = 2.dp)
                    Spacer(Modifier.width(9.dp))
                    Text(
                        text = viewModel.processingText.value.ifBlank { "در حال پردازش…" },
                        style = MaterialTheme.typography.bodySmall,
                        color = p.muted
                    )
                }
            }
            ThinkingModeChip(viewModel)
            InputBar(viewModel = viewModel)
        }
    }

    if (showClearDialog) {
        AuraDialog(
            title = "پاک کردن گفتگو؟",
            text = "کل گفتگوی فعلی برای همیشه حذف می‌شود؛ این کار برگشت‌پذیر نیست.",
            confirmLabel = "پاک کن",
            dismissLabel = "انصراف",
            p = p,
            danger = true,
            onConfirm = {
                showClearDialog = false
                viewModel.clearChat()
            },
            onDismiss = { showClearDialog = false }
        )
    }
}

/** Deep-thinking ↔ fast-answer toggle, right above the composer. */
@Composable
private fun ThinkingModeChip(viewModel: AgentViewModel) {
    val p = LocalPalette.current
    val thinking by viewModel.thinkingMode
    val busy by viewModel.isBusy
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Row(
            modifier = Modifier
                .clip(RoundedCornerShape(50))
                .background(if (thinking) p.chipBg else p.softFill)
                .border(1.dp, if (thinking) p.chipBorder else p.hairline, RoundedCornerShape(50))
                .clickable(enabled = !busy) { viewModel.setThinkingMode(!thinking) }
                .padding(horizontal = 12.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            // icon + label slide over when the mode flips
            AnimatedContent(
                targetState = thinking,
                transitionSpec = {
                    val dir = if (targetState) 1 else -1
                    (slideInHorizontally { it / 2 * dir } + fadeIn()) togetherWith
                        (slideOutHorizontally { -it / 2 * dir } + fadeOut())
                },
                label = "modeChip"
            ) { deep ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(
                        if (deep) Icons.Filled.Psychology else Icons.Filled.Bolt,
                        contentDescription = "تغییر حالت فکر",
                        modifier = Modifier.size(14.dp),
                        tint = if (deep) p.accent2 else p.muted
                    )
                    Spacer(Modifier.width(6.dp))
                    Text(
                        text = if (deep) "فکر عمیق" else "پاسخ سریع",
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.Bold,
                        color = if (deep) p.chipText else p.muted
                    )
                }
            }
        }
        Spacer(Modifier.width(8.dp))
        Text(
            text = if (thinking) "تحقیق، فکر و بازبینی پاسخ" else "جواب مستقیم و سریع",
            style = MaterialTheme.typography.labelSmall,
            color = p.muted
        )
    }
}

@Composable
private fun HeaderBar(
    viewModel: AgentViewModel,
    onOpenSettings: () -> Unit,
    onClearRequest: () -> Unit,
    elevated: Boolean = false
) {
    val p = LocalPalette.current
    val busy by viewModel.isBusy
    val status by viewModel.statusText
    val name by viewModel.agentName
    val mode by viewModel.themeMode
    val systemDark = isSystemInDarkTheme()
    val darkNow = when (mode) { "dark" -> true; "light" -> false; else -> systemDark }
    val pulse = rememberInfiniteTransition(label = "pulse")
    val dotAlpha by pulse.animateFloat(
        initialValue = 0.35f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(700), RepeatMode.Reverse),
        label = "dot"
    )
    // shadow grows softly as the list scrolls under the header (depth level 2)
    val headerShadow by animateDpAsState(
        targetValue = if (elevated) 12.dp else 0.dp,
        animationSpec = tween(220),
        label = "headerShadow"
    )
    Column(
        modifier = Modifier
            .zIndex(1f)
            .shadow(
                headerShadow, RectangleShape,
                ambientColor = p.accent2.copy(alpha = 0.25f),
                spotColor = p.accent3.copy(alpha = 0.25f)
            )
            .background(p.glass)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 9.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            AuraOrb(42.dp, if (busy) OrbMode.Thinking else OrbMode.Idle, p)
                Spacer(Modifier.width(11.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = name,
                        style = MaterialTheme.typography.titleMedium.merge(TextStyle(brush = p.accent)),
                        fontWeight = FontWeight.ExtraBold
                    )
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(
                            modifier = Modifier
                                .size(7.dp)
                                .alpha(if (busy) dotAlpha else 1f)
                                .clip(CircleShape)
                                .background(if (busy) Color(0xFFF59E0B) else p.success)
                        )
                        Spacer(Modifier.width(6.dp))
                        Text(
                            text = if (busy) status.ifBlank { "در حال کار…" } else "آنلاین — دستیار هوشمند تو",
                            style = MaterialTheme.typography.bodySmall,
                            color = p.muted,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
                IconButton(onClick = { viewModel.setThemeMode(if (darkNow) "light" else "dark") }) {
                    Icon(
                        if (darkNow) Icons.Filled.LightMode else Icons.Filled.DarkMode,
                        contentDescription = "تغییر تم",
                        tint = p.muted
                    )
                }
                IconButton(onClick = onOpenSettings) {
                    Icon(
                        Icons.Filled.Settings,
                        contentDescription = "تنظیمات",
                        tint = p.muted
                    )
                }
                IconButton(onClick = onClearRequest, enabled = !busy) {
                    Icon(
                        Icons.Filled.Delete,
                        contentDescription = "پاک کردن گفتگو",
                        tint = p.muted
                    )
                }
            }
            if (busy) {
                // aurora sweep: a gradient segment gliding under the header
                val sweep = rememberInfiniteTransition(label = "sweep")
                val shift by sweep.animateFloat(
                    initialValue = 0f,
                    targetValue = 1f,
                    animationSpec = infiniteRepeatable(tween(1400), RepeatMode.Restart),
                    label = "shift"
                )
                Canvas(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(2.dp)
                ) {
                    val w = size.width
                    val seg = w * 0.35f
                    val x = (w + seg) * shift - seg
                    drawRect(
                        brush = Brush.horizontalGradient(
                            listOf(p.accent1, p.accent2, p.accent3),
                            startX = x,
                            endX = x + seg
                        ),
                        topLeft = Offset(x, 0f),
                        size = androidx.compose.ui.geometry.Size(seg, size.height)
                    )
                }
            } else {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(1.dp)
                        .background(p.hairline)
                )
            }
    }
}

private data class Suggestion(val text: String, val icon: ImageVector)
private data class Feature(val title: String, val subtitle: String, val icon: ImageVector)

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun EmptyState(viewModel: AgentViewModel, modifier: Modifier = Modifier) {
    val p = LocalPalette.current
    val name by viewModel.agentName
    val features = listOf(
        Feature("تحقیق عمیق وب", "جستجو، مطالعه و بازبینی با منبع", Icons.Filled.Public),
        Feature("پایتون روی گوشی", "کد می‌نویسم، اجرا و دیباگ می‌کنم", Icons.Filled.Code),
        Feature("کنترل واقعی گوشی", "آلارم، چراغ‌قوه، تقویم، آب‌وهوا", Icons.Filled.Bolt),
        Feature("صدای دوطرفه", "با میکروفون بگو، با صدا بشنو", Icons.Filled.GraphicEq)
    )
    val suggestions = listOf(
        Suggestion("شارژ گوشیم چنده؟", Icons.Filled.BatteryFull),
        Suggestion("هوای تهران الان چطوره؟", Icons.Filled.WbCloudy),
        Suggestion("دلار امروز چند تومنه؟", Icons.Filled.CurrencyExchange),
        Suggestion("یه QR کد از متن «سلام دنیا» بساز", Icons.Filled.QrCode2),
        Suggestion("فردا ساعت ۷ صبح بیدارم کن", Icons.Filled.Schedule),
        Suggestion("یه عکس از غروب کرمانشاه بساز", Icons.Filled.Image),
        Suggestion("یه کد پایتون بنویس که عدد اول رو پیدا کنه", Icons.Filled.Code),
        Suggestion("اخبار امروز رو کامل و با منبع بگو", Icons.Filled.Newspaper),
        Suggestion("قیمت بیت‌کوین الان چنده؟", Icons.Filled.CurrencyBitcoin),
        Suggestion("خلاصه‌ای از تاریخ ایران باستان بگو", Icons.Filled.MenuBook),
        Suggestion("چراغ‌قوه رو روشن کن", Icons.Filled.FlashlightOn),
        Suggestion("یه تحقیق کامل درباره سیاه‌چاله‌ها بکن", Icons.Filled.Public)
    )
    val emptyScroll = rememberScrollState()
    // gentle parallax tilt of the hero orb as the empty page scrolls
    // (scaled for AuraOrb, which multiplies by 7°/11° per tilt unit)
    val orbTilt by remember {
        derivedStateOf { kotlin.math.sin(emptyScroll.value / 50f) * 0.45f }
    }
    Column(
        modifier = modifier
            .verticalScroll(emptyScroll)
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Spacer(Modifier.height(18.dp))
        EnterAnimated { AuraOrb(112.dp, OrbMode.Idle, p, tilt = orbTilt) }
        Spacer(Modifier.height(22.dp))
        val hour = remember { java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY) }
        val greeting = when (hour) {
            in 5..11 -> "صبح بخیر!"
            in 12..16 -> "ظهر بخیر!"
            in 17..21 -> "عصر بخیر!"
            else -> "شب بخیر!"
        }
        Text(
            text = "$greeting من $name‌ام",
            style = MaterialTheme.typography.headlineLarge.merge(TextStyle(brush = p.accent)),
            fontWeight = FontWeight.ExtraBold
        )
        Spacer(Modifier.height(10.dp))
        Row(
            modifier = Modifier
                .clip(RoundedCornerShape(50))
                .background(p.chipBg)
                .border(1.dp, p.chipBorder, RoundedCornerShape(50))
                .padding(horizontal = 12.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(Icons.Filled.AutoAwesome, contentDescription = null, modifier = Modifier.size(13.dp), tint = p.accent2)
            Spacer(Modifier.width(6.dp))
            Text(
                text = "دستیار هوشمند شخصی تو",
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.Bold,
                color = p.chipText
            )
        }
        Spacer(Modifier.height(12.dp))
        Text(
            text = "روی این گوشی زندگی می‌کنم: فکر می‌کنم، تحقیق می‌کنم، کار را انجام می‌دهم و کامل و با منبع تحویل می‌دهم:",
            color = p.muted,
            style = MaterialTheme.typography.bodyMedium
        )
        Spacer(Modifier.height(20.dp))
        Column(verticalArrangement = Arrangement.spacedBy(9.dp)) {
            features.chunked(2).forEachIndexed { rowIndex, rowFeatures ->
                Row(horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                    rowFeatures.forEachIndexed { colIndex, f ->
                        Column(
                            modifier = Modifier
                                .weight(1f)
                                .graphicsLayer {
                                    // very soft 3D tilt riding the scroll
                                    rotationX = orbTilt * 6f
                                    rotationY = orbTilt * 4f * (if (colIndex == 0) 1f else -1f)
                                    cameraDistance = 20 * density
                                }
                                .depthPanel(
                                    Depth.Card, RoundedCornerShape(16.dp),
                                    p.surface, listOf(p.accent1, p.accent3),
                                    borderAlpha = 0.4f
                                )
                                .padding(12.dp)
                        ) {
                            EnterAnimated(delayMillis = 60 * (rowIndex * 2 + colIndex)) {
                                Column {
                            Box(
                                modifier = Modifier
                                    .size(32.dp)
                                    .clip(RoundedCornerShape(9.dp))
                                    .background(p.accent),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(f.icon, contentDescription = null, tint = Color.White, modifier = Modifier.size(17.dp))
                            }
                            Spacer(Modifier.height(8.dp))
                            Text(f.title, style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold, color = p.text)
                            Spacer(Modifier.height(2.dp))
                            Text(f.subtitle, style = MaterialTheme.typography.labelSmall, color = p.muted)
                                }
                            }
                        }
                    }
                }
            }
        }
        Spacer(Modifier.height(20.dp))
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
            verticalArrangement = Arrangement.spacedBy(9.dp)
        ) {
            suggestions.forEach { s ->
                val chipInteraction = remember { MutableInteractionSource() }
                Row(
                    modifier = Modifier
                        .bouncyPress(chipInteraction)
                        .shadow(4.dp, RoundedCornerShape(50), spotColor = p.accent3.copy(alpha = 0.3f))
                        .clip(RoundedCornerShape(50))
                        .background(p.surface)
                        .border(1.dp, p.hairline, RoundedCornerShape(50))
                        .clickable(
                            interactionSource = chipInteraction,
                            indication = null
                        ) { viewModel.send(s.text) }
                        .padding(horizontal = 14.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        s.icon,
                        contentDescription = null,
                        modifier = Modifier.size(15.dp),
                        tint = p.accent2
                    )
                    Spacer(Modifier.width(7.dp))
                    Text(text = s.text, style = MaterialTheme.typography.bodySmall, color = p.text)
                }
            }
        }
        Spacer(Modifier.height(16.dp))
    }
}

// ==== SECTION: live ====

/** Thinking state: a shimmering status line, elapsed seconds, and a soft
 *  live preview of the model's reasoning. */
@Composable
private fun ThinkingBubble(status: String, reasoning: String) {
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
private fun AssistantHeader(agentName: String, time: Long) {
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
private fun StreamingBubble(text: String, reasoning: String, agentName: String) {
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
private fun ReasoningSection(reasoning: String, live: Boolean = false) {
    val p = LocalPalette.current
    var expanded by remember { mutableStateOf(false) }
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

/** Live task plan checklist card, updated by the agent as it works. */
@Composable
private fun PlanCard(plan: String) {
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
private fun SourcesSection(sources: String) {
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
                            try {
                                context.startActivity(
                                    Intent(Intent.ACTION_VIEW, android.net.Uri.parse(url))
                                )
                            } catch (e: Exception) {
                                Toast.makeText(context, "لینک باز نشد", Toast.LENGTH_SHORT).show()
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

private fun timeLabel(ms: Long): String =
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
private fun AttachedImage(path: String) {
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
private fun MessageContent(text: String) {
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
    Text(
        text = parseInline(text),
        style = style,
        fontWeight = FontWeight.ExtraBold,
        color = p.text
    )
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
                            .background(p.hairline)
                    )
                    i++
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
                                Text(
                                    text = "•",
                                    style = MaterialTheme.typography.bodyMedium,
                                    fontWeight = FontWeight.Bold,
                                    color = p.accent2
                                )
                                Spacer(Modifier.width(7.dp))
                                Text(
                                    text = parseInline(item.drop(2).trim()),
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = p.text,
                                    modifier = Modifier.weight(1f)
                                )
                            }
                        } else {
                            val marker = item.takeWhile { it.isDigit() || it == '.' || it == ')' }
                            Row {
                                Text(
                                    text = marker,
                                    style = MaterialTheme.typography.bodyMedium,
                                    fontWeight = FontWeight.Bold,
                                    color = p.accent2
                                )
                                Spacer(Modifier.width(7.dp))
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
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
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
                    i++
                }
                else -> {
                    val para = StringBuilder(line)
                    i++
                    while (i < lines.size) {
                        val next = lines[i].trim()
                        if (next.isBlank() || next.startsWith("#") || isBullet(next) ||
                            isNumbered(next) || next.startsWith("> ") ||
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
                        val url = text.substring(closeBracket + 2, closeParen)
                        val start = length
                        withStyle(
                            SpanStyle(
                                color = p.link,
                                textDecoration = TextDecoration.Underline
                            )
                        ) {
                            append(label)
                        }
                        addLink(LinkAnnotation.Url(url, linkStyles), start, length)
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
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(Color(0xFF0B1226))
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(start = 12.dp, end = 4.dp, top = 2.dp, bottom = 2.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = lang,
                color = Color(0xFF7DD3FC),
                style = MaterialTheme.typography.labelSmall,
                modifier = Modifier.weight(1f)
            )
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
            modifier = Modifier
                .horizontalScroll(rememberScrollState())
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
private fun MessageRow(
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

// ==== SECTION: composer ====

/** Floating composer: attach menu, live mic dictation, and a circular send
 *  that turns into a red stop while the agent works. */
@Composable
private fun InputBar(viewModel: AgentViewModel) {
    val p = LocalPalette.current
    val context = LocalContext.current
    val haptics = LocalHapticFeedback.current
    val busy by viewModel.isBusy
    val processing by viewModel.isProcessing
    val listening by viewModel.isListening
    var input by remember { mutableStateOf("") }
    var menuOpen by remember { mutableStateOf(false) }

    val imagePicker = rememberLauncherForActivityResult(
        ActivityResultContracts.PickVisualMedia()
    ) { uri -> if (uri != null) viewModel.attachImage(uri) }

    val docPicker = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri -> if (uri != null) viewModel.attachDocument(uri) }

    // Camera capture needs no CAMERA permission when we hand the intent a
    // FileProvider URI to write into.
    var cameraUri by remember { mutableStateOf<Uri?>(null) }
    val cameraLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.TakePicture()
    ) { ok ->
        val uri = cameraUri
        if (ok && uri != null) viewModel.attachImage(uri)
    }

    fun launchCamera() {
        try {
            val dir = File(context.filesDir, "attachments").apply { mkdirs() }
            val file = File(dir, "camera_${System.currentTimeMillis()}.jpg")
            val uri = FileProvider.getUriForFile(context, context.packageName + ".fileprovider", file)
            cameraUri = uri
            cameraLauncher.launch(uri)
        } catch (e: Exception) {
            Toast.makeText(context, "دوربین در دسترس نیست", Toast.LENGTH_SHORT).show()
        }
    }

    fun startListening() {
        viewModel.startVoiceInput(
            onPartial = { input = it },
            onFinal = { input = it },
            onError = { msg -> Toast.makeText(context, msg, Toast.LENGTH_SHORT).show() }
        )
    }

    val micPermission = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) startListening()
        else Toast.makeText(context, "برای گفتگوی صوتی اجازه میکروفون لازم است", Toast.LENGTH_SHORT).show()
    }

    fun onMicClick() {
        if (listening) {
            viewModel.stopVoiceInput()
            return
        }
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) ==
            PackageManager.PERMISSION_GRANTED
        ) {
            startListening()
        } else {
            micPermission.launch(Manifest.permission.RECORD_AUDIO)
        }
    }

    fun submit() {
        if (input.isNotBlank() && !busy && !processing) {
            viewModel.stopVoiceInput()
            haptics.performHapticFeedback(HapticFeedbackType.LongPress)
            viewModel.send(input)
            input = ""
        }
    }

    val micPulse = rememberInfiniteTransition(label = "mic")
    val micScale by micPulse.animateFloat(
        initialValue = 1f,
        targetValue = 1.25f,
        animationSpec = infiniteRepeatable(tween(600), RepeatMode.Reverse),
        label = "micScale"
    )

    // the composer glows when the text field has focus (like the Android one)
    var composerFocused by remember { mutableStateOf(false) }
    val sendInteraction = remember { MutableInteractionSource() }

    Box(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 10.dp)
            .shadow(
                if (composerFocused) 12.dp else 6.dp,
                RoundedCornerShape(28.dp),
                spotColor = p.accent2.copy(alpha = if (composerFocused) 0.45f else 0.25f)
            )
            .clip(RoundedCornerShape(28.dp))
            .background(p.surface)
            .border(
                width = if (listening || busy || input.isNotBlank() || composerFocused) 1.5.dp else 1.dp,
                brush = when {
                    listening -> Brush.linearGradient(listOf(p.danger, p.danger))
                    busy || input.isNotBlank() || composerFocused -> Brush.linearGradient(
                        listOf(p.accent1, p.accent2, p.accent3)
                    )
                    else -> Brush.linearGradient(listOf(p.hairline, p.hairline))
                },
                shape = RoundedCornerShape(28.dp)
            )
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 6.dp, vertical = 5.dp),
            verticalAlignment = Alignment.Bottom
        ) {
            Box {
                IconButton(
                    onClick = { menuOpen = true },
                    enabled = !busy && !processing,
                    modifier = Modifier.size(44.dp)
                ) {
                    Icon(
                        Icons.Filled.AttachFile,
                        contentDescription = "پیوست",
                        tint = p.muted
                    )
                }
                DropdownMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
                    DropdownMenuItem(
                        text = { Text("عکس با دوربین") },
                        leadingIcon = { Icon(Icons.Filled.PhotoCamera, contentDescription = null) },
                        onClick = {
                            menuOpen = false
                            launchCamera()
                        }
                    )
                    DropdownMenuItem(
                        text = { Text("پیوست عکس") },
                        leadingIcon = { Icon(Icons.Filled.Image, contentDescription = null) },
                        onClick = {
                            menuOpen = false
                            imagePicker.launch(
                                PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                            )
                        }
                    )
                    DropdownMenuItem(
                        text = { Text("پیوست فایل (کد، PDF، متن…)") },
                        leadingIcon = { Icon(Icons.Filled.Description, contentDescription = null) },
                        onClick = {
                            menuOpen = false
                            docPicker.launch(arrayOf("*/*"))
                        }
                    )
                }
            }
            TextField(
                value = input,
                onValueChange = { input = it },
                modifier = Modifier
                    .weight(1f)
                    .onFocusChanged { composerFocused = it.isFocused },
                placeholder = {
                    Text(
                        if (listening) "در حال شنیدن…" else "به ${viewModel.agentName.value} یه پیام بده…",
                        color = if (listening) p.danger else p.muted
                    )
                },
                maxLines = 5,
                colors = TextFieldDefaults.colors(
                    focusedContainerColor = Color.Transparent,
                    unfocusedContainerColor = Color.Transparent,
                    disabledContainerColor = Color.Transparent,
                    focusedIndicatorColor = Color.Transparent,
                    unfocusedIndicatorColor = Color.Transparent,
                    disabledIndicatorColor = Color.Transparent,
                    focusedTextColor = p.text,
                    unfocusedTextColor = p.text,
                    cursorColor = p.accent2
                ),
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
                keyboardActions = KeyboardActions(onSend = { submit() })
            )
            IconButton(
                onClick = { onMicClick() },
                enabled = !busy && !processing,
                modifier = Modifier.size(44.dp)
            ) {
                Icon(
                    Icons.Filled.Mic,
                    contentDescription = if (listening) "توقف ضبط صدا" else "گفتن با صدا",
                    tint = if (listening) p.danger else p.muted,
                    modifier = Modifier
                        .size(22.dp)
                        .graphicsLayer {
                            scaleX = if (listening) micScale else 1f
                            scaleY = if (listening) micScale else 1f
                        }
                )
            }
            Box(
                modifier = Modifier
                    .bouncyPress(sendInteraction, 0.88f)
                    .size(44.dp)
                    .clip(CircleShape)
                    .background(
                        when {
                            busy -> Brush.linearGradient(
                                listOf(Color(0xFFEF4444), Color(0xFFDC2626))
                            )
                            input.isNotBlank() -> p.accent
                            else -> Brush.linearGradient(listOf(p.sendDisabled, p.sendDisabled))
                        }
                    ),
                contentAlignment = Alignment.Center
            ) {
                if (busy) {
                    IconButton(
                        onClick = { viewModel.stop() },
                        interactionSource = sendInteraction
                    ) {
                        Icon(
                            Icons.Filled.Stop,
                            contentDescription = "توقف",
                            tint = Color.White,
                            modifier = Modifier.size(20.dp)
                        )
                    }
                } else {
                    IconButton(
                        onClick = { submit() },
                        enabled = input.isNotBlank() && !processing,
                        interactionSource = sendInteraction
                    ) {
                        Icon(
                            Icons.AutoMirrored.Filled.Send,
                            contentDescription = "ارسال",
                            tint = Color.White,
                            modifier = Modifier.size(20.dp)
                        )
                    }
                }
            }
        }
    }
}

// ==== SECTION: settings ====

@Composable
private fun SectionTitle(text: String) {
    val p = LocalPalette.current
    Text(
        text = text,
        style = MaterialTheme.typography.titleMedium,
        fontWeight = FontWeight.Bold,
        color = p.text
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun SettingsScreen(viewModel: AgentViewModel, onBack: () -> Unit) {
    val p = LocalPalette.current
    var nameField by remember { mutableStateOf(viewModel.agentName.value) }
    val memories = viewModel.memoryEntries.toList()
    val mode by viewModel.themeMode
    val autoSpeak by viewModel.autoSpeak
    val thinking by viewModel.thinkingMode
    val context = LocalContext.current

    Scaffold(
        containerColor = Color.Transparent,
        topBar = {
            Surface(color = p.glass, tonalElevation = 0.dp, shadowElevation = 0.dp) {
                Column {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 8.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        IconButton(onClick = onBack) {
                            Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "برگشت", tint = p.text)
                        }
                        Text(
                            text = "تنظیمات ایجنت",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = p.text
                        )
                    }
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(1.dp)
                            .background(p.hairline)
                    )
                }
            }
        }
    ) { padding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            item {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .depthPanel(
                            Depth.Background, RoundedCornerShape(16.dp),
                            p.glass, listOf(p.accent1, p.accent2, p.accent3),
                            borderAlpha = 0.25f
                        )
                        .padding(14.dp)
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        AuraOrb(58.dp, OrbMode.Idle, p)
                        Spacer(Modifier.width(14.dp))
                        SectionTitle("هویت ایجنت")
                    }
                    Spacer(Modifier.height(12.dp))
                    OutlinedTextField(
                        value = nameField,
                        onValueChange = { nameField = it },
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text("اسم ایجنت") },
                        singleLine = true
                    )
                    Spacer(Modifier.height(10.dp))
                    Button(
                        onClick = {
                            viewModel.setAgentName(nameField)
                            onBack()
                        },
                        modifier = Modifier.fillMaxWidth()
                    ) { Text("ذخیره اسم") }
                }
            }
            item {
                Spacer(Modifier.height(14.dp))
                SectionTitle("ظاهر")
                Spacer(Modifier.height(8.dp))
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(p.softFill)
                        .border(1.dp, p.hairline, RoundedCornerShape(14.dp))
                        .padding(4.dp),
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    listOf("light" to "روشن", "dark" to "تاریک", "system" to "سیستم").forEach { (value, label) ->
                        val selected = mode == value
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(11.dp))
                                .background(if (selected) p.accent else Brush.linearGradient(listOf(Color.Transparent, Color.Transparent)))
                                .clickable { viewModel.setThemeMode(value) }
                                .padding(vertical = 10.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = label,
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.Bold,
                                color = if (selected) Color.White else p.muted
                            )
                        }
                    }
                }
            }
            item {
                Spacer(Modifier.height(14.dp))
                SectionTitle("حالت پاسخ‌گویی")
                Spacer(Modifier.height(6.dp))
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(p.surface)
                        .border(1.dp, p.hairline, RoundedCornerShape(14.dp))
                        .padding(start = 14.dp, top = 8.dp, bottom = 8.dp, end = 8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(Icons.Filled.Psychology, contentDescription = null, tint = p.accent2, modifier = Modifier.size(20.dp))
                    Spacer(Modifier.width(11.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text("فکر عمیق", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Bold, color = p.text)
                        Text(
                            "فکر کردن، تحقیق وب و بازبینی پاسخ‌ها؛ خاموش = جواب مستقیم و سریع API",
                            style = MaterialTheme.typography.labelSmall,
                            color = p.muted
                        )
                    }
                    Switch(
                        checked = thinking,
                        onCheckedChange = { viewModel.setThinkingMode(it) },
                        colors = SwitchDefaults.colors(
                            checkedTrackColor = p.accent2,
                            checkedThumbColor = Color.White
                        )
                    )
                }
            }
            item {
                Spacer(Modifier.height(14.dp))
                SectionTitle("صدا")
                Spacer(Modifier.height(6.dp))
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(p.surface)
                        .border(1.dp, p.hairline, RoundedCornerShape(14.dp))
                        .padding(start = 14.dp, top = 8.dp, bottom = 8.dp, end = 8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(Icons.AutoMirrored.Filled.VolumeUp, contentDescription = null, tint = p.accent2, modifier = Modifier.size(20.dp))
                    Spacer(Modifier.width(11.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text("خواندن خودکار جواب‌ها", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Bold, color = p.text)
                        Text(
                            "هر پاسخ نهایی با صدای گوشی خوانده می‌شود",
                            style = MaterialTheme.typography.labelSmall,
                            color = p.muted
                        )
                    }
                    Switch(
                        checked = autoSpeak,
                        onCheckedChange = { viewModel.setAutoSpeak(it) },
                        colors = SwitchDefaults.colors(
                            checkedTrackColor = p.accent2,
                            checkedThumbColor = Color.White
                        )
                    )
                }
                Spacer(Modifier.height(6.dp))
                Text(
                    text = "برای گفتن پیام با صدا، دکمه میکروفون کنار کادر پیام را بزن.",
                    style = MaterialTheme.typography.bodySmall,
                    color = p.muted
                )
            }
            item {
                Spacer(Modifier.height(14.dp))
                SectionTitle("حافظه بلندمدت (${memories.size} مورد)")
                Spacer(Modifier.height(4.dp))
                Text(
                    text = "چیزهایی که ایجنت درباره تو یاد گرفته و بین گفتگوها یادش می‌ماند:",
                    style = MaterialTheme.typography.bodySmall,
                    color = p.muted
                )
            }
            if (memories.isEmpty()) {
                item {
                    Text(
                        text = "هنوز چیزی در حافظه نیست. هرچه بیشتر حرف بزنی، بیشتر یاد می‌گیره.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = p.muted
                    )
                }
            } else {
                itemsIndexed(memories) { index, entry ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .shadow(3.dp, RoundedCornerShape(14.dp), spotColor = p.accent2.copy(alpha = 0.2f))
                            .clip(RoundedCornerShape(14.dp))
                            .background(p.surface)
                            .border(1.dp, p.hairline, RoundedCornerShape(14.dp))
                            .padding(start = 14.dp, top = 8.dp, bottom = 8.dp, end = 4.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = entry,
                            modifier = Modifier.weight(1f),
                            style = MaterialTheme.typography.bodyMedium,
                            color = p.text
                        )
                        IconButton(onClick = { viewModel.deleteMemoryAt(index) }) {
                            Icon(
                                Icons.Filled.Close,
                                contentDescription = "حذف از حافظه",
                                tint = p.muted
                            )
                        }
                    }
                }
                item {
                    TextButton(
                        onClick = { viewModel.clearMemory() },
                        colors = androidx.compose.material3.ButtonDefaults.textButtonColors(
                            contentColor = p.danger
                        )
                    ) { Text("پاک کردن کل حافظه") }
                }
            }
            item {
                Spacer(Modifier.height(14.dp))
                SectionTitle("گفتگو")
                Spacer(Modifier.height(6.dp))
                Button(
                    onClick = {
                        val path = viewModel.exportChat()
                        if (path == null) {
                            Toast.makeText(context, "گفتگویی برای خروجی گرفتن نیست", Toast.LENGTH_SHORT).show()
                        } else {
                            try {
                                val file = File(path)
                                val uri = FileProvider.getUriForFile(
                                    context, context.packageName + ".fileprovider", file
                                )
                                context.startActivity(
                                    Intent.createChooser(
                                        Intent(Intent.ACTION_SEND).apply {
                                            type = "text/plain"
                                            putExtra(Intent.EXTRA_STREAM, uri)
                                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                                        },
                                        "خروجی گفتگو"
                                    )
                                )
                            } catch (e: Exception) {
                                Toast.makeText(context, "اشتراک‌گذاری خروجی ممکن نشد", Toast.LENGTH_SHORT).show()
                            }
                        }
                    },
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.Filled.Share, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(7.dp))
                    Text("خروجی گرفتن از گفتگو (فایل متنی)")
                }
            }
            item {
                Spacer(Modifier.height(14.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Filled.TipsAndUpdates, contentDescription = null, tint = p.accent2, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    // the real version, read from the installed package
                    val versionName = remember {
                        try {
                            context.packageManager.getPackageInfo(context.packageName, 0).versionName
                        } catch (e: Exception) {
                            ""
                        }
                    }
                    Text(
                        text = "آورا — نسخه $versionName",
                        style = MaterialTheme.typography.bodySmall,
                        color = p.muted
                    )
                }
                Spacer(Modifier.height(4.dp))
                Text(
                    text = "فکر عمیق/پاسخ سریع، تحقیق وب با بازبینی، پایتون روی گوشی، حافظه بلندمدت، پلن زنده، صدای دوطرفه، QR، نرخ ارز، ویکی‌پدیا، آب‌وهوا، آلارم و تایمر، تقویم، تماس/پیامک/ایمیل، نقشه و چراغ‌قوه.",
                    style = MaterialTheme.typography.labelSmall,
                    color = p.muted
                )
                Spacer(Modifier.height(12.dp))
            }
        }
    }
}
package com.anishtayin.pocketagent.ui.screens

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
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.isSystemInDarkTheme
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.DarkMode
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.LightMode
import androidx.compose.material.icons.filled.Psychology
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import com.anishtayin.pocketagent.AgentViewModel
import com.anishtayin.pocketagent.ui.components.AuraDialog
import com.anishtayin.pocketagent.ui.components.NovaPortrait
import com.anishtayin.pocketagent.ui.components.EmptyState
import com.anishtayin.pocketagent.ui.components.InputBar
import com.anishtayin.pocketagent.ui.components.MessageRow
import com.anishtayin.pocketagent.ui.components.StreamingBubble
import com.anishtayin.pocketagent.ui.components.ThinkingBubble
import com.anishtayin.pocketagent.ui.theme.LocalPalette
import com.anishtayin.pocketagent.ui.theme.OrbMode
import com.anishtayin.pocketagent.ui.theme.rotatingAuroraBrush
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch


// ==== SECTION: chat ====

@Composable
internal fun ChatScreen(viewModel: AgentViewModel, onOpenSettings: () -> Unit) {
    val p = LocalPalette.current
    val messages = viewModel.messages
    val busy by viewModel.isBusy
    val processing by viewModel.isProcessing
    val listState = rememberSaveable(saver = LazyListState.Saver) { LazyListState() }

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
    var showClearDialog by rememberSaveable { mutableStateOf(false) }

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
    // mascot mood in the header: thinking while busy, a short happy hop
    // right after a job finishes successfully (real state, no fake moods)
    var hadJob by remember { mutableStateOf(false) }
    var successPulse by remember { mutableStateOf(false) }
    LaunchedEffect(busy) {
        if (busy) {
            hadJob = true
            successPulse = false
        } else if (hadJob) {
            hadJob = false
            successPulse = true
            delay(1400)
            successPulse = false
        }
    }
    val orbMode = when {
        viewModel.isListening.value -> OrbMode.Listening
        viewModel.isSpeaking.value -> OrbMode.Speaking
        successPulse -> OrbMode.Success
        busy || viewModel.isProcessing.value -> OrbMode.Thinking
        else -> OrbMode.Idle
    }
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
            NovaPortrait(48.dp, orbMode)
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
                                .background(if (busy) p.textFaint else p.success)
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
                // idle: the hairline is still alive — a slow aurora drift
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(1.dp)
                        .background(
                            rotatingAuroraBrush(
                                listOf(p.accent1, p.accent2, p.accent3),
                                periodMillis = 9000,
                                alpha = 0.35f
                            )
                        )
                )
            }
    }
}

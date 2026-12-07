package com.anishtayin.pocketagent.ui.screens

import androidx.compose.foundation.background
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
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.PagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.anishtayin.pocketagent.AgentViewModel
import com.anishtayin.pocketagent.ui.components.AuraOrb
import com.anishtayin.pocketagent.ui.theme.EnterAnimated
import com.anishtayin.pocketagent.ui.theme.OrbMode
import com.anishtayin.pocketagent.ui.theme.PocketPalette
import com.anishtayin.pocketagent.ui.theme.bouncyPress
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch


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
    val title: String,
    val body: String
)

/** The short first-run tour: meet the agent → abilities → memory note. */
@Composable
private fun Onboarding(viewModel: AgentViewModel, p: PocketPalette, onDone: () -> Unit) {
    val pages = listOf(
        OnboardPage(
            "با جیبی آشنا شو",
            "من «آورا» هستم؛ دستیار هوشمند شخصی که روی گوشی تو زندگی می‌کند: فکر می‌کنم، تحقیق می‌کنم و کار را کامل تحویل می‌دهم."
        ),
        OnboardPage(
            "توانایی‌های واقعی",
            "تحقیق عمیق وب با منبع، پایتون روی همین گوشی، کنترل واقعی گوشی (آلارم، چراغ‌قوه، تقویم، پیامک)، ساخت عکس و گفتگوی صوتی دوطرفه."
        ),
        OnboardPage(
            "حافظه بلندمدت",
            "چیزهای مهم درباره تو را یادم می‌ماند — اسمت، علاقه‌ها و کارهایت. هر وقت خواستی فراموش کنم، از تنظیمات پاکش کن."
        )
    )
    val pagerState = rememberSaveable(saver = PagerState.Saver) {
        PagerState(pageCount = { pages.size })
    }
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
                        onPoke = {})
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

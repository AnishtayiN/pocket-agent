package com.anishtayin.pocketagent.ui.components

import androidx.compose.foundation.Image
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.BatteryFull
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.Code
import androidx.compose.material.icons.filled.CurrencyBitcoin
import androidx.compose.material.icons.filled.CurrencyExchange
import androidx.compose.material.icons.filled.FlashlightOn
import androidx.compose.material.icons.filled.GraphicEq
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.MenuBook
import androidx.compose.material.icons.filled.Newspaper
import androidx.compose.material.icons.filled.Public
import androidx.compose.material.icons.filled.QrCode2
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.WbCloudy
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.anishtayin.pocketagent.AgentViewModel
import com.anishtayin.pocketagent.ui.theme.Depth
import com.anishtayin.pocketagent.ui.theme.EnterAnimated
import com.anishtayin.pocketagent.ui.theme.LocalPalette
import com.anishtayin.pocketagent.ui.theme.OrbMode
import com.anishtayin.pocketagent.ui.theme.bouncyPress
import com.anishtayin.pocketagent.ui.theme.depthPanel
import com.anishtayin.pocketagent.ui.theme.flowingTextBrush
import com.anishtayin.pocketagent.ui.theme.rotatingAuroraBrush
import com.anishtayin.pocketagent.ui.theme.shimmerSweep
import kotlin.math.sin


private data class Suggestion(val text: String, val icon: ImageVector)
private data class Feature(val title: String, val subtitle: String, val icon: ImageVector, val tint: Int)

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun EmptyState(viewModel: AgentViewModel, modifier: Modifier = Modifier) {
    val p = LocalPalette.current
    val name by viewModel.agentName
    val features = listOf(
        Feature("تحقیق عمیق وب", "جستجو، مطالعه و بازبینی با منبع", Icons.Filled.Public, 0),
        Feature("پایتون روی گوشی", "کد می‌نویسم، اجرا و دیباگ می‌کنم", Icons.Filled.Code, 1),
        Feature("کنترل واقعی گوشی", "آلارم، چراغ‌قوه، تقویم، آب‌وهوا", Icons.Filled.Bolt, 2),
        Feature("صدای دوطرفه", "با میکروفون بگو، با صدا بشنو", Icons.Filled.GraphicEq, 3)
    )
    // each feature gets its own slice of the aurora so the four cards read
    // as a family, not four clones
    val featureGradients = listOf(
        listOf(p.accent1, p.accent2),
        listOf(p.accent3, p.accent2),
        listOf(p.accent2, p.accent1),
        listOf(p.accent1, p.accent3)
    )
    // Vega iOS-style tiles: the four feature cards carry the system hues
    // (solid tile + white glyph), the one place hue survives outside diffs.
    val featureTiles = listOf(p.tileBlue, p.tilePurple, p.tileGreen, p.tileOrange)
    // one shared rotating hairline feeds every suggestion chip
    val chipAurora = rotatingAuroraBrush(
        listOf(p.accent1, p.accent2, p.accent3),
        periodMillis = 7000,
        alpha = 0.45f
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
    val emptyScroll = rememberSaveable(saver = ScrollState.Saver) { ScrollState(0) }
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
        EnterAnimated {
            AuraOrb(112.dp, OrbMode.Idle, p, tilt = orbTilt, onPoke = {})
        }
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
            style = MaterialTheme.typography.headlineLarge.merge(
                TextStyle(brush = flowingTextBrush(listOf(p.accent1, p.accent2, p.accent3)))
            ),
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
                        val cardIndex = rowIndex * 2 + colIndex
                        val gradient = featureGradients[f.tint]
                        Column(
                            modifier = Modifier
                                .weight(1f)
                                .graphicsLayer {
                                    // very soft 3D tilt riding the scroll
                                    rotationX = orbTilt * 6f
                                    rotationY = orbTilt * 4f * (if (colIndex == 0) 1f else -1f)
                                    cameraDistance = 20 * density
                                }
                                .shadow(
                                    8.dp, RoundedCornerShape(16.dp),
                                    spotColor = gradient.first().copy(alpha = 0.35f)
                                )
                                .depthPanel(
                                    Depth.Card, RoundedCornerShape(16.dp),
                                    p.glass, gradient,
                                    borderAlpha = 0.45f
                                )
                                .shimmerSweep(periodMillis = 5200 + cardIndex * 900)
                                .padding(12.dp)
                        ) {
                            EnterAnimated(delayMillis = 60 * cardIndex) {
                                Column {
                            Box(
                                modifier = Modifier
                                    .size(32.dp)
                                    .shadow(
                                        6.dp, RoundedCornerShape(9.dp),
                                        spotColor = gradient.first().copy(alpha = 0.6f)
                                    )
                                    .clip(RoundedCornerShape(9.dp))
                                    .background(featureTiles[f.tint]),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(f.icon, contentDescription = null, tint = p.onAccent, modifier = Modifier.size(17.dp))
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
                        .background(p.glass)
                        .border(1.dp, chipAurora, RoundedCornerShape(50))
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

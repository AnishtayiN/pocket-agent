package com.anishtayin.pocketagent.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.MenuBook
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.anishtayin.pocketagent.AgentViewModel
import com.anishtayin.pocketagent.ui.theme.LocalPalette
import com.anishtayin.pocketagent.ui.theme.OrbMode
import java.util.Calendar

private data class Suggestion(val title: String, val text: String, val icon: ImageVector)

private val suggestions = listOf(
    Suggestion("آب‌وهوا", "هوای تهران الان چطوره؟", Icons.Filled.WbCloudy),
    Suggestion("بازار ارز", "دلار امروز چند تومنه؟", Icons.Filled.CurrencyExchange),
    Suggestion("ساخت تصویر", "یه عکس از غروب کرمانشاه بساز", Icons.Filled.Image),
    Suggestion("مرور اخبار", "اخبار امروز رو کامل و با منبع بگو", Icons.Filled.Newspaper),
    Suggestion("شارژ گوشی", "شارژ گوشیم چنده؟", Icons.Filled.BatteryFull),
    Suggestion("کد QR", "یه QR کد از متن «سلام دنیا» بساز", Icons.Filled.QrCode2),
    Suggestion("ساعت", "فردا ساعت ۷ صبح بیدارم کن", Icons.Filled.Schedule),
    Suggestion("برنامه‌نویسی", "یه کد پایتون بنویس که عدد اول رو پیدا کنه", Icons.Filled.Code),
    Suggestion("رمزارز", "قیمت بیت‌کوین الان چنده؟", Icons.Filled.CurrencyBitcoin),
    Suggestion("مطالعه", "خلاصه‌ای از تاریخ ایران باستان بگو", Icons.AutoMirrored.Filled.MenuBook),
    Suggestion("چراغ‌قوه", "چراغ‌قوه رو روشن کن", Icons.Filled.FlashlightOn),
    Suggestion("پژوهش", "یه تحقیق کامل درباره سیاه‌چاله‌ها بکن", Icons.Filled.Public)
)

@Composable
private fun OrbitHero() {
    val p = LocalPalette.current
    Box(Modifier.widthIn(max = 380.dp).fillMaxWidth().height(132.dp), contentAlignment = Alignment.Center) {
        // Static rings: the mascot already owns the animation clock.
        Canvas(Modifier.matchParentSize()) {
            val r = size.width * .42f
            drawCircle(Brush.radialGradient(listOf(p.accent2.copy(alpha = .16f), Color.Transparent), radius = r), r)
            for (i in listOf(-1, 1)) {
                rotate(i * 12f) {
                    val x = if (i == 1) r * .83f else r
                    val y = size.height * .22f
                    drawOval(p.accent, center - Offset(x, y), Size(2 * x, 2 * y), alpha = .38f, style = Stroke(1.dp.toPx()))
                    drawCircle(if (i == 1) p.accent1 else p.accent3, 3.dp.toPx(), center - Offset(i * x, 0f))
                }
            }
        }
        AuraOrb(120.dp, OrbMode.Idle, p, onPoke = {})
    }
}

@Composable
internal fun EmptyState(viewModel: AgentViewModel, modifier: Modifier = Modifier) {
    val p = LocalPalette.current
    val name by viewModel.agentName
    val busy by viewModel.isBusy
    val processing by viewModel.isProcessing
    val greeting = remember {
        when (Calendar.getInstance().get(Calendar.HOUR_OF_DAY)) {
            in 5..11 -> "صبح بخیر!"
            in 12..16 -> "ظهر بخیر!"
            in 17..21 -> "عصر بخیر!"
            else -> "شب بخیر!"
        }
    }
    Column(
        modifier.verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 12.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        OrbitHero()
        Text(greeting, style = MaterialTheme.typography.headlineLarge.copy(brush = p.accent))
        Text("من $name هستم. امروز از کجا شروع کنیم؟", style = MaterialTheme.typography.bodyMedium,
            textAlign = TextAlign.Center, color = p.muted)
        Spacer(Modifier.height(20.dp))
        BoxWithConstraints(Modifier.widthIn(max = 760.dp).fillMaxWidth()) {
            val columns = when {
                maxWidth >= 600.dp -> 3
                maxWidth >= 296.dp -> 2
                else -> 1
            }
            val tones = listOf(p.accent2, p.accent1, p.accent3, p.success)
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                suggestions.chunked(columns).forEachIndexed { index, group ->
                    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        group.forEachIndexed { col, item ->
                            val tone = tones[(index * columns + col) % tones.size]
                            val shape = RoundedCornerShape(18.dp)
                            Column(
                                Modifier.weight(1f).fillMaxHeight().clip(shape)
                                    .background(p.surface)
                                    .background(Brush.linearGradient(listOf(tone.copy(alpha = .08f), Color.Transparent)))
                                    .border(1.dp, tone.copy(alpha = .26f), shape)
                                    .clickable(enabled = !busy && !processing, role = Role.Button, onClickLabel = "ارسال پیام") {
                                        viewModel.send(item.text)
                                    }
                                    .padding(13.dp)
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Icon(item.icon, null, tint = tone, modifier = Modifier.size(32.dp)
                                        .background(tone.copy(alpha = .12f), RoundedCornerShape(10.dp)).padding(6.dp))
                                    Spacer(Modifier.width(8.dp))
                                    Text(item.title, style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold, color = p.text)
                                }
                                Spacer(Modifier.height(8.dp))
                                Text(item.text, style = MaterialTheme.typography.bodySmall, color = p.muted)
                            }
                        }
                    }
                }
            }
        }
    }
}

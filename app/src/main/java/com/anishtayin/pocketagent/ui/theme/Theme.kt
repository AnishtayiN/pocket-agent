package com.anishtayin.pocketagent.ui.theme

import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import com.anishtayin.pocketagent.R

// ==== SECTION: palette ====

/* Orbit keeps Vega's semantic surfaces and diff inks. Accent colors are
 * dark on the light canvas and luminous on the night canvas. */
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
    val orbAlpha: Float,
    // ---- Vega tokens ----
    val onAccent: Color,
    val accentText: Color,
    val surface2: Color,
    val surface3: Color,
    val borderHi: Color,
    val textFaint: Color,
    val tableHead: Color,
    val tableStripe: Color,
    val diffAdd: Color,
    val diffAddBg: Color,
    val diffDel: Color,
    val diffDelBg: Color,
    val tileBlue: Color,
    val tileGreen: Color,
    val tileOrange: Color,
    val tileRed: Color,
    val tilePurple: Color,
    val tileTeal: Color,
    val tileGray: Color,
    val tileIndigo: Color
) {
    /** Shared spectrum for emphasis, not for body copy. */
    val accent: Brush get() = Brush.linearGradient(listOf(accent1, accent2, accent3))
}

internal val LightPalette = PocketPalette(
    dark = false,
    bg = Color(0xFFF1F6FC),
    surface = Color(0xFFFFFFFF),
    glass = Color(0xFFFFFFFF),
    hairline = Color(0xFFDBE5F2),
    softFill = Color(0xFFEAF1FA),
    userBubble = Color(0xFFDDEBFF),
    userBubble2 = Color(0xFFD6F4EF),
    text = Color(0xFF14233B),
    muted = Color(0xFF475970),
    accent1 = Color(0xFF006961),
    accent2 = Color(0xFF2258A3),
    accent3 = Color(0xFF633DA6),
    chipBg = Color(0xFFF6FAFF),
    chipBorder = Color(0xFFBBCDE2),
    chipText = Color(0xFF21395C),
    link = Color(0xFF135493),
    inlineCodeBg = Color(0xFFE0EAF6),
    success = Color(0xFF006B51),
    danger = Color(0xFFB62942),
    sendDisabled = Color(0xFFE0EAF6),
    orbAlpha = 0f,
    onAccent = Color(0xFFFFFFFF),
    accentText = Color(0xFF2258A3),
    surface2 = Color(0xFFEAF1FA),
    surface3 = Color(0xFFE0EAF6),
    borderHi = Color(0xFFBBCDE2),
    textFaint = Color(0xFF52647E),
    tableHead = Color(0xFFDBE8F7),
    tableStripe = Color(0xFFF1F6FC),
    diffAdd = Color(0xFF1A7F37),
    diffAddBg = Color(0xFFE6FFEC),
    diffDel = Color(0xFFCF222E),
    diffDelBg = Color(0xFFFFEBE9),
    tileBlue = Color(0xFF007AFF),
    tileGreen = Color(0xFF34C759),
    tileOrange = Color(0xFFFF9500),
    tileRed = Color(0xFFFF3B30),
    tilePurple = Color(0xFFAF52DE),
    tileTeal = Color(0xFF5AC8FA),
    tileGray = Color(0xFF8E8E93),
    tileIndigo = Color(0xFF5856D6)
)

internal val DarkPalette = PocketPalette(
    dark = true,
    bg = Color(0xFF090F1C),
    surface = Color(0xFF121C2E),
    glass = Color(0xFF121C2E),
    hairline = Color(0xFF293953),
    softFill = Color(0xFF19263B),
    userBubble = Color(0xFF253960),
    userBubble2 = Color(0xFF183C4D),
    text = Color(0xFFF1F6FF),
    muted = Color(0xFFB5C3DB),
    accent1 = Color(0xFF6BE8D6),
    accent2 = Color(0xFF8ACBFF),
    accent3 = Color(0xFFB7A5FF),
    chipBg = Color(0xFF19263B),
    chipBorder = Color(0xFF3A506F),
    chipText = Color(0xFFF1F6FF),
    link = Color(0xFF89DEFF),
    inlineCodeBg = Color(0xFF24334D),
    success = Color(0xFF67E7BD),
    danger = Color(0xFFFF939F),
    sendDisabled = Color(0xFF24334D),
    orbAlpha = 0f,
    onAccent = Color(0xFF09182C),
    accentText = Color(0xFF8ACBFF),
    surface2 = Color(0xFF19263B),
    surface3 = Color(0xFF24334D),
    borderHi = Color(0xFF506588),
    textFaint = Color(0xFF98ABC6),
    tableHead = Color(0xFF20314A),
    tableStripe = Color(0xFF131E31),
    diffAdd = Color(0xFF3FB950),
    diffAddBg = Color(0x3A2EA043),
    diffDel = Color(0xFFF85149),
    diffDelBg = Color(0x3AF85149),
    tileBlue = Color(0xFF0A84FF),
    tileGreen = Color(0xFF30D158),
    tileOrange = Color(0xFFFF9F0A),
    tileRed = Color(0xFFFF453A),
    tilePurple = Color(0xFFBF5AF2),
    tileTeal = Color(0xFF64D2FF),
    tileGray = Color(0xFF98989D),
    tileIndigo = Color(0xFF5E5CE6)
)

internal val LocalPalette = staticCompositionLocalOf { LightPalette }

// ==== SECTION: typography ====

/** Vazirmatn for UI (Persian + Latin), JetBrains Mono for code — the same
 *  bundled faces the Vega engine draws its TextViews with, so Compose chrome
 *  and engine content read as one type system. */
internal val VazirmatnFamily = FontFamily(
    Font(R.font.vazirmatn_regular, FontWeight.Normal),
    Font(R.font.vazirmatn_medium, FontWeight.Medium),
    Font(R.font.vazirmatn_semibold, FontWeight.SemiBold),
    Font(R.font.vazirmatn_bold, FontWeight.Bold),
    Font(R.font.vazirmatn_extrabold, FontWeight.ExtraBold)
)

internal val JetBrainsMonoFamily = FontFamily(
    Font(R.font.jetbrains_mono_regular, FontWeight.Normal)
)

internal fun vegaTypography() = Typography(
    headlineLarge = TextStyle(fontFamily = VazirmatnFamily, fontWeight = FontWeight.ExtraBold, fontSize = 30.sp, lineHeight = 44.sp),
    headlineSmall = TextStyle(fontFamily = VazirmatnFamily, fontWeight = FontWeight.Bold, fontSize = 24.sp, lineHeight = 32.sp),
    titleLarge = TextStyle(fontFamily = VazirmatnFamily, fontWeight = FontWeight.Bold, fontSize = 22.sp, lineHeight = 30.sp),
    titleMedium = TextStyle(fontFamily = VazirmatnFamily, fontWeight = FontWeight.SemiBold, fontSize = 18.sp, lineHeight = 26.sp),
    titleSmall = TextStyle(fontFamily = VazirmatnFamily, fontWeight = FontWeight.SemiBold, fontSize = 16.sp, lineHeight = 24.sp),
    bodyLarge = TextStyle(fontFamily = VazirmatnFamily, fontWeight = FontWeight.Normal, fontSize = 16.sp, lineHeight = 26.sp),
    bodyMedium = TextStyle(fontFamily = VazirmatnFamily, fontWeight = FontWeight.Normal, fontSize = 16.sp, lineHeight = 26.sp),
    bodySmall = TextStyle(fontFamily = VazirmatnFamily, fontWeight = FontWeight.Normal, fontSize = 13.sp, lineHeight = 20.sp),
    labelLarge = TextStyle(fontFamily = VazirmatnFamily, fontWeight = FontWeight.Medium, fontSize = 14.5.sp, lineHeight = 20.sp),
    labelMedium = TextStyle(fontFamily = VazirmatnFamily, fontWeight = FontWeight.Medium, fontSize = 13.sp, lineHeight = 18.sp),
    labelSmall = TextStyle(fontFamily = VazirmatnFamily, fontWeight = FontWeight.Medium, fontSize = 11.5.sp, lineHeight = 16.sp)
)

internal fun colorSchemeFor(p: PocketPalette) = if (p.dark) {
    darkColorScheme(
        primary = p.accent2,
        onPrimary = p.onAccent,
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
        onPrimary = p.onAccent,
        background = p.bg,
        onBackground = p.text,
        surface = p.surface,
        onSurface = p.text,
        surfaceVariant = p.softFill,
        onSurfaceVariant = p.muted,
        outlineVariant = p.hairline
    )
}

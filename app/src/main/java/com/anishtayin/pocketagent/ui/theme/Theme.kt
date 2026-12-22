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

/* "Vega" design language (ported from github.com/Vegxz/Vega-Agent, AGPL-3.0):
 * a near-monochrome system — Graphite dark / Paper light — with one accent
 * that INVERTS per theme (near-black on light, near-white on dark), flat
 * fills, hairline borders and iOS-style grouped surfaces. Meaning is carried
 * by lightness, weight and glyph, not hue; the only hues left are the
 * GitHub-style diff inks and the iOS settings tiles. */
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
    /** The accent "gradient" is a flat monochrome fill in the Vega system. */
    val accent: Brush get() = Brush.linearGradient(listOf(accent1, accent2, accent3))
}

internal val LightPalette = PocketPalette(
    dark = false,
    bg = Color(0xFFF2F2F7),          // iOS systemGray6 page
    surface = Color(0xFFFFFFFF),
    glass = Color(0xFFFFFFFF),
    hairline = Color(0xFFEDEDED),
    softFill = Color(0xFFF0F0F0),    // SURFACE_2
    userBubble = Color(0xFFF0F0F0),
    userBubble2 = Color(0xFFF0F0F0),
    text = Color(0xFF0D0D0D),
    muted = Color(0xFF696969),
    accent1 = Color(0xFF0D0D0D),
    accent2 = Color(0xFF0D0D0D),
    accent3 = Color(0xFF3D3D3D),
    chipBg = Color(0xFFF0F0F0),
    chipBorder = Color(0xFFDCDCDC),
    chipText = Color(0xFF0D0D0D),
    link = Color(0xFF0D0D0D),
    inlineCodeBg = Color(0xFFE6E6E6),
    success = Color(0xFF2B2B2B),
    danger = Color(0xFFFF3B30),      // iOS system red — destructive only
    sendDisabled = Color(0xFFE6E6E6),
    orbAlpha = 0f,                   // flat page: no ambient orbs
    onAccent = Color(0xFFFFFFFF),
    accentText = Color(0xFF0D0D0D),
    surface2 = Color(0xFFF0F0F0),
    surface3 = Color(0xFFE6E6E6),
    borderHi = Color(0xFFDCDCDC),
    textFaint = Color(0xFF858585),
    tableHead = Color(0xFFE7E7E7),
    tableStripe = Color(0xFFF4F4F4),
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
    bg = Color(0xFF0D0D0D),          // graphite
    surface = Color(0xFF1A1A1A),
    glass = Color(0xFF1A1A1A),
    hairline = Color(0xFF262626),
    softFill = Color(0xFF242424),
    userBubble = Color(0xFF242424),
    userBubble2 = Color(0xFF242424),
    text = Color(0xFFF7F7F7),
    muted = Color(0xFFA3A3A3),
    accent1 = Color(0xFFF7F7F7),
    accent2 = Color(0xFFF7F7F7),
    accent3 = Color(0xFFE0E0E0),
    chipBg = Color(0xFF242424),
    chipBorder = Color(0xFF383838),
    chipText = Color(0xFFF7F7F7),
    link = Color(0xFFF7F7F7),
    inlineCodeBg = Color(0xFF2F2F2F),
    success = Color(0xFFE5E5E5),
    danger = Color(0xFFFF453A),
    sendDisabled = Color(0xFF2F2F2F),
    orbAlpha = 0f,
    onAccent = Color(0xFF0D0D0D),
    accentText = Color(0xFFF7F7F7),
    surface2 = Color(0xFF242424),
    surface3 = Color(0xFF2F2F2F),
    borderHi = Color(0xFF383838),
    textFaint = Color(0xFF737373),
    tableHead = Color(0xFF2E2E2E),
    tableStripe = Color(0xFF292929),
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

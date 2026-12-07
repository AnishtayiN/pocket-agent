package com.anishtayin.pocketagent.ui.theme

import androidx.compose.foundation.background
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color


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

internal fun colorSchemeFor(p: PocketPalette) = if (p.dark) {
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

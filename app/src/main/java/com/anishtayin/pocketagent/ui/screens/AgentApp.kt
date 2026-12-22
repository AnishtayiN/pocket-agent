package com.anishtayin.pocketagent.ui.screens

import android.app.Activity
import androidx.compose.foundation.background
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.unit.LayoutDirection
import androidx.core.view.WindowInsetsControllerCompat
import com.anishtayin.pocketagent.AgentViewModel
import com.anishtayin.pocketagent.ui.components.AmbientField
import com.anishtayin.pocketagent.ui.components.PythonConfirmDialog
import com.anishtayin.pocketagent.ui.components.VoiceOverlay
import com.anishtayin.pocketagent.ui.theme.DarkPalette
import com.anishtayin.pocketagent.ui.theme.LightPalette
import com.anishtayin.pocketagent.ui.theme.LocalPalette
import com.anishtayin.pocketagent.ui.theme.OrbMode
import com.anishtayin.pocketagent.ui.theme.colorSchemeFor
import com.anishtayin.pocketagent.ui.theme.vegaTypography
import com.anishtayin.pocketagent.vega.FormulaTypography
import com.anishtayin.pocketagent.vega.Theme as VegaTheme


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
    // The ported Vega engine paints from its own global palette; keep it in
    // lockstep with the Compose palette BEFORE any engine view is inflated.
    VegaTheme.init(view.context.applicationContext)
    VegaTheme.apply(dark)
    FormulaTypography.init(view.context)
    LaunchedEffect(dark) {
        val window = (view.context as? Activity)?.window ?: return@LaunchedEffect
        window.statusBarColor = palette.bg.toArgb()
        window.navigationBarColor = palette.bg.toArgb()
        WindowInsetsControllerCompat(window, view).apply {
            isAppearanceLightStatusBars = !dark
            isAppearanceLightNavigationBars = !dark
        }
    }
    MaterialTheme(colorScheme = colorSchemeFor(palette), typography = vegaTypography()) {
        CompositionLocalProvider(
            LocalPalette provides palette,
            LocalLayoutDirection provides LayoutDirection.Rtl
        ) {
            StartFlow(viewModel = viewModel, p = palette) {
                var showSettings by rememberSaveable { mutableStateOf(false) }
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
                    // run_python gate: no model-written code runs unapproved
                    val pendingPython by viewModel.pendingPython
                    pendingPython?.let { req ->
                        PythonConfirmDialog(req) { allowed -> req.respond(allowed) }
                    }
                    // Vega execution modes: sensitive file actions gate too
                    val pendingTool by viewModel.pendingTool
                    pendingTool?.let { req ->
                        com.anishtayin.pocketagent.ui.components.ToolConfirmDialog(req) { allowed ->
                            req.respond(allowed)
                        }
                    }
                }
            }
        }
    }
}

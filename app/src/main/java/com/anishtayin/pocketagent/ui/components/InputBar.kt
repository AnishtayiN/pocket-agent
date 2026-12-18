package com.anishtayin.pocketagent.ui.components

import android.Manifest
import android.content.pm.PackageManager
import android.net.Uri
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.AttachFile
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.PhotoCamera
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import com.anishtayin.pocketagent.AgentViewModel
import com.anishtayin.pocketagent.ui.theme.LocalPalette
import com.anishtayin.pocketagent.ui.theme.bouncyPress
import com.anishtayin.pocketagent.ui.theme.rotatingAuroraBrush
import com.anishtayin.pocketagent.ui.theme.shimmerSweep
import java.io.File
import kotlinx.coroutines.launch


// ==== SECTION: composer ====

/** Floating composer: attach menu, live mic dictation, and a circular send
 *  that turns into a red stop while the agent works. */
@Composable
internal fun InputBar(viewModel: AgentViewModel) {
    val p = LocalPalette.current
    val context = LocalContext.current
    val haptics = LocalHapticFeedback.current
    val busy by viewModel.isBusy
    val processing by viewModel.isProcessing
    val listening by viewModel.isListening
    var input by rememberSaveable { mutableStateOf("") }
    var menuOpen by rememberSaveable { mutableStateOf(false) }

    val imagePicker = rememberLauncherForActivityResult(
        ActivityResultContracts.PickVisualMedia()
    ) { uri -> if (uri != null) viewModel.attachImage(uri) }

    val docPicker = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri -> if (uri != null) viewModel.attachDocument(uri) }

    // Camera capture needs no CAMERA permission when we hand the intent a
    // FileProvider URI to write into.
    // Uri is Parcelable, so rememberSaveable keeps the pending capture
    // target across a process death between launch and result.
    var cameraUri by rememberSaveable { mutableStateOf<Uri?>(null) }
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
    // the aurora hairline slowly rotates while the composer is active
    val composerAurora = rotatingAuroraBrush(
        listOf(p.accent1, p.accent2, p.accent3),
        periodMillis = 5000
    )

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
                    busy || input.isNotBlank() || composerFocused -> composerAurora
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
                    )
                    .shimmerSweep(
                        enabled = input.isNotBlank() && !busy,
                        periodMillis = 3200,
                        peakAlpha = 0.35f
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
internal fun SectionTitle(text: String) {
    val p = LocalPalette.current
    Text(
        text = text,
        style = MaterialTheme.typography.titleMedium,
        fontWeight = FontWeight.Bold,
        color = p.text
    )
}

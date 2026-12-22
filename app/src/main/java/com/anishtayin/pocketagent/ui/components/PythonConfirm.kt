package com.anishtayin.pocketagent.ui.components

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import com.anishtayin.pocketagent.PythonRequest
import com.anishtayin.pocketagent.ToolRequest

/**
 * Explicit confirmation before any model-written Python runs on the device.
 *
 * Until v9.7.0 the Android agent executed `run_python` / `run_python_file`
 * with no confirmation at all: any attacker-controlled text the model read
 * (a fetched web page, a search result) could instruct it to emit a tool
 * call and that code then ran inside the app process with the app's full
 * permissions — the API key, the chat history and the long-term memory
 * included. The Windows half already gated this
 * (`windows_electron/src/lib/python-gate.js`); this is the same gate.
 *
 * Dismissing the dialog counts as a refusal, so the gate fails closed.
 */
@Composable
internal fun PythonConfirmDialog(request: PythonRequest, onDecision: (Boolean) -> Unit) {
    AlertDialog(
        onDismissRequest = { onDecision(false) },
        title = { Text("اجرای کد پایتون؟") },
        text = {
            Column(modifier = Modifier.verticalScroll(rememberScrollState())) {
                Text(
                    text = "ایجنت می‌خواهد این کد را روی همین گوشی اجرا کند. پیش از اجازه، کد را بخوان — کد می‌تواند فایل بخواند، بنویسد یا حذف کند و به اینترنت وصل شود.",
                    style = MaterialTheme.typography.bodyMedium
                )
                Spacer(Modifier.height(10.dp))
                Text(
                    text = request.code.take(2000),
                    style = MaterialTheme.typography.bodySmall,
                    fontFamily = FontFamily.Monospace
                )
            }
        },
        confirmButton = {
            TextButton(onClick = { onDecision(true) }) { Text("اجرا کن") }
        },
        dismissButton = {
            TextButton(onClick = { onDecision(false) }) { Text("لغو") }
        }
    )
}

/** Vega execution modes: confirmation before a sensitive file action
 *  (write_file / edit_file) in "plan" / "accept" modes. Dismissing counts
 *  as a refusal — the gate fails closed. */
@Composable
internal fun ToolConfirmDialog(request: ToolRequest, onDecision: (Boolean) -> Unit) {
    AlertDialog(
        onDismissRequest = { onDecision(false) },
        title = { Text(request.title) },
        text = {
            Column(modifier = Modifier.verticalScroll(rememberScrollState())) {
                Text(
                    text = "ایجنت می‌خواهد این تغییر را در پوشه کاری انجام دهد. پیش از اجازه، تغییر را بخوان.",
                    style = MaterialTheme.typography.bodyMedium
                )
                Spacer(Modifier.height(10.dp))
                Text(
                    text = request.detail.take(2000),
                    style = MaterialTheme.typography.bodySmall,
                    fontFamily = FontFamily.Monospace
                )
            }
        },
        confirmButton = {
            TextButton(onClick = { onDecision(true) }) { Text("انجام بده") }
        },
        dismissButton = {
            TextButton(onClick = { onDecision(false) }) { Text("لغو") }
        }
    )
}

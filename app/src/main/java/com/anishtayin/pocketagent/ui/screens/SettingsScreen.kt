package com.anishtayin.pocketagent.ui.screens

import android.content.Intent
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Psychology
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.TipsAndUpdates
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import com.anishtayin.pocketagent.AgentViewModel
import com.anishtayin.pocketagent.ui.components.AuraOrb
import com.anishtayin.pocketagent.ui.components.SectionTitle
import com.anishtayin.pocketagent.ui.theme.Depth
import com.anishtayin.pocketagent.ui.theme.LocalPalette
import com.anishtayin.pocketagent.ui.theme.OrbMode
import com.anishtayin.pocketagent.ui.theme.depthPanel
import java.io.File


@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun SettingsScreen(viewModel: AgentViewModel, onBack: () -> Unit) {
    val p = LocalPalette.current
    var nameField by rememberSaveable { mutableStateOf(viewModel.agentName.value) }
    var apiKeyField by rememberSaveable { mutableStateOf(viewModel.userApiKey.value) }
    var providerUrlField by rememberSaveable { mutableStateOf(viewModel.providerBaseUrl.value) }
    var providerModelField by rememberSaveable { mutableStateOf(viewModel.providerModel.value) }
    val memories = viewModel.memoryEntries.toList()
    val skills = viewModel.skillsEntries.toList()
    val mode by viewModel.themeMode
    val autoSpeak by viewModel.autoSpeak
    val thinking by viewModel.thinkingMode
    val context = LocalContext.current

    Scaffold(
        containerColor = Color.Transparent,
        topBar = {
            Surface(color = p.glass, tonalElevation = 0.dp, shadowElevation = 0.dp) {
                Column {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 8.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        IconButton(onClick = onBack) {
                            Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "برگشت", tint = p.text)
                        }
                        Text(
                            text = "تنظیمات ایجنت",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = p.text
                        )
                    }
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(1.dp)
                            .background(p.hairline)
                    )
                }
            }
        }
    ) { padding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            item {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .depthPanel(
                            Depth.Background, RoundedCornerShape(16.dp),
                            p.glass, listOf(p.accent1, p.accent2, p.accent3),
                            borderAlpha = 0.25f
                        )
                        .padding(14.dp)
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        AuraOrb(58.dp, OrbMode.Idle, p)
                        Spacer(Modifier.width(14.dp))
                        SectionTitle("هویت ایجنت")
                    }
                    Spacer(Modifier.height(12.dp))
                    OutlinedTextField(
                        value = nameField,
                        onValueChange = { nameField = it },
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text("اسم ایجنت") },
                        singleLine = true
                    )
                    Spacer(Modifier.height(10.dp))
                    Button(
                        onClick = {
                            viewModel.setAgentName(nameField)
                            onBack()
                        },
                        modifier = Modifier.fillMaxWidth()
                    ) { Text("ذخیره اسم") }
                }
            }
            item {
                Spacer(Modifier.height(14.dp))
                SectionTitle("کلید API")
                Spacer(Modifier.height(6.dp))
                Text(
                    text = "کلید خودت برای سرویس اصلی؛ خالی = حالت رایگان بدون کلید. کلید فقط روی همین گوشی ذخیره می‌شود.",
                    style = MaterialTheme.typography.bodySmall,
                    color = p.muted
                )
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(
                    value = apiKeyField,
                    onValueChange = { apiKeyField = it },
                    modifier = Modifier.fillMaxWidth(),
                    label = { Text("کلید API خودت") },
                    singleLine = true,
                    visualTransformation = PasswordVisualTransformation(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password)
                )
                Spacer(Modifier.height(10.dp))
                Button(
                    onClick = {
                        viewModel.setUserApiKey(apiKeyField)
                        Toast.makeText(context, "کلید API ذخیره شد", Toast.LENGTH_SHORT).show()
                    },
                    modifier = Modifier.fillMaxWidth()
                ) { Text("ذخیره کلید") }
            }
            item {
                Spacer(Modifier.height(14.dp))
                SectionTitle("پروایدر سفارشی (هوش مصنوعی هر سرویسی)")
                Spacer(Modifier.height(6.dp))
                Text(
                    text = "اگر حساب/پروایدر دلخواه داری (OpenAI-compatible)، آدرس سرور و نام مدل را بگذار تا ایجنت از آن استفاده کند؛ خالی = سرویس رایگان پیش‌فرض. کلید این سرویس از همان فیلد کلید API بالا وارد می‌شود.",
                    style = MaterialTheme.typography.bodySmall,
                    color = p.muted
                )
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(
                    value = providerUrlField,
                    onValueChange = { providerUrlField = it },
                    modifier = Modifier.fillMaxWidth(),
                    label = { Text("آدرس سرور (مثلاً https://api.example.com/v1)") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri)
                )
                Spacer(Modifier.height(10.dp))
                OutlinedTextField(
                    value = providerModelField,
                    onValueChange = { providerModelField = it },
                    modifier = Modifier.fillMaxWidth(),
                    label = { Text("نام مدل") },
                    singleLine = true
                )
                Spacer(Modifier.height(10.dp))
                Button(
                    onClick = {
                        viewModel.setProvider(providerUrlField, providerModelField)
                        Toast.makeText(context, "پروایدر سفارشی ذخیره شد", Toast.LENGTH_SHORT).show()
                    },
                    modifier = Modifier.fillMaxWidth()
                ) { Text("ذخیره پروایدر") }
            }
            item {
                Spacer(Modifier.height(14.dp))
                SectionTitle("ظاهر")
                Spacer(Modifier.height(8.dp))
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(p.softFill)
                        .border(1.dp, p.hairline, RoundedCornerShape(14.dp))
                        .padding(4.dp),
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    listOf("light" to "روشن", "dark" to "تاریک", "system" to "سیستم").forEach { (value, label) ->
                        val selected = mode == value
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(11.dp))
                                .background(if (selected) p.accent else Brush.linearGradient(listOf(Color.Transparent, Color.Transparent)))
                                .clickable { viewModel.setThemeMode(value) }
                                .padding(vertical = 10.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = label,
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.Bold,
                                color = if (selected) Color.White else p.muted
                            )
                        }
                    }
                }
            }
            item {
                Spacer(Modifier.height(14.dp))
                SectionTitle("حالت پاسخ‌گویی")
                Spacer(Modifier.height(6.dp))
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(p.surface)
                        .border(1.dp, p.hairline, RoundedCornerShape(14.dp))
                        .padding(start = 14.dp, top = 8.dp, bottom = 8.dp, end = 8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(Icons.Filled.Psychology, contentDescription = null, tint = p.accent2, modifier = Modifier.size(20.dp))
                    Spacer(Modifier.width(11.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text("فکر عمیق", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Bold, color = p.text)
                        Text(
                            "فکر کردن، تحقیق وب و بازبینی پاسخ‌ها؛ خاموش = جواب مستقیم و سریع API",
                            style = MaterialTheme.typography.labelSmall,
                            color = p.muted
                        )
                    }
                    Switch(
                        checked = thinking,
                        onCheckedChange = { viewModel.setThinkingMode(it) },
                        colors = SwitchDefaults.colors(
                            checkedTrackColor = p.accent2,
                            checkedThumbColor = Color.White
                        )
                    )
                }
            }
            item {
                Spacer(Modifier.height(14.dp))
                SectionTitle("صدا")
                Spacer(Modifier.height(6.dp))
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(p.surface)
                        .border(1.dp, p.hairline, RoundedCornerShape(14.dp))
                        .padding(start = 14.dp, top = 8.dp, bottom = 8.dp, end = 8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(Icons.AutoMirrored.Filled.VolumeUp, contentDescription = null, tint = p.accent2, modifier = Modifier.size(20.dp))
                    Spacer(Modifier.width(11.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text("خواندن خودکار جواب‌ها", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Bold, color = p.text)
                        Text(
                            "هر پاسخ نهایی با صدای گوشی خوانده می‌شود",
                            style = MaterialTheme.typography.labelSmall,
                            color = p.muted
                        )
                    }
                    Switch(
                        checked = autoSpeak,
                        onCheckedChange = { viewModel.setAutoSpeak(it) },
                        colors = SwitchDefaults.colors(
                            checkedTrackColor = p.accent2,
                            checkedThumbColor = Color.White
                        )
                    )
                }
                Spacer(Modifier.height(6.dp))
                Text(
                    text = "برای گفتن پیام با صدا، دکمه میکروفون کنار کادر پیام را بزن.",
                    style = MaterialTheme.typography.bodySmall,
                    color = p.muted
                )
            }
            item {
                Spacer(Modifier.height(14.dp))
                SectionTitle("حافظه بلندمدت (${memories.size} مورد)")
                Spacer(Modifier.height(4.dp))
                Text(
                    text = "چیزهایی که ایجنت درباره تو یاد گرفته و بین گفتگوها یادش می‌ماند:",
                    style = MaterialTheme.typography.bodySmall,
                    color = p.muted
                )
            }
            if (memories.isEmpty()) {
                item {
                    Text(
                        text = "هنوز چیزی در حافظه نیست. هرچه بیشتر حرف بزنی، بیشتر یاد می‌گیره.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = p.muted
                    )
                }
            } else {
                itemsIndexed(memories) { index, entry ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .shadow(3.dp, RoundedCornerShape(14.dp), spotColor = p.accent2.copy(alpha = 0.2f))
                            .clip(RoundedCornerShape(14.dp))
                            .background(p.surface)
                            .border(1.dp, p.hairline, RoundedCornerShape(14.dp))
                            .padding(start = 14.dp, top = 8.dp, bottom = 8.dp, end = 4.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = entry,
                            modifier = Modifier.weight(1f),
                            style = MaterialTheme.typography.bodyMedium,
                            color = p.text
                        )
                        IconButton(onClick = { viewModel.deleteMemoryAt(index) }) {
                            Icon(
                                Icons.Filled.Close,
                                contentDescription = "حذف از حافظه",
                                tint = p.muted
                            )
                        }
                    }
                }
                item {
                    TextButton(
                        onClick = { viewModel.clearMemory() },
                        colors = androidx.compose.material3.ButtonDefaults.textButtonColors(
                            contentColor = p.danger
                        )
                    ) { Text("پاک کردن کل حافظه") }
                }
            }
            item {
                Spacer(Modifier.height(14.dp))
                SectionTitle("مهارت‌های یادگرفته‌شده (${skills.size})")
                Spacer(Modifier.height(4.dp))
                Text(
                    text = "روش‌های چندمرحله‌ای که ایجنت از انجام‌دادنشان یاد گرفته و می‌تواند دوباره از آن‌ها استفاده کند:",
                    style = MaterialTheme.typography.bodySmall,
                    color = p.muted
                )
            }
            if (skills.isEmpty()) {
                item {
                    Text(
                        text = "هنوز مهارتی یاد نگرفته است. بعد از یک کار تکراری چندمرحله‌ای از ایجنت بخواه آن را به‌خاطر بسپارد.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = p.muted
                    )
                }
            } else {
                itemsIndexed(skills) { index, skill ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .shadow(3.dp, RoundedCornerShape(14.dp), spotColor = p.accent3.copy(alpha = 0.2f))
                            .clip(RoundedCornerShape(14.dp))
                            .background(p.surface)
                            .border(1.dp, p.hairline, RoundedCornerShape(14.dp))
                            .padding(start = 14.dp, top = 8.dp, bottom = 8.dp, end = 4.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = skill.name,
                                style = MaterialTheme.typography.bodyMedium,
                                fontWeight = FontWeight.Bold,
                                color = p.text
                            )
                            Text(
                                text = skill.description,
                                style = MaterialTheme.typography.labelSmall,
                                color = p.muted,
                                maxLines = 2
                            )
                        }
                        IconButton(onClick = { viewModel.deleteSkillAt(index) }) {
                            Icon(
                                Icons.Filled.Close,
                                contentDescription = "حذف مهارت",
                                tint = p.muted
                            )
                        }
                    }
                }
                item {
                    TextButton(
                        onClick = { viewModel.clearSkills() },
                        colors = androidx.compose.material3.ButtonDefaults.textButtonColors(
                            contentColor = p.danger
                        )
                    ) { Text("پاک کردن همه مهارت‌ها") }
                }
            }
            item {
                Spacer(Modifier.height(14.dp))
                SectionTitle("گفتگو")
                Spacer(Modifier.height(6.dp))
                Button(
                    onClick = {
                        val path = viewModel.exportChat()
                        if (path == null) {
                            Toast.makeText(context, "گفتگویی برای خروجی گرفتن نیست", Toast.LENGTH_SHORT).show()
                        } else {
                            try {
                                val file = File(path)
                                val uri = FileProvider.getUriForFile(
                                    context, context.packageName + ".fileprovider", file
                                )
                                context.startActivity(
                                    Intent.createChooser(
                                        Intent(Intent.ACTION_SEND).apply {
                                            type = "text/plain"
                                            putExtra(Intent.EXTRA_STREAM, uri)
                                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                                        },
                                        "خروجی گفتگو"
                                    )
                                )
                            } catch (e: Exception) {
                                Toast.makeText(context, "اشتراک‌گذاری خروجی ممکن نشد", Toast.LENGTH_SHORT).show()
                            }
                        }
                    },
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.Filled.Share, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(7.dp))
                    Text("خروجی گرفتن از گفتگو (فایل متنی)")
                }
            }
            item {
                Spacer(Modifier.height(14.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Filled.TipsAndUpdates, contentDescription = null, tint = p.accent2, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    // the real version, read from the installed package
                    val versionName = remember {
                        try {
                            context.packageManager.getPackageInfo(context.packageName, 0).versionName
                        } catch (e: Exception) {
                            ""
                        }
                    }
                    Text(
                        text = "آورا — نسخه $versionName",
                        style = MaterialTheme.typography.bodySmall,
                        color = p.muted
                    )
                }
                Spacer(Modifier.height(4.dp))
                Text(
                    text = "فکر عمیق/پاسخ سریع، تحقیق وب با بازبینی، پایتون روی گوشی، حافظه بلندمدت، پلن زنده، صدای دوطرفه، QR، نرخ ارز، ویکی‌پدیا، آب‌وهوا، آلارم و تایمر، تقویم، تماس/پیامک/ایمیل، نقشه و چراغ‌قوه.",
                    style = MaterialTheme.typography.labelSmall,
                    color = p.muted
                )
                Spacer(Modifier.height(12.dp))
            }
        }
    }
}

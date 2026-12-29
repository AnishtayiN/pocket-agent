package com.anishtayin.pocketagent.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.res.imageResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import com.anishtayin.pocketagent.R
import com.anishtayin.pocketagent.ui.theme.OrbMode
import kotlin.math.roundToInt
import kotlin.random.Random
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive

/** Small, unobstructed portrait. Same 512x672 sprite sheet as the desktop renderer. */
@Composable
internal fun NovaPortrait(diameter: Dp, mode: OrbMode) {
    val image = ImageBitmap.imageResource(R.drawable.nova)
    val gaze = remember { Animatable(0f) }
    val blink = remember { Animatable(1f) }
    val lift = remember { Animatable(0f) }
    var taps by remember { mutableIntStateOf(0) }
    var smiling by remember { mutableStateOf(false) }
    var sleeping by remember { mutableStateOf(false) }
    LaunchedEffect(mode, taps) {
        sleeping = false
        if (mode == OrbMode.Idle) {
            delay(45_000)
            sleeping = true
        }
    }
    LaunchedEffect(taps) {
        if (taps == 0) return@LaunchedEffect
        smiling = true
        lift.animateTo(14f, tween(170))
        lift.animateTo(0f, tween(260))
        smiling = false
    }
    val asleep = sleeping || mode == OrbMode.Sleep
    val happy = smiling || mode == OrbMode.Success
    LaunchedEffect(asleep, happy, mode) {
        blink.snapTo(1f)
        if (asleep || happy) return@LaunchedEffect
        while (isActive) {
            delay(Random.nextLong(3100, 5400))
            blink.animateTo(0f, tween(95))
            delay(35)
            blink.animateTo(1f, tween(105))
        }
    }
    LaunchedEffect(mode, asleep, happy) {
        if (asleep || happy || mode != OrbMode.Idle) {
            gaze.animateTo(if (mode == OrbMode.Thinking) .65f else 0f, tween(250))
            return@LaunchedEffect
        }
        while (isActive) {
            gaze.animateTo(0f, tween(320))
            delay(Random.nextLong(1800, 3600))
            gaze.animateTo(if (Random.nextBoolean()) -.84f else .84f, tween(270))
            delay(780)
        }
    }
    Canvas(
        Modifier.size(diameter)
            .semantics { contentDescription = "نوا" }
            .clickable(role = Role.Button, onClickLabel = "سلام به نوا") { taps++ }
    ) {
        val unit = size.minDimension / 512f
        val x = gaze.value
        val openness = blink.value
        val opacity = if (asleep) .74f else 1f
        val dy = when (mode) {
            OrbMode.Thinking -> -8
            OrbMode.Listening -> -4
            else -> 0
        }
        val tilt = when (mode) {
            OrbMode.Listening -> 7f
            OrbMode.Speaking -> -4f
            OrbMode.Error -> -6f
            else -> 3f * x
        }
        translate(5f * x * unit, -lift.value * unit) {
            rotate(tilt) {
                scale(unit, unit, pivot = androidx.compose.ui.geometry.Offset.Zero) {
                    drawImage(image, IntOffset.Zero, IntSize(512, 512), IntOffset.Zero, IntSize(512, 512), alpha = opacity)
                    for (i in 0..1) {
                        val cx = if (i == 0) 146 else 367
                        if (asleep || happy || openness < .17f) {
                            drawImage(image, IntOffset(if (happy) 400 else 320, 512), IntSize(80, 120),
                                IntOffset(cx - 70, 192), IntSize(140, 210), alpha = opacity)
                        } else {
                            val height = (160 * openness).roundToInt()
                            drawImage(image, IntOffset(160 * i, 512), IntSize(160, 160),
                                IntOffset(cx - 80 + (x * 11).roundToInt(), 288 - height / 2 + dy), IntSize(160, height))
                        }
                    }
                }
            }
        }
    }
}

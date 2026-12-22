package com.anishtayin.pocketagent.vega

import android.content.Context
import android.graphics.Outline
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.ViewOutlineProvider
import android.widget.LinearLayout
import android.widget.TextView

/**
 * The layout/motion primitives of the Vega design system, ported from
 * Vega-Agent (github.com/Vegxz/Vega-Agent, AGPL-3.0) — trimmed to the subset
 * the chat rendering engine (MarkdownRenderer, Sheet, MessagePanel, Icons)
 * needs inside Pocket Agent's Compose shell.
 */
object Ui {

    /** The one icon stroke width in the app, in DP as rendered on screen. */
    const val STROKE = 1.34f

    /** The spacing scale. Six steps, all multiples of four. */
    object Space {
        const val XS = 4.0f
        const val S = 8.0f
        const val M = 12.0f
        const val L = 16.0f
        const val XL = 20.0f
        const val XXL = 28.0f
    }

    /** The type scale, in sp. Headings are distinguished by WEIGHT, not size. */
    object Type {
        const val TITLE = 22.0f
        const val SUBTITLE = 18.0f
        const val HEAD = 16.0f
        const val BODY = 16.0f
        const val LABEL = 14.5f
        const val META = 13.0f
        const val MICRO = 11.5f
    }

    // ---- layout helpers ---------------------------------------------------

    /** MATCH_PARENT × WRAP_CONTENT — the default for a stacked block. */
    fun matchWrap(): LinearLayout.LayoutParams = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
    )

    /** WRAP_CONTENT × WRAP_CONTENT. */
    fun wrapWrap(): LinearLayout.LayoutParams = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT
    )

    /** The greedy child of a row: 0 × WRAP_CONTENT, weight 1. */
    fun grow(): LinearLayout.LayoutParams =
        LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1.0f)

    /** Horizontal row, vertically centred. */
    fun row(context: Context): LinearLayout {
        val row = LinearLayout(context)
        row.orientation = LinearLayout.HORIZONTAL
        row.gravity = Gravity.CENTER_VERTICAL
        return row
    }

    /** Vertical stack. */
    fun column(context: Context): LinearLayout {
        val column = LinearLayout(context)
        column.orientation = LinearLayout.VERTICAL
        return column
    }

    /** A text view in one call: value, size (sp), colour, typeface. */
    fun text(
        context: Context,
        value: CharSequence,
        sizeSp: Float,
        color: Int,
        face: android.graphics.Typeface
    ): TextView {
        val view = TextView(context)
        view.text = value
        view.textSize = sizeSp
        view.setTextColor(color)
        view.typeface = face
        return view
    }

    /** Label inside a row: first-strong shaping, anchored to the layout start. */
    fun rowLabel(view: TextView) {
        view.textDirection = View.TEXT_DIRECTION_FIRST_STRONG
        view.textAlignment = View.TEXT_ALIGNMENT_VIEW_START
    }

    fun roundClip(view: View, radius: Float) {
        roundOutline(view, radius)
        view.clipToOutline = true
    }

    /** Rounded outline for the elevation shadow WITHOUT clipping content. */
    fun roundOutline(view: View, radius: Float) {
        val corner = Theme.dpf(view.context, radius)
        view.outlineProvider = object : ViewOutlineProvider() {
            override fun getOutline(target: View, outline: Outline) {
                outline.setRoundRect(0, 0, target.width, target.height, corner)
            }
        }
    }

    /** Hairline rule in [Theme.BORDER], one dp floored to a physical pixel. */
    fun divider(context: Context): View {
        val line = View(context)
        line.setBackgroundColor(Theme.BORDER)
        line.layoutParams = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, Theme.hairline(context)
        )
        return line
    }

    // ---- motion system ----------------------------------------------------

    /** Duration scale: quick taps. */
    const val D_FAST = 120L

    /** Duration scale: the default for a visible state change. */
    const val D_BASE = 210L

    /** Duration scale: entrances and larger travel. */
    const val D_SLOW = 300L

    /** The app's standard easing — fast-out / slow-in. */
    fun ease(): android.view.animation.Interpolator =
        android.view.animation.PathInterpolator(0.2f, 0.0f, 0.0f, 1.0f)

    /** Easing for something LEAVING the screen. */
    fun easeOut(): android.view.animation.Interpolator =
        android.view.animation.PathInterpolator(0.4f, 0.0f, 1.0f, 1.0f)
}
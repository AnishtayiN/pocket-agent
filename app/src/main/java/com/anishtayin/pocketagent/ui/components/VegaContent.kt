package com.anishtayin.pocketagent.ui.components

import android.content.Context
import android.view.View
import android.view.ViewGroup
import android.widget.LinearLayout
import android.widget.TextView
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView
import com.anishtayin.pocketagent.ui.theme.LocalPalette
import com.anishtayin.pocketagent.vega.MarkdownRenderer
import com.anishtayin.pocketagent.vega.MessagePanel

// ==== SECTION: vega engine bridge ====

/** Hosts the ported Vega rendering engine inside the Compose chat:
 *  real markdown (GFM tables, nested/task lists, fenced code cards),
 *  LaTeX→Unicode math with serif formula typography, stacked fractions,
 *  chemistry subscripting, hardened text selection and the long-press
 *  Select / Copy / Share panel. */

private fun attachMessagePanels(box: LinearLayout, fullText: () -> String) {
    fun walk(v: View) {
        if (v is ViewGroup && v.tag == MarkdownRenderer.TAG_CODE_CARD) return
        when (v) {
            is TextView -> MessagePanel.attach(box.context, v, fullText, box)
            is ViewGroup -> for (i in 0 until v.childCount) walk(v.getChildAt(i))
        }
    }
    walk(box)
}

private fun newBox(context: Context): LinearLayout =
    LinearLayout(context).apply {
        orientation = LinearLayout.VERTICAL
        // The app shell is Persian-first RTL; engine views resolve their own
        // per-paragraph direction with FIRST_STRONG on top of this.
        layoutDirection = View.LAYOUT_DIRECTION_RTL
    }

/** A finished assistant message, rendered by the Vega engine. */
@Composable
internal fun VegaMessageContent(text: String, modifier: Modifier = Modifier) {
    val dark = LocalPalette.current.dark
    AndroidView(
        modifier = modifier,
        factory = { ctx -> newBox(ctx) },
        update = { box ->
            val key = Pair(dark, text)
            if (box.tag != key) {
                box.tag = key
                MarkdownRenderer.render(box.context, box, text)
                attachMessagePanels(box) { text }
            }
        }
    )
}

/** The live streaming answer: incremental markdown (closed segments are
 *  committed once, only the tail re-renders) plus the word-by-word
 *  StreamReveal cascade — Vega's signature writing effect. */
@Composable
internal fun VegaStreamingContent(text: String, modifier: Modifier = Modifier) {
    val dark = LocalPalette.current.dark
    val session = remember { StreamingHolder() }
    AndroidView(
        modifier = modifier,
        factory = { ctx ->
            val box = newBox(ctx)
            session.dark = dark
            session.streaming = MarkdownRenderer.Streaming(ctx, box)
            box
        },
        update = { box ->
            if (session.streaming == null || session.dark != dark) {
                session.dark = dark
                session.streaming = MarkdownRenderer.Streaming(box.context, box)
            }
            session.streaming?.update(text)
        },
        onRelease = { session.streaming?.detach() }
    )
}

private class StreamingHolder {
    var streaming: MarkdownRenderer.Streaming? = null
    var dark: Boolean = false
}

/** Unified diff card (GitHub-style add/remove inks) for file edits. */
@Composable
internal fun VegaDiffContent(before: String, after: String, allNew: Boolean, modifier: Modifier = Modifier) {
    val dark = LocalPalette.current.dark
    AndroidView(
        modifier = modifier,
        factory = { ctx ->
            LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                layoutDirection = View.LAYOUT_DIRECTION_LTR
            }
        },
        update = { box ->
            val key = Triple(dark, allNew, Pair(before, after))
            if (box.tag != key) {
                box.tag = key
                box.removeAllViews()
                box.addView(MarkdownRenderer.buildDiffCard(box.context, before, after, allNew))
            }
        }
    )
}
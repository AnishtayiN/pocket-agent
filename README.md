# Aura — آورا

**Aura** (formerly Pocket Agent) — an Android AI agent app: a cloud AI model (via API) with real tools on the phone.
The model thinks; the app acts — research the web, run Python, control the phone, speak and listen, and report back.

## Features (v9.4.0)

- **3D glass redesign — both editions**
  - **Living orb avatar** — a layered sphere (radial core, specular light, breathing glow, two 3D orbit rings) that reacts to the agent's state: idle breathing, fast spin while thinking, sound waves while listening, gentle pulse while speaking, red flash on error
  - **Three-level depth scale** — background panels, floating cards (soft shadow + gradient hairline border), and hero elements with an aurora bloom, applied consistently across both UIs
  - **Android — full-screen voice mode** — when listening or reading aloud, a glass overlay takes over: centered orb with live sound waves, the words being heard, and one big stop button
  - **Android — splash + first-run onboarding** — orb splash on launch, then a 3-page tour (meet the agent, real abilities, long-term memory note), shown once
  - **Android — glassy bubbles & cards** — user bubbles with a real shadow, edge highlight and a tail; assistant answers on a soft glass panel; tool/plan/file/source cards float (entrance-spring, staggered) with a glowing plan progress bar
  - **Android — springy micro-interactions** — bouncy press on buttons/chips, gradient shimmer on the status text, sliding thinking-mode chip, header shadow on scroll, composer glow on focus, gentle 3D tilt on the orb and feature cards, glass dialogs, carded Settings with accent switches
  - **Windows — living orb + splash** — layered orb with halo and orbit ring in the header and welcome screen, plus a lightweight orb splash on startup
  - **Windows — depth in the chat** — two-layer gradient user bubble with a light edge, aurora-edged assistant panel, pill tool rows with an animated braille spinner, rounded-corner framed code blocks (╭╮╰╯)
  - **Windows — glassy buttons & dialogs** — gradient buttons with hover/press states, dialogs with a shadow frame and gradient title bar, themed slim scrollbar
  - **Performance** — no heavy blur, no new dependencies; the Windows header wash is a cached tile (low CPU); animations are spring/tween and stay at 60 fps on mid-range phones

- **Smarter, safer chat (v9.3)**
  - **Camera capture** — shoot a photo straight from the attach menu (OCR and processing stay on-device)
  - **Confirm before clearing** the chat — the delete button no longer wipes a conversation in one tap
  - **Smart auto-scroll** — reading an earlier message while the agent streams no longer yanks you to the bottom
  - **Offline awareness** — a clear "no internet" reply instead of a cryptic provider error
  - **Resilient page reading** — when the web-extraction service fails, `web_fetch` now falls back to reading the page directly (HTML stripped to text)
  - **Leaner memory & history** — chat images are decoded at a sane size, history loads capped, and the context budget is safer for very long conversations
  - **Code files open properly** — `.py`, `.kt`, `.js`… deliver cards now open/share as text instead of failing
  - **Real version in Settings** (read from the package, no more stale labels) and fresh time-aware greetings + new suggestion chips

- **New brand: آورا (Aura)** — new name, new aurora-gradient adaptive launcher icon (with Android 13+ themed-icon support), gradient wordmark in the header
- **UI polish** — animated aurora sweep line under the header while the agent works, gradient user bubbles, three staggered bouncing thinking dots, animated gradient progress bar on plan cards, gradient-bordered feature cards and composer (glows while typing/working), personalized composer placeholder

- **Hardened AI client (per the provider's integration spec)** — up to 3 retries with exponential backoff (2s→4s, capped 5s) honoring `Retry-After`; daily-quota 429s are detected and reported with the 00:00 UTC reset time instead of pointless retries; `max_tokens` 8192; history is trimmed to a safe budget so long chats never overflow the provider's 32k-token context window
- **Resilient web search** — Keenable first, automatic fallback to the keyless FreeSerp global index when it fails or returns nothing
- **Company reputation tool** — `company_reviews`: star rating, review count and profile link for any company/domain (Trustburn, keyless)
- **Thinking toggle** — «فکر عمیق» (deep thinking: native reasoning streamed live, research nudge, answer verification) vs «پاسخ سریع» (fast mode: the plain API answer with minimal reasoning effort, no extra passes). One-tap chip above the composer + a switch in Settings
- **A real agent loop** — the model plans, calls tools, reads results and continues until the task is done (up to 16 rounds). In thinking mode, factual answers are verified by a strict second pass and sent back for completion if they are incomplete
- **Live task plans** — for multi-step work the agent shows a plan checklist in the chat and ticks steps off as it goes (`update_plan`)
- **Two-way voice**
  - Mic button: dictate your message with live on-device transcription (Persian)
  - Answers can be read aloud (TTS): per-message speaker button, an auto-speak switch in Settings, and a `speak` tool the agent can use itself
- **Aurora UI** — a deep-space dark theme and a cool porcelain light theme (light/dark/system + quick toggle in the header), drifting ambient aurora orbs, glassy header, rotating-ring avatar, gradient headline, live streaming with reasoning preview, plan cards, icon suggestion chips, scroll-to-bottom button, haptics, and proper markdown + code-block rendering
- **Writes, runs and debugs real Python on the phone** — Chaquopy (Python 3): the agent writes code to a file, executes it on-device, reads the traceback, fixes and re-runs until it works — then delivers the file in the chat with open/share actions
- **Phone control tools** — alarm & countdown timer, calendar events, flashlight, vibration, clipboard read/write, network status, open links, share text, dialer, pre-filled SMS & email drafts, maps search/navigation
- **Live data, keyless** — weather for any city (wttr.in), currency rates & conversion (open.er-api.com), Wikipedia summaries (fa/en), QR code generation (goqr.me)
- **Chat export** — share the whole conversation as a text file from Settings
- **File & image processing on-device** — attach an image (OCR via ML Kit, dominant colors, dimensions) or a document (PDF text via PDFBox, source-code/text files, CSV structure); attachments land in the workspace where the agent can re-read them anytime
- **An agent with an identity** — a name (default «جیبی», changeable in Settings), a warm personality, and a long-term memory: durable facts about the user are saved via tools, injected into every session, and viewable/deletable in Settings
- **Research tools** — `web_search` / `web_fetch` / `web_research` (searches wide AND reads the top pages) via Keenable's keyless public tier; answers cite real sources as tappable chips
- **Image generation** — `generate_image` via Pollinations (keyless), shown right in the chat
- **Device info** — battery (charge, temperature, voltage, health), model, Android version, RAM, storage, current time
- **Provider config is internal** (not shown in the app UI): any OpenAI-compatible endpoint, set in `AiConfig` — the default provider is free and keyless, with an automatic fallback
- Builds are arm64-v8a only (the Python runtime ships per-ABI)

## Windows edition (v9.4.0) — a living 3D glass UI

- Same agent on Windows 7–11: tkinter UI, pure standard library, `Aura-Portable` single-file EXE or NSIS installer
- **A real desktop look, not a toy** — deep-space dark "Aurora" theme with a live animated header: the aurora gradient (cyan→indigo→violet) washes across the title bar while a segmented rotating-ring avatar spins beside the agent name and live status
- **Live streaming answers** — replies arrive token-by-token (SSE) with a «— فرایند فکر —» reasoning preview, just like the Android app; a stop button replaces Send mid-generation and interrupted answers keep their partial text
- **Markdown rendering** — headings, bold/italic, inline code, language-labeled code blocks, clickable links, bullets, numbered lists, quotes and horizontal rules
- **Live tool activity** — every tool call appears in the chat as a row (⏳ running → ✓ done, in Persian) between the streamed narration and the final answer
- **Empty-state welcome screen** — time-aware Persian greeting, animated avatar ring and 6 one-tap suggestion chips
- **Conversation management** — saved history replays on startup, new-chat confirm, plain-text export, rename the agent from the toolbar
- **Long-term memory dialog** — view and delete saved facts; dark-themed dialogs everywhere
- **Composer** — multi-line input (Enter sends, Shift+Enter newline), attach a text/code file or paste from clipboard, hover states
- **Right-click menu in the chat** — copy selection / copy all / clear conversation
- **DPI-aware + font fallback** — crisp on high-DPI displays; Segoe UI on Win8+, Tahoma on Windows 7
- **Automatic fallback provider + retries** — if the primary AI service is down or capped, the fallback takes over
- **Keyless tools**: live weather, currency rates & conversion, Wikipedia summaries (alongside web search/fetch, image generation, on-PC Python execution, file read/write and long-term memory)

## Architecture

- **Kotlin** + Jetpack Compose — native Android API access, no bridge tax
- `AiClient` — OpenAI-compatible Chat Completions client with SSE streaming (content + reasoning), retry/backoff, pacing and provider fallback
- `ToolExecutor` — 38 tool implementations; `AgentViewModel` — the agent loop, thinking/fast modes, verification pass and live plan state
- `Voice` — on-device TTS + speech recognition; `Processing` — OCR/PDF/text extraction; `MemoryStore` — long-term memory

## Honest limits

- The agent can only do what Android lets the app do — permissions are the ceiling
- Voice features depend on the device having a TTS engine / recognizer (Google services); otherwise they degrade gracefully
- The default free provider may refuse some IPs/prompts; if it does, point `AiConfig` to another OpenAI-compatible provider
- Release APKs are signed with a CI-generated keystore: uninstall before reinstalling a newer build

## Build

Open in Android Studio, or push a `v*` tag — GitHub Actions builds the release APK and attaches it to the Release.
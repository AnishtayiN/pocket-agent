# NOTICE — attribution and licensing

Pocket Agent (Aura) is originally MIT-licensed (see `LICENSE`, © 2026
AnishtayiN).

Since v9.14.0 this repository also contains code ported from
**Vega-Agent** — https://github.com/Vegxz/Vega-Agent — which is licensed
under the **GNU Affero General Public License v3.0** (see
`LICENSE-AGPL-3.0.txt`). The ported/derived portions include:

- `app/src/main/java/com/anishtayin/pocketagent/vega/` — the Vega rendering
  engine (Theme, Ui, Icons, MarkdownRenderer, FormulaTypography,
  StreamReveal, Diff, Sheet, MessagePanel, JavaText, NetworkPolicy), adapted
  to Pocket Agent's Compose shell.
- `app/src/main/java/com/anishtayin/pocketagent/KeyRouter.kt` — the Key
  Router (multi-key rotation), adapted from Vega-Agent.
- `windows_electron/renderer/safe-markdown.mjs` — the LaTeX→Unicode math
  converter (`latexToUnicode`) and math rendering hooks, ported from
  Vega-Agent's MarkdownRenderer.
- `windows_electron/renderer/style.css` — the "Vega" monochrome design
  layer (v9.14.0 section), derived from Vega-Agent's design system.
- Bundled fonts in `app/src/main/assets/fonts/`, `app/src/main/res/font/`
  and `windows_electron/renderer/fonts/`: Vazirmatn, JetBrains Mono and
  Latin Modern Math — all under the SIL Open Font License 1.1 / GUST Font
  License; license texts are in `app/src/main/assets/licenses/`.

Because AGPL-3.0 code is combined with the rest of the app, **the combined
work as a whole is distributed under AGPL-3.0**. The original MIT code
remains MIT for anyone who wants to use it separately, but binaries and
distributions built from this repository (APK, EXE) must comply with
AGPL-3.0, including its source-availability requirement (section 13).

Vega-Agent is © its authors; all credit for the design system, rendering
engine, formula typography, stream reveal, diff cards, Key Router and
network policy belongs to them.
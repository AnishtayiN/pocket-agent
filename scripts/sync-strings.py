#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Generate canonical reference files from the shared Persian strings.

Reads windows_electron/strings/fa.json — the single source of truth for
Persian strings verified identical in at least two runtimes — and writes:

  - app/src/main/java/com/anishtayin/pocketagent/SharedStrings.kt
  - legacy/strings_fa.py

Both outputs are GENERATED canonical references, NOT live rewires:
Android's live label table stays in ToolExecutor.label() (Tools.kt) and
legacy Python's live table stays in TOOL_LABELS (pocket_agent.py). Only
the Electron JS runtime reads fa.json at runtime (Node loader + bootstrap
IPC). Do not edit the generated files by hand; edit fa.json and re-run
this script.

The script is idempotent: running it twice produces byte-identical
output (no timestamps; keys are emitted in fa.json order, which is
alphabetical; formatting is fixed). Stdlib only.

Usage:
  python3 scripts/sync-strings.py [--fa-json PATH]
                                  [--kotlin-out PATH] [--python-out PATH]
"""
import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_FA_JSON = ROOT / "windows_electron" / "strings" / "fa.json"
DEFAULT_KOTLIN_OUT = (
    ROOT / "app" / "src" / "main" / "java" / "com" / "anishtayin"
    / "pocketagent" / "SharedStrings.kt"
)
DEFAULT_PYTHON_OUT = ROOT / "legacy" / "strings_fa.py"

# Android wording divergences, verified against
# ToolExecutor.label() (app/src/main/java/com/anishtayin/pocketagent/Tools.kt:887+).
# These are deliberately NOT unified with fa.json: the live Android table
# stays as it is, and this list documents the gap instead of hiding it.
ANDROID_DIVERGENCES = {
    "web_search": "جستجو در وب",
    "web_fetch": "خواندن صفحه وب",
    "generate_image": "ساخت عکس",
    "write_file": "نوشتن فایل",
    "run_python": "اجرای پایتون",
}

HEADER = "GENERATED — do not edit by hand; run scripts/sync-strings.py"


def kotlin_escape(value):
    """Escape a string for a Kotlin double-quoted literal."""
    return (
        value.replace("\\", "\\\\")
        .replace('"', '\\"')
        .replace("$", "\\$")
        .replace("\n", "\\n")
    )


def json_literal(value):
    """A double-quoted JSON literal (also valid as a Python string)."""
    return json.dumps(value, ensure_ascii=False)


def render_kotlin(data):
    labels = data["toolLabels"]
    lines = [
        "package com.anishtayin.pocketagent",
        "",
        "// " + HEADER,
        "//",
        "// Canonical reference snapshot of the Persian strings shared by at least",
        "// two runtimes (Electron JS + legacy Python + Android Kotlin), taken from",
        "// windows_electron/strings/fa.json. This file is NOT wired into any live",
        "// code: the live Android label table is ToolExecutor.label() (Tools.kt),",
        "// whose wording differs from this file for the tools listed below — those",
        "// divergences are deliberate and documented, never silently unified.",
        "//",
        "// Android divergences (ToolExecutor.label() wording vs. fa.json):",
    ]
    for key in sorted(ANDROID_DIVERGENCES):
        lines.append(
            '//   %s: live Android "%s" — fa.json "%s"'
            % (key, ANDROID_DIVERGENCES[key], labels[key])
        )
    lines += [
        "// The remaining shared labels (read_file, get_weather, get_exchange_rate,",
        "// wikipedia_summary) are worded identically in ToolExecutor.label().",
        "// Android-only tools (~28: get_battery_info, set_timer, speak, …) have no",
        "// fa.json entry at all — they exist only in ToolExecutor.label().",
        "//",
        "// «در حال پاسخ دادن…» is intentionally absent: it exists only in Kotlin",
        "// (AgentViewModel.kt:455), so it is not a shared string.",
        "",
        "/** Shared Persian strings — generated reference; see the header above. */",
        "object SharedStrings {",
        "    val toolLabels: Map<String, String> = mapOf(",
    ]
    items = sorted(labels.items())
    for i, (key, value) in enumerate(items):
        comma = "," if i < len(items) - 1 else ""
        lines.append('        "%s" to "%s"%s' % (key, kotlin_escape(value), comma))
    lines += [
        "    )",
        "",
        '    const val APP_NAME: String = "%s"' % kotlin_escape(data["app"]["name"]),
        "",
        '    const val STATUS_THINKING: String = "%s"'
        % kotlin_escape(data["status"]["thinking"]),
        "}",
        "",
    ]
    return "\n".join(lines)


def render_python(data):
    labels = data["toolLabels"]
    lines = [
        "# -*- coding: utf-8 -*-",
        "# " + HEADER,
        "#",
        "# Canonical reference snapshot of the Persian strings shared by at least",
        "# two runtimes (Electron JS + legacy Python + Android Kotlin), taken from",
        "# windows_electron/strings/fa.json. This file is NOT wired into any live",
        "# code: the live legacy table is TOOL_LABELS in pocket_agent.py, which",
        "# stays frozen. Only the Electron JS runtime reads fa.json at runtime.",
        "#",
        "# Android divergences (ToolExecutor.label() wording vs. fa.json) —",
        "# deliberately NOT unified; the live Android table stays as it is:",
    ]
    for key in sorted(ANDROID_DIVERGENCES):
        lines.append(
            '#   %s: live Android %s — fa.json %s'
            % (key, json_literal(ANDROID_DIVERGENCES[key]), json_literal(labels[key]))
        )
    lines += [
        "#",
        "# «در حال پاسخ دادن…» is intentionally absent: it exists only in Kotlin",
        "# (AgentViewModel.kt:455), so it is not a shared string.",
        "",
        "STRINGS_FA = {",
        '    "toolLabels": {',
    ]
    items = sorted(labels.items())
    for i, (key, value) in enumerate(items):
        comma = "," if i < len(items) - 1 else ""
        lines.append(
            "        %s: %s%s" % (json_literal(key), json_literal(value), comma)
        )
    lines += [
        "    },",
        '    "app": {"name": %s},' % json_literal(data["app"]["name"]),
        '    "status": {"thinking": %s},' % json_literal(data["status"]["thinking"]),
        "}",
        "",
    ]
    return "\n".join(lines)


def main(argv=None):
    parser = argparse.ArgumentParser(
        description="Generate SharedStrings.kt and strings_fa.py from fa.json."
    )
    parser.add_argument("--fa-json", default=str(DEFAULT_FA_JSON))
    parser.add_argument("--kotlin-out", default=str(DEFAULT_KOTLIN_OUT))
    parser.add_argument("--python-out", default=str(DEFAULT_PYTHON_OUT))
    args = parser.parse_args(argv)

    fa_path = Path(args.fa_json)
    try:
        data = json.loads(fa_path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        print("strings file not found: %s" % fa_path, file=sys.stderr)
        return 1
    for section in ("toolLabels", "app", "status"):
        if section not in data:
            print("fa.json is missing section: %s" % section, file=sys.stderr)
            return 1

    kotlin_path = Path(args.kotlin_out)
    python_path = Path(args.python_out)
    kotlin_path.parent.mkdir(parents=True, exist_ok=True)
    python_path.parent.mkdir(parents=True, exist_ok=True)
    kotlin_path.write_text(render_kotlin(data), encoding="utf-8")
    python_path.write_text(render_python(data), encoding="utf-8")
    print("wrote %s" % kotlin_path)
    print("wrote %s" % python_path)
    return 0


if __name__ == "__main__":
    sys.exit(main())

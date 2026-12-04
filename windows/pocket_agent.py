# -*- coding: utf-8 -*-
"""
Aura for Windows — آورا (نسخه ویندوز)

A desktop edition of Aura (AnishtayiN/pocket-agent) for Windows 7 through 11.
Pure Python standard library (tkinter UI), so the frozen .exe has no
third-party runtime dependencies.

v9.3 — the UI is a full "Aurora" revamp matching the Android app:
  - deep-space dark theme with the cyan→indigo→violet aurora accents
  - animated gradient header with a rotating aurora avatar ring
  - live STREAMING answers (SSE) rendered token-by-token
  - rich chat rendering: markdown headings/bold/italic, bullet & numbered
    lists, inline code, dark code blocks with language labels, clickable
    links, tool-activity rows with live done-state
  - welcome screen with one-tap suggestion chips
  - themed dialogs: memory manager, rename, about; chat export; clipboard
    insert; stop button; DPI-aware crisp rendering

Brain: Pollinations text API (keyless, OpenAI-compatible, reasoning model)
with an automatic keyless fallback provider. Tools (executed locally,
driven by a fenced-JSON protocol so any chat model can use them):
  web_search / web_fetch (Keenable public), generate_image (Pollinations),
  run_python (self-subprocess), read_file / write_file (workspace),
  remember (long-term memory), get_time, get_weather, get_exchange_rate,
  wikipedia_summary.

Data lives in %APPDATA%\\Aura (settings, memory, history, workspace).
"""

import json
import math
import os
import queue
import re
import subprocess
import sys
import threading
import time
import urllib.parse
import urllib.request
import webbrowser
from datetime import datetime

# tkinter at module level (stdlib, always present on Windows) so the
# AuraButton widget class can subclass tk.Canvas at import time. Guarded so
# the pure-backend --run-code mode still loads if tkinter is unavailable.
try:
    import tkinter as tk
    import tkinter.ttk as ttk
except Exception:  # pragma: no cover
    tk = None
    ttk = None

APP_NAME = "Aura"
APP_VERSION = "9.4.0"
POLLINATIONS_CHAT = "https://text.pollinations.ai/openai"
POLLINATIONS_MODEL = "openai"
FALLBACK_CHAT = "https://api.apisfreellm.com/v1"
FALLBACK_MODEL = "free-ai"
KEENABLE_SEARCH = "https://api.keenable.ai/v1/search/public"
KEENABLE_FETCH = "https://api.keenable.ai/v1/fetch/public"
MAX_TOOL_ROUNDS = 8
HTTP_TIMEOUT = 120


# --------------------------------------------------------------------------
# Self-subprocess code runner:  Aura.exe --run-code file.py file.out
# --------------------------------------------------------------------------

def run_code_mode(code_path, out_path):
    import io
    import traceback

    buffer = io.StringIO()
    old_out, old_err = sys.stdout, sys.stderr
    sys.stdout = buffer
    sys.stderr = buffer
    code = 0
    try:
        with io.open(code_path, "r", encoding="utf-8") as f:
            source = f.read()
        globals_dict = {"__name__": "__main__", "__file__": code_path}
        exec(compile(source, code_path, "exec"), globals_dict)
    except BaseException:
        traceback.print_exc()
        code = 1
    finally:
        sys.stdout = old_out
        sys.stderr = old_err
    with io.open(out_path, "w", encoding="utf-8") as f:
        f.write(buffer.getvalue())
    return code


# --------------------------------------------------------------------------
# Storage
# --------------------------------------------------------------------------

def data_dir():
    base = os.environ.get("APPDATA") or os.path.expanduser("~")
    path = os.path.join(base, APP_NAME)
    if not os.path.isdir(path):
        os.makedirs(path)
    return path


def workspace_dir():
    path = os.path.join(data_dir(), "workspace")
    if not os.path.isdir(path):
        os.makedirs(path)
    return path


def load_json(name, default):
    try:
        with open(os.path.join(data_dir(), name), "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return default


def save_json(name, value):
    try:
        with open(os.path.join(data_dir(), name), "w", encoding="utf-8") as f:
            json.dump(value, f, ensure_ascii=False, indent=1)
    except Exception:
        pass


# --------------------------------------------------------------------------
# HTTP helpers
# --------------------------------------------------------------------------

def http_json(url, payload, timeout=HTTP_TIMEOUT):
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        headers={
            "Content-Type": "application/json",
            "User-Agent": "Aura-Windows/%s" % APP_VERSION,
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8", "replace"))


def http_get_bytes(url, timeout=120):
    req = urllib.request.Request(
        url, headers={"User-Agent": "Aura-Windows/%s" % APP_VERSION}
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


# --------------------------------------------------------------------------
# Tools
# --------------------------------------------------------------------------

def tool_web_search(args):
    query = (args.get("query") or "").strip()
    if not query:
        return "خطا: query خالی است"
    result = http_json(KEENABLE_SEARCH, {"query": query, "max_results": 6})
    items = result.get("results") or result.get("data") or []
    if not items:
        return "نتیجه‌ای پیدا نشد."
    lines = []
    for i, item in enumerate(items[:6], 1):
        title = item.get("title") or ""
        url = item.get("url") or ""
        snippet = (item.get("snippet") or item.get("content") or "")[:400]
        date = item.get("published_date") or item.get("date") or ""
        lines.append("%d. %s\n%s\n%s %s" % (i, title, url, snippet, date))
    return "\n\n".join(lines)[:9000]


def tool_web_fetch(args):
    url = (args.get("url") or "").strip()
    if not url:
        return "خطا: url خالی است"
    result = http_json(KEENABLE_FETCH, {"urls": [url]})
    pages = result.get("results") or result.get("data") or []
    if pages:
        content = pages[0].get("content") or pages[0].get("text") or ""
        if content:
            return content[:12000]
    return "محتوای صفحه خوانده نشد."


def tool_generate_image(args):
    prompt = (args.get("prompt") or "").strip()
    if not prompt:
        return "خطا: prompt خالی است"
    url = (
        "https://image.pollinations.ai/prompt/"
        + urllib.parse.quote(prompt)
        + "?width=1024&height=1024&nologo=true"
    )
    raw = http_get_bytes(url, timeout=180)
    folder = os.path.join(workspace_dir(), "images")
    if not os.path.isdir(folder):
        os.makedirs(folder)
    path = os.path.join(folder, "img_%d.png" % int(time.time()))
    with open(path, "wb") as f:
        f.write(raw)
    try:
        os.startfile(path)  # noqa: S606 - open the image for the user
    except Exception:
        pass
    return "تصویر ساخته و باز شد: %s" % path


def tool_run_python(args):
    code = args.get("code") or ""
    if not code.strip():
        return "خطا: code خالی است"
    folder = workspace_dir()
    stamp = int(time.time() * 1000)
    code_path = os.path.join(folder, "run_%d.py" % stamp)
    out_path = code_path + ".out"
    with open(code_path, "w", encoding="utf-8") as f:
        f.write(code)
    if getattr(sys, "frozen", False):
        cmd = [sys.executable, "--run-code", code_path, out_path]
    else:
        cmd = [sys.executable, os.path.abspath(__file__),
               "--run-code", code_path, out_path]
    try:
        proc = subprocess.run(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            timeout=30,
            cwd=folder,
        )
        rc = proc.returncode
    except subprocess.TimeoutExpired:
        return "خطا: اجرای کد بیش از ۳۰ ثانیه طول کشید و متوقف شد."
    except Exception as exc:
        return "خطا در اجرا: %s" % exc
    output = ""
    try:
        with open(out_path, "r", encoding="utf-8") as f:
            output = f.read()
    except Exception:
        pass
    output = output.strip()
    if len(output) > 6000:
        output = output[:6000] + "\n…(بریده شد)"
    if not output:
        output = "(بدون خروجی) — کد با موفقیت اجرا شد" if rc == 0 else "(بدون خروجی)"
    return "خروجی اجرا (کد بازگشت %d):\n%s" % (rc, output)


def tool_write_file(args):
    name = os.path.basename((args.get("name") or "").strip())
    content = args.get("content")
    if not name or content is None:
        return "خطا: name یا content خالی است"
    path = os.path.join(workspace_dir(), name)
    with open(path, "w", encoding="utf-8") as f:
        f.write(content)
    return "فایل ذخیره شد: %s (%d نویسه)" % (path, len(content))


def tool_read_file(args):
    name = os.path.basename((args.get("name") or "").strip())
    if not name:
        return "خطا: name خالی است"
    path = os.path.join(workspace_dir(), name)
    try:
        with open(path, "r", encoding="utf-8") as f:
            return f.read()[:12000]
    except Exception as exc:
        return "خطا در خواندن فایل: %s" % exc


def tool_get_weather(args):
    city = (args.get("city") or "").strip()
    if not city:
        return "خطا: city خالی است"
    q = urllib.parse.quote(city)
    req = urllib.request.Request(
        "https://wttr.in/%s?format=j1" % q,
        headers={"User-Agent": "Aura-Windows/%s" % APP_VERSION})
    with urllib.request.urlopen(req, timeout=60) as resp:
        root = json.loads(resp.read().decode("utf-8", "replace"))
    cur = (root.get("current_condition") or [{}])[0]
    desc = ""
    if cur.get("lang_fa"):
        desc = cur["lang_fa"][0].get("value") or ""
    if not desc:
        wd = cur.get("weatherDesc") or [{}]
        desc = wd[0].get("value") or ""
    today = (root.get("weather") or [{}])[0]
    return ("آب‌وهوای %s:\nوضعیت: %s\nدما: %s°C (حس واقعی %s°C)\nرطوبت: %s%%\nباد: %s کیلومتر/ساعت\nامروز: کمینه %s و بیشینه %s درجه"
            % (city, desc, cur.get("temp_C"), cur.get("FeelsLikeC"),
               cur.get("humidity"), cur.get("windspeedKmph"),
               today.get("mintempC"), today.get("maxtempC")))


def tool_exchange_rate(args):
    amount = args.get("amount") or 1
    src = (args.get("from") or "").strip().upper()
    dst = (args.get("to") or "").strip().upper()
    if not src or not dst:
        return "خطا: from و to لازم است"
    req = urllib.request.Request(
        "https://open.er-api.com/v6/latest/%s" % src,
        headers={"User-Agent": "Aura-Windows/%s" % APP_VERSION})
    with urllib.request.urlopen(req, timeout=60) as resp:
        root = json.loads(resp.read().decode("utf-8", "replace"))
    if root.get("result") != "success":
        return "ارز «%s» شناخته نشد (کد سه‌حرفی مثل USD بده)" % src
    rates = root.get("rates") or {}
    if dst not in rates:
        return "ارز «%s» در فهرست نرخ‌ها نیست" % dst
    rate = rates[dst]
    return "نرخ زنده: هر 1 %s = %s %s\nتبدیل: %s %s = %s %s" % (
        src, rate, dst, amount, src, float(amount) * float(rate), dst)


def tool_wikipedia(args):
    title = (args.get("title") or "").strip()
    lang = (args.get("lang") or "fa").strip() or "fa"
    if not title:
        return "خطا: title خالی است"
    q = urllib.parse.quote(title.replace(" ", "_"))
    req = urllib.request.Request(
        "https://%s.wikipedia.org/api/rest_v1/page/summary/%s" % (lang, q),
        headers={"User-Agent": "Aura-Windows/%s" % APP_VERSION})
    with urllib.request.urlopen(req, timeout=60) as resp:
        root = json.loads(resp.read().decode("utf-8", "replace"))
    extract = (root.get("extract") or "").strip()
    if not extract:
        return "خلاصه‌ای برای «%s» پیدا نشد" % title
    return ("%s\n%s" % (root.get("title") or title, extract))[:6000]


TOOLS = {
    "web_search": tool_web_search,
    "web_fetch": tool_web_fetch,
    "generate_image": tool_generate_image,
    "run_python": tool_run_python,
    "write_file": tool_write_file,
    "read_file": tool_read_file,
    "get_weather": tool_get_weather,
    "get_exchange_rate": tool_exchange_rate,
    "wikipedia_summary": tool_wikipedia,
}

TOOL_LABELS = {
    "web_search": "جستجوی وب",
    "web_fetch": "خواندن صفحه",
    "generate_image": "ساخت تصویر",
    "run_python": "اجرای کد پایتون",
    "write_file": "ذخیره فایل",
    "read_file": "خواندن فایل",
    "get_weather": "آب‌وهوا",
    "get_exchange_rate": "نرخ ارز",
    "wikipedia_summary": "ویکی‌پدیا",
    "remember": "ذخیره در حافظه",
    "get_time": "ساعت",
}

TOOL_BLOCK_RE = re.compile(r"```tool\s*(\{.*?\})\s*```", re.DOTALL)


def system_prompt(agent_name, memory_facts):
    memory_text = "\n".join("- " + fact for fact in memory_facts) or "(خالی)"
    return (
        "تو «%s» هستی، یک ایجنت هوشمند فارسی‌زبان روی ویندوز کاربر. "
        "دقیق، کامل و صادق جواب بده؛ اگر چیزی را نمی‌دانی، از ابزارها استفاده کن "
        "و هرگز اطلاعات ساختگی (عدد، تاریخ، لینک) نساز.\n\n"
        "حافظه بلندمدت تو درباره کاربر:\n%s\n\n"
        "ابزارها: برای استفاده از ابزار، پاسخ را فقط با یک بلوک به این شکل بده "
        "و هیچ متن دیگری ننویس:\n"
        "```tool\n{\"name\": \"web_search\", \"args\": {\"query\": \"...\"}}\n```\n"
        "ابزارهای موجود:\n"
        "- web_search {query}: جستجوی وب (برای هر سؤال واقعی/خبری حتماً استفاده کن)\n"
        "- web_fetch {url}: خواندن کامل یک صفحه وب\n"
        "- generate_image {prompt}: ساخت تصویر از توضیح انگلیسی\n"
        "- run_python {code}: اجرای کد پایتون روی همین کامپیوتر و گرفتن خروجی؛ "
        "برای کدنویسی: کد را اجرا کن، اگر خطا داد اصلاح و دوباره اجرا کن\n"
        "- write_file {name, content}: ذخیره فایل در پوشه کاری\n"
        "- read_file {name}: خواندن فایل از پوشه کاری\n"
        "- get_weather {city}: آب‌وهوای زنده یک شهر (اسم انگلیسی بده)\n"
        "- get_exchange_rate {amount, from, to}: نرخ زنده ارز و تبدیل پول\n"
        "- wikipedia_summary {title, lang}: خلاصه دانشنامه‌ای ویکی‌پدیا\n"
        "- remember {fact}: ذخیره یک واقعیت در حافظه بلندمدت\n"
        "- get_time {}: تاریخ و ساعت فعلی\n"
        "بعد از دیدن نتیجه ابزار، یا ابزار بعدی را صدا بزن یا پاسخ نهایی کامل را بنویس."
        % (agent_name, memory_text)
    )


# --------------------------------------------------------------------------
# Agent loop (streaming + fallback + stop)
# --------------------------------------------------------------------------

class Agent(object):
    def __init__(self, settings, memory):
        self.settings = settings
        self.memory = memory

    def chat_stream(self, messages, on_event, should_stop=None):
        """Streaming completion (SSE): primary provider first, then the
        keyless fallback; partial output is kept if a stream dies mid-way
        (mirrors the Android app). Returns (content, reasoning)."""
        providers = [
            (POLLINATIONS_CHAT, {"model": POLLINATIONS_MODEL, "messages": messages}),
            (FALLBACK_CHAT, {"model": FALLBACK_MODEL, "messages": messages,
                             "reasoning": True}),
        ]
        last_err = None
        for url, payload in providers:
            body = dict(payload)
            body["stream"] = True
            content_parts = []
            reason_parts = []
            try:
                req = urllib.request.Request(
                    url,
                    data=json.dumps(body).encode("utf-8"),
                    headers={
                        "Content-Type": "application/json",
                        "User-Agent": "Aura-Windows/%s" % APP_VERSION,
                    },
                    method="POST",
                )
                with urllib.request.urlopen(req, timeout=HTTP_TIMEOUT) as resp:
                    for raw in resp:
                        if should_stop is not None and should_stop():
                            break
                        line = raw.decode("utf-8", "replace").strip()
                        if not line.startswith("data:"):
                            continue
                        data = line[5:].strip()
                        if not data:
                            continue
                        if data == "[DONE]":
                            break
                        try:
                            chunk = json.loads(data)
                        except Exception:
                            continue
                        if chunk.get("error"):
                            err = chunk["error"]
                            msg = err.get("message") if isinstance(err, dict) else str(err)
                            raise RuntimeError(msg or "خطای سرویس")
                        choices = chunk.get("choices") or []
                        if not choices:
                            continue
                        delta = choices[0].get("delta") or {}
                        r = delta.get("reasoning") or delta.get("reasoning_content") or ""
                        c = delta.get("content") or ""
                        if r:
                            reason_parts.append(r)
                            on_event("reason", r)
                        if c:
                            content_parts.append(c)
                            on_event("delta", c)
                got_any = bool(content_parts) or bool(reason_parts)
                if got_any or (should_stop is not None and should_stop()):
                    return "".join(content_parts), "".join(reason_parts)
                last_err = RuntimeError("پاسخ خالی از سرویس")
            except Exception as exc:
                if content_parts or reason_parts:
                    # stream died mid-answer: keep what arrived
                    return "".join(content_parts), "".join(reason_parts)
                last_err = exc
                time.sleep(1.5)
        # last resort: plain (non-streaming) requests, one attempt each
        for url, payload in providers:
            try:
                result = http_json(url, payload)
                choice = (result.get("choices") or [{}])[0]
                message = choice.get("message") or {}
                return (message.get("content") or ""), (message.get("reasoning") or "")
            except Exception as exc:
                last_err = exc
        raise RuntimeError("سرویس هوش مصنوعی پاسخ نداد: %s" % last_err)

    def run(self, history, on_event, should_stop=None):
        """history: list of {role, content} without system. Streams deltas and
        tool activity through on_event(kind, payload); when should_stop()
        turns True the loop stops cleanly. Returns (answer, reasoning, stopped)."""
        agent_name = self.settings.get("agent_name") or "آورا"
        messages = [{"role": "system",
                     "content": system_prompt(agent_name, self.memory)}]
        messages += history
        reasoning_all = []
        content = ""
        for _round in range(MAX_TOOL_ROUNDS):
            if should_stop is not None and should_stop():
                stopped = "⏹ متوقف شد."
                if content.strip():
                    stopped += "\n" + content.strip()
                return stopped, "\n".join(reasoning_all).strip(), True
            content, reasoning = self.chat_stream(messages, on_event, should_stop)
            if reasoning:
                reasoning_all.append(reasoning)
            if should_stop is not None and should_stop():
                stopped = "⏹ متوقف شد."
                if content.strip():
                    stopped += "\n" + content.strip()
                return stopped, "\n".join(reasoning_all).strip(), True
            match = TOOL_BLOCK_RE.search(content or "")
            if not match:
                return content.strip(), "\n".join(reasoning_all).strip(), False
            try:
                call = json.loads(match.group(1))
                name = call.get("name") or ""
                args = call.get("args") or {}
            except Exception:
                return content.strip(), "\n".join(reasoning_all).strip(), False
            on_event("tool", name)
            result_text = self.execute_tool(name, args)
            on_event("tool_done", name)
            messages.append({"role": "assistant", "content": content})
            messages.append({
                "role": "user",
                "content": "نتیجه ابزار %s:\n%s" % (name, result_text),
            })
        return ("به سقف دفعات استفاده از ابزار رسیدم؛ "
                "همین‌جا جمع‌بندی می‌کنم: " + (content or "")), "\n".join(reasoning_all).strip(), False

    def execute_tool(self, name, args):
        if name == "remember":
            fact = (args.get("fact") or "").strip()
            if fact and fact not in self.memory:
                self.memory.append(fact)
                save_json("memory.json", self.memory)
            return "در حافظه ذخیره شد."
        if name == "get_time":
            return datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        func = TOOLS.get(name)
        if func is None:
            return "ابزار ناشناخته: %s" % name
        try:
            return func(args)
        except Exception as exc:
            return "خطای ابزار %s: %s" % (name, exc)


# ==========================================================================
# Aurora theme
# ==========================================================================

BG = "#070B14"        # deep space
PANEL = "#0E1424"     # cards / header
PANEL2 = "#121A2E"    # soft fill
INPUT_BG = "#0C1322"
HAIR = "#1D2740"      # hairline borders
TEXT = "#E7ECF6"
MUTED = "#93A0B8"
ACCENT1 = "#22D3EE"   # cyan
ACCENT2 = "#818CF8"   # indigo
ACCENT3 = "#C084FC"   # violet
USER_BUB = "#262152"  # user bubble
CODE_BG = "#0B1226"
CODE_FG = "#E2E8F0"
CODE_LANG = "#7DD3FC"
SUCCESS = "#34D399"
DANGER = "#F87171"
AMBER = "#F59E0B"
LINK = "#8FB3FF"

# v9.4 "depth" system: three elevation levels shared with the Android app.
# Level 1 = background panels, level 2 = floating cards/bubbles, level 3 =
# hero elements (the orb, send button, dialogs). Tk has no alpha, so depth
# is simulated with layered mixes toward the deep background.
SHADOW_DEEP = "#01030A"
PILL_BG = "#1C2A4A"                       # tool-row pill (level 2 chip)
PILL_DONE_BG = "#0C2324"                  # _mix(SUCCESS, BG, 0.88), precomputed
CARD_EDGE = "#2A3A5E"                     # top-edge highlight of panels
CODE_FRAME = "#3B4A6B"                    # code-block frame glyphs
BAR_ACCENT = ACCENT2                      # assistant panel accent bar
SPINNER_FRAMES = ("⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏")
WASH_W = 960                              # tileable header gradient strip
WASH_H = 64


def _rgb(hexcolor):
    hexcolor = hexcolor.lstrip("#")
    return tuple(int(hexcolor[i:i + 2], 16) for i in (0, 2, 4))


def _hex(rgb_tuple):
    return "#%02x%02x%02x" % rgb_tuple


def _mix(c1, c2, t):
    a, b = _rgb(c1), _rgb(c2)
    return _hex(tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3)))


AURORA_STOPS = (ACCENT1, ACCENT2, ACCENT3)


def aurora_color(pos):
    """Sample the cyan→indigo→violet gradient at pos in [0, 1)."""
    pos = pos % 1.0
    scaled = pos * 3.0
    idx = int(scaled)
    frac = scaled - idx
    return _mix(AURORA_STOPS[idx % 3], AURORA_STOPS[(idx + 1) % 3], frac)


def ui_font_family():
    """Segoe UI (with full Arabic glyphs) on Win8+, Tahoma on Windows 7."""
    try:
        v = sys.getwindowsversion()  # noqa: W4210 - Windows only build
        if getattr(v, "build", 0) >= 9200:
            return "Segoe UI"
    except Exception:
        pass
    return "Tahoma"


def enable_dpi_awareness():
    try:
        import ctypes
        try:
            ctypes.windll.shcore.SetProcessDpiAwareness(1)
        except Exception:
            ctypes.windll.user32.SetProcessDPIAware()
    except Exception:
        pass


SUGGESTIONS = [
    "هوای تهران الان چطوره؟",
    "قیمت دلار و یورو امروز چنده؟",
    "یه عکس از غروب دریا بساز",
    "اخبار امروز دنیا رو بگو",
    "یه اسکریپت پایتون بنویس که فایل‌های تکراری رو پیدا کنه",
    "خلاصه‌ای از تاریخ ایران باستان بگو",
]


# ==========================================================================
# The Aurora UI
# ==========================================================================

class AuraButton(tk.Canvas):
    """A pill-shaped gradient-glass button drawn on a Canvas.

    Implements the level-3 depth look: soft glow halo, lighter top edge,
    hover brightening and a 1px press-in. Provides a small configure()/cget()
    subset (text, bg, activebackground, command) so it can be swapped for a
    tk.Button without touching call sites."""

    def __init__(self, master, text="", command=None, bg=ACCENT2,
                 fg="#FFFFFF", font=None, width=92, height=34, glow=True):
        self._font = font or ("Segoe UI", 10, "bold")
        self._cmd = command
        self._base = bg
        self._press = _mix(bg, "#000000", 0.30)
        self._hover = _mix(bg, "#FFFFFF", 0.16)
        self._fg = fg
        self._text = text
        self._glow = glow
        self._w, self._h = width, height
        tk.Canvas.__init__(self, master, width=width, height=height,
                           bg=master.cget("bg") if hasattr(master, "cget") else BG,
                           highlightthickness=0, bd=0, cursor="hand2")
        r = height / 2.0
        pad = 5 if glow else 0
        # glow halo (level-3 light bloom)
        if glow:
            self._halo = self.create_oval(pad - 2, pad - 2, width - pad + 2,
                                          height - pad + 2, fill="",
                                          outline=_mix(bg, BG, 0.55), width=2)
        x0, y0, x1, y1 = pad, pad, width - pad, height - pad
        self._body = [
            self.create_oval(x0, y0, x0 + 2 * r, y1, fill=bg, outline=""),
            self.create_rectangle(x0 + r, y0, x1 - r, y1, fill=bg, outline=""),
            self.create_oval(x1 - 2 * r, y0, x1, y1, fill=bg, outline=""),
        ]
        # top-edge highlight (the "glass light line")
        self._edge = self.create_line(x0 + r, y0 + 2, x1 - r, y0 + 2,
                                      fill=_mix(bg, "#FFFFFF", 0.45))
        self._label = self.create_text(width / 2.0, height / 2.0 + 1,
                                       text=text, fill=fg, font=self._font)
        self.bind("<Enter>", self._on_enter, add="+")
        self.bind("<Leave>", self._on_leave, add="+")
        self.bind("<ButtonPress-1>", self._on_press, add="+")
        self.bind("<ButtonRelease-1>", self._on_release, add="+")

    # -- tk.Button-compatible subset -------------------------------------
    def configure(self, cnf=None, **kw):
        opts = dict(cnf or {})
        opts.update(kw)
        if "text" in opts:
            self._text = opts.pop("text")
            self.itemconfig(self._label, text=self._text)
        if "bg" in opts:
            self._set_fill(opts.pop("bg"))
        if "activebackground" in opts:
            self._press = opts.pop("activebackground")
        if "command" in opts:
            self._cmd = opts.pop("command")
        if "state" in opts:
            opts.pop("state")
        if opts:
            tk.Canvas.configure(self, **opts)

    def config(self, cnf=None, **kw):
        self.configure(cnf, **kw)

    def cget(self, key):
        if key == "text":
            return self._text
        if key == "bg":
            return self._base
        if key == "command":
            return self._cmd
        return tk.Canvas.cget(self, key)

    def invoke(self):
        if self._cmd:
            self._cmd()

    # -- internals --------------------------------------------------------
    def _set_fill(self, color):
        self._base = color
        self._press = _mix(color, "#000000", 0.30)
        self._hover = _mix(color, "#FFFFFF", 0.16)
        for item in self._body:
            self.itemconfig(item, fill=color)
        self.itemconfig(self._edge, fill=_mix(color, "#FFFFFF", 0.45))
        if hasattr(self, "_halo"):
            self.itemconfig(self._halo, outline=_mix(color, BG, 0.55))

    def _shift(self, dy):
        for item in self._body + [self._edge, self._label]:
            self.move(item, 0, dy)

    def _on_enter(self, _e):
        for item in self._body:
            self.itemconfig(item, fill=self._hover)

    def _on_leave(self, _e):
        for item in self._body:
            self.itemconfig(item, fill=self._base)
        self._shift(0)

    def _on_press(self, _e):
        self._shift(1)
        for item in self._body:
            self.itemconfig(item, fill=self._press)

    def _on_release(self, _e):
        self._shift(-1)
        for item in self._body:
            self.itemconfig(item, fill=self._hover)
        if self._cmd:
            self._cmd()


def _wash_tile():
    """Build the tileable aurora header strip once: a horizontally seamless
    gradient (mirrored triangle wave) with a vertical depth ramp — darker at
    the top, a soft light line at the bottom. Baked once into a PhotoImage so
    the per-tick cost is just moving 3 canvas items instead of recoloring
    ~120 line items (the v9.3 approach)."""
    n = WASH_W
    col_colors = []
    for x in range(n):
        u = 1.0 - abs((x / float(n)) * 2.0 - 1.0)     # 0→1→0, tileable
        base = _mix(BG, aurora_color(u), 0.20)
        top = _mix(base, SHADOW_DEEP, 0.42)
        bot = _mix(base, CARD_EDGE, 0.40)
        rows = []
        for y in range(WASH_H):
            t = (y / float(WASH_H - 1)) ** 1.6
            rows.append(_mix(top, bot, t))
        col_colors.append(rows)
    img = tk.PhotoImage(width=n, height=WASH_H)
    for x in range(n):
        img.put(" ".join("{%s}" % c for c in col_colors[x]), to=(x, 0))
    return img


class AuraApp(object):

    def __init__(self, root, settings, memory, history, agent):
        self.root = root
        self.settings = settings
        self.memory = memory
        self.history = history
        self.agent = agent

        self.events = queue.Queue()
        self.state = {"busy": False, "stop": False, "t0": 0.0}
        self.font = ui_font_family()
        self._link_n = 0
        self._need_header = True
        self._live_text = ""
        self._ring_angle = 0.0
        self._dot_phase = 0
        # v9.4 living-orb + depth state
        self.orb_mode = "idle"           # idle | busy | writing | error
        self.orb_error_until = 0.0
        self._wash_phase = 0.0
        self._spin = None                # spinner mark name while a tool runs

        root.title("آورا — Aura")
        root.geometry("1020x700")
        root.minsize(760, 540)
        root.configure(bg=BG)

        self._build_styles()
        self._build_header()
        self._build_toolbar()
        self._build_body()
        self._build_statusbar()
        self._apply_history()
        root.bind("<Configure>", self._on_resize)
        self.root.after(80, self._tick)
        self.root.after(60, self._poll)

    # ------------------------------------------------------------------
    # construction
    # ------------------------------------------------------------------

    def _build_styles(self):
        c = self.chat_tags = {}
        f = self.font
        c["user_name"] = dict(foreground=ACCENT2, font=(f, 10, "bold"), justify="right")
        c["user_edge"] = dict(foreground=_mix(USER_BUB, "#FFFFFF", 0.38),
                              background=USER_BUB, font=("Consolas", 7),
                              justify="right", lmargin1=70, lmargin2=70,
                              rmargin=10)
        c["user_text"] = dict(foreground=TEXT, background=USER_BUB, justify="right",
                              font=(f, 10), lmargin1=70, lmargin2=70, rmargin=10,
                              spacing1=1, spacing3=3)
        c["user_time"] = dict(foreground=MUTED, font=(f, 8), justify="right")
        c["agent_name"] = dict(foreground=ACCENT3, font=(f, 10, "bold"), justify="right")
        c["agent_time"] = dict(foreground=MUTED, font=(f, 8), justify="right")
        # assistant panel: a soft floating card (level 2) behind the answer
        c["agent_text"] = dict(foreground=TEXT, justify="right", font=(f, 10),
                               background=PANEL2, lmargin1=14, lmargin2=14,
                               rmargin=14, spacing1=2, spacing3=1)
        c["abar"] = dict(foreground=BAR_ACCENT, font=("Consolas", 10, "bold"),
                         background=PANEL2, justify="right")
        c["reason"] = dict(foreground=MUTED, font=(f, 9), justify="right",
                           background=_mix(PANEL2, "#000000", 0.45), lmargin1=14,
                           lmargin2=14, rmargin=14, spacing1=2)
        c["reason_label"] = dict(foreground=ACCENT1, font=(f, 8, "bold"), justify="right")
        c["pill"] = dict(foreground=MUTED, background=PILL_BG, font=(f, 9),
                         justify="right")
        c["pill_done"] = dict(foreground=SUCCESS, background=PILL_DONE_BG,
                              font=(f, 9), justify="right")
        c["tool"] = dict(foreground=MUTED, font=(f, 9), justify="right", spacing1=2)
        c["tool_done"] = dict(foreground=SUCCESS, font=(f, 9), justify="right", spacing1=2)
        c["error"] = dict(foreground=DANGER, font=(f, 10, "bold"), justify="right")
        c["h1"] = dict(foreground=TEXT, font=(f, 15, "bold"), justify="right", spacing1=10)
        c["h2"] = dict(foreground=TEXT, font=(f, 13, "bold"), justify="right", spacing1=8)
        c["h3"] = dict(foreground=TEXT, font=(f, 11, "bold"), justify="right", spacing1=6)
        c["bold"] = dict(font=(f, 10, "bold"))
        c["italic"] = dict(font=(f, 10, "italic"))
        c["icode"] = dict(font=("Consolas", 9), background="#1B2440", foreground="#F0ABFC")
        c["code"] = dict(font=("Consolas", 9), background=CODE_BG, foreground=CODE_FG,
                         justify="left", lmargin1=12, lmargin2=12, rmargin=12,
                         spacing1=1, spacing3=1)
        c["codelang"] = dict(font=("Consolas", 8), background=CODE_BG,
                             foreground=CODE_LANG, justify="left", lmargin1=12)
        c["bullet"] = dict(foreground=ACCENT2, font=(f, 10, "bold"), justify="right")
        c["spacer"] = dict(font=(f, 4))
        c["codeframe"] = dict(font=("Consolas", 8), background=CODE_BG,
                              foreground=CODE_FRAME, justify="left", lmargin1=12)

    def _new_canvas_avatar(self, parent, size, static=False):
        """A living orb on its own Canvas (about dialog). Returns the canvas."""
        canvas = tk.Canvas(parent, width=size, height=size, bg=BG, bd=0,
                           highlightthickness=0)
        cx = cy = size / 2.0
        info = self._new_canvas_avatar_on(canvas, cx, cy, max(20, size - 8))
        canvas.ring_items = info["items"]
        canvas.ring_cx, canvas.ring_cy, canvas.ring_r = cx, cy, info["r"]
        if static:
            self._paint_ring(canvas, 0.0)
        return canvas

    def _paint_ring(self, canvas, phase):
        segs = len(canvas.ring_items)
        step = 360.0 / segs
        for i, item in enumerate(canvas.ring_items):
            canvas.itemconfig(item, start=i * step + phase,
                              outline=aurora_color((i / float(segs) + phase / 360.0) % 1.0))

    def _build_header(self):
        self.header = tk.Canvas(self.root, height=64, bg=BG, bd=0,
                                highlightthickness=0)
        self.header.pack(fill="x", side="top")
        # the tileable aurora strip is baked once (CPU-friendly: per tick we
        # only shift three canvas items, no recoloring)
        try:
            self._wash_img = _wash_tile()
        except Exception:
            self._wash_img = None
        self.header.update_idletasks()
        self._build_header_items()

    def _build_header_items(self):
        c = self.header
        c.delete("all")
        w = max(c.winfo_width(), 400)
        h = 64
        # glassy gradient wash: three shifted copies of the baked strip
        self._wash_items = []
        if self._wash_img is not None:
            ph = self._wash_phase % WASH_W
            for k in range(3):
                self._wash_items.append(
                    c.create_image(k * WASH_W - ph, 0, image=self._wash_img,
                                   anchor="nw"))
        # avatar on the right (RTL start)
        ax = w - 34
        self.avatar = self._new_canvas_avatar_on(c, ax, 32, 44)
        # agent name + status
        c.create_text(w - 66, 22, text=self.settings.get("agent_name") or "آورا",
                      anchor="e", fill=TEXT, font=(self.font, 14, "bold"))
        self.dot_item = c.create_oval(w - 74, 40, w - 66, 48, fill=SUCCESS, outline="")
        self.status_item = c.create_text(w - 80, 44, text="آماده — دستیار هوشمند تو",
                                         anchor="e", fill=MUTED, font=(self.font, 9))
        # bottom light line + hairline (the header "glass edge")
        c.create_line(0, h - 2, w, h - 2, fill=_mix(CARD_EDGE, BG, 0.35))
        c.create_line(0, h - 1, w, h - 1, fill=HAIR)
        self._header_w = w

    def _new_canvas_avatar_on(self, canvas, cx, cy, size):
        """Draw the living orb directly onto an existing canvas.

        The v9.3 flat disc becomes a layered 3D-feeling orb: a pulsing glow
        halo (level 3), a 5-layer radial "gradient" disc, a specular light
        spot in the upper-left, the 24-segment orbiting aurora ring, and the
        spark glyph. Returns the info dict used by _render_orb."""
        r_outer = size / 2.0
        segs = 24
        # glow halo — radius/color animated by _render_orb
        halo = canvas.create_oval(cx - r_outer * 1.22, cy - r_outer * 1.22,
                                  cx + r_outer * 1.22, cy + r_outer * 1.22,
                                  outline=_mix(ACCENT2, BG, 0.55), width=2)
        ring_items = []
        for i in range(segs):
            start = i * (360.0 / segs)
            item = canvas.create_arc(
                cx - r_outer, cy - r_outer, cx + r_outer, cy + r_outer,
                start=start, extent=360.0 / segs + 1.5, style="arc",
                outline=ACCENT2, width=2)
            ring_items.append(item)
        # layered radial core: darker rim → bright heart
        layers = (
            (1.00, _mix(ACCENT3, BG, 0.30)),
            (0.84, _mix(ACCENT3, ACCENT2, 0.35)),
            (0.66, ACCENT2),
            (0.46, _mix(ACCENT2, ACCENT1, 0.45)),
            (0.28, _mix(ACCENT2, "#DFF6FF", 0.55)),
        )
        for frac, color in layers:
            r = r_outer * frac
            canvas.create_oval(cx - r, cy - r, cx + r, cy + r,
                               fill=color, outline="")
        # specular highlight, upper-left
        hr = r_outer * 0.20
        canvas.create_oval(cx - r_outer * 0.38 - hr, cy - r_outer * 0.40 - hr,
                           cx - r_outer * 0.38 + hr, cy - r_outer * 0.40 + hr,
                           fill=_mix(ACCENT1, "#FFFFFF", 0.72), outline="")
        canvas.create_text(cx, cy, text="✦", fill="#FFFFFF",
                           font=(self.font, int(size / 4), "bold"))
        return {"items": ring_items, "segs": segs, "halo": halo,
                "cx": cx, "cy": cy, "r": r_outer}

    def _render_orb(self, now):
        """Animate every living orb (header + welcome + dialogs) according to
        orb_mode: idle breathing, busy fast spin + pulse, writing brighter
        wave, error red flash. All Canvas ops — cheap."""
        mode = self.orb_mode
        if mode == "error" and now > self.orb_error_until:
            mode = self.orb_mode = "idle"
        if mode == "idle":
            speed, pulse, pulse_hz = 2.4, 0.07, 0.42
        elif mode == "busy":
            speed, pulse, pulse_hz = 7.0, 0.13, 1.15
        elif mode == "writing":
            speed, pulse, pulse_hz = 5.5, 0.16, 1.7
        else:  # error
            speed, pulse, pulse_hz = 3.0, 0.20, 2.6
        self._ring_angle = (self._ring_angle + speed) % 360.0
        orbs = []
        if hasattr(self, "avatar"):
            orbs.append((self.header, self.avatar))
        wc = getattr(self, "welcome_canvas", None)
        if wc is not None and self.welcome.winfo_ismapped():
            orbs.append((wc, wc))
        for canvas, info in orbs:
            items = info["items"]
            segs = info["segs"]
            cx, cy, r = info["cx"], info["cy"], info["r"]
            for i, item in enumerate(items):
                canvas.itemconfig(
                    item, start=i * (360.0 / segs) + self._ring_angle,
                    outline=aurora_color((i / float(segs) +
                                          self._ring_angle / 360.0) % 1.0))
            halo = info.get("halo")
            if halo:
                gr = r * (1.22 + pulse * (0.5 + 0.5 * math.sin(now * pulse_hz * 6.283)))
                canvas.coords(halo, cx - gr, cy - gr, cx + gr, cy + gr)
                if mode == "error":
                    hcol = _mix(DANGER, BG, 0.35 + 0.3 * math.sin(now * 14))
                else:
                    hcol = _mix(aurora_color((self._ring_angle / 360.0) % 1.0),
                                BG, 0.55)
                canvas.itemconfig(halo, outline=hcol)

    def _on_resize(self, event):
        if event.widget is self.root and hasattr(self, "_header_w"):
            w = self.header.winfo_width()
            if w > 100 and abs(w - getattr(self, "_header_w", 0)) > 12:
                self._build_header_items()

    def _build_toolbar(self):
        bar = tk.Frame(self.root, bg=BG)
        bar.pack(fill="x", side="top")
        self._tool_buttons = []
        for label, cmd in (
            ("گفت‌وگوی جدید", self.new_chat),
            ("خروجی گفتگو", self.export_chat),
            ("حافظه", self.open_memory),
            ("نام ایجنت", self.open_rename),
            ("درباره", self.open_about),
        ):
            b = tk.Button(bar, text=label, command=cmd, bd=0, relief="flat",
                          bg=PANEL, fg=TEXT, activebackground=PANEL2,
                          activeforeground=TEXT, font=(self.font, 9),
                          padx=12, pady=4, cursor="hand2",
                          highlightthickness=1, highlightbackground=HAIR)
            b.pack(side="right", padx=(0, 6), pady=(6, 2))
            b.bind("<Enter>", lambda e, w=b: w.configure(bg=PANEL2,
                                                         fg=ACCENT1,
                                                         highlightbackground=_mix(ACCENT2, BG, 0.4)))
            b.bind("<Leave>", lambda e, w=b: w.configure(bg=PANEL, fg=TEXT,
                                                         highlightbackground=HAIR))
            b.bind("<ButtonPress-1>", lambda e, w=b: w.configure(
                bg=_mix(PANEL2, "#000000", 0.3)))
            b.bind("<ButtonRelease-1>", lambda e, w=b: w.configure(bg=PANEL2))
            self._tool_buttons.append(b)

    def _make_scrollbar(self, parent, command):
        """A slim, theme-colored scrollbar: ttk (clam) when available, plain
        tk otherwise."""
        try:
            ttk = globals()["ttk"]
            style = ttk.Style(self.root)
            try:
                if "clam" in style.theme_names():
                    style.theme_use("clam")
            except Exception:
                pass
            # arrowless slim layout — just trough + thumb
            style.layout("Aura.Vertical.TScrollbar", [
                ("Vertical.Scrollbar.trough", {"children": [
                    ("Vertical.Scrollbar.thumb",
                     {"expand": "1", "sticky": "nswe"})],
                    "sticky": "ns"})])
            style.configure("Aura.Vertical.TScrollbar",
                            background=PANEL2, troughcolor=BG,
                            bordercolor=BG, arrowcolor=MUTED,
                            lightcolor=PANEL2, darkcolor=PANEL2,
                            gripcount=0, arrowsize=10)
            style.map("Aura.Vertical.TScrollbar",
                      background=[("active", _mix(ACCENT2, BG, 0.55))])
            return ttk.Scrollbar(parent, command=command,
                                 style="Aura.Vertical.TScrollbar")
        except Exception:
            return tk.Scrollbar(parent, command=command, bg=PANEL,
                                troughcolor=BG, activebackground=PANEL2,
                                bd=0, relief="flat", width=8,
                                elementborderwidth=0)

    def _build_body(self):
        body = tk.Frame(self.root, bg=BG)
        body.pack(fill="both", expand=True, side="top")

        # ----- welcome (empty state) -----
        self.welcome = tk.Frame(body, bg=BG)

        wc = tk.Canvas(self.welcome, width=96, height=96, bg=BG,
                       highlightthickness=0, bd=0)
        wc.pack(pady=(26, 8))
        self.welcome_avatar = self._new_canvas_avatar_on(wc, 48, 48, 84)
        wc.ring_items = self.welcome_avatar["items"]
        self._paint_ring(wc, 0.0)
        self.welcome_canvas = wc

        name = self.settings.get("agent_name") or "آورا"
        hour = datetime.now().hour
        greeting = ("صبح بخیر!" if 5 <= hour < 12 else
                    "ظهر بخیر!" if 12 <= hour < 17 else
                    "عصر بخیر!" if 17 <= hour < 21 else "شب بخیر!")
        tk.Label(self.welcome, text="%s من %s‌ام" % (greeting, name),
                 bg=BG, fg=TEXT, font=(self.font, 17, "bold")).pack()
        tk.Label(self.welcome,
                 text="فکر می‌کنم، در وب تحقیق می‌کنم، کد می‌نویسم و اجرا می‌کنم، تصویر می‌سازم و کار را کامل تحویل می‌دهم.",
                 bg=BG, fg=MUTED, font=(self.font, 9)).pack(pady=(4, 14))

        chips = tk.Frame(self.welcome, bg=BG)
        chips.pack()
        for idx, s in enumerate(SUGGESTIONS):
            b = tk.Button(chips, text="✦  " + s, command=lambda t=s: self.send_message(t),
                          bd=0, relief="flat", bg=PANEL, fg=TEXT,
                          activebackground=PANEL2, activeforeground=ACCENT1,
                          font=(self.font, 9), padx=14, pady=7, cursor="hand2",
                          anchor="e", justify="right", wraplength=340,
                          highlightthickness=1, highlightbackground=HAIR)
            b.grid(row=idx // 2, column=idx % 2, padx=6, pady=5, sticky="e")
            b.bind("<Enter>", lambda e, w=b: w.configure(bg=PANEL2, fg=ACCENT1,
                                                         highlightbackground=_mix(ACCENT3, BG, 0.4)))
            b.bind("<Leave>", lambda e, w=b: w.configure(bg=PANEL, fg=TEXT,
                                                         highlightbackground=HAIR))
            b.bind("<ButtonPress-1>", lambda e, w=b: w.configure(
                bg=_mix(PANEL2, "#000000", 0.3)))
            b.bind("<ButtonRelease-1>", lambda e, w=b: w.configure(bg=PANEL2))

        tk.Label(self.welcome, text="یک پیام بنویس یا یکی از پیشنهادهای بالا را بزن",
                 bg=BG, fg=MUTED, font=(self.font, 8)).pack(pady=(12, 0))

        # ----- chat -----
        chatwrap = tk.Frame(body, bg=BG)
        self.chat = tk.Text(chatwrap, bg=BG, fg=TEXT, wrap="word", bd=0,
                            highlightthickness=0, padx=14, pady=10,
                            insertbackground=TEXT,
                            selectbackground=_mix(ACCENT2, BG, 0.45),
                            selectforeground="#FFFFFF",
                            state="disabled", cursor="arrow")
        scroll = self._make_scrollbar(chatwrap, self.chat.yview)
        self.chat.configure(yscrollcommand=scroll.set)
        scroll.pack(side="left", fill="y")
        self.chat.pack(side="right", fill="both", expand=True)
        self.chat_scroll = scroll
        self.chatwrap = chatwrap

        for tag, opts in self.chat_tags.items():
            self.chat.tag_configure(tag, **opts)
        self.chat.mark_set("live_start", "1.0")
        self.chat.mark_gravity("live_start", "left")

        self._build_chat_menu()
        if self.history:
            chatwrap.pack(fill="both", expand=True)
        else:
            self.welcome.pack(fill="both", expand=True)

    def _build_chat_menu(self):
        menu = tk.Menu(self.chat, tearoff=0, bg=PANEL, fg=TEXT,
                       activebackground=PANEL2, activeforeground=TEXT, bd=0)
        menu.add_command(label="کپی", command=self._copy_selection)
        menu.add_command(label="کپی کل گفتگو", command=self._copy_all)
        menu.add_separator()
        menu.add_command(label="پاک کردن گفتگو", command=self.new_chat)
        self.chat_menu = menu
        self.chat.bind("<Button-3>", lambda e: self.chat_menu.tk_popup(e.x_root, e.y_root))

    def _build_statusbar(self):
        bar = tk.Frame(self.root, bg=PANEL, height=26)
        bar.pack(fill="x", side="bottom")
        bar.pack_propagate(False)
        tk.Label(bar, text="آورا v%s — ویندوز" % APP_VERSION, bg=PANEL,
                 fg=MUTED, font=(self.font, 8)).pack(side="left", padx=10)
        self.status_label = tk.Label(bar, text="آماده", bg=PANEL, fg=MUTED,
                                     font=(self.font, 9))
        self.status_label.pack(side="right", padx=10)

    def _build_composer(self):
        pass  # built inside _build_body area below (kept as method for clarity)

    # ------------------------------------------------------------------
    # chat rendering helpers
    # ------------------------------------------------------------------

    def _chat_insert(self, text, tags=()):
        self.chat.configure(state="normal")
        self.chat.insert("end", text, tags)
        self.chat.configure(state="disabled")

    def _at_bottom(self):
        try:
            return self.chat.yview()[1] > 0.97
        except Exception:
            return True

    def _see_end(self):
        self.chat.see("end")

    def _stamp(self):
        return datetime.now().strftime("%H:%M")

    def _next_link_tag(self, url):
        tag = "link_%d" % self._link_n
        self._link_n += 1
        self.chat.tag_configure(tag, foreground=LINK, underline=True)
        self.chat.tag_bind(tag, "<Button-1>",
                           lambda e, u=url: webbrowser.open(u))
        self.chat.tag_bind(tag, "<Enter>",
                           lambda e: self.chat.configure(cursor="hand2"))
        self.chat.tag_bind(tag, "<Leave>",
                           lambda e: self.chat.configure(cursor="arrow"))
        return tag

    INLINE_RE = re.compile(
        r"(\*\*.+?\*\*"          # **bold**
        r"|\*[^*\n]+?\*"         # *italic*
        r"|`[^`\n]+?`"           # `code`
        r"|\[[^\]\n]+?\]\([^)\n]+?\))")  # [label](url)

    def _render_inline(self, text, extra=()):
        pos = 0
        for m in self.INLINE_RE.finditer(text):
            if m.start() > pos:
                self._chat_insert(text[pos:m.start()], extra)
            tok = m.group(0)
            if tok.startswith("**"):
                self._chat_insert(tok[2:-2], extra + ("bold",))
            elif tok.startswith("`"):
                self._chat_insert(tok[1:-1], extra + ("icode",))
            elif tok.startswith("["):
                try:
                    label = tok[1:tok.index("]")]
                    url = tok[tok.index("](") + 2:tok.rindex(")")]
                except Exception:
                    self._chat_insert(tok, extra)
                else:
                    if re.match(r"^https?://", url):
                        self._chat_insert(label, extra + (self._next_link_tag(url),))
                    else:
                        self._chat_insert(label, extra + ("bold",))
            else:  # *italic*
                self._chat_insert(tok[1:-1], extra + ("italic",))
            pos = m.end()
        if pos < len(text):
            self._chat_insert(text[pos:], extra)

    NUMBERED_RE = re.compile(r"^\d{1,3}[.)]\s")

    def _render_markdown(self, text):
        lines = text.split("\n")
        i = 0
        in_code = False
        while i < len(lines):
            line = lines[i]
            stripped = line.strip()
            if stripped.startswith("```"):
                if not in_code:
                    in_code = True
                    lang = stripped[3:].strip()
                    self._chat_insert("\n", ())
                    # framed card: rounded-feel title bar ╭─ lang ─…╮
                    self._chat_insert("╭─ ", ("codeframe",))
                    if lang:
                        self._chat_insert(lang + " ", ("codelang",))
                    self._chat_insert("─" * 22 + "╮\n", ("codeframe",))
                else:
                    in_code = False
                    self._chat_insert("╰" + "─" * 26 + "╯\n", ("codeframe",))
                i += 1
                continue
            if in_code:
                self._chat_insert("│ " + line + "\n", ("code",))
                i += 1
                continue
            if not stripped:
                self._chat_insert("\n", ("spacer",))
                i += 1
                continue
            if stripped.startswith("### "):
                self._render_inline(stripped[4:], ("h3",))
            elif stripped.startswith("## "):
                self._render_inline(stripped[3:], ("h2",))
            elif stripped.startswith("# "):
                self._render_inline(stripped[2:], ("h1",))
            elif stripped in ("---", "***", "___"):
                self._chat_insert("────────────────────\n", ("tool",))
            elif stripped.startswith("- ") or stripped.startswith("* "):
                self._chat_insert("• ", ("bullet",))
                self._render_inline(stripped[2:])
            elif self.NUMBERED_RE.match(stripped):
                marker = stripped.split(" ")[0]
                self._chat_insert(marker + " ", ("bullet",))
                self._render_inline(stripped[len(marker) + 1:])
            elif stripped.startswith("> "):
                self._chat_insert("❝ ", ("bullet",))
                self._render_inline(stripped[2:], ("reason",))
            else:
                self._render_inline(stripped)
            self._chat_insert("\n", ())
            i += 1
        if in_code:
            self._chat_insert("╰" + "─" * 26 + "╯\n", ("codeframe",))

    def _write_agent_header(self):
        self._chat_insert("\n", ("spacer",))
        # accent bar marks the start of the assistant panel (RTL: bar sits
        # at the reading start edge, mirrored blockquote style)
        self._chat_insert("▌ ", ("abar",))
        self._chat_insert("%s " % (self.settings.get("agent_name") or "آورا"),
                          ("agent_name",))
        self._chat_insert(self._stamp() + "\n", ("agent_time",))

    def append_user(self, text):
        follow = self._at_bottom()
        self._chat_insert("\n", ("spacer",))
        self._chat_insert("شما ", ("user_name",))
        self._chat_insert(self._stamp() + "\n", ("user_time",))
        # a lighter rule over the bubble = the "top glass edge" of the card
        self._chat_insert("─" * 26 + "\n", ("user_edge",))
        self._chat_insert(text + "\n", ("user_text",))
        if follow:
            self._see_end()

    def _tool_row(self, name, done):
        label = TOOL_LABELS.get(name, name)
        follow = self._at_bottom()
        if done:
            # replace the running pill (from tool_start mark) with a done pill
            try:
                self.chat.configure(state="normal")
                self.chat.delete("tool_start", "end-1c")
                self.chat.insert("end", "  ✓ %s  \n" % label, ("pill_done",))
                # keep the live region strictly after the done pill
                self.chat.mark_set("live_start", "end-1c")
                self.chat.configure(state="disabled")
            except Exception:
                pass
            self._spin = None
        else:
            self.chat.mark_set("tool_start", "end-1c")
            self.chat.mark_gravity("tool_start", "left")
            self._chat_insert("  ", ("pill",))
            self.chat.mark_set("spin_mark", "end-1c")
            self.chat.mark_gravity("spin_mark", "left")
            self._spin = {"frame": 0, "label": label}
            self._chat_insert(SPINNER_FRAMES[0] + " %s…  " % label, ("pill",))
            self._chat_insert("\n", ())
            # streaming resumes after the tool row: restart the live region here
            self.chat.mark_set("live_start", "end-1c")
            self._live_text = ""
        if follow:
            self._see_end()

    def _advance_spinner(self):
        """Animate the braille spinner inside the running tool pill."""
        if not self._spin or not self.state["busy"]:
            return
        self._spin["frame"] = (self._spin["frame"] + 1) % len(SPINNER_FRAMES)
        try:
            self.chat.configure(state="normal")
            self.chat.delete("spin_mark", "spin_mark+1c")
            self.chat.insert("spin_mark", SPINNER_FRAMES[self._spin["frame"]],
                             ("pill",))
            self.chat.configure(state="disabled")
        except Exception:
            self._spin = None

    def _append_stream(self, text):
        if self._need_header:
            self._write_agent_header()
            self._need_header = False
            self.chat.mark_set("live_start", "end-1c")
            self.chat.mark_gravity("live_start", "left")
            self._live_text = ""
        self._live_text += text
        follow = self._at_bottom()
        self._chat_insert(text, ("agent_text",))
        if follow:
            self._see_end()

    def _clear_live(self):
        try:
            self.chat.configure(state="normal")
            self.chat.delete("live_start", "end-1c")
            self.chat.configure(state="disabled")
        except Exception:
            pass
        self._live_text = ""

    def _finish_answer(self, answer, reasoning):
        self._clear_live()
        follow = self._at_bottom()
        if reasoning:
            reason = reasoning.strip()
            if len(reason) > 700:
                reason = reason[:700] + " …"
            self._chat_insert("— فرایند فکر —\n", ("reason_label",))
            self._chat_insert(reason + "\n", ("reason",))
        if answer:
            self._render_markdown(answer)
        self._chat_insert("\n\n", ("spacer",))
        if follow:
            self._see_end()

    # ------------------------------------------------------------------
    # conversation flow
    # ------------------------------------------------------------------

    def send_message(self, text=None):
        if self.state["busy"]:
            return
        if text is None:
            text = self.entry.get("1.0", "end").strip()
        text = (text or "").strip()
        if not text:
            return
        self.entry.delete("1.0", "end")
        self._show_chat()
        self.append_user(text)
        self.history.append({"role": "user", "content": text})
        self.set_busy(True)
        threading.Thread(target=self._worker, daemon=True).start()

    def _show_chat(self):
        if self.welcome.winfo_ismapped():
            self.welcome.pack_forget()
            self.chatwrap.pack(fill="both", expand=True)

    def _apply_history(self):
        """Replay a saved conversation into the chat view at startup."""
        if not self.history:
            return
        for msg in self.history:
            role = msg.get("role")
            content = (msg.get("content") or "").strip()
            if not content:
                continue
            if role == "user":
                self.append_user(content)
            elif role == "assistant":
                self._write_agent_header()
                self._render_markdown(content)
                self._chat_insert("\n\n", ("spacer",))
        self._see_end()

    def new_chat(self):
        if self.state["busy"]:
            return
        if self.history and not messagebox.askyesno(
                "گفت‌وگوی جدید", "گفت‌وگوی فعلی از صفحه پاک شود؟ (تاریخچه ذخیره‌شده حذف می‌شود)"):
            return
        del self.history[:]
        save_json("history.json", self.history)
        self.chat.configure(state="normal")
        self.chat.delete("1.0", "end")
        self.chat.configure(state="disabled")
        self.chatwrap.pack_forget()
        self.welcome.pack(fill="both", expand=True)
        self.status_label.configure(text="آماده")

    def set_busy(self, busy):
        self.state["busy"] = busy
        if busy:
            self.state["stop"] = False
            self.state["t0"] = time.time()
            self.orb_mode = "busy"
            self.send_btn.configure(text="توقف ⏹", bg="#B91C1C",
                                    activebackground="#991B1B",
                                    command=self.stop_gen)
            self._need_header = True
        else:
            self.state["stop"] = False
            self.orb_mode = "idle"
            self._spin = None
            self.send_btn.configure(text="ارسال ➤", bg=ACCENT2,
                                    activebackground=_mix(ACCENT2, "#FFFFFF", 0.15),
                                    command=self._send_cmd)
            self.status_label.configure(text="آماده")
            self._status_text("آماده — دستیار هوشمند تو")

    def _status_text(self, text):
        try:
            self.header.itemconfig(self.status_item, text=text)
        except Exception:
            pass

    def _send_cmd(self):
        self.send_message()

    def stop_gen(self):
        self.state["stop"] = True
        self.status_label.configure(text="در حال توقف…")

    def _worker(self):
        def on_event(kind, payload):
            self.events.put((kind, payload))
        try:
            answer, reasoning, stopped = self.agent.run(
                list(self.history), on_event,
                should_stop=lambda: self.state.get("stop"))
            self.events.put(("done", (answer, reasoning, stopped)))
        except Exception as exc:
            self.events.put(("error", str(exc)))

    def _poll(self):
        try:
            while True:
                kind, payload = self.events.get_nowait()
                if kind == "delta":
                    self._append_stream(payload)
                    self.orb_mode = "writing"
                    self.status_label.configure(text="در حال نوشتن پاسخ…")
                elif kind == "reason":
                    if self.state["busy"]:
                        self.status_label.configure(text="در حال فکر کردن…")
                elif kind == "tool":
                    # keep any narration streamed before the tool block
                    m = TOOL_BLOCK_RE.search(self._live_text)
                    pre = (self._live_text[:m.start()] if m else self._live_text)
                    if pre.strip():
                        self._clear_live()
                        self._render_markdown(pre.strip())
                        self._chat_insert("\n", ("spacer",))
                    else:
                        self._clear_live()
                    self._tool_row(payload, done=False)
                    self.status_label.configure(
                        text="ابزار: %s" % TOOL_LABELS.get(payload, payload))
                elif kind == "tool_done":
                    self._tool_row(payload, done=True)
                elif kind == "done":
                    answer, reasoning, stopped = payload
                    if answer.strip():
                        self.history.append({"role": "assistant", "content": answer})
                        save_json("history.json", self.history[-60:])
                    self._finish_answer(answer, reasoning)
                    self.set_busy(False)
                elif kind == "error":
                    self._clear_live()
                    self._chat_insert("\n⚠️ خطا: %s\n\n" % payload, ("error",))
                    self.orb_mode = "error"
                    self.orb_error_until = time.time() + 1.4
                    self.set_busy(False)
        except queue.Empty:
            pass
        self.root.after(60, self._poll)

    # ------------------------------------------------------------------
    # animation loop (header wash + living orbs + spinner + busy status)
    # ------------------------------------------------------------------

    def _tick(self):
        now = time.time()
        # aurora wash: shift the baked strip instead of recoloring columns
        if self._wash_items and self._wash_img is not None:
            self._wash_phase = (self._wash_phase + 1.1) % WASH_W
            ph = self._wash_phase
            for k, item in enumerate(self._wash_items):
                self.header.coords(item, k * WASH_W - ph, 0)
        # living orbs (header + welcome): mode-driven breathing/spin/glow
        try:
            self._render_orb(now)
        except Exception:
            pass
        # running tool pill spinner
        self._advance_spinner()
        # busy status
        if self.state["busy"]:
            self._dot_phase = (self._dot_phase + 1) % 4
            dots = "." * self._dot_phase if self._dot_phase else "·"
            elapsed = int(now - self.state["t0"])
            try:
                self.header.itemconfig(self.dot_item, fill=AMBER)
            except Exception:
                pass
            self.status_label.configure(
                text="در حال کار%s  (%d ثانیه)" % (dots, elapsed))
        else:
            try:
                self.header.itemconfig(self.dot_item, fill=SUCCESS)
            except Exception:
                pass
        self.root.after(80, self._tick)

    # ------------------------------------------------------------------
    # dialogs & actions
    # ------------------------------------------------------------------

    def _copy_selection(self):
        try:
            text = self.chat.get("sel.first", "sel.last")
        except Exception:
            text = ""
        if not text:
            self._copy_all()
            return
        self.root.clipboard_clear()
        self.root.clipboard_append(text)
        self.status_label.configure(text="کپی شد")

    def _copy_all(self):
        self.root.clipboard_clear()
        self.root.clipboard_append(self.chat.get("1.0", "end"))
        self.status_label.configure(text="کل گفتگو کپی شد")

    def _dark_dialog(self, title, width, height):
        win = tk.Toplevel(self.root)
        win.title(title)
        win.configure(bg=BG)
        win.geometry("%dx%d" % (width, height))
        win.transient(self.root)
        # depth frame: a dark "shadow" border + faint accent inner line
        win.configure(highlightthickness=7,
                      highlightbackground=_mix(BG, "#000000", 0.65),
                      highlightcolor=_mix(ACCENT2, BG, 0.55))
        # gradient-ish title strip (three stacked bands) + accent rule
        strip = tk.Frame(win, bg=PANEL, height=26)
        strip.pack(fill="x", side="top")
        for i, mixt in enumerate((0.72, 0.5, 0.3)):
            tk.Frame(strip, bg=_mix(PANEL, ACCENT2, mixt * 0.14),
                     height=8).pack(fill="x", side="top")
        tk.Frame(win, bg=_mix(ACCENT2, PANEL, 0.45), height=1).pack(fill="x")
        try:
            win.attributes("-topmost", False)
        except Exception:
            pass
        return win

    def _glass_button(self, parent, text, cmd, accent=False):
        """Level-2 pill button used inside dialogs."""
        color = ACCENT2 if accent else PANEL2
        fg = "#FFFFFF" if accent else TEXT
        b = AuraButton(parent, text=text, command=cmd, bg=color, fg=fg,
                       font=(self.font, 9, "bold"), width=96, height=30,
                       glow=accent)
        return b

    def open_memory(self):
        win = self._dark_dialog("حافظه بلندمدت ایجنت", 560, 420)
        tk.Label(win, text="هر واقعیت درباره کاربر در یک خط — بین گفتگوها یادش می‌ماند:",
                 bg=BG, fg=MUTED, font=(self.font, 9)).pack(anchor="e", padx=12, pady=(10, 4))
        box = tk.Text(win, bg=INPUT_BG, fg=TEXT, insertbackground=TEXT,
                      font=(self.font, 10), wrap="word", bd=0, padx=10, pady=8,
                      highlightthickness=1, highlightbackground=HAIR)
        box.pack(fill="both", expand=True, padx=12)
        box.insert("1.0", "\n".join(self.memory))

        row = tk.Frame(win, bg=BG)
        row.pack(pady=10)

        def save_mem():
            facts = [ln.strip() for ln in
                     box.get("1.0", "end").splitlines() if ln.strip()]
            del self.memory[:]
            self.memory.extend(facts)
            save_json("memory.json", self.memory)
            win.destroy()
            self.status_label.configure(text="حافظه ذخیره شد (%d مورد)" % len(facts))

        self._glass_button(row, "ذخیره حافظه", save_mem,
                           accent=True).pack(side="right", padx=4)
        self._glass_button(row, "پاک کردن همه",
                           lambda: box.delete("1.0", "end")).pack(
            side="right", padx=4)

    def open_rename(self):
        win = self._dark_dialog("نام ایجنت", 380, 160)
        tk.Label(win, text="ایجنت را چه صدا صدا کند؟", bg=BG, fg=TEXT,
                 font=(self.font, 10, "bold")).pack(pady=(16, 8))
        entry = tk.Entry(win, bg=INPUT_BG, fg=TEXT, insertbackground=TEXT,
                         font=(self.font, 11), bd=0, justify="right",
                         highlightthickness=1, highlightbackground=HAIR)
        entry.insert(0, self.settings.get("agent_name") or "آورا")
        entry.pack(fill="x", padx=24, ipady=6)

        def save_name():
            name = entry.get().strip()
            if name:
                self.settings["agent_name"] = name
                save_json("settings.json", self.settings)
                self._build_header_items()
            win.destroy()

        entry.bind("<Return>", lambda e: save_name())
        self._glass_button(win, "ذخیره", save_name, accent=True).pack(pady=12)
        entry.focus_set()

    def open_about(self):
        win = self._dark_dialog("درباره آورا", 480, 380)
        head = tk.Frame(win, bg=BG)
        head.pack(pady=(18, 4))
        av = self._new_canvas_avatar(head, 64, static=True)
        av.pack()
        tk.Label(head, text="آورا — Aura v%s" % APP_VERSION, bg=BG, fg=TEXT,
                 font=(self.font, 13, "bold")).pack(pady=(6, 2))
        tk.Label(head, text="دستیار هوشمند شخصی تو روی ویندوز", bg=BG, fg=MUTED,
                 font=(self.font, 9)).pack()
        body = ("قابلیت‌ها:\n"
                "• تحقیق زنده در وب با ذکر منابع و خواندن کامل صفحات\n"
                "• اجرای واقعی پایتون روی همین کامپیوتر + نوشتن و خواندن فایل\n"
                "• ساخت تصویر با هوش مصنوعی (باز شدن خودکار)\n"
                "• آب‌وهوای زنده، نرخ ارز، خلاصه ویکی‌پدیا\n"
                "• حافظه بلندمدت، پاسخ استریم زنده، حالت توقف\n\n"
                "مغز: سرویس رایگان بدون کلید با پشتیبان خودکار.\n"
                "داده‌ها در %%APPDATA%%\\%s نگهداری می‌شوند." % APP_NAME)
        tk.Label(win, text=body, bg=BG, fg=MUTED, font=(self.font, 9),
                 justify="right").pack(padx=20, pady=8)
        self._glass_button(win, "بستن", win.destroy).pack(pady=8)

    def export_chat(self):
        if not self.history:
            self.status_label.configure(text="گفتگویی برای خروجی گرفتن نیست")
            return
        path = filedialog.asksaveasfilename(
            title="خروجی گفتگو", defaultextension=".txt",
            initialfile="aura-chat-%s.txt" % datetime.now().strftime("%Y%m%d-%H%M"),
            filetypes=[("متن", "*.txt"), ("همه", "*.*")])
        if not path:
            return
        try:
            name = self.settings.get("agent_name") or "آورا"
            with open(path, "w", encoding="utf-8") as f:
                f.write("گفتگو با %s — آورا v%s\n%s\n\n" % (
                    name, APP_VERSION, datetime.now().strftime("%Y/%m/%d %H:%M")))
                for msg in self.history:
                    who = "شما" if msg.get("role") == "user" else name
                    f.write("[%s]\n%s\n\n" % (who, msg.get("content") or ""))
            self.status_label.configure(text="خروجی ذخیره شد: %s" % os.path.basename(path))
        except Exception as exc:
            messagebox.showerror("خطا", "ذخیره خروجی ممکن نشد: %s" % exc)

    def attach_file(self):
        path = filedialog.askopenfilename(title="پیوست فایل", parent=self.root)
        if not path:
            return
        try:
            with open(path, "r", encoding="utf-8", errors="replace") as f:
                content = f.read()
        except Exception as exc:
            messagebox.showerror("خطا", "خواندن فایل ممکن نشد: %s" % exc)
            return
        note = "[محتوای فایل %s]\n%s\n\n" % (os.path.basename(path), content[:15000])
        self.entry.insert("1.0", note)
        self.status_label.configure(text="فایل پیوست شد: %s" % os.path.basename(path))

    def paste_clipboard(self):
        try:
            text = self.root.clipboard_get()
        except Exception:
            self.status_label.configure(text="کلیپ‌بورد متنی ندارد")
            return
        if text.strip():
            self.entry.insert("1.0", text.strip() + "\n\n")
            self.status_label.configure(text="از کلیپ‌بورد درج شد")


# --------------------------------------------------------------------------
# entry point
# --------------------------------------------------------------------------

def _show_splash(root, font):
    """A light splash: the orb breathing once, the name, then gone (~1s).
    Non-blocking and never in the user's way."""
    try:
        sw, sh = 300, 300
        win = tk.Toplevel(root)
        win.overrideredirect(True)
        win.configure(bg=BG, highlightthickness=2,
                      highlightbackground=_mix(ACCENT2, BG, 0.5))
        try:
            w = root.winfo_screenwidth()
            h = root.winfo_screenheight()
            win.geometry("%dx%d+%d+%d" % (sw, sh, (w - sw) // 2, (h - sh) // 2 - 40))
        except Exception:
            win.geometry("%dx%d" % (sw, sh))
        cv = tk.Canvas(win, width=sw, height=170, bg=BG, bd=0,
                       highlightthickness=0)
        cv.pack()

        # draw the orb with the same layering as AuraApp's, but standalone
        r_outer = 46.0
        cx = cy = sw / 2.0
        halo = cv.create_oval(cx - r_outer * 1.22, cy - r_outer * 1.22,
                              cx + r_outer * 1.22, cy + r_outer * 1.22,
                              outline=_mix(ACCENT2, BG, 0.55), width=2)
        segs = 24
        ring = [cv.create_arc(cx - r_outer, cy - r_outer, cx + r_outer,
                              cy + r_outer, start=i * (360.0 / segs),
                              extent=360.0 / segs + 1.5, style="arc",
                              outline=ACCENT2, width=2)
                for i in range(segs)]
        for frac, color in ((1.00, _mix(ACCENT3, BG, 0.30)),
                            (0.84, _mix(ACCENT3, ACCENT2, 0.35)),
                            (0.66, ACCENT2),
                            (0.46, _mix(ACCENT2, ACCENT1, 0.45)),
                            (0.28, _mix(ACCENT2, "#DFF6FF", 0.55))):
            r = r_outer * frac
            cv.create_oval(cx - r, cy - r, cx + r, cy + r, fill=color,
                           outline="")
        hr = r_outer * 0.20
        cv.create_oval(cx - r_outer * 0.38 - hr, cy - r_outer * 0.40 - hr,
                       cx - r_outer * 0.38 + hr, cy - r_outer * 0.40 + hr,
                       fill=_mix(ACCENT1, "#FFFFFF", 0.72), outline="")
        cv.create_text(cx, cy, text="✦", fill="#FFFFFF",
                       font=(font, 18, "bold"))
        tk.Label(win, text="آورا", bg=BG, fg=ACCENT3,
                 font=(font, 22, "bold")).pack()
        tk.Label(win, text="دستیار هوشمند شخصی تو", bg=BG, fg=MUTED,
                 font=(font, 9)).pack(pady=(2, 12))
        # a short breathing animation, then the real window takes over
        angle = [0.0]

        def beat():
            if not win.winfo_exists():
                return
            angle[0] = (angle[0] + 4.0) % 360.0
            for i, item in enumerate(ring):
                cv.itemconfig(
                    item, start=i * (360.0 / segs) + angle[0],
                    outline=aurora_color(
                        (i / float(segs) + angle[0] / 360.0) % 1.0))
            gr = r_outer * (1.22 + 0.10 * (0.5 + 0.5 * math.sin(time.time() * 3.2)))
            cv.coords(halo, cx - gr, cy - gr, cx + gr, cy + gr)
            win.after(60, beat)

        beat()
        return win
    except Exception:
        return None


def start_ui():
    import tkinter as tk
    import tkinter.ttk as ttk
    from tkinter import filedialog, messagebox, scrolledtext  # noqa: F401

    settings = load_json("settings.json", {})
    if "agent_name" not in settings:
        settings["agent_name"] = "آورا"
    memory = load_json("memory.json", [])
    history = load_json("history.json", [])
    agent = Agent(settings, memory)

    enable_dpi_awareness()
    root = tk.Tk()
    root.withdraw()

    # stash imports on the module namespace used by AuraApp
    globals()["tk"] = tk
    globals()["ttk"] = ttk
    globals()["messagebox"] = messagebox
    globals()["filedialog"] = filedialog

    splash = _show_splash(root, ui_font_family())

    app = AuraApp(root, settings, memory, history, agent)

    # composer (needs tk + app refs, built after everything else)
    composer = tk.Frame(root, bg=PANEL, highlightthickness=1,
                        highlightbackground=HAIR)
    composer.pack(fill="x", side="bottom", padx=10, pady=(2, 8))
    app.composer = composer
    app.entry = tk.Text(composer, bg=INPUT_BG, fg=TEXT, insertbackground=TEXT,
                        font=(app.font, 10), wrap="word", height=3, bd=0,
                        padx=10, pady=8, highlightthickness=0,
                        selectbackground=_mix(ACCENT2, BG, 0.45),
                        selectforeground="#FFFFFF")
    app.entry.pack(side="right", fill="both", expand=True, padx=(0, 6),
                   pady=6)

    def on_enter(event):
        if event.state & 0x1:  # Shift+Enter = newline
            return None
        app.send_message()
        return "break"

    app.entry.bind("<Return>", on_enter)
    app.entry.bind("<FocusIn>", lambda e: composer.configure(
        highlightbackground=ACCENT2, highlightthickness=2))
    app.entry.bind("<FocusOut>", lambda e: composer.configure(
        highlightbackground=HAIR, highlightthickness=1))
    app.entry.focus_set()

    attach_btn = tk.Menubutton(composer, text="پیوست ▾", bd=0, relief="flat",
                               bg=PANEL, fg=MUTED, font=(app.font, 9),
                               cursor="hand2", direction="above")
    attach_menu = tk.Menu(attach_btn, tearoff=0, bg=PANEL, fg=TEXT,
                          activebackground=PANEL2, activeforeground=TEXT, bd=0,
                          font=(app.font, 9))
    attach_menu.add_command(label="فایل متنی/کد", command=app.attach_file)
    attach_menu.add_command(label="درج از کلیپ‌بورد", command=app.paste_clipboard)
    attach_btn.configure(menu=attach_menu)
    attach_btn.pack(side="right", padx=4, pady=6)

    app.send_btn = AuraButton(composer, text="ارسال ➤", command=app._send_cmd,
                              bg=ACCENT2, fg="#FFFFFF",
                              font=(app.font, 10, "bold"), width=96, height=36)
    app.send_btn.pack(side="left", padx=6, pady=6)

    # reveal the real window, then retire the splash
    root.after(950, root.deiconify)
    if splash is not None:
        root.after(1250, splash.destroy)

    root.mainloop()


def main():
    if len(sys.argv) >= 4 and sys.argv[1] == "--run-code":
        sys.exit(run_code_mode(sys.argv[2], sys.argv[3]))
    start_ui()


if __name__ == "__main__":
    main()

"use strict";
/*
 * رندرر آورا — فقط UI؛ همهٔ داده از IPC امن (window.aura).
 * رشته‌های فارسی عین نسخهٔ پایتون/اندروید حفظ شده‌اند.
 */
import { createMascot } from "./mascot.js";
import { createSafeMarkdownRenderer } from "./safe-markdown.mjs";
import * as THREE from "./vendor/three.module.js";

window.__APP_RAN = true;
const $ = function (id) { return document.getElementById(id); };

const state = {
  version: "", // فقط از IPC (bootstrap) می‌آید؛ هیچ عدد نسخه‌ای اینجا هاردکد نمی‌شود (Finding 23)
  agentName: "آورا",
  busy: false,
  focused: true,
  autoSpeak: false,
  hasApiKey: false, // آیا کلید API کاربر ذخیره شده است (Finding 39)؛ خودِ کلید هرگز به رندرر نمی‌آید
  providerBaseUrl: "", // v9.13.0: پروایدر سفارشی (OpenAI-compatible)
  providerModel: "",
  streaming: false,
  streamBuf: "",
  streamReason: "",
  streamMsg: null,
  streamFoot: null,
  toolCount: 0,
  seconds: 0,
  secTimer: null,
  focusedComposer: false,
  sleepTimer: null,
};

/* برچسب‌های ابزار — از bootstrap می‌آیند (strings/fa.json از مسیر main)؛
   پیش از رسیدن bootstrap خالی است و addToolRow به نام ابزار برمی‌گردد. */
let TOOL_LABELS = {};

const SPINNER_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

/* پیام پاسخ خالی (Finding 17): وقتی مدل متن خالی برگرداند و هیچ ابزاری هم
   اجرا نشده، به‌جای سکوت کامل این حباب خطا نشان داده می‌شود. بدون تلاش مجدد
   خودکار — اگر سرویس مداوم خالی برگرداند، تلاش مجدد حلقه می‌شود. */
const EMPTY_ANSWER_MSG = "خطا: پاسخ خالی از سرویس رسید؛ دوباره تلاش کنید";

/* ------------------------------------------------------------ ماسکات‌ها */
const mascots = {
  mini: createMascot($("mascot-mini"), { portrait: true, pointerHost: document.body, onPoke: mascotPoke }),
  hero: null,
  voice: null,
  splash: createMascot($("splash-mascot"), { THREE: THREE, onPoke: function () {} }),
};

function mascotPoke(text) {
  const el = $("mascot-say");
  el.textContent = text;
  el.classList.remove("hidden");
  clearTimeout(mascotPoke.timer);
  mascotPoke.timer = setTimeout(function () { el.classList.add("hidden"); }, 1800);
}

/* ماسکات فقط وقتی روی صفحه است رندر می‌شود */
const mascotObserver = new IntersectionObserver(function (entries) {
  entries.forEach(function (en) {
    const key = en.target.dataset.mascot;
    if (mascots[key]) mascots[key].setVisible(en.isIntersecting);
  });
});
["mascot-mini", "mascot-hero", "mascot-voice", "splash-mascot"].forEach(function (id) {
  const el = $(id);
  if (el) mascotObserver.observe(el);
});

function setMascot(mode, data) {
  Object.keys(mascots).forEach(function (k) {
    if (mascots[k]) mascots[k].setState(mode, data);
  });
}

/* dispose نهایی ماسکات‌ها — Finding 27: کانتکست WebGL (مخصوصاً hero که در
   کل جلسه زنده می‌ماند) هنگام بستن پنجره آزاد می‌شود؛ نه با مخفی‌شدن welcome
   (showWelcome(false) عمداً dispose نمی‌کند — hero برای چت بعدی بازیافت می‌شود). */
window.addEventListener("beforeunload", function () {
  Object.keys(mascots).forEach(function (k) {
    if (mascots[k]) {
      mascots[k].dispose();
      mascots[k] = null;
    }
  });
});

/* خواب ماسکات هنگام بی‌فوکوسی طولانی — مثل اندروید (۴۵ ثانیه) */
function scheduleSleep() {
  if (state.sleepTimer) { clearTimeout(state.sleepTimer); state.sleepTimer = null; }
  if (state.busy || state.focused) return;
  state.sleepTimer = setTimeout(function () {
    state.sleepTimer = null;
    if (!state.focused && !state.busy) setMascot("sleep");
  }, 45000);
}
function wakeMascot() {
  if (state.sleepTimer) { clearTimeout(state.sleepTimer); state.sleepTimer = null; }
  if (!state.busy) setMascot("idle");
}

/* کنترل حلقهٔ ذرات — Finding 26: توقف کامل هنگام بی‌فوکوسی، نه فقط عدم رسم.
   initParticles این دو تابع را پر می‌کند؛ رویداد focus-change آن‌ها را صدا می‌زند. */
const particleLoop = { start: function () {}, stop: function () {} };

/* ------------------------------------------------------------ اتمسفر: ذرات */
function initParticles() {
  const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  if (reducedMotion && reducedMotion.matches) return;
  const cv = $("particles");
  const ctx = cv.getContext("2d");
  let W = 0, H = 0, stars = [];
  function resize() {
    W = cv.width = window.innerWidth;
    H = cv.height = window.innerHeight;
    stars = [];
    const n = Math.min(90, Math.floor(W * H / 22000));
    for (let i = 0; i < n; i++) {
      stars.push({
        x: Math.random() * W, y: Math.random() * H,
        r: Math.random() * 1.3 + 0.3,
        a: Math.random() * 0.5 + 0.15,
        tw: Math.random() * 0.0016 + 0.0006,
        ph: Math.random() * Math.PI * 2,
        vy: -(Math.random() * 0.05 + 0.012),
      });
    }
  }
  resize();
  window.addEventListener("resize", resize);
  let last = 0;
  let particleRaf = 0;
  function frame(now) {
    particleRaf = 0;
    if (!state.focused) return;              // بی‌فوکوس: حلقه زمان‌بندی تازه نمی‌گیرد
    if (now - last < 34) {                   // ~۳۰fps کافی است
      particleRaf = requestAnimationFrame(frame);
      return;
    }
    last = now;
    ctx.clearRect(0, 0, W, H);
    for (const s of stars) {
      s.ph += s.tw * 34;
      s.y += s.vy * 34 / 30;
      if (s.y < -4) { s.y = H + 4; s.x = Math.random() * W; }
      const alpha = s.a * (0.55 + 0.45 * Math.sin(s.ph));
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(190, 215, 255, " + alpha.toFixed(3) + ")";
      ctx.fill();
    }
    particleRaf = requestAnimationFrame(frame);
  }
  function startParticles() {
    if (!particleRaf && state.focused) particleRaf = requestAnimationFrame(frame);
  }
  function stopParticles() {
    if (particleRaf) { cancelAnimationFrame(particleRaf); particleRaf = 0; }
  }
  particleLoop.start = startParticles;
  particleLoop.stop = stopParticles;
  startParticles();
}

/* ------------------------------------------------------------ خوش‌آمد */
function greetingText() {
  const h = new Date().getHours();
  return (h >= 5 && h < 12) ? "صبح بخیر!" :
         (h >= 12 && h < 17) ? "ظهر بخیر!" :
         (h >= 17 && h < 21) ? "عصر بخیر!" : "شب بخیر!";
}

function showWelcome(show) {
  const w = $("welcome");
  if (show) {
    w.classList.remove("hidden");
    $("greeting").textContent = greetingText();
    $("greeting-sub").textContent = "من " + state.agentName + " هستم. امروز از کجا شروع کنیم؟";
    if (!mascots.hero) {
      mascots.hero = createMascot($("mascot-hero"), { portrait: true, pointerHost: $("welcome"), onPoke: mascotPoke });
      $("mascot-hero").dataset.mascot = "hero";
      mascotObserver.observe($("mascot-hero"));
    }
  } else {
    w.classList.add("hidden");
  }
}

function buildChips(suggestions) {
  const box = $("chips");
  box.innerHTML = "";
  (suggestions || []).forEach(function (suggestion) {
    const { text, title, icon } = typeof suggestion === "string" ? { text: suggestion } : suggestion;
    const b = document.createElement("button");
    b.className = "chip";
    if (title) {
      b.dataset.icon = icon;
      const label = document.createElement("strong");
      label.textContent = title;
      b.appendChild(label);
    }
    const prompt = document.createElement("span");
    prompt.textContent = text;
    b.appendChild(prompt);
    b.addEventListener("click", function () {
      $("entry").value = text;
      $("entry").focus();
      autosize();
      doSend();
    });
    box.appendChild(b);
  });
}

/* ------------------------------------------------------------ مارک‌داون */
const md = window.marked;
const safeMarkdownRenderer = createSafeMarkdownRenderer();
md.setOptions({ breaks: true, gfm: true, renderer: safeMarkdownRenderer });

function renderMarkdown(text) {
  const html = md.parse(text || "");
  const holder = document.createElement("div");
  holder.innerHTML = html;
  /* بلوک کد → قاب با هدر زبان + دکمهٔ کپی */
  holder.querySelectorAll("pre code").forEach(function (code) {
    const pre = code.parentElement;
    const lang = (code.className.match(/language-([\w+-]+)/) || [null, "کد"])[1];
    const wrap = document.createElement("div");
    wrap.className = "code-block";
    const head = document.createElement("div");
    head.className = "code-head";
    const label = document.createElement("span");
    label.className = "code-lang";
    label.textContent = lang;
    const copy = document.createElement("button");
    copy.className = "code-copy";
    copy.textContent = "کپی";
    copy.addEventListener("click", function () {
      navigator.clipboard.writeText(code.textContent).then(function () {
        copy.textContent = "کپی شد ✓";
        setTimeout(function () { copy.textContent = "کپی"; }, 1500);
      });
    });
    head.appendChild(label);
    head.appendChild(copy);
    pre.replaceWith(wrap);
    wrap.appendChild(head);
    wrap.appendChild(pre);
  });
  /* کد inline */
  holder.querySelectorAll("code").forEach(function (code) {
    if (code.parentElement.tagName !== "PRE" && !code.classList.contains("inline")) {
      code.classList.add("inline");
    }
  });
  /* لینک‌ها بیرون باز شوند */
  holder.querySelectorAll("a").forEach(function (a) {
    a.setAttribute("target", "_blank");
    a.setAttribute("rel", "noopener");
  });
  return holder;
}

/* ------------------------------------------------------------ اسکرول چت */
function scrollBottom(force) {
  const box = $("chat-scroll");
  if (!force && box.scrollHeight - box.scrollTop - box.clientHeight > 160) return;
  box.scrollTo({ top: box.scrollHeight, behavior: "smooth" });
}

/* ------------------------------------------------------------ ردیف پیام */
function addMessageRow(kind, who) {
  const row = document.createElement("div");
  row.className = "message-row " + kind;
  const label = document.createElement("div");
  label.className = "message-who";
  label.textContent = who;
  row.appendChild(label);
  $("messages").appendChild(row);
  return row;
}

function addUserMessage(text) {
  const row = addMessageRow("user", "شما");
  const bub = document.createElement("div");
  bub.className = "bubble-user";
  bub.textContent = text;
  row.appendChild(bub);
  scrollBottom(true);
}

function addAgentBubble(text, opts) {
  const o = opts || {};
  const row = addMessageRow("agent", state.agentName);
  const bub = document.createElement("div");
  bub.className = "bubble-agent" + (o.error ? " error" : "");
  if (o.error) {
    bub.textContent = text;
    row.appendChild(bub);
    scrollBottom();
    return { row: row, bub: bub };
  }
  bub.appendChild(renderMarkdown(text));
  const foot = document.createElement("div");
  foot.className = "msg-foot";
  const copyBtn = document.createElement("button");
  copyBtn.className = "foot-btn";
  copyBtn.textContent = "کپی پاسخ";
  copyBtn.addEventListener("click", function () {
    navigator.clipboard.writeText(text).then(function () { toast("کپی شد"); });
  });
  foot.appendChild(copyBtn);
  const speakBtn = document.createElement("button");
  speakBtn.className = "foot-btn";
  speakBtn.textContent = "🔊 خواندن با صدا";
  speakBtn.addEventListener("click", function () { speakText(text); });
  foot.appendChild(speakBtn);
  bub.appendChild(foot);
  row.appendChild(bub);
  scrollBottom();
  return { row: row, bub: bub, foot: foot };
}

/* ------------------------------------------------------------ ردیف ابزار: قرص با اسپینر ⠋⠙⠹ و ✓ سبز */
function addToolRow(name) {
  const label = TOOL_LABELS[name] || name;
  const row = document.createElement("div");
  row.className = "tool-row";
  const spin = document.createElement("span");
  spin.className = "tool-spinner";
  spin.textContent = SPINNER_FRAMES[0];
  const lab = document.createElement("span");
  lab.className = "tool-label";
  lab.textContent = label;
  row.appendChild(spin);
  row.appendChild(lab);
  $("messages").appendChild(row);
  let i = 0;
  const timer = setInterval(function () {
    i = (i + 1) % SPINNER_FRAMES.length;
    spin.textContent = SPINNER_FRAMES[i];
  }, 90);
  row.dataset.timer = String(timer);
  scrollBottom();
  return row;
}

function finishToolRow(row, name) {
  if (!row) return;
  clearInterval(Number(row.dataset.timer));
  row.classList.add("done");
  const spin = row.querySelector(".tool-spinner");
  if (spin) {
    spin.textContent = "✓";
    spin.classList.add("tool-ok");
  }
  const lab = row.querySelector(".tool-label");
  if (lab && name && !TOOL_LABELS[name]) lab.textContent = name;
}

/* ------------------------------------------------------------ پاسخ استریم */
function startStreaming() {
  if (state.streamMsg) return;
  state.streaming = true;
  state.streamBuf = "";
  const row = addMessageRow("agent", state.agentName);
  const bub = document.createElement("div");
  bub.className = "bubble-agent streaming";
  const body = document.createElement("div");
  body.className = "stream-body";
  const caret = document.createElement("span");
  caret.className = "stream-caret";
  body.appendChild(caret);
  /* پیش‌نمایش زندهٔ تفکر (v9.6.0 — برابری با اندروید): تا اولین توکن
     reasoning مخفی است؛ با رسیدن توکن باز می‌شود و دمِ متن را نشان می‌دهد.
     در پایان، جای خود را به details کاملِ فوتر می‌دهد. */
  state.streamReason = "";
  const reasonDet = document.createElement("details");
  reasonDet.className = "reasoning reasoning-live hidden";
  const reasonSum = document.createElement("summary");
  reasonSum.textContent = "فرایند فکر ایجنت (زنده)";
  const reasonBody = document.createElement("div");
  reasonBody.className = "reasoning-body";
  reasonDet.appendChild(reasonSum);
  reasonDet.appendChild(reasonBody);
  bub.appendChild(reasonDet);
  bub.appendChild(body);
  row.appendChild(bub);
  state.streamMsg = { row: row, bub: bub, body: body, caret: caret, reasonDet: reasonDet, reasonBody: reasonBody };
}

/* توکن reasoning رسید: دمِ ۶۰۰ نویسهٔ آخر را زنده نشان بده (عین اندروید). */
function appendReasoning(text) {
  if (!state.streamMsg) startStreaming();
  state.streamReason += text;
  const sm = state.streamMsg;
  sm.reasonBody.textContent = state.streamReason.slice(-600);
  sm.reasonDet.classList.remove("hidden");
  sm.reasonDet.open = true;
  scrollBottom();
}

/* ------------------------------------------------------------ تروتل رندر استریم (Finding 19):
   هر دلتا نباید کل مارک‌داون را از نو پارس کند؛ رندر حداکثر یک بار در
   هر فریم انیمیشن انجام می‌شود و دلتاهای بین دو رندر در یک رندر ادغام
   می‌شوند. اگر rAF (مثلاً در پنجرهٔ بی‌فوکوس) شلیک نشد، تایمر ۵۰ms
   جایگزین رندر را انجام می‌دهد؛ هر کدام زودتر برسد دیگری را لغو می‌کند.
   renderMarkdown دست‌نخورده می‌ماند و finishStreaming همیشه رندر
   پایانی کامل را انجام می‌دهد. */
let streamRenderRaf = null;
let streamRenderFallback = null;

function flushStreamRender() {
  if (streamRenderRaf !== null) {
    if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(streamRenderRaf);
    streamRenderRaf = null;
  }
  if (streamRenderFallback !== null) {
    clearTimeout(streamRenderFallback);
    streamRenderFallback = null;
  }
  const sm = state.streamMsg;
  if (!sm) return;
  const nodes = renderMarkdown(state.streamBuf);
  sm.body.replaceChildren(...Array.from(nodes.childNodes), sm.caret);
  scrollBottom();
}

function scheduleStreamRender() {
  if (streamRenderRaf !== null || streamRenderFallback !== null) return; // یک رندر در صف است؛ دلتاهای بعدی با همان رندر می‌آیند
  if (typeof requestAnimationFrame === "function") {
    streamRenderRaf = requestAnimationFrame(function () {
      streamRenderRaf = null;
      flushStreamRender();
    });
  }
  streamRenderFallback = setTimeout(function () {
    streamRenderFallback = null;
    flushStreamRender();
  }, 50);
}

function cancelStreamRender() {
  if (streamRenderRaf !== null) {
    if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(streamRenderRaf);
    streamRenderRaf = null;
  }
  if (streamRenderFallback !== null) {
    clearTimeout(streamRenderFallback);
    streamRenderFallback = null;
  }
}

function appendDelta(delta) {
  if (!state.streamMsg) startStreaming();
  state.streamBuf += delta;
  scheduleStreamRender();
}

function finishStreaming(answer, reasoning, stopped, seconds) {
  cancelStreamRender();
  const sm = state.streamMsg;
  state.streamMsg = null;
  state.streaming = false;
  sm.caret.remove();
  if (sm.reasonDet) sm.reasonDet.remove(); // نسخهٔ زنده جایش را به details کامل فوتر می‌دهد
  const finalText = answer || state.streamBuf;
  sm.body.replaceChildren(renderMarkdown(finalText));
  sm.bub.classList.remove("streaming");
  const foot = document.createElement("div");
  foot.className = "msg-foot";
  const copyBtn = document.createElement("button");
  copyBtn.className = "foot-btn";
  copyBtn.textContent = "کپی پاسخ";
  copyBtn.addEventListener("click", function () {
    navigator.clipboard.writeText(finalText).then(function () { toast("کپی شد"); });
  });
  foot.appendChild(copyBtn);
  const speakBtn = document.createElement("button");
  speakBtn.className = "foot-btn";
  speakBtn.textContent = "🔊 خواندن با صدا";
  speakBtn.addEventListener("click", function () { speakText(finalText); });
  foot.appendChild(speakBtn);
  if (reasoning) {
    const det = document.createElement("details");
    det.className = "reasoning";
    const sum = document.createElement("summary");
    sum.textContent = "فرایند فکر ایجنت";
    const body = document.createElement("div");
    body.className = "reasoning-body";
    body.textContent = reasoning;
    det.appendChild(sum);
    det.appendChild(body);
    foot.appendChild(det);
  }
  const meta = document.createElement("span");
  meta.className = "thinking-note";
  meta.textContent = (stopped ? "⏹ متوقف شد" : "پایان") + " · " + (seconds || 0) + " ثانیه" +
    (state.toolCount ? " · " + state.toolCount + " ابزار" : "");
  foot.appendChild(meta);
  sm.bub.appendChild(foot);
  scrollBottom();
}

/* ------------------------------------------------------------ ارسال */
async function doSend() {
  if (state.busy) return;
  const entry = $("entry");
  const text = entry.value.trim();
  if (!text) return;
  entry.value = "";
  autosize();
  showWelcome(false);
  addUserMessage(text);
  setBusy(true);
  setMascot("thinking");
  const res = await window.aura.send(text);
  if (!res || !res.ok) {
    if (res && res.reason === "busy") toast("یکی در حال اجراست؛ اول صبر کن یا توقف بزن");
  }
}

function setBusy(busy) {
  state.busy = busy;
  $("btn-send").classList.toggle("stop", busy);
  $("send-icon").classList.toggle("hidden", busy);
  $("stop-icon").classList.toggle("hidden", !busy);
  $("btn-send").title = busy ? "توقف" : "ارسال";
  $("status-dot").classList.toggle("busy", busy);
  if (busy) {
    state.toolCount = 0;
    if (state.sleepTimer) { clearTimeout(state.sleepTimer); state.sleepTimer = null; }
    state.seconds = 0;
    setStatusText("در حال فکر کردن…", true);
    state.secTimer = setInterval(function () {
      state.seconds += 1;
      const dots = ".".repeat(1 + (state.seconds % 3));
      setStatusText("در حال کار" + dots + "  (" + state.seconds + " ثانیه)", true);
    }, 1000);
  } else {
    clearInterval(state.secTimer);
    setStatusText("آماده");
    scheduleSleep();
  }
}

function setStatusText(text, shimmer) {
  $("status-text").textContent = text;
  $("status-left").textContent = text;
  $("status-text").classList.toggle("shimmer", !!shimmer);
}

/* ------------------------------------------------------------ رویدادهای مغز */
window.aura.onEvent(function (kind, payload) {
  switch (kind) {
    case "delta":
      if (payload) { appendDelta(payload); setMascot("speaking"); }
      break;
    case "reason":
      if (payload) { appendReasoning(payload); setStatusText("در حال فکر کردن…", true); }
      break;
    case "tool":
      state.toolCount += 1;
      /* اگر ابزار قبلی هنوز تمام نشده (tool_done نیامده)، ردیفش را تمام کن تا
         اسپینرش برای همیشه نچرخد؛ activeTool تک‌مقداری است وگرنه ردیف قبلی گم می‌شود. */
      if (state.activeTool) {
        finishToolRow(state.activeTool.row, state.activeTool.name);
        state.activeTool = null;
      }
      state.activeTool = { name: payload, row: addToolRow(payload) };
      setMascot("thinking");
      break;
    case "tool_done":
      if (state.activeTool) {
        finishToolRow(state.activeTool.row, state.activeTool.name);
        state.activeTool = null;
        setMascot("success");
      }
      break;
    case "python-confirm":
      if (payload && payload.requestId) {
        confirmPythonRun(payload.code || "").then(function (decision) {
          window.aura.pythonConfirmReply({ requestId: payload.requestId, allowed: decision.allowed, always: decision.always });
        });
      }
      break;
    case "done":
      /* پایان دور: اگر tool_done هرگز نیامد، اسپینر فعال را همین‌جا تمام کن. */
      if (state.activeTool) {
        finishToolRow(state.activeTool.row, state.activeTool.name);
        state.activeTool = null;
      }
      if (state.streamMsg) {
        /* اگر هیچ متنی استریم نشده و پاسخ نهایی هم خالی است و ابزاری هم اجرا
           نشده، finishStreaming یک حباب خالی با فوتر می‌سازد — عملاً سکوت.
           به‌جایش ردیف خالی استریم را برمی‌داریم و یک حباب خطا نشان می‌دهیم. */
        const shown = (payload && payload.answer && payload.answer.trim()) || state.streamBuf.trim();
        if (!shown && !state.toolCount) {
          const sm = state.streamMsg;
          state.streamMsg = null;
          state.streaming = false;
          sm.row.remove();
          addAgentBubble(EMPTY_ANSWER_MSG, { error: true });
        } else {
          finishStreaming(payload.answer, payload.reasoning, payload.stopped, payload.seconds);
        }
      } else if (payload && payload.answer && payload.answer.trim()) addAgentBubble(payload.answer);
      else if (payload && !state.toolCount) addAgentBubble(EMPTY_ANSWER_MSG, { error: true });
      setMascot(payload && payload.stopped ? "idle" : "success");
      setBusy(false);
      if (state.autoSpeak && payload && payload.answer) speakText(payload.answer);
      break;
    case "error":
      try {
        if (state.activeTool) {
          finishToolRow(state.activeTool.row, state.activeTool.name);
          state.activeTool = null;
        }
        if (state.streamMsg) {
          cancelStreamRender(); // رندر معلق استریم نباید بعد از خطا کرسر حذف‌شده را برگرداند
          const sm = state.streamMsg;
          state.streamMsg = null;
          state.streaming = false;
          sm.caret.remove();
          if (sm.reasonDet) sm.reasonDet.remove();
          if (state.streamBuf.trim()) {
            sm.body.replaceChildren(renderMarkdown(state.streamBuf));
            sm.bub.classList.add("error");
          } else {
            sm.row.remove();
          }
        }
        addAgentBubble("خطا: " + payload, { error: true });
        setMascot("error");
      } finally {
        setBusy(false);
      }
      break;
    case "focus-change":
      state.focused = payload;
      document.body.classList.toggle("unfocused", !payload);
      if (payload) { wakeMascot(); particleLoop.start(); } else { scheduleSleep(); particleLoop.stop(); }
      break;
    case "status":
      setStatusText(payload);
      break;
    default:
      break;
  }
});

function autosize() {
  const el = $("entry");
  el.style.height = "auto";
  el.style.height = Math.min(el.scrollHeight, 180) + "px";
}
$("entry").addEventListener("input", autosize);
$("entry").addEventListener("focus", function () { $("composer").classList.add("focused"); state.focusedComposer = true; });
$("entry").addEventListener("blur", function () { $("composer").classList.remove("focused"); state.focusedComposer = false; });
$("entry").addEventListener("keydown", function (ev) {
  if (ev.key === "Enter" && !ev.shiftKey) {
    ev.preventDefault();
    doSend();
  }
});
$("btn-send").addEventListener("click", function () {
  if (state.busy) window.aura.stop();
  else doSend();
});
$("btn-attach").addEventListener("click", async function () {
  const res = await window.aura.attachFile();
  if (res && res.ok) {
    const note = "[محتوای فایل " + res.name + "]\n" + res.content + "\n\n";
    $("entry").value = note + $("entry").value;
    autosize();
    $("entry").focus();
    toast("فایل پیوست شد: " + res.name);
  } else if (res && res.reason) {
    toast(res.reason);
  }
});
$("btn-paste").addEventListener("click", async function () {
  const text = await window.aura.clipboardRead();
  if (text && text.trim()) {
    $("entry").value = text.trim() + "\n\n" + $("entry").value;
    autosize();
    $("entry").focus();
    toast("از کلیپ‌بورد درج شد");
  } else {
    toast("کلیپ‌بورد متنی ندارد");
  }
});

/* ------------------------------------------------------------ دکمه‌های هدر */
$("btn-new").addEventListener("click", async function () {
  if (!(await confirmDialog(
    "گفت‌وگوی جدید",
    "گفت‌وگوی فعلی از صفحه پاک شود؟ (تاریخچه ذخیره‌شده حذف می‌شود)"
  ))) return;
  await window.aura.newChat();
  $("messages").innerHTML = "";
  showWelcome(true);
  toast("گفت‌وگوی جدید آماده است");
  setMascot("success");
});
$("btn-export").addEventListener("click", async function () {
  const res = await window.aura.exportChat();
  if (res && res.ok) toast("خروجی ذخیره شد: " + res.path.split(/[\\/]/).pop());
  else if (res && res.reason && res.reason !== "canceled") toast(res.reason);
  else if (res && !res.ok && !res.reason) toast("گفتگویی برای خروجی گرفتن نیست");
});
$("btn-memory").addEventListener("click", openMemoryDialog);
$("btn-name").addEventListener("click", openRenameDialog);
$("btn-settings").addEventListener("click", openSettingsDialog);
$("btn-about").addEventListener("click", openAboutDialog);

/* ------------------------------------------------------------ میان‌برهای کیبورد (v9.6.0)
   Ctrl+N گفت‌وگوی جدید · Ctrl+E خروجی گفتگو · Ctrl+M حافظه · Ctrl+K فوکوس ورودی
   Esc توقف کار جاری / بستن حالت صوتی. روی window ثبت می‌شود تا در همهٔ
   حالت‌ها (حتی وقتی فوکوس روی ورودی نیست) کار کند. */
window.addEventListener("keydown", function (ev) {
  if (ev.key === "Escape") {
    if (state.busy) { ev.preventDefault(); window.aura.stop(); }
    else if (!$("voice-overlay").classList.contains("hidden")) {
      if ("speechSynthesis" in window) speechSynthesis.cancel();
      openVoiceOverlay(false);
    }
    return;
  }
  if (!(ev.ctrlKey || ev.metaKey) || ev.altKey) return;
  const k = (ev.key || "").toLowerCase();
  if (k === "n") { ev.preventDefault(); $("btn-new").click(); }
  else if (k === "e") { ev.preventDefault(); $("btn-export").click(); }
  else if (k === "m") { ev.preventDefault(); openMemoryDialog(); }
  else if (k === "k") { ev.preventDefault(); $("entry").focus(); }
});
$("btn-new").title = "گفت‌وگوی جدید (Ctrl+N)";
$("btn-export").title = "خروجی گفتگو (Ctrl+E)";
$("btn-memory").title = "حافظه بلندمدت (Ctrl+M)";

/* ------------------------------------------------------------ دیالوگ شیشه‌ای */
function openDialog(title, buildBody) {
  return new Promise(function (resolve) {
    const backdrop = $("dialog-backdrop");
    $("dialog-title").textContent = title;
    const body = $("dialog-body");
    body.innerHTML = "";
    const actions = $("dialog-actions");
    actions.innerHTML = "";
    const btnOk = document.createElement("button");
    btnOk.className = "glass-btn primary";
    btnOk.textContent = "ذخیره";
    const btnClose = document.createElement("button");
    btnClose.className = "glass-btn";
    btnClose.textContent = "بستن";
    actions.appendChild(btnOk);
    actions.appendChild(btnClose);
    buildBody(body, btnOk);
    let settled = false;
    function closeDialog(value) {
      if (settled) return;
      settled = true;
      backdrop.classList.add("hidden");
      resolve(value);
    }
    // شنوندهٔ btnOk بعد از buildBody ثبت می‌شود تا کالبک ذخیرهٔ فراخوان
    // (مثل memorySave / agentRename) پیش از حل شدن Promise اجرا شده باشد.
    btnOk.addEventListener("click", function () { closeDialog(true); });
    btnClose.addEventListener("click", function () { closeDialog(false); });
    backdrop.classList.remove("hidden");
  });
}

function confirmDialog(title, message) {
  return new Promise(function (resolve) {
    const backdrop = $("dialog-backdrop");
    $("dialog-title").textContent = title;
    const body = $("dialog-body");
    body.innerHTML = "";
    const p = document.createElement("div");
    p.textContent = message;
    body.appendChild(p);
    const actions = $("dialog-actions");
    actions.innerHTML = "";
    const btnYes = document.createElement("button");
    btnYes.className = "glass-btn danger";
    btnYes.textContent = "پاک کردن";
    const btnNo = document.createElement("button");
    btnNo.className = "glass-btn";
    btnNo.textContent = "انصراف";
    actions.appendChild(btnYes);
    actions.appendChild(btnNo);
    btnYes.addEventListener("click", function () { backdrop.classList.add("hidden"); resolve(true); });
    btnNo.addEventListener("click", function () { backdrop.classList.add("hidden"); resolve(false); });
    backdrop.classList.remove("hidden");
  });
}

function confirmPythonRun(code) {
  return new Promise(function (resolve) {
    const backdrop = $("dialog-backdrop");
    $("dialog-title").textContent = "اجرای کد پایتون؟";
    const body = $("dialog-body");
    body.innerHTML = "";
    const warn = document.createElement("div");
    warn.className = "hint strong";
    /* v9.12.0: هشدار صریح‌تر — کد می‌تواند به کل دادهٔ این کاربر (نه فقط
       فضای کاری اپ) دسترسی پیدا کند. */
    warn.textContent = "ایجنت می‌خواهد این کد را روی همین کامپیوتر با اختیارات کامل کاربر اجرا کند. کد می‌تواند هر فایلی را بخواند/بنویسد/حذف کند (از جمله کلید API اپ و اسناد شما) و به اینترنت وصل شود. پیش از اجازه حتماً کد را بخوان.";
    body.appendChild(warn);
    const pre = document.createElement("pre");
    pre.className = "py-confirm-code";
    pre.textContent = code;
    body.appendChild(pre);
    /* v9.12.0: گزینهٔ «همیشه برای این نشست اجازه بده» حذف شد — هر اجرا
       باید مستقلاً تأیید مثبت بگیرد؛ یک تأیید اشتباه نباید به اجرای
       دلخواهِ بی‌سؤال برای کل نشست تبدیل شود. */
    const actions = $("dialog-actions");
    actions.innerHTML = "";
    const btnYes = document.createElement("button");
    btnYes.className = "glass-btn primary";
    btnYes.textContent = "فقط این بار اجرا کن";
    const btnNo = document.createElement("button");
    btnNo.className = "glass-btn";
    btnNo.textContent = "لغو";
    actions.appendChild(btnYes);
    actions.appendChild(btnNo);
    btnYes.addEventListener("click", function () { backdrop.classList.add("hidden"); resolve({ allowed: true, always: false }); });
    btnNo.addEventListener("click", function () { backdrop.classList.add("hidden"); resolve({ allowed: false, always: false }); });
    backdrop.classList.remove("hidden");
  });
}

async function openMemoryDialog() {
  const facts = await window.aura.memoryGet();
  await openDialog("حافظه بلندمدت ایجنت", function (body, btnOk) {
    const hint = document.createElement("div");
    hint.className = "hint";
    hint.textContent = "هر واقعیت درباره کاربر در یک خط — بین گفتگوها یادش می‌ماند:";
    body.appendChild(hint);
    const list = document.createElement("div");
    list.className = "mem-list";
    function renderList(items) {
      list.innerHTML = "";
      items.forEach(function (fact, idx) {
        const item = document.createElement("div");
        item.className = "mem-item";
        const span = document.createElement("span");
        span.className = "mem-fact";
        span.textContent = fact;
        const del = document.createElement("button");
        del.className = "mem-del";
        del.textContent = "✕";
        del.title = "حذف از حافظه";
        del.addEventListener("click", function () {
          items.splice(idx, 1);
          renderList(items);
        });
        item.appendChild(span);
        item.appendChild(del);
        list.appendChild(item);
      });
      if (!items.length) {
        const empty = document.createElement("div");
        empty.className = "hint";
        empty.textContent = "(خالی — هنوز چیزی یادش نمانده)";
        list.appendChild(empty);
      }
    }
    const items = (facts || []).slice();
    renderList(items);
    body.appendChild(list);
    btnOk.addEventListener("click", async function () {
      const res = await window.aura.memorySave(items);
      $("dialog-backdrop").classList.add("hidden");
      let msg = "حافظه ذخیره شد (" + res.count + " مورد)";
      if (res.truncated) msg += " — " + res.truncated + " مورد بلند کوتاه شد";
      if (res.evicted) msg += " — " + res.evicted + " مورد قدیمی حذف شد";
      toast(msg);
    });
  });
}

async function openRenameDialog() {
  const current = state.agentName;
  await openDialog("نام ایجنت", function (body, btnOk) {
    const input = document.createElement("input");
    input.type = "text";
    input.value = current;
    input.maxLength = 40;
    body.appendChild(input);
    btnOk.addEventListener("click", async function () {
      const res = await window.aura.agentRename(input.value);
      state.agentName = res.agentName;
      $("agent-title").textContent = res.agentName;
      $("dialog-backdrop").classList.add("hidden");
      toast("نام ایجنت شد: " + res.agentName);
    });
  });
}

/* ------------------------------------------------------------ تنظیمات */
function openSettingsDialog() {
  openDialog("تنظیمات", function (body, btnOk) {
    btnOk.textContent = "بستن";
    const label = document.createElement("label");
    label.className = "py-confirm-always"; // استایل آمادهٔ برچسب+چک‌باکس در دیالوگ
    const box = document.createElement("input");
    box.type = "checkbox";
    box.id = "auto-speak-toggle";
    box.checked = state.autoSpeak;
    /* عین اندروید (SettingsScreen): تغییر سوییچ همان‌جا در settings.json
       ذخیره می‌شود؛ state هم همان‌جا به‌روز می‌شود تا هندلر done بخواند. */
    box.addEventListener("change", async function () {
      state.autoSpeak = box.checked;
      await window.aura.setAutoSpeak(box.checked);
    });
    label.appendChild(box);
    const span = document.createElement("span");
    span.textContent = "خواندن خودکار جواب‌ها";
    label.appendChild(span);
    body.appendChild(label);
    const hint = document.createElement("div");
    hint.className = "hint";
    hint.textContent = "هر پاسخ نهایی با صدا خوانده می‌شود";
    body.appendChild(hint);
    /* کلید API خود کاربر (Finding 39): فیلد رمز؛ با تغییر، همان‌جا در
       settings.json ذخیره می‌شود (عین چک‌باکس autoSpeak) و از پیام بعدی
       روی درخواست‌های سرویس اصلی فرستاده می‌شود — بدون راه‌اندازی دوباره.
       خودِ کلید هرگز از فرایند اصلی به رندرر برنمی‌گردد، پس فیلد خالی
       شروع می‌شود و فقط نشان می‌دهد که کلیدی ذخیره شده است یا نه؛ برای
       عوض‌کردن، کلید تازه را بنویس و برای پاک‌کردن، فیلد را خالی بگذار. */
    const keyLabel = document.createElement("div");
    keyLabel.textContent = "کلید API خودت";
    body.appendChild(keyLabel);
    const keyInput = document.createElement("input");
    keyInput.type = "password";
    keyInput.id = "api-key-input";
    keyInput.value = "";
    keyInput.autocomplete = "off";
    keyInput.placeholder = state.hasApiKey
      ? "کلید ذخیره شده است — برای عوض‌کردن، کلید تازه بنویس"
      : "خالی = حالت رایگان بدون کلید";
    keyInput.addEventListener("change", async function () {
      const value = keyInput.value.trim();
      await window.aura.setApiKey(value);
      state.hasApiKey = value.length > 0;
      keyInput.value = "";
    });
    body.appendChild(keyInput);
    const keyHint = document.createElement("div");
    keyHint.className = "hint";
    keyHint.textContent = "خالی = حالت رایگان بدون کلید؛ کلید فقط روی همین کامپیوتر ذخیره می‌شود و هرگز به رابط کاربری برگردانده نمی‌شود";
    body.appendChild(keyHint);
    /* پروایدر سفارشی (v9.13.0): آدرس سرور OpenAI-compatible و نام مدل —
       با تغییر همان‌جا در settings.json ذخیره می‌شود و از پیام بعدی، ایجنت
       به‌جای سرویس رایگان از آن استفاده می‌کند؛ خالی = سرویس پیش‌فرض. */
    const provLabel = document.createElement("div");
    provLabel.textContent = "هوش مصنوعی دلخواه (پروایدر سفارشی)";
    body.appendChild(provLabel);
    const urlInput = document.createElement("input");
    urlInput.type = "text";
    urlInput.id = "provider-url-input";
    urlInput.value = state.providerBaseUrl;
    urlInput.placeholder = "آدرس سرور (مثلاً https://api.example.com/v1)";
    body.appendChild(urlInput);
    const modelInput = document.createElement("input");
    modelInput.type = "text";
    modelInput.id = "provider-model-input";
    modelInput.value = state.providerModel;
    modelInput.placeholder = "نام مدل";
    body.appendChild(modelInput);
    const provHint = document.createElement("div");
    provHint.className = "hint";
    provHint.textContent = "کاملاً اختیاری؛ خالی = سرویس رایگان پیش‌فرض. کلید این سرویس را از فیلد «کلید API خودت» بده.";
    body.appendChild(provHint);
    urlInput.addEventListener("change", function () { saveProvider(); });
    modelInput.addEventListener("change", function () { saveProvider(); });
    async function saveProvider() {
      const res = await window.aura.setProvider(urlInput.value, modelInput.value);
      state.providerBaseUrl = res.baseUrl;
      state.providerModel = res.model;
    }
    /* مهارت‌های یادگرفته‌شده (v9.13.0): نمایشِ فقط‌خواندنی + پاک‌کردن؛
       مشاهدهٔ مستقیمِ نتیجهٔ حلقهٔ یادگیری ایجنت. */
    const skLabel = document.createElement("div");
    skLabel.textContent = "مهارت‌های یادگرفته‌شده";
    body.appendChild(skLabel);
    const skList = document.createElement("div");
    skList.className = "mem-list";
    body.appendChild(skList);
    const skEmpty = document.createElement("div");
    skEmpty.className = "hint";
    skEmpty.textContent = "(هیچ مهارتی یاد گرفته نشده)";
    function renderSkills(skills) {
      skList.innerHTML = "";
      if (!skills || !skills.length) { skList.appendChild(skEmpty); return; }
      skills.forEach(function (s) {
        const item = document.createElement("div");
        item.className = "mem-item";
        const span = document.createElement("span");
        span.className = "mem-fact";
        span.textContent = s.name + " — " + (s.description || "");
        item.appendChild(span);
        skList.appendChild(item);
      });
    }
    (async function () { if (window.aura.skillsGet) renderSkills(await window.aura.skillsGet()); })();
    const skClear = document.createElement("button");
    skClear.textContent = "پاک کردن همه مهارت‌ها";
    skClear.style.cssText = "margin-top:6px;background:transparent;color:var(--danger);border:1px solid var(--hairline);border-radius:10px;padding:6px 12px;cursor:pointer;font-size:12.5px;";
    skClear.addEventListener("click", async function () {
      if (window.aura.skillsClear) await window.aura.skillsClear();
      renderSkills([]);
      toast("همه مهارت‌ها پاک شدند");
    });
    body.appendChild(skClear);
  });
}

function openAboutDialog() {
  openDialog("درباره آورا", function (body, btnOk) {
    body.classList.add("about-body");
    btnOk.textContent = "بستن";
    const wrap = document.createElement("div");
    const name = document.createElement("div");
    name.className = "about-name";
    name.textContent = "آورا — Aura v" + state.version;
    wrap.appendChild(name);
    const sub = document.createElement("div");
    sub.className = "about-sub";
    sub.textContent = "دستیار هوشمند شخصی تو روی ویندوز";
    wrap.appendChild(sub);
    const list = document.createElement("div");
    list.className = "about-list";
    const lines = [
      "قابلیت‌ها:",
      "• تحقیق زنده در وب با ذکر منابع و خواندن کامل صفحات",
      "• اجرای واقعی پایتون روی همین کامپیوتر + نوشتن و خواندن فایل",
      "• ساخت تصویر با هوش مصنوعی (باز شدن خودکار)",
      "• آب‌وهوای زنده، نرخ ارز، قیمت رمزارز، خلاصه ویکی‌پدیا",
      "• ماشین‌حساب دقیق، تبدیل واحد، ساخت QR کد",
      "• حافظه بلندمدت، پاسخ استریم زنده، پیش‌نمایش زندهٔ تفکر، حالت توقف",
      "",
      "میان‌برها: Ctrl+N گفت‌وگوی جدید · Ctrl+E خروجی · Ctrl+M حافظه · Ctrl+K ورودی · Esc توقف",
      "",
      "مغز: سرویس رایگان بدون کلید با پشتیبان خودکار.",
      "داده‌ها در %APPDATA%\\Aura نگهداری می‌شوند.",
    ];
    lines.forEach(function (line, i) {
      if (i > 0) list.appendChild(document.createElement("br"));
      if (line) list.appendChild(document.createTextNode(line));
    });
    wrap.appendChild(list);
    body.appendChild(wrap);
    btnOk.addEventListener("click", function () {
      $("dialog-backdrop").classList.add("hidden");
    });
  });
}

/* ------------------------------------------------------------ صدا (TTS) */
function speakText(text) {
  if (!("speechSynthesis" in window)) {
    toast("خواندن با صدا روی این سیستم پشتیبانی نمی‌شود");
    return;
  }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(String(text).slice(0, 3000));
  u.lang = "fa-IR";
  const voices = speechSynthesis.getVoices();
  const fa = voices.find(function (v) { return (v.lang || "").indexOf("fa") === 0; });
  if (fa) u.voice = fa;
  u.onstart = function () { openVoiceOverlay(true, text); };
  u.onend = function () { openVoiceOverlay(false); setMascot("idle"); };
  u.onerror = function () { openVoiceOverlay(false); toast("صدای فارسی روی این سیستم نصب نیست"); };
  speechSynthesis.speak(u);
}

function openVoiceOverlay(show, text) {
  const ov = $("voice-overlay");
  if (show) {
    if (!mascots.voice) {
      mascots.voice = createMascot($("mascot-voice"), { THREE: THREE, onPoke: mascotPoke });
      $("mascot-voice").dataset.mascot = "voice";
      mascotObserver.observe($("mascot-voice"));
    }
    $("voice-text").textContent = text || "";
    ov.classList.remove("hidden");
    setMascot("speaking");
  } else {
    ov.classList.add("hidden");
  }
}
$("btn-voice-stop").addEventListener("click", function () {
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  openVoiceOverlay(false);
});
$("voice-overlay").addEventListener("click", function (ev) {
  if (ev.target === this) openVoiceOverlay(false);
});

/* ------------------------------------------------------------ توست */
function toast(text) {
  const el = $("toast");
  el.textContent = text;
  el.classList.remove("hidden");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(function () { el.classList.add("hidden"); }, 2200);
}

/* ------------------------------------------------------------ شروع */
async function boot() {
  initParticles();
  const data = await window.aura.bootstrap();
  state.version = data.version;
  state.agentName = data.agentName;
  state.autoSpeak = data.autoSpeak === true;
  state.hasApiKey = data.hasApiKey === true;
  state.providerBaseUrl = data.providerBaseUrl || "";
  state.providerModel = data.providerModel || "";
  TOOL_LABELS = data.toolLabels || {};
  $("agent-title").textContent = state.agentName;
  $("status-right").textContent = "آورا v" + data.version + " — داده‌ها در %APPDATA%\\Aura";
  buildChips(data.suggestions);

  /* بازپخش تاریخچه (عین پایتون) */
  if (data.history && data.history.length) {
    showWelcome(false);
    for (const msg of data.history) {
      if (msg.role === "user") addUserMessage(msg.content);
      else if (msg.error) addAgentBubble(msg.content || "", { error: true });
      else addAgentBubble(msg.content || "");
    }
  } else {
    showWelcome(true);
  }

  /* اسپلش ~۱ ثانیه، بدون معطلکردن کاربر */
  setTimeout(function () {
    $("splash").classList.add("gone");
    mascots.splash.dispose();
    $("app").classList.remove("hidden");
    $("entry").focus();
  }, 1050);
}

/* توابع UI برای سموک/اسکرین‌شات (فقط دسترسی DOM — هیچ Nodeای) */
window.__ui = {
  addUserMessage: addUserMessage,
  addAgentBubble: addAgentBubble,
  addToolRow: addToolRow,
  finishToolRow: finishToolRow,
  showWelcome: showWelcome,
};

boot();

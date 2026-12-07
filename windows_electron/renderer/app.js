"use strict";
/*
 * رندرر آورا — فقط UI؛ همهٔ داده از IPC امن (window.aura).
 * رشته‌های فارسی عین نسخهٔ پایتون/اندروید حفظ شده‌اند.
 */
import { createMascot } from "./mascot.js";
import { createSafeMarkdownRenderer } from "./safe-markdown.mjs";
import * as THREE from "../node_modules/three/build/three.module.js";

window.__APP_RAN = true;
const $ = function (id) { return document.getElementById(id); };

const state = {
  version: "9.5.0",
  agentName: "آورا",
  busy: false,
  focused: true,
  autoSpeak: false,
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

const TOOL_LABELS = {
  web_search: "جستجوی وب",
  web_fetch: "خواندن صفحه",
  generate_image: "ساخت تصویر",
  run_python: "اجرای کد پایتون",
  write_file: "ذخیره فایل",
  read_file: "خواندن فایل",
  get_weather: "آب‌وهوا",
  get_exchange_rate: "نرخ ارز",
  wikipedia_summary: "ویکی‌پدیا",
  remember: "ذخیره در حافظه",
  get_time: "ساعت",
};

const SPINNER_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

/* ------------------------------------------------------------ ماسکات‌ها */
const mascots = {
  mini: createMascot($("mascot-mini"), { THREE: THREE, pointerHost: document.body, onPoke: mascotPoke }),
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
document.querySelectorAll("[data-mascot]");

function setMascot(mode, data) {
  Object.keys(mascots).forEach(function (k) {
    if (mascots[k]) mascots[k].setState(mode, data);
  });
}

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

/* ------------------------------------------------------------ اتمسفر: ذرات */
function initParticles() {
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
  function frame(now) {
    requestAnimationFrame(frame);
    if (!state.focused) return;              // بی‌فوکوس: توقف کامل
    if (now - last < 34) return;             // ~۳۰fps کافی است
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
  }
  requestAnimationFrame(frame);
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
    $("greeting-sub").textContent = "من " + state.agentName + " هستم، دستیار هوشمند تو. هر چیزی لازم داری — تحقیق وب، کد پایتون، عکس، آب‌وهوا و صدها کار دیگر — فقط بگو.";
    if (!mascots.hero) {
      mascots.hero = createMascot($("mascot-hero"), { THREE: THREE, pointerHost: $("welcome"), onPoke: mascotPoke });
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
  (suggestions || []).forEach(function (text) {
    const b = document.createElement("button");
    b.className = "chip";
    b.textContent = text;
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
  bub.appendChild(body);
  row.appendChild(bub);
  state.streamMsg = { row: row, bub: bub, body: body, caret: caret };
}

function appendDelta(delta) {
  if (!state.streamMsg) startStreaming();
  state.streamBuf += delta;
  const sm = state.streamMsg;
  const nodes = renderMarkdown(state.streamBuf);
  sm.body.replaceChildren(...Array.from(nodes.childNodes), sm.caret);
  scrollBottom();
}

function finishStreaming(answer, reasoning, stopped, seconds) {
  const sm = state.streamMsg;
  state.streamMsg = null;
  state.streaming = false;
  sm.caret.remove();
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
      if (payload) setStatusText("در حال فکر کردن…", true);
      break;
    case "tool":
      state.toolCount += 1;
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
    case "done":
      if (state.streamMsg) finishStreaming(payload.answer, payload.reasoning, payload.stopped, payload.seconds);
      else if (payload && payload.answer) addAgentBubble(payload.answer);
      setMascot(payload && payload.stopped ? "idle" : "success");
      setBusy(false);
      if (state.autoSpeak && payload && payload.answer) speakText(payload.answer);
      break;
    case "error":
      if (state.activeTool) {
        finishToolRow(state.activeTool.row, state.activeTool.name);
        state.activeTool = null;
      }
      if (state.streamMsg) {
        const sm = state.streamMsg;
        state.streamMsg = null;
        state.streaming = false;
        sm.caret.remove();
        if (state.streamBuf.trim()) {
          sm.span.replaceChildren(renderMarkdown(state.streamBuf));
          sm.bub.classList.add("error");
        } else {
          sm.row.remove();
        }
      }
      addAgentBubble("خطا: " + payload, { error: true });
      setMascot("error");
      setBusy(false);
      break;
    case "focus-change":
      state.focused = payload;
      document.body.classList.toggle("unfocused", !payload);
      if (payload) wakeMascot(); else scheduleSleep();
      break;
    case "status":
      setStatusText(payload);
      break;
    default:
      break;
  }
});

/* -----------

"use strict";
/*
 * ریاضی و تبدیل واحد آفلاین — v9.6.0 (ابزارهای calculate و unit_convert).
 * بدون eval و بدون شبکه: توکنایزر + پارسر بازگشتی با اولویت عملگرها.
 * رفتار و رشته‌های فارسی عین همتای Kotlin (Tools.kt) است تا دو پلتفرم
 * یک جواب بدهند. توابع مثلثاتی بر حسب رادیان‌اند.
 */

/* ---------- ماشین‌حساب امن ---------- */
const CALC_FUNCS = {
  sqrt: { arity: 1 }, abs: { arity: 1 }, sin: { arity: 1 }, cos: { arity: 1 },
  tan: { arity: 1 }, asin: { arity: 1 }, acos: { arity: 1 }, atan: { arity: 1 },
  ln: { arity: 1 }, log: { arity: 1 }, log2: { arity: 1 }, exp: { arity: 1 },
  floor: { arity: 1 }, ceil: { arity: 1 }, round: { arity: 1 },
  pow: { arity: 2 }, min: { arity: -1 }, max: { arity: -1 },
};
const CALC_CONSTS = { pi: Math.PI, e: Math.E, tau: Math.PI * 2 };

function calcError(msg) { const e = new Error("خطا: " + msg); e.calc = true; return e; }

function tokenizeCalc(src) {
  const tokens = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) { i += 1; continue; }
    if (/[0-9.]/.test(ch)) {
      let j = i;
      while (j < src.length && /[0-9.]/.test(src[j])) j += 1;
      const raw = src.slice(i, j);
      if (!/^\d+(\.\d+)?$|^\.\d+$/.test(raw)) throw calcError("عدد نامعتبر «" + raw + "»");
      tokens.push({ t: "num", v: parseFloat(raw) });
      i = j;
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let j = i;
      while (j < src.length && /[a-zA-Z0-9_]/.test(src[j])) j += 1;
      tokens.push({ t: "id", v: src.slice(i, j).toLowerCase() });
      i = j;
      continue;
    }
    if ("+-*/%^(),".indexOf(ch) !== -1) { tokens.push({ t: ch }); i += 1; continue; }
    throw calcError("نویسهٔ غیرمجاز «" + ch + "» در عبارت");
  }
  return tokens;
}

function applyFunc(name, args) {
  const spec = CALC_FUNCS[name];
  if (!spec) throw calcError("تابع ناشناخته «" + name + "»");
  if (spec.arity === -1) {
    if (!args.length) throw calcError("تابع " + name + " دست‌کم یک آرگومان می‌خواهد");
  } else if (args.length !== spec.arity) {
    throw calcError("تابع " + name + " دقیقاً " + spec.arity + " آرگومان می‌خواهد");
  }
  const x = args[0];
  let out;
  switch (name) {
    case "sqrt": if (x < 0) throw calcError("ریشهٔ عدد منفی تعریف نشده است"); out = Math.sqrt(x); break;
    case "abs": out = Math.abs(x); break;
    case "sin": out = Math.sin(x); break;
    case "cos": out = Math.cos(x); break;
    case "tan": out = Math.tan(x); break;
    case "asin": case "acos":
      if (x < -1 || x > 1) throw calcError("ورودی " + name + " باید بین ۱- و ۱ باشد");
      out = name === "asin" ? Math.asin(x) : Math.acos(x);
      break;
    case "atan": out = Math.atan(x); break;
    case "ln": if (x <= 0) throw calcError("لگاریتم عدد نامثبت تعریف نشده است"); out = Math.log(x); break;
    case "log": if (x <= 0) throw calcError("لگاریتم عدد نامثبت تعریف نشده است"); out = Math.log10(x); break;
    case "log2": if (x <= 0) throw calcError("لگاریتم عدد نامثبت تعریف نشده است"); out = Math.log2(x); break;
    case "exp": out = Math.exp(x); break;
    case "floor": out = Math.floor(x); break;
    case "ceil": out = Math.ceil(x); break;
    case "round": out = Math.round(x); break;
    case "pow": out = Math.pow(args[0], args[1]); break;
    case "min": out = Math.min.apply(null, args); break;
    case "max": out = Math.max.apply(null, args); break;
    default: throw calcError("تابع ناشناخته «" + name + "»");
  }
  if (!Number.isFinite(out)) throw calcError("نتیجه خارج از بازهٔ مجاز است");
  return out;
}

function evalExpression(src) {
  const tokens = tokenizeCalc(src);
  let pos = 0;
  function peek() { return tokens[pos]; }
  function take() { return tokens[pos++]; }
  function expect(t) {
    const tok = take();
    if (!tok || tok.t !== t) throw calcError(t === ")" ? "پرانتز بستهٔ «)» پیدا نشد" : "«" + t + "» مورد انتظار بود");
    return tok;
  }
  function parseExpr() {
    let v = parseTerm();
    for (;;) {
      const tok = peek();
      if (!tok || (tok.t !== "+" && tok.t !== "-")) return v;
      take();
      const r = parseTerm();
      v = tok.t === "+" ? v + r : v - r;
    }
  }
  function parseTerm() {
    let v = parseUnary();
    for (;;) {
      const tok = peek();
      if (!tok || (tok.t !== "*" && tok.t !== "/" && tok.t !== "%")) return v;
      take();
      const r = parseUnary();
      if (tok.t === "*") v = v * r;
      else {
        if (r === 0) throw calcError("تقسیم بر صفر");
        v = tok.t === "/" ? v / r : v % r;
      }
    }
  }
  function parseUnary() {
    const tok = peek();
    if (tok && (tok.t === "+" || tok.t === "-")) {
      take();
      const v = parseUnary();
      return tok.t === "-" ? -v : v;
    }
    return parsePower();
  }
  function parsePower() {
    const base = parsePrimary();
    const tok = peek();
    if (tok && tok.t === "^") {
      take();
      const exp = parseUnary(); // راست‌شرکت‌پذیر: 2^3^2 = 2^(3^2)
      const out = Math.pow(base, exp);
      if (!Number.isFinite(out)) throw calcError("نتیجه خارج از بازهٔ مجاز است");
      return out;
    }
    return base;
  }
  function parsePrimary() {
    const tok = take();
    if (!tok) throw calcError("عبارت ناقص است");
    if (tok.t === "num") return tok.v;
    if (tok.t === "(") {
      const v = parseExpr();
      expect(")");
      return v;
    }
    if (tok.t === "id") {
      if (Object.prototype.hasOwnProperty.call(CALC_CONSTS, tok.v)) return CALC_CONSTS[tok.v];
      if (!Object.prototype.hasOwnProperty.call(CALC_FUNCS, tok.v)) throw calcError("شناسهٔ ناشناخته «" + tok.v + "»");
      expect("(");
      const args = [];
      if (peek() && peek().t !== ")") {
        args.push(parseExpr());
        while (peek() && peek().t === ",") { take(); args.push(parseExpr()); }
      }
      expect(")");
      return applyFunc(tok.v, args);
    }
    throw calcError("توکن غیرمنتظره در عبارت");
  }
  const value = parseExpr();
  if (pos !== tokens.length) throw calcError("بخش اضافی در انتهای عبارت");
  if (!Number.isFinite(value)) throw calcError("نتیجه خارج از بازهٔ مجاز است");
  return value;
}

/* نمایش عدد: صحیح‌ها بدون اعشار؛ بقیه با ۱۲ رقم بامعنا و بدون صفرهای انتهایی. */
function formatNumber(x) {
  if (Number.isInteger(x) && Math.abs(x) < 1e15) return String(x);
  const abs = Math.abs(x);
  if (abs !== 0 && (abs >= 1e15 || abs < 1e-9)) return x.toExponential(9).replace(/\.?0+e/, "e");
  return String(parseFloat(x.toPrecision(12)));
}

function calculateExpression(expr) {
  const src = String(expr == null ? "" : expr).trim();
  if (!src) return "خطا: عبارت خالی است";
  if (src.length > 500) return "خطا: عبارت بیش از اندازه بلند است (حداکثر ۵۰۰ نویسه)";
  try {
    return "نتیجه: " + src + " = " + formatNumber(evalExpression(src));
  } catch (e) {
    return e && e.calc ? e.message : "خطا: عبارت قابل محاسبه نیست";
  }
}

/* ---------- تبدیل واحد ---------- */
/* پایه‌ها: طول=متر، جرم=کیلوگرم، داده=بایت (ده‌دهی: ۱ کیلوبایت = ۱۰۰۰ بایت)؛ دما جدا. */
const UNIT_CATEGORIES = { length: "طول", mass: "جرم", temperature: "دما", data: "داده" };
const UNITS = {
  mm: { cat: "length", f: 0.001 }, cm: { cat: "length", f: 0.01 }, m: { cat: "length", f: 1 },
  km: { cat: "length", f: 1000 }, in: { cat: "length", f: 0.0254 }, ft: { cat: "length", f: 0.3048 },
  yd: { cat: "length", f: 0.9144 }, mi: { cat: "length", f: 1609.344 },
  mg: { cat: "mass", f: 1e-6 }, g: { cat: "mass", f: 0.001 }, kg: { cat: "mass", f: 1 },
  t: { cat: "mass", f: 1000 }, oz: { cat: "mass", f: 0.028349523125 }, lb: { cat: "mass", f: 0.45359237 },
  c: { cat: "temperature" }, f: { cat: "temperature" }, k: { cat: "temperature" },
  b: { cat: "data", f: 1 }, kb: { cat: "data", f: 1e3 }, mb: { cat: "data", f: 1e6 },
  gb: { cat: "data", f: 1e9 }, tb: { cat: "data", f: 1e12 },
};
const UNIT_ALIASES = {
  "میلی‌متر": "mm", "میلیمتر": "mm", millimeter: "mm",
  "سانتی‌متر": "cm", "سانتیمتر": "cm", centimeter: "cm",
  "متر": "m", meter: "m",
  "کیلومتر": "km", kilometer: "km",
  "اینچ": "in", inch: "in",
  "فوت": "ft", foot: "ft", feet: "ft",
  "یارد": "yd", yard: "yd",
  "مایل": "mi", mile: "mi",
  "میلی‌گرم": "mg", "میلیگرم": "mg", milligram: "mg",
  "گرم": "g", gram: "g",
  "کیلوگرم": "kg", "کیلو": "kg", kilogram: "kg",
  "تن": "t", ton: "t",
  "اونس": "oz", ounce: "oz",
  "پوند": "lb", pound: "lb",
  "سلسیوس": "c", "سانتی‌گراد": "c", "سانتیگراد": "c", celsius: "c",
  "فارنهایت": "f", fahrenheit: "f",
  "کلوین": "k", kelvin: "k",
  "بایت": "b", byte: "b",
  "کیلوبایت": "kb", kilobyte: "kb",
  "مگابایت": "mb", megabyte: "mb",
  "گیگابایت": "gb", gigabyte: "gb",
  "ترابایت": "tb", terabyte: "tb",
};

function normalizeUnit(u) {
  const s = String(u == null ? "" : u).trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(UNITS, s)) return s;
  const raw = String(u == null ? "" : u).trim();
  if (Object.prototype.hasOwnProperty.call(UNIT_ALIASES, raw)) return UNIT_ALIASES[raw];
  if (Object.prototype.hasOwnProperty.call(UNIT_ALIASES, s)) return UNIT_ALIASES[s];
  return null;
}

function tempToKelvin(v, unit) {
  if (unit === "c") return v + 273.15;
  if (unit === "f") return (v + 459.67) * 5 / 9;
  return v;
}
function tempFromKelvin(v, unit) {
  if (unit === "c") return v - 273.15;
  if (unit === "f") return v * 9 / 5 - 459.67;
  return v;
}

function convertUnit(value, from, to) {
  const num = typeof value === "number" ? value : parseFloat(String(value == null ? "" : value).trim());
  if (!Number.isFinite(num)) return "خطا: value باید عدد باشد";
  const src = normalizeUnit(from), dst = normalizeUnit(to);
  if (!src) return "خطا: واحد ناشناخته «" + String(from == null ? "" : from).trim() + "»";
  if (!dst) return "خطا: واحد ناشناخته «" + String(to == null ? "" : to).trim() + "»";
  const a = UNITS[src], b = UNITS[dst];
  if (a.cat !== b.cat) {
    return "خطا: واحدها هم‌جنس نیستند («" + src + "» از دستهٔ " + UNIT_CATEGORIES[a.cat] +
      " و «" + dst + "» از دستهٔ " + UNIT_CATEGORIES[b.cat] + ")";
  }
  const out = a.cat === "temperature"
    ? tempFromKelvin(tempToKelvin(num, src), dst)
    : num * a.f / b.f;
  if (!Number.isFinite(out)) return "خطا: نتیجه خارج از بازهٔ مجاز است";
  return "تبدیل واحد: " + formatNumber(num) + " " + src + " = " + formatNumber(out) + " " + dst;
}

module.exports = { calculateExpression, convertUnit, formatNumber, evalExpression, normalizeUnit };
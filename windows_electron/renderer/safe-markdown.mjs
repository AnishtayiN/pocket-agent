import { Renderer } from "./vendor/marked.esm.js";

function escapeHtml(value) {
  return String(value || "").replace(/[&<>\"']/g, function (ch) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[ch];
  });
}

/* ------------------------------------------------------------
   Vega math: LaTeX → Unicode (port of Vega-Agent's latexToUnicode,
   AGPL-3.0). No TeX engine in the renderer — \frac{1}{2} → ½,
   \sqrt{x} → √(x), x^2 → x², \alpha → α. Unknown commands stay verbatim.
   ------------------------------------------------------------ */
const LATEX_COMMANDS = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", varepsilon: "ε",
  zeta: "ζ", eta: "η", theta: "θ", vartheta: "ϑ", iota: "ι", kappa: "κ",
  lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π", varpi: "ϖ", rho: "ρ",
  sigma: "σ", varsigma: "ς", tau: "τ", upsilon: "υ", phi: "φ", varphi: "φ",
  chi: "χ", psi: "ψ", omega: "ω", Gamma: "Γ", Delta: "Δ", Theta: "Θ",
  Lambda: "Λ", Xi: "Ξ", Pi: "Π", Sigma: "Σ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
  times: "×", div: "÷", pm: "±", mp: "∓", cdot: "·", ast: "∗",
  leq: "≤", le: "≤", geq: "≥", ge: "≥", neq: "≠", ne: "≠", approx: "≈",
  equiv: "≡", sim: "∼", simeq: "≃", cong: "≅", propto: "∝", ll: "≪", gg: "≫",
  infty: "∞", partial: "∂", nabla: "∇", sum: "∑", prod: "∏", int: "∫", oint: "∮",
  sqrt: "√", forall: "∀", exists: "∃", in: "∈", notin: "∉", ni: "∋",
  subset: "⊂", subseteq: "⊆", supset: "⊃", supseteq: "⊇", cup: "∪", cap: "∩",
  setminus: "∖", emptyset: "∅", vee: "∨", wedge: "∧", neg: "¬", lnot: "¬",
  land: "∧", lor: "∨", rightarrow: "→", to: "→", leftarrow: "←",
  Rightarrow: "⇒", Leftarrow: "⇐", leftrightarrow: "↔", Leftrightarrow: "⇔",
  mapsto: "↦", uparrow: "↑", downarrow: "↓", langle: "⟨", rangle: "⟩",
  ldots: "…", cdots: "⋯", vdots: "⋮", ddots: "⋱", dots: "…",
  circ: "∘", bullet: "•", oplus: "⊕", otimes: "⊗", perp: "⊥", parallel: "∥",
  angle: "∠", hbar: "ħ", ell: "ℓ", Re: "ℜ", Im: "ℑ", aleph: "ℵ", prime: "′", degree: "°"
};
const SUPERSCRIPT = {
  "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶",
  "7": "⁷", "8": "⁸", "9": "⁹", "+": "⁺", "-": "⁻", "=": "⁼", "(": "⁽", ")": "⁾",
  n: "ⁿ", i: "ⁱ", a: "ᵃ", b: "ᵇ", c: "ᶜ", d: "ᵈ", e: "ᵉ", f: "ᶠ", g: "ᵍ",
  h: "ʰ", j: "ʲ", k: "ᵏ", l: "ˡ", m: "ᵐ", o: "ᵒ", p: "ᵖ", r: "ʳ", s: "ˢ",
  t: "ᵗ", u: "ᵘ", v: "ᵛ", w: "ʷ", x: "ˣ", y: "ʸ", z: "ᶻ"
};
const SUBSCRIPT = {
  "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆",
  "7": "₇", "8": "₈", "9": "₉", "+": "₊", "-": "₋", "=": "₌", "(": "₍", ")": "₎",
  a: "ₐ", e: "ₑ", o: "ₒ", x: "ₓ", h: "ₕ", k: "ₖ", l: "ₗ", m: "ₘ", n: "ₙ",
  p: "ₚ", s: "ₛ", t: "ₜ", i: "ᵢ", j: "ⱼ", r: "ᵣ", u: "ᵤ", v: "ᵥ"
};
const VULGAR = {
  "1/2": "½", "1/3": "⅓", "2/3": "⅔", "1/4": "¼", "3/4": "¾",
  "1/5": "⅕", "2/5": "⅖", "3/5": "⅗", "4/5": "⅘", "1/6": "⅙", "5/6": "⅚",
  "1/7": "⅐", "1/8": "⅛", "3/8": "⅜", "5/8": "⅝", "7/8": "⅞", "1/9": "⅑", "1/10": "⅒"
};
function toScript(text, table) {
  return Array.from(text).map(function (c) { return table[c] || c; }).join("");
}
export function latexToUnicode(latex) {
  let s = String(latex || "");
  s = s.replace(/\\dfrac/g, "\\frac").replace(/\\tfrac/g, "\\frac");
  for (let guard = 0; guard < 8; guard++) {
    let changed = false;
    s = s.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, function (_m, n, d) {
      changed = true;
      const key = n.trim() + "/" + d.trim();
      if (VULGAR[key]) return VULGAR[key];
      if (!n.trim() || !d.trim()) return n + d;
      return n + "⁄" + d;
    });
    s = s.replace(/\\sqrt\[([^\]]*)\]\{([^{}]*)\}/g, function (_m, deg, body) {
      changed = true;
      return toScript(deg, SUPERSCRIPT) + "√(" + body + ")";
    });
    s = s.replace(/\\sqrt\{([^{}]*)\}/g, function (_m, body) {
      changed = true;
      return "√(" + body + ")";
    });
    if (!changed) break;
  }
  s = s.replace(/\\(?:text|mathrm|mathbf|mathit|mathsf|mathtt)\{([^{}]*)\}/g, "$1");
  s = s.replace(/\\(?:left|right)\s*/g, "");
  s = s.replace(/\\\\/g, " ");
  s = s.replace(/\\[,;:! ]/g, " ");
  s = s.replace(/\\([a-zA-Z]+)/g, function (m, name) { return LATEX_COMMANDS[name] || m; });
  s = s.replace(/\^\{([^{}]*)\}/g, function (_m, b) { return toScript(b, SUPERSCRIPT); });
  s = s.replace(/\^(\S)/g, function (_m, b) { return toScript(b, SUPERSCRIPT); });
  s = s.replace(/_\{([^{}]*)\}/g, function (_m, b) { return toScript(b, SUBSCRIPT); });
  s = s.replace(/_(\S)/g, function (_m, b) { return toScript(b, SUBSCRIPT); });
  s = s.replace(/'/g, "′").replace(/\*/g, "∗");
  return s;
}

/** Inline math on already-escaped text: $$…$$ first, then $…$ (a $ pair
 *  with whitespace edges — "$5 and $10" — is left alone). Code spans never
 *  reach here: marked tokenizes them separately. */
function mathInline(escaped) {
  let s = escaped.replace(/\$\$([^$<]+?)\$\$/g, function (_m, body) {
    return '<span class="math-inline">' + latexToUnicode(body) + "</span>";
  });
  s = s.replace(/\$([^$<]+?)\$/g, function (m, body) {
    if (!body || /^\s|\s$/.test(body)) return m;
    return '<span class="math-inline">' + latexToUnicode(body) + "</span>";
  });
  return s;
}

export function createSafeMarkdownRenderer() {
  const renderer = new Renderer();
  renderer.html = function (token) {
    return escapeHtml(typeof token === "string" ? token : token.text);
  };
  renderer.link = function (token) {
    const href = typeof token === "string" ? token : token.href;
    const title = typeof token === "string" ? null : token.title;
    const tokens = typeof token === "string" ? [] : token.tokens;
    const value = String(href || "").trim();
    let safe = false;
    try {
      const parsed = new URL(value);
      safe = ((parsed.protocol === "https:" || parsed.protocol === "http:") && !!parsed.hostname) ||
        (parsed.protocol === "mailto:" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parsed.pathname));
    } catch (_err) {}
    const label = this.parser.parseInline(tokens || []);
    if (!safe) return label;
    const titleAttr = title ? ' title="' + escapeHtml(title) + '"' : "";
    const escapedHref = value.replace(/&/g, "&amp;").replace(/\"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    return '<a href="' + escapedHref + '"' + titleAttr + '>' + label + '</a>';
  };
  /* Display math: a paragraph that is exactly $$…$$ renders as one
   * centred block in the serif math face — Vega's display-math card. */
  renderer.paragraph = function (token) {
    const raw = String(token.text || "").trim();
    const m = /^\$\$([\s\S]+?)\$\$$/.exec(raw);
    if (m) {
      return '<div class="math-block">' + escapeHtml(latexToUnicode(m[1])) + "</div>\n";
    }
    return "<p>" + this.parser.parseInline(token.tokens || []) + "</p>\n";
  };
  renderer.text = function (token) {
    if (token.tokens) return this.parser.parseInline(token.tokens);
    if (token.escaped) return token.text;
    return mathInline(escapeHtml(token.text));
  };
  return renderer;
}

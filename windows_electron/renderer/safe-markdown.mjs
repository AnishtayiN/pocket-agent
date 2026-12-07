import { Renderer } from "../node_modules/marked/lib/marked.esm.js";

function escapeHtml(value) {
  return String(value || "").replace(/[&<>\"']/g, function (ch) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[ch];
  });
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
        (parsed.protocol === "mailto:" && /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(parsed.pathname));
    } catch (_err) {}
    const label = this.parser.parseInline(tokens || []);
    if (!safe) return label;
    const titleAttr = title ? ' title="' + escapeHtml(title) + '"' : "";
    const escapedHref = value.replace(/&/g, "&amp;").replace(/\"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    return '<a href="' + escapedHref + '"' + titleAttr + '>' + label + '</a>';
  };
  return renderer;
}

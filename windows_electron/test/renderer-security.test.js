"use strict";
const assert = require("assert");
const { marked } = require("marked");
async function main() {
  const { createSafeMarkdownRenderer } = await import("../renderer/safe-markdown.mjs");
  const html = marked.parse('<img src=x onerror="alert(1)">\n\n[run](javascript:alert(1)) [file](file:///etc/passwd) [relative](//evil.example) [web](https://example.com/a?x=1&y=2) [mail](mailto:hello@example.com)', { renderer: createSafeMarkdownRenderer() });
  assert.ok(!/<img\b/i.test(html));
  assert.ok(html.includes("&lt;img"));
  assert.ok(!/href="(?:javascript:|file:|\/\/evil)/i.test(html));
  assert.ok(html.includes('href="https://example.com/a?x=1&amp;y=2"'));
  assert.ok(html.includes('href="mailto:hello@example.com"'));
  console.log("  ✓ Markdown escapes raw HTML and blocks unsafe links");
}
main().catch(function (err) { console.error(err); process.exitCode = 1; });

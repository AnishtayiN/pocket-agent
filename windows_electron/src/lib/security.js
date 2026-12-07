"use strict";
const path = require("path");
const { pathToFileURL } = require("url");

function isTrustedRendererUrl(candidate, expectedFile) {
  try {
    const actual = new URL(candidate);
    const expected = pathToFileURL(path.resolve(expectedFile));
    return actual.protocol === "file:" && actual.pathname === expected.pathname && !actual.search && !actual.hash;
  } catch (_err) { return false; }
}
function externalUrl(raw) {
  try {
    const url = new URL(String(raw || ""));
    if ((url.protocol === "https:" || url.protocol === "http:") && url.hostname) return url.href;
    if (url.protocol === "mailto:" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(url.pathname)) return url.href;
    return null;
  } catch (_err) { return null; }
}
function workspaceFilePath(rawPath, workspace) {
  try {
    const root = path.resolve(workspace);
    const target = path.resolve(String(rawPath || ""));
    const relative = path.relative(root, target);
    if (!relative || relative.startsWith(".." + path.sep) || relative === ".." || path.isAbsolute(relative)) return null;
    return target;
  } catch (_err) { return null; }
}
module.exports = { isTrustedRendererUrl, externalUrl, workspaceFilePath };

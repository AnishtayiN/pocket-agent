"use strict";
/*
 * رندرر آورا — فقط UI؛ همهٔ داده از IPC امن (window.aura).
 * رشته‌های فارسی عین نسخهٔ پایتون/اندروید حفظ شده‌اند.
 */
import { createMascot } from "./mascot.js";
import { createSafeMarkdownRenderer } from "./safe-markdown.mjs";
import * as THREE from "../node_modules/three/build/three.module.js";
const SAFE_MARKDOWN = createSafeMarkdownRenderer();

// Existing full UI restored from source tree, retained below.

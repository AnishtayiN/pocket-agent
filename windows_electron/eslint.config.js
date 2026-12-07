"use strict";
/*
 * ESLint flat config — آورا (Windows/Electron).
 * Task 25 (Findings 29+30): the two rules the finding names — `no-undef`
 * and `no-unused-vars` — are errors everywhere; they would have caught the
 * `sm.span` bug that passed four «fix» commits. No stylistic rules: the
 * minified renderer files must not be flagged en masse.
 * Renderer: browser ESM (app.js is loaded as <script type="module">).
 * Main/preload/CLI/tests: Node CommonJS.
 */
const globals = require("globals");

const baseRules = {
  "no-undef": "error",
  // The codebase marks deliberately-unused bindings with a leading `_`
  // (ignored catch errors, unused callback params). Teach the rule that
  // convention instead of editing dozens of call sites: `sm`-class bugs
  // are still caught, because no-undef and non-`_` unused vars stay errors.
  "no-unused-vars": [
    "error",
    {
      argsIgnorePattern: "^_",
      caughtErrors: "all",
      caughtErrorsIgnorePattern: "^_",
      varsIgnorePattern: "^_",
    },
  ],
  "no-redeclare": "error",
  // `== null` (null-or-undefined) is the deliberate idiom in the fake-DOM
  // test harness and in tools.js; warn on every other loose comparison.
  eqeqeq: ["warn", "always", { null: "ignore" }],
};

module.exports = [
  {
    // Third-party code and build output: never linted.
    ignores: ["node_modules/**", "renderer/vendor/**", "dist/**"],
  },
  {
    files: ["renderer/*.js", "renderer/*.mjs"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: globals.browser,
    },
    rules: baseRules,
  },
  {
    files: ["src/**/*.js", "test/*.js", "eslint.config.js"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "commonjs",
      globals: globals.node,
    },
    rules: baseRules,
  },
];

// Minimal lint for the backend (A9): real bugs only, no style rules.
// Node globals are listed by hand so the only dev dependency is `eslint`.
const nodeGlobals = Object.fromEntries(
  ["process", "console", "Buffer", "setTimeout", "clearTimeout", "setInterval", "clearInterval", "setImmediate",
    "URL", "URLSearchParams", "fetch", "FormData", "Blob", "AbortController", "TextEncoder", "TextDecoder", "structuredClone",
    "__dirname", "__filename"].map((name) => [name, "readonly"])
);

export default [
  { ignores: ["node_modules/**", "uploads/**"] },
  {
    files: ["**/*.js", "**/*.mjs"],
    languageOptions: { ecmaVersion: "latest", sourceType: "module", globals: nodeGlobals },
    rules: {
      "no-undef": "error",
      "no-dupe-keys": "error",
      "no-dupe-args": "error",
      "no-dupe-else-if": "error",
      "no-duplicate-case": "error",
      "no-unreachable": "error",
      "no-unsafe-negation": "error",
      "no-self-assign": "error",
      "no-const-assign": "error",
      "no-func-assign": "error",
      "no-import-assign": "error",
      "no-redeclare": "error",
      "no-sparse-arrays": "error",
      "no-unsafe-finally": "error",
      "use-isnan": "error",
      "valid-typeof": "error",
      "require-yield": "error",
      "no-unused-vars": ["warn", { args: "none", caughtErrors: "none" }],
    },
  },
];

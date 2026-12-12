// Linting and formatting for the whole repo: the engine (src/, bin/, scripts/, test/), the master copies (components/,
// templates/) and the playground. @stylistic does the formatting, so there's no Prettier. The same setup as BackOps.
// Run it with `pnpm lint:check` and `pnpm lint:fix`.
import stylistic from "@stylistic/eslint-plugin";
import tseslint from "typescript-eslint";
import solid from "eslint-plugin-solid";
import globals from "globals";

export default [
  {
    ignores: ["**/dist/**", "**/node_modules/**", "**/generated.css", "**/*.d.ts", ".pnpm-store/**"],
  },
  {
    plugins: {
      "@stylistic": stylistic,
    },
    rules: {
      // avoidEscape allows single quotes around a string that contains double quotes, such as a test name.
      "@stylistic/quotes": ["error", "double", { avoidEscape: true }],
      "@stylistic/semi": ["error", "always"],
      "@stylistic/no-extra-semi": "error",
      "@stylistic/comma-dangle": ["error", "always-multiline"],
      "@stylistic/brace-style": ["error", "stroustrup"],
      "@stylistic/indent": ["error", 2],
    },
  },
  ...tseslint.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", {
        argsIgnorePattern: "^_",
        varsIgnorePattern: "^_",
      }],
    },
  },
  // The Solid components and the pages that render them.
  {
    files: ["components/**/*.tsx", "templates/**/*.tsx", "playground/**/*.tsx", "test/app/**/*.tsx"],
    plugins: {
      solid,
    },
    rules: {
      ...solid.configs.recommended.rules,
    },
    languageOptions: {
      globals: globals.browser,
    },
  },
  // What runs in Node: the engine, the Vite plugin, the CLI, the scripts, the tests and the config files.
  {
    files: [
      "src/**/*.ts",
      "bin/**/*.js",
      "scripts/**/*.mjs",
      "test/**/*.ts",
      ".claude/**/*.mjs",
      "placeholder/**/*.js",
      "**/*.config.ts",
      "*.mjs",
    ],
    languageOptions: {
      globals: globals.node,
    },
  },
];

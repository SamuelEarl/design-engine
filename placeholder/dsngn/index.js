#!/usr/bin/env node
// The dsngn package on npm is a placeholder. The real dsngn CLI comes with @thega/design-engine. This package holds
// the name, so `npx dsngn` in an app without @thega/design-engine runs this message instead of someone else's dsngn.
// Quote an argument with whitespace or quotes in it, so the suggested command passes the same arguments.
const quote = (arg) => (/[\s"'\\$`]/.test(arg) ? `'${arg.replaceAll("'", `'\\''`)}'` : arg);
const suggestedArgs = process.argv.slice(2).map(quote).join(" ") || "--help";

console.error(
  [
    "dsngn: this is a placeholder package. The dsngn CLI comes with @thega/design-engine.",
    "",
    "Install @thega/design-engine in your app first:",
    "",
    "  pnpm add @thega/design-engine",
    "  (with npm: npm install @thega/design-engine)",
    "",
    "Then run dsngn from the app root:",
    "",
    `  pnpm exec dsngn ${suggestedArgs}`,
    `  (with npm: npx dsngn ${suggestedArgs})`,
    "",
    "Docs: https://www.npmjs.com/package/@thega/design-engine",
  ].join("\n"),
);
process.exitCode = 1;

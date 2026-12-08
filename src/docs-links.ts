// Links from the build and dev check errors to the README sections that explain each fix. The links go to the
// npm package page, so they keep working after the package moves to its own repository. They are dead until the
// package is published (#18), so each error also names the section in plain text. docs-links.test.ts checks that
// every anchor matches a README heading.

const docsUrl = "https://www.npmjs.com/package/@thega/design-engine";

type DocsLink = { anchor: string; section: string };

export const docsLinks = {
  runtimeValue: { anchor: "dynamic-values", section: "Dynamic values" },
  computedKey: { anchor: "fix-b-uses-a-lookup-object", section: "Fix B uses a lookup object" },
  runtimeWholeStyle: { anchor: "whole-styles-and-cssoverrides", section: "Whole styles and cssOverrides" },
  nonThemeImport: { anchor: "light-and-dark-mode", section: "Light and dark mode" },
  notStyleModule: { anchor: "style-modules", section: "Style modules" },
  devCheck: { anchor: "the-dev-check", section: "The dev check" },
  valueFallbacks: { anchor: "value-fallbacks", section: "Value fallbacks" },
  productionBuilds: { anchor: "production-builds", section: "Production builds" },
} satisfies Record<string, DocsLink>;

// The last line of an error, such as `See "The dev check" in the @thega/design-engine README: <url>`.
export function seeDocs({ anchor, section }: DocsLink): string {
  return `See "${section}" in the @thega/design-engine README: ${docsUrl}#${anchor}`;
}

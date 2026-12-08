// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createCSSFunction } from "./css.js";
import { docsLinks } from "./docs-links.js";
import { scanFile } from "./scanner.js";
import type { ScanInput } from "./scanner.js";
import { buildShorthandTable } from "./shorthands.js";
import { theme } from "../templates/styles/theme.js";

// Each error links to the README section on the npm page that explains its fix, and names that section in plain
// text, because the links are dead until the package is published (#18).

const themeFile = "src/design-engine/styles/theme.ts";
const modules: ScanInput["modules"] = {
  "src/design-engine/index.ts": { theme },
  [themeFile]: { theme, palette: { zinc: { 500: "oklch(0.5 0 0)" } } },
};

function resolveImport(specifier: string): string | undefined {
  if (specifier === "@/design-engine") return "src/design-engine/index.ts";
  if (specifier.startsWith("@/")) return `src/${specifier.slice(2)}.ts`;
  return undefined;
}

// The one error a source file fails with.
function scanError(source: string): string {
  const { errors } = scanFile({ source, file: "src/Test.tsx", modules, resolveImport, themeFile });
  expect(errors).toHaveLength(1);
  return errors[0];
}

// The message css() throws in dev when a class has no rule.
function devCheckError(): string {
  const checked = createCSSFunction({ theme, shorthands: buildShorthandTable(), classNames: new Set() });
  try {
    checked({ width: "37%" });
  }
  catch (error) {
    return (error as Error).message;
  }
  throw new Error("css() didn't throw");
}

describe("error docs links", () => {
  it("links a runtime value to Dynamic values", () => {
    const error = scanError("function Bar(props: { w: string }) { return css({ width: props.w }); }");
    expect(error).toContain(
      "  See \"Dynamic values\" in the @thega/design-engine README: https://www.npmjs.com/package/@thega/design-engine#dynamic-values",
    );
  });

  it("links a computed key to Fix B", () => {
    const error = scanError("const prop = \"color\";\ncss({ [prop]: \"red\" });");
    expect(error).toContain(
      "  See \"Fix B uses a lookup object\" in the @thega/design-engine README: https://www.npmjs.com/package/@thega/design-engine#fix-b-uses-a-lookup-object",
    );
  });

  it("links a runtime whole style to the whole styles section", () => {
    const error = scanError("css(sized());");
    expect(error).toContain(
      "  See \"Whole styles and cssOverrides\" in the @thega/design-engine README: https://www.npmjs.com/package/@thega/design-engine#whole-styles-and-cssoverrides",
    );
  });

  it("links a non-theme import from theme.ts to Light and dark mode", () => {
    const error = scanError("import { palette } from \"@/design-engine/styles/theme\";\ncss({ color: palette.zinc[500] });");
    expect(error).toContain(
      "  See \"Light and dark mode\" in the @thega/design-engine README: https://www.npmjs.com/package/@thega/design-engine#light-and-dark-mode",
    );
  });

  it("links a style from a file that isn't a style module to Style modules", () => {
    const error = scanError("import { shared } from \"@/components/shared\";\ncss(shared);");
    expect(error).toContain(
      "  See \"Style modules\" in the @thega/design-engine README: https://www.npmjs.com/package/@thega/design-engine#style-modules",
    );
  });

  it("links a firstThatWorks() call with one value to Value fallbacks", () => {
    const error = scanError("import { firstThatWorks } from \"@thega/design-engine\";\ncss({ minHeight: firstThatWorks(\"100dvh\") });");
    expect(error).toContain(
      "  See \"Value fallbacks\" in the @thega/design-engine README: https://www.npmjs.com/package/@thega/design-engine#value-fallbacks",
    );
  });

  it("links the dev check error to The dev check", () => {
    expect(devCheckError()).toContain(
      "  See \"The dev check\" in the @thega/design-engine README: https://www.npmjs.com/package/@thega/design-engine#the-dev-check",
    );
  });
});

// GitHub and npm build a heading's anchor the same way: lowercase, drop punctuation other than `-` and `_`, and
// turn each space into `-`. Backticks are dropped with the other punctuation.
function slug(heading: string): string {
  return heading.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-");
}

describe("docsLinks", () => {
  // Headings, outside fenced code blocks, where a `#` line is a comment.
  function readmeHeadings(): string[] {
    const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
    const headings: string[] = [];
    let inFence = false;
    for (const line of readme.split("\n")) {
      if (line.startsWith("```")) inFence = !inFence;
      const match = !inFence && /^#{1,6} (.+)$/.exec(line);
      if (match) headings.push(match[1].trim().replace(/`/g, ""));
    }
    return headings;
  }

  it("uses only anchors that match a README heading, and names that heading", () => {
    const headings = new Map(readmeHeadings().map((text) => [slug(text), text]));
    for (const { anchor, section } of Object.values(docsLinks)) {
      expect(headings.get(anchor), `#${anchor}`).toBe(section);
    }
  });

  // A repeated heading gets a `-1` anchor, and the bare anchor goes to the first one, so a link could land on the
  // wrong section.
  it("has no two README headings with the same anchor", () => {
    const slugs = readmeHeadings().map(slug);
    const repeated = slugs.filter((s, i) => slugs.indexOf(s) !== i);
    expect(repeated).toEqual([]);
  });
});

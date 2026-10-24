import { describe, expect, it } from "vitest";
import { buildCSS, buildRuntimeData } from "./builder";
import { buildShorthandTable } from "./shorthands";
import { colorModes as appColorModes, dark as appDark, light as appLight, theme as appTheme } from "./theme";
import { colorVariables } from "./utils";
import { global as appGlobal } from "./global";

// A small theme whose values differ from the app theme, so the output shows which theme was used.
const theme = {
  colors: { ink: "oklch(0.2 0 0)", paper: "oklch(0.98 0 0)" },
  sizes: { 1: "0.25rem", 2: "0.5rem" },
  mediaQueries: { "@sm": "600px", "@md": "900px", "@lg": "1200px" },
  keyframes: {},
};

// Returns the message buildCSS throws, or fails the test if it doesn't throw.
function buildError(input: Parameters<typeof buildCSS>[0]): string {
  try {
    buildCSS(input);
  }
  catch (error) {
    return (error as Error).message;
  }
  throw new Error("buildCSS did not throw");
}

describe("buildCSS", () => {
  it("returns the global styles as selector rules", () => {
    const css = buildCSS({
      theme,
      global: { body: { color: theme.colors.ink, "& p": { marginBlock: theme.sizes[2] } } },
      styles: {},
    });

    expect(css).toContain("body{color:oklch(0.2 0 0)}");
    expect(css).toContain("body p{margin-block:0.5rem}");
  });

  it("names style classes after the given theme's tokens", () => {
    const css = buildCSS({
      theme,
      global: {},
      styles: { card: { color: theme.colors.ink, paddingInline: theme.sizes[1], ":hover": { color: theme.colors.paper } } },
    });

    expect(css).toContain(".color_ink{color:oklch(0.2 0 0)}");
    expect(css).toContain(".paddingInline_size-1{padding-inline:0.25rem}");
    expect(css).toContain(".hover__color_paper:hover{color:oklch(0.98 0 0)}");
  });

  it("resolves breakpoint keys against the given theme's media queries", () => {
    const css = buildCSS({
      theme,
      global: {},
      styles: { card: { "@md": { paddingInline: theme.sizes[2] } } },
    });

    expect(css).toContain("@media (min-width: 900px){.md__paddingInline_size-2{padding-inline:0.5rem}}");
  });

  describe("layers", () => {
    it("declares the layer order first", () => {
      const css = buildCSS({ theme, global: {}, styles: {} });

      expect(css).toBe("@layer reset, base, tokens, atomic-classes;");
    });

    it("puts global styles and keyframes in base, and style classes in atomic-classes", () => {
      const css = buildCSS({
        theme: { ...theme, keyframes: { fade: { from: { opacity: "0" }, to: { opacity: "1" } } } },
        global: { body: { color: theme.colors.ink } },
        styles: { card: { color: theme.colors.paper } },
      });

      expect(css).toBe([
        "@layer reset, base, tokens, atomic-classes;",
        "@layer base{",
        "body{color:oklch(0.2 0 0)}",
        "@keyframes fade{from{opacity:0}to{opacity:1}}",
        "}",
        "@layer atomic-classes{",
        ".color_paper{color:oklch(0.98 0 0)}",
        "}",
      ].join("\n"));
    });

    it("orders style classes as plain rules, then pseudo-state rules, then breakpoint rules", () => {
      // Each style lists its keys in the reverse of the expected order.
      const css = buildCSS({
        theme,
        global: {},
        styles: {
          card: { "@md": { paddingInline: theme.sizes[2] }, ":hover": { color: theme.colors.ink }, color: theme.colors.paper },
          panel: { "@md": { paddingInline: theme.sizes[1] }, ":focus": { color: theme.colors.paper }, paddingInline: theme.sizes[1] },
        },
      });

      expect(css).toBe([
        "@layer reset, base, tokens, atomic-classes;",
        "@layer atomic-classes{",
        ".color_paper{color:oklch(0.98 0 0)}",
        ".paddingInline_size-1{padding-inline:0.25rem}",
        ".hover__color_ink:hover{color:oklch(0.2 0 0)}",
        ".focus__color_paper:focus{color:oklch(0.98 0 0)}",
        "@media (min-width: 900px){.md__paddingInline_size-2{padding-inline:0.5rem}}",
        "@media (min-width: 900px){.md__paddingInline_size-1{padding-inline:0.25rem}}",
        "}",
      ].join("\n"));
    });

    // Breakpoint rules have equal specificity, so the later one wins. If @lg came first because another style
    // used its class first, the @sm value would beat the @lg value on wide screens.
    it("orders breakpoint rules from narrowest to widest, whichever style uses them first", () => {
      const css = buildCSS({
        theme,
        global: {},
        styles: {
          wide: { "@lg": { color: theme.colors.paper } },
          card: { "@sm": { color: theme.colors.ink }, "@md": { paddingInline: theme.sizes[1] }, "@lg": { color: theme.colors.paper } },
        },
      });

      expect(css).toBe([
        "@layer reset, base, tokens, atomic-classes;",
        "@layer atomic-classes{",
        "@media (min-width: 600px){.sm__color_ink{color:oklch(0.2 0 0)}}",
        "@media (min-width: 900px){.md__paddingInline_size-1{padding-inline:0.25rem}}",
        "@media (min-width: 1200px){.lg__color_paper{color:oklch(0.98 0 0)}}",
        "}",
      ].join("\n"));
    });

    // A disabled button still matches :hover, so the disabled rule must come after the hover rule.
    it("orders pseudo-state rules by the pseudo-selector map, whichever style uses them first", () => {
      const css = buildCSS({
        theme,
        global: {},
        styles: {
          button: { ":disabled": { color: theme.colors.ink }, ":focus": { color: theme.colors.ink }, ":hover": { color: theme.colors.paper } },
        },
      });

      expect(css).toBe([
        "@layer reset, base, tokens, atomic-classes;",
        "@layer atomic-classes{",
        ".hover__color_paper:hover{color:oklch(0.98 0 0)}",
        ".focus__color_ink:focus{color:oklch(0.2 0 0)}",
        ".disabled__color_ink:disabled{color:oklch(0.2 0 0)}",
        "}",
      ].join("\n"));
    });

    // Shorthand rules and their longhand rules have equal specificity, so the later one wins. A longhand must come
    // after the shorthands that cover it, so css({ margin: "0" }, { marginTop: "8px" }) sets an 8px top margin.
    describe("shorthand depth", () => {
      it("orders plain rules from shorthand to longhand, whichever style uses them first", () => {
        const css = buildCSS({
          theme,
          global: {},
          styles: {
            card: { marginInlineStart: theme.sizes[2], marginTop: theme.sizes[2], borderColor: theme.colors.ink },
            panel: { marginInline: theme.sizes[1], border: "1px solid", margin: theme.sizes[1] },
          },
        });

        expect(css).toBe([
          "@layer reset, base, tokens, atomic-classes;",
          "@layer atomic-classes{",
          String.raw`.border_\[1px-solid\]{border:1px solid}`,
          ".margin_size-1{margin:0.25rem}",
          ".marginTop_size-2{margin-top:0.5rem}",
          ".borderColor_ink{border-color:oklch(0.2 0 0)}",
          ".marginInline_size-1{margin-inline:0.25rem}",
          ".marginInlineStart_size-2{margin-inline-start:0.5rem}",
          "}",
        ].join("\n"));
      });

      it("orders pseudo-state and breakpoint rules by condition first, then from shorthand to longhand", () => {
        const css = buildCSS({
          theme,
          global: {},
          styles: {
            card: {
              ":disabled": { marginTop: theme.sizes[2] },
              ":hover": { marginInline: theme.sizes[2], margin: theme.sizes[1] },
              "@md": { marginTop: theme.sizes[2], margin: theme.sizes[1] },
            },
          },
        });

        expect(css).toBe([
          "@layer reset, base, tokens, atomic-classes;",
          "@layer atomic-classes{",
          ".hover__margin_size-1:hover{margin:0.25rem}",
          ".hover__marginInline_size-2:hover{margin-inline:0.5rem}",
          ".disabled__marginTop_size-2:disabled{margin-top:0.5rem}",
          "@media (min-width: 900px){.md__margin_size-1{margin:0.25rem}}",
          "@media (min-width: 900px){.md__marginTop_size-2{margin-top:0.5rem}}",
          "}",
        ].join("\n"));
      });

      // If depth came first, the @sm longhand would come after the @md shorthand and beat it on wide screens.
      it("puts a narrower breakpoint's longhand before a wider breakpoint's shorthand", () => {
        const css = buildCSS({
          theme,
          global: {},
          styles: {
            card: { "@md": { margin: "0" } },
            panel: { "@sm": { marginInlineStart: theme.sizes[2] } },
          },
        });

        expect(css).toBe([
          "@layer reset, base, tokens, atomic-classes;",
          "@layer atomic-classes{",
          "@media (min-width: 600px){.sm__marginInlineStart_size-2{margin-inline-start:0.5rem}}",
          String.raw`@media (min-width: 900px){.md__margin_\[0\]{margin:0}}`,
          "}",
        ].join("\n"));
      });
    });

    // A nested layer would make the breakpoint rule beat the hover rule at every screen size.
    // In one layer, the hover selector's higher specificity wins.
    it("puts pseudo-state and breakpoint rules for the same property directly in atomic-classes", () => {
      const css = buildCSS({
        theme,
        global: {},
        styles: { card: { ":hover": { color: theme.colors.ink }, "@md": { color: theme.colors.paper } } },
      });

      expect(css).toBe([
        "@layer reset, base, tokens, atomic-classes;",
        "@layer atomic-classes{",
        ".hover__color_ink:hover{color:oklch(0.2 0 0)}",
        "@media (min-width: 900px){.md__color_paper{color:oklch(0.98 0 0)}}",
        "}",
      ].join("\n"));
      expect(css.match(/@layer/g)).toHaveLength(2);
    });

    // tbody tr:last-child has higher specificity than a class, so only the layer order lets the class win.
    it("puts a high-specificity global selector in a layer below the atomic classes", () => {
      const css = buildCSS({
        theme,
        global: { "tbody tr:last-child": { paddingInline: theme.sizes[2] } },
        styles: { row: { paddingInline: theme.sizes[1] } },
      });

      const baseLayer = css.indexOf("@layer base{");
      const atomicLayer = css.indexOf("@layer atomic-classes{");
      expect(baseLayer).toBeGreaterThan(-1);
      expect(css.indexOf("tbody tr:last-child{padding-inline:0.5rem}")).toBeGreaterThan(baseLayer);
      expect(css.indexOf("tbody tr:last-child")).toBeLessThan(atomicLayer);
      expect(css.indexOf(".paddingInline_size-1{padding-inline:0.25rem}")).toBeGreaterThan(atomicLayer);
    });
  });

  describe("validation", () => {
    it("fails on an invalid value in a style and names the style, property, value, and reason", () => {
      const message = buildError({ theme, global: {}, styles: { "elementSizes.md": { width: "10pxx" } } });

      expect(message).toContain("style \"elementSizes.md\": width: 10pxx");
      expect(message).toContain("Mismatch");
    });

    it("checks values under pseudo-state and breakpoint keys", () => {
      const message = buildError({
        theme,
        global: {},
        styles: { card: { ":hover": { width: "1pxx" }, "@md": { width: "2pxx" } } },
      });

      expect(message).toContain("style \"card\" (:hover): width: 1pxx");
      expect(message).toContain("style \"card\" (@md): width: 2pxx");
    });

    it("fails on a malformed selector in the global styles", () => {
      const message = buildError({ theme, global: { "a[href": { color: theme.colors.ink } }, styles: {} });

      expect(message).toContain("global selector \"a[href\"");
      expect(message).toContain("Attribute selector");
    });

    it("fails on a malformed nested selector in the global styles", () => {
      const message = buildError({
        theme,
        global: { body: { "& p:hover(": { color: theme.colors.ink } } },
        styles: {},
      });

      expect(message).toContain("global selector \"body p:hover(\"");
    });

    it("fails on an invalid value in the global styles and names the selector", () => {
      const message = buildError({ theme, global: { "body p": { width: "10pxx" } }, styles: {} });

      expect(message).toContain("global selector \"body p\": width: 10pxx");
    });

    it("fails on an invalid keyframe value and names the keyframe and stop", () => {
      const message = buildError({
        theme: { ...theme, keyframes: { fade: { to: { opacity: "abc" } } } },
        global: {},
        styles: {},
      });

      expect(message).toContain("keyframe \"fade\" at \"to\": opacity: abc");
      expect(message).toContain("Mismatch");
    });

    // The Keyframes type rejects a typo like "fromm", but it allows any number before "%".
    it("fails on an invalid keyframe stop and names the keyframe", () => {
      const message = buildError({
        theme: { ...theme, keyframes: { fade: { "150%": { opacity: "0" } } } },
        global: {},
        styles: {},
      });

      expect(message).toContain("keyframe \"fade\" stop \"150%\"");
      expect(message).toContain("\"150%\" is not a keyframe stop");
    });

    it("fails on a malformed breakpoint value and names the breakpoint", () => {
      const message = buildError({
        theme: { ...theme, mediaQueries: { "@md": "900pxx", "@lg": "1200pxx" } },
        global: {},
        styles: {},
      });

      expect(message).toContain("css-engine: 2 CSS validation errors");
      expect(message).toContain("media query \"@md\": min-width: 900pxx");
      expect(message).toContain("media query \"@lg\": min-width: 1200pxx");
    });

    it("fails on a breakpoint that isn't a length", () => {
      const message = buildError({
        theme: { ...theme, mediaQueries: { "@md": "auto", "@lg": "50%" } },
        global: {},
        styles: {},
      });

      expect(message).toContain("media query \"@md\": min-width: auto");
      expect(message).toContain("media query \"@lg\": min-width: 50%");
      expect(message).toContain("A breakpoint must be a length");
    });

    it("fails on breakpoints that don't go from narrowest to widest and names the breakpoint", () => {
      const message = buildError({
        theme: { ...theme, mediaQueries: { "@sm": "600px", "@md": "1200px", "@lg": "900px" } },
        global: {},
        styles: {},
      });

      expect(message).toContain("media query \"@lg\": min-width: 900px");
      expect(message).toContain("not wider than media query \"@md\" (1200px)");
    });

    it("catches a bad token value where a style uses it", () => {
      const badTheme = { ...theme, sizes: { ...theme.sizes, 3: "1remm" } };
      const message = buildError({
        theme: badTheme,
        global: {},
        styles: { card: { paddingInline: badTheme.sizes[3] } },
      });

      expect(message).toContain("style \"card\": padding-inline: 1remm");
    });

    it("reports every error in one throw", () => {
      const message = buildError({
        theme: { ...theme, keyframes: { fade: { to: { opacity: "abc" } } } },
        global: { "a[href": { color: theme.colors.ink }, body: { width: "3pxx" } },
        styles: { card: { width: "10pxx" } },
      });

      expect(message).toContain("css-engine: 4 CSS validation errors");
      expect(message).toContain("width: 10pxx");
      expect(message).toContain("width: 3pxx");
      expect(message).toContain("opacity: abc");
      expect(message).toContain("global selector \"a[href\"");
    });
  });

  describe("fonts", () => {
    const inter = {
      fontFamily: "Inter Variable",
      fontStyle: "normal",
      fontWeight: "100 900",
      src: "url(@fontsource-variable/inter/files/inter-latin-wght-normal.woff2) format('woff2-variations')",
      unicodeRange: "U+0000-00FF, U+0131",
    };
    const fontTheme = {
      ...theme,
      fontFaces: [inter],
      fontFamilies: { body: `'${inter.fontFamily}', sans-serif` },
    };

    it("writes @font-face rules first, outside the layers, with the declared descriptors", () => {
      const css = buildCSS({ theme: fontTheme, global: { body: { color: theme.colors.ink } }, styles: {} });

      expect(css.split("\n").slice(0, 2)).toEqual([
        "@font-face{font-family:Inter Variable;font-style:normal;font-weight:100 900;src:url(@fontsource-variable/inter/files/inter-latin-wght-normal.woff2) format('woff2-variations');unicode-range:U+0000-00FF, U+0131}",
        "@layer reset, base, tokens, atomic-classes;",
      ]);
    });

    it("writes a project alias path in src as declared", () => {
      const css = buildCSS({
        theme: { ...fontTheme, fontFaces: [{ ...inter, src: "url(@/fonts/test.woff2) format('woff2')" }] },
        global: {},
        styles: {},
      });

      expect(css).toContain("src:url(@/fonts/test.woff2) format('woff2')");
    });

    it("fails on a bad font-weight range and names the font face", () => {
      const message = buildError({ theme: { ...fontTheme, fontFaces: [{ ...inter, fontWeight: "100-900" }] }, global: {}, styles: {} });

      expect(message).toContain("font face \"Inter Variable\" (fontFaces[0]): font-weight: 100-900");
    });

    it("fails on a bad src", () => {
      const message = buildError({ theme: { ...fontTheme, fontFaces: [{ ...inter, src: "url(a.woff2) formt('woff2')" }] }, global: {}, styles: {} });

      expect(message).toContain("font face \"Inter Variable\" (fontFaces[0]): src: url(a.woff2) formt('woff2')");
    });

    it("fails on a font face with no src", () => {
      // flattenEntries drops undefined values, so the font face has no src descriptor.
      const noSrc = { ...inter, src: undefined };
      const message = buildError({ theme: { ...fontTheme, fontFaces: [noSrc] }, global: {}, styles: {} });

      expect(message).toContain("font face \"Inter Variable\" (fontFaces[0]): src\n    An @font-face rule needs a src descriptor");
    });

    it("fails on a font stack whose first name has no font face, and names the stack", () => {
      const message = buildError({
        theme: { ...fontTheme, fontFamilies: { ...fontTheme.fontFamilies, monospace: "Courier Prime, monospace" } },
        global: {},
        styles: {},
      });

      expect(message).toContain("font stack \"monospace\": font-family: Courier Prime, monospace");
      expect(message).toContain("\"Courier Prime\" has no fontFaces entry");
    });

    it("accepts a font stack that starts with a generic family", () => {
      const build = () => buildCSS({
        theme: { ...fontTheme, fontFamilies: { ...fontTheme.fontFamilies, heading: "system-ui, sans-serif" } },
        global: {},
        styles: {},
      });

      expect(build).not.toThrow();
    });

    // An undefined stack would fail the font-family check if the builder passed it on.
    it("skips a stack that is undefined", () => {
      const build = () => buildCSS({
        theme: { ...fontTheme, fontFamilies: { ...fontTheme.fontFamilies, monospace: undefined } },
        global: {},
        styles: {},
      });

      expect(build).not.toThrow();
    });

    describe("the app theme", () => {
      const css = buildCSS({ theme: appTheme, global: appGlobal, styles: {} });

      it("declares Inter latin and latin-ext from the Fontsource package", () => {
        const fontFaceRules = css.split("\n").filter(line => line.startsWith("@font-face"));

        expect(fontFaceRules).toHaveLength(2);
        expect(fontFaceRules[0]).toContain("src:url(@fontsource-variable/inter/files/inter-latin-wght-normal.woff2)");
        expect(fontFaceRules[1]).toContain("src:url(@fontsource-variable/inter/files/inter-latin-ext-wght-normal.woff2)");
      });

      it("gives pre and code no font-family, because the theme has no monospace stack", () => {
        const preCode = css.split("\n").find(line => line.startsWith("pre, code{"));

        expect(appTheme.fontFamilies.monospace).toBeUndefined();
        expect(preCode).toBeDefined();
        expect(preCode).not.toContain("font-family");
      });
    });
  });

  describe("color tokens", () => {
    const light = { canvasColor: "oklch(0.9 0 0)", inkColor: "oklch(0.2 0 0)" };
    const dark = { canvasColor: "oklch(0.25 0 0)", inkColor: "oklch(0.95 0 0)" };
    const tokenTheme = { ...theme, colors: colorVariables(light) };
    const colorModes = { light, dark };

    it("writes the light variables on :root, and the dark variables under data-theme and the OS dark setting", () => {
      const css = buildCSS({ theme: tokenTheme, colorModes, global: {}, styles: {} });
      const darkVariables = "color-scheme:dark;--colors-canvasColor:oklch(0.25 0 0);--colors-inkColor:oklch(0.95 0 0)";

      expect(css).toBe([
        "@layer reset, base, tokens, atomic-classes;",
        "@layer tokens{",
        ":root{color-scheme:light;--colors-canvasColor:oklch(0.9 0 0);--colors-inkColor:oklch(0.2 0 0)}",
        `[data-theme="dark"]{${darkVariables}}`,
        `@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){${darkVariables}}}`,
        "}",
      ].join("\n"));
    });

    // The System choice leaves data-theme unset, so the OS setting applies. Light sets data-theme="light", which
    // the media query block skips, so the :root light variables stay.
    it("skips the OS dark setting when data-theme is light", () => {
      const css = buildCSS({ theme: tokenTheme, colorModes, global: {}, styles: {} });
      const mediaBlock = css.split("\n").find(line => line.startsWith("@media (prefers-color-scheme: dark)"));

      expect(mediaBlock).toMatch(/^@media \(prefers-color-scheme: dark\)\{:root:not\(\[data-theme="light"\]\)\{/);
    });

    // Without color-scheme, native controls and the standard scrollbars stay light in dark mode.
    it("sets color-scheme in every mode block, so native controls and scrollbars match the mode", () => {
      const css = buildCSS({ theme: tokenTheme, colorModes, global: {}, styles: {} });

      expect(css.match(/color-scheme:light/g)).toHaveLength(1);
      expect(css.match(/color-scheme:dark/g)).toHaveLength(2);
    });

    it("names a token's class after the token, with the variable as its value", () => {
      const css = buildCSS({
        theme: tokenTheme,
        colorModes,
        global: {},
        styles: { card: { backgroundColor: tokenTheme.colors.canvasColor, ":hover": { color: tokenTheme.colors.inkColor } } },
      });

      expect(css).toContain(".backgroundColor_canvasColor{background-color:var(--colors-canvasColor)}");
      expect(css).toContain(".hover__color_inkColor:hover{color:var(--colors-inkColor)}");
    });

    it("writes no tokens block when no color modes are passed", () => {
      const css = buildCSS({ theme: tokenTheme, global: {}, styles: {} });

      expect(css).toBe("@layer reset, base, tokens, atomic-classes;");
    });

    // The validator skips values that use var(), so the raw value is checked where the token is declared.
    it("fails on a bad token value and names the token", () => {
      const badLight = { ...light, canvasColor: "oklch(0.9 0" };
      const message = buildError({ theme: tokenTheme, colorModes: { light: badLight, dark }, global: {}, styles: {} });

      expect(message).toContain("color token \"canvasColor\": color: oklch(0.9 0");
    });

    it("fails on a bad dark token value and names the token and the mode", () => {
      const badDark = { ...dark, inkColor: "not-a-color" };
      const message = buildError({ theme: tokenTheme, colorModes: { light, dark: badDark }, global: {}, styles: {} });

      expect(message).toContain("color token \"inkColor\" (dark): color: not-a-color");
      expect(message).toContain("1 CSS validation error");
    });

    // The validator skips custom properties, so a name that isn't a plain identifier would write broken CSS.
    it("fails on a token name that would need escaping, and names the token", () => {
      const badLight = { ...light, "fill color": "oklch(0.5 0 0)" };
      const message = buildError({ theme: tokenTheme, colorModes: { light: badLight, dark }, global: {}, styles: {} });

      expect(message).toContain("color token \"fill color\"\n    A color token name can only use letters, digits");
    });

    it("fails on a dark token name that would need escaping, and names the mode", () => {
      const badDark = { ...dark, "fill color": "oklch(0.5 0 0)" };
      const message = buildError({ theme: tokenTheme, colorModes: { light, dark: badDark }, global: {}, styles: {} });

      expect(message).toContain("color token \"fill color\" (dark)\n    A color token name can only use letters, digits");
    });

    describe("the app theme", () => {
      const css = buildCSS({ theme: appTheme, colorModes: appColorModes, global: {}, styles: {} });

      it("writes a :root variable for every light token, and theme.colors points at each one", () => {
        for (const [name, value] of Object.entries(appLight)) {
          expect(css).toContain(`--colors-${name}:${value}`);
          expect(appTheme.colors[name as keyof typeof appLight]).toBe(`var(--colors-${name})`);
        }
      });

      it("writes every dark token in the data-theme block and the OS dark block", () => {
        const lines = css.split("\n");
        const dataThemeBlock = lines.find(line => line.startsWith("[data-theme=\"dark\"]{"));
        const mediaBlock = lines.find(line => line.startsWith("@media (prefers-color-scheme: dark){"));

        for (const [name, value] of Object.entries(appDark)) {
          expect(dataThemeBlock).toContain(`--colors-${name}:${value}`);
          expect(mediaBlock).toContain(`--colors-${name}:${value}`);
        }
      });

      it("keeps raw palette colors out of theme.colors", () => {
        expect(Object.keys(appTheme.colors)).toEqual(Object.keys(appLight));
      });
    });
  });
});

describe("buildRuntimeData", () => {
  const styles = {
    card: { margin: "0", color: theme.colors.ink, ":hover": { borderRadius: theme.sizes[1] } },
    banner: { color: theme.colors.ink, "@md": { padding: theme.sizes[2] } },
  };

  it("lists every atomic class in the stylesheet once", () => {
    const { classNames } = buildRuntimeData({ theme, styles });
    const css = buildCSS({ theme, global: {}, styles });
    // A rule starts a line, or follows its media query's "){". The selector ends at the first unescaped "{" or ":".
    const stylesheetClasses = [...css.matchAll(/(?:^|\)\{)\.((?:\\.|[^{:])+)/gm)]
      .map(([, escaped]) => escaped.replace(/\\(.)/g, "$1"));

    expect(classNames.toSorted()).toEqual(stylesheetClasses.toSorted());
    expect(new Set(classNames).size).toBe(classNames.length);
  });

  it("keeps the shorthand table entries for the shorthands the styles use, under every condition", () => {
    const table = buildShorthandTable();

    expect(buildRuntimeData({ theme, styles }).shorthands).toEqual({
      margin: table.margin,
      borderRadius: table.borderRadius,
      padding: table.padding,
    });
  });
});

import { describe, expect, it } from "vitest";
import { buildCSS, buildRuntimeData } from "./builder.js";
import { createEngine } from "./engine.js";
import { firstThatWorks } from "./first-that-works.js";
import type { StyleObject } from "./types.js";
import { buildShorthandTable } from "./shorthands.js";
import { colorModes as appColorModes, dark as appDark, light as appLight, theme as appTheme } from "../templates/styles/theme.js";
import { colorVariables } from "./utils.js";
import { base as appBase } from "../templates/styles/base.js";

// A small theme whose values differ from the app theme, so the output shows which theme was used.
const theme = {
  colors: { ink: "oklch(0.2 0 0)", paper: "oklch(0.98 0 0)" },
  sizes: { 1: "0.25rem", 2: "0.5rem" },
  atRuleAliases: {
    "@sm": "@media (width >= 600px)",
    "@md": "@media (width >= 900px)",
    "@lg": "@media (width >= 1200px)",
    "@reducedMotion": "@media (prefers-reduced-motion: reduce)",
  },
  keyframes: {},
};

// A style object with one key the types refuse, so a test can show that the build refuses it too. A computed key typed
// string could also be a custom property, whose value must be a string, so the object goes through Record first.
function untypedStyle(key: string, value: Record<string, unknown>): StyleObject {
  return { [key]: value } as Record<string, unknown> as StyleObject;
}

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
  it("returns the base styles as selector rules", () => {
    const css = buildCSS({
      theme,
      base: { body: { color: theme.colors.ink, "& p": { marginBlock: theme.sizes[2] } } },
      styles: {},
    });

    expect(css).toContain("body{color:oklch(0.2 0 0)}");
    expect(css).toContain("body p{margin-block:0.5rem}");
  });

  it("keeps a custom property's case in the base styles", () => {
    const css = buildCSS({
      theme,
      base: { ":root": { "--headerHeight": "64px", "& p": { "--childColor": theme.colors.ink } } },
      styles: {},
    });

    expect(css).toContain(":root{--headerHeight:64px}");
    expect(css).toContain(":root p{--childColor:oklch(0.2 0 0)}");
  });

  it("names style classes after the given theme's tokens", () => {
    const css = buildCSS({
      theme,
      base: {},
      styles: { card: { color: theme.colors.ink, paddingInline: theme.sizes[1], "&:hover": { color: theme.colors.paper } } },
    });

    expect(css).toContain(".color_ink{color:oklch(0.2 0 0)}");
    expect(css).toContain(".paddingInline_size-1{padding-inline:0.25rem}");
    expect(css).toContain(".\\&\\:hover__color_paper:hover{color:oklch(0.98 0 0)}");
  });

  it("resolves alias keys to the at-rule the given theme's atRuleAliases maps them to", () => {
    const css = buildCSS({
      theme,
      base: {},
      styles: { card: { "@md": { paddingInline: theme.sizes[2] } } },
    });

    expect(css).toContain("@media (width >= 900px){.\\@md__paddingInline_size-2{padding-inline:0.5rem}}");
  });

  describe("layers", () => {
    it("declares the layer order first", () => {
      const css = buildCSS({ theme, base: {}, styles: {} });

      expect(css).toBe("@layer reset, base, tokens, atomic-classes;");
    });

    it("puts base styles and keyframes in base, and style classes in atomic-classes", () => {
      const css = buildCSS({
        theme: { ...theme, keyframes: { fade: { from: { opacity: "0" }, to: { opacity: "1" } } } },
        base: { body: { color: theme.colors.ink } },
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

    it("puts base alias rules in base, after the plain base rules and before the keyframes", () => {
      const css = buildCSS({
        theme: { ...theme, keyframes: { fade: { from: { opacity: "0" } } } },
        base: {
          html: { scrollBehavior: "smooth", "@reducedMotion": { scrollBehavior: "auto" } },
          body: { color: theme.colors.ink },
        },
        styles: {},
      });

      expect(css).toBe([
        "@layer reset, base, tokens, atomic-classes;",
        "@layer base{",
        "html{scroll-behavior:smooth}",
        "body{color:oklch(0.2 0 0)}",
        "@media (prefers-reduced-motion: reduce){html{scroll-behavior:auto}}",
        "@keyframes fade{from{opacity:0}}",
        "}",
      ].join("\n"));
    });

    it("orders style classes as plain rules, then pseudo-state rules, then breakpoint rules", () => {
      // Each style lists its keys in the reverse of the expected order. Rules that tie on everything else sort by
      // their selector text.
      const css = buildCSS({
        theme,
        base: {},
        styles: {
          card: { "@md": { paddingInline: theme.sizes[2] }, "&:hover": { color: theme.colors.ink }, color: theme.colors.paper },
          panel: { "@md": { paddingInline: theme.sizes[1] }, "&:focus": { color: theme.colors.paper }, paddingInline: theme.sizes[1] },
        },
      });

      expect(css).toBe([
        "@layer reset, base, tokens, atomic-classes;",
        "@layer atomic-classes{",
        ".color_paper{color:oklch(0.98 0 0)}",
        ".paddingInline_size-1{padding-inline:0.25rem}",
        ".\\&\\:hover__color_ink:hover{color:oklch(0.2 0 0)}",
        ".\\&\\:focus__color_paper:focus{color:oklch(0.98 0 0)}",
        "@media (width >= 900px){.\\@md__paddingInline_size-1{padding-inline:0.25rem}}",
        "@media (width >= 900px){.\\@md__paddingInline_size-2{padding-inline:0.5rem}}",
        "}",
      ].join("\n"));
    });

    // Breakpoint rules have equal specificity, so the later one wins. If @lg came first because another style
    // used its class first, the @sm value would beat the @lg value on wide screens.
    it("orders breakpoint rules from narrowest to widest, whichever style uses them first", () => {
      const css = buildCSS({
        theme,
        base: {},
        styles: {
          wide: { "@lg": { color: theme.colors.paper } },
          card: { "@sm": { color: theme.colors.ink }, "@md": { paddingInline: theme.sizes[1] }, "@lg": { color: theme.colors.paper } },
        },
      });

      expect(css).toBe([
        "@layer reset, base, tokens, atomic-classes;",
        "@layer atomic-classes{",
        "@media (width >= 600px){.\\@sm__color_ink{color:oklch(0.2 0 0)}}",
        "@media (width >= 900px){.\\@md__paddingInline_size-1{padding-inline:0.25rem}}",
        "@media (width >= 1200px){.\\@lg__color_paper{color:oklch(0.98 0 0)}}",
        "}",
      ].join("\n"));
    });

    // A reduced-motion value must beat a breakpoint value, so it is listed after the breakpoints.
    it("orders alias rules in atRuleAliases order, for aliases that aren't widths too", () => {
      const css = buildCSS({
        theme,
        base: {},
        styles: {
          mark: { "@reducedMotion": { transform: "none" }, "@lg": { transform: "scale(1.2)" }, "@sm": { color: theme.colors.ink } },
        },
      });

      expect(css).toBe([
        "@layer reset, base, tokens, atomic-classes;",
        "@layer atomic-classes{",
        "@media (width >= 600px){.\\@sm__color_ink{color:oklch(0.2 0 0)}}",
        String.raw`@media (width >= 1200px){.\@lg__transform_\[scale\(1\.2\)\]{transform:scale(1.2)}}`,
        String.raw`@media (prefers-reduced-motion: reduce){.\@reducedMotion__transform_\[none\]{transform:none}}`,
        "}",
      ].join("\n"));
    });

    // A disabled button still matches :hover, so the disabled rule must come after the hover rule.
    it("orders pseudo-state rules by the pseudo-selector map, whichever style uses them first", () => {
      const css = buildCSS({
        theme,
        base: {},
        styles: {
          button: { "&:disabled": { color: theme.colors.ink }, "&:focus": { color: theme.colors.ink }, "&:hover": { color: theme.colors.paper } },
        },
      });

      expect(css).toBe([
        "@layer reset, base, tokens, atomic-classes;",
        "@layer atomic-classes{",
        ".\\&\\:hover__color_paper:hover{color:oklch(0.98 0 0)}",
        ".\\&\\:focus__color_ink:focus{color:oklch(0.2 0 0)}",
        ".\\&\\:disabled__color_ink:disabled{color:oklch(0.2 0 0)}",
        "}",
      ].join("\n"));
    });

    // Shorthand rules and their longhand rules have equal specificity, so the later one wins. A longhand must come
    // after the shorthands that cover it, so css({ margin: "0" }, { marginTop: "8px" }) sets an 8px top margin.
    describe("shorthand depth", () => {
      it("orders plain rules from shorthand to longhand, whichever style uses them first", () => {
        const css = buildCSS({
          theme,
          base: {},
          styles: {
            card: { marginInlineStart: theme.sizes[2], marginTop: theme.sizes[2], borderColor: theme.colors.ink },
            panel: { marginInline: theme.sizes[1], border: "1px solid", margin: theme.sizes[1] },
          },
        });

        expect(css).toBe([
          "@layer reset, base, tokens, atomic-classes;",
          "@layer atomic-classes{",
          String.raw`.border_\[1px_solid\]{border:1px solid}`,
          ".margin_size-1{margin:0.25rem}",
          ".borderColor_ink{border-color:oklch(0.2 0 0)}",
          ".marginInline_size-1{margin-inline:0.25rem}",
          ".marginTop_size-2{margin-top:0.5rem}",
          ".marginInlineStart_size-2{margin-inline-start:0.5rem}",
          "}",
        ].join("\n"));
      });

      it("orders pseudo-state and breakpoint rules by condition first, then from shorthand to longhand", () => {
        const css = buildCSS({
          theme,
          base: {},
          styles: {
            card: {
              "&:disabled": { marginTop: theme.sizes[2] },
              "&:hover": { marginInline: theme.sizes[2], margin: theme.sizes[1] },
              "@md": { marginTop: theme.sizes[2], margin: theme.sizes[1] },
            },
          },
        });

        expect(css).toBe([
          "@layer reset, base, tokens, atomic-classes;",
          "@layer atomic-classes{",
          ".\\&\\:hover__margin_size-1:hover{margin:0.25rem}",
          ".\\&\\:hover__marginInline_size-2:hover{margin-inline:0.5rem}",
          ".\\&\\:disabled__marginTop_size-2:disabled{margin-top:0.5rem}",
          "@media (width >= 900px){.\\@md__margin_size-1{margin:0.25rem}}",
          "@media (width >= 900px){.\\@md__marginTop_size-2{margin-top:0.5rem}}",
          "}",
        ].join("\n"));
      });

      // If depth came first, the @sm longhand would come after the @md shorthand and beat it on wide screens.
      it("puts a narrower breakpoint's longhand before a wider breakpoint's shorthand", () => {
        const css = buildCSS({
          theme,
          base: {},
          styles: {
            card: { "@md": { margin: "0" } },
            panel: { "@sm": { marginInlineStart: theme.sizes[2] } },
          },
        });

        expect(css).toBe([
          "@layer reset, base, tokens, atomic-classes;",
          "@layer atomic-classes{",
          "@media (width >= 600px){.\\@sm__marginInlineStart_size-2{margin-inline-start:0.5rem}}",
          String.raw`@media (width >= 900px){.\@md__margin_\[0\]{margin:0}}`,
          "}",
        ].join("\n"));
      });
    });

    // A nested layer would make the breakpoint rule beat the hover rule at every screen size.
    // In one layer, the hover selector's higher specificity wins.
    it("puts pseudo-state and breakpoint rules for the same property directly in atomic-classes", () => {
      const css = buildCSS({
        theme,
        base: {},
        styles: { card: { "&:hover": { color: theme.colors.ink }, "@md": { color: theme.colors.paper } } },
      });

      expect(css).toBe([
        "@layer reset, base, tokens, atomic-classes;",
        "@layer atomic-classes{",
        ".\\&\\:hover__color_ink:hover{color:oklch(0.2 0 0)}",
        "@media (width >= 900px){.\\@md__color_paper{color:oklch(0.98 0 0)}}",
        "}",
      ].join("\n"));
      expect(css.match(/@layer/g)).toHaveLength(2);
    });

    // tbody tr:last-child has higher specificity than a class, so only the layer order lets the class win.
    it("puts a high-specificity base selector in a layer below the atomic classes", () => {
      const css = buildCSS({
        theme,
        base: { "tbody tr:last-child": { paddingInline: theme.sizes[2] } },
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
      const message = buildError({ theme, base: {}, styles: { "elementSizes.md": { width: "10pxx" } } });

      expect(message).toContain("style \"elementSizes.md\": width: 10pxx");
      expect(message).toContain("Mismatch");
    });

    it("checks values under pseudo-state and breakpoint keys", () => {
      const message = buildError({
        theme,
        base: {},
        styles: { card: { "&:hover": { width: "1pxx" }, "@md": { width: "2pxx" } } },
      });

      expect(message).toContain("style \"card\" (&:hover): width: 1pxx");
      expect(message).toContain("style \"card\" (@md): width: 2pxx");
    });

    it("fails on a malformed selector in the base styles", () => {
      const message = buildError({ theme, base: { "a[href": { color: theme.colors.ink } }, styles: {} });

      expect(message).toContain("base selector \"a[href\"");
      expect(message).toContain("Attribute selector");
    });

    it("fails on a malformed nested selector in the base styles", () => {
      const message = buildError({
        theme,
        base: { body: { "& p:hover(": { color: theme.colors.ink } } },
        styles: {},
      });

      expect(message).toContain("base selector \"body p:hover(\"");
    });

    it("fails on an invalid value in the base styles and names the selector", () => {
      const message = buildError({ theme, base: { "body p": { width: "10pxx" } }, styles: {} });

      expect(message).toContain("base selector \"body p\": width: 10pxx");
    });

    it("fails on an invalid value under an alias in the base styles and names the alias", () => {
      const message = buildError({ theme, base: { "body p": { "@md": { width: "10pxx" } } }, styles: {} });

      expect(message).toContain("base selector \"body p\" (@md): width: 10pxx");
    });

    it("gives the !important reason for where the declaration came from", () => {
      const message = buildError({
        theme: { ...theme, keyframes: { fade: { from: { opacity: "0 !important" } } } },
        colorModes: { light: { inkColor: "oklch(0.2 0 0) !important" }, dark: { inkColor: "oklch(0.9 0 0)" } },
        base: { body: { width: "10px !important" } },
        styles: { card: { width: "10px !important" } },
      });

      expect(message).toContain("style \"card\": width: 10px !important\n    `!important` is not supported: `css()` already makes");
      expect(message).toContain("base selector \"body\": width: 10px !important\n    `!important` is not supported in base styles");
      expect(message).toContain("keyframe \"fade\" at \"from\": opacity: 0 !important\n    `!important` is not supported in a keyframe");
      expect(message).toContain("color token \"inkColor\": color: oklch(0.2 0 0) !important\n    `!important` is not supported in a color token");
    });

    it("fails on a raw at-rule key in the base styles", () => {
      const message = buildError({ theme, base: { nav: { "@media print": { display: "none" } } }, styles: {} });

      expect(message).toContain("base selector \"nav\": \"@media print\": A style can't use an at-rule as a key.");
    });

    it("fails on a custom property value that would end its declaration, in a style or the base styles", () => {
      const message = buildError({
        theme,
        base: { ":root": { "--headerHeight": "64px}body{display:none" } },
        styles: { card: { "&:hover": { "--childColor": "red; color: blue" } } },
      });

      expect(message).toContain("style \"card\" (&:hover): --childColor: red; color: blue");
      expect(message).toContain("base selector \":root\": --headerHeight: 64px}body{display:none");
      expect(message).toContain("A custom property value can't hold");
    });

    it("fails on an invalid keyframe value and names the keyframe and stop", () => {
      const message = buildError({
        theme: { ...theme, keyframes: { fade: { to: { opacity: "abc" } } } },
        base: {},
        styles: {},
      });

      expect(message).toContain("keyframe \"fade\" at \"to\": opacity: abc");
      expect(message).toContain("Mismatch");
    });

    // The Keyframes type rejects a typo like "fromm", but it allows any number before "%".
    it("fails on an invalid keyframe stop and names the keyframe", () => {
      const message = buildError({
        theme: { ...theme, keyframes: { fade: { "150%": { opacity: "0" } } } },
        base: {},
        styles: {},
      });

      expect(message).toContain("keyframe \"fade\" stop \"150%\"");
      expect(message).toContain("\"150%\" is not a keyframe stop");
    });

    // Before atRuleAliases, a breakpoint was only a width, and the engine wrapped it in a min-width query.
    it("fails on an alias that is a width instead of a full at-rule, and suggests the at-rule", () => {
      const message = buildError({
        theme: { ...theme, atRuleAliases: { ...theme.atRuleAliases, "@md": "900px" } },
        base: {},
        styles: {},
      });

      expect(message).toContain("design-engine: 1 CSS validation error");
      expect(message).toContain("at-rule alias \"@md\": 900px");
      expect(message).toContain("An alias must be a full at-rule, such as \"@media (width >= 900px)\"");
    });

    // Without this check the engine would drop the key and its styles with no error.
    it("fails on an \"@\" key that isn't an alias, and names the style and the aliases", () => {
      const message = buildError({ theme, base: {}, styles: { card: { "@tablet": { color: theme.colors.ink } } } });

      expect(message).toContain("design-engine: 1 CSS validation error");
      expect(message).toContain("style \"card\": @tablet\n    \"@tablet\" is not in atRuleAliases. Use one of @sm, @md, @lg, @reducedMotion, or add it to atRuleAliases in theme.ts");
    });

    it.each(["@media (width >= 900px)", "@media(width>=900px)"])("fails on the raw at-rule key %j, and says to add an alias", (key) => {
      const message = buildError({ theme, base: {}, styles: { card: untypedStyle(key, { color: theme.colors.ink }) } });

      expect(message).toContain(`style "card": ${key}\n    A style can't use an at-rule as a key. Add an alias for it to atRuleAliases in theme.ts, such as "@md": "${key}", and use the alias`);
    });

    // Native CSS nesting needs "&" for a pseudo-class or pseudo-element on the element itself (ADR 0005, section 1).
    it.each([
      [":hover", "&:hover"],
      ["::before", "&::before"],
      [":checked::before", "&:checked::before"],
    ])("fails on the bare key %j and says to write %j", (key, fix) => {
      const message = buildError({ theme, base: {}, styles: { button: untypedStyle(key, { color: theme.colors.ink }) } });

      expect(message).toContain("design-engine: 1 CSS validation error");
      expect(message).toContain(`style "button": ${key}\n    A pseudo-class or pseudo-element key needs "&" in front, as in native CSS nesting. Write "${fix}"`);
    });

    it("fails on a bare key nested under a \"&\" key, and names the keys above it", () => {
      const message = buildError({
        theme,
        base: {},
        // @ts-expect-error The types reject a bare key too. This checks the build error an untyped caller gets.
        styles: { button: { "&:hover": { ":focus-visible": { color: theme.colors.ink } } } },
      });

      expect(message).toContain("style \"button\" (&:hover): :focus-visible\n    A pseudo-class or pseudo-element key needs \"&\" in front, as in native CSS nesting. Write \"&:focus-visible\"");
    });

    // Aliases nest like native at-rules, outer first (ADR 0005, section 10).
    it("accepts an alias nested inside another alias, and nests their at-rules in the order written", () => {
      const css = buildCSS({
        theme,
        base: {},
        styles: { mark: { "@md": { color: theme.colors.ink, "@reducedMotion": { transform: "none" } } } },
      });

      expect(css).toContain("@media (width >= 900px){@media (prefers-reduced-motion: reduce){.\\@md__\\@reducedMotion__transform_\\[none\\]{transform:none}}}");
    });

    it("fails on a key that isn't an alias nested under another key, and names the keys above it", () => {
      const message = buildError({
        theme,
        base: {},
        styles: { card: { "&:hover": { "@md": { "@tablet": { color: theme.colors.ink } } } } },
      });

      expect(message).toContain("design-engine: 1 CSS validation error");
      expect(message).toContain("style \"card\" (&:hover > @md): @tablet\n    \"@tablet\" is not in atRuleAliases. Use one of @sm, @md, @lg, @reducedMotion, or add it to atRuleAliases in theme.ts");
    });

    it("accepts an @starting-style alias, and gives its rules an ID's specificity (ADR 0005, section 11)", () => {
      const css = buildCSS({
        theme: { ...theme, atRuleAliases: { "@starting": "@starting-style" } },
        base: {},
        styles: { popover: { "@starting": { opacity: "0" } } },
      });

      expect(css).toContain("@starting-style{.\\@starting__opacity_\\[0\\]:not(#\\#){opacity:0}}");
    });

    // Native CSS drops an @starting-style rule with a condition without a word, so the build fails instead.
    it("fails on an @starting-style alias with a condition", () => {
      const message = buildError({
        theme: { ...theme, atRuleAliases: { "@starting": "@starting-style (width >= 768px)" } },
        base: {},
        styles: {},
      });

      expect(message).toContain("design-engine: 1 CSS validation error");
      expect(message).toContain("at-rule alias \"@starting\": @starting-style (width >= 768px)\n    @starting-style takes no condition. Write \"@starting-style\", and nest it inside another alias for a condition, such as \"@md\": { \"@starting\": … }");
    });

    it("fails on an alias that isn't an @media, @container or @supports at-rule, or has no condition", () => {
      const message = buildError({
        theme: { ...theme, atRuleAliases: { "@print": "@layer print", "@any": "@media" } },
        base: {},
        styles: {},
      });

      expect(message).toContain("design-engine: 2 CSS validation errors");
      expect(message).toContain("at-rule alias \"@print\": @layer print\n    An alias must be an @media, @container, @supports or @starting-style at-rule");
      expect(message).toContain("at-rule alias \"@any\": @media\n    An alias needs a condition, such as \"@media (width >= 768px)\"");
    });

    // The name, "@" included, is the class-name prefix. A class name can't hold whitespace, and "_" would blur
    // the "__" separator, so the name is letters and digits.
    it.each(["md", "@my-alias", "@", "@md lg"])("fails on the alias name %j", (name) => {
      const message = buildError({
        theme: { ...theme, atRuleAliases: { [name]: "@media (width >= 900px)" } },
        base: {},
        styles: {},
      });

      expect(message).toContain(`at-rule alias "${name}"\n    An alias name must be "@" followed by letters and digits, such as "@md"`);
    });

    it("fails on width aliases that don't go from narrowest to widest, in min-width or range syntax", () => {
      const message = buildError({
        theme: {
          ...theme,
          atRuleAliases: { "@sm": "@media (min-width: 600px)", "@md": "@media (width >= 1200px)", "@lg": "@media (min-width: 900px)" },
        },
        base: {},
        styles: {},
      });

      expect(message).toContain("design-engine: 1 CSS validation error");
      expect(message).toContain("at-rule alias \"@lg\": @media (min-width: 900px)");
      expect(message).toContain("not wider than at-rule alias \"@md\" (1200px)");
    });

    it("fails on a width alias whose width isn't a length", () => {
      const message = buildError({
        theme: { ...theme, atRuleAliases: { "@md": "@media (min-width: auto)" } },
        base: {},
        styles: {},
      });

      expect(message).toContain("at-rule alias \"@md\": @media (min-width: auto)");
      expect(message).toContain("A width must be a length, such as 900px or 40rem");
    });

    // These aliases can go anywhere in atRuleAliases, because the build can't order them against the widths.
    it("skips the width check for aliases that aren't one min-width or width >= condition", () => {
      const aliases = {
        ...theme.atRuleAliases,
        "@narrow": "@media (max-width: 100px)",
        "@narrowRange": "@media (width < 100px)",
        "@hoverSm": "@media (width >= 100px) and (hover: hover)",
        "@cardSm": "@container (width >= 100px)",
        "@grid": "@supports (display: grid)",
      };

      expect(() => buildCSS({ theme: { ...theme, atRuleAliases: aliases }, base: {}, styles: {} })).not.toThrow();
    });

    it("catches a bad token value where a style uses it", () => {
      const badTheme = { ...theme, sizes: { ...theme.sizes, 3: "1remm" } };
      const message = buildError({
        theme: badTheme,
        base: {},
        styles: { card: { paddingInline: badTheme.sizes[3] } },
      });

      expect(message).toContain("style \"card\": padding-inline: 1remm");
    });

    it("reports every error in one throw", () => {
      const message = buildError({
        theme: { ...theme, keyframes: { fade: { to: { opacity: "abc" } } } },
        base: { "a[href": { color: theme.colors.ink }, body: { width: "3pxx" } },
        styles: { card: { width: "10pxx" } },
      });

      expect(message).toContain("design-engine: 4 CSS validation errors");
      expect(message).toContain("width: 10pxx");
      expect(message).toContain("width: 3pxx");
      expect(message).toContain("opacity: abc");
      expect(message).toContain("base selector \"a[href\"");
    });

    // A browser drops a rule with a pseudo it doesn't know without a word, so the build fails instead.
    describe("pseudo-classes and pseudo-elements", () => {
      it("fails on an unknown pseudo-class in a style and in a base selector", () => {
        const message = buildError({
          theme,
          base: { "a:hovr": { color: theme.colors.ink } },
          styles: { button: { "&:hovr": { color: theme.colors.ink } } },
        });

        expect(message).toContain("design-engine: 2 CSS validation errors");
        expect(message).toContain("style \"button\" (&:hovr)\n    \":hovr\" is not a known pseudo-class. Check the spelling");
        expect(message).toContain("base selector \"a:hovr\"\n    \":hovr\" is not a known pseudo-class. Check the spelling");
      });

      it("fails on an unknown pseudo-element, and on a pseudo-class written with or without its parentheses by mistake", () => {
        const message = buildError({
          theme,
          base: {},
          styles: {
            input: { "&::placeholdr": { color: theme.colors.ink } },
            row: { "&:nth-child": { color: theme.colors.ink }, "&:hover()": { color: theme.colors.ink } },
          },
        });

        expect(message).toContain("design-engine: 3 CSS validation errors");
        expect(message).toContain("\"::placeholdr\" is not a known pseudo-element. Check the spelling");
        expect(message).toContain("\":nth-child\" is not a known pseudo-class. Check the spelling");
        expect(message).toContain("\":hover()\" is not a known pseudo-class. Check the spelling");
      });

      it("fails on the single-colon spelling of a pseudo-element, and suggests two colons", () => {
        const message = buildError({
          theme,
          base: { "p:first-line": { color: theme.colors.ink } },
          styles: { mark: { "&:before": { content: "\"\"" } } },
        });

        expect(message).toContain("design-engine: 2 CSS validation errors");
        expect(message).toContain("style \"mark\" (&:before)\n    \":before\" is the old single-colon spelling of a pseudo-element. Write \"::before\"");
        expect(message).toContain("base selector \"p:first-line\"\n    \":first-line\" is the old single-colon spelling of a pseudo-element. Write \"::first-line\"");
      });

      // The starting-style boost puts ":not(#\#)" before a "::" pseudo-element only. A single-colon one never reaches it,
      // because the build fails first.
      it("fails on the single-colon spelling under a base alias, so the starting-style boost never sees it", () => {
        const message = buildError({
          theme: { ...theme, atRuleAliases: { ...theme.atRuleAliases, "@starting": "@starting-style" } },
          base: { "p:before": { "@starting": { opacity: "0" } } },
          styles: {},
        });

        expect(message).toContain("base selector \"p:before\"\n    \":before\" is the old single-colon spelling of a pseudo-element. Write \"::before\"");
      });

      it("reports a bad base selector once, however many aliases it has", () => {
        const message = buildError({
          theme,
          base: {
            "p:before": { color: theme.colors.ink, "@md": { color: theme.colors.paper }, "@lg": { color: theme.colors.ink } },
          },
          styles: {},
        });

        expect(message).toContain("design-engine: 1 CSS validation error\n");
        expect(message).toContain("base selector \"p:before\"\n    \":before\" is the old single-colon spelling");
      });

      it("accepts known names, vendor-prefixed names, and a pseudo-class after a pseudo-element", () => {
        expect(() => buildCSS({
          theme,
          base: { "input::-moz-placeholder": { color: theme.colors.ink } },
          styles: {
            scroller: {
              "&::-webkit-scrollbar": { width: "8px" },
              "&:-moz-focusring": { color: theme.colors.ink },
              "&:nth-child(2n of .row)": { color: theme.colors.ink },
              "&:popover-open": { color: theme.colors.ink },
              "&::before:hover": { color: theme.colors.ink },
              "&::part(tab):focus-visible": { color: theme.colors.ink },
            },
          },
        })).not.toThrow();
      });

      it("fails on a list that mixes a vendor-prefixed pseudo with items that don't share its prefix", () => {
        const message = buildError({
          theme,
          base: { "input::-moz-placeholder, input::placeholder": { color: theme.colors.ink } },
          styles: {
            field: {
              "&:hover, &:-moz-focusring": { color: theme.colors.ink },
              "&:focus, &:not(:-moz-focusring)": { color: theme.colors.ink },
            },
          },
        });

        const reason = (pseudo: string) => `A list with "${pseudo}" in some items and not others is dropped whole by a browser that doesn't know it. Write each item as its own key, or wrap a vendor-prefixed pseudo-class in ":is()", which forgives it`;
        expect(message).toContain("design-engine: 3 CSS validation errors");
        expect(message).toContain(`style "field" (&:hover, &:-moz-focusring)\n    ${reason(":-moz-focusring")}`);
        expect(message).toContain(`style "field" (&:focus, &:not(:-moz-focusring))\n    ${reason(":-moz-focusring")}`);
        expect(message).toContain(`base selector "input::-moz-placeholder, input::placeholder"\n    ${reason("::-moz-placeholder")}`);
      });

      it("accepts a list whose items share a vendor prefix, or that wraps it in :is() or :where()", () => {
        expect(() => buildCSS({
          theme,
          base: {},
          styles: {
            scroller: {
              "&::-webkit-scrollbar, &::-webkit-scrollbar-corner": { width: "8px" },
              "&:hover, &:is(:-moz-focusring)": { color: theme.colors.ink },
              "&:focus, &:where(:-moz-focusring)": { color: theme.colors.ink },
            },
          },
        })).not.toThrow();
      });
    });
  });

  describe("firstThatWorks() values", () => {
    it("writes one declaration per value in a style, a base style, and a keyframe, in CSS order", () => {
      const css = buildCSS({
        theme: { ...theme, keyframes: { grow: { to: { height: firstThatWorks("100dvh", "100vh") } } } },
        base: { body: { minHeight: firstThatWorks("100dvh", "100vh") } },
        styles: { page: { minHeight: firstThatWorks("100dvh", "100vh") } },
      });

      expect(css).toContain(".minHeight_\\[firstThatWorks\\(100dvh\\,_100vh\\)\\]{min-height:100vh;min-height:100dvh}");
      expect(css).toContain("body{min-height:100vh;min-height:100dvh}");
      expect(css).toContain("@keyframes grow{to{height:100vh;height:100dvh}}");
    });

    it("checks every value, and names the bad one", () => {
      const message = buildError({
        theme: { ...theme, keyframes: { grow: { to: { height: firstThatWorks("3pxx", "100vh") } } } },
        base: { body: { minHeight: firstThatWorks("2pxx", "100vh") } },
        styles: { page: { minHeight: firstThatWorks("100dvh", "1pxx") } },
      });

      expect(message).toContain("style \"page\": min-height: 1pxx");
      expect(message).toContain("base selector \"body\": min-height: 2pxx");
      expect(message).toContain("keyframe \"grow\" at \"to\": height: 3pxx");
      expect(message).not.toContain("100dvh");
    });

    it("names the class after a theme token that holds the same call", () => {
      const tokenTheme = { ...theme, sizes: { ...theme.sizes, screenHeight: firstThatWorks("100dvh", "100vh") } };
      const css = buildCSS({ theme: tokenTheme, base: {}, styles: { page: { minHeight: tokenTheme.sizes.screenHeight } } });

      expect(css).toContain(".minHeight_size-screenHeight{min-height:100vh;min-height:100dvh}");
    });

    it("lists the class in the runtime data", () => {
      const { classNames } = buildRuntimeData({ theme, styles: { page: { minHeight: firstThatWorks("100dvh", "100vh") } } });

      expect(classNames).toEqual(["minHeight_[firstThatWorks(100dvh,_100vh)]"]);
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
      const css = buildCSS({ theme: fontTheme, base: { body: { color: theme.colors.ink } }, styles: {} });

      expect(css.split("\n").slice(0, 2)).toEqual([
        "@font-face{font-family:Inter Variable;font-style:normal;font-weight:100 900;src:url(@fontsource-variable/inter/files/inter-latin-wght-normal.woff2) format('woff2-variations');unicode-range:U+0000-00FF, U+0131}",
        "@layer reset, base, tokens, atomic-classes;",
      ]);
    });

    it("writes a project alias path in src as declared", () => {
      const css = buildCSS({
        theme: { ...fontTheme, fontFaces: [{ ...inter, src: "url(@/fonts/test.woff2) format('woff2')" }] },
        base: {},
        styles: {},
      });

      expect(css).toContain("src:url(@/fonts/test.woff2) format('woff2')");
    });

    it("fails on a bad font-weight range and names the font face", () => {
      const message = buildError({ theme: { ...fontTheme, fontFaces: [{ ...inter, fontWeight: "100-900" }] }, base: {}, styles: {} });

      expect(message).toContain("font face \"Inter Variable\" (fontFaces[0]): font-weight: 100-900");
    });

    it("fails on a bad src", () => {
      const message = buildError({ theme: { ...fontTheme, fontFaces: [{ ...inter, src: "url(a.woff2) formt('woff2')" }] }, base: {}, styles: {} });

      expect(message).toContain("font face \"Inter Variable\" (fontFaces[0]): src: url(a.woff2) formt('woff2')");
    });

    it("fails on a font face with no src", () => {
      // flattenEntries drops undefined values, so the font face has no src descriptor.
      const noSrc = { ...inter, src: undefined };
      const message = buildError({ theme: { ...fontTheme, fontFaces: [noSrc] }, base: {}, styles: {} });

      expect(message).toContain("font face \"Inter Variable\" (fontFaces[0]): src\n    An @font-face rule needs a src descriptor");
    });

    it("fails on a font stack whose first name has no font face, and names the stack", () => {
      const message = buildError({
        theme: { ...fontTheme, fontFamilies: { ...fontTheme.fontFamilies, monospace: "Courier Prime, monospace" } },
        base: {},
        styles: {},
      });

      expect(message).toContain("font stack \"monospace\": font-family: Courier Prime, monospace");
      expect(message).toContain("\"Courier Prime\" has no fontFaces entry");
    });

    it("accepts a font stack that starts with a generic family", () => {
      const build = () => buildCSS({
        theme: { ...fontTheme, fontFamilies: { ...fontTheme.fontFamilies, heading: "system-ui, sans-serif" } },
        base: {},
        styles: {},
      });

      expect(build).not.toThrow();
    });

    // An undefined stack would fail the font-family check if the builder passed it on.
    it("skips a stack that is undefined", () => {
      const build = () => buildCSS({
        theme: { ...fontTheme, fontFamilies: { ...fontTheme.fontFamilies, monospace: undefined } },
        base: {},
        styles: {},
      });

      expect(build).not.toThrow();
    });

    describe("the app theme", () => {
      const css = buildCSS({ theme: appTheme, base: appBase, styles: {} });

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
      const css = buildCSS({ theme: tokenTheme, colorModes, base: {}, styles: {} });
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
      const css = buildCSS({ theme: tokenTheme, colorModes, base: {}, styles: {} });
      const mediaBlock = css.split("\n").find(line => line.startsWith("@media (prefers-color-scheme: dark)"));

      expect(mediaBlock).toMatch(/^@media \(prefers-color-scheme: dark\)\{:root:not\(\[data-theme="light"\]\)\{/);
    });

    // Without color-scheme, native controls and the standard scrollbars stay light in dark mode.
    it("sets color-scheme in every mode block, so native controls and scrollbars match the mode", () => {
      const css = buildCSS({ theme: tokenTheme, colorModes, base: {}, styles: {} });

      expect(css.match(/color-scheme:light/g)).toHaveLength(1);
      expect(css.match(/color-scheme:dark/g)).toHaveLength(2);
    });

    it("names a token's class after the token, with the variable as its value", () => {
      const css = buildCSS({
        theme: tokenTheme,
        colorModes,
        base: {},
        styles: { card: { backgroundColor: tokenTheme.colors.canvasColor, "&:hover": { color: tokenTheme.colors.inkColor } } },
      });

      expect(css).toContain(".backgroundColor_canvasColor{background-color:var(--colors-canvasColor)}");
      expect(css).toContain(".\\&\\:hover__color_inkColor:hover{color:var(--colors-inkColor)}");
    });

    it("writes no tokens block when no color modes are passed", () => {
      const css = buildCSS({ theme: tokenTheme, base: {}, styles: {} });

      expect(css).toBe("@layer reset, base, tokens, atomic-classes;");
    });

    // The validator skips values that use var(), so the raw value is checked where the token is declared.
    it("fails on a bad token value and names the token", () => {
      const badLight = { ...light, canvasColor: "oklch(0.9 0" };
      const message = buildError({ theme: tokenTheme, colorModes: { light: badLight, dark }, base: {}, styles: {} });

      expect(message).toContain("color token \"canvasColor\": color: oklch(0.9 0");
    });

    it("fails on a bad dark token value and names the token and the mode", () => {
      const badDark = { ...dark, inkColor: "not-a-color" };
      const message = buildError({ theme: tokenTheme, colorModes: { light, dark: badDark }, base: {}, styles: {} });

      expect(message).toContain("color token \"inkColor\" (dark): color: not-a-color");
      expect(message).toContain("1 CSS validation error");
    });

    // The validator skips custom properties, so a name that isn't a plain identifier would write broken CSS.
    it("fails on a token name that would need escaping, and names the token", () => {
      const badLight = { ...light, "fill color": "oklch(0.5 0 0)" };
      const message = buildError({ theme: tokenTheme, colorModes: { light: badLight, dark }, base: {}, styles: {} });

      expect(message).toContain("color token \"fill color\"\n    A color token name can only use letters, digits");
    });

    it("fails on a dark token name that would need escaping, and names the mode", () => {
      const badDark = { ...dark, "fill color": "oklch(0.5 0 0)" };
      const message = buildError({ theme: tokenTheme, colorModes: { light, dark: badDark }, base: {}, styles: {} });

      expect(message).toContain("color token \"fill color\" (dark)\n    A color token name can only use letters, digits");
    });

    describe("the app theme", () => {
      const css = buildCSS({ theme: appTheme, colorModes: appColorModes, base: {}, styles: {} });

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
    card: { margin: "0", color: theme.colors.ink, "&:hover": { borderRadius: theme.sizes[1] } },
    banner: { color: theme.colors.ink, "@md": { padding: theme.sizes[2] } },
  };

  it("lists every atomic class in the stylesheet once", () => {
    const { classNames } = buildRuntimeData({ theme, styles });
    const css = buildCSS({ theme, base: {}, styles });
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

  it("walks each style object once across buildCSS and buildRuntimeData", () => {
    // Counts how many times a walk reads the style's "color" value.
    function countingStyle(): { style: StyleObject; reads: () => number } {
      let reads = 0;
      const style: StyleObject = { "&:hover": { borderRadius: theme.sizes[1] } };
      Object.defineProperty(style, "color", { enumerable: true, get: () => (reads++, theme.colors.ink) });
      return { style, reads: () => reads };
    }
    const once = countingStyle();
    createEngine(theme).walkStyle(once.style);
    const build = countingStyle();
    const styles = { card: build.style };

    buildCSS({ theme, base: {}, styles });
    buildRuntimeData({ theme, styles });

    expect(build.reads()).toBe(once.reads());
  });
});

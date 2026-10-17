import { describe, expect, it } from "vitest";
import { buildCSS } from "./builder";

// A small theme whose values differ from the app theme, so the output shows which theme was used.
const theme = {
  colors: { ink: "oklch(0.2 0 0)", paper: "oklch(0.98 0 0)" },
  sizes: { 1: "0.25rem", 2: "0.5rem" },
  mediaQueries: { "@mdMin": "900px" },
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
      styles: { card: { base: { color: theme.colors.ink, paddingInline: theme.sizes[1] }, _hover: { color: theme.colors.paper } } },
    });

    expect(css).toContain(".color_ink{color:oklch(0.2 0 0)}");
    expect(css).toContain(".paddingInline_size-1{padding-inline:0.25rem}");
    expect(css).toContain(".hover__color_paper:hover{color:oklch(0.98 0 0)}");
  });

  it("resolves breakpoint keys against the given theme's media queries", () => {
    const css = buildCSS({
      theme,
      global: {},
      styles: { card: { "@mdMin": { paddingInline: theme.sizes[2] } } },
    });

    expect(css).toBe("@media (min-width: 900px){.mdMin__paddingInline_size-2{padding-inline:0.5rem}}");
  });

  it("emits global styles, then the theme's keyframes, then style classes", () => {
    const css = buildCSS({
      theme: { ...theme, keyframes: { fade: { from: { opacity: "0" }, to: { opacity: "1" } } } },
      global: { body: { color: theme.colors.ink } },
      styles: { card: { color: theme.colors.paper } },
    });

    expect(css).toBe([
      "body{color:oklch(0.2 0 0)}",
      "@keyframes fade{from{opacity:0}to{opacity:1}}",
      ".color_paper{color:oklch(0.98 0 0)}",
    ].join("\n"));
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
        styles: { card: { _hover: { width: "1pxx" }, "@mdMin": { width: "2pxx" } } },
      });

      expect(message).toContain("style \"card\" (_hover): width: 1pxx");
      expect(message).toContain("style \"card\" (@mdMin): width: 2pxx");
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
        theme: { ...theme, mediaQueries: { "@mdMin": "900pxx", "@mdMax": "1200pxx" } },
        global: {},
        styles: {},
      });

      expect(message).toContain("media query \"@mdMin\": min-width: 900pxx");
      expect(message).toContain("media query \"@mdMax\": max-width: 1200pxx");
    });

    it("fails on a breakpoint that isn't a length", () => {
      const message = buildError({
        theme: { ...theme, mediaQueries: { "@mdMin": "auto", "@mdMax": "50%" } },
        global: {},
        styles: {},
      });

      expect(message).toContain("media query \"@mdMin\": min-width: auto");
      expect(message).toContain("media query \"@mdMax\": max-width: 50%");
      expect(message).toContain("A breakpoint must be a length");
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
});

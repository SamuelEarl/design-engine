import { describe, expect, it } from "vitest";
import { buildCSS } from "./builder";

// A small theme whose values differ from the app theme, so the output shows which theme was used.
const theme = {
  colors: { ink: "oklch(0.2 0 0)", paper: "oklch(0.98 0 0)" },
  sizes: { 1: "0.25rem", 2: "0.5rem" },
  mediaQueries: { "@mdMin": "900px" },
  keyframes: {},
};

describe("buildCSS", () => {
  it("returns the global styles as selector rules", () => {
    const css = buildCSS({
      theme,
      global: { body: { color: theme.colors.ink, "& p": { marginBlock: theme.sizes[2] } } },
      styles: [],
    });

    expect(css).toContain("body{color:oklch(0.2 0 0)}");
    expect(css).toContain("body p{margin-block:0.5rem}");
  });

  it("names style classes after the given theme's tokens", () => {
    const css = buildCSS({
      theme,
      global: {},
      styles: [{ base: { color: theme.colors.ink, paddingInline: theme.sizes[1] }, _hover: { color: theme.colors.paper } }],
    });

    expect(css).toContain(".color_ink{color:oklch(0.2 0 0)}");
    expect(css).toContain(".paddingInline_size-1{padding-inline:0.25rem}");
    expect(css).toContain(".hover__color_paper:hover{color:oklch(0.98 0 0)}");
  });

  it("resolves breakpoint keys against the given theme's media queries", () => {
    const css = buildCSS({
      theme,
      global: {},
      styles: [{ "@mdMin": { paddingInline: theme.sizes[2] } }],
    });

    expect(css).toBe("@media (min-width: 900px){.mdMin__paddingInline_size-2{padding-inline:0.5rem}}");
  });

  it("emits global styles, then the theme's keyframes, then style classes", () => {
    const css = buildCSS({
      theme: { ...theme, keyframes: { fade: { from: { opacity: "0" }, to: { opacity: "1" } } } },
      global: { body: { color: theme.colors.ink } },
      styles: [{ color: theme.colors.paper }],
    });

    expect(css).toBe([
      "body{color:oklch(0.2 0 0)}",
      "@keyframes fade{from{opacity:0}to{opacity:1}}",
      ".color_paper{color:oklch(0.98 0 0)}",
    ].join("\n"));
  });
});

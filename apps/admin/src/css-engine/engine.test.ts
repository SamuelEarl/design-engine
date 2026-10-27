import { describe, expect, it } from "vitest";
import { collectGlobalRules, collectKeyframes, createEngine, serializeGlobalRules, serializeKeyframes } from "./engine";
import { buildShorthandTable } from "./shorthands";
import { theme } from "./theme";

const { sizes } = theme;
const { generateAtomicCSS } = createEngine(theme, buildShorthandTable());

describe("block and inline properties", () => {
  it("pass through unchanged in atomic rules", () => {
    const css = generateAtomicCSS([
      { paddingBlock: sizes[2], paddingInline: sizes[6], marginBlock: sizes[4], marginInline: sizes[0] },
    ]);

    expect(css).toContain(".paddingBlock_size-2{padding-block:0.5rem}");
    expect(css).toContain(".paddingInline_size-6{padding-inline:1.5rem}");
    expect(css).toContain(".marginBlock_size-4{margin-block:1rem}");
    expect(css).toContain(".marginInline_size-0{margin-inline:0rem}");
  });

  it("pass through unchanged in global rules", () => {
    const css = serializeGlobalRules(collectGlobalRules({ td: { paddingBlock: sizes[2], paddingInline: sizes[6] } }));

    expect(css).toBe("td{padding-block:0.5rem;padding-inline:1.5rem}");
  });

  it("pass through unchanged in pseudo-state rules", () => {
    const css = generateAtomicCSS([{ ":hover": { paddingBlock: sizes[2], marginInline: sizes[4] } }]);

    expect(css).toContain(".hover__paddingBlock_size-2:hover{padding-block:0.5rem}");
    expect(css).toContain(".hover__marginInline_size-4:hover{margin-inline:1rem}");
  });

  it("pass through unchanged in media query rules", () => {
    const css = generateAtomicCSS([{ "@md": { paddingInline: sizes[6] } }]);

    expect(css).toContain("{.md__paddingInline_size-6{padding-inline:1.5rem}}");
  });
});

describe("pseudo-state keys", () => {
  it("use the key as the selector and strip its colons for the class prefix", () => {
    const css = generateAtomicCSS([{ ":focus-visible": { color: "red" }, "::placeholder": { color: "blue" } }]);

    expect(css).toContain(".focus-visible__color_\\[red\\]:focus-visible{color:red}");
    expect(css).toContain(".placeholder__color_\\[blue\\]::placeholder{color:blue}");
  });

  it("emit no rule for a \":\" key that isn't in the pseudo-selector list", () => {
    expect(generateAtomicCSS([{ ":visited": { color: "red" } }])).toBe("");
  });
});

describe("null and undefined values", () => {
  it("emit no rule", () => {
    const css = generateAtomicCSS([{ width: undefined, height: null, paddingBlock: sizes[2] }]);

    expect(css).toBe(".paddingBlock_size-2{padding-block:0.5rem}");
  });

  it("skip a missing keyframe stop", () => {
    const css = serializeKeyframes(collectKeyframes({ fade: { from: { opacity: "0" }, to: undefined } }));

    expect(css).toBe("@keyframes fade{from{opacity:0}}");
  });
});

describe("nested value objects", () => {
  it("throw in atomic rules and name the property", () => {
    expect(() => generateAtomicCSS([{ padding: { v: sizes[2], h: sizes[6] } }])).toThrow(/padding/);
  });

  it("throw in global rules and name the property", () => {
    expect(() => collectGlobalRules({ hr: { margin: { v: sizes[8], h: sizes[0] } } })).toThrow(/margin/);
  });

  it("throw for array values too", () => {
    expect(() => generateAtomicCSS([{ padding: [sizes[2], sizes[6]] }])).toThrow(/"padding" has an object or array value/);
  });

  it("throw in keyframes and name the property", () => {
    expect(() => collectKeyframes({ slide: { from: { margin: { v: sizes[0], h: sizes[4] } } } })).toThrow(/margin/);
  });
});

describe("a base key", () => {
  it("throws and says to remove it", () => {
    expect(() => generateAtomicCSS([{ base: { color: "red" } }])).toThrow(/Remove "base" and pass a plain style object/);
  });
});

describe("whitespace in a value with no token", () => {
  it("becomes one hyphen per run in the class name", () => {
    const css = generateAtomicCSS([{ border: "\n  1px\tsolid   red\n" }]);

    expect(css).toContain(".border_\\[1px-solid-red\\]{");
  });
});

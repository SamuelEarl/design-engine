import { describe, expect, it } from "vitest";
import { collectBaseRules, collectKeyframes, createEngine, serializeBaseRules, serializeKeyframes } from "./engine.js";
import { buildShorthandTable } from "./shorthands.js";
import { theme } from "../templates/styles/theme.js";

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

  it("pass through unchanged in base rules", () => {
    const css = serializeBaseRules(collectBaseRules({ td: { paddingBlock: sizes[2], paddingInline: sizes[6] } }));

    expect(css).toBe("td{padding-block:0.5rem;padding-inline:1.5rem}");
  });

  it("pass through unchanged in pseudo-state rules", () => {
    const css = generateAtomicCSS([{ ":hover": { paddingBlock: sizes[2], marginInline: sizes[4] } }]);

    expect(css).toContain(".\\:hover__paddingBlock_size-2:hover{padding-block:0.5rem}");
    expect(css).toContain(".\\:hover__marginInline_size-4:hover{margin-inline:1rem}");
  });

  it("pass through unchanged in at-rule alias rules", () => {
    const css = generateAtomicCSS([{ "@md": { paddingInline: sizes[6] } }]);

    expect(css).toContain("{.\\@md__paddingInline_size-6{padding-inline:1.5rem}}");
  });
});

describe("pseudo-state keys", () => {
  it("use the key as the selector and as the class prefix, colons included", () => {
    const css = generateAtomicCSS([{ ":focus-visible": { color: "red" }, "::placeholder": { color: "blue" } }]);

    expect(css).toContain(".\\:focus-visible__color_\\[red\\]:focus-visible{color:red}");
    expect(css).toContain(".\\:\\:placeholder__color_\\[blue\\]::placeholder{color:blue}");
  });

  it("emit a rule for a \":\" key that isn't in the pseudo-selector list", () => {
    const css = generateAtomicCSS([{ ":last-child": { color: "red" } }]);

    expect(css).toBe(".\\:last-child__color_\\[red\\]:last-child{color:red}");
  });

  it("put rules for unlisted keys before the listed ones, so :hover wins", () => {
    const css = generateAtomicCSS([{ ":hover": { color: "blue" } }, { ":last-child": { color: "red" } }]);

    expect(css.indexOf(":last-child{")).toBeLessThan(css.indexOf(":hover{"));
  });

  it("keep a pseudo-class argument in the selector and the class name", () => {
    const css = generateAtomicCSS([{ ":not(.active)": { color: "red" } }]);

    expect(css).toBe(".\\:not\\(\\.active\\)__color_\\[red\\]:not(.active){color:red}");
  });

  it("replace whitespace in a pseudo-class argument with dashes in the class name", () => {
    const css = generateAtomicCSS([{ ":nth-child(2n + 1)": { color: "red" } }]);

    expect(css).toBe(".\\:nth-child\\(2n-\\+-1\\)__color_\\[red\\]:nth-child(2n + 1){color:red}");
  });

  it("keep a pseudo-class followed by a pseudo-element in the selector and the class name", () => {
    const css = generateAtomicCSS([{ ":checked::before": { transform: "scale(1)" } }]);

    expect(css).toBe(".\\:checked\\:\\:before__transform_\\[scale\\(1\\)\\]:checked::before{transform:scale(1)}");
  });

  it("keep one colon or two in the class name, so \":before\" and \"::before\" make different classes", () => {
    const css = generateAtomicCSS([{ ":before": { content: "''" } }, { "::before": { content: "''" } }]);

    expect(css.split("\n")).toEqual([
      ".\\:before__content_\\[\\'\\'\\]:before{content:''}",
      ".\\:\\:before__content_\\[\\'\\'\\]::before{content:''}",
    ]);
  });

  it("throw when two pseudo-states make the same class name", () => {
    expect(() => generateAtomicCSS([{ ":has(.a .b)": { color: "red" } }, { ":has(.a-.b)": { color: "red" } }]))
      .toThrow("design-engine: the pseudo-states \":has(.a .b)\" and \":has(.a-.b)\" both make the class \":has(.a-.b)__color_[red]\".");
  });
});

describe("at-rule alias keys", () => {
  const { generateAtomicCSS: generateWithHoverAlias } = createEngine(
    { ...theme, atRuleAliases: { ...theme.atRuleAliases, "@hover": "@media (hover: hover)" } },
    buildShorthandTable(),
  );

  it("keep the \"@\" in the class prefix", () => {
    const css = generateAtomicCSS([{ "@reducedMotion": { transform: "none" } }]);

    expect(css).toBe("@media (prefers-reduced-motion: reduce){.\\@reducedMotion__transform_\\[none\\]{transform:none}}");
  });

  it("make a different class from a pseudo-state with the same name", () => {
    const css = generateWithHoverAlias([{ ":hover": { color: "red" } }, { "@hover": { color: "red" } }]);

    expect(css.split("\n")).toEqual([
      ".\\:hover__color_\\[red\\]:hover{color:red}",
      "@media (hover: hover){.\\@hover__color_\\[red\\]{color:red}}",
    ]);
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

  it("throw in base rules and name the property", () => {
    expect(() => collectBaseRules({ hr: { margin: { v: sizes[8], h: sizes[0] } } })).toThrow(/margin/);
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

describe("keyframe values", () => {
  it("don't name classes, because they aren't tokens", () => {
    const { generateAtomicCSS } = createEngine(
      { ...theme, keyframes: { fade: { from: { opacity: "0" } } } },
      buildShorthandTable(),
    );
    const css = generateAtomicCSS([{ margin: "0" }]);

    expect(css).toBe(".margin_\\[0\\]{margin:0}");
  });
});

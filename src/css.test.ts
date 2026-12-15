// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { createCSS, createCSSFunction, refillRuntimeCopies } from "./css.ts";
import { firstThatWorks } from "./first-that-works.ts";
import { buildShorthandTable } from "./shorthands.ts";
import type { StyleObject } from "./types.ts";
import { theme } from "../templates/styles/theme.ts";

// These tests use the full table, so they don't depend on which shorthands the app uses. They pass no class
// list, so css() doesn't check classes.
const css = createCSSFunction({ theme, shorthands: buildShorthandTable() });
// The css() an app's barrel exports, which reads the virtual module.
const appCSS = createCSS(theme);

const classesOf = (classNames: string) => classNames.split(" ");

describe("css() \"&\" keys", () => {
  it("return the same class for a chain written flat or nested", () => {
    const expected = "&:hover:not(:disabled)::before__color_[red]";

    expect(css({ "&:hover:not(:disabled)::before": { color: "red" } })).toBe(expected);
    expect(css({ "&:hover": { "&:not(:disabled)": { "&::before": { color: "red" } } } })).toBe(expected);
  });
});

// ADR 0005, section 8: the class is the condition path as written, then {prop}_{value}, with a lossless encoding.
describe("css() class names", () => {
  it("add a part for each alias, and join the \"&\" keys between aliases into one part", () => {
    expect(css({ "&:hover": { "@md": { "&:focus": { color: "red" } } } }))
      .toBe("&:hover__@md__&:focus__color_[red]");
    expect(css({ "@md": { "@reducedMotion": { color: "red" } } })).toBe("@md__@reducedMotion__color_[red]");
  });

  it("turn a run of whitespace outside quotes into one \"_\"", () => {
    expect(css({ "& :hover": { color: "red" } })).toBe("&_:hover__color_[red]");
    expect(css({ "&:nth-child(2n  +\t1)": { color: "red" } })).toBe("&:nth-child(2n_+_1)__color_[red]");
    expect(css({ border: "\n  1px\tsolid   red\n" })).toBe("border_[1px_solid_red]");
  });

  it("turn each space inside quotes into \"_\"", () => {
    expect(css({ content: "'Fast  lane'" })).toBe("content_['Fast__lane']");
  });

  it("escape \"\\\" and \"_\", so an escaped space and an underscore make different classes", () => {
    expect(css({ fontFamily: "Trail\\ Runner" })).toBe("fontFamily_[Trail\\\\_Runner]");
    expect(css({ fontFamily: "Trail_Runner" })).toBe("fontFamily_[Trail\\_Runner]");
  });

  it("make different classes for keys that differ only in whitespace and dashes", () => {
    expect(css({ "&:has(.a .b)": { color: "red" } })).toBe("&:has(.a_.b)__color_[red]");
    expect(css({ "&:has(.a-.b)": { color: "red" } })).toBe("&:has(.a-.b)__color_[red]");
  });

  it("use the token name for a value that differs from the token only in whitespace", () => {
    expect(css({ border: `  ${theme.borders.fieldBorder.replace(/ /g, "   ")} ` })).toBe("border_borders-fieldBorder");
  });

  it("match the samples in ADR 0005, section 8", () => {
    const { colors, boxShadows } = theme;
    expect(css({ "&:hover": { color: colors.primaryFillColor } })).toBe("&:hover__color_primaryFillColor");
    expect(css({ "@md": { "&:hover:not(:disabled)": { boxShadow: boxShadows.surface } } }))
      .toBe("@md__&:hover:not(:disabled)__boxShadow_boxShadows-surface");
    expect(css({ "&:where(label:hover *)": { boxShadow: boxShadows.surface } }))
      .toBe("&:where(label:hover_*)__boxShadow_boxShadows-surface");
    expect(css({ "@md": { "@reducedMotion": { "label:hover &:not(:disabled)::before": { transform: "scale(1)" } } } }))
      .toBe("@md__@reducedMotion__label:hover_&:not(:disabled)::before__transform_[scale(1)]");
  });

  it("make different classes for quoted values that differ only by \"_\" or by spacing", () => {
    const spaced = css({ content: "'a b'" });
    expect(spaced).not.toBe(css({ content: "'a_b'" }));
    expect(spaced).not.toBe(css({ content: "'a  b'" }));
  });

  it("keep a custom property's case, so the class matches the rule's", () => {
    expect(css({ "--childColor": "red", "&:hover": { "--childColor": "blue" } }))
      .toBe("--childColor_[red] &:hover__--childColor_[blue]");
  });

  it("keep only the later value of a custom property", () => {
    expect(css({ "--childColor": "red" }, { "--childColor": "blue" })).toBe("--childColor_[blue]");
  });
});

// Raw values such as "red" aren't theme tokens, so their class names use the bracketed value: color_[red].
describe("css() merge", () => {
  it("keeps the last argument's value for a property", () => {
    expect(css({ color: "red" }, { color: "blue" })).toBe("color_[blue]");
  });

  it("keeps properties that only one argument sets", () => {
    expect(classesOf(css({ color: "red", width: "10px" }, { color: "blue" })))
      .toEqual(["color_[blue]", "width_[10px]"]);
  });

  it("keeps the last value for a property under the same condition", () => {
    expect(css({ "&:hover": { outlineColor: "red" } }, { "&:hover": { outlineColor: "blue" } }))
      .toBe("&:hover__outlineColor_[blue]");
    expect(css({ "@md": { width: "10px" } }, { "@md": { width: "20px" } }))
      .toBe("@md__width_[20px]");
  });

  it("merges keys that differ only in whitespace, as one selector", () => {
    expect(css({ "&  >  li": { color: "red" } }, { "& > li": { color: "blue" } })).toBe("&_>_li__color_[blue]");
  });

  it("keeps the other properties of a condition that a later argument overrides", () => {
    const classes = classesOf(css(
      { "&:hover": { outlineColor: "red", boxShadow: "none" } },
      { "&:hover": { outlineColor: "blue" } },
    ));

    expect(classes).toEqual(["&:hover__outlineColor_[blue]", "&:hover__boxShadow_[none]"]);
  });

  it("merges \":hover\" outlineColor and a plain outlineColor separately", () => {
    const classes = classesOf(css(
      { outlineColor: "red", "&:hover": { outlineColor: "red" }, "&:focus-visible": { outlineColor: "red" } },
      { "&:hover": { outlineColor: "blue" } },
    ));

    expect(classes).toContain("outlineColor_[red]");
    expect(classes).toContain("&:focus-visible__outlineColor_[red]");
    expect(classes).toContain("&:hover__outlineColor_[blue]");
    expect(classes).not.toContain("&:hover__outlineColor_[red]");
  });

  it("merges an alias value separately from a plain value", () => {
    expect(classesOf(css({ "@md": { width: "10px" } }, { width: "20px" })))
      .toEqual(["width_[20px]", "@md__width_[10px]"]);
  });

  it("merges each alias separately and prefixes its classes with the alias name", () => {
    expect(classesOf(css(
      { "@reducedMotion": { transform: "none" }, "@md": { transform: "scale(1.2)" } },
      { "@reducedMotion": { color: "red" } },
    )).sort()).toEqual(["@md__transform_[scale(1.2)]", "@reducedMotion__color_[red]", "@reducedMotion__transform_[none]"]);
  });

  it("returns one class when two arguments set the same value", () => {
    expect(css({ color: "red" }, { color: "red" })).toBe("color_[red]");
  });

  it("merges nested keys at any depth, keeping the other properties of the inner key", () => {
    expect(classesOf(css(
      { "&:hover": { "&::before": { color: "red", width: "10px" } } },
      { "&:hover": { "&::before": { color: "blue" } } },
    ))).toEqual(["&:hover::before__color_[blue]", "&:hover::before__width_[10px]"]);
  });

  it("merges a flat key and the same chain written nested as one key", () => {
    expect(css({ "&:hover": { "&::before": { color: "red" } } }, { "&:hover::before": { color: "blue" } }))
      .toBe("&:hover::before__color_[blue]");
  });

  // Nested declarations match the parent's pseudo-elements (CSS Nesting §5), so both forms make the same rule.
  it("merges an alias under a pseudo-element and the swapped form as one key, with the winner's class", () => {
    const aliasFirst = (color: string): StyleObject => ({ "@md": { "&::placeholder": { color } } });
    expect(css({ "&::placeholder": { "@md": { color: "red" } } }, aliasFirst("blue")))
      .toBe("@md__&::placeholder__color_[blue]");
    expect(css(aliasFirst("red"), { "&::placeholder": { "@md": { color: "blue" } } }))
      .toBe("&::placeholder__@md__color_[blue]");
  });

  it("keeps stacked aliases in swapped order as two keys", () => {
    expect(classesOf(css(
      { "@md": { "@reducedMotion": { color: "red" } } },
      { "@reducedMotion": { "@md": { color: "blue" } } },
    ))).toEqual(["@md__@reducedMotion__color_[red]", "@reducedMotion__@md__color_[blue]"]);
  });

  it("merges a component's styles with its cssOverrides and a conditional argument", () => {
    const isDisabled = false;
    const cssOverrides: StyleObject = { "&:hover": { "&::after": { borderColor: "blue" } } };
    expect(classesOf(css(
      { "&:hover": { "&::after": { borderColor: "red", borderWidth: "7px" } } },
      !isDisabled && { "&:hover": { color: "red" } },
      cssOverrides,
    ))).toEqual(["&:hover::after__borderColor_[blue]", "&:hover::after__borderWidth_[7px]", "&:hover__color_[red]"]);
  });

  it("keeps the earlier value when a later argument sets undefined or null", () => {
    expect(css({ color: "red" }, { color: undefined })).toBe("color_[red]");
    expect(css({ "&:hover": { color: "red" } }, { "&:hover": undefined })).toBe("&:hover__color_[red]");
    expect(css({ "&:hover": { color: "red" } }, { "&:hover": { color: undefined } })).toBe("&:hover__color_[red]");
    // The types don't allow null, but untyped data can still pass it.
    expect(css({ color: "red" }, { color: null } as unknown as StyleObject)).toBe("color_[red]");
    expect(css({ "&:hover": { color: "red" } }, { "&:hover": { color: null } } as unknown as StyleObject))
      .toBe("&:hover__color_[red]");
  });
});

// The merge works like plain CSS with every declaration written into one rule in argument order.
describe("css() firstThatWorks() values", () => {
  const screenHeight = firstThatWorks("100dvh", "100vh");

  it("return one class named after the call", () => {
    expect(css({ minHeight: screenHeight })).toBe("minHeight_[firstThatWorks(100dvh,_100vh)]");
  });

  it("are replaced by a later plain value, and replace an earlier one", () => {
    expect(css({ minHeight: screenHeight }, { minHeight: "50vh" })).toBe("minHeight_[50vh]");
    expect(css({ minHeight: "50vh" }, { minHeight: screenHeight })).toBe("minHeight_[firstThatWorks(100dvh,_100vh)]");
  });

  it("are dropped by a later shorthand that covers them", () => {
    expect(css({ marginTop: firstThatWorks("1lh", "1rem") }, { margin: "0" })).toBe("margin_[0]");
  });
});

describe("css() shorthands and longhands", () => {
  it("drops an earlier longhand that a later shorthand covers", () => {
    expect(css({ backgroundColor: "red" }, { background: "blue" })).toBe("background_[blue]");
  });

  it("drops earlier physical and logical longhands that a later margin covers", () => {
    expect(css({ marginTop: "8px", marginInline: "4px", color: "red" }, { margin: "0" }))
      .toBe("color_[red] margin_[0]");
  });

  it("drops an earlier shorthand that a later shorthand covers", () => {
    expect(css({ borderColor: "red", borderTop: "1px solid" }, { border: "none" })).toBe("border_[none]");
  });

  it("drops earlier longhands that a later font resets but can't set", () => {
    expect(css({ fontVariantCaps: "small-caps", fontKerning: "none" }, { font: "16px sans-serif" }))
      .toBe("font_[16px_sans-serif]");
  });

  // margin still sets the other three sides. The marginTop rule comes after the margin rule in the stylesheet,
  // so marginTop wins.
  it("keeps an earlier shorthand when a later argument sets one of its longhands", () => {
    expect(css({ margin: "0" }, { marginTop: "8px" })).toBe("margin_[0] marginTop_[8px]");
  });

  it("drops a longhand that comes before a shorthand in the same argument", () => {
    expect(css({ backgroundColor: "red", background: "blue" })).toBe("background_[blue]");
    expect(css({ "&:hover": { marginTop: "8px", margin: "0" } })).toBe("&:hover__margin_[0]");
  });

  // The backgroundColor rule comes after the background rule in the stylesheet, so red wins.
  it("keeps a longhand that comes after a shorthand in the same argument", () => {
    expect(css({ background: "blue", backgroundColor: "red" })).toBe("background_[blue] backgroundColor_[red]");
  });

  it("drops an earlier argument's longhand that the same argument sets before a later shorthand", () => {
    expect(css({ margin: "0" }, { marginTop: "8px", margin: "4px" })).toBe("margin_[4px]");
  });

  it("drops longhands only under the condition the shorthand is set for", () => {
    const classes = classesOf(css(
      { backgroundColor: "red", "&:hover": { backgroundColor: "red" }, "&:disabled": { backgroundColor: "red" } },
      { "&:hover": { background: "blue" } },
    ));

    expect(classes).toEqual(["backgroundColor_[red]", "&:hover__background_[blue]", "&:disabled__backgroundColor_[red]"]);
  });

  it("keeps earlier longhands when a later shorthand is undefined", () => {
    expect(css({ backgroundColor: "red" }, { background: undefined })).toBe("backgroundColor_[red]");
    expect(css({ "&:hover": { backgroundColor: "red" } }, { "&:hover": { background: undefined } }))
      .toBe("&:hover__backgroundColor_[red]");
  });
});

describe("css() arguments", () => {
  it("skips false, undefined, and null", () => {
    const hollow = false;
    expect(css({ color: "red" }, hollow && { color: "blue" }, undefined, null)).toBe("color_[red]");
  });
});

describe("css() output", () => {
  it("creates no <style> element", () => {
    const before = document.querySelectorAll("style").length;

    css({ color: "red", "&:hover": { color: "blue" }, "@md": { width: "10px" } });
    appCSS({ color: "red" });

    expect(document.querySelectorAll("style").length).toBe(before);
  });
});

// In dev the exported css() gets the class list from the plugin's virtual module.
describe("css() dev check", () => {
  const checked = createCSSFunction({ theme, shorthands: buildShorthandTable(), classNames: new Set(["color_[red]", "width_[10px]"]) });

  it("returns the classes when every class has a rule", () => {
    expect(checked({ color: "red" }, { width: "10px" })).toBe("color_[red] width_[10px]");
  });

  it("throws with the class and the call when a class has no rule", () => {
    expect(() => checked({ color: "red" }, { width: "37%" })).toThrow([
      "design-engine: class \"width_[37%]\" has no rule in the generated stylesheet.",
      "  css({\"color\":\"red\"}, {\"width\":\"37%\"})",
      "  See \"The dev check\" in the @thega/design-engine README: https://www.npmjs.com/package/@thega/design-engine#the-dev-check",
    ].join("\n"));
  });

  it("shows a firstThatWorks() value as its call in the error", () => {
    expect(() => checked({ minHeight: firstThatWorks("100dvh", "100vh") })).toThrow(
      "  css({\"minHeight\":\"firstThatWorks(100dvh, 100vh)\"})",
    );
  });

  it("checks only the classes left after the merge", () => {
    expect(checked({ width: "37%" }, { width: "10px" })).toBe("width_[10px]");
  });

  it("names the build error when the last build of the stylesheet failed", () => {
    const afterFailedBuild = createCSSFunction({
      theme,
      shorthands: buildShorthandTable(),
      classNames: new Set(["color_[red]"]),
      buildStatus: { error: "design-engine: src/Card.tsx\n  height: \"5emm\" is not a valid value" },
    });
    expect(() => afterFailedBuild({ width: "37%" })).toThrow([
      "design-engine: class \"width_[37%]\" has no rule, because the last build of the generated stylesheet failed:",
      "    design-engine: src/Card.tsx",
      "      height: \"5emm\" is not a valid value",
      "  Fix that error and save. Once a build succeeds, css() checks the class against the new stylesheet.",
      "  css({\"width\":\"37%\"})",
      "  See \"The dev check\" in the @thega/design-engine README: https://www.npmjs.com/package/@thega/design-engine#the-dev-check",
    ].join("\n"));
  });
});

// In dev, css.ts calls refillRuntimeCopies when the plugin sends a new version of the virtual module.
describe("refillRuntimeCopies", () => {
  it("gives an existing css() the new class list and shorthand entries", () => {
    const copies = { shorthands: {}, classNames: new Set(["color_[red]"]) };
    const live = createCSSFunction({ theme, ...copies });
    // The unchecked css() above gives the class name, whether or not the value is a theme token.
    const marginClass = css({ margin: "13px" });
    expect(() => live({ marginTop: "11px" }, { margin: "13px" })).toThrow("has no rule");

    refillRuntimeCopies(copies, { classNames: [marginClass], shorthands: { margin: buildShorthandTable().margin }, buildError: null });

    // The new margin entry drops marginTop, and the new list has the margin class.
    expect(live({ marginTop: "11px" }, { margin: "13px" })).toBe(marginClass);
    expect(() => live({ color: "red" })).toThrow("color_[red]");
  });

  it("gives an existing css() the new build error, and clears it after a good build", () => {
    const copies = { shorthands: {}, classNames: new Set<string>(), buildStatus: { error: null as string | null } };
    const live = createCSSFunction({ theme, ...copies });

    refillRuntimeCopies(copies, { classNames: [], shorthands: {}, buildError: "the build error" });
    expect(() => live({ color: "red" })).toThrow("the last build of the generated stylesheet failed:\n    the build error");

    refillRuntimeCopies(copies, { classNames: [], shorthands: {}, buildError: null });
    expect(() => live({ color: "red" })).toThrow("has no rule in the generated stylesheet.");
  });
});

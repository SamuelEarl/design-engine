// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { createCSS, createCSSFunction, refillRuntimeCopies } from "./css.js";
import { buildShorthandTable } from "./shorthands.js";
import type { StyleObject } from "./types.js";
import { theme } from "../templates/styles/theme.js";

// These tests use the full table, so they don't depend on which shorthands the app uses. They pass no class
// list, so css() doesn't check classes.
const css = createCSSFunction({ theme, shorthands: buildShorthandTable() });
// The css() an app's barrel exports, which reads the virtual module.
const appCSS = createCSS(theme);

const classesOf = (classNames: string) => classNames.split(" ");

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
    expect(css({ ":hover": { outlineColor: "red" } }, { ":hover": { outlineColor: "blue" } }))
      .toBe(":hover__outlineColor_[blue]");
    expect(css({ "@md": { width: "10px" } }, { "@md": { width: "20px" } }))
      .toBe("@md__width_[20px]");
  });

  it("keeps the other properties of a condition that a later argument overrides", () => {
    const classes = classesOf(css(
      { ":hover": { outlineColor: "red", boxShadow: "none" } },
      { ":hover": { outlineColor: "blue" } },
    ));

    expect(classes).toEqual([":hover__outlineColor_[blue]", ":hover__boxShadow_[none]"]);
  });

  it("merges \":hover\" outlineColor and a plain outlineColor separately", () => {
    const classes = classesOf(css(
      { outlineColor: "red", ":hover": { outlineColor: "red" }, ":focus-visible": { outlineColor: "red" } },
      { ":hover": { outlineColor: "blue" } },
    ));

    expect(classes).toContain("outlineColor_[red]");
    expect(classes).toContain(":focus-visible__outlineColor_[red]");
    expect(classes).toContain(":hover__outlineColor_[blue]");
    expect(classes).not.toContain(":hover__outlineColor_[red]");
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

  it("keeps the earlier value when a later argument sets undefined or null", () => {
    expect(css({ color: "red" }, { color: undefined })).toBe("color_[red]");
    expect(css({ ":hover": { color: "red" } }, { ":hover": undefined })).toBe(":hover__color_[red]");
    expect(css({ ":hover": { color: "red" } }, { ":hover": { color: undefined } })).toBe(":hover__color_[red]");
    // The types don't allow null, but untyped data can still pass it.
    expect(css({ color: "red" }, { color: null } as unknown as StyleObject)).toBe("color_[red]");
    expect(css({ ":hover": { color: "red" } }, { ":hover": { color: null } } as unknown as StyleObject))
      .toBe(":hover__color_[red]");
  });
});

// The merge works like plain CSS with every declaration written into one rule in argument order.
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
      .toBe("font_[16px-sans-serif]");
  });

  // margin still sets the other three sides. The marginTop rule comes after the margin rule in the stylesheet,
  // so marginTop wins.
  it("keeps an earlier shorthand when a later argument sets one of its longhands", () => {
    expect(css({ margin: "0" }, { marginTop: "8px" })).toBe("margin_[0] marginTop_[8px]");
  });

  it("drops a longhand that comes before a shorthand in the same argument", () => {
    expect(css({ backgroundColor: "red", background: "blue" })).toBe("background_[blue]");
    expect(css({ ":hover": { marginTop: "8px", margin: "0" } })).toBe(":hover__margin_[0]");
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
      { backgroundColor: "red", ":hover": { backgroundColor: "red" }, ":disabled": { backgroundColor: "red" } },
      { ":hover": { background: "blue" } },
    ));

    expect(classes).toEqual(["backgroundColor_[red]", ":hover__background_[blue]", ":disabled__backgroundColor_[red]"]);
  });

  it("keeps earlier longhands when a later shorthand is undefined", () => {
    expect(css({ backgroundColor: "red" }, { background: undefined })).toBe("backgroundColor_[red]");
    expect(css({ ":hover": { backgroundColor: "red" } }, { ":hover": { background: undefined } }))
      .toBe(":hover__backgroundColor_[red]");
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

    css({ color: "red", ":hover": { color: "blue" }, "@md": { width: "10px" } });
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

  it("checks only the classes left after the merge", () => {
    expect(checked({ width: "37%" }, { width: "10px" })).toBe("width_[10px]");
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

    refillRuntimeCopies(copies, { classNames: [marginClass], shorthands: { margin: buildShorthandTable().margin } });

    // The new margin entry drops marginTop, and the new list has the margin class.
    expect(live({ marginTop: "11px" }, { margin: "13px" })).toBe(marginClass);
    expect(() => live({ color: "red" })).toThrow("color_[red]");
  });
});

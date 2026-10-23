import { describe, expect, it } from "vitest";
import { css } from "./css";
import type { StyleObject } from "./types";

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
      .toBe("hover__outlineColor_[blue]");
    expect(css({ "@md": { width: "10px" } }, { "@md": { width: "20px" } }))
      .toBe("md__width_[20px]");
  });

  it("keeps the other properties of a condition that a later argument overrides", () => {
    const classes = classesOf(css(
      { ":hover": { outlineColor: "red", boxShadow: "none" } },
      { ":hover": { outlineColor: "blue" } },
    ));

    expect(classes).toEqual(["hover__outlineColor_[blue]", "hover__boxShadow_[none]"]);
  });

  it("merges \":hover\" outlineColor and a plain outlineColor separately", () => {
    const classes = classesOf(css(
      { outlineColor: "red", ":hover": { outlineColor: "red" }, ":focus-visible": { outlineColor: "red" } },
      { ":hover": { outlineColor: "blue" } },
    ));

    expect(classes).toContain("outlineColor_[red]");
    expect(classes).toContain("focus-visible__outlineColor_[red]");
    expect(classes).toContain("hover__outlineColor_[blue]");
    expect(classes).not.toContain("hover__outlineColor_[red]");
  });

  it("merges a breakpoint value separately from a plain value", () => {
    expect(classesOf(css({ "@md": { width: "10px" } }, { width: "20px" })))
      .toEqual(["width_[20px]", "md__width_[10px]"]);
  });

  it("returns one class when two arguments set the same value", () => {
    expect(css({ color: "red" }, { color: "red" })).toBe("color_[red]");
  });

  it("keeps the earlier value when a later argument sets undefined or null", () => {
    expect(css({ color: "red" }, { color: undefined })).toBe("color_[red]");
    expect(css({ ":hover": { color: "red" } }, { ":hover": undefined })).toBe("hover__color_[red]");
    expect(css({ ":hover": { color: "red" } }, { ":hover": { color: undefined } })).toBe("hover__color_[red]");
    // The types don't allow null, but untyped data can still pass it.
    expect(css({ color: "red" }, { color: null } as unknown as StyleObject)).toBe("color_[red]");
    expect(css({ ":hover": { color: "red" } }, { ":hover": { color: null } } as unknown as StyleObject))
      .toBe("hover__color_[red]");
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
    expect(css({ ":hover": { marginTop: "8px", margin: "0" } })).toBe("hover__margin_[0]");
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

    expect(classes).toEqual(["backgroundColor_[red]", "hover__background_[blue]", "disabled__backgroundColor_[red]"]);
  });

  it("keeps earlier longhands when a later shorthand is undefined", () => {
    expect(css({ backgroundColor: "red" }, { background: undefined })).toBe("backgroundColor_[red]");
    expect(css({ ":hover": { backgroundColor: "red" } }, { ":hover": { background: undefined } }))
      .toBe("hover__backgroundColor_[red]");
  });
});

describe("css() arguments", () => {
  it("skips false, undefined, and null", () => {
    const hollow = false;
    expect(css({ color: "red" }, hollow && { color: "blue" }, undefined, null)).toBe("color_[red]");
  });
});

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
    expect(css({ _hover: { outlineColor: "red" } }, { _hover: { outlineColor: "blue" } }))
      .toBe("hover__outlineColor_[blue]");
    expect(css({ "@md": { width: "10px" } }, { "@md": { width: "20px" } }))
      .toBe("md__width_[20px]");
  });

  it("keeps the other properties of a condition that a later argument overrides", () => {
    const classes = classesOf(css(
      { _hover: { outlineColor: "red", boxShadow: "none" } },
      { _hover: { outlineColor: "blue" } },
    ));

    expect(classes).toEqual(["hover__outlineColor_[blue]", "hover__boxShadow_[none]"]);
  });

  it("merges _hover.outlineColor and a plain outlineColor separately", () => {
    const classes = classesOf(css(
      { outlineColor: "red", _hover: { outlineColor: "red" }, _focusVisible: { outlineColor: "red" } },
      { _hover: { outlineColor: "blue" } },
    ));

    expect(classes).toContain("outlineColor_[red]");
    expect(classes).toContain("focusVisible__outlineColor_[red]");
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
    expect(css({ _hover: { color: "red" } }, { _hover: undefined })).toBe("hover__color_[red]");
    expect(css({ _hover: { color: "red" } }, { _hover: { color: undefined } })).toBe("hover__color_[red]");
    // The types don't allow null, but untyped data can still pass it.
    expect(css({ color: "red" }, { color: null } as unknown as StyleObject)).toBe("color_[red]");
    expect(css({ _hover: { color: "red" } }, { _hover: { color: null } } as unknown as StyleObject))
      .toBe("hover__color_[red]");
  });
});

describe("css() arguments", () => {
  it("skips false, undefined, and null", () => {
    const hollow = false;
    expect(css({ color: "red" }, hollow && { color: "blue" }, undefined, null)).toBe("color_[red]");
  });
});

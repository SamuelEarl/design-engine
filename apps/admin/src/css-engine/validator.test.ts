import { describe, expect, it } from "vitest";
import { validate } from "./validator";

describe("validate", () => {
  it("returns no errors for valid declarations and selectors", () => {
    const errors = validate({
      declarations: [
        { property: "width", value: "10px", source: "style \"a\"" },
        { property: "background-color", value: "color-mix(in srgb, #fff, white 20%)", source: "style \"a\"" },
      ],
      selectors: [{ selector: "tbody tr:last-child", source: "global styles" }],
    });

    expect(errors).toEqual([]);
  });

  it("reports a value that doesn't match its property's syntax", () => {
    const [error] = validate({
      declarations: [{ property: "width", value: "10pxx", source: "style \"elementSizes.md\"" }],
      selectors: [],
    });

    expect(error).toMatchObject({ source: "style \"elementSizes.md\"", property: "width", value: "10pxx" });
    expect(error.reason).toContain("Mismatch");
  });

  it("reports an unknown property", () => {
    const [error] = validate({
      declarations: [{ property: "background-colr", value: "red", source: "style \"a\"" }],
      selectors: [],
    });

    expect(error.reason).toContain("Unknown property `background-colr`");
  });

  it("reports a malformed selector", () => {
    const [error] = validate({
      declarations: [],
      selectors: [{ selector: "a[href", source: "global styles" }],
    });

    expect(error).toMatchObject({ source: "global styles", selector: "a[href" });
    expect(error.reason).toContain("Attribute selector");
  });

  it("reports an empty selector", () => {
    const [error] = validate({ declarations: [], selectors: [{ selector: " ", source: "global styles" }] });

    expect(error.reason).toContain("Selector is expected");
  });

  // css-tree can't match values that use var(), and custom properties accept any value.
  it("skips custom properties and values that use var()", () => {
    const errors = validate({
      declarations: [
        { property: "--progress", value: "anything", source: "style \"a\"" },
        { property: "width", value: "var(--progress)", source: "style \"a\"" },
      ],
      selectors: [],
    });

    expect(errors).toEqual([]);
  });

  it("returns every error, in input order", () => {
    const errors = validate({
      declarations: [
        { property: "width", value: "10pxx", source: "style \"a\"" },
        { property: "opacity", value: "abc", source: "keyframe \"fade\" at \"to\"" },
      ],
      selectors: [{ selector: "p {", source: "global styles" }],
    });

    expect(errors.map(e => e.value ?? e.selector)).toEqual(["10pxx", "abc", "p {"]);
  });
});

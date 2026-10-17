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

  it("reports !important", () => {
    const errors = validate({
      declarations: [
        { property: "width", value: "10px !important", source: "style \"a\"" },
        { property: "--gap", value: "1rem ! IMPORTANT", source: "style \"a\"" },
      ],
      selectors: [],
    });

    expect(errors.map(e => e.reason)).toEqual(["`!important` is not supported", "`!important` is not supported"]);
  });

  it("reports var() that isn't lowercase", () => {
    const [error] = validate({
      declarations: [{ property: "width", value: "calc(var(--a) + VAR(--b))", source: "style \"a\"" }],
      selectors: [],
    });

    expect(error).toMatchObject({ value: "calc(var(--a) + VAR(--b))", reason: "Write `var()` in lowercase" });
  });

  it("reports a selector list that ends with a comma", () => {
    const [error] = validate({ declarations: [], selectors: [{ selector: "h1, h2,", source: "global styles" }] });

    expect(error).toMatchObject({ selector: "h1, h2,", reason: "Selector list ends with a comma" });
  });

  it.each(["a > > b", "a + ~ b", "a >", "> a", "h1, h2 >"])("reports a combinator with no selector on one side in %j", (selector) => {
    const [error] = validate({ declarations: [], selectors: [{ selector, source: "global styles" }] });

    expect(error.reason).toMatch(/^Combinator ".+" needs a selector on each side$/);
  });

  it("accepts combinators with selectors on both sides, and relative selectors inside :has()", () => {
    const errors = validate({
      declarations: [],
      selectors: [
        { selector: "ul > li + li", source: "global styles" },
        { selector: "label:has(> input:checked)", source: "global styles" },
      ],
    });

    expect(errors).toEqual([]);
  });

  it("accepts from, to, percentages, and lists of them as keyframe stops", () => {
    const errors = validate({
      declarations: [],
      selectors: [],
      keyframeStops: ["from", "to", "0%", "37.5%", "100%", "0%, 50%"].map(selector => ({ selector, source: "keyframe" })),
    });

    expect(errors).toEqual([]);
  });

  it.each([["fromm", "fromm"], ["150%", "150%"], ["0%, half", "half"], ["50", "50"]])("reports %j as a keyframe stop", (selector, badStop) => {
    const [error] = validate({ declarations: [], selectors: [], keyframeStops: [{ selector, source: "keyframe" }] });

    expect(error).toMatchObject({ selector, reason: `"${badStop}" is not a keyframe stop. Use from, to, or a percentage from 0% to 100%` });
  });

  it.each(["900px", "40rem", "0"])("accepts %j as a breakpoint", (value) => {
    const errors = validate({
      declarations: [],
      selectors: [],
      mediaQueries: [{ property: "min-width", value, source: "media query \"@md\"" }],
    });

    expect(errors).toEqual([]);
  });

  // The min-width property accepts auto and 50%, but a media query doesn't.
  it.each(["auto", "50%", "900pxx", "var(--md)"])("reports %j as a breakpoint", (value) => {
    const errors = validate({
      declarations: [],
      selectors: [],
      mediaQueries: [{ property: "min-width", value, source: "media query \"@md\"" }],
    });

    expect(errors).toEqual([
      { source: "media query \"@md\"", property: "min-width", value, reason: "A breakpoint must be a length, such as 900px or 40rem" },
    ]);
  });

  describe("breakpoint order", () => {
    function breakpoints(values: string[]) {
      return values.map((value, index) => ({ property: "min-width", value, source: `media query "@bp${index + 1}"` }));
    }

    function orderErrors(values: string[]) {
      return validate({ declarations: [], selectors: [], mediaQueries: breakpoints(values) });
    }

    it("accepts breakpoints from narrowest to widest in one unit", () => {
      expect(orderErrors(["0", "640px", "768px", "1024px"])).toEqual([]);
      expect(orderErrors(["40rem", "48rem", "64rem"])).toEqual([]);
    });

    it.each([["a narrower", ["768px", "640px"]], ["an equal", ["768px", "768px"]]])("reports %s breakpoint after a wider one", (_, values) => {
      expect(orderErrors(values)).toEqual([{
        source: "media query \"@bp2\"",
        property: "min-width",
        value: values[1],
        reason: `Breakpoints must go from narrowest to widest, and this one is not wider than media query "@bp1" (${values[0]})`,
      }]);
    });

    // Compares against the last breakpoint in order, so one bad breakpoint gives one error.
    it("compares the next breakpoint with the last one in order", () => {
      expect(orderErrors(["640px", "500px", "1024px"])).toHaveLength(1);
    });

    // A rem breakpoint moves with the browser's font size setting, so it can't be ordered against px.
    it("reports a breakpoint in a different unit", () => {
      expect(orderErrors(["640px", "48rem"])).toEqual([{
        source: "media query \"@bp2\"",
        property: "min-width",
        value: "48rem",
        reason: "Every breakpoint must use the same unit, and media query \"@bp1\" uses px",
      }]);
    });

    it("reports a calc() breakpoint, which the build can't order", () => {
      expect(orderErrors(["calc(40rem + 1px)"])).toEqual([{
        source: "media query \"@bp1\"",
        property: "min-width",
        value: "calc(40rem + 1px)",
        reason: "A breakpoint must be a number and a unit, such as 900px, so the build can check the breakpoint order",
      }]);
    });

    // The length check already reports these, so the order check skips them.
    it("reports a breakpoint that isn't a length only once", () => {
      expect(orderErrors(["640px", "auto", "1024px"])).toHaveLength(1);
    });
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

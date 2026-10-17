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

  it("accepts lengths as breakpoints", () => {
    const errors = validate({
      declarations: [],
      selectors: [],
      mediaQueries: ["900px", "40rem", "0", "calc(40rem + 1px)"].map(value => ({ property: "min-width", value, source: "media query" })),
    });

    expect(errors).toEqual([]);
  });

  // The min-width property accepts auto and 50%, but a media query doesn't.
  it.each(["auto", "50%", "900pxx", "var(--md)"])("reports %j as a breakpoint", (value) => {
    const [error] = validate({
      declarations: [],
      selectors: [],
      mediaQueries: [{ property: "min-width", value, source: "media query \"@mdMin\"" }],
    });

    expect(error).toMatchObject({ property: "min-width", value, reason: "A breakpoint must be a length, such as 900px or 40rem" });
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

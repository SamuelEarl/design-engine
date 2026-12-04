import { describe, expect, it } from "vitest";
import { validate } from "./validator.js";

const importantReason = "`!important` is not supported: `css()` already makes the last argument win, so pass the override as a later argument";

describe("validate", () => {
  it("returns no errors for valid declarations and selectors", () => {
    const errors = validate({
      declarations: [
        { property: "width", value: "10px", source: "style \"a\"" },
        { property: "background-color", value: "color-mix(in srgb, #fff, white 20%)", source: "style \"a\"" },
      ],
      selectors: [{ selector: "tbody tr:last-child", source: "base styles" }],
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
      selectors: [{ selector: "a[href", source: "base styles" }],
    });

    expect(error).toMatchObject({ source: "base styles", selector: "a[href" });
    expect(error.reason).toContain("Attribute selector");
  });

  it("reports an empty selector", () => {
    const [error] = validate({ declarations: [], selectors: [{ selector: " ", source: "base styles" }] });

    expect(error.reason).toContain("Selector is expected");
  });

  // css-tree can't match values that use var(), and custom properties accept any value that keeps to one declaration.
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

  describe("custom properties", () => {
    function customErrors(property: string, value: string) {
      return validate({ declarations: [{ property, value, source: "style \"a\"" }], selectors: [] });
    }

    it.each(["--childColor", "--a_b-1", "--ñ", "--2x"])("accepts the name %j", (name) => {
      expect(customErrors(name, "red")).toEqual([]);
    });

    it.each(["--", "--a.b", "--a b", "--a:b"])("reports the name %j", (name) => {
      const [error] = customErrors(name, "red");

      expect(error).toMatchObject({
        property: name,
        reason: "A custom property name is \"--\" and then letters, digits, \"-\", \"_\" or non-ASCII characters, such as \"--childColor\"",
      });
    });

    it.each([
      "calc((1px + 2px) * 2)",
      "[a] b",
      "'a;b{c}' \"d}\"",
      "'it\\'s'",
      "a\\;b",
      "",
      "red /* it's; {a} */ blue",
      "'a\\\nb'",
      "'a !important'",
      "red /* !important */",
    ])("accepts the value %j", (value) => {
      expect(customErrors("--x", value)).toEqual([]);
    });

    it.each([
      ["red; color: blue", ";"],
      ["red}body{display:none", "}"],
      ["{ a: b }", "{"],
    ])("reports the value %j, which holds %j outside quotes", (value, char) => {
      const [error] = customErrors("--x", value);

      expect(error).toMatchObject({
        value,
        reason: `A custom property value can't hold "${char}" outside quotes, because it ends the declaration or the rule`,
      });
    });

    it.each(["calc((1px + 2px) * 2", "a)", "[a)", "(a]"])("reports the unbalanced value %j", (value) => {
      const [error] = customErrors("--x", value);

      expect(error).toMatchObject({
        value,
        reason: "A custom property value needs each \"(\" and \"[\" closed, in order, as in \"calc((1px + 2px) * 2)\"",
      });
    });

    it("reports a value with an unclosed quote", () => {
      const [error] = customErrors("--x", "'abc");

      expect(error).toMatchObject({ value: "'abc", reason: "A custom property value has a quote with no closing quote" });
    });

    it.each(["red /*", "red /* a */ /*"])("reports the unclosed comment in %j", (value) => {
      const [error] = customErrors("--x", value);

      expect(error).toMatchObject({ value, reason: "A custom property value has a \"/*\" comment with no closing \"*/\"" });
    });

    it.each(["red \\", "'abc\\"])("reports the value %j, which ends with a \"\\\"", (value) => {
      const [error] = customErrors("--x", value);

      expect(error).toMatchObject({
        value,
        reason: "A custom property value can't end with \"\\\", because it would escape the \"}\" that closes the rule",
      });
    });

    it.each(["'a\nb'", "\"a\rb\"", "'a\fb'"])("reports the raw newline inside quotes in %j", (value) => {
      const [error] = customErrors("--x", value);

      expect(error).toMatchObject({
        value,
        reason: "A custom property value can't hold a newline inside quotes. Write it as the CSS escape \"\\a \"",
      });
    });

    // CSS drops comments when it reads a value, so a comment between "!" and "important" still makes it !important.
    it.each(["red !/**/important", "red ! /* a */ /* b */ important"])("reports !important with a comment in it, in %j", (value) => {
      const [error] = customErrors("--x", value);

      expect(error).toMatchObject({ value, reason: importantReason });
    });
  });

  it("reports !important", () => {
    const errors = validate({
      declarations: [
        { property: "width", value: "10px !important", source: "style \"a\"" },
        { property: "--gap", value: "1rem ! IMPORTANT", source: "style \"a\"" },
      ],
      selectors: [],
    });

    expect(errors.map(e => e.reason)).toEqual([importantReason, importantReason]);
  });

  // Base styles, keyframes and color tokens aren't css() arguments, so each gets its own reason.
  it.each([
    ["base", "`!important` is not supported in base styles: an `!important` base rule would beat every atomic class, so no `css()` style could override it"],
    ["keyframe", "`!important` is not supported in a keyframe: browsers ignore a declaration with `!important` in a keyframe"],
    ["colorToken", "`!important` is not supported in a color token: write only the color, such as \"oklch(0.2 0 0)\""],
  ] as const)("reports !important in a %s declaration with its own reason", (origin, reason) => {
    const errors = validate({
      declarations: [
        { property: "width", value: "10px !important", source: "a", origin },
        { property: "--gap", value: "1rem !important", source: "a", origin },
      ],
      selectors: [],
    });

    expect(errors.map(e => e.reason)).toEqual([reason, reason]);
  });

  it("reports var() that isn't lowercase", () => {
    const [error] = validate({
      declarations: [{ property: "width", value: "calc(var(--a) + VAR(--b))", source: "style \"a\"" }],
      selectors: [],
    });

    expect(error).toMatchObject({ value: "calc(var(--a) + VAR(--b))", reason: "Write `var()` in lowercase" });
  });

  it("reports a selector list that ends with a comma", () => {
    const [error] = validate({ declarations: [], selectors: [{ selector: "h1, h2,", source: "base styles" }] });

    expect(error).toMatchObject({ selector: "h1, h2,", reason: "Selector list ends with a comma" });
  });

  it.each(["a > > b", "a + ~ b", "a >", "> a", "h1, h2 >"])("reports a combinator with no selector on one side in %j", (selector) => {
    const [error] = validate({ declarations: [], selectors: [{ selector, source: "base styles" }] });

    expect(error.reason).toMatch(/^Combinator ".+" needs a selector on each side$/);
  });

  it("accepts combinators with selectors on both sides, and relative selectors inside :has()", () => {
    const errors = validate({
      declarations: [],
      selectors: [
        { selector: "ul > li + li", source: "base styles" },
        { selector: "label:has(> input:checked)", source: "base styles" },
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

  describe("at-rule aliases", () => {
    function aliasErrors(values: string[]) {
      const atRuleAliases = values.map((value, index) => ({ name: `@a${index + 1}`, value, source: `at-rule alias "@a${index + 1}"` }));
      return validate({ declarations: [], selectors: [], atRuleAliases });
    }

    it.each(["900px", "40rem", "0"])("accepts %j as the width of a width alias", (width) => {
      expect(aliasErrors([`@media (min-width: ${width})`])).toEqual([]);
      expect(aliasErrors([`@media (width >= ${width})`])).toEqual([]);
    });

    // The min-width property accepts auto and 50%, but a media query doesn't.
    it.each(["auto", "900pxx", "var(--md)"])("reports %j as the width of a width alias", (width) => {
      const value = `@media (min-width: ${width})`;
      expect(aliasErrors([value])).toEqual([
        { source: "at-rule alias \"@a1\"", value, reason: "A width must be a length, such as 900px or 40rem" },
      ]);
    });

    // css-tree's media query parser rejects a percentage, so its message is the reason.
    it("reports an at-rule that css-tree can't parse, with css-tree's message", () => {
      expect(aliasErrors(["@media (min-width: 50%)", "@media screen and"])).toEqual([
        { source: "at-rule alias \"@a1\"", value: "@media (min-width: 50%)", reason: "Number, dimension, ratio or identifier is expected" },
        { source: "at-rule alias \"@a2\"", value: "@media screen and", reason: "Condition is expected" },
      ]);
    });

    it("reports a block or a second at-rule after the alias", () => {
      expect(aliasErrors(["@media (width >= 5px){}"])).toEqual([
        { source: "at-rule alias \"@a1\"", value: "@media (width >= 5px){}", reason: "An alias must be one at-rule with no block, such as \"@media (width >= 768px)\"" },
      ]);
    });

    describe("width order", () => {
      const widthAliases = (widths: string[]) => widths.map(width => `@media (width >= ${width})`);

      it("accepts width aliases from narrowest to widest in one unit, in either syntax", () => {
        expect(aliasErrors(widthAliases(["0", "640px", "768px", "1024px"]))).toEqual([]);
        expect(aliasErrors(["@media (min-width: 40rem)", "@media (width >= 48rem)", "@media (min-width: 64rem)"])).toEqual([]);
      });

      it.each([["a narrower", ["768px", "640px"]], ["an equal", ["768px", "768px"]]])("reports %s width after a wider one", (_, widths) => {
        expect(aliasErrors(widthAliases(widths))).toEqual([{
          source: "at-rule alias \"@a2\"",
          value: `@media (width >= ${widths[1]})`,
          reason: `Width aliases must go from narrowest to widest, and this one is not wider than at-rule alias "@a1" (${widths[0]})`,
        }]);
      });

      // Compares against the last width alias in order, so one bad alias gives one error.
      it("compares the next width with the last one in order", () => {
        expect(aliasErrors(widthAliases(["640px", "500px", "1024px"]))).toHaveLength(1);
      });

      // A rem width moves with the browser's font size setting, so it can't be ordered against px.
      it("reports a width in a different unit", () => {
        expect(aliasErrors(widthAliases(["640px", "48rem"]))).toEqual([{
          source: "at-rule alias \"@a2\"",
          value: "@media (width >= 48rem)",
          reason: "Every width alias must use the same unit, and at-rule alias \"@a1\" uses px",
        }]);
      });

      it("reports a calc() width, which the build can't order", () => {
        expect(aliasErrors(widthAliases(["calc(40rem + 1px)"]))).toEqual([{
          source: "at-rule alias \"@a1\"",
          value: "@media (width >= calc(40rem + 1px))",
          reason: "A width must be a number and a unit, such as 900px, so the build can check the width order",
        }]);
      });

      it("reports a width that isn't a length only once", () => {
        expect(aliasErrors(widthAliases(["640px", "auto", "1024px"]))).toHaveLength(1);
      });

      it("skips aliases that aren't one min-width or width >= condition, wherever they are", () => {
        expect(aliasErrors([
          "@media (width >= 1024px)",
          "@media (max-width: 100px)",
          "@media (100px <= width)",
          "@media screen and (min-width: 100px)",
          "@media (min-width: 100px), print",
          "@container (width >= 100px)",
          "@supports (display: grid)",
          "@media (width >= 1280px)",
        ])).toEqual([]);
      });
    });
  });

  describe("font faces", () => {
    const inter = {
      source: "font face \"Inter Variable\" (fontFaces[0])",
      descriptors: [
        ["font-family", "Inter Variable"],
        ["font-weight", "100 900"],
        ["src", "url(@fontsource-variable/inter/files/inter-latin-wght-normal.woff2) format('woff2-variations')"],
        ["unicode-range", "U+0000-00FF, U+0131"],
      ] as [string, string][],
    };

    function fontFaceErrors(descriptors: [string, string][]) {
      return validate({ declarations: [], selectors: [], fontFaces: [{ ...inter, descriptors }] });
    }

    it("accepts valid descriptors, including project alias and public paths in src", () => {
      const errors = validate({
        declarations: [],
        selectors: [],
        fontFaces: [
          inter,
          { source: "b", descriptors: [["font-family", "'My Font'"], ["src", "url(@/fonts/test.woff2) format('woff2')"]] },
          { source: "c", descriptors: [["font-family", "Other"], ["src", "url(/fonts/other.woff2) format('woff2'), local(Other)"]] },
        ],
      });

      expect(errors).toEqual([]);
    });

    it("reports a bad font-weight range", () => {
      const [error] = fontFaceErrors([["font-family", "Inter"], ["src", "url(a.woff2)"], ["font-weight", "100-900"]]);

      expect(error).toMatchObject({ source: inter.source, property: "font-weight", value: "100-900" });
      expect(error.reason).toContain("Mismatch");
    });

    it("reports a font-weight outside 1 to 1000", () => {
      expect(fontFaceErrors([["font-family", "Inter"], ["src", "url(a.woff2)"], ["font-weight", "100 1100"]])).toHaveLength(1);
    });

    it("reports a bad src", () => {
      const [error] = fontFaceErrors([["font-family", "Inter"], ["src", "url(a.woff2) formt('woff2')"]]);

      expect(error).toMatchObject({ property: "src", value: "url(a.woff2) formt('woff2')" });
    });

    it("reports an unknown descriptor", () => {
      const [error] = fontFaceErrors([["font-family", "Inter"], ["src", "url(a.woff2)"], ["font-colour", "red"]]);

      expect(error.reason).toContain("Unknown at-rule descriptor `font-colour`");
    });

    it("reports a missing font-family or src", () => {
      const errors = fontFaceErrors([["font-weight", "400"]]);

      expect(errors).toEqual([
        { source: inter.source, property: "font-family", reason: "An @font-face rule needs a font-family descriptor" },
        { source: inter.source, property: "src", reason: "An @font-face rule needs a src descriptor" },
      ]);
    });
  });

  describe("font stacks", () => {
    const fontFaces = [
      { source: "a", descriptors: [["font-family", "Inter Variable"], ["src", "url(a.woff2)"]] as [string, string][] },
      { source: "b", descriptors: [["font-family", "'JetBrains Mono'"], ["src", "url(b.woff2)"]] as [string, string][] },
    ];

    function stackErrors(...stacks: string[]) {
      return validate({
        declarations: [],
        selectors: [],
        fontFaces,
        fontStacks: stacks.map((value, index) => ({ property: "font-family", value, source: `font stack ${index}` })),
      });
    }

    it("accepts a stack that starts with a declared name, quoted or not, in any case", () => {
      expect(stackErrors("'Inter Variable', sans-serif", "inter variable, sans-serif", "\"JetBrains Mono\", monospace")).toEqual([]);
    });

    it("accepts a stack that starts with a generic family", () => {
      expect(stackErrors("sans-serif", "monospace", "ui-monospace, monospace", "system-ui, sans-serif")).toEqual([]);
    });

    it("reports a stack whose first name has no font face", () => {
      const [error] = stackErrors("Courier Prime, monospace");

      expect(error).toMatchObject({ source: "font stack 0", property: "font-family", value: "Courier Prime, monospace" });
      expect(error.reason).toContain("\"Courier Prime\" has no fontFaces entry");
    });

    // A quoted generic name is a family name, not the generic family.
    it("reports a quoted generic family name", () => {
      expect(stackErrors("'sans-serif'")).toHaveLength(1);
    });

    it("reports a stack that uses var()", () => {
      const [error] = stackErrors("var(--brand-font), sans-serif");

      expect(error.reason).toBe("A font stack can't use var(), because the build checks its first name against fontFaces");
    });

    it("reports a stack that isn't a valid font-family value", () => {
      const [error] = stackErrors("Inter Variable,, sans-serif");

      expect(error.reason).toContain("Mismatch");
    });
  });

  it("returns every error, in input order", () => {
    const errors = validate({
      declarations: [
        { property: "width", value: "10pxx", source: "style \"a\"" },
        { property: "opacity", value: "abc", source: "keyframe \"fade\" at \"to\"" },
      ],
      selectors: [{ selector: "p {", source: "base styles" }],
    });

    expect(errors.map(e => e.value ?? e.selector)).toEqual(["10pxx", "abc", "p {"]);
  });
});

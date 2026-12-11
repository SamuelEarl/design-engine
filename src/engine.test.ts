import { describe, expect, it } from "vitest";
import { createAtomicCSS } from "./atomic-css.ts";
import { collectBaseRules, collectKeyframes, createEngine, serializeBaseRules, serializeKeyframes } from "./engine.ts";
import { firstThatWorks } from "./first-that-works.ts";
import { buildShorthandTable } from "./shorthands.ts";
import { theme } from "../templates/styles/theme.ts";

const { sizes } = theme;
const { generateAtomicCSS } = createAtomicCSS(theme, buildShorthandTable());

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
    const css = serializeBaseRules(collectBaseRules({ td: { paddingBlock: sizes[2], paddingInline: sizes[6] } }, theme.atRuleAliases));

    expect(css).toBe("td{padding-block:0.5rem;padding-inline:1.5rem}");
  });

  it("pass through unchanged in pseudo-state rules", () => {
    const css = generateAtomicCSS([{ "&:hover": { paddingBlock: sizes[2], marginInline: sizes[4] } }]);

    expect(css).toContain(".\\&\\:hover__paddingBlock_size-2:hover{padding-block:0.5rem}");
    expect(css).toContain(".\\&\\:hover__marginInline_size-4:hover{margin-inline:1rem}");
  });

  it("pass through unchanged in at-rule alias rules", () => {
    const css = generateAtomicCSS([{ "@md": { paddingInline: sizes[6] } }]);

    expect(css).toContain("{.\\@md__paddingInline_size-6{padding-inline:1.5rem}}");
  });
});

describe("pseudo-state keys", () => {
  it("use the key as the selector and as the class prefix, colons included", () => {
    const css = generateAtomicCSS([{ "&:focus-visible": { color: "red" }, "&::placeholder": { color: "blue" } }]);

    expect(css).toContain(".\\&\\:focus-visible__color_\\[red\\]:focus-visible{color:red}");
    expect(css).toContain(".\\&\\:\\:placeholder__color_\\[blue\\]::placeholder{color:blue}");
  });

  it("emit a rule for a \"&\" key with a pseudo-class that isn't in the order list", () => {
    const css = generateAtomicCSS([{ "&:host": { color: "red" } }]);

    expect(css).toBe(".\\&\\:host__color_\\[red\\]:host{color:red}");
  });

  it("put rules for unlisted pseudo-classes before the listed ones, so :hover wins", () => {
    const css = generateAtomicCSS([{ "&:hover": { color: "blue" } }, { "&:host": { color: "red" } }]);

    expect(css.indexOf(":host{")).toBeLessThan(css.indexOf(":hover{"));
  });

  it("keep a pseudo-class argument in the selector and the class name", () => {
    const css = generateAtomicCSS([{ "&:not(.active)": { color: "red" } }]);

    expect(css).toBe(".\\&\\:not\\(\\.active\\)__color_\\[red\\]:not(.active){color:red}");
  });

  it("replace whitespace in a pseudo-class argument with \"_\" in the class name", () => {
    const css = generateAtomicCSS([{ "&:nth-child(2n + 1)": { color: "red" } }]);

    expect(css).toBe(".\\&\\:nth-child\\(2n_\\+_1\\)__color_\\[red\\]:nth-child(2n + 1){color:red}");
  });

  it("keep a pseudo-class followed by a pseudo-element in the selector and the class name", () => {
    const css = generateAtomicCSS([{ "&:checked::before": { transform: "scale(1)" } }]);

    expect(css).toBe(".\\&\\:checked\\:\\:before__transform_\\[scale\\(1\\)\\]:checked::before{transform:scale(1)}");
  });

});

describe("\"&\" keys", () => {
  it("make the same class and rule whether the chain is written flat or nested, at any depth", () => {
    const flat = generateAtomicCSS([{ "&:hover:not(:disabled)::before": { color: "red" } }]);
    const nested = generateAtomicCSS([{ "&:hover": { "&:not(:disabled)": { "&::before": { color: "red" } } } }]);

    expect(flat).toBe(".\\&\\:hover\\:not\\(\\:disabled\\)\\:\\:before__color_\\[red\\]:hover:not(:disabled)::before{color:red}");
    expect(nested).toBe(flat);
  });
});

// Native nesting reads "&" as :is(<parent>). The engine writes the plain parent only when it is one compound selector.
describe("\"&\" under a parent that isn't one compound selector", () => {
  const baseCSS = (base: Record<string, unknown>) => serializeBaseRules(collectBaseRules(base, theme.atRuleAliases));

  it("is the parent wrapped in :is() for a list parent in base styles", () => {
    expect(baseCSS({ "h1, h2": { "& span": { color: "red" } } })).toBe(":is(h1, h2) span{color:red}");
  });

  it("is the parent wrapped in :is() for a parent with a combinator in base styles", () => {
    expect(baseCSS({ "label:hover .card": { ".dark &": { color: "red" } } }))
      .toBe(".dark :is(label:hover .card){color:red}");
  });

  it("is the plain parent for a single compound selector in base styles", () => {
    expect(baseCSS({ "a.active": { "&:hover": { color: "red" } } })).toBe("a.active:hover{color:red}");
  });

  it("is the parent wrapped in :is() for a parent with a combinator in css()", () => {
    const css = generateAtomicCSS([{ "label:hover &": { ".dark &": { color: "red" } } }]);

    expect(css).toMatch(/^\.dark :is\(label:hover \.[^ ]+\)\{color:red\}$/);
  });

  it("is the parent wrapped in :is() for a list parent in css()", () => {
    const css = generateAtomicCSS([{ "&:hover, &:focus-visible": { "& svg": { color: "red" } } }]);

    expect(css).toMatch(/^:is\((\.[^ ]+):hover, \1:focus-visible\) svg\{color:red\}$/);
  });
});

describe("\"&\" inside quotes", () => {
  it("stays as written in an attribute value, in css()", () => {
    const css = generateAtomicCSS([{ "&[data-size='S&M']": { color: "red" } }]);

    expect(css).toBe(".\\&\\[data-size\\=\\'S\\&M\\'\\]__color_\\[red\\][data-size='S&M']{color:red}");
  });

  it("stays as written in an attribute value, in base styles", () => {
    expect(serializeBaseRules(collectBaseRules({ "a, b": { "&[data-size='S&M']": { color: "red" } } }, theme.atRuleAliases)))
      .toBe(":is(a, b)[data-size='S&M']{color:red}");
  });

  it("doesn't count as the \"&\" a list item needs", () => {
    expect(() => generateAtomicCSS([{ "&:hover, [data-size='S&M']": { color: "red" } }]))
      .toThrow("Every item in a list key needs \"&\".");
  });

  it("doesn't count as the \"&\" a key with one selector needs", () => {
    expect(() => generateAtomicCSS([{ "[data-size='S&M']": { color: "red" } }])).toThrow(
      "design-engine: \"[data-size='S&M']\": A selector key needs \"&\" outside quotes. Write \"& [data-size='S&M']\" for a descendant (what native CSS assumes), \"[data-size='S&M'] &\" for an ancestor, or \"&[data-size='S&M']\" for the element itself.",
    );
  });
});

describe("list keys", () => {
  it("emit a plain selector list at the top level", () => {
    const css = generateAtomicCSS([{ "&:hover, &:focus-visible": { color: "red" } }]);

    expect(css).toMatch(/^(\.[^ ]+):hover, \1:focus-visible\{color:red\}$/);
  });

  it("throw for an item without \"&\", and suggest the three ways to write it", () => {
    expect(() => generateAtomicCSS([{ "&:hover, .dark": { color: "red" } }])).toThrow(
      "design-engine: \"&:hover, .dark\": Every item in a list key needs \"&\". Write \"& .dark\" for a descendant (what native CSS assumes), \".dark &\" for an ancestor, or \"&.dark\" for the element itself.",
    );
  });
});

describe("keys under a pseudo-element", () => {
  it("throw for a selector key, and suggest the two flat keys", () => {
    expect(() => generateAtomicCSS([{ "&:checked::before": { "&:hover": { color: "red" } } }])).toThrow(
      "design-engine: \"&:checked::before\" > \"&:hover\": A selector key can't go inside a pseudo-element key, because \"&\" can't stand for a pseudo-element, so the rule would match nothing. Write one key instead: \"&:checked:hover::before\" styles the ::before of an element that matches :hover, and \"&:checked::before:hover\" styles a ::before that matches :hover.",
    );
  });

  it("throw for a selector key under a list key with a pseudo-element item, and say to split the list", () => {
    expect(() => generateAtomicCSS([{ "&:hover, &::before": { "& span": { color: "red" } } }])).toThrow(
      "design-engine: \"&:hover, &::before\" > \"& span\": A selector key can't go inside a list key with a pseudo-element item (\"&::before\"), because \"&\" can't stand for a pseudo-element. Split the list into one key per item.",
    );
  });

  it("allow an alias, which styles the pseudo-element inside the at-rule", () => {
    const css = generateAtomicCSS([{ "&::placeholder": { "@md": { color: "red" } } }]);

    expect(css).toBe("@media (width >= 768px){.\\&\\:\\:placeholder__\\@md__color_\\[red\\]::placeholder{color:red}}");
  });

  it("allow a pseudo-class after the pseudo-element in a flat key", () => {
    const css = generateAtomicCSS([{ "&::before:hover": { color: "red" } }]);

    expect(css).toBe(".\\&\\:\\:before\\:hover__color_\\[red\\]::before:hover{color:red}");
  });
});

describe("a bare \":\" key", () => {
  it("throws and says to add \"&\"", () => {
    expect(() => generateAtomicCSS([{ ":hover": { color: "red" } }]))
      .toThrow("design-engine: \":hover\": A pseudo-class or pseudo-element key needs \"&\" in front, as in native CSS nesting. Write \"&:hover\", or \"& :hover\" for a descendant.");
  });
});

describe("at-rule alias keys", () => {
  const { generateAtomicCSS: generateWithHoverAlias } = createAtomicCSS(
    { ...theme, atRuleAliases: { ...theme.atRuleAliases, "@hover": "@media (hover: hover)" } },
    buildShorthandTable(),
  );

  it("keep the \"@\" in the class prefix", () => {
    const css = generateAtomicCSS([{ "@reducedMotion": { transform: "none" } }]);

    expect(css).toBe("@media (prefers-reduced-motion: reduce){.\\@reducedMotion__transform_\\[none\\]{transform:none}}");
  });

  it("make a different class from a pseudo-state with the same name", () => {
    const css = generateWithHoverAlias([{ "&:hover": { color: "red" } }, { "@hover": { color: "red" } }]);

    expect(css.split("\n")).toEqual([
      ".\\&\\:hover__color_\\[red\\]:hover{color:red}",
      "@media (hover: hover){.\\@hover__color_\\[red\\]{color:red}}",
    ]);
  });
});

describe("custom property keys", () => {
  it("keep the name's case in the property and in the class", () => {
    const css = generateAtomicCSS([{ "--childColor": "red" }]);

    expect(css).toBe(".--childColor_\\[red\\]{--childColor:red}");
  });

  it("land in the group of their condition: plain, pseudo, then at-rule", () => {
    const css = generateAtomicCSS([{
      "@md": { "--childColor": "green" },
      "&:hover": { "--childColor": "blue" },
      "--childColor": "red",
    }]);

    expect(css.split("\n")).toEqual([
      ".--childColor_\\[red\\]{--childColor:red}",
      ".\\&\\:hover__--childColor_\\[blue\\]:hover{--childColor:blue}",
      "@media (width >= 768px){.\\@md__--childColor_\\[green\\]{--childColor:green}}",
    ]);
  });

  it("sort like a property that no shorthand covers: with the shorthands, before their longhands", () => {
    const css = generateAtomicCSS([{ marginTop: "1px", "--gap": "2px", margin: "3px" }]);

    const properties = css.split("\n").map(rule => rule.slice(rule.indexOf("{") + 1, rule.indexOf(":", rule.indexOf("{"))));

    expect(properties).toEqual(["--gap", "margin", "margin-top"]);
  });

  it("throws on a name with \"&\", which makes the key a selector, and says why", () => {
    expect(() => generateAtomicCSS([{ "--x&y": "red" }]))
      .toThrow("design-engine: \"--x&y\": A key with \"&\" or \"@\" is a condition, so its value is a style object, such as { color: \"red\" }. A custom property name can't hold \"&\".");
  });

  it("throws on a name with \"&\" in the base styles, and says why", () => {
    expect(() => collectBaseRules({ ":root": { "--x&y": "red" } }, theme.atRuleAliases))
      .toThrow("design-engine: base selector \":root\": \"--x&y\": A key with \"&\" is a nested selector, so its value is a style object, such as { color: \"red\" }. A custom property name can't hold \"&\".");
  });

  // A quote inside a comment is only text, so it doesn't start a string that hides the real one after it.
  it("keeps the spaces in a string after a comment that holds a quote", () => {
    const css = generateAtomicCSS([{ "--label": "/* it's */ 'a  b'" }]);

    expect(css).toContain("{--label:/* it's */ 'a  b'}");
  });
});

describe("a condition key whose value isn't a style object", () => {
  it.each([
    ["&:hover", "red"],
    ["@md", 5],
    ["& span", ["red"]],
  ])("throws for %j", (key, value) => {
    expect(() => generateAtomicCSS([{ [key]: value }]))
      .toThrow(`design-engine: "${key}": A key with "&" or "@" is a condition, so its value is a style object, such as { color: "red" }.`);
  });

  it("throws in the base styles", () => {
    expect(() => collectBaseRules({ body: { "& p": "red" } }, theme.atRuleAliases))
      .toThrow("design-engine: base selector \"body\": \"& p\": A key with \"&\" is a nested selector, so its value is a style object, such as { color: \"red\" }.");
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
    expect(() => collectBaseRules({ hr: { margin: { v: sizes[8], h: sizes[0] } } }, theme.atRuleAliases)).toThrow(/margin/);
  });

  it("throw for an object value, and suggest longhands", () => {
    expect(() => generateAtomicCSS([{ padding: { v: sizes[2], h: sizes[6] } }])).toThrow(
      "design-engine: \"padding\" has an object value. Use standard CSS properties with string values, such as paddingBlock and paddingInline instead of { v, h }.",
    );
  });

  it("throw for an array value, and point to firstThatWorks() and to longhands", () => {
    expect(() => generateAtomicCSS([{ padding: [sizes[2], sizes[6]] }])).toThrow(
      "design-engine: \"padding\" has an array value. For a fallback, use firstThatWorks(), such as minHeight: firstThatWorks(\"100dvh\", \"100vh\"). For a value per side, use longhands, such as paddingBlock and paddingInline.",
    );
  });

  it("throw for an array value in base rules too", () => {
    expect(() => collectBaseRules({ hr: { margin: [sizes[8], sizes[0]] } }, theme.atRuleAliases)).toThrow(/"margin" has an array value/);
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

describe("whitespace in a value", () => {
  it("is collapsed and trimmed in the CSS, except inside quotes", () => {
    const css = generateAtomicCSS([{ border: "\n  1px\tsolid   red\n" }, { content: " 'Fast  lane' " }]);

    expect(css).toContain("{border:1px solid red}");
    expect(css).toContain("{content:'Fast  lane'}");
  });

  it("throws for whitespace other than a space inside quotes, and says to write a CSS escape", () => {
    expect(() => generateAtomicCSS([{ content: "'Fast\tlane'" }])).toThrow(
      "design-engine: \"content\": A quoted string in a class name can hold spaces but no other whitespace. Write the character as a CSS escape, such as \"\\9 \" for a tab.",
    );
  });

  it("throws for whitespace other than a space inside quotes in a key", () => {
    expect(() => generateAtomicCSS([{ "&[title='Fast\tlane']": { color: "red" } }])).toThrow(
      "design-engine: \"&[title='Fast\tlane']\": A quoted string in a class name can hold spaces but no other whitespace.",
    );
  });
});

describe("keyframe values", () => {
  it("don't name classes, because they aren't tokens", () => {
    const { generateAtomicCSS } = createAtomicCSS(
      { ...theme, keyframes: { fade: { from: { opacity: "0" } } } },
      buildShorthandTable(),
    );
    const css = generateAtomicCSS([{ margin: "0" }]);

    expect(css).toBe(".margin_\\[0\\]{margin:0}");
  });
});

describe("firstThatWorks() values", () => {
  it("make one class with one declaration per value, in CSS order", () => {
    const css = generateAtomicCSS([{ minHeight: firstThatWorks("100dvh", "100vh") }]);

    expect(css).toBe(".minHeight_\\[firstThatWorks\\(100dvh\\,_100vh\\)\\]{min-height:100vh;min-height:100dvh}");
  });

  it("keep every fallback, last argument first in the CSS", () => {
    const css = generateAtomicCSS([{ position: firstThatWorks("sticky", "-webkit-sticky", "fixed") }]);

    expect(css).toContain("{position:fixed;position:-webkit-sticky;position:sticky}");
  });

  it("name the class with the call, so a comma value and a fallback make different classes", () => {
    const { walkStyle } = createEngine(theme);
    const [plain] = walkStyle({ fontFamily: "Inter, Arial" }).rules;
    const [fallback] = walkStyle({ fontFamily: firstThatWorks("Inter", "Arial") }).rules;

    expect(plain.cls).toBe("fontFamily_[Inter,_Arial]");
    expect(fallback.cls).toBe("fontFamily_[firstThatWorks(Inter,_Arial)]");
    expect(fallback.values).toEqual(["Arial", "Inter"]);
  });

  it("escape commas inside a value, so calls that split the same text differently make different classes", () => {
    const { walkStyle } = createEngine(theme);
    const [first] = walkStyle({ fontFamily: firstThatWorks("Inter, Arial", "sans-serif") }).rules;
    const [second] = walkStyle({ fontFamily: firstThatWorks("Inter", "Arial, sans-serif") }).rules;

    expect(first.cls).toBe("fontFamily_[firstThatWorks(Inter\\\\,_Arial,_sans-serif)]");
    expect(second.cls).toBe("fontFamily_[firstThatWorks(Inter,_Arial\\\\,_sans-serif)]");
  });

  it("write a rule for each of two calls that split the same text differently", () => {
    const css = generateAtomicCSS([
      { fontFamily: firstThatWorks("Inter, Arial", "sans-serif") },
      { fontFamily: firstThatWorks("Inter", "Arial, sans-serif") },
    ]);

    expect(css).toContain("{font-family:sans-serif;font-family:Inter, Arial}");
    expect(css).toContain("{font-family:Arial, sans-serif;font-family:Inter}");
  });

  it("collapse whitespace in each value, as plain values do", () => {
    const { walkStyle } = createEngine(theme);
    const [rule] = walkStyle({ minHeight: firstThatWorks("  100dvh ", "100vh\n") }).rules;

    expect(rule.cls).toBe("minHeight_[firstThatWorks(100dvh,_100vh)]");
    expect(rule.values).toEqual(["100vh", "100dvh"]);
  });

  it("work under a selector key and an alias", () => {
    const css = generateAtomicCSS([{ "@md": { "&:hover": { minHeight: firstThatWorks("100dvh", "100vh") } } }]);

    expect(css).toContain(".\\@md__\\&\\:hover__minHeight_\\[firstThatWorks\\(100dvh\\,_100vh\\)\\]:hover{min-height:100vh;min-height:100dvh}");
  });

  it("take the token name when a theme token holds the same call", () => {
    const tokenTheme = { ...theme, sizes: { ...theme.sizes, screenHeight: firstThatWorks("100dvh", "100vh") } };
    const { generateAtomicCSS } = createAtomicCSS(tokenTheme, buildShorthandTable());

    expect(generateAtomicCSS([{ minHeight: tokenTheme.sizes.screenHeight }]))
      .toBe(".minHeight_size-screenHeight{min-height:100vh;min-height:100dvh}");
    // The same call written in a style finds the token too, as a plain value does.
    expect(generateAtomicCSS([{ minHeight: firstThatWorks("100dvh", " 100vh") }]))
      .toBe(".minHeight_size-screenHeight{min-height:100vh;min-height:100dvh}");
  });

  it("take the token name from any theme group", () => {
    const tokenTheme = { ...theme, layout: { header: { position: firstThatWorks("sticky", "fixed") } } };
    const { walkStyle } = createEngine(tokenTheme);

    expect(walkStyle({ position: tokenTheme.layout.header.position }).rules[0].cls).toBe("position_layout-header-position");
  });

  it("never match a plain token with the same values", () => {
    const tokenTheme = { ...theme, sizes: { ...theme.sizes, both: "100dvh, 100vh" } };
    const { walkStyle } = createEngine(tokenTheme);

    expect(walkStyle({ minHeight: firstThatWorks("100dvh", "100vh") }).rules[0].cls).toBe("minHeight_[firstThatWorks(100dvh,_100vh)]");
  });

  it("can't be written as text, so a string never shares a class with a call", () => {
    expect(() => generateAtomicCSS([{ minHeight: "firstThatWorks(100dvh, 100vh)" }])).toThrow(
      "design-engine: \"minHeight\": A value can't be the text \"firstThatWorks(...)\". Import firstThatWorks from \"@thega/design-engine\" and call it, such as minHeight: firstThatWorks(\"100dvh\", \"100vh\").",
    );
  });

  it("can't be set on a custom property, because it accepts any value", () => {
    expect(() => generateAtomicCSS([{ "--screenHeight": firstThatWorks("100dvh", "100vh") }])).toThrow(
      "design-engine: \"--screenHeight\": A custom property accepts any value, so the browser always keeps the last declaration and firstThatWorks() has no effect. Use firstThatWorks() with plain values on the property itself instead, such as minHeight: firstThatWorks(\"100dvh\", \"100vh\").",
    );
  });

  it("write every declaration in base rules, in CSS order", () => {
    const css = serializeBaseRules(collectBaseRules({ body: { minHeight: firstThatWorks("100dvh", "100vh"), margin: "0" } }, theme.atRuleAliases));

    expect(css).toBe("body{min-height:100vh;min-height:100dvh;margin:0}");
  });

  it("write every declaration in keyframes, in CSS order", () => {
    const css = serializeKeyframes(collectKeyframes({ grow: { to: { height: firstThatWorks("100dvh", "100vh") } } }));

    expect(css).toBe("@keyframes grow{to{height:100vh;height:100dvh}}");
  });
});

describe("aliases in base styles", () => {
  const atRuleAliases = {
    "@md": "@media (width >= 768px)",
    "@lg": "@media (width >= 1024px)",
    "@touch": "@media (pointer: coarse)",
    "@reducedMotion": "@media (prefers-reduced-motion: reduce)",
    "@print": "@media print",
    "@starting": "@starting-style",
  };
  const baseCSS = (base: Record<string, unknown>) => serializeBaseRules(collectBaseRules(base, atRuleAliases));

  it("emit the rule inside the alias's at-rule, after the plain base rules", () => {
    expect(baseCSS({
      html: { scrollBehavior: "smooth", "@reducedMotion": { scrollBehavior: "auto" } },
      "nav, footer": { "@print": { display: "none" } },
      body: { margin: "0" },
    })).toBe([
      "html{scroll-behavior:smooth}",
      "body{margin:0}",
      "@media (prefers-reduced-motion: reduce){html{scroll-behavior:auto}}",
      "@media print{nav, footer{display:none}}",
    ].join("\n"));
  });

  it("resolve \"&\" inside an alias and an alias inside \"&\" to the same selector", () => {
    expect(baseCSS({ a: { "@md": { "&:hover": { color: "red" } } } })).toBe("@media (width >= 768px){a:hover{color:red}}");
    expect(baseCSS({ a: { "&:hover": { "@md": { color: "red" } } } })).toBe("@media (width >= 768px){a:hover{color:red}}");
  });

  it("wrap a selector list parent in :is() under an alias", () => {
    expect(baseCSS({ "h1, h2": { "@print": { "& span": { color: "black" } } } }))
      .toBe("@media print{:is(h1, h2) span{color:black}}");
  });

  it("nest stacked aliases in the order written", () => {
    expect(baseCSS({ html: { "@md": { "@reducedMotion": { scrollBehavior: "auto" } } } }))
      .toBe("@media (width >= 768px){@media (prefers-reduced-motion: reduce){html{scroll-behavior:auto}}}");
  });

  it("sort by the outer alias's place in atRuleAliases, not by the order written", () => {
    expect(baseCSS({
      p: { "@lg": { color: "blue" } },
      a: { "@reducedMotion": { "@md": { transition: "none" } } },
      b: { "@md": { color: "red" } },
    })).toBe([
      "@media (width >= 768px){b{color:red}}",
      "@media (width >= 1024px){p{color:blue}}",
      "@media (prefers-reduced-motion: reduce){@media (width >= 768px){a{transition:none}}}",
    ].join("\n"));
  });

  it("put a plain parent before its nested alias rule (ADR 0005, section 10, case A)", () => {
    expect(baseCSS({ div: { "@md": { "@reducedMotion": { transition: "none" }, transition: "transform 300ms" } } })).toBe([
      "@media (width >= 768px){div{transition:transform 300ms}}",
      "@media (width >= 768px){@media (prefers-reduced-motion: reduce){div{transition:none}}}",
    ].join("\n"));
  });

  it("sort two nested rules by their next alias (ADR 0005, section 10, case B)", () => {
    expect(baseCSS({ div: { "@md": { "@reducedMotion": { transition: "none" }, "@touch": { transition: "transform 150ms" } } } })).toBe([
      "@media (width >= 768px){@media (pointer: coarse){div{transition:transform 150ms}}}",
      "@media (width >= 768px){@media (prefers-reduced-motion: reduce){div{transition:none}}}",
    ].join("\n"));
  });

  it("keep the order written for rules with the same aliases", () => {
    expect(baseCSS({ b: { "@md": { color: "red" } }, a: { "@md": { color: "blue" } } })).toBe([
      "@media (width >= 768px){b{color:red}}",
      "@media (width >= 768px){a{color:blue}}",
    ].join("\n"));
  });

  it("put starting-style rules after every other alias rule", () => {
    expect(baseCSS({ dialog: { "@starting": { opacity: "0" }, "@print": { display: "none" } } })).toBe([
      "@media print{dialog{display:none}}",
      "@starting-style{dialog:not(#\\#){opacity:0}}",
    ].join("\n"));
  });

  it("give a starting-style rule an ID's specificity, so it beats a more specific base rule", () => {
    expect(baseCSS({
      dialog: { "@starting": { opacity: "0" } },
      "dialog[open]": { opacity: "1" },
    })).toBe([
      "dialog[open]{opacity:1}",
      "@starting-style{dialog:not(#\\#){opacity:0}}",
    ].join("\n"));
  });

  it("add the boost to each item of a selector list, before any pseudo-element", () => {
    expect(baseCSS({ "dialog::backdrop, [popover]": { "@starting": { opacity: "0" } } }))
      .toBe("@starting-style{dialog:not(#\\#)::backdrop, [popover]:not(#\\#){opacity:0}}");
    expect(baseCSS({ "ul > li": { "@md": { "@starting": { opacity: "0" } } } }))
      .toBe("@media (width >= 768px){@starting-style{ul > li:not(#\\#){opacity:0}}}");
  });

  it("fail on a raw at-rule key, as in style objects", () => {
    expect(() => baseCSS({ nav: { "@media print": { display: "none" } } })).toThrow(
      "design-engine: base selector \"nav\": \"@media print\": A style can't use an at-rule as a key. Add an alias for it to atRuleAliases in theme.ts, such as \"@md\": \"@media print\", and use the alias.",
    );
  });

  it("fail on an \"@\" key that isn't in atRuleAliases", () => {
    expect(() => baseCSS({ nav: { "@prnt": { display: "none" } } }))
      .toThrow("design-engine: base selector \"nav\": \"@prnt\": \"@prnt\" is not in atRuleAliases.");
  });

  it("fail on an \"@\" key in place of a selector, because an alias goes inside a selector", () => {
    expect(() => baseCSS({ "@print": { nav: { display: "none" } } })).toThrow(
      "design-engine: base selector \"@print\": A top-level key in base styles is a selector, so an \"@\" key goes inside one, such as nav: { \"@print\": { display: \"none\" } }.",
    );
    expect(() => baseCSS({ "@media print": { display: "none" } })).toThrow(
      "design-engine: base selector \"@media print\": A top-level key in base styles is a selector",
    );
  });

  it("fail on an alias whose value isn't a style object", () => {
    expect(() => baseCSS({ nav: { "@print": "none" } })).toThrow(
      "design-engine: base selector \"nav\": \"@print\": A key with \"@\" is an alias, so its value is a style object, such as { color: \"red\" }.",
    );
  });
});

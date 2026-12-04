import { describe, expect, it } from "vitest";
import { createAtomicCSS } from "./atomic-css.js";
import { buildShorthandTable } from "./shorthands.js";
import { theme } from "../templates/styles/theme.js";

const { generateAtomicCSS } = createAtomicCSS(theme, buildShorthandTable());

// The line of the first rule that contains each text, so a test can check the order of the rules.
function lineNumbers(css: string, texts: string[]): number[] {
  const lines = css.split("\n");
  return texts.map((text) => {
    const index = lines.findIndex(line => line.includes(text));
    if (index === -1) throw new Error(`No rule contains ${text}:\n${css}`);
    return index;
  });
}

// Passes when the rules that contain the texts come in the order given.
function expectOrder(css: string, texts: string[]): void {
  const lines = lineNumbers(css, texts);
  expect(lines, css).toEqual([...lines].sort((a, b) => a - b));
  expect(new Set(lines).size, css).toBe(lines.length);
}

describe("rule groups", () => {
  it("come in the order plain, selector, pseudo-element, at-rule", () => {
    const css = generateAtomicCSS([
      { "@md": { color: "red" } },
      { "&::before": { color: "red" } },
      { "&:hover": { color: "red" } },
      { color: "red" },
    ]);

    expectOrder(css, [".color_\\[red\\]{", ":hover{", "::before{", "@media"]);
  });

  it("come in the same order inside one alias", () => {
    const css = generateAtomicCSS([{ "@md": { "&::before": { color: "red" }, "&:hover": { color: "red" }, color: "red" } }]);

    expectOrder(css, ["__color_\\[red\\]{", ":hover{", "::before{"]);
  });
});

describe("pseudo-class rank", () => {
  it("follows the pseudo-state order list, whatever order the styles come in", () => {
    const css = generateAtomicCSS([
      { "&:disabled": { color: "red" } },
      { "&:active": { color: "red" } },
      { "&:hover": { color: "red" } },
      { "&:checked": { color: "red" } },
      { "&:first-child": { color: "red" } },
    ]);

    expectOrder(css, [":first-child{", ":checked{", ":hover{", ":active{", ":disabled{"]);
  });

  it("ranks :where() by the highest-listed pseudo inside it", () => {
    const css = generateAtomicCSS([
      { "&:active": { color: "red" } },
      { "&:where(label:hover *)": { color: "red" } },
      { "&:checked": { color: "red" } },
    ]);

    expectOrder(css, [":checked{", ":where(label:hover *){", ":active{"]);
  });

  it("puts :not() first, so \"&:not(:disabled)\" doesn't take :disabled's place", () => {
    const css = generateAtomicCSS([{ "&:first-child": { color: "red" } }, { "&:not(:disabled)": { color: "red" } }]);

    expectOrder(css, [":not(:disabled){", ":first-child{"]);
  });

  it("keeps :has() in the structure group, whatever its argument", () => {
    const css = generateAtomicCSS([
      { "&:hover": { color: "red" } },
      { "&:checked": { color: "red" } },
      { "&:has(:focus-visible)": { color: "red" } },
    ]);

    expectOrder(css, [":has(:focus-visible){", ":checked{", ":hover{"]);
  });

  it("puts a key with no listed pseudo first", () => {
    const css = generateAtomicCSS([{ "&:first-child": { color: "red" } }, { "&[aria-expanded=true]": { color: "red" } }]);

    expectOrder(css, ["[aria-expanded=true]{", ":first-child{"]);
  });

  it("ranks a list key by its highest-listed item", () => {
    const css = generateAtomicCSS([
      { "&:active": { color: "red" } },
      { "&:hover, &:focus-visible": { color: "red" } },
      { "&:focus": { color: "red" } },
    ]);

    expectOrder(css, [":focus{", ":focus-visible{", ":active{"]);
  });
});

describe("condition count", () => {
  it("puts a longer chain after a shorter one with the same rank", () => {
    const css = generateAtomicCSS([{ "&:hover:not(:disabled)": { color: "red" } }, { "&:hover": { color: "red" } }]);

    expectOrder(css, [":hover{", ":hover:not(:disabled){"]);
  });

  it("counts :where() as one condition, so it loses to the same pseudo written as an ancestor", () => {
    const css = generateAtomicCSS([{ "label:hover &": { color: "red" } }, { "&:where(label:hover *)": { color: "red" } }]);

    expectOrder(css, [":where(label:hover *){", "label:hover ."]);
  });
});

describe("shorthands and longhands", () => {
  it("put a shorthand before its longhands in the plain group", () => {
    const css = generateAtomicCSS([{ marginInline: "7px" }, { margin: "9px" }]);

    expectOrder(css, ["{margin:9px}", "{margin-inline:7px}"]);
  });

  it("put a shorthand before its longhands in a pseudo-class chain", () => {
    const css = generateAtomicCSS([{ "&:hover": { marginInline: "7px" } }, { "&:hover": { margin: "9px" } }]);

    expectOrder(css, ["{margin:9px}", "{margin-inline:7px}"]);
  });

  it("put a shorthand before its longhands under nested aliases", () => {
    const css = generateAtomicCSS([
      { "@md": { "@reducedMotion": { marginInline: "7px" } } },
      { "@md": { "@reducedMotion": { margin: "9px" } } },
    ]);

    expectOrder(css, ["{margin:9px}", "{margin-inline:7px}"]);
  });
});

describe("nested aliases", () => {
  it("sort by the outer alias", () => {
    const css = generateAtomicCSS([
      { "@reducedMotion": { "@md": { transition: "none" } } },
      { "@lg": { transition: "transform 300ms" } },
      { "@md": { "@reducedMotion": { transition: "none" } } },
    ]);

    expectOrder(css, ["\\@md__\\@reducedMotion__", "\\@lg__", "\\@reducedMotion__\\@md__"]);
  });

  it("put the plain parent before a nested alias, so the nested rule wins (ADR 0005 Case A)", () => {
    const css = generateAtomicCSS([{ "@md": { transition: "transform 300ms", "@reducedMotion": { transition: "none" } } }]);

    expectOrder(css, ["\\@md__transition_", "\\@md__\\@reducedMotion__"]);
  });

  it("order two nested aliases by their place in atRuleAliases (ADR 0005 Case B)", () => {
    const { "@sm": sm, "@md": md, "@lg": lg, ...rest } = theme.atRuleAliases;
    const { generateAtomicCSS: generateWithTouch } = createAtomicCSS(
      { ...theme, atRuleAliases: { "@sm": sm, "@md": md, "@lg": lg, "@touch": "@media (pointer: coarse)", ...rest } },
      buildShorthandTable(),
    );
    const css = generateWithTouch([
      { "@md": { "@reducedMotion": { transition: "none" }, "@touch": { transition: "transform 150ms" } } },
    ]);

    expectOrder(css, ["\\@md__\\@touch__", "\\@md__\\@reducedMotion__"]);
  });

  it("put the selector rules under one alias after its plain rules", () => {
    const css = generateAtomicCSS([{ "@md": { "&:hover": { color: "red" } } }, { "@md": { color: "red" } }]);

    expectOrder(css, ["\\@md__color_", "\\@md__\\&\\:hover__"]);
  });
});

describe("rule order", () => {
  it("doesn't depend on the order the styles come in", () => {
    const styles = [
      { "&[data-size=sm]": { color: "red" } },
      { "&[data-size=lg]": { color: "red" } },
      { "&:hover:focus": { color: "red" } },
      { "&:focus:hover": { color: "red" } },
      { "@md": { "&:hover": { color: "red" } } },
      { "&:hover": { "@md": { color: "red" } } },
    ];

    expect(generateAtomicCSS([...styles].reverse())).toBe(generateAtomicCSS(styles));
  });
});

describe("@starting-style rules", () => {
  // "@starting" is listed first, so the tests show that the engine, not the list, puts its rules last.
  const { "@starting": starting, ...rest } = theme.atRuleAliases;
  const { generateAtomicCSS: generateWithStarting } = createAtomicCSS(
    { ...theme, atRuleAliases: { "@starting": starting, ...rest } },
    buildShorthandTable(),
  );

  it("come after every other rule, wherever the alias is listed", () => {
    const css = generateWithStarting([
      { "@starting": { opacity: 0 } },
      { "@xxl": { "&:hover": { opacity: 1 } } },
      { "@supportGrid": { opacity: 1 } },
      { opacity: 1 },
    ]);

    expectOrder(css, ["{opacity:1}", "\\@xxl__", "\\@supportGrid__", "@starting-style"]);
  });

  it("get :not(#\\#) after the atomic class, so a top-level starting value beats a pseudo-state rule", () => {
    const css = generateWithStarting([{ "@starting": { opacity: 0 } }]);

    expect(css).toBe("@starting-style{.\\@starting__opacity_\\[0\\]:not(#\\#){opacity:0}}");
  });

  it("keep a pseudo-element after :not(#\\#), so the selector stays valid", () => {
    const css = generateWithStarting([{ "&::backdrop": { "@starting": { opacity: 0 } } }]);

    expect(css).toBe("@starting-style{.\\&\\:\\:backdrop__\\@starting__opacity_\\[0\\]:not(#\\#)::backdrop{opacity:0}}");
  });

  it("work under a pseudo-class and inside another alias", () => {
    const css = generateWithStarting([
      { "&:popover-open": { "@starting": { opacity: 0 } } },
      { "@md": { "@starting": { opacity: 0 } } },
    ]);

    expect(css).toContain("@starting-style{.\\&\\:popover-open__\\@starting__opacity_\\[0\\]:not(#\\#):popover-open{opacity:0}}");
    expect(css).toContain("@media (width >= 768px){@starting-style{.\\@md__\\@starting__opacity_\\[0\\]:not(#\\#){opacity:0}}}");
  });

  it("sort among themselves by their other aliases, then by their selector", () => {
    const css = generateWithStarting([
      { "@lg": { "@starting": { opacity: 0 } } },
      { "&:popover-open": { "@starting": { opacity: 0 } } },
      { "@md": { "@starting": { opacity: 0 } } },
      { "@starting": { opacity: 0 } },
    ]);

    expectOrder(css, [
      "{.\\@starting__opacity_",
      ":popover-open{",
      "\\@md__\\@starting__",
      "\\@lg__\\@starting__",
    ]);
  });
});

describe("one class, one rule", () => {
  it("writes one rule when a flat key and the same chain written nested make one class", () => {
    const css = generateAtomicCSS([
      { "&:hover::before": { color: "red" } },
      { "&:hover": { "&::before": { color: "red" } } },
    ]);

    expect(css).toBe(".\\&\\:hover\\:\\:before__color_\\[red\\]:hover::before{color:red}");
  });

  it("writes one rule when two keys differ only in whitespace", () => {
    const css = generateAtomicCSS([{ "&  >\tli": { color: "red" } }, { "& > li": { color: "red" } }]);

    expect(css).toBe(".\\&_\\>_li__color_\\[red\\] > li{color:red}");
  });

  // The class-name encoding gives different rules different classes, so only a broken encoder can reach this check.
  // The test passes rules that share a class to show what the build does if that ever happens.
  it("fails when two different rules make the same class", () => {
    const rule = { cls: "color_red", classSelector: ".color_red", selector: ".color_red", key: "color", property: "color", values: ["red"], atRules: [], aliases: [], mergeKey: "" };
    const { generateAtomicCSS: generateClashing } = createAtomicCSS(theme, buildShorthandTable(), {
      generateAtomicRules: () => [rule, { ...rule, values: ["rgb(255 0 0)"] }],
    });

    expect(() => generateClashing([])).toThrow(
      "design-engine: two different rules make the class \"color_red\": \".color_red{color:red}\" and \".color_red{color:rgb(255 0 0)}\". This is a bug in the class-name encoding. Please report it at https://github.com/SamuelEarl/backops-solidjs/issues",
    );
  });
});

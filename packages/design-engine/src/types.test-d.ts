// Type tests for style objects. tsc checks this file (pnpm typecheck); vitest runs only *.test.ts.
import { describe, expectTypeOf, it } from "vitest";
import type { BaseStyles, PseudoKey, StyleObjectFor } from "./types.js";

type Theme = { atRuleAliases: { "@md": string; "@reducedMotion": string; "@starting": string } };
type Style = StyleObjectFor<Theme>;

describe("condition keys", () => {
  it("offer \"&\" pseudo-class and pseudo-element keys", () => {
    expectTypeOf<"&:hover">().toExtend<PseudoKey>();
    expectTypeOf<"&::before">().toExtend<PseudoKey>();
    expectTypeOf<"&:nth-child(2n + 1)">().toExtend<PseudoKey>();
  });

  it("don't offer the old single-colon pseudo-element spellings", () => {
    expectTypeOf<"&:before">().not.toExtend<PseudoKey>();
    expectTypeOf<"&:first-line">().not.toExtend<PseudoKey>();
  });

  it("fail for a bare pseudo key", () => {
    // @ts-expect-error a condition key starts with "&"
    ({ ":hover": { color: "red" } }) satisfies Style;
  });

  it("fail for an unknown alias", () => {
    // @ts-expect-error @tablet is not in the theme's atRuleAliases
    ({ "@tablet": { color: "red" } }) satisfies Style;
  });

  it("fail for an unknown property at any depth", () => {
    // @ts-expect-error colr is not a CSS property
    ({ "@md": { "&:hover": { "@reducedMotion": { colr: "red" } } } }) satisfies Style;
  });

  it("compile for nested aliases, and for \"&\" keys and aliases at any depth", () => {
    ({
      color: "red",
      "&:hover": { "@md": { "&:focus-visible": { color: "blue" } } },
      "@md": { "@reducedMotion": { transition: "none" }, "&::placeholder": { color: "gray" } },
      "&:popover-open": { "@starting": { opacity: "0" } },
      "&::before:hover": { color: "green" },
      "& > li + li": { marginTop: "4px" },
    }) satisfies Style;
  });
});

describe("custom property keys", () => {
  it("compile at the top level and inside \"&\" and alias keys", () => {
    ({
      "--childColor": "red",
      "&:hover": { "--childColor": "blue", "@md": { "--childColor": "green" } },
      "@md": { "--childColor": "green", "&:focus-visible": { "--childColor": "blue" } },
      "label:hover &": { "--childColor": "blue" },
    }) satisfies Style;
  });

  it("fail for a value that isn't a string", () => {
    // @ts-expect-error a custom property's value is a string
    ({ "--childColor": 600 }) satisfies Style;
    // @ts-expect-error a custom property's value is a string, not a style object
    ({ "&:hover": { "--childColor": { color: "red" } } }) satisfies Style;
    // @ts-expect-error a custom property's value is a string
    ({ "@md": { "--columns": 3 } }) satisfies Style;
  });

  // The editor offers a style object's literal keys, not its patterns. "&:hover" also matches the "${string}&${string}"
  // pattern, which absorbs it in keyof Style, so the check drops the patterns first. Merged into one union with a
  // pattern, the PseudoKey literals would be lost, and the editor would offer no "&" keys (ADR 0005, section 4).
  it("don't stop the editor offering \"&\" keys", () => {
    // {} extends Record<K, unknown> only when K is a pattern key, which is how the check tells it from a literal.
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    type LiteralKeys<T> = keyof { [K in keyof T as {} extends Record<K, unknown> ? never : K]: T[K] };
    expectTypeOf<Extract<LiteralKeys<Style>, "&:hover">>().toEqualTypeOf<"&:hover">();
  });
});

describe("custom property keys in the base styles", () => {
  it("compile under a selector and inside a nested \"&\" key", () => {
    ({
      ":root": { "--headerHeight": "64px" },
      body: { color: "red", "& p": { "--childColor": "blue" } },
    }) satisfies BaseStyles;
  });

  it("fail for a value that isn't a string", () => {
    // @ts-expect-error a custom property's value is a string
    ({ ":root": { "--headerHeight": 64 } }) satisfies BaseStyles;
    // @ts-expect-error a custom property's value is a string, not a style object
    ({ body: { "& p": { "--childColor": { color: "red" } } } }) satisfies BaseStyles;
  });
});

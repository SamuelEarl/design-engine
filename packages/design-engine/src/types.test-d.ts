// Type tests for style objects. tsc checks this file (pnpm typecheck); vitest runs only *.test.ts.
import { describe, expectTypeOf, it } from "vitest";
import type { PseudoKey, StyleObjectFor } from "./types.js";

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

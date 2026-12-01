import { describe, expect, it } from "vitest";
import { cssOrder, firstThatWorks, isFirstThatWorks } from "./first-that-works.js";

describe("firstThatWorks()", () => {
  it("keeps the values in the order written, preferred first", () => {
    expect(firstThatWorks("100dvh", "100vh").values).toEqual(["100dvh", "100vh"]);
  });

  it("gives the values in CSS order, last argument first", () => {
    expect(cssOrder(firstThatWorks("sticky", "-webkit-sticky", "fixed").values)).toEqual(["fixed", "-webkit-sticky", "sticky"]);
  });

  it("is told apart from a string, an array and a plain object", () => {
    expect(isFirstThatWorks(firstThatWorks("100dvh", "100vh"))).toBe(true);
    expect(isFirstThatWorks("100dvh")).toBe(false);
    expect(isFirstThatWorks(["100dvh", "100vh"])).toBe(false);
    expect(isFirstThatWorks({ values: ["100dvh", "100vh"] })).toBe(false);
  });

  it("is recognized across module copies, because the brand is a registered symbol", () => {
    const copy = { [Symbol.for("@thega/design-engine/firstThatWorks")]: true, values: ["a", "b"] };

    expect(isFirstThatWorks(copy)).toBe(true);
  });

  it("can't be changed after it's made", () => {
    const fallback = firstThatWorks("100dvh", "100vh");

    expect(Object.isFrozen(fallback)).toBe(true);
    expect(Object.isFrozen(fallback.values)).toBe(true);
  });

  it("throws for fewer than two values", () => {
    const one = firstThatWorks as (...values: string[]) => unknown;

    expect(() => one("100dvh")).toThrow(
      "design-engine: firstThatWorks() needs at least two values, the preferred value first and then its fallbacks, such as firstThatWorks(\"100dvh\", \"100vh\").",
    );
    expect(() => one()).toThrow("firstThatWorks() needs at least two values");
  });

  it("throws for a value that isn't a string, and names its position", () => {
    const loose = firstThatWorks as (...values: unknown[]) => unknown;

    expect(() => loose("100dvh", 100)).toThrow(
      "design-engine: firstThatWorks() takes string values only, and value 2 is 100. Write each value as a string, such as \"100vh\".",
    );
    expect(() => loose(firstThatWorks("a", "b"), "c")).toThrow("value 1 is firstThatWorks(a, b)");
  });

  it("throws for var() in any value but the last, because the browser never falls back from it", () => {
    expect(() => firstThatWorks("var(--screenHeight)", "100vh")).toThrow(
      "design-engine: firstThatWorks() value 1 is var(--screenHeight), and only the last value can use var(). A browser accepts any value with var() in it without checking it, so the values after it are never used. Write the values before the last without var(), such as firstThatWorks(\"100dvh\", \"100vh\").",
    );
    expect(() => firstThatWorks("100dvh", "color-mix(in oklch, VAR(--a) 50%, white)", "100vh")).toThrow(
      "value 2 is color-mix(in oklch, VAR(--a) 50%, white), and only the last value can use var()",
    );
  });

  it("allows var() in the last value, the fallback used when nothing before it works", () => {
    expect(firstThatWorks("100dvh", "var(--screenHeight)").values).toEqual(["100dvh", "var(--screenHeight)"]);
    expect(firstThatWorks("100dvh", "--var-name", "100vh").values).toHaveLength(3);
  });
});

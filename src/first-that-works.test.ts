import { describe, expect, it } from "vitest";
import { cssOrder, firstThatWorks, isFirstThatWorks, usesFallbacks } from "./first-that-works.ts";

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

  it("throws for env() in any value but the last, as for var()", () => {
    expect(() => firstThatWorks("env(safe-area-inset-top)", "20px")).toThrow(
      "design-engine: firstThatWorks() value 1 is env(safe-area-inset-top), and only the last value can use env(). A browser accepts any value with env() in it without checking it, so the values after it are never used. Write the values before the last without env(), such as firstThatWorks(\"100dvh\", \"100vh\").",
    );
    expect(() => firstThatWorks("max(1rem, ENV(safe-area-inset-left))", "1rem")).toThrow(
      "value 1 is max(1rem, ENV(safe-area-inset-left)), and only the last value can use env()",
    );
  });

  it("allows env() in the last value, and a name that only ends in env", () => {
    expect(firstThatWorks("20px", "env(safe-area-inset-top)").values).toHaveLength(2);
    expect(firstThatWorks("--my-env(1)", "1rem").values).toHaveLength(2);
  });

  it("throws for attr() and if() in any value but the last, which the browser also reads without checking", () => {
    expect(() => firstThatWorks("attr(data-size type(<length>))", "1rem")).toThrow(
      "design-engine: firstThatWorks() value 1 is attr(data-size type(<length>)), and only the last value can use attr(). A browser accepts any value with attr() in it without checking it",
    );
    expect(() => firstThatWorks("if(media(width >= 600px): 2rem; else: 1rem)", "1rem")).toThrow(
      "value 1 is if(media(width >= 600px): 2rem; else: 1rem), and only the last value can use if()",
    );
    expect(firstThatWorks("1rem", "attr(data-size type(<length>))").values).toHaveLength(2);
    expect(firstThatWorks("--motif(1)", "--my-attr(1)", "1rem").values).toHaveLength(3);
  });

  it("allows var() in the last value, the fallback used when nothing before it works", () => {
    expect(firstThatWorks("100dvh", "var(--screenHeight)").values).toEqual(["100dvh", "var(--screenHeight)"]);
    expect(firstThatWorks("100dvh", "--var-name", "100vh").values).toHaveLength(3);
  });
});

describe("a firstThatWorks() value in a string", () => {
  const message = "design-engine: firstThatWorks(100dvh, 100vh) can't go inside a string, such as `calc(${sizes.screenHeight} - 4rem)`, because it holds more than one value. Write the whole value in each argument instead, such as firstThatWorks(\"calc(100dvh - 4rem)\", \"calc(100vh - 4rem)\").";

  it("throws in a template string and in string concatenation, instead of writing [object Object]", () => {
    const fallback = firstThatWorks("100dvh", "100vh");

    expect(() => `calc(${String(fallback)} - 4rem)`).toThrow(message);
    expect(() => `calc(${fallback as unknown as string} - 4rem)`).toThrow(message);
    expect(() => "calc(" + (fallback as unknown as string)).toThrow(message);
  });

  it("still reads as JSON and as its values, which don't hold the string conversion", () => {
    const fallback = firstThatWorks("100dvh", "100vh");

    expect(JSON.stringify(fallback)).toBe("{\"values\":[\"100dvh\",\"100vh\"]}");
    expect(Object.keys(fallback)).toEqual(["values"]);
  });
});

describe("usesFallbacks()", () => {
  it("finds a fallback at any depth, in objects and arrays", () => {
    expect(usesFallbacks({ card: { "@md": { minHeight: firstThatWorks("100dvh", "100vh") } } })).toBe(true);
    expect(usesFallbacks([{}, { body: { minHeight: firstThatWorks("100dvh", "100vh") } }])).toBe(true);
  });

  it("is false when there is no fallback", () => {
    expect(usesFallbacks({ card: { minHeight: "100vh", "@md": { padding: "1rem" } } })).toBe(false);
    expect(usesFallbacks([undefined, null, "100vh"])).toBe(false);
  });

  it("stops at an object it has already seen", () => {
    const style: Record<string, unknown> = { padding: "1rem" };
    style.self = style;
    expect(usesFallbacks(style)).toBe(false);
  });
});

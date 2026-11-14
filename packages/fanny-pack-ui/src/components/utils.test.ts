import { describe, expect, test } from "vitest";

import { formatIntegerToCurrency, getCurrencyFractionDigits, parseCurrencyToInteger } from "./utils";

describe("getCurrencyFractionDigits", () => {
  test("is 2 for USD and 0 for JPY", () => {
    expect(getCurrencyFractionDigits("en-US", "USD")).toBe(2);
    expect(getCurrencyFractionDigits("en-US", "JPY")).toBe(0);
  });
});

describe("formatIntegerToCurrency", () => {
  test("formats cents as dollars", () => {
    expect(formatIntegerToCurrency(1234)).toBe("$12.34");
    expect(formatIntegerToCurrency(123456)).toBe("$1,234.56");
  });

  test("formats a currency with no decimal places", () => {
    expect(formatIntegerToCurrency(500, "en-US", "JPY")).toBe("¥500");
  });
});

describe("parseCurrencyToInteger", () => {
  test("converts dollars to cents", () => {
    expect(parseCurrencyToInteger("12.34")).toBe(1234);
    expect(parseCurrencyToInteger("12")).toBe(1200);
    expect(parseCurrencyToInteger(".5")).toBe(50);
  });

  test("doesn't lose a cent to float math", () => {
    expect(parseCurrencyToInteger("0.29")).toBe(29);
    expect(parseCurrencyToInteger("1.005")).toBe(101);
  });

  test("rounds past the currency's decimal places", () => {
    expect(parseCurrencyToInteger("0.294")).toBe(29);
    expect(parseCurrencyToInteger("0.295")).toBe(30);
    expect(parseCurrencyToInteger("500.6", "en-US", "JPY")).toBe(501);
  });

  test("accepts the currency symbol, the currency code, group separators, and spaces", () => {
    expect(parseCurrencyToInteger("$1,234.56")).toBe(123456);
    expect(parseCurrencyToInteger(" USD 1 234.56 ")).toBe(123456);
  });

  test("uses the locale's separators", () => {
    expect(parseCurrencyToInteger("1.234,56", "de-DE", "EUR")).toBe(123456);
    expect(parseCurrencyToInteger("1 234,56 €", "fr-FR", "EUR")).toBe(123456);
  });

  test("returns 0 for empty text", () => {
    expect(parseCurrencyToInteger("")).toBe(0);
    expect(parseCurrencyToInteger("   ")).toBe(0);
  });

  test("returns null for text that isn't an amount", () => {
    expect(parseCurrencyToInteger("abc")).toBeNull();
    expect(parseCurrencyToInteger("12abc")).toBeNull();
    expect(parseCurrencyToInteger("1.2.3")).toBeNull();
    expect(parseCurrencyToInteger("$")).toBeNull();
    expect(parseCurrencyToInteger(".")).toBeNull();
  });

  test("returns null for a negative amount", () => {
    expect(parseCurrencyToInteger("-5")).toBeNull();
  });
});

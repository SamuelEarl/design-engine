// Value fallbacks, as in StyleX's stylex.firstThatWorks() and Panda's firstThatWorks(): the preferred value comes first
// and each later argument is a fallback for the ones before it. The engine writes one class with one declaration per
// value, in reverse, so the browser keeps the last value it understands. It has no dependencies, so the browser's
// css() can import it.

// The plugin loads the theme and the style modules through their own module runners, so each has its own copy of this
// file. A registered symbol is the same in every copy, so a fallback made by one copy is recognized by another.
const brand = Symbol.for("@thega/design-engine/firstThatWorks");
declare const brandType: unique symbol;

// What firstThatWorks() returns. It isn't a string or an array, so css(), the types and the build can tell it apart
// from a plain value such as "Inter, Arial" and from an array, which stays an error.
export type FirstThatWorks = {
  readonly [brandType]: true;
  // The values as written, preferred first.
  readonly values: readonly [string, string, ...string[]];
};

// A var() call anywhere in a value. CSS function names ignore case, so VAR( counts too.
const usesVar = /(?<![\w-])var\(/i;

// How a value reads in an error message: a fallback as its call, anything else as String() gives it.
function describeValue(value: unknown): string {
  return isFirstThatWorks(value) ? callText(value.values) : String(value);
}

// Returns a value with fallbacks, the preferred value first, such as firstThatWorks("100dvh", "100vh").
export function firstThatWorks(...values: [string, string, ...string[]]): FirstThatWorks {
  if (values.length < 2) {
    throw new Error(
      "design-engine: firstThatWorks() needs at least two values, the preferred value first and then its fallbacks, such as firstThatWorks(\"100dvh\", \"100vh\").",
    );
  }
  const index = values.findIndex(value => typeof value !== "string");
  if (index !== -1) {
    throw new Error(
      `design-engine: firstThatWorks() takes string values only, and value ${index + 1} is ${describeValue(values[index])}. Write each value as a string, such as "100vh".`,
    );
  }
  // A browser can't check a value with var() in it until the variable is read, so it keeps that declaration and drops
  // the ones before it in the CSS: the fallbacks, which come after it in the call. Only the last value, which has no
  // fallbacks, can use var().
  const varIndex = values.slice(0, -1).findIndex(value => usesVar.test(value));
  if (varIndex !== -1) {
    throw new Error(
      `design-engine: firstThatWorks() value ${varIndex + 1} is ${values[varIndex]}, and only the last value can use var(). A browser accepts any value with var() in it without checking it, so the values after it are never used. Write the values before the last without var(), such as firstThatWorks(\"100dvh\", \"100vh\").`,
    );
  }
  return Object.freeze({ [brand]: true, values: Object.freeze([...values]) }) as unknown as FirstThatWorks;
}

// Whether a value was made by firstThatWorks(), in this copy of the module or another one.
export function isFirstThatWorks(value: unknown): value is FirstThatWorks {
  return typeof value === "object" && value !== null && (value as Record<symbol, unknown>)[brand] === true;
}

// The values in CSS order: the last argument first, so the preferred value is declared last and wins where it works.
export function cssOrder(values: readonly string[]): string[] {
  return [...values].reverse();
}

// The call as written, such as "firstThatWorks(100dvh, 100vh)". The class name holds it, so a fallback never shares a
// class with a plain value such as "Inter, Arial".
export function callText(values: readonly string[]): string {
  return `firstThatWorks(${values.join(", ")})`;
}

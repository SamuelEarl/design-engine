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

// A call anywhere in a value of a function the browser substitutes only when it reads the value, with the function's
// name in group 1: var(), env(), attr() and if(). CSS function names ignore case, so VAR( counts too.
const usesVar = /(?<![\w-])(var|env|attr|if)\(/i;

// How a value reads in an error message: a fallback as its call, anything else as String() gives it.
export function describeValue(value: unknown): string {
  return isFirstThatWorks(value) ? `firstThatWorks(${value.values.join(", ")})` : String(value);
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
  // A browser can't check a value with var(), env(), attr() or if() in it until it reads the value, so it keeps that
  // declaration and drops the ones before it in the CSS: the fallbacks, which come after it in the call. Only the last
  // value, which has no fallbacks, can use these functions.
  const varIndex = values.slice(0, -1).findIndex(value => usesVar.test(value));
  if (varIndex !== -1) {
    const name = `${values[varIndex].match(usesVar)![1].toLowerCase()}()`;
    throw new Error(
      `design-engine: firstThatWorks() value ${varIndex + 1} is ${values[varIndex]}, and only the last value can use ${name}. A browser accepts any value with ${name} in it without checking it, so the values after it are never used. Write the values before the last without ${name}, such as firstThatWorks(\"100dvh\", \"100vh\").`,
    );
  }
  const fallback = { [brand]: true, values: Object.freeze([...values]) };
  // A template string such as `calc(${sizes.screenHeight} - 4rem)` would otherwise read a theme token that holds a
  // fallback as "[object Object]", which the build can't tell from a real value. The conversion isn't enumerable, so
  // JSON.stringify() and Object.values() still see only the values.
  Object.defineProperty(fallback, Symbol.toPrimitive, {
    value: () => {
      throw new Error(`design-engine: ${inStringMessage(fallback as unknown as FirstThatWorks)}`);
    },
  });
  return Object.freeze(fallback) as unknown as FirstThatWorks;
}

// Why a fallback can't go inside a string. The scanner reports it for a template string it evaluates, and a fallback
// throws it when code running in the app converts it to a string.
export function inStringMessage(fallback: FirstThatWorks): string {
  return `${describeValue(fallback)} can't go inside a string, such as \`calc(\${sizes.screenHeight} - 4rem)\`, because it holds more than one value. Write the whole value in each argument instead, such as firstThatWorks("calc(100dvh - 4rem)", "calc(100vh - 4rem)").`;
}

// Whether a value was made by firstThatWorks(), in this copy of the module or another one.
export function isFirstThatWorks(value: unknown): value is FirstThatWorks {
  return typeof value === "object" && value !== null && (value as Record<symbol, unknown>)[brand] === true;
}

// The values in CSS order: the last argument first, so the preferred value is declared last and wins where it works.
export function cssOrder(values: readonly string[]): string[] {
  return [...values].reverse();
}

// The call as the class name holds it, such as "firstThatWorks(100dvh, 100vh)", so a fallback never shares a class with
// a plain value such as "Inter, Arial". Each "\" in a value becomes "\\" and then each "," becomes "\,", so the
// only bare commas separate the values. firstThatWorks("Inter, Arial", "serif") reads as
// "firstThatWorks(Inter\, Arial, serif)" and firstThatWorks("Inter", "Arial, serif") as
// "firstThatWorks(Inter, Arial\, serif)", and the two get different classes.
export function callText(values: readonly string[]): string {
  return `firstThatWorks(${values.map(value => value.replace(/[\\,]/g, char => `\\${char}`)).join(", ")})`;
}

// Whether a firstThatWorks() value appears anywhere in a value, such as the style objects of a build. The plugin uses
// it to warn when Vite's CSS minifier would remove the fallbacks.
export function usesFallbacks(value: unknown, seen = new Set<object>()): boolean {
  if (isFirstThatWorks(value)) return true;
  if (typeof value !== "object" || value === null || seen.has(value)) return false;
  seen.add(value);
  return Object.values(value).some(child => usesFallbacks(child, seen));
}

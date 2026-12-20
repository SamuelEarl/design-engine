import { describe, expect, test } from "vitest";

import { THEME_STORAGE_KEY, prePaintScript } from "./theme-pre-paint";
import { fakeMatchMedia } from "./theme-test-helpers.test";

// A localStorage stand-in that holds one optional value under the theme key.
function fakeStorage(saved?: string) {
  const values = new Map<string, string>();
  if (saved !== undefined) values.set(THEME_STORAGE_KEY, saved);
  return { getItem: (key: string) => values.get(key) ?? null };
}

// Runs the exact string the Document inlines and returns the data-theme it leaves on a fresh <html> element.
// The script runs inside a with block over a scope object, so its global names resolve to the fakes instead of the
// jsdom globals. The scope reads localStorage through a getter, so a test can make that read throw the way a
// browser does when site data is blocked. The fake matchMedia reports the OS as dark, so a System choice that
// wrongly reads the OS setting would set data-theme="dark".
function runPrePaint(getStorage: () => { getItem: (key: string) => string | null }) {
  const root = document.createElement("html");
  const scope = {
    get localStorage() {
      return getStorage();
    },
    document: { documentElement: root },
    matchMedia: fakeMatchMedia(true).matchMedia,
  };
  new Function("scope", `with (scope) { ${prePaintScript} }`)(scope);
  return root.getAttribute("data-theme");
}

describe("pre-paint script", () => {
  test.each([
    ["light", "light"],
    ["dark", "dark"],
    ["system", null],
  ])("a saved %s choice sets data-theme to %s", (saved, expected) => {
    expect(runPrePaint(() => fakeStorage(saved))).toBe(expected);
  });

  test("with nothing saved, it falls back to System and leaves data-theme unset", () => {
    expect(runPrePaint(() => fakeStorage())).toBeNull();
  });

  test("with a corrupt saved value, it falls back to System and leaves data-theme unset", () => {
    expect(runPrePaint(() => fakeStorage("purple"))).toBeNull();
  });

  // Browsers throw as soon as code reads localStorage when site data is blocked. The script must not break the page.
  test("when reading localStorage throws, it falls back to System and leaves data-theme unset", () => {
    expect(
      runPrePaint(() => {
        throw new Error("SecurityError");
      }),
    ).toBeNull();
  });

  test("when getItem throws, it falls back to System and leaves data-theme unset", () => {
    const throwing = {
      getItem: (): string | null => {
        throw new Error("SecurityError");
      },
    };
    expect(runPrePaint(() => throwing)).toBeNull();
  });
});

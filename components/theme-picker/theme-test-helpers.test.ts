// Test fixtures shared by the theme tests. Only test files import this module. It has no tests of its own: the .test.ts
// name keeps it out of the registry and the npm package, as it does the tests, and playground/vite.config.ts excludes it
// from the test run.

// The accessible name of the picker's trigger, which starts with "Theme:" in every mode.
export const themeTriggerName = /^theme:/i;

type ChangeListener = (event: { matches: boolean }) => void;

// A matchMedia stand-in whose OS dark setting the test can flip. Every call returns the same query object, so
// matches always reads the current setting. It counts change listeners, so a test can check that disposal removes
// the one it added.
export function fakeMatchMedia(dark = false) {
  const listeners = new Set<ChangeListener>();
  const query = {
    matches: dark,
    addEventListener: (_type: "change", listener: ChangeListener) => listeners.add(listener),
    removeEventListener: (_type: "change", listener: ChangeListener) => listeners.delete(listener),
  };
  return {
    matchMedia: () => query as unknown as MediaQueryList,
    listenerCount: () => listeners.size,
    setOSDark(value: boolean) {
      query.matches = value;
      for (const listener of listeners) listener({ matches: value });
    },
  };
}

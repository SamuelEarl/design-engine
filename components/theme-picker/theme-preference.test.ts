import { createRoot, flush } from "solid-js";
import { afterEach, describe, expect, test, vi } from "vitest";

import { THEME_STORAGE_KEY } from "./theme-pre-paint";
import { createThemePreference } from "./theme-preference";
import { fakeMatchMedia } from "./theme-test-helpers.test";

// Builds the preference inside a root, as a component body would, and lets onSettled run. It uses the jsdom
// localStorage, so a test can make reading it throw.
function setup(options: { saved?: string; dark?: boolean } = {}) {
  if (options.saved !== undefined) window.localStorage.setItem(THEME_STORAGE_KEY, options.saved);
  const media = fakeMatchMedia(options.dark);
  const root = document.createElement("html");
  const { preference, dispose } = createRoot((dispose) => ({
    preference: createThemePreference({ root, matchMedia: media.matchMedia }),
    dispose,
  }));
  flush();
  return { preference, dispose, root, media };
}

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe("createThemePreference", () => {
  test("starts on the saved choice", () => {
    const { preference, dispose } = setup({ saved: "dark" });
    expect(preference.choice()).toBe("dark");
    dispose();
  });

  test("starts on System when nothing is saved", () => {
    const { preference, dispose } = setup();
    expect(preference.choice()).toBe("system");
    dispose();
  });

  test("choosing Dark saves it, sets data-theme, and updates the choice", () => {
    const { preference, dispose, root } = setup();
    preference.setChoice("dark");
    flush();
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(root.getAttribute("data-theme")).toBe("dark");
    expect(preference.choice()).toBe("dark");
    dispose();
  });

  test("choosing System saves it and removes data-theme", () => {
    const { preference, dispose, root } = setup({ saved: "light" });
    root.setAttribute("data-theme", "light");
    preference.setChoice("system");
    flush();
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("system");
    expect(root.hasAttribute("data-theme")).toBe(false);
    dispose();
  });

  // Browsers throw as soon as code reads localStorage when site data is blocked.
  test("when reading localStorage throws, it starts on System and a choice still applies", () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    const { preference, dispose, root } = setup();
    expect(preference.choice()).toBe("system");
    preference.setChoice("dark");
    flush();
    expect(root.getAttribute("data-theme")).toBe("dark");
    expect(preference.choice()).toBe("dark");
    dispose();
  });

  test("systemMode follows the OS setting as it changes", () => {
    const { preference, dispose, media } = setup({ dark: false });
    expect(preference.systemMode()).toBe("light");
    media.setOSDark(true);
    flush();
    expect(preference.systemMode()).toBe("dark");
    dispose();
  });

  // The browser updates localStorage and then fires the storage event in the other tabs. The test does the same.
  test("a choice saved in another tab applies here", () => {
    const { preference, dispose, root } = setup();
    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");
    window.dispatchEvent(new StorageEvent("storage", { key: THEME_STORAGE_KEY, newValue: "dark" }));
    flush();
    expect(preference.choice()).toBe("dark");
    expect(root.getAttribute("data-theme")).toBe("dark");
    dispose();
  });

  test("storage cleared in another tab falls back to System", () => {
    const { preference, dispose, root } = setup({ saved: "dark" });
    root.setAttribute("data-theme", "dark");
    window.localStorage.clear();
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
    flush();
    expect(preference.choice()).toBe("system");
    expect(root.hasAttribute("data-theme")).toBe(false);
    dispose();
  });

  test("a change to another storage key is ignored", () => {
    const { preference, dispose } = setup({ saved: "dark" });
    window.localStorage.setItem(THEME_STORAGE_KEY, "light");
    window.dispatchEvent(new StorageEvent("storage", { key: "other", newValue: "x" }));
    flush();
    expect(preference.choice()).toBe("dark");
    dispose();
  });

  test("disposing the owner stops a choice saved in another tab from applying", () => {
    const { preference, dispose, root } = setup();
    dispose();
    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");
    window.dispatchEvent(new StorageEvent("storage", { key: THEME_STORAGE_KEY, newValue: "dark" }));
    flush();
    expect(preference.choice()).toBe("system");
    expect(root.hasAttribute("data-theme")).toBe(false);
  });

  test("disposing the owner removes the OS change listener", () => {
    const { dispose, media } = setup();
    expect(media.listenerCount()).toBe(1);
    dispose();
    expect(media.listenerCount()).toBe(0);
  });
});

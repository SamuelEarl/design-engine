// The saved theme choice and the code that applies it. The Document inlines prePaintScript into <head>, so the
// saved mode is on <html> before first paint and a reload never flashes the wrong theme. The theme preference
// module uses the same key and functions at runtime.
//
// The choice is saved in localStorage, so the script can read it before anything else loads.

export const THEME_STORAGE_KEY = "theme";

// The two modes the page can render in.
export type ThemeMode = "light" | "dark";

export type ThemeChoice = ThemeMode | "system";

// Returns the saved choice. A missing or corrupt value falls back to System. So does a storage that throws, which
// browsers do when site data is blocked. They throw as soon as code reads localStorage, not only on getItem, so the
// caller passes a function that returns the storage and this function calls it inside the try.
// This function and applyThemeChoice must stay self-contained, with no imports or outer names, because
// prePaintScript inlines their source text.
export function readThemeChoice(getStorage: () => Pick<Storage, "getItem">, key: string): ThemeChoice {
  try {
    const saved = getStorage().getItem(key);
    return saved === "light" || saved === "dark" || saved === "system" ? saved : "system";
  }
  catch {
    return "system";
  }
}

// Light and Dark set data-theme. System removes it, so the generated CSS follows the OS through
// @media (prefers-color-scheme: dark).
export function applyThemeChoice(root: Element, choice: ThemeChoice): void {
  if (choice === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", choice);
}

// Each function runs as its own immediately called expression, so the script still works if a minifier
// renames the functions.
export const prePaintScript =
  `(${applyThemeChoice})(document.documentElement, (${readThemeChoice})(() => localStorage, ${JSON.stringify(THEME_STORAGE_KEY)}));`;

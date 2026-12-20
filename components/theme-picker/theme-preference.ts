import { createSignal, onSettled } from "solid-js";
import type { Accessor } from "solid-js";

import {
  THEME_STORAGE_KEY,
  applyThemeChoice,
  readThemeChoice,
  type ThemeChoice,
  type ThemeMode,
} from "./theme-pre-paint";

export type { ThemeChoice, ThemeMode } from "./theme-pre-paint";

export interface ThemePreference {
  // The saved choice: light, dark, or system.
  choice: Accessor<ThemeChoice>;
  // Saves the choice, applies it to <html>, and updates choice(). Call it from event handlers.
  setChoice: (choice: ThemeChoice) => void;
  // The mode the OS asks for. The generated CSS already follows the OS on System. This is for UI that names
  // the mode, such as the picker's accessible name.
  systemMode: Accessor<ThemeMode>;
}

export interface ThemePreferenceOptions {
  storage?: Pick<Storage, "getItem" | "setItem">;
  root?: Element;
  matchMedia?: (query: string) => MediaQueryList;
}

// Call it from a component body. The server can't know the saved choice or the OS setting, so both signals start on the
// same values there and in the browser, System and light, and the markup matches when the browser hydrates it. Once the
// component settles, they switch to the real values, and the OS change and storage listeners are added. The listeners
// are removed when the component is disposed. The pre-paint script has already applied the saved choice before first
// paint, so this only reads it.
export function createThemePreference(options: ThemePreferenceOptions = {}): ThemePreference {
  // Browsers throw as soon as code reads localStorage when site data is blocked, so every read of it happens
  // inside a try.
  const getStorage = () => options.storage ?? window.localStorage;
  // A function, because the server has no document to read while it renders.
  const getRoot = () => options.root ?? document.documentElement;

  const [choice, setChoiceSignal] = createSignal<ThemeChoice>("system", { name: "themeChoice" });
  const [systemMode, setSystemMode] = createSignal<ThemeMode>("light", { name: "themeSystemMode" });

  // onSettled never runs on the server, so it can use the browser's APIs.
  onSettled(() => {
    const darkQuery = (options.matchMedia ?? window.matchMedia.bind(window))("(prefers-color-scheme: dark)");
    setChoiceSignal(readThemeChoice(getStorage, THEME_STORAGE_KEY));
    setSystemMode(darkQuery.matches ? "dark" : "light");

    const onChange = (event: { matches: boolean }) => setSystemMode(event.matches ? "dark" : "light");
    // The storage event fires in every other tab of this site when one tab saves a choice, so all open tabs switch
    // together. A null key means the storage was cleared, which falls back to System.
    const onStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== THEME_STORAGE_KEY) return;
      const next = readThemeChoice(getStorage, THEME_STORAGE_KEY);
      applyThemeChoice(getRoot(), next);
      setChoiceSignal(next);
    };
    darkQuery.addEventListener("change", onChange);
    window.addEventListener("storage", onStorage);
    return () => {
      darkQuery.removeEventListener("change", onChange);
      window.removeEventListener("storage", onStorage);
    };
  });

  return {
    choice,
    setChoice(next) {
      try {
        getStorage().setItem(THEME_STORAGE_KEY, next);
      }
      catch {
        // Storage is blocked or full. The choice still applies for this page view.
      }
      applyThemeChoice(getRoot(), next);
      setChoiceSignal(next);
    },
    systemMode,
  };
}

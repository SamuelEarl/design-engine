import { createEngine, generateGlobalCSS, generateKeyframesCSS } from "./engine";
import type { EngineTheme } from "./engine";
import type { GlobalStyles, Keyframes, StyleObject } from "./types";

export type BuildInput = {
  theme: EngineTheme & { keyframes: Keyframes };
  global: GlobalStyles;
  styles: StyleObject[];
};

// Turns the theme, global styles, and style objects into the full stylesheet text.
// It reads no files and imports no config, so tests can pass in a small theme.
export function buildCSS({ theme, global, styles }: BuildInput): string {
  const globalCSS = generateGlobalCSS(global);
  const keyframesCSS = generateKeyframesCSS(theme.keyframes);
  const atomicCSS = createEngine(theme).generateAtomicCSS(styles);
  return [globalCSS, keyframesCSS, atomicCSS].filter(Boolean).join("\n");
}

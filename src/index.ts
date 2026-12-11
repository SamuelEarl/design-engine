// The browser entry point. It holds only what an app's barrel and theme files import. The Vite plugin is in
// "@thega/design-engine/vite", because it runs in Node.
export { createCSS } from "./css.ts";
export type { CSSFunction } from "./css.ts";
export { defineConfig } from "./config.ts";
export type { DesignEngineConfig } from "./config.ts";
export { firstThatWorks } from "./first-that-works.ts";
export type { FirstThatWorks } from "./first-that-works.ts";
export { colorVariables, serializeBoxShadow } from "./utils.ts";
export type { ColorVariables } from "./utils.ts";
export type { EngineTheme } from "./engine.ts";
export type { BaseStyle, BaseStyles, ClassNames, CSSProperties, FontFace, Keyframes, StyleObject, StyleObjectFor } from "./types.ts";

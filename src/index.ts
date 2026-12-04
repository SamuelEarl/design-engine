// The browser entry point. It holds only what an app's barrel and theme files import. The Vite plugin is in
// "@thega/design-engine/vite", because it runs in Node.
export { createCSS } from "./css.js";
export type { CSSFunction } from "./css.js";
export { defineConfig } from "./config.js";
export type { DesignEngineConfig } from "./config.js";
export { firstThatWorks } from "./first-that-works.js";
export type { FirstThatWorks } from "./first-that-works.js";
export { colorVariables, serializeBoxShadow } from "./utils.js";
export type { ColorVariables } from "./utils.js";
export type { EngineTheme } from "./engine.js";
export type { BaseStyle, BaseStyles, ClassNames, CSSProperties, FontFace, Keyframes, StyleObject, StyleObjectFor } from "./types.js";

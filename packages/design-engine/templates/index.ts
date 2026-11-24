import { createCSS } from "@thega/design-engine";
import type { StyleObjectFor } from "@thega/design-engine";
import { theme } from "./styles/theme";

// The app's css(). Its style objects allow the "@" keys from the theme's atRuleAliases.
export const css = createCSS(theme);
export type StyleObject = StyleObjectFor<typeof theme>;
export type { BaseStyle, BaseStyles, ClassNames, CSSProperties, Keyframes } from "@thega/design-engine";
export type { Width } from "./styles/elements.styles";
export { theme } from "./styles/theme";
export { base } from "./styles/base";
export * as elementStyles from "./styles/elements.styles";

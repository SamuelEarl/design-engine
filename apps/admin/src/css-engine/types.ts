import type { Properties } from "csstype";
import type { pseudoSelectors } from "./mappings";
import type { mediaQueries } from "./theme";

// Standard CSS properties with camelCase keys. Values are strings only, so numbers such as
// `fontWeight: 600` and objects such as `theme.colors.pageColors` fail the typecheck.
export type CSSProperties = {
  [K in keyof Properties<string>]?: Extract<Properties<string>[K], string>;
};

type PseudoState = (typeof pseudoSelectors)[number];
type Breakpoint = keyof typeof mediaQueries;

// The style object that css(), cssOverrides, and the element styles accept.
// Default-state styles are top-level keys. `:` keys come from the pseudo-selector list and `@` keys
// from the theme's media queries.
export type StyleObject = CSSProperties & {
  [K in PseudoState | Breakpoint]?: CSSProperties;
};

// A global style rule. Keys that contain "&" are nested selectors resolved against the parent selector.
export type GlobalStyle = CSSProperties & {
  [selector: `${string}&${string}`]: GlobalStyle;
};

// Global styles keyed by CSS selector.
export type GlobalStyles = Record<string, GlobalStyle>;

// A keyframe stop: "from", "to", a percentage such as "50%", or a list such as "0%, 100%".
type KeyframeStop = "from" | "to" | `${number}%`;

// Keyframes keyed by animation name, then by stop.
export type Keyframes = Record<string, {
  [K in KeyframeStop | `${KeyframeStop}, ${string}`]?: CSSProperties;
}>;

// The values of the Button and Input width prop. widthStyles in elements.styles.ts has a style for each one.
export type Width = "auto" | "100%" | "fit-content";

// The class string that css() returns. A plain string is not assignable to it.
export type ClassNames = string & { readonly __brand: "ClassNames" };

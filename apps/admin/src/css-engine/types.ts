import type { AdvancedPseudos, Properties, SimplePseudos } from "csstype";
import type { mediaQueries } from "./theme";

// Standard CSS properties with camelCase keys. Values are strings only, so numbers such as
// `fontWeight: 600` and objects such as `theme.borders` fail the typecheck.
export type CSSProperties = {
  [K in keyof Properties<string>]?: Extract<Properties<string>[K], string>;
};

type Breakpoint = keyof typeof mediaQueries;

// csstype names most pseudo-classes that take an argument without their parentheses, such as ":nth-child", and a
// few with empty ones, such as ":matches()". Either way the key is the name followed by an argument in parentheses.
type PseudoName<P> = P extends `${infer Name}()` ? Name : P;
type FunctionalPseudo = `${PseudoName<AdvancedPseudos>}(${string})`;

type PseudoElement = Extract<SimplePseudos, `::${string}`>;
type PseudoClass = Exclude<SimplePseudos, `::${string}`>;
// A pseudo-class followed by a pseudo-element, such as ":checked::before" or ":not(:disabled)::after".
// CSS only allows a pseudo-element at the end of a selector, so the pseudo-class comes first.
type CompoundPseudo = `${PseudoClass | FunctionalPseudo}${PseudoElement}`;

// The style object that css(), cssOverrides, and the element styles accept.
// Default-state styles are top-level keys. `:` keys are standard pseudo-classes and pseudo-elements, such as
// ":last-child", "::before", ":nth-child(2n + 1)", and ":checked::before". `@` keys come from the theme's media queries.
export type StyleObject = CSSProperties & {
  [K in SimplePseudos | FunctionalPseudo | CompoundPseudo | Breakpoint]?: CSSProperties;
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

// The values of the Button and TextInput width prop. widthStyles in elements.styles.ts has a style for each one.
export type Width = "auto" | "100%" | "fit-content";

// The class string that css() returns. A plain string is not assignable to it.
export type ClassNames = string & { readonly __brand: "ClassNames" };

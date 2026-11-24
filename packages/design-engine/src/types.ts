import type { AdvancedPseudos, AtRule, Properties, SimplePseudos } from "csstype";

// Standard CSS properties with camelCase keys. Values are strings only, so numbers such as
// `fontWeight: 600` and objects such as `theme.borders` fail the typecheck.
export type CSSProperties = {
  [K in keyof Properties<string>]?: Extract<Properties<string>[K], string>;
};

// The "@" keys a theme's atRuleAliases allow. A theme typed only as Record<string, string> allows any "@" key.
type AtRuleAlias<Theme> = Theme extends { atRuleAliases: infer Aliases }
  ? string extends keyof Aliases ? `@${string}` : Extract<keyof Aliases, string>
  : `@${string}`;

// csstype names most pseudo-classes that take an argument without their parentheses, such as ":nth-child", and a
// few with empty ones, such as ":matches()". Either way the key is the name followed by an argument in parentheses.
type PseudoName<P> = P extends `${infer Name}()` ? Name : P;
type FunctionalPseudo = `${PseudoName<AdvancedPseudos>}(${string})`;

type PseudoElement = Extract<SimplePseudos, `::${string}`>;
type PseudoClass = Exclude<SimplePseudos, `::${string}`>;
// A pseudo-class followed by a pseudo-element, such as ":checked::before" or ":not(:disabled)::after".
// CSS only allows a pseudo-element at the end of a selector, so the pseudo-class comes first.
type CompoundPseudo = `${PseudoClass | FunctionalPseudo}${PseudoElement}`;

// The style object that css(), cssOverrides, and the element styles accept, for an app's theme.
// Default-state styles are top-level keys. `:` keys are standard pseudo-classes and pseudo-elements, such as
// ":last-child", "::before", ":nth-child(2n + 1)", and ":checked::before". `@` keys are the aliases in
// the theme's atRuleAliases, and their values hold only CSS properties, so one alias can't nest inside another.
// An app's barrel exports `StyleObject = StyleObjectFor<typeof theme>`.
export type StyleObjectFor<Theme> = CSSProperties & {
  [K in SimplePseudos | FunctionalPseudo | CompoundPseudo | AtRuleAlias<Theme>]?: CSSProperties;
};

// A style object for any theme. The build uses it, because it reads styles from every app.
export type StyleObject = StyleObjectFor<unknown>;

// A base style rule. Keys that contain "&" are nested selectors resolved against the parent selector.
export type BaseStyle = CSSProperties & {
  [selector: `${string}&${string}`]: BaseStyle;
};

// Base styles keyed by CSS selector.
export type BaseStyles = Record<string, BaseStyle>;

// A keyframe stop: "from", "to", a percentage such as "50%", or a list such as "0%, 100%".
type KeyframeStop = "from" | "to" | `${number}%`;

// Keyframes keyed by animation name, then by stop.
export type Keyframes = Record<string, {
  [K in KeyframeStop | `${KeyframeStop}, ${string}`]?: CSSProperties;
}>;

// The descriptors of an @font-face rule, for theme.fontFaces.
export type FontFace = AtRule.FontFace;

// The class string that css() returns. A plain string is not assignable to it.
export type ClassNames = string & { readonly __brand: "ClassNames" };

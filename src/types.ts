import type { AdvancedPseudos, AtRule, Properties, SimplePseudos } from "csstype";
import type { FirstThatWorks } from "./first-that-works.ts";

// Standard CSS properties with camelCase keys. Values are strings, or a firstThatWorks() value for fallbacks, so
// numbers such as `fontWeight: 600`, arrays and objects such as `theme.borders` fail the typecheck.
export type CSSProperties = {
  [K in keyof Properties<string>]?: Extract<Properties<string>[K], string> | FirstThatWorks;
};

// The "@" keys a theme's atRuleAliases allow. A theme typed only as Record<string, string> allows any "@" key.
type AtRuleAlias<Theme> = Theme extends { atRuleAliases: infer Aliases }
  ? string extends keyof Aliases ? `@${string}` : Extract<keyof Aliases, string>
  : `@${string}`;

// csstype names most pseudo-classes that take an argument without their parentheses, such as ":nth-child", and a
// few with empty ones, such as ":matches()". Either way the key is the name followed by an argument in parentheses.
type PseudoName<P> = P extends `${infer Name}()` ? Name : P;
type FunctionalPseudo = `${PseudoName<AdvancedPseudos>}(${string})`;

// The old single-colon spellings of pseudo-elements. The build refuses them, so they aren't offered.
type LegacyPseudo = ":before" | ":after" | ":first-line" | ":first-letter";

// The condition keys an editor offers: "&" followed by a standard pseudo-class or pseudo-element, such as "&:hover",
// "&::before", or "&:nth-child(2n + 1)".
export type PseudoKey = `&${Exclude<SimplePseudos, LegacyPseudo>}` | `&${FunctionalPseudo}`;

// The style object that css(), cssOverrides, and the element styles accept, for an app's theme.
// Default-state styles are top-level keys. A condition key is either a nested selector, where "&" stands for the
// element's class, such as "&:hover", "&:checked::before", or "& > li", or an "@" alias from the theme's
// atRuleAliases. Its value is another style object, so conditions nest at any depth, aliases included, such as
// { "@md": { "@reducedMotion": ... } }. A bare pseudo key, such as ":hover", fails the typecheck.
// An app's barrel exports `StyleObject = StyleObjectFor<typeof theme>`.
export type StyleObjectFor<Theme> = CSSProperties & {
  [K in PseudoKey | AtRuleAlias<Theme>]?: StyleObjectFor<Theme>;
} & {
  // Any other selector with "&", such as "&:hover::before" or "label:hover &". This is a mapped type, not an index
  // signature: TypeScript 5.9 drops an index signature in a generic, recursive intersection, so a key nested two
  // levels deep, such as { "&:hover": { "&::before": ... } }, would fail the excess-property check.
  [K in `${string}&${string}`]?: StyleObjectFor<Theme>;
} & {
  // A custom property, such as "--childColor", whose value is a string. It keeps its case in the stylesheet, so a child
  // can read it with var(--childColor). This is its own mapped type, like the "&" pattern above, so it doesn't merge
  // with the PseudoKey literals and hide them from the editor.
  [K in `--${string}`]?: string;
};

// A style object for any theme. The build uses it, because it reads styles from every app.
export type StyleObject = StyleObjectFor<unknown>;

// A base style rule. Keys that contain "&" are nested selectors resolved against the parent selector. A "--" key sets a
// custom property with a string value, such as ":root": { "--headerHeight": "64px" }, and keeps its case, as in a style.
// An "@" key is an atRuleAliases key, such as "@reducedMotion": { … }. The build checks that the alias exists.
export type BaseStyle = CSSProperties & {
  [selector: `${string}&${string}`]: BaseStyle;
} & {
  [K in `@${string}`]?: BaseStyle;
} & {
  [K in `--${string}`]?: string;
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

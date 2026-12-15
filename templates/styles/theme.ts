import { colorVariables, serializeBoxShadow } from "@thega/design-engine";
import type { CSSProperties, FontFace, Keyframes } from "@thega/design-engine";


// The raw colors. Only the color modes below use them. Components and style modules use theme.colors instead.
export const palette = {
  // Color values taken from https://tailwindcolor.com/.
  // You can convert hex, rgb, and other color value to oklch at https://oklch.com/.
  slate: {
    50:  "oklch(0.984 0.003 247.858)",
    100: "oklch(0.968 0.007 247.896)",
    200: "oklch(0.929 0.013 255.508)",
    300: "oklch(0.869 0.022 252.894)",
    400: "oklch(0.704 0.04 256.788)",
    500: "oklch(0.554 0.046 257.417)",
    600: "oklch(0.446 0.043 257.281)",
    700: "oklch(0.372 0.044 257.287)",
    800: "oklch(0.279 0.041 260.031)",
    900: "oklch(0.208 0.042 265.755)",
    950: "oklch(0.129 0.042 264.695)",
  },
  zinc: {
    50:  "oklch(0.985 0 0)",
    100: "oklch(0.967 0.001 286.375)",
    200: "oklch(0.92 0.004 286.32)",
    300: "oklch(0.871 0.006 286.286)",
    400: "oklch(0.705 0.015 286.067)",
    500: "oklch(0.552 0.016 285.938)",
    600: "oklch(0.442 0.017 285.786)",
    700: "oklch(0.37 0.013 285.805)",
    800: "oklch(0.274 0.006 286.033)",
    900: "oklch(0.21 0.006 285.885)",
    950: "oklch(0.141 0.005 285.823)",
  },
  green: {
    700: "oklch(0.527 0.154 150.069)",
  },
  black: "oklch(0.3703 0.0119 285.81)",
  white: "oklch(0.9674 0.0013 286.37)",
};

// The color tokens and their light mode values. Each token's name says what the color is for, and the builder
// writes each one as a CSS variable on :root.
// A fill color and the text color that goes on it share a prefix, such as primaryFillColor and primaryTextColor.
// The dark mode below has the same keys.
export const light = {
  // primaryFillColor: palette.black,
  primaryFillColor: palette.zinc[950],
  primaryTextColor: palette.white,
  primaryFillColorHovered: palette.zinc[800],
  secondaryFillColor: palette.white,
  secondaryTextColor: palette.black,
  secondaryFillColorHovered: palette.zinc[200],
  tertiaryFillColor: palette.zinc[300],
  tertiaryTextColor: palette.zinc[700],
  tertiaryFillColorHovered: palette.zinc[400],
  // successFillColor: palette.green[700],
  canvasBackgroundColor: palette.zinc[200],
  surfaceBackgroundColor: palette.white,
  surfaceWrapperBorderColor: palette.zinc[200],
  surfaceInternalBorderColor: palette.zinc[300],
  textColor: palette.zinc[800],
  headingColor: palette.zinc[950],
  mutedTextColor: palette.zinc[500],
  fieldBackgroundColor: palette.zinc[200],
  fieldBorderColor: palette.zinc[300],
  fieldOutlineColor: palette.zinc[700],
  fieldTextColor: palette.zinc[900],
  placeholderColor: palette.zinc[500],
  disabledBackgroundColor: palette.zinc[300],
  disabledBorderColor: palette.zinc[300],
  disabledTextColor: palette.zinc[400],
  scrollbarThumbColor: palette.zinc[400],
  // The hover thumb mixes toward the CSS white keyword, not palette.white, so it keeps its color from before tokens.
  scrollbarThumbHoverColor: `color-mix(in srgb, ${palette.zinc[400]}, white 20%)`,
  
};

// The dark mode value of each color token. It is typed `typeof light`, so a token without a dark value fails the
// typecheck. It is not an inversion of light mode. The canvas is dark gray rather than black, surfaces are
// lighter than the canvas so raised parts stand out, the fills use lighter shades, and the text is off-white.
// Body text meets 4.5:1 contrast and the scrollbar thumb meets 3:1 against the background it sits on.
export const dark: typeof light = {
  primaryFillColor: palette.white,
  primaryTextColor: palette.zinc[900],
  primaryFillColorHovered: palette.zinc[200],
  secondaryFillColor: palette.zinc[700],
  secondaryTextColor: palette.zinc[50],
  secondaryFillColorHovered: palette.zinc[600],
  tertiaryFillColor: palette.zinc[200],
  tertiaryTextColor: palette.zinc[950],
  tertiaryFillColorHovered: palette.zinc[300],
  canvasBackgroundColor: palette.zinc[900],
  surfaceBackgroundColor: palette.zinc[800],
  surfaceWrapperBorderColor: palette.zinc[700],
  surfaceInternalBorderColor: palette.zinc[600],
  textColor: palette.zinc[200],
  headingColor: palette.zinc[50],
  mutedTextColor: palette.zinc[400],
  fieldBackgroundColor: palette.zinc[900],
  fieldBorderColor: palette.zinc[700],
  fieldOutlineColor: palette.zinc[600],
  fieldTextColor: palette.zinc[100],
  placeholderColor: palette.zinc[400],
  disabledBackgroundColor: palette.zinc[700],
  disabledBorderColor: palette.zinc[700],
  disabledTextColor: palette.zinc[500],
  scrollbarThumbColor: palette.zinc[600],
  scrollbarThumbHoverColor: `color-mix(in srgb, ${palette.zinc[600]}, white 20%)`,
};

// Each color token as its CSS variable, such as `colors.textColor` → "var(--colors-textColor)".
const colors = colorVariables(light);

// The raw value of each color token by mode. It is not in `theme`, so components and style modules can't read a
// raw color through it. vite-plugin.ts passes it to the builder.
export const colorModes = { light, dark };

// This theme uses an 8px baseline grid system in most places, but also uses a 4px variant along with a few 2px sizes.
const gridSystemSizes = {
  0:   "0rem",     // 0px
  0.5: "0.125rem", // 2px
  1:   "0.25rem",  // 4px
  1.5: "0.375rem", // 6px
  2:   "0.5rem",   // 8px
  2.5: "0.625rem", // 10px
  3:   "0.75rem",  // 12px
  3.5: "0.875rem", // 14px
  4:   "1rem",     // 16px
  4.5: "1.125rem",
  5:   "1.25rem",
  5.5: "1.375rem",
  6:   "1.5rem",
  6.5: "1.625rem",
  7:   "1.75rem",
  7.5: "1.875rem",
  8:   "2rem",
  8.5: "2.125rem",
  9:   "2.25rem",
  9.5: "2.375rem",
  10:  "2.5rem",
  11:  "2.75rem",
  12:  "3rem",
  13:  "3.25rem",
  14:  "3.5rem",
  15:  "3.75rem",
  16:  "4rem",
  17:  "4.25rem",
  18:  "4.5rem",
  19:  "4.75rem",
  20:  "5rem",
  21:  "5.25rem",
  22:  "5.5rem",
  23:  "5.75rem",
  24:  "6rem",
  25:  "6.25rem",
};

const semanticSizes = {
  // 1rem (or 16px) is used in a lot of places, so `base` is an alias for that value.
  base: gridSystemSizes[4],
  // The base font size should be based on a pixel value, not a rem value.
  baseFontSize: "16px",
};

const sizes = {
  ...gridSystemSizes,
  ...semanticSizes,
};

const borderParts = {
  borderWidth: "1px",
  borderStyle: "solid",
  borderRadius: "5px",
} satisfies CSSProperties;

const borderDefaults = `${borderParts.borderWidth} ${borderParts.borderStyle}`;

const borders = {
  surfaceWrapperBorder: `${borderDefaults} ${colors.surfaceWrapperBorderColor}`,
  surfaceInternalBorder: `${borderDefaults} ${colors.surfaceInternalBorderColor}`,
  fieldBorder: `${borderDefaults} ${colors.fieldBorderColor}`,
  primaryBorder: `${borderDefaults} ${colors.primaryFillColor}`,
  secondaryBorder: `${borderDefaults} ${colors.secondaryFillColor}`,
  tertiaryBorder: `${borderDefaults} ${colors.tertiaryFillColor}`,
  ...borderParts,
};

const outlineParts = {
  outlineWidth: "1px",
  outlineStyle: "solid",
  outlineOffset: "3px",
} satisfies CSSProperties;

const outlineDefaults = `${outlineParts.outlineWidth} ${outlineParts.outlineStyle}`;

const outlines = {
  fieldOutline: `${outlineDefaults} ${colors.canvasBackgroundColor}`,
  primaryOutline: `${outlineDefaults} ${colors.primaryFillColor}`,
  secondaryOutline: `${outlineDefaults} ${colors.secondaryFillColor}`,
  tertiaryOutline: `${outlineDefaults} ${colors.tertiaryFillColor}`,
  ...outlineParts,
};

// The descriptors that Inter's latin and latin-ext files share. The files come from the Fontsource package,
// which stays installed only as their source. Vite resolves the package path inside url() and copies each
// file into the build with a hashed name.
const inter = {
  fontFamily: "Inter Variable",
  fontStyle: "normal",
  fontWeight: "100 900",
  fontDisplay: "swap",
} satisfies FontFace;

// Each entry becomes an @font-face rule. The unicodeRange values are copied from the package's index.css, so
// the browser downloads a file only when the page uses its characters.
const fontFaces: FontFace[] = [
  {
    ...inter,
    src: "url(@fontsource-variable/inter/files/inter-latin-wght-normal.woff2) format('woff2-variations')",
    unicodeRange: "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD",
  },
  {
    ...inter,
    src: "url(@fontsource-variable/inter/files/inter-latin-ext-wght-normal.woff2) format('woff2-variations')",
    unicodeRange: "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF",
  },
];

// Each stack starts with a fontFaces name or a generic family, or the build fails. There is no monospace stack,
// so <pre> and <code> use the browser's monospace font. To add one, declare its files in fontFaces and add a
// monospace stack that starts with its family name.
type FontFamilies = {
  heading: string;
  body: string;
  monospace?: string;
};

const fontFamilies: FontFamilies = {
  heading: `'${inter.fontFamily}', sans-serif`,
  body: `'${inter.fontFamily}', sans-serif`,
};

// You can set each boxShadow to a boxShadow string or pass an array of boxShadow objects to the serializeBoxShadow function.
// If you want to use the object syntax along with a single-layer boxShadow style, then you can set a single object inside the array.
// A style that uses one of these values gets the token name in its class, such as "boxShadow_boxShadows-surface". That
// holds for a hand-written copy of the value too, whatever its spacing.
const boxShadows = {
  // This is the string version of the `button` boxShadow:
  // button: "0 0 0 0 rgba(0, 0, 0, 0), 0 0 0 0 rgba(0, 0, 0, 0), 0 1px 2px 0 rgba(0, 0, 0, 0.12), 0 0 0 1px rgba(0, 0, 0, 0.08)",
  button: serializeBoxShadow([
    { hOffset: 0, vOffset: 0, blur: 0, spread: 0, color: "rgba(0, 0, 0, 0)" },
    { hOffset: 0, vOffset: 0, blur: 0, spread: 0, color: "rgba(0, 0, 0, 0)" },
    { hOffset: 0, vOffset: 1, blur: 2, spread: 0, color: "rgba(0, 0, 0, 0.12)" },
    { hOffset: 0, vOffset: 0, blur: 0, spread: 1, color: "rgba(0, 0, 0, 0.08)" },
  ]),
  surface: serializeBoxShadow([
    { hOffset: 0, vOffset: 0, blur: 0,  spread:  0, color: "rgba(0, 0, 0, 0)" },
    { hOffset: 0, vOffset: 0, blur: 0,  spread:  0, color: "rgba(0, 0, 0, 0)" },
    { hOffset: 0, vOffset: 0, blur: 0,  spread:  1, color: "rgba(0, 0, 0, 0.08)" },
    { hOffset: 0, vOffset: 1, blur: 2,  spread: -1, color: "rgba(0, 0, 0, 0.08)" },
    { hOffset: 0, vOffset: 2, blur: 8,  spread:  0, color: "rgba(0, 0, 0, 0.1)" },
  ]),
  surfaceInset: serializeBoxShadow([
    { inset: true, hOffset: 0, vOffset: 0, blur: 0,  spread:  0, color: "rgba(0, 0, 0, 0)" },
    { inset: true, hOffset: 0, vOffset: 0, blur: 0,  spread:  0, color: "rgba(0, 0, 0, 0)" },
    { inset: true, hOffset: 0, vOffset: 0, blur: 0,  spread:  1, color: "rgba(0, 0, 0, 0.08)" },
    { inset: true, hOffset: 0, vOffset: 1, blur: 2,  spread: -1, color: "rgba(0, 0, 0, 0.08)" },
    { inset: true, hOffset: 0, vOffset: 2, blur: 8,  spread:  0, color: "rgba(0, 0, 0, 0.1)" },
  ]),
  popup: serializeBoxShadow([
    { hOffset: 0, vOffset: 0, blur:  0, spread: 0, color: "rgba(0, 0, 0, 0)" },
    { hOffset: 0, vOffset: 0, blur:  0, spread: 0, color: "rgba(0, 0, 0, 0)" },
    { hOffset: 0, vOffset: 0, blur:  0, spread: 1, color: "rgba(0, 0, 0, 0.08)" },
    { hOffset: 0, vOffset: 4, blur:  8, spread: 0, color: "rgba(0, 0, 0, 0.08)" },
    { hOffset: 0, vOffset: 8, blur: 16, spread: 0, color: "rgba(0, 0, 0, 0.08)" },
  ]),
};

// The breakpoint widths. The breakpoint aliases in atRuleAliases are built from them, and a style can use one as a
// width, such as `maxWidth: breakpoints.lg`.
const breakpoints = {
  sm: "640px",
  md: "768px",
  lg: "1024px",
  xl: "1280px",
  xxl: "1536px",
};

// The "@" keys a style can use, each mapped to a full @media, @container, @supports, or @starting-style rule. Rules
// come out in this order, so a later alias wins over an earlier one for the same property. Width aliases go from
// narrowest to widest in one unit. See "Editing `atRuleAliases`" in the Design Engine README.
export const atRuleAliases = {
  // Breakpoints
  "@sm": `@media (width >= ${breakpoints.sm})`,
  "@md": `@media (width >= ${breakpoints.md})`,
  "@lg": `@media (width >= ${breakpoints.lg})`,
  "@xl": `@media (width >= ${breakpoints.xl})`,
  "@xxl": `@media (width >= ${breakpoints.xxl})`,
  // Reduced Motion
  "@reducedMotion": "@media (prefers-reduced-motion: reduce)",
  // Containers
  "@containerSm": "@container (width >= 400px)",
  // Supports
  "@supportGrid": "@supports (display: grid)",
  // Starting values for an enter transition. Its rules come after every other rule and always win, wherever it is in
  // this list. It needs a transition on the same element.
  "@starting": "@starting-style",
};

const transitions = {
  // Scales the checkbox mark and the radio button dot in and out.
  transform: "transform 120ms ease-in-out",
};

const keyframes = {
  "logo-spin": {
    from: { transform: "rotate(0deg)" },
    to: { transform: "rotate(360deg)" },
  },
  "loading-line": {
    to: { backgroundSize: "100% 3px" },
  },
  "modal-in": {
    from: { opacity: "0", transform: "scale(0.96)" },
  },
  "modal-out": {
    to: { opacity: "0", transform: "scale(0.96)" },
  },
  "backdrop-in": {
    from: { opacity: "0" },
  },
  "backdrop-out": {
    to: { opacity: "0" },
  },
} satisfies Keyframes;

const animations = {
  "logo-spin": "logo-spin infinite 20s linear",
  "modal-in": "modal-in 200ms ease-out",
  // `forwards` keeps the modal hidden after the animation ends, until `close()` hides the dialog.
  "modal-out": "modal-out 150ms ease-in forwards",
  "backdrop-in": "backdrop-in 200ms ease-out",
  "backdrop-out": "backdrop-out 150ms ease-in forwards",
};

const images = {
  heroImageSet: `image-set(
    url("@/assets/images/hero.avif") type("image/avif"),
    url("@/assets/images/hero.webp") type("image/webp"),
    url("@/assets/images/hero.jpg") type("image/jpeg")
  )`,
  // heroImageSetXs: `image-set(
  //   url("@/assets/images/hero-768x800.avif") type("image/avif"),
  //   url("@/assets/images/hero-768x800.webp") type("image/webp"),
  //   url("@/assets/images/hero-768x800.jpg") type("image/jpeg")
  // )`,
  // heroImageSetMd: `image-set(
  //   url("@/assets/images/hero-1080x1080.avif") type("image/avif"),
  //   url("@/assets/images/hero-1080x1080.webp") type("image/webp"),
  //   url("@/assets/images/hero-1080x1080.jpg") type("image/jpeg")
  // )`,
  // heroImageSetXl: `image-set(
  //   url("@/assets/images/hero-1920x1080.avif") type("image/avif"),
  //   url("@/assets/images/hero-1920x1080.webp") type("image/webp"),
  //   url("@/assets/images/hero-1920x1080.jpg") type("image/jpeg")
  // )`,
};

export const theme = {
  colors,
  sizes,
  breakpoints,
  borders,
  outlines,
  fontFaces,
  fontFamilies,
  boxShadows,
  atRuleAliases,
  transitions,
  keyframes,
  animations,
  images,
};

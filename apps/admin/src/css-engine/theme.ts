import { serializeBoxShadow } from "./utils";

// TODO:
// 1. I need to decide on the API that I want.
// 2. I will create a simple test version.
// 3. I will work on optimizing it with Claude Code. Look at my README comments about Panda for ideas on how to optimize this code.

const colorPalette = {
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
  green: {
    700: "oklch(0.527 0.154 150.069)",
  },
  black: "oklch(0.3703 0.0119 285.81)",
  white: "oklch(0.9674 0.0013 286.37)",
  transparent: "transparent",
};

const semanticColors = {
  primary: colorPalette.black,
  secondary: colorPalette.white,
  tertiary: colorPalette.slate[500],
  // success: colorPalette.green[700],
  // warning: colorPalette.yellow[400],
  // danger: colorPalette.red[700],
  // info: colorPalette.blue[700],
  canvas: {
    background: colorPalette.slate[100],
    trim: colorPalette.slate[200],
  },
  surface: colorPalette.white,
  text: colorPalette.slate[800],
};

export const colors = { ...colorPalette, ...semanticColors };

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

// These tokens are required in order for the atomic classes to be generated accurately.
const variousUnitSizes = {
  // PIXELS
  // These are commonly used values for styles that are NOT related to layout and don't need to be based on rem values:
  // Examples: borderWidth, outlineWidth, boxShadows
  "1px": "1px",
  "2px": "2px",
  "3px": "3px",
  "4px": "4px",
  "5px": "5px",
  // PERCENTAGES
  "100%": "100%",
  // VIEW SIZES
  // vw
  "100vw": "100vw",
  // vh
  "100vh": "100vh",
};

const semanticSizes = {
  // 1rem (or 16px) is used in a lot of places, so `base` is an alias for that value.
  base: gridSystemSizes[4],
  // The base font size should be based on a pixel value, not a rem value.
  baseFontSize: "16px",
};

export const sizes = {
  ...gridSystemSizes,
  ...variousUnitSizes,
  ...semanticSizes,
};

// Place these in alphabetical order.
const textualValues = {
  block: "block",
  inline: "inline",
  none: "none",
  solid: "solid",
};

const borderParts = {
  borderWidth: sizes["1px"],
  borderStyle: textualValues.solid,
  borderColor: colors.canvas.trim,
  borderRadius: sizes["5px"],
};

const borderDefaults = `${borderParts.borderWidth} ${borderParts.borderStyle}`;

const borders = {
  border: `${borderDefaults} ${borderParts.borderColor}`,
  borderPrimary: `${borderDefaults} ${colors.primary}`,
  borderSecondary: `${borderDefaults} ${colors.secondary}`,
  borderTertiary: `${borderDefaults} ${colors.tertiary}`,
  borderNone: textualValues.none,
  ...borderParts,
};

const outlineParts = {
  outlineWidth: sizes["1px"],
  outlineStyle: textualValues.solid,
  outlineColor: colors.canvas.trim,
  outlineOffset: sizes["2px"],
};

const outlineDefaults = `${outlineParts.outlineWidth} ${outlineParts.outlineStyle}`;

const outlines = {
  outline: `${outlineDefaults} ${outlineParts.outlineColor}`,
  outlinePrimary: `${outlineDefaults} ${colors.primary}`,
  outlineSecondary: `${outlineDefaults} ${colors.secondary}`,
  outlineTertiary: `${outlineDefaults} ${colors.tertiary}`,
  outlineNone: textualValues.none,
  ...outlineParts,
};

const fontFamily = {
  heading: "'Inter Variable', sans-serif",
  body: "'Inter Variable', sans-serif",
  monospace: "Courier Prime, monospace",
};

// You can set each boxShadow to a stringified boxShadow value or pass an array of boxShadow objects to the serializeBoxShadow function.
// box-shadow: none|h-offset v-offset blur spread color |inset|initial|inherit;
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
  popups: serializeBoxShadow([
    { hOffset: 0, vOffset: 0, blur:  0, spread: 0, color: "rgba(0, 0, 0, 0)" },
    { hOffset: 0, vOffset: 0, blur:  0, spread: 0, color: "rgba(0, 0, 0, 0)" },
    { hOffset: 0, vOffset: 0, blur:  0, spread: 1, color: "rgba(0, 0, 0, 0.08)" },
    { hOffset: 0, vOffset: 4, blur:  8, spread: 0, color: "rgba(0, 0, 0, 0.08)" },
    { hOffset: 0, vOffset: 8, blur: 16, spread: 0, color: "rgba(0, 0, 0, 0.08)" },
  ]),
};

export const mediaQueries = {
  "@xsMin": "0px",
  "@xsMax": "639px",
  "@smMin": "640px",
  "@smMax": "767px",
  "@mdMin": "768px",
  "@mdMax": "1023px",
  "@lgMin": "1024px",
  "@lgMax": "1279px",
  "@xlMin": "1280px",
  "@xlMax": "1535px",
  "@xxlMin": "1536px",
};

export const animations = {
  "logo-spin": "logo-spin infinite 20s linear",
};

export const keyframes = {
  "logo-spin": {
    from: { transform: "rotate(0deg)" },
    to: { transform: "rotate(360deg)" },
  },
  "loading-line": {
    to: { backgroundSize: "100% 3px" },
  },
};

export const theme = {
  colors,
  sizes,
  ...textualValues,
  ...borders,
  ...outlines,
  fontFamily,
  boxShadows,
  mediaQueries,
  animations,
  keyframes,
  fields,
};

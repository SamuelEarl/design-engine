import { theme } from "./theme";
import type { CSSProperties, StyleObject, Width } from "../types";

const { colors, sizes } = theme;


export const disabledStyles = {
  backgroundColor: colors.disabledBackgroundColor,
  color: colors.disabledTextColor,
  borderColor: colors.disabledBackgroundColor,
  pointerEvents: "none",
} satisfies CSSProperties;


export const fieldStyles = {
  backgroundColor: colors.canvasBackgroundColor,
  color: colors.fieldTextColor,
  // fields should have the same border width as buttons so they align properly with each other.
  border: theme.borders.fieldBorder,
  borderRadius: theme.borders.borderRadius,
  // The same focus outline as Checkbox and RadioButton. It has 0 width until the field has focus.
  outlineWidth: theme.sizes[0],
  outlineStyle: theme.outlines.outlineStyle,
  outlineColor: colors.primaryFillColor,
  outlineOffset: theme.outlines.outlineOffset,
  "::placeholder": { color: colors.placeholderColor },
  ":hover": {
    // outlineWidth: "1px",
    boxShadow: theme.boxShadows.surface,
  },
  // --------------------------------------------------------------------------------
  // NOTE:
  // `:focus` targets mouse users who click on interactive elements.
  // `:focus-visible` targets keyboard users who tab to interactive elements.
  // NOTE: For <input> and <textarea> elements, browsers treat :focus and :focus-visible almost identically because users always need to see where they are typing.
  // --------------------------------------------------------------------------------
  // For keyboard users who tab to interactive elements:
  // Change the backgroundColor to transparent and add an outline.
  ":focus-visible": {
    backgroundColor: "transparent",
    outlineWidth: theme.outlines.outlineWidth,
    boxShadow: theme.boxShadows.surface,
  },
  ":disabled": disabledStyles,
} satisfies StyleObject;


export const buttonSizes = {
  xs: {
    fontSize: sizes[3],
    paddingBlock: sizes[0],
    paddingInline: sizes[4],
    gap: sizes[3],
  },
  sm: {
    fontSize: sizes[4],
    paddingBlock: sizes[1],
    paddingInline: sizes[5],
    gap: sizes[4],
  },
  md: {
    fontSize: sizes[4],
    paddingBlock: sizes[2],
    paddingInline: sizes[6],
    gap: sizes[4],
  },
  lg: {
    fontSize: sizes[5],
    paddingBlock: sizes[3],
    paddingInline: sizes[7],
    gap: sizes[5],
  },
  xl: {
    fontSize: sizes[6],
    paddingBlock: sizes[4],
    paddingInline: sizes[8],
    gap: sizes[6],
  },
  xsIcon: {
    fontSize: sizes[3],
    padding: sizes[0],
  },
  smIcon: {
    fontSize: sizes[4],
    padding: sizes[1],
  },
  mdIcon: {
    fontSize: sizes[4],
    padding: sizes[2],
  },
  lgIcon: {
    fontSize: sizes[5],
    padding: sizes[3],
  },
  xlIcon: {
    fontSize: sizes[6],
    padding: sizes[4],
  },
} satisfies Record<string, StyleObject>;

export const fieldSizes = {
  xs: {
    fontSize: sizes[3],
    paddingBlock: sizes[0],
    paddingInline: sizes[1],
    gap: sizes[3],
  },
  sm: {
    fontSize: sizes[4],
    paddingBlock: sizes[1],
    paddingInline: sizes[2],
    gap: sizes[4],
  },
  md: {
    fontSize: sizes[4],
    paddingBlock: sizes[2],
    paddingInline: sizes[3],
    gap: sizes[4],
  },
  lg: {
    fontSize: sizes[5],
    paddingBlock: sizes[3],
    paddingInline: sizes[4],
    gap: sizes[5],
  },
  xl: {
    fontSize: sizes[6],
    paddingBlock: sizes[4],
    paddingInline: sizes[5],
    gap: sizes[6],
  },
} satisfies Record<string, StyleObject>;

export const widthStyles = {
  "auto": { width: "auto" },
  "100%": { width: "100%" },
  "fit-content": { width: "fit-content" },
} satisfies Record<Width, StyleObject>;

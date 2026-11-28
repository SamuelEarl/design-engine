import { theme } from "./theme";
import type { CSSProperties, StyleObjectFor } from "@thega/design-engine";

type StyleObject = StyleObjectFor<typeof theme>;

// The values of the Button and TextInput width prop. widthStyles below has a style for each one.
export type Width = "auto" | "100%" | "fit-content";

const { colors, sizes } = theme;


// Hides an element on screen but keeps it for screen readers.
export const visuallyHiddenStyles = {
  position: "absolute",
  width: "1px",
  height: "1px",
  padding: "0",
  margin: "-1px",
  overflow: "hidden",
  clip: "rect(0, 0, 0, 0)",
  whiteSpace: "nowrap",
  borderWidth: "0",
} satisfies CSSProperties;


export const disabledStyles = {
  backgroundColor: colors.disabledBackgroundColor,
  borderColor: colors.disabledBorderColor,
  color: colors.disabledTextColor,
  pointerEvents: "none",
} satisfies CSSProperties;


// The focus ring for controls that have no border or background of their own, such as a button that looks like text.
// Use it as the value of a "&:focus-visible" key, so only keyboard users see it.
export const focusVisibleStyles = {
  outline: theme.outlines.primaryOutline,
  outlineOffset: theme.outlines.outlineOffset,
  borderRadius: theme.borders.borderRadius,
} satisfies CSSProperties;


export const fieldStyles = {
  backgroundColor: colors.fieldBackgroundColor,
  color: colors.fieldTextColor,
  // fields should have the same border width as buttons so they align properly with each other.
  border: theme.borders.fieldBorder,
  borderRadius: theme.borders.borderRadius,
  // checkableStyles reads this focus outline too. It has 0 width until the field has focus.
  outlineWidth: theme.sizes[0],
  outlineStyle: theme.outlines.outlineStyle,
  outlineColor: colors.fieldOutlineColor,
  outlineOffset: theme.outlines.outlineOffset,
  "&::placeholder": { color: colors.placeholderColor },
  "&:hover": {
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
  "&:focus-visible": {
    backgroundColor: "transparent",
    outlineWidth: theme.outlines.outlineWidth,
    boxShadow: theme.boxShadows.surface,
  },
  "&:disabled": disabledStyles,
} satisfies StyleObject;

// The styles that Checkbox and RadioButton share. Each value reads fieldStyles, so the two components
// follow the field border, outline, and disabled styles. RadioButton overrides borderRadius.
export const checkableStyles = {
  backgroundColor: fieldStyles.backgroundColor,
  border: fieldStyles.border,
  borderRadius: fieldStyles.borderRadius,
  outlineWidth: fieldStyles.outlineWidth,
  outlineStyle: fieldStyles.outlineStyle,
  outlineColor: fieldStyles.outlineColor,
  outlineOffset: fieldStyles.outlineOffset,
  // Shows the shadow when the pointer is anywhere over the label, not only over the input.
  // `:where()` adds no specificity, so the `:disabled` rule still wins.
  "&:where(label:hover *)": { boxShadow: fieldStyles["&:hover"].boxShadow },
  // Only the outline width. The field's transparent background would hide a checked box's fill.
  "&:focus-visible": { outlineWidth: fieldStyles["&:focus-visible"].outlineWidth },
  "&:disabled": { ...fieldStyles["&:disabled"], boxShadow: "none" },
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

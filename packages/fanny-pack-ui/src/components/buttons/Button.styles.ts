import { theme, elementStyles, type CSSProperties, type StyleObject } from "@/design-engine";

const { colors } = theme;

export const btnBaseStyles = {
  position: "relative",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  fontWeight: "normal",
  borderRadius: theme.borders.borderRadius,
  borderWidth: theme.borders.borderWidth,
  borderStyle: theme.borders.borderStyle,
  boxShadow: theme.boxShadows.button,
  outlineWidth: theme.outlines.outlineWidth,
  outlineStyle: theme.outlines.outlineStyle,
  outlineColor: "transparent",
  outlineOffset: theme.outlines.outlineOffset,
  cursor: "pointer",
  transition: "outline-color 150ms ease",
  // Reduced-motion users get the outline color at once, without the fade.
  "@reducedMotion": { transition: "none" },
  // "&:hover": { outlineWidth: canvas.outline.width },
  // "&:focus-visible": { outlineWidth: canvas.outline.width },
  "&:disabled": elementStyles.disabledStyles,
} satisfies StyleObject;

export const btnVariantStyles = {
  primary: {
    backgroundColor: colors.primaryFillColor,
    borderColor: colors.primaryFillColor,
    color: colors.primaryTextColor,
    "&:hover": {
      backgroundColor: colors.primaryFillColorHovered,
      boxShadow: theme.boxShadows.surface,
    },
    "&:active": {
      backgroundColor: colors.primaryFillColorHovered,
      boxShadow: theme.boxShadows.surface,
    },
    "&:focus-visible": {
      outlineColor: colors.primaryFillColor,
      boxShadow: theme.boxShadows.surface,
    },
  },
  secondary: {
    backgroundColor: colors.secondaryFillColor,
    borderColor: colors.secondaryFillColor,
    color: colors.secondaryTextColor,
    "&:hover": {
      backgroundColor: colors.secondaryFillColorHovered,
      boxShadow: theme.boxShadows.surface,
    },
    "&:active": {
      backgroundColor: colors.secondaryFillColorHovered,
      boxShadow: theme.boxShadows.surface,
    },
    "&:focus-visible": {
      outlineColor: colors.secondaryTextColor,
      boxShadow: theme.boxShadows.surface,
    },
  },
  tertiary: {
    backgroundColor: colors.tertiaryFillColor,
    borderColor: colors.tertiaryFillColor,
    color: colors.tertiaryTextColor,
    "&:hover": {
      backgroundColor: colors.tertiaryFillColorHovered,
      boxShadow: theme.boxShadows.surface,
    },
    "&:active": {
      backgroundColor: colors.tertiaryFillColorHovered,
      boxShadow: theme.boxShadows.surface,
    },
    "&:focus-visible": {
      outlineColor: colors.secondaryTextColor,
      boxShadow: theme.boxShadows.surface,
    },
  },
} satisfies Record<string, StyleObject>;

export const hollowBtnStyles = {
  primary: { backgroundColor: "transparent", color: colors.primaryFillColor },
  secondary: { backgroundColor: "transparent", color: colors.secondaryFillColor },
  tertiary: { backgroundColor: "transparent", color: colors.tertiaryFillColor },
} satisfies Record<string, CSSProperties>;

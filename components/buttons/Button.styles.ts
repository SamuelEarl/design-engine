import { theme, elementStyles, type StyleObject } from "@/design-engine";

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
  outlineWidth: theme.outlines.outlineWidth,
  outlineStyle: theme.outlines.outlineStyle,
  outlineColor: colors.transparent,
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
      color: colors.primaryTextColorHovered,
      // boxShadow: theme.boxShadows.surface,
    },
    "&:active": {
      backgroundColor: colors.primaryFillColorHovered,
      color: colors.primaryTextColorHovered,
      // boxShadow: theme.boxShadows.surface,
    },
    "&:focus-visible": {
      backgroundColor: colors.primaryFillColorHovered,
      color: colors.primaryTextColorHovered,
      // boxShadow: theme.boxShadows.surface,
    },
  },
  secondary: {
    backgroundColor: colors.secondaryFillColor,
    borderColor: colors.secondaryFillColor,
    color: colors.secondaryTextColor,
    boxShadow: theme.boxShadows.button,
    "&:hover, &:active, &:focus-visible": {
      backgroundColor: colors.secondaryFillColorHovered,
      borderColor: colors.secondaryTextColor,
      color: colors.secondaryTextColorHovered,
    },
  },
  tertiary: {
    backgroundColor: colors.tertiaryFillColor,
    borderColor: colors.tertiaryFillColor,
    color: colors.tertiaryTextColor,
    "&:hover, &:active, &:focus-visible": {
      backgroundColor: colors.transparent,
      color: colors.tertiaryTextColorHovered,
      // boxShadow: theme.boxShadows.surface,
    },
  },
} satisfies Record<string, StyleObject>;

export const hollowBtnStyles = {
  primary: { 
    backgroundColor: colors.primaryTextColor,
    color: colors.primaryFillColor,
    "&:hover": {
      backgroundColor: colors.primaryTextColorHovered,
      color: colors.primaryFillColorHovered,
    },
    "&:active": {
      backgroundColor: colors.primaryFillColorHovered,
      color: colors.primaryTextColor,
    },
    "&:focus-visible": {
      backgroundColor: colors.primaryFillColorHovered,
      color: colors.primaryTextColor,
    },
  },
  secondary: { 
    backgroundColor: colors.secondaryTextColor,
    borderColor: colors.secondaryFillColor,
    color: colors.secondaryFillColor,
    "&:hover, &:active, &:focus-visible": {
      backgroundColor: colors.secondaryTextColorHovered,
      borderColor: colors.secondaryFillColor,
      color: colors.secondaryFillColorHovered,
    },
  },
  tertiary: {
    backgroundColor: colors.transparent,
    color: colors.tertiaryFillColor,
    "&:hover, &:active, &:focus-visible": {
      backgroundColor: colors.tertiaryFillColor,
      color: colors.tertiaryTextColor,
    },
  },
} satisfies Record<string, StyleObject>;

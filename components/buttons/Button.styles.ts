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
  primary: { 
    backgroundColor: "transparent",
    color: colors.primaryFillColor,
    "&:hover": {
      backgroundColor: colors.primaryFillColorHovered,
      color: colors.primaryTextColor,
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
    backgroundColor: "transparent",
    color: colors.secondaryFillColor,
    "&:hover": {
      backgroundColor: colors.secondaryFillColorHovered,
      color: colors.secondaryTextColor,
    },
    "&:active": {
      backgroundColor: colors.secondaryFillColorHovered,
      color: colors.secondaryTextColor,
    },
    "&:focus-visible": {
      backgroundColor: colors.secondaryFillColorHovered,
      color: colors.secondaryTextColor,
    },
  },
  tertiary: {
    backgroundColor: "transparent",
    color: colors.tertiaryFillColor,
    "&:hover": {
      backgroundColor: colors.tertiaryFillColorHovered,
      color: colors.tertiaryTextColor,
    },
    "&:active": {
      backgroundColor: colors.tertiaryFillColorHovered,
      color: colors.tertiaryTextColor,
    },
    "&:focus-visible": {
      backgroundColor: colors.tertiaryFillColorHovered,
      color: colors.tertiaryTextColor,
    },
  },
} satisfies Record<string, StyleObject>;

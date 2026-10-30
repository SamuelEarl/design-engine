import { omit } from "solid-js";
import type { ComponentProps } from "@solidjs/web";
import { css, theme, elementStyles, type CSSProperties, type StyleObject } from "@/css-engine";
import type { Width } from "@/components/types";

const { colors } = theme;

// TODO: All of the button styles should probably be defined inside the button component and they can be exported from there and used in the Link component also (for the useBtnStyles prop).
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
  // ":hover": { outlineWidth: canvas.outline.width },
  // ":focus-visible": { outlineWidth: canvas.outline.width },
  ":disabled": elementStyles.disabledStyles,
} satisfies StyleObject;

export const btnStyles = {
  primary: {
    backgroundColor: colors.primaryFillColor,
    color: colors.primaryTextColor,
    borderColor: colors.primaryFillColor,
    ":hover": {
      backgroundColor: colors.primaryFillColorHovered,
      boxShadow: theme.boxShadows.surface,
    },
    ":active": {
      backgroundColor: colors.primaryFillColorHovered,
      boxShadow: theme.boxShadows.surface,
    },
    ":focus-visible": {
      outlineColor: colors.primaryFillColor,
      boxShadow: theme.boxShadows.surface,
    },
  },
  secondary: {
    backgroundColor: colors.secondaryFillColor,
    color: colors.secondaryTextColor,
    borderColor: colors.secondaryFillColor,
    ":hover": {
      backgroundColor: colors.secondaryFillColorHovered,
      boxShadow: theme.boxShadows.surface,
    },
    ":active": {
      backgroundColor: colors.secondaryFillColorHovered,
      boxShadow: theme.boxShadows.surface,
    },
    ":focus-visible": {
      outlineColor: colors.secondaryTextColor,
      boxShadow: theme.boxShadows.surface,
    },
  },
  tertiary: {
    backgroundColor: colors.tertiaryFillColor,
    color: colors.tertiaryTextColor,
    borderColor: colors.tertiaryFillColor,
    ":hover": {
      backgroundColor: colors.tertiaryFillColorHovered,
      boxShadow: theme.boxShadows.surface,
    },
    ":active": {
      backgroundColor: colors.tertiaryFillColorHovered,
      boxShadow: theme.boxShadows.surface,
    },
    ":focus-visible": {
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

const loadingStyles = {
  ":disabled": {
    background: "linear-gradient(currentColor 0 0) 0 100%/0% 3px no-repeat",
    animation: "loading-line 2s linear infinite",
  },
} satisfies StyleObject;

type ButtonProps = Omit<ComponentProps<"button">, "class"> & {
  variant: keyof typeof btnStyles;
  size?: keyof typeof elementStyles.buttonSizes;
  hollow?: boolean;
  width?: Width;
  isLoading?: boolean;
  cssOverrides?: StyleObject;
};

export function Button(props: ButtonProps) {
  const rest = omit(props, "variant", "size", "hollow", "width", "isLoading", "cssOverrides");

  return (
    <button
      {...rest}
      // `props.isLoading = true` always implies a disabled state.
      // So when `props.isLoading` is true, then both the disabled styles and the 
      // loadingStyles (which are additional disabled styles) will be applied.
      disabled={props.isLoading || props.disabled}
      class={css(
        btnBaseStyles,
        btnStyles[props.variant],
        props.hollow && hollowBtnStyles[props.variant],
        elementStyles.buttonSizes[props.size ?? "md"],
        props.width && elementStyles.widthStyles[props.width],
        props.isLoading && loadingStyles,
        // Last, so a parent's override always wins.
        props.cssOverrides,
      )}
    />
  );
}

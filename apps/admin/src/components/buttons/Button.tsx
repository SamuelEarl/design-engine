import { omit } from "solid-js";
import type { ComponentProps } from "@solidjs/web";
import { css, theme, elementStyles, type CSSProperties, type StyleObject } from "@/css-engine";
import type { Width } from "@/components/types";

const { colors } = theme;

// TODO: All of the button styles should probably be defined inside the button component and they can be exported from there and used in the Link component also (for the useBtnStyles prop).
const btnBaseStyles = {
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
  outlineOffset: "3px", // theme.outlines.outlineOffset,
  cursor: "pointer",
  transition: "outline-color 150ms ease",
  // ":hover": { outlineWidth: canvas.outline.width },
  // ":focus-visible": { outlineWidth: canvas.outline.width },
  ":disabled": elementStyles.disabledStyles,
} satisfies StyleObject;

const btnStyles = {
  primary: {
    backgroundColor: colors.primaryFillColor,
    color: colors.primaryTextColor,
    borderColor: colors.primaryFillColor,
    ":hover": { outlineColor: colors.primaryFillColor },
    ":focus-visible": { outlineColor: colors.primaryFillColor },
  },
  secondary: {
    backgroundColor: colors.secondaryFillColor,
    color: colors.secondaryTextColor,
    borderColor: colors.secondaryFillColor,
    ":hover": { outlineColor: colors.secondaryFillColor },
    ":focus-visible": { outlineColor: colors.secondaryFillColor },
  },
  tertiary: {
    backgroundColor: colors.tertiaryFillColor,
    color: colors.tertiaryTextColor,
    borderColor: colors.tertiaryFillColor,
    ":hover": { outlineColor: colors.tertiaryFillColor },
    ":focus-visible": { outlineColor: colors.tertiaryFillColor },
  },
  white: {
    backgroundColor: colors.secondaryFillColor,
    color: colors.secondaryTextColor,
    borderColor: "transparent",
    ":hover": {
      // TODO: Replace the `colors.slate` values with semantic color values.
      // backgroundColor: colors.slate[200],
      // outlineColor: colors.slate[300],
      boxShadow: theme.boxShadows.surface,
    },
    ":active": {
      // backgroundColor: colors.slate[200],
      boxShadow: theme.boxShadows.surface,
    },
    ":focus-visible": {
      // outlineColor: colors.slate[200],
      boxShadow: theme.boxShadows.surface,
    },
  },
} satisfies Record<string, StyleObject>;

const hollowBtnStyles = {
  primary: { backgroundColor: "transparent", color: colors.primaryFillColor },
  secondary: { backgroundColor: "transparent", color: colors.secondaryFillColor },
  tertiary: { backgroundColor: "transparent", color: colors.tertiaryFillColor },
  white: { backgroundColor: "transparent", color: colors.secondaryFillColor },
} satisfies Record<string, CSSProperties>;

const loadingStyles = {
  ":disabled": {
    background: "linear-gradient(currentColor 0 0) 0 100%/0% 3px no-repeat",
    animation: "loading-line 2s linear infinite",
  },
} satisfies StyleObject;

type ButtonProps = Omit<ComponentProps<"button">, "class"> & {
  variant: keyof typeof btnStyles;
  size?: keyof typeof elementStyles.elementSizes;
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
        elementStyles.elementSizes[props.size ?? "md"],
        props.width && elementStyles.widthStyles[props.width],
        props.isLoading && loadingStyles,
        // Last, so a parent's override always wins.
        props.cssOverrides,
      )}
    />
  );
}

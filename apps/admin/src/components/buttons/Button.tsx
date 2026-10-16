import { omit } from "solid-js";
import type { ComponentProps } from "@solidjs/web";
import { css, theme, elementStyles, type CSSProperties, type StyleObject } from "@/css-engine";
import type { Width } from "@/components/types";

const { colors } = theme;

// TODO: All of the button styles should probably be defined inside the button component and they can be exported from there and used in the Link component also (for the useBtnStyles prop).
const btnStyles = {
  base: {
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
    // _hover: { outlineWidth: canvas.outline.width },
    // _focusVisible: { outlineWidth: canvas.outline.width },
    _disabled: elementStyles.disabledStyles,
  },
  primary: {
    base: {
      backgroundColor: colors.primary,
      color: colors.secondary,
      borderColor: colors.primary,
    },
    _hover: { outlineColor: colors.primary },
    _focusVisible: { outlineColor: colors.primary },
  },
  secondary: {
    base: {
      backgroundColor: colors.secondary,
      color: colors.primary,
      borderColor: colors.secondary,
    },
    _hover: { outlineColor: colors.secondary },
    _focusVisible: { outlineColor: colors.secondary },
  },
  tertiary: {
    base: {
      backgroundColor: colors.tertiary,
      color: colors.secondary,
      borderColor: colors.tertiary,
    },
    _hover: { outlineColor: colors.tertiary },
    _focusVisible: { outlineColor: colors.tertiary },
  },
  white: {
    base: {
      backgroundColor: colors.secondary,
      color: colors.primary,
      borderColor: "transparent",
    },
    _hover: {
      // backgroundColor: colors.slate[200],
      // outlineColor: colors.slate[300],
      boxShadow: theme.boxShadows.surface,
    },
    _active: {
      // backgroundColor: colors.slate[200],
      boxShadow: theme.boxShadows.surface,
    },
    _focusVisible: {
      // outlineColor: colors.slate[200],
      boxShadow: theme.boxShadows.surface,
    },
  },
} satisfies Record<string, StyleObject>;

const hollowBtnStyles = {
  primary: { backgroundColor: "transparent", color: colors.primary },
  secondary: { backgroundColor: "transparent", color: colors.secondary },
  tertiary: { backgroundColor: "transparent", color: colors.tertiary },
  white: { backgroundColor: "transparent", color: colors.secondary },
} satisfies Record<string, CSSProperties>;

const loadingStyles = {
  _disabled: {
    background: "linear-gradient(currentColor 0 0) 0 100%/0% 3px no-repeat",
    animation: "loading-line 2s linear infinite",
  },
} satisfies StyleObject;

type ButtonProps = Omit<ComponentProps<"button">, "class"> & {
  color: Exclude<keyof typeof btnStyles, "base">;
  size?: keyof typeof elementStyles.elementSizes;
  hollow?: boolean;
  width?: Width;
  isLoading?: boolean;
  cssOverrides?: StyleObject;
};

export function Button(props: ButtonProps) {
  const rest = omit(props, "color", "size", "hollow", "width", "isLoading", "cssOverrides");

  return (
    <button
      {...rest}
      // `props.isLoading = true` always implies a disabled state.
      // So when `props.isLoading` is true, then both the disabled styles and the 
      // loadingStyles (which are additional disabled styles) will be applied.
      disabled={props.isLoading || props.disabled}
      class={css(
        btnStyles.base,
        btnStyles[props.color],
        props.hollow ? hollowBtnStyles[props.color] : {},
        elementStyles.elementSizes[props.size ?? "md"],
        props.width ? { width: props.width } : {},
        props.isLoading ? loadingStyles : {},
        props.cssOverrides ?? {},
      )}
    />
  );
}

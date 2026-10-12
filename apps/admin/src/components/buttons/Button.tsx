import { omit } from "solid-js";
import type { ComponentProps } from "@solidjs/web";
import { css, theme } from "@/css-engine";
import type { Width } from "@/components/types";

type ButtonProps = Omit<ComponentProps<"button">, "class"> & {
  color: Exclude<keyof typeof theme.elements.buttons, "base">;
  size?: keyof typeof theme.elements.sizes;
  hollow?: boolean;
  width?: Width;
  isLoading?: boolean;
  cssOverrides?: Record<string, unknown>;
};

const hollowBtnStyles = {
  primary: { backgroundColor: theme.colors.transparent, color: theme.colors.primary.base },
  secondary: { backgroundColor: theme.colors.transparent, color: theme.colors.secondary.base },
  tertiary: { backgroundColor: theme.colors.transparent, color: theme.colors.tertiary.base },
  white: { backgroundColor: theme.colors.transparent, color: theme.colors.secondary.contrast },
};

const loadingStyles = {
  _disabled: {
    background: "linear-gradient(currentColor 0 0) 0 100%/0% 3px no-repeat",
    animation: "loading-line 2s linear infinite",
  },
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
        theme.elements.buttons.base,
        theme.elements.buttons[props.color],
        props.hollow ? hollowBtnStyles[props.color] : {},
        theme.elements.sizes[props.size ?? "md"],
        props.width ? { width: props.width } : {},
        props.isLoading ? loadingStyles : {},
        props.cssOverrides ?? {},
      )}
    />
  );
}

import { omit } from "solid-js";
import type { ComponentProps } from "@solidjs/web";
import { css, theme } from "@/styles";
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
  primary: { backgroundColor: "transparent", color: "primary" },
  secondary: { backgroundColor: "transparent", color: "secondary" },
  tertiary: { backgroundColor: "transparent", color: "tertiary" },
  white: { backgroundColor: "transparent", color: "secondary.contrast" },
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
      class={css(
        theme.elements.buttons.base,
        theme.elements.buttons[props.color],
        props.hollow ? hollowBtnStyles[props.color ?? "primary"] : {},
        theme.elements.sizes[props.size ?? "md"],
        props.width ? { width: props.width } : {},
        props.isLoading ? loadingStyles : {},
        props.cssOverrides ? props.cssOverrides : {},
      )}
    />
  );
}

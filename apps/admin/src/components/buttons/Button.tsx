import { omit } from "solid-js";
import type { ComponentProps } from "@solidjs/web";
import { css, elementStyles, type StyleObject } from "@/css-engine";
import { btnBaseStyles, btnStyles, hollowBtnStyles } from "./Button.styles";
import type { Width } from "@/components/types";

const loadingStyles = {
  ":disabled": {
    background: "linear-gradient(currentColor 0 0) 0 100%/0% 3px no-repeat",
    animation: "loading-line 2s linear infinite",
  },
} satisfies StyleObject;

type ButtonProps = Omit<ComponentProps<"button">, "class"> & {
  variant?: keyof typeof btnStyles;
  size?: keyof typeof elementStyles.buttonSizes;
  hollow?: boolean;
  width?: Width;
  isLoading?: boolean;
  cssOverrides?: StyleObject;
};

export function Button(props: ButtonProps) {
  const rest = omit(props, "variant", "size", "hollow", "width", "isLoading", "cssOverrides");
  const variant = () => props.variant ?? "primary";

  return (
    <button
      {...rest}
      // `props.isLoading = true` always implies a disabled state.
      // So when `props.isLoading` is true, then both the disabled styles and the 
      // loadingStyles (which are additional disabled styles) will be applied.
      disabled={props.isLoading || props.disabled}
      class={css(
        btnBaseStyles,
        btnStyles[variant()],
        props.hollow && hollowBtnStyles[variant()],
        elementStyles.buttonSizes[props.size ?? "md"],
        props.width && elementStyles.widthStyles[props.width],
        props.isLoading && loadingStyles,
        // Last, so a parent's override always wins.
        props.cssOverrides,
      )}
    />
  );
}

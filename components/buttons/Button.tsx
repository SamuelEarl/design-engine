import { omit } from "solid-js";
import type { ComponentProps } from "@solidjs/web";
import { css, elementStyles, type StyleObject } from "@/design-engine";
import { btnBaseStyles, btnVariantStyles, hollowBtnStyles } from "./Button.styles";
import type { Width } from "@/components/types";

const loadingStyles = {
  "&:disabled": {
    // A gradient whose only color stop runs from 0 to 0 is a solid block in the text color (currentColor). It's a trick for drawing a solid-colored image.
    backgroundImage: "linear-gradient(currentColor 0 0)",
    // The position starts at the left edge and at the bottom.
    backgroundPosition: "0 100%",
    // The size is 0% wide and 3px tall.
    backgroundSize: "0% 3px",
    // This draws the image once.
    backgroundRepeat: "no-repeat",
    // The result is a 3px line along the bottom of the button that starts with zero width. The `loading-line` keyframe in `src/design-engine/styles/theme.ts` animates backgroundSize to 100% 3px, so the line grows from left to right over 2 seconds and then repeats.
    animation: "loading-line 2s linear infinite",
  },
} satisfies StyleObject;

type ButtonProps = Omit<ComponentProps<"button">, "class"> & {
  variant?: keyof typeof btnVariantStyles;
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
      class={css(
        btnBaseStyles,
        btnVariantStyles[variant()],
        props.hollow && hollowBtnStyles[variant()],
        elementStyles.buttonSizes[props.size ?? "md"],
        props.width && elementStyles.widthStyles[props.width],
        props.isLoading && loadingStyles,
        // Last, so a parent's override always wins.
        props.cssOverrides,
      )}
      // `props.isLoading = true` always implies a disabled state.
      // So when `props.isLoading` is true, then both the disabled styles and the 
      // loadingStyles (which are additional disabled styles) will be applied.
      disabled={props.isLoading || props.disabled}
    />
  );
}

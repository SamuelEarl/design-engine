import { omit } from "solid-js";
import type { ComponentProps } from "@solidjs/web";
import { css, elementStyles, type StyleObject } from "@/design-engine";
import type { Width } from "@/components/types";
import { btnBaseStyles, btnVariantStyles, hollowBtnStyles } from "../buttons/Button.styles";

// A link that looks like a Button. It takes the same style props as Button.
type ButtonLinkProps = Omit<ComponentProps<"a">, "class"> & {
  variant?: keyof typeof btnVariantStyles;
  size?: keyof typeof elementStyles.buttonSizes;
  hollow?: boolean;
  width?: Width;
  cssOverrides?: StyleObject;
};

export function ButtonLink(props: ButtonLinkProps) {
  const rest = omit(props, "variant", "size", "hollow", "width", "cssOverrides");
  const variant = () => props.variant ?? "primary";

  return (
    <a
      {...rest}
      class={css(
        btnBaseStyles,
        btnVariantStyles[variant()],
        props.hollow && hollowBtnStyles[variant()],
        elementStyles.buttonSizes[props.size ?? "md"],
        props.width && elementStyles.widthStyles[props.width],
        // Last, so a parent's override always wins.
        props.cssOverrides,
      )}
    />
  );
}

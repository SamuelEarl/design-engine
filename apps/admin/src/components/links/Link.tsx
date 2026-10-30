// import { omit } from "solid-js";
// import type { ComponentProps } from "@solidjs/web";

// export function Link(props: ComponentProps<"a">) {
//   const rest = omit(props, "class", "style");

//   return (
//     <a {...rest}>
//       {props.children}
//     </a>
//   );
// }


import { omit } from "solid-js";
import type { ComponentProps } from "@solidjs/web";
import { css, theme, elementStyles, type CSSProperties, type StyleObject } from "@/css-engine";
import type { Width } from "@/components/types";
import { btnBaseStyles, btnStyles, hollowBtnStyles } from "../buttons/Button";

type LinkProps = Omit<ComponentProps<"a">, "class"> & {
  useBtnStyles?: boolean;
  variant: keyof typeof btnStyles;
  size?: keyof typeof elementStyles.buttonSizes;
  hollow?: boolean;
  width?: Width;
  cssOverrides?: StyleObject;
};

export function Link(props: LinkProps) {
  const rest = omit(props, "useBtnStyles", "variant", "size", "hollow", "width", "class", "style");

  let customStyles = "";

  if (props.useBtnStyles) {
    const colorStyles = () => getBtnColors(props.btnColors, props.btnHollow);
    const sizeStyles = () => getElementSizes(props.btnSizes, true);
    const widthStyle = () => getElementWidth(props.btnWidth);
    customStyles = `${colorStyles()} ${sizeStyles()} ${widthStyle()}`.trim();
  }
  else {
    // Color styles. The default `color`, `border-bottom`, and `outline-color` styles are set in the `Link.module.css` file.
    if (props.linkColors) customStyles += `color: ${props.linkColors.fg}; border-color: ${props.linkColors.bd}; outline-color: ${props.linkColors.ol}; `;
    // Size styles
    if (props.linkSizes) customStyles += `font-size: var(--size-${props.linkSizes.fs}); font-weight: ${props.linkSizes.fw}; `;
  }

  return (
    <a
      {...rest}
      class={props.useBtnStyles ? styles["btn"] : styles["link"]}
      style={customStyles}
      tabindex={0}
    >
      {props.children}
    </a>
  );
}

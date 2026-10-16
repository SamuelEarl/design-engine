import { omit } from "solid-js";
import type { ComponentProps } from "@solidjs/web";
import styles from "./LinkOLD.module.css";
import {
  EWidth,
  getBtnColors,
  getElementSizes,
  getElementWidth,
  TColors,
  TSizes,
} from "../colors-and-sizes-OLD";

export type TLinkColors = {
  fg: string;
  bd: string;
  ol: string;
};

export type TLinkSizes = {
  fs: number;
  fw: string;
};

type LinkProps = ComponentProps<"a"> & {
  linkColors?: TLinkColors;
  linkSizes?: TLinkSizes;
  useBtnStyles?: boolean;
  btnColors?: TColors;
  btnSizes?: TSizes;
  btnHollow?: boolean;
  btnWidth?: EWidth;
};

export function Link(props: LinkProps) {
  const rest = omit(props, "linkColors", "linkSizes", "useBtnStyles", "btnColors", "btnSizes", "btnHollow", "btnWidth",  "class", "style");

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

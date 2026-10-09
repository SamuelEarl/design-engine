import { omit } from "solid-js";
import type { ComponentProps } from "@solidjs/web";
import { css, cx } from "~/styled-system/css";
import { disabledStyles } from "@/styles/mixins";
import { EColors, ESizes, EWidth } from "@/components/colors-and-sizes";
import type { TColors, TSizes } from "@/components/colors-and-sizes";


type ButtonProps = ComponentProps<"button"> & {
  colors?:    TColors;
  sizes?:     TSizes;
  hollow?:    boolean;
  width?:     EWidth;
  isLoading?: boolean;
};

const buttonBase = css({
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  fontWeight: "normal",
  borderRadius: "default",
  borderWidth: "{borderWidths.fields}",
  borderStyle: "solid",
  outlineStyle: "solid",
  outlineOffset: "{size.outlineOffset}",
  outlineColor: "transparent",
  outlineWidth: "0",
  cursor: "pointer",
  transition: "outline-color 150ms ease",
  _hover: { outlineWidth: "{borderWidths.fields}" },
  _focusVisible: { outlineWidth: "{borderWidths.fields}" },
  _disabled: disabledStyles,
});

const colorStyles: Record<EColors, string> = {
  [EColors.PRIMARY]: css({
    bg: "primary.DEFAULT",
    color: "primary.contrast",
    borderColor: "primary.DEFAULT",
    _hover: { outlineColor: "primary.DEFAULT" },
    _focusVisible: { outlineColor: "primary.DEFAULT" },
  }),
  [EColors.SECONDARY]: css({
    bg: "secondary.DEFAULT",
    color: "secondary.contrast",
    borderColor: "secondary.DEFAULT",
    _hover: { outlineColor: "secondary.DEFAULT" },
    _focusVisible: { outlineColor: "secondary.DEFAULT" },
  }),
  [EColors.TERTIARY]: css({
    bg: "tertiary.DEFAULT",
    color: "tertiary.contrast",
    borderColor: "tertiary.DEFAULT",
    _hover: { outlineColor: "tertiary.DEFAULT" },
    _focusVisible: { outlineColor: "tertiary.DEFAULT" },
  }),
  [EColors.SUCCESS]: css({
    bg: "success.DEFAULT",
    color: "success.contrast",
    borderColor: "success.DEFAULT",
    _hover: { outlineColor: "success.DEFAULT" },
    _focusVisible: { outlineColor: "success.DEFAULT" },
  }),
  [EColors.DANGER]: css({
    bg: "danger.DEFAULT",
    color: "danger.contrast",
    borderColor: "danger.DEFAULT",
    _hover: { outlineColor: "danger.DEFAULT" },
    _focusVisible: { outlineColor: "danger.DEFAULT" },
  }),
  [EColors.INFO]: css({
    bg: "info.DEFAULT",
    color: "info.contrast",
    borderColor: "info.DEFAULT",
    _hover: { outlineColor: "info.DEFAULT" },
    _focusVisible: { outlineColor: "info.DEFAULT" },
  }),
  [EColors.WARNING]: css({
    bg: "warning.DEFAULT",
    color: "warning.contrast",
    borderColor: "warning.DEFAULT",
    _hover: { outlineColor: "warning.DEFAULT" },
    _focusVisible: { outlineColor: "warning.DEFAULT" },
  }),
};

const hollowStyles: Record<EColors, string> = {
  [EColors.PRIMARY]:   css({ bg: "transparent", color: "primary.DEFAULT" }),
  [EColors.SECONDARY]: css({ bg: "transparent", color: "secondary.DEFAULT" }),
  [EColors.TERTIARY]:  css({ bg: "transparent", color: "tertiary.DEFAULT" }),
  [EColors.SUCCESS]:   css({ bg: "transparent", color: "success.DEFAULT" }),
  [EColors.DANGER]:    css({ bg: "transparent", color: "danger.DEFAULT" }),
  [EColors.INFO]:      css({ bg: "transparent", color: "info.DEFAULT" }),
  [EColors.WARNING]:   css({ bg: "transparent", color: "warning.DEFAULT" }),
};

const sizeStyles: Record<ESizes, string> = {
  [ESizes.XS]:      css({ fontSize: "{size.3}", py: "0",        px: "{size.4}", gap: "{size.3}" }),
  [ESizes.SM]:      css({ fontSize: "{size.4}", py: "{size.1}", px: "{size.5}", gap: "{size.4}" }),
  [ESizes.MD]:      css({ fontSize: "{size.4}", py: "{size.2}", px: "{size.6}", gap: "{size.4}" }),
  [ESizes.LG]:      css({ fontSize: "{size.5}", py: "{size.3}", px: "{size.7}", gap: "{size.5}" }),
  [ESizes.XL]:      css({ fontSize: "{size.6}", py: "{size.4}", px: "{size.8}", gap: "{size.6}" }),
  [ESizes.XS_ICON]: css({ fontSize: "{size.3}", padding: "{size.0}" }),
  [ESizes.SM_ICON]: css({ fontSize: "{size.4}", padding: "{size.1}" }),
  [ESizes.MD_ICON]: css({ fontSize: "{size.4}", padding: "{size.2}" }),
  [ESizes.LG_ICON]: css({ fontSize: "{size.5}", padding: "{size.3}" }),
  [ESizes.XL_ICON]: css({ fontSize: "{size.6}", padding: "{size.4}" }),
};

const widthStyles: Record<EWidth, string> = {
  [EWidth.Auto]:       css({ width: "auto" }),
  [EWidth.Full]:       css({ width: "full" }),
  [EWidth.FitContent]: css({ width: "fit-content" }),
};

const loadingStyles = css({
  _disabled: {
    background: "linear-gradient(currentColor 0 0) 0 100%/0% 3px no-repeat",
    animation: "loading-line 2s linear infinite",
  },
});

export function Button(props: ButtonProps) {
  const rest = omit(props, "colors", "sizes", "hollow", "width", "isLoading", "class");

  return (
    <button
      {...rest}
      class={cx(
        buttonBase,
        colorStyles[props.colors ?? EColors.PRIMARY],
        sizeStyles[props.sizes ?? ESizes.MD],
        props.hollow ? hollowStyles[props.colors ?? EColors.PRIMARY] : undefined,
        widthStyles[props.width ?? EWidth.Auto],
        props.isLoading ? loadingStyles : undefined,
      )}
    />
  );
}

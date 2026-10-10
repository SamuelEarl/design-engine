import { omit } from "solid-js";
import type { ComponentProps } from "@solidjs/web";
import { css, cx } from "~/styled-system/css";
import { disabledStyles } from "@/styles/mixins";
import { EColors, ESizes, EWidth } from "@/components/colors-and-sizes";
import type { TColors, TSizes } from "@/components/colors-and-sizes";


type ButtonProps = Omit<ComponentProps<"button">, "class"> & {
  colors?:    TColors;
  size?:      TSizes;
  hollow?:    boolean;
  width?:     EWidth;
  isLoading?: boolean;
};

const buttonBase = css({
  position: "relative",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  fontWeight: "normal",
  borderRadius: "default",
  borderWidth: "default",
  // borderWidth: "{size.4}",
  borderStyle: "solid",
  shadow: "button",
  outlineStyle: "solid",
  outlineOffset: "{sizes.outlineOffset}",
  outlineColor: "transparent",
  outlineWidth: "0",
  cursor: "pointer",
  transition: "outline-color 150ms ease",
  // _hover: { outlineWidth: "{borderWidths.default}" },
  // _focusVisible: { outlineWidth: "{borderWidths.default}" },
  _disabled: disabledStyles,
});

const colorStyles: Record<EColors, string> = {
  [EColors.PRIMARY]: css({
    backgroundColor: "primary",
    color: "primary.contrast",
    borderColor: "primary",
    _hover: { outlineColor: "primary" },
    _focusVisible: { outlineColor: "primary" },
  }),
  [EColors.SECONDARY]: css({
    backgroundColor: "secondary",
    color: "secondary.contrast",
    borderColor: "canvas.border",
    _hover: { outlineColor: "canvas.border" },
    _focusVisible: { outlineColor: "canvas.border" },
  }),
  [EColors.TERTIARY]: css({
    backgroundColor: "tertiary",
    color: "tertiary.contrast",
    borderColor: "tertiary",
    _hover: { outlineColor: "tertiary" },
    _focusVisible: { outlineColor: "tertiary" },
  }),
  [EColors.SUCCESS]: css({
    backgroundColor: "success",
    color: "success.contrast",
    borderColor: "success",
    _hover: { outlineColor: "success" },
    _focusVisible: { outlineColor: "success" },
  }),
  [EColors.DANGER]: css({
    backgroundColor: "danger",
    color: "danger.contrast",
    borderColor: "danger",
    _hover: { outlineColor: "danger" },
    _focusVisible: { outlineColor: "danger" },
  }),
  [EColors.INFO]: css({
    backgroundColor: "info",
    color: "info.contrast",
    borderColor: "info",
    _hover: { outlineColor: "info" },
    _focusVisible: { outlineColor: "info" },
  }),
  [EColors.WARNING]: css({
    backgroundColor: "warning",
    color: "warning.contrast",
    borderColor: "warning",
    _hover: { outlineColor: "warning" },
    _focusVisible: { outlineColor: "warning" },
  }),
  [EColors.WHITE]: css({
    backgroundColor: "secondary",
    color: "secondary.contrast",
    borderColor: "transparent",
    // borderColor: "black",
    _hover: { 
      // outlineColor: "canvas.border",
      backgroundColor: "{colors.slate.100}",
    },
    _active: { backgroundColor: "{colors.slate.200}" },
    _focusVisible: { outlineColor: "canvas.border" },
  }),
};

const hollowStyles: Record<EColors, string> = {
  [EColors.PRIMARY]:   css({ backgroundColor: "transparent", color: "primary" }),
  [EColors.SECONDARY]: css({ backgroundColor: "transparent", color: "secondary" }),
  [EColors.TERTIARY]:  css({ backgroundColor: "transparent", color: "tertiary" }),
  [EColors.SUCCESS]:   css({ backgroundColor: "transparent", color: "success" }),
  [EColors.DANGER]:    css({ backgroundColor: "transparent", color: "danger" }),
  [EColors.INFO]:      css({ backgroundColor: "transparent", color: "info" }),
  [EColors.WARNING]:   css({ backgroundColor: "transparent", color: "warning" }),
  [EColors.WHITE]:     css({ backgroundColor: "transparent", color: "secondary.contrast" }),
};

const sizeStyles: Record<ESizes, string> = {
  [ESizes.XS]:      css({ fontSize: "{sizes.3}", py: "0",          px: "{sizes.4}", gap: "{sizes.3}" }),
  [ESizes.SM]:      css({ fontSize: "{sizes.4}", py: "{sizes.1}", px: "{sizes.5}", gap: "{sizes.4}" }),
  [ESizes.MD]:      css({ fontSize: "{sizes.4}", py: "{sizes.2}", px: "{sizes.6}", gap: "{sizes.4}" }),
  [ESizes.LG]:      css({ fontSize: "{sizes.5}", py: "{sizes.3}", px: "{sizes.7}", gap: "{sizes.5}" }),
  [ESizes.XL]:      css({ fontSize: "{sizes.6}", py: "{sizes.4}", px: "{sizes.8}", gap: "{sizes.6}" }),
  [ESizes.XS_ICON]: css({ fontSize: "{sizes.3}", padding: "{sizes.0}" }),
  [ESizes.SM_ICON]: css({ fontSize: "{sizes.4}", padding: "{sizes.1}" }),
  [ESizes.MD_ICON]: css({ fontSize: "{sizes.4}", padding: "{sizes.2}" }),
  [ESizes.LG_ICON]: css({ fontSize: "{sizes.5}", padding: "{sizes.3}" }),
  [ESizes.XL_ICON]: css({ fontSize: "{sizes.6}", padding: "{sizes.4}" }),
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
  const rest = omit(props, "colors", "size", "hollow", "width", "isLoading");

  return (
    <button
      {...rest}
      class={cx(
        buttonBase,
        colorStyles[props.colors ?? EColors.PRIMARY],
        sizeStyles[props.size ?? ESizes.MD],
        props.hollow ? hollowStyles[props.colors ?? EColors.PRIMARY] : undefined,
        widthStyles[props.width ?? EWidth.Auto],
        props.isLoading ? loadingStyles : undefined,
      )}
    />
  );
}

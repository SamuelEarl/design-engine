import { omit } from "solid-js";
import type { ComponentProps } from "@solidjs/web";
import { css, theme, type StyleObject } from "@/design-engine";

const { colors } = theme;

const anchorStyles = {
  borderBottomWidth: "1px",
  borderBottomStyle: "dotted",
  outlineWidth: theme.sizes[0],
  outlineStyle: "solid",
  outlineOffset: theme.outlines.outlineOffset,
  cursor: "pointer",
  "&:hover": {
    borderBottomColor: "transparent",
  },
  "&:active": {
    borderBottomColor: "transparent",
  },
  "&:focus-visible": {
    borderRadius: theme.borders.borderRadius,
    outlineWidth: theme.outlines.outlineWidth,
  },
} satisfies StyleObject;

const linkStyles = {
  primary: { 
    color: colors.primaryFillColor,
    borderBottomColor: colors.primaryFillColor,
    outlineColor: colors.primaryFillColor,
  },
  secondary: { 
    color: colors.secondaryFillColor,
    borderBottomColor: colors.secondaryFillColor,
    outlineColor: colors.secondaryFillColor,
  },
  tertiary: { 
    color: colors.tertiaryFillColor, 
    borderBottomColor: colors.tertiaryFillColor,
    outlineColor: colors.tertiaryFillColor,
  },
} satisfies Record<string, StyleObject>;

type LinkProps = Omit<ComponentProps<"a">, "class"> & {
  variant?: keyof typeof linkStyles;
  cssOverrides?: StyleObject;
};

export function Link(props: LinkProps) {
  const rest = omit(props, "variant", "cssOverrides");

  return (
    <a
      {...rest}
      class={css(
        anchorStyles,
        linkStyles[props.variant ?? "primary"],
        // Last, so a parent's override always wins.
        props.cssOverrides,
      )}
    />
  );
}

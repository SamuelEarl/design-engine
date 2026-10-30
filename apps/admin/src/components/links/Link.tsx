import { Match, omit, Switch } from "solid-js";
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

export function LinkWithAnchorStyles(props: ComponentProps<"a">) {
  const rest = omit(props, "class", "style");

  return (
    <a
      {...rest}
      class={css({
        borderBottomWidth: "1px",
        borderBottomStyle: "dotted",
        borderBottomColor: theme.colors.primaryFillColor,
      })}
    >
      {props.children}
    </a>
  );
}

function LinkWithButtonStyles(props: LinkProps) {
  const rest = omit(props, "useBtnStyles", "variant", "size", "hollow", "width", "class", "style");

  return (
    <a
      {...rest}
      class={css(
        btnBaseStyles,
        btnStyles[props.variant],
        props.hollow && hollowBtnStyles[props.variant],
        elementStyles.buttonSizes[props.size ?? "md"],
        props.width && elementStyles.widthStyles[props.width],
        // Last, so a parent's override always wins.
        props.cssOverrides,
      )}
      tabindex={0}
    >
      {props.children}
    </a>
  );
}

export function Link(props: LinkProps) {
  return (
    <Switch fallback={<LinkWithAnchorStyles />}>
      <Match when={props.useBtnStyles}>
        <LinkWithButtonStyles />
      </Match>
    </Switch>
  );
}

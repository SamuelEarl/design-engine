import { omit } from "solid-js";
import type { JSX } from "@solidjs/web";
import { css } from "~/styled-system/css";

export function Link(props: JSX.AnchorHTMLAttributes<HTMLAnchorElement>) {
  const rest = omit(props, "class");
  return (
    <a
      {...rest}
      class={`${css({
        color: "#1d5f91",
        fontWeight: "600",
        textDecorationColor: "#7bb6df",
        textDecorationThickness: "0.1em",
        textUnderlineOffset: "0.2em",
        transition: "color 150ms ease",
        _hover: {
          color: "#123f63",
        },
        _focusVisible: {
          outline: "3px solid #0284c7",
          outlineOffset: "3px",
          borderRadius: "0.2rem",
        },
      })} ${props.class ? `${props.class}` : ""}`.trim()}
    />
  );
}

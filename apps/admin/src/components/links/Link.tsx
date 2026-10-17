import { omit } from "solid-js";
import type { ComponentProps } from "@solidjs/web";

export function Link(props: ComponentProps<"a">) {
  const rest = omit(props, "class", "style");

  return (
    <a {...rest}>
      {props.children}
    </a>
  );
}

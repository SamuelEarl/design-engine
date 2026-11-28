// A component that reads a theme value. vite-plugin.test.ts checks that the plugin resolves it.
import { css, theme } from "@/design-engine";
import type { StyleObject } from "@/design-engine";

export const Card = (props: { cssOverrides?: StyleObject }) => (
  <div class={css({ padding: theme.sizes[12] }, props.cssOverrides)} />
);

// The fixture app's root component. vite-plugin.test.ts checks that the plugin scans it.
import { css } from "@/design-engine";

export const App = () => (
  <header class={css({ position: "sticky", "@md": { display: "none" }, zIndex: "100" })}>Mobile header</header>
);

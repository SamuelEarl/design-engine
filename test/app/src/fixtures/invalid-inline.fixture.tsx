// A source file for vite-plugin.test.ts. The plugin's default sourceExclude skips *.fixture.tsx, so the real build
// never scans it. Its inline style has an invalid value, so every build that scans it fails validation.
import { css } from "@/design-engine";

export const Box = () => <div class={css({ height: "5emm" })} />;

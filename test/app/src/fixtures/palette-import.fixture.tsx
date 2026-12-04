// A source file for vite-plugin.test.ts. The plugin's default sourceExclude skips *.fixture.tsx, so the real build
// never scans it. It reads a raw color from theme.ts, which dark mode can't change, so the build fails.
import { css } from "@/design-engine";
import { palette } from "@/design-engine/styles/theme";

export const Swatch = () => <div class={css({ color: palette.zinc[500] })} />;

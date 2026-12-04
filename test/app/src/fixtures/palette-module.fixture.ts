// A style module for vite-plugin.test.ts. Its name doesn't match the default style module glob, so the real build
// never loads it. It exports a raw color from theme.ts without a css() call, which dark mode can't change, so the
// build fails.
import { palette } from "@/design-engine/styles/theme";

export const swatch = { color: palette.zinc[500] };

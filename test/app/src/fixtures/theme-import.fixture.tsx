// A source file for vite-plugin.test.ts. The plugin's default sourceExclude skips *.fixture.tsx, so the real build
// never scans it. It imports theme from "@/design-engine/styles/theme", as a file inside the Design Engine does, not from "@/design-engine".
import { css } from "@/design-engine";
import { theme } from "@/design-engine/styles/theme";

export const Swatch = () => <div class={css({ columnRuleColor: theme.colors.surfaceInternalBorderColor })} />;

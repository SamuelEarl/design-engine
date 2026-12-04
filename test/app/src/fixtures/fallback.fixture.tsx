// A source file for vite-plugin.test.ts. The plugin's default sourceExclude skips *.fixture.tsx, so the real build
// never scans it. It uses a firstThatWorks() fallback, which Vite's CSS minifier removes when build.cssTarget has no
// browser targets.
import { firstThatWorks } from "@thega/design-engine";
import { css } from "@/design-engine";

export const Page = () => <div class={css({ minHeight: firstThatWorks("100dvh", "100vh") })} />;

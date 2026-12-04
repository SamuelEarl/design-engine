// A source file for vite-plugin.test.ts. The plugin's default sourceExclude skips *.fixture.tsx, so the real build
// never scans it. Its css() call has a value that is only known at runtime, so every scan of it fails.
import { css } from "@/design-engine";

export function ProgressBar(props: { value: number }) {
  const pct = () => props.value * 100;

  return <div class={css({ width: `${pct()}%` })} />;
}

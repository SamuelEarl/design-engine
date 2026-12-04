import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import solid from "@solidjs/vite-plugin";
import { designEnginePlugin } from "@thega/design-engine/vite";

// The playground: a page that shows the master components without an app. `src/` is laid out like an app's
// `src/`, so the "@" alias resolves the components' "@/components/..." and "@/design-engine" imports unchanged.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  plugins: [
    designEnginePlugin(),
    solid({ start: { app: "src/playground/Playground.tsx" }, extensions: [".jsx", ".tsx"], diagnostics: true }),
  ],
  server: {
    // Set HOST=0.0.0.0 to reach the playground from outside a container or sandbox.
    host: process.env.HOST ?? "localhost",
    port: 4200,
  },
  preview: {
    port: 5200,
  },
  css: {
    transformer: "lightningcss",
    // The same browsers as build.cssTarget, in Lightning CSS's format, where a version is major << 16. Lightning CSS
    // processes the CSS for these in dev and build and removes any firstThatWorks() fallback none of them needs.
    // Keep the two lists the same: the minifier uses only build.cssTarget.
    lightningcss: {
      targets: { chrome: 100 << 16, edge: 100 << 16, firefox: 100 << 16, safari: 15 << 16, ios_saf: 15 << 16 },
    },
  },
  test: {
    environment: "jsdom",
    globals: false,
    setupFiles: ["./vitest-setup.ts"],
  },
  build: {
    target: "esnext",
    // The browsers the CSS supports, iOS and Safari 15 and up. Lightning CSS minifies the CSS for these and removes any
    // firstThatWorks() fallback that none of them needs. Keep css.lightningcss.targets the same. The JS stays on esnext.
    cssTarget: ["chrome100", "edge100", "firefox100", "safari15", "ios15"],
    assetsInlineLimit: 0,
  },
});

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
  },
  test: {
    environment: "jsdom",
    globals: false,
    setupFiles: ["./vitest-setup.ts"],
  },
  build: {
    target: "esnext",
    assetsInlineLimit: 0,
  },
});

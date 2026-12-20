import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";
import solid from "@solidjs/vite-plugin";
// A relative path, not "@thega/design-engine/vite": Vite's config loader leaves a package import to Node, which can't
// load the package's .ts source, but bundles a relative one. An app imports the package's built dist/ instead, which
// test:pack checks. Bundled, the plugin's createRequire() resolves mdn-data from here, which finds the root's copy.
import { designEnginePlugin } from "../src/vite-plugin.ts";

// The playground: a page that shows the master components without an app. It uses the master copies in place, so
// there is no second copy to drift: the aliases point an app's "@/components/..." and "@/design-engine" imports at
// the repo's components/ and templates/, and design-engine.config.ts points the plugin at templates/.

export default defineConfig({
  resolve: {
    alias: {
      "@/components": fileURLToPath(new URL("../components", import.meta.url)),
      "@/design-engine": fileURLToPath(new URL("../templates", import.meta.url)),
    },
  },
  plugins: [
    // The plugin's default globs cover src/ and the templates. These add the master components, which sit outside
    // the Vite root. The default sourceExclude skips their tests too.
    designEnginePlugin({
      styleModulesGlob: ["src/**/*.styles.ts", "../templates/**/*.styles.ts", "../components/**/*.styles.ts"],
      sourceGlob: "{src,../components}/**/*.{ts,tsx}",
    }),
    // Server-rendered, like the apps the components ship into: the server renders the page and the browser hydrates
    // it, so a component that touches the DOM during render or renders different markup on each side shows up here.
    // Playground.ssr.test.ts checks the server render.
    solid({ start: { app: "src/Playground.tsx" }, ssr: true, extensions: [".jsx", ".tsx"], diagnostics: true }),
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
    // The playground's own tests, and the master components' tests, which need Solid and so run here, not at the root.
    include: ["src/**/*.test.{ts,tsx}", "../components/**/*.test.{ts,tsx}"],
    // Fixtures the components' tests share. They have a test file's name but no tests, which Vitest reports as a failure.
    exclude: [...configDefaults.exclude, "../components/**/*-test-helpers.test.{ts,tsx}"],
  },
  build: {
    target: "esnext",
    // The browsers the CSS supports, iOS and Safari 15 and up. Lightning CSS minifies the CSS for these and removes any
    // firstThatWorks() fallback that none of them needs. Keep css.lightningcss.targets the same. The JS stays on esnext.
    cssTarget: ["chrome100", "edge100", "firefox100", "safari15", "ios15"],
    assetsInlineLimit: 0,
  },
});

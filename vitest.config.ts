import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The tests run without the Design Engine plugin, so this serves css.ts an empty virtual module.
const emptyVirtualModule = {
  name: "empty-virtual-design-engine",
  resolveId: (id: string) => (id === "virtual:design-engine" ? "\0virtual:design-engine" : undefined),
  load: (id: string) =>
    id === "\0virtual:design-engine" ? "export const classNames = [];\nexport const shorthands = {};\nexport const buildError = null;\n" : undefined,
};

export default defineConfig({
  plugins: [emptyVirtualModule],
  resolve: {
    alias: {
      "@thega/design-engine": fileURLToPath(new URL("./src/index.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    // test/app is a fixture app for vite-plugin.test.ts. Its test file is a scan fixture, not a test. The master
    // components' tests need Solid, so they run in the playground: `pnpm --filter ./playground test:unit`.
    include: ["src/**/*.test.ts", "test/*.test.ts"],
  },
});

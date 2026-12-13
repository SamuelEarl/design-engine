// The fixture app for vite-plugin.test.ts. Its Design Engine folder is the package's templates, so the tests build
// the same theme, base, and element styles that a new app starts with.
import { defineConfig } from "@thega/design-engine";

export default defineConfig({
  imports: "relative",
  designEngineDirectory: "../../templates",
  componentsDirectory: "src/components",
});

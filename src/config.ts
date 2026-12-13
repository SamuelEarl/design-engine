// The settings in an app's design-engine.config.ts, which sits in the app root next to vite.config.ts. `dsngn init`
// writes it, and every field is required. The fields' comments are JSDoc, so an editor shows them on hover in the app's
// config.

/**
 * How the components that `dsngn copy` copies import the two folders: `"relative"` by relative paths, such as
 * `"../../design-engine"`, and `"alias"` through the aliases that `compilerOptions.paths` in the app's `tsconfig.json`
 * resolves to them, such as `"@/design-engine"`.
 */
export type ImportStyle = "alias" | "relative";

export type DesignEngineConfig = {
  /**
   * How the copied components import the two folders: `"relative"` or `"alias"`. This is the only place aliases are
   * set: the folders below are always paths.
   */
  imports: ImportStyle;
  /**
   * The folder that holds the app's `index.ts` barrel, `css/` and `styles/`. The plugin reads `styles/theme.ts` and
   * `styles/base.ts` from it and writes `css/generated.css` into it.
   *
   * Always a path relative to the app root, with no leading slash and no alias, such as `"src/design-engine"`.
   */
  designEngineDirectory: string;
  /**
   * The folder that `dsngn copy` copies the Design Engine Components into, with their `index.tsx` barrel. It must be
   * inside the app, and not designEngineDirectory.
   *
   * Always a path relative to the app root, with no leading slash and no alias, such as `"src/components"`.
   */
  componentsDirectory: string;
};

// The name of the config file in the app root, next to vite.config.ts.
export const configFileName = "design-engine.config.ts";

// The CSS file the plugin writes, relative to the design engine directory.
export const generatedCSSFile = "css/generated.css";

// Returns the config unchanged. It only types the object: `export default defineConfig({ ... })`.
export function defineConfig(config: DesignEngineConfig): DesignEngineConfig {
  return config;
}

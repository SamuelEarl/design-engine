// The settings in an app's design-engine.config.ts, which sits in the app root next to vite.config.ts.
export type DesignEngineConfig = {
  // The folder that holds the app's index.ts barrel, css/, and styles/, relative to the app root, with no leading
  // slash. The plugin reads styles/theme.ts and styles/base.ts from it and writes css/generated.css into it.
  // Defaults to "src/design-engine".
  designEngineDirectory?: string;
};

export const defaultDesignEngineDirectory = "src/design-engine";

// The name of the config file in the app root, next to vite.config.ts.
export const configFileName = "design-engine.config.ts";

// The CSS file the plugin writes, relative to the design engine directory.
export const generatedCSSFile = "css/generated.css";

// Returns the config unchanged. It only types the object: `export default defineConfig({ ... })`.
export function defineConfig(config: DesignEngineConfig): DesignEngineConfig {
  return config;
}

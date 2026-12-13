// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { createLogger, resolveConfig } from "vite";
import type { Plugin, ResolvedConfig, UserConfig } from "vite";
import { designEnginePlugin } from "./vite-plugin.ts";

// These tests build small apps in a temp folder with the real file system, so they check which files the plugin
// reads and where it writes generated.css. vite-plugin.test.ts covers the build itself.

const packageIndex = resolve(import.meta.dirname, "index.ts");
let appRoots: string[] = [];

afterEach(() => {
  for (const root of appRoots) rmSync(root, { recursive: true, force: true });
  appRoots = [];
});

// Writes each file under a new temp app root and returns the root.
function createApp(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "design-engine-app-"));
  appRoots.push(root);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text, "utf-8");
  }
  return root;
}

// An engine folder with a theme whose values differ from the template theme, so the output shows which theme the
// plugin loaded.
function engineFiles(dir: string, { ink = "#123456", bodyMargin = "7px" } = {}): Record<string, string> {
  return {
    [`${dir}/index.ts`]: "export { theme } from \"./styles/theme\";\n",
    [`${dir}/styles/theme.ts`]: [
      "import { colorVariables } from \"@thega/design-engine\";",
      `const light = { ink: "${ink}" };`,
      "export const colorModes = { light, dark: light };",
      "export const theme = {",
      "  colors: colorVariables(light),",
      "  sizes: { 3: \"13px\" },",
      "  atRuleAliases: { \"@md\": \"@media (width >= 768px)\" },",
      "  keyframes: {},",
      "};",
      "",
    ].join("\n"),
    [`${dir}/styles/base.ts`]: `export const base = { body: { margin: "${bodyMargin}" } };\n`,
  };
}

// A design-engine.config.ts with every field, which the plugin requires.
function configFile(fields: Record<string, unknown> = {}): Record<string, string> {
  const config = { imports: "relative", designEngineDirectory: "src/design-engine", componentsDirectory: "src/components", ...fields };
  return { "design-engine.config.ts": `export default ${JSON.stringify(config)};\n` };
}

function fakeConfig(root: string) {
  const alias = [
    { find: "@thega/design-engine", replacement: packageIndex },
    { find: "@", replacement: resolve(root, "src") },
  ];
  // build and css are the CSS setup Vite resolves for an app with a real cssTarget and PostCSS.
  const build = { cssMinify: "lightningcss", cssTarget: ["chrome100", "safari15"] };
  const css = { transformer: "postcss" };
  return { command: "build", mode: "production", root, build, css, resolve: { alias }, logger: { error: vi.fn(), warn: vi.fn() } };
}

// Runs the plugin's hooks in the order Vite calls them in pnpm build, for the client environment.
async function build(root: string): Promise<void> {
  const plugin = designEnginePlugin();
  const config = fakeConfig(root);
  await (plugin.configResolved as (config: ResolvedConfig) => Promise<void>)(config as unknown as ResolvedConfig);
  const context = { environment: { config: { consumer: "client", build: config.build } } };
  await (plugin.buildStart as (this: unknown) => Promise<void>).call(context);
}

describe("designEnginePlugin's Vite config", () => {
  // An installed copy sits in node_modules, where Vite would otherwise leave it to Node in SSR, and Node can't
  // load the virtual module that css.ts imports.
  it("keeps the package out of pre-bundling and bundles it in SSR", () => {
    const plugin = designEnginePlugin();

    const config = configHook(plugin)({});

    expect(config.optimizeDeps?.exclude).toContain("@thega/design-engine");
    expect(config.ssr?.noExternal).toContain("@thega/design-engine");
  });

  // The plugin reads css.lightningcss.targets in its config hook, before Vite fills in its default. Its hook runs after
  // the other plugins' hooks, so it also sees targets that another plugin sets.
  describe("the removed fallbacks warning, with Vite's own config resolution", () => {
    const setsTargets: Plugin = {
      name: "sets-targets",
      config: () => ({ css: { lightningcss: { targets: { safari: 15 << 16 } } } }),
    };

    // Resolves the app's config with Vite, as pnpm build does, then runs buildStart for the client environment.
    async function resolveAndBuild(root: string, plugins: Plugin[]): Promise<ReturnType<typeof vi.fn>> {
      const warn = vi.fn();
      const customLogger = { ...createLogger("silent"), warn };
      const config = await resolveConfig({
        root,
        configFile: false,
        customLogger,
        plugins,
        resolve: { alias: fakeConfig(root).resolve.alias },
        css: { transformer: "lightningcss" },
        build: { cssTarget: ["chrome100", "safari15"] },
      }, "build");
      const plugin = config.plugins.find((p) => p.name === "design-engine")!;
      const context = { environment: { config: { consumer: "client", build: config.build } } };
      await (plugin.buildStart as (this: unknown) => Promise<void>).call(context);
      return warn;
    }

    function fallbackApp(): string {
      return createApp({
        ...configFile(),
        ...engineFiles("src/design-engine"),
        "src/App.tsx": [
          "import { firstThatWorks } from \"@thega/design-engine\";",
          "import { css } from \"@/design-engine\";",
          "export const a = css({ minHeight: firstThatWorks(\"100dvh\", \"100vh\") });",
          "",
        ].join("\n"),
      });
    }

    it("warns when nothing sets css.lightningcss.targets", async () => {
      const warn = await resolveAndBuild(fallbackApp(), [designEnginePlugin()]);

      expect(warn).toHaveBeenCalledWith(expect.stringContaining("css.lightningcss.targets isn't set"));
    });

    it("doesn't warn when a plugin listed after it sets css.lightningcss.targets", async () => {
      const warn = await resolveAndBuild(fallbackApp(), [designEnginePlugin(), setsTargets]);

      expect(warn).not.toHaveBeenCalled();
    });
  });
});

// The plugin's config hook, which is an object with a handler so it can run after the other plugins' hooks.
function configHook(plugin: Plugin): (config: UserConfig) => UserConfig {
  return (plugin.config as unknown as { handler: (config: UserConfig) => UserConfig }).handler;
}

describe("designEnginePlugin's engine folder", () => {
  it("loads the app's own theme and base from the folder in design-engine.config.ts", async () => {
    const root = createApp({
      ...configFile({ designEngineDirectory: "app/look" }),
      ...engineFiles("app/look", { ink: "#abcdef", bodyMargin: "9px" }),
      "src/App.tsx": "import { css, theme } from \"../app/look\";\nexport const a = css({ color: theme.colors.ink });\n",
    });

    await build(root);

    const generated = readFileSync(join(root, "app/look/css/generated.css"), "utf-8");
    expect(generated).toContain("--colors-ink:#abcdef");
    expect(generated).toContain("body{margin:9px}");
    expect(generated).toContain("{color:var(--colors-ink)}");
    expect(existsSync(join(root, "src/design-engine"))).toBe(false);
  });

  // Each app in the monorepo has its own theme and generated.css, so restyling one app can't restyle another.
  it("writes only the app's own generated.css, leaving another app's unchanged", async () => {
    const app = (ink: string) => ({
      ...configFile(),
      ...engineFiles("src/design-engine", { ink }),
      "src/App.tsx": "import { css, theme } from \"./design-engine\";\nexport const a = css({ color: theme.colors.ink });\n",
    });
    const storefront = createApp(app("#111111"));
    const backoffice = createApp(app("#222222"));
    await build(backoffice);
    const backofficeGenerated = join(backoffice, "src/design-engine/css/generated.css");
    const before = { css: readFileSync(backofficeGenerated, "utf-8"), mtimeMs: statSync(backofficeGenerated).mtimeMs };

    const restyledTheme = engineFiles("src/design-engine", { ink: "#333333" })["src/design-engine/styles/theme.ts"];
    writeFileSync(join(storefront, "src/design-engine/styles/theme.ts"), restyledTheme);
    await build(storefront);

    expect(readFileSync(join(storefront, "src/design-engine/css/generated.css"), "utf-8")).toContain("--colors-ink:#333333");
    expect(before.css).toContain("--colors-ink:#222222");
    expect({ css: readFileSync(backofficeGenerated, "utf-8"), mtimeMs: statSync(backofficeGenerated).mtimeMs }).toEqual(before);
  });

  it("reads a config written with defineConfig", async () => {
    const root = createApp({
      "design-engine.config.ts": [
        "import { defineConfig } from \"@thega/design-engine\";",
        "export default defineConfig({",
        "  imports: \"alias\",",
        "  designEngineDirectory: \"look\",",
        "  componentsDirectory: \"src/components\",",
        "});",
        "",
      ].join("\n"),
      ...engineFiles("look"),
    });

    await build(root);

    expect(readFileSync(join(root, "look/css/generated.css"), "utf-8")).toContain("--colors-ink:#123456");
  });

  // Only dsngn copies components, so only dsngn checks that componentsDirectory is inside the app.
  it("doesn't check where componentsDirectory is", async () => {
    const root = createApp({ ...configFile({ componentsDirectory: "../shared/ui" }), ...engineFiles("src/design-engine") });

    await build(root);

    expect(existsSync(join(root, "src/design-engine/css/generated.css"))).toBe(true);
  });

  describe("fails with a clear error", () => {
    it("when the app has no design-engine.config.ts", async () => {
      const root = createApp(engineFiles("src/design-engine"));

      await expect(build(root)).rejects.toThrow(
        "design-engine: the app has no design-engine.config.ts. Run `pnpm exec dsngn init` in the app root to create it.",
      );
    });

    it("when design-engine.config.ts has no default export", async () => {
      const root = createApp({ "design-engine.config.ts": "export const config = {};\n", ...engineFiles("src/design-engine") });

      await expect(build(root)).rejects.toThrow("design-engine: design-engine.config.ts has no config. Export it as the default:");
    });

    it("when the config leaves out a field or sets an unknown import style", async () => {
      const app = (fields: Record<string, unknown>) => createApp({ ...configFile(fields), ...engineFiles("src/design-engine") });

      await expect(build(app({ imports: undefined }))).rejects.toThrow(
        "design-engine: design-engine.config.ts has no imports. Set it to \"relative\" or \"alias\".",
      );
      await expect(build(app({ imports: "absolute" }))).rejects.toThrow(
        "design-engine: imports \"absolute\" in design-engine.config.ts must be \"relative\" or \"alias\".",
      );
      await expect(build(app({ componentsDirectory: undefined }))).rejects.toThrow(
        "design-engine: design-engine.config.ts has no componentsDirectory. Set it to the folder relative to the app "
        + "root, such as \"src/components\".",
      );
      await expect(build(app({ designEngineDirectory: "" }))).rejects.toThrow(
        "design-engine: designEngineDirectory in design-engine.config.ts must be a folder relative to the app root",
      );
    });

    it("when the folder doesn't exist", async () => {
      const root = createApp(configFile({ designEngineDirectory: "src/styles" }));

      await expect(build(root)).rejects.toThrow(
        "design-engine: the Design Engine folder \"src/styles\" doesn't exist. Set designEngineDirectory in "
        + "design-engine.config.ts to the folder that holds index.ts, css/, and styles/, relative to the app root.",
      );
    });

    it("when the folder has no styles/theme.ts", async () => {
      const { "src/design-engine/styles/theme.ts": _theme, ...files } = engineFiles("src/design-engine");
      const root = createApp({ ...configFile(), ...files });

      await expect(build(root)).rejects.toThrow(
        "design-engine: \"src/design-engine/styles/theme.ts\" doesn't exist. The Design Engine folder needs "
        + "index.ts, styles/theme.ts, and styles/base.ts.",
      );
    });

    it("when the folder has no styles/base.ts", async () => {
      const { "src/design-engine/styles/base.ts": _base, ...files } = engineFiles("src/design-engine");
      const root = createApp({ ...configFile(), ...files });

      await expect(build(root)).rejects.toThrow("design-engine: \"src/design-engine/styles/base.ts\" doesn't exist.");
    });

    it("when the folder has no index.ts", async () => {
      const { "src/design-engine/index.ts": _index, ...files } = engineFiles("src/design-engine");
      const root = createApp({ ...configFile(), ...files });

      await expect(build(root)).rejects.toThrow("design-engine: \"src/design-engine/index.ts\" doesn't exist.");
    });

    it.each([".", "./"])("when the folder is the app root (%j)", async (directory) => {
      const root = createApp({ ...configFile({ designEngineDirectory: directory }), ...engineFiles(".") });

      await expect(build(root)).rejects.toThrow(
        `design-engine: designEngineDirectory ${JSON.stringify(directory)} is the app root. Set it to a folder `
        + "inside the app, such as \"src/design-engine\".",
      );
    });

    it("when the folder starts with a slash", async () => {
      const root = createApp({ ...configFile({ designEngineDirectory: "/src/design-engine" }), ...engineFiles("src/design-engine") });

      await expect(build(root)).rejects.toThrow(
        "design-engine: designEngineDirectory \"/src/design-engine\" must be relative to the app root, with no "
        + "leading slash, such as \"src/design-engine\".",
      );
    });
  });
});

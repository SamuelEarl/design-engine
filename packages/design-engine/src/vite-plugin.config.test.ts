// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import type { ResolvedConfig, UserConfig } from "vite";
import { designEnginePlugin } from "./vite-plugin.js";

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

function fakeConfig(root: string) {
  const alias = [
    { find: "@thega/design-engine", replacement: packageIndex },
    { find: "@", replacement: resolve(root, "src") },
  ];
  return { command: "build", mode: "production", root, resolve: { alias }, logger: { error: vi.fn() } };
}

// Runs the plugin's hooks in the order Vite calls them in pnpm build.
async function build(root: string): Promise<void> {
  const plugin = designEnginePlugin();
  await (plugin.configResolved as (config: ResolvedConfig) => Promise<void>)(fakeConfig(root) as unknown as ResolvedConfig);
  await (plugin.buildStart as () => Promise<void>)();
}

describe("designEnginePlugin's Vite config", () => {
  // An installed copy sits in node_modules, where Vite would otherwise leave it to Node in SSR, and Node can't
  // load the virtual module that css.ts imports.
  it("keeps the package out of pre-bundling and bundles it in SSR", () => {
    const plugin = designEnginePlugin();

    const config = (plugin.config as () => UserConfig)();

    expect(config.optimizeDeps?.exclude).toContain("@thega/design-engine");
    expect(config.ssr?.noExternal).toContain("@thega/design-engine");
  });
});

describe("designEnginePlugin's engine folder", () => {
  it("uses src/design-engine when the app has no design-engine.config.ts", async () => {
    const root = createApp({
      ...engineFiles("src/design-engine"),
      "src/App.tsx": "import { css, theme } from \"@/design-engine\";\nexport const a = css({ padding: theme.sizes[3] });\n",
    });

    await build(root);

    const generated = readFileSync(join(root, "src/design-engine/css/generated.css"), "utf-8");
    expect(generated).toContain("{padding:13px}");
  });

  it("loads the app's own theme and base from the folder in design-engine.config.ts", async () => {
    const root = createApp({
      "design-engine.config.ts": "export default { designEngineDirectory: \"app/look\" };\n",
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
        "export default defineConfig({ designEngineDirectory: \"look\" });",
        "",
      ].join("\n"),
      ...engineFiles("look"),
    });

    await build(root);

    expect(readFileSync(join(root, "look/css/generated.css"), "utf-8")).toContain("--colors-ink:#123456");
  });

  describe("fails with a clear error", () => {
    it("when the folder doesn't exist", async () => {
      const root = createApp({ "design-engine.config.ts": "export default { designEngineDirectory: \"src/styles\" };\n" });

      await expect(build(root)).rejects.toThrow(
        "design-engine: the Design Engine folder \"src/styles\" doesn't exist. Set designEngineDirectory in "
        + "design-engine.config.ts to the folder that holds index.ts, css/, and styles/, relative to the app root.",
      );
    });

    it("when the folder has no styles/theme.ts", async () => {
      const { "src/design-engine/styles/theme.ts": _theme, ...files } = engineFiles("src/design-engine");
      const root = createApp(files);

      await expect(build(root)).rejects.toThrow(
        "design-engine: \"src/design-engine/styles/theme.ts\" doesn't exist. The Design Engine folder needs "
        + "index.ts, styles/theme.ts, and styles/base.ts.",
      );
    });

    it("when the folder has no styles/base.ts", async () => {
      const { "src/design-engine/styles/base.ts": _base, ...files } = engineFiles("src/design-engine");
      const root = createApp(files);

      await expect(build(root)).rejects.toThrow("design-engine: \"src/design-engine/styles/base.ts\" doesn't exist.");
    });

    it("when the folder has no index.ts", async () => {
      const { "src/design-engine/index.ts": _index, ...files } = engineFiles("src/design-engine");
      const root = createApp(files);

      await expect(build(root)).rejects.toThrow("design-engine: \"src/design-engine/index.ts\" doesn't exist.");
    });

    it.each([".", "./", ""])("when the folder is the app root (%j)", async (directory) => {
      const root = createApp({
        "design-engine.config.ts": `export default { designEngineDirectory: ${JSON.stringify(directory)} };\n`,
        ...engineFiles("."),
      });

      await expect(build(root)).rejects.toThrow(
        `design-engine: designEngineDirectory ${JSON.stringify(directory)} is the app root. Set it to a folder `
        + "inside the app, such as \"src/design-engine\".",
      );
    });

    it("when the folder starts with a slash", async () => {
      const root = createApp({
        "design-engine.config.ts": "export default { designEngineDirectory: \"/src/design-engine\" };\n",
        ...engineFiles("src/design-engine"),
      });

      await expect(build(root)).rejects.toThrow(
        "design-engine: designEngineDirectory \"/src/design-engine\" must be relative to the app root, with no "
        + "leading slash, such as \"src/design-engine\".",
      );
    });
  });
});

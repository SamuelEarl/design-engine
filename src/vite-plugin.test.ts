// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { runnerImport, type ResolvedConfig, type UserConfig, type ViteDevServer } from "vite";
import { resolve } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
import { buildShorthandTable } from "./shorthands.ts";
import { dark, light, theme } from "../templates/styles/theme.ts";
import { generatedCSSFile } from "./config.ts";
import { collectStyles, designEnginePlugin } from "./vite-plugin.ts";

// The plugin writes generated.css. The tests check what it does with errors and which files it writes, not the
// file itself. globSync stays real, so the plugin finds real style modules. readFileSync returns "" for
// generated.css and reads every other file, so the scanner sees the real source.
vi.mock("node:fs", async (importOriginal) => {
  const fs = await importOriginal<typeof import("node:fs")>();
  return {
    ...fs,
    existsSync: vi.fn(() => true),
    readFileSync: vi.fn((path: string, ...rest: [BufferEncoding]) =>
      /generated\.css$/.test(String(path)) ? "" : fs.readFileSync(path, ...rest)),
    writeFileSync: vi.fn(),
  };
});
// runnerImport stays real. The spy lets a test check whether a rebuild started.
vi.mock("vite", async (importOriginal) => {
  const vite = await importOriginal<typeof import("vite")>();
  return { ...vite, runnerImport: vi.fn(vite.runnerImport) };
});

// The fixture app root. Its design-engine.config.ts points at the package's templates, so the plugin's globs and
// imports run against real files.
const root = resolve(import.meta.dirname, "../test/app");
const templates = resolve(import.meta.dirname, "../templates");
const outPath = resolve(templates, generatedCSSFile);
// Matches fixtures/bad.fixture.ts, whose styles all have invalid values. It also matches the template style modules,
// because the plugin scans the fixture app, and its components import styles from them.
const badModulesGlob = ["src/fixtures/bad.fixture.ts", "src/**/*.styles.ts", "../../templates/**/*.styles.ts"];
// No styleModulesGlob, so the plugin uses its default glob and finds the real style modules.
const defaultGlob = {};
// Scans one fixture source file. The default sourceExclude skips fixtures, so these options clear it.
function scanFixture(name: string): Parameters<typeof designEnginePlugin>[0] {
  return { sourceGlob: `src/fixtures/${name}`, sourceExclude: [] };
}

// Runs the test with a fixture file that reads as if it held this component, which imports css(), and puts the real
// file back after.
async function withFixtureSource(name: string, component: string, test: () => Promise<void>): Promise<void> {
  const realReadFileSync = vi.mocked(readFileSync).getMockImplementation()!;
  vi.mocked(readFileSync).mockImplementation(((path: string, ...rest: [BufferEncoding]) =>
    String(path).endsWith(name)
      ? `import { css } from "@/design-engine";\n${component}\n`
      : realReadFileSync(path, ...rest)) as typeof readFileSync);
  try {
    await test();
  }
  finally {
    vi.mocked(readFileSync).mockImplementation(realReadFileSync);
  }
}

type WsHandler = (data: unknown, client: { send: (payload: unknown) => void }) => void;

type FakeBuild = { cssMinify: boolean | "lightningcss" | "esbuild"; cssTarget: string | string[] | false };
type FakeCSS = { transformer: "postcss" | "lightningcss"; lightningcss?: { targets?: Record<string, number> } };

// build and css hold the settings that decide whether Lightning CSS keeps the fallbacks. Vite's defaults minify with
// Lightning CSS for the browsers in build.target, which these tests set to a real list unless they check the fallback
// warning. css is also what the tests pass to the config hook as the app's own config.
function fakeConfig(
  command: "serve" | "build",
  mode: string,
  build: FakeBuild = { cssMinify: "lightningcss", cssTarget: ["chrome100", "safari15"] },
  css: FakeCSS = { transformer: "postcss" },
) {
  // The aliases in the array form Vite resolves them to. The package alias stands in for the workspace link, and
  // "@/design-engine" points at the templates, as the fixture app's folder.
  const alias = [
    { find: "@thega/design-engine", replacement: resolve(import.meta.dirname, "index.ts") },
    { find: "@/design-engine", replacement: templates },
    { find: "@", replacement: resolve(root, "src") },
  ];
  return { command, mode, root, build, css, resolve: { alias }, logger: { error: vi.fn(), warn: vi.fn() } };
}

function fakeServer() {
  const wsHandlers: Record<string, WsHandler[]> = {};
  return {
    // Calls the plugin's handlers for a custom event, as if this browser sent it.
    emitWsEvent(event: string, data: unknown, client: { send: (payload: unknown) => void }): void {
      for (const handler of wsHandlers[event] ?? []) handler(data, client);
    },
    ws: {
      send: vi.fn(),
      on: vi.fn((event: string, handler: WsHandler) => {
        (wsHandlers[event] ??= []).push(handler);
      }),
    },
  };
}

// Calls buildStart as Vite does, for one environment of the build. Its build options are the config's.
function buildStart(
  plugin: ReturnType<typeof designEnginePlugin>,
  config: ReturnType<typeof fakeConfig>,
  consumer: "client" | "server" = "client",
): Promise<void> {
  const context = { environment: { config: { consumer, build: config.build } } };
  return (plugin.buildStart as (this: unknown) => Promise<void>).call(context);
}

// The plugin's config hook, which is an object with a handler so it can run after the other plugins' hooks.
function configHook(plugin: ReturnType<typeof designEnginePlugin>): (config: UserConfig) => void {
  return (plugin.config as { handler: (config: UserConfig) => void }).handler;
}

// Runs the plugin's hooks in the order Vite calls them.
async function startPlugin(
  config: ReturnType<typeof fakeConfig>,
  server?: ReturnType<typeof fakeServer>,
  options: Parameters<typeof designEnginePlugin>[0] = { styleModulesGlob: badModulesGlob },
): Promise<ReturnType<typeof designEnginePlugin>> {
  const plugin = designEnginePlugin(options);
  configHook(plugin)({ css: config.css } as UserConfig);
  await (plugin.configResolved as (config: ResolvedConfig) => Promise<void>)(config as unknown as ResolvedConfig);
  if (server) (plugin.configureServer as (server: ViteDevServer) => void)(server as unknown as ViteDevServer);
  await buildStart(plugin, config);
  return plugin;
}

const resolvedRuntimeModuleId = "\0virtual:design-engine";
// Stands in for the virtual module's entry in the client module graph.
const runtimeModuleNode = { id: resolvedRuntimeModuleId };

type HotUpdate = (options: { file: string; modules: unknown[]; type: string }) => Promise<unknown[] | undefined>;

// Calls the plugin's hotUpdate hook as Vite does when a file is created, saved, or deleted. The virtual module is
// in the module graph, as it is once a browser has loaded the page.
function hotUpdate(
  plugin: ReturnType<typeof designEnginePlugin>,
  file: string,
  { type = "update", modules = [] as unknown[], environment = "client" } = {},
): Promise<unknown[] | undefined> {
  const getModuleById = (id: string) => (id === resolvedRuntimeModuleId ? runtimeModuleNode : undefined);
  const context = { environment: { name: environment, moduleGraph: { getModuleById } } };
  return (plugin.hotUpdate as HotUpdate).call(context, { file, modules, type });
}

// Loads the virtual module and reads its exports.
async function loadRuntimeModule(
  plugin: ReturnType<typeof designEnginePlugin>,
  environment = "client",
): Promise<{ classNames: string[]; shorthands: Record<string, string[]>; buildError: string | null }> {
  const load = plugin.load as (this: unknown, id: string) => Promise<string>;
  const text = String(await load.call({ environment: { name: environment } }, resolvedRuntimeModuleId));
  const read = (name: string) => JSON.parse(new RegExp(`^export const ${name} = (.*);$`, "m").exec(text)![1]);
  return { classNames: read("classNames"), shorthands: read("shorthands"), buildError: read("buildError") };
}

// The text the plugin last wrote to generated.css.
function generatedCSS(): string {
  const call = vi.mocked(writeFileSync).mock.calls.findLast(([path]) => path === outPath);
  return String(call?.[1]);
}

describe("designEnginePlugin", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("in pnpm dev", () => {
    it("logs the error and sends it to the error overlay instead of throwing", async () => {
      const config = fakeConfig("serve", "development");
      const server = fakeServer();

      await expect(startPlugin(config, server)).resolves.toBeDefined();
      expect(config.logger.error).toHaveBeenCalledWith(expect.stringContaining("width: 10pxx"));
      expect(server.ws.send).toHaveBeenCalledWith({
        type: "error",
        err: expect.objectContaining({ message: expect.stringContaining("width: 10pxx"), plugin: "design-engine" }),
      });
    });

    it("sends the error to a browser that connects after the build", async () => {
      const server = fakeServer();
      await startPlugin(fakeConfig("serve", "development"), server);
      const client = { send: vi.fn() };

      server.emitWsEvent("vite:client:connect", undefined, client);

      expect(client.send).toHaveBeenCalledWith({
        type: "error",
        err: expect.objectContaining({ message: expect.stringContaining("width: 10pxx") }),
      });
    });

    it("logs a missing class that css() reports and sends it back to that browser's error overlay", async () => {
      const config = fakeConfig("serve", "development");
      const server = fakeServer();
      await startPlugin(config, server, defaultGlob);
      const client = { send: vi.fn() };
      const message = "design-engine: class \"width_[37%]\" has no rule in the generated stylesheet.";

      server.emitWsEvent("design-engine:missing-class", { message, stack: "Error: at App.tsx" }, client);

      expect(config.logger.error).toHaveBeenCalledWith(message);
      expect(client.send).toHaveBeenCalledWith({
        type: "error",
        err: { message, stack: "Error: at App.tsx", plugin: "design-engine" },
      });
    });

    // When the first build fails, the class list stays empty, so every css() call reports a missing class. The
    // overlay keeps the build error, because that error is the real cause.
    it("sends the build error instead of a missing class while the last build failed", async () => {
      const config = fakeConfig("serve", "development");
      const server = fakeServer();
      await startPlugin(config, server);
      vi.mocked(config.logger.error).mockClear();
      const client = { send: vi.fn() };
      const message = "design-engine: class \"width_[37%]\" has no rule in the generated stylesheet.";

      server.emitWsEvent("design-engine:missing-class", { message, stack: "Error: at App.tsx" }, client);

      expect(config.logger.error).not.toHaveBeenCalled();
      expect(client.send).toHaveBeenCalledTimes(1);
      expect(client.send).toHaveBeenCalledWith({
        type: "error",
        err: expect.objectContaining({ message: expect.stringContaining("width: 10pxx") }),
      });
    });

    // A new or deleted style module changes the CSS, so the plugin rebuilds on those events as well as on a save.
    it.each(["create", "update", "delete"])("rebuilds when a style module fires %s", async (type) => {
      const config = fakeConfig("serve", "development");
      const plugin = await startPlugin(config, fakeServer());
      vi.clearAllMocks();

      await hotUpdate(plugin, `${root}/src/fixtures/bad.fixture.ts`, { type });

      expect(config.logger.error).toHaveBeenCalledWith(expect.stringContaining("width: 10pxx"));
    });

    it("rebuilds when a file that a style module imports is saved", async () => {
      const plugin = await startPlugin(fakeConfig("serve", "development"), fakeServer(), defaultGlob);
      vi.clearAllMocks();

      // elements.styles.ts imports theme.ts.
      await hotUpdate(plugin, `${templates}/styles/theme.ts`);

      expect(writeFileSync).toHaveBeenCalledWith(outPath, expect.any(String), "utf-8");
    });

    // The scanner reads every source file under src/, so saving one can change the CSS.
    it("rebuilds and reports an invalid inline value when a source file is saved", async () => {
      const config = fakeConfig("serve", "development");
      const plugin = await startPlugin(config, fakeServer(), scanFixture("invalid-inline.fixture.tsx"));
      vi.clearAllMocks();

      await hotUpdate(plugin, `${root}/src/fixtures/invalid-inline.fixture.tsx`);

      expect(config.logger.error).toHaveBeenCalledWith(expect.stringContaining("height: 5emm"));
    });

    // Vite's client clears the error overlay on every update, so an update would hide the build error.
    it("sends the build error and holds back Vite's update when a rebuild fails", async () => {
      const server = fakeServer();
      const plugin = await startPlugin(fakeConfig("serve", "development"), server, scanFixture("invalid-inline.fixture.tsx"));
      vi.clearAllMocks();

      const result = await hotUpdate(plugin, `${root}/src/fixtures/invalid-inline.fixture.tsx`, {
        modules: [{ id: "invalid-inline.fixture.tsx" }],
      });

      expect(result).toEqual([]);
      expect(server.ws.send).toHaveBeenCalledWith({
        type: "error",
        err: expect.objectContaining({ message: expect.stringContaining("height: 5emm") }),
      });
    });

    // While the build failed, the browser kept older code than the files on disk, so a module update isn't enough.
    it("reloads the page on the save that fixes a failed rebuild", async () => {
      const fixture = "invalid-inline.fixture.tsx";
      const server = fakeServer();
      const plugin = await startPlugin(fakeConfig("serve", "development"), server, scanFixture(fixture));
      const file = `${root}/src/fixtures/${fixture}`;
      await hotUpdate(plugin, file);
      vi.clearAllMocks();

      await withFixtureSource(fixture, "export const Box = () => <div class={css({ height: \"5em\" })} />;", async () => {
        const result = await hotUpdate(plugin, file, { modules: [{ id: fixture }] });

        expect(result).toEqual([]);
        expect(server.ws.send).toHaveBeenCalledWith({ type: "full-reload" });
        // Later saves go back to normal updates.
        expect(await hotUpdate(plugin, file, { modules: [{ id: fixture }] })).toBeUndefined();
      });
    });

    it("doesn't rebuild when a file that is neither scanned nor imported by a style module is saved", async () => {
      const plugin = await startPlugin(fakeConfig("serve", "development"), fakeServer(), defaultGlob);
      vi.clearAllMocks();

      // The default sourceExclude skips test files.
      const result = await hotUpdate(plugin, `${root}/src/components/buttons/Button.test.tsx`);

      expect(runnerImport).not.toHaveBeenCalled();
      expect(result).toBeUndefined();
    });

    // An app can scan a folder next to its root, as the playground scans the master components. The default
    // sourceExclude still skips the test files there.
    it("doesn't rebuild when a test file is saved in a scanned folder outside the root", async () => {
      const plugin = await startPlugin(fakeConfig("serve", "development"), fakeServer(), {
        sourceGlob: "{src,../../components}/**/*.{ts,tsx}",
      });
      vi.clearAllMocks();

      const result = await hotUpdate(plugin, resolve(root, "../../components/buttons/Button.test.tsx"));

      expect(runnerImport).not.toHaveBeenCalled();
      expect(result).toBeUndefined();
    });

    // "components/**" names the app's own components folder, so it must not skip the one next to the root.
    it("rebuilds when a file in a scanned folder outside the root is saved, despite a root-anchored exclusion", async () => {
      const plugin = await startPlugin(fakeConfig("serve", "development"), fakeServer(), {
        sourceGlob: "{src,../../components}/**/*.{ts,tsx}",
        sourceExclude: ["components/**"],
      });
      vi.clearAllMocks();

      await hotUpdate(plugin, resolve(root, "../../components/buttons/Button.tsx"));

      expect(runnerImport).toHaveBeenCalled();
    });

    // Vite calls hotUpdate once for each environment. The client one is enough, since the CSS is the same.
    it("rebuilds only for the client environment", async () => {
      const plugin = await startPlugin(fakeConfig("serve", "development"), fakeServer(), defaultGlob);
      vi.clearAllMocks();

      await hotUpdate(plugin, `${root}/src/App.tsx`, { environment: "ssr" });

      expect(runnerImport).not.toHaveBeenCalled();
    });

    it("leaves Vite's update alone when the class list didn't change", async () => {
      const plugin = await startPlugin(fakeConfig("serve", "development"), fakeServer(), defaultGlob);

      const result = await hotUpdate(plugin, `${root}/src/App.tsx`, { modules: [{ id: "App.tsx" }] });

      expect(result).toBeUndefined();
    });

    // The browser gets the new class list before the saved component runs again, so css() finds the new class.
    it("puts the virtual module first in the update when the class list changed", async () => {
      const fixture = "theme-import.fixture.tsx";
      const plugin = await startPlugin(fakeConfig("serve", "development"), fakeServer(), scanFixture(fixture));
      expect((await loadRuntimeModule(plugin)).classNames.some(cls => cls.startsWith("columnRuleColor_"))).toBe(true);

      await withFixtureSource(fixture, "export const Box = () => <div class={css({ width: \"12px\" })} />;", async () => {
        const appModule = { id: "theme-import.fixture.tsx" };
        const result = await hotUpdate(plugin, `${root}/src/fixtures/${fixture}`, { modules: [appModule] });

        expect(result).toEqual([runtimeModuleNode, appModule]);
        const { classNames } = await loadRuntimeModule(plugin);
        expect(classNames).toContain("width_[12px]");
        // The class from the fixture's old css() call is gone.
        expect(classNames.filter(cls => cls.startsWith("columnRuleColor_"))).toEqual([]);
      });
    });

    // A server-rendered app runs css() on the server too, with its own copy of the class list. Vite calls the client
    // hook first, so the server's update gets the list the client's rebuild made. Without it, the server's css()
    // would throw for the new class and fail the page.
    it("puts the virtual module first in the server's update when the client's rebuild changed the class list", async () => {
      const fixture = "theme-import.fixture.tsx";
      const plugin = await startPlugin(fakeConfig("serve", "development"), fakeServer(), scanFixture(fixture));
      await loadRuntimeModule(plugin, "ssr");
      const file = `${root}/src/fixtures/${fixture}`;
      const appModule = { id: "theme-import.fixture.tsx" };

      await withFixtureSource(fixture, "export const Box = () => <div class={css({ width: \"12px\" })} />;", async () => {
        await hotUpdate(plugin, file, { modules: [appModule] });
        vi.clearAllMocks();

        const result = await hotUpdate(plugin, file, { modules: [appModule], environment: "ssr" });

        expect(result).toEqual([runtimeModuleNode, appModule]);
        // The client's rebuild is enough: the server's update doesn't build again.
        expect(runnerImport).not.toHaveBeenCalled();
      });
    });

    // Vite drops the server's update for a save that a newer save overtook. The newer save's server update must
    // still bring the class list the older save changed.
    it("puts the virtual module in the server's update when an overtaken save changed the class list", async () => {
      const fixture = "theme-import.fixture.tsx";
      const plugin = await startPlugin(fakeConfig("serve", "development"), fakeServer(), scanFixture(fixture));
      await loadRuntimeModule(plugin, "ssr");
      const file = `${root}/src/fixtures/${fixture}`;
      const appModule = { id: "theme-import.fixture.tsx" };

      await withFixtureSource(fixture, "export const Box = () => <div class={css({ width: \"12px\" })} />;", async () => {
        await hotUpdate(plugin, file, { modules: [appModule] });
        await hotUpdate(plugin, file, { modules: [appModule] });

        const result = await hotUpdate(plugin, file, { modules: [appModule], environment: "ssr" });

        expect(result).toEqual([runtimeModuleNode, appModule]);
      });
    });

    // While the build is broken, the server takes Vite's update like a page without SSR would, so a page reload gets
    // the same code from the server and the browser. A class the save added has no rule in the last good list, so the
    // virtual module brings the build error, and the server's css() names it as the cause.
    it("puts the virtual module in the server's update while the last rebuild failed", async () => {
      const fixture = "theme-import.fixture.tsx";
      const plugin = await startPlugin(fakeConfig("serve", "development"), fakeServer(), scanFixture(fixture));
      await loadRuntimeModule(plugin, "ssr");
      const file = `${root}/src/fixtures/${fixture}`;
      const appModule = { id: "theme-import.fixture.tsx" };

      await withFixtureSource(fixture, "export const Box = () => <div class={css({ height: \"5emm\" })} />;", async () => {
        expect(await hotUpdate(plugin, file, { modules: [appModule] })).toEqual([]);

        const result = await hotUpdate(plugin, file, { modules: [appModule], environment: "ssr" });

        expect(result).toEqual([runtimeModuleNode, appModule]);
      });
    });

    // The server loaded the virtual module with the build error. The save that fixes the build reloads the browser,
    // and the server's update brings the new class list without the error.
    it("puts the virtual module in the server's update when a save fixes a failed build", async () => {
      const fixture = "theme-import.fixture.tsx";
      const server = fakeServer();
      const plugin = await startPlugin(fakeConfig("serve", "development"), server, scanFixture(fixture));
      const file = `${root}/src/fixtures/${fixture}`;
      const appModule = { id: "theme-import.fixture.tsx" };

      await withFixtureSource(fixture, "export const Box = () => <div class={css({ height: \"5emm\" })} />;", async () => {
        await hotUpdate(plugin, file, { modules: [appModule] });
        await hotUpdate(plugin, file, { modules: [appModule], environment: "ssr" });
        expect((await loadRuntimeModule(plugin, "ssr")).buildError).toContain("height: 5emm");
      });

      await withFixtureSource(fixture, "export const Box = () => <div class={css({ height: \"5em\" })} />;", async () => {
        vi.clearAllMocks();
        expect(await hotUpdate(plugin, file, { modules: [appModule] })).toEqual([]);
        expect(server.ws.send).toHaveBeenCalledWith({ type: "full-reload" });

        const result = await hotUpdate(plugin, file, { modules: [appModule], environment: "ssr" });

        expect(result).toEqual([runtimeModuleNode, appModule]);
        const fixed = await loadRuntimeModule(plugin, "ssr");
        expect(fixed.buildError).toBeNull();
        expect(fixed.classNames).toContain("height_[5em]");
      });
    });

    it("leaves the server's update alone when the server has the newest class list", async () => {
      const plugin = await startPlugin(fakeConfig("serve", "development"), fakeServer(), defaultGlob);
      await loadRuntimeModule(plugin, "ssr");
      const appModule = { id: "App.tsx" };
      await hotUpdate(plugin, `${root}/src/App.tsx`, { modules: [appModule] });

      const result = await hotUpdate(plugin, `${root}/src/App.tsx`, { modules: [appModule], environment: "ssr" });

      expect(result).toBeUndefined();
    });
  });

  describe("the virtual module", () => {
    // A failed build keeps the last good class list, so css() still finds the classes that have rules. The build
    // error lets css() explain why a class the app added since then has none.
    it("keeps the last good class list and adds the build error when a dev rebuild fails", async () => {
      const fixture = "theme-import.fixture.tsx";
      const plugin = await startPlugin(fakeConfig("serve", "development"), fakeServer(), scanFixture(fixture));
      const file = `${root}/src/fixtures/${fixture}`;
      const good = await loadRuntimeModule(plugin);
      expect(good.buildError).toBeNull();

      await withFixtureSource(fixture, "export const Box = () => <div class={css({ height: \"5emm\" })} />;", async () => {
        await hotUpdate(plugin, file);

        const failed = await loadRuntimeModule(plugin);
        expect(failed.classNames).toEqual(good.classNames);
        expect(failed.buildError).toContain("height: 5emm");
      });

      await hotUpdate(plugin, file);
      expect((await loadRuntimeModule(plugin)).buildError).toBeNull();
    });

    it("lists every class in generated.css", async () => {
      const plugin = await startPlugin(fakeConfig("serve", "test"), undefined, defaultGlob);

      const { classNames } = await loadRuntimeModule(plugin);

      // From disabledStyles in elements.styles.ts.
      expect(classNames).toContain("pointerEvents_[none]");
      expect(classNames.length).toBe(new Set(classNames).size);
    });

    it("has only the shorthands the app uses", async () => {
      const plugin = await startPlugin(fakeConfig("serve", "test"), undefined, defaultGlob);

      const { shorthands } = await loadRuntimeModule(plugin);

      // Card.tsx sets padding. Nothing in the app sets columnRule.
      expect(shorthands.padding).toEqual(buildShorthandTable().padding);
      expect(shorthands).not.toHaveProperty("columnRule");
    });

    it("waits for the build that is running", async () => {
      const plugin = designEnginePlugin(defaultGlob);
      const config = fakeConfig("serve", "test");
      await (plugin.configResolved as (config: ResolvedConfig) => Promise<void>)(config as unknown as ResolvedConfig);
      const build = buildStart(plugin, config);

      const { classNames } = await loadRuntimeModule(plugin);

      expect(classNames).toContain("pointerEvents_[none]");
      await build;
    });

    it("resolves only its own id", () => {
      const plugin = designEnginePlugin();
      const resolveId = plugin.resolveId as (id: string) => string | undefined;

      expect(resolveId("virtual:design-engine")).toBe(resolvedRuntimeModuleId);
      expect(resolveId("./css")).toBeUndefined();
    });
  });

  // Vitest loads vite.config.ts with command "serve", so only the mode tells a test run from pnpm dev.
  it("throws in pnpm test, so the test run fails", async () => {
    await expect(startPlugin(fakeConfig("serve", "test"))).rejects.toThrow("width: 10pxx");
  });

  it("throws in pnpm build, so the build fails", async () => {
    await expect(startPlugin(fakeConfig("build", "production"))).rejects.toThrow("width: 10pxx");
  });

  describe("style modules", () => {
    it("validates every style in a module, and names the file and export in each error", async () => {
      const result = startPlugin(fakeConfig("serve", "test"));

      await expect(result).rejects.toThrow("style \"src/fixtures/bad.fixture.ts#badStyle\": width: 10pxx");
      await expect(result).rejects.toThrow("style \"src/fixtures/bad.fixture.ts#badGroup.md\": height: 5emm");
    });

    // The default globs cover the Design Engine folder, so elements.styles.ts needs no registration, even outside src.
    it("finds elements.styles.ts with the default glob and writes rules for a style with no condition keys", async () => {
      await startPlugin(fakeConfig("serve", "test"), undefined, defaultGlob);

      // disabledStyles has only CSS properties, no "_" or "@" keys.
      expect(generatedCSS()).toContain(".pointerEvents_\\[none\\]{pointer-events:none}");
    });

    it("writes rules for each style inside a group", async () => {
      await startPlugin(fakeConfig("serve", "test"), undefined, defaultGlob);

      // elementSizes.xl is the only style with paddingInline set to sizes[8].
      expect(generatedCSS()).toContain(`{padding-inline:${theme.sizes[8]}}`);
    });
  });

  describe("inline styles", () => {
    it("fails pnpm build on a runtime value in a css() call, with the file, line, expression, and both fixes", async () => {
      await expect(startPlugin(fakeConfig("build", "production"), undefined, scanFixture("dynamic.fixture.tsx")))
        .rejects.toThrow([
          "design-engine: can't resolve a style value at build time",
          "  src/fixtures/dynamic.fixture.tsx:8:28",
          "  width: `${pct()}%`",
          "  The value depends on pct(), which is only known at runtime.",
          "  Fix: use a CSS variable set in `style`, or a lookup object.",
          "  See \"Dynamic values\" in the @thega/design-engine README: https://www.npmjs.com/package/@thega/design-engine#dynamic-values",
        ].join("\n"));
    });

    it("validates inline styles, and names the file and position in each error", async () => {
      await expect(startPlugin(fakeConfig("build", "production"), undefined, scanFixture("invalid-inline.fixture.tsx")))
        .rejects.toThrow("style \"src/fixtures/invalid-inline.fixture.tsx:5:42\": height: 5emm");
    });

    it("resolves theme imported from the Design Engine's theme file, as a file inside the engine imports it", async () => {
      await startPlugin(fakeConfig("serve", "test"), undefined, scanFixture("theme-import.fixture.tsx"));

      expect(generatedCSS()).toContain(`{column-rule-color:${theme.colors.surfaceInternalBorderColor}}`);
    });

    it("fails pnpm build on a raw palette color imported from theme.ts", async () => {
      await expect(startPlugin(fakeConfig("build", "production"), undefined, scanFixture("palette-import.fixture.tsx")))
        .rejects.toThrow([
          "design-engine: use a color token from `theme.colors`",
          "  src/fixtures/palette-import.fixture.tsx:6:54",
          "  palette",
          "  palette reads `palette` from \"@/design-engine/styles/theme\", and styles can only read `theme` from theme.ts.",
        ].join("\n"));
    });

    // The plugin reads a style module's exports directly, so no css() call reads the raw color.
    it("fails pnpm build on a style module that exports a raw palette color", async () => {
      const fixture = "src/fixtures/palette-module.fixture.ts";
      await expect(startPlugin(fakeConfig("build", "production"), undefined, {
        ...scanFixture("palette-module.fixture.ts"),
        styleModulesGlob: fixture,
      }))
        .rejects.toThrow([
          "design-engine: use a color token from `theme.colors`",
          `  ${fixture}:4:10`,
          "  palette",
          "  palette reads `palette` from \"@/design-engine/styles/theme\", and styles can only read `theme` from theme.ts.",
        ].join("\n"));
    });

    it("scans the app and writes rules for its inline styles and cssOverrides", async () => {
      await startPlugin(fakeConfig("serve", "test"), undefined, defaultGlob);

      // Only the mobile header in App.tsx sets this z-index.
      expect(generatedCSS()).toContain("{z-index:100}");
      // Card.tsx reads its padding from the theme.
      expect(generatedCSS()).toContain(`{padding:${theme.sizes[12]}}`);
    });

    // colorModes is not in theme, so the plugin passes it to buildCSS on its own. Without it, every color class
    // points at a variable that doesn't exist.
    it("writes the app's color token variables", async () => {
      await startPlugin(fakeConfig("serve", "test"), undefined, defaultGlob);

      expect(generatedCSS()).toContain(`--colors-canvasBackgroundColor:${light.canvasBackgroundColor}`);
      // Checks the variable anywhere in the dark rule, so reordering the tokens in theme.ts doesn't break the test.
      const darkRule = generatedCSS().match(/\[data-theme="dark"\]\{[^}]*\}/)?.[0];
      expect(darkRule).toContain("color-scheme:dark");
      expect(darkRule).toContain(`--colors-canvasBackgroundColor:${dark.canvasBackgroundColor}`);
    });
  });

  // Lightning CSS keeps a fallback only when a browser in its list needs it. It can run twice: css.transformer
  // "lightningcss" processes the CSS for css.lightningcss.targets, which Vite fills with its own default browsers when
  // the app doesn't set them, and the minifier uses build.cssTarget, where "esnext" means no browsers.
  describe("the removed fallbacks warning", () => {
    const fallback = scanFixture("fallback.fixture.tsx");
    const esnext: FakeBuild = { cssMinify: "lightningcss", cssTarget: "esnext" };
    const transformer: FakeCSS = { transformer: "lightningcss" };
    const transformerWithTargets: FakeCSS = { transformer: "lightningcss", lightningcss: { targets: { safari: 15 << 16 } } };
    const header = "design-engine: this build removes firstThatWorks() fallbacks from the CSS.";
    const transformerReason = "  - css.transformer is \"lightningcss\" and css.lightningcss.targets isn't set, so Lightning CSS processes "
      + "the CSS for Vite's default browsers and removes every fallback they don't need.";
    const minifierReason = "  - build.cssTarget has no browser targets, so Vite's CSS minifier removes every fallback.";
    const footer = [
      "  Set build.cssTarget in vite.config.ts to the browsers you support, such as [\"chrome100\", \"edge100\", \"firefox100\", \"safari15\", \"ios15\"],",
      "  and css.lightningcss.targets to the same browsers when css.transformer is \"lightningcss\".",
      "  See \"Production builds\" in the @thega/design-engine README: https://www.npmjs.com/package/@thega/design-engine#production-builds",
    ];

    it("warns in pnpm build when a fallback is used and cssTarget is esnext", async () => {
      const config = fakeConfig("build", "production", esnext);
      await startPlugin(config, undefined, fallback);

      expect(config.logger.warn).toHaveBeenCalledOnce();
      expect(config.logger.warn).toHaveBeenCalledWith([header, minifierReason, ...footer].join("\n"));
    });

    it("warns when css.transformer is lightningcss and the app doesn't set css.lightningcss.targets", async () => {
      const config = fakeConfig("build", "production", undefined, transformer);
      await startPlugin(config, undefined, fallback);

      expect(config.logger.warn).toHaveBeenCalledOnce();
      expect(config.logger.warn).toHaveBeenCalledWith([header, transformerReason, ...footer].join("\n"));
    });

    it("lists both reasons in one warning when both steps remove the fallbacks", async () => {
      const config = fakeConfig("build", "production", esnext, transformer);
      await startPlugin(config, undefined, fallback);

      expect(config.logger.warn).toHaveBeenCalledOnce();
      expect(config.logger.warn).toHaveBeenCalledWith([header, transformerReason, minifierReason, ...footer].join("\n"));
    });

    it("warns when cssMinify is true, which Vite resolves to Lightning CSS", async () => {
      const config = fakeConfig("build", "production", { cssMinify: true, cssTarget: ["esnext"] });
      await startPlugin(config, undefined, fallback);

      expect(config.logger.warn).toHaveBeenCalledOnce();
    });

    // `vite build --watch` runs buildStart again on every rebuild.
    it("warns once when buildStart runs again", async () => {
      const config = fakeConfig("build", "production", esnext);
      const plugin = await startPlugin(config, undefined, fallback);
      await buildStart(plugin, config);

      expect(config.logger.warn).toHaveBeenCalledOnce();
    });

    // Vite loads vite.config.ts once per environment, so the SSR build has its own copy of the plugin.
    it("doesn't warn from the SSR build, whose CSS doesn't reach the browser", async () => {
      const config = fakeConfig("build", "production", esnext, transformer);
      const plugin = designEnginePlugin(fallback);
      configHook(plugin)({ css: config.css } as UserConfig);
      await (plugin.configResolved as (config: ResolvedConfig) => Promise<void>)(config as unknown as ResolvedConfig);
      await buildStart(plugin, config, "server");

      expect(config.logger.warn).not.toHaveBeenCalled();
    });

    it.each([
      ["cssTarget lists browsers", { cssMinify: "lightningcss" as const, cssTarget: ["esnext", "safari15"] }, undefined],
      ["cssMinify is esbuild", { cssMinify: "esbuild" as const, cssTarget: "esnext" }, undefined],
      ["the CSS isn't minified", { cssMinify: false, cssTarget: "esnext" }, undefined],
      ["the app sets both lists", undefined, transformerWithTargets],
    ])("doesn't warn when %s", async (_name, build, css) => {
      const config = fakeConfig("build", "production", build, css);
      await startPlugin(config, undefined, fallback);

      expect(config.logger.warn).not.toHaveBeenCalled();
    });

    it("doesn't warn when nothing uses firstThatWorks()", async () => {
      const config = fakeConfig("build", "production", esnext, transformer);
      await startPlugin(config, undefined, scanFixture("theme-import.fixture.tsx"));

      expect(config.logger.warn).not.toHaveBeenCalled();
    });

    it("doesn't warn in pnpm dev", async () => {
      const config = fakeConfig("serve", "development", esnext, transformer);
      await startPlugin(config, fakeServer(), fallback);

      expect(config.logger.warn).not.toHaveBeenCalled();
    });
  });
});

describe("collectStyles", () => {
  it("reads an object with CSS properties or condition keys as a style, and looks inside any other object", () => {
    const fieldStyles = { color: "red", "&:hover": { boxShadow: "none" } };
    const hoverOnly = { "&:hover": { color: "blue" } };
    const md = { fontSize: "1rem" };

    expect(collectStyles({ fieldStyles, hoverOnly, elementSizes: { md } }, "a.styles.ts")).toEqual({
      "a.styles.ts#fieldStyles": fieldStyles,
      "a.styles.ts#hoverOnly": hoverOnly,
      "a.styles.ts#elementSizes.md": md,
    });
  });

  it("walks groups at any depth", () => {
    const primary = { color: "blue" };

    expect(collectStyles({ buttons: { solid: { primary } } }, "a.styles.ts")).toEqual({
      "a.styles.ts#buttons.solid.primary": primary,
    });
  });

  it("skips arrays and exports that are not objects", () => {
    expect(collectStyles({ name: "x", count: 2, fn: () => {}, list: ["red"], none: null }, "a.styles.ts")).toEqual({});
  });
});

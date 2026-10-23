// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { runnerImport, type ResolvedConfig, type ViteDevServer } from "vite";
import { resolve } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
import { buildShorthandTable, serializeShorthandTable } from "./shorthands";
import { theme } from "./theme";
import { collectStyles, cssEnginePlugin } from "./vite-plugin";

// The plugin writes generated.css and shorthands.generated.ts. The tests check what it does with errors and
// which files it writes, not the files themselves. globSync stays real, so the plugin finds real style modules.
// readFileSync returns "" for the two generated files and reads every other file, so the scanner sees the real
// source.
vi.mock("node:fs", async (importOriginal) => {
  const fs = await importOriginal<typeof import("node:fs")>();
  return {
    ...fs,
    existsSync: vi.fn(() => true),
    readFileSync: vi.fn((path: string, ...rest: [BufferEncoding]) =>
      /(generated\.css|shorthands\.generated\.ts)$/.test(String(path)) ? "" : fs.readFileSync(path, ...rest)),
    writeFileSync: vi.fn(),
  };
});
// runnerImport stays real. The spy lets a test check whether a rebuild started.
vi.mock("vite", async (importOriginal) => {
  const vite = await importOriginal<typeof import("vite")>();
  return { ...vite, runnerImport: vi.fn(vite.runnerImport) };
});

// The admin app root, so the plugin's glob and imports run against the real files.
const root = resolve(import.meta.dirname, "../..");
const outPath = resolve(root, "src/css-engine/css/generated.css");
// Matches only fixtures/bad.fixture.ts, whose styles all have invalid values.
const badModulesGlob = "src/css-engine/fixtures/*.fixture.ts";
// No styleModulesGlob, so the plugin uses its default glob and finds the real style modules.
const defaultGlob = {};
// Scans one fixture source file. The default sourceExclude skips fixtures, so these options clear it.
function scanFixture(name: string): Parameters<typeof cssEnginePlugin>[0] {
  return { sourceGlob: `src/css-engine/fixtures/${name}`, sourceExclude: [] };
}

type ConnectHandler = (data: unknown, client: { send: (payload: unknown) => void }) => void;
type FileHandler = (file: string) => void;

function fakeConfig(command: "serve" | "build", mode: string) {
  // The "@" alias from vite.config.ts, in the array form Vite resolves it to.
  const alias = [{ find: "@", replacement: resolve(root, "src") }];
  return { command, mode, root, resolve: { alias }, logger: { error: vi.fn() } };
}

function fakeServer() {
  const connectHandlers: ConnectHandler[] = [];
  const fileHandlers: Record<string, FileHandler[]> = {};
  return {
    connectHandlers,
    // Calls the plugin's watcher handlers, as if Vite saw this file event.
    emitFileEvent(event: string, file: string): void {
      for (const handler of fileHandlers[event] ?? []) handler(file);
    },
    ws: {
      send: vi.fn(),
      on: vi.fn((event: string, handler: ConnectHandler) => {
        if (event === "vite:client:connect") connectHandlers.push(handler);
      }),
    },
    watcher: {
      on: vi.fn((event: string, handler: FileHandler) => {
        (fileHandlers[event] ??= []).push(handler);
      }),
    },
  };
}

// Runs the plugin's hooks in the order Vite calls them.
async function startPlugin(
  config: ReturnType<typeof fakeConfig>,
  server?: ReturnType<typeof fakeServer>,
  options: Parameters<typeof cssEnginePlugin>[0] = { styleModulesGlob: badModulesGlob },
): Promise<void> {
  const plugin = cssEnginePlugin(options);
  (plugin.configResolved as (config: ResolvedConfig) => void)(config as unknown as ResolvedConfig);
  if (server) (plugin.configureServer as (server: ViteDevServer) => void)(server as unknown as ViteDevServer);
  await (plugin.buildStart as () => Promise<void>)();
}

// The text the plugin wrote to generated.css.
function generatedCSS(): string {
  const call = vi.mocked(writeFileSync).mock.calls.find(([path]) => path === outPath);
  return String(call?.[1]);
}

describe("cssEnginePlugin", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("in pnpm dev", () => {
    it("logs the error and sends it to the error overlay instead of throwing", async () => {
      const config = fakeConfig("serve", "development");
      const server = fakeServer();

      await expect(startPlugin(config, server)).resolves.toBeUndefined();
      expect(config.logger.error).toHaveBeenCalledWith(expect.stringContaining("width: 10pxx"));
      expect(server.ws.send).toHaveBeenCalledWith({
        type: "error",
        err: expect.objectContaining({ message: expect.stringContaining("width: 10pxx"), plugin: "css-engine" }),
      });
    });

    it("sends the error to a browser that connects after the build", async () => {
      const server = fakeServer();
      await startPlugin(fakeConfig("serve", "development"), server);
      const client = { send: vi.fn() };

      for (const handler of server.connectHandlers) handler(undefined, client);

      expect(client.send).toHaveBeenCalledWith({
        type: "error",
        err: expect.objectContaining({ message: expect.stringContaining("width: 10pxx") }),
      });
    });

    // A new or deleted style module changes the CSS, so the plugin rebuilds on those events as well as on a save.
    it.each(["add", "change", "unlink"])("rebuilds when a style module fires %s", async (event) => {
      const config = fakeConfig("serve", "development");
      const server = fakeServer();
      await startPlugin(config, server);
      vi.clearAllMocks();

      server.emitFileEvent(event, `${root}/src/css-engine/fixtures/bad.fixture.ts`);

      await vi.waitFor(() => expect(config.logger.error).toHaveBeenCalledWith(expect.stringContaining("width: 10pxx")));
    });

    it("rebuilds when a file that a style module imports is saved", async () => {
      const server = fakeServer();
      await startPlugin(fakeConfig("serve", "development"), server, defaultGlob);
      vi.clearAllMocks();

      // elements.styles.ts imports theme.ts.
      server.emitFileEvent("change", `${root}/src/css-engine/theme.ts`);

      await vi.waitFor(() => expect(writeFileSync).toHaveBeenCalledWith(outPath, expect.any(String), "utf-8"));
    });

    // The scanner reads every source file under src/, so saving one can change the CSS.
    it("rebuilds and reports an invalid inline value when a source file is saved", async () => {
      const config = fakeConfig("serve", "development");
      const server = fakeServer();
      await startPlugin(config, server, scanFixture("invalid-inline.fixture.tsx"));
      vi.clearAllMocks();

      server.emitFileEvent("change", `${root}/src/css-engine/fixtures/invalid-inline.fixture.tsx`);

      await vi.waitFor(() => expect(config.logger.error).toHaveBeenCalledWith(expect.stringContaining("height: 5emm")));
    });

    it("doesn't rebuild when a file that is neither scanned nor imported by a style module is saved", async () => {
      const server = fakeServer();
      await startPlugin(fakeConfig("serve", "development"), server, defaultGlob);
      vi.clearAllMocks();

      // The default sourceExclude skips test files.
      server.emitFileEvent("change", `${root}/src/components/buttons/Button.test.tsx`);

      // A rebuild imports the style modules before its first await, so a skipped rebuild shows up right away.
      expect(runnerImport).not.toHaveBeenCalled();
    });
  });

  describe("the shorthand table", () => {
    const tablePath = resolve(root, "src/css-engine/shorthands.generated.ts");
    const tableText = serializeShorthandTable(buildShorthandTable());

    it("writes shorthands.generated.ts at build start", async () => {
      await startPlugin(fakeConfig("serve", "development"), fakeServer());

      expect(writeFileSync).toHaveBeenCalledWith(tablePath, tableText, "utf-8");
    });

    it("leaves shorthands.generated.ts alone when the table hasn't changed", async () => {
      vi.mocked(readFileSync).mockReturnValueOnce(tableText);

      await startPlugin(fakeConfig("serve", "development"), fakeServer());

      expect(writeFileSync).not.toHaveBeenCalledWith(tablePath, expect.anything(), expect.anything());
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

      await expect(result).rejects.toThrow("style \"src/css-engine/fixtures/bad.fixture.ts#badStyle\": width: 10pxx");
      await expect(result).rejects.toThrow("style \"src/css-engine/fixtures/bad.fixture.ts#badGroup.md\": height: 5emm");
    });

    // The default glob is src/**/*.styles.ts, so elements.styles.ts needs no registration.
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
          "css-engine: can't resolve a style value at build time",
          "  src/css-engine/fixtures/dynamic.fixture.tsx:8:28",
          "  width: `${pct()}%`",
          "  The value depends on pct(), which is only known at runtime.",
          "  Fix: use a CSS variable set in `style`, or a lookup object.",
        ].join("\n"));
    });

    it("validates inline styles, and names the file and position in each error", async () => {
      await expect(startPlugin(fakeConfig("build", "production"), undefined, scanFixture("invalid-inline.fixture.tsx")))
        .rejects.toThrow("style \"src/css-engine/fixtures/invalid-inline.fixture.tsx:5:42\": height: 5emm");
    });

    it("resolves theme imported from the CSS engine's theme file, as a file inside the engine imports it", async () => {
      await startPlugin(fakeConfig("serve", "test"), undefined, scanFixture("theme-import.fixture.tsx"));

      expect(generatedCSS()).toContain(`{column-rule-color:${theme.colors.slate[300]}}`);
    });

    it("scans the real app and writes rules for its inline styles and cssOverrides", async () => {
      await startPlugin(fakeConfig("serve", "test"), undefined, defaultGlob);

      // Only the nav bar in App.tsx sets this background color.
      expect(generatedCSS()).toContain("{background-color:#282c34}");
      // Card.tsx reads its padding from the theme.
      expect(generatedCSS()).toContain(`{padding:${theme.sizes[12]}}`);
    });
  });
});

describe("collectStyles", () => {
  it("reads an object with CSS properties or condition keys as a style, and looks inside any other object", () => {
    const fieldStyles = { color: "red", ":hover": { boxShadow: "none" } };
    const hoverOnly = { ":hover": { color: "blue" } };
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

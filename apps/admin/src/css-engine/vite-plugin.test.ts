// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ResolvedConfig, ViteDevServer } from "vite";
import { readFileSync, writeFileSync } from "node:fs";
import { buildShorthandTable, serializeShorthandTable } from "./shorthands";
import { collectElementStyles, cssEnginePlugin } from "./vite-plugin";

// One style with an invalid value, so every build fails validation.
vi.mock("./element-styles", () => ({ badStyle: { width: "10pxx" } }));
// The plugin writes generated.css and shorthands.generated.ts. The tests check what it does with errors and
// which files it writes, not the files themselves.
vi.mock("node:fs", () => ({ existsSync: vi.fn(() => true), readFileSync: vi.fn(() => ""), writeFileSync: vi.fn() }));

type ConnectHandler = (data: unknown, client: { send: (payload: unknown) => void }) => void;

function fakeConfig(command: "serve" | "build", mode: string) {
  return { command, mode, root: "/app", logger: { error: vi.fn() } };
}

function fakeServer() {
  const connectHandlers: ConnectHandler[] = [];
  return {
    connectHandlers,
    ws: {
      send: vi.fn(),
      on: vi.fn((event: string, handler: ConnectHandler) => {
        if (event === "vite:client:connect") connectHandlers.push(handler);
      }),
    },
    watcher: { on: vi.fn() },
  };
}

// Runs the plugin's hooks in the order Vite calls them.
function startPlugin(config: ReturnType<typeof fakeConfig>, server?: ReturnType<typeof fakeServer>): void {
  const plugin = cssEnginePlugin();
  (plugin.configResolved as (config: ResolvedConfig) => void)(config as unknown as ResolvedConfig);
  if (server) (plugin.configureServer as (server: ViteDevServer) => void)(server as unknown as ViteDevServer);
  (plugin.buildStart as () => void)();
}

describe("cssEnginePlugin", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("in pnpm dev", () => {
    it("logs the error and sends it to the error overlay instead of throwing", () => {
      const config = fakeConfig("serve", "development");
      const server = fakeServer();

      expect(() => startPlugin(config, server)).not.toThrow();
      expect(config.logger.error).toHaveBeenCalledWith(expect.stringContaining("width: 10pxx"));
      expect(server.ws.send).toHaveBeenCalledWith({
        type: "error",
        err: expect.objectContaining({ message: expect.stringContaining("width: 10pxx"), plugin: "css-engine" }),
      });
    });

    it("sends the error to a browser that connects after the build", () => {
      const server = fakeServer();
      startPlugin(fakeConfig("serve", "development"), server);
      const client = { send: vi.fn() };

      for (const handler of server.connectHandlers) handler(undefined, client);

      expect(client.send).toHaveBeenCalledWith({
        type: "error",
        err: expect.objectContaining({ message: expect.stringContaining("width: 10pxx") }),
      });
    });
  });

  describe("the shorthand table", () => {
    const tablePath = "/app/src/css-engine/shorthands.generated.ts";
    const tableText = serializeShorthandTable(buildShorthandTable());

    it("writes shorthands.generated.ts at build start", () => {
      startPlugin(fakeConfig("serve", "development"), fakeServer());

      expect(writeFileSync).toHaveBeenCalledWith(tablePath, tableText, "utf-8");
    });

    it("leaves shorthands.generated.ts alone when the table hasn't changed", () => {
      vi.mocked(readFileSync).mockReturnValueOnce(tableText);

      startPlugin(fakeConfig("serve", "development"), fakeServer());

      expect(writeFileSync).not.toHaveBeenCalledWith(tablePath, expect.anything(), expect.anything());
    });
  });

  // Vitest loads vite.config.ts with command "serve", so only the mode tells a test run from pnpm dev.
  it("throws in pnpm test, so the test run fails", () => {
    expect(() => startPlugin(fakeConfig("serve", "test"))).toThrow("width: 10pxx");
  });

  it("throws in pnpm build, so the build fails", () => {
    expect(() => startPlugin(fakeConfig("build", "production"))).toThrow("width: 10pxx");
  });
});

describe("collectElementStyles", () => {
  it("reads an object with CSS properties or condition keys as a style, and looks inside any other object", () => {
    const fieldStyles = { color: "red", _hover: { boxShadow: "none" } };
    const hoverOnly = { _hover: { color: "blue" } };
    const md = { fontSize: "1rem" };

    expect(collectElementStyles({ fieldStyles, hoverOnly, elementSizes: { md } })).toEqual({
      fieldStyles,
      hoverOnly,
      "elementSizes.md": md,
    });
  });
});

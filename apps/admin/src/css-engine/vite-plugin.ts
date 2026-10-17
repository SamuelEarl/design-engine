import { resolve } from "node:path";
import { writeFileSync, existsSync } from "node:fs";
import type { ErrorPayload, Plugin, ResolvedConfig, ViteDevServer } from "vite";
import * as elementStyles from "./element-styles";
import { theme } from "./theme";
import { global } from "./global";
import { buildCSS } from "./builder";
import type { StyleObject } from "./types";

// Collects every element style object, keyed by its export path ("fieldStyles", "elementSizes.md", etc.)
function collectElementStyles(): Record<string, StyleObject> {
  const styles: Record<string, StyleObject> = {};
  for (const [name, group] of Object.entries(elementStyles)) {
    if (group && typeof group === "object" && "base" in group) {
      // Top-level object with base styles (e.g. fieldStyles)
      styles[name] = group as StyleObject;
    }
    else if (group && typeof group === "object") {
      // Nested style objects (e.g. elementSizes.{xs,sm,md,lg,xl})
      for (const [key, styleObj] of Object.entries(group as Record<string, unknown>)) {
        if (styleObj && typeof styleObj === "object") {
          styles[`${name}.${key}`] = styleObj as StyleObject;
        }
      }
    }
  }
  return styles;
}

function buildAllCSS(): string {
  return buildCSS({ theme, global, styles: collectElementStyles() });
}

export function cssEnginePlugin(): Plugin {
  let config: ResolvedConfig;
  let outPath: string;
  let devServer: ViteDevServer | undefined;
  // The last dev build error. Each browser that connects gets it, so the overlay shows it after a reload.
  let lastError: ErrorPayload["err"] | undefined;

  // In `pnpm build` and `pnpm test` an error throws and fails the run. In `pnpm dev` it goes to the
  // terminal and Vite's error overlay instead, so the server stays up. Vitest runs with command "serve",
  // so the mode check keeps tests failing. Saving theme.ts, global.ts, or element-styles.ts restarts
  // the server, because vite.config.ts imports them, so this runs in buildStart.
  function writeCSS(): void {
    try {
      writeFileSync(outPath, buildAllCSS(), "utf-8");
      lastError = undefined;
    }
    catch (thrown) {
      if (config.command === "build" || config.mode === "test") throw thrown;
      const message = thrown instanceof Error ? thrown.message : String(thrown);
      lastError = { message, stack: "", plugin: "css-engine" };
      config.logger.error(message);
      devServer?.ws.send({ type: "error", err: lastError });
    }
  }

  return {
    name: "css-engine",

    configResolved(resolvedConfig: ResolvedConfig) {
      config = resolvedConfig;
      outPath = resolve(config.root, "src/css-engine/css/generated.css");
      if (!existsSync(outPath)) {
        writeFileSync(outPath, "/* generated */\n", "utf-8");
      }
    },

    buildStart() {
      writeCSS();
    },

    configureServer(server) {
      devServer = server;
      server.ws.on("vite:client:connect", (_data, client) => {
        if (lastError) client.send({ type: "error", err: lastError });
      });
      server.watcher.on("change", (file: string) => {
        if (!file.includes("/src/") || !(file.endsWith(".ts") || file.endsWith(".tsx"))) return;
        writeCSS();
      });
    },
  };
}

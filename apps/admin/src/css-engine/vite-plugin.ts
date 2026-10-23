import { resolve } from "node:path";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import type { ErrorPayload, Plugin, ResolvedConfig, ViteDevServer } from "vite";
import * as elementStyles from "./element-styles";
import { theme } from "./theme";
import { global } from "./global";
import { buildCSS } from "./builder";
import { isConditionKey } from "./engine";
import { buildShorthandTable, serializeShorthandTable } from "./shorthands";
import type { StyleObject } from "./types";

// An object is a style if it has a CSS property with a string value, or a "_" or "@" key.
// Any other object is a group of styles, such as elementSizes.
function isStyle(obj: Record<string, unknown>): boolean {
  return Object.entries(obj).some(([key, value]) => typeof value === "string" || isConditionKey(key));
}

// Collects every element style object, keyed by its export path ("fieldStyles", "elementSizes.md", etc.)
export function collectElementStyles(exports: Record<string, unknown>): Record<string, StyleObject> {
  const styles: Record<string, StyleObject> = {};
  for (const [name, group] of Object.entries(exports)) {
    if (!group || typeof group !== "object") continue;
    if (isStyle(group as Record<string, unknown>)) {
      // A top-level style (e.g. fieldStyles)
      styles[name] = group as StyleObject;
      continue;
    }
    // Nested style objects (e.g. elementSizes.{xs,sm,md,lg,xl})
    for (const [key, styleObj] of Object.entries(group as Record<string, unknown>)) {
      if (styleObj && typeof styleObj === "object") {
        styles[`${name}.${key}`] = styleObj as StyleObject;
      }
    }
  }
  return styles;
}

// Skips the write when the text is the same, so a dev start doesn't make Vite reload the modules that import
// the file.
function writeIfChanged(path: string, text: string): void {
  if (existsSync(path) && readFileSync(path, "utf-8") === text) return;
  writeFileSync(path, text, "utf-8");
}

function buildAllCSS(): string {
  return buildCSS({ theme, global, styles: collectElementStyles(elementStyles) });
}

export function cssEnginePlugin(): Plugin {
  let config: ResolvedConfig;
  let outPath: string;
  let shorthandsPath: string;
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
      shorthandsPath = resolve(config.root, "src/css-engine/shorthands.generated.ts");
      if (!existsSync(outPath)) {
        writeFileSync(outPath, "/* generated */\n", "utf-8");
      }
    },

    // css() imports the shorthand table from shorthands.generated.ts, so the browser never loads mdn-data.
    // The table only changes with mdn-data or shorthands.ts, and changing shorthands.ts restarts the server,
    // so the file watcher doesn't rewrite it.
    buildStart() {
      writeIfChanged(shorthandsPath, serializeShorthandTable(buildShorthandTable()));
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

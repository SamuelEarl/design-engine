import { resolve } from "node:path";
import { writeFileSync, existsSync } from "node:fs";
import type { Plugin, ResolvedConfig } from "vite";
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
  let outPath: string;

  return {
    name: "css-engine",

    configResolved(config: ResolvedConfig) {
      outPath = resolve(config.root, "src/css-engine/css/generated.css");
      if (!existsSync(outPath)) {
        writeFileSync(outPath, "/* generated */\n", "utf-8");
      }
    },

    buildStart() {
      writeFileSync(outPath, buildAllCSS(), "utf-8");
    },

    configureServer(server) {
      server.watcher.on("change", (file: string) => {
        if (!file.includes("/src/") || !(file.endsWith(".ts") || file.endsWith(".tsx"))) return;
        // A validation error must not crash the dev server, so it goes to the terminal and Vite's error overlay.
        try {
          writeFileSync(outPath, buildAllCSS(), "utf-8");
        }
        catch (thrown) {
          const buildError = thrown instanceof Error ? thrown : new Error(String(thrown));
          server.config.logger.error(buildError.message);
          server.ws.send({ type: "error", err: { message: buildError.message, stack: buildError.stack ?? "", plugin: "css-engine" } });
        }
      });
    },
  };
}

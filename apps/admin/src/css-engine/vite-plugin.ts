import { resolve } from "node:path";
import { writeFileSync, existsSync } from "node:fs";
import type { Plugin, ResolvedConfig } from "vite";
import * as elementStyles from "./element-styles";
import { theme } from "./theme";
import { global } from "./global";
import { buildCSS } from "./builder";
import type { StyleObject } from "./types";

// Collects every element style object (fieldStyles, elementSizes.md, etc.)
function collectElementStyles(): StyleObject[] {
  const styles: StyleObject[] = [];
  for (const group of Object.values(elementStyles)) {
    if (group && typeof group === "object" && "base" in group) {
      // Top-level object with base styles (e.g. fieldStyles)
      styles.push(group as StyleObject);
    }
    else if (group && typeof group === "object") {
      // Nested style objects (e.g. elementSizes.{xs,sm,md,lg,xl})
      for (const styleObj of Object.values(group as Record<string, unknown>)) {
        if (styleObj && typeof styleObj === "object") {
          styles.push(styleObj as StyleObject);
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
        if (file.includes("/src/") && (file.endsWith(".ts") || file.endsWith(".tsx"))) {
          writeFileSync(outPath, buildAllCSS(), "utf-8");
        }
      });
    },
  };
}

import { resolve } from "node:path";
import { writeFileSync, existsSync } from "node:fs";
import type { Plugin, ResolvedConfig } from "vite";
import * as elementStyles from "./element-styles";
import { keyframes } from "./theme";
import { global } from "./global";
import { generateGlobalCSS, generateAtomicCSS, generateKeyframesCSS } from "./engine";

function buildAllCSS(): string {
  const globalCSS = generateGlobalCSS(global as Record<string, unknown>);

  // Collect all element recipe objects (fields, buttons.primary, etc.)
  const recipes: Record<string, unknown>[] = [];
  for (const group of Object.values(elementStyles)) {
    if (group && typeof group === "object" && "base" in group) {
      // Top-level recipe (e.g. elements.fields)
      recipes.push(group as Record<string, unknown>);
    }
    else if (group && typeof group === "object") {
      // Nested recipes (e.g. elements.buttons.{primary,secondary,tertiary})
      for (const recipe of Object.values(group as Record<string, unknown>)) {
        if (recipe && typeof recipe === "object") {
          recipes.push(recipe as Record<string, unknown>);
        }
      }
    }
  }

  const atomicCSS = generateAtomicCSS(recipes);
  const keyframesCSS = generateKeyframesCSS(keyframes as Record<string, Record<string, Record<string, unknown>>>);
  return [globalCSS, keyframesCSS, atomicCSS].filter(Boolean).join("\n");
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

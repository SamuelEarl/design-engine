import { resolve } from "node:path";
import { writeFileSync, existsSync } from "node:fs";
import type { Plugin, ResolvedConfig } from "vite";
import * as elementStyles from "./element-styles";
import { keyframes } from "./theme";
import { global } from "./global";
import { generateGlobalCSS, generateAtomicCSS, generateKeyframesCSS } from "./engine";

function buildAllCSS(): string {
  const globalCSS = generateGlobalCSS(global as Record<string, unknown>);

  // Collect all element style objects (fieldStyles, elementSizes.md, etc.)
  const styleObjs: Record<string, unknown>[] = [];
  for (const group of Object.values(elementStyles)) {
    if (group && typeof group === "object" && "base" in group) {
      // Top-level object with base styles (e.g. fieldStyles)
      styleObjs.push(group as Record<string, unknown>);
    }
    else if (group && typeof group === "object") {
      // Nested style objects (e.g. elementSizes.{xs,sm,md,lg,xl})
      for (const styleObj of Object.values(group as Record<string, unknown>)) {
        if (styleObj && typeof styleObj === "object") {
          styleObjs.push(styleObj as Record<string, unknown>);
        }
      }
    }
  }

  const atomicCSS = generateAtomicCSS(styleObjs);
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

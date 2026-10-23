import { matchesGlob, relative, resolve } from "node:path";
import { globSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { runnerImport } from "vite";
import type { ErrorPayload, Plugin, ResolvedConfig, ViteDevServer } from "vite";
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

// Arrays are objects too, but the walk skips them.
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

// Collects every style in a style module's exports, keyed by its file and export path, such as
// "src/css-engine/elements.styles.ts#elementSizes.md". The file is in the key because two modules can export
// the same name.
export function collectStyles(exports: Record<string, unknown>, file: string): Record<string, StyleObject> {
  const styles: Record<string, StyleObject> = {};
  function walk(obj: Record<string, unknown>, path: string): void {
    if (isStyle(obj)) {
      styles[`${file}#${path}`] = obj as StyleObject;
      return;
    }
    // A group, such as elementSizes. Groups can hold groups.
    for (const [key, value] of Object.entries(obj)) {
      if (isPlainObject(value)) walk(value, `${path}.${key}`);
    }
  }
  for (const [name, value] of Object.entries(exports)) {
    if (isPlainObject(value)) walk(value, name);
  }
  return styles;
}

// Imports every style module that matches the glob and collects its styles. runnerImport transforms the
// TypeScript and resolves extensionless imports such as "./theme". It starts a new module runner on each call,
// so a dev rebuild always sees the saved file. Also returns the absolute paths of the files the modules import,
// so the dev watcher knows which saves change the CSS.
async function loadStyleModules(
  config: ResolvedConfig,
  styleModulesGlob: string,
): Promise<{ styles: Record<string, StyleObject>; dependencies: string[] }> {
  // Sorted, so the styles keep the same order on every build.
  const files = globSync(styleModulesGlob, { cwd: config.root }).sort();
  const modules = await Promise.all(files.map(async (file) => {
    const { module, dependencies } = await runnerImport<Record<string, unknown>>(resolve(config.root, file), {
      root: config.root,
      resolve: { alias: config.resolve.alias },
      logLevel: "silent",
    });
    return { styles: collectStyles(module, file), dependencies };
  }));
  return {
    styles: Object.assign({}, ...modules.map((m) => m.styles)),
    dependencies: modules.flatMap((m) => m.dependencies),
  };
}

// Skips the write when the text is the same, so a dev start doesn't make Vite reload the modules that import
// the file.
function writeIfChanged(path: string, text: string): void {
  if (existsSync(path) && readFileSync(path, "utf-8") === text) return;
  writeFileSync(path, text, "utf-8");
}

export type CSSEngineOptions = {
  // A glob, relative to the Vite root. Every file that matches is a style module.
  styleModulesGlob?: string;
};

export function cssEnginePlugin({ styleModulesGlob = "src/**/*.styles.ts" }: CSSEngineOptions = {}): Plugin {
  let config: ResolvedConfig;
  let outPath: string;
  let shorthandsPath: string;
  let devServer: ViteDevServer | undefined;
  // The last dev build error. Each browser that connects gets it, so the overlay shows it after a reload.
  let lastError: ErrorPayload["err"] | undefined;
  // Counts builds, so a slow build that started earlier can't overwrite the CSS from a newer one.
  let buildCount = 0;
  // The files the style modules imported in the last build, such as theme.ts. Saving one changes the CSS.
  let styleDependencies = new Set<string>();

  function isStyleModule(file: string): boolean {
    return matchesGlob(relative(config.root, file), styleModulesGlob);
  }

  // In `pnpm build` and `pnpm test` an error throws and fails the run. In `pnpm dev` it goes to the
  // terminal and Vite's error overlay instead, so the server stays up. Vitest runs with command "serve",
  // so the mode check keeps tests failing. Saving theme.ts or global.ts restarts the server, because
  // vite.config.ts imports them, so this runs in buildStart. Saving a style module only triggers the
  // file watcher below.
  async function writeCSS(): Promise<void> {
    const build = ++buildCount;
    try {
      const { styles, dependencies } = await loadStyleModules(config, styleModulesGlob);
      if (build !== buildCount) return;
      // Set before buildCSS runs, so after a validation error, saving the fix in a dependency still rebuilds.
      styleDependencies = new Set(dependencies);
      writeFileSync(outPath, buildCSS({ theme, global, styles }), "utf-8");
      lastError = undefined;
    }
    catch (thrown) {
      if (config.command === "build" || config.mode === "test") throw thrown;
      if (build !== buildCount) return;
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
    async buildStart() {
      writeIfChanged(shorthandsPath, serializeShorthandTable(buildShorthandTable()));
      await writeCSS();
    },

    configureServer(server) {
      devServer = server;
      server.ws.on("vite:client:connect", (_data, client) => {
        if (lastError) client.send({ type: "error", err: lastError });
      });
      // A new or deleted style module changes the CSS too, not only a saved one. The glob check also covers a
      // style module whose last build failed, because it isn't in styleDependencies. Saving any other file
      // doesn't rebuild.
      for (const event of ["add", "change", "unlink"] as const) {
        server.watcher.on(event, (file: string) => {
          if (isStyleModule(file) || styleDependencies.has(file)) void writeCSS();
        });
      }
    },
  };
}

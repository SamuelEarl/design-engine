import { dirname, matchesGlob, relative, resolve, sep } from "node:path";
import { globSync, readFileSync, statSync, writeFileSync, existsSync } from "node:fs";
import { runnerImport } from "vite";
import type { ErrorPayload, Plugin, ResolvedConfig, ViteDevServer } from "vite";
import { theme } from "./theme";
import { global } from "./global";
import { buildCSS } from "./builder";
import { isConditionKey } from "./engine";
import { buildShorthandTable, serializeShorthandTable } from "./shorthands";
import { scanFile } from "./scanner";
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

// The CSS engine files the scanner reads imports from. Files outside the engine import `theme` and
// `elementStyles` from the entry point, and files inside it import `theme` from theme.ts.
const engineFiles = ["src/css-engine/index.ts", "src/css-engine/theme.ts"];

// Imports every style module that matches the glob, and the CSS engine files. runnerImport transforms
// the TypeScript and resolves extensionless imports such as "./theme". It starts a new module runner on each
// call, so a dev rebuild always sees the saved file. Returns each module's exports keyed by its path relative to
// the root, the styles collected from the style modules, and the absolute paths of the files the modules import,
// so the dev watcher knows which saves change the CSS.
async function loadStyleModules(
  config: ResolvedConfig,
  styleModulesGlob: string,
): Promise<{
  modules: Record<string, Record<string, unknown>>;
  styles: Record<string, StyleObject>;
  dependencies: string[];
}> {
  // Sorted, so the styles keep the same order on every build. Posix paths, so the `modules` keys match the paths
  // the import resolver returns.
  const files = globSync(styleModulesGlob, { cwd: config.root }).map(toPosixPath).sort();
  const load = (files: string[]) => Promise.all(files.map(async (file) => {
    const { module, dependencies } = await runnerImport<Record<string, unknown>>(resolve(config.root, file), {
      root: config.root,
      resolve: { alias: config.resolve.alias },
      logLevel: "silent",
    });
    return { file, module, dependencies };
  }));
  const [engine, styleModules] = await Promise.all([load(engineFiles), load(files)]);
  const loaded = [...engine, ...styleModules];
  return {
    modules: Object.fromEntries(loaded.map(({ file, module }) => [file, module])),
    styles: Object.assign({}, ...styleModules.map(({ file, module }) => collectStyles(module, file))),
    dependencies: loaded.flatMap((m) => m.dependencies),
  };
}

// Paths relative to the root use "/" on every platform, so the scanner's keys and errors match on Windows too.
function toPosixPath(path: string): string {
  return path.split(sep).join("/");
}

function toRootPath(root: string, path: string): string {
  return toPosixPath(relative(root, path));
}

// Resolves an import specifier the way Vite would for the scanner: Vite's aliases, then relative paths, then the
// extensions and index files TypeScript allows without an extension. Returns the path relative to the root, or
// undefined for a package import. It uses statSync rather than existsSync, so "./css-engine" finds the index
// file and not the folder.
function createImportResolver(config: ResolvedConfig): (specifier: string, importer: string) => string | undefined {
  return (specifier, importer) => {
    let path: string | undefined;
    for (const { find, replacement } of config.resolve.alias) {
      if (typeof find === "string" ? specifier === find || specifier.startsWith(`${find}/`) : find.test(specifier)) {
        path = specifier.replace(find, replacement);
        break;
      }
    }
    if (path === undefined && specifier.startsWith(".")) path = resolve(dirname(resolve(config.root, importer)), specifier);
    if (path === undefined) return undefined;
    const candidates = [path, `${path}.ts`, `${path}.tsx`, `${path}/index.ts`, `${path}/index.tsx`];
    const found = candidates.find((candidate) => statSync(candidate, { throwIfNoEntry: false })?.isFile());
    return found && toRootPath(config.root, found);
  };
}

// Scans every source file and returns its styles keyed by file and position, such as "src/App.tsx:30:20".
// Throws one error that lists every scan error in every file.
function scanSources(
  config: ResolvedConfig,
  files: string[],
  modules: Record<string, Record<string, unknown>>,
): Record<string, StyleObject> {
  const resolveImport = createImportResolver(config);
  const styles: Record<string, StyleObject> = {};
  const errors: string[] = [];
  for (const file of files) {
    const source = readFileSync(resolve(config.root, file), "utf-8");
    const result = scanFile({ source, file, modules, resolveImport });
    errors.push(...result.errors);
    for (const { style, line, column } of result.styles) {
      // One argument can give several styles, such as both branches of a ternary.
      const position = `${file}:${line}:${column}`;
      let styleKey = position;
      for (let n = 2; Object.hasOwn(styles, styleKey); n++) styleKey = `${position}#${n}`;
      styles[styleKey] = style;
    }
  }
  if (errors.length > 0) throw new Error(errors.join("\n\n"));
  return styles;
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
  // A glob, relative to the Vite root. The scanner reads css() calls and cssOverrides attributes in every file
  // that matches, unless it also matches a sourceExclude glob.
  sourceGlob?: string;
  // Globs for files the scanner skips. Tests and fixtures hold invalid styles on purpose.
  sourceExclude?: string[];
};

export function cssEnginePlugin({
  styleModulesGlob = "src/**/*.styles.ts",
  sourceGlob = "src/**/*.{ts,tsx}",
  sourceExclude = ["**/*.test.{ts,tsx}", "**/*.test-d.ts", "**/*.d.ts", "**/*.fixture.{ts,tsx}"],
}: CSSEngineOptions = {}): Plugin {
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

  // Takes a path relative to the root.
  function isScanned(file: string): boolean {
    return matchesGlob(file, sourceGlob) && !sourceExclude.some((glob) => matchesGlob(file, glob));
  }

  // In `pnpm build` and `pnpm test` an error throws and fails the run. In `pnpm dev` it goes to the
  // terminal and Vite's error overlay instead, so the server stays up. Vitest runs with command "serve",
  // so the mode check keeps tests failing. Saving theme.ts or global.ts restarts the server, because
  // vite.config.ts imports them, so this runs in buildStart. Saving a style module only triggers the
  // file watcher below.
  async function writeCSS(): Promise<void> {
    const build = ++buildCount;
    try {
      const { modules, styles, dependencies } = await loadStyleModules(config, styleModulesGlob);
      if (build !== buildCount) return;
      // Set before buildCSS runs, so after a validation error, saving the fix in a dependency still rebuilds.
      styleDependencies = new Set(dependencies);
      // Sorted, so the styles keep the same order on every build.
      const sources = globSync(sourceGlob, { cwd: config.root })
        .map(toPosixPath)
        .filter(isScanned)
        .sort();
      const inlineStyles = scanSources(config, sources, modules);
      // Skips an unchanged write, so saving a file with no style changes doesn't send a CSS update.
      writeIfChanged(outPath, buildCSS({ theme, global, styles: { ...styles, ...inlineStyles } }));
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
      // A new or deleted style module or source file changes the CSS too, not only a saved one. The glob check
      // also covers a style module whose last build failed, because it isn't in styleDependencies. Saving any
      // other file doesn't rebuild.
      for (const event of ["add", "change", "unlink"] as const) {
        server.watcher.on(event, (file: string) => {
          if (isStyleModule(file) || styleDependencies.has(file) || isScanned(toRootPath(config.root, file))) {
            void writeCSS();
          }
        });
      }
    },
  };
}

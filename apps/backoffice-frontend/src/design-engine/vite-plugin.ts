import { dirname, matchesGlob, relative, resolve, sep } from "node:path";
import { globSync, readFileSync, statSync, writeFileSync, existsSync } from "node:fs";
import { runnerImport } from "vite";
import type { ErrorPayload, Plugin, ResolvedConfig, ViteDevServer } from "vite";
import { colorModes, theme } from "./styles/theme";
import { base } from "./styles/base";
import { buildCSS, buildRuntimeData } from "./builder";
import type { RuntimeData } from "./builder";
import { isConditionKey } from "./engine";
import { scanFile, themeFile } from "./scanner";
import { missingClassEvent } from "./dev-events";
import type { MissingClassData } from "./dev-events";
import type { StyleObject } from "./types";

// An object is a style if it has a CSS property with a string value, or a ":" or "@" key.
// Any other object is a group of styles, such as elementSizes.
function isStyle(obj: Record<string, unknown>): boolean {
  return Object.entries(obj).some(([key, value]) => typeof value === "string" || isConditionKey(key));
}

// Arrays are objects too, but the walk skips them.
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

// Collects every style in a style module's exports, keyed by its file and export path, such as
// "src/design-engine/styles/elements.styles.ts#elementSizes.md". The file is in the key because two modules can export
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

// The Design Engine files the scanner reads imports from. Files outside the engine import `theme` and
// `elementStyles` from the entry point, and files inside it import `theme` from theme.ts.
const engineFiles = ["src/design-engine/index.ts", themeFile];

// Imports every style module that matches the glob, and the Design Engine files. runnerImport transforms
// the TypeScript and resolves extensionless imports such as "./styles/theme". It starts a new module runner on each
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
      plugins: [emptyRuntimeModulePlugin],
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
// undefined for a package import. It uses statSync rather than existsSync, so "./design-engine" finds the index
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

// The module css() imports in the browser. It holds the class list for the dev check and the shorthand table
// entries for the shorthands in use. The module exports plain literals, so a production build can drop the class
// list, because only a dev-only branch reads it.
const runtimeModuleId = "virtual:design-engine";
const resolvedRuntimeModuleId = `\0${runtimeModuleId}`;

function serializeRuntimeModule({ classNames, shorthands }: RuntimeData): string {
  return [
    `export const classNames = ${JSON.stringify(classNames)};`,
    `export const shorthands = ${JSON.stringify(shorthands)};`,
    "",
  ].join("\n");
}

// The virtual module text with no classes and no shorthands.
const emptyRuntimeModule = serializeRuntimeModule({ classNames: [], shorthands: {} });

// The resolveId hook for the virtual module. The \0 prefix tells other plugins not to process it.
function resolveRuntimeModuleId(id: string): string | undefined {
  if (id === runtimeModuleId) return resolvedRuntimeModuleId;
}

// index.ts imports css.ts, which imports the virtual module. runnerImport doesn't run this plugin, so it gets an
// empty virtual module. The scanner reads only `theme` and `elementStyles` from index.ts, so the build never
// calls that css().
const emptyRuntimeModulePlugin: Plugin = {
  name: "design-engine:empty-runtime-module",
  resolveId: resolveRuntimeModuleId,
  load(id: string) {
    if (id === resolvedRuntimeModuleId) return emptyRuntimeModule;
  },
};

// Skips the write when the text is the same, so a dev start doesn't make Vite reload the modules that import
// the file.
function writeIfChanged(path: string, text: string): void {
  if (existsSync(path) && readFileSync(path, "utf-8") === text) return;
  writeFileSync(path, text, "utf-8");
}

export type DesignEngineOptions = {
  // A glob, relative to the Vite root. Every file that matches is a style module.
  styleModulesGlob?: string;
  // A glob, relative to the Vite root. The scanner reads css() calls and cssOverrides attributes in every file
  // that matches, unless it also matches a sourceExclude glob.
  sourceGlob?: string;
  // Globs for files the scanner skips. Tests and fixtures hold invalid styles on purpose.
  sourceExclude?: string[];
};

export function designEnginePlugin({
  styleModulesGlob = "src/**/*.styles.ts",
  sourceGlob = "src/**/*.{ts,tsx}",
  sourceExclude = ["**/*.test.{ts,tsx}", "**/*.test-d.ts", "**/*.d.ts", "**/*.fixture.{ts,tsx}"],
}: DesignEngineOptions = {}): Plugin {
  let config: ResolvedConfig;
  let outPath: string;
  let devServer: ViteDevServer | undefined;
  // The last dev build error. Each browser that connects gets it, so the overlay shows it after a reload.
  let lastError: ErrorPayload["err"] | undefined;
  // Counts builds, so a slow build that started earlier can't overwrite the CSS from a newer one.
  let buildCount = 0;
  // The files the style modules imported in the last build, such as theme.ts. Saving one changes the CSS.
  let styleDependencies = new Set<string>();
  // The virtual module text from the last good build. Until a build succeeds, the class list is empty.
  let runtimeModule = emptyRuntimeModule;
  // The newest build, so the virtual module's load waits for it.
  let latestBuild: Promise<void> = Promise.resolve();
  // True after hotUpdate held back Vite's update because a rebuild failed. The browser then has older code than
  // the files on disk, so the save that fixes the build reloads the page.
  let heldBackUpdate = false;

  function isStyleModule(file: string): boolean {
    return matchesGlob(relative(config.root, file), styleModulesGlob);
  }

  // Takes a path relative to the root.
  function isScanned(file: string): boolean {
    return matchesGlob(file, sourceGlob) && !sourceExclude.some((glob) => matchesGlob(file, glob));
  }

  // In `pnpm build` and `pnpm test` an error throws and fails the run. In `pnpm dev` it goes to the
  // terminal and Vite's error overlay instead, so the server stays up. Vitest runs with command "serve",
  // so the mode check keeps tests failing. Saving theme.ts or base.ts restarts the server, because
  // vite.config.ts imports them, so this runs in buildStart. Saving a style module only triggers the
  // hotUpdate hook below.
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
      const allStyles = { ...styles, ...scanSources(config, sources, modules) };
      // Skips an unchanged write, so saving a file with no style changes doesn't send a CSS update.
      writeIfChanged(outPath, buildCSS({ theme, colorModes, base, styles: allStyles }));
      runtimeModule = serializeRuntimeModule(buildRuntimeData({ theme, styles: allStyles }));
      lastError = undefined;
    }
    catch (thrown) {
      if (config.command === "build" || config.mode === "test") throw thrown;
      if (build !== buildCount) return;
      const message = thrown instanceof Error ? thrown.message : String(thrown);
      lastError = { message, stack: "", plugin: "design-engine" };
      config.logger.error(message);
      devServer?.ws.send({ type: "error", err: lastError });
    }
  }

  return {
    name: "design-engine",

    configResolved(resolvedConfig: ResolvedConfig) {
      config = resolvedConfig;
      outPath = resolve(config.root, "src/design-engine/css/generated.css");
      if (!existsSync(outPath)) {
        writeFileSync(outPath, "/* generated */\n", "utf-8");
      }
    },

    async buildStart() {
      latestBuild = writeCSS();
      await latestBuild;
    },

    resolveId: resolveRuntimeModuleId,

    async load(id: string) {
      if (id !== resolvedRuntimeModuleId) return;
      await latestBuild;
      return runtimeModule;
    },

    configureServer(server) {
      devServer = server;
      server.ws.on("vite:client:connect", (_data, client) => {
        if (lastError) client.send({ type: "error", err: lastError });
      });
      server.ws.on(missingClassEvent, (data: MissingClassData, client) => {
        // When the last build failed, the class list may be empty, so css() reports classes that do have rules.
        // The build error is the real cause, so the overlay keeps it.
        if (lastError) {
          client.send({ type: "error", err: lastError });
          return;
        }
        config.logger.error(data.message);
        client.send({ type: "error", err: { message: data.message, stack: data.stack, plugin: "design-engine" } });
      });
    },

    // Rebuilds when a style module or a scanned source file is added, saved, or deleted, or when a file that a
    // style module imports is saved. The glob check also covers a style module whose last build failed, because
    // it isn't in styleDependencies. Saving any other file doesn't rebuild. Vite waits for this hook before it
    // sends the update. When the class list changed, the virtual module goes first in the update, so the browser
    // has the new list before the saved component runs again and css() checks its classes. The generated.css
    // write sends its own CSS-only update.
    async hotUpdate({ file, modules }) {
      if (this.environment.name !== "client") return;
      if (!isStyleModule(file) && !styleDependencies.has(file) && !isScanned(toRootPath(config.root, file))) return;
      const before = runtimeModule;
      latestBuild = writeCSS();
      await latestBuild;
      // writeCSS sent the build error to the overlay, and Vite's client clears the overlay on every update. So the
      // hook sends no update, and the browser keeps the last good code while the overlay shows the error.
      if (lastError) {
        heldBackUpdate = true;
        return [];
      }
      if (heldBackUpdate) {
        heldBackUpdate = false;
        devServer?.ws.send({ type: "full-reload" });
        return [];
      }
      if (runtimeModule === before) return;
      const runtime = this.environment.moduleGraph.getModuleById(resolvedRuntimeModuleId);
      // No browser has loaded the virtual module yet, so there is nothing to update.
      if (!runtime) return;
      return [runtime, ...modules];
    },
  };
}

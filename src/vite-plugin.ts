import { dirname, matchesGlob, resolve } from "node:path";
import { globSync, mkdirSync, readFileSync, statSync, writeFileSync, existsSync } from "node:fs";
import { runnerImport } from "vite";
import type { ErrorPayload, Plugin, ResolvedConfig, ViteDevServer } from "vite";
import { buildCSS, buildRuntimeData } from "./builder.ts";
import type { BuildInput, RuntimeData } from "./builder.ts";
import { checkConfig, toPosixPath, toRootPath } from "./app-folders.ts";
import type { RootPath } from "./app-folders.ts";
import { configFileName, generatedCSSFile } from "./config.ts";
import { docsLinks, seeDocs } from "./docs-links.ts";
import { usesFallbacks } from "./first-that-works.ts";
import { isConditionKey } from "./engine.ts";
import { scanFile } from "./scanner.ts";
import { missingClassEvent } from "./dev-events.ts";
import type { MissingClassData } from "./dev-events.ts";
import type { StyleObject } from "./types.ts";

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

// The files in the app's Design Engine folder. The plugin reads the theme and base from them and writes
// generated.css into css/.
type EngineFolder = {
  index: RootPath;
  themeFile: RootPath;
  baseFile: RootPath;
  generatedCSSFile: RootPath;
};

// Imports a file from the app with the app's aliases. runnerImport transforms the TypeScript and resolves
// extensionless imports such as "./styles/theme". It starts a new module runner on each call, so a dev rebuild
// always sees the saved file. It resolves its own config with configFile false, so it never loads vite.config.ts.
// The runner's "inline" environment leaves every package in node_modules to Node. The app's theme imports this
// package, whose css.js imports the virtual module, which Node can't load. So the runner transforms this package
// itself and the plugin below serves the virtual module. In the workspace the package is linked, so it never sat in
// node_modules, and `pnpm test:pack` checks an installed copy.
function importAppModule(config: AppContext, file: RootPath) {
  return runnerImport<Record<string, unknown>>(resolve(config.root, file), {
    root: config.root,
    resolve: { alias: config.resolve.alias },
    environments: { inline: { resolve: { noExternal: ["@thega/design-engine"] } } },
    logLevel: "silent",
    plugins: [emptyRuntimeModulePlugin],
  });
}

// Imports every style module that matches the globs, and the app's Design Engine files. Returns the theme and
// base, each module's exports keyed by its path relative to the root, the styles collected from the style modules,
// and the absolute paths of the loaded files and the files they import, so the dev watcher knows which saves
// change the CSS.
async function loadStyleModules(
  config: ResolvedConfig,
  styleModulesGlobs: string[],
  folder: EngineFolder,
): Promise<Pick<BuildInput, "theme" | "colorModes" | "base"> & {
  modules: Record<string, Record<string, unknown>>;
  styles: Record<string, StyleObject>;
  dependencies: string[];
}> {
  // Sorted and deduplicated, so the styles keep the same order on every build. Posix paths, so the `modules` keys
  // match the paths the import resolver returns.
  const files = [...new Set(styleModulesGlobs.flatMap((glob) => globSync(glob, { cwd: config.root })).map(toPosixPath))].sort();
  const load = async (file: RootPath) => {
    const { module, dependencies } = await importAppModule(config, file);
    return { file, module, dependencies };
  };
  const [index, theme, base, styleModules] = await Promise.all([
    load(folder.index),
    load(folder.themeFile),
    load(folder.baseFile),
    Promise.all(files.map(load)),
  ]);
  // The scanner reads imports from the index and theme files. Files outside the engine folder import `theme` and
  // `elementStyles` from the index, and files inside it import `theme` from theme.ts.
  const scannable = [index, theme, ...styleModules];
  const loaded = [...scannable, base];
  return {
    theme: theme.module.theme as BuildInput["theme"],
    colorModes: theme.module.colorModes as BuildInput["colorModes"],
    base: base.module.base as BuildInput["base"],
    modules: Object.fromEntries(scannable.map(({ file, module }) => [file, module])),
    styles: Object.assign({}, ...styleModules.map(({ file, module }) => collectStyles(module, file))),
    dependencies: loaded.flatMap((m) => [resolve(config.root, m.file), ...m.dependencies]),
  };
}

const configFilePath = configFileName as RootPath;

function isFile(path: string): boolean {
  return statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;
}

function isDirectory(path: string): boolean {
  return statSync(path, { throwIfNoEntry: false })?.isDirectory() ?? false;
}

// The parts of Vite's resolved config that importAppModule reads. The dsngn CLI passes its own, with no aliases.
type AppContext = Pick<ResolvedConfig, "root"> & { resolve: Pick<ResolvedConfig["resolve"], "alias"> };

// Reads the app's design-engine.config.ts, or returns undefined when the app has none. exported is the file's default
// export, unchecked: the dsngn CLI reads the config here too, and both check it with checkConfig.
export async function loadDesignEngineConfig(config: AppContext): Promise<{ exported: unknown } | undefined> {
  if (!isFile(resolve(config.root, configFilePath))) return undefined;
  const { module } = await importAppModule(config, configFilePath);
  return { exported: module.default };
}

// Checks the folder and the files the plugin needs, and returns their paths. Throws a clear error for a missing
// folder or file, because a wrong designEngineDirectory would otherwise fail later with an unrelated import error.
function resolveEngineFolder(root: string, dir: RootPath): EngineFolder {
  if (!isDirectory(resolve(root, dir))) {
    throw new Error(
      `design-engine: the Design Engine folder "${dir}" doesn't exist. Set designEngineDirectory in `
      + `${configFileName} to the folder that holds index.ts, css/, and styles/, relative to the app root.`,
    );
  }
  const inFolder = (file: string) => `${dir}/${file}` as RootPath;
  const folder: EngineFolder = {
    index: inFolder("index.ts"),
    themeFile: inFolder("styles/theme.ts"),
    baseFile: inFolder("styles/base.ts"),
    generatedCSSFile: inFolder(generatedCSSFile),
  };
  for (const file of [folder.index, folder.themeFile, folder.baseFile]) {
    if (!isFile(resolve(root, file))) {
      throw new Error(
        `design-engine: "${file}" doesn't exist. The Design Engine folder needs index.ts, styles/theme.ts, `
        + "and styles/base.ts.",
      );
    }
  }
  return folder;
}

// Resolves an import specifier the way Vite would for the scanner: Vite's aliases, then relative paths, then the
// extensions and index files TypeScript allows without an extension. Returns the path relative to the root, or
// undefined for a package import. It uses statSync rather than existsSync, so "./design-engine" finds the index
// file and not the folder.
function createImportResolver(config: ResolvedConfig): (specifier: string, importer: string) => RootPath | undefined {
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
    const found = candidates.find(isFile);
    return found === undefined ? undefined : toRootPath(config.root, found);
  };
}

// Scans every source file and returns its styles keyed by file and position, such as "src/App.tsx:30:20".
// Throws one error that lists every scan error in every file.
function scanSources(
  config: ResolvedConfig,
  files: RootPath[],
  modules: Record<string, Record<string, unknown>>,
  themeFile: RootPath,
): Record<string, StyleObject> {
  const resolveImport = createImportResolver(config);
  const styles: Record<string, StyleObject> = {};
  const errors: string[] = [];
  for (const file of files) {
    const source = readFileSync(resolve(config.root, file), "utf-8");
    const result = scanFile({ source, file, modules, themeFile, resolveImport });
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
// list, because only a dev-only branch reads it. In dev, buildError is the last build's error message, or null after
// a good build: a failed build keeps the last good class list, and css()'s error names the build error as the reason
// a class has no rule.
const runtimeModuleId = "virtual:design-engine";
const resolvedRuntimeModuleId = `\0${runtimeModuleId}`;

function serializeRuntimeModule({ classNames, shorthands }: RuntimeData, buildError: string | null = null): string {
  return [
    `export const classNames = ${JSON.stringify(classNames)};`,
    `export const shorthands = ${JSON.stringify(shorthands)};`,
    `export const buildError = ${JSON.stringify(buildError)};`,
    "",
  ].join("\n");
}

const emptyRuntimeData: RuntimeData = { classNames: [], shorthands: {} };
// The virtual module text with no classes and no shorthands.
const emptyRuntimeModule = serializeRuntimeModule(emptyRuntimeData);

// The resolveId hook for the virtual module. The \0 prefix tells other plugins not to process it.
function resolveRuntimeModuleId(id: string): string | undefined {
  if (id === runtimeModuleId) return resolvedRuntimeModuleId;
}

// The app's index.ts imports the package's css.ts, which imports the virtual module. runnerImport doesn't run this
// plugin, so it gets an empty virtual module. The scanner reads only `theme` and `elementStyles` from index.ts, so
// the build never calls that css().
const emptyRuntimeModulePlugin: Plugin = {
  name: "design-engine:empty-runtime-module",
  resolveId: resolveRuntimeModuleId,
  load(id: string) {
    if (id === resolvedRuntimeModuleId) return emptyRuntimeModule;
  },
};

// The error Vite's overlay shows. A build error has no useful stack, because it lists problems in the app's files.
function overlayError(message: string, stack = ""): ErrorPayload["err"] {
  return { message, stack, plugin: "design-engine" };
}

// Skips the write when the text is the same, so a dev start doesn't make Vite reload the modules that import
// the file.
function writeIfChanged(path: string, text: string): void {
  if (existsSync(path) && readFileSync(path, "utf-8") === text) return;
  writeFileSync(path, text, "utf-8");
}

export type DesignEngineOptions = {
  // Globs, relative to the Vite root. Every file that matches is a style module. Defaults to "src/**/*.styles.ts"
  // and the *.styles.ts files in the Design Engine folder, which can sit outside src.
  styleModulesGlob?: string | string[];
  // A glob, relative to the Vite root. The scanner reads css() calls and cssOverrides attributes in every file
  // that matches, unless it also matches a sourceExclude glob.
  sourceGlob?: string;
  // Globs for files the scanner skips. Tests and fixtures hold invalid styles on purpose. A glob that starts with
  // "**/" also skips files in the folders next to the root that sourceGlob reaches with "../".
  sourceExclude?: string[];
};

// Whether Vite's CSS minifier would remove every firstThatWorks() fallback in a build. The default minifier, Lightning
// CSS, keeps a fallback only when a browser in build.cssTarget needs it. Vite gives it no browsers when every
// cssTarget entry is "esnext", so it keeps only the last declaration of each property. cssMinify true means Lightning
// CSS, and esbuild keeps every declaration.
function minifierRemovesFallbacks({ cssMinify, cssTarget }: ResolvedConfig["build"]): boolean {
  if (cssMinify !== true && cssMinify !== "lightningcss") return false;
  return !cssTarget || [cssTarget].flat().every((target) => target === "esnext");
}

// The warning for a build whose CSS loses its firstThatWorks() fallbacks, or undefined when it keeps them. Lightning
// CSS can run twice, and each run has its own browser list:
// - css.transformer "lightningcss" processes the CSS in dev and build for css.lightningcss.targets. When the app
//   doesn't set them, Vite uses its own default browsers, which already support most fallback values.
// - The minifier uses build.cssTarget and ignores css.lightningcss.targets.
function removedFallbacksWarning(
  build: ResolvedConfig["build"],
  css: ResolvedConfig["css"],
  setsTransformTargets: boolean,
): string | undefined {
  const reasons: string[] = [];
  if (css.transformer === "lightningcss" && !setsTransformTargets) {
    reasons.push("css.transformer is \"lightningcss\" and css.lightningcss.targets isn't set, so Lightning CSS processes "
      + "the CSS for Vite's default browsers and removes every fallback they don't need.");
  }
  if (minifierRemovesFallbacks(build)) {
    reasons.push("build.cssTarget has no browser targets, so Vite's CSS minifier removes every fallback.");
  }
  if (reasons.length === 0) return undefined;
  return [
    "design-engine: this build removes firstThatWorks() fallbacks from the CSS.",
    ...reasons.map((reason) => `  - ${reason}`),
    "  Set build.cssTarget in vite.config.ts to the browsers you support, such as [\"chrome100\", \"edge100\", \"firefox100\", \"safari15\", \"ios15\"],",
    "  and css.lightningcss.targets to the same browsers when css.transformer is \"lightningcss\".",
    `  ${seeDocs(docsLinks.productionBuilds)}`,
  ].join("\n");
}

export function designEnginePlugin({
  styleModulesGlob,
  sourceGlob = "src/**/*.{ts,tsx}",
  sourceExclude = ["**/*.test.{ts,tsx}", "**/*.test-d.ts", "**/*.d.ts", "**/*.fixture.{ts,tsx}"],
}: DesignEngineOptions = {}): Plugin {
  let config: ResolvedConfig;
  let folder: EngineFolder;
  // folder.generatedCSSFile as an absolute path, for node:fs.
  let generatedCSSPath: string;
  let styleModulesGlobs: string[];
  let devServer: ViteDevServer | undefined;
  // The last dev build error. Each browser that connects gets it, so the overlay shows it after a reload.
  let lastError: ErrorPayload["err"] | undefined;
  // Counts builds, so a slow build that started earlier can't overwrite the CSS from a newer one.
  let buildCount = 0;
  // The files the style modules imported in the last build, such as theme.ts. Saving one changes the CSS.
  let styleDependencies = new Set<string>();
  // The class list and shorthand entries from the last good build. Until a build succeeds, they are empty.
  let runtimeData = emptyRuntimeData;
  // The virtual module text: the last good build's data, with the last build's error.
  let runtimeModule = emptyRuntimeModule;
  // The newest build, so the virtual module's load waits for it.
  let latestBuild: Promise<void> = Promise.resolve();
  // True after hotUpdate held back Vite's update because a rebuild failed. The browser then has older code than
  // the files on disk, so the save that fixes the build reloads the page.
  let heldBackUpdate = false;
  // The virtual module text each environment loaded last, by environment name. A server-rendered app's server has
  // its own copy, so hotUpdate compares the newest text with the server's copy to tell whether the server needs it.
  const loadedRuntimeModules = new Map<string, string>();
  // Whether the app's vite.config.ts, or another plugin, sets css.lightningcss.targets. Vite fills in its own default
  // once the config is resolved, so the config hook reads it before that.
  let setsTransformTargets = false;
  // True when the last pnpm build's styles use firstThatWorks(). Dev doesn't check.
  let buildUsesFallbacks = false;
  // True once the build warned that the fallbacks are removed. `vite build --watch` runs buildStart on every rebuild.
  let warnedRemovedFallbacks = false;

  function isStyleModule(file: RootPath): boolean {
    return styleModulesGlobs.some((glob) => matchesGlob(file, glob));
  }

  // A file in a folder next to the root, such as "../components/Button.test.tsx", starts with "../", which "**" never
  // matches. An exclusion that starts with "**/" is also checked without those segments, so "**/*.test.tsx" skips it
  // too. Other exclusions name folders in the root, so a sibling folder with the same name isn't skipped.
  function isScanned(file: RootPath): boolean {
    const withoutParentSegments = file.replace(/^(\.\.\/)+/, "");
    return matchesGlob(file, sourceGlob)
      && !sourceExclude.some((glob) =>
        matchesGlob(file, glob) || (glob.startsWith("**/") && matchesGlob(withoutParentSegments, glob)));
  }

  // In `pnpm build` and `pnpm test` an error throws and fails the run. In `pnpm dev` it goes to the
  // terminal and Vite's error overlay instead, so the server stays up. Vitest runs with command "serve",
  // so the mode check keeps tests failing. It loads theme.ts and base.ts on every build, so saving them
  // rebuilds through the hotUpdate hook below, like saving a style module.
  async function writeCSS(): Promise<void> {
    const build = ++buildCount;
    try {
      const { theme, colorModes, base, modules, styles, dependencies } = await loadStyleModules(
        config,
        styleModulesGlobs,
        folder,
      );
      if (build !== buildCount) return;
      // Set before buildCSS runs, so after a validation error, saving the fix in a dependency still rebuilds.
      styleDependencies = new Set(dependencies);
      // Sorted, so the styles keep the same order on every build.
      const sources = globSync(sourceGlob, { cwd: config.root })
        .map(toPosixPath)
        .filter(isScanned)
        .sort();
      const allStyles = { ...styles, ...scanSources(config, sources, modules, folder.themeFile) };
      // Skips an unchanged write, so saving a file with no style changes doesn't send a CSS update.
      writeIfChanged(generatedCSSPath, buildCSS({ theme, colorModes, base, styles: allStyles }));
      // The theme's tokens only name classes, so only what the stylesheet writes counts: the styles, base.ts and the
      // keyframes. A style that reads a fallback token holds the fallback itself.
      buildUsesFallbacks = config.command === "build" && usesFallbacks([allStyles, base, theme.keyframes]);
      runtimeData = buildRuntimeData({ theme, styles: allStyles });
      runtimeModule = serializeRuntimeModule(runtimeData);
      lastError = undefined;
    }
    catch (thrown) {
      if (config.command === "build" || config.mode === "test") throw thrown;
      if (build !== buildCount) return;
      const message = thrown instanceof Error ? thrown.message : String(thrown);
      lastError = overlayError(message);
      runtimeModule = serializeRuntimeModule(runtimeData, message);
      config.logger.error(message);
      devServer?.ws.send({ type: "error", err: lastError });
    }
  }

  // Starts a build and makes it the one the virtual module's load waits for.
  function rebuild(): Promise<void> {
    latestBuild = writeCSS();
    return latestBuild;
  }

  return {
    name: "design-engine",

    // The package imports the virtual module, which only this plugin serves. So Vite must not pre-bundle it, and an
    // SSR build must bundle it rather than leave it to Node, which can't load a virtual module. In the workspace
    // Vite already bundles it because it is linked, but an installed copy sits in node_modules.
    // The hook runs after the other plugins' config hooks, so the config it gets holds any css.lightningcss.targets
    // they set as well as the app's own.
    config: {
      order: "post",
      handler(userConfig) {
        setsTransformTargets = userConfig.css?.lightningcss?.targets !== undefined;
        return {
          optimizeDeps: { exclude: ["@thega/design-engine"] },
          ssr: { noExternal: ["@thega/design-engine"] },
        };
      },
    },

    // Saving design-engine.config.ts takes a server restart, because the folder is read here.
    async configResolved(resolvedConfig: ResolvedConfig) {
      config = resolvedConfig;
      const loaded = await loadDesignEngineConfig(config);
      if (loaded === undefined) {
        throw new Error(
          `design-engine: the app has no ${configFileName}. Run \`pnpm exec dsngn init\` in the app root to create it.`,
        );
      }
      folder = resolveEngineFolder(config.root, checkConfig(config.root, loaded.exported, "design-engine").designEngineDirectory);
      const dir = dirname(folder.index);
      styleModulesGlobs = styleModulesGlob === undefined
        ? ["src/**/*.styles.ts", `${dir}/**/*.styles.ts`]
        : [styleModulesGlob].flat();
      generatedCSSPath = resolve(config.root, folder.generatedCSSFile);
      if (!isDirectory(dirname(generatedCSSPath))) mkdirSync(dirname(generatedCSSPath), { recursive: true });
      if (!existsSync(generatedCSSPath)) {
        writeFileSync(generatedCSSPath, "/* generated */\n", "utf-8");
      }
    },

    async buildStart() {
      await rebuild();
      // Vite loads vite.config.ts once per environment, so an app with an SSR build has a copy of this plugin for
      // each one. Only the client build's CSS reaches the browser, so only its copy warns. buildUsesFallbacks is false
      // outside pnpm build, so dev and tests that call this hook directly never read the environment.
      if (!buildUsesFallbacks || warnedRemovedFallbacks) return;
      const { consumer, build } = this.environment.config;
      if (consumer !== "client") return;
      const warning = removedFallbacksWarning(build, config.css, setsTransformTargets);
      if (!warning) return;
      warnedRemovedFallbacks = true;
      config.logger.warn(warning);
    },

    resolveId: resolveRuntimeModuleId,

    async load(id: string) {
      if (id !== resolvedRuntimeModuleId) return;
      await latestBuild;
      loadedRuntimeModules.set(this.environment.name, runtimeModule);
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
        client.send({ type: "error", err: overlayError(data.message, data.stack) });
      });
    },

    // Rebuilds when a style module or a scanned source file is added, saved, or deleted, or when a file that a
    // style module imports is saved. The glob check also covers a style module whose last build failed, because
    // it isn't in styleDependencies. Saving any other file doesn't rebuild. Vite waits for this hook before it
    // sends the update. When the class list changed, the virtual module goes first in the update, so the browser
    // has the new list before the saved component runs again and css() checks its classes. The generated.css
    // write sends its own CSS-only update.
    //
    // In a server-rendered app the server has its own copy of the virtual module, and its css() checks classes too.
    // Vite runs every client hook before the other environments' hooks, so the server's hook doesn't rebuild: it
    // puts the server's virtual module first in the server's update when the server's copy is older than the
    // newest class list. Otherwise the server's css() would throw for a class the save added. It compares with the
    // server's copy, not with the list before this save, because Vite drops the server's update for a save that a
    // newer save overtook.
    //
    // While the last build failed, the browser keeps its old code, but the server still takes Vite's update, with the
    // last good class list and the build error. The overlay asks for a fix, not a reload, but a reload then gets the
    // same new code from the server and the browser, so it hydrates. Holding the server back would make it render
    // old code for a browser that loads the new code. A class the save added has no rule in the last good list, so
    // the server's css() throws, and its error names the build error as the cause.
    async hotUpdate({ file, modules }) {
      const path = toRootPath(config.root, file);
      if (!isStyleModule(path) && !styleDependencies.has(file) && !isScanned(path)) return;
      if (this.environment.name !== "client") {
        if (loadedRuntimeModules.get(this.environment.name) === runtimeModule) return;
        const runtime = this.environment.moduleGraph.getModuleById(resolvedRuntimeModuleId);
        // The server hasn't loaded the virtual module yet, so it will load the newest list.
        if (!runtime) return;
        return [runtime, ...modules];
      }
      const before = runtimeModule;
      await rebuild();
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

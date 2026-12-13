// The settings in design-engine.config.ts: imports, the import style of the copied components, and the app's two
// folders, designEngineDirectory, which holds index.ts, css/ and styles/, and componentsDirectory, which holds the
// app's copies of the Design Engine Components. Each folder is a path relative to the app root, such as "src/ui". The
// master components import "@/design-engine" and "@/components/...", and rewriteImports turns those into relative
// paths, or into the aliases that tsconfig.json's compilerOptions.paths resolves to the folders.
import { existsSync, statSync } from "node:fs";
import { dirname, isAbsolute, join, posix, relative, resolve, sep } from "node:path";
import ts from "typescript";
import { configFileName } from "./config.ts";
import type { ImportStyle } from "./config.ts";

// A path relative to the app root with "/" separators on every platform, such as "src/App.tsx". The scanner's keys
// and errors use these paths, so they match on Windows too. Vite and node:fs use absolute paths, which stay plain
// strings, so the type catches an absolute path passed where a root path belongs.
export type RootPath = string & { readonly __brand: "RootPath" };

// Takes a path that is already relative to the root, such as a globSync result.
export function toPosixPath(path: string): RootPath {
  return path.split(sep).join("/") as RootPath;
}

// Takes an absolute path.
export function toRootPath(root: string, path: string): RootPath {
  return toPosixPath(relative(root, path));
}

export type FolderField = "designEngineDirectory" | "componentsDirectory";

export const isImportStyle = (value: unknown): value is ImportStyle => value === "relative" || value === "alias";

// What the master copy imports for each folder, and the usual folder for each: the example in errors and dsngn init's
// default.
export const conventions: Record<FolderField, { alias: string; path: string }> = {
  designEngineDirectory: { alias: "@/design-engine", path: "src/design-engine" },
  componentsDirectory: { alias: "@/components", path: "src/components" },
};

const isAlias = (value: string) => value.startsWith("@");

// compilerOptions.paths from the app's tsconfig.json, with the folder its targets are relative to. TypeScript reads
// the file, so comments, trailing commas and extends work. When tsconfig.json has no paths, the projects it references
// are read in order, because Vite's app template keeps its compilerOptions in tsconfig.app.json.
type AliasPaths = { base: string; paths: ts.MapLike<string[]> };

// Only compilerOptions are needed, so TypeScript never lists the files the tsconfig includes. The "No inputs were
// found" error that leaves is ignored with the others.
const optionsOnlyHost: ts.ParseConfigHost = { ...ts.sys, readDirectory: () => [] };

function readAliasPaths(root: string): AliasPaths | undefined {
  const read = (file: string, follow: boolean): AliasPaths | undefined => {
    if (!existsSync(file)) return undefined;
    const { config, error } = ts.readConfigFile(file, ts.sys.readFile);
    if (error !== undefined) return undefined;
    const parsed = ts.parseJsonConfigFileContent(config, optionsOnlyHost, dirname(file), undefined, file);
    const { paths, baseUrl } = parsed.options;
    // pathsBasePath is the folder of the tsconfig that set paths. TypeScript doesn't type it, but it is how paths
    // resolve without baseUrl.
    const pathsBasePath = (parsed.options as { pathsBasePath?: string }).pathsBasePath;
    if (paths !== undefined) return { base: baseUrl ?? pathsBasePath ?? dirname(file), paths };
    if (!follow) return undefined;
    for (const reference of parsed.projectReferences ?? []) {
      const referenced = ts.resolveProjectReferencePath(reference);
      const found = read(referenced, false);
      if (found !== undefined) return found;
    }
    return undefined;
  };
  return read(join(root, "tsconfig.json"), true);
}

// The first target of the paths entry that matches the specifier, the way TypeScript picks it: an exact key first,
// then the "*" pattern with the longest prefix. Returns an absolute path.
function matchPath({ base, paths }: AliasPaths, specifier: string): string | undefined {
  const exact = paths[specifier]?.[0];
  if (exact !== undefined) return resolve(base, exact);
  let best: { prefix: string; star: string } | undefined;
  for (const [key, targets] of Object.entries(paths)) {
    const star = key.indexOf("*");
    if (star === -1 || targets[0] === undefined) continue;
    const prefix = key.slice(0, star);
    const suffix = key.slice(star + 1);
    const matches = specifier.length >= prefix.length + suffix.length
      && specifier.startsWith(prefix) && specifier.endsWith(suffix);
    if (matches && (best === undefined || prefix.length > best.prefix.length)) {
      const middle = specifier.slice(prefix.length, specifier.length - suffix.length);
      best = { prefix, star: targets[0].replace("*", middle) };
    }
  }
  return best === undefined ? undefined : resolve(base, best.star);
}

// The folder an alias names, relative to the app root, or undefined when no paths entry matches it. An exact key,
// such as "@/design-engine": ["./src/design-engine/index.ts"], names the folder's index file, or the folder. It wins
// over a pattern, as it does when TypeScript resolves the import. Otherwise a pattern such as "@/*" resolves the files
// under the alias, so it is matched with a made-up file name under it.
export function resolveAliasFolder(root: string, alias: string): RootPath | undefined {
  const aliasPaths = readAliasPaths(root);
  return aliasPaths === undefined ? undefined : aliasFolder(aliasPaths, root, alias);
}

function aliasFolder(aliasPaths: AliasPaths, root: string, alias: string): RootPath | undefined {
  const trimmed = alias.replace(/\/+$/, "");
  const exact = aliasPaths.paths[trimmed]?.[0];
  if (exact !== undefined) {
    const target = resolve(aliasPaths.base, exact);
    const isFile = statSync(target, { throwIfNoEntry: false })?.isFile() ?? /\.[cm]?[jt]sx?$/.test(target);
    return toRootPath(root, isFile ? dirname(target) : target);
  }
  const underIt = matchPath(aliasPaths, `${trimmed}/any-file`);
  return underIt === undefined ? undefined : toRootPath(root, dirname(underIt));
}

// An alias that starts with "@" and resolves to the folder, or undefined when none does. preferred, the master copy's
// own import such as "@/components", wins when it resolves to the folder. With filesUnder, the alias must also resolve
// the files under the folder, such as "@/ui/types": an exact key such as "@/ui": ["./src/ui/index.tsx"] doesn't.
export function aliasFor(root: string, dir: RootPath, preferred: string, filesUnder = false): string | undefined {
  const aliasPaths = readAliasPaths(root);
  if (aliasPaths === undefined) return undefined;
  const folder = resolve(root, dir);
  const candidates = [preferred];
  for (const [key, targets] of Object.entries(aliasPaths.paths)) {
    if (!isAlias(key) || targets[0] === undefined) continue;
    if (key.endsWith("/*") && targets[0].endsWith("*")) {
      // "@/*": ["./src/*"] covers every folder under src.
      const under = relative(resolve(aliasPaths.base, targets[0].slice(0, -1)), folder);
      if (under !== "" && !under.startsWith("..") && !isAbsolute(under)) {
        candidates.push(`${key.slice(0, -1)}${toPosixPath(under)}`);
      }
    }
    else if (!key.includes("*")) {
      candidates.push(key);
    }
  }
  const resolvesFilesUnder = (alias: string) => {
    const file = matchPath(aliasPaths, `${alias.replace(/\/+$/, "")}/any-file`);
    return file !== undefined && dirname(file) === folder;
  };
  return candidates.find((alias) => aliasFolder(aliasPaths, root, alias) === dir && (!filesUnder || resolvesFilesUnder(alias)));
}

// Checks a folder field of the config and returns it relative to the app root. prefix starts each error, such as
// "dsngn" for the CLI and "design-engine" for the Vite plugin. The callers decide whether a folder outside the app is
// allowed.
export function checkFolder(root: string, field: FolderField, value: unknown, prefix: string): RootPath {
  const example = conventions[field].path;
  if (value === undefined) {
    throw new Error(
      `${prefix}: ${configFileName} has no ${field}. Set it to the folder relative to the app root, such as "${example}".`,
    );
  }
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(
      `${prefix}: ${field} in ${configFileName} must be a folder relative to the app root, such as "${example}".`,
    );
  }
  // The folders are always paths: only imports decides whether the copies import them through aliases. Without this
  // check, "@/ui" would pass as a folder named "@" in the app root.
  if (isAlias(value)) {
    throw new Error(
      `${prefix}: ${field} "${value}" is an import alias, but the folders are always paths. Write it as a path `
      + `relative to the app root, with no leading slash, such as "${example}". To have the copied components import `
      + "the folders through aliases, set imports to \"alias\".",
    );
  }
  if (value.startsWith("/") || isAbsolute(value)) {
    throw new Error(
      `${prefix}: ${field} "${value}" must be relative to the app root, with no leading slash, such as "${example}".`,
    );
  }
  const dir = toRootPath(root, resolve(root, value));
  // The app root itself, such as "." or "src/..". The plugin's style module glob would scan node_modules.
  if (dir === "") {
    throw new Error(
      `${prefix}: ${field} "${value}" is the app root. Set it to a folder inside the app, such as "${example}".`,
    );
  }
  return dir;
}

// Fails when dir, the folder field is set to, is the other folder. A components folder that is the Design Engine
// folder would put the components' index.tsx barrel next to the Design Engine's index.ts, so the barrel would
// re-export the components from the file they import, and each would import the other. dsngn init checks the folder
// it asks for second against the one it already has, so either field can be the one that fails.
export function checkSeparateFolders(field: FolderField, dir: RootPath, otherDir: RootPath | undefined, prefix: string) {
  if (dir !== otherDir) return;
  const other: FolderField = field === "componentsDirectory" ? "designEngineDirectory" : "componentsDirectory";
  throw new Error(
    `${prefix}: ${field} "${dir}" is also ${other}. Set it to a folder of its own, such as "${conventions[field].path}".`,
  );
}

// The config once checked: the import style, and each folder relative to the app root.
export type AppConfig = { imports: ImportStyle } & Record<FolderField, RootPath>;

// Checks the default export of design-engine.config.ts. Every field is required.
export function checkConfig(root: string, config: unknown, prefix: string): AppConfig {
  if (typeof config !== "object" || config === null) {
    throw new Error(
      `${prefix}: ${configFileName} has no config. Export it as the default: `
      + "`export default defineConfig({ imports, designEngineDirectory, componentsDirectory })`.",
    );
  }
  const fields = config as Record<string, unknown>;
  const { imports } = fields;
  if (imports === undefined) {
    throw new Error(`${prefix}: ${configFileName} has no imports. Set it to "relative" or "alias".`);
  }
  if (!isImportStyle(imports)) {
    throw new Error(`${prefix}: imports ${JSON.stringify(imports)} in ${configFileName} must be "relative" or "alias".`);
  }
  const designEngineDirectory = checkFolder(root, "designEngineDirectory", fields.designEngineDirectory, prefix);
  const componentsDirectory = checkFolder(root, "componentsDirectory", fields.componentsDirectory, prefix);
  checkSeparateFolders("componentsDirectory", componentsDirectory, designEngineDirectory, prefix);
  return { imports, designEngineDirectory, componentsDirectory };
}

// How the copied components import each folder: through alias when it is set, otherwise by a path relative to the
// copied file.
export type FolderImports = Record<FolderField, { dir: RootPath; alias?: string }>;

// Finds each folder's alias in tsconfig.json when imports is "alias".
export function folderImports(root: string, config: AppConfig, prefix: string): FolderImports {
  const folder = (field: FolderField) => {
    const dir = config[field];
    if (config.imports === "relative") return { dir };
    // The master copy imports only "@/design-engine" itself, but the files under "@/components", such as
    // "@/components/types".
    const alias = aliasFor(root, dir, conventions[field].alias, field === "componentsDirectory");
    if (alias === undefined) {
      throw new Error([
        `${prefix}: imports is "alias" in ${configFileName}, but no alias in compilerOptions.paths in tsconfig.json `
        + `resolves to ${field} "${dir}". Add an "@" alias for src/ to tsconfig.json and vite.config.ts:`,
        "  tsconfig.json:   \"compilerOptions\": { \"paths\": { \"@/*\": [\"./src/*\"] } }",
        "  vite.config.ts:  resolve: { alias: { \"@\": fileURLToPath(new URL(\"./src\", import.meta.url)) } }",
        `Or set imports to "relative" in ${configFileName}.`,
      ].join("\n"));
    }
    return { dir, alias };
  };
  return { designEngineDirectory: folder("designEngineDirectory"), componentsDirectory: folder("componentsDirectory") };
}

// Whether a folder, relative to the app root, is outside it, such as "../shared".
export const isOutsideApp = (dir: RootPath) => dir === ".." || dir.startsWith("../");

// The master copy's imports of the two folders: their conventional aliases, such as "@/design-engine", and anything
// under them, in `from "..."`, `import "..."` and `import("...")`.
const folderFields = Object.keys(conventions) as FolderField[];
const fieldForAlias = new Map(folderFields.map((field) => [conventions[field].alias, field]));
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
const masterImport = new RegExp(
  `(\\bfrom\\s+|\\bimport\\s*\\(?\\s*)(["'])(${[...fieldForAlias.keys()].map(escapeRegExp).join("|")})((?:/[^"'\\n]*)?)\\2`,
  "g",
);

// Rewrites the master copy's imports in a file copied to file, relative to the app root, for the app's folders.
export function rewriteImports(text: string, file: RootPath, imports: FolderImports): string {
  return text.replace(masterImport, (_match, before: string, quote: string, alias: string, rest: string) => {
    const folder = imports[fieldForAlias.get(alias)!];
    let specifier: string;
    if (folder.alias !== undefined) {
      specifier = `${folder.alias.replace(/\/+$/, "")}${rest}`;
    }
    else {
      const path = posix.relative(posix.dirname(file), `${folder.dir}${rest}`) || ".";
      specifier = path === "." || path === ".." || path.startsWith("../") ? path : `./${path}`;
    }
    return `${before}${quote}${specifier}${quote}`;
  });
}

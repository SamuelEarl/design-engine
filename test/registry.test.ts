// registry.json is what `fanny-pack add` and `diff` read to know what to copy and compare. These tests check it
// against the master copy on disk, so a component can't gain a file or an import without the registry saying so.
// Each entry lists its own files, the other registry components it needs (`components`), the npm packages its files
// import (`packages`) and the loose files in components/ it imports (`sharedFiles`).
// Tests stay in the master copy and are never copied, so the registry leaves them out.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";
import registry from "../registry.json";

type RegistryEntry = { files: string[]; components: string[]; packages: string[]; sharedFiles: string[] };
const components = registry.components as Record<string, RegistryEntry>;

const componentsDir = join(import.meta.dirname, "../components");

const isTest = (file: string) => /\.test\.tsx?$/.test(file);

// Every file under a folder except tests, relative to src/components with "/" separators, such as "buttons/Button.tsx".
function filesIn(dir: string): string[] {
  return readdirSync(join(componentsDir, dir), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !isTest(entry.name))
    .map((entry) => relative(componentsDir, join(entry.parentPath, entry.name)).split(sep).join("/"))
    .sort();
}

// The module specifiers a source file imports or re-exports, including dynamic `import("...")` calls.
function importsOf(file: string): string[] {
  const source = readFileSync(join(componentsDir, file), "utf-8");
  return [
    ...source.matchAll(
      /(?:import|export)\s[^"']*?from\s*["']([^"']+)["']|import\s*["']([^"']+)["']|import\s*\(\s*["']([^"']+)["']\s*\)/g,
    ),
  ].map((match) => match[1] ?? match[2] ?? match[3]);
}

// What one import needs from the rest of the master copy: another component's folder, a shared file, or nothing.
function requirementOf(specifier: string, ownDir: string): { component?: string; shared?: string } {
  const fromAlias = /^@\/components\/([^/]+)(?:\/|$)/.exec(specifier);
  const fromRelative = /^\.\.\/([^/]+)(?:\/|$)/.exec(specifier);
  const name = fromAlias?.[1] ?? fromRelative?.[1];
  if (name === undefined || name === ownDir) return {};
  if (statSync(join(componentsDir, name), { throwIfNoEntry: false })?.isDirectory()) return { component: name };
  return { shared: readdirSync(componentsDir).find((file) => file.replace(/\.tsx?$/, "") === name) ?? name };
}

const sourceFiles = (files: string[]) => files.filter((file) => /\.tsx?$/.test(file));

// The npm package a bare import comes from, such as "solid-icons" for "solid-icons/ri" or "@solidjs/web" for
// "@solidjs/web". App aliases (`@/…`), relative imports and prefixed ids such as `node:fs` or `virtual:…` aren't
// packages, so they give undefined.
function packageOf(specifier: string): string | undefined {
  if (specifier.startsWith("@/") || specifier.startsWith(".") || specifier.includes(":")) return undefined;
  const parts = specifier.split("/");
  return specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
}

// The planned `dsngn copy templates` and `dsngn copy components` commands will use these words, so no component can
// be named after them.
const reservedNames = ["templates", "components"];

describe("registry.json", () => {
  it("lists exactly the Fanny Pack components", () => {
    expect(Object.keys(components).sort()).toEqual([
      "buttons",
      "checkboxes",
      "field-wrappers",
      "inputs",
      "links",
      "modals",
      "radio-buttons",
      "tables",
    ]);
  });

  it("has a component folder for each registry entry, and a registry entry for each component folder", () => {
    const folders = readdirSync(componentsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    expect(folders).toEqual(Object.keys(components).sort());
  });

  it.each(Object.entries(components))("has files, components, packages and sharedFiles, and nothing else, for %s", (_, entry) => {
    expect(Object.keys(entry).sort()).toEqual(["components", "files", "packages", "sharedFiles"]);
  });

  it("names no component after a reserved word", () => {
    for (const reserved of reservedNames) expect(Object.keys(components)).not.toContain(reserved);
  });

  it.each(Object.entries(components))("lists every file in the %s folder, and only those", (name, entry) => {
    expect([...entry.files].sort()).toEqual(filesIn(name));
  });

  it.each(Object.entries(components))("lists the components and shared files that %s imports", (name, entry) => {
    const needed = sourceFiles(entry.files).flatMap((file) => importsOf(file).map((spec) => requirementOf(spec, name)));
    const neededComponents = [...new Set(needed.flatMap((n) => (n.component ? [n.component] : [])))].sort();
    const neededShared = [...new Set(needed.flatMap((n) => (n.shared ? [n.shared] : [])))].sort();
    expect([...entry.components].sort()).toEqual(neededComponents);
    expect([...entry.sharedFiles].sort()).toEqual(neededShared);
  });

  it.each(Object.entries(components))("lists the npm packages that %s imports", (_, entry) => {
    const imported = sourceFiles(entry.files).flatMap((file) => importsOf(file).flatMap((spec) => packageOf(spec) ?? []));
    expect([...entry.packages].sort()).toEqual([...new Set(imported)].sort());
  });

  it.each(Object.entries(components))("only imports the app's Design Engine and other Fanny Pack files in %s", (_, entry) => {
    const appImports = sourceFiles(entry.files)
      .flatMap(importsOf)
      .filter((spec) => spec.startsWith("@/") && !spec.startsWith("@/components/") && spec !== "@/design-engine");
    expect(appImports).toEqual([]);
  });

  // `add` re-exports each component's .tsx files from the app's barrel with `export *`, which breaks the barrel if two
  // of the files export the same name.
  it("has no export name in two component files, so the barrel's re-exports don't clash", () => {
    const names = Object.values(components)
      .flatMap((entry) => entry.files.filter((file) => file.endsWith(".tsx")))
      .flatMap((file) => [
        ...readFileSync(join(componentsDir, file), "utf-8").matchAll(
          /^export\s+(?:declare\s+)?(?:async\s+)?(?:function\*?|const|let|var|class|type|interface|enum)\s+([A-Za-z_$][\w$]*)/gm,
        ),
      ].map((match) => match[1]));
    expect(names.length).toBeGreaterThan(0);
    expect(names.filter((name, index) => names.indexOf(name) !== index)).toEqual([]);
  });

  it("lists only known registry components in each entry's components", () => {
    const names = Object.keys(components);
    for (const entry of Object.values(components)) {
      for (const component of entry.components) expect(names).toContain(component);
    }
  });

  it("lists shared files that exist, and every loose file in src/components is used by a component", () => {
    const loose = readdirSync(componentsDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && !isTest(entry.name))
      .map((entry) => entry.name)
      .sort();
    const shared = [...new Set(Object.values(components).flatMap((entry) => entry.sharedFiles))].sort();
    expect(shared).toEqual(loose);
  });
});

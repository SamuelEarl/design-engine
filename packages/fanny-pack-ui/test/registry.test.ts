// registry.json is what `fanny-pack add` and `diff` read to know what to copy and compare. These tests check it
// against the master copy on disk, so a component can't gain a file or an import without the registry saying so.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";
import registry from "../registry.json";

type RegistryEntry = { files: string[]; dependencies: string[]; sharedFiles: string[] };
const components = registry.components as Record<string, RegistryEntry>;

const componentsDir = join(import.meta.dirname, "../src/components");

// Every file under a folder, relative to src/components with "/" separators, such as "buttons/Button.tsx".
function filesIn(dir: string): string[] {
  return readdirSync(join(componentsDir, dir), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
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

  it.each(Object.entries(components))("lists every file in the %s folder, and only those", (name, entry) => {
    expect([...entry.files].sort()).toEqual(filesIn(name));
  });

  it.each(Object.entries(components))("lists the components and shared files that %s imports", (name, entry) => {
    const needed = sourceFiles(entry.files).flatMap((file) => importsOf(file).map((spec) => requirementOf(spec, name)));
    const neededComponents = [...new Set(needed.flatMap((n) => (n.component ? [n.component] : [])))].sort();
    const neededShared = [...new Set(needed.flatMap((n) => (n.shared ? [n.shared] : [])))];
    // A shared file's own test travels with it, such as utils.test.ts with utils.ts.
    const sharedWithTests = neededShared.flatMap((file) => {
      const test = file.replace(/\.(tsx?)$/, ".test.$1");
      return existsSync(join(componentsDir, test)) ? [file, test] : [file];
    });
    expect([...entry.dependencies].sort()).toEqual(neededComponents);
    expect([...entry.sharedFiles].sort()).toEqual(sharedWithTests.sort());
  });

  it.each(Object.entries(components))("only imports the app's Design Engine and other Fanny Pack files in %s", (_, entry) => {
    const appImports = sourceFiles(entry.files)
      .flatMap(importsOf)
      .filter((spec) => spec.startsWith("@/") && !spec.startsWith("@/components/") && spec !== "@/design-engine");
    expect(appImports).toEqual([]);
  });

  it("names only registry components as dependencies", () => {
    const names = Object.keys(components);
    for (const entry of Object.values(components)) {
      for (const dependency of entry.dependencies) expect(names).toContain(dependency);
    }
  });

  it("lists shared files that exist, and every loose file in src/components is used by a component", () => {
    const loose = readdirSync(componentsDir, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)
      .sort();
    const shared = [...new Set(Object.values(components).flatMap((entry) => entry.sharedFiles))].sort();
    expect(shared).toEqual(loose);
  });
});

// The `fanny-pack` CLI. cli.ts runs it with the process's arguments and folder. `add` copies components from the
// master copy into an app's src/components, and `diff` shows how the app's copies differ from the master copy. The
// copies belong to the app: the CLI never overwrites them.
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { unifiedDiff } from "../unified-diff.js";

// The package root holds registry.json and the master copy in components/. This file is src/fanny-pack/fanny-pack.ts
// in the workspace and dist/fanny-pack/fanny-pack.js in the published package, so the root is two folders up from
// either.
const packageRoot = resolve(import.meta.dirname, "../..");
const masterDir = join(packageRoot, "components");

// Where an app keeps its copies, relative to the app root.
const appComponentsDir = "src/components";

// `components` are the other registry components an entry needs, and `packages` the npm packages its files import.
type RegistryEntry = { files: string[]; components: string[]; packages: string[]; sharedFiles: string[] };
type Registry = { components: Record<string, RegistryEntry> };

// What the CLI prints and the exit code. cli.ts writes output to stdout and errors to stderr, so the tests can read
// both. A command's results, such as a diff, go to output even when the exit code is 1, so `diff > file` keeps them.
export type CliResult = { exitCode: number; output: string; errors: string };

// Whether the app has a file, given relative to src/components, such as "buttons/Button.tsx".
const appHas = (appRoot: string, file: string) => existsSync(join(appRoot, appComponentsDir, file));

function readRegistry(): Registry {
  return JSON.parse(readFileSync(join(packageRoot, "registry.json"), "utf-8")) as Registry;
}

const usage = [
  "Usage: fanny-pack add <component>... | diff <component>... | diff --all",
  "",
  "  add <component>...   Copy the components, the components they depend on and their shared files into",
  `                       ${appComponentsDir}, and re-export them from its index.tsx. Files the app already has`,
  "                       are kept.",
  "  diff <component>...  Show how the app's copies of the components differ from the master copy.",
  "  diff --all           The same for every component the app has. Writes nothing.",
  "",
].join("\n");

export async function runCli(args: string[], appRoot: string): Promise<CliResult> {
  if (args.some((arg) => arg === "--help" || arg === "-h")) return { exitCode: 0, output: usage, errors: "" };
  const [command, ...rest] = args;
  const all = command === "diff" && rest.length === 1 && rest[0] === "--all";
  const names = rest.filter((arg) => !arg.startsWith("-"));
  // Valid: add with names, diff with names, or diff --all on its own.
  const validArgs = all || (names.length > 0 && names.length === rest.length);
  if ((command !== "add" && command !== "diff") || !validArgs) return { exitCode: 1, output: "", errors: usage };

  const registry = readRegistry();
  const known = Object.keys(registry.components).sort();
  const unknown = names.filter((name) => !known.includes(name));
  if (unknown.length > 0) {
    return {
      exitCode: 1,
      output: "",
      errors: `Unknown component: ${unknown.join(", ")}. The components are: ${known.join(", ")}.\n`,
    };
  }

  if (command === "add") return add(registry, names, appRoot);
  // With --all, a component the app doesn't have is skipped quietly instead of getting a note.
  return diff(registry, all ? known : names, { skipAbsent: all }, appRoot);
}

// The named components and every component they need, directly or through another component.
function withRequiredComponents(registry: Registry, names: string[]): string[] {
  const found = new Set<string>();
  const visit = (name: string) => {
    if (found.has(name)) return;
    found.add(name);
    for (const component of registry.components[name].components) visit(component);
  };
  for (const name of names) visit(name);
  return [...found];
}

// Every file the components need, relative to src/components: their own files and their shared files.
function filesOf(registry: Registry, names: string[]): string[] {
  const files = names.flatMap((name) => [...registry.components[name].files, ...registry.components[name].sharedFiles]);
  return [...new Set(files)].sort();
}

function add(registry: Registry, names: string[], appRoot: string): CliResult {
  // Copied components import css and the theme from the app's @/design-engine, so without it the app wouldn't build.
  // Checked before writing anything, so the app is never left half-copied.
  if (!existsSync(join(appRoot, "design-engine.config.ts")) && !existsSync(join(appRoot, "src/design-engine"))) {
    return {
      exitCode: 1,
      output: "",
      errors: [
        "✖ design-engine is not set up in this app (no design-engine.config.ts or src/design-engine/).",
        "  Run:  pnpm dlx @thega/design-engine init",
        "  then re-run this command.",
        "",
      ].join("\n"),
    };
  }

  // The app owns its copies, so a file it already has is kept, even when it differs from the master copy. That also
  // lets `add links` work after `add buttons`, which already copied buttons/ and types.ts.
  const components = withRequiredComponents(registry, names);
  const files = filesOf(registry, components);
  const kept = files.filter((file) => appHas(appRoot, file));
  const copied = files.filter((file) => !kept.includes(file));
  // The components whose `diff` compares a kept file.
  const keptComponents = components
    .filter((name) => filesOf(registry, [name]).some((file) => kept.includes(file)))
    .sort();
  for (const file of copied) {
    const target = join(appRoot, appComponentsDir, file);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(masterDir, file), target);
  }

  const barrel = updateBarrel(registry, components, appRoot);

  const list = (paths: string[]) => paths.map((file) => `  ${appComponentsDir}/${file}`);
  return {
    exitCode: 0,
    output: [
      ...(copied.length > 0 ? [`Copied into ${appComponentsDir}:`, ...list(copied), ""] : []),
      ...(kept.length > 0
        ? [
          "Kept these files, which the app already has:",
          ...list(kept),
          "",
          `Run \`fanny-pack diff ${keptComponents.join(" ")}\` to see how they differ from the master copy.`,
          "",
        ]
        : []),
      ...(barrel.added.length > 0
        ? [`Re-exported from ${appComponentsDir}/${barrel.file}:`, ...barrel.added.map((line) => `  ${line}`), ""]
        : []),
    ].join("\n"),
    errors: "",
  };
}

// Adds a re-export to the app's barrel (src/components/index.tsx, or index.ts if the app has that) for each component
// file of the added components and the components they depend on, so pages can import them from "@/components". The
// barrel belongs to the app: a file the barrel already re-exports in any form, such as
// `export { Button } from "./buttons/Button"`, is skipped, and nothing in it is changed or removed.
function updateBarrel(registry: Registry, components: string[], appRoot: string): { file: string; added: string[] } {
  const file = ["index.ts", "index.tsx"].find((name) => appHas(appRoot, name)) ?? "index.tsx";
  const path = join(appRoot, appComponentsDir, file);
  const text = existsSync(path) ? readFileSync(path, "utf-8") : "";
  // The component files are the .tsx files; style files, shared files and docs aren't re-exported.
  const modules = components
    .flatMap((name) => registry.components[name].files)
    .filter((componentFile) => componentFile.endsWith(".tsx"))
    .map((componentFile) => `./${componentFile.replace(/\.tsx$/, "")}`)
    .sort();
  const mentions = (module: string) =>
    new RegExp(`["']${module.replaceAll(/[.*+?^${}()|[\]\\/]/g, "\\$&")}(?:\\.[jt]sx?)?["']`).test(text);
  const added = modules.filter((module) => !mentions(module)).map((module) => `export * from "${module}";`);
  if (added.length > 0) {
    const separator = text === "" || text.endsWith("\n") ? "" : "\n";
    appendFileSync(path, `${separator}${added.join("\n")}\n`, "utf-8");
  }
  return { file, added };
}

// Compares the components' own files and shared files, but not the components they depend on, which have their own
// entries. A named component the app doesn't have gets a note in errors and makes the exit code 1, so a script can
// tell. With skipAbsent (for --all), the components the app doesn't have get no note.
function diff(registry: Registry, names: string[], { skipAbsent }: { skipAbsent: boolean }, appRoot: string): CliResult {
  // The app has a component when it has any of the component's own files.
  const hasComponent = (name: string) => registry.components[name].files.some((file) => appHas(appRoot, file));
  const present = names.filter(hasComponent);
  const absent = skipAbsent ? [] : names.filter((name) => !hasComponent(name));
  const errors = absent.map((name) => `The app doesn't have ${name}. Run \`fanny-pack add ${name}\` to copy it.\n`).join("");
  const exitCode = absent.length > 0 ? 1 : 0;
  if (skipAbsent && present.length === 0) {
    return {
      exitCode: 0,
      output: "The app has no Fanny Pack components. Run `fanny-pack add <component>` to copy one.\n",
      errors: "",
    };
  }

  // This loop follows `design-engine init --diff` (src/init.ts) on purpose, so both CLIs show differences the same
  // way. The two CLIs are merged into one in a later slice.
  const sections: string[] = [];
  for (const file of filesOf(registry, present)) {
    const appFile = `${appComponentsDir}/${file}`;
    if (!appHas(appRoot, file)) {
      sections.push(`Missing: ${appFile}\n`);
      continue;
    }
    // Compares with "\n" line endings, so a copy that Git checked out with CRLF endings doesn't differ on every line.
    const mine = readFileSync(join(appRoot, appFile), "utf-8").replaceAll("\r\n", "\n");
    const master = readFileSync(join(masterDir, file), "utf-8").replaceAll("\r\n", "\n");
    if (mine !== master) sections.push(unifiedDiff(mine, master, appFile, `master/${file}`));
  }

  if (sections.length === 0) {
    const matching = present.length > 0 ? `The app's copies of ${present.join(", ")} match the master copy.\n` : "";
    return { exitCode, output: matching, errors };
  }
  return {
    exitCode,
    output: [
      "Lines starting with \"-\" are in your copy, and lines starting with \"+\" are in the master copy.",
      "Merge the changes you want by hand.",
      "",
      ...sections,
    ].join("\n"),
    errors,
  };
}

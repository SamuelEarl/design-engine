// The `dsngn` CLI. cli.ts runs it with the process's arguments and folder. The grammar is
// `dsngn <verb> <target...> [--force]`: `copy` copies the master copy of each target into the app, and `diff` shows
// how the app's copies differ from it. The `templates` target is the app's Design Engine folder: index.ts, css/ and
// styles/. The copies belong to the app: `copy` keeps files the app already has unless --force, and `diff` never
// writes.
import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { configFileName } from "./config.js";
import { diffCopies } from "./unified-diff.js";
import { checkDesignEngineDirectory, loadDesignEngineDirectory, type RootPath } from "./vite-plugin.js";

// The templates sit next to src/ in the workspace and next to dist/ in the published package.
const templatesDir = resolve(import.meta.dirname, "../templates");

const usage = [
  "Usage: dsngn <copy | diff> <target...> [--force]",
  "",
  "Verbs:",
  "  copy              Copy each target's master copy into the app. Files the app already has are kept.",
  `  copy ... --force  Overwrite the files the app already has. ${configFileName} is never overwritten.`,
  "  diff              Show how the app's copies differ from the master copy. Writes nothing.",
  "",
  "Targets:",
  "  templates         index.ts, css/ and styles/ in the app's Design Engine folder. `copy templates` also",
  `                    writes ${configFileName} if it is missing.`,
  "",
].join("\n");

// What the CLI prints and the exit code. cli.ts writes the output, so the tests can read it.
export type CliResult = { exitCode: number; output: string };

const verbs = ["copy", "diff"] as const;
type Verb = (typeof verbs)[number];
const isVerb = (arg: string | undefined): arg is Verb => verbs.some((verb) => verb === arg);

// What a target is asked to do. --force exists only on `copy`, so a `diff` can't carry it.
type Command = { verb: "copy"; force: boolean } | { verb: "diff" };
type Target = (appRoot: string, command: Command) => Promise<CliResult>;

const targets: Record<string, Target> = { templates };

export async function runCli(args: string[], appRoot: string): Promise<CliResult> {
  if (args.some((arg) => arg === "--help" || arg === "-h")) return { exitCode: 0, output: usage };
  const options = args.filter((arg) => arg.startsWith("-"));
  const [verb, ...names] = args.filter((arg) => !arg.startsWith("-"));
  const force = options.includes("--force");
  // Names the bad verb, such as `init` from the old `design-engine init`, so the user sees what was wrong.
  if (!isVerb(verb)) {
    return { exitCode: 1, output: verb === undefined ? usage : `dsngn: unknown verb "${verb}".\n\n${usage}` };
  }
  if (names.length === 0 || options.some((option) => option !== "--force")) return { exitCode: 1, output: usage };
  // `diff` never writes, so --force has nothing to overwrite.
  if (verb === "diff" && force) return { exitCode: 1, output: usage };
  // Checks every target before running any, so a typo never leaves the app half-copied.
  const unknown = names.find((name) => !Object.hasOwn(targets, name));
  if (unknown !== undefined) return { exitCode: 1, output: `dsngn: unknown target "${unknown}".\n\n${usage}` };
  const command: Command = verb === "copy" ? { verb, force } : { verb };

  // Each target runs as if it were run alone, in the order given. A target named twice runs once.
  const results: CliResult[] = [];
  for (const name of new Set(names)) results.push(await targets[name](appRoot, command));
  return {
    exitCode: Math.max(...results.map((result) => result.exitCode)),
    output: results.map((result) => result.output).join("\n"),
  };
}

async function templates(appRoot: string, command: Command): Promise<CliResult> {
  let dir: RootPath;
  try {
    dir = checkDesignEngineDirectory(appRoot, await loadDesignEngineDirectory({ root: appRoot, resolve: { alias: [] } }));
  }
  catch (error) {
    const message = (error as Error).message;
    // The config imports defineConfig from the package, so it only loads once the app has the package installed.
    if (/Cannot find (module|package) ['"]@thega\/design-engine['"]/.test(message)) {
      return {
        exitCode: 1,
        output: `dsngn: ${configFileName} imports @thega/design-engine, but the app doesn't have it `
          + "installed. Run `pnpm add @thega/design-engine` in the app, then run this command again.\n",
      };
    }
    return { exitCode: 1, output: `${message}\n` };
  }
  if (command.verb === "diff") return diffTemplates(appRoot, dir);
  // The plugin can read a folder outside the app, such as a shared one in a monorepo, but `copy` never writes outside
  // the app.
  if (dir === ".." || dir.startsWith("../")) {
    return {
      exitCode: 1,
      output: `dsngn: designEngineDirectory "${dir}" is outside the app root, so dsngn won't copy the `
        + "templates there. Run `dsngn copy templates` in the app that owns that folder, or set "
        + "designEngineDirectory to a folder inside this app.\n",
    };
  }
  return copyTemplates(appRoot, dir, command.force);
}

// Every template file, relative to the templates folder with "/" separators, such as "styles/theme.ts".
function listTemplates(): string[] {
  return readdirSync(templatesDir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(templatesDir, join(entry.parentPath, entry.name)).split(sep).join("/"))
    .sort();
}

function copyTemplates(appRoot: string, dir: RootPath, force: boolean): CliResult {
  // copied holds the files the app didn't have, overwritten the ones --force replaced, and kept the ones it kept.
  const copied: string[] = [];
  const overwritten: string[] = [];
  const kept: string[] = [];
  for (const file of listTemplates()) {
    const exists = existsSync(join(appRoot, dir, file));
    if (exists && !force) {
      kept.push(file);
      continue;
    }
    mkdirSync(dirname(join(appRoot, dir, file)), { recursive: true });
    copyFileSync(join(templatesDir, file), join(appRoot, dir, file));
    (exists ? overwritten : copied).push(file);
  }
  const writeConfig = !existsSync(join(appRoot, configFileName));
  if (writeConfig) {
    writeFileSync(
      join(appRoot, configFileName),
      [
        "import { defineConfig } from \"@thega/design-engine\";",
        "",
        "export default defineConfig({",
        `  designEngineDirectory: "${dir}",`,
        "});",
        "",
      ].join("\n"),
      "utf-8",
    );
  }

  return {
    exitCode: 0,
    output: [
      ...(copied.length > 0
        ? [`Copied the Design Engine templates into ${dir}:`, ...copied.map((file) => `  ${dir}/${file}`)]
        : []),
      ...(overwritten.length > 0
        ? [
            ...(copied.length > 0 ? [""] : []),
            "Overwrote these files with the current templates:",
            ...overwritten.map((file) => `  ${dir}/${file}`),
          ]
        : []),
      ...(copied.length === 0 && overwritten.length === 0
        ? [`No template files were copied: ${dir} already has all of them.`]
        : []),
      ...(kept.length > 0
        ? [
            "",
            "Kept these files, which already exist:",
            ...kept.map((file) => `  ${dir}/${file}`),
            "Run `dsngn diff templates` to see how they differ from the templates, or",
            "`dsngn copy templates --force` to overwrite them.",
          ]
        : []),
      ...(writeConfig ? ["", `Wrote ${configFileName}.`] : []),
      "",
      "Next steps:",
      "  1. Add the plugin to vite.config.ts:",
      "       import { designEnginePlugin } from \"@thega/design-engine/vite\";",
      "       export default defineConfig({ plugins: [designEnginePlugin()] });",
      `  2. Import ${dir}/css/main.css once in the app's entry file.`,
      `  3. Import css and theme from the local barrel, ${dir}/index.ts, and edit the theme in`,
      `     ${dir}/styles/theme.ts.`,
      "",
    ].join("\n"),
  };
}

function diffTemplates(appRoot: string, dir: RootPath): CliResult {
  if (!existsSync(join(appRoot, dir))) {
    return {
      exitCode: 1,
      output: `dsngn: the Design Engine folder "${dir}" doesn't exist. Run \`dsngn copy templates\` to copy the templates.\n`,
    };
  }

  const sections = diffCopies(appRoot, listTemplates().map((file) => ({
    appFile: `${dir}/${file}`,
    masterPath: join(templatesDir, file),
    masterName: `templates/${file}`,
  })));

  if (sections.length === 0) return { exitCode: 0, output: `The copies in ${dir} match the current templates.\n` };
  return {
    exitCode: 0,
    output: [
      "Lines starting with \"-\" are in your copy, and lines starting with \"+\" are in the current template.",
      "Merge the changes you want by hand.",
      "",
      ...sections,
    ].join("\n"),
  };
}

// The `design-engine init` CLI. cli.ts runs it with the process's arguments and folder. It copies the templates
// (index.ts, css/ and styles/) into an app, or with --diff shows how the app's copies differ from them. The copies
// belong to the app: init only overwrites them with --force, and --diff never writes.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { configFileName } from "./config.js";
import { unifiedDiff } from "./unified-diff.js";
import { checkDesignEngineDirectory, loadDesignEngineDirectory, type RootPath } from "./vite-plugin.js";

// The templates sit next to src/ in the workspace and next to dist/ in the published package.
const templatesDir = resolve(import.meta.dirname, "../templates");

const usage = [
  "Usage: design-engine init [--force | --diff]",
  "",
  "  init           Copy index.ts, css/ and styles/ into the app's Design Engine folder, and write",
  `                 ${configFileName} if it is missing.`,
  "  init --force   Overwrite copies that already exist. The config is never overwritten.",
  "  init --diff    Show how the app's copies differ from the current templates. Writes nothing.",
  "",
].join("\n");

// What the CLI prints and the exit code. cli.ts writes the output, so the tests can read it.
export type CliResult = { exitCode: number; output: string };

export async function runCli(args: string[], appRoot: string): Promise<CliResult> {
  if (args.length === 1 && (args[0] === "--help" || args[0] === "-h")) return { exitCode: 0, output: usage };
  const [command, ...options] = args;
  const known = ["--force", "--diff"];
  if (command !== "init" || options.some((option) => !known.includes(option))) return { exitCode: 1, output: usage };
  // --diff never writes, so --force has nothing to overwrite.
  if (options.includes("--diff") && options.includes("--force")) return { exitCode: 1, output: usage };

  let dir: RootPath;
  try {
    dir = checkDesignEngineDirectory(appRoot, await loadDesignEngineDirectory({ root: appRoot, resolve: { alias: [] } }));
  }
  catch (error) {
    return { exitCode: 1, output: `${(error as Error).message}\n` };
  }
  return options.includes("--diff") ? diff(appRoot, dir) : init(appRoot, dir, options.includes("--force"));
}

// Every template file, relative to the templates folder with "/" separators, such as "styles/theme.ts".
function listTemplates(): string[] {
  return readdirSync(templatesDir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(templatesDir, join(entry.parentPath, entry.name)).split(sep).join("/"))
    .sort();
}

function init(appRoot: string, dir: RootPath, force: boolean): CliResult {
  const files = listTemplates();
  // Checks every file before writing any, so a refusal leaves the app as it was.
  const existing = files.filter((file) => existsSync(join(appRoot, dir, file)));
  if (existing.length > 0 && !force) {
    return {
      exitCode: 1,
      output: [
        "design-engine: these files already exist, so nothing was written:",
        ...existing.map((file) => `  ${dir}/${file}`),
        "",
        "Run `design-engine init --diff` to see how they differ from the templates, or",
        "`design-engine init --force` to overwrite them.",
        "",
      ].join("\n"),
    };
  }

  for (const file of files) {
    mkdirSync(dirname(join(appRoot, dir, file)), { recursive: true });
    copyFileSync(join(templatesDir, file), join(appRoot, dir, file));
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
      `Copied the Design Engine templates into ${dir}:`,
      ...files.map((file) => `  ${dir}/${file}`),
      ...(writeConfig ? [`Wrote ${configFileName}.`] : []),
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

function diff(appRoot: string, dir: RootPath): CliResult {
  if (!existsSync(join(appRoot, dir))) {
    return {
      exitCode: 1,
      output: `design-engine: the Design Engine folder "${dir}" doesn't exist. Run \`design-engine init\` to copy the templates.\n`,
    };
  }

  const sections: string[] = [];
  for (const file of listTemplates()) {
    const appFile = `${dir}/${file}`;
    if (!existsSync(join(appRoot, appFile))) {
      sections.push(`Missing: ${appFile} (the template is templates/${file})\n`);
      continue;
    }
    const mine = readFileSync(join(appRoot, appFile), "utf-8");
    const theirs = readFileSync(join(templatesDir, file), "utf-8");
    if (mine !== theirs) sections.push(unifiedDiff(mine, theirs, appFile, `templates/${file}`));
  }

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

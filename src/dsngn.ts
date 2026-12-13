// The `dsngn` CLI. cli.ts runs it with the process's arguments and folder. `dsngn init` writes the app's
// design-engine.config.ts: the import style of the copied components and the app's two folders. It asks for each
// setting a flag doesn't give when it runs in a terminal. The other verbs read that config, with the grammar
// `dsngn <verb> <target...> [--force]`: `copy` copies the master copy of each target into the app, and `diff` shows
// how the app's copies differ from it. The `templates` target is the app's Design Engine folder: index.ts, css/ and
// styles/. The `components` target is every Design Engine Component in registry.json, and a component name is that
// component. The copies belong to the app: `copy` keeps files the app already has unless --force, and `diff` never
// writes.
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import {
  checkConfig, checkFolder, checkSeparateFolders, conventions, folderImports, isImportStyle, isOutsideApp,
  rewriteImports,
} from "./app-folders.ts";
import type { AppConfig, FolderField, FolderImports, RootPath } from "./app-folders.ts";
import { configFileName, generatedCSSFile } from "./config.ts";
import { diffCopies } from "./unified-diff.ts";
import { loadDesignEngineConfig } from "./vite-plugin.ts";

// The templates, the master components and registry.json sit next to src/ in the workspace and next to dist/ in the
// published package.
const packageRoot = resolve(import.meta.dirname, "..");
const templatesDir = join(packageRoot, "templates");
const masterDir = join(packageRoot, "components");

const usage = [
  "Usage: dsngn init [--imports <alias|relative>] [--design-engine-directory <path>] [--components-directory <path>]",
  "       dsngn <copy | diff> <target...> [--force]",
  "",
  "Verbs:",
  `  init              Write ${configFileName}. In a terminal, it asks for each setting a flag doesn't give.`,
  "                    It never changes a config the app already has.",
  "  copy              Copy each target's master copy into the app. Files the app already has are kept.",
  "  copy ... --force  Overwrite the files the app already has: every template file, the named components' own",
  "                    files, or with `components` every component and shared file. Components the named ones",
  "                    depend on and shared files are kept.",
  "  diff              Show how the app's copies differ from the master copy. Writes nothing.",
  "",
  "init options (the answer in brackets is the default in a terminal):",
  "  --imports <alias|relative>        How the copied components import the two folders: by relative paths, such",
  "                                    as \"../../design-engine\", or by the aliases in tsconfig.json, such as",
  "                                    \"@/design-engine\". [relative]",
  "  --design-engine-directory <path>  The folder for index.ts, css/ and styles/: a path relative to the app root,",
  "                                    with no leading slash and no alias.",
  `                                    [${conventions.designEngineDirectory.path}]`,
  "  --components-directory <path>     The folder for the Design Engine Components: a path relative to the app",
  "                                    root, with no leading slash and no alias.",
  `                                    [${conventions.componentsDirectory.path}]`,
  "",
  "Targets:",
  "  templates         index.ts, css/ and styles/ in designEngineDirectory.",
  "  components        Every component and the shared files, such as types.ts. `diff` compares only the",
  "                    components the app has.",
  "  <component>       A component, such as buttons. `copy` also copies the components it depends on and its",
  "                    shared files, and re-exports it from the components folder's index.tsx.",
  "",
  `copy and diff read ${configFileName}, so run \`pnpm exec dsngn init\` first. The components folder is`,
  "componentsDirectory in it.",
  "",
].join("\n");

// What the CLI prints and the exit code. cli.ts writes output to stdout and errors to stderr, so the tests can read
// both. A command's results, such as a diff, go to output even when the exit code is 1, so `diff > file` keeps them.
// Every error message starts with "dsngn:", says what went wrong and gives the command to run next.
export type CliResult = { exitCode: number; output: string; errors: string };

const success = (output: string): CliResult => ({ exitCode: 0, output, errors: "" });
const failure = (errors: string): CliResult => ({ exitCode: 1, output: "", errors });

// Asks a question in the terminal and returns the answer. cli.ts passes one only when stdin is a terminal.
export type Ask = (question: string) => Promise<string>;

const verbs = ["init", "copy", "diff"] as const;
type Verb = Exclude<(typeof verbs)[number], "init">;
const isVerb = (arg: string | undefined): arg is (typeof verbs)[number] => verbs.some((verb) => verb === arg);

// `templates` and `components` are reserved target names: the registry test makes sure no component has either name.
export const reservedTargets = ["templates", "components"] as const;
type TargetKind = (typeof reservedTargets)[number] | "component";
const kindOf = (target: string): TargetKind =>
  reservedTargets.find((reserved) => reserved === target) ?? "component";

// What every target runs with. --force exists only on `copy`, and runCli rejects it on `diff`. command is the command
// that was run, which errors ask the user to run again. The component targets also need how the copies import the
// app's folders.
type Run = { appRoot: string; registry: Registry; force: boolean; command: string; config: AppConfig };
type ComponentRun = Run & { imports: FolderImports };

const templateTargets: Record<Verb, (run: Run) => CliResult> = { copy: copyTemplates, diff: diffTemplates };

// What each verb does with the component targets. names holds the component names next to each other in the
// arguments, which run as one target; it is empty for components.
const componentTargets: Record<Verb, Record<Exclude<TargetKind, "templates">, (run: ComponentRun, names: string[]) => CliResult>> = {
  copy: {
    // Only `copy components --force` overwrites the shared files.
    components: (run) => {
      const names = Object.keys(run.registry.components).sort();
      return copyComponents(run, names, run.force ? filesOf(run.registry, names) : [], true);
    },
    // --force overwrites only the named components' own files, so a customized buttons/Button.tsx or types.ts survives
    // `copy links --force`.
    component: (run, names) =>
      copyComponents(run, names, run.force ? names.flatMap((name) => run.registry.components[name].files) : [], false),
  },
  diff: {
    components: (run) => diffEveryComponent(run),
    component: (run, names) => diffComponents(run, names),
  },
};

export async function runCli(args: string[], appRoot: string, ask?: Ask): Promise<CliResult> {
  if (args.some((arg) => arg === "--help" || arg === "-h")) return success(usage);
  const options = args.filter((arg) => arg.startsWith("-"));
  const [verb, ...names] = args.filter((arg) => !arg.startsWith("-"));
  // Names the bad verb, such as `add`, so the user sees what was wrong.
  if (!isVerb(verb)) {
    return failure(verb === undefined ? usage : `dsngn: unknown verb "${verb}". The verbs are init, copy and diff.\n\n${usage}`);
  }
  if (verb === "init") return runInit(args.toSpliced(args.indexOf("init"), 1), appRoot, ask);
  const force = options.includes("--force");
  const unknownOption = options.find((option) => option !== "--force");
  if (unknownOption !== undefined) {
    return failure(
      `dsngn: unknown option "${unknownOption}". The only option is --force. Run \`pnpm exec dsngn ${verb} <target...>\` `
      + `or \`pnpm exec dsngn copy <target...> --force\`.\n\n${usage}`,
    );
  }
  if (names.length === 0) {
    return failure(
      `dsngn: ${verb} needs a target. Run \`pnpm exec dsngn ${verb} <target...>\`, such as `
      + `\`pnpm exec dsngn ${verb} templates\`.\n\n${usage}`,
    );
  }
  // `diff` never writes, so --force has nothing to overwrite.
  if (verb === "diff" && force) {
    return failure(
      `dsngn: diff never writes, so it has no --force. Run \`pnpm exec dsngn diff ${names.join(" ")}\`.\n\n${usage}`,
    );
  }
  // Checks every target before running any, so a typo never leaves the app half-copied.
  const registry = readRegistry();
  const componentNames = Object.keys(registry.components).sort();
  const unknown = names.find((name) => kindOf(name) === "component" && !componentNames.includes(name));
  if (unknown !== undefined) {
    return failure(
      `dsngn: unknown target "${unknown}", so dsngn ran none of the targets. The targets are templates, components `
      + `or a component name: ${componentNames.join(", ")}. Fix the name and run the command again.\n`,
    );
  }

  const command = `pnpm exec dsngn ${args.join(" ")}`;
  const config = await readAppConfig(appRoot, command);
  if ("exitCode" in config) return config;
  const run: Run = { appRoot, registry, force, command, config };
  // The templates import neither folder, so `copy templates` works before tsconfig.json has an alias.
  if (names.every((name) => kindOf(name) === "templates")) return templateTargets[verb](run);
  const imports = readFolderImports(appRoot, config, command);
  if ("exitCode" in imports) return imports;
  const componentRun: ComponentRun = { ...run, imports };

  // Each target runs as if it were run alone, in the order given. Component names next to each other are one target,
  // so `copy buttons links` lists each file once. A target named twice runs once.
  const groups: string[][] = [];
  for (const name of new Set(names)) {
    const last = groups.at(-1);
    if (last && kindOf(name) === "component" && kindOf(last[0]) === "component") last.push(name);
    else groups.push([name]);
  }
  const results = groups.map((group) => {
    const kind = kindOf(group[0]);
    return kind === "templates"
      ? templateTargets[verb](run)
      : componentTargets[verb][kind](componentRun, kind === "component" ? group : []);
  });
  return {
    exitCode: Math.max(...results.map((result) => result.exitCode)),
    output: results.map((result) => result.output).filter((output) => output !== "").join("\n"),
    errors: results.map((result) => result.errors).join(""),
  };
}

// The first sentence of the error for a componentsDirectory outside the app. The plugin can read a Design Engine
// folder outside the app, such as a shared one in a monorepo, but the components folder must be inside it.
const outsideComponentsDirectory = (dir: string) =>
  `dsngn: componentsDirectory "${dir}" is outside the app root, so dsngn won't copy or compare components there.`;

// The app's config, checked, or the error to print.
async function readAppConfig(appRoot: string, command: string): Promise<AppConfig | CliResult> {
  try {
    const loaded = await loadDesignEngineConfig({ root: appRoot, resolve: { alias: [] } });
    if (loaded === undefined) {
      return failure(
        `dsngn: the app has no ${configFileName}. Run \`pnpm exec dsngn init\` first, then run \`${command}\` again.\n`,
      );
    }
    const config = checkConfig(appRoot, loaded.exported, "dsngn");
    if (isOutsideApp(config.componentsDirectory)) {
      throw new Error(
        `${outsideComponentsDirectory(config.componentsDirectory)} Set componentsDirectory in ${configFileName} to a `
        + `folder inside the app, such as "${conventions.componentsDirectory.path}".`,
      );
    }
    return config;
  }
  catch (error) {
    return appFailure(error, command);
  }
}

// How the copied components import the app's folders, or the error to print.
function readFolderImports(appRoot: string, config: AppConfig, command: string): FolderImports | CliResult {
  try {
    return folderImports(appRoot, config, "dsngn");
  }
  catch (error) {
    return appFailure(error, command);
  }
}

// The error to print when the app's config or folders fail a check, or the config doesn't load.
function appFailure(error: unknown, command: string): CliResult {
  const message = (error as Error).message;
  // A config that imports defineConfig from the package only loads once the app has the package installed.
  if (/Cannot find (module|package) ['"]@thega\/design-engine['"]/.test(message)) {
    return failure(
      `dsngn: ${configFileName} imports @thega/design-engine, but the app doesn't have it `
      + `installed. Run \`pnpm add @thega/design-engine\` in the app, then run \`${command}\` again.\n`,
    );
  }
  // The config checks say how to fix the config. Any other error, such as a config that doesn't load, says what
  // went wrong. Either way, the next step is the same command.
  return failure(`${message}\nThen run \`${command}\` again.\n`);
}

// How a folder is written, in init's questions.
const pathRule = "a path relative to the app root, with no leading slash and no alias";

// The settings init writes, in the order it asks for them, with each one's flag, question and default answer.
type InitField = "imports" | FolderField;
const initSettings: { field: InitField; flag: string; question: string; defaultAnswer: string }[] = [
  {
    field: "imports",
    flag: "--imports",
    question: "How should the copied components import the Design Engine folders: by relative paths, such as "
      + "\"../../design-engine\", or by the aliases in tsconfig.json, such as \"@/design-engine\"? "
      + "relative or alias (relative): ",
    defaultAnswer: "relative",
  },
  {
    field: "designEngineDirectory",
    flag: "--design-engine-directory",
    question: `designEngineDirectory, the folder for index.ts, css/ and styles/: ${pathRule} `
      + `(${conventions.designEngineDirectory.path}): `,
    defaultAnswer: conventions.designEngineDirectory.path,
  },
  {
    field: "componentsDirectory",
    flag: "--components-directory",
    question: `componentsDirectory, the folder for the Design Engine Components: ${pathRule} `
      + `(${conventions.componentsDirectory.path}): `,
    defaultAnswer: conventions.componentsDirectory.path,
  },
];

// init with every flag and the default answers: the example in its errors.
const fullInitCommand = `pnpm exec dsngn init ${initSettings.map(({ flag, defaultAnswer }) => `${flag} ${defaultAnswer}`).join(" ")}`;

// Checks an init setting and returns it as init writes it, such as "src/ui" for "./src/ui/". Throws an error that
// says what is wrong. settings holds the ones already checked, so the two folders are never the same.
function checkInitSetting(appRoot: string, field: InitField, value: string, settings: Map<InitField, string>): string {
  if (field === "imports") {
    if (!isImportStyle(value)) {
      throw new Error(`dsngn: imports ${JSON.stringify(value)} must be "relative" or "alias".`);
    }
    return value;
  }
  const dir = checkFolder(appRoot, field, value, "dsngn");
  if (field === "componentsDirectory" && isOutsideApp(dir)) throw new Error(outsideComponentsDirectory(dir));
  const other = field === "componentsDirectory" ? "designEngineDirectory" : "componentsDirectory";
  checkSeparateFolders(field, dir, settings.get(other) as RootPath | undefined, "dsngn");
  return dir;
}

// Writes the app's config from the flags, and in a terminal from the answers to the questions the flags leave. It
// never overwrites a config, so an app's settings change only by hand.
async function runInit(args: string[], appRoot: string, ask?: Ask): Promise<CliResult> {
  const given = new Map<InitField, string>();
  const usageError = (message: string) =>
    failure(
      `dsngn: ${message} Run \`pnpm exec dsngn init\` in a terminal to answer its questions, or give its options, `
      + `such as \`${fullInitCommand}\`.\n\n${usage}`,
    );
  // Each flag takes its value as the next argument, or after "=", such as --imports=alias.
  for (let at = 0; at < args.length; at += 1) {
    const equals = args[at].indexOf("=");
    const arg = equals === -1 ? args[at] : args[at].slice(0, equals);
    const setting = initSettings.find(({ flag }) => flag === arg);
    if (setting === undefined) {
      return usageError(arg.startsWith("-") ? `unknown option "${arg}" for init.` : "init takes no target.");
    }
    const value = equals === -1 ? args[++at] : args[at].slice(equals + 1);
    if (value === undefined || value === "" || value.startsWith("-")) return usageError(`${arg} needs a value.`);
    given.set(setting.field, value);
  }

  if (existsSync(join(appRoot, configFileName))) {
    return failure(
      `dsngn: ${configFileName} already exists, so init changed nothing. Edit it by hand, or delete `
      + `${configFileName} and run \`pnpm exec dsngn init\` again.\n`,
    );
  }

  const settings = new Map<InitField, string>();
  for (const { field, flag } of initSettings) {
    const value = given.get(field);
    if (value === undefined) continue;
    try {
      settings.set(field, checkInitSetting(appRoot, field, value, settings));
    }
    catch (error) {
      return failure(`${(error as Error).message}\nFix ${flag}, such as \`${fullInitCommand}\`.\n`);
    }
  }

  const missing = initSettings.filter(({ field }) => !settings.has(field));
  if (missing.length > 0 && ask === undefined) {
    const flags = missing.map(({ flag }) => flag);
    const list = flags.length === 1 ? flags[0] : `${flags.slice(0, -1).join(", ")} and ${flags.at(-1)}`;
    return failure(
      `dsngn: init needs ${list} when it isn't run in a terminal. Give every flag, such as \`${fullInitCommand}\`, `
      + "or run `pnpm exec dsngn init` in a terminal to answer its questions.\n",
    );
  }
  // An empty answer takes the default. After an invalid one, the question is asked again, after the error.
  for (const { field, question, defaultAnswer } of missing) {
    let asking = question;
    while (!settings.has(field)) {
      const reply = (await ask!(asking)).trim();
      try {
        settings.set(field, checkInitSetting(appRoot, field, reply === "" ? defaultAnswer : reply, settings));
      }
      catch (error) {
        asking = `${(error as Error).message}\n${question}`;
      }
    }
  }

  writeFileSync(
    join(appRoot, configFileName),
    [
      "import { defineConfig } from \"@thega/design-engine\";",
      "",
      "export default defineConfig({",
      "  // How the copied components import the two folders: \"relative\" or \"alias\".",
      `  imports: ${JSON.stringify(settings.get("imports"))},`,
      "  // The folders are always paths relative to the app root, with no leading slash and no alias, such as",
      `  // "${conventions.designEngineDirectory.path}" and "${conventions.componentsDirectory.path}".`,
      `  designEngineDirectory: ${JSON.stringify(settings.get("designEngineDirectory"))},`,
      `  componentsDirectory: ${JSON.stringify(settings.get("componentsDirectory"))},`,
      "});",
      "",
    ].join("\n"),
    "utf-8",
  );
  // `copy templates` never writes outside the app, so a shared Design Engine folder gets its templates from the app
  // that owns it.
  const engineDir = settings.get("designEngineDirectory") as RootPath;
  const nextStep = isOutsideApp(engineDir)
    ? `Next step: ${engineDir} is outside this app, so run \`pnpm exec dsngn copy templates\` in the app that owns `
      + "that folder."
    : `Next step: run \`pnpm exec dsngn copy templates\` to copy the templates into ${engineDir}.`;
  // init doesn't check tsconfig.json: copy templates works without the alias, and `copy <component>` stops with the
  // full instructions when it is missing. This says so up front.
  const aliasNote = settings.get("imports") === "alias"
    ? [
      "",
      "imports is \"alias\", so the copied components need an \"@\" alias for src/ in tsconfig.json and vite.config.ts",
      "before `pnpm exec dsngn copy <component>`. See \"The `@` alias\" in the @thega/design-engine README.",
    ]
    : [];
  return success([`Wrote ${configFileName}.`, "", nextStep, ...aliasNote, ""].join("\n"));
}

// The output of a diff: how to read it, then one section per file that differs. masterName says where the "+" lines
// come from, such as "the current template".
const diffOutput = (masterName: string, sections: string[]) =>
  [
    `Lines starting with "-" are in your copy, and lines starting with "+" are in ${masterName}.`,
    "Merge the changes you want by hand.",
    "",
    ...sections,
  ].join("\n");

// Every template file, relative to the templates folder with "/" separators, such as "styles/theme.ts". In the
// workspace, the playground's Vite plugin writes css/generated.css into the templates. It is build output, not a
// template, so copy never copies it and diff never compares it. The published package doesn't have it.
function listTemplates(): string[] {
  return readdirSync(templatesDir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(templatesDir, join(entry.parentPath, entry.name)).split(sep).join("/"))
    .filter((file) => file !== generatedCSSFile)
    .sort();
}

function copyTemplates({ appRoot, force, config }: Run): CliResult {
  const dir = config.designEngineDirectory;
  // The plugin can read a folder outside the app, such as a shared one in a monorepo, but `copy` never writes outside
  // the app.
  if (isOutsideApp(dir)) {
    return failure(
      `dsngn: designEngineDirectory "${dir}" is outside the app root, so dsngn won't copy the `
      + "templates there. Run `pnpm exec dsngn copy templates` in the app that owns that folder, or set "
      + "designEngineDirectory to a folder inside this app.\n",
    );
  }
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

  return success(
    [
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
          "Run `pnpm exec dsngn diff templates` to see how they differ from the templates, or",
          "`pnpm exec dsngn copy templates --force` to overwrite them.",
        ]
        : []),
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
  );
}

function diffTemplates({ appRoot, config }: Run): CliResult {
  const dir = config.designEngineDirectory;
  if (!existsSync(join(appRoot, dir))) {
    return failure(
      `dsngn: the Design Engine folder "${dir}" doesn't exist, so there is nothing to compare. Run `
      + "`pnpm exec dsngn copy templates` to copy the templates into it.\n",
    );
  }

  const sections = diffCopies(appRoot, listTemplates().map((file) => ({
    appFile: `${dir}/${file}`,
    masterPath: join(templatesDir, file),
    masterName: `templates/${file}`,
  })));

  if (sections.length === 0) return success(`The copies in ${dir} match the current templates.\n`);
  return success(diffOutput("the current template", sections));
}

// `components` are the other registry components an entry needs, and `packages` the npm packages its files import.
// Files are relative to components/ here and to the components folder in an app.
export type RegistryEntry = { files: string[]; components: string[]; packages: string[]; sharedFiles: string[] };
type Registry = { components: Record<string, RegistryEntry> };

function readRegistry(): Registry {
  return JSON.parse(readFileSync(join(packageRoot, "registry.json"), "utf-8")) as Registry;
}

// Whether the app has a file, given relative to its components folder, such as "buttons/Button.tsx".
const appHas = ({ appRoot, config }: Run, file: string) =>
  existsSync(join(appRoot, config.componentsDirectory, file));

// A master component file as the app's copy starts: its imports of "@/design-engine" and "@/components/..." name the
// app's folders, the way its config names them. Only code is rewritten: the docs show how an app imports the
// components, and are copied as they are.
function masterText(imports: FolderImports, file: string): string {
  const text = readFileSync(join(masterDir, file), "utf-8");
  if (!/\.tsx?$/.test(file)) return text;
  return rewriteImports(text, `${imports.componentsDirectory.dir}/${file}` as RootPath, imports);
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

// Every file the components need, relative to the components folder: their own files and their shared files.
function filesOf(registry: Registry, names: string[]): string[] {
  const files = names.flatMap((name) => [...registry.components[name].files, ...registry.components[name].sharedFiles]);
  return [...new Set(files)].sort();
}

// Copies the named components, the components they need and their shared files. The app owns its copies, so a file
// it already has is kept unless it is in overwrite. everyComponent is true for the `components` target, whose hints
// name `components` instead of listing every component.
function copyComponents(
  run: ComponentRun,
  names: string[],
  overwrite: string[],
  everyComponent: boolean,
): CliResult {
  const { appRoot, registry, config, command, imports } = run;
  const componentsDir = config.componentsDirectory;
  // Copied components import css and the theme from the app's Design Engine folder, so without it the app wouldn't
  // build. Checked before writing anything, so the app is never left half-copied.
  const engineDir = config.designEngineDirectory;
  if (!existsSync(join(appRoot, engineDir))) {
    return failure([
      `dsngn: the Design Engine folder "${engineDir}" doesn't exist, so no components were copied. The components `
      + "import their styles from it.",
      `Run \`pnpm exec dsngn copy templates\` to copy the templates into it, then run \`${command}\` again.`,
      "",
    ].join("\n"));
  }

  const required = withRequiredComponents(registry, names);
  const files = filesOf(registry, required);
  const overwritable = new Set(overwrite);
  const copied: string[] = [];
  const overwritten: string[] = [];
  const kept: string[] = [];
  for (const file of files) {
    const exists = appHas(run, file);
    if (exists && !overwritable.has(file)) {
      kept.push(file);
      continue;
    }
    const target = join(appRoot, componentsDir, file);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, masterText(imports, file), "utf-8");
    (exists ? overwritten : copied).push(file);
  }

  const barrel = updateBarrel(run, required);

  // The components whose `diff` compares a kept file, and those that own a kept file, which `--force` overwrites when
  // the component is named.
  const keptComponents = required.filter((name) => filesOf(registry, [name]).some((file) => kept.includes(file))).sort();
  const keptOwners = required.filter((name) => registry.components[name].files.some((file) => kept.includes(file))).sort();
  const keptShared = kept.some((file) => required.every((name) => !registry.components[name].files.includes(file)));
  const list = (paths: string[]) => paths.map((file) => `  ${componentsDir}/${file}`);
  const keptHints = everyComponent
    ? [
      "Run `pnpm exec dsngn diff components` to see how they differ from the master copy, or",
      "`pnpm exec dsngn copy components --force` to overwrite them.",
    ]
    : [
      `Run \`pnpm exec dsngn diff ${keptComponents.join(" ")}\` to see how they differ from the master copy.`,
      ...(keptOwners.length > 0
        ? [`Run \`pnpm exec dsngn copy ${keptOwners.join(" ")} --force\` to overwrite the components' own files.`]
        : []),
      ...(keptShared ? ["Only `pnpm exec dsngn copy components --force` overwrites the shared files."] : []),
    ];
  return success(
    [
      ...(copied.length > 0 ? [`Copied into ${componentsDir}:`, ...list(copied), ""] : []),
      ...(overwritten.length > 0 ? ["Overwrote these files with the master copy:", ...list(overwritten), ""] : []),
      ...(copied.length === 0 && overwritten.length === 0
        ? [`No component files were copied: ${componentsDir} already has all of them.`, ""]
        : []),
      ...(kept.length > 0
        ? [
          "Kept these files, which the app already has:",
          ...list(kept),
          "",
          ...keptHints,
          "",
        ]
        : []),
      ...(barrel.added.length > 0
        ? [`Re-exported from ${componentsDir}/${barrel.file}:`, ...barrel.added.map((line) => `  ${line}`), ""]
        : []),
      ...missingPackagesWarning(registry, required, appRoot),
    ].join("\n"),
  );
}

// A package listed in any of these fields of package.json is one the app can import.
const dependencyFields = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"] as const;

// The npm packages a package.json lists in its dependency fields, or why they can't be read.
function listedPackages(path: string): string[] | "no package.json" | "unreadable" {
  if (!existsSync(path)) return "no package.json";
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, "utf-8"));
  }
  catch {
    return "unreadable";
  }
  // Valid JSON that isn't an object, such as null or [], has no dependencies to read.
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return "unreadable";
  const fields = parsed as Partial<Record<(typeof dependencyFields)[number], Record<string, string>>>;
  return dependencyFields.flatMap((field) => Object.keys(fields[field] ?? {}));
}

// The root of the pnpm workspace the app is in: the nearest folder above the app with pnpm-workspace.yaml. An app in a
// workspace can import the packages installed at the root, because Node looks for packages in the node_modules folders
// up the tree. Undefined when the app isn't in a workspace, or is the workspace root itself.
function workspaceRoot(appRoot: string): string | undefined {
  let dir = resolve(appRoot);
  while (!existsSync(join(dir, "pnpm-workspace.yaml"))) {
    const parent = dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
  return dir === resolve(appRoot) ? undefined : dir;
}

// Warning lines for the npm packages the required components import that the app can't import, with the command to
// run next. A package counts as present when the app's package.json, or the package.json at the root of the pnpm
// workspace the app is in, lists it in any dependency field. Nothing when the app has them all. It only warns: the
// files are copied anyway and the exit code stays 0. required includes the components copied as dependencies, whether
// their files were copied or kept.
function missingPackagesWarning(registry: Registry, required: string[], appRoot: string): string[] {
  const app = listedPackages(join(appRoot, "package.json"));
  const root = workspaceRoot(appRoot);
  // A root package.json that's missing or unreadable lists nothing: the app's own package.json is still checked.
  const rootListed = root === undefined ? [] : listedPackages(join(root, "package.json"));
  // When the app's package.json is unreadable, every package is listed as unchecked, even those the root lists, so
  // the broken package.json is always reported.
  const listed = app === "unreadable"
    ? []
    : [...(typeof app === "string" ? [] : app), ...(typeof rootListed === "string" ? [] : rootListed)];

  // Each missing package and the components that import it.
  const importers = new Map<string, string[]>();
  for (const name of [...required].sort()) {
    for (const pkg of registry.components[name].packages) {
      if (!listed.includes(pkg)) importers.set(pkg, [...(importers.get(pkg) ?? []), name]);
    }
  }
  if (importers.size === 0) return [];
  const missing = [...importers.keys()].sort();
  const lines = missing.map((pkg) => `  ${pkg}, imported by ${importers.get(pkg)!.join(", ")}`);
  const install = `Run \`pnpm add ${missing.join(" ")}\` in the app to install them.`;
  if (app === "unreadable") {
    return [
      "Warning: the app's package.json isn't a valid JSON object, so dsngn couldn't check whether the app has these",
      "npm packages, which the copied components import:",
      ...lines,
      "Fix package.json, then run this command again to check them. It keeps the files it already copied.",
      "",
    ];
  }
  return [
    app === "no package.json"
      ? "Warning: the app has no package.json, and the copied components import these npm packages:"
      : root === undefined
        ? "Warning: the copied components import npm packages that the app's package.json doesn't list:"
        : "Warning: the copied components import npm packages that neither the app's package.json nor the workspace "
          + "root's lists:",
    ...lines,
    install,
    "",
  ];
}

// Adds a re-export to the app's barrel (index.tsx in the components folder, or index.ts if the app has that) for each
// component file of the copied components and the components they depend on, so pages can import them from it. The
// barrel belongs to the app: a file the barrel already re-exports in any form, such as
// `export { Button } from "./buttons/Button"`, is skipped, and nothing in it is changed or removed.
function updateBarrel(run: Run, names: string[]): { file: string; added: string[] } {
  const { appRoot, registry, config } = run;
  const file = ["index.ts", "index.tsx"].find((name) => appHas(run, name)) ?? "index.tsx";
  const path = join(appRoot, config.componentsDirectory, file);
  const text = existsSync(path) ? readFileSync(path, "utf-8") : "";
  // The component files are the .tsx files; style files, shared files and docs aren't re-exported.
  const modules = names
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

// Whether the app has a component: any of the component's own files.
const appHasComponent = (run: Run, name: string) =>
  run.registry.components[name].files.some((file) => appHas(run, file));

// Compares the named components' own files and shared files, but not the components they depend on, which have their
// own entries. A named component the app doesn't have gets a note in errors and makes the exit code 1, so a script can
// tell, and the other components are still compared.
function diffComponents(run: ComponentRun, names: string[]): CliResult {
  const present = names.filter((name) => appHasComponent(run, name));
  const absent = names.filter((name) => !appHasComponent(run, name));
  const errors = absent
    .map((name) => `dsngn: the app doesn't have ${name}, so it wasn't compared. Run \`pnpm exec dsngn copy ${name}\` to copy it.\n`)
    .join("");
  const result = compareComponentFiles(run, filesOf(run.registry, present), `The app's copies of ${present.join(", ")}`);
  return { ...result, exitCode: absent.length > 0 ? 1 : 0, output: present.length > 0 ? result.output : "", errors };
}

// The `components` target: every component the app has, with its shared files, and every other shared file the app
// has. The components the app doesn't have are skipped.
function diffEveryComponent(run: ComponentRun): CliResult {
  const { registry } = run;
  const present = Object.keys(registry.components).sort().filter((name) => appHasComponent(run, name));
  const sharedFiles = Object.values(registry.components).flatMap((entry) => entry.sharedFiles);
  const componentFiles = filesOf(registry, present);
  const otherSharedFiles = [...new Set(sharedFiles)]
    .filter((file) => !componentFiles.includes(file) && appHas(run, file))
    .sort();
  const files = [...componentFiles, ...otherSharedFiles].sort();
  if (files.length === 0) {
    return success(
      "The app has no Design Engine Components to compare. Run `pnpm exec dsngn copy <component>` to copy one, or "
      + "`pnpm exec dsngn copy components` to copy them all.\n",
    );
  }
  return compareComponentFiles(run, files, `The app's copies of ${[...present, ...otherSharedFiles].join(", ")}`);
}

// Diffs the app's copies of the files, relative to the components folder, against the master copy, with its imports
// rewritten the way `copy` rewrote them, so an untouched copy matches. copies names them in the message printed when
// none differ.
function compareComponentFiles({ appRoot, config, imports }: ComponentRun, files: string[], copies: string): CliResult {
  const sections = diffCopies(appRoot, files.map((file) => ({
    appFile: `${config.componentsDirectory}/${file}`,
    masterPath: join(masterDir, file),
    masterName: `components/${file}`,
    masterText: masterText(imports, file),
  })));
  if (sections.length === 0) return success(`${copies} match the master copy.\n`);
  return success(diffOutput("the master copy", sections));
}
